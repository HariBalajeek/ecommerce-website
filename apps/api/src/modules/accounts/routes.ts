import { Router } from "express";
import { z } from "zod";
import { transaction } from "../../database/connection.js";
import { Session, User, UserPreference } from "../../database/models.js";
import { actor, idSchema, missing, parse } from "../../shared/http.js";
import { success } from "../../shared/responses.js";
import { profileFields } from "../administration/staff.js";
import { audit, staffProfile } from "./records.js";

const widget = z.enum([
  "metrics",
  "revenue",
  "status",
  "orders",
  "activity",
  "stock",
  "actions",
]);
const key = z
  .string()
  .regex(/^[a-zA-Z0-9_-]{1,64}$/)
  .refine(
    (value) => !["__proto__", "constructor", "prototype"].includes(value),
  );
const appearance = z
  .object({
    theme: z.enum(["light", "dark", "system"]),
    motion: z.enum(["system", "reduce", "full"]),
    sidebar: z.enum(["expanded", "collapsed"]),
    density: z.enum(["comfortable", "compact"]),
    pageSize: z.union([
      z.literal(5),
      z.literal(10),
      z.literal(20),
      z.literal(50),
    ]),
    tables: z.record(
      key,
      z
        .object({
          columnVisibility: z.record(key, z.boolean()),
          columnSizing: z.record(key, z.number().min(48).max(600)),
        })
        .strict(),
    ),
    widgets: z
      .object({ order: z.array(widget).max(7), hidden: z.array(widget).max(7) })
      .strict(),
  })
  .strict();
const prefs = z
  .object({
    appearance: appearance.optional(),
    securityNotifications: z.boolean().optional(),
  })
  .strict();

export function accountRoutes() {
  const router = Router();
  router.patch("/profile", async (request, response) => {
    const fields = parse(
      profileFields
        .pick({ firstName: true, lastName: true, phone: true, imageRef: true })
        .partial()
        .strict(),
      request.body,
    );
    const id = actor(request).id;
    const result = await transaction(async (session) => {
      const user = await User.findOneAndUpdate(
        { _id: id, status: "active" },
        { $set: fields },
        { returnDocument: "after", runValidators: true, session },
      );
      if (!user) throw missing();
      await audit(
        request,
        "account.profile.update",
        "user",
        id,
        `Changed: ${Object.keys(fields).join(", ")}`,
        session,
      );
      return staffProfile(user);
    });
    response.json(success(result));
  });

  router.get("/preferences", async (request, response) => {
    const entry = await UserPreference.findOne({ user: actor(request).id });
    response.json(
      success({
        appearance: entry?.appearance ?? null,
        securityNotifications: entry?.securityNotifications ?? true,
      }),
    );
  });
  router.put("/preferences", async (request, response) => {
    const fields = parse(prefs, request.body);
    const id = actor(request).id;
    const result = await transaction(async (session) => {
      const entry = await UserPreference.findOneAndUpdate(
        { user: id },
        { $set: fields },
        { upsert: true, returnDocument: "after", runValidators: true, session },
      );
      if (fields.securityNotifications !== undefined)
        await audit(
          request,
          "account.security-preferences.update",
          "user",
          id,
          undefined,
          session,
        );
      return {
        appearance: entry?.appearance ?? null,
        securityNotifications: entry?.securityNotifications ?? true,
      };
    });
    response.json(success(result));
  });

  router.get("/sessions", async (request, response) => {
    const current = actor(request);
    const records = await Session.find({
      user: current.id,
      expiresAt: { $gt: new Date() },
      revokedAt: null,
    }).sort({ lastActivity: -1 });
    response.json(
      success(
        records.map((record) => ({
          id: record.id,
          device: record.device,
          createdAt: record.createdAt,
          lastActivity: record.lastActivity,
          expiresAt: record.expiresAt,
          current: record.id === current.sessionId,
        })),
      ),
    );
  });

  router.post("/sessions/revoke", async (request, response) => {
    const { scope, id } = parse(
      z.discriminatedUnion("scope", [
        z.object({ scope: z.literal("one"), id: idSchema }).strict(),
        z
          .object({
            scope: z.enum(["other", "all"]),
            id: z.undefined().optional(),
          })
          .strict(),
      ]),
      request.body,
    );
    const current = actor(request);
    const filter = {
      user: current.id,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
      ...(scope === "one"
        ? { _id: id }
        : scope === "other"
          ? { _id: { $ne: current.sessionId } }
          : {}),
    };
    const count = await transaction(async (session) => {
      const result = await Session.updateMany(filter, {
        $set: { revokedAt: new Date() },
      }).session(session);
      if (!result.matchedCount && scope === "one") throw missing();
      await audit(
        request,
        "session.revoke",
        "user",
        current.id,
        `Revoked ${result.modifiedCount} sessions`,
        session,
      );
      return result.modifiedCount;
    });
    response.json(success({ count }));
  });
  return router;
}
