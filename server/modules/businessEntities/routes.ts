/**
 * HTTP layer for business-owned entities ("Request to engage workers through
 * your business").
 *
 *   GET   /api/business-entity?businessId=             the business's request / entity + profile snapshot
 *   PUT   /api/business-entity                         submit or resubmit (bank details + documents; businessId for SDP)
 *   PUT   /api/business-entity/documents               { documentURL }: claim a just-uploaded file → { objectPath }
 *   GET   /api/business-entity/:id/document-url?path=  short-lived link to one supporting document
 *   POST  /api/business-entity/:id/review              SDP: { action: approve | reject | request_info, note }
 *   POST  /api/business-entity/:id/revoke              SDP: { note }
 *   PATCH /api/business-entity/:id                     SDP: correct bank details on an approved entity
 *   GET   /api/business-entities/usable?businessId=    the approved entity as a list (wizard, payslips, sidebar)
 *   GET   /api/admin/employing-entities?status=&search= SDP: request queue + all entities
 */
import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

export function registerBusinessEntitiesRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/business-entity", authMiddleware, controller.getEntities);
  app.put("/api/business-entity", authMiddleware, controller.submitEntityRequest);
  app.put("/api/business-entity/documents", authMiddleware, controller.storeEntityDocument);
  app.get("/api/business-entity/:id/document-url", authMiddleware, controller.getEntityDocumentUrl);
  app.post("/api/business-entity/:id/review", authMiddleware, controller.reviewEntityRequest);
  app.post("/api/business-entity/:id/revoke", authMiddleware, controller.revokeEntity);
  app.patch("/api/business-entity/:id", authMiddleware, controller.updateEntityBank);
  app.get("/api/business-entities/usable", authMiddleware, controller.listUsableEntities);
  app.get("/api/admin/employing-entities", authMiddleware, controller.listEmployingEntities);
}
