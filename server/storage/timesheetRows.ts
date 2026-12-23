import type { InsertTimesheetEntry } from "@shared/schema";

/** Body of PATCH /api/timesheets/:id after validation (modules/timesheets + routes.ts). */
export interface UpdateTimesheetInput {
  periodStart?: string | Date;
  periodEnd?: string | Date;
  notes?: string | null;
  entries?: any[];
}

/** One timesheet_entries row from an API entry (strings, numbers, '' or null in any field). */
export function toTimesheetEntryRow(entry: any, timesheetId: string): InsertTimesheetEntry {
  const dec = (v: unknown) => (v === undefined || v === null || v === '' ? null : String(v));
  return {
    timesheetId,
    date: new Date(entry.date),
    hoursWorked: dec(entry.hoursWorked),
    daysWorked: dec(entry.daysWorked),
    breakHours: dec(entry.breakHours),
    startTime: entry.startTime || null,
    endTime: entry.endTime || null,
    description: entry.description || null,
    projectRateLineId: entry.projectRateLineId || null,
  };
}

/** `timesheets.totalHours` from the entries: the sum of the numeric hoursWorked values. */
export function sumEntryHours(entries: any[]): string {
  const total = (entries ?? []).reduce((sum: number, entry: any) => {
    const h = parseFloat(entry?.hoursWorked);
    return sum + (Number.isNaN(h) ? 0 : h);
  }, 0);
  return total > 0 ? total.toString() : '0';
}
