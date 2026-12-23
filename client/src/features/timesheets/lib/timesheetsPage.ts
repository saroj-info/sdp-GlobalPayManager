/** Form schema, day rows, labels and colours of the timesheets page. */
import { format, addDays } from "date-fns";
import { z } from "zod";
import { getTrackingUnit } from "@/../../shared/contractHelpers";
import { apiRequest } from "@/lib/queryClient";

// Contract dropdown options: a light highlight, so the grey second line stays readable
// (the default highlight is solid blue). Plain greys, because only some brand shades render.
export const CONTRACT_OPTION_CLASS = "py-2 focus:bg-gray-100 focus:text-gray-900";

/** The one line the closed contract dropdown shows: the contract's name, else its role. */
export function contractOptionLabel(c: any): string {
  if (!c) return 'Choose a contract...';
  return c.contractName || c.customRoleTitle || c.roleTitle?.name || c.roleTitle?.title || c.employmentType || 'Contract';
}

// Returns a unit-aware summary string for a timesheet ("8h" or "5d") based on
// the underlying contract's tracking unit. Daily/annual contracts may have
// entries that store `hoursWorked` (worker logged hours) without `daysWorked`
// being populated — so for those we fall back to counting entries that show
// any activity (hours > 0, days > 0, or isPresent) as one day each.
export function formatTimesheetTotal(timesheet: any): string {
  const unit = getTrackingUnit(timesheet?.contract);
  const entries = timesheet?.entries || [];
  const summedHours = entries.reduce(
    (a: number, e: any) => a + (parseFloat(e.hoursWorked || '0') || 0),
    0,
  );
  const summedDays = entries.reduce(
    (a: number, e: any) => a + (parseFloat(e.daysWorked || '0') || 0),
    0,
  );
  const presentDays = entries.filter((e: any) =>
    (parseFloat(e.hoursWorked || '0') || 0) > 0 ||
    (parseFloat(e.daysWorked || '0') || 0) > 0 ||
    e.isPresent,
  ).length;
  const totalHours = parseFloat(timesheet?.totalHours || '0') || summedHours;
  const totalDays = parseFloat(timesheet?.totalDays || '0') || summedDays || presentDays;
  if (unit === 'daily' || unit === 'annual') {
    return `${totalDays > 0 ? totalDays.toFixed(0) : '0'}d`;
  }
  return `${totalHours > 0 ? totalHours.toFixed(1) : '0'}h`;
}

// ─── Schema ────────────────────────────────────────────────────────────────

export const timesheetSchema = z.object({
  periodStart: z.string().min(1, "Start date is required"),
  periodEnd: z.string().min(1, "End date is required"),
  notes: z.string().optional(),
  entries: z.array(z.any()).min(1, "At least one entry is required"),
});

export type TimesheetFormData = z.infer<typeof timesheetSchema>;

// ─── Helpers ────────────────────────────────────────────────────────────────

// generatePeriodDates / blankEntry live in lib/timesheetDraft.ts (shared with edit mode).

export async function fetchTimesheetExpenses(timesheetId: string): Promise<any[]> {
  const res = await apiRequest('GET', `/api/timesheets/${timesheetId}/expenses`);
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

// One row per day of a saved timesheet's period, Saturday and Sunday included, so the
// approver sees the whole week and not only the days with time logged. Days without an
// entry are rendered (never stored); a period over the 31-day cap falls back to entries.
export type TimesheetDayRow = {
  key: string;
  dayShort: string;
  dayNum: string;
  isWeekend: boolean;
  entry: any | null;
  valueLabel: string;
};

export function buildDayRows(timesheet: any): TimesheetDayRow[] {
  const entries: any[] = Array.isArray(timesheet?.entries) ? timesheet.entries : [];
  const unit = getTrackingUnit(timesheet?.contract);
  const valueLabelFor = (entry: any): string => {
    const hours = parseFloat(entry.hoursWorked || '0') || 0;
    const days = parseFloat(entry.daysWorked || '0') || 0;
    if (hours > 0) return `${hours.toFixed(2)}h`;
    if (days > 0) return `${days.toFixed(2)}d`;
    // `isPresent` is not a stored column, so a saved annual entry with no numbers is a present day.
    return entry.isPresent || unit === 'annual' ? 'Present' : '—';
  };
  const rowFor = (date: Date, entry: any | null): TimesheetDayRow => ({
    key: format(date, 'yyyy-MM-dd'),
    dayShort: date.toLocaleDateString('en-AU', { weekday: 'short' }),
    dayNum: date.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }),
    isWeekend: date.getDay() === 0 || date.getDay() === 6,
    entry,
    valueLabel: entry ? valueLabelFor(entry) : '—',
  });
  const entriesOnly = () => entries.map((e) => rowFor(new Date(e.date), e));

  const start = timesheet?.periodStart ? new Date(timesheet.periodStart) : null;
  const end = timesheet?.periodEnd ? new Date(timesheet.periodEnd) : null;
  if (!start || !end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return entriesOnly();

  const byDay = new Map<string, any[]>();
  for (const e of entries) {
    const k = format(new Date(e.date), 'yyyy-MM-dd');
    byDay.set(k, [...(byDay.get(k) ?? []), e]);
  }
  const rows: TimesheetDayRow[] = [];
  let cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const last = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  let count = 0;
  while (cursor <= last && count < 31) {
    const list = byDay.get(format(cursor, 'yyyy-MM-dd'));
    if (!list || list.length === 0) rows.push(rowFor(cursor, null));
    else for (const e of list) rows.push(rowFor(cursor, e));
    cursor = addDays(cursor, 1);
    count++;
  }
  if (cursor <= last) return entriesOnly(); // longer than the cap
  return rows;
}

export const STATUS_COLORS: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700 border-gray-200',
  submitted: 'bg-blue-100 text-blue-700 border-blue-200',
  approved: 'bg-green-100 text-green-700 border-green-200',
  rejected: 'bg-red-100 text-red-700 border-red-200',
};

export const STATUS_LEFT: Record<string, string> = {
  draft: 'border-l-gray-400',
  submitted: 'border-l-blue-500',
  approved: 'border-l-green-500',
  rejected: 'border-l-red-500',
};

export interface ExpenseLine {
  /** Set for an expense already saved on the timesheet (edit mode). */
  id?: string;
  date: string;
  category: string;
  description: string;
  amount: string;
  currency: string;
  notes: string;
}

export const EXPENSE_CATEGORIES = [
  { value: 'travel', label: 'Travel' },
  { value: 'meals', label: 'Meals' },
  { value: 'accommodation', label: 'Accommodation' },
  { value: 'equipment', label: 'Equipment' },
  { value: 'communication', label: 'Communication' },
  { value: 'other', label: 'Other' },
];
