import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Server } from "node:http";
import { after, before, test } from "node:test";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { createApp } from "../src/app.js";
import { bootstrap } from "../src/cli/bootstrap.js";
import { readEnv, type Environment } from "../src/config/env.js";
import { disconnectDatabase } from "../src/database/connection.js";
import {
  AuditLog,
  PasswordResetToken,
  Role,
  SecurityEvent,
  StaffInvitation,
  User,
} from "../src/database/models.js";
import { verifyAccess, signAccess } from "../src/modules/auth/crypto.js";
import type { MailMessage } from "../src/modules/auth/mail.js";
import type {
  AuthUser,
  RoleRecord,
  StaffProfile,
  PageResult,
} from "@ecommerce/types";

const origin = "http://localhost:5174";
const adminEmail = "owner@example.test";
const password = "Test-only Long Password 492!";
let env: Environment;
let database: MongoMemoryReplSet | undefined;
let server: Server | undefined;
let mediaDirectory: string | undefined;
let base = "";
let admin: Credentials;
const mail: MailMessage[] = [];
interface Credentials {
  token: string;
  cookie: string;
  user: AuthUser;
}

before(
  async () => {
    database = await MongoMemoryReplSet.create({
      replSet: { count: 1, ip: "127.0.0.1", storageEngine: "wiredTiger" },
    });
    env = readEnv({
      NODE_ENV: "test",
      MONGODB_URI: database.getUri(),
      MONGODB_DB_NAME: `phase3_test_${randomBytes(6).toString("hex")}`,
      JWT_ACCESS_SECRET: randomBytes(32).toString("hex"),
      JWT_REFRESH_SECRET: randomBytes(32).toString("hex"),
      LOGIN_FAILURE_LIMIT: "3",
      ADMIN_ORIGIN: origin,
    });
    assert.equal(
      await bootstrap(env, { email: adminEmail, password }),
      "created",
    );
    mediaDirectory = await mkdtemp(join(tmpdir(), "ecommerce-media-routes-"));
    const previousMediaDirectory = process.env.COMMERCE_MEDIA_DIR;
    process.env.COMMERCE_MEDIA_DIR = mediaDirectory;
    try {
      server = createApp(env, {
        send: async (message) => {
          mail.push(message);
        },
      }).listen(0, "127.0.0.1");
    } finally {
      if (previousMediaDirectory === undefined)
        delete process.env.COMMERCE_MEDIA_DIR;
      else process.env.COMMERCE_MEDIA_DIR = previousMediaDirectory;
    }
    await once(server, "listening");
    const address = server.address();
    assert(address && typeof address !== "string");
    base = `http://127.0.0.1:${address.port}/api/v1`;
    admin = await login(adminEmail);
  },
  { timeout: 120_000 },
);

after(async () => {
  if (server)
    await new Promise<void>((resolve, reject) => {
      server?.close((error) => (error ? reject(error) : resolve()));
    });
  await disconnectDatabase();
  await database?.stop();
  if (mediaDirectory)
    await rm(mediaDirectory, { recursive: true, force: true });
});
function request(
  path: string,
  config: {
    method?: string;
    body?: unknown;
    credentials?: Partial<Credentials>;
    source?: string;
  } = {},
) {
  return fetch(base + path, {
    method: config.method ?? "GET",
    headers: {
      Origin: config.source ?? origin,
      "X-Admin-Request": "1",
      ...(config.body !== undefined && { "Content-Type": "application/json" }),
      ...(config.credentials?.token && {
        Authorization: `Bearer ${config.credentials.token}`,
      }),
      ...(config.credentials?.cookie && { Cookie: config.credentials.cookie }),
    },
    body: config.body === undefined ? undefined : JSON.stringify(config.body),
  });
}
async function success<T>(res: Response, status = 200): Promise<T> {
  const data = (await res.json()) as { success: boolean; data: T };
  assert.equal(res.status, status, JSON.stringify(data));
  assert.equal(data.success, true);
  return data.data;
}
async function credentials(res: Response): Promise<Credentials> {
  const cookie = res.headers.get("set-cookie");
  assert(
    cookie &&
      cookie.includes("HttpOnly") &&
      cookie.includes("SameSite=Strict") &&
      cookie.includes("Path=/api/v1/auth"),
  );
  const { accessToken, user } = await success<{
    accessToken: string;
    user: AuthUser;
  }>(res);
  return { cookie: cookie.split(";")[0] ?? "", token: accessToken, user };
}
async function login(email: string) {
  return credentials(
    await request("/auth/login", { method: "POST", body: { email, password } }),
  );
}
async function createStaff(email: string, roles: string[] = []) {
  return success<StaffProfile>(
    await request("/staff", {
      method: "POST",
      credentials: admin,
      body: { firstName: "Test", lastName: "Operator", email, password, roles },
    }),
    201,
  );
}
async function createRole(name: string, permissions: string[]) {
  return success<RoleRecord>(
    await request("/roles", {
      method: "POST",
      credentials: admin,
      body: { name, permissions, description: "" },
    }),
    201,
  );
}
async function mailToken(email: string, previous?: string) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const message = [...mail]
      .reverse()
      .find((entry) => entry.to === email && Boolean(new URL(entry.url).hash));
    const raw =
      message &&
      new URLSearchParams(new URL(message.url).hash.slice(1)).get("token");
    if (raw && raw !== previous) return raw;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("Expected a fresh captured message");
}

