/**
 * The error standard. Every error response is `{ message, code, errors? }`.
 *
 * - A service refuses with `fail(...)` (lib/result.ts) or throws an `AppError`.
 * - Anything else that is thrown is a server fault: 500 with the route's own
 *   message. Its text goes to the log and never to the client.
 *
 * Controllers do not catch errors: `handle()` in middleware/errorHandler.ts does.
 */
import { ZodError, defaultErrorMap, type ZodIssue } from "zod";
import { pgErrorCode } from "./dbError";

export interface FieldError {
  field: string;
  message: string;
}

/** `code` and any extra field the client reads sit next to the message. */
export type ErrorBody = { message: string; code: string; errors?: FieldError[] } & Record<string, unknown>;

const DEFAULT_CODES: Record<number, string> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  410: "GONE",
  413: "PAYLOAD_TOO_LARGE",
  415: "UNSUPPORTED_MEDIA_TYPE",
  429: "TOO_MANY_REQUESTS",
  502: "UPSTREAM_ERROR",
  503: "SERVICE_UNAVAILABLE",
};

export const defaultErrorCode = (status: number): string =>
  DEFAULT_CODES[status] ?? (status >= 500 ? "INTERNAL_ERROR" : "BAD_REQUEST");

/** An error whose message is written for the user. */
export class AppError extends Error {
  readonly code: string;
  constructor(readonly status: number, message: string, code?: string, readonly extra?: Record<string, unknown>) {
    super(message);
    this.name = new.target.name;
    this.code = code ?? defaultErrorCode(status);
  }
}

export const badRequest = (message: string, code?: string) => new AppError(400, message, code);
export const unauthorized = (message = "Unauthorized", code?: string) => new AppError(401, message, code);
export const forbidden = (message = "Access denied", code?: string) => new AppError(403, message, code);
export const notFound = (message = "Not found", code?: string) => new AppError(404, message, code);
export const conflict = (message: string, code?: string) => new AppError(409, message, code);

/** "contractDetails.startDate" → "Start date", "workerId" → "Worker" */
function fieldLabel(path: ZodIssue["path"]): string {
  const name = [...path].reverse().find((part) => typeof part === "string");
  if (typeof name !== "string") return "";
  const words = name.replace(/([a-z\d])Id$/, "$1").replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Texts written in a schema are shown as they are; Zod's own ("Required") are put in words that name the field. */
function issueMessage({ message, ...issue }: ZodIssue): string {
  const label = fieldLabel(issue.path);
  const missing = issue.code === "invalid_type" && (issue.received === "undefined" || issue.received === "null");
  const zodText = message === "Required" || message === defaultErrorMap(issue as any, { data: undefined, defaultError: "" }).message;
  if (!label || !zodText) return message;
  if (missing) return `${label} is required`;
  if (issue.code === "invalid_type") return `${label} is not valid`;
  if (issue.code === "invalid_enum_value") return `${label} is not one of the available options`;
  return `${label}: ${message}`;
}

const isZodError = (error: any): error is ZodError =>
  error instanceof ZodError || (error?.name === "ZodError" && Array.isArray(error?.issues));

export function validationBody(error: ZodError): ErrorBody {
  const errors = error.issues.map((issue) => ({ field: issue.path.join("."), message: issueMessage(issue) }));
  return { message: errors[0]?.message ?? "Invalid input", code: "VALIDATION_ERROR", errors };
}

/** What a database refusal means for the caller, or null when it is a fault of ours. */
function databaseRefusal(error: any): { status: number; message: string; code: string } | null {
  const pg = pgErrorCode(error);
  if (pg === "23505") return { status: 409, message: "This record already exists.", code: "CONFLICT" };
  if (pg === "23503") {
    return /^update or delete/.test((error?.cause ?? error)?.message ?? "")
      ? { status: 409, message: "This record is still in use, so it cannot be removed.", code: "IN_USE" }
      : { status: 400, message: "A linked record does not exist. Please check your selection.", code: "INVALID_REFERENCE" };
  }
  if (pg === "23502") return { status: 400, message: "A required value is missing.", code: "MISSING_FIELD" };
  // Class 22: a value the column cannot hold (bad date, bad number, text too long).
  // The RangeError is a date the driver could not write, such as new Date("abc").
  if ((pg && /^22[0-9A-Z]{3}$/.test(pg)) || (error instanceof RangeError && error.message === "Invalid time value")) {
    return { status: 400, message: "One of the values is not valid.", code: "INVALID_VALUE" };
  }
  return null;
}

export interface ErrorOptions {
  /** Message of a 500: what the route failed to do. */
  fallback?: string;
  /** Code of a 500, when the client branches on it. */
  code?: string;
  /** The route's own wording for an error code, e.g. `{ CONFLICT: "A worker with this email already exists" }`. */
  messages?: Record<string, string>;
}

/** Turns anything that was thrown into a status and a body. */
export function toErrorResponse(error: any, options: ErrorOptions = {}): { status: number; body: ErrorBody } {
  const { fallback = "Something went wrong. Please try again.", messages = {} } = options;
  if (isZodError(error)) return { status: 400, body: validationBody(error) };

  if (error instanceof AppError) {
    return { status: error.status, body: { message: messages[error.code] ?? error.message, code: error.code, ...error.extra } };
  }

  const refused = databaseRefusal(error);
  if (refused) return { status: refused.status, body: { message: messages[refused.code] ?? refused.message, code: refused.code } };

  // Express's own refusals, e.g. a body that is not JSON or is too large.
  const status = Number(error?.status ?? error?.statusCode);
  if (error?.expose === true && status >= 400 && status < 500) {
    return { status, body: { message: error.message, code: defaultErrorCode(status) } };
  }

  return { status: 500, body: { message: fallback, code: options.code ?? "INTERNAL_ERROR" } };
}
