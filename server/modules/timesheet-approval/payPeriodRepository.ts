/**
 * Pay period invoicing: the SQL. Creating or extending a draft writes the invoice, its lines and
 * the timesheet link in one transaction, so a timesheet is either fully on an invoice or not at all.
 */

import { and, eq, isNull, max, ne, sql } from "drizzle-orm";
import { sdpInvoiceLineItems, sdpInvoiceTimesheets, sdpInvoices, timesheets } from "@shared/schema";
import { db } from "../../db";
import { mergeIntoDraft, type InvoiceCoverage } from "./payPeriodPlan";
import type { InvoiceLineItem } from "./types";

// ─── Lock ───────────────────────────────────────────────────────────────────

let queue: Promise<unknown> = Promise.resolve();

/**
 * Runs `work` alone: deciding "is the fixed fee already charged?" and writing the answer must not
 * interleave with another approval. The database lock covers other server instances; the queue
 * keeps this process to one lock connection at a time, so waiting approvals cannot use up the pool
 * that the one holding the lock still needs.
 */
export function withInvoiceLock<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(() =>
    db.transaction(async (tx) => {
      // One lock for all contracts: invoice numbers are allocated per country, not per contract.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('pay_period_invoicing'))`);
      return work();
    }),
  );
  queue = run.catch(() => undefined);
  return run;
}

// ─── Reads ──────────────────────────────────────────────────────────────────

const coverageColumns = {
  invoiceId: sdpInvoices.id,
  category: sdpInvoices.invoiceCategory,
  status: sdpInvoices.status,
  issuedAt: sdpInvoices.issuedAt,
  payPeriodKey: sdpInvoices.payPeriodKey,
  currency: sdpInvoices.currency,
  toBusinessId: sdpInvoices.toBusinessId,
  timesheetId: timesheets.id,
  periodStart: timesheets.periodStart,
  periodEnd: timesheets.periodEnd,
};

/** Every timesheet on every non-cancelled invoice of the contract, per-timesheet invoices included. */
export async function listInvoiceCoverage(contractId: string): Promise<InvoiceCoverage[]> {
  const ofContract = and(eq(sdpInvoices.contractId, contractId), ne(sdpInvoices.status, "cancelled"));
  const [linked, direct] = await Promise.all([
    db.select(coverageColumns).from(sdpInvoices)
      .innerJoin(sdpInvoiceTimesheets, eq(sdpInvoiceTimesheets.invoiceId, sdpInvoices.id))
      .innerJoin(timesheets, eq(timesheets.id, sdpInvoiceTimesheets.timesheetId))
      .where(ofContract),
    db.select(coverageColumns).from(sdpInvoices)
      .innerJoin(timesheets, eq(timesheets.id, sdpInvoices.timesheetId))
      .where(ofContract),
  ]);
  return [...linked, ...direct];
}

// ─── Writes ─────────────────────────────────────────────────────────────────

const toRows = (invoiceId: string, lines: InvoiceLineItem[], firstSortOrder: number) =>
  lines.map((line, i) => ({ ...line, invoiceId, sortOrder: firstSortOrder + i }));

export async function createPayPeriodInvoice(args: {
  values: typeof sdpInvoices.$inferInsert;
  lineItems: InvoiceLineItem[];
  timesheetId: string;
}): Promise<string> {
  return db.transaction(async (tx) => {
    const [invoice] = await tx.insert(sdpInvoices).values(args.values).returning({ id: sdpInvoices.id });
    if (args.lineItems.length > 0) {
      await tx.insert(sdpInvoiceLineItems).values(toRows(invoice.id, args.lineItems, 0));
    }
    await tx.insert(sdpInvoiceTimesheets).values({ invoiceId: invoice.id, timesheetId: args.timesheetId });
    return invoice.id;
  });
}

/**
 * Adds a timesheet to an open draft. With no lines it is only linked (its week had nothing left to
 * bill) and its cost taken off the suggested margin. Returns null when the invoice is no longer an open draft (SDP issued it a moment ago).
 */
export async function appendToDraft(args: {
  invoiceId: string;
  lineItems: InvoiceLineItem[];
  amount: number;
  margin: number | null;
  invoiceDate: Date;
  timesheetId: string;
}): Promise<{ purchaseOrderId: string | null; added: number } | null> {
  return db.transaction(async (tx) => {
    const [draft] = await tx.select().from(sdpInvoices)
      .where(and(eq(sdpInvoices.id, args.invoiceId), eq(sdpInvoices.status, "draft"), isNull(sdpInvoices.issuedAt)))
      .for("update");
    if (!draft) return null;

    await tx.insert(sdpInvoiceTimesheets)
      .values({ invoiceId: draft.id, timesheetId: args.timesheetId })
      .onConflictDoNothing();
    if (args.lineItems.length > 0) {
      const [{ last }] = await tx.select({ last: max(sdpInvoiceLineItems.sortOrder) }).from(sdpInvoiceLineItems)
        .where(eq(sdpInvoiceLineItems.invoiceId, draft.id));
      await tx.insert(sdpInvoiceLineItems).values(toRows(draft.id, args.lineItems, (last ?? -1) + 1));
    }

    const merged = mergeIntoDraft(draft, { amount: args.amount, margin: args.margin, invoiceDate: args.invoiceDate });
    await tx.update(sdpInvoices)
      .set({ ...merged, lastModified: new Date(), updatedAt: new Date() })
      .where(eq(sdpInvoices.id, draft.id));
    return {
      purchaseOrderId: draft.purchaseOrderId,
      added: parseFloat(merged.totalAmount) - parseFloat(draft.totalAmount),
    };
  });
}
