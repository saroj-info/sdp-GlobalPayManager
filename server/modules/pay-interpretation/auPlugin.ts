/**
 * Australian Modern Award / EBA Pay Interpretation plugin.
 *
 * Loads synced FWC/EBA classifications, penalty rows, and state/national public
 * holidays from PostgreSQL and delegates calculation to the shared pure engine.
 */

import { isAuEmployeeContract } from "../../../shared/auRateCalculation";
import {
  interpretAuTimesheet,
  type InterpretationShiftInput,
  type PayInterpretationEngineResult,
} from "../../../shared/payInterpretationEngine";
import { auAwardsRepository } from "../auAwards/repository";
import { payInterpretationRepository } from "./repository";
import type { PayInterpreterPlugin } from "./registry";

function fmtIsoDate(d: any): string {
  if (!d) return "";
  if (typeof d === "string") return d.slice(0, 10);
  const dt = d instanceof Date ? d : new Date(d);
  return Number.isNaN(dt.getTime()) ? "" : dt.toISOString().slice(0, 10);
}

function fmtTimeHm(t: any): string | null {
  if (!t) return null;
  const s = String(t).trim();
  if (!s) return null;
  return s.slice(0, 5);
}

function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const auPayInterpreterPlugin: PayInterpreterPlugin = {
  countryCode: "AU",
  engineKey: "au_fwc_award",
  displayName: "Australian Modern Award & EBA Interpreter",

  requiresInterpretation(contract: any): boolean {
    if (!contract) return false;
    if (!isAuEmployeeContract(contract.countryId, contract.employmentType)) return false;
    if (!contract.auAwardCode) return false;
    // Salary contracts are handled via payroll rather than hourly timesheet interpretation
    if (String(contract.rateType || "hourly").toLowerCase() === "annual") return false;
    return true;
  },

  async interpret({ contract, timesheet, entries }): Promise<PayInterpretationEngineResult> {
    const awardCode = String(contract.auAwardCode || "").trim().toUpperCase();
    const financialYear = contract.auAwardFy || "2026-27";
    const workState = contract.auWorkState ? String(contract.auWorkState).trim().toUpperCase() : null;

    // Load award header, classifications, penalties
    const awardDetail = await auAwardsRepository.getAwardDetails(awardCode, financialYear);
    const awardName = awardDetail?.award?.name || awardCode;
    const classifications = awardDetail?.classifications || [];
    const penalties = awardDetail?.penalties || [];

    // Resolve matching classification to get basePayRateId and award base hourly rate
    const matchedCls =
      (contract.auClassificationId
        ? classifications.find((c) => c.id === contract.auClassificationId)
        : null) ||
      (contract.auClassificationName
        ? classifications.find(
            (c) =>
              c.classification.toLowerCase() ===
              String(contract.auClassificationName).trim().toLowerCase(),
          )
        : null);

    const awardBaseHourlyRate =
      Number(contract.auAwardMinHourlyRate) ||
      Number(matchedCls?.calculatedRate || matchedCls?.baseRate || 0);

    // Load public holidays covering the timesheet period (+1 day buffer for cross-midnight)
    const startIso = fmtIsoDate(timesheet.periodStart) || fmtIsoDate(entries[0]?.date);
    const endIso = addDaysIso(fmtIsoDate(timesheet.periodEnd) || startIso, 1);

    const holidayRows =
      startIso && endIso
        ? await auAwardsRepository.listPublicHolidays({
            countryCode: "AU",
            jurisdiction: workState || undefined,
            fromDate: startIso,
            toDate: endIso,
          })
        : [];

    const holidayDates = new Set(holidayRows.map((h) => h.holidayDate));
    const hasUnverifiedHolidays = holidayRows.some((h) => !h.isVerified);

    // Load admin-defined interpretation rule for this Award/EBA + employment basis (falls back to 'all')
    const employmentBasis: "casual" | "full_part_time" =
      String(contract.employmentType || "").toLowerCase() === "casual"
        ? "casual"
        : "full_part_time";
    const adminRule = await payInterpretationRepository.getRuleForInstrument(
      "AU",
      awardCode,
      employmentBasis,
    );

    // Check latest contract negotiated rate assessment for any saved roster assumptions
    let ordinaryDailyLimit = adminRule ? Number(adminRule.ordinaryDailyLimit) || 7.6 : 7.6;
    let otFirstHours = adminRule ? Number(adminRule.otFirstHours) || 2 : 2;
    let allowancePerHour = 0;
    let casualLoadingPct = 25;
    let statutoryRatePct = 12;
    let includeShiftPremium = adminRule ? Boolean(adminRule.includeShiftPremium) : false;

    try {
      const latest = await auAwardsRepository.getLatestAssessment(contract.id);
      if (latest) {
        if (!adminRule && latest.assumptions?.ordinaryDailyLimit) {
          ordinaryDailyLimit = Number(latest.assumptions.ordinaryDailyLimit) || 7.6;
        }
        if (!adminRule && latest.assumptions?.otFirstHours) {
          otFirstHours = Number(latest.assumptions.otFirstHours) || 2;
        }
        if (!adminRule && latest.assumptions?.includeShiftPremium !== undefined) {
          includeShiftPremium = Boolean(latest.assumptions.includeShiftPremium);
        }
        if (latest.allowancePerHour) {
          allowancePerHour = Number(latest.allowancePerHour) || 0;
        }
        if (latest.casualLoadingPct) {
          casualLoadingPct = Number(latest.casualLoadingPct) || 25;
        }
        if (latest.statutoryRatePct) {
          statutoryRatePct = Number(latest.statutoryRatePct) || 12;
        }
      }
    } catch {
      // Non-fatal: fall back to standard AU defaults
    }

    const shifts: InterpretationShiftInput[] = (entries || []).map((e: any, idx: number) => ({
      id: e.id || `entry-${idx}`,
      timesheetEntryId: e.id || null,
      date: fmtIsoDate(e.date),
      start: fmtTimeHm(e.startTime),
      end: fmtTimeHm(e.endTime),
      breakMinutes: e.breakHours ? Math.round(Number(e.breakHours) * 60) : 0,
      hoursWorked: e.hoursWorked ? Number(e.hoursWorked) : null,
      notes: e.description || null,
    }));

    return interpretAuTimesheet({
      awardCode,
      awardName,
      classificationName: contract.auClassificationName || matchedCls?.classification || null,
      workState,
      employmentType: contract.employmentType,
      rateMode:
        contract.auRateMode === "negotiated_flat_rate"
          ? "negotiated_flat_rate"
          : "standard_award",
      contractHourlyRate: Number(contract.rate) || 0,
      rateStatutoryBasis:
        contract.rateStatutoryBasis === "inclusive" ? "inclusive" : "exclusive",
      statutoryRatePct,
      casualLoadingIncluded: Boolean(contract.casualLoadingIncluded),
      casualLoadingPct,
      awardBaseHourlyRate,
      allowancePerHour,
      ordinaryDailyLimit,
      otFirstHours,
      includeShiftPremium,
      penalties,
      basePayRateId: matchedCls?.basePayRateId ?? null,
      holidayDates,
      awardRatesVerified: Boolean(awardDetail?.award?.ratesVerified),
      awardRulesVerified: Boolean(adminRule?.isVerified) || awardDetail?.award?.rulesStatus === "approved",
      hasUnverifiedHolidays,
      adminRule,
      shifts,
    });
  },
};
