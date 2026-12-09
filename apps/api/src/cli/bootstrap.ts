import type { Environment } from "../config/env.js";
import { connectDatabase, transaction } from "../database/connection.js";
import {
  AdministrationLock,
  AuditLog,
  Role,
  User,
  UserPreference,
  prepareDatabase,
} from "../database/models.js";
import { seedAdministration } from "../modules/administration/seed.js";
import { superKey } from "../modules/administration/registry.js";
import { hashPassword } from "../modules/auth/crypto.js";
import { emailSchema, passwordSchema } from "../shared/http.js";
import { randomUUID } from "node:crypto";

export async function initialize(env: Environment) {
  if (!env.MONGODB_URI)
    throw new Error("Set MONGODB_URI before initialization.");
  await connectDatabase(env);
  await prepareDatabase();
  await seedAdministration();
}

export async function bootstrap(
  env: Environment,
  credentials: { email?: string; password?: string },
) {
  const email = emailSchema.safeParse(credentials.email);
  const password = passwordSchema.safeParse(credentials.password);
  if (!email.success || !password.success)
    throw new Error(
      "Provide a valid BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD (12–128 characters).",
    );
  await initialize(env);
  const passwordHash = await hashPassword(password.data);
  return transaction(async (session) => {
    await AdministrationLock.updateOne(
      { key: "writes" },
      { $inc: { revision: 1 } },
    ).session(session);
    const role = await Role.findOne({
      systemKey: superKey,
      active: true,
      protected: true,
    }).session(session);
    if (!role) throw new Error("Protected administrator role is unavailable.");
    const existing = await User.findOne({ roles: role._id }).session(session);
    if (existing) {
      if (existing.email !== email.data || existing.status !== "active")
        throw new Error(
          "A protected administrator already exists. Bootstrap made no account changes.",
        );
      return "already initialized";
    }
    if (await User.exists({ email: email.data }).session(session))
      throw new Error(
        "The bootstrap email is already in use. Bootstrap made no account changes.",
      );
    const user = await new User({
      email: email.data,
      passwordHash,
      firstName: "Super",
      lastName: "Administrator",
      roles: [role._id],
      status: "active",
    }).save({ session });
    await new UserPreference({ user: user.id }).save({ session });
    await new AuditLog({
      action: "administrator.bootstrap",
      resource: "user",
      resourceId: user.id,
      correlationId: randomUUID(),
    }).save({ session });
    return "created";
  });
}
