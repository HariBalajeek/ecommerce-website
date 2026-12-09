import type { Request } from "express";
import type { ClientSession } from "mongoose";
import type { StaffProfile } from "@ecommerce/types";
import { AuditLog, SecurityEvent, User } from "../../database/models.js";

export type UserDocument = InstanceType<typeof User>;
export function staffProfile(user: UserDocument): StaffProfile {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    imageRef: user.imageRef,
    jobTitle: user.jobTitle,
    department: user.department,
    roles: user.roles.map(String),
    status: user.status,
    invitationStatus: user.invitationAccepted
      ? "accepted"
      : user.status === "invited"
        ? "pending"
        : "none",
    lastLogin: user.lastLogin?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}
export const device = (request: Request) =>
  (request.get("user-agent") ?? "Unknown device").slice(0, 240);
export async function audit(
  request: Request,
  action: string,
  resource: string,
  resourceId?: string,
  summary?: string,
  session?: ClientSession,
) {
  await new AuditLog({
    actor: request.actor?.id,
    action,
    resource,
    resourceId,
    correlationId: request.correlationId,
    summary,
    device: device(request),
  }).save({ session });
}
export async function securityEvent(
  request: Request,
  kind: string,
  user?: string,
  session?: ClientSession,
) {
  await new SecurityEvent({
    kind,
    user,
    correlationId: request.correlationId,
    device: device(request),
    expiresAt: new Date(Date.now() + 30 * 86_400_000),
  }).save({ session });
}
