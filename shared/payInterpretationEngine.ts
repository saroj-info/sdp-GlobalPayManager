/**
 * Country-agnostic Pay Interpretation Engine types & pure Australian Modern Award / EBA interpreter.
 *
 * Pure deterministic arithmetic with zero DB/network dependencies so it runs identically
 * on server (timesheet interpretation & payroll handoff) and client (pre-engagement
 * Negotiated Rate Work Pattern Checker).
 */

import type { FwcPenaltyLike, RateStatutoryBasis } from "./auRateCalculation";
import { normalizeEnteredRate, round2, round4 } from "./auRateCalculation";
import type { InterpretationLineType, InterpretationStatus } from "./payInterpretation";

export type MultiplierSource =
  | "admin_rule"
  | "instrument_penalties"
  | "derived_from_instrument"
  | "fallback_estimate";

export interface AdminInterpretationRuleLike {
  employmentBasis?: string | null;
  ordinaryDailyLimit?: string | number | null;
  ordinaryWeeklyLimit?: string | number | null;
  otFirstHours?: string | number | null;
  multOrdinaryPct?: string | number | null;
  multOt1Pct?: string | number | null;
  multOt2Pct?: string | number | null;
  multSatPct?: string | number | null;
  multSunPct?: string | number | null;
  multPhPct?: string | number | null;
  multAfternoonPct?: string | number | null;
  multNightPct?: string | number | null;
  shiftStartAfternoon?: number | null;
  shiftStartNight?: number | null;
  includeShiftPremium?: boolean | null;
  clauseNotes?: string | null;
  isVerified?: boolean | null;
}

export interface ResolvedMultiplierRule {
  key: "ordinary" | "ot1" | "ot2" | "sat" | "sun" | "ph" | "afternoon" | "night";
  label: string;
  /** Multiplier expressed against the permanent ordinary base hourly rate (e.g. 1.25 = 125%). */
  multiplier: number;
  /** Percentage form (e.g. 125 for 125%). */
  pct: number;
  source: MultiplierSource;
  clauseReference: string | null;
  penaltyDescription: string | null;
}

export interface AuResolvedRules {
  awardCode: string;
  awardName: string;
  employmentBasis: "casual" | "full_part_time";
  ordinaryDailyLimit: number;
  otFirstHours: number;
  rules: Record<ResolvedMultiplierRule["key"], ResolvedMultiplierRule>;
  hasFallbackEstimates: boolean;
  fallbackKeys: string[];
  matchedPenaltyCount: number;
}

export interface InterpretationShiftInput {
  id: string;
  timesheetEntryId?: string | null;
  date: string; // YYYY-MM-DD
  start?: string | null; // HH:MM or HH:MM:SS
  end?: string | null; // HH:MM or HH:MM:SS
  breakMinutes?: number | null;
  hoursWorked?: number | null;
  notes?: string | null;
}

export interface NormalizedPayLine {
  timesheetEntryId: string | null;
  workDate: string | null;
  lineType: InterpretationLineType;
  payCode: string;
  payCategory: string;
  units: number;
  unitType: "hours" | "days" | "fixed";
  baseRate: number;
  multiplier: number;
  effectiveRate: number;
  amount: number;
  ruleExplanation: string;
  clauseReference: string | null;
  isManualOverride: boolean;
  overrideNote: string | null;
  sortOrder: number;
}

export interface InterpretationBucketSummary {
  payCode: string;
  payCategory: string;
  hours: number;
  effectiveRate: number;
  multiplier: number;
  amount: number;
  source: MultiplierSource;
  clauseReference: string | null;
}

export interface AuInterpretationInput {
  awardCode: string;
  awardName: string;
  classificationName?: string | null;
  workState?: string | null;
  employmentType: string;
  rateMode: "standard_award" | "negotiated_flat_rate";
  /** Entered contract hourly rate (worker rate) */
  contractHourlyRate: number;
  rateStatutoryBasis: RateStatutoryBasis;
  statutoryRatePct: number;
  casualLoadingIncluded: boolean;
  casualLoadingPct?: number;
  /** Award classification permanent base hourly rate (ex casual loading, ex super) */
  awardBaseHourlyRate: number;
  allowancePerHour?: number;
  ordinaryDailyLimit?: number;
  otFirstHours?: number;
  shiftStartAfternoon?: number;
  shiftStartNight?: number;
  includeShiftPremium?: boolean;
  /** Synced FWC/EBA penalties for the award */
  penalties: FwcPenaltyLike[];
  basePayRateId?: string | null;
  /** Public holiday dates (YYYY-MM-DD) for the contract's state + NATIONAL */
  holidayDates: Set<string>;
  /** Whether the award's rates have been verified by an admin */
  awardRatesVerified: boolean;
  /** Whether the award's rules have been verified/approved */
  awardRulesVerified: boolean;
  /** Whether any public holidays matched are unverified */
  hasUnverifiedHolidays?: boolean;
  /** `false` = no public holidays are stored for this state and year, so none could match */
  holidaysLoaded?: boolean;
  /** Optional admin-defined rule record for this instrument & employment basis */
  adminRule?: AdminInterpretationRuleLike | null;
  /** Shifts / timesheet entries for a SINGLE pay period (never cross-period) */
  shifts: InterpretationShiftInput[];
}

