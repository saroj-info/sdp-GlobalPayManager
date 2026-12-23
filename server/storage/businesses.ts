/** Customer businesses, host clients, the SDP-owned business and third-party businesses. */
import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import {
  businesses,
  countries,
  thirdPartyBusinesses,
  users,
  workers,
  type Business,
  type Country,
  type InsertBusiness,
  type InsertThirdPartyBusiness,
  type ThirdPartyBusiness,
  type User,
} from "@shared/schema";
import { db } from "../db";
import { toPublicUser } from "../lib/publicUser";
import { getUser } from "./users";

// Business operations
export async function createBusiness(business: InsertBusiness): Promise<Business> {
  const [created] = await db.insert(businesses).values(business).returning();
  return created;
}

export async function getBusinessByOwnerId(ownerId: string): Promise<Business | undefined> {
  // A user can also own host-client rows (isRegistered = false). Prefer the
  // registered business, oldest first, so the result never depends on row order.
  const [business] = await db
    .select()
    .from(businesses)
    .where(eq(businesses.ownerId, ownerId))
    .orderBy(desc(businesses.isRegistered), businesses.createdAt, businesses.id)
    .limit(1);
  return business;
}

export async function getBusinessById(businessId: string): Promise<Business | undefined> {
  const [business] = await db.select().from(businesses).where(eq(businesses.id, businessId));
  return business;
}

export async function updateBusiness(businessId: string, updates: Partial<Business>): Promise<Business | undefined> {
  const [updated] = await db
    .update(businesses)
    .set({ ...updates, updatedAt: new Date() } as any)
    .where(eq(businesses.id, businessId))
    .returning();
  return updated;
}

// Get businesses a user has access to (either as owner or through accessibleBusinessIds)
export async function getBusinessesForUser(userId: string): Promise<Business[]> {
  // Get user to check their accessibleBusinessIds
  const user = await getUser(userId);
  if (!user) return [];

  // Find businesses where user is owner
  const ownedBusinesses = await db
    .select()
    .from(businesses)
    .where(eq(businesses.ownerId, userId))
    .orderBy(businesses.createdAt, businesses.id);

  // Find businesses user has access to via accessibleBusinessIds
  let accessibleBusinesses: Business[] = [];
  if (user.accessibleBusinessIds && user.accessibleBusinessIds.length > 0) {
    accessibleBusinesses = await db
      .select()
      .from(businesses)
      .where(inArray(businesses.id, user.accessibleBusinessIds))
      .orderBy(businesses.createdAt, businesses.id);
  }

  // Combine and deduplicate businesses
  const allBusinesses = [...ownedBusinesses, ...accessibleBusinesses];
  const uniqueBusinesses = allBusinesses.filter((business, index, self) => 
    self.findIndex(b => b.id === business.id) === index
  );
  
  return uniqueBusinesses;
}

// Get business users (non-SDP users) optionally filtered by country
export async function getBusinessUsersByCountry(countryId?: string): Promise<(User & { country?: Country; business?: Business })[]> {
  const query = db
    .select({
      user: users,
      country: countries,
      business: businesses
    })
    .from(users)
    .leftJoin(countries, eq(users.country, countries.id))
    .leftJoin(businesses, eq(businesses.ownerId, users.id))
    .where(
      and(
        inArray(users.userType, ['business_user', 'worker', 'third_party_business']),
        countryId ? eq(users.country, countryId) : undefined
      )
    )
    .orderBy(users.firstName, users.lastName);

  const result = await query;
  
  return result.map(row => ({
    ...toPublicUser(row.user),
    country: (row.country || undefined) as any,
    business: row.business || undefined
  })) as any;
}

