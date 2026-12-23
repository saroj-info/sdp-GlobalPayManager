/**
 * Contract creation: the shared rules behind each choice the wizard asks
 * (engagement, work location, customer invoicing, employer, signing, pay) and
 * the payload schema of POST /api/contracts. No database.
 * Run: npm test
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  CONTRACTOR_ENGAGEMENT_TYPE_VALUES,
  EMPLOYEE_ENGAGEMENT_TYPE_VALUES,
  getEngagementTypeLabel,
  getEngagementTypes,
} from "../shared/engagementTypes";
import { getContractStatusLabel, getSigningVocabulary, getTrackingUnit, isAcknowledgmentMode } from "../shared/contractHelpers";
import {
  billingTermsAcceptanceSchema,
  billingTermsChangeNeedsAcceptance,
  billingTermsIsPending,
  requiresBillingTerms,
} from "../shared/billingTerms";
import { isBillingModeAllowedFor, normaliseEmployerType } from "../shared/employerEntity";
import { getMissingBusinessDetails, requiresBusinessProfile } from "../shared/businessProfile";
import { checkBusinessProfileForContract } from "../server/modules/businessProfile";
import { employmentTypeEnum, insertContractSchema } from "../shared/schema";
import {
  categoryForEngagementType,
  contractorComplianceForCategory,
  deriveContractFields,
  resolveQuoteBillingMode,
} from "../shared/quotes";

const values = (countryId: string | null, workerType: string | null) =>
  getEngagementTypes(countryId, workerType).map((t) => t.value);

// ─── Choice 1: engagement ────────────────────────────────────────────────────

const EMPLOYEE_EXTRAS: Record<string, string[]> = {
  au: ["casual"],
  nz: ["casual"],
  ph: ["casual"],
  uk: ["zero_hours"],
  gb: ["zero_hours"],
  us: ["at_will"],
  ca: ["on_call", "seasonal"],
  hk: ["part_time"],
  sg: ["part_time"],
  jp: ["part_time"],
  de: [],
};

for (const [country, extras] of Object.entries(EMPLOYEE_EXTRAS)) {
  test(`employee in ${country}: Permanent, Fixed Term${extras.length ? " and " + extras.join(", ") : " only"}`, () => {
    assert.deepEqual(values(country, "employee"), ["permanent", "fixed_term", ...extras]);
  });
}

test("the country id is read in any letter case", () => {
  assert.deepEqual(values("AU", "employee"), values("au", "employee"));
});

test("a contractor gets Contractor, plus Gig Worker in the US only", () => {
  assert.deepEqual(values("au", "contractor"), ["contractor"]);
  assert.deepEqual(values("uk", "contractor"), ["contractor"]);
  assert.deepEqual(values("us", "contractor"), ["contractor", "gig_worker"]);
});

test("a third-party worker has one engagement type in every country", () => {
  for (const country of ["au", "us", "jp", null]) {
    assert.deepEqual(values(country, "third_party_worker"), ["third_party_worker"]);
  }
});

test("with no worker picked every category is offered, so the list is never empty", () => {
  assert.deepEqual(values("au", null), ["contractor", "permanent", "fixed_term", "casual"]);
  assert.deepEqual(values("us", null), ["contractor", "permanent", "fixed_term", "at_will", "gig_worker"]);
  assert.deepEqual(values(null, null), ["contractor", "permanent", "fixed_term"]);
});

test("every engagement type the wizard offers is a value the database accepts", () => {
  const accepted = employmentTypeEnum.enumValues as readonly string[];
  for (const country of [...Object.keys(EMPLOYEE_EXTRAS), null]) {
    for (const workerType of ["employee", "contractor", "third_party_worker", null]) {
      for (const value of values(country, workerType)) {
        assert.ok(accepted.includes(value), `${value} (${country}, ${workerType})`);
      }
    }
  }
});

test("employee and contractor types never overlap", () => {
  const employee = EMPLOYEE_ENGAGEMENT_TYPE_VALUES as readonly string[];
  for (const country of Object.keys(EMPLOYEE_EXTRAS)) {
    for (const value of values(country, "employee")) assert.ok(employee.includes(value), value);
    for (const value of values(country, "contractor")) {
      assert.ok((CONTRACTOR_ENGAGEMENT_TYPE_VALUES as readonly string[]).includes(value), value);
      assert.ok(!employee.includes(value), value);
    }
  }
});

test("engagement type labels", () => {
  assert.equal(getEngagementTypeLabel("casual"), "Casual Employee");
  assert.equal(getEngagementTypeLabel("third_party_worker"), "3rd Party Business Worker");
  assert.equal(getEngagementTypeLabel("something_new"), "something_new");
  assert.equal(getEngagementTypeLabel(null), "");
});

test("the three engagement categories: Employment, Standard Contractor, Contractor of Record", () => {
  assert.equal(categoryForEngagementType("permanent", null), "employment");
  assert.equal(categoryForEngagementType("casual", true), "employment");
  assert.equal(categoryForEngagementType("contractor", false), "contractor_standard");
  assert.equal(categoryForEngagementType("gig_worker", undefined), "contractor_standard");
  assert.equal(categoryForEngagementType("contractor", true), "contractor_of_record");

  assert.equal(contractorComplianceForCategory("employment"), null);
  assert.equal(contractorComplianceForCategory("contractor_standard"), false);
  assert.equal(contractorComplianceForCategory("contractor_of_record"), true);
});

// ─── Choices 2, 3 and 7: work location, client billing, pay basis ────────────

test("hourly and daily contracts track their own unit, for internal and host client work", () => {
  assert.equal(getTrackingUnit({ rateType: "hourly" }), "hourly");
  assert.equal(getTrackingUnit({ rateType: "daily" }), "daily");
  // A host client billed in another unit does not change what the worker logs.
  assert.equal(getTrackingUnit({ rateType: "hourly", isForClient: true, customerBillingRateType: "daily" }), "hourly");
  assert.equal(getTrackingUnit({ rateType: "daily", isForClient: true, customerBillingRateType: "hourly" }), "daily");
});

test("a salary contract tracks the host client's billing unit, and stays annual for internal work", () => {
  assert.equal(getTrackingUnit({ rateType: "annual", isForClient: false }), "annual");
  assert.equal(getTrackingUnit({ rateType: "annual", isForClient: true }), "annual");
  assert.equal(getTrackingUnit({ rateType: "annual", isForClient: true, customerBillingRateType: "hourly" }), "hourly");
  assert.equal(getTrackingUnit({ rateType: "annual", isForClient: true, customerBillingRateType: "daily" }), "daily");
  // The billing unit is ignored once the work is internal (a stale value from an earlier choice).
  assert.equal(getTrackingUnit({ rateType: "annual", isForClient: false, customerBillingRateType: "hourly" }), "annual");
});

test("a missing contract or an unknown pay basis falls back to hours", () => {
  assert.equal(getTrackingUnit(null), "hourly");
  assert.equal(getTrackingUnit({}), "hourly");
  assert.equal(getTrackingUnit({ rateType: "weekly" }), "hourly");
});

// ─── Choice 4: customer invoicing and SDP billing terms ──────────────────────

test("SDP billing terms: only Billing Agent and Auto Invoice on host client work", () => {
  assert.equal(requiresBillingTerms("invoice_through_platform", true), true);
  assert.equal(requiresBillingTerms("auto_invoice", true), true);
  assert.equal(requiresBillingTerms("invoice_separately", true), false);
  assert.equal(requiresBillingTerms("direct", true), false);
  assert.equal(requiresBillingTerms(null, true), false);
  assert.equal(requiresBillingTerms("", true), false);
});

test("internal work never needs the terms, even with a billing mode left from an earlier choice", () => {
  for (const mode of ["invoice_through_platform", "auto_invoice", "invoice_separately", "direct"]) {
    assert.equal(requiresBillingTerms(mode, false), false, mode);
    assert.equal(requiresBillingTerms(mode, null), false, mode);
    assert.equal(requiresBillingTerms(mode, undefined), false, mode);
  }
});

test("skipped terms stay pending until an acceptance is on file", () => {
  assert.equal(billingTermsIsPending("auto_invoice", true, null), true);
  assert.equal(billingTermsIsPending("invoice_through_platform", true, undefined), true);
  assert.equal(billingTermsIsPending("auto_invoice", true, { id: "a1" }), false);
  assert.equal(billingTermsIsPending("invoice_separately", true, null), false);
  assert.equal(billingTermsIsPending("auto_invoice", false, null), false);
});

test("an edit asks for the terms only when the contract moves into an SDP billing flow", () => {
  const change = (beforeMode: string, beforeIsForClient: boolean, afterMode: string, afterIsForClient: boolean) =>
    billingTermsChangeNeedsAcceptance({ beforeMode, beforeIsForClient, afterMode, afterIsForClient });
  assert.equal(change("invoice_separately", true, "invoice_through_platform", true), true);
  assert.equal(change("invoice_separately", true, "auto_invoice", true), true);
  assert.equal(change("auto_invoice", false, "auto_invoice", true), true); // internal → host client
  assert.equal(change("invoice_through_platform", true, "auto_invoice", true), false); // already in a flow
  assert.equal(change("auto_invoice", true, "invoice_separately", true), false);
  assert.equal(change("invoice_separately", true, "invoice_separately", true), false);
});

test("a business user's acceptance in the app", () => {
  const ok = { method: "in_app", termsVersionId: "v1", accepted: true };
  assert.equal(billingTermsAcceptanceSchema.safeParse(ok).success, true);
  assert.equal(billingTermsAcceptanceSchema.safeParse({ ...ok, signedDocumentPath: "/objects/abc" }).success, true);
  assert.equal(billingTermsAcceptanceSchema.safeParse({ ...ok, signedDocumentPath: "" }).success, true);
  assert.equal(billingTermsAcceptanceSchema.safeParse({ ...ok, accepted: false }).success, false);
  assert.equal(billingTermsAcceptanceSchema.safeParse({ ...ok, termsVersionId: "" }).success, false);
  assert.equal(billingTermsAcceptanceSchema.safeParse({ ...ok, signedDocumentPath: "https://elsewhere/x.pdf" }).success, false);
});

test("an offline acceptance recorded by SDP needs a signer and a date that is not in the future", () => {
  const today = new Date().toISOString().slice(0, 10);
  const ok = { method: "sdp_offline", termsVersionId: "v1", confirmed: true, signerName: "Jane Doe", acceptedDate: today };
  assert.equal(billingTermsAcceptanceSchema.safeParse(ok).success, true);
  assert.equal(billingTermsAcceptanceSchema.safeParse({ ...ok, signerEmail: "jane@example.test" }).success, true);
  assert.equal(billingTermsAcceptanceSchema.safeParse({ ...ok, signerEmail: "" }).success, true);
  assert.equal(billingTermsAcceptanceSchema.safeParse({ ...ok, signerName: "  " }).success, false);
  assert.equal(billingTermsAcceptanceSchema.safeParse({ ...ok, signerEmail: "not-an-email" }).success, false);
  assert.equal(billingTermsAcceptanceSchema.safeParse({ ...ok, acceptedDate: "2999-01-01" }).success, false);
  assert.equal(billingTermsAcceptanceSchema.safeParse({ ...ok, acceptedDate: "01/12/2026" }).success, false);
  assert.equal(billingTermsAcceptanceSchema.safeParse({ ...ok, confirmed: false }).success, false);
  assert.equal(billingTermsAcceptanceSchema.safeParse({ ...ok, method: "by_phone" }).success, false);
});

// ─── Choice 5: employing entity ──────────────────────────────────────────────

test("SDP is the employer unless the business's own entity is named", () => {
  assert.equal(normaliseEmployerType("business_entity"), "business_entity");
  for (const v of [undefined, null, "", "sdp", "SDP", "other", 1]) assert.equal(normaliseEmployerType(v), "sdp");
});

test("an own-entity contract can use every billing option except SDP as Billing Agent", () => {
  assert.equal(isBillingModeAllowedFor("business_entity", "invoice_through_platform"), false);
  for (const mode of ["invoice_separately", "auto_invoice", "direct", null, undefined, ""]) {
    assert.equal(isBillingModeAllowedFor("business_entity", mode), true, String(mode));
  }
  for (const mode of ["invoice_through_platform", "invoice_separately", "auto_invoice", "direct", null]) {
    assert.equal(isBillingModeAllowedFor("sdp", mode), true, String(mode));
  }
});

// ─── Choice 6: signing ───────────────────────────────────────────────────────

test("sign on the platform is the default; only 'acknowledgment' switches the words", () => {
  for (const mode of [undefined, null, "", "electronic", "paper"]) {
    const v = getSigningVocabulary(mode);
    assert.equal(v.mode, "electronic");
    assert.equal(v.isAcknowledgment, false);
    assert.equal(v.sendAction, "Send for Signing");
    assert.equal(v.workerAction, "Sign Contract");
    assert.equal(v.publicRoute, "/sign");
    assert.equal(isAcknowledgmentMode(mode), false);
  }
  const ack = getSigningVocabulary("acknowledgment");
  assert.equal(ack.mode, "acknowledgment");
  assert.equal(ack.isAcknowledgment, true);
  assert.equal(ack.sendAction, "Send for Acknowledgment");
  assert.equal(ack.workerAction, "Acknowledge Contract");
  assert.equal(ack.awaitingLabel, "Awaiting Acknowledgment");
  assert.equal(ack.lockedLabel, "Acknowledged & Locked");
  assert.equal(ack.publicRoute, "/acknowledge");
  assert.equal(isAcknowledgmentMode("acknowledgment"), true);
});

test("status labels follow the signing mode", () => {
  assert.equal(getContractStatusLabel("pending"), "Pending Signature");
  assert.equal(getContractStatusLabel("signed"), "Signed");
  assert.equal(getContractStatusLabel("pending", "acknowledgment"), "Pending Acknowledgment");
  assert.equal(getContractStatusLabel("signed", "acknowledgment"), "Acknowledged");
  assert.equal(getContractStatusLabel("expired", "acknowledgment"), "Acknowledgment Expired");
  // A new contract is ready to issue in both modes.
  assert.equal(getContractStatusLabel("ready_to_issue"), "Ready to Issue");
  assert.equal(getContractStatusLabel("ready_to_issue", "acknowledgment"), "Ready to Issue");
});

// ─── Who the contract is for: the business profile block ─────────────────────

const COMPLETE = { name: "Acme", isRegistered: true, isSdpOwned: false, address: "1 High St", registrationCountryId: "au", registrationNumber: "12 345 678 901" };

test("only a customer business needs a profile: not a host client, not the SDP-owned row", () => {
  assert.equal(requiresBusinessProfile(COMPLETE), true);
  assert.equal(requiresBusinessProfile({ ...COMPLETE, isRegistered: undefined }), true);
  assert.equal(requiresBusinessProfile({ ...COMPLETE, isRegistered: false }), false);
  assert.equal(requiresBusinessProfile({ ...COMPLETE, isSdpOwned: true }), false);
  assert.equal(requiresBusinessProfile(null), false);
});

test("address, country and registration number are required; the tax number is not", () => {
  assert.deepEqual(getMissingBusinessDetails(COMPLETE), []);
  assert.deepEqual(getMissingBusinessDetails({ ...COMPLETE, taxNumber: null }), []);
  assert.deepEqual(getMissingBusinessDetails({ isRegistered: true }), ["address", "country", "registrationNumber"]);
  assert.deepEqual(getMissingBusinessDetails({ ...COMPLETE, address: "   " }), ["address"]);
  assert.deepEqual(getMissingBusinessDetails({ ...COMPLETE, registrationNumber: "" }), ["registrationNumber"]);
  assert.deepEqual(getMissingBusinessDetails({ isRegistered: false }), []);
  assert.deepEqual(getMissingBusinessDetails({ isSdpOwned: true }), []);
});

test("a complete business may have contracts created by anyone", () => {
  assert.equal(checkBusinessProfileForContract(COMPLETE, "business_user"), null);
  assert.equal(checkBusinessProfileForContract(COMPLETE, "sdp_internal"), null);
});

test("an incomplete profile blocks the business user's own contract (409)", () => {
  const block = checkBusinessProfileForContract({ ...COMPLETE, registrationNumber: null }, "business_user");
  assert.equal(block?.status, 409);
  assert.equal(block?.body.code, "BUSINESS_PROFILE_INCOMPLETE");
  assert.deepEqual(block?.body.missing, ["registrationNumber"]);
  assert.equal(block?.body.message, "Complete your business profile before creating a contract. Missing: ABN.");
});

test("it blocks SDP on behalf too, and the message names the business and where to fix it", () => {
  const block = checkBusinessProfileForContract({ name: "Acme", isRegistered: true }, "sdp_internal");
  assert.equal(block?.status, 409);
  assert.equal(block?.body.code, "BUSINESS_PROFILE_INCOMPLETE");
  assert.deepEqual(block?.body.missing, ["address", "country", "registrationNumber"]);
  assert.match(block!.body.message, /^Acme has not completed its business profile \(missing: address, country and business registration number\)/);
  assert.match(block!.body.message, /Businesses page/);
});

test("a host client and the SDP employer row are never blocked", () => {
  assert.equal(checkBusinessProfileForContract({ name: "Host", isRegistered: false }, "business_user"), null);
  assert.equal(checkBusinessProfileForContract({ name: "SDP", isRegistered: true, isSdpOwned: true }, "sdp_internal"), null);
});

// ─── The payload of POST /api/contracts (insertContractSchema) ───────────────

const BASE = {
  businessId: "b1",
  workerId: "w1",
  countryId: "au",
  employmentType: "permanent",
  rateType: "hourly",
  rate: "50",
  currency: "AUD",
  startDate: "2027-01-04",
};

const HOST_CLIENT = {
  isForClient: true,
  customerBusinessId: "hc1",
  clientName: "Host Pty Ltd",
  clientContactEmail: "ap@host.example.test",
  customerCurrency: "AUD",
  invoicingFrequency: "monthly",
  paymentTerms: "30",
};
const RATE_BASED = { clientBillingType: "rate_based", customerBillingRate: "80", customerBillingRateType: "hourly" };
const FIXED_PRICE = { clientBillingType: "fixed_price", fixedBillingAmount: "9000", fixedBillingFrequency: "monthly" };
const OWN_ENTITY = { employerType: "business_entity", businessEntityId: "e1" };

/** The seven commercial setups: work location × customer invoicing × employer. */
const COMMERCIAL_SCENARIOS: Array<[string, Record<string, unknown>]> = [
  ["internal work, SDP employs", { isForClient: false, billingMode: "direct", employerType: "sdp" }],
  ["internal work, the business's own entity employs", { isForClient: false, billingMode: "direct", ...OWN_ENTITY }],
  ["host client, Invoice Separately, SDP employs", { ...HOST_CLIENT, ...RATE_BASED, billingMode: "invoice_separately", employerType: "sdp" }],
  ["host client, Invoice Separately, own entity", { ...HOST_CLIENT, ...RATE_BASED, billingMode: "invoice_separately", ...OWN_ENTITY }],
  ["host client, SDP as Billing Agent, SDP employs", { ...HOST_CLIENT, ...RATE_BASED, billingMode: "invoice_through_platform", invoiceCustomer: true, employerType: "sdp" }],
  ["host client, Auto Invoice, SDP employs", { ...HOST_CLIENT, ...RATE_BASED, billingMode: "auto_invoice", employerType: "sdp" }],
  ["host client, Auto Invoice, own entity", { ...HOST_CLIENT, ...RATE_BASED, billingMode: "auto_invoice", ...OWN_ENTITY }],
];

