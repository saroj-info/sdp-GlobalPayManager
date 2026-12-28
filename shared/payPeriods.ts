/**
 * Pay frequency: how often the worker is paid, and so how often invoices are raised.
 *
 * Pure rules shared by the contract form, the pay date previews and the invoicing on timesheet
 * approval. A timesheet belongs to the pay period its LAST day falls in. A contract without a pay
 * frequency has no pay periods and keeps one set of invoices per timesheet (docs/design/pay-frequency.md).
 *
 * Days are "YYYY-MM-DD" strings and the arithmetic is in UTC, so no time zone can move a week end.
 */

export const PAY_FREQUENCIES = ["weekly", "fortnightly", "semi_monthly", "monthly"] as const;
export type PayFrequency = (typeof PAY_FREQUENCIES)[number];

export const PAY_FREQUENCY_LABELS: Record<PayFrequency, string> = {
  weekly: "Weekly",
  fortnightly: "Fortnightly",
  semi_monthly: "Semi-monthly",
  monthly: "Monthly",
};

/** Never more frequent than the timesheets. A half-month does not line up with fortnights. */
const ALLOWED: Record<PayFrequency, readonly PayFrequency[]> = {
  weekly: PAY_FREQUENCIES,
  fortnightly: ["fortnightly", "monthly"],
  semi_monthly: ["semi_monthly", "monthly"],
  monthly: ["monthly"],
};

export function isPayFrequency(value: unknown): value is PayFrequency {
  return typeof value === "string" && (PAY_FREQUENCIES as readonly string[]).includes(value);
}

export function payFrequencyLabel(value: unknown): string {
  return isPayFrequency(value) ? PAY_FREQUENCY_LABELS[value] : "";
}

export function allowedPayFrequencies(timesheetFrequency: unknown): readonly PayFrequency[] {
  return isPayFrequency(timesheetFrequency) ? ALLOWED[timesheetFrequency] : PAY_FREQUENCIES;
}

/** The reason a pay frequency cannot be saved, or null. Empty is always fine (an older contract). */
export function checkPayFrequency(contract: {
  payFrequency?: string | null;
  timesheetFrequency?: string | null;
  requiresTimesheet?: boolean | null;
}): string | null {
  if (!contract.payFrequency || !contract.requiresTimesheet) return null;
  const allowed = allowedPayFrequencies(contract.timesheetFrequency);
  if ((allowed as readonly string[]).includes(contract.payFrequency)) return null;
  const options = allowed.map((f) => PAY_FREQUENCY_LABELS[f].toLowerCase()).join(" or ");
  return `Pay frequency cannot be used with ${payFrequencyLabel(contract.timesheetFrequency).toLowerCase() || "these"} timesheets. Choose ${options}.`;
}

/** The pay frequency after the timesheet frequency changed in a form ("" = not set, stays not set). */
export function adjustPayFrequency(args: { pay: string; previousTimesheet: string; nextTimesheet: string }): string {
  const { pay, previousTimesheet, nextTimesheet } = args;
  if (!pay) return pay;
  const stillAllowed = (allowedPayFrequencies(nextTimesheet) as readonly string[]).includes(pay);
  return pay === previousTimesheet || !stillAllowed ? nextTimesheet : pay;
}

// ─── Days ───────────────────────────────────────────────────────────────────

type DayInput = string | Date;
const DAY_MS = 86_400_000;

/** "YYYY-MM-DD" of a plain date, an ISO string or a stored timestamp (UTC midnight). */
export function toDay(value: DayInput | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
}

const toUtc = (day: string) => Date.parse(`${day}T00:00:00Z`);
const addDays = (day: string, n: number) => new Date(toUtc(day) + n * DAY_MS).toISOString().slice(0, 10);
const weekday = (day: string) => new Date(toUtc(day)).getUTCDay();
const dayOf = (year: number, month: number, date: number) =>
  new Date(Date.UTC(year, month, date)).toISOString().slice(0, 10);

/** "1 Jan 2027 – 31 Jan 2027" */
export function formatDayRange(start: string, end: string): string {
  const fmt = (day: string) =>
    new Date(toUtc(day)).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return `${fmt(start)} – ${fmt(end)}`;
}

/** First weekday (0 = Sunday) of a "monday_sunday" style week cycle; Monday when unknown. */
export function weekStartFromMethod(method: string | null | undefined): number {
  const map: Record<string, number> = {
    monday_sunday: 1,
    tuesday_monday: 2,
    wednesday_tuesday: 3,
    thursday_wednesday: 4,
    friday_thursday: 5,
    saturday_friday: 6,
    sunday_saturday: 0,
  };
  return method && map[method] !== undefined ? map[method] : 1;
}

