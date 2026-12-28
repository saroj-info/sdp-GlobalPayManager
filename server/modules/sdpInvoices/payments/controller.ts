/** Sending an SDP invoice and paying it, through Stripe or by hand. */
import { handle } from "../../../middleware/errorHandler";
import { sendResult } from "../../../lib/result";
import * as service from "./service";

export const viewInvoiceByToken = handle("Failed to load invoice", async (req, res) =>
  sendResult(res, await service.viewInvoiceByToken({ params: req.params })));

export const createPaymentIntent = handle("Error creating payment intent", async (req, res) =>
  sendResult(res, await service.createPaymentIntent({ params: req.params, actor: req.user })));

export const confirmPayment = handle("Error confirming payment", async (req, res) =>
  sendResult(res, await service.confirmPayment({ params: req.params, body: req.body, actor: req.user })));

export const sendInvoice = handle("Failed to send SDP invoice", async (req, res) =>
  sendResult(res, await service.sendInvoice({ params: req.params })));

export const markInvoicePaid = handle("Failed to mark SDP invoice as paid", async (req, res) =>
  sendResult(res, await service.markInvoicePaid({ params: req.params, body: req.body })));

export const markInvoiceUnpaid = handle("Failed to mark SDP invoice as unpaid", async (req, res) =>
  sendResult(res, await service.markInvoiceUnpaid({ params: req.params })));

export const resendInvoice = handle("Failed to resend SDP invoice", async (req, res) =>
  sendResult(res, await service.resendInvoice({ params: req.params })));