test("live readiness, bootstrap repeatability, Argon2id, CORS and secret exclusion", async () => {
  assert.equal(
    (await success<{ database: string }>(await request("/ready"))).database,
    "connected",
  );
  assert.equal(
    await bootstrap(env, { email: adminEmail, password }),
    "already initialized",
  );
  await assert.rejects(
    bootstrap(env, { email: "another@example.test", password }),
    /already exists/,
  );
  const row = await User.findById(admin.user.id).select("+passwordHash");
  assert.match(row?.passwordHash ?? "", /^\$argon2id\$/);
  const res = await request("/auth/me", { credentials: admin });
  assert.equal(res.headers.get("access-control-allow-origin"), origin);
  const data = await success<AuthUser>(res);
  assert.equal(data.email, adminEmail);
  assert(!("passwordHash" in data) && !("digest" in data));
  assert.equal(
    (
      await request("/auth/refresh", {
        method: "POST",
        source: "https://untrusted.example",
        credentials: admin,
      })
    ).status,
    403,
  );
});

test("invalid and disabled logins are indistinguishable, with configurable account throttling", async () => {
  const staff = await createStaff("disabled@example.test");
  await success(
    await request(`/staff/${staff.id}/status`, {
      method: "PUT",
      credentials: admin,
      body: { status: "disabled" },
    }),
  );
  const results = await Promise.all([
    request("/auth/login", {
      method: "POST",
      body: { email: staff.email, password },
    }),
    request("/auth/login", {
      method: "POST",
      body: { email: "missing@example.test", password },
    }),
  ]);
  assert(results.every((res) => res.status === 401));
  assert.deepEqual(await results[0]?.json(), await results[1]?.json());
  const locked = await createStaff("locked@example.test");
  for (let count = 0; count < 3; count++) {
    assert.equal(
      (
        await request("/auth/login", {
          method: "POST",
          body: { email: locked.email, password: "wrong" },
        })
      ).status,
      401,
    );
  }
  assert.equal(
    (
      await request("/auth/login", {
        method: "POST",
        body: { email: locked.email, password },
      })
    ).status,
    401,
  );
  assert(await SecurityEvent.exists({ kind: "login.failure", user: staff.id }));
});

test("short JWT expiration, rotation, refresh reuse revocation, and logout", async () => {
  const short = await signAccess(
    { ...env, ACCESS_TOKEN_EXPIRY: 1000 },
    admin.user.id,
    admin.user.sessionId,
  );
  await new Promise((resolve) => setTimeout(resolve, 1100));
  await assert.rejects(verifyAccess(env, short));
  const loginSession = await login(adminEmail);
  const rotated = await credentials(
    await request("/auth/refresh", {
      method: "POST",
      credentials: loginSession,
    }),
  );
  assert.notEqual(rotated.cookie, loginSession.cookie);
  assert.equal(
    (
      await request("/auth/refresh", {
        method: "POST",
        credentials: loginSession,
      })
    ).status,
    401,
  );
  assert.equal(
    (await request("/auth/me", { credentials: rotated })).status,
    401,
  );
  assert(await SecurityEvent.exists({ kind: "refresh.reuse" }));
  const logout = await login(adminEmail);
  await success(
    await request("/auth/logout", { method: "POST", credentials: logout }),
  );
  assert.equal(
    (await request("/auth/me", { credentials: logout })).status,
    401,
  );
});

