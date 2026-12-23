import { useState, useMemo, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { format, addDays } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { TimesheetEntryTable, type TimesheetEntryValue } from "@/features/timesheets/components/TimesheetEntryTable";
import { PageLoader } from "@/components/ui/loader";
import { DataPagination } from "@/components/ui/data-pagination";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Clock, CheckCircle, XCircle, Calendar, User, Plus, Edit, Save, X,
  CalendarDays, DollarSign, Info, Upload, FileText, Trash2, Building2,
  LayoutGrid, List as ListIcon, ChevronDown, ChevronUp, Receipt, Search,
  Filter, Globe, X as XIcon, Scale
} from 'lucide-react';
import { PayInterpretationQueueTab } from "@/features/timesheets/components/PayInterpretationQueueTab";
import {
  InterpretationStatusBadge,
  PayInterpretationReviewDrawer,
} from "@/features/timesheets/components/PayInterpretationReviewDrawer";
import { useAuth } from "@/hooks/useAuth";
import { usePageHeader } from "@/contexts/AuthenticatedLayoutContext";
import { apiRequest, extractApiErrorMessage } from "@/lib/queryClient";
import { generatePeriodDates, blankEntry, periodKeyOf, toDayKey, entriesFromSaved, existingPeriodKeysFor, suggestedPeriodCutoff } from "@/features/timesheets/lib/timesheetDraft";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import {
  formatPaymentDate,
  generatePeriodSchedule,
  type PeriodScheduleEntry,
} from '../../../../../shared/timesheetPeriodCalculator';
import { getTrackingUnit } from '../../../../../shared/contractHelpers';
import { approverLabel, canDecideTimesheetInApp, canSdpOverrideApproval, describeTimesheetDecision } from '@shared/timesheetApproval';

// Contract dropdown options: a light highlight, so the grey second line stays readable
// (the default highlight is solid blue). Plain greys, because only some brand shades render.
const CONTRACT_OPTION_CLASS = "py-2 focus:bg-gray-100 focus:text-gray-900";

/** The one line the closed contract dropdown shows: the contract's name, else its role. */
function contractOptionLabel(c: any): string {
  if (!c) return 'Choose a contract...';
  return c.contractName || c.customRoleTitle || c.roleTitle?.name || c.roleTitle?.title || c.employmentType || 'Contract';
}

// Returns a unit-aware summary string for a timesheet ("8h" or "5d") based on
// the underlying contract's tracking unit. Daily/annual contracts may have
// entries that store `hoursWorked` (worker logged hours) without `daysWorked`
// being populated — so for those we fall back to counting entries that show
// any activity (hours > 0, days > 0, or isPresent) as one day each.
function formatTimesheetTotal(timesheet: any): string {
  const unit = getTrackingUnit(timesheet?.contract);
  const entries = timesheet?.entries || [];
  const summedHours = entries.reduce(
    (a: number, e: any) => a + (parseFloat(e.hoursWorked || '0') || 0),
    0,
  );
  const summedDays = entries.reduce(
    (a: number, e: any) => a + (parseFloat(e.daysWorked || '0') || 0),
    0,
  );
  const presentDays = entries.filter((e: any) =>
    (parseFloat(e.hoursWorked || '0') || 0) > 0 ||
    (parseFloat(e.daysWorked || '0') || 0) > 0 ||
    e.isPresent,
  ).length;
  const totalHours = parseFloat(timesheet?.totalHours || '0') || summedHours;
  const totalDays = parseFloat(timesheet?.totalDays || '0') || summedDays || presentDays;
  if (unit === 'daily' || unit === 'annual') {
    return `${totalDays > 0 ? totalDays.toFixed(0) : '0'}d`;
  }
  return `${totalHours > 0 ? totalHours.toFixed(1) : '0'}h`;
}

// ─── Schema ────────────────────────────────────────────────────────────────

const timesheetSchema = z.object({
  periodStart: z.string().min(1, "Start date is required"),
  periodEnd: z.string().min(1, "End date is required"),
  notes: z.string().optional(),
  entries: z.array(z.any()).min(1, "At least one entry is required"),
});
type TimesheetFormData = z.infer<typeof timesheetSchema>;

// ─── Helpers ────────────────────────────────────────────────────────────────

