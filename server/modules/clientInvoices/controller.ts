/** Invoices from a business to its host clients. */
import type { Response } from "express";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export async function listClientInvoices(req: any, res: Response) {
  try {
    return sendResult(res, await service.listClientInvoices({ actor: req.user }));
  } catch (error: any) {
    console.error('Error fetching client invoices:', error);
    res.status(500).json({ message: 'Failed to fetch client invoices' });
  }
}

export async function createClientInvoice(req: any, res: Response) {
  try {
    return sendResult(res, await service.createClientInvoice({ actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error('Error creating client invoice:', error);
    res.status(500).json({ message: 'Failed to create client invoice' });
  }
}
