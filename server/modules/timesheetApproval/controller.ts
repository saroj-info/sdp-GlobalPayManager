/** Request handlers; the URLs and access checks are in routes.ts. */
import { sendError, sendFailure } from "../../lib/result";
import { handle } from "../../middleware/errorHandler";
import { processStatusUpdate } from "./service";
import { lookupApprovalToken, summarizeForApprover } from "./tokens";

export const updateTimesheetStatus = handle("Failed to update timesheet status", async (req, res) => {
  const userId = req.user?.id;
  const userType = req.user?.userType;
  if (!userId) return sendError(res, 401, { message: "Unauthorized" });

  const { id } = req.params;
  const { status, rejectionReason } = req.body ?? {};
  if (!id || !status) {
    return sendError(res, 400, { message: "Timesheet id and status are required" });
  }

  const result = await processStatusUpdate({
    timesheetId: id,
    status,
    rejectionReason,
    user: {
      id: userId,
      userType,
      activeRole: req.user?.activeRole,
      availableRoles: req.user?.availableRoles,
      sdpRole: req.user?.sdpRole ?? null,
      accessibleBusinessIds: req.user?.accessibleBusinessIds ?? [],
    },
  });

  if (!result.ok) return sendFailure(res, result);
  return res.json({
    message: "Timesheet status updated successfully",
    // Present only when an SDP admin decided in place of the usual approver.
    ...(result.approverNotified === undefined
      ? {}
      : { approverNotified: result.approverNotified, approverRole: result.approverRole }),
  });
});

// ── Email link: look up (public, read-only) ────────────────────────────────
export const getApprovalLink = handle("Could not load this approval link", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const found = await lookupApprovalToken(String(req.params.token || ""));
  if (found.state === "invalid") {
    return sendError(res, 404, { state: "invalid", code: found.code, message: found.message });
  }
  const summary = summarizeForApprover(found.timesheet, found.contract, found.worker);
  return res.json({
    state: found.state,
    code: found.ok ? undefined : found.code,
    message: found.ok ? undefined : found.message,
    timesheetId: found.timesheet.id,
    approverRole: found.token.approverRole,
    expiresAt: found.token.expiresAt,
    usedAction: found.token.usedAction ?? null,
    usedAt: found.token.usedAt ?? null,
    summary,
  });
});

// ── Email link: decide (public, the confirm click) ─────────────────────────
export const decideByApprovalLink = handle("Could not record your decision. Please try again or sign in to SDP Global Pay.", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const { action, rejectionReason } = req.body ?? {};
  if (action !== "approve" && action !== "reject") {
    return sendError(res, 400, { code: "INVALID_ACTION", message: "Action must be 'approve' or 'reject'." });
  }
  const reason = typeof rejectionReason === "string" ? rejectionReason.trim() : "";
  if (action === "reject" && !reason) {
    return sendError(res, 400, { code: "REJECTION_REASON_REQUIRED", message: "Please give a reason for rejecting this timesheet." });
  }

  const found = await lookupApprovalToken(String(req.params.token || ""));
  if (!found.ok) {
    const extra = found.state === "invalid"
      ? {}
      : { timesheetId: found.timesheet.id, usedAction: found.token.usedAction ?? null, usedAt: found.token.usedAt ?? null };
    return sendError(res, found.status, { state: found.state, code: found.code, message: found.message, ...extra });
  }

  const status = action === "approve" ? "approved" : "rejected";
  const result = await processStatusUpdate({
    timesheetId: found.timesheet.id,
    status,
    rejectionReason: reason || undefined,
    actor: { kind: "email_link", token: found.token },
  });
  if (!result.ok) return sendFailure(res, result);
  return res.json({
    message: status === "approved" ? "Timesheet approved." : "Timesheet rejected.",
    action: status,
    timesheetId: found.timesheet.id,
  });
});
