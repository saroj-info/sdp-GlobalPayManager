/** Contracts. */
import { and, eq, gt, inArray, isNull, or } from "drizzle-orm";
import {
  businesses,
  contracts,
  countries,
  roleTitles,
  thirdPartyBusinesses,
  workers,
  type Business,
  type Contract,
  type Country,
  type InsertContract,
  type RoleTitle,
  type Worker,
} from "@shared/schema";
import { db } from "../db";

// Contract operations
export async function getContractsByBusiness(businessId: string): Promise<(Contract & { worker: Worker; country: Country; roleTitle?: RoleTitle; thirdPartyBusinessName?: string })[]> {
  const result = await db
    .select()
    .from(contracts)
    .innerJoin(workers, eq(contracts.workerId, workers.id))
    .innerJoin(countries, eq(contracts.countryId, countries.id))
    .leftJoin(roleTitles, eq(contracts.roleTitleId, roleTitles.id))
    .leftJoin(thirdPartyBusinesses, eq(contracts.thirdPartyBusinessId, thirdPartyBusinesses.id))
    .where(eq(contracts.businessId, businessId));

  return result.map(row => ({
    ...row.contracts,
    worker: row.workers,
    country: row.countries,
    roleTitle: row.role_titles || undefined,
    thirdPartyBusinessName: row.third_party_businesses?.name || undefined
  }));
}

export async function getContractsByWorker(workerId: string): Promise<(Contract & { business: Business; country: Country; roleTitle?: RoleTitle })[]> {
  const result = await db
    .select()
    .from(contracts)
    .innerJoin(businesses, eq(contracts.businessId, businesses.id))
    .innerJoin(countries, eq(contracts.countryId, countries.id))
    .leftJoin(roleTitles, eq(contracts.roleTitleId, roleTitles.id))
    .where(eq(contracts.workerId, workerId));

  return result.map(row => ({
    ...row.contracts,
    business: row.businesses,
    country: row.countries,
    roleTitle: row.role_titles || undefined
  }));
}

export async function hasLiveContractForWorker(workerId: string): Promise<boolean> {
  // "Live" = draft/pending/active-shaped statuses (i.e. anything that could
  // still be worked or invoiced against) AND end_date is either open or
  // still in the future. Excludes terminated and completed. Excludes rows
  // whose fixed term has already passed even if the status wasn't flipped.
  const [row] = await db
    .select({ id: contracts.id })
    .from(contracts)
    .where(
      and(
        eq(contracts.workerId, workerId),
        inArray(contracts.status, ['draft', 'pending_sdp_review', 'ready_to_issue', 'pending', 'active'] as any),
        or(isNull(contracts.endDate), gt(contracts.endDate, new Date())),
      ),
    )
    .limit(1);
  return !!row;
}

export async function getLiveContractsForWorkerAndBusiness(
  workerId: string,
  businessId: string,
): Promise<Contract[]> {
  // Same "live" shape as hasLiveContractForWorker, additionally scoped to a
  // specific business — used by the unlink guard.
  return await db
    .select()
    .from(contracts)
    .where(
      and(
        eq(contracts.workerId, workerId),
        eq(contracts.businessId, businessId),
        inArray(contracts.status, ['draft', 'pending_sdp_review', 'ready_to_issue', 'pending', 'active'] as any),
        or(isNull(contracts.endDate), gt(contracts.endDate, new Date())),
      ),
    );
}

export async function getAllContracts(): Promise<(Contract & { worker: Worker; business: Business; country: Country; roleTitle?: RoleTitle; thirdPartyBusinessName?: string })[]> {
  const result = await db
    .select()
    .from(contracts)
    .innerJoin(workers, eq(contracts.workerId, workers.id))
    .innerJoin(businesses, eq(contracts.businessId, businesses.id))
    .innerJoin(countries, eq(contracts.countryId, countries.id))
    .leftJoin(roleTitles, eq(contracts.roleTitleId, roleTitles.id))
    .leftJoin(thirdPartyBusinesses, eq(contracts.thirdPartyBusinessId, thirdPartyBusinesses.id));

  return result.map(row => ({
    ...row.contracts,
    worker: row.workers,
    business: row.businesses,
    country: row.countries,
    roleTitle: row.role_titles || undefined,
    thirdPartyBusinessName: row.third_party_businesses?.name || undefined
  }));
}

export async function getContractsByCustomerBusiness(customerBusinessId: string): Promise<(Contract & { worker: Worker; business: Business; country: Country })[]> {
  const result = await db
    .select()
    .from(contracts)
    .innerJoin(workers, eq(contracts.workerId, workers.id))
    .innerJoin(businesses, eq(contracts.businessId, businesses.id))
    .innerJoin(countries, eq(contracts.countryId, countries.id))
    .where(eq(contracts.customerBusinessId, customerBusinessId));

  return result.map(row => ({
    ...row.contracts,
    worker: row.workers,
    business: row.businesses,
    country: row.countries,
  }));
}

export async function createContract(contract: InsertContract): Promise<Contract> {
  const [created] = await db.insert(contracts).values(contract).returning();
  return created;
}

export async function getContractById(id: string): Promise<Contract | undefined> {
  const [contract] = await db.select().from(contracts).where(eq(contracts.id, id));
  return contract;
}

export async function updateContract(id: string, updates: Partial<InsertContract>): Promise<Contract> {
  const [updated] = await db
    .update(contracts)
    .set({
      ...updates,
      updatedAt: new Date(),
    })
    .where(eq(contracts.id, id))
    .returning();
  return updated;
}

export async function getContract(id: string): Promise<Contract | undefined> {
  const [contract] = await db.select().from(contracts).where(eq(contracts.id, id));
  return contract;
}

export async function updateContractStatus(id: string, status: string): Promise<void> {
  await db
    .update(contracts)
    .set({
      status: status as any,
      updatedAt: new Date(),
    })
    .where(eq(contracts.id, id));
}

export async function getContracts(): Promise<Contract[]> {
  return await db.select().from(contracts);
}
