/** Queries behind the reports page. */
import { and, eq, inArray, sql } from "drizzle-orm";
import { businesses, countries, payslips, sdpInvoices, timesheets, workers } from "@shared/schema";
import { db } from "../db";

// Report Methods
export async function getSdpInvoiceReport(filters: { from?: string; to?: string; countryId?: string; businessId?: string; businessIds?: string[]; }): Promise<any[]> {
  // Cancelled invoices are excluded by default — they're not real revenue
  // and would skew totals on the /reports page.
  const conditions: any[] = [sql`${sdpInvoices.status} <> 'cancelled'`];

  // An agent's scope; an empty list matches nothing.
  if (filters.businessIds) conditions.push(inArray(sdpInvoices.toBusinessId, filters.businessIds));
  if (filters.from) {
    conditions.push(sql`${sdpInvoices.invoiceDate} >= ${filters.from}`);
  }
  if (filters.to) {
    conditions.push(sql`${sdpInvoices.invoiceDate} <= ${filters.to}`);
  }
  if (filters.countryId && filters.countryId !== 'all') {
    conditions.push(eq(sdpInvoices.fromCountryId, filters.countryId));
  }
  if (filters.businessId && filters.businessId !== 'all') {
    conditions.push(eq(sdpInvoices.toBusinessId, filters.businessId));
  }

  const query = db
    .select({
      id: sdpInvoices.id,
      invoiceNumber: sdpInvoices.invoiceNumber,
      sdpEntity: countries.companyName,
      businessName: businesses.name,
      // SaaS (business's own entity employs the worker) vs PaaS (SDP is the employer),
      // from the invoice's contract; invoices with no contract count as SDP.
      employerMode: sql<string>`coalesce((select c.employer_type from contracts c where c.id = ${sdpInvoices.contractId}), 'sdp')`,
      serviceType: sdpInvoices.serviceType,
      invoiceDate: sdpInvoices.invoiceDate,
      dueDate: sdpInvoices.dueDate,
      subtotal: sdpInvoices.subtotal,
      gstVatAmount: sdpInvoices.gstVatAmount,
      totalAmount: sdpInvoices.totalAmount,
      currency: sdpInvoices.currency,
      status: sdpInvoices.status,
    })
    .from(sdpInvoices)
    .leftJoin(countries, eq(sdpInvoices.fromCountryId, countries.id))
    .leftJoin(businesses, eq(sdpInvoices.toBusinessId, businesses.id));

  if (conditions.length > 0) {
    return await query.where(and(...conditions));
  }

  return await query;
}

export async function getTimesheetReport(filters: { from?: string; to?: string; countryId?: string; businessId?: string; businessIds?: string[]; }): Promise<any[]> {
  const conditions = [inArray(timesheets.status, ['submitted', 'approved'])];
  
  // An agent's scope; an empty list matches nothing.
  if (filters.businessIds) conditions.push(inArray(timesheets.businessId, filters.businessIds));
  if (filters.from) {
    conditions.push(sql`${timesheets.submittedAt} >= ${filters.from}`);
  }
  if (filters.to) {
    conditions.push(sql`${timesheets.submittedAt} <= ${filters.to}`);
  }
  if (filters.countryId && filters.countryId !== 'all') {
    conditions.push(eq(workers.countryId, filters.countryId));
  }
  if (filters.businessId && filters.businessId !== 'all') {
    conditions.push(eq(timesheets.businessId, filters.businessId));
  }

  return await db
    .select({
      id: timesheets.id,
      workerName: sql`CONCAT(${workers.firstName}, ' ', ${workers.lastName})`.as('workerName'),
      businessName: businesses.name,
      periodStart: timesheets.periodStart,
      periodEnd: timesheets.periodEnd,
      totalHours: timesheets.totalHours,
      status: timesheets.status,
      submittedAt: timesheets.submittedAt,
    })
    .from(timesheets)
    .leftJoin(workers, eq(timesheets.workerId, workers.id))
    .leftJoin(businesses, eq(timesheets.businessId, businesses.id))
    .leftJoin(countries, eq(workers.countryId, countries.id))
    .where(and(...conditions));
}

export async function getPayslipReport(filters: { from?: string; to?: string; countryId?: string; businessId?: string; businessIds?: string[]; }): Promise<any[]> {
  const conditions = [];
  
  // An agent's scope; an empty list matches nothing.
  if (filters.businessIds) conditions.push(inArray(payslips.businessId, filters.businessIds));
  if (filters.from) {
    conditions.push(sql`${payslips.payDate} >= ${filters.from}`);
  }
  if (filters.to) {
    conditions.push(sql`${payslips.payDate} <= ${filters.to}`);
  }
  if (filters.countryId && filters.countryId !== 'all') {
    conditions.push(eq(workers.countryId, filters.countryId));
  }
  if (filters.businessId && filters.businessId !== 'all') {
    conditions.push(eq(payslips.businessId, filters.businessId));
  }

  const query = db
    .select({
      id: payslips.id,
      workerName: sql`CONCAT(${workers.firstName}, ' ', ${workers.lastName})`.as('workerName'),
      businessName: businesses.name,
      // Issuer: the business's own entity when it issued the payslip, else SDP's entity.
      sdpEntity: sql<string>`coalesce((select be.legal_name from business_entities be where be.id = ${payslips.businessEntityId}), ${countries.companyName})`,
      employerMode: sql<string>`case when ${payslips.businessEntityId} is not null then 'business_entity' else 'sdp' end`,
      payDate: payslips.payDate,
      payPeriodStart: payslips.payPeriodStart,
      payPeriodEnd: payslips.payPeriodEnd,
      grossTaxableWages: payslips.grossTaxableWages,
      tax: payslips.tax,
      netPay: payslips.netPay,
    })
    .from(payslips)
    .leftJoin(workers, eq(payslips.workerId, workers.id))
    .leftJoin(businesses, eq(payslips.businessId, businesses.id))
    .leftJoin(countries, eq(workers.countryId, countries.id));

  if (conditions.length > 0) {
    return await query.where(and(...conditions));
  }

  return await query;
}
