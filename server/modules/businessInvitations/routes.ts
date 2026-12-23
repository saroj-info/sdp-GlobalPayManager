import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

/** A contractor invites a business, and the business approves the worker. */
export function registerBusinessInvitationRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.post("/api/business-invitations", authMiddleware, controller.createBusinessInvitation);
  app.get("/api/business-invitations", authMiddleware, controller.listBusinessInvitations);
  app.get("/api/business-invitations/:token", controller.getBusinessInvitation);
  app.post("/api/business-invitations/:token/register", controller.registerInvitedBusiness);
  app.post("/api/worker-approval/:token", controller.decideWorkerApproval);
}
