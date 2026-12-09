import { automate } from "./automation.js";
import { Router, type Request, type CookieOptions } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type { Environment } from "../../config/env.js";
import {
  emailSchema,
  forbidden,
  idSchema,
  invalid,
  missing,
  pageSchema,
  parse,
  passwordSchema,
  rawPasswordSchema,
  regexText,
  unauthorized,
} from "../../shared/http.js";
import { success } from "../../shared/responses.js";
import { hashPassword, checkPassword, digest, token } from "../auth/crypto.js";
import { requirePermissions } from "../auth/guards.js";
import { transaction } from "../../database/connection.js";
import { address, title } from "./contracts.js";
import { Customer, CustomerSession, Order } from "./models.js";
import { auditCommerce, csvCell, row } from "./shared.js";

const customerFields = z.object({ firstName: title, lastName: title });
const cookieOptions = (env: Environment): CookieOptions => ({
  httpOnly: true,
  secure:
    env.NODE_ENV === "production" ||
    env.storefrontOrigin.startsWith("https://"),
  sameSite: "strict",
  path: "/api/v1/shop",
});
const cookieName = (env: Environment) =>
  cookieOptions(env).secure ? "__Secure-shop_session" : "shop_session";
const hashToken = (env: Environment, raw: string) =>
  digest(env.JWT_REFRESH_SECRET ?? "", "customer-session", raw);
function readCookie(request: Request, env: Environment) {
  const name = `${cookieName(env)}=`;
  return request
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(name))
    ?.slice(name.length);
}
export async function customerIdentity(
  request: Request,
  env: Environment,
  required = false,
) {
  const raw = readCookie(request, env);
  const session =
    raw && /^[A-Za-z0-9_-]{43}$/.test(raw)
      ? await CustomerSession.findOne({
          digest: hashToken(env, raw),
          expiresAt: { $gt: new Date() },
        })
      : null;
  const user = session
    ? await Customer.findOne({ _id: session.customer, active: true })
    : null;
  if (!user && required) throw unauthorized();
  return user;
}
export function shopMutation(
  env: Environment,
): import("express").RequestHandler {
  return (request, _response, next) => {
    if (
      request.get("origin") !== env.storefrontOrigin ||
      request.get("x-shop-request") !== "1"
    )
      throw forbidden();
    next();
  };
}
function profile(user: InstanceType<typeof Customer>) {
  return {
    id: user.id as string,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    addresses: user.addresses as z.infer<typeof address>[],
  };
}
let dummy: Promise<string> | undefined;
export function customerRoutes(env: Environment) {
  const router = Router();
  const mutation = shopMutation(env);
  const limited = rateLimit({
    windowMs: 15 * 60_000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_request, response) => {
      response.status(429).json({
        success: false,
        error: { code: "RATE_LIMIT", message: "Try again later." },
      });
    },
  });
  router.post("/register", mutation, limited, async (request, response) => {
    const { password, ...data } = parse(
      customerFields
        .extend({ email: emailSchema, password: passwordSchema })
        .strict(),
      request.body,
    );
    const passwordHash = await hashPassword(password);
    const user = await transaction(async (session) => {
      const created = await new Customer({
        ...data,
        passwordHash,
        active: true,
      }).save({ session });
      await automate(
        {
          trigger: "customer-registered",
          key: created.id,
          customer: created.id,
          values: { group: created.groups },
        },
        session,
      );
      return created;
    });
    response.status(201).json(success(profile(user)));
  });
  router.post("/login", mutation, limited, async (request, response) => {
    const data = parse(
      z.object({ email: emailSchema, password: rawPasswordSchema }).strict(),
      request.body,
    );
    const user = await Customer.findOne({ email: data.email }).select(
      "+passwordHash",
    );
    dummy ??= hashPassword(token());
    const ok = await checkPassword(
      user?.passwordHash ?? (await dummy),
      data.password,
    );
    if (!ok || !user?.passwordHash || !user.active) throw invalid();
    const raw = token();
    const previous = readCookie(request, env);
    await transaction(async (session) => {
      if (previous)
        await CustomerSession.deleteOne({
          digest: hashToken(env, previous),
        }).session(session);
      await new CustomerSession({
        customer: user.id,
        digest: hashToken(env, raw),
        expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_EXPIRY),
      }).save({ session });
    });
    response
      .cookie(cookieName(env), raw, {
        ...cookieOptions(env),
        maxAge: env.REFRESH_TOKEN_EXPIRY,
      })
      .json(success(profile(user)));
  });
  router.post("/logout", mutation, async (request, response) => {
    const raw = readCookie(request, env);
    if (raw) await CustomerSession.deleteOne({ digest: hashToken(env, raw) });
    response
      .clearCookie(cookieName(env), cookieOptions(env))
      .json(success({ signedOut: true }));
  });
  router.get("/me", async (request, response) => {
    const user = await customerIdentity(request, env, true);
    if (!user) throw unauthorized();
    response.json(success(profile(user)));
  });
  router.put("/me", mutation, async (request, response) => {
    const user = await customerIdentity(request, env, true);
    if (!user) throw unauthorized();
    const input = parse(
      customerFields.extend({ addresses: z.array(address).max(15) }).strict(),
      request.body,
    );
    user.set(input);
    await user.save();
    response.json(success(profile(user)));
  });
  return router;
}

