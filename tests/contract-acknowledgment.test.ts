/**
 * Recording a contract acknowledgment on behalf of the worker: the shared rules and the
 * service with fake dependencies (no database).
 * Run: npm test
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createContractLifecycleService } from "../server/modules/contractLifecycle";
import {
  addDays,
  canRecordAcknowledgment,
  recordAcknowledgmentSchema,
  todayDay,
  withoutAcknowledgmentNote,
} from "../shared/contractLifecycle";

const SDP = { id: "sdp-1", userType: "sdp_internal" };
const OWNER = { id: "owner-1", userType: "business_user" };
const OTHER = { id: "other-1", userType: "business_user" };
const WORKER = { id: "worker-user", userType: "worker" };
const BODY = { acknowledgedBy: " Jane Doe ", acknowledgedOn: "2026-12-12", note: "Signed copy received by email" };
const NOW = new Date("2026-12-16T05:00:00.000Z");

const baseContract = {
  id: "c1",
  businessId: "b1",
  workerId: "w1",
  contractName: "Analyst",
  signingMode: "acknowledgment",
  status: "pending",
  signedAt: null,
};

function setup(overrides: Record<string, unknown> = {}, opts: { lostRace?: boolean; email?: "ok" | "false" | "throws"; workerEmail?: string | null } = {}) {
  const contract = { ...baseContract, ...overrides };
  const calls = { updates: [] as any[], logs: [] as any[], emails: [] as any[] };
  const deps = {
    getContract: async (id: string) => (id === "c1" ? contract : undefined),
    getPrimaryBusinessForUser: async (id: string) =>
      id === OWNER.id ? { id: "b1", name: "Acme" } : { id: "b2", name: "Other" },
    getBusinessById: async () => ({ id: "b1", name: "Acme" }),
    getWorkerById: async () => ({ id: "w1", firstName: "Jane", lastName: "Doe", email: opts.workerEmail === undefined ? "jane@example.test" : opts.workerEmail }),
    getUser: async (id: string) => ({ id, firstName: "Sam", lastName: "Lee", email: "sam@example.test" }),
    recordAcknowledgmentIfUnsigned: async (id: string, values: any) => {
      calls.updates.push({ id, values });
      return opts.lostRace ? undefined : { ...contract, ...values };
    },
    logContractChanges: async (p: any) => { calls.logs.push(p); },
    sendAcknowledgmentRecordedEmail: async (p: any) => {
      calls.emails.push(p);
      if (opts.email === "throws") throw new Error("smtp down");
      return opts.email !== "false";
    },
    now: () => NOW,
  };
  return { service: createContractLifecycleService(deps as any), calls };
}

test("the form needs a name, a date that is not in the future and a note", () => {
  assert.equal(recordAcknowledgmentSchema.parse(BODY).acknowledgedBy, "Jane Doe");
  assert.equal(recordAcknowledgmentSchema.safeParse({ ...BODY, acknowledgedBy: " " }).success, false);
  assert.equal(recordAcknowledgmentSchema.safeParse({ ...BODY, note: "  " }).success, false);
  assert.equal(recordAcknowledgmentSchema.safeParse({ ...BODY, acknowledgedOn: "12/12/2026" }).success, false);
  assert.equal(recordAcknowledgmentSchema.safeParse({ ...BODY, acknowledgedOn: "2026-02-31" }).success, false);
  // The server runs in UTC: a user ahead of it may already be on the next calendar day.
  assert.equal(recordAcknowledgmentSchema.safeParse({ ...BODY, acknowledgedOn: addDays(todayDay(), 1) }).success, true);
  assert.equal(recordAcknowledgmentSchema.safeParse({ ...BODY, acknowledgedOn: addDays(todayDay(), 2) }).success, false);
});

test("who may record, and on which contracts", () => {
  assert.equal(canRecordAcknowledgment(SDP, baseContract), true);
  assert.equal(canRecordAcknowledgment(OWNER, baseContract), true);
  assert.equal(canRecordAcknowledgment(WORKER, baseContract), false);
  assert.equal(canRecordAcknowledgment(OWNER, { ...baseContract, readOnly: true }), false);
  assert.equal(canRecordAcknowledgment(SDP, { ...baseContract, signingMode: "electronic" }), false);
  assert.equal(canRecordAcknowledgment(SDP, { ...baseContract, signedAt: NOW }), false);
  assert.equal(canRecordAcknowledgment(SDP, { ...baseContract, status: "terminated" }), false);
  assert.equal(canRecordAcknowledgment(SDP, { ...baseContract, status: "pending_sdp_review" }), true);
  assert.equal(canRecordAcknowledgment(OWNER, { ...baseContract, status: "pending_sdp_review" }), false);
});

test("the internal note is removed for workers and host clients", () => {
  const row = withoutAcknowledgmentNote({ id: "c1", signedVia: "on_behalf", signedOnBehalfNote: "x", signedOnBehalfByUserId: "u" });
  assert.deepEqual(row, { id: "c1", signedVia: "on_behalf" });
});

test("SDP records it: the contract is signed, logged and the worker is told", async () => {
  const { service, calls } = setup({ status: "pending_sdp_review" });
  const result = await service.recordAcknowledgment(SDP, "c1", BODY);
  assert.equal(result.ok, true);
  assert.equal(result.ok && result.data.emailSent, true);
  assert.deepEqual(calls.updates[0], {
    id: "c1",
    values: {
      signedAt: NOW,
      signatureText: "Jane Doe",
      signedVia: "on_behalf",
      signedOnBehalfByUserId: "sdp-1",
      signedOnBehalfByName: "Sam Lee (SDP Global Pay)",
      signedOnBehalfDate: new Date("2026-12-12T00:00:00.000Z"),
      signedOnBehalfNote: "Signed copy received by email",
    },
  });
  // A host client can read the change history, so the note stays out of it.
  assert.deepEqual(calls.logs[0].after, { acknowledgmentRecorded: "Jane Doe on 2026-12-12" });
  assert.equal(calls.logs[0].changedBy, "sdp-1");
  assert.equal(calls.emails[0].to, "jane@example.test");
  assert.equal(calls.emails[0].recordedBy, "SDP Global Pay");
});

test("the employing business records it on its own contract", async () => {
  const { service, calls } = setup();
  const result = await service.recordAcknowledgment(OWNER, "c1", BODY);
  assert.equal(result.ok, true);
  assert.equal(calls.updates[0].values.signedOnBehalfByName, "Sam Lee (Acme)");
  assert.equal(calls.emails[0].recordedBy, "Acme");
});

const refused: Array<[string, any, Record<string, unknown>, any, number, string]> = [
  ["another business", OTHER, {}, BODY, 403, "NOT_AUTHORIZED"],
  ["a worker", WORKER, {}, BODY, 403, "NOT_AUTHORIZED"],
  ["an electronic contract", SDP, { signingMode: "electronic" }, BODY, 400, "ACKNOWLEDGMENT_NOT_APPLICABLE"],
  ["an acknowledged contract", SDP, { signedAt: NOW }, BODY, 409, "CONTRACT_ALREADY_ACKNOWLEDGED"],
  ["a terminated contract", SDP, { status: "terminated" }, BODY, 409, "CONTRACT_TERMINATED"],
  ["a business while SDP reviews", OWNER, { status: "pending_sdp_review" }, BODY, 409, "CONTRACT_PENDING_SDP_REVIEW"],
  ["a missing note", SDP, {}, { ...BODY, note: "" }, 400, "ACKNOWLEDGMENT_INVALID"],
];
for (const [name, user, overrides, body, status, code] of refused) {
  test(`refused: ${name}`, async () => {
    const { service, calls } = setup(overrides);
    const result = await service.recordAcknowledgment(user, "c1", body);
    assert.equal(result.ok, false);
    assert.equal(!result.ok && result.status, status);
    assert.equal(!result.ok && result.code, code);
    assert.equal(calls.updates.length, 0);
    assert.equal(calls.emails.length, 0);
  });
}

test("an unknown contract is 404", async () => {
  const result = await setup().service.recordAcknowledgment(SDP, "nope", BODY);
  assert.equal(!result.ok && result.status, 404);
});

test("the worker acknowledged at the same moment: nothing is logged or emailed", async () => {
  const { service, calls } = setup({}, { lostRace: true });
  const result = await service.recordAcknowledgment(SDP, "c1", BODY);
  assert.equal(!result.ok && result.code, "CONTRACT_ALREADY_ACKNOWLEDGED");
  assert.equal(calls.logs.length + calls.emails.length, 0);
});

for (const opts of [{ email: "false" }, { email: "throws" }, { workerEmail: null }] as const) {
  test(`still recorded when the email is not sent (${JSON.stringify(opts)})`, async () => {
    const result = await setup({}, opts).service.recordAcknowledgment(SDP, "c1", BODY);
    assert.equal(result.ok && result.data.emailSent, false);
  });
}
