import { randomUUID } from "node:crypto";
import { join } from "node:path";
import express, { type NextFunction, type Request, type RequestHandler, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import multer from "multer";
import type { Database, User } from "./database.ts";
import type { Identity } from "./identity.ts";
import { InvalidInput, cleanPhotoUrl, forClient, isPublic, readListingFields, type Listing } from "./listing.ts";
import type { Login } from "./login.ts";
import { photoType, type PhotoStore } from "./photos.ts";
import { adminListings, searchListings } from "./search.ts";

interface Dependencies {
  database: Database;
  photos: PhotoStore;
  login: Login;
  mapsApiKey: string;
  /** For test sites: tells search engines not to list any page. */
  hideFromSearchEngines?: boolean;
  /** Folder with the built website. */
  site?: string;
  /** Changes allowed per user and 15 minutes. */
  writeLimit?: number;
}

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const ADMIN_PAGE_SIZE = 10;
const MAX_PHOTOS = 30;
const LISTING_ID = /^[A-Za-z0-9-]{1,64}$/;

export const createApp = ({ database, photos, login, mapsApiKey, hideFromSearchEngines, site, writeLimit = 200 }: Dependencies) => {
  const app = express();
  app.disable("x-powered-by");
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          "default-src": helmet.contentSecurityPolicy.dangerouslyDisableDefaultSrc, // the maps and fonts load from many places
          "frame-ancestors": ["'self'"],
          "object-src": ["'none'"],
          "base-uri": ["'self'"],
        },
      },
      // Google Maps checks which site its key is used from, so the browser has to be allowed to say.
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
      hsts: { includeSubDomains: false },
    }),
  );

  if (hideFromSearchEngines) {
    // A header and not robots.txt, because search engines can still list an address that they aren't allowed to read.
    app.use((_req, res, next) => {
      res.set("X-Robots-Tag", "noindex, nofollow");
      next();
    });
  }

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: MAX_PHOTOS, fields: 5, fieldSize: 512 * 1024 },
  }).fields([
    { name: "mainPhoto", maxCount: 1 },
    { name: "photos", maxCount: MAX_PHOTOS - 1 },
  ]);

  // --- Who is asking ---------------------------------------------------------------

  /** Must come first on every route that needs a login, before anything else in the request is read. */
  const requireLogin: RequestHandler = async (req, res, next) => {
    const identity = await login.identify(req);
    if (!identity) throw new HttpError(401, "Not logged in");
    res.locals.identity = identity;
    next();
  };
  const identityOf = (res: Response) => res.locals.identity as Identity;

  const limitWrites = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: writeLimit,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (_req, res) => identityOf(res).id,
  });
  const change = [requireLogin, limitWrites];

  const requireAdmin = (res: Response) => {
    if (!identityOf(res).isAdmin) throw new HttpError(403, "Not allowed");
  };

  const listingId = (req: Request): string => {
    const id = String(req.params.id);
    if (!LISTING_ID.test(id)) throw new HttpError(404, "Not found");
    return id;
  };

  const mayEdit = async (identity: Identity, id: string): Promise<boolean> =>
    identity.isAdmin || ((await database.user(identity.id))?.listings ?? []).includes(id);

  const requireEditor = async (req: Request, res: Response): Promise<string> => {
    const id = listingId(req);
    if (!(await mayEdit(identityOf(res), id))) throw new HttpError(403, "Not allowed");
    return id;
  };

  const ensureUser = async (identity: Identity): Promise<User> => {
    const existing = await database.user(identity.id);
    if (existing) return existing;
    await database.createUser({ id: identity.id, username: identity.email, isAdmin: identity.isAdmin, listings: [] });
    return (await database.user(identity.id)) ?? { id: identity.id, username: identity.email, listings: [] };
  };

  const giveListing = (userId: string, id: string) =>
    database.updateUser(userId, (user) => ({ ...user, listings: [...new Set([...(user.listings ?? []), id])] }));

  // --- Photos ----------------------------------------------------------------------

  const uploaded = (req: Request) => {
    const files = (req.files ?? {}) as Record<string, Express.Multer.File[] | undefined>;
    const main = files.mainPhoto?.[0]?.buffer;
    const others = (files.photos ?? []).map((f) => f.buffer);
    for (const data of [main, ...others]) if (data) photoType(data); // refuse the whole request before saving anything
    return { main, others };
  };

  const savePhotos = async (id: string, files: Buffer[]): Promise<string[]> => {
    const saved: string[] = [];
    try {
      for (const file of files) saved.push(await photos.save(id, file));
      return saved;
    } catch (error) {
      await discardPhotos(id, saved);
      throw error;
    }
  };

  /** Leftover photos are harmless, so failing to delete one must not fail the user's change. */
  const discardPhotos = async (id: string, urls: string[]) => {
    try {
      await photos.delete(id, urls);
    } catch (error) {
      console.error("Could not delete old photos for listing", id, (error as Error).message);
    }
  };

  const formData = (req: Request): Record<string, unknown> => {
    try {
      const value: unknown = JSON.parse(String((req.body as Record<string, unknown> | undefined)?.data));
      if (typeof value === "object" && value !== null) return value as Record<string, unknown>;
    } catch {
      // handled below
    }
    throw new InvalidInput("The form data could not be read");
  };

  // --- Health ----------------------------------------------------------------------

  app.get("/healthz", (_req, res) => void res.json({ ok: true }));
  app.get("/readyz", async (_req, res) => {
    try {
      await database.ping();
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  // --- API -------------------------------------------------------------------------

  app.use(["/api", "/auth"], login.sameSiteOnly);
  app.use("/auth", login.router);

  const api = express.Router();
  api.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  api.use(express.json({ limit: "100kb" }));

  api.get("/config", (_req, res) => void res.json({ mapsApiKey }));

  api.get("/accommodations", async (req, res) => {
    const visible = (await database.listings()).filter(isPublic);
    res.json({ accommodations: searchListings(visible, req.query as Record<string, unknown>).map(forClient) });
  });

  api.get("/locations", async (_req, res) => {
    const visible = (await database.listings()).filter(isPublic);
    res.json({ locations: visible.map(({ id, location }) => ({ id, lat: location.lat, lng: location.lng })) });
  });

  api.get("/accommodations/:id", async (req, res) => {
    const id = listingId(req);
    const listing = await database.listing(id);
    if (listing && !isPublic(listing)) {
      const identity = await login.identify(req);
      if (!identity || !(await mayEdit(identity, id))) throw new HttpError(404, "Not found");
    }
    if (!listing) throw new HttpError(404, "Not found");
    res.json(forClient(listing));
  });

  /** Asked on every page view, so not being logged in is a normal answer here. */
  api.get("/me", async (req, res) => {
    const identity = await login.identify(req);
    if (!identity) return void res.json({ user: null });
    const { id, username, listings } = await ensureUser(identity);
    res.json({ user: { id, username, isAdmin: identity.isAdmin, listings: listings ?? [] } });
  });

  api.get("/admin/accommodations", requireLogin, async (req, res) => {
    requireAdmin(res);
    const all = adminListings(await database.listings(), String(req.query.show ?? ""));
    const start = Math.max(0, Math.trunc(Number(req.query.start)) || 0);
    res.json({
      accommodations: all.slice(start, start + ADMIN_PAGE_SIZE).map(forClient),
      hasMore: all.length > start + ADMIN_PAGE_SIZE,
    });
  });

  api.post("/accommodations", change, upload, async (req: Request, res: Response) => {
    const identity = identityOf(res);
    const fields = readListingFields(formData(req).listing);
    const { main, others } = uploaded(req);
    if (!main) throw new InvalidInput("A main photo is needed");

    await ensureUser(identity);
    const id = randomUUID();
    const [mainPhoto, ...otherPhotos] = await savePhotos(id, [main, ...others]);
    const listing: Listing = {
      ...fields,
      id,
      approved: identity.isAdmin,
      deactivated: false,
      edited: false,
      mainPhoto: mainPhoto!,
      photos: otherPhotos,
    };
    try {
      await database.createListing(listing);
    } catch (error) {
      await discardPhotos(id, [mainPhoto!, ...otherPhotos]);
      throw error;
    }
    await giveListing(identity.id, id);
    res.status(201).json(forClient(listing));
  });

  api.put("/accommodations/:id", change, upload, async (req: Request, res: Response) => {
    const identity = identityOf(res);
    const id = await requireEditor(req, res);
    const form = formData(req);
    const fields = readListingFields(form.listing);
    const keep = new Set((Array.isArray(form.keepPhotos) ? form.keepPhotos : []).filter((p) => typeof p === "string").map(cleanPhotoUrl));
    const { main, others } = uploaded(req);

    if (!(await database.listing(id))) throw new HttpError(404, "Not found");
    const added = await savePhotos(id, main ? [main, ...others] : others);
    const newMain = main ? added[0] : undefined;
    const newOthers = main ? added.slice(1) : added;

    let before: string[] = [];
    let result: Listing | null;
    try {
      result = await database.updateListing(id, (current) => {
        const currentPhotos = (current.photos ?? []).map(cleanPhotoUrl);
        before = [cleanPhotoUrl(current.mainPhoto), ...currentPhotos];
        return {
          ...current,
          ...fields,
          // As before: an owner's change has to be approved again, an administrator's goes live directly.
          approved: identity.isAdmin,
          edited: !identity.isAdmin,
          deactivated: false,
          mainPhoto: newMain ?? cleanPhotoUrl(current.mainPhoto),
          photos: [...currentPhotos.filter((p) => keep.has(p)), ...newOthers].slice(0, MAX_PHOTOS),
        };
      });
    } catch (error) {
      await discardPhotos(id, added);
      throw error;
    }
    if (!result) {
      await discardPhotos(id, added);
      throw new HttpError(404, "Not found");
    }
    const inUse = new Set([result.mainPhoto, ...result.photos]);
    await discardPhotos(id, [...before, ...added].filter((p) => !inUse.has(p)));
    res.json(forClient(result));
  });

  api.post("/accommodations/:id/approve", change, async (req: Request, res: Response) => {
    requireAdmin(res);
    const result = await database.updateListing(listingId(req), (current) => ({ ...current, approved: true, edited: false }));
    if (!result) throw new HttpError(404, "Not found");
    res.json(forClient(result));
  });

  api.post("/accommodations/:id/activation", change, async (req: Request, res: Response) => {
    const id = await requireEditor(req, res);
    const deactivated = (req.body as { deactivated?: unknown } | undefined)?.deactivated;
    if (typeof deactivated !== "boolean") throw new InvalidInput("deactivated must be true or false");
    const result = await database.updateListing(id, (current) => ({ ...current, deactivated }));
    if (!result) throw new HttpError(404, "Not found");
    res.json(forClient(result));
  });

  api.delete("/accommodations/:id", change, async (req: Request, res: Response) => {
    const id = await requireEditor(req, res);
    const listing = await database.listing(id);
    if (!listing) throw new HttpError(404, "Not found");
    await database.deleteListing(id);
    await discardPhotos(id, [listing.mainPhoto, ...(listing.photos ?? [])]);
    for (const user of await database.users()) {
      if (user.listings?.includes(id)) await database.updateUser(user.id, (u) => ({ ...u, listings: u.listings.filter((l) => l !== id) }));
    }
    res.status(204).end();
  });

  // Co-owners. The full user list never leaves the server: the caller has to know the member number or email.
  api.get("/accommodations/:id/owners", requireLogin, async (req: Request, res: Response) => {
    const id = await requireEditor(req, res);
    const owners = (await database.users()).filter((user) => user.listings?.includes(id));
    res.json({ owners: owners.map((user) => ({ id: user.id })) });
  });

  api.post("/accommodations/:id/owners", change, async (req: Request, res: Response) => {
    const id = await requireEditor(req, res);
    const wanted = String((req.body as { user?: unknown } | undefined)?.user ?? "").trim().toLowerCase();
    if (!(await database.listing(id))) throw new HttpError(404, "Not found");
    const user = wanted === "" ? undefined : (await database.users()).find((u) => u.id === wanted || u.username?.toLowerCase() === wanted);
    if (!user) throw new HttpError(404, "No user found");
    await giveListing(user.id, id);
    res.json({ id: user.id });
  });

  api.use(() => {
    throw new HttpError(404, "Not found");
  });
  app.use("/api", api);

  // --- Website ---------------------------------------------------------------------

  if (site) {
    app.use("/static", express.static(join(site, "static"), { immutable: true, maxAge: "1y", fallthrough: false }));
    app.use(express.static(site, { index: false, maxAge: "1h" }));
    // Every other address is a page in the app, which works out what to show by itself.
    app.get("/*path", (_req, res) => {
      res.set("Cache-Control", "no-cache").sendFile(join(site, "index.html"));
    });
    app.get("/", (_req, res) => {
      res.set("Cache-Control", "no-cache").sendFile(join(site, "index.html"));
    });
  }

  app.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(error);
    if (error instanceof HttpError) return void res.status(error.status).json({ error: error.message });
    if (error instanceof InvalidInput) return void res.status(400).json({ error: error.message });
    if (error instanceof multer.MulterError) return void res.status(400).json({ error: error.message });
    const status = (error as { status?: unknown }).status;
    if (typeof status === "number" && status >= 400 && status < 500) return void res.status(status).json({ error: "Bad request" });
    // Only the message: whole errors from the Azure libraries can include request details.
    console.error("Unexpected error:", (error as Error)?.name, (error as Error)?.message);
    res.status(500).json({ error: "Something went wrong" });
  });

  return app;
};
