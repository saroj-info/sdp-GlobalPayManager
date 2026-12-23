import { Scale, Edit, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusIcon } from "@/features/timesheets/components/timesheets-page/StatusIcon";
import { STATUS_LEFT, formatTimesheetTotal, STATUS_COLORS } from "@/features/timesheets/lib/timesheetsPage";
import { canDecideTimesheetInApp } from "@shared/timesheetApproval";
import type { TimesheetsPageState } from "@/features/timesheets/hooks/useTimesheetsPage";

export function TimesheetRow({ page, timesheet }: { page: TimesheetsPageState; timesheet: any }) {
  const {
    isWorker, isSDP, setReviewTimesheetId, canEditTimesheet, openEditTimesheet,
    canSubmitTimesheet, submitTimesheetMutation, user, approveTimesheetMutation,
    rejectTimesheetMutation, canDeleteTimesheet, setPendingDelete, deleteTimesheetMutation,
  } = page;

  const s = timesheet.status;
  const pStart = new Date(timesheet.periodStart).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
  const pEnd = new Date(timesheet.periodEnd).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <div id={`timesheet-${timesheet.id}`} className={`flex items-center gap-3 px-4 py-3 border-b hover:bg-muted/30 transition-colors ${STATUS_LEFT[s] ? `border-l-4 ${STATUS_LEFT[s]}` : ''}`}>
      <div className="flex-1 min-w-0">
        {!isWorker && <span className="text-sm font-medium">{timesheet.worker?.firstName} {timesheet.worker?.lastName} · </span>}
        <span className="text-sm text-muted-foreground">{pStart} – {pEnd}</span>
      </div>
      <div className="text-sm text-muted-foreground w-20 text-right">{formatTimesheetTotal(timesheet)}</div>
      {!isWorker && <div className="text-xs text-muted-foreground w-32 truncate">{timesheet.business?.name}</div>}
      <Badge className={`text-xs border ${STATUS_COLORS[s] || STATUS_COLORS.draft} flex items-center gap-1 w-24 justify-center`}>
        <StatusIcon status={s} />
        <span className="capitalize">{s}</span>
      </Badge>
      <div className="flex gap-1 items-center">
        {!isWorker && ((isSDP && timesheet.requiresInterpretation) || timesheet.interpretation) && (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs text-blue-700 hover:bg-blue-50"
            onClick={() => setReviewTimesheetId(timesheet.id)}
          >
            <Scale className="h-3 w-3 mr-1" />
            {timesheet.interpretation?.hasShortfall
              ? 'Shortfall'
              : timesheet.interpretation?.status === 'approved'
                ? 'Payroll Ready'
                : 'Interpret'}
          </Button>
        )}
        {canEditTimesheet(timesheet) && (
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => openEditTimesheet(timesheet)} data-testid={`button-edit-timesheet-${timesheet.id}`}>
            <Edit className="h-3 w-3 mr-1" />Edit
          </Button>
        )}
        {canSubmitTimesheet(timesheet) && (
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => submitTimesheetMutation.mutate(timesheet.id)} disabled={submitTimesheetMutation.isPending} data-testid={`button-submit-timesheet-${timesheet.id}`}>
            {s === 'rejected' ? 'Resubmit' : 'Submit'}
          </Button>
        )}
        {s === 'submitted' && canDecideTimesheetInApp(
          { userType: (user as any)?.userType, sdpRole: (user as any)?.sdpRole, provided: !!timesheet.isProvided },
          timesheet.timesheetApproverRole || null,
        ) && (
          <>
            <Button size="sm" variant="ghost" className="h-7 text-xs text-green-600" onClick={() => approveTimesheetMutation.mutate(timesheet.id)} disabled={approveTimesheetMutation.isPending}>Approve</Button>
            <Button size="sm" variant="ghost" className="h-7 text-xs text-red-600" onClick={() => rejectTimesheetMutation.mutate(timesheet.id)} disabled={rejectTimesheetMutation.isPending}>Reject</Button>
          </>
        )}
        {canDeleteTimesheet(timesheet) && (
          <Button size="sm" variant="ghost" className="h-7 text-xs text-red-500" onClick={() => setPendingDelete(timesheet)} disabled={deleteTimesheetMutation.isPending} data-testid={`button-delete-timesheet-${timesheet.id}`}>
            <Trash2 className="h-3 w-3" />
          </Button>
        )}
      </div>
    </div>
  );
}
