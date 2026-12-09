import { Router } from "express";
import { z } from "zod";
import type { RoleRecord } from "@ecommerce/types";
import { Permission, Role, User } from "../../database/models.js";
import {
  conflict,
  forbidden,
  idSchema,
  missing,
  parse,
} from "../../shared/http.js";
import { success } from "../../shared/responses.js";
import { audit } from "../accounts/records.js";
import { requirePermissions } from "../auth/guards.js";
import { adminWrite, canDelegate } from "./delegation.js";
import { permissionKeys } from "./registry.js";

const name = z.string().trim().min(2).max(100);
const roleBody = z.object({
  name,
  description: z.string().trim().max(400).default(""),
  permissions: z
    .array(
      z
        .string()
        .refine((key) => permissionKeys.has(key), "Unknown permission."),
    )
    .max(permissionKeys.size)
    .transform((keys) => [...new Set(keys)]),
  active: z.boolean().default(true),
});
function roleRecord(
  role: InstanceType<typeof Role>,
  assignedCount = 0,
): RoleRecord {
  return {
    id: role.id,
    name: role.name,
    description: role.description,
    permissions: role.permissions,
    active: role.active,
    protected: role.protected,
    system: Boolean(role.systemKey),
    assignedCount,
  };
}

export function roleRoutes() {
  const router = Router();
  router.get(
    "/",
    requirePermissions("roles.read"),
    async (_request, response) => {
      const [roles, counts] = await Promise.all([
        Role.find().sort({ nameKey: 1 }).limit(500),
        User.aggregate<{ _id: { toString(): string }; count: number }>([
          { $unwind: "$roles" },
          { $group: { _id: "$roles", count: { $sum: 1 } } },
        ]),
      ]);
      const byId = new Map(counts.map((row) => [String(row._id), row.count]));
      response.json(
        success(roles.map((role) => roleRecord(role, byId.get(role.id)))),
      );
    },
  );
  router.get(
    "/:id",
    requirePermissions("roles.read"),
    async (request, response) => {
      const id = parse(idSchema, request.params.id);
      const role = await Role.findById(id);
      if (!role) throw missing();
      response.json(
        success(roleRecord(role, await User.countDocuments({ roles: id }))),
      );
    },
  );
  router.post(
    "/",
    requirePermissions("roles.create"),
    async (request, response) => {
      const body = parse(roleBody.strict(), request.body);
      const data = await adminWrite(
        request,
        ["roles.create"],
        async (session, permission) => {
          canDelegate(permission, body.permissions);
          const role = await new Role({
            ...body,
            nameKey: body.name.toLowerCase(),
          }).save({ session });
          await audit(
            request,
            "role.create",
            "role",
            role.id,
            `${body.permissions.length} permissions`,
            session,
          );
          return roleRecord(role);
        },
      );
      response.status(201).json(success(data));
    },
  );
  router.patch(
    "/:id",
    requirePermissions("roles.update"),
    async (request, response) => {
      const id = parse(idSchema, request.params.id);
      const body = parse(roleBody.strict(), request.body);
      const result = await adminWrite(
        request,
        ["roles.update"],
        async (session, permissions) => {
          const role = await Role.findById(id).session(session);
          if (!role) throw missing();
          if (role.protected) throw forbidden();
          canDelegate(permissions, [...role.permissions, ...body.permissions]);
          const changed =
            body.permissions.length !== role.permissions.length ||
            body.permissions.some((key) => !role.permissions.includes(key));
          role.set({ ...body, nameKey: body.name.toLowerCase() });
          await role.save({ session });
          const count = await User.countDocuments({ roles: id }).session(
            session,
          );
          await audit(
            request,
            changed ? "role.permissions.update" : "role.update",
            "role",
            id,
            `${count} assigned staff affected`,
            session,
          );
          return roleRecord(role, count);
        },
      );
      response.json(success(result));
    },
  );
  router.post(
    "/:id/duplicate",
    requirePermissions("roles.create", "roles.read"),
    async (request, response) => {
      const id = parse(idSchema, request.params.id);
      const body = parse(z.object({ name }).strict(), request.body);
      const result = await adminWrite(
        request,
        ["roles.create", "roles.read"],
        async (session, permissions) => {
          const original = await Role.findById(id).session(session);
          if (!original) throw missing();
          if (original.protected) throw forbidden();
          canDelegate(permissions, original.permissions);
          const role = await new Role({
            name: body.name,
            nameKey: body.name.toLowerCase(),
            description: original.description,
            permissions: original.permissions,
            active: original.active,
          }).save({ session });
          await audit(
            request,
            "role.duplicate",
            "role",
            role.id,
            undefined,
            session,
          );
          return roleRecord(role);
        },
      );
      response.status(201).json(success(result));
    },
  );
  router.delete(
    "/:id",
    requirePermissions("roles.delete"),
    async (request, response) => {
      const id = parse(idSchema, request.params.id);
      await adminWrite(
        request,
        ["roles.delete"],
        async (session, permissions) => {
          const role = await Role.findById(id).session(session);
          if (!role) throw missing();
          if (role.systemKey || role.protected) throw forbidden();
          canDelegate(permissions, role.permissions);
          if (await User.exists({ roles: id }).session(session))
            throw conflict(
              "Remove staff assignments before deleting this role.",
            );
          await role.deleteOne({ session });
          await audit(request, "role.delete", "role", id, undefined, session);
        },
      );
      response.json(success({ deleted: true }));
    },
  );
  return router;
}

export function permissionRoutes() {
  const router = Router();
  router.get(
    "/",
    requirePermissions("permissions.read"),
    async (_request, response) => {
      const rows = await Permission.find({
        key: { $in: [...permissionKeys] },
      }).sort({ module: 1, action: 1 });
      response.json(
        success(
          rows.map(({ key, module, action }) => ({ key, module, action })),
        ),
      );
    },
  );
  return router;
}