export async function getBusinessUsersOverview(countryId?: string, businessIds: string[] | null = null): Promise<any[]> {
  // `users.country` is a free-text varchar (signup field), NOT a foreign key.
  // Trying `eq(users.country, countries.id)` returned null for ~every user
  // and made every row group under "Unknown Country". Real country info
  // lives on:
  //   - workers.countryId          (for worker users)
  //   - businesses.accessibleCountries[0] (for business owners)
  // So we LEFT JOIN both and pick whichever resolves.
  //
  // When `countryId` is provided we narrow at the DB layer so the response
  // only contains users associated with that country — either via their
  // worker row or via a business they own. The frontend used to fetch
  // everyone and filter in-browser, which is wasteful at scale.
  // Business resolution per user:
  //   1. Owned business → `businesses.ownerId = users.id` (business owners)
  //   2. Employing business → look up via `workers.businessId` (worker users)
  // Worker users don't own a business, but they DO have one they work for —
  // join the businesses table a SECOND time via an alias so we can attach
  // either source as `business` on the result.
  const workerBusinesses = alias(businesses, 'worker_businesses');

  const baseWhere = inArray(users.userType, ['business_user', 'worker', 'third_party_business']);
  const whereClause = countryId
    ? and(
        baseWhere,
        // Match worker country OR a business that lists this country as accessible.
        // `accessibleCountries` is a text[] column, so we use raw SQL for ANY().
        or(
          eq(workers.countryId, countryId),
          sql`${countryId} = ANY(${businesses.accessibleCountries})`,
          sql`${countryId} = ANY(${workerBusinesses.accessibleCountries})`,
        ) as any,
      )
    : baseWhere;

  const rows = await db
    .select({
      user: users,
      worker: workers,
      business: businesses,
      workerBusiness: workerBusinesses,
    })
    .from(users)
    .leftJoin(workers, eq(workers.userId, users.id))
    .leftJoin(businesses, eq(businesses.ownerId, users.id))
    .leftJoin(workerBusinesses, eq(workerBusinesses.id, workers.businessId))
    .where(whereClause)
    .orderBy(users.firstName, users.lastName);

  // An agent sees only users of its assigned businesses (`null` = no limit).
  const inScope = (row: any) => !businessIds || [row.business?.id, row.business?.parentBusinessId, row.worker?.businessId,
    ...(row.user.userType === 'business_user' ? row.user.accessibleBusinessIds ?? [] : [])].some((id) => !!id && businessIds.includes(id));

  // Resolve country + the user's effective business. Business picks the
  // owned-business first; for worker users (no owned business) we fall
  // back to the worker's employing business via `workers.businessId`.
  const countryIdSet = new Set<string>();
  const enriched = rows.filter(inScope).map((row: any) => {
    const effectiveBusiness = row.business || row.workerBusiness || null;
    const resolvedCountryId: string | null =
      row.worker?.countryId ||
      (Array.isArray(effectiveBusiness?.accessibleCountries) && effectiveBusiness.accessibleCountries[0]) ||
      null;
    if (resolvedCountryId) countryIdSet.add(resolvedCountryId);
    return { ...row, effectiveBusiness, resolvedCountryId };
  });

  // Single batched lookup for all referenced countries.
  const countryList = countryIdSet.size > 0
    ? await db.select().from(countries).where(inArray(countries.id, Array.from(countryIdSet)))
    : [];
  const countryById = new Map<string, any>(countryList.map((c) => [c.id, c]));

  // Group users by country.
  const groupedByCountry: Record<string, any> = {};
  for (const row of enriched) {
    const cid = row.resolvedCountryId || 'unknown';
    const country = row.resolvedCountryId
      ? countryById.get(row.resolvedCountryId) || { id: 'unknown', name: 'Unknown Country', code: 'XX' }
      : { id: 'unknown', name: 'Unknown Country', code: 'XX' };

    if (!groupedByCountry[cid]) {
      groupedByCountry[cid] = {
        country,
        users: [],
        businessCount: 0,
        activeUserCount: 0,
        businessIds: new Set<string>(),
      };
    }

    groupedByCountry[cid].users.push({
      ...toPublicUser(row.user),
      // Surface the worker.workerType (employee / contractor / third_party_worker)
      // so the UI can render a precise role label. For business owners this
      // stays null and the UI falls back to the userType label ("Owner").
      workerType: row.worker?.workerType ?? null,
      business: row.effectiveBusiness,
      country,
    });

    if (row.user.isActive) groupedByCountry[cid].activeUserCount += 1;
    if (row.effectiveBusiness?.id) groupedByCountry[cid].businessIds.add(row.effectiveBusiness.id);
  }

  // Stable output: real countries by name, "Unknown" last.
  return Object.values(groupedByCountry)
    .map((group: any) => ({
      country: group.country,
      users: group.users,
      businessCount: group.businessIds.size,
      activeUserCount: group.activeUserCount,
    }))
    .sort((a, b) => {
      if (a.country.id === 'unknown') return 1;
      if (b.country.id === 'unknown') return -1;
      return (a.country.name || '').localeCompare(b.country.name || '');
    });
}

