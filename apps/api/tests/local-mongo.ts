import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { z } from "zod";

const port = z.coerce
  .number()
  .int()
  .min(1024)
  .max(65535)
  .parse(process.env.MONGO_LOCAL_PORT ?? "27028");
const dbPath = process.env.MONGO_LOCAL_DB_DIR
  ? resolve(process.env.MONGO_LOCAL_DB_DIR)
  : fileURLToPath(new URL("../../../.commerce-local/mongo/", import.meta.url));
await mkdir(dbPath, { recursive: true, mode: 0o700 });
const replica = await MongoMemoryReplSet.create({
  instanceOpts: [{ dbPath, port }],
  replSet: {
    name: "commerceLocal",
    count: 1,
    ip: "127.0.0.1",
    storageEngine: "wiredTiger",
  },
});
console.info(
  `Local MongoDB ready at mongodb://127.0.0.1:${port}/?replicaSet=commerceLocal`,
);
let stopped = false;
async function stop() {
  if (stopped) return;
  stopped = true;
  await replica.stop({ doCleanup: false, force: false });
}
process.once(
  "SIGINT",
  () =>
    void stop().catch(() => {
      process.exitCode = 1;
    }),
);
process.once(
  "SIGTERM",
  () =>
    void stop().catch(() => {
      process.exitCode = 1;
    }),
);
