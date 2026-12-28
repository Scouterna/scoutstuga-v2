import Accommodation from "../models/Accommodation";
import Location from "../models/Location";
import User from "../models/User";
import { imageResizer } from "./functions";

/** Logging in and out happens on the server, together with ScoutID. */
export const logIn = () => {
  const here = window.location.pathname + window.location.search;
  window.location.assign(`/auth/login?${new URLSearchParams({ returnTo: here })}`);
};

export const logOut = async () => {
  await fetch("/auth/logout", { method: "POST" });
  window.location.assign("/");
};

/** Everything the site reads or changes goes through our own server, which holds the keys and checks permissions. */

const request = (path: string, options: RequestInit = {}): Promise<Response> => fetch(`/api${path}`, options);

const sendJson = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

/** Runs a change and tells whether it worked, which is what the dialogs need to know. */
const succeeds = async (change: () => Promise<Response>): Promise<boolean> => {
  try {
    return (await change()).ok;
  } catch (e) {
    console.error(e);
    return false;
  }
};

export const getConfig = async (): Promise<{ mapsApiKey: string }> => (await request("/config")).json();

export const getMe = async (): Promise<User | null> => {
  const response = await request("/me");
  const { user } = response.ok ? await response.json() : { user: null };
  return user ? new User(user) : null;
};

export const searchAccommodations = async (query: URLSearchParams): Promise<Accommodation[]> => {
  const response = await request(`/accommodations?${query}`);
  if (!response.ok) throw new Error("Could not load the listings");
  return (await response.json()).accommodations.map(Accommodation.fromDbObject);
};

export const getAdminAccommodations = async (
  show: string,
  start: number
): Promise<{ accommodations: Accommodation[]; hasMore: boolean }> => {
  const response = await request(`/admin/accommodations?${new URLSearchParams({ show, start: start.toString() })}`);
  if (!response.ok) throw new Error("Could not load the listings");
  const result = await response.json();
  return { accommodations: result.accommodations.map(Accommodation.fromDbObject), hasMore: result.hasMore };
};

export const getAccommodation = async (id: string): Promise<Accommodation | null> => {
  const response = await request(`/accommodations/${encodeURIComponent(id)}`);
  return response.ok ? Accommodation.fromDbObject(await response.json()) : null;
};

export const getLocations = async (): Promise<Location[]> => {
  const response = await request("/locations");
  if (!response.ok) throw new Error("Could not load the locations");
  return (await response.json()).locations.map(Location.fromDbObject);
};

const listingForm = async (data: object, mainPhoto: File | undefined, photos: File[]): Promise<FormData> => {
  const form = new FormData();
  form.append("data", JSON.stringify(data));
  if (mainPhoto) form.append("mainPhoto", await imageResizer(mainPhoto));
  for (const photo of photos) form.append("photos", await imageResizer(photo));
  return form;
};

export const saveAccommodation = (listing: Accommodation, mainPhoto: File, photos: File[]): Promise<boolean> =>
  succeeds(async () => request("/accommodations", { method: "POST", body: await listingForm({ listing }, mainPhoto, photos) }));

/** Photos that are already saved are kept if they are still in the listing. New ones are uploaded. */
export const editAccommodation = (listing: Accommodation, mainPhoto: File | undefined, photos: File[]): Promise<boolean> =>
  succeeds(async () => {
    const keepPhotos = listing.photos.filter((photo) => !photo.startsWith("blob:"));
    const body = await listingForm({ listing, keepPhotos }, mainPhoto, photos);
    return request(`/accommodations/${encodeURIComponent(listing.id)}`, { method: "PUT", body });
  });

export const approveAccommodation = (id: string): Promise<boolean> =>
  succeeds(() => request(`/accommodations/${encodeURIComponent(id)}/approve`, { method: "POST" }));

export const setDeactivated = (id: string, deactivated: boolean): Promise<boolean> =>
  succeeds(() => request(`/accommodations/${encodeURIComponent(id)}/activation`, sendJson("POST", { deactivated })));

export const deleteAccommodation = (id: string): Promise<boolean> =>
  succeeds(() => request(`/accommodations/${encodeURIComponent(id)}`, { method: "DELETE" }));

/** Returns the member numbers of the listing's owners. */
export const getOwners = async (id: string): Promise<string[]> => {
  const response = await request(`/accommodations/${encodeURIComponent(id)}/owners`);
  if (!response.ok) throw new Error("Could not load the owners");
  return (await response.json()).owners.map((owner: { id: string }) => owner.id);
};

/** Adds an owner by member number or email. Returns their member number, or null if there is no such user. */
export const addOwner = async (id: string, user: string): Promise<string | null> => {
  const response = await request(`/accommodations/${encodeURIComponent(id)}/owners`, sendJson("POST", { user }));
  return response.ok ? (await response.json()).id : null;
};
