import {
  CalendarDays,
  Clock,
  Building2,
  ChevronUp,
  ChevronDown,
  XCircle,
  Info,
  FileText,
  Edit,
  CheckCircle,
  Scale,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { InterpretationStatusBadge } from "@/features/timesheets/components/PayInterpretationReviewDrawer";
import { StatusIcon } from "@/features/timesheets/components/timesheets-page/StatusIcon";
import {
  TimesheetExpensesView,
} from "@/features/timesheets/components/timesheets-page/TimesheetExpensesView";
import {
  formatTimesheetTotal,
  STATUS_LEFT,
  STATUS_COLORS,
  buildDayRows,
} from "@/features/timesheets/lib/timesheetsPage";
import { canSdpOverrideApproval, canDecideTimesheetInApp, approverLabel } from "@shared/timesheetApproval";
import type { TimesheetsPageState } from "@/features/timesheets/hooks/useTimesheetsPage";

export function TimesheetCard({ page, timesheet, provided = false }: { page: TimesheetsPageState; timesheet: any; provided?: boolean }) {
  const {
    expandedTimesheetIds, isSDP, user, isWorker, toggleTimesheetExpanded, canEditTimesheet,
    openEditTimesheet, canSubmitTimesheet, submitTimesheetMutation, approveTimesheetMutation,
    rejectTimesheetMutation, setReviewTimesheetId, canDeleteTimesheet, setPendingDelete,
    deleteTimesheetMutation,
  } = page;

  const expanded = expandedTimesheetIds.has(timesheet.id);
  const s = timesheet.status;
  const pStart = new Date(timesheet.periodStart).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
  const pEnd = new Date(timesheet.periodEnd).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });

  // Contract identification (added so users can see which contract a timesheet belongs to).
  // Falls back from contract name → custom role title → resolved role title from the
  // role_titles table → finally a literal "Contract" if nothing is set on the contract.
  const contractLabel: string =
    timesheet.contractName
    || timesheet.contractCustomRoleTitle
    || timesheet.contractRoleTitle
    || timesheet.contract?.contractName
    || timesheet.contract?.customRoleTitle
    || timesheet.contract?.roleTitle?.title
    || timesheet.contract?.roleTitle?.name
    || 'Contract';

  // Per-contract timesheet approver gating
  const approverRole: string | null = timesheet.timesheetApproverRole || null;
  // One rule for the card and the list row (shared/timesheetApproval.ts). An SDP super admin /
  // admin may decide in place of the host client or the employing business, who is then emailed.
  const sdpOverride = isSDP && !provided && canSdpOverrideApproval((user as any)?.sdpRole, approverRole);
  const canApproveByRole = canDecideTimesheetInApp(
    { userType: (user as any)?.userType, sdpRole: (user as any)?.sdpRole, provided },
    approverRole,
  );

  const initials = isWorker
    ? `T${(timesheet.entries?.length || 0)}`.slice(0, 2)
    : `${timesheet.worker?.firstName?.[0] || ''}${timesheet.worker?.lastName?.[0] || ''}`.toUpperCase() || 'W';
  // Unit-aware display ("8h" or "5d") — based on the contract's tracking
  // unit, not just whether `totalDays` happens to be non-zero. Important for
  // daily contracts where the worker logs `hoursWorked` per entry.
  const totalDisplay = formatTimesheetTotal(timesheet);

  return (
    <Card id={`timesheet-${timesheet.id}`} className={`flex flex-col h-full border-l-4 ${STATUS_LEFT[s] || 'border-l-gray-300'} ${provided ? 'bg-blue-50/30' : ''} hover:shadow-md transition-shadow`}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 flex-1 min-w-0">
            <div className={`h-10 w-10 rounded-lg flex items-center justify-center font-semibold text-sm flex-shrink-0 ${provided ? 'bg-blue-100 text-blue-700' : 'bg-primary-100 text-primary-700'}`}>
              {initials}
            </div>
            <div className="flex-1 min-w-0">
              <CardTitle className="text-base font-semibold truncate">
                {isWorker ? `${pStart} – ${pEnd}` : `${timesheet.worker?.firstName} ${timesheet.worker?.lastName}`}
              </CardTitle>
              <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1.5">
                {!isWorker && (
                  <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
                    <CalendarDays className="h-3 w-3" />{pStart} – {pEnd}
                  </span>
                )}
                <span className="text-xs font-medium text-secondary-700 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-secondary-100">
                  <Clock className="h-3 w-3" />{totalDisplay}
                </span>
                {!isWorker && timesheet.business?.name && (
                  <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
                    <Building2 className="h-3 w-3" />{timesheet.business.name}
                  </span>
                )}
                {provided && timesheet.providedByBusinessName && (
                  <span className="text-xs text-blue-600 inline-flex items-center gap-1">
                    <Building2 className="h-3 w-3" />via {timesheet.providedByBusinessName}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <Badge className={`text-xs border ${STATUS_COLORS[s] || STATUS_COLORS.draft} flex items-center gap-1`}>
              <StatusIcon status={s} />
              <span className="capitalize">{s}</span>
            </Badge>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0 rounded-full"
              onClick={() => toggleTimesheetExpanded(timesheet.id)}
            >
              {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </CardHeader>

      {expanded && (
        <CardContent className="pt-0 space-y-4 flex-1">
          {/* Entries by day — every day of the period, weekends included */}
          {(() => {
            const dayRows = buildDayRows(timesheet);
            const entryCount = timesheet.entries?.length || 0;
            if (dayRows.length === 0) return null;
            return (
              <div className="rounded-lg border bg-secondary-50/40" data-testid="timesheet-day-rows">
                <div className="flex items-center justify-between px-3 py-2 border-b bg-white rounded-t-lg">
                  <h4 className="text-xs font-semibold text-secondary-700 uppercase tracking-wide flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" />
                    Time Entries
                  </h4>
                  <span className="text-xs font-medium text-secondary-600">
                    {entryCount} {entryCount === 1 ? 'entry' : 'entries'} · <span className="text-primary-700 font-semibold">{totalDisplay}</span>
                  </span>
                </div>
                <div className="divide-y divide-secondary-200/60">
                  {dayRows.map((row, i) => (
                    <div
                      key={`${row.key}-${i}`}
                      className={`flex items-center gap-3 px-3 py-2 transition-colors ${row.entry ? 'hover:bg-white' : ''}`}
                      data-testid={`timesheet-day-${row.key}`}
                    >
                      <div className="flex flex-col items-center w-12 flex-shrink-0">
                        <span className={`text-[10px] font-semibold uppercase ${row.isWeekend ? 'text-amber-600' : 'text-secondary-500'}`}>{row.dayShort}</span>
                        <span className={`text-xs font-medium ${row.entry ? 'text-secondary-800' : 'text-secondary-500'}`}>{row.dayNum}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        {row.entry ? (
                          <>
                            {(row.entry.startTime || row.entry.endTime) && (
                              <div className="text-[11px] text-secondary-500 inline-flex items-center gap-1">
                                {row.entry.startTime} – {row.entry.endTime}
                                {row.entry.breakHours && parseFloat(row.entry.breakHours) > 0 && (
                                  <span className="text-amber-600">· {row.entry.breakHours}h break</span>
                                )}
                              </div>
                            )}
                            {row.entry.description && (
                              <div className="text-xs text-secondary-700 truncate">{row.entry.description}</div>
                            )}
                          </>
                        ) : (
                          <div className="text-xs text-secondary-400 italic">{row.isWeekend ? 'Weekend · no time logged' : 'No time logged'}</div>
                        )}
                      </div>
                      <span className={`text-sm font-semibold tabular-nums flex-shrink-0 ${row.entry ? 'text-primary-700' : 'text-secondary-400'}`}>
                        {row.valueLabel}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Expenses summary */}
          <TimesheetExpensesView timesheetId={timesheet.id} />

          {/* Notes */}
          {timesheet.notes && (
            <div className="rounded-lg border border-blue-100 bg-blue-50/60 p-3">
              <div className="text-[11px] font-semibold text-blue-700 uppercase tracking-wide mb-1">Notes</div>
              <div className="text-sm text-blue-900 whitespace-pre-wrap">{timesheet.notes}</div>
            </div>
          )}

          {/* Rejection reason */}
          {s === 'rejected' && timesheet.rejectionReason && (
            <div className="rounded-lg border border-red-200 bg-red-50/70 p-3">
              <div className="text-[11px] font-semibold text-red-700 uppercase tracking-wide mb-1 flex items-center gap-1">
                <XCircle className="h-3 w-3" />Rejection Reason
              </div>
              <div className="text-sm text-red-900">{timesheet.rejectionReason}</div>
            </div>
          )}

          {/* Decided from the email link (no sign-in) — say so, and by which address */}
          {timesheet.approvedVia === 'email_link' && (s === 'approved' || s === 'rejected') && (
            <div className="text-xs text-secondary-600 flex items-center gap-1.5" data-testid="timesheet-decision-source">
              <Info className="h-3 w-3 text-secondary-500" />
              {s === 'approved' ? 'Approved' : 'Rejected'} via the email link
              {timesheet.approvedByEmail ? ` by ${timesheet.approvedByEmail}` : ''}
              {s === 'approved' && timesheet.approvedAt
                ? ` on ${new Date(timesheet.approvedAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}`
                : ''}
            </div>
          )}

          {/* Contract & period summary */}
          <div className="rounded-lg border border-secondary-200 bg-white p-3">
            <div className="text-[11px] font-semibold text-secondary-600 uppercase tracking-wide mb-2">Contract & Period</div>
            <div className="flex flex-wrap gap-x-6 gap-y-1.5 text-xs">
              <div className="flex items-center gap-1.5">
                <FileText className="h-3 w-3 text-secondary-500" />
                <span className="text-secondary-600">Contract</span>
                <span className="font-medium text-secondary-900">{contractLabel}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CalendarDays className="h-3 w-3 text-secondary-500" />
                <span className="text-secondary-600">Period</span>
                <span className="font-medium text-secondary-900">{pStart} – {pEnd}</span>
              </div>
              {(timesheet.contractStartDate || timesheet.contractEndDate) && (
                <div className="flex items-center gap-1.5">
                  <CalendarDays className="h-3 w-3 text-secondary-500" />
                  <span className="text-secondary-600">Contract dates</span>
                  <span className="font-medium text-secondary-900">
                    {timesheet.contractStartDate
                      ? new Date(timesheet.contractStartDate).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })
                      : '—'}
                    {' – '}
                    {timesheet.contractEndDate
                      ? new Date(timesheet.contractEndDate).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })
                      : 'Ongoing'}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Approval status hint when current user can't approve */}
          {!isWorker && s === 'submitted' && !canApproveByRole && approverRole === 'host_client' && !provided && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-sm text-amber-900 flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-600" />
              Waiting for approval by host client
            </div>
          )}

          {/* Status timeline */}
          {(timesheet.submittedAt || timesheet.approvedAt) && (
            <div className="rounded-lg bg-secondary-50/60 border border-secondary-200 p-3">
              <div className="text-[11px] font-semibold text-secondary-600 uppercase tracking-wide mb-2">Activity</div>
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs">
                {timesheet.submittedAt && (
                  <div className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-amber-500" />
                    <span className="text-secondary-600">Submitted</span>
                    <span className="font-medium text-secondary-900">{new Date(timesheet.submittedAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                  </div>
                )}
                {timesheet.approvedAt && (
                  <div className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    <span className="text-secondary-600">{s === 'rejected' ? 'Rejected' : 'Approved'}</span>
                    <span className="font-medium text-secondary-900">{new Date(timesheet.approvedAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap gap-2 pt-1 border-t">
            {canEditTimesheet(timesheet, provided) && (
              <Button size="sm" variant="outline" onClick={() => openEditTimesheet(timesheet)} data-testid={`button-edit-timesheet-${timesheet.id}`}>
                <Edit className="h-4 w-4 mr-1" />Edit
              </Button>
            )}
            {canSubmitTimesheet(timesheet, provided) && (
              <Button size="sm" onClick={() => submitTimesheetMutation.mutate(timesheet.id)} disabled={submitTimesheetMutation.isPending} data-testid={`button-submit-timesheet-${timesheet.id}`}>
                {submitTimesheetMutation.isPending ? 'Submitting...' : (s === 'rejected' ? 'Resubmit for Approval' : 'Submit for Approval')}
              </Button>
            )}
            {!isWorker && s === 'submitted' && !provided && canApproveByRole && (
              <>
                <Button size="sm" onClick={() => approveTimesheetMutation.mutate(timesheet.id)} disabled={approveTimesheetMutation.isPending} className="bg-green-600 hover:bg-green-700">
                  <CheckCircle className="h-4 w-4 mr-1" />{approveTimesheetMutation.isPending ? 'Approving...' : 'Approve'}
                </Button>
                <Button size="sm" variant="outline" onClick={() => rejectTimesheetMutation.mutate(timesheet.id)} disabled={rejectTimesheetMutation.isPending} className="border-red-200 text-red-600 hover:bg-red-50">
                  <XCircle className="h-4 w-4 mr-1" />{rejectTimesheetMutation.isPending ? 'Rejecting...' : 'Reject'}
                </Button>
              </>
            )}
            {provided && s === 'submitted' && canApproveByRole && (
              <>
                <Button size="sm" className="bg-green-600 hover:bg-green-700"
                  onClick={() => approveTimesheetMutation.mutate(timesheet.id)}
                  disabled={approveTimesheetMutation.isPending}>
                  <CheckCircle className="h-4 w-4 mr-1" />{approveTimesheetMutation.isPending ? 'Approving...' : 'Approve'}
                </Button>
                <Button size="sm" variant="outline" className="border-red-200 text-red-600 hover:bg-red-50"
                  onClick={() => rejectTimesheetMutation.mutate(timesheet.id)}
                  disabled={rejectTimesheetMutation.isPending}>
                  <XCircle className="h-4 w-4 mr-1" />{rejectTimesheetMutation.isPending ? 'Rejecting...' : 'Reject'}
                </Button>
              </>
            )}
            {s === 'submitted' && sdpOverride && (
              <span className="basis-full text-xs text-secondary-600" data-testid={`text-sdp-override-${timesheet.id}`}>
                The {approverLabel(approverRole)} normally approves this timesheet. If you approve or reject it, they are emailed.
              </span>
            )}
            {!isWorker && s === 'submitted' && !canApproveByRole && approverRole && (
              <span className="text-xs text-muted-foreground self-center">
                Awaiting approval by {approverRole === 'sdp' ? 'SDP' : approverRole === 'business' ? 'Employing Business' : 'Host Client'}
              </span>
            )}
            {!isWorker && ((isSDP && timesheet.requiresInterpretation) || timesheet.interpretation) && (
              <div className="flex items-center gap-2">
                {timesheet.interpretation && (
                  <InterpretationStatusBadge
                    status={timesheet.interpretation.status}
                    hasShortfall={timesheet.interpretation.hasShortfall}
                    shortfallAmount={timesheet.interpretation.shortfallAmount}
                  />
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="border-blue-300 text-blue-700 hover:bg-blue-50"
                  onClick={() => setReviewTimesheetId(timesheet.id)}
                >
                  <Scale className="h-4 w-4 mr-1" />
                  {timesheet.interpretation ? 'Review Interpretation' : 'Interpret Pay'}
                </Button>
              </div>
            )}
            {canDeleteTimesheet(timesheet, provided) && (
              <Button size="sm" variant="destructive" onClick={() => setPendingDelete(timesheet)} disabled={deleteTimesheetMutation.isPending} data-testid={`button-delete-timesheet-${timesheet.id}`}>
                <Trash2 className="h-4 w-4 mr-1" />Delete
              </Button>
            )}
          </div>
        </CardContent>
      )}
    </Card>
  );
}
