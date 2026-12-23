import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

/** Files attached to a timesheet. */
export function registerTimesheetAttachmentRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.post("/api/timesheets/:id/attachments", authMiddleware, controller.addAttachment);
  app.get("/api/timesheets/:id/attachments", authMiddleware, controller.listAttachments);
  app.delete("/api/timesheets/:timesheetId/attachments/:attachmentId", authMiddleware, controller.deleteAttachment);
}
