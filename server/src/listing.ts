/** The shape of a listing, and the rules for what a user may send in one. */

export interface Amenities {
  guests: number;
  bedrooms: number;
  beds: number;
  floorSpaces: number;
  kitchens: number;
  bathrooms: number[];
  kitchenEquipment: string;
  water: number;
  electricity: boolean;
  wifi: boolean;
  petsAllowed: boolean;
  partyAllowed: boolean;
  parking: boolean;
  handicapAdapted: boolean;
  publicBeach: boolean;
  campfire: boolean;
  showers: boolean;
  sauna: boolean;
  publicTransportDistance: number;
  groceryStoreDistance: number;
  otherAmenities: string[];
  more: string;
}

/** What the form can fill in. Everything else about a listing is decided by the server. */
export interface ListingFields {
  name: string;
  description: string;
  location: { lat: number; lng: number };
  region: number;
  type: number;
  amenities: Amenities;
  contactInfo: { name: string; phone: string; email: string; url: string; owner: string };
  surroundings: string;
  route: string;
  price: string;
}

export interface Listing extends ListingFields {
  id: string;
  approved: boolean;
  deactivated: boolean;
  edited: boolean;
  mainPhoto: string;
  photos: string[];
  /** Last change, in seconds. Set by the database. */
  _ts?: number;
}

export class InvalidInput extends Error {}

const REGIONS = 21;
const TYPES = 4;
const WATER_TYPES = 4;
const TOILET_TYPES = 2;

const record = (value: unknown, name: string): Record<string, unknown> => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new InvalidInput(`${name} is missing`);
  return value as Record<string, unknown>;
};

const text = (value: unknown, name: string, max: number, isRequired = false): string => {
  const result = value === undefined || value === null ? "" : value;
  if (typeof result !== "string") throw new InvalidInput(`${name} must be text`);
  if (isRequired && result.trim() === "") throw new InvalidInput(`${name} is missing`);
  if (result.length > max) throw new InvalidInput(`${name} is too long`);
  return result;
};

const amount = (value: unknown, name: string): number => {
  const result = value === undefined || value === null ? 0 : value;
  if (typeof result !== "number" || !Number.isFinite(result) || result < 0 || result > 1_000_000) {
    throw new InvalidInput(`${name} must be a number`);
  }
  return result;
};

const option = (value: unknown, name: string, count: number): number => {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value >= count) throw new InvalidInput(`${name} is not a valid choice`);
  return value;
};

const coordinate = (value: unknown, name: string, limit: number): number => {
  if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > limit) throw new InvalidInput(`${name} is not a valid position`);
  return value;
};

const items = <T>(value: unknown, name: string, max: number, read: (item: unknown) => T): T[] => {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > max) throw new InvalidInput(`${name} is not a valid list`);
  return value.map(read);
};

/** Picks out only the fields a user may set, so nobody can approve their own listing by adding a field. */
export const readListingFields = (input: unknown): ListingFields => {
  const listing = record(input, "listing");
  const amenities = record(listing.amenities, "amenities");
  const contact = record(listing.contactInfo, "contactInfo");
  const location = record(listing.location, "location");
  const flag = (name: string) => amenities[name] === true;

  return {
    name: text(listing.name, "name", 200, true),
    description: text(listing.description, "description", 20_000),
    location: { lat: coordinate(location.lat, "lat", 90), lng: coordinate(location.lng, "lng", 180) },
    region: option(listing.region, "region", REGIONS),
    type: option(listing.type, "type", TYPES),
    amenities: {
      guests: amount(amenities.guests, "guests"),
      bedrooms: amount(amenities.bedrooms, "bedrooms"),
      beds: amount(amenities.beds, "beds"),
      floorSpaces: amount(amenities.floorSpaces, "floorSpaces"),
      kitchens: amount(amenities.kitchens, "kitchens"),
      bathrooms: items(amenities.bathrooms, "bathrooms", 50, (b) => option(b, "bathrooms", TOILET_TYPES)),
      kitchenEquipment: text(amenities.kitchenEquipment, "kitchenEquipment", 20_000),
      water: option(amenities.water, "water", WATER_TYPES),
      electricity: flag("electricity"),
      wifi: flag("wifi"),
      petsAllowed: flag("petsAllowed"),
      partyAllowed: flag("partyAllowed"),
      parking: flag("parking"),
      handicapAdapted: flag("handicapAdapted"),
      publicBeach: flag("publicBeach"),
      campfire: flag("campfire"),
      showers: flag("showers"),
      sauna: flag("sauna"),
      publicTransportDistance: amount(amenities.publicTransportDistance, "publicTransportDistance"),
      groceryStoreDistance: amount(amenities.groceryStoreDistance, "groceryStoreDistance"),
      otherAmenities: items(amenities.otherAmenities, "otherAmenities", 100, (a) => text(a, "otherAmenities", 200)),
      more: text(amenities.more, "more", 20_000),
    },
    contactInfo: {
      name: text(contact.name, "contact name", 200),
      phone: text(contact.phone, "contact phone", 200),
      email: text(contact.email, "contact email", 200),
      url: text(contact.url, "contact url", 500),
      owner: text(contact.owner, "contact owner", 200),
    },
    surroundings: text(listing.surroundings, "surroundings", 20_000),
    route: text(listing.route, "route", 20_000),
    price: text(listing.price, "price", 20_000),
  };
};

/** Older photo links have extra parameters after the address. Only the address itself is used. */
export const cleanPhotoUrl = (url: string): string => url.split("?")[0] ?? "";

/** The version of a listing that may leave the server: nothing extra in the photo links, no internal database fields. */
export const forClient = (listing: Listing): Listing => {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(listing)) if (!key.startsWith("_")) result[key] = value;
  return {
    ...(result as unknown as Listing),
    mainPhoto: cleanPhotoUrl(listing.mainPhoto ?? ""),
    photos: (listing.photos ?? []).map(cleanPhotoUrl),
  };
};

export const isPublic = (listing: Listing): boolean => listing.approved === true && listing.deactivated === false;
