import { randomUUID } from "node:crypto";
import type { Request, RequestHandler } from "express";
import { z } from "zod";
import type { AuthUser } from "@ecommerce/types";

declare module "express-serve-static-core" {
  interface Request {
    actor?: AuthUser;
    correlationId: string;
  }
}

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export const invalid = () =>
  new HttpError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
export const unauthorized = () =>
  new HttpError(401, "SESSION_REQUIRED", "Sign in to continue.");
export const forbidden = () =>
  new HttpError(
    403,
    "ACCESS_DENIED",
    "You do not have permission for this operation.",
  );
export const missing = () =>
  new HttpError(404, "NOT_FOUND", "Record not found.");
export const conflict = (message: string) =>
  new HttpError(409, "CONFLICT", message);

export const correlate: RequestHandler = (request, response, next) => {
  request.correlationId = randomUUID();
  response.setHeader("X-Request-Id", request.correlationId);
  next();
};
export const actor = (request: Request) => {
  if (!request.actor) throw unauthorized();
  return request.actor;
};
export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success)
    throw new HttpError(
      400,
      "INVALID_INPUT",
      result.error.issues[0]?.message ?? "Invalid input.",
    );
  return result.data;
}
export const idSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid record identifier.")
  .toLowerCase();
export const emailSchema = z.email().trim().toLowerCase().max(254);
export const passwordSchema = z
  .string()
  .min(12, "Use at least 12 characters.")
  .max(128);
export const rawPasswordSchema = z.string().min(1).max(128);
export const regexText = (value: string) =>
  new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
export const pageSchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).default(""),
});
