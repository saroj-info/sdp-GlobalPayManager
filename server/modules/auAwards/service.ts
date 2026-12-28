import { AppError, badRequest, conflict, forbidden, notFound } from "../../lib/errors";
import {
  classifyPenaltyEmploymentBasis,
  fetchAwardAllowances,
  fetchAwardPayRates,
  fetchAwardPenalties,
  fetchAwardsCatalog,
  getFinancialYearForDate,
  isFwcConfigured,
  parseFinancialYear,
} from "./fwcClient";
import { buildAuPublicHolidaySeed } from "./auHolidaySeed";
import { auAwardsRepository } from "./repository";
import { sdpCanAccessAny } from "../../lib/agentScope";
import { storage } from "../../storage";
import {
  createEbaAllowanceSchema,
  createEbaClassificationSchema,
  createEbaPenaltySchema,
  createEbaSchema,
  insertPublicHolidaySchema,
} from "../../../shared/auAwards";
import {
  AU_SET_OFF_ENTITLEMENTS,
  buildSpecialConditionsDraft,
  DEFAULT_NRC_MULTIPLIERS,
  evaluateNegotiatedRateScenario,
  normalizeEnteredRate,
  type RosterShiftInput,
} from "../../../shared/auRateCalculation";
import { z } from "zod";

const saveAssessmentSchema = z.object({
  payCycle: z.enum(["Weekly", "Fortnightly"]).default("Weekly"),
  enteredFlatRate: z.coerce.number().min(0),
  rateStatutoryBasis: z.enum(["exclusive", "inclusive"]).default("exclusive"),
  statutoryRatePct: z.coerce.number().min(0).max(50).default(12),
  awardBaseHourlyRate: z.coerce.number().min(0),
  casualLoadingPct: z.coerce.number().min(0).max(100).default(25),
  allowancePerHour: z.coerce.number().min(0).default(0),
  workState: z.string().trim().max(16).optional().nullable(),
  coveredEntitlements: z.array(z.string()).default([]),
  clauseReferences: z.string().trim().max(2000).optional().nullable(),
  ordinaryDailyLimit: z.coerce.number().min(0).max(24).default(8),
  otFirstHours: z.coerce.number().min(0).max(12).default(2),
  multipliers: z
    .object({
      ordinary: z.coerce.number().min(0),
      ot1: z.coerce.number().min(0),
      ot2: z.coerce.number().min(0),
      sat: z.coerce.number().min(0),
      sun: z.coerce.number().min(0),
      ph: z.coerce.number().min(0),
      afternoon: z.coerce.number().min(0),
      night: z.coerce.number().min(0),
    })
    .default(DEFAULT_NRC_MULTIPLIERS),
  shiftStartAfternoon: z.coerce.number().min(0).max(23).default(12),
  shiftStartNight: z.coerce.number().min(0).max(23).default(18),
  includeShiftPremium: z.boolean().default(false),
  rosterShifts: z
    .array(
      z.object({
        id: z.string().min(1),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        start: z.string().min(4),
        end: z.string().min(4),
        breakMinutes: z.coerce.number().min(0).max(600).default(30),
        notes: z.string().optional(),
      }),
    )
    .default([]),
});

const reviewAssessmentSchema = z.object({
  reviewStatus: z.enum(["needs_review", "incomplete_rules", "calculation_complete", "approved"]),
  verifiedRates: z.boolean(),
  verifiedRules: z.boolean(),
  approvedContract: z.boolean(),
  reviewerNotes: z.string().trim().max(2000).optional().nullable(),
});

export interface AuAwardsUser {
  id: string;
  userType: string;
  sdpRole?: string | null;
  accessibleBusinessIds?: string[] | null;
}

const DEFAULT_FY = "2026-27";

function toDecimalString(v: number | string | null | undefined): string | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? String(n) : null;
}

/** An award / EBA that contracts point at cannot be deleted (HTTP 409). */
export class AwardInUseError extends AppError {
  constructor(awardCode: string, contractCount?: number) {
    const who =
      contractCount === undefined
        ? "at least one contract"
        : `${contractCount} contract${contractCount === 1 ? "" : "s"}`;
    super(409, `"${awardCode}" is used by ${who}, so it cannot be deleted.`, "AWARD_IN_USE");
  }
}

/** Postgres foreign-key violation; drizzle may wrap the driver error in `cause`. */
function isForeignKeyViolation(err: any): boolean {
  return err?.code === "23503" || err?.cause?.code === "23503";
}

