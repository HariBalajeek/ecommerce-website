import { randomUUID } from "node:crypto";
import { link, mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export interface MediaStorage {
  put(key: string, bytes: Buffer): Promise<void>;
  read(key: string): Promise<Buffer>;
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
    read: (key) => readFile(location(key)),
  };
}
