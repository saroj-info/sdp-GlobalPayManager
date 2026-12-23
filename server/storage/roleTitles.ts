/** Role titles. */
import { and, eq, sql } from "drizzle-orm";
import { roleTitles, type InsertRoleTitle, type RoleTitle } from "@shared/schema";
import { db } from "../db";

// Role title operations
export async function getRoleTitle(id: string): Promise<RoleTitle | undefined> {
  const [roleTitle] = await db.select().from(roleTitles).where(eq(roleTitles.id, id));
  return roleTitle;
}

export async function getRoleTitlesByBusiness(businessId: string): Promise<RoleTitle[]> {
  return await db.select().from(roleTitles).where(eq(roleTitles.businessId, businessId));
}

export async function getGlobalRoleTitles(): Promise<RoleTitle[]> {
  return await db.select().from(roleTitles).where(sql`${roleTitles.businessId} IS NULL`);
}

export async function getAllRoleTitles(): Promise<RoleTitle[]> {
  return await db.select().from(roleTitles);
}

export async function getRoleTitleByName(title: string, businessId: string): Promise<RoleTitle | undefined> {
  const [roleTitle] = await db
    .select()
    .from(roleTitles)
    .where(and(
      eq(roleTitles.title, title),
      eq(roleTitles.businessId, businessId)
    ));
  return roleTitle;
}

export async function createRoleTitle(roleTitle: InsertRoleTitle): Promise<RoleTitle> {
  const [created] = await db.insert(roleTitles).values(roleTitle).returning();
  return created;
}
