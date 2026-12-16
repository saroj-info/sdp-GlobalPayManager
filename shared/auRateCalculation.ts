/**
 * Shared Australian Modern Award / EBA rate normalization, multiplier scaling,
 * and pre-engagement Negotiated Rate Compliance Checker calculations.
 *
 * All calculations use plain deterministic arithmetic (no external deps) so they
 * run identically on server and client.
 */
import type { AuJurisdiction } from "./auAwards";

export type RateStatutoryBasis = "exclusive" | "inclusive";
export type AuRateMode = "standard_award" | "negotiated_flat_rate";
export type AssessmentReviewStatus =
  | "needs_review"
  | "incomplete_rules"
  | "calculation_complete"
  | "approved";

export const AU_SET_OFF_ENTITLEMENTS = [
  "Ordinary wages",
  "Casual loading",
  "Overtime",
  "Saturday penalties",
  "Sunday penalties",
  "Public holiday penalties",
  "Afternoon shift penalties",
  "Night shift penalties",
  "Allowances",
] as const;

export const AU_EMPLOYEE_TYPES = new Set([
  "permanent",
  "fixed_term",
  "part_time",
  "casual",
]);

export function isAuEmployeeContract(countryId?: string | null, employmentType?: string | null): boolean {
  return (
    String(countryId || "").toLowerCase() === "au" &&
    AU_EMPLOYEE_TYPES.has(String(employmentType || "").toLowerCase())
  );
}

/**
 * Extract an Australian state/territory code (NSW, VIC, QLD, WA, SA, TAS, ACT, NT)
 * from a free-text business or host-client address/city string.
 */
export function extractAuStateFromAddress(text?: string | null): AuJurisdiction | "" {
  const raw = String(text || "").trim();
  if (!raw) return "";

  const upper = raw.toUpperCase();
  const abbrevMatch = upper.match(/\b(NSW|VIC|QLD|WA|SA|TAS|ACT|NT)\b/);
  if (abbrevMatch) return abbrevMatch[1] as AuJurisdiction;

  const lower = raw.toLowerCase();
  if (/\bnew south wales\b|\bsydney\b|\bnewcastle\b|\bwollongong\b/.test(lower)) return "NSW";
  if (/\bvictoria\b|\bmelbourne\b|\bgeelong\b|\bballarat\b/.test(lower)) return "VIC";
  if (/\bqueensland\b|\bbrisbane\b|\bgold coast\b|\bsunshine coast\b|\bcairns\b|\btownsville\b/.test(lower)) return "QLD";
  if (/\bwestern australia\b|\bperth\b|\bfremantle\b|\bkalgoorlie\b/.test(lower)) return "WA";
  if (/\bsouth australia\b|\badelaide\b/.test(lower)) return "SA";
  if (/\btasmania\b|\bhobart\b|\blaunceston\b/.test(lower)) return "TAS";
  if (/\baustralian capital territory\b|\bcanberra\b/.test(lower)) return "ACT";
  if (/\bnorthern territory\b|\bdarwin\b|\balice springs\b/.test(lower)) return "NT";

  return "";
}

/**
 * Find the classification a contract points at among an award's rows for one year.
 *
 * Re-syncing an award deletes and re-inserts its rows, so the stored row id goes stale; the
 * FWC fixed id survives. EBA rows have no fixed id but are never re-synced. Order: row id,
 * fixed id (the same-named row when several share it), then name.
 */
export function findAwardClassification<
  T extends { id: string; classification: string; classificationFixedId?: number | null },
