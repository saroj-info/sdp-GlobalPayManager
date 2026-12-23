/**
 * Express controller for the role-description suggester.
 *   POST /api/ai/suggest-role-description
 *
 * Feature-flagged on AI_ROLE_SUGGEST_ENABLED (opt-out). Audit-logs every
 * ask to ai_prompt_log with endpoint="role-suggest".
 */
import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

export function registerAiRoleSuggestRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.post("/api/ai/suggest-role-description", authMiddleware, controller.suggestDescription);
}
