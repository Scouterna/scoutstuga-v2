import { atom } from "recoil";
import Accommodation from "../models/Accommodation";

export const adminState = atom<{
  accommodations: Array<Accommodation>;
  hasMore: boolean;
}>({
  key: "adminState",
  default: {
    accommodations: [],
    hasMore: true,
  },
});
