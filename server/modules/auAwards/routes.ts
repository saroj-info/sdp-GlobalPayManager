/**
 * HTTP routes for Phase 1: Australian FWC Modern Awards Sync & Public Holidays.
 *
 * Admin routes (SDP roles):
 *   GET    /api/admin/au-awards/summary
 *   GET    /api/admin/au-awards
 *   GET    /api/admin/au-awards/:code/details
 *   POST   /api/admin/au-awards/sync-catalog
 *   POST   /api/admin/au-awards/:code/sync
 *   POST   /api/admin/au-awards/refresh-synced
 *   PATCH  /api/admin/au-awards/:code/verify
 *
 *   GET    /api/admin/public-holidays
 *   POST   /api/admin/public-holidays
 *   PUT    /api/admin/public-holidays/:id
 *   DELETE /api/admin/public-holidays/:id
 *   POST   /api/admin/public-holidays/seed-au
 *   PATCH  /api/admin/public-holidays/verify-bulk
 *
 * Authenticated read routes (for Phase 2/3 contract setup & timesheet checks):
 *   GET    /api/au-awards
 *   GET    /api/au-awards/:code/details
 *   GET    /api/public-holidays
 */
import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

export function registerAuAwardsRoutes(
  app: Express,
  authMiddleware: RequestHandler,
  requireSdp: RequestHandler,
  requireAdmin: RequestHandler,
): void {
  app.get("/api/admin/au-awards/summary", authMiddleware, requireSdp, controller.getAwardsSummary);
  app.get("/api/admin/au-awards", authMiddleware, requireSdp, controller.listAdminAwards);
  app.get("/api/admin/au-awards/:code/details", authMiddleware, requireSdp, controller.getAdminAwardDetails);
  app.post("/api/admin/au-awards/sync-catalog", authMiddleware, requireAdmin, controller.syncCatalog);
  app.post("/api/admin/au-awards/:code/sync", authMiddleware, requireAdmin, controller.syncAward);
  app.post("/api/admin/au-awards/refresh-synced", authMiddleware, requireAdmin, controller.refreshSyncedAwards);
  app.patch("/api/admin/au-awards/:code/verify", authMiddleware, requireAdmin, controller.verifyAward);
  app.post("/api/admin/au-awards/eba", authMiddleware, requireAdmin, controller.createEba);
  app.put("/api/admin/au-awards/eba/:code", authMiddleware, requireAdmin, controller.updateEba);
  app.delete("/api/admin/au-awards/eba/:code", authMiddleware, requireAdmin, controller.deleteEba);
  app.post("/api/admin/au-awards/eba/:code/classifications", authMiddleware, requireAdmin, controller.addEbaClassification);
  app.delete("/api/admin/au-awards/eba/:code/classifications/:id", authMiddleware, requireAdmin, controller.deleteEbaClassification);
  app.post("/api/admin/au-awards/eba/:code/penalties", authMiddleware, requireAdmin, controller.addEbaPenalty);
  app.delete("/api/admin/au-awards/eba/:code/penalties/:id", authMiddleware, requireAdmin, controller.deleteEbaPenalty);
  app.post("/api/admin/au-awards/eba/:code/allowances", authMiddleware, requireAdmin, controller.addEbaAllowance);
  app.delete("/api/admin/au-awards/eba/:code/allowances/:id", authMiddleware, requireAdmin, controller.deleteEbaAllowance);
  app.get("/api/admin/public-holidays", authMiddleware, requireSdp, controller.listAdminHolidays);
  app.post("/api/admin/public-holidays", authMiddleware, requireAdmin, controller.createHoliday);
  app.put("/api/admin/public-holidays/:id", authMiddleware, requireAdmin, controller.updateHoliday);
  app.delete("/api/admin/public-holidays/:id", authMiddleware, requireAdmin, controller.deleteHoliday);
  app.post("/api/admin/public-holidays/seed-au", authMiddleware, requireAdmin, controller.seedAuHolidays);
  app.patch("/api/admin/public-holidays/verify-bulk", authMiddleware, requireAdmin, controller.verifyHolidays);
  app.get("/api/au-awards", authMiddleware, controller.listAwards);
  app.get("/api/au-awards/:code/details", authMiddleware, controller.getAwardDetails);
  app.get("/api/public-holidays", authMiddleware, controller.listHolidays);
  app.get("/api/contracts/:contractId/negotiated-rate-assessment", authMiddleware, controller.getRateAssessment);
  app.put("/api/contracts/:contractId/negotiated-rate-assessment", authMiddleware, controller.saveRateAssessment);
  app.patch("/api/contracts/:contractId/negotiated-rate-assessment/review", authMiddleware, requireAdmin, controller.reviewRateAssessment);
  app.get("/api/au-awards/roster-presets", authMiddleware, controller.listRosterPresets);
  app.post("/api/au-awards/roster-presets", authMiddleware, controller.createRosterPreset);
  app.post("/api/au-awards/roster-presets/:id/use", authMiddleware, controller.useRosterPreset);
}
