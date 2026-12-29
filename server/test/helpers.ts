import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { SignJWT, exportJWK, generateKeyPair } from "jose";
import { memoryDatabase } from "../dev/memory.ts";
import { createApp } from "../src/app.ts";
import type { User } from "../src/database.ts";
import type { Listing } from "../src/listing.ts";
import { createLogin } from "../src/login.ts";
import { photoName, type PhotoStore } from "../src/photos.ts";

/** Older photo links have something after the address. */
const EXTRA = "?a=EXTRA";

export const listing = (id: string, changes: Partial<Listing> = {}): Listing => ({
  id,
  name: `Stuga ${id}`,
  description: "",
  approved: true,
  deactivated: false,
  edited: false,
  location: { lat: 59, lng: 18 },
  region: 11,
  type: 0,
  mainPhoto: `https://x.blob.core.windows.net/photos/${id}_0_main${EXTRA}`,
  photos: [`https://x.blob.core.windows.net/photos/${id}_0_a${EXTRA}`, `https://x.blob.core.windows.net/photos/${id}_1_b${EXTRA}`],
  amenities: {
    guests: 20, bedrooms: 2, beds: 10, floorSpaces: 5, kitchens: 1, bathrooms: [0], kitchenEquipment: "", water: 1,
    electricity: true, wifi: false, petsAllowed: false, partyAllowed: false, parking: true, handicapAdapted: false,
    publicBeach: false, campfire: true, showers: false, sauna: false, publicTransportDistance: 500,
    groceryStoreDistance: 3000, otherAmenities: [], more: "",
  },
  contactInfo: { name: "Kåren", phone: "", email: "", url: "", owner: "" },
  surroundings: "",
  route: "",
  price: "100 kr",
  _ts: Number(id.replace(/\D/g, "")) || 1,
  ...changes,
});

const listen = (handler: Parameters<typeof createServer>[1]) =>
  new Promise<{ url: string; close: () => void }>((resolve) => {
    const server = createServer(handler!).listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      resolve({ url: `http://127.0.0.1:${port}`, close: () => void (server.closeAllConnections(), server.close()) });
    });
  });

/** What ScoutID says about someone, and ways in which a test can make it misbehave. */
export interface Person {
  id?: string;
  admin?: boolean;
  claims?: Record<string, unknown>;
  tamper?: "signature" | "nonce" | "audience" | "issuer" | "expired";
}

