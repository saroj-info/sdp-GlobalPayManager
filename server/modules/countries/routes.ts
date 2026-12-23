import type { Express, RequestHandler } from "express";
import { requireSdpRole } from "../../middleware/jwtAuth";
import { sdpAdmins, sdpStaff } from "../../middleware/sdpRoles";
import * as controller from "./controller";

/** Countries and the SDP entity in each of them. */
export function registerCountryRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/admin/countries", authMiddleware, sdpStaff, controller.listCountriesForAdmin);
  app.post("/api/admin/countries", authMiddleware, sdpAdmins, controller.createCountry);
  app.get("/api/admin/countries/:id", authMiddleware, sdpStaff, controller.getCountry);
  app.put("/api/admin/countries/:id", authMiddleware, sdpAdmins, controller.updateCountry);
  app.delete("/api/admin/countries/:id", authMiddleware, sdpAdmins, controller.deactivateCountry);
  app.put("/api/admin/countries/:id/activate", authMiddleware, sdpAdmins, controller.activateCountry);
  app.get("/api/admin/countries/:id/entities", authMiddleware, sdpStaff, controller.getCountryEntities);
  app.put("/api/admin/countries/:id/notes", authMiddleware, sdpAdmins, controller.updateCountryNotes);
  app.get("/api/countries", controller.listCountries);
  app.post("/api/countries/:countryId/send-entity-info", authMiddleware, requireSdpRole(["sdp_admin", "sdp_super_admin"]), controller.sendEntityInfo);
}
