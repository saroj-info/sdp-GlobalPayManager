/** Pay items. */
import { and, eq, isNull, or } from "drizzle-orm";
import { payItems, type InsertPayItemType, type PayItem } from "@shared/schema";
import { db } from "../db";

// Pay Item operations — business-scoped (own + globals) or global-only.
// When `countryId` is provided, restrict to items whose country matches OR is null (global-country).
export async function getPayItemsForBusiness(businessId: string | null, countryId?: string | null): Promise<PayItem[]> {
  const countryFilter = countryId
    ? or(eq(payItems.countryId, countryId), isNull(payItems.countryId))
    : undefined;
  const scopeFilter = businessId
    ? or(eq(payItems.businessId, businessId), isNull(payItems.businessId))
    : isNull(payItems.businessId);
  return await db
    .select()
    .from(payItems)
    .where(
      and(
        eq(payItems.isActive, true),
        scopeFilter,
        ...(countryFilter ? [countryFilter] : [])
      )
    );
}

export async function getAllPayItems(countryId?: string | null): Promise<PayItem[]> {
  const countryFilter = countryId
    ? or(eq(payItems.countryId, countryId), isNull(payItems.countryId))
    : undefined;
  return await db
    .select()
    .from(payItems)
    .where(
      and(
        eq(payItems.isActive, true),
        ...(countryFilter ? [countryFilter] : [])
      )
    );
}

export async function getPayItem(id: string): Promise<PayItem | undefined> {
  const [row] = await db.select().from(payItems).where(eq(payItems.id, id));
  return row;
}

export async function createPayItem(payItem: InsertPayItemType): Promise<PayItem> {
  const [created] = await db.insert(payItems).values(payItem as any).returning();
  return created;
}

export async function updatePayItem(id: string, data: Partial<InsertPayItemType>): Promise<PayItem> {
  const [updated] = await db
    .update(payItems)
    .set({ ...(data as any), updatedAt: new Date() })
    .where(eq(payItems.id, id))
    .returning();
  return updated;
}

export async function deletePayItem(id: string): Promise<void> {
  // Soft-delete by toggling isActive so existing remuneration lines can still resolve the link
  await db.update(payItems).set({ isActive: false, updatedAt: new Date() }).where(eq(payItems.id, id));
}
