/** Timesheets, their entries, attachments and expenses. */
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import {
  businesses,
  contracts,
  countries,
  timesheetAttachments,
  timesheetEntries,
  timesheetExpenses,
  timesheets,
  workers,
  type Business,
  type InsertTimesheet,
  type InsertTimesheetAttachment,
  type InsertTimesheetEntry,
  type InsertTimesheetExpense,
  type Timesheet,
  type TimesheetAttachment,
  type TimesheetEntry,
  type TimesheetExpense,
  type Worker,
} from "@shared/schema";
import { db } from "../db";
import { sumEntryHours, toTimesheetEntryRow, type UpdateTimesheetInput } from "./timesheetRows";

// Timesheet operations
export async function getTimesheetsByWorker(workerId: string): Promise<(Timesheet & { entries: TimesheetEntry[]; attachments: TimesheetAttachment[]; countryId?: string; countryName?: string })[]> {
  const customerBusinesses = alias(businesses, 'customer_businesses');
  const timesheetData = await db
    .select({
      timesheets,
      timesheet_entries: timesheetEntries,
      timesheet_attachments: timesheetAttachments,
      countryId: countries.id,
      countryName: countries.name,
    })
    .from(timesheets)
    .leftJoin(timesheetEntries, eq(timesheets.id, timesheetEntries.timesheetId))
    .leftJoin(timesheetAttachments, eq(timesheets.id, timesheetAttachments.timesheetId))
    .leftJoin(workers, eq(timesheets.workerId, workers.id))
    .leftJoin(countries, eq(workers.countryId, countries.id))
    .where(eq(timesheets.workerId, workerId))
    .orderBy(desc(timesheets.createdAt));

  const timesheetMap = new Map<string, Timesheet & { entries: TimesheetEntry[]; attachments: TimesheetAttachment[]; countryId?: string; countryName?: string }>();
  
  for (const row of timesheetData) {
    if (!timesheetMap.has(row.timesheets.id)) {
      timesheetMap.set(row.timesheets.id, {
        ...row.timesheets,
        entries: [],
        attachments: [],
        countryId: row.countryId ?? undefined,
        countryName: row.countryName ?? undefined,
      });
    }
    if (row.timesheet_entries) {
      const existing = timesheetMap.get(row.timesheets.id)!;
      if (!existing.entries.find(e => e.id === row.timesheet_entries!.id)) {
        existing.entries.push(row.timesheet_entries);
      }
    }
    if (row.timesheet_attachments) {
      const existing = timesheetMap.get(row.timesheets.id)!;
      if (!existing.attachments.find(a => a.id === row.timesheet_attachments!.id)) {
        existing.attachments.push(row.timesheet_attachments);
      }
    }
  }
  
  return Array.from(timesheetMap.values());
}

