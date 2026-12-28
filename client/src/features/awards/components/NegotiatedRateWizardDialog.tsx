import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { AuRosterPresetRow, RosterPresetShiftTemplate } from "@shared/auAwards";
import {
  normalizeEnteredRate,
  round2,
  type NegotiatedRateCalculationResult,
  type RateStatutoryBasis,
  type RosterShiftInput,
} from "@shared/auRateCalculation";
import { interpretAuTimesheet } from "@shared/payInterpretationEngine";
import {
  AlertTriangle,
  BookmarkPlus,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Plus,
  Scale,
  Sparkles,
  Trash2,
} from "lucide-react";
import { extractApiErrorMessage } from "@/lib/apiError";

export interface WizardNrcCheckResult {
  payCycle: "Weekly" | "Fortnightly";
  shifts: RosterShiftInput[];
  ordinaryDailyLimit: number;
  otFirstHours: number;
  enteredFlatRate: number;
  rateStatutoryBasis: RateStatutoryBasis;
  statutoryRatePct: number;
  awardBaseHourlyRate: number;
  casualLoadingPct: number;
  calc: NegotiatedRateCalculationResult;
}

interface DayRow {
  id: string;
  date: string; // YYYY-MM-DD
  isWorking: boolean;
  start: string;
  end: string;
  breakMinutes: number;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  awardCode: string;
  classificationName: string;
  workState: string;
  employmentType: string;
  enteredFlatRate: number;
  rateStatutoryBasis: RateStatutoryBasis;
  statutoryRatePct: number;
  awardBaseHourlyRate: number;
  defaultPayCycle?: "Weekly" | "Fortnightly";
  initialCheck?: WizardNrcCheckResult | null;
  onConfirm: (result: WizardNrcCheckResult) => void;
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const fmtAud = (n: number) =>
  new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(
    Number.isFinite(n) ? n : 0,
  );

function nextMondayIso(): string {
  const now = new Date();
  const day = now.getUTCDay();
  const delta = (8 - day) % 7 || 7;
  const mon = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + delta),
  );
  return mon.toISOString().slice(0, 10);
}

function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function getWeekdayIndex(isoDate: string): number {
  if (!isoDate) return 1;
  return new Date(`${isoDate}T00:00:00Z`).getUTCDay();
}

function buildFullWeekRows(weeks: 1 | 2 = 1): DayRow[] {
  const startMon = nextMondayIso();
  const totalDays = weeks * 7;
  return Array.from({ length: totalDays }, (_, i) => {
    const dow = i % 7; // 0 = Mon ... 5 = Sat, 6 = Sun
    return {
      id: `day-${i + 1}`,
      date: addDaysIso(startMon, i),
      isWorking: dow < 5, // Mon-Fri on, Sat-Sun off by default
      start: "09:00",
      end: "17:06",
      breakMinutes: 30,
    };
  });
}

function rowsFromPreset(preset: AuRosterPresetRow): DayRow[] {
  const startMon = nextMondayIso();
  const templates = Array.isArray(preset.patternShifts) ? preset.patternShifts : [];
  if (templates.length === 0) return buildFullWeekRows(1);
  return templates.map((t: RosterPresetShiftTemplate, idx: number) => ({
    id: `p-${preset.id}-${idx}`,
    date: addDaysIso(startMon, Number(t.dayOffset ?? idx)),
    isWorking: t.isWorking !== false,
    start: t.start || "09:00",
    end: t.end || "17:06",
    breakMinutes: Number(t.breakMinutes) || 0,
  }));
}

