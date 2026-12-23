/**
 * Contract renewal (POST /api/contracts/:id/renew): a new contract cloned from an
 * old one. Who may renew, what is copied, what is reset, and each contract kind
 * (single / multiple rates, salary, host client rate-based / fixed price, signed
 * outside the platform, own entity). The service with fake dependencies, no database.
 * Run: npm test
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createContractLifecycleService } from "../server/modules/contractLifecycle";
import { checkBusinessProfileForContract } from "../server/modules/businessProfile";
import {
  canUseContractActions,
  getDefaultRenewalDates,
  getDefaultRenewalName,
  renewContractSchema,
} from "../shared/contractLifecycle";

const SDP_ADMIN = { id: "sdp-1", userType: "sdp_internal", sdpRole: "sdp_admin" };
const SDP_SUPER = { id: "sdp-0", userType: "sdp_internal", sdpRole: "sdp_super_admin" };
const AGENT_WITH_ACCESS = { id: "sdp-2", userType: "sdp_internal", sdpRole: "sdp_agent", accessibleBusinessIds: ["b1"] };
const AGENT_WITHOUT_ACCESS = { id: "sdp-3", userType: "sdp_internal", sdpRole: "sdp_agent", accessibleBusinessIds: ["b9"] };
const OWNER = { id: "owner-1", userType: "business_user" };
const OTHER_BUSINESS_USER = { id: "other-1", userType: "business_user" };
const WORKER_USER = { id: "worker-user", userType: "worker" };

const BUSINESS = { id: "b1", name: "Acme", isRegistered: true, isSdpOwned: false, address: "1 High St", registrationCountryId: "au", registrationNumber: "12 345 678 901" };
const HOST_CLIENT = { id: "hc1", name: "Host Pty Ltd", isRegistered: false };

const SOURCE = {
  id: "c1",
  businessId: "b1",
  workerId: "w1",
  countryId: "au",
  contractName: "Analyst",
  employmentType: "fixed_term",
  rateType: "hourly",
  rateStructure: "single",
  rate: "50.00",
  currency: "AUD",
  totalPackageValue: null,
  startDate: new Date("2026-01-01T00:00:00.000Z"),
  endDate: new Date("2026-12-31T00:00:00.000Z"),
  isForClient: false,
  billingMode: "direct",
  clientBillingType: null,
  customerBusinessId: null,
  customerBillingRate: null,
  fixedBillingAmount: null,
  requiresTimesheet: true,
  timesheetFrequency: "weekly",
  payFrequency: "monthly",
  signingMode: "electronic",
  templateId: "t1",
  employerType: "sdp",
  businessEntityId: null,
  // Everything below belongs to the old term and must not reach the renewal.
  status: "active",
  contractDocument: "<p>old document</p>",
  emailSentAt: new Date("2026-01-02T00:00:00.000Z"),
  signedAt: new Date("2026-01-03T00:00:00.000Z"),
  signingToken: "old-token",
  signatureText: "Jane Doe",
  signedVia: "on_behalf",
  signedOnBehalfNote: "internal note",
  createdByUserId: "someone-else",
  createdOnBehalfOfBusinessId: "b1",
  hostClientConfirmationStatus: "confirmed",
  hostClientReference: "PO-1",
};

const HOST_CLIENT_FIELDS = {
  isForClient: true,
  customerBusinessId: "hc1",
  clientName: "Host Pty Ltd",
  billingMode: "invoice_separately",
  clientBillingType: "rate_based",
  customerBillingRate: "80.00",
  customerCurrency: "AUD",
};

const BODY = { startDate: "2027-01-01", endDate: "2027-12-31", rate: "55.00" };

interface Options {
  business?: Record<string, unknown> | null;
  worker?: Record<string, unknown> | null;
  linked?: boolean;
  templateExists?: boolean;
  hostClientExists?: boolean;
  employerBlock?: { status: number; body: { message: string; code: string } } | null;
  remuneration?: any[];
  rateLines?: any[];
  billingLines?: any[];
  tiers?: any[];
}

function setup(sourceOverrides: Record<string, unknown> = {}, opts: Options = {}) {
  const source = { ...SOURCE, ...sourceOverrides };
  const sourceSnapshot = structuredClone(source);
  const store = new Map<string, any>([[source.id, source]]);
  const business = opts.business === undefined ? BUSINESS : opts.business;
  const worker = opts.worker === undefined ? { id: "w1", businessId: "b1", firstName: "Jane", lastName: "Doe" } : opts.worker;
  const calls = {
    created: [] as any[],
    employerChecks: [] as any[],
    templateLookups: [] as string[],
    documents: [] as string[],
    remuneration: [] as any[],
    rateLines: [] as any[],
    billingLines: [] as any[],
    tiers: [] as any[],
    associations: [] as any[],
    logs: [] as any[],
    sdpEmails: [] as string[],
    salaryEmails: [] as string[],
  };
  const deps = {
    getContract: async (id: string) => store.get(id),
    getBusinessById: async (id: string) => {
      if (id === "b1") return business ?? undefined;
      if (id === "hc1") return opts.hostClientExists === false ? undefined : HOST_CLIENT;
      return undefined;
    },
    getPrimaryBusinessForUser: async (userId: string) => (userId === OWNER.id ? business ?? undefined : { id: "b2", name: "Other" }),
    getWorkerById: async () => worker ?? undefined,
    isWorkerLinkedToBusiness: async () => opts.linked ?? false,
    checkBusinessProfileForContract,
    checkEmployerForContract: async (input: any) => {
      calls.employerChecks.push({ ...input, data: { employerType: input.data.employerType, businessEntityId: input.data.businessEntityId } });
      return opts.employerBlock ?? null;
    },
    getContractTemplateById: async (id: string) => {
      calls.templateLookups.push(id);
      return opts.templateExists === false ? undefined : { id };
    },
    isUploadOwnedBy: async () => true,
    createContract: async (row: any) => {
      calls.created.push(row);
      const created = { ...row, id: "c2" };
      store.set("c2", created);
      return created;
    },
    updateContract: async (id: string, updates: any) => {
      const updated = { ...store.get(id), ...updates };
      store.set(id, updated);
      return updated;
    },
    getRemunerationLines: async () => opts.remuneration ?? [],
    createRemunerationLines: async (lines: any[]) => { calls.remuneration.push(...lines); },
    getRateLines: async () => opts.rateLines ?? [],
    replaceRateLines: async (_id: string, lines: any[]) => { calls.rateLines.push(...lines); },
    getBillingLines: async () => opts.billingLines ?? [],
    replaceBillingLines: async (_id: string, lines: any[]) => { calls.billingLines.push(...lines); },
    getTierDiscounts: async () => opts.tiers ?? [],
    replaceTierDiscounts: async (_id: string, rows: any[]) => { calls.tiers.push(...rows); },
    upsertContractAssociation: async (...args: any[]) => { calls.associations.push(args); },
    generateContractDocument: async (contract: any) => {
      calls.documents.push(contract.id);
      return "<p>new document</p>";
    },
    logContractChanges: async (params: any) => { calls.logs.push(params); },
    notifySdpOfContractRequest: async (contract: any) => { calls.sdpEmails.push(contract.id); },
    notifySalaryContract: async (contract: any) => { calls.salaryEmails.push(contract.id); },
  };
  const service = createContractLifecycleService(deps as any);
  return {
    renew: (user: any, body: unknown = BODY, id = "c1") => service.renewContract(user, id, body),
    calls,
    store,
    sourceSnapshot,
  };
}

// ─── The new contract ────────────────────────────────────────────────────────

test("a renewal is a new contract, ready to issue, linked to the old one", async () => {
  const { renew, calls, store, sourceSnapshot } = setup();
  const result = await renew(SDP_ADMIN);
  assert.equal(result.ok, true);
  assert.equal(calls.created.length, 1);
  const row = calls.created[0];

  assert.equal(row.status, "ready_to_issue");
  assert.equal(row.renewedFromContractId, "c1");
  assert.equal(row.rate, "55.00");
  assert.equal(row.startDate.toISOString(), "2027-01-01T00:00:00.000Z");
  assert.equal(row.endDate.toISOString(), "2027-12-31T00:00:00.000Z");
  assert.equal(row.contractName, "Analyst");
  assert.equal(row.createdByUserId, SDP_ADMIN.id);

  // The old contract is untouched.
  assert.deepEqual(store.get("c1"), sourceSnapshot);
  assert.equal(result.ok && result.data.contract.id, "c2");
});

test("the terms are copied: parties, engagement, timesheets, pay frequency, signing mode, employer", async () => {
  const { renew, calls } = setup();
  await renew(SDP_ADMIN);
  const row = calls.created[0];
  for (const key of [
    "businessId", "workerId", "countryId", "employmentType", "rateType", "rateStructure", "currency",
    "isForClient", "billingMode", "requiresTimesheet", "timesheetFrequency", "payFrequency",
    "signingMode", "employerType", "businessEntityId",
  ] as const) {
    assert.equal(row[key], SOURCE[key], key);
  }
  assert.equal(row.firstTimesheetStartDate.toISOString(), "2027-01-01T00:00:00.000Z");
});

test("the signature, the document and the host client confirmation are not carried over", async () => {
  const { renew, calls } = setup();
  await renew(SDP_ADMIN);
  const row = calls.created[0];
  for (const key of [
    "contractDocument", "emailSentAt", "signedAt", "signingToken", "signingTokenExpiresAt", "signatureText", "signedVia",
    "signedOnBehalfNote", "hostClientConfirmationStatus", "hostClientReference",
  ]) {
    assert.equal(row[key], null, key);
  }
});

test("a contract name sent with the renewal replaces the old one", async () => {
  const { renew, calls } = setup();
  await renew(SDP_ADMIN, { ...BODY, contractName: "Analyst 2027" });
  assert.equal(calls.created[0].contractName, "Analyst 2027");
});

test("an open-ended renewal has no end date", async () => {
  const { renew, calls } = setup();
  const result = await renew(SDP_ADMIN, { startDate: "2027-01-01", rate: "55" });
  assert.equal(result.ok, true);
  assert.equal(calls.created[0].endDate, null);
});

test("a contract without timesheets renews without a first timesheet date", async () => {
  const { renew, calls } = setup({ requiresTimesheet: false, timesheetFrequency: null, payFrequency: null });
  await renew(SDP_ADMIN);
  assert.equal(calls.created[0].firstTimesheetStartDate, null);
  assert.equal(calls.created[0].payFrequency, null);
});

test("both contracts get a change history row", async () => {
  const { renew, calls } = setup();
  await renew(SDP_ADMIN);
  assert.deepEqual(calls.logs.map((l) => [l.contractId, Object.keys(l.after)[0], l.changedBy]), [
    ["c2", "renewedFrom", SDP_ADMIN.id],
    ["c1", "renewedAs", SDP_ADMIN.id],
  ]);
});

// ─── Who may renew ───────────────────────────────────────────────────────────

for (const [name, user] of [
  ["an SDP super admin", SDP_SUPER],
  ["an SDP admin", SDP_ADMIN],
  ["an SDP agent with access to the business", AGENT_WITH_ACCESS],
  ["the business user who owns the contract", OWNER],
] as const) {
  test(`allowed: ${name}`, async () => {
    const { renew, calls } = setup();
    const result = await renew(user);
    assert.equal(result.ok, true);
    assert.equal(calls.created.length, 1);
  });
}

for (const [name, user, status, code] of [
  ["an SDP agent without access to the business", AGENT_WITHOUT_ACCESS, 403, "BUSINESS_NOT_ACCESSIBLE"],
  ["a business user of another business", OTHER_BUSINESS_USER, 403, "NOT_AUTHORIZED"],
  ["the worker", WORKER_USER, 403, "NOT_AUTHORIZED"],
  ["a third-party business", { id: "tp-1", userType: "third_party_business" }, 403, "NOT_AUTHORIZED"],
] as const) {
  test(`refused: ${name}`, async () => {
    const { renew, calls } = setup();
    const result = await renew(user);
    assert.equal(result.ok, false);
    assert.equal(!result.ok && result.status, status);
    assert.equal(!result.ok && result.code, code);
    assert.equal(calls.created.length, 0);
  });
}

test("SDP keeps the on-behalf marker; a business user's renewal is its own contract and SDP is told", async () => {
  const sdp = setup();
  await sdp.renew(SDP_ADMIN);
  assert.equal(sdp.calls.created[0].createdOnBehalfOfBusinessId, "b1");
  assert.deepEqual(sdp.calls.sdpEmails, []);

  const business = setup();
  await business.renew(OWNER);
  assert.equal(business.calls.created[0].createdOnBehalfOfBusinessId, null);
  assert.equal(business.calls.created[0].createdByUserId, OWNER.id);
  assert.deepEqual(business.calls.sdpEmails, ["c2"]);
});

test("a business user can renew for an SDP worker shared with the business, and the link is kept", async () => {
  const { renew, calls } = setup({}, { worker: { id: "w1", businessId: "sdp-business" }, linked: true });
  const result = await renew(OWNER);
  assert.equal(result.ok, true);
  assert.deepEqual(calls.associations, [["w1", "b1", "c2", OWNER.id]]);
});

test("a business user cannot renew once the shared worker is unlinked", async () => {
  const { renew, calls } = setup({}, { worker: { id: "w1", businessId: "sdp-business" }, linked: false });
  const result = await renew(OWNER);
  assert.equal(!result.ok && result.status, 403);
  assert.equal(!result.ok && result.code, "WORKER_NOT_LINKED");
  assert.equal(calls.created.length, 0);
});

test("SDP renewing for an SDP-employed worker re-creates the link to the business", async () => {
  const { renew, calls } = setup({}, { worker: { id: "w1", businessId: "sdp-business" } });
  await renew(SDP_ADMIN);
  assert.deepEqual(calls.associations, [["w1", "b1", "c2", SDP_ADMIN.id]]);
});

test("a worker of the business itself needs no link", async () => {
  const { renew, calls } = setup();
  await renew(OWNER);
  assert.deepEqual(calls.associations, []);
});

test("unknown contract, business or worker", async () => {
  const unknown = await setup().renew(SDP_ADMIN, BODY, "missing");
  assert.equal(!unknown.ok && unknown.status, 404);
  assert.equal(!unknown.ok && unknown.code, "CONTRACT_NOT_FOUND");

  const noBusiness = await setup({}, { business: null }).renew(SDP_ADMIN);
  assert.equal(!noBusiness.ok && noBusiness.code, "BUSINESS_NOT_FOUND");

  const noWorker = await setup({}, { worker: null }).renew(SDP_ADMIN);
  assert.equal(!noWorker.ok && noWorker.code, "WORKER_NOT_FOUND");
});

test("an incomplete business profile blocks the renewal for the business and for SDP", async () => {
  for (const user of [OWNER, SDP_ADMIN]) {
    const { renew, calls } = setup({}, { business: { ...BUSINESS, address: "" } });
    const result = await renew(user);
    assert.equal(!result.ok && result.status, 409, user.userType);
    assert.equal(!result.ok && result.code, "BUSINESS_PROFILE_INCOMPLETE", user.userType);
    assert.deepEqual(!result.ok && result.extra, { missing: ["address"] }, user.userType);
    assert.equal(calls.created.length, 0);
  }
});

// ─── Dates and rates ─────────────────────────────────────────────────────────

for (const [name, body, code] of [
  ["a start date in the wrong format", { ...BODY, startDate: "01/01/2027" }, "RENEWAL_INVALID"],
  ["no start date", { rate: "55" }, "RENEWAL_INVALID"],
  ["a negative rate", { ...BODY, rate: "-1" }, "RENEWAL_INVALID"],
  ["a rate that is not a number", { ...BODY, rate: "lots" }, "RENEWAL_INVALID"],
  ["a start on the old contract's start date", { ...BODY, startDate: "2026-01-01" }, "RENEWAL_START_INVALID"],
  ["a start before the old contract's start date", { ...BODY, startDate: "2025-06-01" }, "RENEWAL_START_INVALID"],
  ["an end date on the start date", { ...BODY, endDate: "2027-01-01" }, "RENEWAL_END_INVALID"],
  ["an end date before the start date", { ...BODY, endDate: "2026-12-01" }, "RENEWAL_END_INVALID"],
  ["no worker rate on a single-rate contract", { startDate: "2027-01-01" }, "RENEWAL_RATE_REQUIRED"],
] as const) {
  test(`refused: ${name}`, async () => {
    const { renew, calls } = setup();
    const result = await renew(SDP_ADMIN, body);
    assert.equal(!result.ok && result.status, 400);
    assert.equal(!result.ok && result.code, code);
    assert.equal(calls.created.length, 0);
  });
}

test("a renewal may start while the old contract is still running", async () => {
  const { renew } = setup();
  const result = await renew(SDP_ADMIN, { ...BODY, startDate: "2026-07-01" });
  assert.equal(result.ok, true);
});

test("salary contract: the new salary is also the total package value, and SDP gets the pay breakdown email", async () => {
  const salary = { rateType: "annual", rate: "100000.00", totalPackageValue: "100000.00", employmentType: "permanent" };
  const business = setup(salary);
  await business.renew(OWNER, { startDate: "2027-01-01", rate: "110000" });
  assert.equal(business.calls.created[0].rate, "110000");
  assert.equal(business.calls.created[0].totalPackageValue, "110000");
  assert.deepEqual(business.calls.salaryEmails, ["c2"]);

  const sdp = setup(salary);
  await sdp.renew(SDP_ADMIN, { startDate: "2027-01-01", rate: "110000" });
  assert.deepEqual(sdp.calls.salaryEmails, []);
});

test("an hourly contract keeps its package value and sends no salary email", async () => {
  const { renew, calls } = setup();
  await renew(OWNER);
  assert.equal(calls.created[0].totalPackageValue, null);
  assert.deepEqual(calls.salaryEmails, []);
});

const RATE_LINES = [
  { id: "rl1", contractId: "c1", projectName: "Alpha", description: "Alpha", rate: "50.00", clientRate: "80.00", isDefault: true, sortOrder: 0, startDate: new Date("2026-01-01"), endDate: new Date("2026-06-30"), createdAt: new Date(), updatedAt: new Date() },
  { id: "rl2", contractId: "c1", projectName: "Beta", description: "Beta", rate: "60.00", clientRate: "90.00", isDefault: false, sortOrder: 1, startDate: null, endDate: null, createdAt: new Date(), updatedAt: new Date() },
];

test("multiple rates: each project keeps its rate unless a new one is given, and the dates restart", async () => {
  const { renew, calls } = setup({ rateStructure: "multiple", ...HOST_CLIENT_FIELDS }, { rateLines: RATE_LINES });
  const result = await renew(SDP_ADMIN, { startDate: "2027-01-01", rateLines: [{ id: "rl1", rate: "55", clientRate: "85" }] });
  assert.equal(result.ok, true);

  assert.deepEqual(
    calls.rateLines.map((l) => [l.projectName, l.rate, l.clientRate, l.startDate, l.endDate, l.contractId]),
    [
      ["Alpha", "55", "85", null, null, "c2"],
      ["Beta", "60.00", "90.00", null, null, "c2"],
    ],
  );
  assert.ok(calls.rateLines.every((l) => !("id" in l) && !("createdAt" in l)));
  // The contract's own rate and billing rate mirror the default project.
  assert.equal(calls.created[0].rate, "55");
  assert.equal(calls.created[0].customerBillingRate, "85");
});

test("multiple rates: a project rate that is not on the contract is refused", async () => {
  const { renew, calls } = setup({ rateStructure: "multiple" }, { rateLines: RATE_LINES });
  const result = await renew(SDP_ADMIN, { startDate: "2027-01-01", rateLines: [{ id: "rl9", rate: "70" }] });
  assert.equal(!result.ok && result.status, 400);
  assert.equal(!result.ok && result.code, "RATE_LINE_UNKNOWN");
  assert.equal(calls.created.length, 0);
});

// ─── Host client contracts ───────────────────────────────────────────────────

test("host client, rate-based: a new client billing rate applies, none keeps the old one", async () => {
  const changed = setup(HOST_CLIENT_FIELDS);
  await changed.renew(SDP_ADMIN, { ...BODY, customerBillingRate: "88" });
  assert.equal(changed.calls.created[0].customerBillingRate, "88");
  assert.equal(changed.calls.created[0].customerBusinessId, "hc1");
  assert.equal(changed.calls.created[0].billingMode, "invoice_separately");

  const kept = setup(HOST_CLIENT_FIELDS);
  await kept.renew(SDP_ADMIN, BODY);
  assert.equal(kept.calls.created[0].customerBillingRate, "80.00");
});

test("host client, fixed price: a new fixed amount applies and a billing rate is ignored", async () => {
  const fixed = { ...HOST_CLIENT_FIELDS, clientBillingType: "fixed_price", customerBillingRate: null, fixedBillingAmount: "9000.00" };
  const changed = setup(fixed);
  await changed.renew(SDP_ADMIN, { ...BODY, fixedBillingAmount: "9500", customerBillingRate: "88" });
  assert.equal(changed.calls.created[0].fixedBillingAmount, "9500");
  assert.equal(changed.calls.created[0].customerBillingRate, null);

  const kept = setup(fixed);
  await kept.renew(SDP_ADMIN, BODY);
  assert.equal(kept.calls.created[0].fixedBillingAmount, "9000.00");
});

test("internal work ignores client billing figures sent with the renewal", async () => {
  const { renew, calls } = setup();
  await renew(SDP_ADMIN, { ...BODY, customerBillingRate: "88", fixedBillingAmount: "9500" });
  assert.equal(calls.created[0].customerBillingRate, null);
  assert.equal(calls.created[0].fixedBillingAmount, null);
});

for (const billingMode of ["invoice_separately", "invoice_through_platform", "auto_invoice"]) {
  test(`host client, ${billingMode}: the billing mode is copied`, async () => {
    const { renew, calls } = setup({ ...HOST_CLIENT_FIELDS, billingMode });
    const result = await renew(SDP_ADMIN);
    assert.equal(result.ok, true);
    assert.equal(calls.created[0].billingMode, billingMode);
    assert.equal(calls.created[0].isForClient, true);
  });
}

test("a host client that no longer exists blocks the renewal", async () => {
  const { renew, calls } = setup(HOST_CLIENT_FIELDS, { hostClientExists: false });
  const result = await renew(SDP_ADMIN);
  assert.equal(!result.ok && result.status, 409);
  assert.equal(!result.ok && result.code, "HOST_CLIENT_NOT_FOUND");
  assert.equal(calls.created.length, 0);
});

// ─── Signing mode and document ───────────────────────────────────────────────

test("sign on the platform: the template is kept and the document is generated", async () => {
  const { renew, calls } = setup();
  const result = await renew(SDP_ADMIN);
  assert.equal(calls.created[0].templateId, "t1");
  assert.deepEqual(calls.documents, ["c2"]);
  assert.equal(result.ok && result.data.documentRegenerated, true);
  assert.equal(result.ok && result.data.contract.contractDocument, "<p>new document</p>");
  assert.deepEqual(result.ok && result.data.warnings, []);
});

test("a deleted template: the renewal is created without a document and says so", async () => {
  const { renew, calls } = setup({}, { templateExists: false });
  const result = await renew(SDP_ADMIN);
  assert.equal(result.ok, true);
  assert.equal(calls.created[0].templateId, null);
  assert.deepEqual(calls.documents, []);
  assert.equal(result.ok && result.data.documentRegenerated, false);
  assert.deepEqual(result.ok && result.data.warnings, ["TEMPLATE_MISSING"]);
});

test("signed outside the platform: the renewal has no template and no document", async () => {
  const { renew, calls } = setup({ signingMode: "acknowledgment", templateId: "t1" });
  const result = await renew(SDP_ADMIN);
  assert.equal(result.ok, true);
  assert.equal(calls.created[0].signingMode, "acknowledgment");
  assert.equal(calls.created[0].templateId, null);
  assert.deepEqual(calls.templateLookups, []);
  assert.deepEqual(calls.documents, []);
  assert.equal(result.ok && result.data.documentRegenerated, false);
  assert.deepEqual(result.ok && result.data.warnings, []);
});

// ─── Employing entity ────────────────────────────────────────────────────────

test("own entity: the employer is copied and checked again against the contract's business and country", async () => {
  const { renew, calls } = setup({ employerType: "business_entity", businessEntityId: "e1", countryId: "uk", billingMode: "direct" });
  const result = await renew(SDP_ADMIN);
  assert.equal(result.ok, true);
  assert.deepEqual(calls.employerChecks, [
    { data: { employerType: "business_entity", businessEntityId: "e1" }, businessId: "b1", countryId: "uk", billingMode: "direct" },
  ]);
  assert.equal(calls.created[0].businessEntityId, "e1");
});

test("own entity that was revoked: the renewal is refused", async () => {
  const block = { status: 409, body: { message: "This business is not approved to engage workers through itself. Use SDP as the employer.", code: "ENTITY_NOT_APPROVED" } };
  const { renew, calls } = setup({ employerType: "business_entity", businessEntityId: "e1" }, { employerBlock: block });
  const result = await renew(SDP_ADMIN);
  assert.equal(!result.ok && result.status, 409);
  assert.equal(!result.ok && result.code, "ENTITY_NOT_APPROVED");
  assert.equal(calls.created.length, 0);
});

// ─── Lines copied to the renewal ─────────────────────────────────────────────

test("pay lines: the base pay line follows the new rate, allowances are copied as they are", async () => {
  const remuneration = [
    { id: "r1", contractId: "c1", payItemId: "p1", type: "base", description: "Base pay", amount: "50.00", frequency: "hourly", paymentTrigger: null },
    { id: "r2", contractId: "c1", payItemId: null, type: "allowance", description: "Phone allowance", amount: "200.00", frequency: "monthly", paymentTrigger: null },
  ];
  const { renew, calls } = setup({}, { remuneration });
  await renew(SDP_ADMIN);
  assert.deepEqual(
    calls.remuneration.map((l) => [l.contractId, l.description, l.amount, l.frequency, l.payItemId]),
    [
      ["c2", "Base pay", "55.00", "hourly", "p1"],
      ["c2", "Phone allowance", "200.00", "monthly", null],
    ],
  );
});

test("SDP billing lines and tier discounts are copied under the new contract", async () => {
  const billingLines = [
    { id: "bl1", contractId: "c1", description: "SDP service fee", lineType: "percentage_of_pay", rate: "5.00", amount: null, paidBy: "business", sortOrder: 0, createdAt: new Date(), updatedAt: new Date() },
    { id: "bl2", contractId: "c1", description: "Admin fee", lineType: "fixed_amount", rate: null, amount: "100.00", paidBy: "host_client", sortOrder: 1, createdAt: new Date(), updatedAt: new Date() },
  ];
  const tiers = [{ id: "t1", contractId: "c1", monthsAfterStart: 6, discountPercent: "2.50", sortOrder: 0 }];
  const { renew, calls } = setup(HOST_CLIENT_FIELDS, { billingLines, tiers });
  await renew(SDP_ADMIN);

  assert.deepEqual(
    calls.billingLines.map((l) => [l.contractId, l.description, l.lineType, l.rate, l.amount, l.paidBy]),
    [
      ["c2", "SDP service fee", "percentage_of_pay", "5.00", null, "business"],
      ["c2", "Admin fee", "fixed_amount", null, "100.00", "host_client"],
    ],
  );
  assert.ok(calls.billingLines.every((l) => !("id" in l)));
  assert.deepEqual(calls.tiers, [{ contractId: "c2", monthsAfterStart: 6, discountPercent: "2.50", sortOrder: 0 }]);
});

// ─── Shared rules used by the renewal dialog ─────────────────────────────────

test("default dates: the day after the old end date, for the same length", () => {
  const source = { startDate: "2026-01-01", endDate: "2026-12-31" };
  assert.deepEqual(getDefaultRenewalDates(source, "2026-12-18"), { startDate: "2027-01-01", endDate: "2027-12-31" });
});

test("default dates: a contract that ended a while ago renews from today", () => {
  const source = { startDate: new Date("2026-01-01T00:00:00.000Z"), endDate: new Date("2026-01-31T00:00:00.000Z") };
  assert.deepEqual(getDefaultRenewalDates(source, "2026-12-18"), { startDate: "2026-12-18", endDate: "2027-01-17" });
});

test("default dates: an open-ended contract renews from today with no end date", () => {
  assert.deepEqual(getDefaultRenewalDates({ startDate: "2026-01-01", endDate: null }, "2026-12-18"), { startDate: "2026-12-18", endDate: null });
});

test("default name: '(Renewal)' is added once", () => {
  assert.equal(getDefaultRenewalName({ contractName: "Analyst" }), "Analyst (Renewal)");
  assert.equal(getDefaultRenewalName({ contractName: "Analyst (Renewal)" }), "Analyst (Renewal)");
  assert.equal(getDefaultRenewalName({ contractName: null, customRoleTitle: "Developer" }), "Developer (Renewal)");
  assert.equal(getDefaultRenewalName({ roleTitle: { title: "Nurse" } }), "Nurse (Renewal)");
  assert.equal(getDefaultRenewalName({}), "Contract (Renewal)");
});

test("the renewal form: amounts may be typed or numeric, never negative", () => {
  const parsed = renewContractSchema.parse({ startDate: "2027-01-01", endDate: null, rate: 55, customerBillingRate: " 88.50 " });
  assert.equal(parsed.rate, "55");
  assert.equal(parsed.customerBillingRate, "88.50");
  assert.equal(parsed.endDate, null);
  assert.equal(renewContractSchema.safeParse({ startDate: "2027-01-01", rate: 0 }).success, true);
  assert.equal(renewContractSchema.safeParse({ startDate: "2027-01-01", fixedBillingAmount: "-5" }).success, false);
  assert.equal(renewContractSchema.safeParse({ startDate: "2027-01-01", contractName: "x".repeat(201) }).success, false);
});

test("the quick actions menu: SDP, or a business user on their own contract", () => {
  assert.equal(canUseContractActions({ userType: "sdp_internal" }, { readOnly: true }), true);
  assert.equal(canUseContractActions({ userType: "business_user" }, {}), true);
  assert.equal(canUseContractActions({ userType: "business_user" }, { readOnly: true }), false); // host-client view
  assert.equal(canUseContractActions({ userType: "worker" }, {}), false);
  assert.equal(canUseContractActions({ userType: "third_party_business" }, {}), false);
  assert.equal(canUseContractActions(null, {}), false);
});
