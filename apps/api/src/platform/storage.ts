import { S3Client } from "bun";
import { rm } from "node:fs/promises";
import { join } from "node:path";

// Blobs (source PDFs, page renders, element crops) by key. Private by design: the release gate in
// server.ts serves them, so neither store hands out public or presigned URLs.
export type BlobStore = {
  label: string;
  put(key: string, bytes: Uint8Array, type: string): Promise<void>;
  get(key: string): Promise<Uint8Array<ArrayBuffer> | null>;
  removePrefix?(prefix: string): Promise<void>;
};

export function fsStore(root: string): BlobStore {
  return {
    label: `disk (${root})`,
    async put(key, bytes) {
      await Bun.write(join(root, key), bytes);
    },
    async get(key) {
      const file = Bun.file(join(root, key));

      return (await file.exists()) ? file.bytes() : null;
    },
    async removePrefix(prefix) {
      if (!prefix || prefix.includes("..")) return;

      await rm(join(root, prefix), { recursive: true, force: true });
    },
  };
}

// Any S3-compatible bucket: Cloudflare R2, Google Cloud Storage (interop), MinIO, AWS S3.
export function s3Store(client: S3Client, bucket: string): BlobStore {
  return {
    label: `bucket ${bucket}`,
    async put(key, bytes, type) {
      await client.write(key, bytes, { type });
    },
    async get(key) {
      const file = client.file(key);

      return (await file.exists()) ? file.bytes() : null;
    },
    async removePrefix(prefix) {
      const listed = await client.list({ prefix });

      for (const entry of listed.contents ?? []) {
        await client.delete(entry.key);
      }
    },
  };
}

// S3_BUCKET switches to the bucket; Bun reads S3_ENDPOINT and the S3_* credentials itself.
export function storeFromEnv(env: Record<string, string | undefined>, dataDir: string): BlobStore {
  return env.S3_BUCKET ? s3Store(new S3Client(), env.S3_BUCKET) : fsStore(join(dataDir, "blobs"));
}
