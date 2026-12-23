/** Reports for SDP staff. */
import type { Response } from "express";
import { z } from "zod";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export async function getSdpInvoiceReport(req: any, res: Response) {
  try {
    return sendResult(res, await service.getSdpInvoiceReport({ query: req.query, actor: req.user }));
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid query parameters', errors: error.errors });
    }
    console.error('Error generating SDP invoice report:', error);
    res.status(500).json({ message: 'Failed to generate SDP invoice report' });
  }
}

export async function getTimesheetReport(req: any, res: Response) {
  try {
    return sendResult(res, await service.getTimesheetReport({ query: req.query, actor: req.user }));
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid query parameters', errors: error.errors });
    }
    console.error('Error generating timesheet report:', error);
    res.status(500).json({ message: 'Failed to generate timesheet report' });
  }
}

export async function getPayslipReport(req: any, res: Response) {
  try {
    return sendResult(res, await service.getPayslipReport({ query: req.query, actor: req.user }));
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid query parameters', errors: error.errors });
    }
    console.error('Error generating payslip report:', error);
    res.status(500).json({ message: 'Failed to generate payslip report' });
  }
}

export async function emailReport(req: any, res: Response) {
  try {
    return sendResult(res, await service.emailReport({ body: req.body, actor: req.user }));
  } catch (error: any) {
    console.error('Error sending report via email:', error);
    res.status(500).json({ message: 'Failed to send report via email' });
  }
}
