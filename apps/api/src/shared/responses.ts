import type { ApiError, ApiSuccess } from "@ecommerce/types";

export function success<T>(data: T): ApiSuccess<T> {
  return { success: true, data };
}

export function failure(code: string, message: string): ApiError {
  return { success: false, error: { code, message } };
}
