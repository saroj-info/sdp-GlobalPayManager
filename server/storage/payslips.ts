/** Payslips. */
import { desc, eq, inArray } from "drizzle-orm";
import {
  businesses,
  countries,
  payslips,
  users,
  workers,
  type Business,
  type Country,
  type InsertPayslip,
  type Payslip,
  type User,
  type Worker,
} from "@shared/schema";
import { notFound } from "../lib/errors";
import { db } from "../db";
import { toUserRef } from "../lib/publicUser";

// Payslip operations for SDP internal users
export async function getPayslipsByWorker(workerId: string): Promise<(Payslip & { worker: Worker & { country: Country }; business: Business; uploadedByUser: User })[]> {
  // Same enriched shape as `getPayslipsByCountries` / `getPayslipsByBusiness`
  // so the worker page can reuse `PayslipDetailsModal` and the existing table
  // columns (business name, country code, etc.) without conditional rendering.
  return await db
    .select()
    .from(payslips)
    .leftJoin(workers, eq(payslips.workerId, workers.id))
    .leftJoin(countries, eq(workers.countryId, countries.id))
    .leftJoin(businesses, eq(payslips.businessId, businesses.id))
    .leftJoin(users, eq(payslips.uploadedBy, users.id))
    .where(eq(payslips.workerId, workerId))
    .orderBy(desc(payslips.createdAt))
    .then(rows => rows.map(row => ({
      ...row.payslips,
      worker: { ...row.workers!, country: row.countries! },
      business: row.businesses!,
      uploadedByUser: toUserRef(row.users)!,
    })));
}

export async function getPayslipsByBusiness(businessId: string): Promise<(Payslip & { worker: Worker & { country: Country }; business: Business; uploadedByUser: User })[]> {
  // Same enriched shape as getPayslipsByWorker / getPayslipsByCountries so the
  // business view of /payslips reuses the same table and details modal.
  return await db
    .select()
    .from(payslips)
    .leftJoin(workers, eq(payslips.workerId, workers.id))
    .leftJoin(countries, eq(workers.countryId, countries.id))
    .leftJoin(businesses, eq(payslips.businessId, businesses.id))
    .leftJoin(users, eq(payslips.uploadedBy, users.id))
    .where(eq(payslips.businessId, businessId))
    .orderBy(desc(payslips.createdAt))
    .then(rows => rows.map(row => ({
      ...row.payslips,
      worker: { ...row.workers!, country: row.countries! },
      business: row.businesses!,
      uploadedByUser: toUserRef(row.users)!,
    })));
}

export async function getPayslipsByCountries(countryIds: string[]): Promise<(Payslip & { worker: Worker & { country: Country }; business: Business; uploadedByUser: User })[]> {
  // Empty list → no country filter (super-admin / admin path).
  const base = db
    .select()
    .from(payslips)
    .leftJoin(workers, eq(payslips.workerId, workers.id))
    .leftJoin(countries, eq(workers.countryId, countries.id))
    .leftJoin(businesses, eq(payslips.businessId, businesses.id))
    .leftJoin(users, eq(payslips.uploadedBy, users.id));
  const filtered = countryIds.length > 0
    ? base.where(inArray(workers.countryId, countryIds))
    : base;
  return await filtered
    .orderBy(desc(payslips.createdAt))
    .then(rows => rows.map(row => ({
      ...row.payslips,
      worker: { ...row.workers!, country: row.countries! },
      business: row.businesses!,
      uploadedByUser: toUserRef(row.users)!,
    })));
}

export async function createPayslip(payslip: InsertPayslip): Promise<Payslip> {
  const [created] = await db.insert(payslips).values(payslip).returning();
  return created;
}

export async function getPayslipById(id: string): Promise<Payslip | undefined> {
  const [payslip] = await db.select().from(payslips).where(eq(payslips.id, id));
  return payslip;
}

export async function updatePayslip(id: string, updates: Partial<InsertPayslip>): Promise<Payslip> {
  const [updated] = await db
    .update(payslips)
    .set({ ...updates, updatedAt: new Date() } as any)
    .where(eq(payslips.id, id))
    .returning();
  if (!updated) throw notFound("Payslip not found");
  return updated;
}

export async function deletePayslip(id: string): Promise<void> {
  await db.delete(payslips).where(eq(payslips.id, id));
}
