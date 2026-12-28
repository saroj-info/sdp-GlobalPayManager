/**
 * Pay period invoicing: the decisions, without the database (docs/design/pay-frequency.md).
 *
 * A contract with a pay frequency collects its approved timesheets in one draft invoice per pay
 * period and category. What was already charged is read from the timesheets the contract's other
 * invoices cover, so there is no separate "charged" flag to keep in step when SDP edits, cancels
 * or deletes an invoice.
 */

import { fixedPricePeriodsFor, formatDayRange, payPeriodFor, toDay, type PayPeriod } from "@shared/payPeriods";
import type { InvoiceLineItem } from "./types";

/** One timesheet on one non-cancelled invoice of the contract. */
export interface InvoiceCoverage {
  invoiceId: string;
  category: string | null;
  status: string | null;
  issuedAt: Date | null;
  payPeriodKey: string | null;
  currency: string;
  toBusinessId: string;
  timesheetId: string;
  periodStart: Date;
  periodEnd: Date;
}

export interface PayPeriodCharges {
  /** Billing periods of the fixed client price this timesheet still has to charge. */
  fixedPricePeriods: PayPeriod[];
  /** Fixed-amount SDP fees still to be charged for this pay period, per payer. */
  chargeBusinessFixedFees: boolean;
  chargeClientFixedFees: boolean;
}

const isClientCategory = (category: string | null) =>
  category === "customer_billing" || category === "business_to_client";

export function planPayPeriodCharges(args: {
  contract: any;
  timesheet: { id: string; periodStart: string | Date; periodEnd: string | Date };
  payPeriod: PayPeriod;
  coverage: InvoiceCoverage[];
}): PayPeriodCharges {
  const { contract, timesheet, payPeriod } = args;
  // Its own rows are left out so a retry after a half-finished run gives the same amounts.
  const others = args.coverage.filter((c) => c.timesheetId !== timesheet.id);
  const clientRows = others.filter((c) => isClientCategory(c.category));
  const inThisPayPeriod = (c: InvoiceCoverage) => payPeriodFor(contract, c.periodEnd)?.key === payPeriod.key;

  const chargedPriceKeys = new Set(
    clientRows.flatMap((c) => fixedPricePeriodsFor(contract, c.periodStart, c.periodEnd).map((p) => p.key)),
  );

  return {
    fixedPricePeriods: fixedPricePeriodsFor(contract, timesheet.periodStart, timesheet.periodEnd)
      .filter((p) => !chargedPriceKeys.has(p.key)),
    chargeBusinessFixedFees: !others.some((c) => c.category === "sdp_services" && inThisPayPeriod(c)),
    chargeClientFixedFees: !clientRows.some(inThisPayPeriod),
  };
}

export function isTimesheetInvoiced(coverage: InvoiceCoverage[], timesheetId: string, category: string): boolean {
  return coverage.some((c) => c.timesheetId === timesheetId && c.category === category);
}

/**
 * The draft this pay period's lines go on. `issuedAt` also rules out an invoice that was sent and
 * then set back to draft for a revision: the customer has already seen it.
 */
export function findOpenDraft(
  coverage: InvoiceCoverage[],
  target: { category: string; payPeriodKey: string; currency: string; toBusinessId: string },
): string | null {
  return coverage.find((c) =>
    c.status === "draft" &&
    !c.issuedAt &&
    c.category === target.category &&
    c.payPeriodKey === target.payPeriodKey &&
    c.currency === target.currency &&
    c.toBusinessId === target.toBusinessId,
  )?.invoiceId ?? null;
}

const num = (v: unknown) => {
  const n = parseFloat(String(v ?? "0"));
  return Number.isFinite(n) ? n : 0;
};
const money = (n: number) => (Math.round((n + Number.EPSILON) * 100) / 100).toFixed(2);

/** The draft's new totals and dates after a timesheet is added, keeping what SDP set on it. */
export function mergeIntoDraft(
  draft: {
    subtotal: string;
    gstVatRate: string | null;
    gstVatAmount: string | null;
    suggestedMargin: string | null;
    invoiceDate: Date;
    dueDate: Date;
  },
  add: { amount: number; margin: number | null; invoiceDate: Date },
) {
  const subtotal = num(draft.subtotal) + add.amount;
  const rate = num(draft.gstVatRate);
  const tax = rate > 0 ? Math.round(subtotal * rate) / 100 : num(draft.gstVatAmount);
  const moved = add.invoiceDate.getTime() > draft.invoiceDate.getTime();
  const terms = draft.dueDate.getTime() - draft.invoiceDate.getTime();
  return {
    subtotal: money(subtotal),
    gstVatAmount: money(tax),
    totalAmount: money(subtotal + tax),
    suggestedMargin: add.margin === null ? draft.suggestedMargin : money(num(draft.suggestedMargin) + add.margin),
    invoiceDate: moved ? add.invoiceDate : draft.invoiceDate,
    dueDate: moved ? new Date(add.invoiceDate.getTime() + terms) : draft.dueDate,
  };
}

/** Adds the timesheet's dates to each line, because a combined invoice holds several weeks. */
export function labelLinesForPayPeriod(
  lines: InvoiceLineItem[],
  timesheet: { periodStart: string | Date; periodEnd: string | Date },
): InvoiceLineItem[] {
  const label = formatDayRange(toDay(timesheet.periodStart)!, toDay(timesheet.periodEnd)!);
  return lines.map((line) => ({ ...line, description: `${line.description} — ${label}` }));
}
