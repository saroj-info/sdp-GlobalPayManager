import { formatDayRange } from "@shared/payPeriods";
import { groupScheduleByPayPeriod, type PeriodScheduleEntry } from "@shared/timesheetPeriodCalculator";
import { cn } from "@/lib/utils";

const formatDay = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

interface PeriodScheduleTableProps {
  /** Rows from `generatePeriodSchedule`. */
  schedule: PeriodScheduleEntry[];
  /** `default` for a dialog, `compact` inside a details panel. */
  size?: "default" | "compact";
  payDateClassName?: string;
}

/**
 * Timesheet periods with their pay dates: the contract wizard's preview, contract details and the
 * signing page. With a pay frequency it adds the Pay Period column, and timesheets that are paid
 * together share one Pay Period and one Pay Date cell.
 */
export function PeriodScheduleTable({ schedule, size = "default", payDateClassName = "text-emerald-700" }: PeriodScheduleTableProps) {
  const rows = groupScheduleByPayPeriod(schedule);
  const hasPayPeriods = rows.some((row) => row.payPeriod);
  const hasMergedRows = rows.some((row) => row.payPeriodRowSpan > 1);
  const compact = size === "compact";
  const cell = compact ? "px-4 py-2" : "p-3";
  const head = cn(cell, "text-left whitespace-nowrap", compact ? "font-medium" : "font-semibold");
  const day = cn(cell, "whitespace-nowrap");

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm" data-testid="table-period-schedule">
        <thead className={compact ? "bg-secondary-50 text-xs text-secondary-600" : "bg-secondary-100"}>
          <tr>
            <th className={head}>{compact ? "#" : "Period #"}</th>
            <th className={head}>Period Start</th>
            <th className={head}>Period End</th>
            {hasPayPeriods && <th className={head}>Pay Period</th>}
            <th className={head}>Pay Date</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            // The first row of a pay period draws the line that separates it from the one before.
            const startsGroup = hasMergedRows && row.payPeriodRowSpan > 0 && index > 0;
            const merged = cn(cell, hasPayPeriods && "align-middle border-l border-gray-200");
            return (
              <tr key={row.number} className={cn("border-t", startsGroup && "border-t-2 border-gray-300")}>
                <td className={cell}>{row.number}</td>
                <td className={day}>{formatDay(row.start)}</td>
                <td className={day}>{formatDay(row.end)}</td>
                {row.payPeriodRowSpan > 0 && (
                  <>
                    {hasPayPeriods && (
                      <td rowSpan={row.payPeriodRowSpan} className={merged} data-testid={`cell-pay-period-${row.number}`}>
                        {row.payPeriod ? formatDayRange(row.payPeriod.start, row.payPeriod.end) : "—"}
                      </td>
                    )}
                    <td
                      rowSpan={row.payPeriodRowSpan}
                      className={cn(merged, "font-semibold whitespace-nowrap", payDateClassName)}
                      data-testid={`cell-pay-date-${row.number}`}
                    >
                      {formatDay(row.payDate)}
                    </td>
                  </>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
