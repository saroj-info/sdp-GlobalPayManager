import { db } from "../../db";
import { containsPattern } from "../../lib/like";
import {
  fwcAwards,
  fwcClassifications,
  fwcPenalties,
  fwcAllowances,
  fwcSyncLogs,
  publicHolidays,
  contractNegotiatedRateAssessments,
  auRosterPresets,
  contracts,
  workers,
  businesses,
  type FwcAwardRow,
  type FwcClassificationRow,
  type FwcPenaltyRow,
  type FwcAllowanceRow,
  type FwcSyncLogRow,
  type PublicHolidayRow,
  type ContractNegotiatedRateAssessmentRow,
  type AuRosterPresetRow,
  type RosterPresetShiftTemplate,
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
        totalAwards: sql<number>`count(*) filter (where ${fwcAwards.instrumentType} = 'modern_award')::int`,
        totalEbas: sql<number>`count(*) filter (where ${fwcAwards.instrumentType} = 'eba')::int`,
        syncedAwards: sql<number>`count(*) filter (where ${fwcAwards.instrumentType} = 'modern_award' and ${fwcAwards.lastSyncedAt} is not null)::int`,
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
      totalEbas: awardCounts?.totalEbas ?? 0,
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

  async listAwards(filters?: {
    search?: string;
    filter?: "all" | "synced" | "verified" | "modern_award" | "eba";
  }): Promise<FwcAwardRow[]> {
    const conditions: any[] = [];
    if (filters?.search?.trim()) {
      const q = containsPattern(filters.search.trim());
      conditions.push(
        or(
          ilike(fwcAwards.code, q),
          ilike(fwcAwards.name, q),
          ilike(fwcAwards.ebaEmployerName, q),
          ilike(fwcAwards.ebaAgreementId, q),
        ),
      );
    }
    if (filters?.filter === "synced") {
      conditions.push(
        or(
          sql`${fwcAwards.lastSyncedAt} is not null`,
          eq(fwcAwards.instrumentType, "eba"),
        ),
      );
    } else if (filters?.filter === "verified") {
      conditions.push(eq(fwcAwards.ratesVerified, true));
    } else if (filters?.filter === "modern_award") {
      conditions.push(eq(fwcAwards.instrumentType, "modern_award"));
    } else if (filters?.filter === "eba") {
      conditions.push(eq(fwcAwards.instrumentType, "eba"));
    }

    const query = db.select().from(fwcAwards);
    if (conditions.length > 0) {
      return query
        .where(and(...conditions))
        .orderBy(asc(fwcAwards.instrumentType), asc(fwcAwards.code));
    }
    return query.orderBy(asc(fwcAwards.instrumentType), asc(fwcAwards.code));
  },

  async getAwardByCode(code: string): Promise<FwcAwardRow | null> {
    const [row] = await db.select().from(fwcAwards).where(eq(fwcAwards.code, code)).limit(1);
    return row ?? null;
  },

  async listSyncedAwards(): Promise<FwcAwardRow[]> {
    return db
      .select()
      .from(fwcAwards)
      .where(
        and(
          eq(fwcAwards.instrumentType, "modern_award"),
          sql`${fwcAwards.lastSyncedAt} is not null`,
        ),
      )
      .orderBy(asc(fwcAwards.code));
  },

  async createEba(data: {
    code: string;
    name: string;
    ebaAgreementId?: string | null;
    ebaEmployerName?: string | null;
    ebaNotes?: string | null;
    awardOperativeFrom?: string | null;
    awardOperativeTo?: string | null;
    fwcUrl?: string | null;
    financialYear: string;
  }): Promise<FwcAwardRow> {
    const now = new Date();
    const [row] = await db
      .insert(fwcAwards)
      .values({
        code: data.code,
        instrumentType: "eba",
        name: data.name,
        ebaAgreementId: data.ebaAgreementId ?? null,
        ebaEmployerName: data.ebaEmployerName ?? null,
        ebaNotes: data.ebaNotes ?? null,
        awardOperativeFrom: data.awardOperativeFrom ?? null,
        awardOperativeTo: data.awardOperativeTo ?? null,
        fwcUrl: data.fwcUrl ?? null,
        isEnabled: true,
        syncedFinancialYears: [data.financialYear],
        latestSyncedFy: data.financialYear,
        lastSyncedAt: now,
        ratesVerified: false,
        updatedAt: now,
      })
      .returning();
    return row;
  },

  async updateEba(
    code: string,
    patch: {
      name?: string;
      ebaAgreementId?: string | null;
      ebaEmployerName?: string | null;
      ebaNotes?: string | null;
      awardOperativeFrom?: string | null;
      awardOperativeTo?: string | null;
      fwcUrl?: string | null;
    },
  ): Promise<FwcAwardRow | null> {
    const [row] = await db
      .update(fwcAwards)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(fwcAwards.code, code), eq(fwcAwards.instrumentType, "eba")))
      .returning();
    return row ?? null;
  },

  async countContractsUsingAward(code: string): Promise<number> {
    const [row] = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(contracts)
      .where(eq(contracts.auAwardCode, code));
    return row?.c ?? 0;
  },

  async deleteEba(code: string): Promise<boolean> {
    const deleted = await db
      .delete(fwcAwards)
      .where(and(eq(fwcAwards.code, code), eq(fwcAwards.instrumentType, "eba")))
      .returning({ code: fwcAwards.code });
    return deleted.length > 0;
  },

  async recomputeAwardCounts(awardCode: string, addedFy?: string): Promise<void> {
    const now = new Date();
    const [existing] = await db
      .select()
      .from(fwcAwards)
      .where(eq(fwcAwards.code, awardCode))
      .limit(1);
    if (!existing) return;

    const [clsTotal] = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(fwcClassifications)
      .where(eq(fwcClassifications.awardCode, awardCode));
    const [penTotal] = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(fwcPenalties)
      .where(eq(fwcPenalties.awardCode, awardCode));
    const [alwTotal] = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(fwcAllowances)
      .where(eq(fwcAllowances.awardCode, awardCode));

    const currentFys = Array.isArray(existing.syncedFinancialYears)
      ? existing.syncedFinancialYears
      : [];
    const nextFys = addedFy
      ? Array.from(new Set([...currentFys, addedFy])).sort()
      : currentFys;

    await db
      .update(fwcAwards)
      .set({
        syncedFinancialYears: nextFys,
        latestSyncedFy: nextFys[nextFys.length - 1] ?? existing.latestSyncedFy,
        classificationCount: clsTotal?.c ?? 0,
        penaltyCount: penTotal?.c ?? 0,
        allowanceCount: alwTotal?.c ?? 0,
        updatedAt: now,
      })
      .where(eq(fwcAwards.code, awardCode));
  },

  async addEbaClassification(row: NewFwcClassification): Promise<FwcClassificationRow> {
    const [inserted] = await db.insert(fwcClassifications).values(row).returning();
    await this.recomputeAwardCounts(row.awardCode, row.financialYear);
    return inserted;
  },

  async deleteEbaClassification(awardCode: string, id: string): Promise<boolean> {
    const deleted = await db
      .delete(fwcClassifications)
      .where(and(eq(fwcClassifications.id, id), eq(fwcClassifications.awardCode, awardCode)))
      .returning({ id: fwcClassifications.id });
    if (deleted.length > 0) await this.recomputeAwardCounts(awardCode);
    return deleted.length > 0;
  },

  async addEbaPenalty(row: NewFwcPenalty): Promise<FwcPenaltyRow> {
    const [inserted] = await db.insert(fwcPenalties).values(row).returning();
    await this.recomputeAwardCounts(row.awardCode, row.financialYear);
    return inserted;
  },

  async deleteEbaPenalty(awardCode: string, id: string): Promise<boolean> {
    const deleted = await db
      .delete(fwcPenalties)
      .where(and(eq(fwcPenalties.id, id), eq(fwcPenalties.awardCode, awardCode)))
      .returning({ id: fwcPenalties.id });
    if (deleted.length > 0) await this.recomputeAwardCounts(awardCode);
    return deleted.length > 0;
  },

  async addEbaAllowance(row: NewFwcAllowance): Promise<FwcAllowanceRow> {
    const [inserted] = await db.insert(fwcAllowances).values(row).returning();
    await this.recomputeAwardCounts(row.awardCode, row.financialYear);
    return inserted;
  },

  async deleteEbaAllowance(awardCode: string, id: string): Promise<boolean> {
    const deleted = await db
      .delete(fwcAllowances)
      .where(and(eq(fwcAllowances.id, id), eq(fwcAllowances.awardCode, awardCode)))
      .returning({ id: fwcAllowances.id });
    if (deleted.length > 0) await this.recomputeAwardCounts(awardCode);
    return deleted.length > 0;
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
      const q = containsPattern(filters.search.trim());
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

  // ── Pre-Engagement Negotiated Rate Assessments (Phase 2) ───────────────────

  async getContractContext(contractId: string) {
    const [contract] = await db
      .select()
      .from(contracts)
      .where(eq(contracts.id, contractId))
      .limit(1);
    if (!contract) return null;

    const [worker] = await db
      .select()
      .from(workers)
      .where(eq(workers.id, contract.workerId))
      .limit(1);
    const [business] = await db
      .select()
      .from(businesses)
      .where(eq(businesses.id, contract.businessId))
      .limit(1);

    return { contract, worker: worker ?? null, business: business ?? null };
  },

  async getLatestAssessment(contractId: string): Promise<ContractNegotiatedRateAssessmentRow | null> {
    const [row] = await db
      .select()
      .from(contractNegotiatedRateAssessments)
      .where(eq(contractNegotiatedRateAssessments.contractId, contractId))
      .orderBy(desc(contractNegotiatedRateAssessments.updatedAt))
      .limit(1);
    return row ?? null;
  },

  async upsertAssessment(
    contractId: string,
    data: Omit<typeof contractNegotiatedRateAssessments.$inferInsert, "id" | "contractId" | "createdAt" | "updatedAt">,
  ): Promise<ContractNegotiatedRateAssessmentRow> {
    const now = new Date();
    // One row per contract (unique index on contract_id), so two saves at once cannot add a second.
    const [saved] = await db
      .insert(contractNegotiatedRateAssessments)
      .values({ ...data, contractId, updatedAt: now })
      .onConflictDoUpdate({
        target: contractNegotiatedRateAssessments.contractId,
        set: { ...data, updatedAt: now },
      })
      .returning();
    return saved;
  },

  async updateAssessmentReview(
    contractId: string,
    patch: {
      reviewStatus: string;
      verifiedRates: boolean;
      verifiedRules: boolean;
      approvedContract: boolean;
      reviewerNotes?: string | null;
      reviewedByUserId: string;
    },
  ): Promise<ContractNegotiatedRateAssessmentRow | null> {
    const existing = await this.getLatestAssessment(contractId);
    if (!existing) return null;
    const now = new Date();
    const [updated] = await db
      .update(contractNegotiatedRateAssessments)
      .set({
        reviewStatus: patch.reviewStatus,
        verifiedRates: patch.verifiedRates,
        verifiedRules: patch.verifiedRules,
        approvedContract: patch.approvedContract,
        reviewerNotes: patch.reviewerNotes ?? existing.reviewerNotes,
        reviewedByUserId: patch.reviewedByUserId,
        reviewedAt: now,
        updatedAt: now,
      })
      .where(eq(contractNegotiatedRateAssessments.id, existing.id))
      .returning();
    return updated ?? null;
  },

  async ensureSystemRosterPresets(): Promise<void> {
    const existing = await db
      .select({ id: auRosterPresets.id })
      .from(auRosterPresets)
      .where(eq(auRosterPresets.isSystem, true))
      .limit(1);
    if (existing.length > 0) return;

    const makeCycle = (
      daysOn: number,
      daysOff: number,
      start: string,
      end: string,
      breakMinutes: number,
    ): RosterPresetShiftTemplate[] => {
      const total = daysOn + daysOff;
      return Array.from({ length: total }, (_, i) => ({
        dayOffset: i,
        isWorking: i < daysOn,
        start,
        end,
        breakMinutes,
      }));
    };

    const seeds: Array<typeof auRosterPresets.$inferInsert> = [
      {
        name: "Mon–Fri Standard (38h)",
        description: "Monday to Friday 9:00–17:06 (30m break), Saturday & Sunday off",
        awardCode: null,
        payCycle: "Weekly",
        daysOn: 5,
        daysOff: 2,
        ordinaryDailyLimit: "7.60",
        patternShifts: makeCycle(5, 2, "09:00", "17:06", 30),
        usageCount: 10,
        isSystem: true,
      },
      {
        name: "Mon–Fri + Saturday",
        description: "6 days Monday–Saturday (7.6h/day), Sunday off",
        awardCode: null,
        payCycle: "Weekly",
        daysOn: 6,
        daysOff: 1,
        ordinaryDailyLimit: "7.60",
        patternShifts: makeCycle(6, 1, "09:00", "17:06", 30),
        usageCount: 5,
        isSystem: true,
      },
      {
        name: "FIFO 8:6 (8 on × 11h, 6 off)",
        description: "Mining / Resources Fly-In Fly-Out: 8 continuous 11h days, 6 unpaid days off",
        awardCode: null,
        payCycle: "Fortnightly",
        daysOn: 8,
        daysOff: 6,
        ordinaryDailyLimit: "8.00",
        patternShifts: makeCycle(8, 6, "06:00", "17:30", 30),
        usageCount: 8,
        isSystem: true,
      },
      {
        name: "FIFO 14:7 (14 on × 11h, 7 off)",
        description: "Mining / Resources Fly-In Fly-Out: 14 continuous 11h days, 7 unpaid days off",
        awardCode: null,
        payCycle: "Roster Cycle",
        daysOn: 14,
        daysOff: 7,
        ordinaryDailyLimit: "8.00",
        patternShifts: makeCycle(14, 7, "06:00", "17:30", 30),
        usageCount: 9,
        isSystem: true,
      },
    ];

    await db.insert(auRosterPresets).values(seeds);
  },

  async listRosterPresets(awardCode?: string | null): Promise<AuRosterPresetRow[]> {
    await this.ensureSystemRosterPresets();
    const all = await db
      .select()
      .from(auRosterPresets)
      .orderBy(desc(auRosterPresets.usageCount), asc(auRosterPresets.name));

    const code = (awardCode || "").trim().toUpperCase();
    if (!code) return all;

    // Award-matched presets first, then global presets, then other award presets
    return [...all].sort((a, b) => {
      const rank = (r: AuRosterPresetRow) => {
        if (r.awardCode && r.awardCode.toUpperCase() === code) return 0;
        if (!r.awardCode) return 1;
        return 2;
      };
      const diff = rank(a) - rank(b);
      if (diff !== 0) return diff;
      return (b.usageCount ?? 0) - (a.usageCount ?? 0);
    });
  },

  async createRosterPreset(
    data: Omit<typeof auRosterPresets.$inferInsert, "id" | "createdAt" | "updatedAt">,
  ): Promise<AuRosterPresetRow> {
    const [inserted] = await db
      .insert(auRosterPresets)
      .values(data)
      .returning();
    return inserted;
  },

  async incrementRosterPresetUsage(id: string): Promise<void> {
    await db
      .update(auRosterPresets)
      .set({
        usageCount: sql`${auRosterPresets.usageCount} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(auRosterPresets.id, id));
  },
};