test("role union, live changes, delegation and protected administrator safeguards", async () => {
  const reader = await createRole("Test reader", [
    "staff.read",
    "roles.read",
    "roles.assign",
    "roles.create",
  ]);
  const dashboards = await createRole("Test dashboard", ["dashboard.read"]);
  const person = await createStaff("delegate@example.test", [
    reader.id,
    dashboards.id,
  ]);
  const staff = await login(person.email);
  assert.deepEqual(
    new Set(staff.user.permissions),
    new Set([...reader.permissions, ...dashboards.permissions]),
  );
  assert.equal((await request("/staff", { credentials: staff })).status, 200);
  assert.equal((await request("/audit", { credentials: staff })).status, 403);
  assert.equal(
    (
      await request("/roles", {
        method: "POST",
        credentials: staff,
        body: { name: "Escalated", permissions: ["audit.export"] },
      })
    ).status,
    403,
  );
  const superRole = await Role.findOne({ protected: true });
  assert(superRole);
  for (const target of [staff, admin]) {
    assert.equal(
      (
        await request(`/staff/${person.id}/roles`, {
          method: "PUT",
          credentials: target,
          body: { roles: [superRole.id] },
        })
      ).status,
      403,
    );
  }
  assert.equal(
    (
      await request(`/staff/${admin.user.id}/status`, {
        method: "PUT",
        credentials: admin,
        body: { status: "disabled" },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request(`/roles/${superRole.id}`, {
        method: "DELETE",
        credentials: admin,
      })
    ).status,
    403,
  );
  await success(
    await request(`/roles/${reader.id}`, {
      method: "PATCH",
      credentials: admin,
      body: { name: reader.name, permissions: ["roles.read"] },
    }),
  );
  assert.equal((await request("/staff", { credentials: staff })).status, 403);
  assert.equal(
    (
      await request(`/roles/${reader.id}`, {
        method: "DELETE",
        credentials: admin,
      })
    ).status,
    409,
  );
});

test("staff create, listing, edit, per-user preferences and object-scoped sessions", async () => {
  const staff = await createStaff("account@example.test");
  const own = await login(staff.email);
  const result = await success<PageResult<StaffProfile>>(
    await request(
      "/staff?search=account%40example.test&status=active&pageSize=5",
      { credentials: admin },
    ),
  );
  assert.equal(result.total, 1);
  assert.equal(result.items[0]?.id, staff.id);
  const updated = await success<StaffProfile>(
    await request(`/staff/${staff.id}`, {
      method: "PATCH",
      credentials: admin,
      body: { department: "Operations" },
    }),
  );
  assert.equal(updated.department, "Operations");
  assert.equal(
    (
      await request(`/staff/${staff.id}`, {
        method: "PATCH",
        credentials: admin,
        body: { passwordHash: "untrusted" },
      })
    ).status,
    400,
  );
  await success(
    await request("/account/preferences", {
      method: "PUT",
      credentials: own,
      body: { securityNotifications: false },
    }),
  );
  assert.equal(
    (
      await success<{ securityNotifications: boolean }>(
        await request("/account/preferences", { credentials: own }),
      )
    ).securityNotifications,
    false,
  );
  assert.equal(
    (
      await success<{ securityNotifications: boolean }>(
        await request("/account/preferences", { credentials: admin }),
      )
    ).securityNotifications,
    true,
  );
  assert.equal(
    (
      await request("/account/sessions/revoke", {
        method: "POST",
        credentials: own,
        body: { scope: "one", id: admin.user.sessionId },
      })
    ).status,
    404,
  );
  await success(
    await request(`/staff/${staff.id}/sessions/revoke`, {
      method: "POST",
      credentials: admin,
    }),
  );
  assert.equal((await request("/auth/me", { credentials: own })).status, 401);
  assert(
    await AuditLog.exists({ action: "staff.update", resourceId: staff.id }),
  );
  const csv = await request("/audit/export", { credentials: admin });
  assert.equal(csv.status, 200);
  assert.match(await csv.text(), /staff\.update/);
});

test("invitation and reset expiration and single-use activation", async () => {
  const email = "invited@example.test";
  const invited = await success<{ user: StaffProfile }>(
    await request("/staff/invitations", {
      method: "POST",
      credentials: admin,
      body: { firstName: "Invited", lastName: "Staff", email },
    }),
    201,
  );
  const raw = await mailToken(email);
  assert(!JSON.stringify(invited).includes(raw));
  await StaffInvitation.updateOne(
    { user: invited.user.id },
    { $set: { expiresAt: new Date(Date.now() - 10_000) } },
  );
  assert.equal(
    (
      await request("/auth/accept-invitation", {
        method: "POST",
        body: { token: raw, password },
      })
    ).status,
    400,
  );
  const liveEmail = "activation@example.test";
  await success(
    await request("/staff/invitations", {
      method: "POST",
      credentials: admin,
      body: { firstName: "Active", lastName: "Staff", email: liveEmail },
    }),
    201,
  );
  const live = await mailToken(liveEmail);
  await success(
    await request("/auth/accept-invitation", {
      method: "POST",
      body: { token: live, password },
    }),
  );
  assert.equal(
    (
      await request("/auth/accept-invitation", {
        method: "POST",
        body: { token: live, password },
      })
    ).status,
    400,
  );
  const own = await login(liveEmail);
  const forgot = () =>
    request("/auth/forgot-password", {
      method: "POST",
      body: { email: liveEmail },
    });
  assert.equal((await forgot()).status, 202);
  const expired = await mailToken(liveEmail);
  await PasswordResetToken.updateOne(
    { user: own.user.id, usedAt: null },
    { $set: { expiresAt: new Date(Date.now() - 10_000) } },
  );
  assert.equal(
    (
      await request("/auth/reset-password", {
        method: "POST",
        body: { token: expired, password },
      })
    ).status,
    400,
  );
  assert.equal((await forgot()).status, 202);
  const reset = await mailToken(liveEmail, expired);
  await success(
    await request("/auth/reset-password", {
      method: "POST",
      body: { token: reset, password: "A second long demo password." },
    }),
  );
  assert.equal(
    (
      await request("/auth/reset-password", {
        method: "POST",
        body: { token: reset, password },
      })
    ).status,
    400,
  );
  assert.equal((await request("/auth/me", { credentials: own })).status, 401);
});

test("media upload enforces permissions and validation and preserves public URLs", async () => {
  const body = { name: "Invalid image", data: "bm90IGFuIGltYWdl" };
  const upload = (credentials?: Credentials, payload = body) =>
    request("/commerce/media", { method: "POST", credentials, body: payload });

  assert.equal((await upload()).status, 401);
  const staff = await createStaff("media-without-permission@example.test");
  assert.equal((await upload(await login(staff.email))).status, 403);
  const invalid = await upload(admin);
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).error.code, "INVALID_IMAGE");

  // A PNG header at a byte count that still fits the base64 request limit.
  const oversized = Buffer.alloc(2_000_001);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(oversized);
  oversized.write("IHDR", 12);
  const rejected = await upload(admin, {
    ...body,
    data: oversized.toString("base64"),
  });
  assert.equal(rejected.status, 400);
  assert.equal((await rejected.json()).error.code, "INVALID_IMAGE");

  const data =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j9r0AAAAASUVORK5CYII=";
  const payload = { name: "Test PNG", data };
  const image = await success<{ id: string; url: string }>(
    await upload(admin, payload),
    201,
  );
  assert.match(image.url, /^\/api\/v1\/shop\/media\/[a-f0-9]{64}\.png$/);
  const repeated = await success<{ id: string; url: string }>(
    await upload(admin, payload),
    201,
  );
  assert.equal(repeated.id, image.id);
  assert.equal(repeated.url, image.url);
  const publicImage = await fetch(new URL(image.url, base));
  assert.equal(publicImage.status, 200);
  assert.equal(publicImage.headers.get("content-type"), "image/png");
  assert.deepEqual(
    Buffer.from(await publicImage.arrayBuffer()),
    Buffer.from(data, "base64"),
  );
});

