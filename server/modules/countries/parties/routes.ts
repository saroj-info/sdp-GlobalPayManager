import type { Express, RequestHandler } from "express";
import { sdpAdmins, sdpStaff } from "../../../middleware/sdpRoles";
import * as controller from "./controller";

/** Shareholders, directors and tax advisors of a country's entity, their contacts and fees. */
export function registerCountryPartyRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/admin/countries/:countryId/parties", authMiddleware, sdpStaff, controller.listParties);
  app.post("/api/admin/countries/:countryId/parties", authMiddleware, sdpAdmins, controller.createParty);
  app.get("/api/admin/parties/:id", authMiddleware, sdpStaff, controller.getParty);
  app.put("/api/admin/parties/:id", authMiddleware, sdpAdmins, controller.updateParty);
  app.delete("/api/admin/parties/:id", authMiddleware, sdpAdmins, controller.deleteParty);
  app.get("/api/admin/parties/:partyId/contacts", authMiddleware, sdpStaff, controller.listContacts);
  app.post("/api/admin/parties/:partyId/contacts", authMiddleware, sdpAdmins, controller.createContact);
  app.put("/api/admin/contacts/:id", authMiddleware, sdpAdmins, controller.updateContact);
  app.delete("/api/admin/contacts/:id", authMiddleware, sdpAdmins, controller.deleteContact);
  app.get("/api/admin/parties/:partyId/fees", authMiddleware, sdpStaff, controller.listFees);
  app.post("/api/admin/parties/:partyId/fees", authMiddleware, sdpAdmins, controller.createFee);
  app.put("/api/admin/fees/:id", authMiddleware, sdpAdmins, controller.updateFee);
  app.delete("/api/admin/fees/:id", authMiddleware, sdpAdmins, controller.deleteFee);
}
