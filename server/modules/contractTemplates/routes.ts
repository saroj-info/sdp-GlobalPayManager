import type { Express, RequestHandler } from "express";
import { sdpAdmins, sdpStaff } from "../../middleware/sdpRoles";
import * as controller from "./controller";

/** Contract templates, the universal preview and legacy contract instances. */
export function registerContractTemplateRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/contract-templates", authMiddleware, sdpStaff, controller.listTemplates);
  app.get("/api/contract-templates/country/:countryId", authMiddleware, controller.listTemplatesByCountry);
  app.post("/api/contract-templates", authMiddleware, sdpAdmins, controller.createTemplate);
  app.put("/api/contract-templates/:id", authMiddleware, sdpAdmins, controller.updateTemplate);
  app.delete("/api/contract-templates/:id", authMiddleware, sdpAdmins, controller.deleteTemplate);
  app.get("/api/contracts/universal-template", authMiddleware, controller.getUniversalTemplate);
  app.post("/api/contracts/universal/preview", authMiddleware, controller.previewUniversalContract);
  app.get("/api/contract-instances", authMiddleware, controller.listContractInstances);
}
