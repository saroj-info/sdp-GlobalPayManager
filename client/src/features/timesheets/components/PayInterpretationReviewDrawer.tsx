import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Edit3,
  Info,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Scale,
  Trash2,
} from "lucide-react";
import { extractApiErrorMessage } from "@/lib/apiError";

interface EditableLine {
  id?: string;
  timesheetEntryId?: string | null;
  workDate: string;
  lineType: "earnings" | "allowance" | "top_up" | "adjustment";
  payCode: string;
  payCategory: string;
  units: string;
  unitType: "hours" | "days" | "fixed";
  baseRate: string;
  multiplier: string;
  effectiveRate: string;
  amount: string;
  ruleExplanation: string;
  clauseReference: string;
  isManualOverride: boolean;
  overrideNote: string;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Either pass interpretationId OR timesheetId to open */
  interpretationId?: string | null;
  timesheetId?: string | null;
  /** Optional queue navigation for stepping through 15-20+ timesheets */
  queuePosition?: { index: number; total: number } | null;
  onPrev?: () => void;
  onNext?: () => void;
  onConfirmedOrUpdated?: () => void;
}

const fmtCurrency = (n: number | string | null | undefined, currency = "AUD") => {
  const num = Number(n ?? 0);
  try {
    return new Intl.NumberFormat("en-AU", { style: "currency", currency }).format(
      Number.isFinite(num) ? num : 0,
    );
  } catch {
    return `${currency} ${(Number.isFinite(num) ? num : 0).toFixed(2)}`;
  }
};

