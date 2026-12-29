import { createHash } from "node:crypto";
import express, { type Request, type RequestHandler, type Response } from "express";
import { EncryptJWT, jwtDecrypt, type JWTPayload } from "jose";
import * as oidc from "openid-client";
import type { Config } from "./config.ts";
import { readIdentity, type Identity } from "./identity.ts";

/**
 * Login through ScoutID (Keycloak, OpenID Connect). The server handles all of it: the browser only
 * holds an encrypted cookie that scripts can't read, and nothing is stored here between requests.
 */

/** How long before someone has to pass by ScoutID again, which is also how old their roles can be. */
const SESSION_SECONDS = 8 * 60 * 60;
/** How long someone can take to log in. Longer than ScoutID's login page itself usually stays valid. */
const LOGIN_SECONDS = 60 * 60;
const SCOPE = "openid profile email scoutnet-memberships";
/** Browsers drop cookies above 4096 bytes. */
const MAX_COOKIE = 3800;

const isLocal = (url: URL) => ["localhost", "127.0.0.1"].includes(url.hostname);

export const createLogin = (config: Pick<Config, "publicUrl" | "sessionSecret" | "scoutId" | "admins">) => {
  const { publicUrl, scoutId, admins } = config;
  const secure = publicUrl.protocol === "https:";
  if (!secure && !isLocal(publicUrl)) throw new Error("PUBLIC_URL must start with https://");

  // --- Encrypted cookies -------------------------------------------------------------

  const key = createHash("sha256").update(config.sessionSecret).digest();
  // The __Host- prefix makes browsers refuse the cookie from any other address, including subdomains.
  const names = { session: secure ? "__Host-session" : "session", login: secure ? "__Host-login" : "login" };
  type Kind = keyof typeof names;
  const cookieOptions = { httpOnly: true, secure, sameSite: "lax", path: "/" } as const;

  const seal = (kind: Kind, content: JWTPayload, seconds: number): Promise<string> =>
    new EncryptJWT(content)
      .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
      .setAudience(kind)
      .setExpirationTime(Math.floor(Date.now() / 1000) + seconds)
      .encrypt(key);

  const open = async (kind: Kind, req: Request): Promise<JWTPayload | null> => {
    const prefix = `${names[kind]}=`;
    const value = (req.headers.cookie ?? "").split("; ").find((c) => c.startsWith(prefix))?.slice(prefix.length);
    if (!value) return null;
    try {
      const options = { audience: kind, keyManagementAlgorithms: ["dir"], contentEncryptionAlgorithms: ["A256GCM"] };
      return (await jwtDecrypt(value, key, options)).payload;
    } catch {
      return null;
    }
  };

  const setCookie = (res: Response, kind: Kind, value: string, seconds: number) =>
    res.cookie(names[kind], value, { ...cookieOptions, maxAge: seconds * 1000 });
  const clearCookie = (res: Response, kind: Kind) => res.clearCookie(names[kind], cookieOptions);

  // --- ScoutID -----------------------------------------------------------------------

  /** Looked up at the first login rather than at startup, so the site works even if ScoutID is down. */
  let provider: Promise<oidc.Configuration> | undefined;
  const getProvider = (): Promise<oidc.Configuration> => {
    if (!provider) {
      const issuer = new URL(scoutId.issuer);
      const execute = [oidc.enableNonRepudiationChecks];
      if (isLocal(issuer)) execute.push(oidc.allowInsecureRequests);
      provider = oidc.discovery(issuer, scoutId.clientId, scoutId.clientSecret, undefined, { execute, timeout: 10 });
      provider.catch(() => (provider = undefined));
    }
    return provider;
  };

  /** Only ever sends people to a page on this site. */
  const localPath = (value: unknown): string => {
    try {
      const url = new URL(typeof value === "string" ? value : "/", publicUrl);
      url.searchParams.delete("login"); // left over from a failed attempt
      if (url.origin === publicUrl.origin && !url.pathname.startsWith("/auth/")) return url.pathname + url.search;
    } catch {
      // not an address at all
    }
    return "/";
  };

  const endScoutIdSession = async (refreshToken: string) => {
    const endpoint = (await getProvider()).serverMetadata().end_session_endpoint;
    if (!endpoint) return;
    const body = new URLSearchParams({ client_id: scoutId.clientId, client_secret: scoutId.clientSecret, refresh_token: refreshToken });
    const response = await fetch(endpoint, { method: "POST", body, signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`status ${response.status}`);
  };

  // --- Addresses ---------------------------------------------------------------------

  const router = express.Router();
  router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  router.get("/login", async (req, res) => {
    let url: URL;
    const verifier = oidc.randomPKCECodeVerifier();
    const state = oidc.randomState();
    const nonce = oidc.randomNonce();
    try {
      url = oidc.buildAuthorizationUrl(await getProvider(), {
        redirect_uri: new URL("/auth/callback", publicUrl).href,
        scope: SCOPE,
        state,
        nonce,
        code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
        code_challenge_method: "S256",
      });
    } catch (error) {
      console.error("Could not reach ScoutID:", (error as Error).message);
      return res.redirect("/?login=failed");
    }
    setCookie(res, "login", await seal("login", { verifier, state, nonce, returnTo: localPath(req.query.returnTo) }, LOGIN_SECONDS), LOGIN_SECONDS);
    res.redirect(url.href);
  });

  router.get("/callback", async (req, res) => {
    const attempt = await open("login", req);
    clearCookie(res, "login");
    if (!attempt) return res.redirect("/?login=failed");
    try {
      const tokens = await oidc.authorizationCodeGrant(await getProvider(), new URL(req.originalUrl, publicUrl), {
        pkceCodeVerifier: String(attempt.verifier),
        expectedState: String(attempt.state),
        expectedNonce: String(attempt.nonce),
        idTokenExpected: true,
      });
      const identity = readIdentity({ ...tokens.claims() }, admins);
      if (!identity) throw new Error("the login has no member number");

      const session = { sub: identity.id, email: identity.email, admin: identity.isAdmin };
      let sealed = await seal("session", { ...session, refreshToken: tokens.refresh_token }, SESSION_SECONDS);
      if (sealed.length > MAX_COOKIE) sealed = await seal("session", session, SESSION_SECONDS);
      setCookie(res, "session", sealed, SESSION_SECONDS);
      res.redirect(localPath(attempt.returnTo));
    } catch (error) {
      console.error("Login failed:", (error as Error).name, (error as Error).message);
      res.redirect("/?login=failed");
    }
  });

  /** Logs out of ScoutID too, since many log in on computers that others use. */
  router.post("/logout", async (req, res) => {
    const session = await open("session", req);
    clearCookie(res, "session");
    if (typeof session?.refreshToken === "string") {
      try {
        await endScoutIdSession(session.refreshToken);
      } catch (error) {
        console.error("Could not end the ScoutID session:", (error as Error).message);
      }
    }
    res.status(204).end();
  });

  return {
    router,
    identify: async (req: Request): Promise<Identity | null> => {
      const session = await open("session", req);
      if (typeof session?.sub !== "string") return null;
      const email = typeof session.email === "string" ? session.email : "";
      return { id: session.sub, email, isAdmin: session.admin === true || admins.userIds.includes(session.sub) };
    },
    /** Refuses changes that another website tries to make through a logged-in visitor's browser. */
    sameSiteOnly: ((req, res, next) => {
      if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
      const from = req.get("sec-fetch-site");
      if (from === "same-origin" || (from === undefined && req.get("origin") === publicUrl.origin)) return next();
      res.status(403).json({ error: "Not allowed from another site" });
    }) satisfies RequestHandler,
  };
};

export type Login = ReturnType<typeof createLogin>;
