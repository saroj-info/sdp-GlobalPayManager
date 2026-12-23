/** Leave requests. */
import { sdpCanAccessAny } from "../../lib/agentScope";
import { pick } from "../../lib/fields";
import { fail, ok, type Result } from "../../lib/result";
import { storage } from "../../storage";
import { isWorkerLinkedToBusiness } from "../workforce/associations";
import { isBusinessAuthorizedForLeave } from "./access";

// Leave request routes
export async function listLeaveRequests({ actor }: { actor: any }): Promise<Result> {
  const userId = actor?.id;
  const userType = actor?.userType;
  
  if (userType === 'worker') {
    // Workers see their own leave requests
    const worker = await storage.getWorkerByUserId(userId);
    if (!worker) {
      return fail(404, { message: "Worker profile not found" });
    }
    const leaveRequests = await storage.getLeaveRequestsByWorker(worker.id);
    return ok(leaveRequests);
  }
  
  if (userType === 'sdp_internal') {
    // SDP internal users can see all leave requests
    const allLeaveRequests = (await storage.getAllLeaveRequests()).filter((lr: any) => sdpCanAccessAny(actor, lr.businessId));
    return ok(allLeaveRequests);
  }
  
  const business = await storage.getPrimaryBusinessForUser(userId);

  if (!business) {
    return fail(404, { message: "Business not found" });
  }

  // A business may be the employing business AND/OR the host client. We
  // combine both buckets so a host-client business owner sees leave for
  // workers placed at them via contracts, and dedupe by row id in case
  // the same row qualifies via both paths.
  const [ownLeaves, hostClientLeaves] = await Promise.all([
    storage.getLeaveRequestsByBusiness(business.id),
    storage.getLeaveRequestsForHostClient(business.id),
  ]);
  const seen = new Set<string>();
  const merged = [...ownLeaves, ...hostClientLeaves].filter((lr: any) => {
    if (seen.has(lr.id)) return false;
    seen.add(lr.id);
    return true;
  });
  return ok(merged);
}

export async function createLeaveRequest({ actor, body: input }: { actor: any; body: any }): Promise<Result> {
  const userId = actor?.id;
  const userType = actor?.userType;

  // Coerce date fields. The client sends "YYYY-MM-DD" strings from the
  // <input type="date">; drizzle's timestamp adapter calls .toISOString()
  // on the value and crashes if it's still a string.
  const body: any = pick(input, ['contractId', 'workerId', 'businessId', 'leaveType', 'startDate', 'endDate', 'totalDays', 'reason']);
  if (body.totalDays !== undefined) body.totalDays = String(body.totalDays);
  if (typeof body.startDate === 'string') body.startDate = new Date(body.startDate);
  if (typeof body.endDate === 'string') body.endDate = new Date(body.endDate);

  if (userType === 'worker') {
    // Workers can create their own leave requests
    const worker = await storage.getWorkerByUserId(userId);
    if (!worker) {
      return fail(404, { message: "Worker profile not found" });
    }

    // Leave belongs to the CONTRACT's business, not the worker's home.
    // Shared workers hold contracts across multiple businesses; using
    // worker.businessId would file the leave under SDP even when it's
    // taken against a customer contract.
    const requestedContractId = body.contractId;
    const workerContracts = await storage.getContractsByWorker(worker.id);
    const activeContracts = workerContracts.filter((c: any) => c.status === 'active');

    let scopeContract: any | undefined;
    if (requestedContractId) {
      scopeContract = activeContracts.find((c: any) => c.id === requestedContractId);
      if (!scopeContract) {
        return fail(400, { message: "The specified contract is not active for this worker" });
      }
    } else if (activeContracts.length === 1) {
      scopeContract = activeContracts[0];
    } else if (activeContracts.length === 0) {
      return fail(400, { message: "No active contract found for worker" });
    } else {
      return fail(400, {
        message: "Multiple active contracts — include contractId in the request to say which business the leave is against.",
      });
    }

    // contractId is not a leave_requests column today (leave is
    // worker-scoped in the schema); strip it from body before insert.
    const { contractId: _stripContractId, ...leaveBody } = body;
    const leaveRequestData = {
      ...leaveBody,
      workerId: worker.id,
      businessId: scopeContract.businessId,
    };

    const leaveRequest = await storage.createLeaveRequest(leaveRequestData);
    return ok(leaveRequest);
  } else {
    // On behalf of a worker: the business must be the caller's (or in the
    // SDP user's scope) and must employ the worker or hold a contract with them.
    const { contractId: _contractId, ...leaveBody } = body;
    const ownBusiness = userType === 'business_user' ? await storage.getPrimaryBusinessForUser(userId) : null;
    const worker = leaveBody.workerId ? await storage.getWorkerById(leaveBody.workerId) : undefined;
    const businessId = userType === 'business_user' ? ownBusiness?.id : leaveBody.businessId;
    const allowed = !!worker && !!businessId
      && (userType === 'business_user' || (userType === 'sdp_internal' && sdpCanAccessAny(actor, businessId)))
      && (worker.businessId === businessId
        || await isWorkerLinkedToBusiness(worker.id, businessId)
        || (await storage.getContractsByWorker(worker.id)).some((c: any) => c.businessId === businessId));
    if (!allowed) return fail(403, { message: "You cannot create leave for this worker" });
    const leaveRequest = await storage.createLeaveRequest({ ...leaveBody, businessId });
    return ok(leaveRequest);
  }
}

