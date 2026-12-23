import type { Express, RequestHandler } from "express";
import { apiRateLimiter } from "../../middleware/rateLimit";
import * as controller from "./controller";

/** Public contact form. */
export function registerContactRoutes(app: Express, _authMiddleware: RequestHandler): void {
  app.post("/api/contact", apiRateLimiter(5, 10 * 60_000), controller.submitContactForm);
}
