/** Workers, their links to businesses, and worker approvals. */
import { and, eq } from "drizzle-orm";
import {
  businesses,
  countries,
  workerApprovals,
  workerBusinessAssociations,
  workers,
  type Business,
  type Country,
  type InsertWorker,
  type InsertWorkerApproval,
  type InsertWorkerBusinessAssociation,
  type Worker,
  type WorkerApproval,
  type WorkerBusinessAssociation,
} from "@shared/schema";
import { db } from "../db";

// Worker Business Association operations
export async function createWorkerBusinessAssociation(association: InsertWorkerBusinessAssociation): Promise<WorkerBusinessAssociation> {
  const [created] = await db.insert(workerBusinessAssociations).values(association).returning();
  return created;
}

export async function getWorkerBusinessAssociations(workerId: string): Promise<WorkerBusinessAssociation[]> {
  const associations = await db
    .select()
    .from(workerBusinessAssociations)
    .where(and(
      eq(workerBusinessAssociations.workerId, workerId),
      eq(workerBusinessAssociations.status, 'active')
    ));
  return associations;
}

export async function getBusinessWorkerAssociations(businessId: string): Promise<WorkerBusinessAssociation[]> {
  const associations = await db
    .select()
    .from(workerBusinessAssociations)
    .where(and(
      eq(workerBusinessAssociations.businessId, businessId),
      eq(workerBusinessAssociations.status, 'active')
    ));
  return associations;
}

export async function updateWorkerBusinessAssociation(id: string, updates: Partial<WorkerBusinessAssociation>): Promise<WorkerBusinessAssociation> {
  const [updated] = await db
    .update(workerBusinessAssociations)
    .set({...updates, updatedAt: new Date()})
    .where(eq(workerBusinessAssociations.id, id))
    .returning();
  return updated;
}

export async function removeWorkerBusinessAssociation(workerId: string, businessId: string): Promise<void> {
  await db
    .update(workerBusinessAssociations)
    .set({
      status: 'removed',
      updatedAt: new Date()
    })
    .where(and(
      eq(workerBusinessAssociations.workerId, workerId),
      eq(workerBusinessAssociations.businessId, businessId)
    ));
}

// Worker Approval operations
export async function createWorkerApproval(approval: InsertWorkerApproval & { token: string; expiresAt: Date }): Promise<WorkerApproval> {
  const [created] = await db.insert(workerApprovals).values(approval).returning();
  return created;
}

export async function getWorkerApprovalByToken(token: string): Promise<WorkerApproval | undefined> {
  const [approval] = await db.select().from(workerApprovals).where(eq(workerApprovals.token, token));
  return approval;
}

export async function updateWorkerApproval(id: string, updates: Partial<WorkerApproval>): Promise<WorkerApproval> {
  const [updated] = await db
    .update(workerApprovals)
    .set({...updates, updatedAt: new Date()})
    .where(eq(workerApprovals.id, id))
    .returning();
  return updated;
}

// Worker operations
export async function getWorkersByBusiness(businessId: string): Promise<(Worker & { country: Country })[]> {
  const result = await db
    .select()
    .from(workers)
    .innerJoin(countries, eq(workers.countryId, countries.id))
    .where(eq(workers.businessId, businessId));

  return result.map(row => ({
    ...row.workers,
    country: row.countries
  }));
}

export async function getAllWorkers(): Promise<(Worker & { country: Country; business: Business })[]> {
  const result = await db
    .select()
    .from(workers)
    .innerJoin(countries, eq(workers.countryId, countries.id))
    .innerJoin(businesses, eq(workers.businessId, businesses.id));

  return result.map(row => ({
    ...row.workers,
    country: row.countries,
    business: row.businesses
  }));
}

export async function createWorker(worker: InsertWorker): Promise<Worker> {
  const [created] = await db.insert(workers).values(worker).returning();
  return created;
}

/**
 * Guarantee that a dual-role user has a `workers` row on their own
 * business's workforce. Called from the setup-worker / setup-business /
 * switch-role handlers so the business side can treat the owner as a
 * normal worker (contracts, timesheets, invoices…).
 *
 * Idempotent — safe to call on every switch. Four cases:
 *   1. No worker row for this user yet → CREATE on the given business.
 *   2. Worker row exists with `businessId = null` (the old setup-worker
 *      "independent contractor" shape) → REPURPOSE it: set the businessId
 *      to the caller-provided one. Preserves any partial onboarding data.
 *   3. Worker row exists with `businessId = <given>` → NO-OP, return it.
 *   4. Worker row exists on a different business → CREATE a new row on
 *      this business. Schema allows multiple worker rows per user.
 */
export async function ensureSelfWorkerRow(
  userId: string,
  businessId: string,
  userFields: {
    firstName: string;
    lastName: string;
    email: string;
    phoneNumber?: string | null;
    countryId?: string | null;
  },
): Promise<Worker> {
  const existing = await db.select().from(workers).where(eq(workers.userId, userId));

  // Case 3: already on the right business.
  const onTargetBiz = existing.find(w => w.businessId === businessId);
  if (onTargetBiz) return onTargetBiz;

  // Case 2: repurpose a null-business row (previous setup-worker output).
  const nullBizRow = existing.find(w => w.businessId === null);
  if (nullBizRow) {
    const [updated] = await db
      .update(workers)
      .set({ businessId, updatedAt: new Date() })
      .where(eq(workers.id, nullBizRow.id))
      .returning();
    console.log(`[dual-role] repurposed worker ${nullBizRow.id} onto business ${businessId} for user ${userId}`);
    return updated;
  }

  // Case 1 & 4: create a fresh worker row on this business.
  const [created] = await db.insert(workers).values({
    userId,
    businessId,
    firstName: userFields.firstName,
    lastName: userFields.lastName,
    email: userFields.email,
    phoneNumber: userFields.phoneNumber ?? null,
    countryId: userFields.countryId ?? null,
    workerType: 'contractor',
    personalDetailsCompleted: false,
    businessDetailsCompleted: false,
    bankDetailsCompleted: false,
    onboardingCompleted: false,
    createdByUserId: userId,
  } as any).returning();
  console.log(`[dual-role] created worker ${created.id} on business ${businessId} for user ${userId}`);
  return created;
}

export async function getWorkerById(id: string): Promise<Worker | undefined> {
  const [worker] = await db.select().from(workers).where(eq(workers.id, id));
  return worker;
}

export async function getWorkerByUserId(userId: string): Promise<Worker | undefined> {
  const [worker] = await db.select().from(workers).where(eq(workers.userId, userId));
  return worker;
}

export async function getWorkerByInvitationToken(tokenHash: string): Promise<Worker | undefined> {
  const [worker] = await db.select().from(workers).where(eq(workers.invitationToken, tokenHash));
  return worker;
}

export async function getWorkerByEmail(email: string): Promise<Worker | undefined> {
  const [worker] = await db.select().from(workers).where(eq(workers.email, email));
  return worker;
}

export async function updateWorkerProfile(workerId: string, updates: Partial<Worker>): Promise<Worker> {
  const [updated] = await db
    .update(workers)
    .set({
      ...updates,
      updatedAt: new Date(),
    })
    .where(eq(workers.id, workerId))
    .returning();
  return updated;
}

export async function getWorkers(): Promise<Worker[]> {
  return await db.select().from(workers);
}
