import mongoose from "mongoose";
import type { Environment } from "../config/env.js";

mongoose.set("bufferCommands", false);
let pending: Promise<unknown> | undefined;
export function connectDatabase(env: Environment) {
  if (!env.MONGODB_URI || mongoose.connection.readyState === 1)
    return Promise.resolve();
  if (!pending)
    pending = mongoose
      .connect(env.MONGODB_URI, {
        dbName: env.MONGODB_DB_NAME,
        maxPoolSize: env.MONGODB_POOL_SIZE,
        minPoolSize: 0,
        serverSelectionTimeoutMS: 5000,
        waitQueueTimeoutMS: 5000,
        autoIndex: false,
        autoCreate: false,
      })
      .finally(() => {
        pending = undefined;
      });
  return pending;
}

export async function databaseReady() {
  try {
    if (mongoose.connection.readyState !== 1 || !mongoose.connection.db)
      return false;
    await mongoose.connection.db.command({ ping: 1 }, { timeoutMS: 1500 });
    return true;
  } catch {
    return false;
  }
}

export function disconnectDatabase() {
  return mongoose.disconnect();
}
export function transaction<T>(
  action: (session: mongoose.mongo.ClientSession) => Promise<T>,
) {
  return mongoose.connection.transaction(action);
}
