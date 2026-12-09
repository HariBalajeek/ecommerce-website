import { z } from "zod";

const port = z.coerce.number().int().min(1).max(65535);
const origin = z
  .url({ protocol: /^https?$/ })
  .transform((value) => new URL(value).origin);
const blankOptional = (schema: z.ZodString) =>
  z.preprocess(
    (value) => (value === "" ? undefined : value),
    schema.optional(),
  );
const duration = z
  .string()
  .regex(/^[1-9]\d{0,4}[smhd]$/)
  .transform((value) => {
    const units = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
    return (
      Number(value.slice(0, -1)) * units[value.at(-1) as keyof typeof units]
    );
  });
const environment = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  API_PORT: port.default(4000),
  STOREFRONT_PORT: port.default(5173),
  ADMIN_PORT: port.default(5174),
  ADMIN_ORIGIN: origin.optional(),
  STOREFRONT_ORIGIN: origin.optional(),
  CORS_ORIGINS: z
    .string()
    .transform((value) => value.split(",").map((part) => part.trim()))
    .pipe(z.array(origin))
    .optional(),
  MONGODB_URI: blankOptional(z.string().regex(/^mongodb(?:\+srv)?:\/\/\S+$/)),
  MONGODB_DB_NAME: z
    .string()
    .regex(/^[a-zA-Z0-9_-]{1,60}$/)
    .default("ecommerce"),
  MONGODB_POOL_SIZE: z.coerce.number().int().min(2).max(100).default(20),
  JWT_ACCESS_SECRET: blankOptional(z.string().min(32)),
  JWT_REFRESH_SECRET: blankOptional(z.string().min(32)),
  ACCESS_TOKEN_EXPIRY: duration
    .prefault("15m")
    .pipe(z.number().max(30 * 60_000)),
  REFRESH_TOKEN_EXPIRY: duration
    .prefault("7d")
    .pipe(z.number().max(30 * 86_400_000)),
  LOGIN_FAILURE_LIMIT: z.coerce.number().int().min(2).max(20).default(5),
  LOGIN_LOCK_MINUTES: z.coerce.number().int().min(1).max(120).default(15),
  CLOUDINARY_CLOUD_NAME: blankOptional(z.string().regex(/^[a-zA-Z0-9_-]+$/)),
  CLOUDINARY_API_KEY: blankOptional(z.string().regex(/^\d+$/)),
  CLOUDINARY_API_SECRET: blankOptional(z.string().regex(/^\S+$/)),
  DEVELOPMENT_MAIL_DIR: blankOptional(z.string().min(1)),
});

export function readEnv(source: NodeJS.ProcessEnv) {
  const parsed = environment.safeParse(source);
  if (!parsed.success) {
    throw new Error(
      `Invalid environment settings: ${[...new Set(parsed.error.issues.map(({ path }) => path[0]))].join(", ")}`,
    );
  }
  const env = parsed.data;
  const adminOrigin = env.ADMIN_ORIGIN ?? `http://localhost:${env.ADMIN_PORT}`;
  if (
    env.NODE_ENV === "production" &&
    (!env.MONGODB_URI ||
      !env.ADMIN_ORIGIN ||
      !adminOrigin.startsWith("https://") ||
      !env.JWT_ACCESS_SECRET ||
      !env.JWT_REFRESH_SECRET ||
      env.DEVELOPMENT_MAIL_DIR)
  ) {
    throw new Error(
      "Production requires MongoDB, two token secrets, an HTTPS ADMIN_ORIGIN, and development mail disabled.",
    );
  }
  if (
    env.MONGODB_URI &&
    (!env.JWT_ACCESS_SECRET ||
      !env.JWT_REFRESH_SECRET ||
      env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET)
  ) {
    throw new Error("Set two distinct token secrets before enabling MongoDB.");
  }
  if (env.NODE_ENV === "production" && env.MONGODB_URI) {
    const mongoOptions = new URLSearchParams(
      env.MONGODB_URI.split("?")[1]?.toLowerCase(),
    );
    const encrypted =
      env.MONGODB_URI.startsWith("mongodb+srv://") ||
      mongoOptions.get("tls") === "true" ||
      mongoOptions.get("ssl") === "true";
    const unsafe = [...mongoOptions].some(
      ([key, value]) =>
        (["ssl", "tls"].includes(key) && value === "false") ||
        ([
          "tlsinsecure",
          "tlsallowinvalidcertificates",
          "tlsallowinvalidhostnames",
        ].includes(key) &&
          value !== "false"),
    );
    if (!encrypted || unsafe)
      throw new Error("Production MongoDB connections require verified TLS.");
  }
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } =
    env;
  const cloudinary =
    CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET
      ? {
          cloudName: CLOUDINARY_CLOUD_NAME,
          apiKey: CLOUDINARY_API_KEY,
          apiSecret: CLOUDINARY_API_SECRET,
        }
      : undefined;
  if (env.NODE_ENV === "production" && !cloudinary) {
    throw new Error(
      "Production requires CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET.",
    );
  }
  const storefrontOrigin =
    env.STOREFRONT_ORIGIN ?? `http://localhost:${env.STOREFRONT_PORT}`;
  const corsOrigins = env.CORS_ORIGINS ?? [storefrontOrigin, adminOrigin];
  if (!corsOrigins.includes(adminOrigin))
    throw new Error("CORS_ORIGINS must include ADMIN_ORIGIN.");
  return {
    ...env,
    cloudinary,
    corsOrigins,
    adminOrigin,
    storefrontOrigin,
    port: env.API_PORT,
  };
}
export type Environment = ReturnType<typeof readEnv>;
