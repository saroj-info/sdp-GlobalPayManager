/**
 * Express controller — registers `GET /api/dashboard/summary`.
 * Strictly HTTP concerns: auth guard → call service → translate result.
 */
import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

export function registerDashboardRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/dashboard/summary", authMiddleware, controller.getSummary);
}
