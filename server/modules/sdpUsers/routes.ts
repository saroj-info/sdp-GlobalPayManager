import type { Express, RequestHandler } from "express";
import { sdpAdmins, sdpStaff } from "../../middleware/sdpRoles";
import * as controller from "./controller";

/** SDP staff accounts and their invitations. */
export function registerSdpUserRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.post("/api/sdp-users/invite", authMiddleware, sdpAdmins, controller.inviteSdpUser);
  app.get("/api/sdp-users/invite/:token", controller.getSdpUserInvite);
  app.post("/api/sdp-users/accept", controller.acceptSdpUserInvite);
  app.get("/api/sdp-users", authMiddleware, sdpStaff, controller.listSdpUsers);
  app.get("/api/sdp-users/invites/pending", authMiddleware, sdpStaff, controller.listPendingInvites);
  app.post("/api/sdp-users/invites/:id/resend", authMiddleware, sdpAdmins, controller.resendInvite);
  app.patch("/api/sdp-users/:id", authMiddleware, sdpAdmins, controller.updateSdpUser);
}
