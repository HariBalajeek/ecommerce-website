import { automate } from "./automation.js";
import { randomUUID } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import type { ClientSession } from "mongoose";
import { transaction } from "../../database/connection.js";
import {
  conflict,
  idSchema,
  missing,
  pageSchema,
  parse,
} from "../../shared/http.js";
import { success } from "../../shared/responses.js";
import { requirePermissions } from "../auth/guards.js";
import { quantity, sku } from "./contracts.js";
import {
  Product,
  ProductSku,
  PurchaseOrder,
  Stock,
  StockMovement,
  TaxonomyItem,
  type OrderLine,
} from "./models.js";
import {
  actorId,
  auditCommerce,
  row,
  settings,
  taxonomyReference,
} from "./shared.js";

interface Movement {
  sku: string;
  warehouse: string;
  type:
    | "purchase"
    | "sale"
    | "return"
    | "adjustment"
    | "transfer"
    | "reserve"
    | "release";
  quantity: number;
  reference?: string;
  note?: string;
  actor?: string;
}
const available = (units: number) => ({
  $expr: { $gte: [{ $subtract: ["$onHand", "$reserved"] }, units] },
});

async function movement(entry: Movement, session: ClientSession) {
  const recorded = await new StockMovement(entry).save({ session });
  if (entry.quantity < 0 || entry.type === "reserve") {
    const stock = await Stock.findOne({
      sku: entry.sku,
      warehouse: entry.warehouse,
    }).session(session);
    if (stock && stock.onHand - stock.reserved <= stock.low) {
      await automate(
        {
          trigger: "stock-low",
          key: recorded.id,
          values: { stock: stock.onHand - stock.reserved },
        },
        session,
      );
    }
  }
}
async function ensureStock(
  sku: string,
  warehouse: string,
  session: ClientSession,
) {
  await Stock.updateOne(
    { sku, warehouse },
    { $setOnInsert: { sku, warehouse } },
    { upsert: true, session },
  );
}
async function ensurePhysicalSku(key: string, session: ClientSession) {
  const reference = await ProductSku.findOne({ sku: key }).session(session);
  if (!reference) throw missing();
  const product = await Product.findById(reference.product).session(session);
  if (
    !product ||
    product.type === "digital" ||
    (product.type === "variable" && product.sku === key)
  )
    throw conflict("Inventory requires a physical sellable SKU.");
}

export async function adjustStock(
  entry: Movement,
  session: ClientSession,
  allowBackorder: boolean,
  low?: number,
) {
  await ensureStock(entry.sku, entry.warehouse, session);
  const result = await Stock.updateOne(
    {
      sku: entry.sku,
      warehouse: entry.warehouse,
      ...(!allowBackorder && entry.quantity < 0
        ? available(-entry.quantity)
        : {}),
    },
    {
      $inc: { onHand: entry.quantity },
      ...(low === undefined ? {} : { $set: { low } }),
    },
  ).session(session);
  if (!result.matchedCount)
    throw conflict(`Not enough available stock for ${entry.sku}.`);
  await movement(entry, session);
}

export async function reserveOrder(
  lines: OrderLine[],
  reference: string,
  session: ClientSession,
  allowBackorder: boolean,
) {
  const warehouses = await TaxonomyItem.find({
    kind: "warehouses",
    active: true,
  })
    .sort({ _id: 1 })
    .session(session);
  const ids = warehouses.map((item) => item.id as string);
  for (const line of lines) {
    if (!line.physical) continue;
    const stocks = await Stock.find({ sku: line.sku, warehouse: { $in: ids } })
      .sort({ warehouse: 1 })
      .session(session);
    let remaining = line.quantity;
    const allocations: OrderLine["allocations"] = [];
    for (const stock of stocks) {
      const units = Math.min(
        remaining,
        Math.max(0, stock.onHand - stock.reserved),
      );
      if (!units) continue;
      const updated = await Stock.updateOne(
        { _id: stock.id, ...available(units) },
        { $inc: { reserved: units } },
      ).session(session);
      if (!updated.matchedCount)
        throw conflict(`Stock changed for ${line.sku}. Try again.`);
      allocations.push({ warehouse: stock.warehouse, quantity: units });
      remaining -= units;
      if (!remaining) break;
    }
    const fallback = ids[0];
    if (remaining && allowBackorder && fallback) {
      await ensureStock(line.sku, fallback, session);
      await Stock.updateOne(
        { sku: line.sku, warehouse: fallback },
        { $inc: { reserved: remaining } },
      ).session(session);
      const existing = allocations.find((item) => item.warehouse === fallback);
      if (existing) existing.quantity += remaining;
      else allocations.push({ warehouse: fallback, quantity: remaining });
      remaining = 0;
    }
    if (remaining)
      throw conflict(`Not enough available stock for ${line.name}.`);
    line.allocations = allocations;
    for (const item of allocations)
      await movement(
        {
          sku: line.sku,
          warehouse: item.warehouse,
          type: "reserve",
          quantity: item.quantity,
          reference,
        },
        session,
      );
  }
}

