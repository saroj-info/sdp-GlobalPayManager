import type { Express, RequestHandler } from "express";
import { sdpAdmins, sdpStaff } from "../../middleware/sdpRoles";
import * as controller from "./controller";

/** Email templates, their versions and the sender settings (SDP). */
export function registerEmailTemplateRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/admin/email-template-definitions", authMiddleware, sdpStaff, controller.listDefinitions);
  app.get("/api/admin/email-template-definitions/:key", authMiddleware, sdpStaff, controller.getDefinition);
  app.get("/api/admin/email-templates", authMiddleware, sdpStaff, controller.listTemplates);
  app.get("/api/admin/email-templates/definition/:definitionId", authMiddleware, sdpStaff, controller.listTemplatesByDefinition);
  app.get("/api/admin/email-templates/:key/published", authMiddleware, sdpStaff, controller.getPublishedTemplate);
  app.post("/api/admin/email-templates", authMiddleware, sdpAdmins, controller.createTemplate);
  app.put("/api/admin/email-templates/:id", authMiddleware, sdpAdmins, controller.updateTemplate);
  app.post("/api/admin/email-templates/:id/publish", authMiddleware, sdpAdmins, controller.publishTemplate);
  app.get("/api/admin/email-templates/:id/versions", authMiddleware, sdpStaff, controller.listVersions);
  app.post("/api/admin/email-templates/:id/versions", authMiddleware, sdpAdmins, controller.createVersion);
  app.get("/api/admin/email-settings", authMiddleware, sdpStaff, controller.getSettings);
  app.put("/api/admin/email-settings", authMiddleware, sdpAdmins, controller.updateSettings);
  app.post("/api/admin/email-templates/:key/render", authMiddleware, sdpStaff, controller.renderTemplate);
  app.post("/api/admin/email-templates/:key/test-send", authMiddleware, sdpAdmins, controller.sendTestEmail);
}
