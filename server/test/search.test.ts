import assert from "node:assert/strict";
import { test } from "node:test";
import { searchListings } from "../src/search.ts";
import { listing } from "./helpers.ts";

const amenities = listing("0").amenities;
const all = [
  listing("1", { name: "Örnnästet", region: 11, type: 0, amenities: { ...amenities, guests: 10, sauna: true } }),
  listing("2", { name: "Ängen", region: 10, type: 1, amenities: { ...amenities, guests: 60, water: 0, publicTransportDistance: 5000 } }),
  listing("3", { name: "Bäverhyddan", region: 18, type: 0, contactInfo: { ...listing("3").contactInfo, name: "Anna Berg" } }),
];
const search = (query: Record<string, unknown>) => searchListings(all, query).map((l) => l.id);

test("sorts in Swedish order by default", () => {
  assert.deepEqual(search({}), ["3", "2", "1"]);
  assert.deepEqual(search({ sort: "alphabetical_desc" }), ["1", "2", "3"]);
  assert.deepEqual(search({ sort: "date_desc" }), ["3", "2", "1"]);
  assert.deepEqual(search({ sort: "date_asc" }), ["1", "2", "3"]);
});

test("free text looks at the name and contact details, whatever the case", () => {
  assert.deepEqual(search({ q: "örn" }), ["1"]);
  assert.deepEqual(search({ q: "ANNA" }), ["3"]);
  assert.deepEqual(search({ q: "' OR 1=1 --" }), []);
});

test("filters are combined, also with several regions", () => {
  assert.deepEqual(search({ regions: "11,10" }), ["2", "1"]);
  assert.deepEqual(search({ regions: "11,10", type: "1" }), ["2"]);
  assert.deepEqual(search({ guestsMin: "0", guestsMax: "15" }), ["1"]);
  assert.deepEqual(search({ features: "sauna,water" }), ["1"]);
  assert.deepEqual(search({ features: "water" }), ["3", "1"]);
  assert.deepEqual(search({ maxTransport: "1000" }), ["3", "1"]);
});

test("unknown or odd parameters are harmless", () => {
  assert.equal(search({ features: "constructor,__proto__", type: "abc", guestsMin: ["1"], q: { a: 1 } }).length, 3);
});
