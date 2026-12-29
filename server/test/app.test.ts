import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { form, jpeg, listing, start } from "./helpers.ts";

type App = Awaited<ReturnType<typeof start>>;

const setup = () =>
  start({
    listings: [
      listing("1"),
      listing("2", { approved: false }),
      listing("3", { deactivated: true }),
      listing("4", { approved: false, edited: true }),
    ],
    users: [
      { id: "100", username: "owner@example.org", listings: ["1", "2", "3"], isAdmin: false },
      { id: "200", username: "other@example.org", listings: ["4"], isAdmin: false },
      // The isAdmin field in the database must not matter
      { id: "666", username: "fake@example.org", listings: [], isAdmin: true },
    ],
    adminIds: ["900"],
  });

describe("what visitors can see", () => {
  let app: App;
  before(async () => void (app = await setup()));
  after(() => app.close());

  test("only approved, active listings are listed", async () => {
    const { json } = await app.call("GET", "/api/accommodations");
    assert.deepEqual(json.accommodations.map((a: { id: string }) => a.id), ["1"]);
    const locations = await app.call("GET", "/api/locations");
    assert.deepEqual(locations.json.locations, [{ id: "1", lat: 59, lng: 18 }]);
  });

  test("listings that aren't public can't be opened, and look the same as ones that don't exist", async () => {
    for (const id of ["2", "3", "4", "nope"]) {
      const { status, json } = await app.call("GET", `/api/accommodations/${id}`);
      assert.equal(status, 404);
      assert.deepEqual(json, { error: "Not found" });
    }
    assert.equal((await app.call("GET", "/api/accommodations/1")).status, 200);
  });

  test("owners and administrators can open them", async () => {
    assert.equal((await app.call("GET", "/api/accommodations/2", { as: await app.as("100") })).status, 200);
    assert.equal((await app.call("GET", "/api/accommodations/2", { as: await app.as("200") })).status, 404);
    assert.equal((await app.call("GET", "/api/accommodations/2", { as: await app.as("5", true) })).status, 200);
  });

  test("no answer contains the extra parameters of older photo links, or internal database fields", async () => {
    const admin = await app.as("5", true);
    for (const path of ["/api/accommodations", "/api/accommodations/1", "/api/admin/accommodations", "/api/locations", "/api/config"]) {
      const { text } = await app.call("GET", path, { as: admin });
      assert.doesNotMatch(text, /EXTRA|\?|"_ts"/, path);
    }
  });
});

describe("administrators", () => {
  let app: App;
  before(async () => void (app = await setup()));
  after(() => app.close());

  test("being administrator in the database gives nothing", async () => {
    const as = await app.as("666");
    assert.equal((await app.call("GET", "/api/me", { as })).json.user.isAdmin, false);
    assert.equal((await app.call("GET", "/api/admin/accommodations", { as })).status, 403);
    assert.equal((await app.call("POST", "/api/accommodations/2/approve", { as })).status, 403);
  });

  test("they come from the ScoutID role or the settings", async () => {
    assert.equal((await app.call("GET", "/api/me", { as: await app.as("5", true) })).json.user.isAdmin, true);
    assert.equal((await app.call("GET", "/api/me", { as: await app.as("900") })).json.user.isAdmin, true);
  });
});

