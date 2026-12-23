/**
 * Express controller for AI search.
 *   POST /api/ai/search
 *
 * Feature-flagged on AI_SEARCH_ENABLED. Audit-logs every call to ai_prompt_log
 * with endpoint="search".
 */
import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

export function registerAiSearchRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.post("/api/ai/search", authMiddleware, controller.search);
  app.get("/api/ai/search/primers", authMiddleware, controller.listPrimers);
  app.get("/api/ai/search/sessions", authMiddleware, controller.listSearchSessions);
  app.post("/api/ai/search/sessions", authMiddleware, controller.createSearchSession);
  app.get("/api/ai/search/sessions/:id", authMiddleware, controller.getSearchSession);
  app.patch("/api/ai/search/sessions/:id", authMiddleware, controller.renameSearchSession);
  app.delete("/api/ai/search/sessions/:id", authMiddleware, controller.deleteSearchSession);
  app.get("/api/ai/search/primers/:slug", authMiddleware, controller.getPrimerBySlug);
}
