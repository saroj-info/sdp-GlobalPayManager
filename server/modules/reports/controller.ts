/** Reports for SDP staff. */
import type { Response } from "express";
import { z } from "zod";
import { emailService } from "../../emailService";
import { storage } from "../../storage";
import { reportBusinessIds } from "./scope";

// Reports routes for SDP internal users
export async function getSdpInvoiceReport(req: any, res: Response) {
  try {
    const reportFiltersSchema = z.object({
      from: z.string().optional(),
      to: z.string().optional(),
      countryId: z.string().optional(),
      businessId: z.string().optional(),
    });
    
    const filters = reportFiltersSchema.parse(req.query);
    const reportData = await storage.getSdpInvoiceReport({ ...filters, businessIds: await reportBusinessIds(req) });
    res.json(reportData);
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
    const reportFiltersSchema = z.object({
      from: z.string().optional(),
      to: z.string().optional(),
      countryId: z.string().optional(),
      businessId: z.string().optional(),
    });
    
    const filters = reportFiltersSchema.parse(req.query);
    const reportData = await storage.getTimesheetReport({ ...filters, businessIds: await reportBusinessIds(req) });
    res.json(reportData);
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
    const reportFiltersSchema = z.object({
      from: z.string().optional(),
      to: z.string().optional(),
      countryId: z.string().optional(),
      businessId: z.string().optional(),
    });
    
    const filters = reportFiltersSchema.parse(req.query);
    const reportData = await storage.getPayslipReport({ ...filters, businessIds: await reportBusinessIds(req) });
    res.json(reportData);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid query parameters', errors: error.errors });
    }
    console.error('Error generating payslip report:', error);
    res.status(500).json({ message: 'Failed to generate payslip report' });
  }
}

// Email report functionality
export async function emailReport(req: any, res: Response) {
  try {
    const emailReportSchema = z.object({
      type: z.enum(['sdp-invoices', 'timesheets', 'payslips']),
      format: z.enum(['xlsx', 'pdf']),
      to: z.array(z.string().email()).min(1, 'At least one recipient is required'),
      subject: z.string().optional(),
      message: z.string().optional(),
      filters: z.object({
        from: z.string().optional(),
        to: z.string().optional(),
        countryId: z.string().optional(),
        businessId: z.string().optional(),
      }).optional(),
    });
    
    const { type, format, filters, to, subject, message } = emailReportSchema.parse(req.body);

    // Get report data based on type
    let reportData;
    const reportFilters = { ...(filters || {}), businessIds: await reportBusinessIds(req) };
    
    switch (type) {
      case 'sdp-invoices':
        reportData = await storage.getSdpInvoiceReport(reportFilters);
        break;
      case 'timesheets':
        reportData = await storage.getTimesheetReport(reportFilters);
        break;
      case 'payslips':
        reportData = await storage.getPayslipReport(reportFilters);
        break;
      default:
        return res.status(400).json({ message: 'Invalid report type' });
    }

    if (reportData.length === 0) {
      return res.status(400).json({ message: 'No data found for the specified criteria' });
    }

    // Send email with report
    await emailService.sendReportEmail({
      to: to,
      subject: subject || `${type.charAt(0).toUpperCase() + type.slice(1)} Report`,
      message: message || 'Please find the attached report.',
      reportData,
      reportType: type,
      format,
    });

    res.json({ message: 'Report sent successfully' });
  } catch (error: any) {
    console.error('Error sending report via email:', error);
    res.status(500).json({ message: 'Failed to send report via email' });
  }
}