describe("changes", () => {
  let app: App;
  before(async () => void (app = await setup()));
  after(() => app.close());

  test("strangers and other users can't change anything", async () => {
    const before = structuredClone([...app.listings.values()]);
    const attempts: [string, string, object][] = [
      ["PUT", "/api/accommodations/1", { form: form({ listing: listing("1", { name: "Hacked" }) }) }],
      ["DELETE", "/api/accommodations/1", {}],
      ["POST", "/api/accommodations/1/activation", { json: { deactivated: true } }],
      ["POST", "/api/accommodations/1/approve", {}],
      ["POST", "/api/accommodations/1/owners", { json: { user: "200" } }],
      ["GET", "/api/accommodations/1/owners", {}],
    ];
    for (const [method, path, options] of attempts) {
      assert.equal((await app.call(method, path, options)).status, 401, `${method} ${path} as a stranger`);
      assert.equal((await app.call(method, path, { ...options, as: await app.as("200") })).status, 403, `${method} ${path} as another user`);
    }
    assert.equal((await app.call("POST", "/api/accommodations", { form: form({ listing: listing("x") }, { mainPhoto: jpeg() }) })).status, 401);
    assert.deepEqual([...app.listings.values()], before);
    assert.deepEqual(app.saved, []);
    assert.deepEqual(app.deleted, []);
  });

  test("owners can't approve their own listing, even by asking nicely", async () => {
    const as = await app.as("100");
    assert.equal((await app.call("POST", "/api/accommodations/2/approve", { as })).status, 403);
    const sent = { ...listing("2", { approved: true, edited: false }), id: "1", isAdmin: true, extra: "x" };
    const { status, json } = await app.call("PUT", "/api/accommodations/2", { as, form: form({ listing: sent, keepPhotos: [] }) });
    assert.equal(status, 200);
    assert.equal(json.id, "2");
    assert.equal(json.approved, false);
    assert.equal(json.edited, true);
    assert.equal(app.listings.get("2")?.approved, false);
    assert.equal("extra" in app.listings.get("2")!, false);
  });

  test("a new listing waits for approval and belongs to its creator", async () => {
    const as = await app.as("300");
    const { status, json } = await app.call("POST", "/api/accommodations", {
      as,
      form: form({ listing: { ...listing("1", { name: "Ny stuga", approved: true }) } }, { mainPhoto: jpeg(), photos: [jpeg(), jpeg()] }),
    });
    assert.equal(status, 201);
    assert.notEqual(json.id, "1");
    assert.equal(json.approved, false);
    assert.equal(json.photos.length, 2);
    assert.deepEqual(app.users.get("300")?.listings, [json.id]);
    assert.equal((await app.call("GET", `/api/accommodations/${json.id}`)).status, 404);

    assert.equal((await app.call("POST", `/api/accommodations/${json.id}/approve`, { as: await app.as("900") })).status, 200);
    assert.equal((await app.call("GET", `/api/accommodations/${json.id}`)).status, 200);
  });

  test("an administrator's listing is live directly", async () => {
    const { json } = await app.call("POST", "/api/accommodations", {
      as: await app.as("900"),
      form: form({ listing: listing("x") }, { mainPhoto: jpeg() }),
    });
    assert.equal(json.approved, true);
  });
});

describe("photos", () => {
  let app: App;
  before(async () => void (app = await setup()));
  after(() => app.close());

  test("editing keeps, removes and adds the right photos", async () => {
    const as = await app.as("100");
    const base = "https://x.blob.core.windows.net/photos/";
    const { json } = await app.call("PUT", "/api/accommodations/1", {
      as,
      form: form({ listing: listing("1"), keepPhotos: [`${base}1_1_b`, `${base}4_0_a`, "https://evil.example/x.jpg"] }, { photos: [jpeg()] }),
    });
    assert.equal(json.mainPhoto, `${base}1_0_main`);
    assert.deepEqual(json.photos, [`${base}1_1_b`, app.saved[0]], "other listings' photos and outside links are not let in");
    assert.deepEqual(app.deleted, ["1_0_a"]);
  });

  test("replacing the main photo deletes the old one only", async () => {
    app.deleted.length = 0;
    const as = await app.as("200");
    const base = "https://x.blob.core.windows.net/photos/";
    const { json } = await app.call("PUT", "/api/accommodations/4", {
      as,
      form: form({ listing: listing("4"), keepPhotos: [`${base}4_0_a`, `${base}4_1_b`] }, { mainPhoto: jpeg() }),
    });
    assert.equal(json.mainPhoto, app.saved.at(-1));
    assert.equal(json.photos.length, 2);
    assert.deepEqual(app.deleted, ["4_0_main"]);
  });

  test("files that aren't photos are refused before anything is saved", async () => {
    const as = await app.as("100");
    const count = app.saved.length;
    const html = new Blob(["<script>alert(1)</script>"], { type: "image/jpeg" });
    const { status } = await app.call("POST", "/api/accommodations", { as, form: form({ listing: listing("x") }, { mainPhoto: jpeg(), photos: [html] }) });
    assert.equal(status, 400);
    const big = new Blob([new Uint8Array([0xff, 0xd8, 0xff]), new Uint8Array(6 * 1024 * 1024)]);
    assert.equal((await app.call("POST", "/api/accommodations", { as, form: form({ listing: listing("x") }, { mainPhoto: big }) })).status, 400);
    assert.equal(app.saved.length, count);
  });

  test("bad form data is refused", async () => {
    const as = await app.as("100");
    const send = async (data: unknown) => (await app.call("PUT", "/api/accommodations/1", { as, form: form(data) })).status;
    assert.equal(await send(null), 400);
    assert.equal(await send({ listing: { ...listing("1"), name: "" } }), 400);
    assert.equal(await send({ listing: { ...listing("1"), region: 99 } }), 400);
    assert.equal(await send({ listing: { ...listing("1"), location: { lat: "59", lng: 18 } } }), 400);
    assert.equal(await send({ listing: { ...listing("1"), description: { $gt: "" } } }), 400);
  });
});