>(
  rows: readonly T[] | null | undefined,
  link: { id?: string | null; fixedId?: number | null; name?: string | null },
): T | null {
  const list = rows ?? [];
  const byId = link.id ? list.find((r) => r.id === link.id) : undefined;
  if (byId) return byId;

  const name = String(link.name ?? "").trim().toLowerCase();
  const sameName = (r: T) => name !== "" && r.classification.trim().toLowerCase() === name;

  if (link.fixedId !== null && link.fixedId !== undefined) {
    const matches = list.filter((r) => r.classificationFixedId === link.fixedId);
    if (matches.length > 0) return matches.find(sameName) ?? matches[0];
  }
  return list.find(sameName) ?? null;
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function round4(n: number): number {
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}

export interface RateNormalizationInput {
  enteredRate: number;
  rateStatutoryBasis: RateStatutoryBasis;
  /** e.g. 12 for AU Superannuation Guarantee (12%), 3 for NZ KiwiSaver, etc. */
  statutoryRatePct: number;
  isCasual: boolean;
  casualLoadingIncluded: boolean;
  casualLoadingPct?: number; // default 25
}

export interface NormalizedRateResult {
  enteredRate: number;
  wageExStatutory: number;
  statutoryAmount: number;
  baseOrdinaryRate: number;
  casualOrdinaryRate: number | null;
  statutoryRatePct: number;
  casualLoadingPct: number;
}

/**
 * Normalize an entered rate into:
 * 1) wageExStatutory (strips statutory super/pension if rateStatutoryBasis === 'inclusive')
 * 2) baseOrdinaryRate (strips casual loading if isCasual && casualLoadingIncluded)
 * 3) casualOrdinaryRate (baseOrdinaryRate * (1 + casualLoadingPct/100) when isCasual)
 */
export function normalizeEnteredRate(input: RateNormalizationInput): NormalizedRateResult {
  const entered = Number.isFinite(input.enteredRate) && input.enteredRate > 0 ? input.enteredRate : 0;
  const statutoryPct =
    Number.isFinite(input.statutoryRatePct) && input.statutoryRatePct >= 0
      ? input.statutoryRatePct
      : 0;
  const casualPct =
    Number.isFinite(input.casualLoadingPct) && (input.casualLoadingPct ?? 25) >= 0
      ? (input.casualLoadingPct ?? 25)
      : 25;

  const wageExStatutory =
    input.rateStatutoryBasis === "inclusive" && statutoryPct > 0
      ? entered / (1 + statutoryPct / 100)
      : entered;

  const statutoryAmount =
    input.rateStatutoryBasis === "inclusive"
      ? entered - wageExStatutory
      : wageExStatutory * (statutoryPct / 100);

  let baseOrdinaryRate = wageExStatutory;
  if (input.isCasual && input.casualLoadingIncluded && casualPct > 0) {
    baseOrdinaryRate = wageExStatutory / (1 + casualPct / 100);
  }

  const casualOrdinaryRate = input.isCasual
    ? baseOrdinaryRate * (1 + casualPct / 100)
    : null;

  return {
    enteredRate: round4(entered),
    wageExStatutory: round4(wageExStatutory),
    statutoryAmount: round4(statutoryAmount),
    baseOrdinaryRate: round4(baseOrdinaryRate),
    casualOrdinaryRate: casualOrdinaryRate !== null ? round4(casualOrdinaryRate) : null,
    statutoryRatePct: statutoryPct,
    casualLoadingPct: casualPct,
  };
}

export interface FwcPenaltyLike {
  clauseDescription?: string | null;
  penaltyDescription?: string | null;
  employmentBasis?: string | null;
  basePayRateId?: string | null;
  rate?: string | number | null;
  penaltyCalculatedValue?: string | number | null;
}

export interface GeneratedRateLine {
  projectName: string;
  projectCode: string;
  rate: string; // 2 decimal places
  multiplierPct: number;
  notes: string;
  isDefault: boolean;
}

/**
 * Scale FWC award/EBA penalty rows against the contract's normalized ordinary base rate
 * for the selected employment type (Casual vs Full-time/Part-time) and classification.
 */
export function buildScaledAwardRateLines(args: {
  baseOrdinaryRate: number;
  employmentType: string;
  basePayRateId?: string | null;
  penalties: FwcPenaltyLike[];
  awardCode: string;
  classificationName?: string | null;
}): GeneratedRateLine[] {
  const { baseOrdinaryRate, employmentType, basePayRateId, penalties, awardCode, classificationName } = args;
  if (!Number.isFinite(baseOrdinaryRate) || baseOrdinaryRate <= 0) return [];

  const isCasual = employmentType === "casual";
  const targetBasis = isCasual ? "casual" : "full_part_time";

  // Prefer rows matching the selected classification's basePayRateId; fallback to all rows for basis
  const matchingClass = basePayRateId
    ? penalties.filter((p) => p.basePayRateId === basePayRateId)
    : penalties;
  const pool = matchingClass.length > 0 ? matchingClass : penalties;

  const filtered = pool.filter(
    (p) =>
      p.employmentBasis === targetBasis ||
      p.employmentBasis === "all" ||
      !p.employmentBasis,
  );

  // Deduplicate by description + multiplier so the contract wizard gets clean, distinct lines
  const seen = new Set<string>();
  const lines: GeneratedRateLine[] = [];

  for (const p of filtered) {
    const pct = Number(p.rate);
    if (!Number.isFinite(pct) || pct <= 0) continue;
    const desc = (p.penaltyDescription || "Award Rate").trim();
    const clause = (p.clauseDescription || "").trim();
    const isShift = /shiftworker/i.test(clause);
    const isOt = /overtime/i.test(clause) || /overtime/i.test(desc);
    const labelPrefix = isOt ? "Overtime" : isShift ? "Shift" : "Ordinary / Penalty";
    const name = `${labelPrefix} — ${desc} (${pct}%)`;
    const key = `${name}|${pct}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const scaled = round2(baseOrdinaryRate * (pct / 100));
    const isDefault =
      !isShift &&
      !isOt &&
      /monday to friday|ordinary/i.test(desc) &&
      (isCasual ? Math.abs(pct - 125) < 0.5 : Math.abs(pct - 100) < 0.5);

    lines.push({
      projectName: name.slice(0, 120),
      projectCode: `${awardCode}-${pct}`,
      rate: scaled.toFixed(2),
      multiplierPct: pct,
      notes: `${awardCode}${classificationName ? ` · ${classificationName}` : ""} · ${clause || desc} (${pct}% of $${round2(baseOrdinaryRate).toFixed(2)} base)`,
      isDefault,
    });
  }

  // Sort default ordinary rate first, then by multiplier ascending
  lines.sort((a, b) => {
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    return a.multiplierPct - b.multiplierPct;
  });

  if (lines.length > 0 && !lines.some((l) => l.isDefault)) {
    lines[0].isDefault = true;
  }

  return lines.slice(0, 25);
}

// ── Pre-Engagement Negotiated Rate Compliance Checker Engine ─────────────────

export interface RosterShiftInput {
  id: string;
  date: string; // YYYY-MM-DD
  start: string; // HH:MM
  end: string; // HH:MM
  breakMinutes: number;
  notes?: string;
}

export interface NegotiatedRateMultipliers {
  ordinary: number;
  ot1: number;
  ot2: number;
  sat: number;
  sun: number;
  ph: number;
  afternoon: number;
  night: number;
}

export const DEFAULT_NRC_MULTIPLIERS: NegotiatedRateMultipliers = {
  ordinary: 1,
  ot1: 1.5,
  ot2: 2,
  sat: 1.5,
  sun: 2,
  ph: 2.5,
  afternoon: 1.15,
  night: 1.3,
};

export interface NegotiatedRateScenarioInput {
  shifts: RosterShiftInput[];
  /** Negotiated wage per hour EXCLUDING superannuation */
  negotiatedWageExSuper: number;
  /** Award ordinary base hourly rate (ex casual loading, ex super) */
  awardBaseHourlyRate: number;
  casualLoadingPct: number;
  allowancePerHour: number;
  ordinaryDailyLimit: number;
  otFirstHours: number;
  multipliers: NegotiatedRateMultipliers;
  shiftStartAfternoon: number;
  shiftStartNight: number;
  includeShiftPremium: boolean;
  /** Set of YYYY-MM-DD holiday dates for the contract's state */
  holidayDates: Set<string>;
  verifiedRates: boolean;
  verifiedRules: boolean;
  approvedContract: boolean;
}

export interface InterpretedSegment {
  date: string;
  shiftId: string;
  code: string;
  phase: string;
  hours: number;
  rate: number;
  value: number;
}

export interface NegotiatedRateBucket {
  code: string;
  hours: number;
  value: number;
}

export interface NegotiatedRateCalculationResult {
  segments: InterpretedSegment[];
  buckets: NegotiatedRateBucket[];
  totalHours: number;
  awardTotal: number;
  negotiatedTotal: number;
  difference: number;
  shortfall: number;
  days: number;
  warnings: string[];
}

function parseMinutes(t: string): number {
  const [h, m] = String(t || "0:0").split(":").map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

function addUtcDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function utcWeekday(isoDate: string): number {
  return new Date(`${isoDate}T00:00:00Z`).getUTCDay();
}

export function evaluateNegotiatedRateScenario(
  input: NegotiatedRateScenarioInput,
): NegotiatedRateCalculationResult {
  const segments: InterpretedSegment[] = [];
  const warnings: string[] = [];
  const effectiveBase =
    input.awardBaseHourlyRate * (1 + (input.casualLoadingPct || 0) / 100) +
    (input.allowancePerHour || 0);

  let totalHours = 0;

  for (const shift of input.shifts) {
    if (!shift.date || !shift.start || !shift.end) continue;
    const start = parseMinutes(shift.start);
    let end = parseMinutes(shift.end);
    if (end <= start) end += 1440;
    if (end - start > 1440) {
      warnings.push(`Shift on ${shift.date} exceeds 24 hours and was skipped.`);
      continue;
    }

    const rawHours = (end - start) / 60;
    const breakHours = Math.max(0, Number(shift.breakMinutes) || 0) / 60;
    if (breakHours > rawHours) {
      warnings.push(`Unpaid break exceeds shift duration on ${shift.date}.`);
    }
    const payable = Math.max(0, rawHours - breakHours);
    if (rawHours === 0 || payable === 0) continue;

    totalHours += payable;

    const boundaries = [start, end];
    for (let m = 1440; m < end; m += 1440) {
      if (m > start) boundaries.push(m);
    }
    boundaries.sort((a, b) => a - b);

    let remainingOrdinary = Math.max(0, input.ordinaryDailyLimit);
    let remainingFirstOt = Math.max(0, input.otFirstHours);

    const startingAfternoon =
      start >= input.shiftStartAfternoon * 60 && start < 18 * 60 && end > 18 * 60 && end <= 1440;
    const startingNight = start >= input.shiftStartNight * 60 && end > 1440 && end <= 1890;

    for (let i = 0; i < boundaries.length - 1; i++) {
      const a = boundaries[i];
      const b = boundaries[i + 1];
      const portion = (b - a) / 60;
      const paid = (payable * portion) / rawHours;
      const segDate = addUtcDays(shift.date, Math.floor(a / 1440));
      const day = utcWeekday(segDate);
      const isPh = input.holidayDates.has(segDate);

      let remaining = paid;

      const pushSlice = (h: number, phase: string) => {
        if (h <= 0.000001) return;
        let code = "Ordinary";
        let mult = input.multipliers.ordinary;
        if (phase === "OT first") {
          code = "Overtime (first tier)";
          mult = input.multipliers.ot1;
        } else if (phase === "OT after") {
          code = "Overtime (second tier)";
          mult = input.multipliers.ot2;
        } else if (isPh) {
          code = "Public holiday";
          mult = input.multipliers.ph;
        } else if (day === 0) {
          code = "Sunday";
          mult = input.multipliers.sun;
        } else if (day === 6) {
          code = "Saturday";
          mult = input.multipliers.sat;
        } else if (input.includeShiftPremium && startingAfternoon) {
          code = "Afternoon shift";
          mult = input.multipliers.afternoon;
        } else if (input.includeShiftPremium && startingNight) {
          code = "Night shift";
          mult = input.multipliers.night;
        }
        const rate = round4(effectiveBase * mult);
        segments.push({
          date: segDate,
          shiftId: shift.id,
          code,
          phase,
          hours: round4(h),
          rate,
          value: round2(h * rate),
        });
      };

      const ordinary = Math.min(remaining, remainingOrdinary);
      pushSlice(ordinary, "Ordinary");
      remaining -= ordinary;
      remainingOrdinary -= ordinary;

      const firstOt = Math.min(remaining, remainingFirstOt);
      pushSlice(firstOt, "OT first");
      remaining -= firstOt;
      remainingFirstOt -= firstOt;

      pushSlice(remaining, "OT after");
    }
  }

  const bucketMap = new Map<string, NegotiatedRateBucket>();
  for (const seg of segments) {
    const existing = bucketMap.get(seg.code);
    if (existing) {
      existing.hours = round4(existing.hours + seg.hours);
      existing.value = round2(existing.value + seg.value);
    } else {
      bucketMap.set(seg.code, { code: seg.code, hours: seg.hours, value: seg.value });
    }
  }

  const awardTotal = round2(segments.reduce((sum, s) => sum + s.value, 0));
  const negotiatedTotal = round2(totalHours * input.negotiatedWageExSuper);
  const difference = round2(negotiatedTotal - awardTotal);
  const shortfall = round2(Math.max(0, awardTotal - negotiatedTotal));

  if (!input.verifiedRates) {
    warnings.push("Award/EBA rate data has not yet been marked verified by an authorised reviewer.");
  }
  if (!input.verifiedRules) {
    warnings.push("Award-specific interpretation rules have not yet been verified for this work pattern.");
  }
  if (!input.approvedContract) {
    warnings.push("Contractual set-off clauses and covered entitlements require authorised sign-off.");
  }
  if (input.shifts.some((s) => parseMinutes(s.end) <= parseMinutes(s.start))) {
    warnings.push("Cross-midnight shifts were split at midnight by calendar date; confirm award-specific treatment.");
  }
  if (shortfall > 0) {
    warnings.push(`Modelled shortfall of $${shortfall.toFixed(2)} — increase the negotiated rate or pay affected entitlements separately.`);
  }

  return {
    segments,
    buckets: Array.from(bucketMap.values()),
    totalHours: round2(totalHours),
    awardTotal,
    negotiatedTotal,
    difference,
    shortfall,
    days: new Set(segments.map((s) => s.date)).size,
    warnings,
  };
}

export function buildSpecialConditionsDraft(args: {
  workerName: string;
  clientOrBusinessName: string;
  awardCode: string;
  awardName: string;
  classificationName: string;
  workState: string;
  payCycle: string;
  negotiatedWageExSuper: number;
  awardBaseHourlyRate: number;
  casualLoadingPct: number;
  coveredEntitlements: string[];
  excludedEntitlements: string[];
  clauseReferences?: string | null;
  shifts: RosterShiftInput[];
  calc: NegotiatedRateCalculationResult;
}): string {
  const fmt = (n: number) =>
    new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(n);
  const covered = args.coveredEntitlements.length
    ? args.coveredEntitlements.join(", ")
    : "None specified — select specific monetary entitlements";
  const excluded = args.excludedEntitlements.length
    ? args.excludedEntitlements.join(", ")
    : "Any monetary entitlement not expressly listed above";
  const rosterSummary = args.shifts
    .filter((s) => s.date && s.start && s.end)
    .map((s) => `${s.date} ${s.start}-${s.end} (${s.breakMinutes || 0}m unpaid break)`)
    .join("; ");

  return [
    "SPECIAL CONDITIONS — NEGOTIATED FLAT RATE (DRAFT FOR HUMAN REVIEW)",
    `Worker: ${args.workerName}`,
    `Engaging Entity / Client: ${args.clientOrBusinessName}`,
    `Industrial Instrument: ${args.awardName} (${args.awardCode})`,
    `Classification: ${args.classificationName || "Unspecified"}`,
    `Work State / Territory: ${args.workState || "Unspecified"}`,
    `Pay Period: ${args.payCycle}`,
    `Agreed Negotiated Wage Rate (excluding superannuation): ${fmt(args.negotiatedWageExSuper)} per hour`,
    `Reference Award Ordinary Base Rate: ${fmt(args.awardBaseHourlyRate)} per hour (Casual loading: ${args.casualLoadingPct}%)`,
    `Identified Monetary Entitlements Intended to be Satisfied by Contractual Set-Off: ${covered}`,
    args.clauseReferences ? `Instrument Clause References: ${args.clauseReferences}` : null,
    `Excluded Entitlements (payable separately if triggered): ${excluded}`,
    `Anticipated Roster Pattern: ${rosterSummary || "Not specified"}`,
    `Modelled Award Obligations (${args.calc.totalHours.toFixed(2)} hrs): ${fmt(args.calc.awardTotal)}`,
    `Modelled Negotiated Wages (ex super): ${fmt(args.calc.negotiatedTotal)}`,
    `Modelled Variance: ${fmt(args.calc.difference)}`,
    "Note: This summary supports pre-engagement review under contractual set-off provisions and does not constitute a statutory BOOT pass or IFA. Actual entitlements must be reconciled in each pay period and any shortfall paid promptly without rolling surpluses across pay periods.",
  ]
    .filter(Boolean)
    .join("\n");
}
