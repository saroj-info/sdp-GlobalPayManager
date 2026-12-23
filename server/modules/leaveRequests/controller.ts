/** Leave requests. */
import type { Response } from "express";
import { sdpCanAccessAny } from "../../lib/agentScope";
import { pick } from "../../lib/fields";
import { storage } from "../../storage";
import { isWorkerLinkedToBusiness } from "../workforce/associations";
import { isBusinessAuthorizedForLeave } from "./access";

// Leave request routes
export async function listLeaveRequests(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const userType = req.user?.userType;
    
    if (userType === 'worker') {
      // Workers see their own leave requests
      const worker = await storage.getWorkerByUserId(userId);
      if (!worker) {
        return res.status(404).json({ message: "Worker profile not found" });
      }
      const leaveRequests = await storage.getLeaveRequestsByWorker(worker.id);
      res.json(leaveRequests);
      return;
    }
    
    if (userType === 'sdp_internal') {
      // SDP internal users can see all leave requests
      const allLeaveRequests = (await storage.getAllLeaveRequests()).filter((lr: any) => sdpCanAccessAny(req.user, lr.businessId));
      res.json(allLeaveRequests);
      return;
    }
    
    const business = await storage.getPrimaryBusinessForUser(userId);

    if (!business) {
      return res.status(404).json({ message: "Business not found" });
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
    res.json(merged);
  } catch (error: any) {
    console.error("Error fetching leave requests:", error);
    res.status(500).json({ message: "Failed to fetch leave requests" });
  }
}

export async function createLeaveRequest(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const userType = req.user?.userType;

    // Coerce date fields. The client sends "YYYY-MM-DD" strings from the
    // <input type="date">; drizzle's timestamp adapter calls .toISOString()
    // on the value and crashes if it's still a string.
    const body: any = pick(req.body, ['contractId', 'workerId', 'businessId', 'leaveType', 'startDate', 'endDate', 'totalDays', 'reason']);
    if (body.totalDays !== undefined) body.totalDays = String(body.totalDays);
    if (typeof body.startDate === 'string') body.startDate = new Date(body.startDate);
    if (typeof body.endDate === 'string') body.endDate = new Date(body.endDate);

    if (userType === 'worker') {
      // Workers can create their own leave requests
      const worker = await storage.getWorkerByUserId(userId);
      if (!worker) {
        return res.status(404).json({ message: "Worker profile not found" });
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
          return res.status(400).json({ message: "The specified contract is not active for this worker" });
        }
      } else if (activeContracts.length === 1) {
        scopeContract = activeContracts[0];
      } else if (activeContracts.length === 0) {
        return res.status(400).json({ message: "No active contract found for worker" });
      } else {
        return res.status(400).json({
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
      res.json(leaveRequest);
    } else {
      // On behalf of a worker: the business must be the caller's (or in the
      // SDP user's scope) and must employ the worker or hold a contract with them.
      const { contractId: _contractId, ...leaveBody } = body;
      const ownBusiness = userType === 'business_user' ? await storage.getPrimaryBusinessForUser(userId) : null;
      const worker = leaveBody.workerId ? await storage.getWorkerById(leaveBody.workerId) : undefined;
      const businessId = userType === 'business_user' ? ownBusiness?.id : leaveBody.businessId;
      const allowed = !!worker && !!businessId
        && (userType === 'business_user' || (userType === 'sdp_internal' && sdpCanAccessAny(req.user, businessId)))
        && (worker.businessId === businessId
          || await isWorkerLinkedToBusiness(worker.id, businessId)
          || (await storage.getContractsByWorker(worker.id)).some((c: any) => c.businessId === businessId));
      if (!allowed) return res.status(403).json({ message: "You cannot create leave for this worker" });
      const leaveRequest = await storage.createLeaveRequest({ ...leaveBody, businessId });
      res.json(leaveRequest);
    }
  } catch (error: any) {
    console.error("Error creating leave request:", error);
    res.status(400).json({ message: "Failed to create leave request" });
  }
}

export async function decideLeaveRequest(req: any, res: Response) {
  try {
    const { id } = req.params;
    const { status, rejectionReason } = req.body;
    const userId = req.user?.id;
    const userType = req.user?.userType;

    if (!['approved', 'rejected', 'cancelled'].includes(status)) {
      return res.status(400).json({ message: "Invalid status" });
    }

    const existing = await storage.getLeaveRequestById(id);
    if (!existing) return res.status(404).json({ message: "Leave request not found" });

    // Approve/reject is for the business or SDP only — workers can't action
    // their own leave. A business user qualifies as either the employing
    // business or the host client where the worker is placed.
    if (userType === 'business_user') {
      const ok = await isBusinessAuthorizedForLeave(userId, existing);
      if (!ok) return res.status(403).json({ message: "Unauthorized to action this leave request" });
    } else if (userType !== 'sdp_internal' || !sdpCanAccessAny(req.user, existing.businessId)) {
      return res.status(403).json({ message: "Unauthorized" });
    }

    await storage.updateLeaveRequestStatus(id, status, userId, rejectionReason);
    res.json({ message: "Leave request status updated successfully" });
  } catch (error: any) {
    console.error("Error updating leave request status:", error);
    res.status(400).json({ message: "Failed to update leave request status" });
  }
}

// Edit a leave request (only allowed while it's in `pending` status).
// - workers can edit their own requests
// - business users can edit requests for their workers
// - SDP internal can edit any
export async function updateLeaveRequest(req: any, res: Response) {
  try {
    const { id } = req.params;
    const userId = req.user?.id;
    const userType = req.user?.userType;

    const existing = await storage.getLeaveRequestById(id);
    if (!existing) return res.status(404).json({ message: "Leave request not found" });
    if (existing.status !== 'pending') {
      return res.status(400).json({ message: "Only pending leave requests can be edited" });
    }

    // Authorization
    if (userType === 'worker') {
      const worker = await storage.getWorkerByUserId(userId);
      if (!worker || existing.workerId !== worker.id) {
        return res.status(403).json({ message: "Unauthorized to edit this leave request" });
      }
    } else if (userType === 'business_user') {
      const ok = await isBusinessAuthorizedForLeave(userId, existing);
      if (!ok) return res.status(403).json({ message: "Unauthorized to edit this leave request" });
    } else if (userType !== 'sdp_internal' || !sdpCanAccessAny(req.user, existing.businessId)) {
      return res.status(403).json({ message: "Unauthorized" });
    }

    // Whitelist editable fields + coerce date strings to Date objects (drizzle's
    // timestamp adapter crashes on raw strings).
    const updates: any = {};
    if (req.body.leaveType !== undefined) updates.leaveType = req.body.leaveType;
    if (req.body.reason !== undefined) updates.reason = req.body.reason;
    if (req.body.totalDays !== undefined) updates.totalDays = String(req.body.totalDays);
    if (req.body.startDate !== undefined) {
      updates.startDate = typeof req.body.startDate === 'string' ? new Date(req.body.startDate) : req.body.startDate;
    }
    if (req.body.endDate !== undefined) {
      updates.endDate = typeof req.body.endDate === 'string' ? new Date(req.body.endDate) : req.body.endDate;
    }

    const updated = await storage.updateLeaveRequest(id, updates);
    res.json(updated);
  } catch (error: any) {
    console.error("Error editing leave request:", error);
    res.status(400).json({ message: "Failed to edit leave request" });
  }
}
