/** The one place where thrown errors become responses. The format is in lib/errors.ts. */
import type { ErrorRequestHandler, NextFunction, Request, RequestHandler, Response } from "express";
import { toErrorResponse, type ErrorOptions } from "../lib/errors";
import { logError } from "../lib/logger";

function respond(error: unknown, req: Request, res: Response, next: NextFunction, options?: ErrorOptions) {
  const { status, body } = toErrorResponse(error, options);
  if (status >= 500) logError(`${req.method} ${req.path} ${status}`, error);
  if (res.headersSent) return next(error); // a half-sent response can only be cut off
  res.status(status).json(body);
}

/**
 * Wraps a controller function, so that it needs no try / catch:
 *
 *   export const listPayslips = handle("Failed to fetch payslips", async (req, res) => …);
 *
 * The first argument is the message of a 500: what the user could not do.
 */
export function handle(
  fallback: string,
  controller: (req: any, res: Response, next: NextFunction) => unknown,
  options: Omit<ErrorOptions, "fallback"> = {},
): RequestHandler {
  return async (req, res, next) => {
    try {
      await controller(req, res, next);
    } catch (error) {
      respond(error, req, res, next, { ...options, fallback });
    }
  };
}

/** Registered last: errors from outside the controllers, such as a body that is not JSON. */
export const errorHandler: ErrorRequestHandler = (error, req, res, next) => respond(error, req, res, next);
