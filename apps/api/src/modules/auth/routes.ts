import { Router, type CookieOptions, type Request } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type { Environment } from "../../config/env.js";
import { transaction } from "../../database/connection.js";
import {
  AuditLog,
  LoginThrottle,
  PasswordResetToken,
  RefreshToken,
  Session,
  StaffInvitation,
  User,
  UserPreference,
} from "../../database/models.js";
import {
  actor,
  emailSchema,
  HttpError,
  invalid,
  parse,
  passwordSchema,
  rawPasswordSchema,
  unauthorized,
} from "../../shared/http.js";
import { success } from "../../shared/responses.js";
import {
  audit,
  device,
  securityEvent,
  staffProfile,
} from "../accounts/records.js";
import {
  checkPassword,
  digest,
  hashPassword,
  signAccess,
  token,
} from "./crypto.js";
import { authenticate, permissionsFor } from "./guards.js";
import { mailLink, type MailProvider } from "./mail.js";

const tokenSchema = z
  .string()
  .regex(/^[\w-]{43}$/, "The link is invalid or expired.");
const emailPassword = z
  .object({ email: emailSchema, password: rawPasswordSchema })
  .strict();
const confirmation = z
  .object({ token: tokenSchema, password: passwordSchema })
  .strict();
const invalidLink = () =>
  new HttpError(400, "INVALID_LINK", "The link is invalid or expired.");
const cookiePath = "/api/v1/auth";
let dummy: Promise<string> | undefined;

function requestToken(request: Request, name: string) {
  const raw = request
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1);
  const parsed = tokenSchema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}

