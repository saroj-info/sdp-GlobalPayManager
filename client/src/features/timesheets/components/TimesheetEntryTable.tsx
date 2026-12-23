import type { CSSProperties, ReactNode } from "react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, Clock, CheckCircle, Copy } from "lucide-react";
import { cn } from "@/lib/utils";
import { breakProblem, calcHours } from "@/features/timesheets/lib/timesheetDraft";

export interface TimesheetEntryValue {
  date: string;
  hoursWorked?: string;
  daysWorked?: string;
  startTime?: string;
  endTime?: string;
  breakHours?: string;
  description?: string;
  projectRateLineId?: string;
  isPresent?: boolean;
}

interface RateLine {
  id: string;
  projectName?: string;
  description?: string;
  rate: string;
  currency?: string;
}

interface TimesheetEntryTableProps {
  rateType: "hourly" | "daily" | "annual";
  rateStructure?: "single" | "multiple";
  rateLines?: RateLine[];
  periodDates: Date[];
  entries: TimesheetEntryValue[];
  onChange: (entries: TimesheetEntryValue[]) => void;
  currency?: string;
  // Original contract attributes (the `rateType` prop above is the *tracking unit*, not the contract's
  // raw rateType). These let the Mon→Fri copy button decide whether to render for an annual
  // salary worker placed at an hourly-billed host client.
  contractRateType?: string | null;
  isForClient?: boolean | null;
  customerBillingRateType?: string | null;
}

function blankEntry(date: string): TimesheetEntryValue {
  return { date, hoursWorked: "", startTime: "", endTime: "", breakHours: "", description: "", projectRateLineId: "" };
}

function blankDailyEntry(date: string): TimesheetEntryValue {
  return { date, daysWorked: "0", description: "", projectRateLineId: "" };
}

// One line per entry. Every row and the header share these column widths, so the fields line up.
const DAY_COL = "104px";
const ACTIONS_COL = "84px";
const RATE_COL = "minmax(130px, 0.8fr)";
const NOTES_COL = "minmax(140px, 1.4fr)";

function gridColumns(rateType: "hourly" | "daily" | "annual", isMultiple: boolean): string {
  const rate = isMultiple ? [RATE_COL] : [];
  if (rateType === "hourly") return [DAY_COL, "112px", "112px", "72px", "60px", ...rate, NOTES_COL, ACTIONS_COL].join(" ");
  if (rateType === "daily") return [DAY_COL, "150px", ...rate, NOTES_COL, ACTIONS_COL].join(" ");
  return [DAY_COL, "150px", NOTES_COL].join(" ");
}

const ROW = "grid items-center gap-2 px-3 py-1.5";
const HEAD_CELL = "text-[11px] font-semibold uppercase tracking-wide text-secondary-600";
const FIELD = "h-8 px-2 text-sm";

