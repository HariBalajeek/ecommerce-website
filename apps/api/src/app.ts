import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import type { Environment } from "./config/env.js";
import type { MailProvider } from "./modules/auth/mail.js";
import { handleError, notFound } from "./middleware/errors.js";
import { apiRoutes } from "./routes/v1.js";
import { correlate } from "./shared/http.js";

export function createApp(env: Environment, mail?: MailProvider) {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(correlate);
  if (env.NODE_ENV !== "test")
    app.use(morgan(":method :status :response-time ms"));
  app.use(
    cors((request, callback) =>
      callback(null, {
        origin: env.corsOrigins,
        credentials:
          request.headers.origin === env.adminOrigin ||
          request.headers.origin === env.storefrontOrigin,
        exposedHeaders: ["X-Request-Id"],
      }),
    ),
  );
  app.use("/api/v1/commerce/media", express.json({ limit: "2.7mb" }));
  app.use(express.json({ limit: "100kb" }));
  app.use("/api/v1", apiRoutes(env, mail));
  app.use(notFound, handleError);
  return app;
}
