import type { ApiResponse, AuthUser } from "@ecommerce/types";

declare const __DEFAULT_API_BASE_URL__: string;
export const apiBaseUrl = new URL(
  import.meta.env.VITE_API_BASE_URL || __DEFAULT_API_BASE_URL__,
  window.location.origin,
).href.replace(/\/$/, "");
type Credentials = { accessToken: string; user: AuthUser };
type Options = { method?: string; body?: unknown; signal?: AbortSignal };
type Listener = (user: AuthUser | null, reason?: string) => void;
const listeners = new Set<Listener>();
let token: string | undefined;
let generation = 0;
let refreshPending: Promise<AuthUser | null> | undefined;

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export function subscribe(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function publish(credentials: Credentials | null, reason?: string) {
  token = credentials?.accessToken;
  for (const listener of listeners) listener(credentials?.user ?? null, reason);
}
async function response(path: string, options: Options, bearer?: string) {
  return fetch(apiBaseUrl + path, {
    method: options.method ?? "GET",
    signal: options.signal,
    credentials: "include",
    headers: {
      ...(options.body !== undefined && { "Content-Type": "application/json" }),
      ...(bearer && { Authorization: `Bearer ${bearer}` }),
      ...(path.startsWith("/auth/") &&
        options.method === "POST" && { "X-Admin-Request": "1" }),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}
async function unwrap<T>(res: Response): Promise<T> {
  const value = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!res.ok || !value?.success) {
    const error = value && !value.success ? value.error : undefined;
    throw new ApiError(
      res.status,
      error?.code ?? "REQUEST_FAILED",
      error?.message ?? "The request could not be completed.",
    );
  }
  return value.data;
}
async function cookieLock<T>(action: () => Promise<T>): Promise<T> {
  if (navigator.locks)
    return navigator.locks.request("ecommerce-admin-session", action);
  return action();
}
export function restoreSession() {
  if (refreshPending) return refreshPending;
  const started = generation;
  const hadSession = Boolean(token);
  refreshPending = cookieLock(async () => {
    if (generation !== started) return null;
    try {
      const credentials = await unwrap<Credentials>(
        await response("/auth/refresh", { method: "POST" }),
      );
      if (generation !== started) return null;
      publish(credentials);
      return credentials.user;
    } catch (error) {
      if (generation === started)
        publish(
          null,
          error instanceof ApiError
            ? error.status === 401 && hadSession
              ? "SESSION_EXPIRED"
              : error.code
            : "REQUEST_FAILED",
        );
      return null;
    }
  }).finally(() => {
    refreshPending = undefined;
  });
  return refreshPending;
}
export async function signIn(email: string, password: string) {
  const current = ++generation;
  const credentials = await cookieLock(async () =>
    unwrap<Credentials>(
      await response("/auth/login", {
        method: "POST",
        body: { email, password },
      }),
    ),
  );
  if (current === generation) publish(credentials);
}
export async function signOut(reason?: string) {
  const current = ++generation;
  await cookieLock(async () =>
    unwrap(await response("/auth/logout", { method: "POST" })),
  );
  if (current === generation) publish(null, reason);
}
export function closeSession(reason: string) {
  generation++;
  publish(null, reason);
}

export async function publicApi<T>(path: string, body: unknown) {
  return unwrap<T>(await response(path, { method: "POST", body }));
}
async function authorizedResponse(path: string, options: Options = {}) {
  const current = generation;
  const sent = token;
  let res = await response(path, options, sent);
  if (
    generation === current &&
    res.status === 401 &&
    (sent !== token ? token : await restoreSession())
  ) {
    if (generation === current) res = await response(path, options, token);
  }
  if (generation !== current)
    throw new ApiError(401, "SESSION_REQUIRED", "The sign-in session changed.");
  return res;
}
export async function adminApi<T>(path: string, options?: Options) {
  try {
    return await unwrap<T>(await authorizedResponse(path, options));
  } catch (error) {
    if (error instanceof ApiError && error.code === "ACCOUNT_DISABLED")
      closeSession(error.code);
    throw error;
  }
}
export async function refreshIdentity() {
  if (!token) return;
  const started = generation;
  try {
    const user = await adminApi<AuthUser>("/auth/me");
    if (generation === started && token) publish({ accessToken: token, user });
  } catch {
    /* Session expiry and disabled accounts are handled by adminApi. */
  }
}
export async function downloadFile(path: string, filename: string) {
  const res = await authorizedResponse(path);
  if (!res.ok) {
    await unwrap(res);
    return;
  }
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function errorMessage(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : "Could not reach the administration service.";
}

export function downloadAudit(path: string) {
  return downloadFile(path, "audit-log.csv");
}