export function authRoutes(env: Environment, mail?: MailProvider) {
  const router = Router();
  const cookie =
    env.NODE_ENV === "production" ? "__Secure-admin_refresh" : "admin_refresh";
  const cookieOptions: CookieOptions = {
    httpOnly: true,
    secure:
      env.NODE_ENV === "production" || env.adminOrigin.startsWith("https://"),
    sameSite: "strict",
    path: cookiePath,
  };
  const secret = env.JWT_REFRESH_SECRET ?? "";
  const hashToken = (kind: string, raw: string) => digest(secret, kind, raw);
  const auth = authenticate(env);
  async function notifyPasswordChange(
    request: Request,
    user: { id: string; email: string },
  ) {
    if (!mail) return;
    try {
      const settings = await UserPreference.findOne({ user: user.id });
      if (settings?.securityNotifications === false) return;
      await mail.send({
        to: user.email,
        subject: "Your admin password was changed",
        url: new URL("/account/security", env.adminOrigin).href,
      });
    } catch {
      await securityEvent(request, "mail.delivery.failure", user.id);
    }
  }
  const throttle = (limit: number) =>
    rateLimit({
      limit,
      windowMs: 15 * 60_000,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      handler: (_request, _response, next) =>
        next(
          new HttpError(
            429,
            "RATE_LIMIT",
            "Too many requests. Try again later.",
          ),
        ),
    });

  router.use((request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    if (
      request.method !== "GET" &&
      (request.get("origin") !== env.adminOrigin ||
        request.get("x-admin-request") !== "1")
    ) {
      throw new HttpError(
        403,
        "UNTRUSTED_ORIGIN",
        "Request origin is not allowed.",
      );
    }
    next();
  });

  router.post("/login", throttle(30), async (request, response) => {
    const input = parse(emailPassword, request.body);
    const key = hashToken("login", input.email);
    const now = new Date();
    const store = await LoginThrottle.findOne({ key, expiresAt: { $gt: now } });
    const user = await User.findOne({ email: input.email }).select(
      "+passwordHash",
    );
    dummy ??= hashPassword(token());
    const valid = await checkPassword(
      user?.passwordHash ?? (await dummy),
      input.password,
    );
    if (
      !user ||
      !user.passwordHash ||
      !valid ||
      user.status !== "active" ||
      (store?.failures ?? 0) >= env.LOGIN_FAILURE_LIMIT
    ) {
      if (!store || store.failures < env.LOGIN_FAILURE_LIMIT) {
        await LoginThrottle.findOneAndUpdate(
          { key },
          [
            {
              $set: {
                failures: {
                  $cond: [
                    { $gt: ["$expiresAt", now] },
                    { $add: ["$failures", 1] },
                    1,
                  ],
                },
                expiresAt: {
                  $cond: [
                    { $gt: ["$expiresAt", now] },
                    "$expiresAt",
                    new Date(now.getTime() + env.LOGIN_LOCK_MINUTES * 60_000),
                  ],
                },
              },
            },
          ],
          { upsert: true, updatePipeline: true },
        ).catch((error) => {
          if (error?.code !== 11000) throw error;
        });
      }
      await securityEvent(request, "login.failure", user?.id);
      await new AuditLog({
        action: "auth.login.failure",
        resource: "user",
        resourceId: user?.id,
        outcome: "denied",
        correlationId: request.correlationId,
        device: device(request),
      }).save();
      throw invalid();
    }
    const raw = token();
    const expiresAt = new Date(now.getTime() + env.REFRESH_TOKEN_EXPIRY);
    const result = await transaction(async (session) => {
      const current = await User.findOneAndUpdate(
        { _id: user.id, status: "active", passwordHash: user.passwordHash },
        { $set: { lastLogin: now } },
        { returnDocument: "after", session },
      );
      if (!current) throw invalid();
      await LoginThrottle.deleteOne({ key }).session(session);
      const record = await new Session({
        user: current.id,
        device: device(request),
        lastActivity: now,
        expiresAt,
      }).save({ session });
      await new RefreshToken({
        session: record.id,
        digest: hashToken("refresh", raw),
        expiresAt,
      }).save({ session });
      request.actor = {
        ...staffProfile(current),
        sessionId: record.id,
        permissions: await permissionsFor(current, session),
      };
      await audit(
        request,
        "auth.login",
        "user",
        current.id,
        undefined,
        session,
      );
      return {
        accessToken: await signAccess(env, current.id, record.id),
        user: request.actor,
      };
    });
    response
      .cookie(cookie, raw, {
        ...cookieOptions,
        maxAge: env.REFRESH_TOKEN_EXPIRY,
      })
      .json(success(result));
  });

  router.post("/refresh", throttle(90), async (request, response) => {
    const raw = requestToken(request, cookie);
    if (!raw) throw unauthorized();
    const replacement = token();
    const now = new Date();
    const result = await transaction(async (session) => {
      const record = await RefreshToken.findOne({
        digest: hashToken("refresh", raw),
        expiresAt: { $gt: now },
      }).session(session);
      if (!record) return null;
      const current = await Session.findOne({
        _id: record.session,
        expiresAt: { $gt: now },
      }).session(session);
      if (!current) return null;
      const user = await User.findById(current.user).session(session);
      if (!user || user.status !== "active") return "disabled" as const;
      if (current.revokedAt) return null;
      if (record.usedAt) {
        await Session.updateOne(
          { _id: current.id, revokedAt: null },
          { $set: { revokedAt: now } },
        ).session(session);
        await securityEvent(
          request,
          "refresh.reuse",
          String(current.user),
          session,
        );
        await audit(
          request,
          "session.revoke.reuse",
          "session",
          current.id,
          undefined,
          session,
        );
        return null;
      }

      record.usedAt = now;
      await record.save({ session });
      current.lastActivity = now;
      await current.save({ session });
      await new RefreshToken({
        session: current.id,
        digest: hashToken("refresh", replacement),
        expiresAt: current.expiresAt,
      }).save({ session });
      return {
        accessToken: await signAccess(env, user.id, current.id),
        user: {
          ...staffProfile(user),
          sessionId: current.id,
          permissions: await permissionsFor(user, session),
        },
        expiry: current.expiresAt.getTime(),
      };
    });
    if (!result || result === "disabled") {
      response.clearCookie(cookie, cookieOptions);
      if (result === "disabled")
        throw new HttpError(
          403,
          "ACCOUNT_DISABLED",
          "Account access has been disabled.",
        );
      throw unauthorized();
    }
    const { expiry, ...payload } = result;
    response
      .cookie(cookie, replacement, {
        ...cookieOptions,
        maxAge: Math.max(0, expiry - Date.now()),
      })
      .json(success(payload));
  });

  router.post("/logout", async (request, response) => {
    const raw = requestToken(request, cookie);
    if (raw)
      await transaction(async (session) => {
        const saved = await RefreshToken.findOne({
          digest: hashToken("refresh", raw),
          expiresAt: { $gt: new Date() },
        }).session(session);
        if (!saved) return;
        const record = await Session.findOneAndUpdate(
          { _id: saved.session, revokedAt: null },
          { $set: { revokedAt: new Date() } },
          { session },
        );
        if (record)
          await new AuditLog({
            actor: record.user,
            action: "auth.logout",
            resource: "session",
            resourceId: record.id,
            correlationId: request.correlationId,
            device: device(request),
          }).save({ session });
      });
    response
      .clearCookie(cookie, cookieOptions)
      .json(success({ signedOut: true }));
  });

  router.get("/me", auth, (request, response) => {
    response.json(success(actor(request)));
  });
  router.post("/password", auth, throttle(20), async (request, response) => {
    const body = parse(
      z
        .object({
          currentPassword: rawPasswordSchema,
          password: passwordSchema,
        })
        .strict(),
      request.body,
    );
    const current = await User.findById(actor(request).id).select(
      "+passwordHash",
    );
    if (
      !current?.passwordHash ||
      !(await checkPassword(current.passwordHash, body.currentPassword))
    )
      throw invalid();
    const passwordHash = await hashPassword(body.password);
    await transaction(async (session) => {
      const changed = await User.updateOne(
        {
          _id: current.id,
          status: "active",
          passwordHash: current.passwordHash,
        },
        { $set: { passwordHash } },
      ).session(session);
      if (changed.modifiedCount !== 1) throw unauthorized();
      await Session.updateMany(
        { user: current.id, revokedAt: null },
        { $set: { revokedAt: new Date() } },
      ).session(session);
      await PasswordResetToken.updateMany(
        { user: current.id, usedAt: null },
        { $set: { usedAt: new Date() } },
      ).session(session);
      await audit(
        request,
        "auth.password.change",
        "user",
        current.id,
        undefined,
        session,
      );
    });
    response
      .clearCookie(cookie, cookieOptions)
      .json(success({ changed: true }));
    void notifyPasswordChange(request, current).catch(() =>
      console.error("Security notification failed."),
    );
  });

  router.post("/forgot-password", throttle(10), async (request, response) => {
    const { email } = parse(
      z.object({ email: emailSchema }).strict(),
      request.body,
    );
    if (mail) {
      void (async () => {
        const user = await User.findOne({ email, status: "active" });
        if (!user) return;
        const raw = token();
        await new PasswordResetToken({
          user: user.id,
          digest: hashToken("password-reset", raw),
          expiresAt: new Date(Date.now() + 30 * 60_000),
        }).save();
        try {
          await mail.send({
            to: user.email,
            subject: "Reset your admin password",
            url: mailLink(env, "/reset-password", raw),
          });
        } catch {
          await securityEvent(request, "mail.delivery.failure", user.id);
        }
      })().catch(() => console.error("Password reset delivery failed."));
    }
    response.status(202).json(success({ accepted: true }));
  });

  router.post("/reset-password", throttle(20), async (request, response) => {
    const input = parse(confirmation, request.body);
    const passwordHash = await hashPassword(input.password);
    const recipient = await transaction(async (session) => {
      const now = new Date();
      const record = await PasswordResetToken.findOneAndUpdate(
        {
          digest: hashToken("password-reset", input.token),
          usedAt: null,
          expiresAt: { $gt: now },
        },
        { $set: { usedAt: now } },
        { session },
      );
      if (!record) throw invalidLink();
      const user = await User.findOneAndUpdate(
        { _id: record.user, status: "active" },
        { $set: { passwordHash } },
        { session },
      );
      if (!user) throw invalidLink();
      await PasswordResetToken.updateMany(
        { user: user.id, usedAt: null },
        { $set: { usedAt: now } },
      ).session(session);
      await Session.updateMany(
        { user: user.id, revokedAt: null },
        { $set: { revokedAt: now } },
      ).session(session);
      await audit(
        request,
        "auth.password.reset",
        "user",
        user.id,
        undefined,
        session,
      );
      return { id: user.id as string, email: user.email };
    });
    response
      .clearCookie(cookie, cookieOptions)
      .json(success({ changed: true }));
    void notifyPasswordChange(request, recipient).catch(() =>
      console.error("Security notification failed."),
    );
  });

  router.post("/accept-invitation", throttle(20), async (request, response) => {
    const input = parse(confirmation, request.body);
    const passwordHash = await hashPassword(input.password);
    await transaction(async (session) => {
      const now = new Date();
      const invitation = await StaffInvitation.findOneAndUpdate(
        {
          digest: hashToken("invitation", input.token),
          usedAt: null,
          expiresAt: { $gt: now },
        },
        { $set: { usedAt: now } },
        { session },
      );
      if (!invitation) throw invalidLink();
      const user = await User.findOneAndUpdate(
        { _id: invitation.user, status: "invited" },
        {
          $set: { status: "active", passwordHash, invitationAccepted: true },
        },
        { session },
      );
      if (!user) throw invalidLink();
      await StaffInvitation.updateMany(
        { user: user.id, usedAt: null },
        { $set: { usedAt: now } },
      ).session(session);
      await audit(
        request,
        "staff.invitation.accept",
        "user",
        user.id,
        undefined,
        session,
      );
    });
    response.json(success({ activated: true }));
  });
  return router;
}
