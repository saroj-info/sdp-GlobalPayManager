import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { apiRequest } from "@/lib/queryClient";
import {
  DEFAULT_NRC_MULTIPLIERS,
  evaluateNegotiatedRateScenario,
  normalizeEnteredRate,
  round2,
  type NegotiatedRateCalculationResult,
  type RateStatutoryBasis,
  type RosterShiftInput,
} from "@shared/auRateCalculation";
import { AlertTriangle, Calendar, CheckCircle2, Plus, Scale, Trash2 } from "lucide-react";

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

const fmtAud = (n: number) =>
  new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(
    Number.isFinite(n) ? n : 0,
  );

function buildPatternShifts(preset: "mon_fri_38" | "mon_sat" | "overtime_week", daysCount: 5 | 6 | 10): RosterShiftInput[] {
  const now = new Date();
  const day = now.getUTCDay();
  const delta = (8 - day) % 7 || 7; // next Monday
  const monday = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + delta),
  );

  const offsets =
    preset === "mon_sat"
      ? [0, 1, 2, 3, 4, 5]
      : daysCount === 10
        ? [0, 1, 2, 3, 4, 7, 8, 9, 10, 11]
        : [0, 1, 2, 3, 4];

  return offsets.map((off, idx) => {
    const d = new Date(monday);
    d.setUTCDate(monday.getUTCDate() + off);
    const isSat = off === 5;
    return {
      id: `ws-${idx + 1}`,
      date: d.toISOString().slice(0, 10),
      start: "09:00",
      end: preset === "overtime_week" ? "19:30" : isSat ? "15:30" : "17:06",
      breakMinutes: 30,
      notes: "",
    };
  });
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
  const [payCycle, setPayCycle] = useState<"Weekly" | "Fortnightly">(
    initialCheck?.payCycle || defaultPayCycle,
  );
  const [ordinaryDailyLimit, setOrdinaryDailyLimit] = useState(
    String(initialCheck?.ordinaryDailyLimit ?? 7.6),
  );
  const [shifts, setShifts] = useState<RosterShiftInput[]>(
    initialCheck?.shifts?.length ? initialCheck.shifts : buildPatternShifts("mon_fri_38", 5),
  );

  useEffect(() => {
    if (!open) return;
    if (initialCheck) {
      setPayCycle(initialCheck.payCycle);
      setOrdinaryDailyLimit(String(initialCheck.ordinaryDailyLimit));
      setShifts(initialCheck.shifts);
    } else {
      setPayCycle(defaultPayCycle);
    }
  }, [open, initialCheck, defaultPayCycle]);

  const { data: holidaysPayload } = useQuery<{ holidays: Array<{ holidayDate: string; name: string }> }>({
    queryKey: ["/api/au-holidays", workState],
    queryFn: async () =>
      (await apiRequest("GET", `/api/au-holidays?jurisdiction=${encodeURIComponent(workState)}`)).json(),
    enabled: open && Boolean(workState),
    staleTime: 60_000,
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

  const calc = useMemo(
    () =>
      evaluateNegotiatedRateScenario({
        shifts,
        negotiatedWageExSuper: norm.wageExStatutory,
        awardBaseHourlyRate: awardBaseHourlyRate || 0,
        casualLoadingPct,
        allowancePerHour: 0,
        ordinaryDailyLimit: Number(ordinaryDailyLimit) || 7.6,
        otFirstHours: 2,
        multipliers: DEFAULT_NRC_MULTIPLIERS,
        shiftStartAfternoon: 12,
        shiftStartNight: 18,
        includeShiftPremium: false,
        holidayDates: new Set(holidayMap.keys()),
        verifiedRates: false,
        verifiedRules: false,
        approvedContract: false,
      }),
    [shifts, norm.wageExStatutory, awardBaseHourlyRate, casualLoadingPct, ordinaryDailyLimit, holidayMap],
  );

  const addShift = () => {
    const lastDate = shifts[shifts.length - 1]?.date || new Date().toISOString().slice(0, 10);
    const d = new Date(`${lastDate}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    setShifts((prev) => [
      ...prev,
      {
        id: `ws-${Date.now()}`,
        date: d.toISOString().slice(0, 10),
        start: "09:00",
        end: "17:06",
        breakMinutes: 30,
        notes: "",
      },
    ]);
  };

  const hasShortfall = calc.shortfall > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Scale className="h-5 w-5 text-blue-700" />
            Check Negotiated Rate Against Sample Work Pattern
          </DialogTitle>
          <DialogDescription className="text-xs">
            Enter the worker&apos;s pay cycle and expected shifts to see whether{" "}
            <strong>{fmtAud(norm.wageExStatutory)}/hr (ex super)</strong> covers the{" "}
            <strong>{awardCode || "Award"}</strong> minimum obligations for this scenario.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Rate & Pay Cycle Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-lg bg-slate-50 border text-xs">
            <div>
              <Label className="text-[11px] text-muted-foreground">Pay Cycle</Label>
              <Select
                value={payCycle}
                onValueChange={(v) => {
                  const next = v as "Weekly" | "Fortnightly";
                  setPayCycle(next);
                  setShifts(buildPatternShifts("mon_fri_38", next === "Fortnightly" ? 10 : 5));
                }}
              >
                <SelectTrigger className="h-8 mt-1 text-xs bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Weekly">Weekly</SelectItem>
                  <SelectItem value="Fortnightly">Fortnightly</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[11px] text-muted-foreground">Ordinary Hrs / Day</Label>
              <Input
                type="number"
                step="0.1"
                min="1"
                max="12"
                className="h-8 mt-1 text-xs bg-white"
                value={ordinaryDailyLimit}
                onChange={(e) => setOrdinaryDailyLimit(e.target.value)}
              />
            </div>
            <div>
              <div className="text-[11px] text-muted-foreground">Negotiated Wage (ex Super)</div>
              <div className="text-sm font-bold text-secondary-900 mt-1.5">
                {fmtAud(norm.wageExStatutory)}/hr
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

          {/* Quick sample pattern presets */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-muted-foreground mr-1">Sample presets:</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() =>
                  setShifts(buildPatternShifts("mon_fri_38", payCycle === "Fortnightly" ? 10 : 5))
                }
              >
                Mon–Fri Standard
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => setShifts(buildPatternShifts("mon_sat", 6))}
              >
                Mon–Fri + Saturday
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => setShifts(buildPatternShifts("overtime_week", 5))}
              >
                Mon–Fri + 2h OT/day
              </Button>
            </div>
            <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={addShift}>
              <Plus className="h-3 w-3 mr-1" />
              Add Shift
            </Button>
          </div>

          {/* Shift Pattern Table */}
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs">Date</TableHead>
                  <TableHead className="text-xs">Start</TableHead>
                  <TableHead className="text-xs">Finish</TableHead>
                  <TableHead className="text-xs w-24">Break (min)</TableHead>
                  <TableHead className="text-xs">Public Holiday ({workState || "State"})</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {shifts.map((sh) => {
                  const ph = holidayMap.get(sh.date);
                  return (
                    <TableRow key={sh.id}>
                      <TableCell className="py-1.5">
                        <Input
                          type="date"
                          className="h-7 text-xs"
                          value={sh.date}
                          onChange={(e) =>
                            setShifts((prev) =>
                              prev.map((x) => (x.id === sh.id ? { ...x, date: e.target.value } : x)),
                            )
                          }
                        />
                      </TableCell>
                      <TableCell className="py-1.5">
                        <Input
                          type="time"
                          className="h-7 text-xs"
                          value={sh.start}
                          onChange={(e) =>
                            setShifts((prev) =>
                              prev.map((x) => (x.id === sh.id ? { ...x, start: e.target.value } : x)),
                            )
                          }
                        />
                      </TableCell>
                      <TableCell className="py-1.5">
                        <Input
                          type="time"
                          className="h-7 text-xs"
                          value={sh.end}
                          onChange={(e) =>
                            setShifts((prev) =>
                              prev.map((x) => (x.id === sh.id ? { ...x, end: e.target.value } : x)),
                            )
                          }
                        />
                      </TableCell>
                      <TableCell className="py-1.5">
                        <Input
                          type="number"
                          min="0"
                          className="h-7 text-xs"
                          value={sh.breakMinutes}
                          onChange={(e) =>
                            setShifts((prev) =>
                              prev.map((x) =>
                                x.id === sh.id ? { ...x, breakMinutes: Number(e.target.value) || 0 } : x,
                              ),
                            )
                          }
                        />
                      </TableCell>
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
                          onClick={() => setShifts((prev) => prev.filter((x) => x.id !== sh.id))}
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
                <strong>Covers modelled pattern ({fmtAud(round2(calc.difference))} headroom) — subject to authorised review.</strong>{" "}
                Actual timesheets must still be reconciled in each pay period without rolling surpluses across periods.
              </AlertDescription>
            </Alert>
          )}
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
                shifts,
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