test("production configuration requires verified TLS and production cookies are Secure", async () => {
  assert.throws(
    () =>
      readEnv({
        NODE_ENV: "production",
        ADMIN_ORIGIN: "https://admin.example.test",
        JWT_ACCESS_SECRET: env.JWT_ACCESS_SECRET,
        JWT_REFRESH_SECRET: env.JWT_REFRESH_SECRET,
        MONGODB_URI: "mongodb+srv://cluster.example.test/?tls=false",
      }),
    /requires? verified TLS/,
  );
  const secureOrigin = "https://admin.example.test";
  const secured = createApp({
    ...env,
    NODE_ENV: "production",
    cloudinary: { cloudName: "unused", apiKey: "123", apiSecret: "unused" },
    adminOrigin: secureOrigin,
    corsOrigins: [secureOrigin],
  }).listen(0, "127.0.0.1");
  try {
    await once(secured, "listening");
    const address = secured.address();
    assert(address && typeof address !== "string");
    const endpoint = `http://127.0.0.1:${address.port}/api/v1/auth/login`;
    const body = JSON.stringify({ email: adminEmail, password });
    const denied = await fetch(endpoint, {
      method: "POST",
      headers: { Origin: secureOrigin, "Content-Type": "application/json" },
      body,
    });
    assert.equal(denied.status, 403);
    const accepted = await fetch(endpoint, {
      method: "POST",
      headers: {
        Origin: secureOrigin,
        "Content-Type": "application/json",
        "X-Admin-Request": "1",
      },
      body,
    });
    assert.equal(accepted.status, 200);
    const cookie = accepted.headers.get("set-cookie") ?? "";
    assert.match(cookie, /^__Secure-admin_refresh=/);
    assert.match(cookie, /; Secure/);
    assert.match(cookie, /; HttpOnly/);
    assert(!cookie.includes("Domain="));
  } finally {
    await new Promise<void>((resolve) => {
      secured.close(() => resolve());
    });
  }
});

