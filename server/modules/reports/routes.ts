import type { Express, RequestHandler } from "express";
import { sdpStaff } from "../../middleware/sdpRoles";
import * as controller from "./controller";

/** Reports for SDP staff. */
export function registerReportRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/reports/sdp-invoices", authMiddleware, sdpStaff, controller.getSdpInvoiceReport);
  app.get("/api/reports/timesheets", authMiddleware, sdpStaff, controller.getTimesheetReport);
  app.get("/api/reports/payslips", authMiddleware, sdpStaff, controller.getPayslipReport);
  app.post("/api/reports/email", authMiddleware, sdpStaff, controller.emailReport);
}
