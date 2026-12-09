import express from "express";
import { createApp } from "./app.js";
import { readEnv } from "./config/env.js";
import { connectDatabase } from "./database/connection.js";

const env = readEnv(process.env);
const api = createApp(env);
api.set("trust proxy", 1);

const app = express();
app.disable("x-powered-by");
app.use(async (_request, _response, next) => {
  try {
    await connectDatabase(env);
  } catch {
    // Let the existing readiness and database middleware report the outage.
    console.error("MongoDB connection unavailable.");
  }
  next();
});
app.use(api);

export default app;