export async function getTimesheetsByBusiness(businessId: string): Promise<(Timesheet & { worker: Worker; entries: TimesheetEntry[]; attachments: TimesheetAttachment[]; countryId?: string; countryName?: string; customerBusinessId?: string; customerBusinessName?: string })[]> {
  const customerBusinesses = alias(businesses, 'customer_businesses');
  const timesheetData = await db
    .select({
      timesheets,
      workers,
      timesheet_entries: timesheetEntries,
      timesheet_attachments: timesheetAttachments,
      countryId: countries.id,
      countryName: countries.name,
      customerBusinessId: contracts.customerBusinessId,
      customerBusinessName: customerBusinesses.name,
    })
    .from(timesheets)
    .leftJoin(workers, eq(timesheets.workerId, workers.id))
    .leftJoin(timesheetEntries, eq(timesheets.id, timesheetEntries.timesheetId))
    .leftJoin(timesheetAttachments, eq(timesheets.id, timesheetAttachments.timesheetId))
    .leftJoin(countries, eq(workers.countryId, countries.id))
    .leftJoin(contracts, eq(timesheets.contractId, contracts.id))
    .leftJoin(customerBusinesses, eq(contracts.customerBusinessId, customerBusinesses.id))
    .where(eq(timesheets.businessId, businessId))
    .orderBy(desc(timesheets.createdAt));

  const timesheetMap = new Map<string, Timesheet & { worker: Worker; entries: TimesheetEntry[]; attachments: TimesheetAttachment[]; countryId?: string; countryName?: string; customerBusinessId?: string; customerBusinessName?: string }>();
  
  for (const row of timesheetData) {
    if (!timesheetMap.has(row.timesheets.id)) {
      timesheetMap.set(row.timesheets.id, { 
        ...row.timesheets, 
        worker: row.workers!, 
        entries: [],
        attachments: [],
        countryId: row.countryId ?? undefined,
        countryName: row.countryName ?? undefined,
        customerBusinessId: row.customerBusinessId ?? undefined,
        customerBusinessName: row.customerBusinessName ?? undefined,
      });
    }
    if (row.timesheet_entries) {
      const existing = timesheetMap.get(row.timesheets.id)!;
      if (!existing.entries.find(e => e.id === row.timesheet_entries!.id)) {
        existing.entries.push(row.timesheet_entries);
      }
    }
    if (row.timesheet_attachments) {
      const existing = timesheetMap.get(row.timesheets.id)!;
      if (!existing.attachments.find(a => a.id === row.timesheet_attachments!.id)) {
        existing.attachments.push(row.timesheet_attachments);
      }
    }
  }
  
  return Array.from(timesheetMap.values());
}

export async function getTimesheetsByCustomerBusiness(customerBusinessId: string): Promise<(Timesheet & { worker: Worker; entries: TimesheetEntry[]; attachments: TimesheetAttachment[]; providedByBusinessName: string })[]> {
  // Find all contracts where this business is the host client (customerBusinessId)
  const contractsForCustomer = await db
    .select()
    .from(contracts)
    .innerJoin(businesses, eq(contracts.businessId, businesses.id))
    .where(eq(contracts.customerBusinessId, customerBusinessId));

  if (contractsForCustomer.length === 0) return [];

  // Build a map: workerId -> providing business name (from the contract's businessId)
  const workerToProviderMap = new Map<string, string>();
  const workerToBusinessIdMap = new Map<string, string>();
  for (const r of contractsForCustomer) {
    workerToProviderMap.set(r.contracts.workerId, r.businesses.name);
    workerToBusinessIdMap.set(r.contracts.workerId, r.contracts.businessId);
  }
  const workerIdSet = new Set(workerToProviderMap.keys());
  const businessIdSet = new Set(workerToBusinessIdMap.values());

  if (workerIdSet.size === 0) return [];

  // Fetch timesheets across all relevant businesses for these workers
  // Using inArray requires drizzle's inArray helper
  const { inArray } = await import('drizzle-orm');
  const timesheetData = await db
    .select()
    .from(timesheets)
    .leftJoin(workers, eq(timesheets.workerId, workers.id))
    .leftJoin(timesheetEntries, eq(timesheets.id, timesheetEntries.timesheetId))
    .leftJoin(timesheetAttachments, eq(timesheets.id, timesheetAttachments.timesheetId))
    // Drafts are private to the worker, the employing business and SDP.
    .where(and(inArray(timesheets.businessId, [...businessIdSet]), ne(timesheets.status, 'draft')));

  // Filter to only timesheets for workers provided to this customer
  const filteredTimesheetData = timesheetData.filter(row =>
    row.timesheets.workerId && workerIdSet.has(row.timesheets.workerId)
  );

  const timesheetMap = new Map<string, Timesheet & { worker: Worker; entries: TimesheetEntry[]; attachments: TimesheetAttachment[]; providedByBusinessName: string }>();

  for (const row of filteredTimesheetData) {
    if (!timesheetMap.has(row.timesheets.id)) {
      timesheetMap.set(row.timesheets.id, {
        ...row.timesheets,
        worker: row.workers!,
        entries: [],
        attachments: [],
        providedByBusinessName: workerToProviderMap.get(row.timesheets.workerId || '') || 'Unknown Business',
      });
    }
    if (row.timesheet_entries) {
      const existing = timesheetMap.get(row.timesheets.id)!;
      if (!existing.entries.find(e => e.id === row.timesheet_entries!.id)) {
        existing.entries.push(row.timesheet_entries);
      }
    }
    if (row.timesheet_attachments) {
      const existing = timesheetMap.get(row.timesheets.id)!;
      if (!existing.attachments.find(a => a.id === row.timesheet_attachments!.id)) {
        existing.attachments.push(row.timesheet_attachments);
      }
    }
  }

  return Array.from(timesheetMap.values());
}

