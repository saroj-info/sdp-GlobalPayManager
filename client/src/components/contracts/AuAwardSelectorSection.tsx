import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiRequest, extractApiErrorMessage, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { AU_JURISDICTIONS } from "@shared/auAwards";
import { extractAuStateFromAddress, type AuRateMode } from "@shared/auRateCalculation";
import { AlertTriangle, CheckCircle2, RefreshCw, Scale } from "lucide-react";

export interface AuAwardListItem {
  code: string;
  instrumentType: "modern_award" | "eba";
  name: string;
  ebaEmployerName?: string | null;
  latestSyncedFy?: string | null;
  lastSyncedAt?: string | null;
  ratesVerified?: boolean;
}

export interface AuAwardDetailsResponse {
  award: AuAwardListItem;
  financialYear: string | null;
  classifications: Array<{
    id: string;
    classification: string;
    parentClassificationName: string | null;
    basePayRateId: string | null;
    baseRate: string | null;
    baseRateType: string | null;
    calculatedRate: string | null;
    calculatedRateType: string | null;
    operativeFrom: string | null;
  }>;
  penalties: Array<{
    id: string;
    clauseDescription: string | null;
    penaltyDescription: string | null;
    employmentBasis: string;
    basePayRateId: string | null;
    rate: string | null;
    penaltyCalculatedValue: string | null;
  }>;
}

interface Props {
  auAwardCode: string;
  auAwardFy: string;
  auClassificationId: string;
  auClassificationName: string;
  auWorkState: string;
  auRateMode: string;
  employmentType: string;
  /** Auto-fill source for work state: AU business address (internal) or AU host client address/city */
  autoStateSource?: string | null;
  isSdpAdmin: boolean;
  onChange: (patch: {
    auAwardCode?: string;
    auAwardFy?: string;
    auClassificationId?: string;
    auClassificationName?: string;
    auWorkState?: string;
    auRateMode?: AuRateMode;
    auAwardMinHourlyRate?: string;
    rateStructure?: string;
  }) => void;
  onDetailsLoaded?: (details: AuAwardDetailsResponse | null) => void;
}

const fmtAud = (v: number | string | null | undefined) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return "—";
  return new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(n);
};

