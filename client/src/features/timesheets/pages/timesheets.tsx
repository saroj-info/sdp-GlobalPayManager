import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageLoader } from "@/components/ui/loader";
import { DataPagination } from "@/components/ui/data-pagination";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Clock, CheckCircle, Plus, Info, FileText, Building2, List as ListIcon, Scale } from 'lucide-react';
import { PayInterpretationQueueTab } from "@/features/timesheets/components/PayInterpretationQueueTab";
import {
  PayInterpretationReviewDrawer,
} from "@/features/timesheets/components/PayInterpretationReviewDrawer";
import { contractOptionLabel, CONTRACT_OPTION_CLASS } from "@/features/timesheets/lib/timesheetsPage";
import { useTimesheetsPage } from "@/features/timesheets/hooks/useTimesheetsPage";
import { TimesheetCard } from "@/features/timesheets/components/timesheets-page/TimesheetCard";
import { TimesheetRow } from "@/features/timesheets/components/timesheets-page/TimesheetRow";
import { TimesheetToolbar } from "@/features/timesheets/components/timesheets-page/TimesheetToolbar";
import { LoadError } from "@/components/shared/LoadError";
import { isLoadFailure } from "@/lib/apiError";

// ─── Main component ─────────────────────────────────────────────────────────

export default function Timesheets() {
  const page = useTimesheetsPage();
  const {
    setShowCreateTimesheet, workerSelectedContractId, setWorkerSelectedContractId, viewMode,
    statusFilter, setStatusFilter, activeSection, setActiveSection, reviewTimesheetId,
    setReviewTimesheetId, timesheetTab, setTimesheetTab, openTimesheetId, setOpenTimesheetId,
    isLoading, isWorker, showInterpretation, awaitingInterpretationCount, isBusiness,
    timesheetsPage, setTimesheetsPage, TIMESHEETS_PAGE_SIZE, timesheetListData,
    isLoadingTimesheets, timesheetsError, refetchTimesheets, timesheets, totalTimesheets, totalTimesheetPages,
    workerTimesheetContracts, activeTimesheetContract, providedTimesheets, statusCounts,
    filteredTimesheets,
  } = page;


  // ── Loading ────────────────────────────────────────────────────────────────

  if (isLoading || (isLoadingTimesheets && !timesheetListData)) {
    return <PageLoader label="Loading timesheets" />;
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="p-6">
      <div className="max-w-7xl mx-auto space-y-6">

        {/* Contract selector — shown for workers with at least one timesheet-required contract */}
        {isWorker && workerTimesheetContracts.length >= 1 && (
          <div className="rounded-xl border bg-white shadow-sm p-4 flex flex-col md:flex-row md:items-center gap-3 md:gap-4">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-lg bg-primary-100 text-primary-700 flex items-center justify-center">
                <FileText className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-secondary-900 leading-tight">Active Contract</div>
                <div className="text-[11px] text-muted-foreground">Choose which contract these timesheets belong to</div>
              </div>
            </div>
            <div className="flex-1 md:max-w-md">
              <Select value={workerSelectedContractId} onValueChange={setWorkerSelectedContractId}>
                <SelectTrigger className="bg-white max-w-full" data-testid="select-worker-active-contract">
                  <SelectValue placeholder="Choose a contract...">
                    {workerSelectedContractId ? <span className="truncate">{contractOptionLabel(workerTimesheetContracts.find((c: any) => c.id === workerSelectedContractId))}</span> : undefined}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="max-w-[min(90vw,32rem)]">
                  {workerTimesheetContracts.map((c: any) => {
                    const role = c.customRoleTitle || c.roleTitle?.name || c.roleTitle?.title || c.employmentType;
                    const country = c.country?.name || c.countryId;
                    const start = c.startDate ? format(new Date(c.startDate), 'MMM yyyy') : 'N/A';
                    const end = c.endDate ? format(new Date(c.endDate), 'MMM yyyy') : 'Ongoing';
                    const meta = `${role} · ${country} · ${c.rateType} · ${start} – ${end}`;
                    return (
                      <SelectItem key={c.id} value={c.id} className={CONTRACT_OPTION_CLASS}>
                        <div className="flex flex-col min-w-0 max-w-full">
                          {c.contractName && (
                            <span className="font-medium text-gray-900 truncate" title={c.contractName}>
                              {c.contractName}
                            </span>
                          )}
                          <span className={`truncate ${c.contractName ? 'text-xs text-gray-600' : 'text-sm font-medium text-gray-900'}`} title={meta}>
                            {meta}
                          </span>
                        </div>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}

        {/* Hero header with stats overview */}
        <div className="rounded-2xl bg-gradient-to-br from-primary-50 via-white to-blue-50 border border-primary-100 p-6 shadow-sm">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-5">
            <div>
              <div className="flex items-center gap-2">
                <div className="h-9 w-9 rounded-lg bg-primary-600 flex items-center justify-center text-white shadow-md">
                  <Clock className="h-5 w-5" />
                </div>
                <h1 className="text-2xl font-bold text-secondary-900">Timesheets</h1>
              </div>
              <p className="text-sm text-secondary-600 mt-1.5 ml-11">
                {isWorker ? 'Submit and track the hours you work on each contract.' : 'Review and approve timesheets submitted by your workers.'}
              </p>
            </div>
            {isWorker && activeTimesheetContract && (
              <Button size="lg" className="shadow-md gap-2" onClick={() => setShowCreateTimesheet(true)} data-testid="button-create-timesheet-hero">
                <Plus className="h-4 w-4" />New Timesheet
              </Button>
            )}
            {showInterpretation && (
              <div className="inline-flex rounded-lg border bg-white p-1 shadow-sm">
                <Button
                  type="button"
                  size="sm"
                  variant={activeSection === 'timesheets' ? 'default' : 'ghost'}
                  className="h-8 text-xs gap-1.5"
                  onClick={() => setActiveSection('timesheets')}
                >
                  <Clock className="h-3.5 w-3.5" />
                  Timesheets
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={activeSection === 'interpretation' ? 'default' : 'ghost'}
                  className="h-8 text-xs gap-1.5"
                  onClick={() => setActiveSection('interpretation')}
                >
                  <Scale className="h-3.5 w-3.5" />
                  Pay Interpretation
                  {awaitingInterpretationCount > 0 && (
                    <Badge className="ml-0.5 h-5 px-1.5 text-[10px] bg-amber-500 text-white hover:bg-amber-500">
                      {awaitingInterpretationCount}
                    </Badge>
                  )}
                </Button>
              </div>
            )}
          </div>
          {activeSection === 'timesheets' && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {([
              { key: 'all', label: 'Total', icon: ListIcon, accent: 'text-secondary-700', bg: 'bg-white' },
              { key: 'draft', label: 'Drafts', icon: FileText, accent: 'text-gray-700', bg: 'bg-gray-50/80' },
              { key: 'submitted', label: 'Pending Approval', icon: Clock, accent: 'text-amber-700', bg: 'bg-amber-50/80' },
              { key: 'approved', label: 'Approved', icon: CheckCircle, accent: 'text-emerald-700', bg: 'bg-emerald-50/80' },
            ] as const).map((s) => {
              const Icon = s.icon as any;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setStatusFilter(s.key)}
                  className={`text-left rounded-xl border p-4 transition-all hover:shadow-md ${statusFilter === s.key ? 'ring-2 ring-primary-500 border-primary-300 shadow-sm' : 'border-secondary-200'} ${s.bg}`}
                >
                  <div className="flex items-center justify-between">
                    <div className={`text-xs font-medium uppercase tracking-wide ${s.accent}`}>{s.label}</div>
                    <Icon className={`h-4 w-4 ${s.accent}`} />
                  </div>
                  <div className={`text-2xl font-bold mt-1 ${s.accent}`}>{statusCounts[s.key] || 0}</div>
                </button>
              );
            })}
          </div>
          )}
        </div>

        {showInterpretation && activeSection === 'interpretation' ? (
          <PayInterpretationQueueTab />
        ) : (
        <>

        {/* No eligible contracts */}
        {isWorker && workerTimesheetContracts.length === 0 && (
          <Card className="bg-yellow-50 border-yellow-200">
            <CardContent className="py-5 flex items-start gap-3">
              <Info className="w-5 h-5 text-yellow-600 mt-0.5" />
              <div>
                <h3 className="font-medium text-yellow-900">No Active Timesheet Contract</h3>
                <p className="text-sm text-yellow-700 mt-1">You don't have an active contract requiring timesheets. Contact SDP if this is an error.</p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Payment schedule for workers */}
        {/* {isWorker && activeTimesheetContract && (
          <Card className="bg-primary-50 border-primary-200">
            <CardHeader>
              <CardTitle className="flex items-center text-primary-900 text-base">
                <CalendarDays className="w-5 h-5 mr-2" />
                Timesheet & Payment Schedule
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <div className="text-xs text-primary-600 font-medium">Frequency</div>
                  <div className="font-semibold text-primary-900 capitalize">{activeTimesheetContract.timesheetFrequency}</div>
                </div>
                {activeTimesheetContract.paymentDay && (
                  <div>
                    <div className="text-xs text-primary-600 font-medium">Payment Day</div>
                    <div className="font-semibold text-primary-900">{activeTimesheetContract.paymentDay}s</div>
                  </div>
                )}
                {activeTimesheetContract.paymentDaysAfterPeriod !== null && (
                  <div>
                    <div className="text-xs text-primary-600 font-medium">Payment Timing</div>
                    <div className="font-semibold text-primary-900">{activeTimesheetContract.paymentDaysAfterPeriod} days after period</div>
                  </div>
                )}
                {activeTimesheetContract.paymentHolidayRule && (
                  <div>
                    <div className="text-xs text-primary-600 font-medium">Holiday Rule</div>
                    <div className="text-sm text-primary-800">Prior working day</div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        )} */}

        {/* No active contract notice — shown when worker has contracts but hasn't selected one */}
        {/* {isWorker && workerTimesheetContracts.length > 0 && !activeTimesheetContract && (
          <Card className="bg-yellow-50 border-yellow-200">
            <CardContent className="py-5 flex items-start gap-3">
              <Info className="w-5 h-5 text-yellow-600 mt-0.5" />
              <div>
                <h3 className="font-medium text-yellow-900">Select a Contract</h3>
                <p className="text-sm text-yellow-700 mt-1">Please select a contract above to view timesheet schedule and submit timesheets.</p>
              </div>
            </CardContent>
          </Card>
        )} */}

        {/* Top bar: view + search controls (status filtering happens via the hero stat tiles above) */}
        <TimesheetToolbar page={page} />

        {/* Pinned to one timesheet by the approval email's link */}
        {openTimesheetId && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm" data-testid="notice-open-timesheet">
            <span>
              {timesheetListData && !isLoadingTimesheets && timesheets.length === 0
                ? "That timesheet isn't available to your account."
                : 'Showing the timesheet from your email link.'}
            </span>
            <Button variant="outline" size="sm" onClick={() => setOpenTimesheetId(null)} data-testid="button-show-all-timesheets">
              Show all timesheets
            </Button>
          </div>
        )}

        {/* Own timesheets list (extracted so it can be used inside the tab and standalone) */}
        {(() => {
          const ownList = isLoadFailure(timesheetsError) && !timesheetListData ? (
            <LoadError error={timesheetsError} fallback="Could not load timesheets." onRetry={() => refetchTimesheets()} />
          ) : filteredTimesheets.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="py-16 text-center">
                <div className="mx-auto mb-4 h-16 w-16 rounded-full bg-primary-50 flex items-center justify-center">
                  <Clock className="w-8 h-8 text-primary-500" />
                </div>
                <h3 className="text-lg font-semibold text-foreground mb-1">
                  {statusFilter === 'all'
                    ? isWorker
                      ? "No timesheets yet"
                      : providedTimesheets.length > 0
                        ? "No timesheets from your own workers"
                        : "No timesheets submitted"
                    : `No ${statusFilter} timesheets`}
                </h3>
                <p className="text-sm text-muted-foreground max-w-md mx-auto">
                  {statusFilter === 'all' && isWorker
                    ? "Create your first timesheet to start tracking your work hours and submit them for approval."
                    : statusFilter !== 'all'
                    ? `Try selecting a different status filter or clearing your filters to see other timesheets.`
                    : providedTimesheets.length > 0
                    ? "Your own workers haven't submitted any timesheets yet. Switch to the \"Workers Provided to You\" tab to review timesheets from workers placed at your site."
                    : "Workers haven't submitted any timesheets yet."}
                </p>
                {isWorker && activeTimesheetContract && statusFilter === 'all' && (
                  <Button className="mt-4 gap-2" onClick={() => setShowCreateTimesheet(true)}>
                    <Plus className="h-4 w-4" />Create Timesheet
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : viewMode === 'list' ? (
            <Card className="overflow-hidden shadow-sm">
              {/* List header */}
              <div className="flex items-center gap-3 px-4 py-2.5 bg-muted/40 border-b text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                <div className="flex-1">Period{!isWorker && ' / Worker'}</div>
                <div className="w-20 text-right">Hours</div>
                {!isWorker && <div className="w-32">Business</div>}
                <div className="w-24 text-center">Status</div>
                <div className="w-28 text-right">Actions</div>
              </div>
              {filteredTimesheets.map((t: any) => <TimesheetRow page={page} key={t.id} timesheet={t} />)}
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredTimesheets.map((t: any) => <TimesheetCard page={page} key={t.id} timesheet={t} />)}
            </div>
          );

          const ownListWithPagination = (
            <>
              {ownList}
              <DataPagination
                page={timesheetsPage}
                totalPages={totalTimesheetPages}
                totalItems={totalTimesheets}
                pageSize={TIMESHEETS_PAGE_SIZE}
                onPageChange={setTimesheetsPage}
                label="timesheets"
              />
            </>
          );

          // When this is a business and there ARE provided timesheets, show the two lists in tabs.
          if (isBusiness && providedTimesheets.length > 0) {
            return (
              <Tabs value={timesheetTab} onValueChange={(v) => setTimesheetTab(v as 'own' | 'provided')} className="w-full">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="own" className="flex items-center gap-2" data-testid="tab-own-timesheets">
                    <Clock className="h-4 w-4" />
                    Your Workers' Timesheets
                    <span className="ml-1 text-xs bg-primary/10 text-primary px-1.5 py-0.5 rounded-full">{filteredTimesheets.length}</span>
                  </TabsTrigger>
                  <TabsTrigger value="provided" className="flex items-center gap-2" data-testid="tab-provided-timesheets">
                    <Building2 className="h-4 w-4" />
                    Workers Provided to You
                    <span className="ml-1 text-xs bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded-full">{providedTimesheets.length}</span>
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="own" className="mt-4">
                  {ownListWithPagination}
                </TabsContent>

                <TabsContent value="provided" className="mt-4 space-y-3">
                  <p className="text-xs text-muted-foreground">
                    Timesheets from workers placed at your organisation by a business partner. Approve to confirm hours worked at your site.
                  </p>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {providedTimesheets.map((t: any) => <TimesheetCard page={page} key={`provided-${t.id}`} timesheet={t} provided />)}
                  </div>
                </TabsContent>
              </Tabs>
            );
          }

          // No provided timesheets (or not a business) — just render the own list directly.
          return ownListWithPagination;
        })()}
        </>
        )}

        <PayInterpretationReviewDrawer
          open={Boolean(reviewTimesheetId)}
          onOpenChange={(isOpen) => {
            if (!isOpen) setReviewTimesheetId(null);
          }}
          timesheetId={reviewTimesheetId}
        />
      </div>
    </div>
  );
}
