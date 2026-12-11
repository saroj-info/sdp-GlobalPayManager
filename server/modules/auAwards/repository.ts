import { db } from "../../db";
import {
  fwcAwards,
  fwcClassifications,
  fwcPenalties,
  fwcAllowances,
  fwcSyncLogs,
  publicHolidays,
  type FwcAwardRow,
  type FwcClassificationRow,
  type FwcPenaltyRow,
  type FwcAllowanceRow,
  type FwcSyncLogRow,
  type PublicHolidayRow,
} from "../../../shared/schema";
import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql } from "drizzle-orm";

export type NewFwcAwardHeader = {
  code: string;
  awardFixedId: number | null;
  awardId: number | null;
  name: string;
  publishedYear: number | null;
  versionNumber: number | null;
  awardOperativeFrom: string | null;
  awardOperativeTo: string | null;
  lastModifiedDatetime: string | null;
  fwcUrl: string;
};

export type NewFwcClassification = typeof fwcClassifications.$inferInsert;
export type NewFwcPenalty = typeof fwcPenalties.$inferInsert;
export type NewFwcAllowance = typeof fwcAllowances.$inferInsert;
export type NewPublicHoliday = typeof publicHolidays.$inferInsert;

const INSERT_CHUNK_SIZE = 250;

export const auAwardsRepository = {
  async getSummary() {
    const [awardCounts] = await db
      .select({
        totalAwards: sql<number>`count(*)::int`,
        syncedAwards: sql<number>`count(*) filter (where ${fwcAwards.lastSyncedAt} is not null)::int`,
        verifiedAwards: sql<number>`count(*) filter (where ${fwcAwards.ratesVerified} = true)::int`,
      })
      .from(fwcAwards);

    const [clsCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(fwcClassifications);
    const [penCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(fwcPenalties);
    const [alwCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(fwcAllowances);
    const [holCount] = await db
      .select({
        total: sql<number>`count(*)::int`,
        verified: sql<number>`count(*) filter (where ${publicHolidays.isVerified} = true)::int`,
      })
      .from(publicHolidays);

    const recentLogs = await db
      .select()
      .from(fwcSyncLogs)
      .orderBy(desc(fwcSyncLogs.startedAt))
      .limit(20);

    return {
      totalAwards: awardCounts?.totalAwards ?? 0,
      syncedAwards: awardCounts?.syncedAwards ?? 0,
      verifiedAwards: awardCounts?.verifiedAwards ?? 0,
      storedClassifications: clsCount?.count ?? 0,
      storedPenalties: penCount?.count ?? 0,
      storedAllowances: alwCount?.count ?? 0,
      totalPublicHolidays: holCount?.total ?? 0,
      verifiedPublicHolidays: holCount?.verified ?? 0,
      recentLogs,
    };
  },

  async listAwards(filters?: { search?: string; filter?: "all" | "synced" | "verified" }): Promise<FwcAwardRow[]> {
    const conditions: any[] = [];
    if (filters?.search?.trim()) {
      const q = `%${filters.search.trim()}%`;
      conditions.push(or(ilike(fwcAwards.code, q), ilike(fwcAwards.name, q)));
    }
    if (filters?.filter === "synced") {
      conditions.push(sql`${fwcAwards.lastSyncedAt} is not null`);
    } else if (filters?.filter === "verified") {
      conditions.push(eq(fwcAwards.ratesVerified, true));
    }

    const query = db.select().from(fwcAwards);
    if (conditions.length > 0) {
      return query.where(and(...conditions)).orderBy(asc(fwcAwards.code));
    }
    return query.orderBy(asc(fwcAwards.code));
  },

  async getAwardByCode(code: string): Promise<FwcAwardRow | null> {
    const [row] = await db.select().from(fwcAwards).where(eq(fwcAwards.code, code)).limit(1);
    return row ?? null;
  },

  async listSyncedAwards(): Promise<FwcAwardRow[]> {
    return db
      .select()
      .from(fwcAwards)
      .where(sql`${fwcAwards.lastSyncedAt} is not null`)
      .orderBy(asc(fwcAwards.code));
  },

  async upsertAwardHeaders(headers: NewFwcAwardHeader[]): Promise<number> {
    if (headers.length === 0) return 0;
    const now = new Date();
    for (let i = 0; i < headers.length; i += INSERT_CHUNK_SIZE) {
      const chunk = headers.slice(i, i + INSERT_CHUNK_SIZE);
      await db
        .insert(fwcAwards)
        .values(
          chunk.map((h) => ({
            ...h,
            updatedAt: now,
          })),
        )
        .onConflictDoUpdate({
          target: fwcAwards.code,
          set: {
            awardFixedId: sql`excluded.award_fixed_id`,
            awardId: sql`excluded.award_id`,
            name: sql`excluded.name`,
            publishedYear: sql`excluded.published_year`,
            versionNumber: sql`excluded.version_number`,
            awardOperativeFrom: sql`excluded.award_operative_from`,
            awardOperativeTo: sql`excluded.award_operative_to`,
            lastModifiedDatetime: sql`excluded.last_modified_datetime`,
            fwcUrl: sql`excluded.fwc_url`,
            updatedAt: now,
          },
        });
    }
    return headers.length;
  },

  async replaceAwardFinancialYearData(args: {
    awardCode: string;
    financialYear: string;
    classifications: NewFwcClassification[];
    penalties: NewFwcPenalty[];
    allowances: NewFwcAllowance[];
  }): Promise<{ classifications: number; penalties: number; allowances: number }> {
    const { awardCode, financialYear, classifications, penalties, allowances } = args;
    const now = new Date();

    await db.transaction(async (tx) => {
      await tx
        .delete(fwcClassifications)
        .where(
          and(
            eq(fwcClassifications.awardCode, awardCode),
            eq(fwcClassifications.financialYear, financialYear),
          ),
        );
      await tx
        .delete(fwcPenalties)
        .where(
          and(
            eq(fwcPenalties.awardCode, awardCode),
            eq(fwcPenalties.financialYear, financialYear),
          ),
        );
      await tx
        .delete(fwcAllowances)
        .where(
          and(
            eq(fwcAllowances.awardCode, awardCode),
            eq(fwcAllowances.financialYear, financialYear),
          ),
        );

      for (let i = 0; i < classifications.length; i += INSERT_CHUNK_SIZE) {
        await tx.insert(fwcClassifications).values(classifications.slice(i, i + INSERT_CHUNK_SIZE));
      }
      for (let i = 0; i < penalties.length; i += INSERT_CHUNK_SIZE) {
        await tx.insert(fwcPenalties).values(penalties.slice(i, i + INSERT_CHUNK_SIZE));
      }
      for (let i = 0; i < allowances.length; i += INSERT_CHUNK_SIZE) {
        await tx.insert(fwcAllowances).values(allowances.slice(i, i + INSERT_CHUNK_SIZE));
      }

      const [existing] = await tx
        .select()
        .from(fwcAwards)
        .where(eq(fwcAwards.code, awardCode))
        .limit(1);

      const currentFys = Array.isArray(existing?.syncedFinancialYears)
        ? existing.syncedFinancialYears
        : [];
      const nextFys = Array.from(new Set([...currentFys, financialYear])).sort();

      // Count total stored rows across all synced FYs for this award
      const [clsTotal] = await tx
        .select({ c: sql<number>`count(*)::int` })
        .from(fwcClassifications)
        .where(eq(fwcClassifications.awardCode, awardCode));
      const [penTotal] = await tx
        .select({ c: sql<number>`count(*)::int` })
        .from(fwcPenalties)
        .where(eq(fwcPenalties.awardCode, awardCode));
      const [alwTotal] = await tx
        .select({ c: sql<number>`count(*)::int` })
        .from(fwcAllowances)
        .where(eq(fwcAllowances.awardCode, awardCode));

      await tx
        .update(fwcAwards)
        .set({
          isEnabled: true,
          syncedFinancialYears: nextFys,
          latestSyncedFy: nextFys[nextFys.length - 1] ?? financialYear,
          lastSyncedAt: now,
          classificationCount: clsTotal?.c ?? classifications.length,
          penaltyCount: penTotal?.c ?? penalties.length,
          allowanceCount: alwTotal?.c ?? allowances.length,
          // Re-syncing new FWC rates resets verification so a human reviews the new figures
          ratesVerified: false,
          ratesVerifiedByUserId: null,
          ratesVerifiedAt: null,
          updatedAt: now,
        })
        .where(eq(fwcAwards.code, awardCode));
    });

    return {
      classifications: classifications.length,
      penalties: penalties.length,
      allowances: allowances.length,
    };
  },

  async getAwardDetails(awardCode: string, financialYear?: string): Promise<{
    award: FwcAwardRow | null;
    financialYear: string | null;
    classifications: FwcClassificationRow[];
    penalties: FwcPenaltyRow[];
    allowances: FwcAllowanceRow[];
  }> {
    const award = await this.getAwardByCode(awardCode);
    if (!award) {
      return { award: null, financialYear: null, classifications: [], penalties: [], allowances: [] };
    }
    const targetFy = financialYear || award.latestSyncedFy || null;
    if (!targetFy) {
      return { award, financialYear: null, classifications: [], penalties: [], allowances: [] };
    }

    const [classifications, penalties, allowances] = await Promise.all([
      db
        .select()
        .from(fwcClassifications)
        .where(
          and(
            eq(fwcClassifications.awardCode, awardCode),
            eq(fwcClassifications.financialYear, targetFy),
          ),
        )
        .orderBy(asc(fwcClassifications.classificationLevel), asc(fwcClassifications.classification)),
      db
        .select()
        .from(fwcPenalties)
        .where(
          and(
            eq(fwcPenalties.awardCode, awardCode),
            eq(fwcPenalties.financialYear, targetFy),
          ),
        )
        .orderBy(asc(fwcPenalties.classificationLevel), asc(fwcPenalties.clauseDescription)),
      db
        .select()
        .from(fwcAllowances)
        .where(
          and(
            eq(fwcAllowances.awardCode, awardCode),
            eq(fwcAllowances.financialYear, targetFy),
          ),
        )
        .orderBy(asc(fwcAllowances.allowanceType), asc(fwcAllowances.allowance)),
    ]);

    return { award, financialYear: targetFy, classifications, penalties, allowances };
  },

  async setAwardVerified(
    awardCode: string,
    verified: boolean,
    userId: string,
  ): Promise<FwcAwardRow | null> {
    const now = new Date();
    const [updated] = await db
      .update(fwcAwards)
      .set({
        ratesVerified: verified,
        ratesVerifiedByUserId: verified ? userId : null,
        ratesVerifiedAt: verified ? now : null,
        updatedAt: now,
      })
      .where(eq(fwcAwards.code, awardCode))
      .returning();
    return updated ?? null;
  },

  async createSyncLog(entry: {
    syncType: "catalog" | "award" | "annual_refresh";
    awardCode?: string | null;
    financialYear?: string | null;
    triggeredByUserId?: string | null;
  }): Promise<FwcSyncLogRow> {
    const [row] = await db
      .insert(fwcSyncLogs)
      .values({
        syncType: entry.syncType,
        awardCode: entry.awardCode ?? null,
        financialYear: entry.financialYear ?? null,
        status: "running",
        recordsSynced: 0,
        triggeredByUserId: entry.triggeredByUserId ?? null,
      })
      .returning();
    return row;
  },

  async finishSyncLog(
    id: string,
    update: {
      status: "success" | "failed";
      recordsSynced?: number;
      summary?: string;
      errorMessage?: string | null;
    },
  ): Promise<void> {
    await db
      .update(fwcSyncLogs)
      .set({
        status: update.status,
        recordsSynced: update.recordsSynced ?? 0,
        summary: update.summary ?? null,
        errorMessage: update.errorMessage ?? null,
        completedAt: new Date(),
      })
      .where(eq(fwcSyncLogs.id, id));
  },

  // ── Public Holidays ────────────────────────────────────────────────────────

  async listPublicHolidays(filters?: {
    countryCode?: string;
    jurisdiction?: string;
    financialYear?: string;
    year?: string;
    fromDate?: string;
    toDate?: string;
    search?: string;
  }): Promise<PublicHolidayRow[]> {
    const conditions: any[] = [];
    if (filters?.countryCode) {
      conditions.push(eq(publicHolidays.countryCode, filters.countryCode.toUpperCase()));
    }
    if (filters?.jurisdiction && filters.jurisdiction !== "ALL") {
      conditions.push(eq(publicHolidays.jurisdiction, filters.jurisdiction.toUpperCase()));
    }
    if (filters?.financialYear && filters.financialYear !== "ALL") {
      conditions.push(eq(publicHolidays.financialYear, filters.financialYear));
    }
    if (filters?.year && /^\d{4}$/.test(filters.year)) {
      conditions.push(gte(publicHolidays.holidayDate, `${filters.year}-01-01`));
      conditions.push(lte(publicHolidays.holidayDate, `${filters.year}-12-31`));
    }
    if (filters?.fromDate) {
      conditions.push(gte(publicHolidays.holidayDate, filters.fromDate));
    }
    if (filters?.toDate) {
      conditions.push(lte(publicHolidays.holidayDate, filters.toDate));
    }
    if (filters?.search?.trim()) {
      const q = `%${filters.search.trim()}%`;
      conditions.push(
        or(ilike(publicHolidays.name, q), ilike(publicHolidays.regionalNote, q)),
      );
    }

    const query = db.select().from(publicHolidays);
    if (conditions.length > 0) {
      return query
        .where(and(...conditions))
        .orderBy(asc(publicHolidays.holidayDate), asc(publicHolidays.jurisdiction), asc(publicHolidays.name));
    }
    return query.orderBy(asc(publicHolidays.holidayDate), asc(publicHolidays.jurisdiction), asc(publicHolidays.name));
  },

  async createPublicHoliday(data: NewPublicHoliday): Promise<PublicHolidayRow> {
    const [row] = await db.insert(publicHolidays).values(data).returning();
    return row;
  },

  async updatePublicHoliday(
    id: string,
    patch: Partial<NewPublicHoliday>,
  ): Promise<PublicHolidayRow | null> {
    const [row] = await db
      .update(publicHolidays)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(publicHolidays.id, id))
      .returning();
    return row ?? null;
  },

  async deletePublicHoliday(id: string): Promise<boolean> {
    const deleted = await db
      .delete(publicHolidays)
      .where(eq(publicHolidays.id, id))
      .returning({ id: publicHolidays.id });
    return deleted.length > 0;
  },

  async seedPublicHolidays(rows: NewPublicHoliday[]): Promise<{ inserted: number; total: number }> {
    if (rows.length === 0) return { inserted: 0, total: 0 };
    let inserted = 0;
    for (let i = 0; i < rows.length; i += INSERT_CHUNK_SIZE) {
      const chunk = rows.slice(i, i + INSERT_CHUNK_SIZE);
      const res = await db
        .insert(publicHolidays)
        .values(chunk)
        .onConflictDoNothing({
          target: [
            publicHolidays.countryCode,
            publicHolidays.jurisdiction,
            publicHolidays.holidayDate,
            publicHolidays.name,
          ],
        })
        .returning({ id: publicHolidays.id });
      inserted += res.length;
    }
    return { inserted, total: rows.length };
  },

  async verifyPublicHolidaysBulk(ids: string[], verified: boolean, userId: string): Promise<number> {
    if (ids.length === 0) return 0;
    const now = new Date();
    const updated = await db
      .update(publicHolidays)
      .set({
        isVerified: verified,
        verifiedByUserId: verified ? userId : null,
        verifiedAt: verified ? now : null,
        updatedAt: now,
      })
      .where(inArray(publicHolidays.id, ids))
      .returning({ id: publicHolidays.id });
    return updated.length;
  },
};
