/**
 * What a service returns: a status and the response body. Services never see
 * the Express request or response; the controller sends the result.
 */
import type { Response } from "express";

export type Result = { ok: true; status: number; body: unknown } | { ok: false; status: number; body: unknown };

/** Success. `ok(row)`, or `ok(row, 201)`. */
export const ok = (body?: unknown, status = 200): Result => ({ ok: true, status, body });

/** Refusal. `fail(404, { message: "Not found" })`; add a `code` when the client branches on it. */
export const fail = (status: number, body: { message?: string; code?: string } & Record<string, unknown>): Result => ({ ok: false, status, body });

/** Sends a service result. 204 has no body. */
export function sendResult(res: Response, result: Result) {
  return result.status === 204 ? res.status(204).send() : res.status(result.status).json(result.body);
}
