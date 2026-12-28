import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import {
  AU_SET_OFF_ENTITLEMENTS,
  DEFAULT_NRC_MULTIPLIERS,
  type RosterShiftInput,
} from "@shared/auRateCalculation";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Plus,
  Scale,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { extractApiErrorMessage } from "@/lib/apiError";

interface Props {
  contractId: string;
  isSdpAdmin: boolean;
}

const fmtAud = (v: number | string | null | undefined) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(n);
};

const statusBadge = (status?: string | null) => {
  switch (status) {
    case "approved":
      return (
        <Badge className="bg-emerald-600 text-white">
          <ShieldCheck className="h-3.5 w-3.5 mr-1" />
          Approved by Authorised Reviewer
        </Badge>
      );
    case "calculation_complete":
      return (
        <Badge className="bg-blue-600 text-white">
          Calculation Complete — Awaiting Sign-Off
        </Badge>
      );
    case "incomplete_rules":
      return (
        <Badge variant="outline" className="border-amber-500 text-amber-800 bg-amber-50">
          Incomplete Rules / Unverified Rates
        </Badge>
      );
    default:
      return (
        <Badge variant="outline" className="border-orange-500 text-orange-800 bg-orange-50">
          Needs Review
        </Badge>
      );
  }
};

function defaultShifts(): RosterShiftInput[] {
  // Standard Mon-Fri 8h week starting next Monday
  const now = new Date();
  const day = now.getUTCDay();
  const delta = (8 - day) % 7 || 7;
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + delta));
  return Array.from({ length: 5 }, (_, i) => {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + i);
    return {
      id: `s${i + 1}`,
      date: d.toISOString().slice(0, 10),
      start: "09:00",
      end: "17:30",
      breakMinutes: 30,
      notes: "",
    };
  });
}

