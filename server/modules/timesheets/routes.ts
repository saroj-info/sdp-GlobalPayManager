import type { Express, RequestHandler } from "express";
import * as controller from "./controller";
import { listTimesheetsPage } from "./listController";

/** Timesheets: list, create, edit, submit and delete. */
export function registerTimesheetRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/timesheets", authMiddleware, controller.listAllTimesheets);
  app.post("/api/timesheets", authMiddleware, controller.createTimesheet);
  app.patch("/api/timesheets/:id/submit", authMiddleware, controller.submitTimesheet);
  app.patch("/api/timesheets/:id", authMiddleware, controller.updateTimesheet);
  app.delete("/api/timesheets/:id", authMiddleware, controller.deleteTimesheet);
  app.get("/api/timesheets/list", authMiddleware, listTimesheetsPage);
}
