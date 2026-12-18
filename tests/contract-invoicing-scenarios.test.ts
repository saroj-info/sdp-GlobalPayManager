/**
 * What each contract setup bills when a timesheet is approved: worker cost by
 * pay basis, host client billing (rate-based / fixed price), and the SDP → Business
 * invoice for each billing mode and employer. Pure calculations, no database.
 * Pay period invoicing (contracts with a pay frequency) is in pay-period-invoicing.test.ts.
 * Run: npm test
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  appendHostClientBillingLines,
  computeBillingLineAmount,
  computeCustomerBilling,
  computePercentageBase,
  computeSdpServicesContent,
  computeTierDiscount,
  computeWorkerCost,
  partitionBillingLines,
} from "../server/modules/timesheet-approval/calculations";

const PERIOD = { start: "2027-01-04", end: "2027-01-10" };
const HOURS = [{ hoursWorked: "8" }, { hoursWorked: "8" }, { hoursWorked: "7.5" }];
const DAYS = [{ daysWorked: "1" }, { daysWorked: "1" }, { daysWorked: "0.5" }];

// ─── Worker cost by pay basis ────────────────────────────────────────────────

test("hourly contract: hours × the worker's rate", () => {
  const { workerCost, lineItems } = computeWorkerCost({ rateType: "hourly", rate: "50", currency: "AUD" }, HOURS, []);
  assert.equal(workerCost, 1175);
  assert.deepEqual(lineItems, [{ description: "23.5h @ AUD 50/hr", quantity: "23.5", unitPrice: "50.00", amount: "1175.00", sortOrder: 0 }]);
});

test("daily contract: days × the worker's rate", () => {
  const { workerCost, lineItems } = computeWorkerCost({ rateType: "daily", rate: "400", currency: "AUD" }, DAYS, []);
  assert.equal(workerCost, 1000);
  assert.deepEqual(lineItems, [{ description: "2.5d @ AUD 400/day", quantity: "2.5", unitPrice: "400.00", amount: "1000.00", sortOrder: 0 }]);
});

test("salary contract: no worker cost per timesheet, the salary is paid through payroll", () => {
  const result = computeWorkerCost({ rateType: "annual", rate: "120000", currency: "AUD" }, HOURS, []);
  assert.deepEqual(result, { workerCost: 0, lineItems: [] });
});

const RATE_LINES = [
  { id: "rl1", rate: "50", clientRate: "80", description: "Project Alpha", isDefault: true },
  { id: "rl2", rate: "60", clientRate: "95", description: "Project Beta" },
];
const PROJECT_HOURS = [
  { hoursWorked: "10", projectRateLineId: "rl1" },
  { hoursWorked: "5", projectRateLineId: "rl2" },
  { hoursWorked: "2" }, // no project: the contract's own rate
];

test("multiple rates: each project at its own rate, unassigned time at the contract rate", () => {
  const contract = { rateType: "hourly", rateStructure: "multiple", rate: "45", currency: "AUD" };
  const { workerCost, lineItems } = computeWorkerCost(contract, PROJECT_HOURS, RATE_LINES);
  assert.equal(workerCost, 10 * 50 + 5 * 60 + 2 * 45);
  assert.deepEqual(
    lineItems.map((l) => [l.description, l.amount]),
    [
      ["Project Alpha — 10h @ AUD 50/hr", "500.00"],
      ["Project Beta — 5h @ AUD 60/hr", "300.00"],
      ["Standard Rate — 2h @ AUD 45/hr", "90.00"],
    ],
  );
});

test("multiple rates chosen but no project lines saved: the contract rate applies", () => {
  const contract = { rateType: "hourly", rateStructure: "multiple", rate: "45", currency: "AUD" };
  assert.equal(computeWorkerCost(contract, HOURS, []).workerCost, 23.5 * 45);
});

// ─── Host client billing ─────────────────────────────────────────────────────

test("rate-based, hourly: hours × the client billing rate", () => {
  const contract = { rateType: "hourly", isForClient: true, clientBillingType: "rate_based", customerBillingRate: "80", customerCurrency: "AUD", currency: "AUD" };
  const { amount, lineItems } = computeCustomerBilling(contract, HOURS, [], PERIOD);
  assert.equal(amount, 1880);
  assert.equal(lineItems[0].description, "23.5h @ AUD 80/hr");
});

test("rate-based, daily: days × the client billing rate", () => {
  const contract = { rateType: "daily", isForClient: true, customerBillingRate: "650", currency: "AUD" };
  const { amount, lineItems } = computeCustomerBilling(contract, DAYS, [], PERIOD);
  assert.equal(amount, 1625);
  assert.equal(lineItems[0].description, "2.5d @ AUD 650/day");
});

test("a missing client billing type counts as rate-based", () => {
  const contract = { rateType: "hourly", isForClient: true, clientBillingType: null, customerBillingRate: "80", currency: "AUD" };
  assert.equal(computeCustomerBilling(contract, HOURS, [], PERIOD).amount, 1880);
});

test("salary worker at a host client billed by the hour or by the day", () => {
  const hourly = { rateType: "annual", isForClient: true, customerBillingRate: "90", customerBillingRateType: "hourly", currency: "AUD" };
  assert.equal(computeCustomerBilling(hourly, HOURS, [], PERIOD).amount, 23.5 * 90);

  const daily = { rateType: "annual", isForClient: true, customerBillingRate: "700", customerBillingRateType: "daily", currency: "AUD" };
  assert.equal(computeCustomerBilling(daily, DAYS, [], PERIOD).amount, 2.5 * 700);
  // Hours logged against a daily billing unit are turned into 8-hour days.
  assert.equal(computeCustomerBilling(daily, [{ hoursWorked: "16" }], [], PERIOD).amount, 2 * 700);
});

test("the client may be billed in another currency than the worker is paid in", () => {
  const contract = { rateType: "hourly", isForClient: true, customerBillingRate: "60", customerCurrency: "USD", currency: "AUD" };
  assert.equal(computeCustomerBilling(contract, HOURS, [], PERIOD).lineItems[0].description, "23.5h @ USD 60/hr");
});

test("fixed price: the fixed amount whatever was worked", () => {
  const contract = { rateType: "hourly", isForClient: true, clientBillingType: "fixed_price", fixedBillingAmount: "9000", customerBillingRate: "80", currency: "AUD" };
  for (const entries of [HOURS, []]) {
    const { amount, lineItems } = computeCustomerBilling(contract, entries, [], PERIOD);
    assert.equal(amount, 9000);
    assert.deepEqual(lineItems, [
      { description: "Fixed period billing — 2027-01-04 to 2027-01-10", quantity: "1", unitPrice: "9000.00", amount: "9000.00", sortOrder: 0 },
    ]);
  }
});

test("multiple rates: each project at its own client rate, unassigned time at the contract's billing rate", () => {
  const contract = { rateType: "hourly", rateStructure: "multiple", isForClient: true, customerBillingRate: "70", currency: "AUD" };
  const { amount, lineItems } = computeCustomerBilling(contract, PROJECT_HOURS, RATE_LINES, PERIOD);
  assert.equal(amount, 10 * 80 + 5 * 95 + 2 * 70);
  assert.deepEqual(
    lineItems.map((l) => [l.description, l.unitPrice, l.amount]),
    [
      ["Project Alpha — 10h", "80.00", "800.00"],
      ["Project Beta — 5h", "95.00", "475.00"],
      ["Standard Rate — 2h", "70.00", "140.00"],
    ],
  );
});

test("multiple rates with no contract billing rate: unassigned time uses the default project's client rate", () => {
  const contract = { rateType: "hourly", rateStructure: "multiple", isForClient: true, customerBillingRate: null, currency: "AUD" };
  assert.equal(computeCustomerBilling(contract, [{ hoursWorked: "2" }], RATE_LINES, PERIOD).amount, 2 * 80);
});

// ─── SDP fees (billing lines) ────────────────────────────────────────────────

const FEE_PERCENT = { description: "SDP service fee", lineType: "percentage_of_pay", rate: "5", paidBy: "business" };
const FEE_FIXED = { description: "Admin fee", lineType: "fixed_amount", amount: "100", paidBy: "business" };
const FEE_HOST = { description: "Platform fee", lineType: "fixed_percentage", rate: "2", paidBy: "host_client" };
const FEE_OLD = { description: "Legacy fee", lineType: "fixed_amount", amount: "25", paidBy: null };

test("a percentage fee is a share of the base; any other fee is its fixed amount", () => {
  assert.equal(computeBillingLineAmount(FEE_PERCENT, 2000), 100);
  assert.equal(computeBillingLineAmount(FEE_HOST, 2000), 40);
  assert.equal(computeBillingLineAmount(FEE_FIXED, 2000), 100);
  assert.equal(computeBillingLineAmount({ description: "Flat", lineType: "fixed_amount", rate: "75" }, 2000), 75);
});

test("percentage fees: of the worker cost on internal work, of the client billing on host client work", () => {
  const amounts = { customerAmount: 1880, workerCost: 1175, fixedPriceAlreadyCharged: false };
  assert.equal(computePercentageBase({ isForClient: false }, amounts), 1175);
  assert.equal(computePercentageBase({ isForClient: true }, amounts), 1880);
  // Salary at a host client: no worker cost, the fee is still taken of what is billed.
  assert.equal(computePercentageBase({ isForClient: true }, { ...amounts, workerCost: 0 }), 1880);
  // A host client contract with nothing billed falls back to the worker cost rather than a zero fee.
  assert.equal(computePercentageBase({ isForClient: true }, { ...amounts, customerAmount: 0 }), 1175);
});

test("fees are split by who pays; a line with no payer is the business's", () => {
  const { business, hostClient } = partitionBillingLines([FEE_PERCENT, FEE_FIXED, FEE_HOST, FEE_OLD]);
  assert.deepEqual(business.map((l) => l.description), ["SDP service fee", "Admin fee", "Legacy fee"]);
  assert.deepEqual(hostClient.map((l) => l.description), ["Platform fee"]);
});

test("fees the host client pays are added to the client invoice", () => {
  const clientLineItems = [{ description: "23.5h @ AUD 80/hr", quantity: "23.5", unitPrice: "80.00", amount: "1880.00", sortOrder: 0 }];
  const withFee = appendHostClientBillingLines({ percentageBase: 1880, customerBillingAmount: 1880, clientLineItems, hostClientBillingLines: [FEE_HOST] });
  assert.equal(withFee.amount, 1880 + 37.6);
  assert.deepEqual(withFee.lineItems[1], { description: "Platform fee", quantity: "1", unitPrice: "37.60", amount: "37.60", sortOrder: 1 });

  const without = appendHostClientBillingLines({ percentageBase: 1880, customerBillingAmount: 1880, clientLineItems, hostClientBillingLines: [] });
  assert.deepEqual(without, { amount: 1880, lineItems: clientLineItems });
});

// ─── The SDP → Business invoice in each commercial scenario ──────────────────

const WORKER_LINES = [{ description: "23.5h @ AUD 50/hr", quantity: "23.5", unitPrice: "50.00", amount: "1175.00", sortOrder: 0 }];
const sdpInvoice = (over: { billingMode: string; rateType?: string; ownEntity?: boolean; fees?: any[]; workerCost?: number }) =>
  computeSdpServicesContent({
    billingMode: over.billingMode,
    rateType: over.rateType ?? "hourly",
    workerCost: over.workerCost ?? 1175,
    workerCostLineItems: over.workerCost === 0 ? [] : WORKER_LINES,
    businessBillingLines: over.fees ?? [FEE_PERCENT, FEE_FIXED],
    percentageBase: 1880,
    ownEntity: over.ownEntity,
  });
const FEES_ONLY = 1880 * 0.05 + 100;

test("Auto Invoice, SDP employs, hourly or daily: worker cost plus SDP fees", () => {
  for (const rateType of ["hourly", "daily"]) {
    const { total, lineItems } = sdpInvoice({ billingMode: "auto_invoice", rateType });
    assert.equal(total, 1175 + FEES_ONLY, rateType);
    assert.deepEqual(lineItems.map((l) => [l.description, l.amount, l.sortOrder]), [
      ["23.5h @ AUD 50/hr", "1175.00", 0],
      ["SDP service fee", "94.00", 1],
      ["Admin fee", "100.00", 2],
    ]);
  }
});

test("Auto Invoice, salary: SDP fees only", () => {
  const { total, lineItems } = sdpInvoice({ billingMode: "auto_invoice", rateType: "annual", workerCost: 0 });
  assert.equal(total, FEES_ONLY);
  assert.deepEqual(lineItems.map((l) => l.description), ["SDP service fee", "Admin fee"]);
});

test("Auto Invoice, the business's own entity employs: SDP fees only, never the worker cost", () => {
  const { total, lineItems } = sdpInvoice({ billingMode: "auto_invoice", ownEntity: true });
  assert.equal(total, FEES_ONLY);
  assert.deepEqual(lineItems.map((l) => l.description), ["SDP service fee", "Admin fee"]);
});

for (const billingMode of ["invoice_separately", "invoice_through_platform", "direct"]) {
  for (const ownEntity of [false, true]) {
    test(`${billingMode}, ${ownEntity ? "own entity" : "SDP employs"}: SDP fees only`, () => {
      const { total, lineItems } = sdpInvoice({ billingMode, ownEntity });
      assert.equal(total, FEES_ONLY);
      assert.deepEqual(lineItems.map((l) => [l.description, l.amount, l.sortOrder]), [
        ["SDP service fee", "94.00", 0],
        ["Admin fee", "100.00", 1],
      ]);
    });
  }
}

test("no SDP fees on the contract: nothing to invoice the business, except the worker cost on Auto Invoice", () => {
  for (const billingMode of ["invoice_separately", "invoice_through_platform", "direct"]) {
    assert.deepEqual(sdpInvoice({ billingMode, fees: [] }), { total: 0, lineItems: [] }, billingMode);
  }
  assert.equal(sdpInvoice({ billingMode: "auto_invoice", fees: [] }).total, 1175);
  assert.deepEqual(sdpInvoice({ billingMode: "auto_invoice", fees: [], ownEntity: true }), { total: 0, lineItems: [] });
});

// ─── Tier discounts on host client billing ───────────────────────────────────

const TIERS = [
  { monthsAfterStart: 6, discountPercent: "2.5" },
  { monthsAfterStart: 12, discountPercent: "5" },
];
const tier = (periodStart: string, baseAmount = 1880) =>
  computeTierDiscount({ tiers: TIERS, contractStartDate: "2026-01-01T00:00:00.000Z", periodStart: `${periodStart}T00:00:00.000Z`, baseAmount });

// Period starts are kept a few days clear of the tier dates: the tier date is
// worked out with the server's local calendar, so the exact day depends on its time zone.
test("no tier discount before the first tier's months have passed", () => {
  assert.equal(tier("2026-03-01"), null);
  assert.equal(tier("2026-06-25"), null);
});

test("the highest tier already reached applies to the client billing amount", () => {
  assert.deepEqual(tier("2026-07-06"), { monthsAfterStart: 6, percent: 2.5, amount: 47 });
  assert.deepEqual(tier("2026-12-25"), { monthsAfterStart: 6, percent: 2.5, amount: 47 });
  assert.deepEqual(tier("2027-01-06"), { monthsAfterStart: 12, percent: 5, amount: 94 });
});

test("no tiers, or nothing billed: no discount", () => {
  assert.equal(computeTierDiscount({ tiers: [], contractStartDate: "2026-01-01", periodStart: "2027-01-06", baseAmount: 1880 }), null);
  assert.equal(tier("2027-01-06", 0), null);
});