export async function settleReservation(
  lines: OrderLine[],
  reference: string,
  session: ClientSession,
  sale: boolean,
  allowBackorder: boolean,
) {
  for (const line of lines)
    for (const item of line.allocations) {
      const filter = {
        sku: line.sku,
        warehouse: item.warehouse,
        reserved: { $gte: item.quantity },
        ...(sale && !allowBackorder ? { onHand: { $gte: item.quantity } } : {}),
      };
      const result = await Stock.updateOne(filter, {
        $inc: {
          reserved: -item.quantity,
          ...(sale ? { onHand: -item.quantity } : {}),
        },
      }).session(session);
      if (!result.matchedCount)
        throw conflict(
          `Fulfilment requires available reserved stock for ${line.sku}.`,
        );
      await movement(
        {
          sku: line.sku,
          warehouse: item.warehouse,
          type: sale ? "sale" : "release",
          quantity: -item.quantity,
          reference,
        },
        session,
      );
    }
}
export async function restoreOrderLine(
  line: OrderLine,
  returned: number,
  alreadyReturned: number,
  reference: string,
  session: ClientSession,
) {
  let skip = alreadyReturned;
  let remaining = returned;
  for (const item of line.allocations) {
    const used = Math.min(skip, item.quantity);
    skip -= used;
    const units = Math.min(remaining, item.quantity - used);
    if (units)
      await adjustStock(
        {
          sku: line.sku,
          warehouse: item.warehouse,
          type: "return",
          quantity: units,
          reference,
        },
        session,
        true,
      );
    remaining -= units;
  }
  if (line.physical && remaining)
    throw conflict("Return stock allocation is inconsistent.");
}

const listInput = pageSchema
  .extend({
    warehouse: idSchema.optional(),
    low: z.enum(["true", "false"]).optional(),
    sku: sku.optional(),
  })
  .strict();
const changes = z
  .object({
    sku,
    warehouse: idSchema,
    quantity: z.number().int().min(-100000).max(100000),
    low: z.number().int().min(0).max(100000).optional(),
    note: z.string().max(250).default(""),
  })
  .strict();