// Helper method to get primary business for a user (for backwards compatibility)
export async function getPrimaryBusinessForUser(userId: string): Promise<Business | undefined> {
  const businesses = await getBusinessesForUser(userId);

  // A user can own host-client rows (isRegistered = false) next to, or
  // instead of, their real business: POST /api/businesses/host-clients makes
  // the creator the owner. A registered business must win over those, for the
  // owner and for a team member alike; a host-client login has only its own
  // unregistered row and still resolves to it.
  const isCustomerBusiness = (b: Business) => b.isRegistered !== false;
  return businesses.find(b => b.ownerId === userId && isCustomerBusiness(b))
    ?? businesses.find(isCustomerBusiness)
    ?? businesses.find(b => b.ownerId === userId)
    ?? businesses[0];
}

/**
 * List every user who can access a given business:
 *   - the owner (businesses.ownerId)
 *   - any user whose `accessibleBusinessIds` array contains this businessId
 *     AND whose userType is 'business_user' (excludes SDP agents whose
 *     accessibleBusinessIds is used for a separate scoping concern).
 * Each row is tagged with `role: 'owner' | 'member'` so the UI can sort
 * and gate destructive actions accordingly.
 */
export async function getBusinessMembers(businessId: string): Promise<(User & { role: 'owner' | 'member' })[]> {
  const business = await getBusinessById(businessId);
  if (!business) return [];

  const ownerRow = await getUser(business.ownerId);
  const memberRows = await db
    .select()
    .from(users)
    .where(
      and(
        eq(users.userType, 'business_user'),
        // accessibleBusinessIds is text[] — check membership with the `?` (any) op
        sql`${businessId} = ANY(${users.accessibleBusinessIds})`,
        // exclude the owner from the membership scan; they're added back below
        ownerRow ? sql`${users.id} != ${business.ownerId}` : sql`true`,
      ),
    );

  const tagged: (User & { role: 'owner' | 'member' })[] = [];
  if (ownerRow) tagged.push({ ...ownerRow, role: 'owner' });
  for (const m of memberRows) tagged.push({ ...m, role: 'member' });
  return tagged;
}

/**
 * Revoke a member's access by removing the businessId from their
 * `accessibleBusinessIds` array. Does NOT delete the user — they keep their
 * login and any other business memberships they had. The business owner
 * cannot be removed through this path (caller must check).
 */
export async function removeBusinessMember(businessId: string, userId: string): Promise<void> {
  const user = await getUser(userId);
  if (!user) return;
  const current = (user.accessibleBusinessIds ?? []) as string[];
  const next = current.filter(id => id !== businessId);
  if (next.length === current.length) return; // nothing changed
  await db
    .update(users)
    .set({ accessibleBusinessIds: next, updatedAt: new Date() })
    .where(eq(users.id, userId));
}

