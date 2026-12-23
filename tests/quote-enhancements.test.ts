import test from "node:test";
import assert from "node:assert/strict";
import {
  computeQuote, normaliseCostLine, quoteInputSchema, saveQuoteSchema,
  buildDefaultCostLines, type QuoteInput, type QuoteCostLine,
} from "../shared/quotes";
import { computeCostBreakdown, saveCountryCostItemsSchema, type CountryCostItem } from "../shared/countryCosts";
import { evaluateCostDependencies, validateCostDependencies } from "../shared/costBasis";
import { quotePresentationDivisor, quoteMoneyInBasis } from "../client/src/features/quotes/lib/quotePresentation";
import { draftToPayload, draftProblem, emptyDraft, quoteRowToDraft } from "../client/src/features/quotes/lib/quote-draft";
import { buildQuotePdf } from "../client/src/features/quotes/lib/generateQuotePdf";

const cost = (id: string, value: number, basisCostIds: string[] = []): QuoteCostLine => ({
  id, name: id, calcType: "percent", value, basisCostIds, applies: true, sortOrder: 0, source: "custom",
});
const input = (extra: Partial<QuoteInput> = {}): QuoteInput => ({
  countryId: "au", currency: "AUD", engagementCategory: "employment", employmentType: "permanent",
  isForClient: false, sdpIsBillingAgent: false, rateType: "annual", rate: 100000,
  hoursPerWeek: 40, daysPerWeek: 5, weeksPerYear: 52, jurisdiction: null,
  rateIncludesOnCosts: false, costLines: [cost("super", 12), cost("tax", 5, ["super"])],
  feeLines: [], ...extra,
});
const fx = { comparisonCurrency: "USD", localPerComparison: 2, localPerUsd: 2 };

test("cost dependency order is independent of display order; no super on itself", () => {
  const result = computeQuote(input({ costLines: [cost("tax", 5, ["super"]), cost("super", 12)] }), fx);
  assert.equal(result.costLines[0].annual.local, 5600);
  assert.equal(result.costLines[0].effectiveBase, 112000);
  assert.equal(result.costLines[1].annual.local, 12000);
  assert.equal(result.totals.local.annual.employerCost, 117600);
  assert.equal(result.totals.comparison?.annual.employerCost, 58800);
});

test("explicit fee bases and legacy inclusive fee behavior", () => {
  const fees = ["gross_pay", "employer_cost", "selected_costs", "legacy"].map((basis, i) => ({
    id: `fee${i}`, description: basis, lineType: "percentage_of_pay" as const,
    rate: 5, amountUsd: null, paidBy: "business" as const, applies: true, sortOrder: i,
    calculationBasis: basis as "gross_pay" | "employer_cost" | "selected_costs" | "legacy", basisCostIds: ["super"],
  }));
  const result = computeQuote(input({ rate: 117600, rateIncludesOnCosts: true, feeLines: fees }), fx);
  assert.equal(result.annualPay.local, 100000);
  assert.deepEqual(result.feeLines.map(l => l.annual.local), [5000, 5880, 5600, 5880]);
  assert.equal(result.totals.local.annual.employerCost, 117600);
});

test("excluded dependency contributes zero, even to an inclusive budget", () => {
  const costs = [cost("super", 12), cost("tax", 5, ["super"])];
  costs[0].applies = false;
  const result = computeQuote(input({ costLines: costs, rate: 105000, rateIncludesOnCosts: true }), fx);
  assert.equal(result.annualPay.local, 100000);
  assert.equal(result.costLines[1].annual.local, 5000);
});

test("flat amounts, capped contribution, reverse calculation and insufficient budget", () => {
  const capped = { ...cost("super", 12), calcType: "percent_with_cap" as const, capAmount: 50000 };
  const fixed = { ...cost("insurance", 1200), calcType: "flat" as const };
  const costs = [capped, cost("tax", 5, ["super"]), fixed];
  const direct = computeQuote(input({ costLines: costs }), fx);
  assert.equal(direct.totals.local.annual.employerCost, 112500);
  const reverse = computeQuote(input({ costLines: costs, rate: 112500, rateIncludesOnCosts: true }), fx);
  assert.equal(reverse.annualPay.local, 100000);
  const shortfall = computeQuote(input({ costLines: costs, rate: 100, rateIncludesOnCosts: true }), fx);
  assert.equal(shortfall.inclusive?.shortfall, true);
});

test("cycles, self references, missing dependencies and duplicate IDs fail explicitly", () => {
  for (const costs of [
    [cost("a", 1, ["a"])],
    [cost("a", 1, ["b"]), cost("b", 1, ["a"])],
    [cost("a", 1, ["missing"])],
    [cost("a", 1), cost("a", 2)],
    [cost("a", 1, ["b", "b"]), cost("b", 2)],
  ]) {
    assert.ok(validateCostDependencies(costs));
    assert.throws(() => evaluateCostDependencies(costs, 100000));
    assert.equal(quoteInputSchema.safeParse(input({ costLines: costs })).success, false);
  }
});

