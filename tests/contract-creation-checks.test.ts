/**
 * Contract creation: the two server checks POST /api/contracts runs before any
 * write: the SDP billing terms acceptance (Billing Agent / Auto Invoice) and
 * the employing entity (SDP or the business's own entity). Fake lookups, no database.
 * Run: npm test
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createBillingTermsService } from "../server/modules/billingTerms";
import { businessEntitiesRepository, businessEntitiesService } from "../server/modules/businessEntities";

// ─── SDP billing terms on create ─────────────────────────────────────────────

const PUBLISHED = { id: "v2", versionNumber: 2, title: "SDP Billing Terms", bodyTemplate: "Terms for {{businessName}}", publishedAt: new Date("2026-11-01T00:00:00.000Z") };
const TODAY = new Date().toISOString().slice(0, 10);
const IN_APP = { method: "in_app", termsVersionId: "v2", accepted: true };
const OFFLINE = { method: "sdp_offline", termsVersionId: "v2", confirmed: true, signerName: "Jane Doe", acceptedDate: TODAY };

function terms(opts: { published?: typeof PUBLISHED | null; uploadOwned?: boolean } = {}) {
  const lookups = { published: 0 };
  const service = createBillingTermsService({
    repo: {
      getPublishedVersion: async () => {
        lookups.published += 1;
        return opts.published === null ? undefined : opts.published ?? PUBLISHED;
      },
    } as any,
    getBusinessById: async () => undefined,
    getCountryById: async () => undefined,
    isUploadOwnedBy: async () => opts.uploadOwned ?? true,
  });
  return { service, lookups };
}

const create = (
  service: ReturnType<typeof terms>["service"],
  over: Partial<{ billingMode: string | null; isForClient: boolean | null; acceptanceRaw: unknown; callerUserType: string; callerUserId: string | null }> = {},
) =>
  service.checkBillingTermsForCreate({
    billingMode: "auto_invoice",
    isForClient: true,
    acceptanceRaw: undefined,
    callerUserType: "business_user",
    callerUserId: "u1",
    ...over,
  });

test("internal work and Invoice Separately need no terms, and a stray acceptance is ignored", async () => {
  const { service, lookups } = terms();
  for (const [billingMode, isForClient] of [
    ["direct", false],
    ["invoice_separately", true],
    ["auto_invoice", false],
    ["invoice_through_platform", false],
    [null, true],
  ] as const) {
    const result = await create(service, { billingMode, isForClient, acceptanceRaw: { nonsense: true } });
    assert.deepEqual(result, { ok: true, data: null }, `${billingMode} / ${isForClient}`);
  }
  assert.equal(lookups.published, 0);
});

for (const billingMode of ["invoice_through_platform", "auto_invoice"]) {
  test(`${billingMode}: skipping the terms still lets the contract save`, async () => {
    const { service } = terms();
    assert.deepEqual(await create(service, { billingMode, acceptanceRaw: undefined }), { ok: true, data: null });
    assert.deepEqual(await create(service, { billingMode, acceptanceRaw: null }), { ok: true, data: null });
    // Nothing published yet: skipping is still allowed.
    assert.deepEqual(await create(terms({ published: null }).service, { billingMode }), { ok: true, data: null });
  });

  test(`${billingMode}: a business user accepts in the app`, async () => {
    const result = await create(terms().service, { billingMode, acceptanceRaw: IN_APP });
    assert.equal(result.ok, true);
    assert.equal(result.ok && result.data?.input.method, "in_app");
    assert.equal(result.ok && result.data?.version.id, "v2");
  });

  test(`${billingMode}: SDP on behalf records an offline acceptance`, async () => {
    const result = await create(terms().service, { billingMode, acceptanceRaw: OFFLINE, callerUserType: "sdp_internal" });
    assert.equal(result.ok, true);
    assert.equal(result.ok && result.data?.input.method, "sdp_offline");
  });
}

test("SDP never accepts in the app for the business, and a business user cannot record an offline acceptance", async () => {
  const sdp = await create(terms().service, { acceptanceRaw: IN_APP, callerUserType: "sdp_internal" });
  assert.equal(sdp.ok, false);
  assert.equal(!sdp.ok && sdp.status, 400);
  assert.equal(!sdp.ok && sdp.code, "BILLING_TERMS_INVALID");
  assert.match(!sdp.ok ? sdp.message : "", /offline acceptance recorded by SDP/);

  const business = await create(terms().service, { acceptanceRaw: OFFLINE, callerUserType: "business_user" });
  assert.equal(!business.ok && business.status, 400);
  assert.equal(!business.ok && business.code, "BILLING_TERMS_INVALID");
  assert.match(!business.ok ? business.message : "", /in the app by the business user/);
});

test("no other role can accept the terms", async () => {
  for (const callerUserType of ["worker", "third_party_business"]) {
    const result = await create(terms().service, { acceptanceRaw: IN_APP, callerUserType });
    assert.equal(!result.ok && result.status, 400, callerUserType);
    assert.equal(!result.ok && result.code, "BILLING_TERMS_INVALID", callerUserType);
    assert.equal(!result.ok && result.message, "Your account cannot accept billing terms.", callerUserType);
  }
});

test("an acceptance of an older version is refused with the current version", async () => {
  const result = await create(terms().service, { acceptanceRaw: { ...IN_APP, termsVersionId: "v1" } });
  assert.equal(!result.ok && result.status, 409);
  assert.equal(!result.ok && result.code, "BILLING_TERMS_OUTDATED");
  assert.deepEqual(!result.ok && result.extra, { currentVersionId: "v2", currentVersionNumber: 2 });
});

test("an acceptance cannot be recorded while SDP has published no terms", async () => {
  const business = await create(terms({ published: null }).service, { acceptanceRaw: IN_APP });
  assert.equal(!business.ok && business.status, 409);
  assert.equal(!business.ok && business.code, "BILLING_TERMS_NOT_PUBLISHED");
  assert.match(!business.ok ? business.message : "", /choose Invoice Separately/);

  const sdp = await create(terms({ published: null }).service, { acceptanceRaw: OFFLINE, callerUserType: "sdp_internal" });
  assert.equal(!sdp.ok && sdp.code, "BILLING_TERMS_NOT_PUBLISHED");
  assert.match(!sdp.ok ? sdp.message : "", /Templates → System Settings/);
});

test("a malformed acceptance is refused", async () => {
  for (const acceptanceRaw of [{ ...IN_APP, accepted: false }, { ...OFFLINE, signerName: "" }, { method: "by_phone" }, "yes"]) {
    const result = await create(terms().service, { acceptanceRaw });
    assert.equal(!result.ok && result.status, 400, JSON.stringify(acceptanceRaw));
    assert.equal(!result.ok && result.code, "BILLING_TERMS_INVALID", JSON.stringify(acceptanceRaw));
  }
});

test("a signed copy must be a file the caller uploaded", async () => {
  const withFile = { ...IN_APP, signedDocumentPath: "/objects/signed-terms" };
  const own = await create(terms({ uploadOwned: true }).service, { acceptanceRaw: withFile });
  assert.equal(own.ok, true);

  const someoneElses = await create(terms({ uploadOwned: false }).service, { acceptanceRaw: withFile });
  assert.equal(!someoneElses.ok && someoneElses.status, 400);
  assert.equal(!someoneElses.ok && someoneElses.code, "BILLING_TERMS_INVALID");

  const noCaller = await create(terms({ uploadOwned: true }).service, { acceptanceRaw: withFile, callerUserId: null });
  assert.equal(!noCaller.ok && noCaller.code, "BILLING_TERMS_INVALID");
});

// ─── SDP billing terms on edit (accept later, or a move into an SDP flow) ────

const update = (
  service: ReturnType<typeof terms>["service"],
  before: { billingMode: string | null; isForClient: boolean | null },
  after: { billingMode?: string | null; isForClient?: boolean | null },
  acceptanceRaw: unknown,
) => service.checkBillingTermsForUpdate({ before, after, acceptanceRaw, callerUserType: "business_user", callerUserId: "u1" });

test("an edit without an acceptance is always allowed", async () => {
  const { service } = terms();
  const result = await update(service, { billingMode: "invoice_separately", isForClient: true }, { billingMode: "auto_invoice", isForClient: true }, undefined);
  assert.deepEqual(result, { ok: true, data: null });
});

test("an edit may carry the acceptance when the contract moves into an SDP flow, or was skipped earlier", async () => {
  const { service } = terms();
  const moved = await update(service, { billingMode: "invoice_separately", isForClient: true }, { billingMode: "invoice_through_platform", isForClient: true }, IN_APP);
  assert.equal(moved.ok && moved.data?.version.id, "v2");
  // Accept later: the body leaves the mode out, so the stored one decides.
  const later = await update(service, { billingMode: "auto_invoice", isForClient: true }, {}, IN_APP);
  assert.equal(later.ok && later.data?.input.method, "in_app");
});

test("an acceptance sent for a contract that does not use the terms is refused", async () => {
  const { service } = terms();
  for (const after of [{ billingMode: "invoice_separately", isForClient: true }, { billingMode: "auto_invoice", isForClient: false }]) {
    const result = await update(service, { billingMode: "auto_invoice", isForClient: true }, after, IN_APP);
    assert.equal(!result.ok && result.status, 400, JSON.stringify(after));
    assert.equal(!result.ok && result.code, "BILLING_TERMS_INVALID", JSON.stringify(after));
  }
});

// ─── Employing entity: SDP, or the business's own approved entity ────────────

const ENTITY = { id: "e1", businessId: "b1", countryId: "uk", status: "approved" };

function employer(
  t: test.TestContext,
  data: Record<string, any>,
  over: Partial<{ entity: Record<string, any> | null; businessId: string | null; countryId: string | null; billingMode: string | null; existingEntityId: string | null }> = {},
) {
  const lookups: string[] = [];
  t.mock.method(businessEntitiesRepository, "getById", async (id: string) => {
    lookups.push(id);
    return (over.entity === undefined ? ENTITY : over.entity ?? undefined) as any;
  });
  const input = {
    data,
    businessId: over.businessId === undefined ? "b1" : over.businessId,
    countryId: over.countryId === undefined ? "uk" : over.countryId,
    billingMode: over.billingMode === undefined ? "invoice_separately" : over.billingMode,
    existingEntityId: over.existingEntityId,
  };
  return { run: () => businessEntitiesService.checkEmployerForContract(input), lookups };
}

test("SDP as employer is the default and clears any entity id sent with it", async (t) => {
  for (const sent of [{}, { employerType: "sdp" }, { employerType: "unknown" }, { employerType: "sdp", businessEntityId: "e1" }]) {
    const data: Record<string, any> = { ...sent };
    const { run, lookups } = employer(t, data);
    assert.equal(await run(), null);
    assert.equal(data.employerType, "sdp");
    assert.equal(data.businessEntityId, null);
    assert.deepEqual(lookups, []);
  }
});

test("the business's approved entity in the contract's country is accepted", async (t) => {
  for (const billingMode of ["invoice_separately", "auto_invoice", "direct", null]) {
    const data = { employerType: "business_entity", businessEntityId: "e1" };
    const { run } = employer(t, data, { billingMode });
    assert.equal(await run(), null, String(billingMode));
    assert.deepEqual(data, { employerType: "business_entity", businessEntityId: "e1" });
  }
});

test("own entity without an entity id, or with an unknown one, is refused", async (t) => {
  const missing = await employer(t, { employerType: "business_entity" }).run();
  assert.equal(missing?.status, 400);
  assert.equal(missing?.body.code, "EMPLOYER_ENTITY_INVALID");

  const unknown = await employer(t, { employerType: "business_entity", businessEntityId: "nope" }, { entity: null }).run();
  assert.equal(unknown?.status, 400);
  assert.equal(unknown?.body.code, "EMPLOYER_ENTITY_INVALID");
});

test("another business's entity is refused", async (t) => {
  const data = { employerType: "business_entity", businessEntityId: "e1" };
  for (const businessId of ["b2", null]) {
    const block = await employer(t, data, { businessId }).run();
    assert.equal(block?.status, 400, String(businessId));
    assert.equal(block?.body.code, "EMPLOYER_ENTITY_INVALID", String(businessId));
    assert.match(block!.body.message, /does not belong to this contract's business/);
  }
});

test("an entity in another country is refused: a UK entity cannot employ for NZ work", async (t) => {
  const data = { employerType: "business_entity", businessEntityId: "e1" };
  for (const countryId of ["nz", null]) {
    const block = await employer(t, data, { countryId }).run();
    assert.equal(block?.status, 400, String(countryId));
    assert.equal(block?.body.code, "EMPLOYER_ENTITY_INVALID", String(countryId));
    assert.match(block!.body.message, /another country/);
  }
});

for (const status of ["pending", "more_info_requested", "rejected", "revoked"]) {
  test(`an entity that is ${status} cannot be used on a new contract`, async (t) => {
    const block = await employer(t, { employerType: "business_entity", businessEntityId: "e1" }, { entity: { ...ENTITY, status } }).run();
    assert.equal(block?.status, 409);
    assert.equal(block?.body.code, "ENTITY_NOT_APPROVED");
  });
}

test("an edit may keep the entity the contract already uses, even after a revoke", async (t) => {
  const data = { employerType: "business_entity", businessEntityId: "e1" };
  const kept = await employer(t, data, { entity: { ...ENTITY, status: "revoked" }, existingEntityId: "e1" }).run();
  assert.equal(kept, null);
  // Moving to a different revoked entity is still refused.
  const moved = await employer(t, data, { entity: { ...ENTITY, status: "revoked" }, existingEntityId: "e0" }).run();
  assert.equal(moved?.body.code, "ENTITY_NOT_APPROVED");
});

test("SDP cannot be billing agent when the business employs the worker", async (t) => {
  const block = await employer(t, { employerType: "business_entity", businessEntityId: "e1" }, { billingMode: "invoice_through_platform" }).run();
  assert.equal(block?.status, 400);
  assert.equal(block?.body.code, "BILLING_MODE_NOT_ALLOWED_FOR_OWN_ENTITY");
  // The same billing mode with SDP as the employer is fine.
  assert.equal(await employer(t, { employerType: "sdp" }, { billingMode: "invoice_through_platform" }).run(), null);
});
