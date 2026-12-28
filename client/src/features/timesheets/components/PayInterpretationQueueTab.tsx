import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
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
import { canBulkConfirm } from "@shared/payInterpretation";
import {
  InterpretationStatusBadge,
  PayInterpretationReviewDrawer,
} from "./PayInterpretationReviewDrawer";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  Eye,
  Lock,
  Scale,
  Search,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { extractApiErrorMessage } from "@/lib/apiError";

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

const fmtShortDate = (d: any) => {
  if (!d) return "—";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return String(d).slice(0, 10);
  return dt.toLocaleDateString("en-AU", { day: "numeric", month: "short" });
};

export function PayInterpretationQueueTab() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  // Only SDP confirms or changes an interpretation; a business reads its own.
  const canReview = (user as any)?.userType === "sdp_internal";

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [countryFilter, setCountryFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const queryParams = useMemo(() => {
    const p = new URLSearchParams();
    p.set("page", "1");
    p.set("pageSize", "50");
    if (statusFilter !== "all") p.set("status", statusFilter);
    if (countryFilter !== "all") p.set("countryCode", countryFilter);
    if (search.trim()) p.set("search", search.trim());
    return p.toString();
  }, [statusFilter, countryFilter, search]);

  const { data, isLoading } = useQuery<any>({
    queryKey: ["/api/pay-interpretations", queryParams],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/pay-interpretations?${queryParams}`);
      return res.json();
    },
  });

  const items: any[] = data?.items || [];
  const kpis = data?.kpis || {
    total: 0,
    awaitingReview: 0,
    shortfallsAndWarnings: 0,
    readyToConfirm: 0,
    confirmedPayrollReady: 0,
    heldInvoices: 0,
  };

  // Only rows without a shortfall or a warning can be bulk-selected; the server applies the same rule
  const selectableIds = useMemo(
    () =>
      items
        .filter((row) => canReview && canBulkConfirm(row))
        .map((row) => row.id),
    [items, canReview],
  );

  const allCleanSelected =
    selectableIds.length > 0 && selectableIds.every((id) => selectedIds.has(id));

  const toggleSelectAllClean = () => {
    if (allCleanSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(selectableIds));
    }
  };

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const bulkConfirmMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      const res = await apiRequest("POST", "/api/pay-interpretations/bulk-confirm", {
        interpretationIds: ids,
      });
      return res.json();
    },
    onSuccess: (res: any) => {
      const skippedMsg =
        res.skipped?.length > 0 ? ` (${res.skipped.length} skipped for individual review)` : "";
      toast({
        title: `Confirmed ${res.confirmedCount} interpretation${res.confirmedCount === 1 ? "" : "s"}`,
        description: `Marked Payroll-Ready and released held auto-invoices${skippedMsg}.`,
      });
      setSelectedIds(new Set());
      queryClient.invalidateQueries({ queryKey: ["/api/pay-interpretations"] });
      queryClient.invalidateQueries({ queryKey: ["/api/timesheets/list"] });
      queryClient.invalidateQueries({ queryKey: ["/api/sdp-invoices"] });
    },
    onError: (err: any) => {
      toast({
        title: "Bulk confirmation failed",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    },
  });

  const handleExportPayrollCsv = async () => {
    try {
      const url = `/api/pay-interpretations/export/payroll-csv${
        countryFilter !== "all" ? `?countryCode=${encodeURIComponent(countryFilter)}` : ""
      }`;
      const res = await apiRequest("GET", url);
      const blob = await res.blob();
      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = dlUrl;
      a.download = `payroll-ready-lines-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(dlUrl);
    } catch (err: any) {
      toast({
        title: "Export failed",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    }
  };

  const activeItem = activeIndex !== null ? items[activeIndex] ?? null : null;

  return (
    <div className="space-y-4">
      {/* Workflow Pipeline Banner: Timesheets → Pay Interpretation → Invoices & Payroll */}
      <div className="rounded-lg border bg-gradient-to-r from-blue-50 via-white to-emerald-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-800 flex items-center gap-1.5">
            <Scale className="h-4 w-4 text-blue-600" />
            Timesheet to Payroll Pipeline:
          </span>
          <Badge variant="outline" className="bg-white">1. Timesheet Approved</Badge>
          <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
          <Badge className="bg-blue-600 text-white hover:bg-blue-600">
            2. Pay Interpretation &amp; Review
          </Badge>
          <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
          <Badge variant="outline" className="bg-emerald-50 border-emerald-200 text-emerald-800">
            3. Auto-Invoice Released &amp; Payroll Ready
          </Badge>
        </div>

        <div className="flex items-center gap-2">
          <Link href="/au-awards">
            <Button type="button" size="sm" variant="outline" className="h-8 text-xs bg-white">
              <SlidersHorizontal className="h-3.5 w-3.5 mr-1.5" />
              Manage Award Rules
            </Button>
          </Link>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 text-xs bg-white"
            disabled={kpis.confirmedPayrollReady === 0}
            onClick={handleExportPayrollCsv}
          >
            <Download className="h-3.5 w-3.5 mr-1.5" />
            Export Payroll-Ready CSV ({kpis.confirmedPayrollReady})
          </Button>
        </div>
      </div>

      {/* KPI Cards (Clickable quick filters) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card
          className={`cursor-pointer transition-colors ${
            statusFilter === "awaiting_review" ? "ring-2 ring-blue-500" : "hover:bg-slate-50/70"
          }`}
          onClick={() =>
            setStatusFilter((prev) => (prev === "awaiting_review" ? "all" : "awaiting_review"))
          }
        >
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Awaiting Review</div>
            <div className="text-2xl font-bold mt-1">{kpis.awaitingReview}</div>
            <div className="text-[11px] text-amber-700 mt-0.5">
              {kpis.heldInvoices} auto-invoice{kpis.heldInvoices === 1 ? "" : "s"} held
            </div>
          </CardContent>
        </Card>

        <Card
          className={`cursor-pointer transition-colors ${
            statusFilter === "shortfalls" ? "ring-2 ring-red-500" : "hover:bg-slate-50/70"
          }`}
          onClick={() =>
            setStatusFilter((prev) => (prev === "shortfalls" ? "all" : "shortfalls"))
          }
        >
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground flex items-center gap-1">
              <AlertTriangle className="h-3.5 w-3.5 text-red-500" />
              Shortfalls &amp; Warnings
            </div>
            <div className="text-2xl font-bold text-red-700 mt-1">
              {kpis.shortfallsAndWarnings}
            </div>
            <div className="text-[11px] text-muted-foreground mt-0.5">
              Require individual review
            </div>
          </CardContent>
        </Card>

        <Card
          className={`cursor-pointer transition-colors ${
            statusFilter === "calculation_complete" ? "ring-2 ring-blue-500" : "hover:bg-slate-50/70"
          }`}
          onClick={() =>
            setStatusFilter((prev) =>
              prev === "calculation_complete" ? "all" : "calculation_complete",
            )
          }
        >
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground flex items-center gap-1">
              <Sparkles className="h-3.5 w-3.5 text-blue-600" />
              Clean &amp; Ready to Confirm
            </div>
            <div className="text-2xl font-bold text-blue-700 mt-1">{kpis.readyToConfirm}</div>
            <div className="text-[11px] text-muted-foreground mt-0.5">
              Eligible for bulk confirm
            </div>
          </CardContent>
        </Card>

        <Card
          className={`cursor-pointer transition-colors ${
            statusFilter === "approved" ? "ring-2 ring-emerald-500" : "hover:bg-slate-50/70"
          }`}
          onClick={() =>
            setStatusFilter((prev) => (prev === "approved" ? "all" : "approved"))
          }
        >
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              Confirmed · Payroll Ready
            </div>
            <div className="text-2xl font-bold text-emerald-700 mt-1">
              {kpis.confirmedPayrollReady}
            </div>
            <div className="text-[11px] text-muted-foreground mt-0.5">
              Ready for Payroll export
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter Toolbar & Bulk Confirm Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="h-4 w-4 text-muted-foreground absolute left-2.5 top-2.5" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search worker, business, or award..."
              className="pl-8 h-9 text-sm"
            />
          </div>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[180px] h-9 text-sm">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="awaiting_review">Awaiting review</SelectItem>
              <SelectItem value="shortfalls">Shortfalls only</SelectItem>
              <SelectItem value="needs_review">Needs review</SelectItem>
              <SelectItem value="incomplete_rules">Incomplete rules</SelectItem>
              <SelectItem value="calculation_complete">Ready to confirm</SelectItem>
              <SelectItem value="approved">Confirmed · Payroll Ready</SelectItem>
            </SelectContent>
          </Select>

          <Select value={countryFilter} onValueChange={setCountryFilter}>
            <SelectTrigger className="w-[140px] h-9 text-sm">
              <SelectValue placeholder="All countries" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All countries</SelectItem>
              <SelectItem value="AU">Australia (AU)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          {selectedIds.size > 0 && (
            <Button
              type="button"
              size="sm"
              className="bg-blue-600 hover:bg-blue-700 text-white"
              disabled={bulkConfirmMutation.isPending}
              onClick={() => bulkConfirmMutation.mutate(Array.from(selectedIds))}
            >
              <CheckCircle2 className="h-4 w-4 mr-1.5" />
              {bulkConfirmMutation.isPending
                ? "Confirming..."
                : `Confirm Selected & Release Invoices (${selectedIds.size})`}
            </Button>
          )}
          {items.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setActiveIndex(0)}
            >
              <Eye className="h-4 w-4 mr-1.5" />
              Start Side-by-Side Review
            </Button>
          )}
        </div>
      </div>

      {/* Batch Review Table */}
      <Card>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="text-xs bg-slate-50/80">
                <TableHead className="w-[42px]">
                  <Checkbox
                    checked={allCleanSelected}
                    disabled={selectableIds.length === 0}
                    onCheckedChange={toggleSelectAllClean}
                    aria-label="Select all clean rows"
                  />
                </TableHead>
                <TableHead>Worker &amp; Business</TableHead>
                <TableHead>Period</TableHead>
                <TableHead>Instrument &amp; Mode</TableHead>
                <TableHead className="text-right">Hours</TableHead>
                <TableHead className="text-right">Award Min</TableHead>
                <TableHead className="text-right">Payable</TableHead>
                <TableHead>Status &amp; Invoice Gate</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-10 text-sm text-muted-foreground">
                    Loading pay interpretation queue...
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-12 text-sm text-muted-foreground">
                    <Scale className="h-8 w-8 mx-auto text-slate-300 mb-2" />
                    <div className="font-medium text-slate-700">No pay interpretations yet</div>
                    <p className="text-xs mt-1 max-w-md mx-auto">
                      When an approved timesheet belongs to an Award or EBA-linked contract, it
                      appears here automatically with auto-invoicing paused until you review and confirm it.
                    </p>
                  </TableCell>
                </TableRow>
              ) : (
                items.map((row, idx) => {
                  const canBulkSelect = canReview && canBulkConfirm(row);
                  const isNeg = row.rateMode === "negotiated_flat_rate";
                  return (
                    <TableRow
                      key={row.id}
                      className={`text-xs cursor-pointer hover:bg-slate-50/90 ${
                        row.hasShortfall && row.status !== "approved" ? "bg-red-50/40" : ""
                      }`}
                      onClick={() => setActiveIndex(idx)}
                    >
                      <TableCell
                        onClick={(e) => e.stopPropagation()}
                        title={
                          canBulkSelect
                            ? "Select for bulk confirmation"
                            : !canReview
                              ? "SDP confirms pay interpretations"
                              : row.status === "approved"
                                ? "Already confirmed"
                                : row.hasShortfall
                                  ? "Shortfalls must be reviewed individually"
                                  : "Rows with warnings must be reviewed individually"
                        }
                      >
                        <Checkbox
                          checked={selectedIds.has(row.id)}
                          disabled={!canBulkSelect}
                          onCheckedChange={() => toggleRow(row.id)}
                        />
                      </TableCell>
                      <TableCell>
                        <div className="font-medium text-slate-900">{row.workerName}</div>
                        <div className="text-[11px] text-muted-foreground">{row.businessName}</div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <div>
                          {fmtShortDate(row.periodStart)} – {fmtShortDate(row.periodEnd)}
                        </div>
                        <div className="text-[11px] text-muted-foreground">{row.countryCode}</div>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{row.instrumentCode || "—"}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {isNeg ? "Negotiated Flat Rate" : "Standard Award"}
                          {row.jurisdiction ? ` · ${row.jurisdiction}` : ""}
                        </div>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {Number(row.totalHours || 0).toFixed(2)}h
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {fmtCurrency(row.interpretedPayTotal, row.currency)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        <div className="font-semibold">
                          {fmtCurrency(row.payableTotal, row.currency)}
                        </div>
                        {Number(row.topUpAmount) > 0 && (
                          <div className="text-[11px] text-red-600">
                            incl. +{fmtCurrency(row.topUpAmount, row.currency)} top-up
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1 items-start">
                          <InterpretationStatusBadge
                            status={row.status}
                            hasShortfall={row.hasShortfall}
                            shortfallAmount={row.shortfallAmount}
                          />
                          {row.invoicingStatus === "held_pending_confirmation" && (
                            <span className="text-[11px] text-amber-700 flex items-center gap-1">
                              <Lock className="h-3 w-3" /> Auto-invoice held
                            </span>
                          )}
                          {row.invoicingStatus === "triggered" && (
                            <span className="text-[11px] text-emerald-700">
                              Auto-invoice released
                            </span>
                          )}
                          {row.hasManualOverrides && (
                            <span className="text-[11px] text-blue-700">Manual override</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        <Button
                          type="button"
                          size="sm"
                          variant={row.status === "approved" ? "outline" : "default"}
                          className="h-7 text-xs"
                          onClick={() => setActiveIndex(idx)}
                        >
                          {row.status === "approved" ? "View" : "Review"}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Side-by-Side Split Review Drawer with Next/Prev queue navigation */}
      <PayInterpretationReviewDrawer
        open={activeIndex !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setActiveIndex(null);
        }}
        interpretationId={activeItem?.id ?? null}
        queuePosition={activeIndex !== null ? { index: activeIndex, total: items.length } : null}
        onPrev={
          activeIndex !== null && activeIndex > 0
            ? () => setActiveIndex((i) => (i !== null && i > 0 ? i - 1 : i))
            : undefined
        }
        onNext={
          activeIndex !== null && activeIndex < items.length - 1
            ? () => setActiveIndex((i) => (i !== null && i < items.length - 1 ? i + 1 : i))
            : undefined
        }
      />
    </div>
  );
}
