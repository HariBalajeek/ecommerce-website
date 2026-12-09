import { automate } from "./automation.js";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { Router, type Request } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type { ClientSession } from "mongoose";
import type { Environment } from "../../config/env.js";
import { transaction } from "../../database/connection.js";
import {
  conflict,
  forbidden,
  idSchema,
  missing,
  pageSchema,
  parse,
  regexText,
} from "../../shared/http.js";
import { success } from "../../shared/responses.js";
import { digest } from "../auth/crypto.js";
import { requirePermissions } from "../auth/guards.js";
import { quantity, sku } from "./contracts.js";
import { customerIdentity, shopMutation } from "./customers.js";
import {
  reserveOrder,
  restoreOrderLine,
  settleReservation,
} from "./inventory.js";
import {
  Customer,
  Order,
  Payment,
  Promotion,
  ReturnRequest,
  type OrderData,
} from "./models.js";
import {
  calculateQuote,
  catalogueLines,
  checkoutInput,
  claimCoupons,
  manualOrderInput,
  paymentProviders,
  quoteInput,
} from "./pricing.js";
import { auditCommerce, row, settings } from "./shared.js";

const matching = (left: string, right: string) =>
  /^[0-9a-f]{64}$/.test(left) &&
  /^[0-9a-f]{64}$/.test(right) &&
  timingSafeEqual(Buffer.from(left, "hex"), Buffer.from(right, "hex"));
const numberInput = z.string().regex(/^[A-Z0-9-]{5,40}$/);
const statuses = [
  "pending",
  "confirmed",
  "processing",
  "packed",
  "shipped",
  "delivered",
  "cancelled",
] as const;
const transitions: Record<string, string> = {
  confirmed: "processing",
  processing: "packed",
  packed: "shipped",
  shipped: "delivered",
};
type StoredOrder = InstanceType<typeof Order>;
type Checkout = z.infer<typeof checkoutInput>;
type CustomerRecord = InstanceType<typeof Customer>;

function orderProof(env: Environment, number: string, key: string) {
  return digest(
    env.JWT_REFRESH_SECRET ?? "",
    "order-tracking",
    `${number}:${key}`,
  );
}
async function ownedOrder(
  request: Request,
  env: Environment,
  session?: ClientSession,
) {
  const number = parse(numberInput, request.params.number);
  const order = await Order.findOne({ number })
    .select("+trackingDigest")
    .session(session ?? null);
  if (!order) throw missing();
  const customer = await customerIdentity(request, env);
  if (order.customer && customer?.id === order.customer) return order;
  const key = request.get("x-order-token");
  if (
    !order.customer &&
    key &&
    /^[A-Za-z0-9_-]{43}$/.test(key) &&
    matching(order.trackingDigest, orderProof(env, number, key))
  )
    return order;
  throw missing();
}
export function orderView(order: StoredOrder, administrative = false) {
  const data = order.toObject();
  const {
    checkoutKey,
    checkoutDigest,
    trackingDigest,
    notes,
    lines,
    tags,
    flagged,
    ...safe
  } = data;
  void checkoutKey;
  void checkoutDigest;
  void trackingDigest;
  return {
    ...row(safe),
    ...(administrative && { notes, tags, flagged }),
    lines: lines.map(({ unitCost, allocations, ...line }) => ({
      ...line,
      ...(administrative && { unitCost, allocations }),
    })),
  };
}

function event(order: StoredOrder, status: string, note?: string) {
  order.timeline = [
    ...order.timeline.slice(-199),
    { status, at: new Date(), ...(note ? { note } : {}) },
  ];
}

