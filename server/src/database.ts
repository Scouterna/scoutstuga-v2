import { CosmosClient, type Container } from "@azure/cosmos";
import type { DataConfig } from "./config.ts";
import type { Listing } from "./listing.ts";

export interface User {
  id: string;
  username: string;
  listings: string[];
  /** Left over from an earlier version. Has no effect: see `admins` in config.ts. */
  isAdmin?: boolean;
}

export interface Database {
  listings(): Promise<Listing[]>;
  listing(id: string): Promise<Listing | null>;
  createListing(listing: Listing): Promise<void>;
  /** Applies a change to the latest saved version, so two people saving at once can't undo each other. */
  updateListing(id: string, change: (current: Listing) => Listing): Promise<Listing | null>;
  deleteListing(id: string): Promise<void>;
  user(id: string): Promise<User | null>;
  users(): Promise<User[]>;
  createUser(user: User): Promise<void>;
  updateUser(id: string, change: (current: User) => User): Promise<User | null>;
  ping(): Promise<void>;
}

const LISTINGS_CACHE_MS = 30_000;
const MAX_ATTEMPTS = 5;

const statusOf = (error: unknown): number | undefined => {
  const code = (error as { code?: unknown }).code;
  return typeof code === "number" ? code : undefined;
};

export const createDatabase = (config: DataConfig["cosmos"]): Database => {
  const client = new CosmosClient({ endpoint: config.endpoint, key: config.key });
  const database = client.database(config.database);
  const listings = database.container("accommodations");
  const locations = database.container("locations");
  const users = database.container("users");

  let cache: { at: number; value: Promise<Listing[]> } | undefined;
  const changed = () => (cache = undefined);

  const read = async <T>(container: Container, id: string): Promise<{ value: T; etag: string } | null> => {
    const { resource, etag, statusCode } = await container.item(id).read();
    return statusCode === 404 || !resource ? null : { value: resource as T, etag };
  };

  const update = async <T extends { id: string }>(container: Container, id: string, change: (current: T) => T): Promise<T | null> => {
    for (let attempt = 1; ; attempt++) {
      const current = await read<T>(container, id);
      if (!current) return null;
      const next = change(current.value);
      try {
        await container.item(id).replace(next, { accessCondition: { type: "IfMatch", condition: current.etag } });
        return next;
      } catch (error) {
        if (statusOf(error) === 404) return null;
        if (statusOf(error) !== 412 || attempt === MAX_ATTEMPTS) throw error;
      }
    }
  };

  const remove = async (container: Container, id: string) => {
    try {
      await container.item(id).delete();
    } catch (error) {
      if (statusOf(error) !== 404) throw error;
    }
  };

  // Only the previous version reads the "locations" container. It is kept up to date so that we can switch back.
  const saveLocation = async ({ id, location }: Listing) => {
    await locations.items.upsert({ id, lat: location.lat, lng: location.lng });
  };

  return {
    listings() {
      if (!cache || Date.now() - cache.at > LISTINGS_CACHE_MS) {
        const value = listings.items.readAll<Listing>().fetchAll().then((r) => r.resources as Listing[]);
        const entry = { at: Date.now(), value };
        cache = entry;
        value.catch(() => {
          if (cache === entry) cache = undefined;
        });
      }
      return cache.value;
    },
    async listing(id) {
      return (await read<Listing>(listings, id))?.value ?? null;
    },
    async createListing(listing) {
      await listings.items.create(listing);
      changed();
      await saveLocation(listing);
    },
    async updateListing(id, change) {
      const result = await update(listings, id, change);
      changed();
      if (result) await saveLocation(result);
      return result;
    },
    async deleteListing(id) {
      await remove(listings, id);
      changed();
      await remove(locations, id);
    },
    async user(id) {
      return (await read<User>(users, id))?.value ?? null;
    },
    async users() {
      return (await users.items.readAll<User>().fetchAll()).resources as User[];
    },
    async createUser(user) {
      try {
        await users.items.create(user);
      } catch (error) {
        if (statusOf(error) !== 409) throw error; // signed in twice at the same moment
      }
    },
    updateUser: (id, change) => update(users, id, change),
    async ping() {
      await database.read();
    },
  };
};