const fmtDate = (d: any) => {
  if (!d) return "—";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return String(d).slice(0, 10);
  return dt.toLocaleDateString("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const fmtShortDate = (d: any) => {
  if (!d) return "Period";
  const iso = String(d).slice(0, 10);
  const dt = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
};

export function InterpretationStatusBadge({
  status,
  hasShortfall,
  shortfallAmount,
}: {
  status: string;
  hasShortfall?: boolean;
  shortfallAmount?: string | number;
}) {
  if (status === "approved") {
    return (
      <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-200 hover:bg-emerald-100">
        Confirmed · Payroll Ready
      </Badge>
    );
  }
  if (hasShortfall) {
    const sf = Number(shortfallAmount ?? 0);
    return (
      <Badge className="bg-red-100 text-red-800 border border-red-200 hover:bg-red-100">
        Shortfall{sf > 0 ? ` (${fmtCurrency(sf)})` : ""}
      </Badge>
    );
  }
  if (status === "failed") {
    return (
      <Badge className="bg-red-100 text-red-800 border border-red-200 hover:bg-red-100">
        Did Not Run · Re-run
      </Badge>
    );
  }
  if (status === "incomplete_rules") {
    return (
      <Badge className="bg-amber-100 text-amber-800 border border-amber-200 hover:bg-amber-100">
        Incomplete Rules
      </Badge>
    );
  }
  if (status === "calculation_complete") {
    return (
      <Badge className="bg-blue-100 text-blue-800 border border-blue-200 hover:bg-blue-100">
        Ready to Confirm
      </Badge>
    );
  }
  return (
    <Badge className="bg-amber-100 text-amber-800 border border-amber-200 hover:bg-amber-100">
      Needs Review
    </Badge>
  );
}

export function PayInterpretationReviewDrawer({
  open,
  onOpenChange,
  interpretationId,
  timesheetId,
  queuePosition,
  onPrev,
  onNext,
  onConfirmedOrUpdated,
}: Props) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [showBreakdown, setShowBreakdown] = useState(true);
  const { user } = useAuth();
  // The server refuses every change from anyone else (business users may read their own).
  const canReview = (user as any)?.userType === "sdp_internal";
  const [editMode, setEditMode] = useState(false);
  const [editableLines, setEditableLines] = useState<EditableLine[]>([]);
  const [overrideReason, setOverrideReason] = useState("");

  const endpoint = interpretationId
    ? `/api/pay-interpretations/${interpretationId}`
    : timesheetId
      ? `/api/pay-interpretations/timesheet/${timesheetId}`
      : null;

  const { data, isLoading, error, refetch } = useQuery<any>({
    queryKey: ["pay-interpretation-detail", endpoint],
    queryFn: async () => {
      if (!endpoint) return null;
      const res = await apiRequest("GET", endpoint);
      return res.json();
    },
    enabled: open && Boolean(endpoint),
  });

  const interp = data?.interpretation;
  const timesheet = data?.timesheet;
  const contract = data?.contract;
  const worker = data?.worker;
  const business = data?.business;
  const lines: any[] = data?.lines || [];
  const entries: any[] = data?.entries || [];

  // Reset local edit state whenever we switch to a different interpretation
  useEffect(() => {
    setEditMode(false);
    setOverrideReason(interp?.overrideReason || "");
    if (Array.isArray(lines)) {
      setEditableLines(
        lines.map((l) => ({
          id: l.id,
          timesheetEntryId: l.timesheetEntryId ?? null,
          workDate: l.workDate || "",
          lineType: l.lineType || "earnings",
          payCode: l.payCode || "ORDINARY",
          payCategory: l.payCategory || "Ordinary hours",
          units: String(Number(l.units ?? 0)),
          unitType: l.unitType || "hours",
          baseRate: String(Number(l.baseRate ?? 0)),
          multiplier: String(Number(l.multiplier ?? 1)),
          effectiveRate: String(Number(l.effectiveRate ?? 0)),
          amount: String(Number(l.amount ?? 0).toFixed(2)),
          ruleExplanation: l.ruleExplanation || "",
          clauseReference: l.clauseReference || "",
          isManualOverride: Boolean(l.isManualOverride),
          overrideNote: l.overrideNote || "",
        })),
      );
    }
  }, [interp?.id, lines.length]);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["pay-interpretation-detail"] });
    queryClient.invalidateQueries({ queryKey: ["/api/pay-interpretations"] });
    queryClient.invalidateQueries({ queryKey: ["/api/timesheets/list"] });
    queryClient.invalidateQueries({ queryKey: ["/api/sdp-invoices"] });
    onConfirmedOrUpdated?.();
  };

  const saveOverridesMutation = useMutation({
    mutationFn: async () => {
      if (!interp?.id) throw new Error("No interpretation loaded");
      const res = await apiRequest("PUT", `/api/pay-interpretations/${interp.id}/lines`, {
        overrideReason: overrideReason.trim(),
        lines: editableLines.map((l) => ({
          id: l.id,
          timesheetEntryId: l.timesheetEntryId ?? null,
          workDate: l.workDate.trim() || null,
          lineType: l.lineType,
          payCode: l.payCode.trim() || "ADJUSTMENT",
          payCategory: l.payCategory.trim() || "Manual Adjustment",
          units: Number(l.units) || 0,
          unitType: l.unitType,
          baseRate: Number(l.baseRate) || 0,
          multiplier: Number(l.multiplier) || 1,
          effectiveRate: Number(l.effectiveRate) || 0,
          amount: Number(l.amount) || 0,
          ruleExplanation: l.ruleExplanation || null,
          clauseReference: l.clauseReference || null,
          isManualOverride: true,
          overrideNote: l.overrideNote || null,
        })),
      });
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Overrides saved", description: "Pay interpretation totals updated." });
      setEditMode(false);
      invalidateAll();
      refetch();
    },
    onError: (err: any) => {
      toast({
        title: "Could not save overrides",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    },
  });

  const resetMutation = useMutation({
    mutationFn: async () => {
      if (!interp?.id) throw new Error("No interpretation loaded");
      const res = await apiRequest("POST", `/api/pay-interpretations/${interp.id}/reset`, {});
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Reset to engine calculation", description: "Manual edits cleared." });
      setEditMode(false);
      invalidateAll();
      refetch();
    },
    onError: (err: any) => {
      toast({
        title: "Reset failed",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    },
  });

  const confirmMutation = useMutation({
    mutationFn: async () => {
      if (!interp?.id) throw new Error("No interpretation loaded");
      const res = await apiRequest("POST", `/api/pay-interpretations/${interp.id}/confirm`, {});
      return res.json();
    },
    onSuccess: (updated: any) => {
      const invoiced = updated?.interpretation?.invoicingStatus === "triggered";
      toast({
        title: "Interpretation confirmed",
        description: invoiced
          ? "Marked Payroll-Ready and auto-invoices have been released."
          : "Marked Payroll-Ready.",
      });
      invalidateAll();
      refetch();
    },
    onError: (err: any) => {
      toast({
        title: "Confirmation failed",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    },
  });

  const updateEditableLine = (idx: number, patch: Partial<EditableLine>) => {
    setEditableLines((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, ...patch, isManualOverride: true };
        const units = Number(next.units) || 0;
        const base = Number(next.baseRate) || 0;
        const mult = Number(next.multiplier) || 1;
        if (patch.baseRate !== undefined || patch.multiplier !== undefined) {
          const eff = base * mult;
          next.effectiveRate = eff.toFixed(4);
          next.amount = (next.unitType === "fixed" ? eff : units * eff).toFixed(2);
        } else if (patch.units !== undefined || patch.effectiveRate !== undefined) {
          const eff = Number(next.effectiveRate) || 0;
          next.amount = (next.unitType === "fixed" ? eff : units * eff).toFixed(2);
        }
        return next;
      }),
    );
  };

  const addManualLine = () => {
    setEditableLines((prev) => [
      ...prev,
      {
        timesheetEntryId: null,
        workDate: "",
        lineType: "allowance",
        payCode: "MANUAL_ALLOWANCE",
        payCategory: "Allowance / Adjustment",
        units: "1",
        unitType: "fixed",
        baseRate: "0",
        multiplier: "1",
        effectiveRate: "0",
        amount: "0.00",
        ruleExplanation: "Added manually by reviewer",
        clauseReference: "",
        isManualOverride: true,
        overrideNote: "",
      },
    ]);
  };

  const editPreviewTotal = useMemo(() => {
    return editableLines.reduce((sum, l) => sum + (Number(l.amount) || 0), 0);
  }, [editableLines]);

  const currency = interp?.currency || contract?.currency || "AUD";
  const isLocked = interp?.invoicingStatus === "triggered";
  const isConfirmed = interp?.status === "approved";
  const isNegotiated = interp?.rateMode === "negotiated_flat_rate";
  const warnings: string[] = Array.isArray(interp?.warnings) ? interp.warnings : [];
  const explanationSummary: string[] = Array.isArray(interp?.assumptions?.explanationSummary)
    ? interp.assumptions.explanationSummary
    : [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl w-[96vw] max-h-[92vh] flex flex-col p-0 gap-0 overflow-hidden">
        {/* Top Header */}
        <DialogHeader className="px-6 py-4 border-b bg-slate-50/70 shrink-0">
          <div className="flex flex-wrap items-start justify-between gap-3 pr-6">
            <div>
              <DialogTitle className="text-lg flex items-center gap-2 flex-wrap">
                <Scale className="h-5 w-5 text-blue-600" />
                <span>
                  {worker ? `${worker.firstName} ${worker.lastName}` : "Pay Interpretation Review"}
                </span>
                {interp && (
                  <InterpretationStatusBadge
                    status={interp.status}
                    hasShortfall={interp.hasShortfall}
                    shortfallAmount={interp.shortfallAmount}
                  />
                )}
                {interp?.invoicingStatus === "held_pending_confirmation" && (
                  <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800 gap-1">
                    <Lock className="h-3 w-3" /> Auto-Invoice Held
                  </Badge>
                )}
                {interp?.invoicingStatus === "triggered" && (
                  <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-800">
                    Invoice Released
                  </Badge>
                )}
              </DialogTitle>
              <DialogDescription className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                {business?.name && <span>Business: <strong>{business.name}</strong></span>}
                {interp && (
                  <>
                    <span>
                      Period: <strong>{fmtShortDate(interp.periodStart)} – {fmtShortDate(interp.periodEnd)}</strong>
                    </span>
                    <span>
                      Instrument: <strong>{interp.instrumentCode || "—"}</strong>
                      {interp.classificationName ? ` · ${interp.classificationName}` : ""}
                    </span>
                    {interp.jurisdiction && <span>State: <strong>{interp.jurisdiction}</strong></span>}
                    <span>
                      Mode: <strong>{isNegotiated ? "Negotiated Flat Rate" : "Standard Award / EBA"}</strong>
                    </span>
                  </>
                )}
              </DialogDescription>
            </div>
            {queuePosition && (
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="font-medium">
                  {queuePosition.index + 1} of {queuePosition.total}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2"
                  disabled={!onPrev || queuePosition.index <= 0}
                  onClick={onPrev}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2"
                  disabled={!onNext || queuePosition.index >= queuePosition.total - 1}
                  onClick={onNext}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
        </DialogHeader>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {isLoading && (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading timesheet and pay interpretation...
            </div>
          )}

          {error && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>{extractApiErrorMessage(error)}</AlertDescription>
            </Alert>
          )}

          {interp && (
            <>
              {/* Summary Metrics Strip */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-lg border bg-white p-3">
                  <div className="text-xs text-muted-foreground">Total Hours</div>
                  <div className="text-lg font-semibold mt-0.5">
                    {Number(interp.totalHours || 0).toFixed(2)}h
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {entries.length} timesheet {entries.length === 1 ? "entry" : "entries"}
                  </div>
                </div>

                <div className="rounded-lg border bg-white p-3">
                  <div className="text-xs text-muted-foreground">
                    {isNegotiated ? "Award Minimum (ex super)" : "Interpreted Award Pay"}
                  </div>
                  <div className="text-lg font-semibold mt-0.5">
                    {fmtCurrency(interp.interpretedPayTotal, currency)}
                  </div>
                  {interp.hasManualOverrides && (
                    <div className="text-[11px] text-amber-700">
                      Engine original: {fmtCurrency(interp.engineInterpretedTotal, currency)}
                    </div>
                  )}
                </div>

                <div className="rounded-lg border bg-white p-3">
                  <div className="text-xs text-muted-foreground">
                    {isNegotiated ? "Negotiated Wage (ex super)" : "Variance / Top-Up"}
                  </div>
                  <div className="text-lg font-semibold mt-0.5">
                    {isNegotiated
                      ? fmtCurrency(interp.contractPayTotal, currency)
                      : fmtCurrency(interp.topUpAmount, currency)}
                  </div>
                  {isNegotiated && (
                    <div
                      className={`text-[11px] font-medium ${
                        Number(interp.shortfallAmount) > 0 ? "text-red-600" : "text-emerald-700"
                      }`}
                    >
                      {Number(interp.shortfallAmount) > 0
                        ? `Shortfall: ${fmtCurrency(interp.shortfallAmount, currency)} (top-up required)`
                        : `Headroom: +${fmtCurrency(interp.varianceAmount, currency)}`}
                    </div>
                  )}
                </div>

                <div className="rounded-lg border bg-blue-50/60 border-blue-200 p-3">
                  <div className="text-xs text-blue-900 font-medium">Payroll-Ready Gross (ex super)</div>
                  <div className="text-lg font-bold text-blue-900 mt-0.5">
                    {fmtCurrency(editMode ? editPreviewTotal : interp.payableTotal, currency)}
                  </div>
                  <div className="text-[11px] text-blue-700">
                    Excludes super &amp; reimbursements
                  </div>
                </div>
              </div>

              {/* Warnings / Shortfall Alert */}
              {warnings.length > 0 && (
                <Alert
                  className={
                    interp.hasShortfall
                      ? "border-red-300 bg-red-50 text-red-900"
                      : "border-amber-300 bg-amber-50 text-amber-900"
                  }
                >
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>
                    <ul className="list-disc pl-4 space-y-1 text-xs">
                      {warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              )}

              {/* Override Audit Trail Banner */}
              {interp.hasManualOverrides && interp.overrideReason && (
                <div className="rounded-md border border-blue-200 bg-blue-50/50 px-3 py-2 text-xs text-blue-900 flex items-center justify-between gap-2">
                  <div>
                    <strong>Manual override applied:</strong> {interp.overrideReason}
                  </div>
                  {canReview && !isLocked && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs text-blue-800 hover:bg-blue-100"
                      disabled={resetMutation.isPending}
                      onClick={() => resetMutation.mutate()}
                    >
                      <RotateCcw className="h-3.5 w-3.5 mr-1" />
                      Reset to Engine
                    </Button>
                  )}
                </div>
              )}

              {/* Side-by-side Split View: Timesheet Entries (Left) + Award Interpretation (Right) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* LEFT: Source Timesheet */}
                <div className="lg:col-span-4 rounded-lg border bg-white overflow-hidden">
                  <div className="px-3.5 py-2.5 border-b bg-slate-50 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-sm font-medium">
                      <Clock className="h-4 w-4 text-slate-600" />
                      Worker Timesheet
                    </div>
                    <Badge variant="outline" className="text-[11px] capitalize">
                      {timesheet?.status || "—"}
                    </Badge>
                  </div>
                  <div className="divide-y max-h-[420px] overflow-y-auto">
                    {entries.length === 0 ? (
                      <div className="p-4 text-xs text-muted-foreground text-center">
                        No daily entries recorded on this timesheet.
                      </div>
                    ) : (
                      entries.map((entry: any) => (
                        <div key={entry.id} className="px-3.5 py-2.5 text-xs space-y-0.5">
                          <div className="flex items-center justify-between">
                            <span className="font-medium">{fmtDate(entry.date)}</span>
                            <span className="font-semibold text-slate-900">
                              {Number(entry.hoursWorked || 0).toFixed(2)}h
                            </span>
                          </div>
                          <div className="text-muted-foreground flex items-center justify-between">
                            <span>
                              {entry.startTime && entry.endTime
                                ? `${String(entry.startTime).slice(0, 5)} – ${String(entry.endTime).slice(0, 5)}`
                                : "Start/end times not logged"}
                            </span>
                            {Number(entry.breakHours || 0) > 0 && (
                              <span>Break: {Math.round(Number(entry.breakHours) * 60)}m</span>
                            )}
                          </div>
                          {entry.description && (
                            <div className="text-[11px] text-slate-500 italic">{entry.description}</div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* RIGHT: Interpreted Pay Lines + Transparent Calculation Breakdown */}
                <div className="lg:col-span-8 space-y-3">
                  {/* How this was calculated */}
                  {explanationSummary.length > 0 && (
                    <div className="rounded-lg border bg-slate-50/70">
                      <button
                        type="button"
                        onClick={() => setShowBreakdown((v) => !v)}
                        className="w-full px-3.5 py-2 flex items-center justify-between text-xs font-medium text-slate-700 hover:bg-slate-100/60"
                      >
                        <span className="flex items-center gap-1.5">
                          <Info className="h-3.5 w-3.5 text-blue-600" />
                          How this was calculated ({interp.instrumentCode || interp.countryCode})
                        </span>
                        {showBreakdown ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>
                      {showBreakdown && (
                        <div className="px-3.5 pb-3 pt-1 border-t space-y-1 text-xs text-slate-600">
                          {explanationSummary.map((line, i) => (
                            <div key={i} className="flex items-start gap-1.5">
                              <span className="text-blue-600 mt-0.5">•</span>
                              <span>{line}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Interpreted Pay Lines Table */}
                  <div className="rounded-lg border bg-white overflow-hidden">
                    <div className="px-3.5 py-2.5 border-b bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-medium">
                        {interp.rateMode === "negotiated_flat_rate"
                          ? "Award Comparison (what the award would have paid)"
                          : "Interpreted Pay Lines (Payroll-Ready)"}
                      </div>
                      <div className="flex items-center gap-2">
                        {canReview && !isLocked && !editMode && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => setEditMode(true)}
                          >
                            <Edit3 className="h-3.5 w-3.5 mr-1" />
                            Edit / Override Lines
                          </Button>
                        )}
                        {editMode && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              onClick={addManualLine}
                            >
                              <Plus className="h-3.5 w-3.5 mr-1" />
                              Add Line
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 text-xs"
                              onClick={() => setEditMode(false)}
                            >
                              Cancel
                            </Button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className="text-xs">
                            <TableHead className="w-[105px]">Date</TableHead>
                            <TableHead>Pay Category &amp; Rule</TableHead>
                            <TableHead className="text-right w-[75px]">Units</TableHead>
                            <TableHead className="text-right w-[80px]">Mult.</TableHead>
                            <TableHead className="text-right w-[90px]">Rate</TableHead>
                            <TableHead className="text-right w-[95px]">Amount</TableHead>
                            {editMode && <TableHead className="w-[40px]" />}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {editMode ? (
                            editableLines.map((row, idx) => (
                              <TableRow key={idx} className="text-xs align-top">
                                <TableCell className="p-2">
                                  <Input
                                    value={row.workDate}
                                    onChange={(e) =>
                                      updateEditableLine(idx, { workDate: e.target.value })
                                    }
                                    placeholder="YYYY-MM-DD"
                                    className="h-7 text-xs px-1.5"
                                  />
                                </TableCell>
                                <TableCell className="p-2 space-y-1">
                                  <div className="flex gap-1">
                                    <Input
                                      value={row.payCategory}
                                      onChange={(e) =>
                                        updateEditableLine(idx, { payCategory: e.target.value })
                                      }
                                      className="h-7 text-xs px-1.5"
                                    />
                                    <Select
                                      value={row.lineType}
                                      onValueChange={(v: any) =>
                                        updateEditableLine(idx, { lineType: v })
                                      }
                                    >
                                      <SelectTrigger className="h-7 text-xs w-[105px]">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="earnings">Earnings</SelectItem>
                                        <SelectItem value="allowance">Allowance</SelectItem>
                                        <SelectItem value="top_up">Top-Up</SelectItem>
                                        <SelectItem value="adjustment">Adjustment</SelectItem>
                                      </SelectContent>
                                    </Select>
                                  </div>
                                  <Input
                                    value={row.overrideNote}
                                    onChange={(e) =>
                                      updateEditableLine(idx, { overrideNote: e.target.value })
                                    }
                                    placeholder="Optional line note..."
                                    className="h-6 text-[11px] px-1.5"
                                  />
                                </TableCell>
                                <TableCell className="p-2">
                                  <Input
                                    type="number"
                                    step="0.25"
                                    value={row.units}
                                    onChange={(e) =>
                                      updateEditableLine(idx, { units: e.target.value })
                                    }
                                    className="h-7 text-xs text-right px-1.5"
                                  />
                                </TableCell>
                                <TableCell className="p-2">
                                  <Input
                                    type="number"
                                    step="0.05"
                                    value={row.multiplier}
                                    onChange={(e) =>
                                      updateEditableLine(idx, { multiplier: e.target.value })
                                    }
                                    className="h-7 text-xs text-right px-1.5"
                                  />
                                </TableCell>
                                <TableCell className="p-2">
                                  <Input
                                    type="number"
                                    step="0.01"
                                    value={row.effectiveRate}
                                    onChange={(e) =>
                                      updateEditableLine(idx, { effectiveRate: e.target.value })
                                    }
                                    className="h-7 text-xs text-right px-1.5"
                                  />
                                </TableCell>
                                <TableCell className="p-2">
                                  <Input
                                    type="number"
                                    step="0.01"
                                    value={row.amount}
                                    onChange={(e) =>
                                      updateEditableLine(idx, { amount: e.target.value })
                                    }
                                    className="h-7 text-xs text-right px-1.5 font-medium"
                                  />
                                </TableCell>
                                <TableCell className="p-2">
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    className="h-7 w-7 text-red-600"
                                    disabled={editableLines.length <= 1}
                                    onClick={() =>
                                      setEditableLines((prev) => prev.filter((_, i) => i !== idx))
                                    }
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </TableCell>
                              </TableRow>
                            ))
                          ) : lines.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={6} className="text-center text-xs text-muted-foreground py-6">
                                No pay lines calculated yet.
                              </TableCell>
                            </TableRow>
                          ) : (
                            lines.map((line: any) => (
                              <TableRow
                                key={line.id}
                                className={`text-xs ${line.lineType === "top_up" ? "bg-red-50/60" : ""}`}
                              >
                                <TableCell className="font-medium whitespace-nowrap">
                                  {fmtShortDate(line.workDate)}
                                </TableCell>
                                <TableCell>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-medium">{line.payCategory}</span>
                                    {line.lineType === "top_up" && (
                                      <Badge className="text-[10px] bg-red-100 text-red-800 hover:bg-red-100">
                                        Top-Up
                                      </Badge>
                                    )}
                                    {line.isManualOverride && (
                                      <Badge variant="outline" className="text-[10px] border-blue-300 text-blue-700">
                                        Edited
                                      </Badge>
                                    )}
                                  </div>
                                  {line.ruleExplanation && (
                                    <div className="text-[11px] text-muted-foreground mt-0.5">
                                      {line.ruleExplanation}
                                    </div>
                                  )}
                                  {line.overrideNote && (
                                    <div className="text-[11px] text-blue-700 mt-0.5">
                                      Note: {line.overrideNote}
                                    </div>
                                  )}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {line.unitType === "fixed"
                                    ? "Fixed"
                                    : `${Number(line.units || 0).toFixed(2)}h`}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {line.unitType === "fixed"
                                    ? "—"
                                    : `${Math.round(Number(line.multiplier || 1) * 100)}%`}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {fmtCurrency(line.effectiveRate, currency)}
                                </TableCell>
                                <TableCell className="text-right font-semibold tabular-nums">
                                  {fmtCurrency(line.amount, currency)}
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>

                    {/* Override Reason Box (when editing) */}
                    {editMode && (
                      <div className="p-3.5 border-t bg-slate-50 space-y-2">
                        <Label className="text-xs font-medium">
                          Reason for override (saved in audit trail) <span className="text-red-500">*</span>
                        </Label>
                        <Textarea
                          value={overrideReason}
                          onChange={(e) => setOverrideReason(e.target.value)}
                          placeholder="e.g. Shift was overtime under EBA clause 18.2, or added tool allowance"
                          rows={2}
                          className="text-xs bg-white"
                        />
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setEditMode(false)}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={!overrideReason.trim() || saveOverridesMutation.isPending}
                            onClick={() => saveOverridesMutation.mutate()}
                          >
                            <Save className="h-3.5 w-3.5 mr-1.5" />
                            {saveOverridesMutation.isPending ? "Saving..." : "Save Override"}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer Action Bar */}
        <div className="px-6 py-3 border-t bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {isConfirmed ? (
              <span className="flex items-center gap-1.5 text-emerald-700 font-medium">
                <CheckCircle2 className="h-4 w-4" />
                Confirmed &amp; ready for Payroll
              </span>
            ) : interp?.invoicingStatus === "held_pending_confirmation" ? (
              <span className="flex items-center gap-1.5 text-amber-800">
                <Lock className="h-3.5 w-3.5" />
                Auto-invoicing is paused until {canReview ? "you confirm" : "SDP confirms"} this interpretation.
              </span>
            ) : !canReview ? (
              <span>SDP reviews and confirms these pay lines.</span>
            ) : (
              <span>Confirm to mark these pay lines ready for Payroll.</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {canReview && !isLocked && !editMode && interp && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={resetMutation.isPending}
                onClick={() => resetMutation.mutate()}
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                Re-run Engine
              </Button>
            )}

            {canReview && !isConfirmed && !editMode && interp && (
              <Button
                type="button"
                size="sm"
                className="bg-blue-600 hover:bg-blue-700 text-white"
                disabled={confirmMutation.isPending || timesheet?.status !== "approved"}
                onClick={() => confirmMutation.mutate()}
              >
                <CheckCircle2 className="h-4 w-4 mr-1.5" />
                {confirmMutation.isPending
                  ? "Confirming..."
                  : interp.invoicingStatus === "held_pending_confirmation"
                    ? "Confirm & Release Auto-Invoice"
                    : "Confirm for Payroll"}
                <ArrowRight className="h-3.5 w-3.5 ml-1" />
              </Button>
            )}

            {isConfirmed && onNext && queuePosition && queuePosition.index < queuePosition.total - 1 && (
              <Button type="button" size="sm" onClick={onNext}>
                Next Timesheet
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