export function TimesheetEntryTable({
  rateType,
  rateStructure = "single",
  rateLines = [],
  periodDates,
  entries,
  onChange,
  currency = "AUD",
  contractRateType,
  isForClient,
  customerBillingRateType,
}: TimesheetEntryTableProps) {
  const isMultiple = rateStructure === "multiple" && rateLines.length > 0;
  const columns: CSSProperties = { gridTemplateColumns: gridColumns(rateType, isMultiple) };

  const entriesForDate = (dateStr: string) =>
    entries.filter((e) => e.date === dateStr);

  const addEntry = (dateStr: string) => {
    const newEntry =
      rateType === "hourly" ? blankEntry(dateStr) : blankDailyEntry(dateStr);
    // Keep a day's entries together so the rows stay in date order.
    let last = -1;
    entries.forEach((e, i) => { if (e.date === dateStr) last = i; });
    if (last === -1) onChange([...entries, newEntry]);
    else onChange([...entries.slice(0, last + 1), newEntry, ...entries.slice(last + 1)]);
  };

  const removeEntry = (dateStr: string, idx: number) => {
    const globalIdx = entries.findIndex(
      (e, i) => e.date === dateStr && entries.slice(0, i).filter((x) => x.date === dateStr).length === idx
    );
    onChange(entries.filter((_, i) => i !== globalIdx));
  };

  const updateEntry = (dateStr: string, idx: number, patch: Partial<TimesheetEntryValue>) => {
    const newEntries = [...entries];
    let count = -1;
    for (let i = 0; i < newEntries.length; i++) {
      if (newEntries[i].date === dateStr) {
        count++;
        if (count === idx) {
          const updated = { ...newEntries[i], ...patch };
          if (rateType === "hourly" && ("startTime" in patch || "endTime" in patch || "breakHours" in patch)) {
            const h = calcHours(updated.startTime ?? "", updated.endTime ?? "", updated.breakHours ?? "");
            updated.hoursWorked = h > 0 ? String(h) : "";
          }
          newEntries[i] = updated;
          break;
        }
      }
    }
    onChange(newEntries);
  };

  const dayTotal = (dateStr: string): number => {
    const es = entriesForDate(dateStr);
    if (rateType === "hourly") {
      return es.reduce((s, e) => s + (parseFloat(e.hoursWorked || "0") || 0), 0);
    }
    return es.reduce((s, e) => s + (parseFloat(e.daysWorked || "0") || 0), 0);
  };

  const periodTotal = (): number => {
    if (rateType === "hourly") {
      return entries.reduce((s, e) => s + (parseFloat(e.hoursWorked || "0") || 0), 0);
    }
    return entries.reduce((s, e) => s + (parseFloat(e.daysWorked || "0") || 0), 0);
  };

  if (periodDates.length === 0) {
    return (
      <div className="text-center py-10 text-muted-foreground border rounded-lg border-dashed">
        <Clock className="w-10 h-10 mx-auto mb-2 opacity-40" />
        <p className="text-sm">Select a period above to start entering time</p>
      </div>
    );
  }

  // Set of yyyy-MM-dd strings for every date currently in the visible period. Used by the
  // "Copy to Tue–Fri" button so it only writes entries for dates that actually render,
  // otherwise hidden rows for out-of-period weekdays inflate the period total.
  const periodDateStrs = new Set(periodDates.map((d) => format(d, "yyyy-MM-dd")));

  const rateSelect = (entry: TimesheetEntryValue, dateStr: string, idx: number, unit: string) => (
    <Select value={entry.projectRateLineId || ""} onValueChange={(v) => updateEntry(dateStr, idx, { projectRateLineId: v })}>
      <SelectTrigger className="h-8 px-2 text-xs">
        <SelectValue placeholder="Select rate..." />
      </SelectTrigger>
      <SelectContent>
        {rateLines.map((rl) => (
          <SelectItem key={rl.id} value={rl.id}>
            {rl.projectName || rl.description || "Rate"} ({rl.currency || ""} {rl.rate}/{unit})
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const notesInput = (value: string | undefined, onNotes: (v: string) => void) => (
    <Input
      placeholder="Notes..."
      value={value || ""}
      onChange={(e) => onNotes(e.target.value)}
      className={FIELD}
      aria-label="Notes"
    />
  );

  const iconButton = (opts: { label: string; onClick: () => void; icon: ReactNode; className?: string; testId?: string }) => (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={cn("h-7 w-7 p-0", opts.className)}
      title={opts.label}
      aria-label={opts.label}
      onClick={opts.onClick}
      data-testid={opts.testId}
    >
      {opts.icon}
    </Button>
  );

  const headers =
    rateType === "hourly"
      ? ["Day", "Start", "End", "Break (h)", "Hours", ...(isMultiple ? ["Rate"] : []), "Notes", ""]
      : rateType === "daily"
      ? ["Day", "Worked", ...(isMultiple ? ["Rate"] : []), "Notes", ""]
      : ["Day", "Attendance", "Notes"];

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg border border-border">
        <div className="min-w-[640px]" data-testid="table-time-entries">
          <div className={cn(ROW, "bg-secondary-50")} style={columns}>
            {headers.map((h, i) => (
              <span key={i} className={HEAD_CELL} title={h === "Break (h)" ? "Break in hours: 0.5 = 30 minutes" : undefined}>
                {h}
              </span>
            ))}
          </div>

          {periodDates.map((date) => {
            const dateStr = format(date, "yyyy-MM-dd");
            const dayEntries = entriesForDate(dateStr);
            const total = dayTotal(dateStr);
            const hasData = rateType === "annual"
              ? dayEntries.some((e) => e.isPresent)
              : total > 0;
            // Weekends are ordinary days here: same colours and controls as Mon–Fri, only a tag.
            const isWeekend = date.getDay() === 0 || date.getDay() === 6;
            // The days of Tue–Fri after this date that are in the period: what "copy" writes.
            const inPeriodTueFri: string[] = [];
            for (let offset = 1; offset <= 4; offset++) {
              const t = new Date(date);
              t.setDate(date.getDate() + offset);
              const ts = format(t, "yyyy-MM-dd");
              if (periodDateStrs.has(ts)) inPeriodTueFri.push(ts);
            }
            const src = dayEntries[0];
            const canCopyDown =
              rateType === "hourly" && date.getDay() === 1 && inPeriodTueFri.length > 0 &&
              !!src && parseFloat(src.hoursWorked || "0") > 0;
            const copyDown = () => {
              const kept = entries.filter((e) => !inPeriodTueFri.includes(e.date));
              const copies = inPeriodTueFri.map((tStr) => ({ ...src, date: tStr }));
              // Back into date order, the other days untouched.
              const next = [...kept, ...copies].sort((a, b) => a.date.localeCompare(b.date));
              onChange(next);
            };

            const dayCell = (idx: number) =>
              idx === 0 ? (
                <div className="leading-tight">
                  <div className="text-sm font-semibold text-foreground whitespace-nowrap">{format(date, "EEE d MMM")}</div>
                  {isWeekend && <div className="text-[10px] text-secondary-600">Weekend</div>}
                </div>
              ) : (
                <span />
              );

            const actions = (idx: number) => (
              <div className="flex items-center justify-end gap-0.5">
                {idx === 0 && canCopyDown && iconButton({
                  label: "Copy this day to the remaining weekdays (Tue–Fri)",
                  onClick: copyDown,
                  icon: <Copy className="h-3.5 w-3.5" />,
                  className: "text-primary hover:text-primary",
                  testId: "button-copy-down",
                })}
                {idx === 0 && iconButton({
                  label: "Add another entry for this day",
                  onClick: () => addEntry(dateStr),
                  icon: <Plus className="h-3.5 w-3.5" />,
                  className: "text-primary hover:text-primary",
                  testId: `button-add-entry-${dateStr}`,
                })}
                {dayEntries.length > 1 && iconButton({
                  label: "Remove this entry",
                  onClick: () => removeEntry(dateStr, idx),
                  icon: <Trash2 className="h-3.5 w-3.5" />,
                  className: "text-red-400 hover:text-red-600",
                })}
              </div>
            );

            return (
              <div
                key={dateStr}
                className={cn("border-t border-border", hasData && "bg-orange-50/60")}
                data-testid={`entry-day-${dateStr}`}
              >
                {rateType === "annual" ? (
                  <div className={ROW} style={columns}>
                    {dayCell(0)}
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={Boolean(dayEntries[0]?.isPresent)}
                        onCheckedChange={(checked) => {
                          if (dayEntries.length === 0) {
                            onChange([...entries, { date: dateStr, isPresent: checked }]);
                          } else {
                            updateEntry(dateStr, 0, { isPresent: checked });
                          }
                        }}
                      />
                      {dayEntries[0]?.isPresent ? (
                        <span className="flex items-center gap-1 text-sm text-green-600"><CheckCircle className="h-3.5 w-3.5" />Present</span>
                      ) : (
                        <span className="text-sm text-secondary-600">Not present</span>
                      )}
                    </div>
                    {notesInput(dayEntries[0]?.description, (v) => {
                      if (dayEntries.length === 0) {
                        onChange([...entries, { date: dateStr, isPresent: false, description: v }]);
                      } else {
                        updateEntry(dateStr, 0, { description: v });
                      }
                    })}
                  </div>
                ) : dayEntries.length === 0 ? (
                  <div className="flex items-center justify-between gap-2 px-3 py-1.5">
                    <div className="flex items-center gap-3">
                      {dayCell(0)}
                      <span className="text-xs text-secondary-600 italic">No entry for this day</span>
                    </div>
                    {actions(0)}
                  </div>
                ) : (
                  dayEntries.map((entry, idx) => {
                    const problem = rateType === "hourly" ? breakProblem(entry.startTime, entry.endTime, entry.breakHours) : null;
                    const hours = parseFloat(entry.hoursWorked || "0") || 0;
                    return (
                      <div key={idx}>
                        {rateType === "hourly" ? (
                          <div className={ROW} style={columns}>
                            {dayCell(idx)}
                            <Input
                              type="time"
                              value={entry.startTime || ""}
                              onChange={(e) => updateEntry(dateStr, idx, { startTime: e.target.value })}
                              className={FIELD}
                              aria-label="Start time"
                            />
                            <Input
                              type="time"
                              value={entry.endTime || ""}
                              onChange={(e) => updateEntry(dateStr, idx, { endTime: e.target.value })}
                              className={FIELD}
                              aria-label="End time"
                            />
                            <Input
                              type="number"
                              step="0.25"
                              min="0"
                              placeholder="0"
                              value={entry.breakHours || ""}
                              onChange={(e) => updateEntry(dateStr, idx, { breakHours: e.target.value })}
                              className={cn(FIELD, problem && "border-red-500 focus-visible:ring-red-500")}
                              aria-label="Break in hours"
                              aria-invalid={problem ? true : undefined}
                              title="Break in hours: 0.5 = 30 minutes"
                            />
                            <span
                              className={cn("text-sm tabular-nums", hours > 0 ? "font-semibold text-primary-700" : "text-secondary-600")}
                              data-testid={`entry-hours-${dateStr}-${idx}`}
                            >
                              {hours > 0 ? `${hours.toFixed(2)}h` : "—"}
                            </span>
                            {isMultiple && rateSelect(entry, dateStr, idx, "hr")}
                            {notesInput(entry.description, (v) => updateEntry(dateStr, idx, { description: v }))}
                            {actions(idx)}
                          </div>
                        ) : (
                          <div className={ROW} style={columns}>
                            {dayCell(idx)}
                            <Select value={entry.daysWorked || "0"} onValueChange={(v) => updateEntry(dateStr, idx, { daysWorked: v })}>
                              <SelectTrigger className="h-8 px-2 text-sm">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="0">No work</SelectItem>
                                <SelectItem value="0.5">Half day (0.5)</SelectItem>
                                <SelectItem value="1">Full day (1.0)</SelectItem>
                              </SelectContent>
                            </Select>
                            {isMultiple && rateSelect(entry, dateStr, idx, "d")}
                            {notesInput(entry.description, (v) => updateEntry(dateStr, idx, { description: v }))}
                            {actions(idx)}
                          </div>
                        )}
                        {problem && (
                          <p className="px-3 pb-1.5 text-xs text-red-600" role="alert" data-testid={`entry-break-problem-${dateStr}-${idx}`}>
                            {problem}
                          </p>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Period total */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-secondary-600">
          {rateType === "hourly" ? "Break is in hours: 0.5 = 30 minutes. Hours are worked out from start, end and break." : ""}
        </p>
        <div className="text-sm font-semibold text-foreground">
          Period Total:{" "}
          <span className="text-primary text-base" data-testid="text-period-total">
            {rateType === "hourly"
              ? `${periodTotal().toFixed(2)} hours`
              : rateType === "daily"
              ? `${periodTotal().toFixed(1)} days`
              : `${entries.filter((e) => e.isPresent).length} days present`}
          </span>
        </div>
      </div>
    </div>
  );
}
