import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { AU_JURISDICTIONS } from "@shared/auAwards";
import { extractAuStateFromAddress, findAwardClassification, type AuRateMode } from "@shared/auRateCalculation";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronsUpDown,
  RefreshCw,
  Scale,
  Search,
} from "lucide-react";
import { extractApiErrorMessage } from "@/lib/apiError";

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
    classificationFixedId: number | null;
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
  auClassificationFixedId: number | null;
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
    auClassificationFixedId?: number | null;
    auClassificationName?: string;
    auWorkState?: string;
    auRateMode?: AuRateMode;
    auAwardMinHourlyRate?: string;
    rateStructure?: string;
    rateType?: string;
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
  auClassificationFixedId,
  auClassificationName,
  auWorkState,
  auRateMode,
  employmentType,
  autoStateSource,
  isSdpAdmin,
  onChange,
  onDetailsLoaded,
}: Props) {
  const { toast } = useToast();
  const [awardPickerOpen, setAwardPickerOpen] = useState(false);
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

  const allAwards = awardsPayload?.awards ?? [];

  const filteredAwards = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? allAwards.filter(
          (a) =>
            a.code.toLowerCase().includes(q) ||
            a.name.toLowerCase().includes(q) ||
            (a.ebaEmployerName || "").toLowerCase().includes(q),
        )
      : allAwards;
    // Show synced awards & EBAs first so the most-used ones are immediately visible
    return [...list].sort((a, b) => {
      const aReady = a.instrumentType === "eba" || Boolean(a.lastSyncedAt) ? 0 : 1;
      const bReady = b.instrumentType === "eba" || Boolean(b.lastSyncedAt) ? 0 : 1;
      if (aReady !== bReady) return aReady - bReady;
      return a.code.localeCompare(b.code);
    });
  }, [allAwards, search]);

  const selectedAward = useMemo(
    () => allAwards.find((a) => a.code === auAwardCode) ?? null,
    [allAwards, auAwardCode],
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
    () =>
      findAwardClassification(details?.classifications, {
        id: auClassificationId,
        fixedId: auClassificationFixedId,
        name: auClassificationName,
      }),
    [details?.classifications, auClassificationId, auClassificationFixedId, auClassificationName],
  );

  const isCasual = employmentType === "casual";
  const baseMinHourly = selectedClassification?.calculatedRate
    ? Number(selectedClassification.calculatedRate)
    : 0;
  const casualMinHourly = baseMinHourly > 0 ? baseMinHourly * 1.25 : 0;

  const handleSelectAward = (award: AuAwardListItem | null) => {
    setAwardPickerOpen(false);
    setSearch("");
    if (!award) {
      onChange({
        auAwardCode: "",
        auAwardFy: "2026-27",
        auClassificationId: "",
        auClassificationFixedId: null,
        auClassificationName: "",
        auAwardMinHourlyRate: "",
      });
      return;
    }
    const mode: AuRateMode =
      auRateMode === "negotiated_flat_rate" ? "negotiated_flat_rate" : "standard_award";
    onChange({
      auAwardCode: award.code,
      auAwardFy: award.latestSyncedFy || "2026-27",
      auClassificationId: "",
      auClassificationFixedId: null,
      auClassificationName: "",
      auAwardMinHourlyRate: "",
      auRateMode: mode,
      rateStructure: mode === "negotiated_flat_rate" ? "single" : "multiple",
    });
  };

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
        {/* Single Searchable Award / EBA Combobox */}
        <div className="space-y-1.5 md:col-span-2">
          <Label>Modern Award or Enterprise Agreement (EBA)</Label>
          <Popover open={awardPickerOpen} onOpenChange={setAwardPickerOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                role="combobox"
                aria-expanded={awardPickerOpen}
                className="w-full justify-between bg-white font-normal text-left h-10"
                data-testid="select-contract-au-award"
              >
                <span className="truncate">
                  {selectedAward ? (
                    <>
                      {selectedAward.instrumentType === "eba" ? "[EBA] " : ""}
                      <span className="font-medium">{selectedAward.code}</span> — {selectedAward.name}
                    </>
                  ) : (
                    <span className="text-muted-foreground">
                      Search and select a Modern Award or EBA (optional)...
                    </span>
                  )}
                </span>
                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              className="w-[var(--radix-popover-trigger-width)] p-0"
              align="start"
            >
              <div className="flex items-center border-b px-2.5 py-2 gap-2">
                <Search className="h-4 w-4 text-muted-foreground shrink-0" />
                <Input
                  autoFocus
                  placeholder="Type code (e.g. MA000002), award name, or EBA employer..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-7 border-0 p-0 text-xs shadow-none focus-visible:ring-0"
                />
                {search && (
                  <span className="text-[11px] text-muted-foreground shrink-0">
                    {filteredAwards.length} found
                  </span>
                )}
              </div>
              <div className="max-h-64 overflow-y-auto p-1">
                <button
                  type="button"
                  onClick={() => handleSelectAward(null)}
                  className={`w-full flex items-center gap-2 rounded-sm px-2 py-1.5 text-xs text-left hover:bg-accent ${
                    !auAwardCode ? "bg-accent/60 font-medium" : ""
                  }`}
                >
                  <Check className={`h-3.5 w-3.5 shrink-0 ${!auAwardCode ? "opacity-100" : "opacity-0"}`} />
                  <span>None / Award-free</span>
                </button>
                {filteredAwards.length === 0 ? (
                  <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                    No matching awards or EBAs found.
                  </div>
                ) : (
                  filteredAwards.map((a) => {
                    const isSelected = a.code === auAwardCode;
                    const isReady = a.instrumentType === "eba" || Boolean(a.lastSyncedAt);
                    return (
                      <button
                        key={a.code}
                        type="button"
                        onClick={() => handleSelectAward(a)}
                        className={`w-full flex items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-xs text-left hover:bg-accent ${
                          isSelected ? "bg-accent/60 font-medium" : ""
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Check
                            className={`h-3.5 w-3.5 shrink-0 ${isSelected ? "opacity-100" : "opacity-0"}`}
                          />
                          <span className="truncate">
                            {a.instrumentType === "eba" && (
                              <span className="text-purple-700 font-semibold mr-1">[EBA]</span>
                            )}
                            <span className="font-mono font-semibold">{a.code}</span> — {a.name}
                          </span>
                        </div>
                        {isReady ? (
                          <Badge
                            variant="secondary"
                            className="text-[10px] shrink-0 bg-emerald-50 text-emerald-700 border border-emerald-200"
                          >
                            {a.instrumentType === "eba" ? "EBA" : "Synced"}
                          </Badge>
                        ) : (
                          <span className="text-[10px] text-muted-foreground shrink-0">
                            Not synced
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </PopoverContent>
          </Popover>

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
            value={selectedClassification?.id ?? "NONE"}
            disabled={!auAwardCode || !isSelectedSynced || detailsLoading}
            onValueChange={(val) => {
              if (val === "NONE") {
                onChange({
                  auClassificationId: "",
                  auClassificationFixedId: null,
                  auClassificationName: "",
                  auAwardMinHourlyRate: "",
                });
                return;
              }
              const cls = details?.classifications?.find((c) => c.id === val);
              onChange({
                auClassificationId: val,
                auClassificationFixedId: cls?.classificationFixedId ?? null,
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
                data-testid="button-au-mode-standard"
              >
                <div className="text-xs font-semibold text-secondary-900">
                  Standard Award / EBA Rates
                </div>
                <div className="text-[11px] text-muted-foreground mt-0.5">
                  Auto-selects <strong>Multiple Rates / Penalty Rates</strong> below using{" "}
                  {isCasual ? "Casual" : "Full-time / Part-time"} multipliers.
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
                data-testid="button-au-mode-negotiated"
              >
                <div className="text-xs font-semibold text-secondary-900">
                  Negotiated Flat Rate (Contractual Set-Off)
                </div>
                <div className="text-[11px] text-muted-foreground mt-0.5">
                  Auto-selects <strong>Single Rate</strong> below for a flat wage reconciled per pay period.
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
