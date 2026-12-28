/**
 * Emails sent after a timesheet decision. Best effort: a failure here never changes
 * the decision that was already saved.
 */

import { logError } from "../../lib/logger";
import { storage } from "../../storage";
import { emailService, getEmailBaseUrl } from "../../emailService";
import { summarizeForApprover } from "./tokens";

/** The contact of whoever normally approves this contract's timesheets (host client or employing business). */
async function resolveUsualApprover(contract: any): Promise<{ email: string | null; name: string }> {
  if (contract.timesheetApproverRole === "host_client") {
    const hostClient: any = contract.customerBusinessId
      ? await storage.getBusinessById(contract.customerBusinessId)
      : null;
    return {
      email: hostClient?.contactEmail || contract.clientContactEmail || null,
      name: hostClient?.contactName || hostClient?.name || contract.clientName || "Host Client",
    };
  }
  // Employing business: its contact email, else its owner's (the same choice the submit email makes).
  const business: any = contract.businessId ? await storage.getBusinessById(contract.businessId) : null;
  if (!business) return { email: null, name: "Approver" };
  if (business.contactEmail) return { email: business.contactEmail, name: business.contactName || business.name || "Approver" };
  const owner: any = business.ownerId ? await storage.getUser(business.ownerId) : null;
  return { email: owner?.email || null, name: business.contactName || owner?.firstName || business.name || "Approver" };
}

/**
 * An SDP admin decided a timesheet that the host client or the employing business normally
 * approves: tell that approver. Returns whether the email went out (false: no address, or
 * the send failed).
 */
export async function notifyApproverOfSdpDecision(args: {
  timesheet: any;
  contract: any;
  decision: "approved" | "rejected";
  rejectionReason?: string | null;
}): Promise<boolean> {
  const { timesheet, contract, decision, rejectionReason } = args;
  const approverRole = contract.timesheetApproverRole || "business";
  try {
    const approver = await resolveUsualApprover(contract);
    if (!approver.email) {
      console.warn(`[timesheet-approval] no ${approverRole} email for timesheet ${timesheet.id}; SDP ${decision} notice not sent`);
      return false;
    }

    const worker: any = timesheet.worker ?? (timesheet.workerId ? await storage.getWorkerById(timesheet.workerId) : null);
    const workerName = worker ? `${worker.firstName || ""} ${worker.lastName || ""}`.trim() || "A worker" : "A worker";
    const roleTitle: any = !contract.contractName && !contract.customRoleTitle && contract.roleTitleId
      ? await storage.getRoleTitle(contract.roleTitleId).catch(() => null)
      : null;
    const contractLabel = contract.contractName || contract.customRoleTitle || roleTitle?.title || "Contract";
    const summary = summarizeForApprover(timesheet, contract, worker);

    const sent = await emailService.sendTimesheetDecidedBySdpEmail({
      to: approver.email,
      recipientName: approver.name,
      workerName,
      contractLabel,
      periodStart: timesheet.periodStart,
      periodEnd: timesheet.periodEnd,
      totalLabel: summary.totals.label,
      decision,
      rejectionReason: rejectionReason ?? null,
      reviewLink: `${getEmailBaseUrl()}/timesheets?open=${timesheet.id}`,
      rows: summary.rows,
    });
    console.log(`[timesheet-approval] SDP ${decision} notice ${sent ? "sent" : "NOT sent"} to the ${approverRole} for timesheet ${timesheet.id}`);
    return sent;
  } catch (err: any) {
    logError(`[timesheet-approval] SDP ${decision} notice failed for timesheet ${timesheet.id}`, err);
    return false;
  }
}
