/**
 * Express controller — registers the AI endpoints:
 *   POST /api/ai/contract-draft         — main draft
 *   POST /api/ai/resolve-worker-by-email — email → workerId for name duplicates
 *
 * Kept HTTP-only:
 *   - auth check
 *   - parse body
 *   - call service (or storage for the resolve path)
 *   - fire-and-forget audit log write
 *   - translate tagged result → status + body
 */
import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

export function registerAiContractRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.post("/api/ai/contract-draft", authMiddleware, controller.draftContract);
  app.post("/api/ai/resolve-worker-by-email", authMiddleware, controller.resolveWorkerByEmail);
}