test("role duplication and deletion, invitation reissue, and password change", async () => {
  const original = await createRole("Duplicable", ["products.read"]);
  const duplicate = await success<RoleRecord>(
    await request(`/roles/${original.id}/duplicate`, {
      method: "POST",
      credentials: admin,
      body: { name: "Duplicated" },
    }),
    201,
  );
  assert.deepEqual(duplicate.permissions, original.permissions);
  await success(
    await request(`/roles/${duplicate.id}`, {
      method: "DELETE",
      credentials: admin,
    }),
  );
  assert.equal(
    (await request(`/roles/${duplicate.id}`, { credentials: admin })).status,
    404,
  );

  const email = "reissue@example.test";
  const invited = await success<{ user: StaffProfile }>(
    await request("/staff/invitations", {
      method: "POST",
      credentials: admin,
      body: { firstName: "Reissue", lastName: "Staff", email },
    }),
    201,
  );
  const previous = await mailToken(email);
  await success(
    await request(`/staff/${invited.user.id}/invitation`, {
      method: "POST",
      credentials: admin,
    }),
  );
  const newest = await mailToken(email, previous);
  assert.equal(
    (
      await request("/auth/accept-invitation", {
        method: "POST",
        body: { token: previous, password },
      })
    ).status,
    400,
  );
  await success(
    await request("/auth/accept-invitation", {
      method: "POST",
      body: { token: newest, password },
    }),
  );
  const own = await login(email);
  await success(
    await request("/auth/password", {
      method: "POST",
      credentials: own,
      body: {
        currentPassword: password,
        password: "Changed password for test 19!",
      },
    }),
  );
  assert.equal((await request("/auth/me", { credentials: own })).status, 401);
  assert.equal(
    (
      await request("/auth/login", {
        method: "POST",
        body: { email, password },
      })
    ).status,
    401,
  );
  assert(
    await AuditLog.exists({
      action: "auth.password.change",
      resourceId: own.user.id,
    }),
  );
});
