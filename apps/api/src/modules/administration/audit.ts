import { Router } from "express";
import { z } from "zod";
import { AuditLog } from "../../database/models.js";
import { pageSchema, parse, regexText } from "../../shared/http.js";
import { success } from "../../shared/responses.js";
import { requirePermissions } from "../auth/guards.js";

const filters = z.object({
  action: z.string().trim().max(100).optional(),
  resource: z.enum(["user", "role", "session"]).optional(),
});
const query = pageSchema.extend(filters.shape).strict();
function filter(input: z.infer<typeof query>) {
  const text = regexText(input.search);
  return {
    ...(input.search && {
      $or: [
        { action: text },
        { summary: text },
        { correlationId: text },
        { resourceId: text },
      ],
    }),
    ...(input.action && { action: input.action }),
    ...(input.resource && { resource: input.resource }),
  };
}
function record(log: InstanceType<typeof AuditLog>) {
  return {
    id: log.id as string,
    actor: log.actor ? String(log.actor) : null,
    action: log.action,
    resource: log.resource,
    resourceId: log.resourceId ?? null,
    timestamp: log.createdAt.toISOString(),
    outcome: log.outcome,
    correlationId: log.correlationId,
    summary: log.summary,
  };
}
const csvCell = (input: string | null) => {
  const text = input ?? "";
  return `"${(/^[\s]*[=+\-@]/.test(text) || /^[\r\t\n]/.test(text) ? "'" : "") + text.replaceAll('"', '""')}"`;
};

export function auditRoutes() {
  const router = Router();
  router.get(
    "/",
    requirePermissions("audit.read"),
    async (request, response) => {
      const input = parse(query, request.query);
      const where = filter(input);
      const [records, total] = await Promise.all([
        AuditLog.find(where)
          .sort({ createdAt: -1, _id: -1 })
          .skip((input.page - 1) * input.pageSize)
          .limit(input.pageSize),
        AuditLog.countDocuments(where),
      ]);
      response.json(
        success({
          items: records.map(record),
          total,
          page: input.page,
          pageSize: input.pageSize,
        }),
      );
    },
  );
  router.get(
    "/export",
    requirePermissions("audit.read", "audit.export"),
    async (request, response) => {
      const input = parse(query, request.query);
      const records = await AuditLog.find(filter(input))
        .sort({ createdAt: -1 })
        .limit(5000);
      const columns = [
        "timestamp",
        "actor",
        "action",
        "resource",
        "resourceId",
        "outcome",
        "correlationId",
        "summary",
      ] as const;
      const csv = [
        columns.join(","),
        ...records.map((log) => {
          const data = record(log);
          return columns
            .map((column) => csvCell(data[column] ?? null))
            .join(",");
        }),
      ].join("\r\n");
      response.attachment("audit-log.csv").type("text/csv").send(csv);
    },
  );
  return router;
}
