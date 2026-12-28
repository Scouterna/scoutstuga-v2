import { atom } from "recoil";
import Accommodation from "../models/Accommodation";

export const loadedAccommodations = atom<{
  accommodations: Array<Accommodation>;
}>({
  key: "loadedAccommodations",
  default: {
    accommodations: [],
  },
});
