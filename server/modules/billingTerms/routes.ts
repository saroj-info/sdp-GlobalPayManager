/**
 * HTTP layer for SDP Billing Terms.
 *   GET  /api/billing-terms/current?businessId=&countryId=
 *   PUT  /api/billing-terms/signed-document                 (SDP or business user: ACL on an uploaded file)
 *   GET  /api/contracts/:id/billing-terms-acceptance
 *   POST /api/contracts/:id/billing-terms-acceptance        (accept later, after a skip)
 *   GET  /api/contracts/:id/billing-terms-acceptance/document-url
 *   GET  /api/admin/billing-terms, /versions; POST /api/admin/billing-terms;
 *   PUT  /api/admin/billing-terms/:id; POST /:id/publish; POST /preview   (SDP admins)
 */
import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

export function registerBillingTermsRoutes(app: Express, authMiddleware: RequestHandler, requireAdmin: RequestHandler): void {
  app.get("/api/billing-terms/current", authMiddleware, controller.getCurrentTerms);
  app.put("/api/billing-terms/signed-document", authMiddleware, controller.claimSignedDocument);
  app.get("/api/contracts/:id/billing-terms-acceptance", authMiddleware, controller.getAcceptance);
  app.post("/api/contracts/:id/billing-terms-acceptance", authMiddleware, controller.acceptTerms);
  app.get("/api/contracts/:id/billing-terms-acceptance/document-url", authMiddleware, controller.getSignedDocumentUrl);
  app.get("/api/admin/billing-terms", authMiddleware, requireAdmin, controller.getAdminOverview);
  app.get("/api/admin/billing-terms/versions", authMiddleware, requireAdmin, controller.listVersions);
  app.post("/api/admin/billing-terms/preview", authMiddleware, requireAdmin, controller.previewTerms);
  app.post("/api/admin/billing-terms", authMiddleware, requireAdmin, controller.createDraft);
  app.put("/api/admin/billing-terms/:id", authMiddleware, requireAdmin, controller.updateDraft);
  app.post("/api/admin/billing-terms/:id/publish", authMiddleware, requireAdmin, controller.publishDraft);
}