function stockFilter(input: z.infer<typeof listInput>) {
  return {
    ...(input.warehouse && { warehouse: input.warehouse }),
    ...(input.sku || input.search
      ? {
          sku:
            input.sku ??
            new RegExp(input.search.replace(/[^a-z0-9_-]/gi, ""), "i"),
        }
      : {}),
    ...(input.low === "true" && {
      $expr: { $lte: [{ $subtract: ["$onHand", "$reserved"] }, "$low"] },
    }),
  };
}
export function inventoryRoutes() {
  const router = Router();
  router.get(
    "/stock",
    requirePermissions("inventory.read"),
    async (request, response) => {
      const input = parse(listInput, request.query);
      const filter = stockFilter(input);
      const [items, total] = await Promise.all([
        Stock.find(filter)
          .sort({ sku: 1, warehouse: 1 })
          .skip((input.page - 1) * input.pageSize)
          .limit(input.pageSize)
          .lean(),
        Stock.countDocuments(filter),
      ]);
      response.json(
        success({
          items: items.map((item) => ({
            ...row(item),
            available: item.onHand - item.reserved,
          })),
          total,
          page: input.page,
          pageSize: input.pageSize,
        }),
      );
    },
  );
  router.get(
    "/movements",
    requirePermissions("inventory.read"),
    async (request, response) => {
      const { page, pageSize, sku, warehouse } = parse(
        listInput,
        request.query,
      );
      const filter = { ...(sku && { sku }), ...(warehouse && { warehouse }) };
      const [items, total] = await Promise.all([
        StockMovement.find(filter)
          .sort({ createdAt: -1, _id: -1 })
          .skip((page - 1) * pageSize)
          .limit(pageSize)
          .lean(),
        StockMovement.countDocuments(filter),
      ]);
      response.json(success({ items: items.map(row), total, page, pageSize }));
    },
  );
  router.post(
    "/stock/adjust",
    requirePermissions("inventory.adjust"),
    async (request, response) => {
      const input = parse(
        z.union([changes, z.array(changes).min(1).max(100)]),
        request.body,
      );
      const batch = Array.isArray(input) ? input : [input];
      await transaction(async (session) => {
        const config = await settings(session);
        for (const { low, ...item } of batch) {
          await ensurePhysicalSku(item.sku, session);
          await taxonomyReference("warehouses", item.warehouse, session);
          await adjustStock(
            { ...item, type: "adjustment", actor: actorId(request) },
            session,
            config.allowBackorder,
            low,
          );
        }
        await auditCommerce(
          request,
          "inventory.adjust",
          "inventory",
          String(batch.length),
          session,
        );
      });
      response.json(success({ count: batch.length }));
    },
  );
  router.post(
    "/stock/transfer",
    requirePermissions("inventory.transfer"),
    async (request, response) => {
      const input = parse(
        z
          .object({ sku, from: idSchema, to: idSchema, quantity })
          .strict()
          .refine(
            (body) => body.from !== body.to,
            "Choose different warehouses.",
          ),
        request.body,
      );
      await transaction(async (session) => {
        await ensurePhysicalSku(input.sku, session);
        await taxonomyReference("warehouses", input.from, session);
        await taxonomyReference("warehouses", input.to, session, true);
        const reference = randomUUID();
        const entry = {
          sku: input.sku,
          type: "transfer" as const,
          reference,
          actor: actorId(request),
        };
        await adjustStock(
          { ...entry, warehouse: input.from, quantity: -input.quantity },
          session,
          false,
        );
        await adjustStock(
          { ...entry, warehouse: input.to, quantity: input.quantity },
          session,
          false,
        );
        await auditCommerce(
          request,
          "inventory.transfer",
          "inventory",
          reference,
          session,
        );
      });
      response.json(success({ transferred: true }));
    },
  );
  router.get(
    "/purchase-orders",
    requirePermissions("operations.read"),
    async (_request, response) => {
      response.json(
        success(
          (
            await PurchaseOrder.find().sort({ createdAt: -1 }).limit(100).lean()
          ).map(row),
        ),
      );
    },
  );
  router.post(
    "/purchase-orders",
    requirePermissions("operations.manage"),
    async (request, response) => {
      const input = parse(
        z
          .object({
            supplier: idSchema,
            warehouse: idSchema,
            note: z.string().max(250).default(""),
            lines: z.array(z.object({ sku, quantity }).strict()).min(1).max(50),
          })
          .strict(),
        request.body,
      );
      const result = await transaction(async (session) => {
        await taxonomyReference("suppliers", input.supplier, session, true);
        await taxonomyReference("warehouses", input.warehouse, session, true);
        for (const line of input.lines)
          await ensurePhysicalSku(line.sku, session);
        const saved = await new PurchaseOrder({
          ...input,
          status: "open",
          number: `PO-${randomUUID().slice(0, 12).toUpperCase()}`,
        }).save({ session });
        await auditCommerce(
          request,
          "purchase.create",
          "purchase",
          saved.id,
          session,
        );
        return row(saved.toObject());
      });
      response.status(201).json(success(result));
    },
  );
  router.post(
    "/purchase-orders/:id/receive",
    requirePermissions("operations.manage", "inventory.adjust"),
    async (request, response) => {
      const id = parse(idSchema, request.params.id);
      await transaction(async (session) => {
        const order = await PurchaseOrder.findOneAndUpdate(
          { _id: id, status: "open" },
          { $set: { status: "received" } },
          { session },
        );
        if (!order)
          throw conflict("Purchase order is already received or unavailable.");
        for (const unvalidated of order.lines) {
          const line = parse(z.object({ sku, quantity }), unvalidated);
          await adjustStock(
            {
              ...line,
              warehouse: order.warehouse,
              reference: order.number,
              type: "purchase",
              actor: actorId(request),
            },
            session,
            false,
          );
        }
        await auditCommerce(
          request,
          "purchase.receive",
          "purchase",
          id,
          session,
        );
      });
      response.json(success({ received: true }));
    },
  );
  return router;
}
