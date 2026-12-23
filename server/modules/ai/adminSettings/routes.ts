/**
 * Express controller for SDP-admin AI settings.
 *   GET /api/ai/admin/settings
 *   PUT /api/ai/admin/settings
 *   GET /api/ai/admin/usage
 *
 * Deliberately NOT env-feature-flagged: these endpoints make no LLM calls —
 * they only read/write the limit config and aggregate the audit log. The
 * kill switch is the requireSdpRole middleware the registrar passes in.
 */
import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

export function registerAiAdminSettingsRoutes(app: Express, authMiddleware: RequestHandler, requireAdmin: RequestHandler): void {
  app.get("/api/ai/admin/settings", authMiddleware, requireAdmin, controller.getAiSettings);
  app.put("/api/ai/admin/settings", authMiddleware, requireAdmin, controller.updateAiSettings);
  app.get("/api/ai/admin/usage", authMiddleware, requireAdmin, controller.getUsage);
}
