/** Reports for SDP staff. */
import { z } from "zod";
import { emailService } from "../../emailService";
import { fail, ok, type Result } from "../../lib/result";
import { storage } from "../../storage";
import { reportBusinessIds } from "./scope";

// Reports routes for SDP internal users
export async function getSdpInvoiceReport({ query, actor }: { query: any; actor: any }): Promise<Result> {
  const reportFiltersSchema = z.object({
    from: z.string().optional(),
    to: z.string().optional(),
    countryId: z.string().optional(),
    businessId: z.string().optional(),
  });
  
  const filters = reportFiltersSchema.parse(query);
  const reportData = await storage.getSdpInvoiceReport({ ...filters, businessIds: await reportBusinessIds(actor) });
  return ok(reportData);
}

export async function getTimesheetReport({ query, actor }: { query: any; actor: any }): Promise<Result> {
  const reportFiltersSchema = z.object({
    from: z.string().optional(),
    to: z.string().optional(),
    countryId: z.string().optional(),
    businessId: z.string().optional(),
  });
  
  const filters = reportFiltersSchema.parse(query);
  const reportData = await storage.getTimesheetReport({ ...filters, businessIds: await reportBusinessIds(actor) });
  return ok(reportData);
}

export async function getPayslipReport({ query, actor }: { query: any; actor: any }): Promise<Result> {
  const reportFiltersSchema = z.object({
    from: z.string().optional(),
    to: z.string().optional(),
    countryId: z.string().optional(),
    businessId: z.string().optional(),
  });
  
  const filters = reportFiltersSchema.parse(query);
  const reportData = await storage.getPayslipReport({ ...filters, businessIds: await reportBusinessIds(actor) });
  return ok(reportData);
}

// Email report functionality
export async function emailReport({ body, actor }: { body: any; actor: any }): Promise<Result> {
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
  
  const { type, format, filters, to, subject, message } = emailReportSchema.parse(body);

  // Get report data based on type
  let reportData;
  const reportFilters = { ...(filters || {}), businessIds: await reportBusinessIds(actor) };
  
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
      return fail(400, { message: 'Invalid report type' });
  }

  if (reportData.length === 0) {
    return fail(400, { message: 'No data found for the specified criteria' });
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

  return ok({ message: 'Report sent successfully' });
}
