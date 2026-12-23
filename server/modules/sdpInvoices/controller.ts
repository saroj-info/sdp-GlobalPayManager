/** SDP invoices: list, create, edit and status. */
import type { Response } from "express";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export async function listSdpInvoices(req: any, res: Response) {
  try {
    return sendResult(res, await service.listSdpInvoices({ query: req.query, actor: req.user }));
  } catch (error: any) {
    console.error('Error fetching SDP invoices:', error);
    res.status(500).json({ message: 'Failed to fetch SDP invoices' });
  }
}

export async function listInvoicesForBusiness(req: any, res: Response) {
  try {
    return sendResult(res, await service.listInvoicesForBusiness({ actor: req.user }));
  } catch (error: any) {
    console.error('Error fetching business SDP invoices:', error);
    res.status(500).json({ message: 'Failed to fetch SDP invoices' });
  }
}

export async function createSdpInvoice(req: any, res: Response) {
  try {
    return sendResult(res, await service.createSdpInvoice({ actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error('Error creating SDP invoice:', error);
    res.status(400).json({ message: 'Failed to create SDP invoice' });
  }
}

export async function createSdpInvoiceFromTimesheet(req: any, res: Response) {
  try {
    return sendResult(res, await service.createSdpInvoiceFromTimesheet({ actor: req.user, params: req.params, body: req.body }));
  } catch (error: any) {
    console.error('Error creating SDP invoice from timesheet:', error);
    res.status(400).json({ message: 'Failed to create SDP invoice from timesheet' });
  }
}

export async function createConsolidatedInvoice(req: any, res: Response) {
  try {
    return sendResult(res, await service.createConsolidatedInvoice({ actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error('Error creating consolidated SDP invoice:', error);
    res.status(500).json({ message: 'Failed to create consolidated invoice' });
  }
}

export async function listInvoiceTimesheets(req: any, res: Response) {
  try {
    return sendResult(res, await service.listInvoiceTimesheets({ params: req.params }));
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch invoice timesheets' });
  }
}

export async function retractInvoice(req: any, res: Response) {
  try {
    return sendResult(res, await service.retractInvoice({ params: req.params }));
  } catch (error: any) {
    console.error('Error retracting SDP invoice:', error);
    res.status(500).json({ message: 'Failed to retract invoice' });
  }
}

export async function deleteSdpInvoice(req: any, res: Response) {
  try {
    return sendResult(res, await service.deleteSdpInvoice({ params: req.params }));
  } catch (error: any) {
    console.error('Error deleting SDP invoice:', error);
    res.status(500).json({ message: 'Failed to delete invoice' });
  }
}

export async function updateInvoiceStatus(req: any, res: Response) {
  try {
    return sendResult(res, await service.updateInvoiceStatus({ params: req.params, body: req.body }));
  } catch (error: any) {
    console.error('Error updating SDP invoice status:', error);
    res.status(500).json({ message: 'Failed to update SDP invoice status' });
  }
}

export async function getSdpInvoice(req: any, res: Response) {
  try {
    return sendResult(res, await service.getSdpInvoice({ params: req.params }));
  } catch (error: any) {
    console.error('Error fetching SDP invoice:', error);
    res.status(500).json({ message: 'Failed to fetch SDP invoice' });
  }
}

export async function updateSdpInvoice(req: any, res: Response) {
  try {
    return sendResult(res, await service.updateSdpInvoice({ params: req.params, body: req.body, actor: req.user }));
  } catch (error: any) {
    console.error('Error updating SDP invoice:', error);
    res.status(500).json({ message: 'Failed to update SDP invoice' });
  }
}

export async function reviseInvoice(req: any, res: Response) {
  try {
    return sendResult(res, await service.reviseInvoice({ params: req.params }));
  } catch (error: any) {
    console.error('Error revising SDP invoice:', error);
    res.status(500).json({ message: 'Failed to revise SDP invoice' });
  }
}