// ─── Periods ────────────────────────────────────────────────────────────────

/** The contract columns the periods are built from. */
export interface PayPeriodContract {
  payFrequency?: string | null;
  timesheetFrequency?: string | null;
  timesheetCalculationMethod?: string | null;
  firstTimesheetStartDate?: DayInput | null;
  startDate: DayInput;
  endDate?: DayInput | null;
}

export interface PayPeriod {
  /** Stable id: the frequency and the full period's last day, unaffected by the contract's own dates. */
  key: string;
  /** First and last day, cut to the contract's start and end. */
  start: string;
  end: string;
}

/** The period of the given frequency that contains `day`. */
function periodContaining(frequency: PayFrequency, contract: PayPeriodContract, day: string): PayPeriod {
  const contractStart = toDay(contract.firstTimesheetStartDate) ?? toDay(contract.startDate) ?? day;
  const contractEnd = toDay(contract.endDate);
  const method = contract.timesheetCalculationMethod;
  const weekStart = contract.timesheetFrequency === "weekly" ? weekStartFromMethod(method) : 1;
  const weekEndOf = (d: string) => addDays(d, (weekStart + 6 - weekday(d) + 7) % 7);

  let start: string;
  let end: string;

  switch (frequency) {
    case "weekly": {
      end = weekEndOf(day);
      start = addDays(end, -6);
      break;
    }
    case "fortnightly": {
      // The first fortnight ends on `first`; every later one is 14 days. For fortnightly
      // timesheets this repeats generatePeriodSchedule (the tests compare the two).
      const first = contract.timesheetFrequency === "fortnightly"
        ? addDays(contractStart, 7 - weekday(contractStart) + (method === "week_1" ? 0 : 7))
        : addDays(weekEndOf(contractStart), 7);
      const after = Math.ceil((toUtc(day) - toUtc(first)) / DAY_MS / 14);
      end = addDays(first, 14 * Math.max(0, after));
      start = end === first ? contractStart : addDays(end, -13);
      break;
    }
    case "semi_monthly": {
      const [y, m, d] = day.split("-").map(Number);
      start = dayOf(y, m - 1, d <= 15 ? 1 : 16);
      end = d <= 15 ? dayOf(y, m - 1, 15) : dayOf(y, m, 0);
      break;
    }
    case "monthly": {
      const [y, m, d] = day.split("-").map(Number);
      const from = contract.timesheetFrequency === "monthly" ? parseInt(method || "1", 10) || 1 : 1;
      const month = d >= from ? m - 1 : m - 2;
      start = dayOf(y, month, from);
      end = dayOf(y, month + 1, from - 1);
      break;
    }
  }

  const key = `${frequency}:${end}`;
  if (start < contractStart && contractStart <= day) start = contractStart;
  if (contractEnd && contractEnd < end && contractEnd >= day) end = contractEnd;
  return { key, start, end };
}

/** The pay period of a timesheet that ends on `timesheetEnd`; null when the contract has no pay frequency. */
export function payPeriodFor(contract: PayPeriodContract, timesheetEnd: DayInput): PayPeriod | null {
  const day = toDay(timesheetEnd);
  if (!day || !isPayFrequency(contract.payFrequency)) return null;
  return periodContaining(contract.payFrequency, contract, day);
}

/**
 * The periods of a fixed client price a timesheet pays for, by the price's own Billing Frequency:
 * the one its last day falls in or, when the price is more frequent than the timesheets, each one
 * that ended during it. "Per project" is one period for the whole contract.
 */
export function fixedPricePeriodsFor(
  contract: PayPeriodContract & { fixedBillingFrequency?: string | null },
  timesheetStart: DayInput,
  timesheetEnd: DayInput,
): PayPeriod[] {
  const from = toDay(timesheetStart);
  const to = toDay(timesheetEnd);
  if (!from || !to) return [];

  if (contract.fixedBillingFrequency === "per_project") {
    return [{ key: "per_project", start: toDay(contract.startDate) ?? from, end: toDay(contract.endDate) ?? to }];
  }
  const frequency = isPayFrequency(contract.fixedBillingFrequency) ? contract.fixedBillingFrequency : "monthly";
  const rank = (f: PayFrequency) => PAY_FREQUENCIES.indexOf(f);
  if (!isPayFrequency(contract.timesheetFrequency) || rank(frequency) >= rank(contract.timesheetFrequency)) {
    return [periodContaining(frequency, contract, to)];
  }

  const periods: PayPeriod[] = [];
  let period = periodContaining(frequency, contract, from);
  while (period.end <= to) {
    periods.push(period);
    period = periodContaining(frequency, contract, addDays(period.end, 1));
  }
  return periods;
}
