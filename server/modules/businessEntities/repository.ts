/** SQL for `business_entities` (one row per business per country). */

import { and, asc, desc, eq, gt, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { db } from "../../db";
import { containsPattern } from "../../lib/like";
import {
  businessEntities,
  businesses,
  contracts,
  countries,
  users,
  type BusinessEntity,
  type InsertBusinessEntity,
} from "@shared/schema";

export const LIVE_CONTRACT_STATUSES = ["draft", "pending_sdp_review", "ready_to_issue", "pending", "active"];

export type EntityRow = BusinessEntity & {
  businessName: string | null;
  countryName: string | null;
  contractCount: number;
};

const rowSelect = {
  entity: businessEntities,
  businessName: businesses.name,
  countryName: countries.name,
  contractCount: sql<number>`(select count(*)::int from contracts c where c.business_entity_id = ${businessEntities.id})`,
};

function toRow(r: { entity: BusinessEntity; businessName: string | null; countryName: string | null; contractCount: number }): EntityRow {
  return { ...r.entity, businessName: r.businessName ?? null, countryName: r.countryName ?? null, contractCount: Number(r.contractCount) || 0 };
}

export const businessEntitiesRepository = {
  async getById(id: string): Promise<BusinessEntity | undefined> {
    const [row] = await db.select().from(businessEntities).where(eq(businessEntities.id, id)).limit(1);
    return row;
  },

  /** Every entity of a business (one per country), newest first. */
  async listByBusiness(businessId: string): Promise<EntityRow[]> {
    const rows = await db
      .select(rowSelect)
      .from(businessEntities)
      .leftJoin(businesses, eq(businesses.id, businessEntities.businessId))
      .leftJoin(countries, eq(countries.id, businessEntities.countryId))
      .where(eq(businessEntities.businessId, businessId))
      .orderBy(desc(businessEntities.submittedAt), desc(businessEntities.createdAt));
    return rows.map(toRow);
  },

  async getByBusinessAndCountry(businessId: string, countryId: string): Promise<EntityRow | undefined> {
    const [row] = await db
      .select(rowSelect)
      .from(businessEntities)
      .leftJoin(businesses, eq(businesses.id, businessEntities.businessId))
      .leftJoin(countries, eq(countries.id, businessEntities.countryId))
      .where(and(eq(businessEntities.businessId, businessId), eq(businessEntities.countryId, countryId)))
      .limit(1);
    return row ? toRow(row) : undefined;
  },

  async getRowById(id: string): Promise<EntityRow | undefined> {
    const [row] = await db
      .select(rowSelect)
      .from(businessEntities)
      .leftJoin(businesses, eq(businesses.id, businessEntities.businessId))
      .leftJoin(countries, eq(countries.id, businessEntities.countryId))
      .where(eq(businessEntities.id, id))
      .limit(1);
    return row ? toRow(row) : undefined;
  },

  /** The business's approved entities (the only ones contracts may use), by country name. */
  async listApprovedByBusiness(businessId: string): Promise<EntityRow[]> {
    const rows = await businessEntitiesRepository.listByBusiness(businessId);
    return rows
      .filter((r) => r.status === "approved")
      .sort((a, b) => (a.countryName ?? "").localeCompare(b.countryName ?? ""));
  },

  /** SDP queue / list. `statuses` empty = every row. */
  async list(opts: { statuses?: string[]; search?: string }): Promise<EntityRow[]> {
    const conds: any[] = [];
    if (opts.statuses && opts.statuses.length) conds.push(inArray(businessEntities.status, opts.statuses as any));
    if (opts.search) {
      const q = containsPattern(opts.search.toLowerCase());
      conds.push(or(sql`lower(${businesses.name}) like ${q}`, sql`lower(${businessEntities.legalName}) like ${q}`));
    }
    const rows = await db
      .select(rowSelect)
      .from(businessEntities)
      .leftJoin(businesses, eq(businesses.id, businessEntities.businessId))
      .leftJoin(countries, eq(countries.id, businessEntities.countryId))
      .where(conds.length ? and(...conds) : undefined)
      // Waiting on SDP first, then waiting on the business, then the rest; newest first.
      .orderBy(
        sql`case ${businessEntities.status} when 'pending' then 0 when 'more_info_requested' then 1 when 'approved' then 2 else 3 end`,
        desc(businessEntities.submittedAt),
      );
    return rows.map(toRow);
  },

  async insert(values: InsertBusinessEntity): Promise<BusinessEntity> {
    const [row] = await db.insert(businessEntities).values(values).returning();
    return row;
  },

  /**
   * Updates only when the row is still in one of `fromStatuses` (one statement,
   * so two reviewers or a review racing a resubmission cannot both win).
   * Returns undefined when the status had moved on.
   */
  async updateIfStatus(id: string, fromStatuses: string[], values: Partial<InsertBusinessEntity>): Promise<BusinessEntity | undefined> {
    const [row] = await db
      .update(businessEntities)
      .set({ ...values, updatedAt: new Date() })
      .where(and(eq(businessEntities.id, id), inArray(businessEntities.status, fromStatuses as any)))
      .returning();
    return row;
  },

  /** Same "live" definition as `storage.hasLiveContractForWorker`. */
  async countLiveContracts(entityId: string): Promise<number> {
    const [row] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(contracts)
      .where(and(
        eq(contracts.businessEntityId, entityId),
        inArray(contracts.status, LIVE_CONTRACT_STATUSES as any),
        or(isNull(contracts.endDate), gt(contracts.endDate, new Date())),
      ));
    return Number(row?.n) || 0;
  },

  /** SDP's own entities (one per active country) for the combined list. */
  async listSdpCountryEntities() {
    return db
      .select({
        id: countries.id,
        countryName: countries.name,
        legalName: countries.companyName,
        registrationNumber: countries.companyRegistrationNumber,
        isActive: countries.isActive,
      })
      .from(countries)
      .where(ne(countries.isActive, false))
      .orderBy(asc(countries.name));
  },

  /** Display names for the history (who submitted / reviewed). */
  async userNames(ids: string[]): Promise<Map<string, string>> {
    const unique = Array.from(new Set(ids.filter(Boolean)));
    if (!unique.length) return new Map();
    const rows = await db
      .select({ id: users.id, firstName: users.firstName, lastName: users.lastName, email: users.email })
      .from(users)
      .where(inArray(users.id, unique));
    return new Map(rows.map((u) => [u.id, `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() || u.email || "User"]));
  },
};
