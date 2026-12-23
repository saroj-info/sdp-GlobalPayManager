import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

/** Invoices from a business to its host clients. */
export function registerClientInvoiceRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/client-invoices", authMiddleware, controller.listClientInvoices);
  app.post("/api/client-invoices", authMiddleware, controller.createClientInvoice);
}