describe("owners and deleting", () => {
  let app: App;
  before(async () => void (app = await setup()));
  after(() => app.close());

  test("an owner can add a co-owner by number or email, without seeing the user list", async () => {
    const as = await app.as("100");
    assert.deepEqual((await app.call("GET", "/api/accommodations/1/owners", { as })).json, { owners: [{ id: "100" }] });
    assert.deepEqual((await app.call("POST", "/api/accommodations/1/owners", { as, json: { user: "Other@example.org " } })).json, { id: "200" });
    assert.deepEqual(app.users.get("200")?.listings, ["4", "1"]);
    assert.equal((await app.call("POST", "/api/accommodations/1/owners", { as, json: { user: "nobody@example.org" } })).status, 404);
    assert.equal((await app.call("POST", "/api/accommodations/1/owners", { as, json: { user: "" } })).status, 404);
  });

  test("owners can pause and restart a listing", async () => {
    const as = await app.as("100");
    assert.equal((await app.call("POST", "/api/accommodations/1/activation", { as, json: { deactivated: true } })).status, 200);
    assert.equal((await app.call("GET", "/api/accommodations/1")).status, 404);
    assert.equal((await app.call("POST", "/api/accommodations/1/activation", { as, json: { deactivated: false } })).status, 200);
    assert.equal((await app.call("GET", "/api/accommodations/1")).status, 200);
    assert.equal((await app.call("POST", "/api/accommodations/1/activation", { as, json: { deactivated: "yes" } })).status, 400);
  });

  test("deleting removes the listing, its photos and every owner's link to it", async () => {
    assert.equal((await app.call("DELETE", "/api/accommodations/1", { as: await app.as("200") })).status, 204);
    assert.equal(app.listings.has("1"), false);
    assert.deepEqual(app.deleted, ["1_0_main", "1_0_a", "1_1_b"]);
    assert.deepEqual(app.users.get("100")?.listings, ["2", "3"]);
    assert.deepEqual(app.users.get("200")?.listings, ["4"]);
  });
});

test("the administrators' table is paged and filtered", async () => {
  const app = await start({ listings: Array.from({ length: 23 }, (_, i) => listing(String(i + 1), { approved: i > 1, edited: i === 0 })) });
  const as = await app.as("5", true);
  const page = async (query: string) => (await app.call("GET", `/api/admin/accommodations?${query}`, { as })).json;
  const first = await page("start=0");
  assert.equal(first.accommodations.length, 10);
  assert.equal(first.accommodations[0].id, "23");
  assert.equal(first.hasMore, true);
  const last = await page("start=20");
  assert.equal(last.accommodations.length, 3);
  assert.equal(last.hasMore, false);
  assert.deepEqual((await page("show=new")).accommodations.map((a: { id: string }) => a.id), ["2"]);
  assert.deepEqual((await page("show=edited")).accommodations.map((a: { id: string }) => a.id), ["1"]);
  app.close();
});

test("one user can't make endless changes", async () => {
  const app = await start({ listings: [listing("1")], users: [{ id: "100", username: "", listings: ["1"] }], writeLimit: 3 });
  const attempt = async (id: string) =>
    (await app.call("POST", "/api/accommodations/1/activation", { as: await app.as(id), json: { deactivated: false } })).status;
  assert.deepEqual([await attempt("100"), await attempt("100"), await attempt("100"), await attempt("100")], [200, 200, 200, 429]);
  assert.equal(await attempt("200"), 403, "others are not affected");
  app.close();
});

test("only a test site is hidden from search engines", async () => {
  for (const [hideFromSearchEngines, expected] of [[true, "noindex, nofollow"], [undefined, null]] as const) {
    const app = await start({ listings: [listing("1")], hideFromSearchEngines });
    for (const path of ["/", "/api/accommodations", "/nope"]) {
      assert.equal((await app.call("GET", path)).headers.get("x-robots-tag"), expected, path);
    }
    app.close();
  }
});
