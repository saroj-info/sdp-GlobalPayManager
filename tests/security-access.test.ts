/** Who may do what, and which fields may leave the server. Run: npm test */
import assert from "node:assert/strict";
import test from "node:test";
import { and, eq, inArray } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { contracts } from "../shared/schema";
import { contractForViewer, contractViewer, sdpInvoiceInScope, viewerAllows, withoutClientBilling } from "../server/lib/access";
import { filterBusinessesForSdp, isSdpAdmin, sdpBusinessIds, sdpCanAccessAny } from "../server/lib/agentScope";
import { pick, stripContractControlFields } from "../server/lib/fields";
import { toPublicUser } from "../server/lib/publicUser";
import { canManageSdpRole, checkSdpUserUpdate, updateSdpUserSchema } from "../server/lib/sdpUsers";

const sdp = (sdpRole: string | null, accessibleBusinessIds: string[] | null = []) => ({ userType: "sdp_internal", sdpRole, accessibleBusinessIds });
const contract = { businessId: "A", workerId: "w1", customerBusinessId: "H" };

test("an SDP agent with no assigned businesses reaches none; admins reach all", () => {
  assert.equal(sdpBusinessIds(sdp("sdp_admin")), null);
  assert.deepEqual(sdpBusinessIds(sdp("sdp_agent")), []);
  assert.deepEqual(sdpBusinessIds(sdp("sdp_agent", null)), []);
  assert.deepEqual(sdpBusinessIds(sdp(null, ["A"])), ["A"]);
  assert.equal(sdpCanAccessAny(sdp("sdp_agent"), "A"), false);
  assert.equal(sdpCanAccessAny(sdp("sdp_agent", ["A"]), null, "A"), true);
  assert.equal(sdpInvoiceInScope(sdp("sdp_agent", ["A"]), { toBusinessId: "B" }), false);
  const rows = [{ id: "A" }, { id: "h", parentBusinessId: "A" }, { id: "B" }];
  assert.deepEqual(filterBusinessesForSdp(sdp("sdp_agent", ["A"]), rows).map((r) => r.id), ["A", "h"]);
});

test("an SDP role counts only while SDP is the active role", () => {
  assert.equal(isSdpAdmin({ ...sdp("sdp_admin"), activeRole: "worker" }), false);
  assert.deepEqual(sdpBusinessIds({ ...sdp("sdp_admin"), activeRole: "business_user" }), []);
});

test("an empty business list matches no rows in SQL", () => {
  const { sql } = new PgDialect().sqlToQuery(and(eq(contracts.status, "active"), inArray(contracts.businessId, []))!);
  assert.match(sql, /and false/);
});

test("contract access follows the caller's relation to that contract", () => {
  const biz = { userType: "business_user" };
  assert.equal(contractViewer(biz, contract, { businessId: "A" }), "employer");
  assert.equal(contractViewer(biz, contract, { businessId: "H" }), "host_client");
  assert.equal(contractViewer(biz, contract, { businessId: "B" }), null);
  assert.equal(contractViewer(biz, { ...contract, customerBusinessId: null }, { businessId: null }), null);
  assert.equal(contractViewer({ userType: "worker" }, contract, { workerId: "w1" }), "worker");
  assert.equal(contractViewer({ userType: "worker" }, contract, { workerId: "w2" }), null);
  assert.equal(contractViewer(sdp("sdp_agent"), contract, {}), null);
  assert.equal(contractViewer({ userType: "third_party_business" }, contract, { businessId: "A" }), null);

  assert.equal(viewerAllows("worker", "read"), true);
  for (const access of ["read_internal", "write", "sdp"] as const) {
    assert.equal(viewerAllows("worker", access), false);
    assert.equal(viewerAllows("host_client", access), false);
    assert.equal(viewerAllows(null, access), false);
  }
  assert.equal(viewerAllows("employer", "write"), true);
  assert.equal(viewerAllows("employer", "sdp"), false);
});

test("client billing never reaches a worker, and the signing token reaches nobody", () => {
  const full = { rate: "50", customerBillingRate: "99", customerBillingRateType: "hourly", fixedBillingAmount: "1", billingLines: [1], isForClient: true, signingToken: "sha256:x", rateLines: [{ rate: "50", clientRate: "99" }] };
  const worker: any = contractForViewer(full, "worker");
  assert.deepEqual(worker, { rate: "50", customerBillingRateType: "hourly", isForClient: true, signingToken: "issued", rateLines: [{ rate: "50" }] });
  assert.equal("customerBillingRate" in withoutClientBilling(full), false);
  const employer: any = contractForViewer(full, "employer");
  assert.equal(employer.customerBillingRate, "99");
  assert.equal("billingLines" in employer, false);
  assert.equal("customerBillingRate" in contractForViewer({ ...full, isForClient: false }, "employer"), false);
  assert.equal((contractForViewer(full, "sdp") as any).signingToken, "issued");
  assert.equal(full.signingToken, "sha256:x");
});

test("a request body sets only the fields a route lists", () => {
  assert.deepEqual(pick({ a: 1, businessId: "B", b: undefined }, ["a", "b", "toString"]), { a: 1 });
  assert.deepEqual(pick(null, ["a"]), {});
  assert.deepEqual(stripContractControlFields({ rate: "1", signedAt: "x", signingToken: "x", signatureText: "x", status: "active" } as any), { rate: "1" });
  assert.deepEqual(stripContractControlFields({ status: "draft" }), { status: "draft" });
});

test("a user row leaves the server without its secrets", () => {
  const out = toPublicUser({ id: "1", email: "a@b.c", passwordHash: "h", passwordResetToken: "t", emailVerificationToken: "t", pendingEmailTokenHash: "t", tokenVersion: 3 });
  assert.deepEqual(out, { id: "1", email: "a@b.c" });
});

test("SDP users: nobody manages or grants a role at or above their own", () => {
  assert.equal(canManageSdpRole("sdp_agent", "sdp_agent"), false);
  assert.equal(canManageSdpRole("sdp_admin", "sdp_admin"), false);
  assert.equal(canManageSdpRole("sdp_admin", null), false);
  assert.equal(canManageSdpRole("sdp_admin", "sdp_agent"), true);
  const admin = { id: "1", sdpRole: "sdp_admin" }, agent = { id: "2", sdpRole: "sdp_agent" }, root = { id: "3", sdpRole: "sdp_super_admin" };
  assert.ok(checkSdpUserUpdate(admin, agent, { sdpRole: "sdp_admin" }));
  assert.ok(checkSdpUserUpdate(root, root, { isActive: false }));
  assert.equal(checkSdpUserUpdate(admin, agent, { accessibleBusinessIds: ["A"] }), null);
  for (const key of ["passwordHash", "email", "userType", "tokenVersion"]) assert.equal(updateSdpUserSchema.safeParse({ [key]: "x" }).success, false, key);
});
