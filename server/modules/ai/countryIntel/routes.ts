/**
 * Express controller for country-intel Q&A.
 *   POST   /api/ai/country-intel
 *   GET    /api/ai/country-intel/sessions
 *   GET    /api/ai/country-intel/sessions/:id
 *   DELETE /api/ai/country-intel/sessions/:id   (soft archive)
 *
 * Feature-flagged on AI_COUNTRY_INTEL_ENABLED (opt-out). Audit-logs every
 * ask to ai_prompt_log with endpoint="country-intel".
 */
import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

export function registerAiCountryIntelRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.post("/api/ai/country-intel", authMiddleware, controller.askCountryIntel);
  app.get("/api/ai/country-intel/sessions", authMiddleware, controller.listSessions);
  app.get("/api/ai/country-intel/sessions/:id", authMiddleware, controller.getSession);
  app.delete("/api/ai/country-intel/sessions/:id", authMiddleware, controller.deleteSession);
}
