import type { Express, RequestHandler } from "express";
import { sdpStaff } from "../../middleware/sdpRoles";
import * as controller from "./controller";

/** A business's team members and their invitations. */
export function registerBusinessUserRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/business-users", authMiddleware, sdpStaff, controller.listBusinessUsers);
  app.get("/api/business-users-overview", authMiddleware, sdpStaff, controller.getBusinessUsersOverview);
  app.post("/api/business-users/invite", authMiddleware, controller.inviteBusinessUser);
  app.get("/api/business-users/invite/:token", controller.getBusinessUserInvite);
  app.post("/api/business-users/accept", controller.acceptBusinessUserInvite);
  app.post("/api/business-users/accept-existing", authMiddleware, controller.acceptInviteAsExistingUser);
  app.get("/api/business-users/invites", authMiddleware, controller.listInvites);
  app.delete("/api/business-users/invites/:id", authMiddleware, controller.cancelInvite);
  app.get("/api/business-users/members", authMiddleware, controller.listMembers);
  app.delete("/api/business-users/members/:userId", authMiddleware, controller.removeMember);
}
