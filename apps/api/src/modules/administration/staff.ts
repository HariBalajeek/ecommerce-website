import { Router } from "express";
import { z } from "zod";
import type { Environment } from "../../config/env.js";
import {
  AuditLog,
  PasswordResetToken,
  Session,
  StaffInvitation,
  User,
} from "../../database/models.js";
import {
  actor,
  conflict,
  emailSchema,
  HttpError,
  idSchema,
  missing,
  pageSchema,
  parse,
  passwordSchema,
  regexText,
} from "../../shared/http.js";
import { success } from "../../shared/responses.js";
import { audit, securityEvent, staffProfile } from "../accounts/records.js";
import { digest, hashPassword, token } from "../auth/crypto.js";
import { requirePermissions } from "../auth/guards.js";
import { mailLink, type MailProvider } from "../auth/mail.js";
import { adminWrite, delegatedRoles, manageableStaff } from "./delegation.js";

const name = z.string().trim().min(1).max(80);
const reference = z.string().trim().max(250);
export const profileFields = z.object({
  firstName: name,
  lastName: name,
  phone: z.string().trim().max(40).optional(),
  imageRef: reference.optional(),
  jobTitle: z.string().trim().max(100).optional(),
  department: z.string().trim().max(100).optional(),
});
const create = profileFields.extend({
  email: emailSchema,
  roles: z.array(idSchema).max(30).default([]),
});
const roleIds = z
  .array(idSchema)
  .max(30)
  .transform((ids) => [...new Set(ids.map((id) => id.toLowerCase()))]);
const list = pageSchema
  .extend({
    status: z.enum(["active", "invited", "disabled"]).optional(),
    role: idSchema.optional(),
    sort: z
      .enum([
        "firstName",
        "lastName",
        "email",
        "status",
        "createdAt",
        "lastLogin",
      ])
      .default("lastName"),
    direction: z.enum(["asc", "desc"]).default("asc"),
  })
  .strict();

