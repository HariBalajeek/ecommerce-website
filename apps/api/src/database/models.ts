import { commerceModels } from "../modules/commerce/models.js";
import { Schema, model } from "mongoose";

const objectId = Schema.Types.ObjectId;
const options = { timestamps: true, versionKey: false } as const;
const hidden = { type: String, required: true, select: false } as const;
const normalize = (max: number) => ({
  type: String,
  trim: true,
  maxlength: max,
  default: "",
});
const userRef = { type: objectId, ref: "User", required: true } as const;
const expires = { type: Date, required: true } as const;

const userSchema = new Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      unique: true,
    },
    firstName: { type: String, trim: true, required: true, maxlength: 80 },
    lastName: { type: String, trim: true, required: true, maxlength: 80 },
    phone: normalize(40),
    imageRef: normalize(250),
    jobTitle: normalize(100),
    department: normalize(100),
    passwordHash: { type: String, select: false },
    status: {
      type: String,
      enum: ["invited", "active", "disabled"] as const,
      required: true,
      index: true,
    },
    invitationAccepted: { type: Boolean, default: false },
    roles: [{ type: objectId, ref: "Role", required: true }],
    lastLogin: Date,
  },
  options,
);
userSchema.index({ roles: 1, status: 1 });
userSchema.index({ lastName: 1, firstName: 1 });
export const User = model("User", userSchema);

const permissionSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    module: { type: String, required: true },
    action: { type: String, required: true },
  },
  options,
);
export const Permission = model("Permission", permissionSchema);

const roleSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    nameKey: { type: String, required: true, unique: true },
    description: normalize(400),
    systemKey: { type: String, unique: true, sparse: true },
    protected: { type: Boolean, default: false },
    permissions: [{ type: String, required: true }],
    active: { type: Boolean, default: true },
  },
  options,
);
export const Role = model("Role", roleSchema);

const sessionSchema = new Schema(
  {
    user: userRef,
    device: normalize(240),
    lastActivity: { type: Date, required: true },
    expiresAt: expires,
    revokedAt: Date,
  },
  options,
);
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
sessionSchema.index({ user: 1, revokedAt: 1 });
export const Session = model("Session", sessionSchema);

const refreshSchema = new Schema(
  {
    session: { type: objectId, ref: "Session", required: true },
    digest: { ...hidden, unique: true },
    expiresAt: expires,
    usedAt: Date,
  },
  options,
);
refreshSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const RefreshToken = model("RefreshToken", refreshSchema);

function oneTimeSchema() {
  const schema = new Schema(
    {
      user: userRef,
      digest: { ...hidden, unique: true },
      expiresAt: expires,
      usedAt: Date,
    },
    options,
  );
  schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  schema.index({ user: 1, usedAt: 1 });
  return schema;
}
export const StaffInvitation = model("StaffInvitation", oneTimeSchema());
export const PasswordResetToken = model("PasswordResetToken", oneTimeSchema());

const auditSchema = new Schema(
  {
    actor: { type: objectId, ref: "User" },
    action: { type: String, required: true },
    resource: { type: String, required: true },
    resourceId: String,
    outcome: { type: String, enum: ["success", "denied"], default: "success" },
    correlationId: { type: String, required: true },
    summary: normalize(300),
    device: normalize(240),
  },
  options,
);
auditSchema.index({ createdAt: -1 });
auditSchema.index({ resource: 1, resourceId: 1, createdAt: -1 });
export const AuditLog = model("AuditLog", auditSchema);

export const UserPreference = model(
  "UserPreference",
  new Schema(
    {
      user: { ...userRef, unique: true },
      appearance: { type: Schema.Types.Mixed, default: () => ({}) },
      securityNotifications: { type: Boolean, default: true },
    },
    options,
  ),
);

const eventSchema = new Schema(
  {
    user: { type: objectId, ref: "User" },
    kind: { type: String, required: true },
    correlationId: String,
    device: normalize(240),
    expiresAt: expires,
  },
  options,
);
eventSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const SecurityEvent = model("SecurityEvent", eventSchema);
const throttleSchema = new Schema(
  {
    key: { ...hidden, unique: true },
    failures: { type: Number, default: 0 },
    expiresAt: expires,
  },
  options,
);
throttleSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const LoginThrottle = model("LoginThrottle", throttleSchema);

// Administrative writes serialize through one existing document before rechecking delegation.
export const AdministrationLock = model(
  "AdministrationLock",
  new Schema(
    {
      key: { type: String, required: true, unique: true },
      revision: { type: Number, default: 0 },
    },
    options,
  ),
);

const models = [
  User,
  Role,
  Permission,
  Session,
  RefreshToken,
  StaffInvitation,
  PasswordResetToken,
  AuditLog,
  UserPreference,
  SecurityEvent,
  LoginThrottle,
  AdministrationLock,
  ...commerceModels,
];
export async function prepareDatabase() {
  for (const collection of models) {
    await collection.createCollection().catch((error) => {
      if (error?.code !== 48) throw error;
    });
    await collection.createIndexes();
  }
}