export function AuAwardSelectorSection({
  auAwardCode,
  auAwardFy,
  auClassificationId,
  auWorkState,
  auRateMode,
  employmentType,
  autoStateSource,
  isSdpAdmin,
  onChange,
  onDetailsLoaded,
}: Props) {
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [userTouchedState, setUserTouchedState] = useState(false);

  // Auto-fill AU work state from AU business (internal) or AU host client address/city
  useEffect(() => {
    if (userTouchedState || auWorkState) return;
    const detected = extractAuStateFromAddress(autoStateSource);
    if (detected) {
      onChange({ auWorkState: detected });
    }
  }, [autoStateSource, auWorkState, userTouchedState]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data: awardsPayload } = useQuery<{ awards: AuAwardListItem[] }>({
    queryKey: ["/api/au-awards"],
    queryFn: async () => (await apiRequest("GET", "/api/au-awards")).json(),
    staleTime: 60_000,
  });

  const filteredAwards = useMemo(() => {
    const list = awardsPayload?.awards ?? [];
    if (!search.trim()) return list;
    const q = search.trim().toLowerCase();
    return list.filter(
      (a) =>
        a.code.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        (a.ebaEmployerName || "").toLowerCase().includes(q),
    );
  }, [awardsPayload?.awards, search]);

  const selectedAward = useMemo(
    () => (awardsPayload?.awards ?? []).find((a) => a.code === auAwardCode) ?? null,
    [awardsPayload?.awards, auAwardCode],
  );

  const isSelectedSynced =
    selectedAward?.instrumentType === "eba" || Boolean(selectedAward?.lastSyncedAt);

  const { data: details, isLoading: detailsLoading } = useQuery<AuAwardDetailsResponse>({
    queryKey: ["/api/au-awards/details", auAwardCode, auAwardFy || "2026-27"],
    queryFn: async () => {
      const fy = auAwardFy || selectedAward?.latestSyncedFy || "2026-27";
      const res = await apiRequest(
        "GET",
        `/api/au-awards/${encodeURIComponent(auAwardCode)}/details?financialYear=${encodeURIComponent(fy)}`,
      );
      return res.json();
    },
    enabled: Boolean(auAwardCode) && isSelectedSynced,
  });

  useEffect(() => {
    if (onDetailsLoaded) {
      onDetailsLoaded(details ?? null);
    }
  }, [details, onDetailsLoaded]);

  const syncInlineMutation = useMutation({
    mutationFn: async (code: string) => {
      const res = await apiRequest("POST", `/api/admin/au-awards/${code}/sync`, {
        financialYear: "2026-27",
        includeNonAdult: false,
      });
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/au-awards"] });
      queryClient.invalidateQueries({ queryKey: ["/api/au-awards/details", auAwardCode] });
      toast({
        title: `${data.awardCode} synced (2026–27)`,
        description: `Loaded ${data.classifications} classifications and ${data.penalties} penalty rates.`,
      });
    },
    onError: (err) => {
      toast({
        title: "Sync failed",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    },
  });

  const selectedClassification = useMemo(
    () => details?.classifications?.find((c) => c.id === auClassificationId) ?? null,
    [details?.classifications, auClassificationId],
  );

  const isCasual = employmentType === "casual";
  const baseMinHourly = selectedClassification?.calculatedRate
    ? Number(selectedClassification.calculatedRate)
    : 0;
  const casualMinHourly = baseMinHourly > 0 ? baseMinHourly * 1.25 : 0;

  return (
    <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/40 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Scale className="h-4 w-4 text-blue-700" />
          <h4 className="text-sm font-semibold text-secondary-900">
            Australian Modern Award / EBA &amp; Work State
          </h4>
        </div>
        <Badge variant="outline" className="text-xs border-blue-300 text-blue-800">
          FY {auAwardFy || "2026-27"}
        </Badge>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Award / EBA Picker */}
        <div className="space-y-1.5 md:col-span-2">
          <Label>Modern Award or Enterprise Agreement (EBA)</Label>
          <Input
            placeholder="Filter awards/EBAs by code (e.g. MA000002), name, or employer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 text-xs bg-white mb-1.5"
          />
          <Select
            value={auAwardCode || "NONE"}
            onValueChange={(val) => {
              if (val === "NONE") {
                onChange({
                  auAwardCode: "",
                  auAwardFy: "2026-27",
                  auClassificationId: "",
                  auClassificationName: "",
                  auAwardMinHourlyRate: "",
                });
                return;
              }
              const picked = (awardsPayload?.awards ?? []).find((a) => a.code === val);
              onChange({
                auAwardCode: val,
                auAwardFy: picked?.latestSyncedFy || "2026-27",
                auClassificationId: "",
                auClassificationName: "",
                auAwardMinHourlyRate: "",
              });
            }}
          >
            <SelectTrigger className="bg-white" data-testid="select-contract-au-award">
              <SelectValue placeholder="Select an Australian Modern Award or EBA..." />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              <SelectItem value="NONE">None / Award-free</SelectItem>
              {filteredAwards.map((a) => (
                <SelectItem key={a.code} value={a.code}>
                  {a.instrumentType === "eba" ? "[EBA] " : ""}
                  {a.code} — {a.name}
                  {a.instrumentType === "modern_award" && !a.lastSyncedAt ? " (not synced)" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {selectedAward && selectedAward.instrumentType === "modern_award" && !isSelectedSynced && (
            <div className="flex items-center justify-between gap-2 p-2.5 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900 mt-1.5">
              <div className="flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span>
                  2026–27 rates for {selectedAward.code} have not been synced from Fair Work yet.
                </span>
              </div>
              {isSdpAdmin && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs bg-white"
                  disabled={syncInlineMutation.isPending}
                  onClick={() => syncInlineMutation.mutate(selectedAward.code)}
                >
                  <RefreshCw
                    className={`h-3 w-3 mr-1 ${syncInlineMutation.isPending ? "animate-spin" : ""}`}
                  />
                  Sync 2026–27
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Classification Picker */}
        <div className="space-y-1.5">
          <Label>Award / EBA Classification</Label>
          <Select
            value={auClassificationId || "NONE"}
            disabled={!auAwardCode || !isSelectedSynced || detailsLoading}
            onValueChange={(val) => {
              if (val === "NONE") {
                onChange({
                  auClassificationId: "",
                  auClassificationName: "",
                  auAwardMinHourlyRate: "",
                });
                return;
              }
              const cls = details?.classifications?.find((c) => c.id === val);
              onChange({
                auClassificationId: val,
                auClassificationName: cls?.classification ?? "",
                auAwardMinHourlyRate: cls?.calculatedRate ?? "",
              });
            }}
          >
            <SelectTrigger className="bg-white" data-testid="select-contract-au-classification">
              <SelectValue
                placeholder={
                  !auAwardCode
                    ? "Select an award or EBA first"
                    : !isSelectedSynced
                      ? "Sync award to load classifications"
                      : detailsLoading
                        ? "Loading classifications..."
                        : "Select classification..."
                }
              />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              <SelectItem value="NONE">Select classification...</SelectItem>
              {(details?.classifications ?? []).map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.classification} — {fmtAud(c.calculatedRate)}/hr
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Work State / Territory */}
        <div className="space-y-1.5">
          <Label>Work State / Territory (Public Holidays)</Label>
          <Select
            value={auWorkState || "UNSET"}
            onValueChange={(val) => {
              setUserTouchedState(true);
              onChange({ auWorkState: val === "UNSET" ? "" : val });
            }}
          >
            <SelectTrigger className="bg-white" data-testid="select-contract-au-state">
              <SelectValue placeholder="Select state / territory..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="UNSET">Select state / territory...</SelectItem>
              {AU_JURISDICTIONS.map((st) => (
                <SelectItem key={st} value={st}>
                  {st}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Rate Mode: Standard Award/EBA vs Negotiated Flat Rate */}
        {auAwardCode && (
          <div className="space-y-1.5 md:col-span-2">
            <Label>Award Rate Arrangement</Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() =>
                  onChange({
                    auRateMode: "standard_award",
                    rateStructure: "multiple",
                  })
                }
                className={`p-3 rounded-lg border text-left transition-all ${
                  (auRateMode || "standard_award") === "standard_award"
                    ? "border-blue-600 bg-white ring-1 ring-blue-600"
                    : "border-gray-200 bg-white/70 hover:bg-white"
                }`}
              >
                <div className="text-xs font-semibold text-secondary-900">
                  Standard Award / EBA Rates (Multiple Rates)
                </div>
                <div className="text-[11px] text-muted-foreground mt-0.5">
                  Penalties, weekend, public holiday &amp; overtime rates paid separately using {isCasual ? "Casual" : "Full-time / Part-time"} multipliers.
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  onChange({
                    auRateMode: "negotiated_flat_rate",
                    rateStructure: "single",
                  })
                }
                className={`p-3 rounded-lg border text-left transition-all ${
                  auRateMode === "negotiated_flat_rate"
                    ? "border-blue-600 bg-white ring-1 ring-blue-600"
                    : "border-gray-200 bg-white/70 hover:bg-white"
                }`}
              >
                <div className="text-xs font-semibold text-secondary-900">
                  Negotiated Flat Rate (Contractual Set-Off)
                </div>
                <div className="text-[11px] text-muted-foreground mt-0.5">
                  Single negotiated wage intended to satisfy explicitly identified entitlements, reconciled per pay period.
                </div>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Benchmark preview banner when classification selected */}
      {selectedClassification && (
        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-white border border-blue-200 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              <strong>Minimum Base:</strong> {fmtAud(baseMinHourly)}/hr
            </span>
            {isCasual && (
              <span>
                <strong>Casual Minimum (125%):</strong> {fmtAud(casualMinHourly)}/hr
              </span>
            )}
            <span className="text-muted-foreground">
              Operative from {selectedClassification.operativeFrom || "2026-07-01"}
            </span>
          </div>
          {selectedAward?.ratesVerified ? (
            <Badge className="bg-emerald-600 text-white text-[10px]">
              <CheckCircle2 className="h-3 w-3 mr-1" />
              Rates Verified
            </Badge>
          ) : (
            <Badge variant="outline" className="border-amber-500 text-amber-700 text-[10px]">
              Rates Unverified — Review Required
            </Badge>
          )}
        </div>
      )}
    </div>
  );
}