export async function decideLeaveRequest({ params, body, actor }: { params: Record<string, string>; body: any; actor: any }): Promise<Result> {
  const { id } = params;
  const { status, rejectionReason } = body;
  const userId = actor?.id;
  const userType = actor?.userType;

  if (!['approved', 'rejected', 'cancelled'].includes(status)) {
    return fail(400, { message: "Invalid status" });
  }

  const existing = await storage.getLeaveRequestById(id);
  if (!existing) return fail(404, { message: "Leave request not found" });

  // Approve/reject is for the business or SDP only — workers can't action
  // their own leave. A business user qualifies as either the employing
  // business or the host client where the worker is placed.
  if (userType === 'business_user') {
    const ok = await isBusinessAuthorizedForLeave(userId, existing);
    if (!ok) return fail(403, { message: "Unauthorized to action this leave request" });
  } else if (userType !== 'sdp_internal' || !sdpCanAccessAny(actor, existing.businessId)) {
    return fail(403, { message: "Unauthorized" });
  }

  await storage.updateLeaveRequestStatus(id, status, userId, rejectionReason);
  return ok({ message: "Leave request status updated successfully" });
}

// Edit a leave request (only allowed while it's in `pending` status).
// - workers can edit their own requests
// - business users can edit requests for their workers
// - SDP internal can edit any
export async function updateLeaveRequest({ params, actor, body }: { params: Record<string, string>; actor: any; body: any }): Promise<Result> {
  const { id } = params;
  const userId = actor?.id;
  const userType = actor?.userType;

  const existing = await storage.getLeaveRequestById(id);
  if (!existing) return fail(404, { message: "Leave request not found" });
  if (existing.status !== 'pending') {
    return fail(400, { message: "Only pending leave requests can be edited" });
  }

  // Authorization
  if (userType === 'worker') {
    const worker = await storage.getWorkerByUserId(userId);
    if (!worker || existing.workerId !== worker.id) {
      return fail(403, { message: "Unauthorized to edit this leave request" });
    }
  } else if (userType === 'business_user') {
    const ok = await isBusinessAuthorizedForLeave(userId, existing);
    if (!ok) return fail(403, { message: "Unauthorized to edit this leave request" });
  } else if (userType !== 'sdp_internal' || !sdpCanAccessAny(actor, existing.businessId)) {
    return fail(403, { message: "Unauthorized" });
  }

  // Whitelist editable fields + coerce date strings to Date objects (drizzle's
  // timestamp adapter crashes on raw strings).
  const updates: any = {};
  if (body.leaveType !== undefined) updates.leaveType = body.leaveType;
  if (body.reason !== undefined) updates.reason = body.reason;
  if (body.totalDays !== undefined) updates.totalDays = String(body.totalDays);
  if (body.startDate !== undefined) {
    updates.startDate = typeof body.startDate === 'string' ? new Date(body.startDate) : body.startDate;
  }
  if (body.endDate !== undefined) {
    updates.endDate = typeof body.endDate === 'string' ? new Date(body.endDate) : body.endDate;
  }

  const updated = await storage.updateLeaveRequest(id, updates);
  return ok(updated);
}
