import { createApp } from "./app.js";
import { readEnv } from "./config/env.js";
import { connectDatabase, disconnectDatabase } from "./database/connection.js";
import mongoose from "mongoose";

const env = readEnv(process.env);
const { port } = env;
mongoose.connection.on("error", () =>
  console.error("MongoDB connection error."),
);
let retry: NodeJS.Timeout | undefined;
function connect() {
  void connectDatabase(env).catch(() => {
    console.error("MongoDB connection unavailable. Retrying.");
    if (!shuttingDown) retry = setTimeout(connect, 5000).unref();
  });
}
const server = createApp(env).listen(port, () => {
  connect();
  console.info(`API listening on port ${port}`);
});

server.on("error", (error) => {
  console.error("HTTP server error", error);
  process.exitCode = 1;
});

let shuttingDown = false;
function shutdown(signal: NodeJS.Signals) {
  if (shuttingDown) return;
  shuttingDown = true;
  clearTimeout(retry);

  console.info(`Received ${signal}; closing HTTP server`);
  const deadline = setTimeout(() => {
    console.error("HTTP shutdown timed out");
    server.closeAllConnections();
    process.exitCode = 1;
  }, 10_000);
  deadline.unref();

  server.close((error) => {
    void disconnectDatabase()
      .catch(() => {
        console.error("MongoDB disconnection failed.");
        process.exitCode = 1;
      })
      .finally(() => clearTimeout(deadline));
    if (error) {
      console.error("HTTP shutdown failed", error);
      process.exitCode = 1;
    }
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