for (const [name, fields] of COMMERCIAL_SCENARIOS) {
  test(`payload accepted: ${name}`, () => {
    const parsed = insertContractSchema.safeParse({ ...BASE, ...fields });
    assert.equal(parsed.success, true, parsed.success ? "" : JSON.stringify(parsed.error.issues));
    if (!parsed.success) return;
    assert.equal(parsed.data.billingMode, fields.billingMode);
    assert.equal(parsed.data.employerType, fields.employerType);
    assert.equal(parsed.data.isForClient, fields.isForClient);
  });
}

test("payload accepted: host client on a fixed price, in every billing mode", () => {
  for (const billingMode of ["invoice_separately", "invoice_through_platform", "auto_invoice"]) {
    const parsed = insertContractSchema.safeParse({ ...BASE, ...HOST_CLIENT, ...FIXED_PRICE, billingMode });
    assert.equal(parsed.success, true, billingMode);
    if (parsed.success) {
      assert.equal(parsed.data.clientBillingType, "fixed_price");
      assert.equal(parsed.data.fixedBillingAmount, "9000");
    }
  }
});

test("payload accepted: every engagement type, with the contractor compliance choice", () => {
  for (const employmentType of employmentTypeEnum.enumValues) {
    assert.equal(insertContractSchema.safeParse({ ...BASE, employmentType }).success, true, employmentType);
  }
  for (const contractorCompliance of [true, false]) {
    const parsed = insertContractSchema.safeParse({ ...BASE, employmentType: "contractor", contractorCompliance });
    assert.equal(parsed.success && parsed.data.contractorCompliance, contractorCompliance);
  }
  assert.equal(insertContractSchema.safeParse({ ...BASE, employmentType: "intern" }).success, false);
});

