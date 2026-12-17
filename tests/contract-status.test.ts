/**
 * Contracts have no SDP review step: the old "pending_sdp_review" status reads, and is
 * saved, as "ready_to_issue".
 * Run: npm test
 */
import assert from "node:assert/strict";
import test from "node:test";
import { getContractStatusLabel, getDerivedContractStatus, normaliseContractStatus } from "../shared/contractHelpers";
import { insertContractSchema } from "../shared/schema";

test("only the old review status is changed", () => {
  assert.equal(normaliseContractStatus("pending_sdp_review"), "ready_to_issue");
  for (const status of ["draft", "ready_to_issue", "pending", "active", "completed", "terminated"]) {
    assert.equal(normaliseContractStatus(status), status);
  }
});

test("an old contract in review shows as ready to issue, and its progress still wins", () => {
  const old = { id: "c1", status: "pending_sdp_review" };
  assert.equal(getDerivedContractStatus(old, []).signatureStatus, "ready_to_issue");
  assert.equal(getDerivedContractStatus({ ...old, emailSentAt: new Date() }, []).signatureStatus, "pending");
  assert.equal(getDerivedContractStatus({ ...old, signedAt: new Date() }, []).signatureStatus, "signed");
  assert.equal(getContractStatusLabel("pending_sdp_review"), "Ready to Issue");
});

test("a browser tab opened before the change cannot save the old status", () => {
  const status = insertContractSchema.shape.status;
  assert.equal(status.parse("pending_sdp_review"), "ready_to_issue");
  assert.equal(status.parse("active"), "active");
  // Missing stays missing, so an edit that omits it keeps the stored status.
  assert.equal(status.parse(undefined), undefined);
  assert.equal(status.safeParse("nonsense").success, false);
});
