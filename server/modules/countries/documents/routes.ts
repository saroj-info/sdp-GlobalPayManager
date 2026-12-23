import type { Express, RequestHandler } from "express";
import { requireSdpRole } from "../../../middleware/jwtAuth";
import { sdpAdmins, sdpStaff } from "../../../middleware/sdpRoles";
import * as controller from "./controller";

/** Documents of a country's entity. */
export function registerCountryDocumentRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/admin/countries/:countryId/documents", authMiddleware, sdpStaff, controller.listCountryDocuments);
  app.post("/api/admin/countries/:countryId/documents", authMiddleware, sdpAdmins, controller.createCountryDocument);
  app.delete("/api/admin/documents/:id", authMiddleware, sdpAdmins, controller.deleteCountryDocument);
  app.get("/api/countries/:countryId/documents/upload-url", authMiddleware, requireSdpRole(["sdp_admin", "sdp_super_admin"]), controller.getDocumentUploadUrl);
  app.put("/api/countries/:countryId/documents", authMiddleware, requireSdpRole(["sdp_admin", "sdp_super_admin"]), controller.saveUploadedDocument);
  app.get("/api/countries/:countryId/documents", authMiddleware, requireSdpRole(["sdp_admin", "sdp_super_admin"]), controller.listDocuments);
  app.get("/api/countries/:countryId/documents/:documentId", authMiddleware, requireSdpRole(["sdp_admin", "sdp_super_admin"]), controller.downloadDocument);
}
