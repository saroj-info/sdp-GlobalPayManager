/** Worker (contractor) invoices. */
import { desc, eq } from "drizzle-orm";
import {
  businesses,
  contracts,
  countries,
  invoices,
  timesheetEntries,
  timesheets,
  workers,
  type Business,
  type Country,
  type InsertInvoice,
  type Invoice,
  type Worker,
} from "@shared/schema";
import { notFound } from "../lib/errors";
import { db } from "../db";

// Invoice operations
export async function getInvoicesByBusiness(businessId: string): Promise<(Invoice & { contractor: Worker & { country: Country }; business: Business })[]> {
  const result = await db
    .select()
    .from(invoices)
    .leftJoin(workers, eq(invoices.contractorId, workers.id))
    .leftJoin(countries, eq(workers.countryId, countries.id))
    .leftJoin(businesses, eq(invoices.businessId, businesses.id))
    .where(eq(invoices.businessId, businessId))
    .orderBy(desc(invoices.createdAt));

  return result.map(row => ({
    ...row.invoices,
    contractor: {
      ...row.workers!,
      country: row.countries!,
    },
    business: row.businesses!,
  }));
}

export async function getInvoicesByContractor(contractorId: string): Promise<(Invoice & { contractor: Worker & { country: Country }; business: Business })[]> {
  const result = await db
    .select()
    .from(invoices)
    .leftJoin(workers, eq(invoices.contractorId, workers.id))
    .leftJoin(countries, eq(workers.countryId, countries.id))
    .leftJoin(businesses, eq(invoices.businessId, businesses.id))
    .where(eq(invoices.contractorId, contractorId))
    .orderBy(desc(invoices.createdAt));

  return result.map(row => ({
    ...row.invoices,
    contractor: {
      ...row.workers!,
      country: row.countries!,
    },
    business: row.businesses!,
  }));
}

export async function getAllInvoices(): Promise<(Invoice & { contractor: Worker & { country: Country }; business: Business })[]> {
  const result = await db
    .select()
    .from(invoices)
    .leftJoin(workers, eq(invoices.contractorId, workers.id))
    .leftJoin(countries, eq(workers.countryId, countries.id))
    .leftJoin(businesses, eq(invoices.businessId, businesses.id))
    .orderBy(desc(invoices.createdAt));

  return result.map(row => ({
    ...row.invoices,
    contractor: {
      ...row.workers!,
      country: row.countries!,
    },
    business: row.businesses!,
  }));
}

export async function createInvoice(invoice: InsertInvoice): Promise<Invoice> {
  const [created] = await db
    .insert(invoices)
    .values({
      ...invoice,
      submittedAt: invoice.status === 'submitted' ? new Date() : null,
    })
    .returning();
  return created;
}

export async function updateInvoiceStatus(id: string, status: string, reviewedBy?: string): Promise<void> {
  await db
    .update(invoices)
    .set({
      status: status as any,
      reviewedAt: new Date(),
      reviewedBy,
      updatedAt: new Date(),
    })
    .where(eq(invoices.id, id));
}

export async function createInvoiceFromTimesheet(timesheetId: string, invoiceData: Partial<InsertInvoice>): Promise<Invoice> {
  // Get timesheet data
  const [timesheet] = await db
    .select()
    .from(timesheets)
    .leftJoin(workers, eq(timesheets.workerId, workers.id))
    .leftJoin(contracts, eq(timesheets.contractId, contracts.id))
    .where(eq(timesheets.id, timesheetId));

  if (!timesheet) {
    throw notFound("Timesheet not found");
  }

  const worker = timesheet.workers!;
  const contract = timesheet.contracts!;
  const timesheetData = timesheet.timesheets;

  // Get timesheet entries to calculate total hours
  const entries = await db
    .select()
    .from(timesheetEntries)
    .where(eq(timesheetEntries.timesheetId, timesheetId));

  const rateType = contract.rateType || 'hourly';
  const rate = parseFloat(contract.rate) || 0;
  let subtotal = 0;
  const totalHours = entries.reduce((sum, entry) => sum + (parseFloat(entry.hoursWorked || '0') || 0), 0);
  const hourlyRate = rate;

  if (rateType === 'daily') {
    const totalDays = entries.reduce((sum, entry) => sum + (parseFloat(entry.daysWorked || '0') || 0), 0);
    subtotal = totalDays * rate;
  } else if (rateType === 'annual') {
    const daysPresent = entries.filter((e: any) => e.isPresent || (parseFloat(e.daysWorked || '0') > 0)).length;
    subtotal = daysPresent * (rate / 260);
  } else {
    subtotal = totalHours * rate;
  }

  // Generate invoice number
  const invoiceNumber = `INV-${Date.now()}`;

  const invoice: InsertInvoice = {
    contractorId: worker.id,
    businessId: timesheetData.businessId,
    invoiceNumber,
    invoiceDate: new Date(),
    dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days from now
    periodStart: timesheetData.periodStart,
    periodEnd: timesheetData.periodEnd,
    description: `Services rendered for ${timesheetData.periodStart.toISOString().split('T')[0]} to ${timesheetData.periodEnd.toISOString().split('T')[0]}`,
    hoursWorked: totalHours.toString(),
    hourlyRate: hourlyRate.toString(),
    subtotal: subtotal.toString(),
    taxAmount: '0',
    totalAmount: subtotal.toString(),
    currency: 'USD',
    status: 'draft',
    timesheetId,
    ...invoiceData,
  };

  return await createInvoice(invoice);
}

// Additional method implementations
export async function getInvoiceById(id: string): Promise<Invoice | undefined> {
  const [invoice] = await db.select().from(invoices).where(eq(invoices.id, id));
  return invoice;
}
