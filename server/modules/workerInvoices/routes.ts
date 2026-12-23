import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

/** Invoices a worker (contractor) sends to a business. */
export function registerWorkerInvoiceRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/invoices", authMiddleware, controller.listInvoices);
  app.post("/api/invoices", authMiddleware, controller.createInvoice);
  app.post("/api/invoices/from-timesheet/:timesheetId", authMiddleware, controller.createInvoiceFromTimesheet);
  app.patch("/api/invoices/:id/status", authMiddleware, controller.updateInvoiceStatus);
}
