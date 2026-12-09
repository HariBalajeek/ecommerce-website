import { randomUUID } from "node:crypto";
import { link, mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Environment } from "../../config/env.js";
import { HttpError } from "../../shared/http.js";

export interface MediaStorage {
  put(key: string, bytes: Buffer): Promise<void>;
  read(key: string): Promise<Buffer | null>;
}

const keyPattern = /^[a-f0-9]{64}\.(png|jpg|webp)$/;
export function localMediaStorage(): MediaStorage {
  const directory = process.env.COMMERCE_MEDIA_DIR
    ? resolve(process.env.COMMERCE_MEDIA_DIR)
    : fileURLToPath(
        new URL("../../../../../.commerce-media/", import.meta.url),
      );
  function location(key: string) {
    if (!keyPattern.test(key)) throw new Error("Invalid storage key.");
    return join(directory, key);
  }
  return {
    async put(key, bytes) {
      const destination = location(key);
      await mkdir(directory, { recursive: true, mode: 0o700 });
      const staged = join(directory, `.upload-${randomUUID()}`);
      try {
        await writeFile(staged, bytes, { flag: "wx", mode: 0o600 });
        try {
          await link(staged, destination);
        } catch (error) {
          if (!(
            error instanceof Error &&
            "code" in error &&
            error.code === "EEXIST"
          ))
            throw error;
        }
      } finally {
        await unlink(staged).catch((error) => {
          if (!(
            error instanceof Error &&
            "code" in error &&
            error.code === "ENOENT"
          ))
            throw error;
        });
      }
    },
    async read(key) {
      try {
        return await readFile(location(key));
      } catch (error) {
        if (
          error instanceof Error &&
          "code" in error &&
          error.code === "ENOENT"
        )
          return null;
        throw error;
      }
    },
  };
}

const assetFolder = "ecommerce";

export function createMediaStorage(env: Environment): MediaStorage {
  if (env.NODE_ENV !== "production") return localMediaStorage();
  if (!env.cloudinary) throw new Error("Cloudinary configuration is missing.");
  const { cloudName, apiKey, apiSecret } = env.cloudinary;
  const uploadUrl = `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`;
  const deliveryUrl = `https://res.cloudinary.com/${cloudName}/image/upload/v1`;
  const authorization = `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}`;

  async function cloudinaryRequest(url: string, options?: RequestInit) {
    try {
      return await fetch(url, {
        ...options,
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw unavailable();
    }
  }

  return {
    async put(key, bytes) {
      if (!keyPattern.test(key)) throw new Error("Invalid storage key.");
      const extension = key.lastIndexOf(".");
      const hash = key.slice(0, extension);
      const format = key.slice(extension + 1);
      const form = new FormData();
      form.set("file", new Blob([new Uint8Array(bytes)]), key);
      form.set("asset_folder", assetFolder);
      form.set("public_id", `${assetFolder}/${hash}`);
      form.set("allowed_formats", format);
      form.set("overwrite", "false");
      const response = await cloudinaryRequest(uploadUrl, {
        method: "POST",
        headers: { authorization },
        body: form,
      });
      await response.body?.cancel().catch(() => {});
      if (!response.ok) throw unavailable();
    },
    async read(key) {
      if (!keyPattern.test(key)) throw new Error("Invalid storage key.");
      const response = await cloudinaryRequest(
        `${deliveryUrl}/${assetFolder}/${key}`,
      );
      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        if (response.status === 404) return null;
        throw unavailable();
      }
      try {
        return Buffer.from(await response.arrayBuffer());
      } catch {
        throw unavailable();
      }
    },
  };
}

function unavailable() {
  return new HttpError(
    502,
    "MEDIA_STORAGE_UNAVAILABLE",
    "Media storage is unavailable.",
  );
}