/** A stand-in for ScoutID that follows the same rules as Keycloak: PKCE, client secret and one-time codes. */
export const startScoutId = async () => {
  const keys = await generateKeyPair("RS256");
  const stranger = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(keys.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
  const codes = new Map<string, { person: Person; query: URLSearchParams }>();
  const endedSessions: string[] = [];
  const state: { person: Person; requests: URLSearchParams[] } = { person: {}, requests: [] };

  const server = await listen(async (req, res) => {
    const url = new URL(req.url!, server.url);
    const issuer = `${server.url}/realms/scoutid`;
    const json = (body: unknown, status = 200) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    let body = "";
    for await (const chunk of req) body += chunk;
    const form = new URLSearchParams(body);

    if (url.pathname.endsWith("/openid-configuration")) {
      return json({
        issuer,
        authorization_endpoint: `${issuer}/auth`,
        token_endpoint: `${issuer}/token`,
        end_session_endpoint: `${issuer}/logout`,
        jwks_uri: `${issuer}/certs`,
        response_types_supported: ["code"],
        subject_types_supported: ["public"],
        id_token_signing_alg_values_supported: ["RS256"],
        code_challenge_methods_supported: ["S256"],
        authorization_response_iss_parameter_supported: true,
      });
    }
    if (url.pathname.endsWith("/certs")) return json({ keys: [jwk] });
    if (url.pathname.endsWith("/auth")) {
      state.requests.push(url.searchParams);
      const code = randomUUID();
      codes.set(code, { person: state.person, query: url.searchParams });
      const back = new URL(url.searchParams.get("redirect_uri")!);
      back.search = new URLSearchParams({ code, state: url.searchParams.get("state")!, iss: issuer }).toString();
      return res.writeHead(302, { location: back.href }).end();
    }
    if (url.pathname.endsWith("/logout")) {
      if (form.get("client_secret") !== "client-secret") return json({ error: "unauthorized_client" }, 401);
      endedSessions.push(form.get("refresh_token")!);
      return res.writeHead(204).end();
    }
    if (url.pathname.endsWith("/token")) {
      const basic = Buffer.from((req.headers.authorization ?? "").replace("Basic ", ""), "base64").toString();
      const secret = form.get("client_secret") ?? basic.split(":")[1];
      const login = codes.get(form.get("code") ?? "");
      codes.delete(form.get("code") ?? "");
      const challenge = createHash("sha256").update(form.get("code_verifier") ?? "").digest("base64url");
      if (secret !== "client-secret") return json({ error: "unauthorized_client" }, 401);
      if (!login || challenge !== login.query.get("code_challenge") || form.get("redirect_uri") !== login.query.get("redirect_uri")) {
        return json({ error: "invalid_grant" }, 400);
      }
      const { person, query } = login;
      const now = Math.floor(Date.now() / 1000);
      const idToken = await new SignJWT({
        nonce: person.tamper === "nonce" ? "another" : query.get("nonce"),
        email: `${person.id}@example.org`,
        preferred_username: `${person.id}@scoutnet`,
        scoutnet_member_no: person.id,
        memberships: { groups: {}, organisations: person.admin ? { "692": { roles: [{ id: 1, key: "employee_expanded" }] } } : {} },
        ...person.claims,
      })
        .setProtectedHeader({ alg: "RS256", kid: "k1" })
        .setSubject(randomUUID())
        .setIssuer(person.tamper === "issuer" ? "https://evil.example" : issuer)
        .setAudience(person.tamper === "audience" ? "another-client" : "scoutstuga")
        .setIssuedAt(person.tamper === "expired" ? now - 7200 : now)
        .setExpirationTime(person.tamper === "expired" ? now - 3600 : now + 300)
        .sign(person.tamper === "signature" ? stranger.privateKey : keys.privateKey);
      return json({ access_token: "a", token_type: "Bearer", expires_in: 300, refresh_token: `refresh-${person.id}`, id_token: idToken });
    }
    return json({ error: "not found" }, 404);
  });

  return { ...server, state, endedSessions, issuer: `${server.url}/realms/scoutid` };
};

export const jarFrom = (response: Response, jar: Record<string, string> = {}): Record<string, string> => {
  for (const cookie of response.headers.getSetCookie()) {
    const [pair] = cookie.split(";");
    const [name, value] = [pair!.slice(0, pair!.indexOf("=")), pair!.slice(pair!.indexOf("=") + 1)];
    if (value === "") delete jar[name];
    else jar[name] = value;
  }
  return jar;
};
export const cookieHeader = (jar: Record<string, string>) => Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ");

/** The real app, with a stand-in for ScoutID, and the database and photos kept in memory. */
export const start = async (options: { listings?: Listing[]; users?: User[]; adminIds?: string[]; writeLimit?: number; hideFromSearchEngines?: boolean } = {}) => {
  const scoutId = await startScoutId();
  const memory = memoryDatabase(options.listings ?? [], options.users ?? []);
  const saved: string[] = [];
  const deleted: string[] = [];
  const photos: PhotoStore = {
    save: async (id) => {
      const url = `https://x.blob.core.windows.net/photos/${id}_new${saved.length}`;
      saved.push(url);
      return url;
    },
    delete: async (id, urls) => void deleted.push(...urls.map((url) => photoName(id, url)).filter((name) => name !== null)),
  };

  let app: ReturnType<typeof createApp>;
  const server = await listen((req, res) => app(req, res));
  app = createApp({
    database: memory.database,
    photos,
    login: createLogin({
      publicUrl: new URL(server.url),
      sessionSecret: "x".repeat(32),
      scoutId: { issuer: scoutId.issuer, clientId: "scoutstuga", clientSecret: "client-secret" },
      admins: { roles: ["organisation:692:employee_expanded"], userIds: options.adminIds ?? [] },
    }),
    mapsApiKey: "maps",
    writeLimit: options.writeLimit,
    hideFromSearchEngines: options.hideFromSearchEngines,
  });

  /** Goes through the whole login the way a browser does. Returns the cookies, and where the visitor ended up. */
  const logIn = async (person: Person, returnTo = "/") => {
    scoutId.state.person = person;
    const first = await fetch(`${server.url}/auth/login?returnTo=${encodeURIComponent(returnTo)}`, { redirect: "manual" });
    const jar = jarFrom(first);
    const atScoutId = await fetch(first.headers.get("location")!, { redirect: "manual" });
    const callback = atScoutId.headers.get("location")!;
    const last = await fetch(callback, { redirect: "manual", headers: { cookie: cookieHeader(jar) } });
    return { cookie: cookieHeader(jarFrom(last, jar)), location: last.headers.get("location"), callback, response: last, first };
  };
  const as = async (id: string, admin = false) => (await logIn({ id, admin })).cookie;

  const call = async (
    method: string,
    path: string,
    { as: cookie, json, form, headers: extra }: { as?: string; json?: unknown; form?: FormData; headers?: Record<string, string> } = {},
  ) => {
    const headers: Record<string, string> = { "sec-fetch-site": "same-origin", ...extra };
    if (cookie) headers.cookie = cookie;
    if (json !== undefined) headers["content-type"] = "application/json";
    const response = await fetch(`${server.url}${path}`, { method, headers, body: form ?? (json === undefined ? undefined : JSON.stringify(json)) });
    const body = await response.text();
    return { status: response.status, headers: response.headers, text: body, json: body.startsWith("{") ? JSON.parse(body) : null };
  };

  return { url: server.url, call, logIn, as, scoutId, ...memory, saved, deleted, close: () => (server.close(), scoutId.close()) };
};

export const jpeg = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])], { type: "image/jpeg" });

export const form = (data: unknown, files: { mainPhoto?: Blob; photos?: Blob[] } = {}) => {
  const result = new FormData();
  result.append("data", JSON.stringify(data));
  if (files.mainPhoto) result.append("mainPhoto", files.mainPhoto, "a.jpg");
  for (const photo of files.photos ?? []) result.append("photos", photo, "b.jpg");
  return result;
};
