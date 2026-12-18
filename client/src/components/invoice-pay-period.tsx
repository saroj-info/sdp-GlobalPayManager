/**
 * Invoices that collect a pay period's timesheets (contracts with a pay frequency). The server
 * attaches `payPeriod` to them; an invoice for a single timesheet has none.
 */
export interface InvoicePayPeriod {
  start: string;
  end: string;
  frequencyLabel: string;
  timesheets: number;
  expectedTimesheets: number;
  onOtherInvoices: number;
  timesheetIds: string[];
}

/** The pay period's timesheets that are on no invoice yet. */
export function missingTimesheets(payPeriod?: InvoicePayPeriod | null): number {
  return payPeriod ? Math.max(0, payPeriod.expectedTimesheets - payPeriod.timesheets - payPeriod.onOtherInvoices) : 0;
}

/** "Monthly pay · 3 of 4 timesheets", amber while a draft still waits for some. */
export function InvoicePayPeriodNote({ payPeriod, status }: { payPeriod?: InvoicePayPeriod | null; status?: string | null }) {
  if (!payPeriod) return null;
  const waiting = status === "draft" && missingTimesheets(payPeriod) > 0;
  return (
    <div className={`text-xs ${waiting ? "text-amber-700" : "text-gray-500"}`} data-testid="text-invoice-pay-period">
      {payPeriod.frequencyLabel ? `${payPeriod.frequencyLabel} pay · ` : ""}
      {payPeriod.timesheets} of {payPeriod.expectedTimesheets} {payPeriod.expectedTimesheets === 1 ? "timesheet" : "timesheets"}
      {payPeriod.onOtherInvoices > 0 ? ` (${payPeriod.onOtherInvoices} on another invoice)` : ""}
    </div>
  );
}
