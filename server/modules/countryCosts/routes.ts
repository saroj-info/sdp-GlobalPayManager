/**
 * HTTP layer for Cost Settings (statutory / employer cost items per country).
 *   GET  /api/country-costs                                   public: active items, every country
 *   GET  /api/country-costs/:countryId                        public: active items of one country
 *   GET  /api/admin/country-costs/:countryId                  SDP (any role): every row, inactive included
 *   PUT  /api/admin/country-costs/:countryId                  SDP super admin / admin: replace the set
 *   POST /api/admin/country-costs/:countryId/restore-defaults SDP super admin / admin: reload the seed
 * The public reads exist for the /resources calculator (a public page) and the
 * contract wizard's country panel, as GET /api/countries is public too.
 */
import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

export function registerCountryCostsRoutes(
  app: Express,
  authMiddleware: RequestHandler,
  requireSdp: RequestHandler,
  requireAdmin: RequestHandler,
): void {
  app.get("/api/country-costs", controller.listCountryCosts);
  app.get("/api/country-costs/:countryId", controller.getCountryCosts);
  app.get("/api/admin/country-costs/:countryId", authMiddleware, requireSdp, controller.getAdminCountryCosts);
  app.put("/api/admin/country-costs/:countryId", authMiddleware, requireAdmin, controller.replaceCountryCosts);
  app.post("/api/admin/country-costs/:countryId/restore-defaults", authMiddleware, requireAdmin, controller.restoreDefaultCosts);
}
