import type { RequestHandler } from "express";

/** Gives a middleware a readable name, shown by the route list test (tests/route-inventory.test.ts). */
export function named(name: string, handler: RequestHandler): RequestHandler {
  Object.defineProperty(handler, "name", { value: name });
  return handler;
}
