import type { SalesReport } from "@ecommerce/types";
import { Router } from "express";
import { z } from "zod";
import { AuditLog } from "../../database/models.js";
import { actor, conflict, parse } from "../../shared/http.js";
import { success } from "../../shared/responses.js";
import { requirePermissions } from "../auth/guards.js";
import { Customer, Order, Product, Stock } from "./models.js";
import { csvCell, settings } from "./shared.js";

const period = z.object({ from: z.iso.date(), to: z.iso.date() }).strict();
function range(input: z.infer<typeof period>) {
  const from = new Date(input.from);
  const to = new Date(input.to);
  to.setUTCDate(to.getUTCDate() + 1);
  const days = Math.round((to.getTime() - from.getTime()) / 86_400_000);
  if (days < 1 || days > 366)
    throw conflict("Choose a date range of up to 366 days.");
  return { from, to, prior: new Date(from.getTime() - days * 86_400_000) };
}
async function analysis(input: z.infer<typeof period>) {
  const config = await settings();
  const { from, to, prior } = range(input);
  const paid = ["paid", "partially-refunded", "refunded"];
  const settled = { $in: ["$paymentStatus", paid] };
  const net = { $subtract: ["$total", "$refunded"] };
  const cost = {
    $sum: {
      $map: {
        input: "$lines",
        as: "line",
        in: { $multiply: ["$$line.unitCost", "$$line.quantity"] },
      },
    },
  };
  const summary = {
    $group: {
      _id: null,
      orders: { $sum: 1 },
      paid: { $sum: { $cond: [settled, 1, 0] } },
      revenue: { $sum: { $cond: [settled, net, 0] } },
      refunds: { $sum: "$refunded" },
      profit: {
        $sum: {
          $cond: [
            settled,
            {
              $subtract: [
                { $subtract: [net, { $add: ["$tax", "$shipping"] }] },
                cost,
              ],
            },
            0,
          ],
        },
      },
    },
  };
  const recognized = { paymentStatus: { $in: paid } };
  const [[result], recent, customers, newCustomers, activity, low, valuation] =
    await Promise.all([
      Order.aggregate<
        Pick<
          SalesReport,
          | "trends"
          | "statuses"
          | "methods"
          | "products"
          | "categories"
          | "coupons"
        > & {
          current: SalesReport["current"][];
          previous: SalesReport["previous"][];
          returning: { count: number }[];
        }
      >([
        {
          $match: {
            currency: config.currency,
            createdAt: { $gte: prior, $lt: to },
            status: { $nin: ["cancelled", "pending"] },
          },
        },
        {
          $facet: {
            current: [{ $match: { createdAt: { $gte: from } } }, summary],
            previous: [{ $match: { createdAt: { $lt: from } } }, summary],
            trends: [
              { $match: { createdAt: { $gte: from }, ...recognized } },
              {
                $group: {
                  _id: {
                    $dateToString: { date: "$createdAt", format: "%Y-%m-%d" },
                  },
                  revenue: { $sum: net },
                  orders: { $sum: 1 },
                },
              },
              { $sort: { _id: 1 } },
            ],
            statuses: [
              { $match: { createdAt: { $gte: from } } },
              { $group: { _id: "$status", count: { $sum: 1 } } },
            ],
            methods: [
              { $match: { createdAt: { $gte: from }, ...recognized } },
              { $group: { _id: "$method", revenue: { $sum: net } } },
            ],
            products: [
              { $match: { createdAt: { $gte: from }, ...recognized } },
              { $unwind: "$lines" },
              {
                $group: {
                  _id: "$lines.name",
                  revenue: { $sum: "$lines.merchandise" },
                  units: { $sum: "$lines.quantity" },
                },
              },
              { $sort: { units: -1 } },
              { $limit: 12 },
            ],
            categories: [
              { $match: { createdAt: { $gte: from }, ...recognized } },
              { $unwind: "$lines" },
              {
                $group: {
                  _id: "$lines.category",
                  revenue: { $sum: "$lines.merchandise" },
                },
              },
              {
                $lookup: {
                  from: "commercetaxonomies",
                  let: { category: "$_id" },
                  pipeline: [
                    {
                      $match: {
                        $expr: { $eq: [{ $toString: "$_id" }, "$$category"] },
                      },
                    },
                  ],
                  as: "category",
                },
              },
              {
                $project: {
                  _id: {
                    $ifNull: [{ $first: "$category.name" }, "Uncategorised"],
                  },
                  revenue: 1,
                },
              },
              { $sort: { revenue: -1 } },
              { $limit: 12 },
            ],
            returning: [
              {
                $match: { createdAt: { $gte: from }, customer: { $ne: null } },
              },
              { $group: { _id: "$customer", count: { $sum: 1 } } },
              { $match: { count: { $gte: 2 } } },
              { $count: "count" },
            ],
            coupons: [
              { $match: { createdAt: { $gte: from }, ...recognized } },
              { $unwind: "$codes" },
              { $group: { _id: "$codes", orders: { $sum: 1 } } },
              { $sort: { orders: -1 } },
              { $limit: 20 },
            ],
          },
        },
      ]),
      Order.find({
        currency: config.currency,
        createdAt: { $gte: from, $lt: to },
      })
        .select("number address status total currency createdAt")
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
      Customer.countDocuments(),
      Customer.countDocuments({ createdAt: { $gte: from, $lt: to } }),
      AuditLog.find({ createdAt: { $gte: from, $lt: to } })
        .select("action createdAt")
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
      Stock.aggregate<{ _id: string; available: number; name: string }>([
        { $set: { available: { $subtract: ["$onHand", "$reserved"] } } },
        { $match: { $expr: { $lte: ["$available", "$low"] } } },
        { $group: { _id: "$sku", available: { $sum: "$available" } } },
        { $sort: { available: 1 } },
        { $limit: 20 },
      ]),
      Stock.aggregate<{ value: number }>([
        {
          $lookup: {
            from: "commerceskus",
            localField: "sku",
            foreignField: "sku",
            as: "reference",
          },
        },
        { $unwind: "$reference" },
        {
          $lookup: {
            from: Product.collection.name,
            let: { product: "$reference.product" },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: [{ $toString: "$_id" }, "$$product"] },
                },
              },
            ],
            as: "product",
          },
        },
        { $unwind: "$product" },
        {
          $group: {
            _id: null,
            value: {
              $sum: { $multiply: [{ $max: ["$onHand", 0] }, "$product.cost"] },
            },
          },
        },
      ]),
    ]);
  const empty = { orders: 0, paid: 0, revenue: 0, profit: 0, refunds: 0 };
  const current = result?.current[0] ?? empty;
  return {
    currency: config.currency,
    current,
    previous: result?.previous[0] ?? empty,
    average: current.paid ? Math.round(current.revenue / current.paid) : 0,
    trends: result?.trends ?? [],
    statuses: result?.statuses ?? [],
    methods: result?.methods ?? [],
    products: result?.products ?? [],
    categories: result?.categories ?? [],
    coupons: result?.coupons ?? [],
    returning: result?.returning[0]?.count ?? 0,
    customers,
    newCustomers,
    pending: await Order.countDocuments({
      currency: config.currency,
      status: "pending",
      createdAt: { $gte: from, $lt: to },
    }),
    low: low.map((item) => ({ sku: item._id, available: item.available })),
    valuation: valuation[0]?.value ?? 0,
    recent: recent.map((item) => ({
      id: String(item._id),
      number: item.number,
      status: item.status,
      total: item.total,
      currency: item.currency,
      customer: item.address.name,
      date: item.createdAt.toISOString().slice(0, 10),
    })),
    activity: activity.map((item) => ({
      title: item.action,
      time: item.createdAt.toISOString(),
    })),
  };
}
function scopedReport(
  report: Awaited<ReturnType<typeof analysis>>,
  permissions: string[],
) {
  return {
    ...report,
    recent: permissions.includes("orders.read") ? report.recent : [],
    low: permissions.includes("inventory.read") ? report.low : [],
    activity: permissions.includes("audit.read") ? report.activity : [],
  };
}
export function analyticsRoutes() {
  const router = Router();
  router.get(
    "/dashboard",
    requirePermissions("dashboard.read"),
    async (request, response) => {
      const report = await analysis(parse(period, request.query));
      response.json(success(scopedReport(report, actor(request).permissions)));
    },
  );
  router.get(
    "/analytics",
    requirePermissions("analytics.read"),
    async (request, response) => {
      const report = await analysis(parse(period, request.query));
      response.json(success(scopedReport(report, actor(request).permissions)));
    },
  );
  router.get(
    "/analytics/export",
    requirePermissions("analytics.read", "analytics.export"),
    async (request, response) => {
      const report = await analysis(parse(period, request.query));
      const rows = [
        "date,revenue_minor,orders,currency",
        ...report.trends.map(
          (item: { _id: string; revenue: number; orders: number }) =>
            [item._id, item.revenue, item.orders, report.currency]
              .map(csvCell)
              .join(","),
        ),
      ];
      response
        .attachment("sales-report.csv")
        .type("text/csv")
        .send(rows.join("\r\n"));
    },
  );
  return router;
}
