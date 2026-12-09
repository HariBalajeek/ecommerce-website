import { analyticsRoutes } from "../modules/commerce/analytics.js";
import { automationRoutes } from "../modules/commerce/automation.js";
import { siteAdminRoutes, publicSiteRoutes } from "../modules/commerce/site.js";
import { publicOrders, orderAdminRoutes } from "../modules/commerce/orders.js";
import {
  customerRoutes,
  customerAdminRoutes,
} from "../modules/commerce/customers.js";
import { inventoryRoutes } from "../modules/commerce/inventory.js";
import {
  catalogueRoutes,
  publicMediaRoutes,
} from "../modules/commerce/catalogue.js";
import { createMediaStorage } from "../modules/commerce/media-storage.js";
import mongoose from "mongoose";
import { Router } from "express";
import type { Environment } from "../config/env.js";
import { databaseReady } from "../database/connection.js";
import { accountRoutes } from "../modules/accounts/routes.js";
import { auditRoutes } from "../modules/administration/audit.js";
import {
  roleRoutes,
  permissionRoutes,
} from "../modules/administration/roles.js";
import { staffRoutes } from "../modules/administration/staff.js";
import { authenticate } from "../modules/auth/guards.js";
import { mailProvider, type MailProvider } from "../modules/auth/mail.js";
import { authRoutes } from "../modules/auth/routes.js";
import { HttpError } from "../shared/http.js";
import { failure, success } from "../shared/responses.js";

export function apiRoutes(
  env: Environment,
  mail: MailProvider | undefined = mailProvider(env),
) {
  const router = Router();
  const mediaStorage = createMediaStorage(env);
  router.use((_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });
  router.get("/health", async (_request, response) => {
    response.json(
      success({
        status: "ok",
        database: !env.MONGODB_URI
          ? "unconfigured"
          : (await databaseReady())
            ? "connected"
            : "unreachable",
      }),
    );
  });
  router.get("/ready", async (_request, response) => {
    if (!env.MONGODB_URI || !(await databaseReady())) {
      response
        .status(503)
        .json(failure("DATABASE_UNAVAILABLE", "Database is unavailable."));
      return;
    }
    response.json(success({ status: "ready", database: "connected" }));
  });

  router.use(
    [
      "/auth",
      "/account",
      "/staff",
      "/roles",
      "/permissions",
      "/audit",
      "/commerce",
      "/shop",
    ],
    (_request, _response, next) => {
      if (!env.MONGODB_URI || mongoose.connection.readyState !== 1)
        throw new HttpError(
          503,
          "DATABASE_UNAVAILABLE",
          "Database is unavailable.",
        );
      next();
    },
  );
  router.use("/auth", authRoutes(env, mail));
  const auth = authenticate(env);
  router.use("/account", auth, accountRoutes());
  router.use("/staff", auth, staffRoutes(env, mail));
  router.use("/roles", auth, roleRoutes());
  router.use("/permissions", auth, permissionRoutes());
  router.use("/audit", auth, auditRoutes());
  router.use(
    "/commerce",
    auth,
    catalogueRoutes(mediaStorage),
    inventoryRoutes(),
    customerAdminRoutes(),
    orderAdminRoutes(env),
    siteAdminRoutes(),
    automationRoutes(),
    analyticsRoutes(),
  );
  router.use("/shop/media", publicMediaRoutes(mediaStorage));
  router.use("/shop/account", customerRoutes(env));
  router.use("/shop", publicOrders(env), publicSiteRoutes(env));
  return router;
}
