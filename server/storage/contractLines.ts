/** Remuneration, rate, billing and tier discount lines of a contract. */
import { eq } from "drizzle-orm";
import {
  contractBillingLines,
  contractRateLines,
  contractTierDiscounts,
  remunerationLines,
  type InsertContractBillingLine,
  type InsertContractRateLine,
  type InsertContractTierDiscount,
  type InsertRemunerationLineType,
  type RemunerationLine,
  type SelectContractBillingLine,
  type SelectContractRateLine,
  type SelectContractTierDiscount,
} from "@shared/schema";
import { db } from "../db";

// Remuneration Line operations
export async function createRemunerationLines(lines: InsertRemunerationLineType[]): Promise<void> {
  if (lines.length === 0) return;
  await db.insert(remunerationLines).values(lines);
}

export async function getRemunerationLinesByContractId(contractId: string): Promise<RemunerationLine[]> {
  return await db
    .select()
    .from(remunerationLines)
    .where(eq(remunerationLines.contractId, contractId));
}

export async function deleteRemunerationLinesByContractId(contractId: string): Promise<void> {
  await db
    .delete(remunerationLines)
    .where(eq(remunerationLines.contractId, contractId));
}

export async function replaceRemunerationLines(contractId: string, lines: InsertRemunerationLineType[]): Promise<RemunerationLine[]> {
  return await db.transaction(async (tx) => {
    await tx.delete(remunerationLines).where(eq(remunerationLines.contractId, contractId));
    if (lines.length === 0) return [];
    return await tx
      .insert(remunerationLines)
      .values(lines.map((line) => ({ ...line, contractId })))
      .returning();
  });
}

export async function createRemunerationLine(line: InsertRemunerationLineType): Promise<RemunerationLine> {
  const [created] = await db.insert(remunerationLines).values(line).returning();
  return created;
}

export async function updateRemunerationLine(id: string, data: Partial<InsertRemunerationLineType>): Promise<RemunerationLine> {
  const [updated] = await db
    .update(remunerationLines)
    .set(data)
    .where(eq(remunerationLines.id, id))
    .returning();
  return updated;
}

export async function deleteRemunerationLine(id: string): Promise<void> {
  await db
    .delete(remunerationLines)
    .where(eq(remunerationLines.id, id));
}

// Contract Rate Lines
export async function getContractRateLines(contractId: string): Promise<SelectContractRateLine[]> {
  return await db
    .select()
    .from(contractRateLines)
    .where(eq(contractRateLines.contractId, contractId))
    .orderBy(contractRateLines.sortOrder);
}

export async function createContractRateLine(data: InsertContractRateLine): Promise<SelectContractRateLine> {
  const [line] = await db.insert(contractRateLines).values(data).returning();
  return line;
}

export async function updateContractRateLine(id: string, data: Partial<InsertContractRateLine>): Promise<SelectContractRateLine> {
  const [line] = await db
    .update(contractRateLines)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(contractRateLines.id, id))
    .returning();
  return line;
}

export async function deleteContractRateLine(id: string): Promise<void> {
  await db.delete(contractRateLines).where(eq(contractRateLines.id, id));
}

export async function replaceContractRateLines(contractId: string, lines: InsertContractRateLine[]): Promise<SelectContractRateLine[]> {
  await db.delete(contractRateLines).where(eq(contractRateLines.contractId, contractId));
  if (lines.length === 0) return [];
  return await db.insert(contractRateLines).values(lines).returning();
}

// Contract Tier Discounts (client-billing discount steps)
export async function getContractTierDiscounts(contractId: string): Promise<SelectContractTierDiscount[]> {
  return await db
    .select()
    .from(contractTierDiscounts)
    .where(eq(contractTierDiscounts.contractId, contractId))
    .orderBy(contractTierDiscounts.monthsAfterStart);
}

export async function replaceContractTierDiscounts(contractId: string, rows: InsertContractTierDiscount[]): Promise<SelectContractTierDiscount[]> {
  await db.delete(contractTierDiscounts).where(eq(contractTierDiscounts.contractId, contractId));
  if (rows.length === 0) return [];
  return await db.insert(contractTierDiscounts).values(rows).returning();
}

// Contract Billing Lines (SDP-only)
export async function getContractBillingLines(contractId: string): Promise<SelectContractBillingLine[]> {
  return await db
    .select()
    .from(contractBillingLines)
    .where(eq(contractBillingLines.contractId, contractId))
    .orderBy(contractBillingLines.sortOrder);
}

export async function createContractBillingLine(data: InsertContractBillingLine): Promise<SelectContractBillingLine> {
  const [line] = await db.insert(contractBillingLines).values(data).returning();
  return line;
}

export async function updateContractBillingLine(id: string, data: Partial<InsertContractBillingLine>): Promise<SelectContractBillingLine> {
  const [line] = await db
    .update(contractBillingLines)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(contractBillingLines.id, id))
    .returning();
  return line;
}

export async function deleteContractBillingLine(id: string): Promise<void> {
  await db.delete(contractBillingLines).where(eq(contractBillingLines.id, id));
}

export async function replaceContractBillingLines(contractId: string, lines: InsertContractBillingLine[]): Promise<SelectContractBillingLine[]> {
  await db.delete(contractBillingLines).where(eq(contractBillingLines.contractId, contractId));
  if (lines.length === 0) return [];
  return await db.insert(contractBillingLines).values(lines).returning();
}
