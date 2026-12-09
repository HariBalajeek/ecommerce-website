import type { ApiResponse } from "@ecommerce/types";

declare const __DEFAULT_API_BASE_URL__: string;
const baseUrl = new URL(
  import.meta.env.VITE_API_BASE_URL || __DEFAULT_API_BASE_URL__,
  window.location.origin,
).href.replace(/\/$/, "");
export const mediaUrl = (path: string) => new URL(path, baseUrl).href;

export class ShopError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function shop<T>(
  path: string,
  {
    method = "GET",
    body,
    proof,
    signal,
  }: {
    method?: string;
    body?: unknown;
    proof?: string;
    signal?: AbortSignal;
  } = {},
) {
  const response = await fetch(baseUrl + "/shop" + path, {
    method,
    signal,
    credentials: "include",
    headers: {
      ...(body !== undefined && { "Content-Type": "application/json" }),
      ...(method !== "GET" && { "X-Shop-Request": "1" }),
      ...(proof && { "X-Order-Token": proof }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const envelope = (await response
    .json()
    .catch(() => null)) as ApiResponse<T> | null;
  if (!response.ok || !envelope?.success)
    throw new ShopError(
      response.status,
      envelope && !envelope.success
        ? envelope.error.message
        : "Unable to complete this request.",
    );
  return envelope.data;
}
export function purchaseIdentity() {
  return {
    key: crypto.randomUUID(),
    proof: btoa(
      String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))),
    )
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, ""),
  };
}
export const orderProof = {
  read(number: string) {
    try {
      return sessionStorage.getItem(`shop-order.${number}`) ?? undefined;
    } catch {
      return undefined;
    }
  },
  write(number: string, token: string) {
    try {
      sessionStorage.setItem(`shop-order.${number}`, token);
    } catch {
      /* This browser does not support session storage. */
    }
  },
};

const pendingKey = "shop.checkout.pending";
export async function checkoutAttempt(
  signature: string,
  fallback: ReturnType<typeof purchaseIdentity>,
) {
  try {
    const signatureBytes = new TextEncoder().encode(signature);
    const digest = await crypto.subtle.digest("SHA-256", signatureBytes);
    const fingerprint = Array.from(new Uint8Array(digest), (value) =>
      value.toString(16).padStart(2, "0"),
    ).join("");
    const current = JSON.parse(
      sessionStorage.getItem(pendingKey) ?? "null",
    ) as { fingerprint?: string; key?: string; proof?: string } | null;
    if (current?.fingerprint === fingerprint && current.key && current.proof)
      return { key: current.key, proof: current.proof };
    sessionStorage.setItem(
      pendingKey,
      JSON.stringify({ fingerprint, ...fallback }),
    );
  } catch {
    /* The in-memory key still covers retries during this visit. */
  }
  return fallback;
}
export function clearCheckoutAttempt() {
  try {
    sessionStorage.removeItem(pendingKey);
  } catch {
    /* Storage may be disabled. */
  }
}