export function NegotiatedRateWizardDialog({
  open,
  onOpenChange,
  awardCode,
  classificationName,
  workState,
  employmentType,
  enteredFlatRate,
  rateStatutoryBasis,
  statutoryRatePct,
  awardBaseHourlyRate,
  defaultPayCycle = "Weekly",
  initialCheck,
  onConfirm,
}: Props) {
  const { toast } = useToast();
  const [payCycle, setPayCycle] = useState<"Weekly" | "Fortnightly">(
    initialCheck?.payCycle || defaultPayCycle,
  );
  const [ordinaryDailyLimit, setOrdinaryDailyLimit] = useState(
    String(initialCheck?.ordinaryDailyLimit ?? 7.6),
  );
  const [showAdvancedRules, setShowAdvancedRules] = useState(false);
  const [showCalcBreakdown, setShowCalcBreakdown] = useState(true);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [rows, setRows] = useState<DayRow[]>(() =>
    buildFullWeekRows(defaultPayCycle === "Fortnightly" ? 2 : 1),
  );

  // Save custom preset UI
  const [showSavePreset, setShowSavePreset] = useState(false);
  const [newPresetName, setNewPresetName] = useState("");
  const [linkPresetToAward, setLinkPresetToAward] = useState(true);

  useEffect(() => {
    if (!open) return;
    if (initialCheck && initialCheck.shifts.length > 0) {
      setPayCycle(initialCheck.payCycle);
      setOrdinaryDailyLimit(String(initialCheck.ordinaryDailyLimit));
      setRows(
        initialCheck.shifts.map((s) => ({
          id: s.id,
          date: s.date,
          isWorking: true,
          start: s.start,
          end: s.end,
          breakMinutes: s.breakMinutes,
        })),
      );
    }
  }, [open, initialCheck]);

  const { data: presetsPayload } = useQuery<{ presets: AuRosterPresetRow[] }>({
    queryKey: ["/api/au-awards/roster-presets", awardCode],
    queryFn: async () =>
      (
        await apiRequest(
          "GET",
          `/api/au-awards/roster-presets${awardCode ? `?awardCode=${encodeURIComponent(awardCode)}` : ""}`,
        )
      ).json(),
    enabled: open,
    staleTime: 30_000,
  });

  const { data: holidaysPayload } = useQuery<{
    holidays: Array<{ holidayDate: string; name: string; isVerified?: boolean }>;
  }>({
    queryKey: ["/api/au-holidays", workState],
    queryFn: async () =>
      (
        await apiRequest(
          "GET",
          `/api/au-holidays?jurisdiction=${encodeURIComponent(workState)}`,
        )
      ).json(),
    enabled: open && Boolean(workState),
    staleTime: 60_000,
  });

  const { data: awardDetailPayload } = useQuery<{
    award?: { code: string; name: string; ratesVerified?: boolean; rulesStatus?: string };
    classifications?: Array<{ id: string; classification: string; basePayRateId?: string | null; calculatedRate?: string | null; baseRate?: string | null }>;
    penalties?: Array<any>;
  }>({
    queryKey: ["/api/au-awards", awardCode, "interpretation-rules"],
    queryFn: async () =>
      (await apiRequest("GET", `/api/au-awards/${encodeURIComponent(awardCode)}`)).json(),
    enabled: open && Boolean(awardCode),
    staleTime: 60_000,
  });

  const { data: adminRulesPayload } = useQuery<{ rules: Array<any> }>({
    queryKey: ["/api/pay-interpretation-rules", "AU", awardCode],
    queryFn: async () =>
      (
        await apiRequest(
          "GET",
          `/api/pay-interpretation-rules?countryCode=AU&instrumentCode=${encodeURIComponent(awardCode)}`,
        )
      ).json(),
    enabled: open && Boolean(awardCode),
    staleTime: 60_000,
  });

  const matchedAdminRule = useMemo(() => {
    const list = adminRulesPayload?.rules || [];
    const targetBasis = employmentType === "casual" ? "casual" : "full_part_time";
    return (
      list.find((r) => r.employmentBasis === targetBasis) ||
      list.find((r) => r.employmentBasis === "all") ||
      null
    );
  }, [adminRulesPayload?.rules, employmentType]);

  const savePresetMutation = useMutation({
    mutationFn: async () => {
      const startDate = rows[0]?.date || nextMondayIso();
      const startMs = Date.parse(`${startDate}T00:00:00Z`);
      const patternShifts: RosterPresetShiftTemplate[] = rows.map((r, idx) => {
        const diffDays = Number.isFinite(Date.parse(`${r.date}T00:00:00Z`))
          ? Math.round((Date.parse(`${r.date}T00:00:00Z`) - startMs) / 86_400_000)
          : idx;
        return {
          dayOffset: Math.max(0, diffDays),
          isWorking: r.isWorking,
          start: r.start,
          end: r.end,
          breakMinutes: r.breakMinutes,
        };
      });
      const res = await apiRequest("POST", "/api/au-awards/roster-presets", {
        name: newPresetName.trim(),
        awardCode: awardCode || null,
        linkToAward: linkPresetToAward && Boolean(awardCode),
        payCycle,
        ordinaryDailyLimit: Number(ordinaryDailyLimit) || 7.6,
        patternShifts,
      });
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/au-awards/roster-presets"] });
      setNewPresetName("");
      setShowSavePreset(false);
      setActivePresetId(data?.preset?.id ?? null);
      toast({
        title: "Work-pattern preset saved",
        description:
          linkPresetToAward && awardCode
            ? `Saved and recommended for ${awardCode} on future contracts.`
            : "Saved to the shared roster presets library.",
      });
    },
    onError: (err) => {
      toast({
        title: "Could not save preset",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    },
  });

  const holidayMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of holidaysPayload?.holidays ?? []) {
      map.set(h.holidayDate, h.name);
    }
    return map;
  }, [holidaysPayload?.holidays]);

  const isCasual = employmentType === "casual";
  const casualLoadingPct = isCasual ? 25 : 0;

  const norm = useMemo(
    () =>
      normalizeEnteredRate({
        enteredRate: enteredFlatRate,
        rateStatutoryBasis,
        statutoryRatePct,
        isCasual,
        casualLoadingIncluded: false,
      }),
    [enteredFlatRate, rateStatutoryBasis, statutoryRatePct, isCasual],
  );

  const activeWorkingShifts: RosterShiftInput[] = useMemo(
    () =>
      rows
        .filter((r) => r.isWorking)
        .map((r) => ({
          id: r.id,
          date: r.date,
          start: r.start,
          end: r.end,
          breakMinutes: r.breakMinutes,
        })),
    [rows],
  );

  const interpretation = useMemo(() => {
    const matchedCls = (awardDetailPayload?.classifications || []).find(
      (c) =>
        classificationName &&
        c.classification.toLowerCase() === classificationName.trim().toLowerCase(),
    );
    return interpretAuTimesheet({
      awardCode: awardCode || "UNSPECIFIED",
      awardName: awardDetailPayload?.award?.name || awardCode || "Selected Award / EBA",
      classificationName: classificationName || null,
      workState: workState || null,
      employmentType: employmentType || "casual",
      rateMode: "negotiated_flat_rate",
      contractHourlyRate: enteredFlatRate || 0,
      rateStatutoryBasis,
      statutoryRatePct,
      casualLoadingIncluded: isCasual,
      casualLoadingPct,
      awardBaseHourlyRate: awardBaseHourlyRate || 0,
      allowancePerHour: 0,
      ordinaryDailyLimit: Number(ordinaryDailyLimit) || 7.6,
      otFirstHours: 2,
      includeShiftPremium: false,
      penalties: awardDetailPayload?.penalties || [],
      basePayRateId: matchedCls?.basePayRateId ?? null,
      holidayDates: new Set(holidayMap.keys()),
      awardRatesVerified: Boolean(awardDetailPayload?.award?.ratesVerified),
      awardRulesVerified: Boolean(matchedAdminRule?.isVerified) || awardDetailPayload?.award?.rulesStatus === "approved",
      hasUnverifiedHolidays: (holidaysPayload?.holidays ?? []).some((h) => !h.isVerified),
      adminRule: matchedAdminRule,
      shifts: activeWorkingShifts.map((s) => ({
        id: s.id,
        date: s.date,
        start: s.start,
        end: s.end,
        breakMinutes: s.breakMinutes,
      })),
    });
  }, [
    awardDetailPayload,
    awardCode,
    classificationName,
    workState,
    employmentType,
    enteredFlatRate,
    rateStatutoryBasis,
    statutoryRatePct,
    isCasual,
    casualLoadingPct,
    awardBaseHourlyRate,
    ordinaryDailyLimit,
    holidayMap,
    holidaysPayload?.holidays,
    matchedAdminRule,
    activeWorkingShifts,
  ]);

  const calc: NegotiatedRateCalculationResult = useMemo(
    () => ({
      segments: interpretation.lines.map((l, idx) => ({
        date: l.workDate || "",
        shiftId: l.timesheetEntryId || `seg-${idx}`,
        code: l.payCategory,
        phase: l.payCode,
        hours: l.units,
        rate: l.effectiveRate,
        value: l.amount,
      })),
      buckets: interpretation.buckets.map((b) => ({
        code: b.payCategory,
        hours: b.hours,
        value: b.amount,
      })),
      totalHours: interpretation.totalHours,
      awardTotal: interpretation.interpretedPayTotal,
      negotiatedTotal: interpretation.contractPayTotal,
      difference: interpretation.varianceAmount,
      shortfall: interpretation.shortfallAmount,
      days: new Set(interpretation.lines.map((l) => l.workDate).filter(Boolean)).size,
      warnings: interpretation.warnings,
    }),
    [interpretation],
  );

  const applyPreset = (preset: AuRosterPresetRow) => {
    setActivePresetId(preset.id);
    setRows(rowsFromPreset(preset));
    setOrdinaryDailyLimit(String(Number(preset.ordinaryDailyLimit) || 7.6));
    if (preset.payCycle === "Fortnightly") setPayCycle("Fortnightly");
    else if (preset.payCycle === "Weekly") setPayCycle("Weekly");
    // Fire-and-forget usage count bump for learning most-used presets per award
    apiRequest("POST", `/api/au-awards/roster-presets/${preset.id}/use`).catch(() => {});
  };

  const addDayRow = () => {
    const lastDate = rows[rows.length - 1]?.date || nextMondayIso();
    setRows((prev) => [
      ...prev,
      {
        id: `day-${Date.now()}`,
        date: addDaysIso(lastDate, 1),
        isWorking: true,
        start: "09:00",
        end: "17:06",
        breakMinutes: 30,
      },
    ]);
  };

  const workingDaysCount = rows.filter((r) => r.isWorking).length;
  const offDaysCount = rows.length - workingDaysCount;
  const hasShortfall = calc.shortfall > 0;
  const presets = presetsPayload?.presets ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Scale className="h-5 w-5 text-blue-700" />
            Check Negotiated Rate Against Sample Work Pattern
          </DialogTitle>
          <DialogDescription className="text-xs">
            Pick a preset (including FIFO 8:6 or 14:7) or toggle working days across Monday–Sunday to test whether{" "}
            <strong>{fmtAud(norm.wageExStatutory)}/hr (ex super)</strong> covers{" "}
            <strong>{awardCode || "Award"}</strong> minimum obligations.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Clean Top Summary Strip (no cluttering Ordinary Hrs input up front) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-lg bg-slate-50 border text-xs">
            <div>
              <Label className="text-[11px] text-muted-foreground">Pay Cycle</Label>
              <Select
                value={payCycle}
                onValueChange={(v) => {
                  const next = v as "Weekly" | "Fortnightly";
                  setPayCycle(next);
                  setActivePresetId(null);
                  setRows(buildFullWeekRows(next === "Fortnightly" ? 2 : 1));
                }}
              >
                <SelectTrigger className="h-8 mt-1 text-xs bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Weekly">Weekly (Mon–Sun)</SelectItem>
                  <SelectItem value="Fortnightly">Fortnightly (2 weeks Mon–Sun)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <div className="text-[11px] text-muted-foreground">Negotiated Wage (ex Super)</div>
              <div className="text-sm font-bold text-secondary-900 mt-1.5">
                {fmtAud(norm.wageExStatutory)}/hr
              </div>
              <div className="text-[10px] text-muted-foreground">
                {workingDaysCount} working {workingDaysCount === 1 ? "day" : "days"}
                {offDaysCount > 0 ? ` · ${offDaysCount} off (unpaid)` : ""}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-muted-foreground">Award Base Minimum</div>
              <div className="text-sm font-bold text-secondary-900 mt-1.5">
                {awardBaseHourlyRate > 0 ? `${fmtAud(awardBaseHourlyRate)}/hr` : "Not selected"}
              </div>
              {classificationName && (
                <div className="text-[10px] text-muted-foreground truncate">{classificationName}</div>
              )}
            </div>
          </div>

          {/* Award-aware & FIFO Presets Library */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold flex items-center gap-1.5 text-secondary-800">
                <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                Work-Pattern Presets (Standard &amp; FIFO)
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => setShowSavePreset((v) => !v)}
                  data-testid="button-toggle-save-preset"
                >
                  <BookmarkPlus className="h-3.5 w-3.5 mr-1" />
                  Save Pattern as Preset
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={addDayRow}
                >
                  <Plus className="h-3 w-3 mr-1" />
                  Add Day
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {presets.map((p) => {
                const isAwardMatch =
                  Boolean(awardCode) &&
                  Boolean(p.awardCode) &&
                  p.awardCode!.toUpperCase() === awardCode.toUpperCase();
                const isActive = activePresetId === p.id;
                return (
                  <Button
                    key={p.id}
                    type="button"
                    size="sm"
                    variant={isActive ? "default" : "outline"}
                    className="h-7 text-xs gap-1.5"
                    title={p.description || p.name}
                    onClick={() => applyPreset(p)}
                  >
                    <span>{p.name}</span>
                    {isAwardMatch && (
                      <Badge
                        variant="secondary"
                        className="text-[9px] px-1 py-0 bg-blue-100 text-blue-800"
                      >
                        {awardCode}
                      </Badge>
                    )}
                  </Button>
                );
              })}
            </div>

            {/* Inline Save New Preset Form */}
            {showSavePreset && (
              <div className="p-3 rounded-lg border border-blue-200 bg-blue-50/50 flex flex-col sm:flex-row sm:items-end gap-2.5">
                <div className="flex-1 space-y-1">
                  <Label className="text-xs">Preset Name</Label>
                  <Input
                    className="h-8 text-xs bg-white"
                    placeholder="e.g. Pilbara FIFO 14:7 Night Shift, or Retail Thu–Sun"
                    value={newPresetName}
                    onChange={(e) => setNewPresetName(e.target.value)}
                  />
                </div>
                {awardCode && (
                  <label className="flex items-center gap-1.5 text-xs pb-1.5 cursor-pointer">
                    <Checkbox
                      checked={linkPresetToAward}
                      onCheckedChange={(v) => setLinkPresetToAward(Boolean(v))}
                    />
                    <span>Recommend for {awardCode}</span>
                  </label>
                )}
                <Button
                  type="button"
                  size="sm"
                  className="h-8 text-xs"
                  disabled={!newPresetName.trim() || savePresetMutation.isPending}
                  onClick={() => savePresetMutation.mutate()}
                >
                  {savePresetMutation.isPending ? "Saving..." : "Save Preset"}
                </Button>
              </div>
            )}
          </div>

          {/* Full Monday–Sunday / Roster Cycle Table with Day + Date */}
          <div className="rounded-md border overflow-x-auto max-h-72 overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs w-20">Working</TableHead>
                  <TableHead className="text-xs">Day &amp; Date</TableHead>
                  <TableHead className="text-xs">Start</TableHead>
                  <TableHead className="text-xs">Finish</TableHead>
                  <TableHead className="text-xs w-24">Break (min)</TableHead>
                  <TableHead className="text-xs">Public Holiday ({workState || "State"})</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => {
                  const dow = getWeekdayIndex(r.date);
                  const dayLabel = DAY_NAMES[dow];
                  const isWeekend = dow === 0 || dow === 6;
                  const ph = holidayMap.get(r.date);

                  return (
                    <TableRow
                      key={r.id}
                      className={!r.isWorking ? "bg-muted/35 text-muted-foreground" : ""}
                    >
                      <TableCell className="py-1.5">
                        <Checkbox
                          checked={r.isWorking}
                          onCheckedChange={(v) =>
                            setRows((prev) =>
                              prev.map((x) =>
                                x.id === r.id ? { ...x, isWorking: Boolean(v) } : x,
                              ),
                            )
                          }
                        />
                      </TableCell>
                      <TableCell className="py-1.5">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant="outline"
                            className={`text-[11px] w-10 justify-center font-semibold ${
                              isWeekend
                                ? "border-amber-400 bg-amber-50 text-amber-800"
                                : "border-slate-300 bg-white text-slate-700"
                            }`}
                          >
                            {dayLabel}
                          </Badge>
                          <Input
                            type="date"
                            className="h-7 text-xs w-36 bg-white"
                            value={r.date}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((x) =>
                                  x.id === r.id ? { ...x, date: e.target.value } : x,
                                ),
                              )
                            }
                          />
                        </div>
                      </TableCell>
                      {r.isWorking ? (
                        <>
                          <TableCell className="py-1.5">
                            <Input
                              type="time"
                              className="h-7 text-xs bg-white"
                              value={r.start}
                              onChange={(e) =>
                                setRows((prev) =>
                                  prev.map((x) =>
                                    x.id === r.id ? { ...x, start: e.target.value } : x,
                                  ),
                                )
                              }
                            />
                          </TableCell>
                          <TableCell className="py-1.5">
                            <Input
                              type="time"
                              className="h-7 text-xs bg-white"
                              value={r.end}
                              onChange={(e) =>
                                setRows((prev) =>
                                  prev.map((x) =>
                                    x.id === r.id ? { ...x, end: e.target.value } : x,
                                  ),
                                )
                              }
                            />
                          </TableCell>
                          <TableCell className="py-1.5">
                            <Input
                              type="number"
                              min="0"
                              className="h-7 text-xs bg-white"
                              value={r.breakMinutes}
                              onChange={(e) =>
                                setRows((prev) =>
                                  prev.map((x) =>
                                    x.id === r.id
                                      ? { ...x, breakMinutes: Number(e.target.value) || 0 }
                                      : x,
                                  ),
                                )
                              }
                            />
                          </TableCell>
                        </>
                      ) : (
                        <TableCell colSpan={3} className="py-1.5 text-xs italic">
                          Day Off (unpaid)
                        </TableCell>
                      )}
                      <TableCell className="py-1.5 text-xs">
                        {ph ? (
                          <Badge variant="secondary" className="text-[10px]">
                            <Calendar className="h-3 w-3 mr-1" />
                            {ph}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="py-1.5 text-right">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => setRows((prev) => prev.filter((x) => x.id !== r.id))}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-600" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Collapsible Award Rule Assumptions (auto-defined, editable only if needed) */}
          <div className="border rounded-md">
            <button
              type="button"
              onClick={() => setShowAdvancedRules((v) => !v)}
              className="w-full flex items-center justify-between px-3 py-2 text-xs text-muted-foreground hover:text-foreground"
            >
              <span>
                {awardCode || "Award"} rules: {ordinaryDailyLimit}h ordinary/day · Ord {interpretation.resolvedRules.rules.ordinary.pct}% · OT {interpretation.resolvedRules.rules.ot1.pct}% (first 2h) / {interpretation.resolvedRules.rules.ot2.pct}% · Sat {interpretation.resolvedRules.rules.sat.pct}% · Sun {interpretation.resolvedRules.rules.sun.pct}% · PH {interpretation.resolvedRules.rules.ph.pct}%
              </span>
              {showAdvancedRules ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
            {showAdvancedRules && (
              <div className="px-3 pb-3 pt-1 border-t grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <Label className="text-[11px]">Ordinary Hours / Day (before OT)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    min="1"
                    max="12"
                    className="h-7 mt-1 text-xs"
                    value={ordinaryDailyLimit}
                    onChange={(e) => setOrdinaryDailyLimit(e.target.value)}
                  />
                </div>
                <div className="col-span-2 flex items-end text-[11px] text-muted-foreground">
                  Defaulted from standard award rules (7.6h for 38h week, 8.0h for FIFO presets). Adjust only if your award or EBA specifies a different daily ordinary threshold.
                </div>
              </div>
            )}
          </div>

          {/* Live Scenario Results */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-2.5 rounded-md border bg-white">
              <div className="text-muted-foreground">Payable Hours</div>
              <div className="text-base font-bold">{calc.totalHours.toFixed(2)}</div>
            </div>
            <div className="p-2.5 rounded-md border bg-white">
              <div className="text-muted-foreground">Modelled Award Minimum</div>
              <div className="text-base font-bold">{fmtAud(calc.awardTotal)}</div>
            </div>
            <div className="p-2.5 rounded-md border bg-white">
              <div className="text-muted-foreground">Negotiated Wage (ex Super)</div>
              <div className="text-base font-bold">{fmtAud(calc.negotiatedTotal)}</div>
            </div>
            <div className="p-2.5 rounded-md border bg-white">
              <div className="text-muted-foreground">Modelled Variance</div>
              <div
                className={`text-base font-bold ${
                  hasShortfall ? "text-red-600" : "text-blue-700"
                }`}
              >
                {fmtAud(calc.difference)}
              </div>
            </div>
          </div>

          {hasShortfall ? (
            <Alert className="bg-red-50 border-red-200 text-red-900">
              <AlertTriangle className="h-4 w-4 text-red-600" />
              <AlertDescription className="text-xs">
                <strong>Modelled shortfall of {fmtAud(calc.shortfall)}:</strong> At{" "}
                {fmtAud(norm.wageExStatutory)}/hr (ex super), this sample pattern is below the modelled award minimum. Consider increasing the negotiated rate or paying weekend/overtime penalties separately. You can still save the contract as a draft for review.
              </AlertDescription>
            </Alert>
          ) : (
            <Alert className="bg-blue-50 border-blue-200 text-blue-950">
              <CheckCircle2 className="h-4 w-4 text-blue-700" />
              <AlertDescription className="text-xs">
                <strong>
                  Covers modelled pattern ({fmtAud(round2(calc.difference))} headroom) — subject to authorised review.
                </strong>{" "}
                Actual timesheets must still be reconciled in each pay period without rolling surpluses across periods.
              </AlertDescription>
            </Alert>
          )}

          {/* Transparent Calculation Breakdown (powered by the Phase 3 Award/EBA model) */}
          <div className="rounded-md border bg-slate-50/70">
            <button
              type="button"
              onClick={() => setShowCalcBreakdown((v) => !v)}
              className="w-full px-3 py-2 flex items-center justify-between text-xs font-medium text-slate-700 hover:bg-slate-100/70"
            >
              <span className="flex items-center gap-1.5">
                <Info className="h-3.5 w-3.5 text-blue-600" />
                How Modelled Award Minimum &amp; Negotiated Wage were calculated
              </span>
              {showCalcBreakdown ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
            {showCalcBreakdown && (
              <div className="px-3 pb-3 pt-2 border-t space-y-2.5 text-xs">
                <div className="space-y-1 text-slate-600">
                  {interpretation.assumptions.explanationSummary.map((line, i) => (
                    <div key={i} className="flex items-start gap-1.5">
                      <span className="text-blue-600">•</span>
                      <span>{line}</span>
                    </div>
                  ))}
                </div>

                {interpretation.buckets.length > 0 && (
                  <div className="rounded border bg-white overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow className="text-[11px] bg-slate-50">
                          <TableHead className="py-1.5">Award Pay Bucket</TableHead>
                          <TableHead className="py-1.5 text-right">Hours</TableHead>
                          <TableHead className="py-1.5 text-right">Multiplier</TableHead>
                          <TableHead className="py-1.5 text-right">Rate</TableHead>
                          <TableHead className="py-1.5 text-right">Subtotal</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {interpretation.buckets.map((b, i) => (
                          <TableRow key={i} className="text-[11px]">
                            <TableCell className="py-1.5">
                              <div className="font-medium">{b.payCategory}</div>
                              <div className="text-[10px] text-muted-foreground">
                                {b.source === "instrument_penalties"
                                  ? `${awardCode} synced penalty`
                                  : b.source === "derived_from_instrument"
                                    ? "Derived from permanent OT + casual loading"
                                    : "Fallback estimate — verify against instrument"}
                              </div>
                            </TableCell>
                            <TableCell className="py-1.5 text-right tabular-nums">
                              {b.hours.toFixed(2)}h
                            </TableCell>
                            <TableCell className="py-1.5 text-right tabular-nums">
                              {Math.round(b.multiplier * 100)}%
                            </TableCell>
                            <TableCell className="py-1.5 text-right tabular-nums">
                              {fmtAud(b.effectiveRate)}/hr
                            </TableCell>
                            <TableCell className="py-1.5 text-right font-semibold tabular-nums">
                              {fmtAud(b.amount)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button
            type="button"
            onClick={() => {
              onConfirm({
                payCycle,
                shifts: activeWorkingShifts,
                ordinaryDailyLimit: Number(ordinaryDailyLimit) || 7.6,
                otFirstHours: 2,
                enteredFlatRate,
                rateStatutoryBasis,
                statutoryRatePct,
                awardBaseHourlyRate,
                casualLoadingPct,
                calc,
              });
              onOpenChange(false);
            }}
            data-testid="button-save-wizard-nrc-check"
          >
            Save Check to Contract
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