export function customerAdminRoutes() {
  const router = Router();
  const list = pageSchema
    .extend({
      active: z.enum(["true", "false"]).optional(),
      group: z.string().max(100).optional(),
    })
    .strict();
  router.get(
    "/customers",
    requirePermissions("customers.read"),
    async (request, response) => {
      const input = parse(list, request.query);
      const text = regexText(input.search);
      const filter = {
        ...(input.active !== undefined && { active: input.active === "true" }),
        ...(input.group && { groups: input.group }),
        ...(input.search && {
          $or: [{ email: text }, { firstName: text }, { lastName: text }],
        }),
      };
      const [items, total] = await Promise.all([
        Customer.find(filter)
          .sort({ createdAt: -1, _id: -1 })
          .skip((input.page - 1) * input.pageSize)
          .limit(input.pageSize)
          .lean(),
        Customer.countDocuments(filter),
      ]);
      response.json(
        success({
          items: items.map(row),
          total,
          page: input.page,
          pageSize: input.pageSize,
        }),
      );
    },
  );
  router.get(
    "/customers/export",
    requirePermissions("customers.read", "customers.export"),
    async (_request, response) => {
      const customers = await Customer.find().limit(5000).sort({ _id: 1 });
      response
        .attachment("customers.csv")
        .type("text/csv")
        .send(
          [
            "firstName,lastName,email,active",
            ...customers.map((user) =>
              [user.firstName, user.lastName, user.email, String(user.active)]
                .map(csvCell)
                .join(","),
            ),
          ].join("\r\n"),
        );
    },
  );
  router.get(
    "/customers/:id",
    requirePermissions("customers.read"),
    async (request, response) => {
      const id = parse(idSchema, request.params.id);
      const user = await Customer.findById(id).lean();
      if (!user) throw missing();
      const [orders, lifetime] = await Promise.all([
        Order.find({ customer: id })
          .select("number status paymentStatus total currency createdAt")
          .sort({ createdAt: -1 })
          .limit(50)
          .lean(),
        Order.aggregate<{ _id: string; net: number }>([
          {
            $match: {
              customer: id,
              paymentStatus: {
                $in: ["paid", "partially-refunded", "refunded"],
              },
              status: { $ne: "cancelled" },
            },
          },
          {
            $group: {
              _id: "$currency",
              net: { $sum: { $subtract: ["$total", "$refunded"] } },
            },
          },
        ]),
      ]);
      response.json(
        success({
          customer: row(user),
          orders: orders.map(row),
          lifetime: lifetime.map((item) => ({
            currency: item._id,
            net: item.net,
          })),
        }),
      );
    },
  );
  router.put(
    "/customers/:id",
    requirePermissions("customers.update"),
    async (request, response) => {
      const id = parse(idSchema, request.params.id);
      const update = parse(
        customerFields
          .extend({
            active: z.boolean(),
            notes: z.string().max(3000),
            tags: z.array(title).max(30),
            groups: z.array(title).max(30),
            addresses: z.array(address).max(15),
          })
          .strict(),
        request.body,
      );
      const result = await transaction(async (session) => {
        const user = await Customer.findByIdAndUpdate(
          id,
          { $set: update },
          { returnDocument: "after", session },
        ).lean();
        if (!user) throw missing();
        if (!update.active)
          await CustomerSession.deleteMany({ customer: id }).session(session);
        await auditCommerce(
          request,
          "customer.update",
          "customer",
          id,
          session,
        );
        return row(user);
      });
      response.json(success(result));
    },
  );
  return router;
}
