/** Invoices a worker (contractor) sends to a business. */
import type { Response } from "express";
import { clientErrorMessage } from "../../lib/dbError";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export async function listInvoices(req: any, res: Response) {
  try {
    return sendResult(res, await service.listInvoices({ actor: req.user }));
  } catch (error: any) {
    console.error('Error fetching invoices:', error);
    res.status(500).json({ message: 'Failed to fetch invoices' });
  }
}

export async function createInvoice(req: any, res: Response) {
  try {
    return sendResult(res, await service.createInvoice({ actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error('Error creating invoice:', error?.message || String(error));
    res.status(400).json({ message: clientErrorMessage(error, 'Failed to create invoice') });
  }
}

export async function createInvoiceFromTimesheet(req: any, res: Response) {
  try {
    return sendResult(res, await service.createInvoiceFromTimesheet({ actor: req.user, params: req.params, body: req.body }));
  } catch (error: any) {
    console.error('Error creating invoice from timesheet:', error);
    res.status(400).json({ message: 'Failed to create invoice from timesheet' });
  }
}

export async function updateInvoiceStatus(req: any, res: Response) {
  try {
    return sendResult(res, await service.updateInvoiceStatus({ params: req.params, body: req.body, actor: req.user }));
  } catch (error: any) {
    console.error('Error updating invoice status:', error);
    res.status(400).json({ message: 'Failed to update invoice status' });
  }
}
