import { format } from "date-fns";
import { CalendarDays } from "lucide-react";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { periodKeyOf } from "@/features/timesheets/lib/timesheetDraft";
import type { TimesheetsPageState } from "@/features/timesheets/hooks/useTimesheetsPage";

const SUGGESTED_PERIOD_BUTTONS = 3;

/** Suggested periods: a few are buttons, a long list is a dropdown. */
export function SuggestedPeriods({ page }: { page: TimesheetsPageState }) {
  const { isEditing, suggestedPeriods, periodStart, periodEnd, usePeriod, formatPeriod } = page;

  if (isEditing || suggestedPeriods.length === 0) return null;
  const selectedKey = periodStart && periodEnd ? periodKeyOf(periodStart, periodEnd) : '';
  const selected = suggestedPeriods.find((p) => p.key === selectedKey);
  const payLabel = (p: { paymentDate: Date | null }) => (p.paymentDate ? `Pay ${format(p.paymentDate, 'd MMM yyyy')}` : null);
  return (
    <div className="space-y-2 mb-4" data-testid="section-suggested-periods">
      <p className="text-xs font-semibold text-secondary-600 uppercase tracking-wide">
        Suggested Periods <span className="font-normal normal-case">({suggestedPeriods.length})</span>
      </p>
      {suggestedPeriods.length <= SUGGESTED_PERIOD_BUTTONS ? (
        <div className="flex flex-wrap gap-2">
          {suggestedPeriods.map((period) => (
            <button
              key={period.key}
              type="button"
              onClick={() => usePeriod(period)}
              className={`rounded-lg border px-3 py-2 text-left transition-colors hover:border-primary/60 ${period.key === selectedKey ? 'border-primary bg-primary/5' : 'border-border bg-white'}`}
              data-testid={`button-suggested-period-${period.key}`}
            >
              <span className="flex items-center gap-1.5 text-sm font-medium text-secondary-900">
                <CalendarDays className="h-3.5 w-3.5 text-primary" />{formatPeriod(period)}
              </span>
              {payLabel(period) && <span className="block text-xs text-green-700 mt-0.5">{payLabel(period)}</span>}
            </button>
          ))}
        </div>
      ) : (
        <Select
          value={selected ? selected.key : ''}
          onValueChange={(key) => {
            const period = suggestedPeriods.find((p) => p.key === key);
            if (period) usePeriod(period);
          }}
        >
          <SelectTrigger className="h-9 w-full sm:w-[340px]" data-testid="select-suggested-period">
            <SelectValue placeholder="Choose a period...">{selected ? formatPeriod(selected) : undefined}</SelectValue>
          </SelectTrigger>
          <SelectContent className="max-h-72">
            {suggestedPeriods.map((period) => (
              <SelectItem key={period.key} value={period.key} className="py-1.5 focus:bg-gray-100 focus:text-gray-900">
                <span className="flex flex-col">
                  <span className="font-medium">{formatPeriod(period)}</span>
                  {payLabel(period) && <span className="text-xs text-green-700">{payLabel(period)}</span>}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <p className="text-xs text-secondary-600">
        Picking a period fills in the days below. Periods that already have a timesheet (drafts included) are not listed.
      </p>
    </div>
  );
}
