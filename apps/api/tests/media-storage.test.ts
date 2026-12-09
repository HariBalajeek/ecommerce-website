import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { readEnv } from "../src/config/env.js";
import { createMediaStorage } from "../src/modules/commerce/media-storage.js";

const key = `${"a".repeat(64)}.png`;
const bytes = Buffer.from("test asset bytes");
const production = {
  NODE_ENV: "production",
  ADMIN_ORIGIN: "https://commerce.example.test",
  MONGODB_URI: "mongodb+srv://db.example.test/",
  JWT_ACCESS_SECRET: "a".repeat(32),
  JWT_REFRESH_SECRET: "b".repeat(32),
};

test("production requires Cloudinary credentials", () => {
  assert.throws(() => readEnv(production), /requires CLOUDINARY_CLOUD_NAME/);
});

test("Cloudinary writes are scoped, authenticated and idempotent by key", async (t) => {
  const storage = createMediaStorage(
    readEnv({
      ...production,
      CLOUDINARY_CLOUD_NAME: "test-cloud",
      CLOUDINARY_API_KEY: "123",
      CLOUDINARY_API_SECRET: "test-only",
    }),
  );
  let readStatus = 200;
  const requests = t.mock.method(
    globalThis,
    "fetch",
    async (url: string, options: RequestInit) => {
      assert.equal(options.redirect, "error");
      if (options.method === "POST") {
        assert.equal(
          url,
          "https://api.cloudinary.com/v1_1/test-cloud/image/upload",
        );
        assert.equal(
          new Headers(options.headers).get("authorization"),
          `Basic ${Buffer.from("123:test-only").toString("base64")}`,
        );
        assert(options.body instanceof FormData);
        assert.equal(options.body.get("asset_folder"), "ecommerce");
        assert.equal(
          options.body.get("public_id"),
          `ecommerce/${"a".repeat(64)}`,
        );
        assert.equal(options.body.get("allowed_formats"), "png");
        assert.equal(options.body.get("overwrite"), "false");
        const file = options.body.get("file");
        assert(file instanceof File);
        assert.equal(file.name, key);
        assert.deepEqual(Buffer.from(await file.arrayBuffer()), bytes);
        return new Response(null, { status: 200 });
      }
      assert.equal(
        url,
        `https://res.cloudinary.com/test-cloud/image/upload/v1/ecommerce/${key}`,
      );
      assert.equal(new Headers(options.headers).has("authorization"), false);
      return new Response(readStatus === 200 ? new Uint8Array(bytes) : null, {
        status: readStatus,
      });
    },
  );

  await storage.put(key, bytes);
  assert.deepEqual(await storage.read(key), bytes);
  readStatus = 404;
  assert.equal(await storage.read(key), null);
  readStatus = 503;
  await assert.rejects(storage.read(key), {
    code: "MEDIA_STORAGE_UNAVAILABLE",
  });
  await assert.rejects(storage.read("../invalid.png"), /Invalid storage key/);
  assert.equal(requests.mock.callCount(), 4);
});

test("development continues to write and read media on disk", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "ecommerce-media-test-"));
  const previous = process.env.COMMERCE_MEDIA_DIR;
  process.env.COMMERCE_MEDIA_DIR = directory;
  t.after(async () => {
    if (previous === undefined) delete process.env.COMMERCE_MEDIA_DIR;
    else process.env.COMMERCE_MEDIA_DIR = previous;
    await rm(directory, { recursive: true, force: true });
  });
  const storage = createMediaStorage(readEnv({ NODE_ENV: "development" }));
  assert.equal(await storage.read(key), null);
  await storage.put(key, bytes);
  await storage.put(key, Buffer.from("different bytes"));
  assert.deepEqual(await storage.read(key), bytes);
});
