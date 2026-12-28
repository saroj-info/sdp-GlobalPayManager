import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { CheckCircle2, Edit3, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { extractApiErrorMessage } from "@/lib/apiError";

interface AwardOption {
  code: string;
  name: string;
}

interface Props {
  /** When set, scopes the panel to a single Award/EBA (e.g. inside the Award inspector modal) */
  instrumentCode?: string;
  instrumentName?: string;
  /** List of synced awards/EBAs for the dropdown when shown as the master rules table */
  availableAwards?: AwardOption[];
  countryCode?: string;
}

interface RuleFormState {
  instrumentCode: string;
  employmentBasis: "all" | "full_part_time" | "casual";
  ordinaryDailyLimit: string;
  ordinaryWeeklyLimit: string;
  otFirstHours: string;
  multOrdinaryPct: string;
  multOt1Pct: string;
  multOt2Pct: string;
  multSatPct: string;
  multSunPct: string;
  multPhPct: string;
  multAfternoonPct: string;
  multNightPct: string;
  shiftStartAfternoon: string;
  shiftStartNight: string;
  includeShiftPremium: boolean;
  clauseNotes: string;
  isVerified: boolean;
}

const DEFAULT_FORM = (instrumentCode = ""): RuleFormState => ({
  instrumentCode,
  employmentBasis: "casual",
  ordinaryDailyLimit: "7.6",
  ordinaryWeeklyLimit: "38",
  otFirstHours: "2",
  multOrdinaryPct: "",
  multOt1Pct: "",
  multOt2Pct: "",
  multSatPct: "",
  multSunPct: "",
  multPhPct: "",
  multAfternoonPct: "",
  multNightPct: "",
  shiftStartAfternoon: "12",
  shiftStartNight: "18",
  includeShiftPremium: false,
  clauseNotes: "",
  isVerified: false,
});

const BASIS_LABELS: Record<string, string> = {
  all: "All employees",
  full_part_time: "Full-Time / Part-Time",
  casual: "Casual",
};

export function PayInterpretationRulesPanel({
  instrumentCode,
  instrumentName,
  availableAwards = [],
  countryCode = "AU",
}: Props) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<RuleFormState>(() => DEFAULT_FORM(instrumentCode || ""));

  const queryUrl = `/api/pay-interpretation-rules?countryCode=${encodeURIComponent(countryCode)}${
    instrumentCode ? `&instrumentCode=${encodeURIComponent(instrumentCode)}` : ""
  }`;

  const { data, isLoading } = useQuery<{ rules: any[] }>({
    queryKey: ["/api/pay-interpretation-rules", countryCode, instrumentCode || "all"],
    queryFn: async () => (await apiRequest("GET", queryUrl)).json(),
  });

  const rules = data?.rules || [];

  const saveMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("PUT", "/api/pay-interpretation-rules", {
        countryCode,
        instrumentCode: (instrumentCode || form.instrumentCode).trim().toUpperCase(),
        employmentBasis: form.employmentBasis,
        ordinaryDailyLimit: Number(form.ordinaryDailyLimit) || 7.6,
        ordinaryWeeklyLimit: form.ordinaryWeeklyLimit.trim()
          ? Number(form.ordinaryWeeklyLimit)
          : null,
        otFirstHours: Number(form.otFirstHours) || 0,
        multOrdinaryPct: form.multOrdinaryPct.trim() ? Number(form.multOrdinaryPct) : null,
        multOt1Pct: form.multOt1Pct.trim() ? Number(form.multOt1Pct) : null,
        multOt2Pct: form.multOt2Pct.trim() ? Number(form.multOt2Pct) : null,
        multSatPct: form.multSatPct.trim() ? Number(form.multSatPct) : null,
        multSunPct: form.multSunPct.trim() ? Number(form.multSunPct) : null,
        multPhPct: form.multPhPct.trim() ? Number(form.multPhPct) : null,
        multAfternoonPct: form.multAfternoonPct.trim() ? Number(form.multAfternoonPct) : null,
        multNightPct: form.multNightPct.trim() ? Number(form.multNightPct) : null,
        shiftStartAfternoon: Number(form.shiftStartAfternoon) || 12,
        shiftStartNight: Number(form.shiftStartNight) || 18,
        includeShiftPremium: form.includeShiftPremium,
        clauseNotes: form.clauseNotes.trim() || null,
        isVerified: form.isVerified,
      });
      return res.json();
    },
    onSuccess: () => {
      toast({
        title: "Interpretation rule saved",
        description: "Timesheet interpretation and the Negotiated Rate checker will now use this rule.",
      });
      setDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["/api/pay-interpretation-rules"] });
      queryClient.invalidateQueries({ queryKey: ["/api/au-awards"] });
    },
    onError: (err: any) => {
      toast({
        title: "Could not save rule",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/pay-interpretation-rules/${id}`);
    },
    onSuccess: () => {
      toast({ title: "Rule deleted", description: "Reverted to default engine thresholds." });
      queryClient.invalidateQueries({ queryKey: ["/api/pay-interpretation-rules"] });
    },
    onError: (err: any) => {
      toast({
        title: "Delete failed",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    },
  });

  const openCreate = () => {
    setForm(DEFAULT_FORM(instrumentCode || availableAwards[0]?.code || ""));
    setDialogOpen(true);
  };

  const openEdit = (rule: any) => {
    setForm({
      instrumentCode: rule.instrumentCode || instrumentCode || "",
      employmentBasis: rule.employmentBasis || "all",
      ordinaryDailyLimit: String(Number(rule.ordinaryDailyLimit ?? 7.6)),
      ordinaryWeeklyLimit:
        rule.ordinaryWeeklyLimit !== null && rule.ordinaryWeeklyLimit !== undefined
          ? String(Number(rule.ordinaryWeeklyLimit))
          : "",
      otFirstHours: String(Number(rule.otFirstHours ?? 2)),
      multOrdinaryPct: rule.multOrdinaryPct ? String(Number(rule.multOrdinaryPct)) : "",
      multOt1Pct: rule.multOt1Pct ? String(Number(rule.multOt1Pct)) : "",
      multOt2Pct: rule.multOt2Pct ? String(Number(rule.multOt2Pct)) : "",
      multSatPct: rule.multSatPct ? String(Number(rule.multSatPct)) : "",
      multSunPct: rule.multSunPct ? String(Number(rule.multSunPct)) : "",
      multPhPct: rule.multPhPct ? String(Number(rule.multPhPct)) : "",
      multAfternoonPct: rule.multAfternoonPct ? String(Number(rule.multAfternoonPct)) : "",
      multNightPct: rule.multNightPct ? String(Number(rule.multNightPct)) : "",
      shiftStartAfternoon: String(rule.shiftStartAfternoon ?? 12),
      shiftStartNight: String(rule.shiftStartNight ?? 18),
      includeShiftPremium: Boolean(rule.includeShiftPremium),
      clauseNotes: rule.clauseNotes || "",
      isVerified: Boolean(rule.isVerified),
    });
    setDialogOpen(true);
  };

  const summarizeOverrides = (r: any) => {
    const parts: string[] = [];
    if (r.multOrdinaryPct) parts.push(`Ord ${Number(r.multOrdinaryPct)}%`);
    if (r.multOt1Pct) parts.push(`OT1 ${Number(r.multOt1Pct)}%`);
    if (r.multOt2Pct) parts.push(`OT2 ${Number(r.multOt2Pct)}%`);
    if (r.multSatPct) parts.push(`Sat ${Number(r.multSatPct)}%`);
    if (r.multSunPct) parts.push(`Sun ${Number(r.multSunPct)}%`);
    if (r.multPhPct) parts.push(`PH ${Number(r.multPhPct)}%`);
    return parts.length > 0 ? parts.join(" · ") : "Synced FWC / EBA penalties";
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold flex items-center gap-1.5">
            <SlidersHorizontal className="h-4 w-4 text-blue-600" />
            {instrumentCode
              ? `Interpretation Rules — ${instrumentCode}${instrumentName ? ` (${instrumentName})` : ""}`
              : "Award & EBA Interpretation Rules"}
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Define ordinary hours per day (for example 7.6h vs 10h), overtime tier thresholds, and optional multiplier overrides separately for Casual and Full-Time / Part-Time employees.
          </p>
        </div>
        <Button type="button" size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4 mr-1.5" />
          Add / Edit Rule
        </Button>
      </div>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="text-xs bg-slate-50/80">
                {!instrumentCode && <TableHead>Instrument</TableHead>}
                <TableHead>Employment Basis</TableHead>
                <TableHead className="text-right">Ordinary / Day</TableHead>
                <TableHead className="text-right">Weekly Limit</TableHead>
                <TableHead className="text-right">OT Tier 1 Hrs</TableHead>
                <TableHead>Multipliers</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={instrumentCode ? 7 : 8} className="text-center py-8 text-xs text-muted-foreground">
                    Loading interpretation rules...
                  </TableCell>
                </TableRow>
              ) : rules.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={instrumentCode ? 7 : 8} className="text-center py-8 text-xs text-muted-foreground">
                    <div className="font-medium text-slate-700">No custom rules configured yet</div>
                    <p className="mt-1">
                      Default engine thresholds apply (7.6h ordinary/day, first 2h OT tier 1, synced Fair Work penalties). Click <strong>Add / Edit Rule</strong> to set award-specific thresholds (such as 10h ordinary/day or separate Casual vs Full-Time rules).
                    </p>
                  </TableCell>
                </TableRow>
              ) : (
                rules.map((r) => (
                  <TableRow key={r.id} className="text-xs">
                    {!instrumentCode && (
                      <TableCell>
                        <div className="font-medium">{r.instrumentCode}</div>
                        <div className="text-[11px] text-muted-foreground max-w-[240px] truncate">
                          {r.instrumentName}
                        </div>
                      </TableCell>
                    )}
                    <TableCell>
                      <Badge variant="outline" className="text-[11px]">
                        {BASIS_LABELS[r.employmentBasis] || r.employmentBasis}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {Number(r.ordinaryDailyLimit).toFixed(2)}h
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.ordinaryWeeklyLimit ? `${Number(r.ordinaryWeeklyLimit).toFixed(1)}h` : "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {Number(r.otFirstHours).toFixed(1)}h
                    </TableCell>
                    <TableCell>
                      <div className="text-[11px]">{summarizeOverrides(r)}</div>
                      {r.includeShiftPremium && (
                        <div className="text-[10px] text-blue-700">
                          Shift bands: Afternoon {r.shiftStartAfternoon}:00 · Night {r.shiftStartNight}:00
                        </div>
                      )}
                      {r.clauseNotes && (
                        <div className="text-[10px] text-muted-foreground truncate max-w-[260px]">
                          {r.clauseNotes}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      {r.isVerified ? (
                        <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 gap-1">
                          <CheckCircle2 className="h-3 w-3" /> Verified
                        </Badge>
                      ) : (
                        <Badge className="bg-amber-100 text-amber-800 border border-amber-200 hover:bg-amber-100">
                          Needs Review
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs"
                        onClick={() => openEdit(r)}
                      >
                        <Edit3 className="h-3.5 w-3.5 mr-1" /> Edit
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-red-600"
                        disabled={deleteMutation.isPending}
                        onClick={() => deleteMutation.mutate(r.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Add / Edit Rule Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Define Pay Interpretation Rule</DialogTitle>
            <DialogDescription>
              Configure daily/weekly ordinary hours and overtime thresholds for this Award or EBA. Leave multiplier overrides blank to use the synced Fair Work / EBA penalty rates automatically.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Award / EBA Code</Label>
                {instrumentCode ? (
                  <Input value={instrumentCode} disabled className="mt-1 h-8 text-xs bg-slate-50" />
                ) : availableAwards.length > 0 ? (
                  <Select
                    value={form.instrumentCode}
                    onValueChange={(v) => setForm((f) => ({ ...f, instrumentCode: v }))}
                  >
                    <SelectTrigger className="mt-1 h-8 text-xs">
                      <SelectValue placeholder="Select an Award or EBA" />
                    </SelectTrigger>
                    <SelectContent>
                      {availableAwards.map((a) => (
                        <SelectItem key={a.code} value={a.code}>
                          {a.code} — {a.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    value={form.instrumentCode}
                    onChange={(e) => setForm((f) => ({ ...f, instrumentCode: e.target.value }))}
                    placeholder="e.g. MA000002"
                    className="mt-1 h-8 text-xs"
                  />
                )}
              </div>

              <div>
                <Label className="text-xs">Employment Basis</Label>
                <Select
                  value={form.employmentBasis}
                  onValueChange={(v: any) => setForm((f) => ({ ...f, employmentBasis: v }))}
                >
                  <SelectTrigger className="mt-1 h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="casual">Casual</SelectItem>
                    <SelectItem value="full_part_time">Full-Time / Part-Time</SelectItem>
                    <SelectItem value="all">All employees (shared fallback)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label className="text-xs">Ordinary Hours / Day (OT after)</Label>
                <Input
                  type="number"
                  step="0.1"
                  min="0.5"
                  max="24"
                  value={form.ordinaryDailyLimit}
                  onChange={(e) => setForm((f) => ({ ...f, ordinaryDailyLimit: e.target.value }))}
                  className="mt-1 h-8 text-xs"
                />
              </div>
              <div>
                <Label className="text-xs">Ordinary Hours / Week</Label>
                <Input
                  type="number"
                  step="0.5"
                  min="1"
                  max="168"
                  value={form.ordinaryWeeklyLimit}
                  onChange={(e) => setForm((f) => ({ ...f, ordinaryWeeklyLimit: e.target.value }))}
                  className="mt-1 h-8 text-xs"
                />
              </div>
              <div>
                <Label className="text-xs">Overtime Tier 1 Hours (before Tier 2)</Label>
                <Input
                  type="number"
                  step="0.5"
                  min="0"
                  max="12"
                  value={form.otFirstHours}
                  onChange={(e) => setForm((f) => ({ ...f, otFirstHours: e.target.value }))}
                  className="mt-1 h-8 text-xs"
                />
              </div>
            </div>

            <div className="rounded-md border p-3 space-y-2.5 bg-slate-50/60">
              <div>
                <div className="font-medium text-xs">
                  Optional Multiplier Overrides (% of permanent ordinary base rate)
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Leave blank to use synced Fair Work / EBA penalty rows. For example, enter 125 for 125% (1.25x) or 175 for 175% (1.75x).
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { key: "multOrdinaryPct", label: "Ordinary %" },
                  { key: "multOt1Pct", label: "OT Tier 1 %" },
                  { key: "multOt2Pct", label: "OT Tier 2 %" },
                  { key: "multSatPct", label: "Saturday %" },
                  { key: "multSunPct", label: "Sunday %" },
                  { key: "multPhPct", label: "Public Holiday %" },
                  { key: "multAfternoonPct", label: "Afternoon Shift %" },
                  { key: "multNightPct", label: "Night Shift %" },
                ].map((field) => (
                  <div key={field.key}>
                    <Label className="text-[11px]">{field.label}</Label>
                    <Input
                      type="number"
                      step="0.5"
                      min="0"
                      placeholder="Auto"
                      value={(form as any)[field.key]}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, [field.key]: e.target.value }))
                      }
                      className="mt-0.5 h-7 text-xs bg-white"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-md border p-3 space-y-2.5">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="includeShiftPremium"
                  checked={form.includeShiftPremium}
                  onCheckedChange={(v) =>
                    setForm((f) => ({ ...f, includeShiftPremium: Boolean(v) }))
                  }
                />
                <Label htmlFor="includeShiftPremium" className="text-xs font-medium cursor-pointer">
                  Enable automatic afternoon / night shift-band penalties
                </Label>
              </div>
              {form.includeShiftPremium && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <Label className="text-[11px]">Afternoon shift start hour (0–23)</Label>
                    <Input
                      type="number"
                      min="0"
                      max="23"
                      value={form.shiftStartAfternoon}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, shiftStartAfternoon: e.target.value }))
                      }
                      className="mt-1 h-7 text-xs"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px]">Night shift start hour (0–23)</Label>
                    <Input
                      type="number"
                      min="0"
                      max="23"
                      value={form.shiftStartNight}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, shiftStartNight: e.target.value }))
                      }
                      className="mt-1 h-7 text-xs"
                    />
                  </div>
                </div>
              )}
            </div>

            <div>
              <Label className="text-xs">Award / EBA Clause References &amp; Notes</Label>
              <Textarea
                value={form.clauseNotes}
                onChange={(e) => setForm((f) => ({ ...f, clauseNotes: e.target.value }))}
                placeholder="e.g. Clause 13 & 24 — Ordinary hours capped at 7.6h/day; first 2h overtime at 150%, double time thereafter."
                rows={2}
                className="mt-1 text-xs"
              />
            </div>

            <div className="flex items-center gap-2">
              <Checkbox
                id="isVerifiedRule"
                checked={form.isVerified}
                onCheckedChange={(v) => setForm((f) => ({ ...f, isVerified: Boolean(v) }))}
              />
              <Label htmlFor="isVerifiedRule" className="text-xs cursor-pointer">
                Mark interpretation rules verified against the official Award / EBA text
              </Label>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!(instrumentCode || form.instrumentCode.trim()) || saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              {saveMutation.isPending ? "Saving..." : "Save Rule"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