export interface PayInterpretationEngineResult {
  countryCode: string;
  engineKey: string;
  status: InterpretationStatus;
  totalHours: number;
  /** Minimum award/instrument pay total for the period (ex super, ex reimbursements) */
  interpretedPayTotal: number;
  /** Contract pay total for the period (for Negotiated Flat Rate: hours * wage ex super; for Standard Award: interpretedPayTotal) */
  contractPayTotal: number;
  /** contractPayTotal - interpretedPayTotal (+ = headroom, - = shortfall) */
  varianceAmount: number;
  /** max(0, interpretedPayTotal - contractPayTotal) — per-period only, never rolled over */
  shortfallAmount: number;
  /** Recommended top-up amount for this pay period when shortfall > 0 */
  topUpAmount: number;
  /** Final gross wage payable for this period (ex super) */
  payableTotal: number;
  hasShortfall: boolean;
  hasWarnings: boolean;
  warnings: string[];
  lines: NormalizedPayLine[];
  buckets: InterpretationBucketSummary[];
  resolvedRules: AuResolvedRules;
  assumptions: {
    awardCode: string;
    awardName: string;
    classificationName: string | null;
    workState: string | null;
    employmentBasis: "casual" | "full_part_time";
    rateMode: "standard_award" | "negotiated_flat_rate";
    awardBaseHourlyRate: number;
    contractEnteredRate: number;
    contractWageExSuper: number;
    contractBaseOrdinaryRate: number;
    referenceBaseForMultipliers: number;
    rateStatutoryBasis: RateStatutoryBasis;
    statutoryRatePct: number;
    casualLoadingIncluded: boolean;
    casualLoadingPct: number;
    allowancePerHour: number;
    ordinaryDailyLimit: number;
    otFirstHours: number;
    holidayCountInScope: number;
    awardRatesVerified: boolean;
    awardRulesVerified: boolean;
    hasFallbackEstimates: boolean;
    fallbackKeys: string[];
    explanationSummary: string[];
  };
}

function parseTimeToMinutes(t?: string | null): number | null {
  if (!t) return null;
  const parts = String(t).trim().split(":").map(Number);
  if (parts.length < 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) return null;
  return parts[0] * 60 + parts[1];
}

function addUtcDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function utcWeekday(isoDate: string): number {
  return new Date(`${isoDate}T00:00:00Z`).getUTCDay();
}

function normalizeDateKey(d: string): string {
  return String(d || "").trim().slice(0, 10);
}

/**
 * Derive Australian Modern Award / EBA multipliers from synced `fwc_penalties` rows.
 *
 * All FWC penalty percentages are expressed relative to the permanent adult ordinary
 * base hourly rate (e.g. Casual Mon-Fri = 125%, Casual Saturday = 150%, Perm Saturday = 125%).
 * Any rule that cannot be matched from synced instrument rows falls back transparently
 * and is recorded in `fallbackKeys` so the UI never presents an estimate as a verified rule.
 */
