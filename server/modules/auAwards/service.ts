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
import {
  createEbaAllowanceSchema,
  createEbaClassificationSchema,
  createEbaPenaltySchema,
  createEbaSchema,
  insertPublicHolidaySchema,
} from "../../../shared/auAwards";

export interface AuAwardsUser {
  id: string;
  userType: string;
  sdpRole?: string | null;
}

const DEFAULT_FY = "2026-27";

function toDecimalString(v: number | string | null | undefined): string | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? String(n) : null;
}

export const auAwardsService = {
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
      throw new Error(`Invalid Modern Award code "${awardCodeInput}". Expected format like MA000002.`);
    }
    const fy = parseFinancialYear(options?.financialYear || DEFAULT_FY);
    const includeNonAdult = Boolean(options?.includeNonAdult);

    // Ensure award header exists (sync catalog automatically if missing)
    let award = await auAwardsRepository.getAwardByCode(awardCode);
    if (!award) {
      await this.syncCatalog(user);
      award = await auAwardsRepository.getAwardByCode(awardCode);
      if (!award) {
        throw new Error(`Award ${awardCode} was not found in the Fair Work Commission catalog.`);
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
    if (!updated) throw new Error(`Award ${code} not found.`);
    return updated;
  },

  // ── Custom Enterprise Agreements (EBAs) ────────────────────────────────────

  async createEba(body: unknown) {
    const parsed = createEbaSchema.parse(body);
    const code = parsed.code.toUpperCase();
    if (/^MA\d{6}$/i.test(code)) {
      throw new Error(
        `Code "${code}" is reserved for Fair Work Modern Awards. Use a prefix such as EBA-...`,
      );
    }
    const existing = await auAwardsRepository.getAwardByCode(code);
    if (existing) {
      throw new Error(`An award or EBA with code "${code}" already exists.`);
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
    if (!updated) throw new Error(`Enterprise Agreement "${code}" not found.`);
    return updated;
  },

  async deleteEba(codeInput: string) {
    const code = String(codeInput || "").trim().toUpperCase();
    const existing = await auAwardsRepository.getAwardByCode(code);
    if (!existing) throw new Error(`Enterprise Agreement "${code}" not found.`);
    if (existing.instrumentType !== "eba") {
      throw new Error("Fair Work Modern Awards cannot be deleted.");
    }
    await auAwardsRepository.deleteEba(code);
    return { deleted: true };
  },

  async addEbaClassification(codeInput: string, body: unknown) {
    const code = String(codeInput || "").trim().toUpperCase();
    const existing = await auAwardsRepository.getAwardByCode(code);
    if (!existing || existing.instrumentType !== "eba") {
      throw new Error(`Enterprise Agreement "${code}" not found.`);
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
      throw new Error(`Enterprise Agreement "${code}" not found.`);
    }
    const ok = await auAwardsRepository.deleteEbaClassification(code, id);
    if (!ok) throw new Error("Classification not found.");
    return { deleted: true };
  },

  async addEbaPenalty(codeInput: string, body: unknown) {
    const code = String(codeInput || "").trim().toUpperCase();
    const existing = await auAwardsRepository.getAwardByCode(code);
    if (!existing || existing.instrumentType !== "eba") {
      throw new Error(`Enterprise Agreement "${code}" not found.`);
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
      throw new Error(`Enterprise Agreement "${code}" not found.`);
    }
    const ok = await auAwardsRepository.deleteEbaPenalty(code, id);
    if (!ok) throw new Error("Penalty rate not found.");
    return { deleted: true };
  },

  async addEbaAllowance(codeInput: string, body: unknown) {
    const code = String(codeInput || "").trim().toUpperCase();
    const existing = await auAwardsRepository.getAwardByCode(code);
    if (!existing || existing.instrumentType !== "eba") {
      throw new Error(`Enterprise Agreement "${code}" not found.`);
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
      throw new Error(`Enterprise Agreement "${code}" not found.`);
    }
    const ok = await auAwardsRepository.deleteEbaAllowance(code, id);
    if (!ok) throw new Error("Allowance not found.");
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
    if (!updated) throw new Error("Public holiday not found.");
    return updated;
  },

  async deletePublicHoliday(id: string) {
    const ok = await auAwardsRepository.deletePublicHoliday(id);
    if (!ok) throw new Error("Public holiday not found.");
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
};