export async function createTimesheet(timesheet: InsertTimesheet): Promise<Timesheet> {
  const [created] = await db.insert(timesheets).values(timesheet).returning();
  return created;
}

export async function updateTimesheetStatus(
  timesheetId: string,
  status: string,
  approvedBy?: string,
  rejectionReason?: string,
  // How the decision was made ('app' | 'email_link') and by which address — written on
  // approve and reject alike; see modules/timesheet-approval/service.ts.
  decision?: { approvedVia?: string | null; approvedByEmail?: string | null },
): Promise<void> {
  const updateData: any = {
    status: status as any,
    updatedAt: new Date(),
  };
  if (decision && (status === 'approved' || status === 'rejected')) {
    if (decision.approvedVia !== undefined) updateData.approvedVia = decision.approvedVia;
    if (decision.approvedByEmail !== undefined) updateData.approvedByEmail = decision.approvedByEmail;
  }

  if (status === 'approved' && approvedBy) {
    updateData.approvedAt = new Date();
    updateData.approvedBy = approvedBy;
  } else if (status === 'rejected') {
    updateData.rejectedAt = new Date();
    updateData.rejectionReason = rejectionReason;
  } else if (status === 'submitted') {
    updateData.submittedAt = new Date();
    // A resubmission (after a rejection) starts clean so the earlier decision
    // is not shown next to the new submission.
    updateData.rejectedAt = null;
    updateData.rejectionReason = null;
    updateData.approvedAt = null;
    updateData.approvedBy = null;
    updateData.approvedVia = null;
    updateData.approvedByEmail = null;
  }

  await db
    .update(timesheets)
    .set(updateData)
    .where(eq(timesheets.id, timesheetId));
}

export async function createTimesheetEntry(entry: InsertTimesheetEntry): Promise<TimesheetEntry> {
  const [created] = await db.insert(timesheetEntries).values(entry).returning();
  return created;
}

export async function updateTimesheetEntry(entryId: string, hoursWorked: string, description?: string): Promise<void> {
  await db
    .update(timesheetEntries)
    .set({
      hoursWorked,
      description,
      updatedAt: new Date(),
    })
    .where(eq(timesheetEntries.id, entryId));
}

export async function updateTimesheet(timesheetId: string, data: UpdateTimesheetInput): Promise<Timesheet> {
  return await db.transaction(async (tx) => {
    // Explicit set: dates coerced (timestamp columns reject strings), totals
    // recomputed, status and the audit columns never touched here.
    const set: Record<string, unknown> = { updatedAt: new Date() };
    if (data.periodStart !== undefined) set.periodStart = new Date(data.periodStart);
    if (data.periodEnd !== undefined) set.periodEnd = new Date(data.periodEnd);
    if (data.notes !== undefined) set.notes = data.notes;
    const entries = Array.isArray(data.entries) ? data.entries : null;
    if (entries) set.totalHours = sumEntryHours(entries);

    const [updatedTimesheet] = await tx
      .update(timesheets)
      .set(set as any)
      .where(eq(timesheets.id, timesheetId))
      .returning();

    if (entries) {
      await tx.delete(timesheetEntries).where(eq(timesheetEntries.timesheetId, timesheetId));
      if (entries.length > 0) {
        await tx.insert(timesheetEntries).values(entries.map((entry) => toTimesheetEntryRow(entry, timesheetId)));
      }
    }

    return updatedTimesheet;
  });
}

