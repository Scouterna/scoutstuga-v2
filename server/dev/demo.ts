import { randomBytes, randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { createApp } from "../src/app.ts";
import { loadConfig } from "../src/config.ts";
import type { Listing } from "../src/listing.ts";
import { createLogin } from "../src/login.ts";
import { photoType, type PhotoStore } from "../src/photos.ts";
import { memoryDatabase } from "./memory.ts";

/**
 * Runs the real site with a real ScoutID login, but with made-up listings that only live in memory.
 * Nothing in Azure is needed or touched, and everything is reset when it stops.
 */

process.env.PUBLIC_URL ||= "http://localhost:8080";
process.env.SCOUTID_ISSUER ||= "https://dev1.id.scouterna.se/realms/scoutid";
process.env.SESSION_SECRET ||= randomBytes(32).toString("hex");
const config = loadConfig();

const names = ["Björkstugan", "Granliden", "Sjöboda", "Tallåsens lägerplats", "Ängsgården", "Örnnästet"];
const listings = names.map((name, i): Listing => ({
  id: `demo${i + 1}`,
  name,
  description: "En påhittad anläggning för att testa sidan.",
  approved: i !== 5,
  deactivated: false,
  edited: false,
  location: { lat: 57.5 + i * 0.9, lng: 13 + (i % 3) * 1.5 },
  region: [18, 6, 11, 14, 1, 9][i]!,
  type: i === 3 ? 1 : 0,
  mainPhoto: "/logo512.png",
  photos: ["/logo192.png"],
  amenities: {
    guests: 20 + i * 5, bedrooms: 2, beds: 12, floorSpaces: 8, kitchens: 1, bathrooms: [0], kitchenEquipment: "Spis och kylskåp",
    water: 2, electricity: true, wifi: i % 2 === 0, petsAllowed: true, partyAllowed: false, parking: true, handicapAdapted: false,
    publicBeach: i === 2, campfire: true, showers: true, sauna: i === 2, publicTransportDistance: 2, groceryStoreDistance: 5,
    otherAmenities: [], more: "",
  },
  contactInfo: { name: "Test Testsson", phone: "070-1740605", email: "test@example.org", url: "", owner: "Påhittade scoutkåren" },
  surroundings: "Skog och sjö",
  route: "Följ skyltarna",
  price: "500 kr per dygn",
  _ts: i + 1,
}));

/** Keeps uploaded photos inside the listing itself. */
const photos: PhotoStore = {
  save: async (id, data) => `data:${photoType(data)};name=${id}_${randomUUID()};base64,${data.toString("base64")}`,
  delete: async () => {},
};

createApp({
  database: memoryDatabase(listings, []).database,
  photos,
  login: createLogin(config),
  mapsApiKey: config.mapsApiKey,
  site: resolve(import.meta.dirname, "../../build"),
}).listen(config.port, () => console.log(`Demo with made-up listings: ${config.publicUrl.href}\nLogin through: ${config.scoutId.issuer}`));
