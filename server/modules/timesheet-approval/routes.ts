/**
 * Express controller for timesheet-approval.
 *
 * Strictly HTTP concerns:
 *   - parse request shape
 *   - call the service
 *   - translate the result to a status code + body
 *
 * No business logic. No DB calls. If a change is needed in *what* approval does,
 * it belongs in service.ts, not here.
 *
 * Three routes:
 *   PATCH /api/timesheets/:id/status        signed-in approve / reject (unchanged)
 *   GET   /api/timesheet-approval/:token    PUBLIC: what the email link points at (never changes state)
 *   POST  /api/timesheet-approval/:token    PUBLIC: the confirm step of the email link
 */
import type { Express, RequestHandler } from "express";
import { apiRateLimiter } from "../../middleware/rateLimit";
import * as controller from "./controller";

const linkRateLimiter = apiRateLimiter(30, 60_000);

export function registerTimesheetApprovalRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.patch("/api/timesheets/:id/status", authMiddleware, controller.updateTimesheetStatus);
  app.get("/api/timesheet-approval/:token", linkRateLimiter, controller.getApprovalLink);
  app.post("/api/timesheet-approval/:token", linkRateLimiter, controller.decideByApprovalLink);
}