export async function deleteTimesheet(timesheetId: string): Promise<void> {
  await db.transaction(async (tx) => {
    // Delete related entries and attachments first (due to foreign key constraints)
    await tx.delete(timesheetEntries).where(eq(timesheetEntries.timesheetId, timesheetId));
    await tx.delete(timesheetAttachments).where(eq(timesheetAttachments.timesheetId, timesheetId));
    // Expenses do not cascade either (approval tokens do)
    await tx.delete(timesheetExpenses).where(eq(timesheetExpenses.timesheetId, timesheetId));

    // Delete the timesheet
    await tx.delete(timesheets).where(eq(timesheets.id, timesheetId));
  });
}

export async function getAllTimesheets(): Promise<(Timesheet & { worker: Worker; business: Business; entries: TimesheetEntry[]; attachments: TimesheetAttachment[]; countryId?: string; countryName?: string; customerBusinessId?: string; customerBusinessName?: string })[]> {
  const customerBusinesses = alias(businesses, 'customer_businesses');
  const timesheetData = await db
    .select({
      timesheets,
      workers,
      businesses,
      timesheet_entries: timesheetEntries,
      timesheet_attachments: timesheetAttachments,
      countryId: countries.id,
      countryName: countries.name,
      customerBusinessId: contracts.customerBusinessId,
      customerBusinessName: customerBusinesses.name,
    })
    .from(timesheets)
    .leftJoin(workers, eq(timesheets.workerId, workers.id))
    .leftJoin(businesses, eq(timesheets.businessId, businesses.id))
    .leftJoin(timesheetEntries, eq(timesheets.id, timesheetEntries.timesheetId))
    .leftJoin(timesheetAttachments, eq(timesheets.id, timesheetAttachments.timesheetId))
    .leftJoin(countries, eq(workers.countryId, countries.id))
    .leftJoin(contracts, eq(timesheets.contractId, contracts.id))
    .leftJoin(customerBusinesses, eq(contracts.customerBusinessId, customerBusinesses.id))
    .orderBy(desc(timesheets.createdAt));

  const timesheetMap = new Map<string, Timesheet & { worker: Worker; business: Business; entries: TimesheetEntry[]; attachments: TimesheetAttachment[]; countryId?: string; countryName?: string; customerBusinessId?: string; customerBusinessName?: string }>();
  
  for (const row of timesheetData) {
    if (!timesheetMap.has(row.timesheets.id)) {
      timesheetMap.set(row.timesheets.id, { 
        ...row.timesheets, 
        worker: row.workers!, 
        business: row.businesses!,
        entries: [],
        attachments: [],
        countryId: row.countryId ?? undefined,
        countryName: row.countryName ?? undefined,
        customerBusinessId: row.customerBusinessId ?? undefined,
        customerBusinessName: row.customerBusinessName ?? undefined,
      });
    }
    if (row.timesheet_entries) {
      const existing = timesheetMap.get(row.timesheets.id)!;
      if (!existing.entries.find(e => e.id === row.timesheet_entries!.id)) {
        existing.entries.push(row.timesheet_entries);
      }
    }
    if (row.timesheet_attachments) {
      const existing = timesheetMap.get(row.timesheets.id)!;
      if (!existing.attachments.find(a => a.id === row.timesheet_attachments!.id)) {
        existing.attachments.push(row.timesheet_attachments);
      }
    }
  }
  
  return Array.from(timesheetMap.values());
}

export async function createTimesheetWithEntries(data: any): Promise<Timesheet> {
  return await db.transaction(async (tx) => {
    const entries: any[] = Array.isArray(data.entries) ? data.entries : [];

    // Create the timesheet
    const [timesheet] = await tx.insert(timesheets).values({
      contractId: data.contractId,
      workerId: data.workerId,
      businessId: data.businessId,
      periodStart: new Date(data.periodStart),
      periodEnd: new Date(data.periodEnd),
      totalHours: sumEntryHours(entries),
      status: 'draft',
      notes: data.notes,
      createdBy: data.createdBy,
    }).returning();

    // Create the timesheet entries
    if (entries.length > 0) {
      await tx.insert(timesheetEntries).values(entries.map((entry) => toTimesheetEntryRow(entry, timesheet.id)));
    }
    
    return timesheet;
  });
}