export function deriveAuInstrumentRules(args: {
  awardCode: string;
  awardName: string;
  employmentType: string;
  penalties: FwcPenaltyLike[];
  basePayRateId?: string | null;
  casualLoadingPct?: number;
  ordinaryDailyLimit?: number;
  otFirstHours?: number;
  adminRule?: AdminInterpretationRuleLike | null;
}): AuResolvedRules {
  const isCasual = String(args.employmentType || "").toLowerCase() === "casual";
  const employmentBasis: "casual" | "full_part_time" = isCasual ? "casual" : "full_part_time";
  const casualPct = Number.isFinite(args.casualLoadingPct) ? Number(args.casualLoadingPct) : 25;
  const ruleDaily = args.adminRule?.ordinaryDailyLimit !== undefined && args.adminRule?.ordinaryDailyLimit !== null
    ? Number(args.adminRule.ordinaryDailyLimit)
    : undefined;
  const ruleOtFirst = args.adminRule?.otFirstHours !== undefined && args.adminRule?.otFirstHours !== null
    ? Number(args.adminRule.otFirstHours)
    : undefined;
  const ordinaryDailyLimit =
    Number.isFinite(ruleDaily) && Number(ruleDaily) > 0
      ? Number(ruleDaily)
      : Number.isFinite(args.ordinaryDailyLimit) && Number(args.ordinaryDailyLimit) > 0
        ? Number(args.ordinaryDailyLimit)
        : 7.6;
  const otFirstHours =
    Number.isFinite(ruleOtFirst) && Number(ruleOtFirst) >= 0
      ? Number(ruleOtFirst)
      : Number.isFinite(args.otFirstHours) && Number(args.otFirstHours) > 0
        ? Number(args.otFirstHours)
        : 2;

  // Prefer rows matching the selected classification's basePayRateId when available
  const classMatched = args.basePayRateId
    ? args.penalties.filter((p) => p.basePayRateId === args.basePayRateId)
    : args.penalties;
  const basePool = classMatched.length > 0 ? classMatched : args.penalties;

  // Primary pool: rows matching employmentBasis or 'all'
  const basisPool = basePool.filter(
    (p) =>
      p.employmentBasis === employmentBasis ||
      p.employmentBasis === "all" ||
      !p.employmentBasis,
  );
  // Secondary pool (permanent rows) used only for transparent derivation if casual OT rows aren't listed separately
  const permPool = basePool.filter(
    (p) => p.employmentBasis === "full_part_time" || p.employmentBasis === "all",
  );

  const pickPenalty = (
    pool: FwcPenaltyLike[],
    matcher: (clause: string, desc: string, pct: number) => boolean,
    preferLowest = true,
  ): FwcPenaltyLike | null => {
    const matches = pool
      .filter((p) => {
        const pct = Number(p.rate);
        if (!Number.isFinite(pct) || pct <= 0) return false;
        const clause = String(p.clauseDescription || "").toLowerCase();
        const desc = String(p.penaltyDescription || "").toLowerCase();
        return matcher(clause, desc, pct);
      })
      .sort((a, b) => {
        const diff = Number(a.rate) - Number(b.rate);
        return preferLowest ? diff : -diff;
      });
    return matches[0] ?? null;
  };

  const fallbackKeys: string[] = [];

  const adminOverrideMap: Partial<Record<ResolvedMultiplierRule["key"], number>> = {};
  if (args.adminRule) {
    const pairs: Array<[ResolvedMultiplierRule["key"], string | number | null | undefined]> = [
      ["ordinary", args.adminRule.multOrdinaryPct],
      ["ot1", args.adminRule.multOt1Pct],
      ["ot2", args.adminRule.multOt2Pct],
      ["sat", args.adminRule.multSatPct],
      ["sun", args.adminRule.multSunPct],
      ["ph", args.adminRule.multPhPct],
      ["afternoon", args.adminRule.multAfternoonPct],
      ["night", args.adminRule.multNightPct],
    ];
    for (const [k, raw] of pairs) {
      if (raw !== null && raw !== undefined && raw !== "") {
        const n = Number(raw);
        if (Number.isFinite(n) && n > 0) adminOverrideMap[k] = n;
      }
    }
  }

  const makeRule = (
    key: ResolvedMultiplierRule["key"],
    label: string,
    matched: FwcPenaltyLike | null,
    fallbackPct: number,
    derivedFrom?: { row: FwcPenaltyLike; pct: number; note: string } | null,
  ): ResolvedMultiplierRule => {
    const adminPct = adminOverrideMap[key];
    if (adminPct !== undefined) {
      const pct = round4(adminPct);
      return {
        key,
        label,
        pct,
        multiplier: round4(pct / 100),
        source: "admin_rule",
        clauseReference: args.adminRule?.clauseNotes || "Admin-defined interpretation rule",
        penaltyDescription: label,
      };
    }
    if (matched) {
      const pct = round4(Number(matched.rate));
      return {
        key,
        label,
        pct,
        multiplier: round4(pct / 100),
        source: "instrument_penalties",
        clauseReference: matched.clauseDescription || null,
        penaltyDescription: matched.penaltyDescription || null,
      };
    }
    if (derivedFrom) {
      const pct = round4(derivedFrom.pct);
      return {
        key,
        label,
        pct,
        multiplier: round4(pct / 100),
        source: "derived_from_instrument",
        clauseReference: `${derivedFrom.row.clauseDescription || "Instrument overtime"} (${derivedFrom.note})`,
        penaltyDescription: derivedFrom.row.penaltyDescription || null,
      };
    }
    fallbackKeys.push(key);
    return {
      key,
      label,
      pct: fallbackPct,
      multiplier: round4(fallbackPct / 100),
      source: "fallback_estimate",
      clauseReference: null,
      penaltyDescription: null,
    };
  };

  // Helper: distinguish actual shiftworker clauses from "other than shiftworkers" clauses
  const isShiftClause = (c: string) =>
    c.includes("shiftworker") && !c.includes("other than shiftworker");

  // 1. Ordinary Mon-Fri (non-shiftworker, non-overtime)
  const ordRow = pickPenalty(
    basisPool,
    (c, d) =>
      !isShiftClause(c) &&
      !c.includes("overtime") &&
      !d.includes("overtime") &&
      (d.includes("monday to friday") || d.includes("ordinary")),
  );

  // 2. Saturday (non-shiftworker, non-overtime)
  const satRow = pickPenalty(
    basisPool,
    (c, d) =>
      !isShiftClause(c) &&
      !c.includes("overtime") &&
      !d.includes("overtime") &&
      d.includes("saturday") &&
      !d.includes("sunday"),
  );

  // 3. Sunday (non-shiftworker, non-overtime)
  const sunRow = pickPenalty(
    basisPool,
    (c, d) =>
      !isShiftClause(c) &&
      !c.includes("overtime") &&
      !d.includes("overtime") &&
      d.includes("sunday") &&
      !d.includes("saturday"),
  );

  // 4. Public holiday (non-shiftworker, non-overtime; fallback to any PH row)
  const phRow =
    pickPenalty(
      basisPool,
      (c, d) =>
        !isShiftClause(c) &&
        !c.includes("overtime") &&
        d.includes("public holiday") &&
        !d.includes("saturday"),
      false,
    ) ||
    pickPenalty(
      basisPool,
      (_c, d) => d.includes("public holiday"),
      false,
    );

  // 5. Overtime first tier (first 2/3 hours)
  const ot1Row = pickPenalty(
    basisPool,
    (c, d) =>
      !isShiftClause(c) &&
      (c.includes("overtime") || d.includes("overtime")) &&
      (d.includes("first 2") || d.includes("first 3") || d.includes("first")),
  );
  const permOt1Row =
    !ot1Row && isCasual
      ? pickPenalty(
          permPool,
          (c, d) =>
            !isShiftClause(c) &&
            (c.includes("overtime") || d.includes("overtime")) &&
            (d.includes("first 2") || d.includes("first 3") || d.includes("first")),
        )
      : null;

  // 6. Overtime second tier (after 2/3 hours)
  const ot2Row = pickPenalty(
    basisPool,
    (c, d) =>
      !isShiftClause(c) &&
      (c.includes("overtime") || d.includes("overtime")) &&
      (d.includes("after 2") || d.includes("after 3") || d.includes("after") || d.includes("double")),
    false,
  );
  const permOt2Row =
    !ot2Row && isCasual
      ? pickPenalty(
          permPool,
          (c, d) =>
            !isShiftClause(c) &&
            (c.includes("overtime") || d.includes("overtime")) &&
            (d.includes("after 2") || d.includes("after 3") || d.includes("after") || d.includes("double")),
          false,
        )
      : null;

  // 7. Shiftworker Afternoon & Night
  const afternoonRow = pickPenalty(
    basisPool,
    (c, d) =>
      (isShiftClause(c) || d.includes("afternoon")) &&
      !c.includes("overtime") &&
      d.includes("afternoon"),
  );
  const nightRow = pickPenalty(
    basisPool,
    (c, d) =>
      (isShiftClause(c) || d.includes("night")) &&
      !c.includes("overtime") &&
      d.includes("night"),
    false,
  );

  // Fallback defaults (only used when instrument data is missing; flagged in fallbackKeys)
  const ordinary = makeRule("ordinary", "Ordinary hours", ordRow, isCasual ? 100 + casualPct : 100);
  const sat = makeRule("sat", "Saturday", satRow, isCasual ? 125 + casualPct : 125);
  const sun = makeRule("sun", "Sunday", sunRow, isCasual ? 200 + casualPct : 200);
  const ph = makeRule("ph", "Public holiday", phRow, isCasual ? 250 + casualPct : 250);
  const ot1 = makeRule(
    "ot1",
    `Overtime (first ${otFirstHours}h)`,
    ot1Row,
    isCasual ? 150 + casualPct : 150,
    permOt1Row
      ? {
          row: permOt1Row,
          pct: Number(permOt1Row.rate) + casualPct,
          note: `derived from ${Number(permOt1Row.rate)}% permanent OT + ${casualPct}% casual loading — verify award OT clause`,
        }
      : null,
  );
  const ot2 = makeRule(
    "ot2",
    `Overtime (after ${otFirstHours}h)`,
    ot2Row,
    isCasual ? 200 + casualPct : 200,
    permOt2Row
      ? {
          row: permOt2Row,
          pct: Number(permOt2Row.rate) + casualPct,
          note: `derived from ${Number(permOt2Row.rate)}% permanent OT + ${casualPct}% casual loading — verify award OT clause`,
        }
      : null,
  );
  const afternoon = makeRule(
    "afternoon",
    "Afternoon shift",
    afternoonRow,
    isCasual ? 115 + casualPct : 115,
  );
  const night = makeRule(
    "night",
    "Night shift",
    nightRow,
    isCasual ? 130 + casualPct : 130,
  );

  return {
    awardCode: args.awardCode,
    awardName: args.awardName,
    employmentBasis,
    ordinaryDailyLimit,
    otFirstHours,
    rules: { ordinary, ot1, ot2, sat, sun, ph, afternoon, night },
    hasFallbackEstimates: fallbackKeys.length > 0,
    fallbackKeys,
    matchedPenaltyCount: basisPool.length,
  };
}

