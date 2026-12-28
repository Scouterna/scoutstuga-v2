import Accommodation from "../models/Accommodation";
import Resizer from "react-image-file-resizer";

export function typedKeys<T>(o: T): (keyof T)[] {
  return Object.keys(o as {}) as (keyof T)[];
}

const FEATURES = [
  "kitchen",
  "bathroom",
  "electricity",
  "water",
  "wifi",
  "pets",
  "party",
  "parking",
  "handicapAdapted",
  "publicBeach",
  "campfire",
  "showers",
  "sauna",
];

export const filtersToQuery = (filters: any): URLSearchParams => {
  const query = new URLSearchParams({ sort: filters.sortBy });
  const range = (name: string) => {
    const [min, max] = filters[name];
    if (max > 0) {
      query.set(`${name}Min`, min);
      query.set(`${name}Max`, max);
    }
  };
  const regions = filters.regions.flatMap((selected: boolean, index: number) => (selected ? [index] : []));
  const features = FEATURES.filter((feature) => filters[feature]);

  if (filters.general.trim() !== "") query.set("q", filters.general.trim());
  range("guests");
  range("beds");
  range("floorSpaces");
  if (filters.type > -1) query.set("type", filters.type);
  if (regions.length > 0) query.set("regions", regions.join(","));
  if (features.length > 0) query.set("features", features.join(","));
  if (filters.publicTransportDistance > 0) query.set("maxTransport", filters.publicTransportDistance);
  if (filters.groceryStoreDistance > 0) query.set("maxGrocery", filters.groceryStoreDistance);

  return query;
};

export const findAccommodation = (id: string, allLoadedAccommodations: Array<Accommodation>) => {
  let tempAccommodation = allLoadedAccommodations.filter((acc) => acc.id === id);
  if (tempAccommodation.length === 0) {
    return null;
  } else {
    return tempAccommodation[0];
  }
};

export const imageResizer = (file: File): Promise<File> => {
  const quality = file.size < 500000 ? 100 : 75;
  return new Promise<File>((resolve) => {
    Resizer.imageFileResizer(
      file,
      1880,
      1342,
      "JPEG",
      quality,
      0,
      (uri) => {
        if (uri instanceof File) {
          resolve(uri);
        }
      },
      "file"
    );
  });
};

export const createURLFriendlyString = (value: any) => {
  const decoratedCharsRegEx = /[\u0300-\u036f]/g;
  const specialCharsRegEx = /[^a-zA-Z0-9 ]/g;
  const stringWoDecoratedChars = (value as string).normalize("NFD").replace(decoratedCharsRegEx, "");
  const stringWoSpecialChars = stringWoDecoratedChars.replace(specialCharsRegEx, "").replaceAll(" ", "_");
  return stringWoSpecialChars;
};

export const correctUrl = (url: string) => {
  if (url.startsWith("http://") || url.startsWith("https://")) {
    return url;
  } else {
    return "http://" + url;
  }
};

export const prettierUrl = (url: string) => {
  if (url.startsWith("http://")) {
    return url.substring(7);
  } else if (url.startsWith("https://")) {
    return url.substring(8);
  } else {
    return url;
  }
};
