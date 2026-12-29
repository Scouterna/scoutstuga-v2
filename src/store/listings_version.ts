import { atom } from "recoil";

/** Goes up every time a listing has been changed. Lists and open pages then load again. */
export const listingsVersion = atom({
  key: "listingsVersion",
  default: 0,
});
