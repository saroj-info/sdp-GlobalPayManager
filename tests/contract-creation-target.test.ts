/**
 * POST /api/contracts, the rules that run before anything is written
 * (server/modules/contracts/createChecks.ts): the control fields of the body,
 * who may create a contract for which business and worker, the host client
 * snapshot, and the customer billing fields. Fake lookups, no database.
 * Run: npm test
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  applyHostClientSnapshot,
  checkClientBillingFields,
  createContractControlSchema,
  needsHostClientSnapshot,
  resolveContractCreateTarget,
} from "../server/modules/contracts/createChecks";

// ─── Fixtures ────────────────────────────────────────────────────────────────

const BUSINESSES: Record<string, any> = {
  b1: { id: "b1", name: "Acme", isRegistered: true, isSdpOwned: false },
  b2: { id: "b2", name: "Other Co", isRegistered: true, isSdpOwned: false },
  sdp: { id: "sdp", name: "SDP Global Pay", isRegistered: true, isSdpOwned: true },
};
const WORKERS: Record<string, any> = {
  "w-acme": { id: "w-acme", businessId: "b1" },
  "w-other": { id: "w-other", businessId: "b2" },
  "w-sdp": { id: "w-sdp", businessId: "sdp" },
  "w-nobody": { id: "w-nobody", businessId: null },
  "w-orphan": { id: "w-orphan", businessId: "deleted-business" },
};

const SUPER_ADMIN = { id: "sdp-0", userType: "sdp_internal", sdpRole: "sdp_super_admin", accessibleBusinessIds: [] };
const ADMIN = { id: "sdp-1", userType: "sdp_internal", sdpRole: "sdp_admin", accessibleBusinessIds: [] };
const AGENT = { id: "sdp-2", userType: "sdp_internal", sdpRole: "sdp_agent", accessibleBusinessIds: ["b1"] };
const OWNER = { id: "owner-1", userType: "business_user" };

function lookups(opts: { ownBusiness?: Record<string, string | null>; links?: string[] } = {}) {
  const ownBusiness = opts.ownBusiness ?? { [OWNER.id]: "b1" };
  const seen = { businesses: [] as string[], workers: [] as string[], links: [] as string[] };
  const deps = {
    getBusinessById: async (id: string) => { seen.businesses.push(id); return BUSINESSES[id]; },
    getWorkerById: async (id: string) => { seen.workers.push(id); return WORKERS[id]; },
    getPrimaryBusinessForUser: async (userId: string) => BUSINESSES[ownBusiness[userId] ?? ""],
    isWorkerLinkedToBusiness: async (workerId: string, businessId: string) => {
      seen.links.push(`${workerId}:${businessId}`);
      return (opts.links ?? []).includes(`${workerId}:${businessId}`);
    },
  };
  return { deps, seen };
}

const resolve = (caller: any, input: any, opts?: Parameters<typeof lookups>[0]) => {
  const { deps, seen } = lookups(opts);
  return resolveContractCreateTarget(deps as any, caller, input).then((result) => ({ result, seen }));
};

const refused = (result: any, status: number, message: string) => {
  assert.equal(result.ok, false);
  assert.equal(result.status, status);
  assert.equal(result.message, message);
};

// ─── Control fields of the body ──────────────────────────────────────────────

test("the worker is required", () => {
  assert.equal(createContractControlSchema.safeParse({ workerId: "w1" }).success, true);
  assert.equal(createContractControlSchema.safeParse({}).success, false);
  assert.equal(createContractControlSchema.safeParse({ workerId: 7 }).success, false);
});

test("on behalf needs a business", () => {
  assert.equal(createContractControlSchema.safeParse({ workerId: "w1", onBehalf: true, selectedBusinessId: "b1" }).success, true);
  assert.equal(createContractControlSchema.safeParse({ workerId: "w1", onBehalf: false }).success, true);

  const missing = createContractControlSchema.safeParse({ workerId: "w1", onBehalf: true });
  assert.equal(missing.success, false);
  assert.equal(!missing.success && missing.error.issues[0].message, "selectedBusinessId is required when onBehalf is true");

  assert.equal(createContractControlSchema.safeParse({ workerId: "w1", onBehalf: true, selectedBusinessId: "" }).success, false);
  assert.equal(createContractControlSchema.safeParse({ workerId: "w1", onBehalf: "true", selectedBusinessId: "b1" }).success, false);
});

// ─── Case 1: a business user, for their own business ─────────────────────────

test("business user: own business, own worker", async () => {
  const { result } = await resolve(OWNER, { workerId: "w-acme" });
  assert.equal(result.ok, true);
  assert.equal(result.ok && result.business.id, "b1");
  assert.equal(result.ok && result.worker.id, "w-acme");
  assert.equal(result.ok && result.createdOnBehalfOfBusinessId, null);
});

test("business user: an SDP worker shared with the business can be contracted again", async () => {
  const { result, seen } = await resolve(OWNER, { workerId: "w-sdp" }, { links: ["w-sdp:b1"] });
  assert.equal(result.ok, true);
  assert.equal(result.ok && result.business.id, "b1");
  assert.deepEqual(seen.links, ["w-sdp:b1"]);
});

test("business user: a worker of another business is refused", async () => {
  for (const workerId of ["w-other", "w-sdp", "w-nobody"]) {
    const { result } = await resolve(OWNER, { workerId });
    refused(result, 403, "Access denied: Worker does not belong to your business");
  }
});

test("business user: 'on behalf' and a chosen business are ignored, the contract is for their own business", async () => {
  const { result } = await resolve(OWNER, { onBehalf: true, selectedBusinessId: "b2", workerId: "w-acme" });
  assert.equal(result.ok && result.business.id, "b1");
  assert.equal(result.ok && result.createdOnBehalfOfBusinessId, null);

  // …so another business's worker stays out of reach.
  const other = await resolve(OWNER, { onBehalf: true, selectedBusinessId: "b2", workerId: "w-other" });
  refused(other.result, 403, "Access denied: Worker does not belong to your business");
});

test("business user: unknown worker, no worker, no business", async () => {
  refused((await resolve(OWNER, { workerId: "w-missing" })).result, 404, "Worker not found");
  refused((await resolve(OWNER, {})).result, 400, "Worker ID is required");
  refused((await resolve({ id: "nobody", userType: "business_user" }, { workerId: "w-acme" })).result, 404, "Business not found");
});

test("a worker or third-party login has no business to create a contract for", async () => {
  for (const userType of ["worker", "third_party_business"]) {
    const { result } = await resolve({ id: "someone", userType }, { workerId: "w-acme" });
    refused(result, 404, "Business not found");
  }
});

// ─── Case 2: SDP on behalf of a business ─────────────────────────────────────

for (const [name, caller] of [["super admin", SUPER_ADMIN], ["admin", ADMIN]] as const) {
  test(`SDP ${name} on behalf: any business, with that business's worker`, async () => {
    for (const [selectedBusinessId, workerId] of [["b1", "w-acme"], ["b2", "w-other"]]) {
      const { result } = await resolve(caller, { onBehalf: true, selectedBusinessId, workerId });
      assert.equal(result.ok, true);
      assert.equal(result.ok && result.business.id, selectedBusinessId);
      assert.equal(result.ok && result.worker.id, workerId);
      assert.equal(result.ok && result.createdOnBehalfOfBusinessId, selectedBusinessId);
    }
  });
}

test("SDP agent on behalf: only a business on their list", async () => {
  const allowed = await resolve(AGENT, { onBehalf: true, selectedBusinessId: "b1", workerId: "w-acme" });
  assert.equal(allowed.result.ok && allowed.result.createdOnBehalfOfBusinessId, "b1");

  const denied = await resolve(AGENT, { onBehalf: true, selectedBusinessId: "b2", workerId: "w-other" });
  refused(denied.result, 403, "Access denied: You don't have permission to create contracts for this business");
  // Refused before anything is looked up.
  assert.deepEqual(denied.seen, { businesses: [], workers: [], links: [] });
});

test("SDP agent on behalf: an empty or missing list refuses every business", async () => {
  for (const accessibleBusinessIds of [[], null, undefined]) {
    const { result } = await resolve({ ...AGENT, accessibleBusinessIds }, { onBehalf: true, selectedBusinessId: "b1", workerId: "w-acme" });
    refused(result, 403, "Access denied: No accessible businesses configured for your account");
  }
  // An SDP user with no role is treated like an agent.
  const noRole = await resolve({ id: "sdp-9", userType: "sdp_internal", accessibleBusinessIds: ["b1"] }, { onBehalf: true, selectedBusinessId: "b2", workerId: "w-other" });
  refused(noRole.result, 403, "Access denied: You don't have permission to create contracts for this business");
});

test("SDP on behalf: an SDP-employed worker can be placed with a customer business", async () => {
  const { result } = await resolve(ADMIN, { onBehalf: true, selectedBusinessId: "b1", workerId: "w-sdp" });
  assert.equal(result.ok, true);
  assert.equal(result.ok && result.business.id, "b1");
  assert.equal(result.ok && result.worker.businessId, "sdp");
  assert.equal(result.ok && result.createdOnBehalfOfBusinessId, "b1");
});

test("SDP on behalf: one customer's worker can never be contracted to another customer", async () => {
  for (const workerId of ["w-other", "w-nobody", "w-orphan"]) {
    const { result } = await resolve(SUPER_ADMIN, { onBehalf: true, selectedBusinessId: "b1", workerId });
    refused(result, 403, "Access denied: Worker does not belong to the selected business");
  }
});

test("SDP on behalf: unknown business, unknown worker, missing fields", async () => {
  refused((await resolve(ADMIN, { onBehalf: true, selectedBusinessId: "b9", workerId: "w-acme" })).result, 404, "Selected business not found");
  refused((await resolve(ADMIN, { onBehalf: true, selectedBusinessId: "b1", workerId: "w-missing" })).result, 404, "Worker not found");
  refused((await resolve(ADMIN, { onBehalf: true, selectedBusinessId: "b1" })).result, 400, "Worker ID is required");
  refused((await resolve(ADMIN, { onBehalf: true, workerId: "w-acme" })).result, 400, "Selected business ID is required when creating on behalf");
});

// ─── Case 3: SDP, not on behalf ──────────────────────────────────────────────

test("SDP not on behalf: the contract is for the worker's own business", async () => {
  for (const [workerId, businessId] of [["w-acme", "b1"], ["w-other", "b2"], ["w-sdp", "sdp"]]) {
    const { result } = await resolve(ADMIN, { workerId });
    assert.equal(result.ok, true);
    assert.equal(result.ok && result.business.id, businessId);
    assert.equal(result.ok && result.createdOnBehalfOfBusinessId, null);
  }
});

test("SDP not on behalf: a business sent without the on-behalf tick is ignored", async () => {
  const { result } = await resolve(ADMIN, { onBehalf: false, selectedBusinessId: "b2", workerId: "w-acme" });
  assert.equal(result.ok && result.business.id, "b1");
  assert.equal(result.ok && result.createdOnBehalfOfBusinessId, null);
});

test("SDP not on behalf: unknown worker, no worker, a worker with no business", async () => {
  refused((await resolve(ADMIN, { workerId: "w-missing" })).result, 404, "Worker not found");
  refused((await resolve(ADMIN, {})).result, 400, "Worker ID is required");
  refused((await resolve(ADMIN, { workerId: "w-nobody" })).result, 404, "Worker's business not found");
  refused((await resolve(ADMIN, { workerId: "w-orphan" })).result, 404, "Worker's business not found");
});

test("SDP agent not on behalf: refused for a worker of a business outside their list", async () => {
  assert.equal((await resolve(AGENT, { workerId: "w-acme" })).result.ok, true);
  assert.equal((await resolve(AGENT, { workerId: "w-other" })).result.ok, false);
  assert.equal((await resolve({ ...AGENT, accessibleBusinessIds: [] }, { workerId: "w-acme" })).result.ok, false);
});

// ─── Host client snapshot columns ────────────────────────────────────────────

const HOST = { name: "Host Pty Ltd", contactEmail: "ap@host.example.test", address: "9 King St" };

test("a host client contract with empty snapshot columns gets them from the host client", () => {
  const data: Record<string, any> = { customerBusinessId: "hc1" };
  assert.equal(needsHostClientSnapshot(data), true);
  applyHostClientSnapshot(data, HOST);
  assert.deepEqual(data, { customerBusinessId: "hc1", clientName: "Host Pty Ltd", clientContactEmail: "ap@host.example.test", clientAddress: "9 King St" });
});

test("values the caller sent are kept; only the empty ones are filled", () => {
  const data: Record<string, any> = { customerBusinessId: "hc1", clientName: "Host (Sydney office)", clientContactEmail: "", clientAddress: null };
  assert.equal(needsHostClientSnapshot(data), true);
  applyHostClientSnapshot(data, HOST);
  assert.equal(data.clientName, "Host (Sydney office)");
  assert.equal(data.clientContactEmail, "ap@host.example.test");
  assert.equal(data.clientAddress, "9 King St");
});

test("nothing to look up when the snapshot is complete or there is no host client", () => {
  assert.equal(needsHostClientSnapshot({ customerBusinessId: "hc1", clientName: "A", clientContactEmail: "a@b.test", clientAddress: "1 St" }), false);
  assert.equal(needsHostClientSnapshot({ customerBusinessId: "", clientName: "" }), false);
  assert.equal(needsHostClientSnapshot({ isForClient: false }), false);
});

test("a host client that is not found, or has no details, leaves the payload as it was", () => {
  const data: Record<string, any> = { customerBusinessId: "hc1", clientName: "Typed name" };
  applyHostClientSnapshot(data, undefined);
  assert.deepEqual(data, { customerBusinessId: "hc1", clientName: "Typed name" });

  applyHostClientSnapshot(data, { name: "Host Pty Ltd" });
  assert.deepEqual(data, { customerBusinessId: "hc1", clientName: "Typed name", clientContactEmail: null, clientAddress: null });
});

// ─── Customer billing fields of a host client contract ───────────────────────

const RATE_BASED = {
  isForClient: true,
  billingMode: "invoice_separately",
  customerBusinessId: "hc1",
  clientBillingType: "rate_based",
  customerBillingRate: "80",
  customerCurrency: "AUD",
  invoicingFrequency: "monthly",
  paymentTerms: "30",
};
const FIXED_PRICE = { ...RATE_BASED, clientBillingType: "fixed_price", customerBillingRate: null, fixedBillingAmount: "9000" };
const MODES = ["invoice_separately", "invoice_through_platform", "auto_invoice"];

test("internal work needs no customer billing fields", () => {
  assert.equal(checkClientBillingFields({ isForClient: false, billingMode: "direct" }), null);
  // A billing mode left over from an earlier Host Client choice does not matter.
  for (const billingMode of MODES) assert.equal(checkClientBillingFields({ isForClient: false, billingMode }), null, billingMode);
  assert.equal(checkClientBillingFields({ isForClient: null, billingMode: "auto_invoice", invoiceCustomer: true }), null);
});

for (const billingMode of MODES) {
  test(`host client, ${billingMode}: a complete rate-based or fixed-price setup is accepted`, () => {
    assert.equal(checkClientBillingFields({ ...RATE_BASED, billingMode }), null);
    assert.equal(checkClientBillingFields({ ...FIXED_PRICE, billingMode }), null);
  });

  test(`host client, ${billingMode}: each required field is asked for`, () => {
    const check = (over: Record<string, unknown>) => checkClientBillingFields({ ...RATE_BASED, billingMode, ...over });
    assert.equal(check({ customerBusinessId: null }), "Host client (customer business) is required for client work contracts");
    assert.equal(check({ customerBillingRate: null }), "Customer billing rate is required for rate-based client billing");
    assert.equal(check({ customerCurrency: "" }), "Customer currency is required for client work contracts");
    assert.equal(check({ invoicingFrequency: null }), "Invoicing frequency is required for client work contracts");
    assert.equal(check({ paymentTerms: null }), "Payment terms are required for client work contracts");
  });
}

test("a fixed-price contract needs no billing rate; a missing billing type counts as rate-based", () => {
  assert.equal(checkClientBillingFields({ ...FIXED_PRICE, customerBillingRate: "" }), null);
  assert.equal(
    checkClientBillingFields({ ...RATE_BASED, clientBillingType: null, customerBillingRate: null }),
    "Customer billing rate is required for rate-based client billing",
  );
  assert.equal(checkClientBillingFields({ ...RATE_BASED, clientBillingType: "" }), null);
});

test("the first missing field is the one reported", () => {
  assert.equal(
    checkClientBillingFields({ isForClient: true, billingMode: "auto_invoice" }),
    "Host client (customer business) is required for client work contracts",
  );
  assert.equal(
    checkClientBillingFields({ isForClient: true, billingMode: "auto_invoice", customerBusinessId: "hc1" }),
    "Customer billing rate is required for rate-based client billing",
  );
});

test("host client work with no billing mode is checked only when the old 'invoice customer' flag is set", () => {
  assert.equal(checkClientBillingFields({ isForClient: true, billingMode: null }), null);
  assert.equal(checkClientBillingFields({ isForClient: true, billingMode: "direct" }), null);
  assert.equal(
    checkClientBillingFields({ isForClient: true, billingMode: null, invoiceCustomer: true }),
    "Host client (customer business) is required for client work contracts",
  );
  assert.equal(checkClientBillingFields({ ...RATE_BASED, billingMode: null, invoiceCustomer: true }), null);
});