// generatePeriodDates / blankEntry live in lib/timesheetDraft.ts (shared with edit mode).

async function fetchTimesheetExpenses(timesheetId: string): Promise<any[]> {
  const res = await apiRequest('GET', `/api/timesheets/${timesheetId}/expenses`);
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

// One row per day of a saved timesheet's period, Saturday and Sunday included, so the
// approver sees the whole week and not only the days with time logged. Days without an
// entry are rendered (never stored); a period over the 31-day cap falls back to entries.
type TimesheetDayRow = {
  key: string;
  dayShort: string;
  dayNum: string;
  isWeekend: boolean;
  entry: any | null;
  valueLabel: string;
};

function buildDayRows(timesheet: any): TimesheetDayRow[] {
  const entries: any[] = Array.isArray(timesheet?.entries) ? timesheet.entries : [];
  const unit = getTrackingUnit(timesheet?.contract);
  const valueLabelFor = (entry: any): string => {
    const hours = parseFloat(entry.hoursWorked || '0') || 0;
    const days = parseFloat(entry.daysWorked || '0') || 0;
    if (hours > 0) return `${hours.toFixed(2)}h`;
    if (days > 0) return `${days.toFixed(2)}d`;
    // `isPresent` is not a stored column, so a saved annual entry with no numbers is a present day.
    return entry.isPresent || unit === 'annual' ? 'Present' : '—';
  };
  const rowFor = (date: Date, entry: any | null): TimesheetDayRow => ({
    key: format(date, 'yyyy-MM-dd'),
    dayShort: date.toLocaleDateString('en-AU', { weekday: 'short' }),
    dayNum: date.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }),
    isWeekend: date.getDay() === 0 || date.getDay() === 6,
    entry,
    valueLabel: entry ? valueLabelFor(entry) : '—',
  });
  const entriesOnly = () => entries.map((e) => rowFor(new Date(e.date), e));

  const start = timesheet?.periodStart ? new Date(timesheet.periodStart) : null;
  const end = timesheet?.periodEnd ? new Date(timesheet.periodEnd) : null;
  if (!start || !end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return entriesOnly();

  const byDay = new Map<string, any[]>();
  for (const e of entries) {
    const k = format(new Date(e.date), 'yyyy-MM-dd');
    byDay.set(k, [...(byDay.get(k) ?? []), e]);
  }
  const rows: TimesheetDayRow[] = [];
  let cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const last = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  let count = 0;
  while (cursor <= last && count < 31) {
    const list = byDay.get(format(cursor, 'yyyy-MM-dd'));
    if (!list || list.length === 0) rows.push(rowFor(cursor, null));
    else for (const e of list) rows.push(rowFor(cursor, e));
    cursor = addDays(cursor, 1);
    count++;
  }
  if (cursor <= last) return entriesOnly(); // longer than the cap
  return rows;
}

const STATUS_COLORS: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700 border-gray-200',
  submitted: 'bg-blue-100 text-blue-700 border-blue-200',
  approved: 'bg-green-100 text-green-700 border-green-200',
  rejected: 'bg-red-100 text-red-700 border-red-200',
};

const STATUS_LEFT: Record<string, string> = {
  draft: 'border-l-gray-400',
  submitted: 'border-l-blue-500',
  approved: 'border-l-green-500',
  rejected: 'border-l-red-500',
};

function StatusIcon({ status }: { status: string }) {
  if (status === 'approved') return <CheckCircle className="h-3.5 w-3.5" />;
  if (status === 'rejected') return <XCircle className="h-3.5 w-3.5" />;
  if (status === 'submitted') return <Clock className="h-3.5 w-3.5" />;
  return <Edit className="h-3.5 w-3.5" />;
}

interface ExpenseLine {
  /** Set for an expense already saved on the timesheet (edit mode). */
  id?: string;
  date: string;
  category: string;
  description: string;
  amount: string;
  currency: string;
  notes: string;
}

const EXPENSE_CATEGORIES = [
  { value: 'travel', label: 'Travel' },
  { value: 'meals', label: 'Meals' },
  { value: 'accommodation', label: 'Accommodation' },
  { value: 'equipment', label: 'Equipment' },
  { value: 'communication', label: 'Communication' },
  { value: 'other', label: 'Other' },
];

// ─── Main component ─────────────────────────────────────────────────────────

