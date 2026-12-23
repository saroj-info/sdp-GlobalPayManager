/**
 * Pure helpers for the timesheet create / edit dialog (no React, importable
 * from a scratch script): the day list of a period, blank entry rows, and the
 * mapping from saved rows (decimals as "8.00", times as "09:00:00") back to
 * the strings the entry table edits.
 */
import { addDays, format } from "date-fns";
import type { TimesheetEntryValue } from "@/features/timesheets/components/TimesheetEntryTable";

export type TimesheetUnit = "hourly" | "daily" | "annual";

/** A period longer than this falls back to the saved entries only (same cap as the card). */
export const MAX_PERIOD_DAYS = 31;

export function generatePeriodDates(start: string, end: string): { dates: Date[]; isCapped: boolean } {
  const dates: Date[] = [];
  let cur = new Date(start);
  const endDate = new Date(end);
  let count = 0;
  while (cur <= endDate && count < MAX_PERIOD_DAYS) {
    dates.push(new Date(cur));
    cur = addDays(cur, 1);
    count++;
  }
  return { dates, isCapped: count >= MAX_PERIOD_DAYS && cur <= endDate };
}

export function blankEntry(date: Date): TimesheetEntryValue {
  return {
    date: format(date, "yyyy-MM-dd"),
    hoursWorked: "", startTime: "", endTime: "", breakHours: "",
    daysWorked: "0", description: "", projectRateLineId: "", isPresent: false,
  };
}

/** "09:00" → minutes since midnight, or null when it is not a time. */
const minutesOf = (time: string | undefined | null): number | null => {
  if (!time) return null;
  const [h, m] = time.split(":").map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
};

/** Length of a shift in minutes; an end before the start is the next day. Null without both times. */
function shiftMinutes(start: string | undefined | null, end: string | undefined | null): number | null {
  const s = minutesOf(start);
  const e = minutesOf(end);
  if (s === null || e === null) return null;
  const diff = e - s;
  return diff < 0 ? diff + 1440 : diff;
}

/** Hours worked from start, end and a break given in HOURS (0.5 = 30 minutes), to two decimals. */
export function calcHours(start: string, end: string, breakHours: string): number {
  const shift = shiftMinutes(start, end);
  if (shift === null) return 0;
  const worked = shift - (parseFloat(breakHours || "0") || 0) * 60;
  return Math.max(0, Math.round((worked / 60) * 100) / 100);
}

/**
 * Why the break on a row cannot be right, or null. The usual cause is minutes typed into the
 * hours field (30 instead of 0.5), which would otherwise only show as empty hours.
 */
export function breakProblem(start: string | undefined, end: string | undefined, breakHours: string | undefined): string | null {
  const brk = parseFloat(breakHours || "0") || 0;
  if (brk <= 0) return null;
  const shift = shiftMinutes(start, end);
  if (shift === null || shift === 0) return null;
  return brk * 60 >= shift
    ? "Break is longer than the shift. Enter the break in hours (0.5 = 30 minutes)."
    : null;
}

export function periodKeyOf(start: string, end: string): string {
  return `${start}_${end}`;
}

export function toDayKey(d: string | Date): string {
  return format(new Date(d), "yyyy-MM-dd");
}

/** The periods one contract already has a timesheet for. The list holds other contracts' and workers' rows too. */
export function existingPeriodKeysFor(
  timesheets: { contractId: string; periodStart: string | Date; periodEnd: string | Date }[],
  contractId: string,
): Set<string> {
  return new Set(
    timesheets
      .filter((t) => t.contractId === contractId)
      .map((t) => periodKeyOf(toDayKey(t.periodStart), toDayKey(t.periodEnd))),
  );
}

/**
 * Suggested periods ending before this day are left out. Null (leave none out) once the contract's
 * last period is that old, or an ended contract would offer nothing at all.
 */
export function suggestedPeriodCutoff(today: Date, lastPeriodEnd: Date | undefined): Date | null {
  const weekAgo = addDays(today, -7);
  return lastPeriodEnd && lastPeriodEnd < weekAgo ? null : weekAgo;
}

/** "8.00" → "8", "0.50" → "0.5" (the daily select's values), "" / null → "". */
const numStr = (v: unknown): string => {
  if (v === null || v === undefined || v === "") return "";
  const n = Number(v);
  return Number.isFinite(n) ? String(n) : String(v);
};

/** "09:00:00" (Postgres time) → "09:00" for <input type="time">. */
const timeStr = (v: unknown): string => (typeof v === "string" && v.length >= 5 ? v.slice(0, 5) : "");

/** A saved timesheet_entries row as the entry table edits it. */
export function savedEntryToValue(entry: any, unit: TimesheetUnit): TimesheetEntryValue {
  return {
    date: toDayKey(entry.date),
    hoursWorked: numStr(entry.hoursWorked),
    daysWorked: numStr(entry.daysWorked) || "0",
    startTime: timeStr(entry.startTime),
    endTime: timeStr(entry.endTime),
    breakHours: numStr(entry.breakHours),
    description: entry.description ?? "",
    projectRateLineId: entry.projectRateLineId ?? "",
    // A saved annual entry exists only because the day was present (onSubmit filters to isPresent).
    isPresent: unit === "annual" ? true : false,
  };
}

/**
 * Every day of the period with the saved entries slotted in (several rows on
 * one day are kept) and a blank row elsewhere, in date order.
 */
export function entriesFromSaved(
  timesheet: { periodStart: string | Date; periodEnd: string | Date; entries?: any[] | null },
  unit: TimesheetUnit,
): TimesheetEntryValue[] {
  const start = toDayKey(timesheet.periodStart);
  const end = toDayKey(timesheet.periodEnd);
  const byDay = new Map<string, any[]>();
  for (const e of timesheet.entries ?? []) {
    const k = toDayKey(e.date);
    byDay.set(k, [...(byDay.get(k) ?? []), e]);
  }
  // Same-day rows in start-time order (the list query orders by date only).
  const byStart = (a: any, b: any) => String(a?.startTime ?? "").localeCompare(String(b?.startTime ?? ""));
  const out: TimesheetEntryValue[] = [];
  for (const d of generatePeriodDates(start, end).dates) {
    const list = byDay.get(format(d, "yyyy-MM-dd"));
    if (list && list.length > 0) for (const e of [...list].sort(byStart)) out.push(savedEntryToValue(e, unit));
    else out.push(blankEntry(d));
  }
  return out;
}