test("payload accepted: hourly, daily and salary, single or multiple rates", () => {
  for (const rateType of ["hourly", "daily", "annual"]) {
    assert.equal(insertContractSchema.safeParse({ ...BASE, rateType }).success, true, rateType);
  }
  const multiple = insertContractSchema.safeParse({ ...BASE, rateStructure: "multiple" });
  assert.equal(multiple.success && multiple.data.rateStructure, "multiple");
  const salary = insertContractSchema.safeParse({ ...BASE, rateType: "annual", rate: 120000, totalPackageValue: 120000 });
  assert.equal(salary.success && salary.data.rate, "120000");
  assert.equal(salary.success && salary.data.totalPackageValue, 120000);
  assert.equal(insertContractSchema.safeParse({ ...BASE, rateType: "weekly" }).success, false);
});

test("payload accepted: both signing modes; a missing mode stays missing so an edit keeps the stored one", () => {
  const electronic = insertContractSchema.safeParse({ ...BASE, signingMode: "electronic", templateId: "t1" });
  assert.equal(electronic.success && electronic.data.signingMode, "electronic");
  const acknowledgment = insertContractSchema.safeParse({ ...BASE, signingMode: "acknowledgment", templateId: null });
  assert.equal(acknowledgment.success && acknowledgment.data.signingMode, "acknowledgment");
  const missing = insertContractSchema.safeParse(BASE);
  assert.equal(missing.success && missing.data.signingMode, undefined);
  assert.equal(insertContractSchema.safeParse({ ...BASE, signingMode: "paper" }).success, false);
});

