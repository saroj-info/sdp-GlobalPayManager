/**
 * Who may decide a timesheet besides the approver named on the contract.
 * Run: npm test
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  approverLabel,
  canDecideTimesheetInApp,
  canSdpOverrideApproval,
  describeTimesheetDecision,
} from "../shared/timesheetApproval";

test("SDP super admin and admin may decide a timesheet approved by the host client or the business", () => {
  for (const role of ["sdp_super_admin", "sdp_admin"]) {
    assert.equal(canSdpOverrideApproval(role, "host_client"), true, `${role} / host_client`);
    assert.equal(canSdpOverrideApproval(role, "business"), true, `${role} / business`);
  }
});

test("support agents are not covered, and SDP-approved or older contracts need no override", () => {
  for (const approver of ["host_client", "business"]) {
    assert.equal(canSdpOverrideApproval("sdp_agent", approver), false);
    assert.equal(canSdpOverrideApproval(null, approver), false);
    assert.equal(canSdpOverrideApproval(undefined, approver), false);
  }
  for (const approver of ["sdp", null, undefined, ""]) {
    assert.equal(canSdpOverrideApproval("sdp_super_admin", approver), false, `approver ${approver}`);
  }
});

test("the buttons show only to someone the server accepts", () => {
  const admin = { userType: "sdp_internal", sdpRole: "sdp_admin" };
  const agent = { userType: "sdp_internal", sdpRole: "sdp_agent" };
  const business = { userType: "business_user" };
  const hostClient = { userType: "business_user", provided: true };

  for (const approver of ["host_client", "business", "sdp", null]) {
    assert.equal(canDecideTimesheetInApp(admin, approver), true, `admin / ${approver}`);
    assert.equal(canDecideTimesheetInApp({ userType: "worker" }, approver), false, `worker / ${approver}`);
  }
  assert.equal(canDecideTimesheetInApp(agent, "sdp"), true);
  assert.equal(canDecideTimesheetInApp(agent, "business"), false);
  assert.equal(canDecideTimesheetInApp(agent, "host_client"), false);

  assert.equal(canDecideTimesheetInApp(business, "business"), true);
  assert.equal(canDecideTimesheetInApp(business, "host_client"), false);
  assert.equal(canDecideTimesheetInApp(business, "sdp"), false);
  assert.equal(canDecideTimesheetInApp(hostClient, "host_client"), true);
  assert.equal(canDecideTimesheetInApp(hostClient, "business"), false);
});

test("the toast names who was emailed", () => {
  assert.equal(describeTimesheetDecision("approved"), "Timesheet approved.");
  assert.equal(describeTimesheetDecision("approved", true, "host_client"), "Timesheet approved. The host client was emailed.");
  assert.equal(describeTimesheetDecision("approved", true, "business"), "Timesheet approved. The employing business was emailed.");
  assert.equal(describeTimesheetDecision("rejected", false, "business"), "Timesheet rejected. The employing business could not be emailed.");
  assert.equal(approverLabel("sdp"), "SDP");
});
