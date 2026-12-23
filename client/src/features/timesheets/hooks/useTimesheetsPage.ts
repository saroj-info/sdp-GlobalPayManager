/** State, queries and saves of the timesheets page, shared by its form, cards and filters. */
import { useState, useRef, useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient, useQuery, keepPreviousData, useMutation } from "@tanstack/react-query";
import { format, addDays } from "date-fns";
import { useForm } from "react-hook-form";
import { getTrackingUnit } from "@/../../shared/contractHelpers";
import { type PeriodScheduleEntry, generatePeriodSchedule } from "@/../../shared/timesheetPeriodCalculator";
import { usePageHeader } from "@/contexts/AuthenticatedLayoutContext";
import {
  periodKeyOf,
  generatePeriodDates,
  blankEntry,
  existingPeriodKeysFor,
  suggestedPeriodCutoff,
  toDayKey,
  entriesFromSaved,
} from "@/features/timesheets/lib/timesheetDraft";
import {
  type ExpenseLine,
  type TimesheetFormData,
  timesheetSchema,
  fetchTimesheetExpenses,
} from "@/features/timesheets/lib/timesheetsPage";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest, extractApiErrorMessage } from "@/lib/queryClient";
import { describeTimesheetDecision } from "@shared/timesheetApproval";

export function useTimesheetsPage() {
  const [showCreateTimesheet, setShowCreateTimesheet] = useState(false);
  const [editingTimesheet, setEditingTimesheet] = useState<any>(null);
  const isEditing = !!editingTimesheet;
  // Set before form.reset() in edit mode so the period effect below does not replace the prefilled rows.
  const prefilledPeriodKeyRef = useRef<string | null>(null);
  // Expense ids loaded for the edited timesheet; the ones missing on save are deleted.
  const originalExpenseIdsRef = useRef<string[]>([]);
  // Draft delete confirmation (worker / business / SDP).
  const [pendingDelete, setPendingDelete] = useState<any>(null);
  const [selectedWorkerId, setSelectedWorkerId] = useState('');
  const [selectedContractId, setSelectedContractId] = useState('');
  const [workerSelectedContractId, setWorkerSelectedContractId] = useState('');
  const [attachments, setAttachments] = useState<File[]>([]);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'submitted' | 'approved' | 'rejected'>('all');
  const [activeSection, setActiveSection] = useState<'timesheets' | 'interpretation'>('timesheets');
  const [reviewTimesheetId, setReviewTimesheetId] = useState<string | null>(null);
  const [timesheetTab, setTimesheetTab] = useState<'own' | 'provided'>('own');
  // Track expanded timesheets as a Set so multiple cards can be expanded independently.
  const [expandedTimesheetIds, setExpandedTimesheetIds] = useState<Set<string>>(new Set());
  const toggleTimesheetExpanded = (id: string) => {
    setExpandedTimesheetIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  // `?open=<id>` from the approval email: the list is pinned to that one timesheet, which is
  // expanded and scrolled to once loaded. Cleared by "Show all" or any filter change.
  const [openTimesheetId, setOpenTimesheetId] = useState<string | null>(() => {
    try { return new URLSearchParams(window.location.search).get('open'); } catch { return null; }
  });
  const [expenseLines, setExpenseLines] = useState<ExpenseLine[]>([]);
  const [showExpenses, setShowExpenses] = useState(false);
  // Search & filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [countryFilter, setCountryFilter] = useState('');
  const [hostClientFilter, setHostClientFilter] = useState('');
  const [businessFilter, setBusinessFilter] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const { user, isAuthenticated, isLoading } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const isWorker = (user as any)?.userType === 'worker';
  // Pay interpretation is behind `AU_PAY_INTERPRETATION_ENABLED`.
  const showInterpretation =
    !isWorker && (user as any)?.featureFlags?.payInterpretationEnabled === true;

  const { data: interpBadgeData } = useQuery<any>({
    queryKey: ['/api/pay-interpretations', 'badge-summary'],
    queryFn: async () => {
      const res = await apiRequest('GET', '/api/pay-interpretations?page=1&pageSize=1');
      return res.json();
    },
    enabled: showInterpretation,
  });
  const awaitingInterpretationCount: number = interpBadgeData?.kpis?.awaitingReview ?? 0;
  const isSDP = (user as any)?.userType === 'sdp_internal';
  const isBusiness = (user as any)?.userType === 'business_user';

  usePageHeader(
    "Timesheets",
    isWorker ? "Submit and track your work hours" : "Review and approve worker timesheets"
  );

  // Server-paginated timesheets list. Status counts come down with the response so
  // the badges still show real totals across statuses.
  const [timesheetsPage, setTimesheetsPage] = useState(1);
  const TIMESHEETS_PAGE_SIZE = 20;

  // Reset to page 1 when any filter / sort changes (otherwise the user might be stranded
  // on a now-empty page).
  const filtersTouchedRef = useRef(false);
  useEffect(() => {
    setTimesheetsPage(1);
    // The email deep link pins the list to one timesheet; the first filter change lifts it.
    if (filtersTouchedRef.current) setOpenTimesheetId(null);
    filtersTouchedRef.current = true;
  }, [statusFilter, searchQuery, countryFilter, hostClientFilter, businessFilter]);

  const timesheetsListParams = useMemo(() => ({
    page: timesheetsPage,
    pageSize: TIMESHEETS_PAGE_SIZE,
    id: openTimesheetId || undefined,
    status: statusFilter !== 'all' ? statusFilter : undefined,
    search: searchQuery.trim() || undefined,
    countryId: countryFilter || undefined,
    hostClientName: hostClientFilter || undefined,
    businessId: businessFilter || undefined,
  }), [timesheetsPage, openTimesheetId, statusFilter, searchQuery, countryFilter, hostClientFilter, businessFilter]);

  const { data: timesheetListData, isLoading: isLoadingTimesheets } = useQuery<{
    items: any[];
    total: number;
    page: number;
    pageSize: number;
    statusCounts: { all: number; draft: number; submitted: number; approved: number; rejected: number };
  }>({
    queryKey: ['/api/timesheets/list', timesheetsListParams],
    queryFn: async () => {
      const qs = new URLSearchParams();
      qs.set('page', String(timesheetsListParams.page));
      qs.set('pageSize', String(timesheetsListParams.pageSize));
      if (timesheetsListParams.id) qs.set('id', timesheetsListParams.id);
      if (timesheetsListParams.status) qs.set('status', timesheetsListParams.status);
      if (timesheetsListParams.search) qs.set('search', timesheetsListParams.search);
      if (timesheetsListParams.countryId) qs.set('countryId', timesheetsListParams.countryId);
      if (timesheetsListParams.hostClientName) qs.set('hostClientName', timesheetsListParams.hostClientName);
      if (timesheetsListParams.businessId) qs.set('businessId', timesheetsListParams.businessId);
      return (await apiRequest('GET', `/api/timesheets/list?${qs.toString()}`)).json();
    },
    enabled: isAuthenticated,
    // Keep the previous page on screen during filter / search / sort / page
    // refetches so inputs don't unmount and lose focus mid-typing.
    placeholderData: keepPreviousData,
  });

  const timesheets = timesheetListData?.items ?? [];
  const totalTimesheets = timesheetListData?.total ?? 0;

  // Once the pinned timesheet is on the page: expand it, switch to the right tab for a host
  // client, scroll it into view, and drop the parameter from the address bar.
  useEffect(() => {
    if (!openTimesheetId || !timesheetListData) return;
    const found = (timesheetListData.items as any[]).find((t) => t.id === openTimesheetId);
    if (!found) return;
    setExpandedTimesheetIds((prev) => {
      if (prev.has(openTimesheetId)) return prev;
      const next = new Set(prev);
      next.add(openTimesheetId);
      return next;
    });
    if (found.isProvided) setTimesheetTab('provided');
    window.requestAnimationFrame(() => {
      document.getElementById(`timesheet-${openTimesheetId}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    if (window.location.search.includes('open=')) window.history.replaceState({}, '', '/timesheets');
  }, [openTimesheetId, timesheetListData]);
  const totalTimesheetPages = Math.max(1, Math.ceil(totalTimesheets / TIMESHEETS_PAGE_SIZE));
  const serverStatusCounts = timesheetListData?.statusCounts;

  const { data: workerContracts = [] } = useQuery<any[]>({
    queryKey: ['/api/contracts'],
    enabled: isAuthenticated && isWorker,
  });

  const { data: workers = [] } = useQuery<any[]>({
    queryKey: ['/api/workers'],
    enabled: isAuthenticated && (isSDP || isBusiness),
  });

  const { data: countriesList = [] } = useQuery<any[]>({
    queryKey: ['/api/countries'],
    enabled: isAuthenticated && !isWorker,
  });

  const { data: selectedWorkerContracts = [] } = useQuery<any[]>({
    queryKey: ['/api/contracts/worker', selectedWorkerId],
    enabled: Boolean(selectedWorkerId) && (isSDP || isBusiness),
  });

  const form = useForm<TimesheetFormData>({
    resolver: zodResolver(timesheetSchema),
    defaultValues: { periodStart: '', periodEnd: '', notes: '', entries: [] },
  });

  const periodStart = form.watch('periodStart');
  const periodEnd = form.watch('periodEnd');

  useEffect(() => {
    // Edit mode prefilled this exact period (possibly with two entries on one day,
    // which the length check below would not recognise): leave the rows alone.
    if (prefilledPeriodKeyRef.current && periodStart && periodEnd && prefilledPeriodKeyRef.current === periodKeyOf(periodStart, periodEnd)) return;
    if (periodStart && periodEnd) {
      const { dates, isCapped } = generatePeriodDates(periodStart, periodEnd);
      const currentEntries = form.getValues('entries');
      const newEntries = dates.map((d) => blankEntry(d));
      if (
        currentEntries.length !== newEntries.length ||
        currentEntries[0]?.date !== newEntries[0]?.date
      ) {
        form.setValue('entries', newEntries);
        if (isCapped) toast({ title: "Period capped at 31 days", variant: "destructive" });
      }
    }
  }, [periodStart, periodEnd]);

  // Worker's eligible timesheet contracts — only contracts that have actually been signed
  // (a contract may be 'active' on the server but still awaiting worker/business signature).
  const isContractSigned = (c: any) => !!c?.signedAt || c?.derivedSignatureStatus === 'signed';
  const workerTimesheetContracts = useMemo(() => {
    if (!isWorker) return [];
    return workerContracts.filter((c: any) =>
      c.requiresTimesheet && c.status === 'active' &&
      c.firstTimesheetStartDate && c.timesheetFrequency &&
      isContractSigned(c)
    );
  }, [isWorker, workerContracts]);

  // Auto-select if worker has exactly one eligible contract
  useEffect(() => {
    if (isWorker && workerTimesheetContracts.length === 1 && !workerSelectedContractId) {
      setWorkerSelectedContractId(workerTimesheetContracts[0].id);
    }
  }, [isWorker, workerTimesheetContracts, workerSelectedContractId]);

  // Active contract for worker
  const activeTimesheetContract = useMemo(() => {
    if (editingTimesheet) {
      // The list row carries the contract itself (and its country), so an edit
      // never depends on the selectors or on the contract still being "eligible".
      const fromLists = (isWorker ? workerContracts : selectedWorkerContracts).find((c: any) => c.id === editingTimesheet.contractId);
      if (fromLists) return fromLists;
      return editingTimesheet.contract ? { ...editingTimesheet.contract, country: editingTimesheet.country ?? editingTimesheet.contract.country } : null;
    }
    if (isWorker) {
      if (workerSelectedContractId) {
        return workerTimesheetContracts.find((c: any) => c.id === workerSelectedContractId) || null;
      }
      return null;
    }
    if (selectedContractId) {
      return selectedWorkerContracts.find((c: any) => c.id === selectedContractId);
    }
    return null;
  }, [editingTimesheet, isWorker, workerContracts, workerTimesheetContracts, workerSelectedContractId, selectedContractId, selectedWorkerContracts]);

  // Suggested periods — filtered to exclude already-submitted ones
  // Format a period { startDate, endDate } as "Mon d – Mon d, yyyy"
  const formatPeriod = (p: { startDate: Date | string; endDate: Date | string }) =>
    `${format(new Date(p.startDate), 'MMM d')} – ${format(new Date(p.endDate), 'MMM d, yyyy')}`;

  // The page list holds one page of every contract's timesheets; suggested periods need all of this contract's.
  const contractTimesheetParams = { contractId: activeTimesheetContract?.id as string | undefined, pageSize: 100 };
  const { data: contractTimesheets } = useQuery<{ items: any[] }>({
    queryKey: ['/api/timesheets/list', contractTimesheetParams],
    queryFn: async () =>
      (await apiRequest('GET', `/api/timesheets/list?contractId=${contractTimesheetParams.contractId}&pageSize=${contractTimesheetParams.pageSize}`)).json(),
    enabled: isAuthenticated && showCreateTimesheet && !editingTimesheet && Boolean(contractTimesheetParams.contractId),
  });

  // Suggested periods — computed using the SAME logic as the contract wizard's
  // "Timesheet Periods & Pay Dates Preview" so the user sees consistent dates everywhere.
  // We generate the schedule from contract start, then surface the next few periods that
  // (a) haven't been submitted yet and (b) end on or after a few days ago (so a current
  // open period is still suggestable even if its end-date is just past).
  const suggestedPeriods = useMemo<(PeriodScheduleEntry & { key: string; startDate: Date; endDate: Date; paymentDate: Date | null })[]>(() => {
    const c = activeTimesheetContract;
    if (!c?.timesheetFrequency) return [];
    const start = c.firstTimesheetStartDate || c.startDate;
    if (!start) return [];

    // For contracts with an end date, generate every period in the term so the user sees all of them.
    // Long contracts run to the end of the lookahead window, however long ago they started.
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const ahead = addDays(today, c.endDate ? 365 : 90);
    const all = generatePeriodSchedule({
      startDate: start,
      until: ahead,
      endDate: c.endDate || null,
      timesheetFrequency: c.timesheetFrequency,
      timesheetCalculationMethod: c.timesheetCalculationMethod,
      paymentScheduleType: c.paymentScheduleType,
      paymentDay: c.paymentDay,
      paymentDaysAfterPeriod: c.paymentDaysAfterPeriod,
      payFrequency: c.payFrequency,
    }, c.endDate ? 200 : 24);

    // Drafts included: a period with a draft is continued from the list (Edit), not created twice.
    const existingPeriodKeys = existingPeriodKeysFor(contractTimesheets?.items ?? timesheets, c.id);
    const cutoff = suggestedPeriodCutoff(today, all[all.length - 1]?.end);

    // Surface every unsubmitted period in the contract term (or up to ~12 ahead for open-ended contracts).
    const out: (PeriodScheduleEntry & { key: string; startDate: Date; endDate: Date; paymentDate: Date | null })[] = [];
    for (const p of all) {
      if (cutoff && p.end < cutoff) continue; // skip periods that ended >1 week ago
      if (p.start > ahead) break;          // don't show periods more than the lookahead window away
      const key = `${format(p.start, 'yyyy-MM-dd')}_${format(p.end, 'yyyy-MM-dd')}`;
      if (existingPeriodKeys.has(key)) continue;
      out.push({ ...p, key, startDate: p.start, endDate: p.end, paymentDate: p.payDate || null });
    }
    return out;
  }, [activeTimesheetContract, contractTimesheets, timesheets]);

  // The unit the worker is asked to log on their timesheet AND the unit that drives
  // the auto-invoice customer-billing math. For client work, the host-client's billing
  // unit wins — so an annual salary worker placed at a host client billed hourly logs
  // HOURS (not presence), and the invoice line is "Nh × $rate" with no conversion.
  const contractTrackingUnit = getTrackingUnit(activeTimesheetContract);
  const contractRateType = contractTrackingUnit; // historical name used elsewhere in the file
  const contractRateStructure = (activeTimesheetContract?.rateStructure as 'single' | 'multiple') || 'single';

  const { data: contractRateLines = [] } = useQuery<any[]>({
    queryKey: ['/api/contracts', activeTimesheetContract?.id, 'rate-lines'],
    enabled: Boolean(activeTimesheetContract?.id) && contractRateStructure === 'multiple',
  });

  const periodDates = useMemo(() => {
    if (!periodStart || !periodEnd) return [];
    return generatePeriodDates(periodStart, periodEnd).dates;
  }, [periodStart, periodEnd]);

  // ── Mutations ──────────────────────────────────────────────────────────────

  const createTimesheetMutation = useMutation({
    mutationFn: async ({ data, attachments, expenses, submitAfterCreate }: { data: any; attachments: File[]; expenses: ExpenseLine[]; submitAfterCreate?: boolean }) => {
      const timesheet: any = await apiRequest('POST', '/api/timesheets', data).then(r => r.json());
      if (attachments.length > 0 && timesheet?.id) {
        for (const file of attachments) {
          await apiRequest('POST', `/api/timesheets/${timesheet.id}/attachments`, {
            fileName: file.name,
            fileUrl: `local://${file.name}`,
            fileSize: file.size,
            mimeType: file.type,
          });
        }
      }
      if (expenses.length > 0 && timesheet?.id) {
        for (const exp of expenses) {
          if (exp.description && exp.amount) {
            await apiRequest('POST', `/api/timesheets/${timesheet.id}/expenses`, exp).then(r => r.json());
          }
        }
      }
      if (submitAfterCreate && timesheet?.id) {
        await apiRequest('PATCH', `/api/timesheets/${timesheet.id}/submit`, {});
      }
      return { timesheet, submitted: !!submitAfterCreate };
    },
    onSuccess: (res: any) => {
      invalidateTimesheetQueries();
      closeTimesheetDialog();
      toast({
        title: res?.submitted ? "Timesheet submitted" : "Draft saved",
        description: res?.submitted ? "Timesheet submitted for approval." : "Timesheet saved as a draft. Open it from the list to continue.",
      });
    },
    onError: (error: any) => {
      invalidateTimesheetQueries();
      toast({ title: "Error", description: extractApiErrorMessage(error, "Failed to create timesheet."), variant: "destructive" });
    },
  });

  // Edit mode: PATCH the timesheet, sync expenses (removed → DELETE, new → POST), then submit if asked.
  const updateTimesheetMutation = useMutation({
    mutationFn: async ({ id, data, expenses, submitAfter }: { id: string; data: any; expenses: ExpenseLine[]; submitAfter: boolean }) => {
      await apiRequest('PATCH', `/api/timesheets/${id}`, data);
      const keptIds = new Set(expenses.filter((e) => e.id).map((e) => e.id as string));
      for (const removedId of originalExpenseIdsRef.current.filter((eid) => !keptIds.has(eid))) {
        await apiRequest('DELETE', `/api/timesheets/${id}/expenses/${removedId}`);
      }
      for (const exp of expenses) {
        if (!exp.id && exp.description && exp.amount) {
          const { id: _existing, ...body } = exp;
          await apiRequest('POST', `/api/timesheets/${id}/expenses`, body);
        }
      }
      if (submitAfter) await apiRequest('PATCH', `/api/timesheets/${id}/submit`, {});
      return { submitted: submitAfter };
    },
    onSuccess: (res) => {
      invalidateTimesheetQueries();
      closeTimesheetDialog();
      toast({
        title: res.submitted ? "Timesheet submitted" : "Draft saved",
        description: res.submitted ? "Timesheet submitted for approval." : "Your changes were saved.",
      });
    },
    onError: (error: any) => {
      // A partial save (timesheet saved, an expense call failed) is visible after the refetch; the dialog stays open.
      invalidateTimesheetQueries();
      toast({ title: "Could not save", description: extractApiErrorMessage(error, "Failed to save the timesheet."), variant: "destructive" });
    },
  });

  const submitTimesheetMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest('PATCH', `/api/timesheets/${id}/submit`, {});
      return res.json();
    },
    onSuccess: () => {
      invalidateTimesheetQueries();
      toast({ title: "Submitted", description: "Timesheet submitted for approval." });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to submit.", variant: "destructive" });
    },
  });

  // Predicate-based invalidation. React Query compares the first queryKey array
  // entry by string equality, so a plain `queryKey: ['/api/timesheets']` MISSES
  // `['/api/timesheets/list', params]` — they're different strings. Use these
  // helpers everywhere we mutate timesheets / invoices.
  const invalidateTimesheetQueries = () => {
    queryClient.invalidateQueries({
      predicate: (q) => {
        const first = q.queryKey[0];
        return typeof first === 'string' && first.startsWith('/api/timesheets');
      },
    });
  };

  // Use this on mutations that ALSO trigger auto-invoice creation server-side
  // (approve/reject) — invoice list pages need to refresh too.
  const invalidateTimesheetAndInvoiceQueries = () => {
    queryClient.invalidateQueries({
      predicate: (q) => {
        const first = q.queryKey[0];
        if (typeof first !== 'string') return false;
        return (
          first.startsWith('/api/timesheets') ||
          first.startsWith('/api/pay-interpretations') ||
          first.startsWith('/api/sdp-invoices') ||
          first.startsWith('/api/invoices')
        );
      },
    });
  };

  const approveTimesheetMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest('PATCH', `/api/timesheets/${id}/status`, { status: 'approved' });
      return res.json();
    },
    onSuccess: (res: any) => {
      invalidateTimesheetAndInvoiceQueries();
      toast({ title: "Approved", description: describeTimesheetDecision('approved', res?.approverNotified, res?.approverRole) });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const rejectTimesheetMutation = useMutation({
    mutationFn: async (id: string) => {
      const reason = prompt('Reason for rejection:');
      if (!reason) throw new Error('Rejection reason required');
      const res = await apiRequest('PATCH', `/api/timesheets/${id}/status`, { status: 'rejected', rejectionReason: reason });
      return res.json();
    },
    onSuccess: (res: any) => {
      invalidateTimesheetAndInvoiceQueries();
      toast({ title: "Rejected", description: describeTimesheetDecision('rejected', res?.approverNotified, res?.approverRole) });
    },
    onError: (error: any) => {
      if (error.message !== 'Rejection reason required') {
        toast({ title: "Error", description: error.message, variant: "destructive" });
      }
    },
  });

  const deleteTimesheetMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest('DELETE', `/api/timesheets/${id}`, undefined);
      return res.json();
    },
    onSuccess: () => {
      invalidateTimesheetQueries();
      setPendingDelete(null);
      toast({ title: "Deleted", description: "Timesheet deleted." });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  // ── Submit handler ─────────────────────────────────────────────────────────

  const usePeriod = (period: any) => {
    const start = format(period.startDate, 'yyyy-MM-dd');
    const end = format(period.endDate, 'yyyy-MM-dd');
    form.setValue('periodStart', start);
    form.setValue('periodEnd', end);
    const { dates } = generatePeriodDates(start, end);
    form.setValue('entries', dates.map(blankEntry));
    toast({ title: "Period selected", description: formatPeriod(period) });
  };

  // Who may act on a timesheet from the list: SDP, the worker (own list), or the
  // employing business on its own (not provided) rows. Status rules per action.
  const canActOnTimesheet = (t: any, provided = false) => isSDP || isWorker || (isBusiness && !provided && !t?.isProvided);
  const canEditTimesheet = (t: any, provided = false) => (t?.status === 'draft' || t?.status === 'rejected') && canActOnTimesheet(t, provided);
  const canSubmitTimesheet = canEditTimesheet;
  const canDeleteTimesheet = (t: any, provided = false) => t?.status === 'draft' && canActOnTimesheet(t, provided);

  // One close path for Cancel, the dialog's own close and both save mutations,
  // so an abandoned edit never leaks its values into the next create.
  const closeTimesheetDialog = () => {
    setShowCreateTimesheet(false);
    setEditingTimesheet(null);
    prefilledPeriodKeyRef.current = null;
    originalExpenseIdsRef.current = [];
    setSelectedWorkerId('');
    setSelectedContractId('');
    setAttachments([]);
    setExpenseLines([]);
    setShowExpenses(false);
    form.reset({ periodStart: '', periodEnd: '', notes: '', entries: [] });
  };

  // Reopen a draft (or rejected) timesheet with its period, entries, notes and expenses.
  const openEditTimesheet = (timesheet: any) => {
    if (!canEditTimesheet(timesheet)) return;
    const unit = getTrackingUnit(timesheet.contract);
    const start = toDayKey(timesheet.periodStart);
    const end = toDayKey(timesheet.periodEnd);
    prefilledPeriodKeyRef.current = periodKeyOf(start, end);
    form.reset({ periodStart: start, periodEnd: end, notes: timesheet.notes ?? '', entries: entriesFromSaved(timesheet, unit) });
    setEditingTimesheet(timesheet);
    setExpenseLines([]);
    setShowExpenses(false);
    originalExpenseIdsRef.current = [];
    setShowCreateTimesheet(true);
    fetchTimesheetExpenses(timesheet.id)
      .then((rows) => {
        originalExpenseIdsRef.current = rows.map((r) => r.id);
        setExpenseLines(rows.map((r) => ({
          id: r.id,
          date: toDayKey(r.date),
          category: r.category || 'other',
          description: r.description || '',
          amount: r.amount != null ? String(r.amount) : '',
          currency: r.currency || timesheet.contract?.currency || 'AUD',
          notes: r.notes ?? '',
        })));
        if (rows.length > 0) setShowExpenses(true);
      })
      .catch(() => { /* the expenses panel simply starts empty */ });
  };

  const submitAfterCreateRef = useRef(false);

  const onSubmit = async (data: TimesheetFormData) => {
    const rateType = contractRateType || 'hourly';
    const normalizedEntries = (data.entries as any[])
      .map((entry) => {
        if (rateType === 'hourly') {
          const h = parseFloat(entry.hoursWorked || '0');
          return {
            date: entry.date,
            hoursWorked: h > 0 ? h : null,
            daysWorked: null,
            startTime: entry.startTime || null,
            endTime: entry.endTime || null,
            breakHours: entry.breakHours ? parseFloat(entry.breakHours) : null,
            description: entry.description || null,
            projectRateLineId: entry.projectRateLineId || null,
          };
        } else if (rateType === 'daily') {
          const d = parseFloat(entry.daysWorked || '0');
          return {
            date: entry.date,
            daysWorked: d > 0 ? d : null,
            hoursWorked: null,
            startTime: null, endTime: null, breakHours: null,
            description: entry.description || null,
            projectRateLineId: entry.projectRateLineId || null,
          };
        } else {
          return {
            date: entry.date,
            isPresent: entry.isPresent || false,
            hoursWorked: null, daysWorked: null,
            startTime: null, endTime: null, breakHours: null,
            description: entry.description || null,
          };
        }
      })
      .filter((e) => {
        if (rateType === 'hourly') return e.hoursWorked && e.hoursWorked > 0;
        if (rateType === 'daily') return e.daysWorked && e.daysWorked > 0;
        return e.isPresent;
      });

    const submitAfter = submitAfterCreateRef.current;
    submitAfterCreateRef.current = false;

    // A draft may be saved empty (the point of a draft); a submission needs time logged.
    if (normalizedEntries.length === 0 && submitAfter) {
      toast({
        title: "No entries",
        description: rateType === 'annual' ? "Mark at least one day as present." : "Log at least one entry with hours/days.",
        variant: "destructive",
      });
      return;
    }

    if (editingTimesheet) {
      updateTimesheetMutation.mutate({
        id: editingTimesheet.id,
        data: { periodStart: data.periodStart, periodEnd: data.periodEnd, notes: data.notes ?? '', entries: normalizedEntries },
        expenses: expenseLines,
        submitAfter,
      });
      return;
    }

    const processedData: any = { ...data, entries: normalizedEntries };
    if (isWorker) {
      // Worker side — explicitly send the contract chosen in the "Active Contract" selector
      // so the server doesn't fall back to "first active signed contract" when a worker has
      // multiple eligible contracts.
      if (workerSelectedContractId) processedData.contractId = workerSelectedContractId;
    } else if (selectedContractId && selectedWorkerId) {
      processedData.contractId = selectedContractId;
      processedData.workerId = selectedWorkerId;
      const w = workers.find((w: any) => w.id === selectedWorkerId);
      if (w) processedData.businessId = w.businessId;
    }

    createTimesheetMutation.mutate({
      data: processedData,
      attachments,
      expenses: expenseLines,
      submitAfterCreate: submitAfter,
    });
  };

  // ── Derived data ───────────────────────────────────────────────────────────

  const ownTimesheets = (timesheets as any[]).filter((t) => !t.isProvided);
  const providedTimesheets = (timesheets as any[]).filter((t) => t.isProvided);

  // Derive unique filter option values from all own timesheets
  const filterOptions = useMemo(() => {
    const countries = new Map<string, string>();
    const hostClients = new Set<string>();
    const businesses = new Map<string, string>();

    ownTimesheets.forEach((t) => {
      if (t.countryId && t.countryName) countries.set(t.countryId, t.countryName);
      if (t.customerBusinessName) hostClients.add(t.customerBusinessName);
      if (t.business?.name) businesses.set(t.business.id || t.businessId, t.business.name);
    });

    return {
      countries: Array.from(countries.entries()).map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
      hostClients: Array.from(hostClients).sort(),
      businesses: Array.from(businesses.entries()).map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
    };
  }, [ownTimesheets]);

  const activeFilterCount = [searchQuery, countryFilter, hostClientFilter, businessFilter].filter(Boolean).length;

  // Status badges use server-computed counts (true totals across statuses), falling back
  // to a page-slice derivation while the first request is in flight.
  const statusCounts = useMemo(() => {
    if (serverStatusCounts) return serverStatusCounts as Record<string, number>;
    const counts: Record<string, number> = { all: 0, draft: 0, submitted: 0, approved: 0, rejected: 0 };
    ownTimesheets.forEach((t) => {
      counts.all++;
      if (counts[t.status] !== undefined) counts[t.status]++;
    });
    return counts;
  }, [serverStatusCounts, ownTimesheets]);

  // Filtering / pagination are server-side now — `ownTimesheets` is already the current
  // page slice (excluding provided rows). Keep this alias to minimise churn in the JSX.
  const filteredTimesheets = ownTimesheets;

  const clearAllFilters = () => {
    setSearchQuery('');
    setCountryFilter('');
    setHostClientFilter('');
    setBusinessFilter('');
  };

  const addExpenseLine = () => {
    const defaultDate = periodStart || format(new Date(), 'yyyy-MM-dd');
    setExpenseLines([...expenseLines, { date: defaultDate, category: 'other', description: '', amount: '', currency: activeTimesheetContract?.currency || 'AUD', notes: '' }]);
  };

  const updateExpenseLine = (idx: number, patch: Partial<ExpenseLine>) => {
    setExpenseLines(expenseLines.map((e, i) => i === idx ? { ...e, ...patch } : e));
  };

  const removeExpenseLine = (idx: number) => {
    setExpenseLines(expenseLines.filter((_, i) => i !== idx));
  };

  const totalExpenses = expenseLines.reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);

  return {
    showCreateTimesheet,
    setShowCreateTimesheet,
    editingTimesheet,
    isEditing,
    pendingDelete,
    setPendingDelete,
    selectedWorkerId,
    setSelectedWorkerId,
    selectedContractId,
    setSelectedContractId,
    workerSelectedContractId,
    setWorkerSelectedContractId,
    viewMode,
    setViewMode,
    statusFilter,
    setStatusFilter,
    activeSection,
    setActiveSection,
    reviewTimesheetId,
    setReviewTimesheetId,
    timesheetTab,
    setTimesheetTab,
    expandedTimesheetIds,
    toggleTimesheetExpanded,
    openTimesheetId,
    setOpenTimesheetId,
    expenseLines,
    showExpenses,
    setShowExpenses,
    searchQuery,
    setSearchQuery,
    countryFilter,
    setCountryFilter,
    hostClientFilter,
    setHostClientFilter,
    businessFilter,
    setBusinessFilter,
    showFilters,
    setShowFilters,
    user,
    isLoading,
    isWorker,
    showInterpretation,
    awaitingInterpretationCount,
    isSDP,
    isBusiness,
    timesheetsPage,
    setTimesheetsPage,
    TIMESHEETS_PAGE_SIZE,
    timesheetListData,
    isLoadingTimesheets,
    timesheets,
    totalTimesheets,
    totalTimesheetPages,
    workers,
    selectedWorkerContracts,
    form,
    periodStart,
    periodEnd,
    isContractSigned,
    workerTimesheetContracts,
    activeTimesheetContract,
    formatPeriod,
    suggestedPeriods,
    contractRateType,
    contractRateStructure,
    contractRateLines,
    periodDates,
    createTimesheetMutation,
    updateTimesheetMutation,
    submitTimesheetMutation,
    approveTimesheetMutation,
    rejectTimesheetMutation,
    deleteTimesheetMutation,
    usePeriod,
    canEditTimesheet,
    canSubmitTimesheet,
    canDeleteTimesheet,
    closeTimesheetDialog,
    openEditTimesheet,
    submitAfterCreateRef,
    onSubmit,
    providedTimesheets,
    filterOptions,
    activeFilterCount,
    statusCounts,
    filteredTimesheets,
    clearAllFilters,
    addExpenseLine,
    updateExpenseLine,
    removeExpenseLine,
    totalExpenses,
  };
}

export type TimesheetsPageState = ReturnType<typeof useTimesheetsPage>;
