import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

/** Benefits package (sample data). */
export function registerBenefitRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/benefits/package", authMiddleware, controller.getBenefitsPackage);
}
