/**
 * The timesheets behind an invoice, for the invoice screens. A per-timesheet invoice has
 * `timesheetId`; a pay period invoice collects several through `sdp_invoice_timesheets`, so its
 * `timesheet` is the sum of them (same shape, so the screens show one period and one total).
 */

import { payFrequencyLabel, payPeriodFor, toDay } from "@shared/payPeriods";
import { countTimesheetPeriods } from "@shared/timesheetPeriodCalculator";
import { storage } from "../../storage";
import { listInvoiceCoverage } from "./payPeriodRepository";

const num = (v: unknown) => parseFloat(String(v ?? "0")) || 0;

function summarise(ts: any) {
  const entries: any[] = ts.entries || [];
  const hours = entries.reduce((s, e) => s + num(e.hoursWorked), 0);
  const days = entries.reduce((s, e) => s + num(e.daysWorked), 0);
  return {
    id: ts.id as string | null,
    periodStart: ts.periodStart,
    periodEnd: ts.periodEnd,
    // Derive totals from entries when the persisted columns are empty
    totalHours: num(ts.totalHours) > 0 ? String(ts.totalHours) : hours.toFixed(2),
    totalDays: ts.totalDays ?? (days > 0 ? days.toFixed(2) : null),
    status: ts.status,
    entryCount: entries.length,
    submittedAt: ts.submittedAt || null,
    approvedAt: ts.approvedAt || null,
    workerName: ts.worker ? `${ts.worker.firstName} ${ts.worker.lastName}` : undefined,
  };
}

export interface InvoicePayPeriod {
  start: string;
  end: string;
  frequencyLabel: string;
  /** Timesheets on this invoice, and how many the contract's schedule puts in the pay period. */
  timesheets: number;
  expectedTimesheets: number;
  /** The pay period's timesheets on another invoice of the same kind (approved after this one was issued, or before). */
  onOtherInvoices: number;
  timesheetIds: string[];
}

export async function loadInvoiceTimesheets(invoice: any): Promise<{
  timesheet: ReturnType<typeof summarise> | null;
  payPeriod: InvoicePayPeriod | null;
}> {
  if (!invoice.payPeriodKey) {
    const ts = invoice.timesheetId ? await storage.getTimesheetById(invoice.timesheetId) : null;
    return { timesheet: ts ? summarise(ts) : null, payPeriod: null };
  }

  const links = await storage.getSdpInvoiceTimesheets(invoice.id);
  const loaded = await Promise.all(links.map((l) => storage.getTimesheetById(l.timesheetId)));
  const rows = loaded.filter((ts): ts is NonNullable<typeof ts> => !!ts).map(summarise);
  const contract = invoice.contractId ? await storage.getContractById(invoice.contractId) : null;

  const start = toDay(invoice.periodStart) ?? "";
  const end = toDay(invoice.periodEnd) ?? "";
  // Recomputed from a timesheet on the invoice, not from the stored dates: SDP can edit those. The
  // count is left out once the contract's pay frequency no longer matches the invoice.
  const period = contract && rows.length > 0 ? payPeriodFor(contract as any, rows[0].periodEnd) : null;
  const expected = contract && period?.key === invoice.payPeriodKey
    ? countTimesheetPeriods(contract as any, period!)
    : rows.length;

  const coverage = contract ? await listInvoiceCoverage(contract.id) : [];
  const onOtherInvoices = new Set(
    coverage
      .filter((c) => c.invoiceId !== invoice.id && c.category === invoice.invoiceCategory && c.payPeriodKey === invoice.payPeriodKey)
      .map((c) => c.timesheetId),
  ).size;

  const days = rows.reduce((s, r) => s + num(r.totalDays), 0);
  return {
    timesheet: rows.length === 0 ? null : {
      ...rows[0],
      id: null,
      periodStart: invoice.periodStart,
      periodEnd: invoice.periodEnd,
      totalHours: rows.reduce((s, r) => s + num(r.totalHours), 0).toFixed(2),
      totalDays: days > 0 ? days.toFixed(2) : null,
      entryCount: rows.reduce((s, r) => s + r.entryCount, 0),
    },
    payPeriod: {
      start,
      end,
      frequencyLabel: payFrequencyLabel(String(invoice.payPeriodKey).split(":")[0]),
      timesheets: rows.length,
      expectedTimesheets: Math.max(expected, rows.length + onOtherInvoices),
      onOtherInvoices,
      timesheetIds: links.map((l) => l.timesheetId),
    },
  };
}
