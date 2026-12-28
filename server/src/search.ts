import type { Amenities, Listing } from "./listing.ts";

/**
 * Search and sorting. There are a little over a hundred listings, so this filters them in memory
 * instead of building database queries from what visitors type.
 */

type Query = Record<string, unknown>;

const param = (query: Query, name: string): string => (typeof query[name] === "string" ? (query[name] as string) : "");

const numberParam = (query: Query, name: string): number | undefined => {
  const value = Number(param(query, name));
  return param(query, name) !== "" && Number.isFinite(value) ? value : undefined;
};

/** Choices in the filter panel, and what each one requires of a listing. */
const FEATURES: Record<string, (a: Amenities) => boolean> = {
  kitchen: (a) => a.kitchens > 0,
  bathroom: (a) => (a.bathrooms?.length ?? 0) > 0,
  water: (a) => typeof a.water === "number" && a.water !== 0,
  electricity: (a) => a.electricity === true,
  wifi: (a) => a.wifi === true,
  pets: (a) => a.petsAllowed === true,
  party: (a) => a.partyAllowed === true,
  parking: (a) => a.parking === true,
  handicapAdapted: (a) => a.handicapAdapted === true,
  publicBeach: (a) => a.publicBeach === true,
  campfire: (a) => a.campfire === true,
  showers: (a) => a.showers === true,
  sauna: (a) => a.sauna === true,
};

const byName = (a: Listing, b: Listing) => a.name.localeCompare(b.name, "sv", { numeric: true });
const byDate = (a: Listing, b: Listing) => (a._ts ?? 0) - (b._ts ?? 0);

export const searchListings = (listings: Listing[], query: Query): Listing[] => {
  const words = param(query, "q").trim().toLowerCase();
  const type = numberParam(query, "type");
  const regions = param(query, "regions").split(",").filter(Boolean).map(Number);
  const features = param(query, "features").split(",").filter((f) => Object.hasOwn(FEATURES, f));
  const maxTransport = numberParam(query, "maxTransport");
  const maxGrocery = numberParam(query, "maxGrocery");

  const inRange = (value: unknown, name: string): boolean => {
    const min = numberParam(query, `${name}Min`);
    const max = numberParam(query, `${name}Max`);
    if (min === undefined && max === undefined) return true;
    return typeof value === "number" && value >= (min ?? 0) && value <= (max ?? Infinity);
  };
  const atMost = (value: unknown, max: number | undefined): boolean => max === undefined || (typeof value === "number" && value <= max);

  const matches = (listing: Listing): boolean => {
    const a = listing.amenities;
    const c = listing.contactInfo;
    return (
      (words === "" || [listing.name, c?.name, c?.phone, c?.email, c?.url, c?.owner].some((v) => v?.toLowerCase().includes(words))) &&
      inRange(a.guests, "guests") &&
      inRange(a.beds, "beds") &&
      inRange(a.floorSpaces, "floorSpaces") &&
      (type === undefined || listing.type === type) &&
      (regions.length === 0 || regions.includes(listing.region)) &&
      features.every((f) => FEATURES[f]!(a)) &&
      atMost(a.publicTransportDistance, maxTransport) &&
      atMost(a.groceryStoreDistance, maxGrocery)
    );
  };

  const result = listings.filter(matches);
  switch (param(query, "sort")) {
    case "alphabetical_desc":
      return result.sort((a, b) => byName(b, a));
    case "date_desc":
      return result.sort((a, b) => byDate(b, a));
    case "date_asc":
      return result.sort(byDate);
    default:
      return result.sort(byName);
  }
};

/** The administrators' table: newest first, with the same four choices as before. */
export const adminListings = (listings: Listing[], show: string): Listing[] => {
  const filters: Record<string, (l: Listing) => boolean> = {
    unapproved: (l) => !l.approved,
    new: (l) => !l.approved && !l.edited,
    edited: (l) => !l.approved && l.edited,
    deactivated: (l) => l.deactivated,
  };
  const filter = Object.hasOwn(filters, show) ? filters[show]! : () => true;
  return listings.filter(filter).sort((a, b) => byDate(b, a));
};