export default function Timesheets() {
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

  // ── Loading ────────────────────────────────────────────────────────────────

  if (isLoading || (isLoadingTimesheets && !timesheetListData)) {
    return <PageLoader label="Loading timesheets" />;
  }

  // ── Shared create form content (used in both dialogs) ─────────────────────
  // NOTE: rendered as a value via {createFormContent}, NOT as {createFormContent}.
  // Defining it as a component would create a fresh component identity on every parent
  // render, which forces React to unmount/remount the entire form on every keystroke
  // and steals focus from the inputs.

  // Suggested periods, shared by both dialogs. A plain function called as {renderSuggestedPeriods()},
  // not a component (see the note above). A few periods are buttons; a long list is a dropdown.
  const SUGGESTED_PERIOD_BUTTONS = 3;
  const renderSuggestedPeriods = () => {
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
  };

  const createFormContent = (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'TEXTAREA') {
            e.preventDefault();
          }
        }}
        className="space-y-5"
      >
        {isEditing && editingTimesheet?.status === 'rejected' && (
          <div className="rounded-lg border border-red-200 bg-red-50/70 p-3 text-sm text-red-900" data-testid="edit-rejection-banner">
            <div className="text-[11px] font-semibold text-red-700 uppercase tracking-wide mb-1 flex items-center gap-1">
              <XCircle className="h-3 w-3" />This timesheet was rejected
            </div>
            {editingTimesheet.rejectionReason || 'Correct the entries and submit it again.'}
          </div>
        )}
        {/* Period */}
        <div className="flex flex-wrap items-end gap-x-3 gap-y-2" data-testid="section-timesheet-period">
          <FormField control={form.control} name="periodStart" render={({ field }) => (
            <FormItem className="space-y-1">
              <FormLabel className="text-xs text-secondary-600">Period Start</FormLabel>
              <FormControl><Input type="date" {...field} className="h-9 w-[160px]" /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="periodEnd" render={({ field }) => (
            <FormItem className="space-y-1">
              <FormLabel className="text-xs text-secondary-600">Period End</FormLabel>
              <FormControl><Input type="date" {...field} className="h-9 w-[160px]" /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          {periodDates.length > 0 && (
            <p className="pb-2 text-sm text-secondary-600" data-testid="text-period-summary">
              <span className="font-semibold text-secondary-900">{periodDates.length} day{periodDates.length === 1 ? '' : 's'}</span>
              {' · '}{format(periodDates[0], 'EEE d MMM')} – {format(periodDates[periodDates.length - 1], 'EEE d MMM yyyy')}
            </p>
          )}
        </div>

        {/* Entry Table */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-foreground">Time Entries</h3>
          <TimesheetEntryTable
            rateType={contractRateType || 'hourly'}
            rateStructure={contractRateStructure}
            rateLines={contractRateLines}
            periodDates={periodDates}
            entries={form.watch('entries') as TimesheetEntryValue[]}
            onChange={(entries) => form.setValue('entries', entries)}
            currency={activeTimesheetContract?.currency}
            contractRateType={activeTimesheetContract?.rateType}
            isForClient={activeTimesheetContract?.isForClient}
            customerBillingRateType={activeTimesheetContract?.customerBillingRateType}
          />
        </div>

        {/* Expenses */}
        <div className="border rounded-lg overflow-hidden">
          <button
            type="button"
            onClick={() => setShowExpenses(!showExpenses)}
            className="w-full flex items-center justify-between px-4 py-3 bg-amber-50 hover:bg-amber-100 transition-colors text-left"
          >
            <div className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-amber-600" />
              <span className="text-sm font-medium text-amber-800">
                Reimbursable Expenses
                {expenseLines.length > 0 && (
                  <span className="ml-2 text-amber-600">({expenseLines.length} item{expenseLines.length !== 1 ? 's' : ''} · {activeTimesheetContract?.currency || 'AUD'} {totalExpenses.toFixed(2)})</span>
                )}
              </span>
            </div>
            {showExpenses ? <ChevronUp className="h-4 w-4 text-amber-600" /> : <ChevronDown className="h-4 w-4 text-amber-600" />}
          </button>

          {showExpenses && (
            <div className="p-4 space-y-3 bg-white">
              {expenseLines.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-2">No expenses added yet. Click below to add one.</p>
              ) : (
                <div className="space-y-2">
                  {expenseLines.map((exp, idx) => (
                    <div key={idx} className="grid grid-cols-[100px_130px_1fr_90px_auto] gap-2 items-center">
                      <Input
                        type="date"
                        value={exp.date}
                        onChange={(e) => updateExpenseLine(idx, { date: e.target.value })}
                        className="h-8 text-xs"
                      />
                      <Select value={exp.category} onValueChange={(v) => updateExpenseLine(idx, { category: v })}>
                        <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {EXPENSE_CATEGORIES.map((c) => (
                            <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Input
                        placeholder="Description *"
                        value={exp.description}
                        onChange={(e) => updateExpenseLine(idx, { description: e.target.value })}
                        className="h-8 text-xs"
                      />
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="Amount"
                        value={exp.amount}
                        onChange={(e) => updateExpenseLine(idx, { amount: e.target.value })}
                        className="h-8 text-xs"
                      />
                      <Button type="button" variant="ghost" size="sm" className="h-8 w-8 p-0 text-red-400 hover:text-red-600" onClick={() => removeExpenseLine(idx)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                  {expenseLines.length > 0 && (
                    <div className="flex justify-end pt-1 border-t text-xs font-medium text-amber-700">
                      Total: {activeTimesheetContract?.currency || 'AUD'} {totalExpenses.toFixed(2)}
                    </div>
                  )}
                </div>
              )}
              <Button type="button" variant="outline" size="sm" onClick={addExpenseLine} className="text-xs">
                <Plus className="h-3 w-3 mr-1" />Add Expense
              </Button>
            </div>
          )}
        </div>

        {/* Notes */}
        <FormField control={form.control} name="notes" render={({ field }) => (
          <FormItem>
            <FormLabel>Notes (Optional)</FormLabel>
            <FormControl>
              <Textarea placeholder="Additional notes about this timesheet..." {...field} rows={2} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )} />

        <div className="flex justify-end flex-wrap gap-2 pt-2">
          <Button type="button" variant="outline" onClick={closeTimesheetDialog}>Cancel</Button>
          {/* Every role can save without submitting and come back to the draft from the list. */}
          <Button
            type="submit"
            variant="outline"
            disabled={createTimesheetMutation.isPending || updateTimesheetMutation.isPending}
            onClick={() => { submitAfterCreateRef.current = false; }}
            data-testid="button-save-draft"
          >
            <Save className="mr-2 h-4 w-4" />
            {isEditing ? 'Save Draft' : 'Save as Draft'}
          </Button>
          <Button
            type="submit"
            disabled={createTimesheetMutation.isPending || updateTimesheetMutation.isPending}
            onClick={() => { submitAfterCreateRef.current = true; }}
            className="bg-green-600 hover:bg-green-700"
            data-testid="button-submit-timesheet"
          >
            <CheckCircle className="mr-2 h-4 w-4" />
            {isWorker || isEditing ? 'Submit for Approval' : 'Create & Submit'}
          </Button>
        </div>
      </form>
    </Form>
  );

  // ── Contract Summary Panel (shown above the suggested periods in create dialogs) ──
  const ContractSummaryPanel = ({ contract }: { contract: any }) => {
    if (!contract) return null;
    const titleCase = (s?: string | null) =>
      s ? String(s).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '—';
    const contractLabel = contract.contractName
      || contract.customRoleTitle
      || contract.roleTitle?.title
      || contract.roleTitle?.name
      || 'Contract';
    const roleLabel = contract.customRoleTitle || contract.roleTitle?.title || contract.roleTitle?.name || titleCase(contract.employmentType);
    const fmt = (d: string | Date | null | undefined) =>
      d ? new Date(d).toLocaleDateString('en-AU', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
    const startEnd = `${fmt(contract.startDate)} – ${contract.endDate ? fmt(contract.endDate) : 'Ongoing'}`;
    const paymentSchedule = contract.paymentScheduleType === 'days_after'
      ? `${contract.paymentDaysAfterPeriod ?? '—'} day${contract.paymentDaysAfterPeriod === 1 ? '' : 's'} after period end`
      : contract.paymentDay
        ? `On ${contract.paymentDay}`
        : '—';
    const customerName = contract.customerBusiness?.name || contract.clientName || null;

    return (
      <div className="rounded-lg border border-primary-100 bg-primary-50/40 p-4 mb-4">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-primary-100/60">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-primary-700/80">Contract</div>
            <div className="text-sm font-semibold text-secondary-900 truncate" title={contractLabel}>{contractLabel}</div>
            <div className="text-xs text-secondary-600 truncate">{roleLabel} · {titleCase(contract.employmentType)}</div>
          </div>
          {contract.country?.name && (
            <span className="text-[11px] font-medium text-secondary-700 bg-white border border-secondary-200 rounded-full px-2 py-0.5 inline-flex items-center gap-1 flex-shrink-0">
              <Globe className="h-3 w-3" />{contract.country.name}
            </span>
          )}
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 mt-3 text-xs">
          <div>
            <dt className="text-secondary-500 uppercase tracking-wide text-[10px]">Worker Rate</dt>
            <dd className="font-medium text-secondary-900">
              {contract.rateStructure === 'multiple'
                ? `Multiple rates`
                : `${contract.currency || ''} ${contract.rate ? parseFloat(contract.rate).toLocaleString() : '—'} / ${contract.rateType || ''}`}
            </dd>
          </div>
          <div>
            <dt className="text-secondary-500 uppercase tracking-wide text-[10px]">Contract Dates</dt>
            <dd className="font-medium text-secondary-900">{startEnd}</dd>
          </div>
          {contract.timesheetFrequency && (
            <div>
              <dt className="text-secondary-500 uppercase tracking-wide text-[10px]">Timesheet Frequency</dt>
              <dd className="font-medium text-secondary-900">{titleCase(contract.timesheetFrequency)}</dd>
            </div>
          )}
          {contract.timesheetCalculationMethod && (
            <div>
              <dt className="text-secondary-500 uppercase tracking-wide text-[10px]">Calculation Method</dt>
              <dd className="font-medium text-secondary-900">{titleCase(contract.timesheetCalculationMethod)}</dd>
            </div>
          )}
          {contract.paymentScheduleType && (
            <div>
              <dt className="text-secondary-500 uppercase tracking-wide text-[10px]">Payment Schedule</dt>
              <dd className="font-medium text-secondary-900">{paymentSchedule}</dd>
            </div>
          )}
          {contract.timesheetApproverRole && (
            <div>
              <dt className="text-secondary-500 uppercase tracking-wide text-[10px]">Approved By</dt>
              <dd className="font-medium text-secondary-900">{titleCase(contract.timesheetApproverRole)}</dd>
            </div>
          )}
          {contract.noticePeriodDays != null && (
            <div>
              <dt className="text-secondary-500 uppercase tracking-wide text-[10px]">Notice Period</dt>
              <dd className="font-medium text-secondary-900">{contract.noticePeriodDays} day{contract.noticePeriodDays === 1 ? '' : 's'}</dd>
            </div>
          )}
          {customerName && (
            <div className="col-span-2">
              <dt className="text-secondary-500 uppercase tracking-wide text-[10px]">Host / Customer</dt>
              <dd className="font-medium text-secondary-900 truncate">{customerName}</dd>
            </div>
          )}
        </dl>
      </div>
    );
  };

  // ── Timesheet Card (grid mode) ─────────────────────────────────────────────

  const TimesheetCard = ({ timesheet, provided = false }: { timesheet: any; provided?: boolean }) => {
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
  };

  // ── List row (list mode) ───────────────────────────────────────────────────

  const TimesheetRow = ({ timesheet }: { timesheet: any }) => {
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
  };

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

                {renderSuggestedPeriods()}

                {createFormContent}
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
                    {renderSuggestedPeriods()}
                    {createFormContent}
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
          const ownList = filteredTimesheets.length === 0 ? (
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
              {filteredTimesheets.map((t: any) => <TimesheetRow key={t.id} timesheet={t} />)}
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredTimesheets.map((t: any) => <TimesheetCard key={t.id} timesheet={t} />)}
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
                    {providedTimesheets.map((t: any) => <TimesheetCard key={`provided-${t.id}`} timesheet={t} provided />)}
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

// ── Expenses viewer (shown in expanded card) ──────────────────────────────────

function TimesheetExpensesView({ timesheetId }: { timesheetId: string }) {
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
