import { useQuery } from "@tanstack/react-query";
import { Receipt } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { fetchTimesheetExpenses } from "@/features/timesheets/lib/timesheetsPage";

// ── Expenses viewer (shown in expanded card) ──────────────────────────────────

export function TimesheetExpensesView({ timesheetId }: { timesheetId: string }) {
  const { data: expenses = [], isLoading } = useQuery<any[]>({
    queryKey: ['/api/timesheets', timesheetId, 'expenses'],
    queryFn: () => fetchTimesheetExpenses(timesheetId),
  });

  if (isLoading || expenses.length === 0) return null;

  const total = expenses.reduce((s: number, e: any) => s + parseFloat(e.amount || '0'), 0);

  return (
    <div>
      <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2 flex items-center gap-1">
        <Receipt className="h-3.5 w-3.5 text-amber-600" />
        Expenses ({expenses.length})
      </h4>
      <div className="space-y-1">
        {expenses.map((e: any) => (
          <div key={e.id} className="flex justify-between items-center py-1 px-2 bg-amber-50 rounded text-xs">
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground w-20">
                {new Date(e.date).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}
              </span>
              <Badge variant="outline" className="text-[10px] h-4 px-1 capitalize">{e.category}</Badge>
              <span className="text-foreground">{e.description}</span>
            </div>
            <span className="font-medium text-amber-700">{e.currency} {parseFloat(e.amount).toFixed(2)}</span>
          </div>
        ))}
        <div className="flex justify-end pt-1 border-t border-amber-100 text-xs font-semibold text-amber-700">
          Total: {expenses[0]?.currency || 'AUD'} {total.toFixed(2)}
        </div>
      </div>
    </div>
  );
}