export async function updateBusinessCountryAccess(businessId: string, countryIds: string[]): Promise<void> {
  await db
    .update(businesses)
    .set({
      accessibleCountries: countryIds,
      updatedAt: new Date(),
    })
    .where(eq(businesses.id, businessId));
}

export async function getHostClientsForBusiness(parentBusinessId: string): Promise<Business[]> {
  return await db
    .select()
    .from(businesses)
    .where(
      and(
        eq(businesses.parentBusinessId, parentBusinessId),
        eq(businesses.isRegistered, false)
      )
    );
}

export async function createHostClient(data: { name: string; contactEmail?: string; contactName?: string; address?: string; parentBusinessId: string; ownerId: string }): Promise<Business> {
  const [hostClient] = await db
    .insert(businesses)
    .values({
      name: data.name,
      ownerId: data.ownerId,
      isRegistered: false,
      parentBusinessId: data.parentBusinessId,
      contactEmail: data.contactEmail || null,
      contactName: data.contactName || null,
      address: data.address || null,
      accessibleCountries: [],
    })
    .returning();
  return hostClient;
}

// Third-party business operations
export async function createThirdPartyBusiness(thirdPartyBusiness: InsertThirdPartyBusiness): Promise<ThirdPartyBusiness> {
  const [created] = await db.insert(thirdPartyBusinesses).values(thirdPartyBusiness).returning();
  return created;
}

export async function getThirdPartyBusinessByDetails(
  name: string, 
  email: string, 
  employingBusinessId: string
): Promise<ThirdPartyBusiness | undefined> {
  const [business] = await db
    .select()
    .from(thirdPartyBusinesses)
    .where(
      and(
        eq(thirdPartyBusinesses.name, name),
        eq(thirdPartyBusinesses.email, email),
        eq(thirdPartyBusinesses.employingBusinessId, employingBusinessId)
      )
    );
  return business;
}

export async function getThirdPartyBusinessesByEmployingBusiness(employingBusinessId: string): Promise<ThirdPartyBusiness[]> {
  return await db
    .select()
    .from(thirdPartyBusinesses)
    .where(eq(thirdPartyBusinesses.employingBusinessId, employingBusinessId));
}

export async function getThirdPartyBusinessById(id: string): Promise<ThirdPartyBusiness | undefined> {
  const [business] = await db
    .select()
    .from(thirdPartyBusinesses)
    .where(eq(thirdPartyBusinesses.id, id));
  return business;
}

export async function getBusinesses(): Promise<Business[]> {
  return await db.select().from(businesses);
}

export async function ensureSdpOwnedBusiness(): Promise<Business> {
  const [existing] = await db
    .select()
    .from(businesses)
    .where(eq(businesses.isSdpOwned, true))
    .limit(1);
  if (existing) return existing;

  // Owner has to be a real user for the FK. Prefer a super_admin; fall back
  // to any sdp_internal user (covers seed setups where the super_admin row
  // hasn't been promoted yet).
  let [owner] = await db
    .select()
    .from(users)
    .where(eq(users.sdpRole, 'sdp_super_admin'))
    .limit(1);
  if (!owner) {
    [owner] = await db
      .select()
      .from(users)
      .where(eq(users.userType, 'sdp_internal'))
      .limit(1);
  }
  if (!owner) {
    throw new Error('Cannot ensure SDP-owned business: no sdp_internal user exists to own the row');
  }

  try {
    const [created] = await db
      .insert(businesses)
      .values({
        name: 'SDP Global Pay',
        ownerId: owner.id,
        isRegistered: true,
        isSdpOwned: true,
      } as any)
      .returning();
    return created;
  } catch {
    // Race: the partial unique index rejected a concurrent insert. Re-select.
    const [row] = await db
      .select()
      .from(businesses)
      .where(eq(businesses.isSdpOwned, true))
      .limit(1);
    if (!row) throw new Error('SDP-owned business insert failed and re-select found no row');
    return row;
  }
}