export function staffRoutes(env: Environment, mail?: MailProvider) {
  const router = Router();
  router.get(
    "/",
    requirePermissions("staff.read"),
    async (request, response) => {
      const input = parse(list, request.query);
      const text = regexText(input.search);
      const filter = {
        ...(input.search && {
          $or: [
            { email: text },
            { firstName: text },
            { lastName: text },
            { department: text },
          ],
        }),
        ...(input.status && { status: input.status }),
        ...(input.role && { roles: input.role }),
      };
      const [users, total] = await Promise.all([
        User.find(filter)
          .sort({ [input.sort]: input.direction, _id: 1 })
          .skip((input.page - 1) * input.pageSize)
          .limit(input.pageSize),
        User.countDocuments(filter),
      ]);
      response.json(
        success({
          items: users.map(staffProfile),
          total,
          page: input.page,
          pageSize: input.pageSize,
        }),
      );
    },
  );

  router.post(
    "/",
    requirePermissions("staff.create"),
    async (request, response) => {
      const {
        roles: submitted,
        password,
        ...fields
      } = parse(
        create.extend({ password: passwordSchema }).strict(),
        request.body,
      );
      const roles = parse(roleIds, submitted);
      const passwordHash = await hashPassword(password);
      const result = await adminWrite(
        request,
        ["staff.create", ...(roles.length ? ["roles.assign"] : [])],
        async (session, permissions) => {
          const assigned = roles.length
            ? await delegatedRoles(roles, permissions, session)
            : [];
          const user = await new User({
            ...fields,
            roles: assigned,
            passwordHash,
            status: "active",
          }).save({ session });
          await audit(
            request,
            "staff.create",
            "user",
            user.id,
            undefined,
            session,
          );
          return staffProfile(user);
        },
      );
      response.status(201).json(success(result));
    },
  );

  router.post(
    "/invitations",
    requirePermissions("staff.invite"),
    async (request, response) => {
      const { roles: submitted, ...fields } = parse(
        create.strict(),
        request.body,
      );
      if (!mail)
        throw new HttpError(
          503,
          "MAIL_NOT_CONFIGURED",
          "Configure invitation delivery before sending invitations.",
        );
      const roles = parse(roleIds, submitted);
      const raw = token();
      const result = await adminWrite(
        request,
        ["staff.invite", ...(roles.length ? ["roles.assign"] : [])],
        async (session, permissions) => {
          const assigned = roles.length
            ? await delegatedRoles(roles, permissions, session)
            : [];
          const user = await new User({
            ...fields,
            roles: assigned,
            status: "invited",
          }).save({ session });
          await new StaffInvitation({
            user: user.id,
            digest: digest(env.JWT_REFRESH_SECRET ?? "", "invitation", raw),
            expiresAt: new Date(Date.now() + 48 * 3_600_000),
          }).save({ session });
          await audit(
            request,
            "staff.invite",
            "user",
            user.id,
            undefined,
            session,
          );
          return staffProfile(user);
        },
      );
      let delivery = "sent";
      try {
        await mail.send({
          to: result.email,
          subject: "Activate your administration account",
          url: mailLink(env, "/accept-invitation", raw),
        });
      } catch {
        delivery = "failed";
        await securityEvent(request, "mail.delivery.failure", result.id);
      }
      response.status(201).json(success({ user: result, delivery }));
    },
  );

  router.post(
    "/:id/invitation",
    requirePermissions("staff.invite", "staff.read"),
    async (request, response) => {
      const id = parse(idSchema, request.params.id);
      if (!mail)
        throw new HttpError(
          503,
          "MAIL_NOT_CONFIGURED",
          "Configure invitation delivery before sending invitations.",
        );
      const raw = token();
      const user = await adminWrite(
        request,
        ["staff.invite", "staff.read"],
        async (session, permissions) => {
          const target = await manageableStaff(id, permissions, session);
          const credentials = await User.findById(id)
            .select("+passwordHash")
            .session(session);
          if (target.status === "active" || credentials?.passwordHash)
            throw conflict("This account already has sign-in credentials.");
          const now = new Date();
          await StaffInvitation.updateMany(
            { user: id, usedAt: null },
            { $set: { usedAt: now } },
          ).session(session);
          target.status = "invited";
          await target.save({ session });
          await new StaffInvitation({
            user: id,
            digest: digest(env.JWT_REFRESH_SECRET ?? "", "invitation", raw),
            expiresAt: new Date(now.getTime() + 48 * 3_600_000),
          }).save({ session });
          await audit(
            request,
            "staff.invitation.reissue",
            "user",
            id,
            undefined,
            session,
          );
          return staffProfile(target);
        },
      );
      let delivery = "sent";
      try {
        await mail.send({
          to: user.email,
          subject: "Activate your administration account",
          url: mailLink(env, "/accept-invitation", raw),
        });
      } catch {
        delivery = "failed";
        await securityEvent(request, "mail.delivery.failure", user.id);
      }
      response.json(success({ user, delivery }));
    },
  );

  router.get(
    "/:id",
    requirePermissions("staff.read"),
    async (request, response) => {
      const user = await User.findById(parse(idSchema, request.params.id));
      if (!user) throw missing();
      response.json(success(staffProfile(user)));
    },
  );

  router.patch(
    "/:id",
    requirePermissions("staff.update"),
    async (request, response) => {
      const id = parse(idSchema, request.params.id);
      const fields = parse(profileFields.partial().strict(), request.body);
      const result = await adminWrite(
        request,
        ["staff.update"],
        async (session, permissions) => {
          const user = await manageableStaff(id, permissions, session);
          user.set(fields);
          await user.save({ session });
          await audit(
            request,
            "staff.update",
            "user",
            id,
            `Changed: ${Object.keys(fields).join(", ")}`,
            session,
          );
          return staffProfile(user);
        },
      );
      response.json(success(result));
    },
  );

  router.put(
    "/:id/roles",
    requirePermissions("roles.assign", "staff.read"),
    async (request, response) => {
      const id = parse(idSchema, request.params.id);
      const { roles } = parse(
        z.object({ roles: roleIds }).strict(),
        request.body,
      );
      const result = await adminWrite(
        request,
        ["roles.assign", "staff.read"],
        async (session, permissions) => {
          const user = await manageableStaff(id, permissions, session);
          user.roles = await delegatedRoles(roles, permissions, session);
          await user.save({ session });
          await audit(
            request,
            "staff.roles.update",
            "user",
            id,
            `Assigned ${roles.length} roles`,
            session,
          );
          return staffProfile(user);
        },
      );
      response.json(success(result));
    },
  );

  router.put(
    "/:id/status",
    requirePermissions("staff.deactivate"),
    async (request, response) => {
      const id = parse(idSchema, request.params.id);
      const { status } = parse(
        z.object({ status: z.enum(["active", "disabled"]) }).strict(),
        request.body,
      );
      const result = await adminWrite(
        request,
        ["staff.deactivate"],
        async (session, permissions) => {
          const user = await manageableStaff(id, permissions, session);
          if (id === actor(request).id)
            throw conflict("You cannot change your own account status.");
          const current = await User.findById(id)
            .select("+passwordHash")
            .session(session);
          if (status === "active" && !current?.passwordHash)
            throw conflict(
              "The invitation must be accepted before activation.",
            );
          user.status = status;
          await user.save({ session });
          if (status === "disabled") {
            const now = new Date();
            await Session.updateMany(
              { user: id, revokedAt: null },
              { $set: { revokedAt: now } },
            ).session(session);
            await PasswordResetToken.updateMany(
              { user: id, usedAt: null },
              { $set: { usedAt: now } },
            ).session(session);
            await StaffInvitation.updateMany(
              { user: id, usedAt: null },
              { $set: { usedAt: now } },
            ).session(session);
          }
          await audit(
            request,
            `staff.status.${status}`,
            "user",
            id,
            undefined,
            session,
          );
          return staffProfile(user);
        },
      );
      response.json(success(result));
    },
  );

  router.post(
    "/:id/sessions/revoke",
    requirePermissions("sessions.revoke", "staff.read"),
    async (request, response) => {
      const id = parse(idSchema, request.params.id);
      const count = await adminWrite(
        request,
        ["sessions.revoke", "staff.read"],
        async (session, permissions) => {
          await manageableStaff(id, permissions, session);
          const result = await Session.updateMany(
            { user: id, revokedAt: null },
            { $set: { revokedAt: new Date() } },
          ).session(session);
          await audit(
            request,
            "staff.sessions.revoke",
            "user",
            id,
            undefined,
            session,
          );
          return result.modifiedCount;
        },
      );
      response.json(success({ count }));
    },
  );

  router.get(
    "/:id/activity",
    requirePermissions("staff.read", "audit.read"),
    async (request, response) => {
      const id = parse(idSchema, request.params.id);
      const logs = await AuditLog.find({
        $or: [{ resource: "user", resourceId: id }, { actor: id }],
      })
        .sort({ createdAt: -1 })
        .limit(30);
      response.json(
        success(
          logs.map((log) => ({
            id: log.id as string,
            action: log.action,
            timestamp: log.createdAt,
            summary: log.summary,
          })),
        ),
      );
    },
  );
  return router;
}