export function NegotiatedRateCheckerPanel({ contractId, isSdpAdmin }: Props) {
  const { toast } = useToast();
  const [expanded, setExpanded] = useState(true);

  const { data, isLoading } = useQuery<any>({
    queryKey: ["/api/contracts/nrc", contractId],
    queryFn: async () =>
      (await apiRequest("GET", `/api/contracts/${contractId}/negotiated-rate-assessment`)).json(),
    enabled: Boolean(contractId),
  });

  const [payCycle, setPayCycle] = useState<"Weekly" | "Fortnightly">("Weekly");
  const [enteredFlatRate, setEnteredFlatRate] = useState("45");
  const [rateStatutoryBasis, setRateStatutoryBasis] = useState<"exclusive" | "inclusive">("exclusive");
  const [statutoryRatePct, setStatutoryRatePct] = useState("12");
  const [awardBaseHourlyRate, setAwardBaseHourlyRate] = useState("26.97");
  const [casualLoadingPct, setCasualLoadingPct] = useState("25");
  const [allowancePerHour, setAllowancePerHour] = useState("0");
  const [ordinaryDailyLimit, setOrdinaryDailyLimit] = useState("8");
  const [otFirstHours, setOtFirstHours] = useState("2");
  const [coveredEntitlements, setCoveredEntitlements] = useState<string[]>([
    "Ordinary wages",
    "Casual loading",
    "Overtime",
    "Saturday penalties",
    "Sunday penalties",
  ]);
  const [clauseReferences, setClauseReferences] = useState("");
  const [shifts, setShifts] = useState<RosterShiftInput[]>(defaultShifts);

  // Reviewer sign-off state
  const [verifiedRates, setVerifiedRates] = useState(false);
  const [verifiedRules, setVerifiedRules] = useState(false);
  const [approvedContract, setApprovedContract] = useState(false);
  const [reviewerNotes, setReviewerNotes] = useState("");

  useEffect(() => {
    if (!data) return;
    const a = data.assessment;
    const c = data.contract;
    if (a) {
      setPayCycle(a.payCycle === "Fortnightly" ? "Fortnightly" : "Weekly");
      setEnteredFlatRate(String(a.enteredFlatRate ?? c?.rate ?? "45"));
      setRateStatutoryBasis(a.rateStatutoryBasis === "inclusive" ? "inclusive" : "exclusive");
      setStatutoryRatePct(String(a.statutoryRatePct ?? "12"));
      setAwardBaseHourlyRate(String(a.awardBaseHourlyRate ?? c?.auAwardMinHourlyRate ?? "26.97"));
      setCasualLoadingPct(String(a.casualLoadingPct ?? (c?.employmentType === "casual" ? "25" : "0")));
      setAllowancePerHour(String(a.allowancePerHour ?? "0"));
      setOrdinaryDailyLimit(String(a.assumptions?.ordinaryDailyLimit ?? "8"));
      setOtFirstHours(String(a.assumptions?.otFirstHours ?? "2"));
      setCoveredEntitlements(Array.isArray(a.coveredEntitlements) ? a.coveredEntitlements : []);
      setClauseReferences(a.clauseReferences || "");
      setShifts(Array.isArray(a.rosterShifts) && a.rosterShifts.length > 0 ? a.rosterShifts : defaultShifts());
      setVerifiedRates(Boolean(a.verifiedRates));
      setVerifiedRules(Boolean(a.verifiedRules));
      setApprovedContract(Boolean(a.approvedContract));
      setReviewerNotes(a.reviewerNotes || "");
    } else if (c) {
      setPayCycle(c.timesheetFrequency === "fortnightly" ? "Fortnightly" : "Weekly");
      setEnteredFlatRate(String(c.rate ?? "45"));
      setRateStatutoryBasis(c.rateStatutoryBasis === "inclusive" ? "inclusive" : "exclusive");
      setAwardBaseHourlyRate(String(c.auAwardMinHourlyRate ?? "26.97"));
      setCasualLoadingPct(c.employmentType === "casual" ? "25" : "0");
      if (Array.isArray(c.auCoveredEntitlements) && c.auCoveredEntitlements.length > 0) {
        setCoveredEntitlements(c.auCoveredEntitlements);
      }
    }
  }, [data]);

  const holidayMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of data?.holidays ?? []) {
      map.set(h.holidayDate, h.name);
    }
    return map;
  }, [data?.holidays]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest(
        "PUT",
        `/api/contracts/${contractId}/negotiated-rate-assessment`,
        {
          payCycle,
          enteredFlatRate: Number(enteredFlatRate) || 0,
          rateStatutoryBasis,
          statutoryRatePct: Number(statutoryRatePct) || 0,
          awardBaseHourlyRate: Number(awardBaseHourlyRate) || 0,
          casualLoadingPct: Number(casualLoadingPct) || 0,
          allowancePerHour: Number(allowancePerHour) || 0,
          workState: data?.contract?.auWorkState || null,
          coveredEntitlements,
          clauseReferences,
          ordinaryDailyLimit: Number(ordinaryDailyLimit) || 8,
          otFirstHours: Number(otFirstHours) || 2,
          multipliers: DEFAULT_NRC_MULTIPLIERS,
          shiftStartAfternoon: 12,
          shiftStartNight: 18,
          includeShiftPremium: false,
          rosterShifts: shifts,
        },
      );
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/contracts/nrc", contractId] });
      toast({
        title: "Negotiated rate assessment saved",
        description: "Calculation snapshot and Special Conditions draft updated.",
      });
    },
    onError: (err) => {
      toast({
        title: "Calculation failed",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    },
  });

  const reviewMutation = useMutation({
    mutationFn: async (reviewStatus: "needs_review" | "calculation_complete" | "approved") => {
      const res = await apiRequest(
        "PATCH",
        `/api/contracts/${contractId}/negotiated-rate-assessment/review`,
        {
          reviewStatus,
          verifiedRates,
          verifiedRules,
          approvedContract,
          reviewerNotes,
        },
      );
      return res.json();
    },
    onSuccess: (_res, status) => {
      queryClient.invalidateQueries({ queryKey: ["/api/contracts/nrc", contractId] });
      toast({
        title:
          status === "approved"
            ? "Assessment approved by authorised reviewer"
            : "Review status updated",
      });
    },
    onError: (err) => {
      toast({
        title: "Review update failed",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    },
  });

  if (isLoading) {
    return (
      <div className="p-4 rounded-xl border text-xs text-muted-foreground">
        Loading Australian Award / Negotiated Rate assessment...
      </div>
    );
  }

  const c = data?.contract;
  if (!c || String(c.countryId || "").toLowerCase() !== "au") return null;

  const isNegotiated = c.auRateMode === "negotiated_flat_rate";
  const calc = data?.assessment?.calculationSnapshot;
  const draft = data?.assessment?.specialConditionsDraft as string | null;

  const addShift = () => {
    const lastDate = shifts[shifts.length - 1]?.date || new Date().toISOString().slice(0, 10);
    const d = new Date(`${lastDate}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    setShifts((prev) => [
      ...prev,
      {
        id: `s${Date.now()}`,
        date: d.toISOString().slice(0, 10),
        start: "09:00",
        end: "17:30",
        breakMinutes: 30,
        notes: "",
      },
    ]);
  };

  const copyDraft = () => {
    if (!draft) return;
    navigator.clipboard?.writeText(draft);
    toast({ title: "Special Conditions draft copied to clipboard" });
  };

  const downloadDraft = () => {
    if (!draft) return;
    const url = URL.createObjectURL(new Blob([draft], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `special-conditions-${c.auAwardCode || "au"}-${contractId.slice(0, 8)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Card className="border-blue-200">
      <CardHeader
        className="pb-3 cursor-pointer select-none bg-blue-50/50 rounded-t-lg"
        onClick={() => setExpanded((e) => !e)}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-blue-700" />
            <div>
              <CardTitle className="text-sm">
                Australian Award / EBA &amp; Negotiated Rate Compliance Checker
              </CardTitle>
              <CardDescription className="text-xs">
                {c.auAwardCode
                  ? `${c.auAwardCode} · ${c.auClassificationName || "No classification"} · State: ${c.auWorkState || "Unset"}`
                  : "No Modern Award / EBA linked yet"}
              </CardDescription>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isNegotiated && statusBadge(data?.assessment?.reviewStatus)}
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </div>
        </div>
      </CardHeader>

      {expanded && (
        <CardContent className="pt-4 space-y-5">
          {/* Summary strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs p-3 rounded-lg bg-muted/40 border">
            <div>
              <div className="text-muted-foreground">Award / EBA</div>
              <div className="font-semibold">{c.auAwardCode || "—"}</div>
            </div>
            <div>
              <div className="text-muted-foreground">Rate Mode</div>
              <div className="font-semibold">
                {isNegotiated ? "Negotiated Flat Rate" : "Standard Award / EBA"}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Statutory Basis</div>
              <div className="font-semibold capitalize">
                {c.rateStatutoryBasis === "inclusive" ? "Includes Super" : "Excludes Super"}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Award Base Min</div>
              <div className="font-semibold">{fmtAud(c.auAwardMinHourlyRate)}/hr</div>
            </div>
          </div>

          {!isNegotiated ? (
            <p className="text-xs text-muted-foreground">
              This contract uses Standard Award / EBA Rates (penalties and overtime paid separately via rate lines). Switch the contract to Negotiated Flat Rate in Edit Contract if you want to model a contractual set-off arrangement.
            </p>
          ) : (
            <>
              <Alert className="bg-amber-50 border-amber-200 text-amber-950">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <AlertDescription className="text-xs">
                  Pre-engagement modelling supports contractual set-off review — an arithmetic surplus is <strong>not</strong> a statutory BOOT pass or legal compliance certificate. Actual timesheets must still be reconciled in each pay period without rolling surpluses across periods.
                </AlertDescription>
              </Alert>

              {/* Inputs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Pay Cycle</Label>
                  <Select
                    value={payCycle}
                    onValueChange={(v) => setPayCycle(v as "Weekly" | "Fortnightly")}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Weekly">Weekly</SelectItem>
                      <SelectItem value="Fortnightly">Fortnightly</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Negotiated Rate ($/hr)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    className="h-8 text-xs"
                    value={enteredFlatRate}
                    onChange={(e) => setEnteredFlatRate(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Rate Statutory Basis</Label>
                  <Select
                    value={rateStatutoryBasis}
                    onValueChange={(v) => setRateStatutoryBasis(v as "exclusive" | "inclusive")}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="exclusive">Excludes Super</SelectItem>
                      <SelectItem value="inclusive">Includes Super ({statutoryRatePct}%)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Award Base Rate ($/hr)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    className="h-8 text-xs"
                    value={awardBaseHourlyRate}
                    onChange={(e) => setAwardBaseHourlyRate(e.target.value)}
                  />
                </div>
              </div>

              {/* Identified Set-Off Entitlements */}
              <div className="space-y-2 p-3 rounded-lg border">
                <div className="text-xs font-semibold">
                  Identified Monetary Entitlements Intended for Contractual Set-Off
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {AU_SET_OFF_ENTITLEMENTS.map((item) => (
                    <label key={item} className="flex items-center gap-2 text-xs cursor-pointer">
                      <Checkbox
                        checked={coveredEntitlements.includes(item)}
                        onCheckedChange={(checked) =>
                          setCoveredEntitlements((prev) =>
                            checked ? [...prev, item] : prev.filter((x) => x !== item),
                          )
                        }
                      />
                      <span>{item}</span>
                    </label>
                  ))}
                </div>
                <Input
                  placeholder="Optional award/EBA clause references (e.g. Clauses 16, 25, 32)"
                  value={clauseReferences}
                  onChange={(e) => setClauseReferences(e.target.value)}
                  className="h-8 text-xs mt-1"
                />
              </div>

              {/* Anticipated Roster Table */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-blue-600" />
                    Anticipated Roster Pattern ({c.auWorkState || "State not set"} public holidays auto-checked)
                  </div>
                  <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={addShift}>
                    <Plus className="h-3 w-3 mr-1" />
                    Add Shift
                  </Button>
                </div>

                <div className="rounded-md border overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Date</TableHead>
                        <TableHead className="text-xs">Start</TableHead>
                        <TableHead className="text-xs">Finish</TableHead>
                        <TableHead className="text-xs w-24">Break (min)</TableHead>
                        <TableHead className="text-xs">Holiday</TableHead>
                        <TableHead className="w-10" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {shifts.map((sh) => {
                        const phName = holidayMap.get(sh.date);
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
                              {phName ? (
                                <Badge variant="secondary" className="text-[10px]">
                                  {phName}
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

                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => saveMutation.mutate()}
                    disabled={saveMutation.isPending}
                    data-testid="button-calculate-nrc"
                  >
                    {saveMutation.isPending ? "Calculating..." : "Calculate & Save Snapshot"}
                  </Button>
                </div>
              </div>

              {/* Calculation results */}
              {calc && (
                <div className="space-y-3 pt-2 border-t">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-2.5 rounded-md border bg-white">
                      <div className="text-muted-foreground">Payable Hours</div>
                      <div className="text-base font-bold">{Number(calc.totalHours || 0).toFixed(2)}</div>
                    </div>
                    <div className="p-2.5 rounded-md border bg-white">
                      <div className="text-muted-foreground">Modelled Award Total</div>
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
                          Number(calc.difference) < 0 ? "text-red-600" : "text-emerald-700"
                        }`}
                      >
                        {fmtAud(calc.difference)}
                      </div>
                    </div>
                  </div>

                  {Array.isArray(calc.warnings) && calc.warnings.length > 0 && (
                    <ul className="list-disc pl-5 text-xs text-amber-900 bg-amber-50/70 p-2.5 rounded-md border border-amber-200 space-y-0.5">
                      {calc.warnings.map((w: string, i: number) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  )}

                  {/* Special Conditions draft */}
                  {draft && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-semibold">
                          Engagement Schedule — Special Conditions (Draft)
                        </Label>
                        <div className="flex items-center gap-1.5">
                          <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={copyDraft}>
                            <Copy className="h-3 w-3 mr-1" />
                            Copy
                          </Button>
                          <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={downloadDraft}>
                            <Download className="h-3 w-3 mr-1" />
                            Download .txt
                          </Button>
                        </div>
                      </div>
                      <Textarea readOnly rows={8} value={draft} className="text-xs font-mono bg-muted/20" />
                    </div>
                  )}

                  {/* Authorised SDP Reviewer Sign-Off */}
                  {isSdpAdmin && (
                    <div className="p-3 rounded-lg border bg-slate-50 space-y-3">
                      <div className="text-xs font-semibold flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 text-blue-600" />
                        Authorised Reviewer Sign-Off (SDP Admin Only)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <Checkbox
                            checked={verifiedRates}
                            onCheckedChange={(v) => setVerifiedRates(Boolean(v))}
                          />
                          <span>Award / EBA rates reviewed</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <Checkbox
                            checked={verifiedRules}
                            onCheckedChange={(v) => setVerifiedRules(Boolean(v))}
                          />
                          <span>Rules &amp; roster pattern reviewed</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <Checkbox
                            checked={approvedContract}
                            onCheckedChange={(v) => setApprovedContract(Boolean(v))}
                          />
                          <span>Set-off entitlements approved</span>
                        </label>
                      </div>
                      <Input
                        placeholder="Reviewer notes / conditions..."
                        value={reviewerNotes}
                        onChange={(e) => setReviewerNotes(e.target.value)}
                        className="h-8 text-xs bg-white"
                      />
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={reviewMutation.isPending}
                          onClick={() => reviewMutation.mutate("needs_review")}
                        >
                          Mark Needs Review
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={
                            reviewMutation.isPending ||
                            !verifiedRates ||
                            !verifiedRules ||
                            !approvedContract
                          }
                          onClick={() => reviewMutation.mutate("approved")}
                          data-testid="button-approve-nrc"
                        >
                          <ShieldCheck className="h-3.5 w-3.5 mr-1.5" />
                          Approve Assessment
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </CardContent>
      )}
    </Card>
  );
}