/** The contract assessment also serves the employing business, on its own contracts. */
async function requireAssessmentAccess(user: AuAwardsUser, contractBusinessId: string) {
  if (user.userType === "sdp_internal") {
    if (!sdpCanAccessAny(user, contractBusinessId)) throw forbidden();
    return;
  }
  const business = user.userType === "business_user" ? await storage.getPrimaryBusinessForUser(user.id) : undefined;
  if (!business || business.id !== contractBusinessId) throw forbidden();
}

export const auAwardsService = {
  /**
   * Contract save guard: an unknown award code answers 400 instead of a raw foreign-key error.
   * `null` means the contract may be saved.
   */
  async checkAwardForContract(
    awardCode: string | null | undefined,
  ): Promise<{ status: number; body: { message: string; code: string } } | null> {
    if (!awardCode) return null;
    if (await auAwardsRepository.getAwardByCode(awardCode)) return null;
    return {
      status: 400,
      body: {
        message: `The award or enterprise agreement "${awardCode}" no longer exists. Please pick another one.`,
        code: "INVALID_AWARD",
      },
    };
  },

  async getSummary() {
    const stats = await auAwardsRepository.getSummary();
    return {
      ...stats,
      fwcApiConfigured: isFwcConfigured(),
      defaultFinancialYear: DEFAULT_FY,
    };
  },

  async listAwards(filters?: {
    search?: string;
    filter?: "all" | "synced" | "verified" | "modern_award" | "eba";
  }) {
    return auAwardsRepository.listAwards(filters);
  },

  async getAwardDetails(awardCode: string, financialYear?: string) {
    const code = String(awardCode || "").trim().toUpperCase();
    return auAwardsRepository.getAwardDetails(code, financialYear);
  },

  async syncCatalog(user: AuAwardsUser) {
    const log = await auAwardsRepository.createSyncLog({
      syncType: "catalog",
      triggeredByUserId: user.id,
    });
    try {
      const catalog = await fetchAwardsCatalog();
      const count = await auAwardsRepository.upsertAwardHeaders(
        catalog.map((a) => ({
          code: a.code,
          awardFixedId: a.award_fixed_id ?? null,
          awardId: a.award_id ?? null,
          name: a.name,
          publishedYear: a.published_year ?? null,
          versionNumber: a.version_number ?? null,
          awardOperativeFrom: a.award_operative_from ?? null,
          awardOperativeTo: a.award_operative_to ?? null,
          lastModifiedDatetime: a.last_modified_datetime ?? null,
          fwcUrl: `https://awards.fairwork.gov.au/${a.code}.html`,
        })),
      );
      await auAwardsRepository.finishSyncLog(log.id, {
        status: "success",
        recordsSynced: count,
        summary: `Synced ${count} Modern Award headers from FWC MAPD API.`,
      });
      return { syncedAwards: count };
    } catch (err: any) {
      await auAwardsRepository.finishSyncLog(log.id, {
        status: "failed",
        errorMessage: err?.message ?? String(err),
      });
      throw err;
    }
  },

  async syncAward(
    user: AuAwardsUser,
    awardCodeInput: string,
    options?: { financialYear?: string; includeNonAdult?: boolean },
  ) {
    const awardCode = String(awardCodeInput || "").trim().toUpperCase();
    if (!/^MA\d{6}$/i.test(awardCode)) {
      throw badRequest(`Invalid Modern Award code "${awardCodeInput}". Expected format like MA000002.`);
    }
    const fy = parseFinancialYear(options?.financialYear || DEFAULT_FY);
    const includeNonAdult = Boolean(options?.includeNonAdult);

    // Ensure award header exists (sync catalog automatically if missing)
    let award = await auAwardsRepository.getAwardByCode(awardCode);
    if (!award) {
      await this.syncCatalog(user);
      award = await auAwardsRepository.getAwardByCode(awardCode);
      if (!award) {
        throw notFound(`Award ${awardCode} was not found in the Fair Work Commission catalog.`);
      }
    }

    const log = await auAwardsRepository.createSyncLog({
      syncType: "award",
      awardCode,
      financialYear: fy.financialYear,
      triggeredByUserId: user.id,
    });

    try {
      const [payRates, penalties, allowances] = await Promise.all([
        fetchAwardPayRates(awardCode, fy, includeNonAdult),
        fetchAwardPenalties(awardCode, fy, includeNonAdult),
        fetchAwardAllowances(awardCode, fy),
      ]);

      const clsRows = payRates.map((r) => ({
        awardCode,
        financialYear: fy.financialYear,
        classificationFixedId: r.classification_fixed_id ?? null,
        classification: r.classification || "Unspecified",
        parentClassificationName: r.parent_classification_name ?? null,
        classificationLevel: r.classification_level ?? null,
        employeeRateTypeCode: r.employee_rate_type_code || "AD",
        basePayRateId: r.base_pay_rate_id ?? null,
        baseRate: toDecimalString(r.base_rate),
        baseRateType: r.base_rate_type ?? null,
        calculatedPayRateId: r.calculated_pay_rate_id ?? null,
        calculatedRate: toDecimalString(r.calculated_rate),
        calculatedRateType: r.calculated_rate_type ?? null,
        operativeFrom: r.operative_from ?? null,
        operativeTo: r.operative_to ?? null,
        publishedYear: r.published_year ?? null,
        versionNumber: r.version_number ?? null,
        lastModifiedDatetime: r.last_modified_datetime ?? null,
      }));

      const penRows = penalties.map((p) => ({
        awardCode,
        financialYear: fy.financialYear,
        penaltyFixedId: p.penalty_fixed_id ?? null,
        clauseFixedId: p.clause_fixed_id ?? null,
        clauseDescription: p.clause_description ?? null,
        penaltyDescription: p.penalty_description ?? null,
        classificationLevel: p.classification_level ?? null,
        basePayRateId: p.base_pay_rate_id ?? null,
        employeeRateTypeCode: p.employee_rate_type_code || "AD",
        employmentBasis: classifyPenaltyEmploymentBasis(
          p.clause_description,
          p.penalty_description,
        ),
        rate: toDecimalString(p.rate),
        penaltyCalculatedValue: toDecimalString(p.penalty_calculated_value),
        calculatedIncludesAllPurpose: Boolean(p.calculated_includes_all_purpose),
        operativeFrom: p.operative_from ?? null,
        operativeTo: p.operative_to ?? null,
        publishedYear: p.published_year ?? null,
        versionNumber: p.version_number ?? null,
      }));

      const alwRows = [
        ...allowances.wage.map((w) => ({
          awardCode,
          financialYear: fy.financialYear,
          allowanceType: "wage",
          sourceFixedId: w.wage_allowance_fixed_id ?? null,
          clauseFixedId: w.clause_fixed_id ?? null,
          clauses: w.clauses ?? null,
          allowance: w.allowance || "Unspecified allowance",
          parentAllowance: w.parent_allowance ?? null,
          isAllPurpose: Boolean(w.is_all_purpose),
          basePayRateId: w.base_pay_rate_id ?? null,
          rate: toDecimalString(w.rate),
          rateUnit: w.rate_unit ?? null,
          allowanceAmount: toDecimalString(w.allowance_amount),
          paymentFrequency: w.payment_frequency ?? null,
          operativeFrom: w.operative_from ?? null,
          operativeTo: w.operative_to ?? null,
          publishedYear: w.published_year ?? null,
          versionNumber: w.version_number ?? null,
        })),
        ...allowances.expense.map((e) => ({
          awardCode,
          financialYear: fy.financialYear,
          allowanceType: "expense",
          sourceFixedId: e.expense_allowance_fixed_id ?? null,
          clauseFixedId: e.clause_fixed_id ?? null,
          clauses: e.clauses ?? null,
          allowance: e.allowance || "Unspecified allowance",
          parentAllowance: e.parent_allowance ?? null,
          isAllPurpose: Boolean(e.is_all_purpose),
          basePayRateId: null,
          rate: null,
          rateUnit: null,
          allowanceAmount: toDecimalString(e.allowance_amount),
          paymentFrequency: e.payment_frequency ?? null,
          operativeFrom: e.operative_from ?? null,
          operativeTo: e.operative_to ?? null,
          publishedYear: e.published_year ?? null,
          versionNumber: e.version_number ?? null,
        })),
      ];

      const counts = await auAwardsRepository.replaceAwardFinancialYearData({
        awardCode,
        financialYear: fy.financialYear,
        classifications: clsRows,
        penalties: penRows,
        allowances: alwRows,
      });

      const totalRecords = counts.classifications + counts.penalties + counts.allowances;
      await auAwardsRepository.finishSyncLog(log.id, {
        status: "success",
        recordsSynced: totalRecords,
        summary: `Synced ${awardCode} (${fy.financialYear}, ${includeNonAdult ? "all rate types" : "adult rates"}): ${counts.classifications} pay rates, ${counts.penalties} penalties, ${counts.allowances} allowances.`,
      });

      return {
        awardCode,
        financialYear: fy.financialYear,
        ...counts,
        totalRecords,
      };
    } catch (err: any) {
      await auAwardsRepository.finishSyncLog(log.id, {
        status: "failed",
        errorMessage: err?.message ?? String(err),
      });
      throw err;
    }
  },

  async refreshSyncedAwardsForYear(user: AuAwardsUser, financialYearInput?: string) {
    const fy = parseFinancialYear(financialYearInput || DEFAULT_FY);
    const synced = await auAwardsRepository.listSyncedAwards();
    if (synced.length === 0) {
      return {
        financialYear: fy.financialYear,
        awardsRefreshed: 0,
        totalRecords: 0,
        errors: [] as Array<{ awardCode: string; error: string }>,
      };
    }

    const log = await auAwardsRepository.createSyncLog({
      syncType: "annual_refresh",
      financialYear: fy.financialYear,
      triggeredByUserId: user.id,
    });

    let awardsRefreshed = 0;
    let totalRecords = 0;
    const errors: Array<{ awardCode: string; error: string }> = [];

    for (const award of synced) {
      try {
        const res = await this.syncAward(user, award.code, {
          financialYear: fy.financialYear,
          includeNonAdult: false,
        });
        awardsRefreshed += 1;
        totalRecords += res.totalRecords;
      } catch (err: any) {
        errors.push({ awardCode: award.code, error: err?.message ?? String(err) });
      }
    }

    await auAwardsRepository.finishSyncLog(log.id, {
      status: errors.length === 0 ? "success" : "failed",
      recordsSynced: totalRecords,
      summary: `Refreshed ${awardsRefreshed}/${synced.length} synced awards for ${fy.financialYear} (${totalRecords} total rows).`,
      errorMessage: errors.length > 0 ? errors.map((e) => `${e.awardCode}: ${e.error}`).join("; ") : null,
    });

    return {
      financialYear: fy.financialYear,
      awardsRefreshed,
      totalRecords,
      errors,
    };
  },

  async verifyAwardRates(user: AuAwardsUser, awardCodeInput: string, verified: boolean) {
    const code = String(awardCodeInput || "").trim().toUpperCase();
    const updated = await auAwardsRepository.setAwardVerified(code, Boolean(verified), user.id);
    if (!updated) throw notFound(`Award ${code} not found.`);
    return updated;
  },

  // ── Custom Enterprise Agreements (EBAs) ────────────────────────────────────

  async createEba(body: unknown) {
    const parsed = createEbaSchema.parse(body);
    const code = parsed.code.toUpperCase();
    if (/^MA\d{6}$/i.test(code)) {
      throw badRequest(
        `Code "${code}" is reserved for Fair Work Modern Awards. Use a prefix such as EBA-...`,
      );
    }
    const existing = await auAwardsRepository.getAwardByCode(code);
    if (existing) {
      throw conflict(`An award or EBA with code "${code}" already exists.`);
    }
    const fy = parseFinancialYear(parsed.financialYear || DEFAULT_FY);
    return auAwardsRepository.createEba({
      code,
      name: parsed.name,
      ebaAgreementId: parsed.ebaAgreementId || null,
      ebaEmployerName: parsed.ebaEmployerName || null,
      ebaNotes: parsed.ebaNotes || null,
      awardOperativeFrom: parsed.awardOperativeFrom || fy.operativeFrom,
      awardOperativeTo: parsed.awardOperativeTo || null,
      fwcUrl: parsed.fwcUrl || null,
      financialYear: fy.financialYear,
    });
  },

  async updateEba(codeInput: string, body: unknown) {
    const code = String(codeInput || "").trim().toUpperCase();
    const parsed = createEbaSchema.partial().omit({ code: true, financialYear: true }).parse(body);
    const updated = await auAwardsRepository.updateEba(code, parsed);
    if (!updated) throw notFound(`Enterprise Agreement "${code}" not found.`);
    return updated;
  },

  async deleteEba(codeInput: string) {
    const code = String(codeInput || "").trim().toUpperCase();
    const existing = await auAwardsRepository.getAwardByCode(code);
    if (!existing) throw notFound(`Enterprise Agreement "${code}" not found.`);
    if (existing.instrumentType !== "eba") {
      throw badRequest("Fair Work Modern Awards cannot be deleted.");
    }
    const inUse = await auAwardsRepository.countContractsUsingAward(code);
    if (inUse > 0) throw new AwardInUseError(code, inUse);
    try {
      await auAwardsRepository.deleteEba(code);
    } catch (err) {
      // A contract was linked between the count and the delete
      if (isForeignKeyViolation(err)) throw new AwardInUseError(code);
      throw err;
    }
    return { deleted: true };
  },

  async addEbaClassification(codeInput: string, body: unknown) {
    const code = String(codeInput || "").trim().toUpperCase();
    const existing = await auAwardsRepository.getAwardByCode(code);
    if (!existing || existing.instrumentType !== "eba") {
      throw notFound(`Enterprise Agreement "${code}" not found.`);
    }
    const parsed = createEbaClassificationSchema.parse(body);
    const fy = parseFinancialYear(parsed.financialYear || existing.latestSyncedFy || DEFAULT_FY);
    const basePayRateId = `EBA-${code}-${Date.now().toString(36).toUpperCase()}`;
    return auAwardsRepository.addEbaClassification({
      awardCode: code,
      financialYear: fy.financialYear,
      classification: parsed.classification,
      parentClassificationName: parsed.parentClassificationName || null,
      classificationLevel: parsed.classificationLevel ?? null,
      employeeRateTypeCode: "AD",
      basePayRateId,
      baseRate: String(parsed.baseRate),
      baseRateType: parsed.baseRateType,
      calculatedRate: String(parsed.calculatedRate),
      calculatedRateType: "Hourly",
      operativeFrom: parsed.operativeFrom || fy.operativeFrom,
      publishedYear: fy.startYear,
    });
  },

  async deleteEbaClassification(codeInput: string, id: string) {
    const code = String(codeInput || "").trim().toUpperCase();
    const existing = await auAwardsRepository.getAwardByCode(code);
    if (!existing || existing.instrumentType !== "eba") {
      throw notFound(`Enterprise Agreement "${code}" not found.`);
    }
    const ok = await auAwardsRepository.deleteEbaClassification(code, id);
    if (!ok) throw notFound("Classification not found.");
    return { deleted: true };
  },

  async addEbaPenalty(codeInput: string, body: unknown) {
    const code = String(codeInput || "").trim().toUpperCase();
    const existing = await auAwardsRepository.getAwardByCode(code);
    if (!existing || existing.instrumentType !== "eba") {
      throw notFound(`Enterprise Agreement "${code}" not found.`);
    }
    const parsed = createEbaPenaltySchema.parse(body);
    const fy = parseFinancialYear(parsed.financialYear || existing.latestSyncedFy || DEFAULT_FY);
    return auAwardsRepository.addEbaPenalty({
      awardCode: code,
      financialYear: fy.financialYear,
      employmentBasis: parsed.employmentBasis,
      basePayRateId: parsed.basePayRateId || null,
      clauseDescription: parsed.clauseDescription,
      penaltyDescription: parsed.penaltyDescription,
      employeeRateTypeCode: "AD",
      rate: toDecimalString(parsed.rate),
      penaltyCalculatedValue: toDecimalString(parsed.penaltyCalculatedValue),
      operativeFrom: parsed.operativeFrom || fy.operativeFrom,
      publishedYear: fy.startYear,
    });
  },

  async deleteEbaPenalty(codeInput: string, id: string) {
    const code = String(codeInput || "").trim().toUpperCase();
    const existing = await auAwardsRepository.getAwardByCode(code);
    if (!existing || existing.instrumentType !== "eba") {
      throw notFound(`Enterprise Agreement "${code}" not found.`);
    }
    const ok = await auAwardsRepository.deleteEbaPenalty(code, id);
    if (!ok) throw notFound("Penalty rate not found.");
    return { deleted: true };
  },

  async addEbaAllowance(codeInput: string, body: unknown) {
    const code = String(codeInput || "").trim().toUpperCase();
    const existing = await auAwardsRepository.getAwardByCode(code);
    if (!existing || existing.instrumentType !== "eba") {
      throw notFound(`Enterprise Agreement "${code}" not found.`);
    }
    const parsed = createEbaAllowanceSchema.parse(body);
    const fy = parseFinancialYear(parsed.financialYear || existing.latestSyncedFy || DEFAULT_FY);
    return auAwardsRepository.addEbaAllowance({
      awardCode: code,
      financialYear: fy.financialYear,
      allowanceType: parsed.allowanceType,
      clauses: parsed.clauses || null,
      allowance: parsed.allowance,
      isAllPurpose: parsed.isAllPurpose,
      allowanceAmount: String(parsed.allowanceAmount),
      paymentFrequency: parsed.paymentFrequency || "per hour",
      operativeFrom: parsed.operativeFrom || fy.operativeFrom,
      publishedYear: fy.startYear,
    });
  },

  async deleteEbaAllowance(codeInput: string, id: string) {
    const code = String(codeInput || "").trim().toUpperCase();
    const existing = await auAwardsRepository.getAwardByCode(code);
    if (!existing || existing.instrumentType !== "eba") {
      throw notFound(`Enterprise Agreement "${code}" not found.`);
    }
    const ok = await auAwardsRepository.deleteEbaAllowance(code, id);
    if (!ok) throw notFound("Allowance not found.");
    return { deleted: true };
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
  }) {
    return auAwardsRepository.listPublicHolidays(filters);
  },

  async createPublicHoliday(user: AuAwardsUser, body: unknown) {
    const parsed = insertPublicHolidaySchema.parse(body);
    const fy = parsed.financialYear || getFinancialYearForDate(parsed.holidayDate);
    return auAwardsRepository.createPublicHoliday({
      ...parsed,
      countryCode: parsed.countryCode.toUpperCase(),
      jurisdiction: parsed.jurisdiction.toUpperCase(),
      financialYear: fy,
      isPartDay: Boolean(parsed.isPartDay),
      partDayStart: parsed.isPartDay ? parsed.partDayStart || "19:00" : null,
      partDayEnd: parsed.isPartDay ? parsed.partDayEnd || "24:00" : null,
      isRegional: Boolean(parsed.isRegional),
      regionalNote: parsed.isRegional ? parsed.regionalNote || null : null,
      isVerified: Boolean(parsed.isVerified),
      verifiedByUserId: parsed.isVerified ? user.id : null,
      verifiedAt: parsed.isVerified ? new Date() : null,
      createdByUserId: user.id,
    });
  },

  async updatePublicHoliday(user: AuAwardsUser, id: string, body: unknown) {
    const parsed = insertPublicHolidaySchema.partial().parse(body);
    const patch: any = { ...parsed };
    if (parsed.countryCode) patch.countryCode = parsed.countryCode.toUpperCase();
    if (parsed.jurisdiction) patch.jurisdiction = parsed.jurisdiction.toUpperCase();
    if (parsed.holidayDate && !parsed.financialYear) {
      patch.financialYear = getFinancialYearForDate(parsed.holidayDate);
    }
    if (parsed.isPartDay === false) {
      patch.partDayStart = null;
      patch.partDayEnd = null;
    }
    if (parsed.isRegional === false) {
      patch.regionalNote = null;
    }
    if (typeof parsed.isVerified === "boolean") {
      patch.verifiedByUserId = parsed.isVerified ? user.id : null;
      patch.verifiedAt = parsed.isVerified ? new Date() : null;
    }
    const updated = await auAwardsRepository.updatePublicHoliday(id, patch);
    if (!updated) throw notFound("Public holiday not found.");
    return updated;
  },

  async deletePublicHoliday(id: string) {
    const ok = await auAwardsRepository.deletePublicHoliday(id);
    if (!ok) throw notFound("Public holiday not found.");
    return { deleted: true };
  },

  async seedAuPublicHolidays(user: AuAwardsUser) {
    const seedRows = buildAuPublicHolidaySeed().map((row) => ({
      ...row,
      isVerified: false,
      createdByUserId: user.id,
    }));
    return auAwardsRepository.seedPublicHolidays(seedRows);
  },

  async verifyPublicHolidaysBulk(user: AuAwardsUser, ids: string[], verified: boolean) {
    const cleanIds = Array.isArray(ids) ? ids.filter((x) => typeof x === "string" && x.trim()) : [];
    const updated = await auAwardsRepository.verifyPublicHolidaysBulk(cleanIds, Boolean(verified), user.id);
    return { updated };
  },

  // ── Pre-Engagement Negotiated Rate Assessments (Phase 2) ───────────────────

  async getContractNegotiatedRateAssessment(
    user: AuAwardsUser,
    contractId: string,
  ) {
    const ctx = await auAwardsRepository.getContractContext(contractId);
    if (!ctx) throw notFound("Contract not found.");

    await requireAssessmentAccess(user, ctx.contract.businessId);

    const [assessment, award, holidays] = await Promise.all([
      auAwardsRepository.getLatestAssessment(contractId),
      ctx.contract.auAwardCode
        ? auAwardsRepository.getAwardByCode(ctx.contract.auAwardCode)
        : Promise.resolve(null),
      ctx.contract.auWorkState
        ? auAwardsRepository.listPublicHolidays({
            countryCode: "AU",
            jurisdiction: ctx.contract.auWorkState,
          })
        : Promise.resolve([]),
    ]);

    return {
      assessment,
      contract: {
        id: ctx.contract.id,
        countryId: ctx.contract.countryId,
        employmentType: ctx.contract.employmentType,
        rateType: ctx.contract.rateType,
        rate: ctx.contract.rate,
        rateStructure: ctx.contract.rateStructure,
        rateStatutoryBasis: ctx.contract.rateStatutoryBasis,
        casualLoadingIncluded: ctx.contract.casualLoadingIncluded,
        auAwardCode: ctx.contract.auAwardCode,
        auAwardFy: ctx.contract.auAwardFy,
        auClassificationId: ctx.contract.auClassificationId,
        auClassificationName: ctx.contract.auClassificationName,
        auWorkState: ctx.contract.auWorkState,
        auRateMode: ctx.contract.auRateMode,
        auAwardMinHourlyRate: ctx.contract.auAwardMinHourlyRate,
        auCoveredEntitlements: ctx.contract.auCoveredEntitlements ?? [],
        timesheetFrequency: ctx.contract.timesheetFrequency,
        workerName: ctx.worker
          ? `${ctx.worker.firstName} ${ctx.worker.lastName}`.trim()
          : "Worker",
        clientOrBusinessName: ctx.contract.isForClient
          ? ctx.contract.clientName || ctx.business?.name || "Host Client"
          : ctx.business?.name || "Employer",
      },
      award,
      holidays,
    };
  },

  async saveContractNegotiatedRateAssessment(
    user: AuAwardsUser,
    contractId: string,
    body: unknown,
  ) {
    const ctx = await auAwardsRepository.getContractContext(contractId);
    if (!ctx) throw notFound("Contract not found.");
    await requireAssessmentAccess(user, ctx.contract.businessId);

    const parsed = saveAssessmentSchema.parse(body);
    const workState = (parsed.workState || ctx.contract.auWorkState || "").toUpperCase();
    const award = ctx.contract.auAwardCode
      ? await auAwardsRepository.getAwardByCode(ctx.contract.auAwardCode)
      : null;

    const holidays = workState
      ? await auAwardsRepository.listPublicHolidays({
          countryCode: "AU",
          jurisdiction: workState,
        })
      : [];
    const holidayDates = new Set(holidays.map((h) => h.holidayDate));

    const norm = normalizeEnteredRate({
      enteredRate: parsed.enteredFlatRate,
      rateStatutoryBasis: parsed.rateStatutoryBasis,
      statutoryRatePct: parsed.statutoryRatePct,
      isCasual: ctx.contract.employmentType === "casual",
      casualLoadingIncluded: false, // negotiated flat rate is compared as total wage ex super
      casualLoadingPct: parsed.casualLoadingPct,
    });

    const existing = await auAwardsRepository.getLatestAssessment(contractId);
    const verifiedRates = Boolean(award?.ratesVerified);
    const verifiedRules = Boolean(existing?.verifiedRules);
    const approvedContract = Boolean(existing?.approvedContract);

    const calc = evaluateNegotiatedRateScenario({
      shifts: parsed.rosterShifts as RosterShiftInput[],
      negotiatedWageExSuper: norm.wageExStatutory,
      awardBaseHourlyRate: parsed.awardBaseHourlyRate,
      casualLoadingPct: ctx.contract.employmentType === "casual" ? parsed.casualLoadingPct : 0,
      allowancePerHour: parsed.allowancePerHour,
      ordinaryDailyLimit: parsed.ordinaryDailyLimit,
      otFirstHours: parsed.otFirstHours,
      multipliers: parsed.multipliers,
      shiftStartAfternoon: parsed.shiftStartAfternoon,
      shiftStartNight: parsed.shiftStartNight,
      includeShiftPremium: parsed.includeShiftPremium,
      holidayDates,
      verifiedRates,
      verifiedRules,
      approvedContract,
    });

    const excludedEntitlements = AU_SET_OFF_ENTITLEMENTS.filter(
      (e) => !parsed.coveredEntitlements.includes(e),
    );

    const workerName = ctx.worker
      ? `${ctx.worker.firstName} ${ctx.worker.lastName}`.trim()
      : "Worker";
    const clientOrBusinessName = ctx.contract.isForClient
      ? ctx.contract.clientName || ctx.business?.name || "Host Client"
      : ctx.business?.name || "Employer";

    const specialConditionsDraft = buildSpecialConditionsDraft({
      workerName,
      clientOrBusinessName,
      awardCode: ctx.contract.auAwardCode || "UNSPECIFIED",
      awardName: award?.name || "Selected Award / EBA",
      classificationName: ctx.contract.auClassificationName || "Unspecified",
      workState: workState || "Unspecified",
      payCycle: parsed.payCycle,
      negotiatedWageExSuper: norm.wageExStatutory,
      awardBaseHourlyRate: parsed.awardBaseHourlyRate,
      casualLoadingPct: ctx.contract.employmentType === "casual" ? parsed.casualLoadingPct : 0,
      coveredEntitlements: parsed.coveredEntitlements,
      excludedEntitlements,
      clauseReferences: parsed.clauseReferences,
      shifts: parsed.rosterShifts as RosterShiftInput[],
      calc,
    });

    // Editing assumptions or roster always resets status to 'needs_review' or 'incomplete_rules'
    // so an authorised reviewer must explicitly sign off after changes.
    const nextStatus =
      !verifiedRates || !verifiedRules
        ? "incomplete_rules"
        : parsed.rosterShifts.length > 0 && calc.shortfall === 0
          ? "calculation_complete"
          : "needs_review";

    const saved = await auAwardsRepository.upsertAssessment(contractId, {
      awardCode: ctx.contract.auAwardCode ?? null,
      financialYear: ctx.contract.auAwardFy ?? DEFAULT_FY,
      classificationName: ctx.contract.auClassificationName ?? null,
      workState: workState || null,
      payCycle: parsed.payCycle,
      enteredFlatRate: String(parsed.enteredFlatRate),
      rateStatutoryBasis: parsed.rateStatutoryBasis,
      statutoryRatePct: String(parsed.statutoryRatePct),
      negotiatedWageExSuper: String(norm.wageExStatutory),
      awardBaseHourlyRate: String(parsed.awardBaseHourlyRate),
      casualLoadingPct: String(parsed.casualLoadingPct),
      allowancePerHour: String(parsed.allowancePerHour),
      coveredEntitlements: parsed.coveredEntitlements,
      excludedEntitlements,
      clauseReferences: parsed.clauseReferences ?? null,
      assumptions: {
        ordinaryDailyLimit: parsed.ordinaryDailyLimit,
        otFirstHours: parsed.otFirstHours,
        multipliers: parsed.multipliers,
        shiftStartAfternoon: parsed.shiftStartAfternoon,
        shiftStartNight: parsed.shiftStartNight,
        includeShiftPremium: parsed.includeShiftPremium,
      },
      rosterShifts: parsed.rosterShifts,
      calculationSnapshot: calc,
      specialConditionsDraft,
      reviewStatus: nextStatus,
      verifiedRates,
      verifiedRules: false,
      approvedContract: false,
      reviewedByUserId: null,
      reviewedAt: null,
      createdByUserId: user.id,
    });

    return { assessment: saved, calculation: calc };
  },

  async reviewContractNegotiatedRateAssessment(
    user: AuAwardsUser,
    contractId: string,
    body: unknown,
  ) {
    const parsed = reviewAssessmentSchema.parse(body);
    if (
      parsed.reviewStatus === "approved" &&
      (!parsed.verifiedRates || !parsed.verifiedRules || !parsed.approvedContract)
    ) {
      throw badRequest(
        "To mark Approved by authorised reviewer, confirm that rates, award rules, and contractual set-off entitlements have all been reviewed.",
      );
    }
    const ctx = await auAwardsRepository.getContractContext(contractId);
    if (!ctx) throw notFound("Contract not found.");
    if (!sdpCanAccessAny(user, ctx.contract.businessId)) throw forbidden();
    const updated = await auAwardsRepository.updateAssessmentReview(contractId, {
      reviewStatus: parsed.reviewStatus,
      verifiedRates: parsed.verifiedRates,
      verifiedRules: parsed.verifiedRules,
      approvedContract: parsed.approvedContract,
      reviewerNotes: parsed.reviewerNotes ?? null,
      reviewedByUserId: user.id,
    });
    if (!updated) {
      throw badRequest("Save a negotiated-rate calculation before recording reviewer sign-off.");
    }
    return { assessment: updated };
  },
};
