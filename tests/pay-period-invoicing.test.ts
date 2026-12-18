import { test } from "node:test";
import assert from "node:assert/strict";
import { payPeriodFor } from "../shared/payPeriods";
import {
  findOpenDraft,
  isTimesheetInvoiced,
  labelLinesForPayPeriod,
  mergeIntoDraft,
  planPayPeriodCharges,
  type InvoiceCoverage,
} from "../server/modules/timesheet-approval/payPeriodPlan";
import { computeCustomerBilling, computePercentageBase } from "../server/modules/timesheet-approval/calculations";

const contract = {
  payFrequency: "monthly",
  timesheetFrequency: "weekly",
  timesheetCalculationMethod: "monday_sunday",
  startDate: "2026-12-07",
  endDate: null,
  currency: "AUD",
  customerCurrency: "AUD",
  clientBillingType: "fixed_price",
  fixedBillingAmount: "4000",
  fixedBillingFrequency: "monthly",
};
const ts = (id: string, periodStart: string, periodEnd: string) => ({ id, periodStart: new Date(periodStart), periodEnd: new Date(periodEnd) });
const week1 = ts("w1", "2026-12-07", "2026-12-13");
const week2 = ts("w2", "2026-12-14", "2026-12-20");
const january = ts("w4", "2026-12-28", "2027-01-03");

const covered = (timesheet: ReturnType<typeof ts>, over: Partial<InvoiceCoverage> = {}): InvoiceCoverage => ({
  invoiceId: "inv-1",
  category: "business_to_client",
  status: "draft",
  issuedAt: null,
  payPeriodKey: payPeriodFor(contract, timesheet.periodEnd)!.key,
  currency: "AUD",
  toBusinessId: "client",
  timesheetId: timesheet.id,
  periodEnd: timesheet.periodEnd,
  periodStart: timesheet.periodStart,
  ...over,
});
const plan = (timesheet: ReturnType<typeof ts>, coverage: InvoiceCoverage[], c: any = contract) =>
  planPayPeriodCharges({ contract: c, timesheet, payPeriod: payPeriodFor(c, timesheet.periodEnd)!, coverage });

// ─── Fixed amounts are charged once ─────────────────────────────────────────

test("the first timesheet of a pay period carries the fixed amounts", () => {
  const p = plan(week1, []);
  assert.equal(p.fixedPricePeriods.length, 1);
  assert.equal(p.chargeBusinessFixedFees, true);
  assert.equal(p.chargeClientFixedFees, true);
});

test("later timesheets of the same pay period do not repeat them", () => {
  const p = plan(week2, [covered(week1), covered(week1, { invoiceId: "inv-2", category: "sdp_services" })]);
  assert.equal(p.fixedPricePeriods.length, 0);
  assert.equal(p.chargeBusinessFixedFees, false);
  assert.equal(p.chargeClientFixedFees, false);
});

test("a late timesheet after the invoice was sent does not repeat them either", () => {
  const p = plan(week2, [covered(week1, { status: "sent", issuedAt: new Date() })]);
  assert.equal(p.fixedPricePeriods.length, 0);
  assert.equal(p.chargeClientFixedFees, false);
});

test("the next pay period is charged again", () => {
  const p = plan(january, [covered(week1), covered(week2)]);
  assert.equal(p.fixedPricePeriods.length, 1);
  assert.equal(p.chargeClientFixedFees, true);
});

test("business and host client fees are tracked separately", () => {
  const p = plan(week2, [covered(week1, { category: "sdp_services" })]);
  assert.equal(p.chargeBusinessFixedFees, false);
  assert.equal(p.chargeClientFixedFees, true);
});

test("weekly pay with a monthly price: the price once a month, the fees every week", () => {
  const c = { ...contract, payFrequency: "weekly" };
  const p = plan(week2, [covered(week1, { payPeriodKey: payPeriodFor(c, week1.periodEnd)!.key })], c);
  assert.equal(p.fixedPricePeriods.length, 0);
  assert.equal(p.chargeClientFixedFees, true);
});

test("an older per-timesheet invoice in the same month counts as charged", () => {
  const p = plan(week2, [covered(week1, { payPeriodKey: null, status: "paid" })]);
  assert.equal(p.fixedPricePeriods.length, 0);
});

test("the timesheet's own earlier invoice does not change its amounts on a retry", () => {
  assert.equal(plan(week1, [covered(week1)]).fixedPricePeriods.length, 1);
});

// ─── Which draft a timesheet joins ──────────────────────────────────────────

const key = payPeriodFor(contract, week2.periodEnd)!.key;
const target = { category: "business_to_client", payPeriodKey: key, currency: "AUD", toBusinessId: "client" };

