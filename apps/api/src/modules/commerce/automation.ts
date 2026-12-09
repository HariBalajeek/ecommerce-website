import type { ClientSession } from "mongoose";
import { Router } from "express";
import { z } from "zod";
import { transaction } from "../../database/connection.js";
import { idSchema, missing, parse } from "../../shared/http.js";
import { success } from "../../shared/responses.js";
import { requirePermissions } from "../auth/guards.js";
import { title } from "./contracts.js";
import {
  AutomationRule,
  AutomationRun,
  Customer,
  OperationTask,
  Order,
} from "./models.js";
import { auditCommerce, row } from "./shared.js";

const triggers = [
  "order-created",
  "order-status-changed",
  "payment-completed",
  "customer-registered",
  "stock-low",
  "return-requested",
] as const;
const condition = z
  .object({
    field: z.enum([
      "amount",
      "category",
      "group",
      "status",
      "stock",
      "payment",
    ]),
    operator: z.enum(["equals", "at-least", "at-most"]),
    value: z.union([
      z.string().max(140),
      z.number().int().min(-1_000_000_000_000).max(1_000_000_000_000),
    ]),
  })
  .strict()
  .refine((data) => {
    const numeric = data.field === "amount" || data.field === "stock";
    return numeric
      ? typeof data.value === "number"
      : data.operator === "equals" && typeof data.value === "string";
  }, "Use numeric values for amount and stock, or exact text for other conditions.");
const action = z
  .object({
    type: z.enum([
      "notification",
      "order-tag",
      "customer-tag",
      "task",
      "review",
      "template",
    ]),
    message: z.string().trim().min(1).max(350),
  })
  .strict();
const input = z
  .object({
    name: title,
    trigger: z.enum(triggers),
    condition: condition.nullable(),
    action,
    active: z.boolean(),
  })
  .strict();
type Event = {
  trigger: (typeof triggers)[number];
  key: string;
  order?: string;
  customer?: string;
  values?: Partial<
    Record<z.infer<typeof condition>["field"], number | string | string[]>
  >;
};

function matches(
  rule: z.infer<typeof condition>,
  value: string | number | string[] | undefined,
) {
  if (rule.operator === "equals")
    return Array.isArray(value)
      ? value.includes(String(rule.value))
      : value === rule.value;
  if (typeof value !== "number" || typeof rule.value !== "number") return false;
  return rule.operator === "at-least"
    ? value >= rule.value
    : value <= rule.value;
}

export async function automate(event: Event, session: ClientSession) {
  const rules = await AutomationRule.find({
    trigger: event.trigger,
    active: true,
  })
    .sort({ _id: 1 })
    .limit(100)
    .session(session);
  for (const rule of rules) {
    const key = `${rule.id}:${event.key}`;
    if (await AutomationRun.exists({ key }).session(session)) continue;
    const candidate = input.safeParse({
      name: rule.name,
      trigger: rule.trigger,
      condition: rule.condition ?? null,
      action: rule.action,
      active: rule.active,
    });
    if (!candidate.success) {
      await new AutomationRun({
        key,
        rule: rule.id,
        event: event.trigger,
        status: "failed",
        message: "Invalid rule configuration.",
      }).save({ session });
      continue;
    }
    const { condition, action } = candidate.data;
    if (condition && !matches(condition, event.values?.[condition.field]))
      continue;
    const failed =
      (["order-tag", "review"].includes(action.type) && !event.order) ||
      (action.type === "customer-tag" && !event.customer);
    if (!failed) {
      if (action.type === "order-tag")
        await Order.updateOne(
          { _id: event.order },
          { $addToSet: { tags: action.message } },
        ).session(session);
      else if (action.type === "customer-tag")
        await Customer.updateOne(
          { _id: event.customer },
          { $addToSet: { tags: action.message } },
        ).session(session);
      else if (action.type === "review")
        await Order.updateOne(
          { _id: event.order },
          { $set: { flagged: true } },
        ).session(session);
      else
        await new OperationTask({
          kind: action.type,
          subject: event.order ?? event.customer ?? event.key,
          message: action.message,
        }).save({ session });
    }
    await new AutomationRun({
      key,
      rule: rule.id,
      event: event.trigger,
      status: failed ? "failed" : "completed",
      message: failed
        ? "The action requires a different event context."
        : action.type,
    }).save({ session });
  }
}
export function automationRoutes() {
  const router = Router();
  router.get(
    "/automation",
    requirePermissions("automation.read"),
    async (_request, response) => {
      const [rules, runs] = await Promise.all([
        AutomationRule.find().sort({ name: 1 }).limit(100).lean(),
        AutomationRun.find().sort({ createdAt: -1 }).limit(100).lean(),
      ]);
      response.json(success({ rules: rules.map(row), runs: runs.map(row) }));
    },
  );
  router.post(
    "/automation",
    requirePermissions("automation.manage"),
    async (request, response) => {
      const data = parse(input, request.body);
      const saved = await transaction(async (session) => {
        const rule = await new AutomationRule(data).save({ session });
        await auditCommerce(
          request,
          "automation.create",
          "automation",
          rule.id,
          session,
        );
        return row(rule.toObject());
      });
      response.status(201).json(success(saved));
    },
  );
  router.put(
    "/automation/:id",
    requirePermissions("automation.manage"),
    async (request, response) => {
      const id = parse(idSchema, request.params.id);
      const data = parse(input, request.body);
      const saved = await transaction(async (session) => {
        const rule = await AutomationRule.findByIdAndUpdate(
          id,
          { $set: data },
          { returnDocument: "after", session },
        ).lean();
        if (!rule) throw missing();
        await auditCommerce(
          request,
          "automation.update",
          "automation",
          id,
          session,
        );
        return row(rule);
      });
      response.json(success(saved));
    },
  );
  router.get(
    "/tasks",
    requirePermissions("operations.read"),
    async (request, response) => {
      const { kind } = parse(
        z
          .object({
            kind: z.enum(["notification", "task", "template"]).optional(),
          })
          .strict(),
        request.query,
      );
      response.json(
        success(
          (
            await OperationTask.find(kind ? { kind } : {})
              .sort({ done: 1, createdAt: -1 })
              .limit(100)
              .lean()
          ).map(row),
        ),
      );
    },
  );
  router.put(
    "/tasks/:id",
    requirePermissions("operations.manage"),
    async (request, response) => {
      const id = parse(idSchema, request.params.id);
      const { done } = parse(
        z.object({ done: z.boolean() }).strict(),
        request.body,
      );
      await transaction(async (session) => {
        const task = await OperationTask.findByIdAndUpdate(
          id,
          { $set: { done } },
          { session },
        );
        if (!task) throw missing();
        await auditCommerce(
          request,
          "automation.task.update",
          "task",
          id,
          session,
        );
      });
      response.json(success({ saved: true }));
    },
  );
  return router;
}
