import type { Request } from "express";
import type { ClientSession } from "mongoose";
import { transaction } from "../../database/connection.js";
import {
  AdministrationLock,
  Role,
  Session,
  User,
} from "../../database/models.js";
import {
  actor,
  forbidden,
  HttpError,
  missing,
  unauthorized,
} from "../../shared/http.js";
import { permissionsFor } from "../auth/guards.js";
import type { UserDocument } from "../accounts/records.js";

export function canDelegate(effective: string[], delegated: string[]) {
  if (!delegated.every((permission) => effective.includes(permission)))
    throw forbidden();
}

export function adminWrite<T>(
  request: Request,
  keys: string[],
  operation: (session: ClientSession, permissions: string[]) => Promise<T>,
) {
  return transaction(async (session) => {
    const locked = await AdministrationLock.updateOne(
      { key: "writes" },
      { $inc: { revision: 1 } },
    ).session(session);
    if (!locked.matchedCount)
      throw new HttpError(
        503,
        "DATABASE_SETUP_REQUIRED",
        "Initialize the database to continue.",
      );
    const current = actor(request);
    const user = await User.findById(current.id).session(session);
    const login = await Session.exists({
      _id: current.sessionId,
      user: current.id,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    }).session(session);
    if (!user || user.status !== "active" || !login) throw unauthorized();
    const permissions = await permissionsFor(user, session);
    if (!keys.every((key) => permissions.includes(key))) throw forbidden();
    return operation(session, permissions);
  });
}

export async function delegatedRoles(
  ids: string[],
  effective: string[],
  session: ClientSession,
) {
  const roles = await Role.find({ _id: { $in: ids } }).session(session);
  if (
    roles.length !== ids.length ||
    roles.some((role) => role.protected || !role.active)
  )
    throw forbidden();
  canDelegate(
    effective,
    roles.flatMap((role) => role.permissions),
  );
  return roles.map((role) => role._id);
}

export async function manageableStaff(
  id: string,
  effective: string[],
  session: ClientSession,
): Promise<UserDocument> {
  const user = await User.findById(id).session(session);
  if (!user) throw missing();
  const roles = await Role.find({ _id: { $in: user.roles } }).session(session);
  if (roles.some((role) => role.protected)) throw forbidden();
  canDelegate(
    effective,
    roles.flatMap((role) => role.permissions),
  );
  return user;
}