// Timesheet attachment operations
export async function createTimesheetAttachment(attachment: InsertTimesheetAttachment): Promise<TimesheetAttachment> {
  const [created] = await db.insert(timesheetAttachments).values(attachment).returning();
  return created;
}

export async function getTimesheetAttachments(timesheetId: string): Promise<TimesheetAttachment[]> {
  return await db.select().from(timesheetAttachments).where(eq(timesheetAttachments.timesheetId, timesheetId));
}

export async function deleteTimesheetAttachment(attachmentId: string): Promise<void> {
  await db.delete(timesheetAttachments).where(eq(timesheetAttachments.id, attachmentId));
}

export async function getExpensesByTimesheetId(timesheetId: string): Promise<TimesheetExpense[]> {
  return await db.select().from(timesheetExpenses).where(eq(timesheetExpenses.timesheetId, timesheetId));
}

export async function createTimesheetExpense(data: Omit<InsertTimesheetExpense, 'date'> & { date: Date | string }): Promise<TimesheetExpense> {
  const insertData = {
    ...data,
    date: data.date instanceof Date ? data.date : new Date(data.date),
  };
  const [created] = await db.insert(timesheetExpenses).values(insertData as any).returning();
  return created;
}

export async function updateTimesheetExpense(id: string, data: Partial<InsertTimesheetExpense>, timesheetId?: string): Promise<TimesheetExpense | undefined> {
  const where = timesheetId
    ? and(eq(timesheetExpenses.id, id), eq(timesheetExpenses.timesheetId, timesheetId))
    : eq(timesheetExpenses.id, id);
  const [updated] = await db
    .update(timesheetExpenses)
    .set({ ...data, updatedAt: new Date() })
    .where(where)
    .returning();
  return updated;
}

export async function deleteTimesheetExpense(id: string, timesheetId?: string): Promise<void> {
  const where = timesheetId
    ? and(eq(timesheetExpenses.id, id), eq(timesheetExpenses.timesheetId, timesheetId))
    : eq(timesheetExpenses.id, id);
  await db.delete(timesheetExpenses).where(where);
}

export async function getTimesheetById(id: string): Promise<(Timesheet & { worker?: Worker; entries: TimesheetEntry[]; attachments: TimesheetAttachment[] }) | undefined> {
  const rows = await db
    .select()
    .from(timesheets)
    .leftJoin(workers, eq(timesheets.workerId, workers.id))
    .leftJoin(timesheetEntries, eq(timesheets.id, timesheetEntries.timesheetId))
    .leftJoin(timesheetAttachments, eq(timesheets.id, timesheetAttachments.timesheetId))
    .where(eq(timesheets.id, id));
  
  if (rows.length === 0) return undefined;
  
  const first = rows[0];
  const result: Timesheet & { worker?: Worker; entries: TimesheetEntry[]; attachments: TimesheetAttachment[] } = {
    ...first.timesheets,
    worker: first.workers || undefined,
    entries: [],
    attachments: [],
  };
  
  const seenEntries = new Set<string>();
  const seenAttachments = new Set<string>();
  for (const row of rows) {
    if (row.timesheet_entries && !seenEntries.has(row.timesheet_entries.id)) {
      seenEntries.add(row.timesheet_entries.id);
      result.entries.push(row.timesheet_entries);
    }
    if (row.timesheet_attachments && !seenAttachments.has(row.timesheet_attachments.id)) {
      seenAttachments.add(row.timesheet_attachments.id);
      result.attachments.push(row.timesheet_attachments);
    }
  }
  
  return result;
}
