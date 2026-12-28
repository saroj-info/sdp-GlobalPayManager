/**
 * What a service returns. Services never see the Express request or response;
 * the controller sends the result.
 *
 * Two shapes: `Result` carries the whole response body, `ServiceResult<T>`
 * carries data the controller still wraps. Both refuse with the same error body
 * (`{ message, code, … }`, see lib/errors.ts).
 */
import type { Response } from "express";
import type { ZodError } from "zod";
import { defaultErrorCode, validationBody, type ErrorBody } from "./errors";

export type Result = { ok: true; status: number; body: unknown } | { ok: false; status: number; body: ErrorBody };

export interface ServiceFailure {
  ok: false;
  status: number;
  message: string;
  code?: string;
  extra?: Record<string, unknown>;
}
export type ServiceResult<T> = { ok: true; data: T } | ServiceFailure;

type Refusal = { message: string; code?: string } & Record<string, unknown>;

const errorBody = (status: number, body: Refusal): ErrorBody => ({ ...body, code: body.code ?? defaultErrorCode(status) });

/** Success. `ok(row)`, or `ok(row, 201)`. */
export const ok = (body?: unknown, status = 200): Result => ({ ok: true, status, body });

/** Refusal. `fail(404, { message: "Not found" })`; add a `code` when the client branches on it. */
export const fail = (status: number, body: Refusal): Result => ({ ok: false, status, body: errorBody(status, body) });

/** Refusal of input that does not match a Zod schema. */
export const failValidation = (error: ZodError): Result => ({ ok: false, status: 400, body: validationBody(error) });

/** Sends a service result. 204 has no body. */
export function sendResult(res: Response, result: Result) {
  return result.status === 204 ? res.status(204).send() : res.status(result.status).json(result.body);
}

/** Sends a refusal the controller or a middleware decided itself. */
export function sendError(res: Response, status: number, body: Refusal) {
  return res.status(status).json(errorBody(status, body));
}

/** Sends the refusal of a `ServiceResult`. */
export function sendFailure(res: Response, { status, message, code, extra }: Omit<ServiceFailure, "ok">) {
  return sendError(res, status, { message, code, ...extra });
}
