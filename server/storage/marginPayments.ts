/** Margin payments. */
import { desc, eq, inArray } from "drizzle-orm";
import {
  contracts,
  marginPayments,
  sdpInvoices,
  type InsertMarginPaymentType,
  type SelectMarginPaymentType,
} from "@shared/schema";
import { notFound } from "../lib/errors";
import { db } from "../db";

// Margin Payment operations
export async function getMarginPaymentsByInvoice(invoiceId: string): Promise<SelectMarginPaymentType[]> {
  return await db
    .select()
    .from(marginPayments)
    .where(eq(marginPayments.sdpInvoiceId, invoiceId))
    .orderBy(marginPayments.createdAt);
}

export async function getMarginPaymentsByBusiness(businessId: string): Promise<SelectMarginPaymentType[]> {
  // Join invoice + contract info so the business-side UI can show invoice
  // number / period / amount + contract details alongside each margin row
  // without N+1 calls.
  const rows = await db
    .select({
      payment: marginPayments,
      invoice: sdpInvoices,
      contract: contracts,
    })
    .from(marginPayments)
    .leftJoin(sdpInvoices, eq(marginPayments.sdpInvoiceId, sdpInvoices.id))
    .leftJoin(contracts, eq(marginPayments.contractId, contracts.id))
    .where(eq(marginPayments.businessId, businessId))
    .orderBy(desc(marginPayments.createdAt));

  return rows.map(r => ({ ...r.payment, invoice: r.invoice, contract: r.contract })) as any;
}

export async function getMarginPaymentsForBusinessIds(businessIds: string[]): Promise<SelectMarginPaymentType[]> {
  if (businessIds.length === 0) return [];
  // Same join shape as getMarginPaymentsByBusiness, but for a set of business
  // ids (used to fetch all margins across an employing business's host clients).
  const rows = await db
    .select({
      payment: marginPayments,
      invoice: sdpInvoices,
      contract: contracts,
    })
    .from(marginPayments)
    .leftJoin(sdpInvoices, eq(marginPayments.sdpInvoiceId, sdpInvoices.id))
    .leftJoin(contracts, eq(marginPayments.contractId, contracts.id))
    .where(inArray(marginPayments.businessId, businessIds))
    .orderBy(desc(marginPayments.createdAt));

  return rows.map(r => ({ ...r.payment, invoice: r.invoice, contract: r.contract })) as any;
}

export async function getAllMarginPayments(): Promise<SelectMarginPaymentType[]> {
  return await db
    .select()
    .from(marginPayments)
    .orderBy(marginPayments.createdAt);
}

export async function createMarginPayment(payment: InsertMarginPaymentType): Promise<SelectMarginPaymentType> {
  const [created] = await db
    .insert(marginPayments)
    .values(payment)
    .returning();
  return created;
}

export async function updateMarginPayment(id: string, updates: Partial<InsertMarginPaymentType>): Promise<SelectMarginPaymentType> {
  const [updated] = await db
    .update(marginPayments)
    .set({ ...updates, updatedAt: new Date() })
    .where(eq(marginPayments.id, id))
    .returning();
  
  if (!updated) {
    throw notFound("Margin payment not found");
  }
  
  return updated;
}

export async function deleteMarginPayment(id: string): Promise<void> {
  await db.delete(marginPayments).where(eq(marginPayments.id, id));
}