/**
 * Pure Australian Modern Award / EBA Timesheet & Roster Interpretation Engine.
 */
export function interpretAuTimesheet(input: AuInterpretationInput): PayInterpretationEngineResult {
  const isCasual = String(input.employmentType || "").toLowerCase() === "casual";
  const casualLoadingPct = Number.isFinite(input.casualLoadingPct) ? Number(input.casualLoadingPct) : 25;
  const allowancePerHour = Number.isFinite(input.allowancePerHour) ? Number(input.allowancePerHour) : 0;
  const shiftStartAfternoon =
    input.adminRule?.shiftStartAfternoon !== undefined && input.adminRule?.shiftStartAfternoon !== null
      ? Number(input.adminRule.shiftStartAfternoon)
      : Number.isFinite(input.shiftStartAfternoon)
        ? Number(input.shiftStartAfternoon)
        : 12;
  const shiftStartNight =
    input.adminRule?.shiftStartNight !== undefined && input.adminRule?.shiftStartNight !== null
      ? Number(input.adminRule.shiftStartNight)
      : Number.isFinite(input.shiftStartNight)
        ? Number(input.shiftStartNight)
        : 18;
  const includeShiftPremium =
    input.adminRule?.includeShiftPremium !== undefined && input.adminRule?.includeShiftPremium !== null
      ? Boolean(input.adminRule.includeShiftPremium)
      : Boolean(input.includeShiftPremium);

  const normalizedContract = normalizeEnteredRate({
    enteredRate: input.contractHourlyRate,
    rateStatutoryBasis: input.rateStatutoryBasis,
    statutoryRatePct: input.statutoryRatePct,
    isCasual,
    casualLoadingIncluded: input.casualLoadingIncluded,
    casualLoadingPct,
  });

  const resolvedRules = deriveAuInstrumentRules({
    awardCode: input.awardCode,
    awardName: input.awardName,
    employmentType: input.employmentType,
    penalties: input.penalties,
    basePayRateId: input.basePayRateId,
    casualLoadingPct,
    ordinaryDailyLimit: input.ordinaryDailyLimit,
    otFirstHours: input.otFirstHours,
    adminRule: input.adminRule,
  });

  const warnings: string[] = [];

  // Base rate used for multiplier calculations:
  // - For Negotiated Flat Rate: compare against the Award/EBA permanent base rate (minimum statutory entitlement)
  // - For Standard Award: apply Award/EBA multipliers to the higher of contract base ordinary rate or award minimum
  const hasAwardMinimum = Number.isFinite(input.awardBaseHourlyRate) && input.awardBaseHourlyRate > 0;
  const awardBase = hasAwardMinimum ? input.awardBaseHourlyRate : normalizedContract.baseOrdinaryRate;
  if (!hasAwardMinimum) {
    warnings.push(
      `The ${input.awardCode} minimum rate for this classification is unknown, so the contract rate could not be checked against it.`,
    );
  }

  let referenceBase = awardBase;
  if (input.rateMode === "standard_award") {
    if (normalizedContract.baseOrdinaryRate > 0) {
      referenceBase = Math.max(normalizedContract.baseOrdinaryRate, awardBase);
      if (awardBase > 0 && normalizedContract.baseOrdinaryRate + 0.005 < awardBase) {
        warnings.push(
          `Contract base ordinary rate ($${normalizedContract.baseOrdinaryRate.toFixed(2)}/hr) is below the ${input.awardCode} minimum ($${awardBase.toFixed(2)}/hr). The minimum was used.`,
        );
      }
    }
  }

  const lines: NormalizedPayLine[] = [];
  let totalHours = 0;
  let sortOrder = 0;
  let hasCrossMidnight = false;
  let hasMissingStartEnd = false;
  let holidayHits = 0;

  // By day, then start time: entries on one day share the daily limit in the order they were worked.
  const sortedShifts = [...input.shifts].sort(
    (a, b) =>
      normalizeDateKey(a.date).localeCompare(normalizeDateKey(b.date)) ||
      (parseTimeToMinutes(a.start) ?? Infinity) - (parseTimeToMinutes(b.start) ?? Infinity) ||
      0,
  );
  // Ordinary and first-tier overtime hours left per day (the day the shift starts).
  const hoursLeftByDay = new Map<string, { ordinary: number; firstOt: number }>();
  const ruleByLine = new Map<NormalizedPayLine, ResolvedMultiplierRule>();

  for (const shift of sortedShifts) {
    const dateKey = normalizeDateKey(shift.date);
    if (!dateKey) continue;

    const startMin = parseTimeToMinutes(shift.start);
    const endMinRaw = parseTimeToMinutes(shift.end);
    const breakHours = Math.max(0, Number(shift.breakMinutes) || 0) / 60;

    // Build segments: either from start/end times or from plain hoursWorked when times were omitted
    let segmentsToProcess: Array<{
      segDate: string;
      paidHours: number;
      startingAfternoon: boolean;
      startingNight: boolean;
    }> = [];

    if (startMin !== null && endMinRaw !== null) {
      let endMin = endMinRaw;
      if (endMin <= startMin) {
        endMin += 1440;
        hasCrossMidnight = true;
      }
      if (endMin - startMin > 1440) {
        warnings.push(`Shift on ${dateKey} exceeds 24 hours and was skipped.`);
        continue;
      }
      const rawHours = (endMin - startMin) / 60;
      if (breakHours > rawHours) {
        warnings.push(`Unpaid break exceeds shift duration on ${dateKey}.`);
      }
      const payable = Math.max(0, rawHours - breakHours);
      if (rawHours === 0 || payable === 0) continue;

      const boundaries = [startMin, endMin];
      for (let m = 1440; m < endMin; m += 1440) {
        if (m > startMin) boundaries.push(m);
      }
      boundaries.sort((a, b) => a - b);

      const startingAfternoon =
        startMin >= shiftStartAfternoon * 60 && startMin < 18 * 60 && endMin > 18 * 60 && endMin <= 1440;
      const startingNight = startMin >= shiftStartNight * 60 && endMin > 1440 && endMin <= 1890;

      for (let i = 0; i < boundaries.length - 1; i++) {
        const a = boundaries[i];
        const b = boundaries[i + 1];
        const portion = (b - a) / 60;
        const paid = (payable * portion) / rawHours;
        const segDate = addUtcDays(dateKey, Math.floor(a / 1440));
        segmentsToProcess.push({ segDate, paidHours: paid, startingAfternoon, startingNight });
      }
    } else {
      const hours = Number(shift.hoursWorked) || 0;
      if (hours <= 0) continue;
      hasMissingStartEnd = true;
      segmentsToProcess.push({
        segDate: dateKey,
        paidHours: hours,
        startingAfternoon: false,
        startingNight: false,
      });
    }

    const hoursLeft = hoursLeftByDay.get(dateKey) ?? {
      ordinary: Math.max(0, resolvedRules.ordinaryDailyLimit),
      firstOt: Math.max(0, resolvedRules.otFirstHours),
    };
    hoursLeftByDay.set(dateKey, hoursLeft);

    for (const seg of segmentsToProcess) {
      totalHours += seg.paidHours;
      const day = utcWeekday(seg.segDate);
      const isPh = input.holidayDates.has(seg.segDate);
      if (isPh) holidayHits += 1;

      let remaining = seg.paidHours;

      const pushSlice = (hours: number, phase: "ordinary" | "ot1" | "ot2") => {
        if (hours <= 0.000001) return;

        let rule: ResolvedMultiplierRule = resolvedRules.rules.ordinary;
        let payCode = "ORDINARY";
        let payCategory: string | null = null;

        if (phase === "ot1") {
          rule = resolvedRules.rules.ot1;
          payCode = "OT_TIER_1";
        } else if (phase === "ot2") {
          rule = resolvedRules.rules.ot2;
          payCode = "OT_TIER_2";
        } else if (isPh) {
          rule = resolvedRules.rules.ph;
          payCode = "PUBLIC_HOLIDAY";
        } else if (day === 0) {
          rule = resolvedRules.rules.sun;
          payCode = "SUNDAY";
        } else if (day === 6) {
          rule = resolvedRules.rules.sat;
          payCode = "SATURDAY";
        } else if (includeShiftPremium && seg.startingAfternoon) {
          rule = resolvedRules.rules.afternoon;
          payCode = "AFTERNOON_SHIFT";
        } else if (includeShiftPremium && seg.startingNight) {
          rule = resolvedRules.rules.night;
          payCode = "NIGHT_SHIFT";
        }

        // Overtime is never paid below the rate of the day it falls on: award overtime rates are
        // usually set for Monday to Saturday, while Sundays and public holidays pay more.
        if (phase !== "ordinary") {
          const dayRule = isPh
            ? resolvedRules.rules.ph
            : day === 0
              ? resolvedRules.rules.sun
              : day === 6
                ? resolvedRules.rules.sat
                : null;
          if (dayRule && dayRule.multiplier > rule.multiplier) {
            payCategory = `${rule.label} at the ${dayRule.label} rate`;
            rule = dayRule;
          }
        }

        const effectiveRate = round4(referenceBase * rule.multiplier + allowancePerHour);
        const amount = round2(hours * effectiveRate);
        const sourceTag =
          rule.source === "admin_rule"
            ? `${input.awardCode} admin-defined rule`
            : rule.source === "instrument_penalties"
              ? `${input.awardCode} synced rate`
              : rule.source === "derived_from_instrument"
                ? `${input.awardCode} derived rate`
                : "estimated default (verify against instrument)";

        const ruleExplanation =
          `${payCategory ?? rule.label} — ${rule.pct}% of $${referenceBase.toFixed(2)} base` +
          (allowancePerHour > 0 ? ` + $${allowancePerHour.toFixed(2)} allowance` : "") +
          ` = $${effectiveRate.toFixed(2)}/hr (${sourceTag})`;

        const line: NormalizedPayLine = {
          timesheetEntryId: shift.timesheetEntryId ?? null,
          workDate: seg.segDate,
          lineType: "earnings",
          payCode,
          payCategory: payCategory ?? rule.label,
          units: round4(hours),
          unitType: "hours",
          baseRate: round4(referenceBase),
          multiplier: rule.multiplier,
          effectiveRate,
          amount,
          ruleExplanation,
          clauseReference: rule.clauseReference,
          isManualOverride: false,
          overrideNote: null,
          sortOrder: sortOrder++,
        };
        lines.push(line);
        ruleByLine.set(line, rule);
      };

      const ordinary = Math.min(remaining, hoursLeft.ordinary);
      pushSlice(ordinary, "ordinary");
      remaining -= ordinary;
      hoursLeft.ordinary -= ordinary;

      const firstOt = Math.min(remaining, hoursLeft.firstOt);
      pushSlice(firstOt, "ot1");
      remaining -= firstOt;
      hoursLeft.firstOt -= firstOt;

      pushSlice(remaining, "ot2");
    }
  }

  // Bucket summary for transparent overview
  const bucketMap = new Map<string, InterpretationBucketSummary>();
  for (const line of lines) {
    const key = `${line.payCode}|${line.effectiveRate}`;
    const existing = bucketMap.get(key);
    const rule = ruleByLine.get(line) ?? resolvedRules.rules.ordinary;
    if (existing) {
      existing.hours = round4(existing.hours + line.units);
      existing.amount = round2(existing.amount + line.amount);
    } else {
      bucketMap.set(key, {
        payCode: line.payCode,
        payCategory: line.payCategory,
        hours: line.units,
        effectiveRate: line.effectiveRate,
        multiplier: line.multiplier,
        amount: line.amount,
        source: rule.source,
        clauseReference: line.clauseReference,
      });
    }
  }

  const interpretedPayTotal = round2(lines.reduce((sum, l) => sum + l.amount, 0));
  const roundedHours = round2(totalHours);

  const isNegotiated = input.rateMode === "negotiated_flat_rate";
  const contractPayTotal = isNegotiated
    ? round2(totalHours * normalizedContract.wageExStatutory)
    : interpretedPayTotal;
  const varianceAmount = round2(contractPayTotal - interpretedPayTotal);
  const shortfallAmount = isNegotiated ? round2(Math.max(0, interpretedPayTotal - contractPayTotal)) : 0;
  const topUpAmount = shortfallAmount;
  const payableTotal = isNegotiated ? round2(contractPayTotal + topUpAmount) : interpretedPayTotal;

  // Warnings & compliance guardrails
  const activeFallbackKeys = includeShiftPremium
    ? resolvedRules.fallbackKeys
    : resolvedRules.fallbackKeys.filter((k) => k !== "afternoon" && k !== "night");
  const hasRelevantFallbacks = activeFallbackKeys.length > 0;

  if (resolvedRules.matchedPenaltyCount === 0) {
    warnings.push(
      `No synced penalty rates were found for ${input.awardCode}. Fallback estimates were used — sync this award or verify rates before confirming.`,
    );
  } else if (hasRelevantFallbacks) {
    warnings.push(
      `Some rules (${activeFallbackKeys.join(", ")}) were not matched in ${input.awardCode} penalty data and used fallback estimates.`,
    );
  }

  const derivedKeys = Object.values(resolvedRules.rules)
    .filter((r) => r.source === "derived_from_instrument")
    .map((r) => r.label);
  if (derivedKeys.length > 0) {
    warnings.push(
      `${derivedKeys.join(", ")} derived from permanent overtime + ${casualLoadingPct}% casual loading — confirm against the award's casual overtime clause.`,
    );
  }

  if (!input.awardRatesVerified) {
    warnings.push(`${input.awardCode} rates have not yet been marked verified by an authorised admin.`);
  }
  if (input.holidaysLoaded === false) {
    warnings.push(
      `No public holidays are loaded for ${input.workState || "Australia"} in this period's year, so holiday rates could not be applied. Load them on the AU Awards page and re-run.`,
    );
  }
  if (hasMissingStartEnd) {
    warnings.push(
      "One or more entries had hours logged without start/end times; shift span and evening/night penalties could not be evaluated automatically.",
    );
  }
  if (hasCrossMidnight) {
    warnings.push("Cross-midnight shifts were split at midnight by calendar date — confirm award-specific treatment.");
  }
  if (holidayHits > 0 && input.hasUnverifiedHolidays) {
    warnings.push(
      `Public holiday dates for ${input.workState || "AU"} matched this period are still marked unverified.`,
    );
  }
  if (shortfallAmount > 0) {
    warnings.push(
      `Negotiated rate shortfall of $${shortfallAmount.toFixed(2)} for this pay period. A top-up of $${shortfallAmount.toFixed(2)} is required (surpluses from other periods cannot offset this shortfall).`,
    );
  }

  // Determine explicit review status (never an automatic green "Compliant" label)
  let status: InterpretationStatus = "calculation_complete";
  if (resolvedRules.matchedPenaltyCount === 0 || hasRelevantFallbacks || !hasAwardMinimum) {
    status = "incomplete_rules";
  } else if (shortfallAmount > 0 || warnings.length > 0) {
    status = "needs_review";
  }

  const explanationSummary: string[] = [
    `Instrument: ${input.awardCode} — ${input.awardName} (${resolvedRules.employmentBasis === "casual" ? "Casual" : "Full-time / Part-time"})`,
    `Ordinary base rate used for multipliers: $${referenceBase.toFixed(2)}/hr (ex super${isCasual ? ", ex casual loading — FWC casual percentages already include loading" : ""})`,
    `Daily ordinary hours threshold: ${resolvedRules.ordinaryDailyLimit}h/day, then first ${resolvedRules.otFirstHours}h at ${resolvedRules.rules.ot1.pct}%, remaining at ${resolvedRules.rules.ot2.pct}%`,
    isNegotiated
      ? `Negotiated wage compared ex-super: $${normalizedContract.wageExStatutory.toFixed(2)}/hr × ${roundedHours.toFixed(2)}h = $${contractPayTotal.toFixed(2)} vs Award minimum $${interpretedPayTotal.toFixed(2)}`
      : `Standard Award pay total: $${interpretedPayTotal.toFixed(2)} across ${roundedHours.toFixed(2)}h (ex super, ex reimbursements)`,
  ];

  return {
    countryCode: "AU",
    engineKey: "au_fwc_award",
    status,
    totalHours: roundedHours,
    interpretedPayTotal,
    contractPayTotal,
    varianceAmount,
    shortfallAmount,
    topUpAmount,
    payableTotal,
    hasShortfall: shortfallAmount > 0,
    hasWarnings: warnings.length > 0,
    warnings,
    lines,
    buckets: Array.from(bucketMap.values()),
    resolvedRules,
    assumptions: {
      awardCode: input.awardCode,
      awardName: input.awardName,
      classificationName: input.classificationName ?? null,
      workState: input.workState ?? null,
      employmentBasis: resolvedRules.employmentBasis,
      rateMode: input.rateMode,
      awardBaseHourlyRate: round4(awardBase),
      contractEnteredRate: normalizedContract.enteredRate,
      contractWageExSuper: normalizedContract.wageExStatutory,
      contractBaseOrdinaryRate: normalizedContract.baseOrdinaryRate,
      referenceBaseForMultipliers: round4(referenceBase),
      rateStatutoryBasis: input.rateStatutoryBasis,
      statutoryRatePct: input.statutoryRatePct,
      casualLoadingIncluded: input.casualLoadingIncluded,
      casualLoadingPct,
      allowancePerHour,
      ordinaryDailyLimit: resolvedRules.ordinaryDailyLimit,
      otFirstHours: resolvedRules.otFirstHours,
      holidayCountInScope: input.holidayDates.size,
      awardRatesVerified: input.awardRatesVerified,
      awardRulesVerified: input.awardRulesVerified,
      hasFallbackEstimates: resolvedRules.hasFallbackEstimates,
      fallbackKeys: resolvedRules.fallbackKeys,
      explanationSummary,
    },
  };
}
