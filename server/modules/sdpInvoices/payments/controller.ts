/** Sending an SDP invoice and paying it, through Stripe or by hand. */
import type { Response } from "express";
import { clientErrorMessage } from "../../../lib/dbError";
import { sendResult } from "../../../lib/result";
import * as service from "./service";

export async function viewInvoiceByToken(req: any, res: Response) {
  try {
    return sendResult(res, await service.viewInvoiceByToken({ params: req.params }));
  } catch (error: any) {
    console.error('Error fetching public invoice view:', error);
    res.status(500).json({ message: 'Failed to load invoice' });
  }
}

export async function createPaymentIntent(req: any, res: Response) {
  try {
    return sendResult(res, await service.createPaymentIntent({ params: req.params, actor: req.user }));
  } catch (error: any) {
    console.error('Error creating payment intent for SDP invoice:', error);
    res.status(500).json({ message: 'Error creating payment intent' });
  }
}

export async function confirmPayment(req: any, res: Response) {
  try {
    return sendResult(res, await service.confirmPayment({ params: req.params, body: req.body, actor: req.user }));
  } catch (error: any) {
    console.error('Error confirming payment for SDP invoice:', error);
    res.status(500).json({ message: clientErrorMessage(error, 'Error confirming payment') });
  }
}

export async function sendInvoice(req: any, res: Response) {
  try {
    return sendResult(res, await service.sendInvoice({ params: req.params }));
  } catch (error: any) {
    console.error('Error sending SDP invoice:', error);
    res.status(500).json({ message: 'Failed to send SDP invoice' });
  }
}

export async function markInvoicePaid(req: any, res: Response) {
  try {
    return sendResult(res, await service.markInvoicePaid({ params: req.params, body: req.body }));
  } catch (error: any) {
    console.error('Error marking SDP invoice as paid:', error);
    res.status(500).json({ message: 'Failed to mark SDP invoice as paid' });
  }
}

export async function markInvoiceUnpaid(req: any, res: Response) {
  try {
    return sendResult(res, await service.markInvoiceUnpaid({ params: req.params }));
  } catch (error: any) {
    console.error('Error marking SDP invoice as unpaid:', error?.message ?? error);
    res.status(500).json({ message: 'Failed to mark SDP invoice as unpaid' });
  }
}

export async function resendInvoice(req: any, res: Response) {
  try {
    return sendResult(res, await service.resendInvoice({ params: req.params }));
  } catch (error: any) {
    console.error('Error resending SDP invoice:', error);
    res.status(500).json({ message: 'Failed to resend SDP invoice' });
  }
}
