import { createHmac, randomBytes } from "node:crypto";
import { hash, verify, argon2id } from "argon2";
import { SignJWT, jwtVerify } from "jose";
import type { Environment } from "../../config/env.js";
import { idSchema, unauthorized } from "../../shared/http.js";

export const token = () => randomBytes(32).toString("base64url");
export const digest = (secret: string, kind: string, value: string) =>
  createHmac("sha256", secret)
    .update(kind)
    .update("\0")
    .update(value)
    .digest("hex");
export const hashPassword = (password: string) =>
  hash(password, {
    type: argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
export const checkPassword = (hashValue: string, password: string) =>
  verify(hashValue, password);
const audience = "ecommerce-admin";
const issuer = "ecommerce-api";
export async function signAccess(env: Environment, user: string, sid: string) {
  return new SignJWT({ sid })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(user)
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(
      Math.floor((Date.now() + env.ACCESS_TOKEN_EXPIRY) / 1000),
    )
    .sign(new TextEncoder().encode(env.JWT_ACCESS_SECRET));
}
export async function verifyAccess(env: Environment, encoded: string) {
  try {
    const { payload } = await jwtVerify(
      encoded,
      new TextEncoder().encode(env.JWT_ACCESS_SECRET),
      {
        issuer,
        audience,
        algorithms: ["HS256"],
        typ: "JWT",
        requiredClaims: ["sub", "sid", "exp", "iat"],
      },
    );
    return {
      user: idSchema.parse(payload.sub),
      sid: idSchema.parse(payload.sid),
    };
  } catch {
    throw unauthorized();
  }
}
