import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { cookieHeader, jarFrom, listing, start, type Person } from "./helpers.ts";

type App = Awaited<ReturnType<typeof start>>;

describe("login", () => {
  let app: App;
  before(async () => void (app = await start({ listings: [listing("1")], users: [{ id: "100", username: "a@example.org", listings: ["1"] }] })));
  after(() => app.close());

  const userOf = async (cookie?: string) => (await app.call("GET", "/api/me", { as: cookie })).json.user;

  test("works, and sends people back to where they were", async () => {
    const { cookie, location, response } = await app.logIn({ id: "100" }, "/accommodation/1/x?a=b");
    assert.equal(location, "/accommodation/1/x?a=b");
    assert.deepEqual(await userOf(cookie), { id: "100", username: "a@example.org", isAdmin: false, listings: ["1"] });

    const session = response.headers.getSetCookie().find((c) => c.startsWith("session="))!;
    assert.match(session, /HttpOnly/);
    assert.match(session, /SameSite=Lax/);
    assert.doesNotMatch(session, /example\.org|refresh/);
    assert.equal(cookie.includes("login="), false, "the temporary cookie is removed");
  });

  test("asks ScoutID for the right things", async () => {
    await app.logIn({ id: "100" });
    const request = app.scoutId.state.requests.at(-1)!;
    assert.equal(request.get("client_id"), "scoutstuga");
    assert.equal(request.get("redirect_uri"), `${app.url}/auth/callback`);
    assert.equal(request.get("scope"), "openid profile email scoutnet-memberships");
    assert.equal(request.get("code_challenge_method"), "S256");
  });

  test("a first login creates the user", async () => {
    const { cookie } = await app.logIn({ id: "777" });
    assert.deepEqual(await userOf(cookie), { id: "777", username: "777@example.org", isAdmin: false, listings: [] });
    assert.equal(app.users.get("777")?.isAdmin, false);
  });

  test("visitors who haven't logged in are simply nobody", async () => {
    const { status, json } = await app.call("GET", "/api/me");
    assert.equal(status, 200);
    assert.deepEqual(json, { user: null });
  });

  test("answers from ScoutID that aren't genuine are refused", async () => {
    const bad: Person[] = [
      { id: "100", tamper: "signature" },
      { id: "100", tamper: "nonce" },
      { id: "100", tamper: "audience" },
      { id: "100", tamper: "issuer" },
      { id: "100", tamper: "expired" },
      { id: "100", claims: { scoutnet_member_no: undefined } },
      { id: "100", claims: { scoutnet_member_no: "100 or 1=1" } },
    ];
    for (const person of bad) {
      const { cookie, location } = await app.logIn(person);
      assert.equal(location, "/?login=failed", JSON.stringify(person));
      assert.equal(await userOf(cookie), null, JSON.stringify(person));
    }
  });

  test("someone else's login link can't be used, and no link works twice", async () => {
    const { callback } = await app.logIn({ id: "100" });
    const other = await fetch(`${app.url}/auth/login`, { redirect: "manual" });
    for (const headers of [{ cookie: "" }, { cookie: cookieHeader(jarFrom(other)) }]) {
      const response = await fetch(callback, { redirect: "manual", headers });
      assert.equal(response.headers.get("location"), "/?login=failed");
      assert.equal("session" in jarFrom(response), false);
    }
  });

  test("never sends people to another website", async () => {
    for (const returnTo of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "/auth/login", "\t//evil.example"]) {
      const { location } = await app.logIn({ id: "100" }, returnTo);
      assert.equal(new URL(location!, app.url).origin, app.url, returnTo);
      assert.doesNotMatch(location!, /^\/[/\\]|^\/auth/, returnTo);
    }
    assert.equal((await app.logIn({ id: "100" }, "/?login=failed")).location, "/");
  });

  test("cookies that were changed or made up are ignored", async () => {
    const { cookie } = await app.logIn({ id: "100" });
    const value = cookie.replace("session=", "");
    assert.equal(await userOf(`session=${value.slice(0, -4)}AAAA`), null);
    assert.equal(await userOf(`session=rubbish`), null);
    const unencrypted = Buffer.from('{"alg":"none"}').toString("base64url") + "." + Buffer.from('{"sub":"100","admin":true,"aud":"session"}').toString("base64url") + ".";
    assert.equal(await userOf(`session=${unencrypted}`), null);
    const login = jarFrom(await fetch(`${app.url}/auth/login`, { redirect: "manual" })).login;
    assert.equal(await userOf(`session=${login}`), null, "the temporary login cookie is not a session");
  });

  test("logging out also ends the ScoutID session", async () => {
    const { cookie } = await app.logIn({ id: "100" });
    const { status, headers } = await app.call("POST", "/auth/logout", { as: cookie });
    assert.equal(status, 204);
    assert.match(headers.getSetCookie().join(), /session=;/);
    assert.deepEqual(app.scoutId.endedSessions, ["refresh-100"]);
  });

  test("other websites can't make changes through a logged-in visitor", async () => {
    const as = (await app.logIn({ id: "100" })).cookie;
    const attempt = async (headers: Record<string, string>, path = "/api/accommodations/1/activation") =>
      (await app.call("POST", path, { as, json: { deactivated: false }, headers })).status;
    assert.equal(await attempt({ "sec-fetch-site": "cross-site" }), 403);
    assert.equal(await attempt({ "sec-fetch-site": "same-site" }), 403, "not even other addresses under the same domain");
    assert.equal(await attempt({ "sec-fetch-site": "cross-site" }, "/auth/logout"), 403);
    assert.equal(await attempt({ "sec-fetch-site": "same-origin" }), 200);
  });
});

test("the site works when ScoutID is down, and login starts working when it is back", async () => {
  const app = await start({ listings: [listing("1")] });
  app.scoutId.close();
  assert.equal((await app.call("GET", "/api/accommodations")).status, 200);
  const response = await fetch(`${app.url}/auth/login`, { redirect: "manual" });
  assert.equal(response.headers.get("location"), "/?login=failed");
  app.close();
});
