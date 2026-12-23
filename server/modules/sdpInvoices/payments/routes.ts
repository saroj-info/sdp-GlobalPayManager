import type { Express, RequestHandler } from "express";
import { guardSdpInvoice } from "../../../lib/access";
import { sdpStaff } from "../../../middleware/sdpRoles";
import * as controller from "./controller";

/** Sending an SDP invoice and paying it, through Stripe or by hand. */
export function registerSdpInvoicePaymentRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/invoice/view/:token", controller.viewInvoiceByToken);
  app.post("/api/sdp-invoices/:id/create-payment-intent", authMiddleware, controller.createPaymentIntent);
  app.post("/api/sdp-invoices/:id/confirm-payment", authMiddleware, controller.confirmPayment);
  app.post("/api/sdp-invoices/:id/send", authMiddleware, sdpStaff, guardSdpInvoice, controller.sendInvoice);
  app.post("/api/sdp-invoices/:id/mark-paid", authMiddleware, sdpStaff, guardSdpInvoice, controller.markInvoicePaid);
  app.post("/api/sdp-invoices/:id/mark-unpaid", authMiddleware, sdpStaff, guardSdpInvoice, controller.markInvoiceUnpaid);
  app.post("/api/sdp-invoices/:id/resend", authMiddleware, sdpStaff, guardSdpInvoice, controller.resendInvoice);
}