test("joins the open draft of the same pay period, category, currency and payer", () => {
  assert.equal(findOpenDraft([covered(week1)], target), "inv-1");
  assert.equal(findOpenDraft([covered(week1, { category: "sdp_services" })], target), null);
  assert.equal(findOpenDraft([covered(week1, { currency: "USD" })], target), null);
  assert.equal(findOpenDraft([covered(week1, { toBusinessId: "other" })], target), null);
  assert.equal(findOpenDraft([covered(january)], target), null);
});

test("never joins an invoice that was issued, even one set back to draft for revision", () => {
  assert.equal(findOpenDraft([covered(week1, { status: "issued", issuedAt: new Date() })], target), null);
  assert.equal(findOpenDraft([covered(week1, { status: "draft", issuedAt: new Date() })], target), null);
});

test("a timesheet is invoiced once per category", () => {
  assert.equal(isTimesheetInvoiced([covered(week1)], "w1", "business_to_client"), true);
  assert.equal(isTimesheetInvoiced([covered(week1)], "w1", "sdp_services"), false);
  assert.equal(isTimesheetInvoiced([covered(week1)], "w2", "business_to_client"), false);
});

// ─── Adding to a draft ──────────────────────────────────────────────────────

test("adding to a draft keeps SDP's tax rate and payment terms", () => {
  const merged = mergeIntoDraft(
    {
      subtotal: "1000.00", gstVatRate: "10.00", gstVatAmount: "100.00", suggestedMargin: "200.00",
      invoiceDate: new Date("2026-12-31T00:00:00Z"), dueDate: new Date("2027-01-14T00:00:00Z"),
    },
    { amount: 500.5, margin: 50, invoiceDate: new Date("2027-01-05T09:00:00Z") },
  );
  assert.equal(merged.subtotal, "1500.50");
  assert.equal(merged.gstVatAmount, "150.05");
  assert.equal(merged.totalAmount, "1650.55");
  assert.equal(merged.suggestedMargin, "250.00");
  assert.equal(merged.invoiceDate.toISOString(), "2027-01-05T09:00:00.000Z");
  assert.equal(merged.dueDate.toISOString(), "2027-01-19T09:00:00.000Z");
});

test("the invoice date never moves back", () => {
  const invoiceDate = new Date("2026-12-31T00:00:00Z");
  const dueDate = new Date("2027-01-30T00:00:00Z");
  const merged = mergeIntoDraft(
    { subtotal: "100.00", gstVatRate: null, gstVatAmount: "7.00", suggestedMargin: null, invoiceDate, dueDate },
    { amount: 1, margin: null, invoiceDate: new Date("2026-12-20T00:00:00Z") },
  );
  assert.equal(merged.invoiceDate, invoiceDate);
  assert.equal(merged.dueDate, dueDate);
  assert.equal(merged.totalAmount, "108.00"); // a typed tax amount without a rate stays as it is
  assert.equal(merged.suggestedMargin, null);
});

// ─── Amounts and wording ────────────────────────────────────────────────────

test("fixed price: one line per charged period, none when already charged", () => {
  const period = { start: week2.periodStart, end: week2.periodEnd };
  const once = computeCustomerBilling(contract, [], [], period, [{ start: "2026-12-07", end: "2026-12-31" }]);
  assert.equal(once.amount, 4000);
  assert.equal(once.lineItems[0].description, "Fixed price — 7 Dec 2026 – 31 Dec 2026");
  assert.deepEqual(computeCustomerBilling(contract, [], [], period, []), { amount: 0, lineItems: [] });
  // Without a pay frequency nothing changes.
  assert.equal(computeCustomerBilling(contract, [], [], period).amount, 4000);
});

test("percentage fees do not fall back to the worker cost when the price is already charged", () => {
  const c = { ...contract, isForClient: true };
  assert.equal(computePercentageBase(c, { customerAmount: 0, workerCost: 900, fixedPriceAlreadyCharged: true }), 0);
  assert.equal(computePercentageBase(c, { customerAmount: 0, workerCost: 900, fixedPriceAlreadyCharged: false }), 900);
  assert.equal(computePercentageBase(c, { customerAmount: 4000, workerCost: 900, fixedPriceAlreadyCharged: false }), 4000);
  assert.equal(computePercentageBase({ isForClient: false }, { customerAmount: 0, workerCost: 900, fixedPriceAlreadyCharged: false }), 900);
});

test("every line says which dates it is for", () => {
  const lines = labelLinesForPayPeriod([{ description: "40h @ AUD 50/hr", quantity: "40", unitPrice: "50.00", amount: "2000.00", sortOrder: 0 }], week1);
  assert.equal(lines[0].description, "40h @ AUD 50/hr — 7 Dec 2026 – 13 Dec 2026");
});
