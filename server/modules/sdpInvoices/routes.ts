import type { Express, RequestHandler } from "express";
import { guardSdpInvoice } from "../../lib/access";
import { sdpStaff } from "../../middleware/sdpRoles";
import * as controller from "./controller";

/** SDP invoices: list, create, edit and status. */
export function registerSdpInvoiceRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/sdp-invoices", authMiddleware, sdpStaff, controller.listSdpInvoices);
  app.get("/api/business/sdp-invoices", authMiddleware, controller.listInvoicesForBusiness);
  app.post("/api/sdp-invoices", authMiddleware, sdpStaff, controller.createSdpInvoice);
  app.post("/api/sdp-invoices/from-timesheet/:timesheetId", authMiddleware, sdpStaff, controller.createSdpInvoiceFromTimesheet);
  app.post("/api/sdp-invoices/consolidated", authMiddleware, sdpStaff, controller.createConsolidatedInvoice);
  app.get("/api/sdp-invoices/:id/timesheets", authMiddleware, sdpStaff, guardSdpInvoice, controller.listInvoiceTimesheets);
  app.post("/api/sdp-invoices/:id/retract", authMiddleware, sdpStaff, guardSdpInvoice, controller.retractInvoice);
  app.delete("/api/sdp-invoices/:id", authMiddleware, sdpStaff, guardSdpInvoice, controller.deleteSdpInvoice);
  app.patch("/api/sdp-invoices/:id/status", authMiddleware, sdpStaff, guardSdpInvoice, controller.updateInvoiceStatus);
  app.get("/api/sdp-invoices/:id", authMiddleware, sdpStaff, guardSdpInvoice, controller.getSdpInvoice);
  app.patch("/api/sdp-invoices/:id", authMiddleware, sdpStaff, guardSdpInvoice, controller.updateSdpInvoice);
  app.post("/api/sdp-invoices/:id/revise", authMiddleware, sdpStaff, guardSdpInvoice, controller.reviseInvoice);
}
