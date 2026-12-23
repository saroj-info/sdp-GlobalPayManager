import { format } from "date-fns";
import {
  X as XIcon,
  LayoutGrid,
  List as ListIcon,
  Search,
  Filter,
  Plus,
  Globe,
  Building2,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { ContractSummaryPanel } from "@/features/timesheets/components/timesheets-page/ContractSummaryPanel";
import { SuggestedPeriods } from "@/features/timesheets/components/timesheets-page/SuggestedPeriods";
import { contractOptionLabel, CONTRACT_OPTION_CLASS } from "@/features/timesheets/lib/timesheetsPage";
import { TimesheetForm } from "./TimesheetForm";
import type { TimesheetsPageState } from "@/features/timesheets/hooks/useTimesheetsPage";

/** Search, sorting, view mode, filters and the create button. */
export function TimesheetToolbar({ page }: { page: TimesheetsPageState }) {
  const {
    statusFilter, setStatusFilter, viewMode, setViewMode, isWorker, searchQuery, setSearchQuery,
    showFilters, setShowFilters, activeFilterCount, activeTimesheetContract, showCreateTimesheet,
    closeTimesheetDialog, isEditing, isSDP, isBusiness, setShowCreateTimesheet, editingTimesheet,
    selectedWorkerId, setSelectedWorkerId, workers, selectedContractId, setSelectedContractId,
    selectedWorkerContracts, isContractSigned, pendingDelete, setPendingDelete,
    deleteTimesheetMutation, filterOptions, countryFilter, setCountryFilter, hostClientFilter,
    setHostClientFilter, businessFilter, setBusinessFilter, clearAllFilters,
  } = page;

  return (
    <div className="rounded-xl border bg-white p-3 shadow-sm space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {statusFilter !== 'all' && (
            <button
              onClick={() => setStatusFilter('all')}
              className="text-xs font-medium px-3 py-1.5 rounded-md bg-primary-50 text-primary-700 hover:bg-primary-100 transition-colors inline-flex items-center gap-1.5"
            >
              Showing: <span className="capitalize font-semibold">{statusFilter}</span>
              <XIcon className="h-3 w-3" />
            </button>
          )}

          {/* View toggle */}
          <div className="flex items-center border rounded-lg p-1">
            <Button variant={viewMode === 'grid' ? 'default' : 'ghost'} size="sm" className="h-7 px-2" onClick={() => setViewMode('grid')}>
              <LayoutGrid className="h-4 w-4" />
            </Button>
            <Button variant={viewMode === 'list' ? 'default' : 'ghost'} size="sm" className="h-7 px-2" onClick={() => setViewMode('list')}>
              <ListIcon className="h-4 w-4" />
            </Button>
          </div>

          {/* Search + Filter toggle (non-worker only) */}
          {!isWorker && (
            <>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Search worker name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 h-8 w-52 text-sm"
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                    <XIcon className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <Button
                variant={showFilters ? 'default' : 'outline'}
                size="sm"
                className="h-8 gap-1.5"
                onClick={() => setShowFilters(!showFilters)}
              >
                <Filter className="h-3.5 w-3.5" />
                Filters
                {activeFilterCount > 0 && (
                  <span className={`text-[10px] rounded-full px-1.5 py-0.5 ${showFilters ? 'bg-white/20' : 'bg-primary text-white'}`}>
                    {activeFilterCount}
                  </span>
                )}
              </Button>
            </>
          )}
        </div>

      {/* Worker Create Timesheet Dialog (opened from hero button) */}
      {isWorker && activeTimesheetContract && (
        <Dialog open={showCreateTimesheet} onOpenChange={(open) => { if (!open) closeTimesheetDialog(); }}>
          <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto" data-testid="dialog-timesheet-form">
            <DialogHeader>
              <DialogTitle>{isEditing ? 'Edit Timesheet' : 'Create New Timesheet'}</DialogTitle>
              <DialogDescription>
                {isEditing
                  ? 'Change the entries, then save the draft or submit it for approval.'
                  : 'Select a suggested period or enter dates manually, then log your time entries below.'}
              </DialogDescription>
            </DialogHeader>

            <ContractSummaryPanel contract={activeTimesheetContract} />

            <SuggestedPeriods page={page} />

            <TimesheetForm page={page} />
          </DialogContent>
        </Dialog>
      )}

      {(isSDP || isBusiness) && (
        <Dialog open={showCreateTimesheet} onOpenChange={(open) => {
          if (open) setShowCreateTimesheet(true);
          else closeTimesheetDialog();
        }}>
          <DialogTrigger asChild>
            <Button data-testid="button-create-timesheet-sdp">
              <Plus className="mr-2 h-4 w-4" />Create Timesheet
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto" data-testid="dialog-timesheet-form">
            <DialogHeader>
              <DialogTitle>{isEditing ? 'Edit Timesheet' : 'Create Timesheet on Behalf of Worker'}</DialogTitle>
              <DialogDescription>
                {isEditing
                  ? 'Change the entries, then save the draft or submit it for approval.'
                  : 'Select a worker and contract, then enter timesheet details.'}
              </DialogDescription>
            </DialogHeader>

            {isEditing && (
              <div className="mb-4 rounded-lg border bg-muted/30 px-3 py-2 text-sm" data-testid="edit-timesheet-subject">
                <span className="font-medium">{editingTimesheet.worker?.firstName} {editingTimesheet.worker?.lastName}</span>
                <span className="text-muted-foreground"> · {editingTimesheet.contractName || editingTimesheet.contractCustomRoleTitle || editingTimesheet.contractRoleTitle || 'Contract'}</span>
              </div>
            )}

            {/* Worker + contract selectors */}
            {!isEditing && (
            <div className="grid grid-cols-2 gap-4 mb-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Worker</label>
                <Select value={selectedWorkerId} onValueChange={setSelectedWorkerId}>
                  <SelectTrigger><SelectValue placeholder="Choose a worker..." /></SelectTrigger>
                  <SelectContent>
                    {workers.map((w: any) => (
                      <SelectItem key={w.id} value={w.id}>{w.firstName} {w.lastName}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {selectedWorkerId && (
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Contract</label>
                  <Select value={selectedContractId} onValueChange={setSelectedContractId}>
                    <SelectTrigger className="max-w-full" data-testid="select-timesheet-contract">
                      <SelectValue placeholder="Choose a contract...">
                        {selectedContractId ? <span className="truncate">{contractOptionLabel(selectedWorkerContracts.find((c: any) => c.id === selectedContractId))}</span> : undefined}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent className="max-w-[min(90vw,32rem)]">
                      {selectedWorkerContracts.filter((c: any) => c.requiresTimesheet && isContractSigned(c)).map((c: any) => {
                        const role = c.customRoleTitle || c.roleTitle?.name || c.roleTitle?.title || c.employmentType;
                        const start = c.startDate ? format(new Date(c.startDate), 'MMM yyyy') : 'N/A';
                        const end = c.endDate ? format(new Date(c.endDate), 'MMM yyyy') : 'Ongoing';
                        const meta = `${role} · ${c.country?.name} · ${c.rateType} · ${start} – ${end}`;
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
              )}
            </div>
            )}

            {activeTimesheetContract && (isEditing || (selectedWorkerId && selectedContractId)) && (
              <>
                <ContractSummaryPanel contract={activeTimesheetContract} />
                <SuggestedPeriods page={page} />
                <TimesheetForm page={page} />
              </>
            )}
          </DialogContent>
        </Dialog>
      )}

      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => { if (!open) setPendingDelete(null); }}>
        <AlertDialogContent data-testid="dialog-delete-timesheet">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this draft timesheet?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete
                ? `${new Date(pendingDelete.periodStart).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })} – ${new Date(pendingDelete.periodEnd).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}: the entries and expenses saved on it will be removed. This cannot be undone.`
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => pendingDelete && deleteTimesheetMutation.mutate(pendingDelete.id)}
              data-testid="button-confirm-delete-timesheet"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      </div>

      {/* Expandable filter panel */}
      {!isWorker && showFilters && (
        <div className="flex flex-wrap items-end gap-3 p-3 bg-muted/30 border rounded-lg">
          {/* Country filter */}
          {filterOptions.countries.length > 0 && (
            <div className="space-y-1 min-w-[180px]">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <Globe className="h-3 w-3" />Country
              </label>
              <Select value={countryFilter || '__all__'} onValueChange={(v) => setCountryFilter(v === '__all__' ? '' : v)}>
                <SelectTrigger className="h-8 text-sm">
                  <SelectValue placeholder="All countries" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">All countries</SelectItem>
                  {filterOptions.countries.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Host client filter */}
          {filterOptions.hostClients.length > 0 && (
            <div className="space-y-1 min-w-[180px]">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <Building2 className="h-3 w-3" />Host Client
              </label>
              <Select value={hostClientFilter || '__all__'} onValueChange={(v) => setHostClientFilter(v === '__all__' ? '' : v)}>
                <SelectTrigger className="h-8 text-sm">
                  <SelectValue placeholder="All host clients" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">All host clients</SelectItem>
                  {filterOptions.hostClients.map((hc) => (
                    <SelectItem key={hc} value={hc}>{hc}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Business filter (SDP only) */}
          {isSDP && filterOptions.businesses.length > 0 && (
            <div className="space-y-1 min-w-[180px]">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <Building2 className="h-3 w-3" />Business
              </label>
              <Select value={businessFilter || '__all__'} onValueChange={(v) => setBusinessFilter(v === '__all__' ? '' : v)}>
                <SelectTrigger className="h-8 text-sm">
                  <SelectValue placeholder="All businesses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">All businesses</SelectItem>
                  {filterOptions.businesses.map((b) => (
                    <SelectItem key={b.id} value={b.name}>{b.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Clear filters button */}
          {activeFilterCount > 0 && (
            <Button variant="ghost" size="sm" className="h-8 text-xs text-muted-foreground" onClick={clearAllFilters}>
              <XIcon className="h-3.5 w-3.5 mr-1" />Clear all
            </Button>
          )}

          {/* Empty state when no filter options yet */}
          {filterOptions.countries.length === 0 && filterOptions.hostClients.length === 0 && filterOptions.businesses.length === 0 && (
            <p className="text-xs text-muted-foreground italic py-1">No filter options available — filters will appear once timesheets are loaded.</p>
          )}
        </div>
      )}

      {/* Active filter pills summary */}
      {!isWorker && !showFilters && activeFilterCount > 0 && (
        <div className="flex flex-wrap gap-1.5 items-center">
          <span className="text-xs text-muted-foreground">Filtered by:</span>
          {countryFilter && (
            <span className="inline-flex items-center gap-1 text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full">
              <Globe className="h-3 w-3" />
              {filterOptions.countries.find(c => c.id === countryFilter)?.name || countryFilter}
              <button onClick={() => setCountryFilter('')}><XIcon className="h-3 w-3" /></button>
            </span>
          )}
          {hostClientFilter && (
            <span className="inline-flex items-center gap-1 text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">
              <Building2 className="h-3 w-3" />{hostClientFilter}
              <button onClick={() => setHostClientFilter('')}><XIcon className="h-3 w-3" /></button>
            </span>
          )}
          {businessFilter && (
            <span className="inline-flex items-center gap-1 text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
              <Building2 className="h-3 w-3" />{businessFilter}
              <button onClick={() => setBusinessFilter('')}><XIcon className="h-3 w-3" /></button>
            </span>
          )}
          <button onClick={clearAllFilters} className="text-xs text-muted-foreground underline hover:text-foreground">Clear all</button>
        </div>
      )}
    </div>
  );
}
