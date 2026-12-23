/** Purchase orders. */
import { eq } from "drizzle-orm";
import {
  businesses,
  contracts,
  purchaseOrders,
  workers,
  type InsertPurchaseOrder,
  type SelectPurchaseOrder,
} from "@shared/schema";
import { db } from "../db";

// Purchase Orders
export async function getPurchaseOrdersByContract(contractId: string): Promise<SelectPurchaseOrder[]> {
  return await db
    .select()
    .from(purchaseOrders)
    .where(eq(purchaseOrders.contractId, contractId))
    .orderBy(purchaseOrders.createdAt);
}

export async function getPurchaseOrdersForBusiness(businessId: string): Promise<(SelectPurchaseOrder & { contractWorkerName?: string; businessName?: string })[]> {
  const rows = await db
    .select({
      po: purchaseOrders,
      workerFirstName: workers.firstName,
      workerLastName: workers.lastName,
      workerEmail: workers.email,
      businessName: businesses.name,
      contract: contracts,
    })
    .from(purchaseOrders)
    .innerJoin(contracts, eq(purchaseOrders.contractId, contracts.id))
    .innerJoin(workers, eq(contracts.workerId, workers.id))
    .innerJoin(businesses, eq(contracts.businessId, businesses.id))
    .where(eq(contracts.businessId, businessId));
  return rows.map(r => ({
    ...r.po,
    contractWorkerName: `${r.workerFirstName} ${r.workerLastName}`.trim(),
    workerEmail: r.workerEmail,
    businessName: r.businessName,
    contract: r.contract,
  })) as any;
}

export async function getAllPurchaseOrders(filters?: { businessId?: string; status?: string }): Promise<(SelectPurchaseOrder & { contractWorkerName?: string; businessName?: string })[]> {
  const rows = await db
    .select({
      po: purchaseOrders,
      workerFirstName: workers.firstName,
      workerLastName: workers.lastName,
      workerEmail: workers.email,
      businessName: businesses.name,
      contract: contracts,
    })
    .from(purchaseOrders)
    .innerJoin(contracts, eq(purchaseOrders.contractId, contracts.id))
    .innerJoin(workers, eq(contracts.workerId, workers.id))
    .innerJoin(businesses, eq(contracts.businessId, businesses.id));
  return rows.map(r => ({
    ...r.po,
    contractWorkerName: `${r.workerFirstName} ${r.workerLastName}`.trim(),
    workerEmail: r.workerEmail,
    businessName: r.businessName,
    contract: r.contract,
  })) as any;
}

export async function createPurchaseOrder(data: InsertPurchaseOrder): Promise<SelectPurchaseOrder> {
  const [po] = await db.insert(purchaseOrders).values(data).returning();
  return po;
}

export async function updatePurchaseOrder(id: string, data: Partial<InsertPurchaseOrder>): Promise<SelectPurchaseOrder> {
  const [po] = await db
    .update(purchaseOrders)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(purchaseOrders.id, id))
    .returning();
  return po;
}

export async function deletePurchaseOrder(id: string): Promise<void> {
  await db.delete(purchaseOrders).where(eq(purchaseOrders.id, id));
}

// Purchase Order helpers
export async function getPurchaseOrderById(id: string): Promise<SelectPurchaseOrder | undefined> {
  const [po] = await db.select().from(purchaseOrders).where(eq(purchaseOrders.id, id));
  return po;
}

export async function updatePurchaseOrderInvoicedAmount(id: string, delta: number): Promise<void> {
  const po = await getPurchaseOrderById(id);
  if (!po) return;
  const newInvoiced = parseFloat(po.invoicedToDate ?? '0') + delta;
  const authorised = parseFloat(po.authorisedValue ?? '0');
  const newStatus = newInvoiced >= authorised ? 'exhausted' : (po.status === 'exhausted' && newInvoiced < authorised ? 'open' : po.status);
  await db.update(purchaseOrders).set({
    invoicedToDate: newInvoiced.toFixed(2),
    status: newStatus as any,
  }).where(eq(purchaseOrders.id, id));
}
