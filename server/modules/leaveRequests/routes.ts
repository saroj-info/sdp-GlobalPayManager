import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

/** Leave requests. */
export function registerLeaveRequestRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/leave-requests", authMiddleware, controller.listLeaveRequests);
  app.post("/api/leave-requests", authMiddleware, controller.createLeaveRequest);
  app.patch("/api/leave-requests/:id/status", authMiddleware, controller.decideLeaveRequest);
  app.patch("/api/leave-requests/:id", authMiddleware, controller.updateLeaveRequest);
}
