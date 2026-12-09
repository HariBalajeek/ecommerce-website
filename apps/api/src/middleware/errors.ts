import type { ErrorRequestHandler, RequestHandler } from "express";
import { HttpError } from "../shared/http.js";
import { failure } from "../shared/responses.js";

export const notFound: RequestHandler = (_request, response) => {
  response.status(404).json(failure("NOT_FOUND", "Route not found"));
};

export const handleError: ErrorRequestHandler = (
  error: unknown,
  request,
  response,
  next,
) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (error instanceof HttpError) {
    response.status(error.status).json(failure(error.code, error.message));
    return;
  }
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  ) {
    response
      .status(409)
      .json(
        failure("CONFLICT", "A record with that identifier already exists."),
      );
    return;
  }
  const status =
    typeof error === "object" && error !== null && "status" in error
      ? error.status
      : undefined;

  if (status === 400) {
    response.status(400).json(failure("BAD_REQUEST", "Invalid request body"));
    return;
  }
  if (status === 413) {
    response
      .status(413)
      .json(failure("PAYLOAD_TOO_LARGE", "Request body is too large"));
    return;
  }
  if (status === 415) {
    response
      .status(415)
      .json(
        failure("UNSUPPORTED_MEDIA_TYPE", "Unsupported request body encoding"),
      );
    return;
  }

  console.error(
    "Unhandled request error",
    request.correlationId,
    error instanceof Error ? error.name : "UnknownError",
  );
  response.status(500).json(failure("INTERNAL_ERROR", "Internal server error"));
};
