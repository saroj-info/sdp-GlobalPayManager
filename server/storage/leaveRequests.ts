/** Leave requests. */
import { desc, eq, inArray } from "drizzle-orm";
import {
  businesses,
  contracts,
  leaveRequests,
  workers,
  type Business,
  type InsertLeaveRequest,
  type LeaveRequest,
  type Worker,
} from "@shared/schema";
import { notFound } from "../lib/errors";
import { db } from "../db";

// Leave request operations
export async function getLeaveRequestsByWorker(workerId: string): Promise<LeaveRequest[]> {
  return await db
    .select()
    .from(leaveRequests)
    .where(eq(leaveRequests.workerId, workerId))
    .orderBy(desc(leaveRequests.createdAt));
}

export async function getLeaveRequestsByBusiness(businessId: string): Promise<(LeaveRequest & { worker: Worker })[]> {
  return await db
    .select()
    .from(leaveRequests)
    .leftJoin(workers, eq(leaveRequests.workerId, workers.id))
    .where(eq(leaveRequests.businessId, businessId))
    .orderBy(desc(leaveRequests.createdAt))
    .then(rows => rows.map(row => ({ ...row.leave_requests, worker: row.workers! })));
}

export async function getLeaveRequestsForHostClient(hostClientBusinessId: string): Promise<(LeaveRequest & { worker: Worker })[]> {
  // Leaves whose worker is placed at this host client via at least one
  // contract (contracts.customerBusinessId = this business). Used so a host
  // client business owner can view/approve leave for workers SDP/employer
  // provided to them.
  const workerRows = await db
    .selectDistinct({ workerId: contracts.workerId })
    .from(contracts)
    .where(eq(contracts.customerBusinessId, hostClientBusinessId));
  const workerIds = workerRows.map(r => r.workerId).filter((id): id is string => !!id);
  if (workerIds.length === 0) return [];

  return await db
    .select()
    .from(leaveRequests)
    .leftJoin(workers, eq(leaveRequests.workerId, workers.id))
    .where(inArray(leaveRequests.workerId, workerIds))
    .orderBy(desc(leaveRequests.createdAt))
    .then(rows => rows.map(row => ({ ...row.leave_requests, worker: row.workers! })));
}

export async function createLeaveRequest(leaveRequest: InsertLeaveRequest): Promise<LeaveRequest> {
  const [created] = await db.insert(leaveRequests).values(leaveRequest).returning();
  return created;
}

export async function getLeaveRequestById(id: string): Promise<LeaveRequest | undefined> {
  const [row] = await db.select().from(leaveRequests).where(eq(leaveRequests.id, id));
  return row;
}

export async function updateLeaveRequest(id: string, updates: Partial<InsertLeaveRequest>): Promise<LeaveRequest> {
  const [updated] = await db
    .update(leaveRequests)
    .set({ ...updates, updatedAt: new Date() } as any)
    .where(eq(leaveRequests.id, id))
    .returning();
  if (!updated) throw notFound("Leave request not found");
  return updated;
}

export async function updateLeaveRequestStatus(requestId: string, status: string, approvedBy?: string, rejectionReason?: string): Promise<void> {
  const updateData: any = {
    status: status as any,
    updatedAt: new Date(),
  };

  if (status === 'approved' && approvedBy) {
    updateData.approvedAt = new Date();
    updateData.approvedBy = approvedBy;
  } else if (status === 'rejected') {
    updateData.rejectedAt = new Date();
    updateData.rejectionReason = rejectionReason;
  }

  await db
    .update(leaveRequests)
    .set(updateData)
    .where(eq(leaveRequests.id, requestId));
}

export async function getAllLeaveRequests(): Promise<(LeaveRequest & { worker: Worker; business: Business })[]> {
  return await db
    .select()
    .from(leaveRequests)
    .leftJoin(workers, eq(leaveRequests.workerId, workers.id))
    .leftJoin(businesses, eq(leaveRequests.businessId, businesses.id))
    .orderBy(desc(leaveRequests.createdAt))
    .then(rows => rows.map(row => ({
      ...row.leave_requests,
      worker: row.workers!,
      business: row.businesses!
    })));
}