test("hourly/daily/monthly/annual conversions keep annual economics unchanged", () => {
  const settings = { hoursPerWeek: 40, daysPerWeek: 5, weeksPerYear: 52 };
  const money = { local: 130000, comparison: 65000 };
  for (const [basis, expected] of [["hourly", 62.5], ["daily", 500], ["monthly", 130000 / 12], ["annual", 130000]] as const) {
    const divisor = quotePresentationDivisor(basis, settings);
    assert.equal(quoteMoneyInBasis(money, divisor)?.local, expected);
    assert.equal(computeQuote(input({ presentationBasis: basis }), fx).totals.local.annual.employerCost, 117600);
  }
  assert.equal(quotePresentationDivisor("hourly", { ...settings, hoursPerWeek: 0 }), null);
  assert.equal(quoteMoneyInBasis(money, 0), null);
});

test("legacy quotes retain pay-only costs and legacy percentage fee basis", () => {
  const old = input({ costLines: [cost("super", 12), cost("tax", 5)] });
  assert.equal(computeQuote(old, fx).totals.local.annual.employerCost, 117000);
  const raw = { ...cost("tax", 5, ["super"]) };
  assert.deepEqual(normaliseCostLine(raw, 0).basisCostIds, ["super"]);
  assert.deepEqual(normaliseCostLine({ ...raw, basisCostIds: undefined }, 0).basisCostIds, []);
});

test("country settings use stable keys and same dependency calculation as quotes", () => {
  const items: CountryCostItem[] = input().costLines.map((l, i) => ({
    id: `db${i}`, itemKey: l.id, countryId: "au", stateProvince: null, name: l.name, description: "",
    calcType: "percent", value: l.value, capAmount: null, appliesTo: ["employment"],
    isActive: true, sortOrder: i, basisCostKeys: l.basisCostIds,
  }));
  assert.equal(saveCountryCostItemsSchema.safeParse({ items }).success, true);
  assert.equal(computeCostBreakdown(items, 100000).totalEmployerCost, 117600);
  const lines = buildDefaultCostLines({ items, category: "employment", jurisdiction: null });
  assert.deepEqual(lines[1].basisCostIds, ["country:db0"]);
  assert.equal(computeQuote(input({ costLines: lines }), fx).totals.local.annual.employerCost, 117600);
});

test("draft save/reopen preserves presentation and dependency snapshots", () => {
  const draft = emptyDraft({ countryId: "au", currency: "AUD" });
  Object.assign(draft, { title: "Regression test quote", rate: "100000", comparisonCurrency: "", costLines: input().costLines, presentationBasis: "daily" });
  const payload = draftToPayload(draft);
  const parsed = saveQuoteSchema.safeParse(payload);
  assert.equal(parsed.success, true);
  assert.equal(parsed.data?.presentationBasis, "daily");
  const reopened = quoteRowToDraft({
    ...payload, currency: "AUD", id: "test", quoteNumber: "Q-TEST", totals: computeQuote(input(), fx).totals,
  } as any);
  assert.equal(reopened.presentationBasis, "daily");
  assert.deepEqual(reopened.costLines[1].basisCostIds, ["super"]);
});

test("blank conversion assumptions cannot silently save as default hours", () => {
  const draft = emptyDraft({ countryId: "au", currency: "AUD" });
  Object.assign(draft, { title: "Validation", rate: "100000", presentationBasis: "hourly", hoursPerWeek: "", comparisonCurrency: "" });
  assert.equal(draftProblem(draft), "Enter hours per week.");
  assert.equal(saveQuoteSchema.safeParse(draftToPayload(draft)).success, false);
});

test("PDF follows each selected basis and includes dependency explanation appendix", () => {
  const draft = emptyDraft({ countryId: "au", currency: "AUD" });
  Object.assign(draft, { title: "Presentation regression", rate: "100000", hoursPerWeek: "40", comparisonCurrency: "", costLines: input().costLines });
  for (const basis of ["hourly", "daily", "monthly", "annual"] as const) {
    draft.presentationBasis = basis;
    const { doc } = buildQuotePdf({ draft, result: computeQuote(input(), fx), countryName: "Australia" });
    const content = doc.output();
    assert.ok(content.startsWith("%PDF-"));
    assert.ok(content.includes("super"));
    assert.ok(content.includes("Effective annual base"));
    assert.ok(content.includes("Selected cost items"));
    assert.ok(doc.getNumberOfPages() >= 1);
  }
});
