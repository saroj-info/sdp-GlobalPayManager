/**
 * HTTP layer for contract lifecycle actions.
 *   POST /api/contracts/:id/renew                                  (new contract cloned from :id)
 *   POST /api/contracts/:id/extend                                 (end date only)
 *   PUT  /api/contracts/:id/host-client-confirmation
 *   PUT  /api/contracts/host-client-confirmation/document          (SDP or business user: ACL on an uploaded file)
 *   GET  /api/contracts/:id/host-client-confirmation/document-url
 *   GET  /api/contracts/:id/deletion-check                         (blockers, what cascades, signing state)
 *   DELETE /api/contracts/:id                                      (204; 409 CONTRACT_HAS_ACTIVITY with blockers)
 */
import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

export function registerContractLifecycleRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.post("/api/contracts/:id/renew", authMiddleware, controller.renewContract);
  app.post("/api/contracts/:id/extend", authMiddleware, controller.extendContract);
  app.put("/api/contracts/:id/host-client-confirmation", authMiddleware, controller.saveHostClientConfirmation);
  app.post("/api/contracts/:id/acknowledgment", authMiddleware, controller.recordAcknowledgment);
  app.get("/api/contracts/:id/deletion-check", authMiddleware, controller.checkDeletion);
  app.delete("/api/contracts/:id", authMiddleware, controller.deleteContract);
  app.put("/api/contracts/host-client-confirmation/document", authMiddleware, controller.claimConfirmationDocument);
  app.get("/api/contracts/:id/host-client-confirmation/document-url", authMiddleware, controller.getConfirmationDocumentUrl);
}
