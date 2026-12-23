/** SDP invoices, their lines and their timesheets. */
import { desc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import {
  businesses,
  contractBillingLines,
  contracts,
  countries,
  purchaseOrders,
  sdpInvoiceLineItems,
  sdpInvoices,
  sdpInvoiceTimesheets,
  timesheetEntries,
  timesheets,
  users,
  workers,
  type Business,
  type Country,
  type InsertSdpInvoiceLineItemType,
  type InsertSdpInvoiceType,
  type SelectSdpInvoiceLineItemType,
  type SelectSdpInvoiceType,
  type User,
} from "@shared/schema";
import { db } from "../db";
import { toUserRef } from "../lib/publicUser";
import { getContractBillingLines } from "./contractLines";

// SDP Invoice operations - for invoices FROM SDP entities TO businesses
export async function getSdpInvoicesByBusiness(businessId: string): Promise<(SelectSdpInvoiceType & { fromCountry: Country; toBusiness: Business; createdByUser: User; workerName?: string; poNumber?: string; poProjectName?: string })[]> {
  const workerAlias = alias(workers, 'inv_worker');
  const poAlias = alias(purchaseOrders, 'inv_po');
  const result = await db
    .select()
    .from(sdpInvoices)
    .leftJoin(countries, eq(sdpInvoices.fromCountryId, countries.id))
    .leftJoin(businesses, eq(sdpInvoices.toBusinessId, businesses.id))
    .leftJoin(users, eq(sdpInvoices.createdBy, users.id))
    .leftJoin(workerAlias, eq((sdpInvoices as any).workerId, workerAlias.id))
    .leftJoin(poAlias, eq((sdpInvoices as any).purchaseOrderId, poAlias.id))
    .where(eq(sdpInvoices.toBusinessId, businessId))
    .orderBy(desc(sdpInvoices.createdAt));

  return result.map(row => ({
    ...row.sdp_invoices,
    fromCountry: row.countries!,
    toBusiness: row.businesses!,
    createdByUser: toUserRef(row.users)!,
    workerName: row.inv_worker ? `${row.inv_worker.firstName} ${row.inv_worker.lastName}` : undefined,
    poNumber: row.inv_po?.poNumber ?? undefined,
    poProjectName: row.inv_po?.projectName ?? undefined,
  }));
}

export async function getSdpInvoicesByCountry(countryId: string): Promise<(SelectSdpInvoiceType & { fromCountry: Country; toBusiness: Business; createdByUser: User; workerName?: string; poNumber?: string; poProjectName?: string })[]> {
  const workerAlias = alias(workers, 'inv_worker');
  const poAlias = alias(purchaseOrders, 'inv_po');
  const result = await db
    .select()
    .from(sdpInvoices)
    .leftJoin(countries, eq(sdpInvoices.fromCountryId, countries.id))
    .leftJoin(businesses, eq(sdpInvoices.toBusinessId, businesses.id))
    .leftJoin(users, eq(sdpInvoices.createdBy, users.id))
    .leftJoin(workerAlias, eq((sdpInvoices as any).workerId, workerAlias.id))
    .leftJoin(poAlias, eq((sdpInvoices as any).purchaseOrderId, poAlias.id))
    .where(eq(sdpInvoices.fromCountryId, countryId))
    .orderBy(desc(sdpInvoices.createdAt));

  return result.map(row => ({
    ...row.sdp_invoices,
    fromCountry: row.countries!,
    toBusiness: row.businesses!,
    createdByUser: toUserRef(row.users)!,
    workerName: row.inv_worker ? `${row.inv_worker.firstName} ${row.inv_worker.lastName}` : undefined,
    poNumber: row.inv_po?.poNumber ?? undefined,
    poProjectName: row.inv_po?.projectName ?? undefined,
  }));
}

export async function getAllSdpInvoices(): Promise<(SelectSdpInvoiceType & { fromCountry: Country; toBusiness: Business; createdByUser: User; fromBusiness: Business | null; workerName?: string; poNumber?: string; poProjectName?: string })[]> {
  const fromBusinesses = alias(businesses, 'from_business');
  const workerAlias = alias(workers, 'inv_worker');
  const poAlias = alias(purchaseOrders, 'inv_po');
  const result = await db
    .select()
    .from(sdpInvoices)
    .leftJoin(countries, eq(sdpInvoices.fromCountryId, countries.id))
    .leftJoin(businesses, eq(sdpInvoices.toBusinessId, businesses.id))
    .leftJoin(fromBusinesses, eq(sdpInvoices.fromBusinessId, fromBusinesses.id))
    .leftJoin(users, eq(sdpInvoices.createdBy, users.id))
    .leftJoin(workerAlias, eq((sdpInvoices as any).workerId, workerAlias.id))
    .leftJoin(poAlias, eq((sdpInvoices as any).purchaseOrderId, poAlias.id))
    .orderBy(desc(sdpInvoices.createdAt));

  return result.map(row => ({
    ...row.sdp_invoices,
    fromCountry: row.countries!,
    toBusiness: row.businesses!,
    createdByUser: toUserRef(row.users)!,
    fromBusiness: row.from_business ?? null,
    workerName: row.inv_worker ? `${row.inv_worker.firstName} ${row.inv_worker.lastName}` : undefined,
    poNumber: row.inv_po?.poNumber ?? undefined,
    poProjectName: row.inv_po?.projectName ?? undefined,
  }));
}

export async function createSdpInvoice(invoice: InsertSdpInvoiceType): Promise<SelectSdpInvoiceType> {
  const [created] = await db
    .insert(sdpInvoices)
    .values({
      ...invoice,
      issuedAt: invoice.status === 'issued' ? new Date() : null,
    })
    .returning();
  return created;
}

export async function updateSdpInvoiceStatus(id: string, status: string, notes?: string): Promise<void> {
  const updates: any = {
    status: status as any,
    updatedAt: new Date(),
  };

  if (status === 'issued') {
    updates.issuedAt = new Date();
  } else if (status === 'paid') {
    updates.paidAt = new Date();
  }

  if (notes) {
    updates.notes = notes;
  }

  await db
    .update(sdpInvoices)
    .set(updates)
    .where(eq(sdpInvoices.id, id));
}

export async function getSdpInvoiceById(id: string): Promise<SelectSdpInvoiceType | undefined> {
  const [invoice] = await db.select().from(sdpInvoices).where(eq(sdpInvoices.id, id));
  return invoice;
}

export async function getSdpInvoiceByToken(token: string): Promise<SelectSdpInvoiceType | undefined> {
  const [invoice] = await db.select().from(sdpInvoices).where(eq((sdpInvoices as any).viewToken, token));
  return invoice;
}

export async function generateSdpInvoiceNumber(countryId: string): Promise<string> {
  // Get country info for prefix
  const [country] = await db.select().from(countries).where(eq(countries.id, countryId));
  const prefix = country?.invoicePrefix || country?.code.toUpperCase() || 'SDP';
  
  // Get the next sequential number for this country
  const lastInvoice = await db
    .select({ invoiceNumber: sdpInvoices.invoiceNumber })
    .from(sdpInvoices)
    .where(eq(sdpInvoices.fromCountryId, countryId))
    .orderBy(sql`${sdpInvoices.createdAt} DESC`)
    .limit(1);

  let nextNumber = 1;
  if (lastInvoice.length > 0) {
    const lastNumber = lastInvoice[0].invoiceNumber.split('-').pop();
    nextNumber = parseInt(lastNumber || '0') + 1;
  }

  return `${prefix}-${nextNumber.toString().padStart(6, '0')}`;
}

export async function createSdpInvoiceFromTimesheet(timesheetId: string, invoiceData: Partial<InsertSdpInvoiceType>): Promise<SelectSdpInvoiceType> {
  // Get timesheet with related contract and business data
  const [timesheet] = await db
    .select()
    .from(timesheets)
    .leftJoin(contracts, eq(timesheets.contractId, contracts.id))
    .leftJoin(workers, eq(timesheets.workerId, workers.id))
    .leftJoin(businesses, eq(timesheets.businessId, businesses.id))
    .where(eq(timesheets.id, timesheetId));

  if (!timesheet) {
    throw new Error('Timesheet not found');
  }

  const contract = timesheet.contracts!;
  const worker = timesheet.workers!;
  const business = timesheet.businesses!;
  const timesheetData = timesheet.timesheets;

  // Get timesheet entries to calculate total hours
  const entries = await db
    .select()
    .from(timesheetEntries)
    .where(eq(timesheetEntries.timesheetId, timesheetId));

  const rateType = contract.rateType || 'hourly';
  const rate = parseFloat(contract.rate);
  if (!contract.rate || isNaN(rate) || rate <= 0) {
    throw new Error(`Contract ${contract.id} has no valid rate set — cannot generate invoice`);
  }
  let subtotal = 0;

  if (rateType === 'daily') {
    const totalDays = entries.reduce((sum, entry) => {
      const d = parseFloat(entry.daysWorked || '0');
      return sum + (isNaN(d) ? 0 : d);
    }, 0);
    if (totalDays <= 0) {
      throw new Error(`Timesheet ${timesheetId} has no daysWorked recorded in entries — cannot generate invoice`);
    }
    subtotal = totalDays * rate;
  } else if (rateType === 'annual') {
    const daysPresent = entries.filter((e: any) => e.isPresent || (parseFloat(e.daysWorked || '0') > 0)).length;
    subtotal = daysPresent * (rate / 260);
  } else {
    const totalHours = entries.reduce((sum, entry) => {
      const h = parseFloat(entry.hoursWorked || '0');
      return sum + (isNaN(h) ? 0 : h);
    }, 0);
    if (totalHours <= 0) {
      throw new Error(`Timesheet ${timesheetId} has no hoursWorked recorded in entries — cannot generate invoice`);
    }
    subtotal = totalHours * rate;
  }

  // Fetch SDP billing lines (commission/fees) for this contract
  const contractBillingLines = await getContractBillingLines(contract.id);
  const activeBillingLines = contractBillingLines.filter((bl: any) => bl.isActive);

  // Add billing line amounts to subtotal
  let billingLinesTotal = 0;
  const lineItems: { description: string; quantity: string; unitPrice: string; amount: string; sortOrder: number }[] = [];

  // Worker cost as first line item
  const unit = rateType === 'daily' ? 'day' : 'hr';
  const qty = rateType === 'daily'
    ? entries.reduce((sum, e) => { const d = parseFloat(e.daysWorked || '0'); return sum + (isNaN(d) ? 0 : d); }, 0)
    : entries.reduce((sum, e) => { const h = parseFloat(e.hoursWorked || '0'); return sum + (isNaN(h) ? 0 : h); }, 0);
  lineItems.push({
    description: `Worker cost — ${qty}${unit} @ ${contract.currency} ${rate}/${unit}`,
    quantity: qty.toString(),
    unitPrice: rate.toFixed(2),
    amount: subtotal.toFixed(2),
    sortOrder: 0,
  });

  // Add each active billing line
  let sortIdx = 1;
  for (const bl of activeBillingLines) {
    let blAmount = 0;
    const blCurrency = bl.currency || contract.currency;
    if (bl.lineType === 'percentage_of_pay') {
      blAmount = subtotal * (parseFloat(bl.rate || '0') / 100);
    } else if (bl.lineType === 'fixed_percentage') {
      blAmount = subtotal * (parseFloat(bl.rate || '0') / 100);
    } else {
      blAmount = parseFloat(bl.amount || bl.rate || '0');
    }
    billingLinesTotal += blAmount;
    const currencyLabel = blCurrency !== contract.currency ? ` (${blCurrency})` : '';
    lineItems.push({
      description: `${bl.description}${currencyLabel}`,
      quantity: '1',
      unitPrice: blAmount.toFixed(2),
      amount: blAmount.toFixed(2),
      sortOrder: sortIdx++,
    });
  }

  const invoiceSubtotal = subtotal + billingLinesTotal;

  // Determine SDP entity (country) - use worker's country as default
  const fromCountryId = worker.countryId || contract.countryId;
  if (!fromCountryId) {
    throw new Error('Unable to determine SDP entity country');
  }

  // Generate invoice number
  const invoiceNumber = await generateSdpInvoiceNumber(fromCountryId);

  // Get business country for GST calculation
  const businessCountry = business.accessibleCountries?.[0]; // Use first accessible country as business location
  const isCrossBorder = businessCountry && businessCountry !== fromCountryId;

  // Calculate GST/VAT if applicable
  let gstVatAmount = 0;
  let gstVatRate = 0;
  if (!isCrossBorder) {
    const countryGstRates: Record<string, number> = { 'au': 10, 'nz': 15, 'gb': 20, 'sg': 8, 'ie': 23, 'ca': 5 };
    gstVatRate = countryGstRates[fromCountryId.toLowerCase()] || 10;
    gstVatAmount = invoiceSubtotal * (gstVatRate / 100);
  }

  const totalAmount = invoiceSubtotal + gstVatAmount;

  const invoice: InsertSdpInvoiceType = {
    // Allow caller to override non-financial fields (e.g. invoiceDate, dueDate, purchaseOrderId)
    ...invoiceData,
    // Calculated financial fields always take precedence — never let req.body override them
    invoiceNumber,
    invoiceCategory: (business as any).isRegistered === false ? 'customer_billing' : 'sdp_services',
    invoiceDate: new Date(),
    dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days from now
    fromCountryId,
    toBusinessId: business.id,
    subtotal: invoiceSubtotal.toString(),
    gstVatAmount: gstVatAmount.toString(),
    gstVatRate: gstVatRate.toString(),
    totalAmount: totalAmount.toString(),
    currency: contract.currency,
    description: `Employment services for ${worker.firstName} ${worker.lastName} - Period: ${timesheetData.periodStart.toISOString().split('T')[0]} to ${timesheetData.periodEnd.toISOString().split('T')[0]}`,
    serviceType: 'timesheet_processing',
    periodStart: timesheetData.periodStart,
    periodEnd: timesheetData.periodEnd,
    isCrossBorder: !!isCrossBorder,
    businessCountry,
    timesheetId,
    contractId: contract.id,
    workerId: worker.id,
    status: 'draft',
    createdBy: invoiceData.createdBy!,
  };

  const created = await createSdpInvoice(invoice);

  // Save line items (worker cost + billing lines)
  if (lineItems.length > 0) {
    await createSdpInvoiceLineItems(created.id, lineItems);
  }

  return created;
}

// New SDP Invoice methods for editing, sending, and payment tracking
export async function updateSdpInvoice(id: string, updates: Partial<InsertSdpInvoiceType>): Promise<SelectSdpInvoiceType> {
  const [updated] = await db
    .update(sdpInvoices)
    .set({ 
      ...updates, 
      lastModified: new Date(),
      updatedAt: new Date() 
    })
    .where(eq(sdpInvoices.id, id))
    .returning();
  
  if (!updated) {
    throw new Error(`SDP Invoice with id ${id} not found`);
  }
  
  return updated;
}

export async function markSdpInvoiceAsSent(id: string): Promise<void> {
  console.log(`Marking invoice ${id} as sent...`);
  const [updated] = await db
    .update(sdpInvoices)
    .set({ 
      status: 'sent',
      sentAt: new Date(),
      lastModified: new Date(),
      updatedAt: new Date()
    })
    .where(eq(sdpInvoices.id, id))
    .returning();
  
  if (!updated) {
    throw new Error(`Failed to mark invoice ${id} as sent - invoice not found`);
  }
  
  console.log(`Invoice ${id} marked as sent successfully, new status: ${updated.status}`);
}

export async function markSdpInvoiceAsPaid(id: string, paidAmount: string, paidDate?: Date): Promise<void> {
  console.log(`Marking invoice ${id} as paid...`);
  const [updated] = await db
    .update(sdpInvoices)
    .set({
      status: 'paid',
      paidAt: paidDate || new Date(),
      paidAmount: paidAmount,
      lastModified: new Date(),
      updatedAt: new Date()
    })
    .where(eq(sdpInvoices.id, id))
    .returning();

  if (!updated) {
    throw new Error(`Failed to mark invoice ${id} as paid - invoice not found`);
  }

  console.log(`Invoice ${id} marked as paid successfully, new status: ${updated.status}`);
}

/**
 * Reverse a "mark as paid" — clears `paidAt`/`paidAmount` and decides the
 * resulting status:
 *   - if `dueDate` already passed → `overdue`
 *   - if invoice had `sentAt` (was sent at least once) → `sent`
 *   - otherwise → `issued`
 * This lets the admin edit and re-send, then mark paid again later.
 */
export async function markSdpInvoiceAsUnpaid(id: string): Promise<void> {
  const current = await getSdpInvoiceById(id);
  if (!current) throw new Error(`Invoice ${id} not found`);
  if (current.status !== 'paid') {
    throw new Error(`Only paid invoices can be marked unpaid (current: ${current.status})`);
  }

  const now = new Date();
  const due = current.dueDate ? new Date(current.dueDate as any) : null;
  let nextStatus: 'overdue' | 'sent' | 'issued';
  if (due && due.getTime() < now.getTime()) {
    nextStatus = 'overdue';
  } else if (current.sentAt) {
    nextStatus = 'sent';
  } else {
    nextStatus = 'issued';
  }

  await db
    .update(sdpInvoices)
    .set({
      status: nextStatus,
      paidAt: null,
      paidAmount: '0',
      lastModified: now,
      updatedAt: now,
    })
    .where(eq(sdpInvoices.id, id));
}

// SDP Invoice Line Items operations
export async function getSdpInvoiceLineItems(invoiceId: string): Promise<SelectSdpInvoiceLineItemType[]> {
  return await db
    .select()
    .from(sdpInvoiceLineItems)
    .where(eq(sdpInvoiceLineItems.invoiceId, invoiceId))
    .orderBy(sdpInvoiceLineItems.sortOrder);
}

export async function createSdpInvoiceLineItems(invoiceId: string, lineItems: Omit<InsertSdpInvoiceLineItemType, 'invoiceId'>[]): Promise<SelectSdpInvoiceLineItemType[]> {
  if (lineItems.length === 0) return [];
  
  const itemsWithInvoiceId = lineItems.map((item, index) => ({
    ...item,
    invoiceId,
    sortOrder: item.sortOrder ?? index,
  }));

  return await db
    .insert(sdpInvoiceLineItems)
    .values(itemsWithInvoiceId)
    .returning();
}

export async function updateSdpInvoiceLineItems(invoiceId: string, lineItems: Omit<InsertSdpInvoiceLineItemType, 'invoiceId'>[]): Promise<SelectSdpInvoiceLineItemType[]> {
  // Delete existing line items and insert new ones (atomic operation)
  await db.delete(sdpInvoiceLineItems).where(eq(sdpInvoiceLineItems.invoiceId, invoiceId));
  return await createSdpInvoiceLineItems(invoiceId, lineItems);
}

export async function deleteSdpInvoiceLineItems(invoiceId: string): Promise<void> {
  await db.delete(sdpInvoiceLineItems).where(eq(sdpInvoiceLineItems.invoiceId, invoiceId));
}

// SDP Invoice Timesheets junction (consolidated invoices)
export async function getSdpInvoiceTimesheets(invoiceId: string): Promise<{ timesheetId: string }[]> {
  return await db
    .select({ timesheetId: sdpInvoiceTimesheets.timesheetId })
    .from(sdpInvoiceTimesheets)
    .where(eq(sdpInvoiceTimesheets.invoiceId, invoiceId));
}

export async function linkTimesheetsToSdpInvoice(invoiceId: string, timesheetIds: string[]): Promise<void> {
  if (timesheetIds.length === 0) return;
  await db.insert(sdpInvoiceTimesheets).values(
    timesheetIds.map((timesheetId) => ({ invoiceId, timesheetId }))
  );
}

/**
 * The invoice that already bills this timesheet's worker cost to the business, so it is not put on
 * a consolidated invoice too. Combined pay period invoices are linked the same way but only count
 * when they carry the worker cost: SDP's invoice on an "auto_invoice" contract. The others hold
 * SDP fees or the host client's bill, and the worker cost is still to be invoiced.
 */
export async function getTimesheetSdpInvoiceLink(timesheetId: string): Promise<{ invoiceId: string; invoiceStatus: string } | null> {
  const rows = await db
    .select({
      invoiceId: sdpInvoiceTimesheets.invoiceId,
      invoiceStatus: sdpInvoices.status,
      payPeriodKey: sdpInvoices.payPeriodKey,
      category: sdpInvoices.invoiceCategory,
      billingMode: contracts.billingMode,
    })
    .from(sdpInvoiceTimesheets)
    .leftJoin(sdpInvoices, eq(sdpInvoiceTimesheets.invoiceId, sdpInvoices.id))
    .leftJoin(contracts, eq(sdpInvoices.contractId, contracts.id))
    .where(eq(sdpInvoiceTimesheets.timesheetId, timesheetId));
  const billsWorkerCost = rows.filter((r) =>
    !r.payPeriodKey || (r.category === 'sdp_services' && r.billingMode === 'auto_invoice'),
  );
  // A cancelled invoice frees its timesheets, so an active one wins.
  const row = billsWorkerCost.find((r) => r.invoiceStatus !== 'cancelled') ?? billsWorkerCost[0];
  return row ? { invoiceId: row.invoiceId, invoiceStatus: row.invoiceStatus ?? '' } : null;
}

export async function deleteSdpInvoiceById(id: string): Promise<void> {
  await db.delete(sdpInvoices).where(eq(sdpInvoices.id, id));
}
