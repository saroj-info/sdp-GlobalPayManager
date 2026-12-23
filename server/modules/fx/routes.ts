/**
 * GET /api/fx/rates — USD base rates for the quote editor (SDP users only).
 * Never cached by the browser; the server memoises for a day (service.ts).
 */
import type { Express, RequestHandler } from "express";
import { apiRateLimiter } from "../../middleware/rateLimit";
import * as controller from "./controller";

export function registerFxRoutes(app: Express, authMiddleware: RequestHandler, requireSdp: RequestHandler): void {
  const limiter = apiRateLimiter(60, 60_000);
  app.get("/api/fx/rates", authMiddleware, requireSdp, limiter, controller.getRates);
}