test("payload accepted: with and without timesheets", () => {
  const none = insertContractSchema.safeParse({ ...BASE, requiresTimesheet: false, timesheetFrequency: "", payFrequency: null });
  assert.equal(none.success && none.data.timesheetFrequency, null);
  assert.equal(none.success && none.data.payFrequency, null);

  for (const timesheetApproverRole of ["business", "sdp", "host_client"]) {
    const parsed = insertContractSchema.safeParse({
      ...BASE,
      requiresTimesheet: true,
      timesheetFrequency: "weekly",
      payFrequency: "monthly",
      timesheetApproverRole,
      paymentScheduleType: "days_after",
      paymentDaysAfterPeriod: "7",
    });
    assert.equal(parsed.success, true, timesheetApproverRole);
    if (parsed.success) {
      assert.equal(parsed.data.payFrequency, "monthly");
      assert.equal(parsed.data.paymentDaysAfterPeriod, 7);
    }
  }
  // "Not set" in the wizard is sent as '' and saved as null; an unknown frequency is refused.
  const notSet = insertContractSchema.safeParse({ ...BASE, requiresTimesheet: true, timesheetFrequency: "weekly", payFrequency: "" });
  assert.equal(notSet.success && notSet.data.payFrequency, null);
  assert.equal(insertContractSchema.safeParse({ ...BASE, payFrequency: "daily" }).success, false);
});

