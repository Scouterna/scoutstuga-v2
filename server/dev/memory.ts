import type { Database, User } from "../src/database.ts";
import type { Listing } from "../src/listing.ts";

/** A database that only lives in memory, for tests and for trying the site out. */
export const memoryDatabase = (listings: Listing[], users: User[]) => {
  const l = new Map(listings.map((x) => [x.id, structuredClone(x)]));
  const u = new Map(users.map((x) => [x.id, structuredClone(x)]));
  const database: Database = {
    listings: async () => structuredClone([...l.values()]),
    listing: async (id) => structuredClone(l.get(id) ?? null),
    createListing: async (x) => void l.set(x.id, structuredClone(x)),
    updateListing: async (id, change) => {
      const current = l.get(id);
      if (!current) return null;
      l.set(id, change(structuredClone(current)));
      return structuredClone(l.get(id)!);
    },
    deleteListing: async (id) => void l.delete(id),
    user: async (id) => structuredClone(u.get(id) ?? null),
    users: async () => structuredClone([...u.values()]),
    createUser: async (x) => void u.set(x.id, structuredClone(x)),
    updateUser: async (id, change) => {
      const current = u.get(id);
      if (!current) return null;
      u.set(id, change(structuredClone(current)));
      return u.get(id)!;
    },
    ping: async () => {},
  };
  return { database, listings: l, users: u };
};
