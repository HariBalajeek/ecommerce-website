import type { RequestHandler } from "express";
import type { ClientSession } from "mongoose";
import { Role, Session, User } from "../../database/models.js";
import type { Environment } from "../../config/env.js";
import {
  actor,
  forbidden,
  HttpError,
  unauthorized,
} from "../../shared/http.js";
import { staffProfile, type UserDocument } from "../accounts/records.js";
import { permissionKeys } from "../administration/registry.js";
import { verifyAccess } from "./crypto.js";

export async function permissionsFor(
  user: UserDocument,
  session?: ClientSession,
) {
  if (user.status !== "active") return [];
  const roles = await Role.find({
    _id: { $in: user.roles },
    active: true,
  }).session(session ?? null);
  return [...new Set(roles.flatMap((role) => role.permissions))].filter(
    (permission) => permissionKeys.has(permission),
  );
}
export function authenticate(env: Environment): RequestHandler {
  return async (request, _, next) => {
    const header = request.get("authorization");
    if (!header?.startsWith("Bearer ") || header.length > 4096)
      throw unauthorized();
    const claims = await verifyAccess(env, header.slice(7));
    const session = await Session.findOne({
      _id: claims.sid,
      user: claims.user,
      expiresAt: { $gt: new Date() },
    });
    if (!session) throw unauthorized();
    const user = await User.findById(claims.user);
    if (!user) throw unauthorized();
    if (user.status !== "active")
      throw new HttpError(
        403,
        "ACCOUNT_DISABLED",
        "Account access has been disabled.",
      );
    if (session.revokedAt) throw unauthorized();
    request.actor = {
      ...staffProfile(user),
      permissions: await permissionsFor(user),
      sessionId: session.id,
    };
    if (Date.now() - session.lastActivity.getTime() > 60_000) {
      await Session.updateOne(
        { _id: session.id, revokedAt: null },
        { $max: { lastActivity: new Date() } },
      );
    }
    next();
  };
}
export function requirePermissions(...keys: string[]): RequestHandler {
  if (!keys.length || keys.some((key) => !permissionKeys.has(key)))
    throw new Error("Invalid route permission configuration");
  return (request, _, next) => {
    if (!keys.every((key) => actor(request).permissions.includes(key)))
      throw forbidden();
    next();
  };
}