test("the worker, the country, the engagement, the rate and the start date are required", () => {
  for (const key of ["workerId", "countryId", "employmentType", "rateType", "rate", "currency", "startDate"]) {
    const { [key]: _removed, ...rest } = BASE as Record<string, unknown>;
    assert.equal(insertContractSchema.safeParse(rest).success, false, key);
  }
  assert.equal(insertContractSchema.safeParse({ ...BASE, rate: "" }).success, false);
  assert.equal(insertContractSchema.safeParse({ ...BASE, rate: "abc" }).success, false);
});

test("form values are coerced: numbers to strings, dates to Date, empty strings to null", () => {
  const parsed = insertContractSchema.safeParse({
    ...BASE,
    rate: 50,
    endDate: "",
    customerBusinessId: "",
    roleTitleId: "",
    customRoleTitle: "Analyst",
    totalPackageValue: "",
    fixedBillingAmount: "",
    customerBillingRate: "",
    clientBillingType: "",
    thirdPartyBusinessId: "",
    businessEntityId: "",
    paymentDay: "",
    auAwardCode: " ma000004 ",
  });
  assert.equal(parsed.success, true);
  if (!parsed.success) return;
  const d = parsed.data;
  assert.equal(d.rate, "50");
  assert.ok(d.startDate instanceof Date);
  assert.equal(d.startDate.toISOString(), "2027-01-04T00:00:00.000Z");
  for (const key of [
    "endDate", "customerBusinessId", "roleTitleId", "totalPackageValue", "fixedBillingAmount",
    "customerBillingRate", "clientBillingType", "thirdPartyBusinessId", "businessEntityId", "paymentDay",
  ] as const) {
    assert.equal(d[key], null, key);
  }
  assert.equal(d.customRoleTitle, "Analyst");
  assert.equal(d.auAwardCode, "MA000004");
});