async function orderAutomation(
  order: StoredOrder,
  trigger:
    | "order-created"
    | "order-status-changed"
    | "payment-completed"
    | "return-requested",
  key: string,
  session: ClientSession,
) {
  await automate(
    {
      trigger,
      key: `${order.number}:${key}`,
      order: order.id,
      customer: order.customer ?? undefined,
      values: {
        amount: order.total,
        status: order.status,
        payment: order.paymentStatus,
        category: order.lines.flatMap((line) =>
          line.category ? [line.category] : [],
        ),
      },
    },
    session,
  );
}
async function existingCheckout(
  input: Checkout,
  fingerprint: string,
  env: Environment,
  session?: ClientSession,
) {
  const existing = await Order.findOne({ checkoutKey: input.key })
    .select("+checkoutDigest +trackingDigest")
    .session(session ?? null);
  if (!existing) return null;
  if (
    !matching(existing.checkoutDigest, fingerprint) ||
    !matching(
      existing.trackingDigest,
      orderProof(env, existing.number, input.proof),
    )
  )
    throw conflict("Checkout key was already used with different details.");
  return existing;
}

export async function checkout(
  env: Environment,
  input: Checkout,
  customer: CustomerRecord | null,
  manualRequest?: Request,
) {
  const manual = Boolean(manualRequest);
  const customerId = customer?.id ?? null;
  const { proof, ...sensitive } = input;
  const fingerprint = createHash("sha256")
    .update(JSON.stringify({ ...sensitive, identity: customerId, manual }))
    .digest("hex");
  const prior = await existingCheckout(input, fingerprint, env);
  if (prior) return prior;
  const number = `-${randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`;
  try {
    return await transaction(async (session) => {
      const replay = await existingCheckout(input, fingerprint, env, session);
      if (replay) return replay;
      const config = await settings(session);
      if (!manual && (config.maintenance || (!customer && !config.allowGuest)))
        throw forbidden();
      if (!config.paymentMethods.includes(input.method))
        throw conflict("Payment method is unavailable.");
      const lines = await catalogueLines(input.items, session, !manual);
      if (
        customer &&
        !(await Customer.exists({ _id: customer.id, active: true }).session(
          session,
        ))
      )
        throw forbidden();
      const quote = await calculateQuote(
        lines,
        input,
        config,
        customer?.groups ?? [],
        session,
      );
      const paymentStatus = paymentProviders[input.method].authorize(input);
      const orderNumber = config.orderPrefix + number;
      const status = paymentStatus === "failed" ? "pending" : "confirmed";
      if (status === "confirmed") {
        await reserveOrder(lines, orderNumber, session, config.allowBackorder);
        await claimCoupons(quote.codes, session);
      }
      const { shippingOptions, ...totals } = quote;
      void shippingOptions;
      const order = await new Order({
        ...totals,
        number: orderNumber,
        checkoutKey: input.key,
        checkoutDigest: fingerprint,
        trackingDigest: orderProof(env, orderNumber, proof),
        customer: customerId,
        email: customer?.email ?? input.email,
        address: input.address,
        lines,
        status,
        paymentStatus,
        method: input.method,
        timeline: [{ status, at: new Date() }],
        tracking: "",
        notes: "",
        refunded: 0,
        shippingKey: input.shipping ?? quote.shippingOptions[0]?.key,
      }).save({ session });
      await new Payment({
        order: order.id,
        key: `${orderNumber}:authorize`,
        kind: "charge",
        status: paymentStatus,
        amount: totals.total,
        method: input.method,
      }).save({ session });
      if (manualRequest)
        await auditCommerce(
          manualRequest,
          "order.create",
          "order",
          order.id,
          session,
        );
      await orderAutomation(order, "order-created", "created", session);
      if (paymentStatus === "paid")
        await orderAutomation(order, "payment-completed", "paid", session);
      return order;
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      const replay = await existingCheckout(input, fingerprint, env);
      if (replay) return replay;
    }
    throw error;
  }
}
export function publicOrders(env: Environment) {
  const router = Router();
  const origin = shopMutation(env);
  const limited = rateLimit({
    limit: 45,
    windowMs: 60_000,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  });
  router.post("/quote", origin, limited, async (request, response) => {
    const data = parse(quoteInput, request.body);
    const customer = await customerIdentity(request, env);
    const config = await settings();
    if (config.maintenance || (!customer && !config.allowGuest))
      throw forbidden();
    const lines = await catalogueLines(data.items);
    const quote = await calculateQuote(
      lines,
      data,
      config,
      customer?.groups ?? [],
    );
    response.json(
      success({
        ...quote,
        methods: config.paymentMethods,
        lines: lines.map(
          ({
            sku,
            name,
            variant,
            unitPrice,
            quantity,
            merchandise,
            image,
          }) => ({
            sku,
            name,
            variant,
            unitPrice,
            quantity,
            merchandise,
            image,
          }),
        ),
      }),
    );
  });
  router.post("/checkout", origin, limited, async (request, response) => {
    const input = parse(checkoutInput, request.body);
    const customer = await customerIdentity(request, env);
    const order = await checkout(env, input, customer);
    response.status(201).json(success(orderView(order)));
  });
  router.get("/orders", async (request, response) => {
    const user = await customerIdentity(request, env, true);
    if (!user) throw forbidden();
    const orders = await Order.find({ customer: user.id })
      .sort({ createdAt: -1, _id: -1 })
      .limit(100);
    response.json(success(orders.map((order) => orderView(order))));
  });
  router.get("/orders/:number", limited, async (request, response) => {
    const order = await ownedOrder(request, env);
    const returns = await ReturnRequest.find({ order: order.id })
      .select("status reason lines createdAt")
      .sort({ createdAt: -1 })
      .limit(40)
      .lean();
    response.json(success({ ...orderView(order), returns: returns.map(row) }));
  });
  router.post(
    "/orders/:number/retry",
    origin,
    limited,
    async (request, response) => {
      const input = parse(
        z
          .object({
            key: z.uuid(),
            simulateFailure: z.boolean().default(false),
          })
          .strict(),
        request.body,
      );
      const updated = await transaction(async (session) => {
        const order = await ownedOrder(request, env, session);
        const key = `${order.number}:retry:${input.key}`;
        const state = paymentProviders.mock.authorize(input);
        const previous = await Payment.findOne({ key }).session(session);
        if (previous) {
          if (previous.status !== state)
            throw conflict(
              "Payment retry key was reused with different details.",
            );
          return order;
        }
        if (
          order.status !== "pending" ||
          order.method !== "mock" ||
          order.paymentStatus !== "failed"
        )
          throw conflict("This order is not awaiting a payment retry.");
        const config = await settings(session);
        if (config.maintenance || !config.paymentMethods.includes("mock"))
          throw conflict("Mock checkout is currently unavailable.");
        if (state === "paid") {
          const current = await catalogueLines(
            order.lines.map(({ sku, quantity }) => ({ sku, quantity })),
            session,
          );
          if (
            current.some(
              (line, index) => line.unitPrice !== order.lines[index]?.unitPrice,
            )
          )
            throw conflict("A product price changed. Start a new checkout.");
          const customer = order.customer
            ? await Customer.findById(order.customer).session(session)
            : null;
          const quote = await calculateQuote(
            order.lines,
            {
              address: order.address,
              codes: order.codes,
              shipping: order.shippingKey,
            },
            config,
            customer?.groups ?? [],
            session,
          );
          if (
            quote.total !== order.total ||
            quote.currency !== order.currency ||
            quote.discount !== order.discount ||
            quote.tax !== order.tax ||
            quote.shipping !== order.shipping
          )
            throw conflict("Checkout terms changed. Start a new checkout.");
          await reserveOrder(
            order.lines,
            order.number,
            session,
            config.allowBackorder,
          );
          await claimCoupons(order.codes, session);
          order.markModified("lines");
          order.status = "confirmed";
          order.paymentStatus = "paid";
          event(order, "confirmed");
          await order.save({ session });
          await orderAutomation(order, "payment-completed", "paid", session);
          await orderAutomation(
            order,
            "order-status-changed",
            "confirmed",
            session,
          );
        } else {
          event(order, "payment-failed");
          await order.save({ session });
        }
        await new Payment({
          order: order.id,
          key,
          kind: "charge",
          status: state,
          amount: order.total,
          method: "mock",
        }).save({ session });
        return order;
      });
      response.json(success(orderView(updated)));
    },
  );
  router.post(
    "/orders/:number/returns",
    origin,
    limited,
    async (request, response) => {
      const input = parse(
        z
          .object({
            reason: z.string().trim().min(3).max(300),
            lines: z.array(z.object({ sku, quantity }).strict()).min(1).max(40),
          })
          .strict(),
        request.body,
      );
      const result = await transaction(async (session) => {
        const order = await ownedOrder(request, env, session);
        return requestReturn(order, input, session);
      });
      response.status(201).json(success(result));
    },
  );
  return router;
}

async function requestReturn(
  order: StoredOrder,
  input: { reason: string; lines: { sku: string; quantity: number }[] },
  session: ClientSession,
) {
  if (order.status !== "delivered")
    throw conflict("Only delivered orders can be returned.");
  const previous = await ReturnRequest.find({
    order: order.id,
    status: { $in: ["requested", "received"] },
  }).session(session);
  for (const item of input.lines) {
    const line = order.lines.find(
      (line) => line.sku === item.sku && line.physical,
    );
    const used = previous
      .flatMap((prior) => prior.lines as typeof input.lines)
      .filter((prior) => prior.sku === item.sku)
      .reduce((sum, prior) => sum + prior.quantity, 0);
    if (
      !line ||
      input.lines.filter((other) => other.sku === item.sku).length !== 1 ||
      item.quantity + used > line.quantity
    )
      throw conflict("Return quantity exceeds the eligible order units.");
  }
  const request = await new ReturnRequest({
    ...input,
    order: order.id,
    status: "requested",
  }).save({ session });
  event(order, "return-requested");
  await order.save({ session });
  await orderAutomation(order, "return-requested", request.id, session);
  return row(request.toObject());
}

async function refund(
  order: StoredOrder,
  refundAmount: number,
  key: string,
  session: ClientSession,
) {
  const previous = await Payment.findOne({ key }).session(session);
  if (previous) {
    if (previous.amount !== refundAmount)
      throw conflict("Refund key was reused with a different amount.");
    return;
  }
  if (
    !["paid", "partially-refunded"].includes(order.paymentStatus) ||
    refundAmount < 1 ||
    order.refunded + refundAmount > order.total
  )
    throw conflict("Refund exceeds the paid balance.");
  order.refunded += refundAmount;
  order.paymentStatus =
    order.refunded === order.total ? "refunded" : "partially-refunded";
  await new Payment({
    order: order.id,
    key,
    kind: "refund",
    status: "refunded",
    amount: refundAmount,
    method: order.method,
  }).save({ session });
  event(order, "refund-recorded");
}

export function orderAdminRoutes(env: Environment) {
  const router = Router();
  router.get(
    "/orders",
    requirePermissions("orders.read"),
    async (request, response) => {
      const input = parse(
        pageSchema
          .extend({
            status: z.enum(statuses).optional(),
            paymentStatus: z
              .enum([
                "paid",
                "unpaid",
                "failed",
                "refunded",
                "partially-refunded",
              ])
              .optional(),
          })
          .strict(),
        request.query,
      );
      const search = regexText(input.search);
      const filter = {
        ...(input.status && { status: input.status }),
        ...(input.paymentStatus && { paymentStatus: input.paymentStatus }),
        ...(input.search && { $or: [{ number: search }, { email: search }] }),
      };
      const [items, total] = await Promise.all([
        Order.find(filter)
          .sort({ createdAt: -1, _id: -1 })
          .skip((input.page - 1) * input.pageSize)
          .limit(input.pageSize),
        Order.countDocuments(filter),
      ]);
      response.json(
        success({
          items: items.map((order) => orderView(order, true)),
          total,
          page: input.page,
          pageSize: input.pageSize,
        }),
      );
    },
  );
  router.post(
    "/orders",
    requirePermissions("orders.create"),
    async (request, response) => {
      const { customer: id, ...input } = parse(manualOrderInput, request.body);
      const customer = id
        ? await Customer.findOne({ _id: id, active: true })
        : null;
      if (id && !customer) throw missing();
      const order = await checkout(env, input, customer, request);
      response.status(201).json(success(orderView(order, true)));
    },
  );
  router.get(
    "/orders/:id",
    requirePermissions("orders.read"),
    async (request, response) => {
      const id = parse(idSchema, request.params.id);
      const order = await Order.findById(id);
      if (!order) throw missing();
      const [payments, returns] = await Promise.all([
        Payment.find({ order: id }).sort({ createdAt: -1 }).limit(100).lean(),
        ReturnRequest.find({ order: id })
          .sort({ createdAt: -1 })
          .limit(100)
          .lean(),
      ]);
      response.json(
        success({
          ...orderView(order, true),
          payments: payments.map(row),
          returns: returns.map(row),
        }),
      );
    },
  );
  router.put(
    "/orders/:id/notes",
    requirePermissions("orders.update"),
    async (request, response) => {
      const id = parse(idSchema, request.params.id);
      const { notes } = parse(
        z.object({ notes: z.string().max(3000) }).strict(),
        request.body,
      );
      await transaction(async (session) => {
        const result = await Order.updateOne(
          { _id: id },
          { $set: { notes } },
        ).session(session);
        if (!result.matchedCount) throw missing();
        await auditCommerce(request, "order.notes", "order", id, session);
      });
      response.json(success({ saved: true }));
    },
  );
  router.post(
    "/orders/:id/transition",
    requirePermissions("orders.update"),
    async (request, response) => {
      const id = parse(idSchema, request.params.id);
      const input = parse(
        z
          .object({
            status: z.enum(statuses),
            tracking: z.string().trim().max(150).optional(),
          })
          .strict(),
        request.body,
      );
      const result = await transaction(async (session) => {
        const order = await Order.findById(id).session(session);
        if (!order) throw missing();
        if (transitions[order.status] !== input.status)
          throw conflict("This fulfilment transition is not allowed.");
        if (input.status === "shipped") {
          if (order.lines.some((line) => line.physical) && !input.tracking)
            throw conflict(
              "Add shipment tracking before shipping a physical order.",
            );
          await settleReservation(
            order.lines,
            order.number,
            session,
            true,
            (await settings(session)).allowBackorder,
          );
          order.tracking = input.tracking ?? "";
        }
        if (
          input.status === "delivered" &&
          order.method === "cod" &&
          order.paymentStatus === "unpaid"
        ) {
          await new Payment({
            order: id,
            key: `${order.number}:collection`,
            kind: "collection",
            status: "paid",
            method: "cod",
            amount: order.total,
          }).save({ session });
          order.paymentStatus = "paid";
        }
        order.status = input.status;
        event(order, input.status);
        await order.save({ session });
        await orderAutomation(
          order,
          "order-status-changed",
          input.status,
          session,
        );
        if (
          input.status === "delivered" &&
          order.method === "cod" &&
          order.paymentStatus === "paid"
        )
          await orderAutomation(order, "payment-completed", "paid", session);
        await auditCommerce(
          request,
          `order.${input.status}`,
          "order",
          id,
          session,
        );
        return orderView(order, true);
      });
      response.json(success(result));
    },
  );
  router.post(
    "/orders/:id/cancel",
    requirePermissions("orders.cancel"),
    async (request, response) => {
      const id = parse(idSchema, request.params.id);
      await transaction(async (session) => {
        const order = await Order.findById(id).session(session);
        if (!order) throw missing();
        if (order.status === "cancelled") return;
        if (
          !["pending", "confirmed", "processing", "packed"].includes(
            order.status,
          )
        )
          throw conflict("Shipped orders require a return.");
        if (order.status !== "pending") {
          await settleReservation(
            order.lines,
            order.number,
            session,
            false,
            false,
          );
          for (const code of order.codes)
            await Promotion.updateOne(
              { code, uses: { $gt: 0 } },
              { $inc: { uses: -1 } },
            ).session(session);
        }
        if (
          ["paid", "partially-refunded"].includes(order.paymentStatus) &&
          order.total > order.refunded
        )
          await refund(
            order,
            order.total - order.refunded,
            `${order.number}:cancel`,
            session,
          );
        order.status = "cancelled";
        event(order, "cancelled");
        await order.save({ session });
        await orderAutomation(
          order,
          "order-status-changed",
          "cancelled",
          session,
        );
        await auditCommerce(request, "order.cancel", "order", id, session);
      });
      response.json(success({ cancelled: true }));
    },
  );
  router.post(
    "/orders/:id/refunds",
    requirePermissions("orders.refund"),
    async (request, response) => {
      const id = parse(idSchema, request.params.id);
      const data = parse(
        z
          .object({
            amount: z.number().int().min(1).max(1_000_000_000_000),
            key: z.uuid(),
          })
          .strict(),
        request.body,
      );
      await transaction(async (session) => {
        const order = await Order.findById(id).session(session);
        if (!order) throw missing();
        await refund(
          order,
          data.amount,
          `${order.number}:refund:${data.key}`,
          session,
        );
        await order.save({ session });
        await auditCommerce(request, "order.refund", "order", id, session);
      });
      response.json(success({ recorded: true }));
    },
  );
  router.get(
    "/returns",
    requirePermissions("orders.read"),
    async (_request, response) => {
      response.json(
        success(
          (
            await ReturnRequest.find().sort({ createdAt: -1 }).limit(100).lean()
          ).map(row),
        ),
      );
    },
  );
  router.post(
    "/returns/:id/resolve",
    requirePermissions("orders.update", "inventory.adjust"),
    async (request, response) => {
      const id = parse(idSchema, request.params.id);
      const data = parse(
        z.object({ status: z.enum(["received", "rejected"]) }).strict(),
        request.body,
      );
      await transaction(async (session) => {
        const record = await ReturnRequest.findOne({
          _id: id,
          status: "requested",
        }).session(session);
        if (!record)
          throw conflict("Return is already resolved or unavailable.");
        const order = await Order.findById(record.order).session(session);
        if (!order || order.status !== "delivered")
          throw conflict("The order cannot receive returns.");
        if (data.status === "received") {
          const previous = await ReturnRequest.find({
            order: order.id,
            status: "received",
          }).session(session);
          for (const item of record.lines as {
            sku: string;
            quantity: number;
          }[]) {
            const line = order.lines.find((line) => line.sku === item.sku);
            if (!line) throw conflict("Return line is no longer available.");
            const already = previous
              .flatMap(
                (record) => record.lines as { sku: string; quantity: number }[],
              )
              .filter((line) => line.sku === item.sku)
              .reduce((sum, line) => sum + line.quantity, 0);
            await restoreOrderLine(
              line,
              item.quantity,
              already,
              order.number,
              session,
            );
          }
        }
        record.status = data.status;
        await record.save({ session });
        event(order, `return-${data.status}`);
        await order.save({ session });
        await auditCommerce(
          request,
          `return.${data.status}`,
          "return",
          id,
          session,
        );
      });
      response.json(success({ saved: true }));
    },
  );
  return router;
}
export type { OrderData };
