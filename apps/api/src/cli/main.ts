import { readEnv } from "../config/env.js";
import { disconnectDatabase } from "../database/connection.js";
import { seedDemo } from "./demo.js";
import { bootstrap, initialize } from "./bootstrap.js";

try {
  const env = readEnv(process.env);
  if (process.argv[2] === "bootstrap") {
    const result = await bootstrap(env, {
      email: process.env.BOOTSTRAP_ADMIN_EMAIL,
      password: process.env.BOOTSTRAP_ADMIN_PASSWORD,
    });
    console.info(`Super Administrator ${result}.`);
  } else if (process.argv[2] === "seed") {
    await initialize(env);
    console.info("Indexes, permissions and default roles initialized.");
  } else if (process.argv[2] === "demo") {
    await seedDemo(env);
    console.info("Demonstration catalogue, store, and orders are ready.");
  } else {
    throw new Error("Unknown initialization mode.");
  }
} catch (error) {
  // Keep driver messages and connection strings out of CLI diagnostics.
  console.error(
    "Database initialization failed.",
    error instanceof Error ? error.name : "",
  );
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