test("an end date is kept as a date", () => {
  const parsed = insertContractSchema.safeParse({ ...BASE, employmentType: "fixed_term", endDate: "2027-12-31" });
  assert.equal(parsed.success && (parsed.data.endDate as Date).toISOString(), "2027-12-31T00:00:00.000Z");
});

test("an unknown billing mode or employer is refused", () => {
  assert.equal(insertContractSchema.safeParse({ ...BASE, billingMode: "bill_later" }).success, false);
  assert.equal(insertContractSchema.safeParse({ ...BASE, employerType: "host_client" }).success, false);
  assert.equal(insertContractSchema.safeParse({ ...BASE, billingMode: null }).success, true);
});

// ─── Entry point: convert a quote to a contract ──────────────────────────────

const quote = (over: Record<string, unknown> = {}) =>
  ({
    countryId: "au",
    currency: "AUD",
    engagementCategory: "employment",
    employmentType: "permanent",
    isForClient: false,
    sdpIsBillingAgent: false,
    rateType: "hourly",
    rate: 60,
    hoursPerWeek: 38,
    daysPerWeek: 5,
    weeksPerYear: 52,
    jurisdiction: null,
    rateIncludesOnCosts: false,
    costLines: [],
    feeLines: [],
    ...over,
  }) as any;

