/**
 * Who may decide a submitted timesheet besides the approver named on the contract
 * (`contracts.timesheetApproverRole`). One rule for the server (authorize) and the
 * client (which buttons show). No DB, no React.
 */

const SDP_ADMIN_ROLES = ["sdp_super_admin", "sdp_admin"];
/** Approvers an SDP admin can stand in for. `sdp` needs no override: SDP is the approver. */
const OVERRIDABLE_APPROVERS = ["host_client", "business"];

/**
 * An SDP super admin or admin may approve or reject any timesheet whose approver is the
 * host client or the employing business. That approver is then told by email. Support
 * agents are not covered.
 */
export function canSdpOverrideApproval(
  sdpRole: string | null | undefined,
  approverRole: string | null | undefined,
): boolean {
  return !!approverRole && OVERRIDABLE_APPROVERS.includes(approverRole)
    && !!sdpRole && SDP_ADMIN_ROLES.includes(sdpRole);
}

/** "host client" / "employing business" / "SDP", for sentences. */
export function approverLabel(approverRole: string | null | undefined): string {
  if (approverRole === "host_client") return "host client";
  if (approverRole === "sdp") return "SDP";
  return "employing business";
}

/**
 * Whether the signed-in viewer gets Approve / Reject on a submitted timesheet in the app.
 * `provided` = the row is shown to the viewer as a host client ("Workers Provided to You").
 * The server decides again (modules/timesheet-approval/authorize.ts); this only avoids
 * offering a button that would be refused.
 */
export function canDecideTimesheetInApp(
  viewer: { userType?: string | null; sdpRole?: string | null; provided?: boolean | null },
  approverRole: string | null | undefined,
): boolean {
  if (viewer.userType === "worker") return false;
  const isSdp = viewer.userType === "sdp_internal";
  const provided = !!viewer.provided;
  if (isSdp && !provided && canSdpOverrideApproval(viewer.sdpRole, approverRole)) return true;
  if (!approverRole) return true; // contracts from before the approver field: either side may decide
  if (approverRole === "sdp") return isSdp;
  if (approverRole === "business") return !isSdp && !provided;
  if (approverRole === "host_client") return !isSdp && provided;
  return false;
}

/**
 * Toast text after a decision. `notified` is absent when no email was due (the usual
 * approver decided); otherwise it says whether the approver named by `approverRole` was told.
 */
export function describeTimesheetDecision(
  status: "approved" | "rejected",
  notified?: boolean | null,
  approverRole?: string | null,
): string {
  const base = status === "approved" ? "Timesheet approved." : "Timesheet rejected.";
  if (notified === true) return `${base} The ${approverLabel(approverRole)} was emailed.`;
  if (notified === false) return `${base} The ${approverLabel(approverRole)} could not be emailed.`;
  return base;
}
