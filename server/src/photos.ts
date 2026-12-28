import { randomUUID } from "node:crypto";
import { BlobServiceClient, StorageSharedKeyCredential } from "@azure/storage-blob";
import type { DataConfig } from "./config.ts";
import { InvalidInput, cleanPhotoUrl } from "./listing.ts";

export interface PhotoStore {
  /** Saves a photo and returns its public address, without any key in it. */
  save(listingId: string, data: Buffer): Promise<string>;
  /** Deletes photos that belong to the listing. Addresses of anything else are ignored. */
  delete(listingId: string, urls: string[]): Promise<void>;
}

/** Looks at the file itself, since a file name or a stated type can say anything. */
export const photoType = (data: Buffer): "image/jpeg" | "image/png" => {
  if (data.length > 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "image/jpeg";
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  throw new InvalidInput("Photos must be JPEG or PNG");
};

/** The photo's file name, if it was uploaded for this listing. */
export const photoName = (listingId: string, url: string): string | null => {
  const name = decodeURIComponent(cleanPhotoUrl(url).split("/").pop() ?? "");
  return name.startsWith(`${listingId}_`) ? name : null;
};

export const createPhotoStore = (config: DataConfig["storage"]): PhotoStore => {
  const service = new BlobServiceClient(
    config.endpoint ?? `https://${config.account}.blob.core.windows.net`,
    new StorageSharedKeyCredential(config.account, config.key),
  );
  const container = service.getContainerClient(config.container);

  return {
    async save(listingId, data) {
      const blob = container.getBlockBlobClient(`${listingId}_${randomUUID()}`);
      await blob.uploadData(data, {
        blobHTTPHeaders: { blobContentType: photoType(data), blobCacheControl: "public, max-age=31536000, immutable" },
      });
      return cleanPhotoUrl(blob.url);
    },
    async delete(listingId, urls) {
      for (const url of urls) {
        const name = photoName(listingId, url);
        if (name) await container.getBlockBlobClient(name).deleteIfExists();
      }
    },
  };
};