test("a quote's billing choice becomes the contract's billing mode", () => {
  assert.equal(resolveQuoteBillingMode(false, false), "direct");
  assert.equal(resolveQuoteBillingMode(false, true), "direct"); // Billing Agent only exists for host client work
  assert.equal(resolveQuoteBillingMode(true, false), "invoice_separately");
  assert.equal(resolveQuoteBillingMode(true, true), "invoice_through_platform");
});

test("an employment quote for internal work prefills an employee contract", () => {
  assert.deepEqual(deriveContractFields(quote()), {
    workerType: "employee",
    employmentType: "permanent",
    contractorCompliance: null,
    isForClient: false,
    billingMode: "direct",
    rateType: "hourly",
    rate: 60,
    currency: "AUD",
    totalPackageValue: null,
    customerCurrency: "AUD",
    countryId: "au",
  });
});

test("a contractor quote carries Standard Contractor or Contractor of Record", () => {
  const standard = deriveContractFields(quote({ engagementCategory: "contractor_standard", employmentType: "contractor" }));
  assert.equal(standard.workerType, "contractor");
  assert.equal(standard.contractorCompliance, false);
  const ofRecord = deriveContractFields(quote({ engagementCategory: "contractor_of_record", employmentType: "contractor" }));
  assert.equal(ofRecord.workerType, "contractor");
  assert.equal(ofRecord.contractorCompliance, true);
});

test("a host client quote keeps its billing agent answer and the comparison currency for the client", () => {
  const separately = deriveContractFields(quote({ isForClient: true }), "USD");
  assert.equal(separately.isForClient, true);
  assert.equal(separately.billingMode, "invoice_separately");
  assert.equal(separately.customerCurrency, "USD");
  const agent = deriveContractFields(quote({ isForClient: true, sdpIsBillingAgent: true }), null);
  assert.equal(agent.billingMode, "invoice_through_platform");
  assert.equal(agent.customerCurrency, "AUD");
});

test("a salary quote fills the total package value with the rate", () => {
  const salary = deriveContractFields(quote({ rateType: "annual", rate: 120000 }));
  assert.equal(salary.rateType, "annual");
  assert.equal(salary.totalPackageValue, 120000);
  assert.equal(deriveContractFields(quote({ rateType: "daily", rate: 500 })).totalPackageValue, null);
});
