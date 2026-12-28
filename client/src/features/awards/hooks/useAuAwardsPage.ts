/** State, queries and saves of the AU awards page, shared by its tabs and dialogs. */
import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { usePageHeader } from "@/contexts/AuthenticatedLayoutContext";
import {
  type PublicHoliday,
  type AwardSummary,
  type FwcAward,
  type AwardDetailsPayload,
} from "@/features/awards/lib/auAwardsPage";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { extractApiErrorMessage } from "@/lib/apiError";

export function useAuAwardsPage() {
  const { toast } = useToast();
  usePageHeader(
    "AU Awards, EBAs & Public Holidays",
    "Sync Fair Work Commission 2026–27+ Modern Awards, manage custom Enterprise Agreements (EBAs), and maintain Australian state public holidays",
  );

  const { data: currentUser, isLoading: userLoading } = useQuery({
    queryKey: ["/api/auth/user"],
  });
  const sdpRole = (currentUser as any)?.sdpRole;
  const isSdp = (currentUser as any)?.userType === "sdp_internal";
  const canMutate = sdpRole === "sdp_super_admin" || sdpRole === "sdp_admin";

  // Awards & EBAs tab state
  const [selectedFy, setSelectedFy] = useState<string>("2026-27");
  const [awardSearch, setAwardSearch] = useState("");
  const [awardFilter, setAwardFilter] = useState<
    "all" | "modern_award" | "eba" | "synced" | "verified"
  >("all");
  const [syncingCode, setSyncingCode] = useState<string | null>(null);
  const [inspectCode, setInspectCode] = useState<string | null>(null);
  const [inspectFy, setInspectFy] = useState<string | undefined>(undefined);
  const [penaltyBasisFilter, setPenaltyBasisFilter] = useState<"all" | "casual" | "full_part_time">("all");
  const [penaltyClauseFilter, setPenaltyClauseFilter] = useState<string>("ALL");
  const [penaltyClassFilter, setPenaltyClassFilter] = useState<string>("ALL");

  // Create EBA modal + inline EBA line-item forms
  const [ebaModalOpen, setEbaModalOpen] = useState(false);
  const [ebaForm, setEbaForm] = useState({
    code: "",
    name: "",
    ebaAgreementId: "",
    ebaEmployerName: "",
    awardOperativeFrom: "2026-07-01",
    awardOperativeTo: "",
    ebaNotes: "",
    financialYear: "2026-27",
  });
  const [ebaClsForm, setEbaClsForm] = useState({
    classification: "",
    parentClassificationName: "",
    baseRate: "",
    baseRateType: "Hourly" as "Hourly" | "Weekly" | "Annual",
    calculatedRate: "",
  });
  const [ebaPenForm, setEbaPenForm] = useState({
    employmentBasis: "casual" as "casual" | "full_part_time" | "all",
    basePayRateId: "ALL",
    clauseDescription: "",
    penaltyDescription: "",
    rate: "",
    penaltyCalculatedValue: "",
  });
  const [ebaAlwForm, setEbaAlwForm] = useState({
    allowanceType: "wage" as "wage" | "expense",
    clauses: "",
    allowance: "",
    isAllPurpose: false,
    allowanceAmount: "",
    paymentFrequency: "per hour",
  });

  // Public holidays tab state
  const [holidayState, setHolidayState] = useState<string>("ALL");
  const [holidayFy, setHolidayFy] = useState<string>("2026-27");
  const [holidaySearch, setHolidaySearch] = useState("");
  const [holidayModalOpen, setHolidayModalOpen] = useState(false);
  const [editingHoliday, setEditingHoliday] = useState<PublicHoliday | null>(null);
  const [holidayForm, setHolidayForm] = useState({
    jurisdiction: "NSW",
    holidayDate: "2026-10-05",
    name: "",
    isPartDay: false,
    partDayStart: "19:00",
    partDayEnd: "24:00",
    isRegional: false,
    regionalNote: "",
    source: "",
    isVerified: false,
  });

  const { data: summary } = useQuery<AwardSummary>({
    queryKey: ["/api/admin/au-awards/summary"],
    enabled: isSdp,
  });

  const { data: awardsData, isLoading: awardsLoading } = useQuery<{ awards: FwcAward[] }>({
    queryKey: ["/api/admin/au-awards", awardSearch, awardFilter],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (awardSearch.trim()) qs.set("search", awardSearch.trim());
      if (awardFilter !== "all") qs.set("filter", awardFilter);
      const res = await apiRequest("GET", `/api/admin/au-awards?${qs.toString()}`);
      return res.json();
    },
    enabled: isSdp,
  });

  const { data: inspectData, isLoading: inspectLoading } = useQuery<AwardDetailsPayload>({
    queryKey: ["/api/admin/au-awards/details", inspectCode, inspectFy],
    queryFn: async () => {
      const qs = inspectFy ? `?financialYear=${encodeURIComponent(inspectFy)}` : "";
      const res = await apiRequest("GET", `/api/admin/au-awards/${inspectCode}/details${qs}`);
      return res.json();
    },
    enabled: Boolean(inspectCode) && isSdp,
  });

  const { data: holidaysData, isLoading: holidaysLoading } = useQuery<{ holidays: PublicHoliday[] }>({
    queryKey: ["/api/admin/public-holidays", holidayState, holidayFy, holidaySearch],
    queryFn: async () => {
      const qs = new URLSearchParams({ countryCode: "AU" });
      if (holidayState !== "ALL") qs.set("jurisdiction", holidayState);
      if (holidayFy !== "ALL") qs.set("financialYear", holidayFy);
      if (holidaySearch.trim()) qs.set("search", holidaySearch.trim());
      const res = await apiRequest("GET", `/api/admin/public-holidays?${qs.toString()}`);
      return res.json();
    },
    enabled: isSdp,
  });

  const invalidateAwards = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/admin/au-awards/summary"] });
    queryClient.invalidateQueries({ queryKey: ["/api/admin/au-awards"] });
    if (inspectCode) {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/au-awards/details", inspectCode] });
    }
  };

  const invalidateHolidays = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/admin/au-awards/summary"] });
    queryClient.invalidateQueries({ queryKey: ["/api/admin/public-holidays"] });
  };

  const syncCatalogMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/admin/au-awards/sync-catalog");
      return res.json();
    },
    onSuccess: (data) => {
      invalidateAwards();
      toast({
        title: "Award catalog synced",
        description: `Loaded ${data.syncedAwards} Fair Work Modern Award headers.`,
      });
    },
    onError: (err) => {
      toast({
        title: "Catalog sync failed",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    },
  });

  const syncAwardMutation = useMutation({
    mutationFn: async (code: string) => {
      setSyncingCode(code);
      const res = await apiRequest("POST", `/api/admin/au-awards/${code}/sync`, {
        financialYear: selectedFy,
        includeNonAdult: false,
      });
      return res.json();
    },
    onSuccess: (data) => {
      invalidateAwards();
      toast({
        title: `${data.awardCode} synced (${data.financialYear})`,
        description: `Stored ${data.classifications} pay rates, ${data.penalties} penalties, and ${data.allowances} allowances.`,
      });
    },
    onError: (err) => {
      toast({
        title: "Award sync failed",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    },
    onSettled: () => setSyncingCode(null),
  });

  const refreshSyncedMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/admin/au-awards/refresh-synced", {
        financialYear: selectedFy,
      });
      return res.json();
    },
    onSuccess: (data) => {
      invalidateAwards();
      toast({
        title: `Refreshed ${data.awardsRefreshed} awards for ${data.financialYear}`,
        description: `${data.totalRecords} total rows stored.${data.errors?.length ? ` ${data.errors.length} errors logged.` : ""}`,
      });
    },
    onError: (err) => {
      toast({
        title: "Annual refresh failed",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    },
  });

  const verifyAwardMutation = useMutation({
    mutationFn: async ({ code, verified }: { code: string; verified: boolean }) => {
      const res = await apiRequest("PATCH", `/api/admin/au-awards/${code}/verify`, { verified });
      return res.json();
    },
    onSuccess: (_data, vars) => {
      invalidateAwards();
      toast({
        title: vars.verified ? `${vars.code} marked verified` : `${vars.code} verification cleared`,
      });
    },
    onError: (err) => {
      toast({
        title: "Update failed",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    },
  });

  const createEbaMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/admin/au-awards/eba", ebaForm);
      return res.json();
    },
    onSuccess: (data) => {
      invalidateAwards();
      setEbaModalOpen(false);
      setEbaForm({
        code: "",
        name: "",
        ebaAgreementId: "",
        ebaEmployerName: "",
        awardOperativeFrom: "2026-07-01",
        awardOperativeTo: "",
        ebaNotes: "",
        financialYear: selectedFy,
      });
      toast({
        title: `Enterprise Agreement ${data.award.code} created`,
        description: "Open Manage Rates to add classifications, penalties, and allowances.",
      });
      setInspectCode(data.award.code);
      setInspectFy(data.award.latestSyncedFy ?? selectedFy);
    },
    onError: (err) => {
      toast({
        title: "Could not create EBA",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    },
  });

  const deleteEbaMutation = useMutation({
    mutationFn: async (code: string) => {
      const res = await apiRequest("DELETE", `/api/admin/au-awards/eba/${code}`);
      return res.json();
    },
    onSuccess: (_data, code) => {
      invalidateAwards();
      if (inspectCode === code) setInspectCode(null);
      toast({ title: `Enterprise Agreement ${code} deleted` });
    },
    onError: (err) => {
      toast({
        title: "Delete failed",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    },
  });

  const addEbaClsMutation = useMutation({
    mutationFn: async () => {
      if (!inspectCode) throw new Error("No EBA selected");
      const base = Number(ebaClsForm.baseRate);
      const hourly = ebaClsForm.calculatedRate ? Number(ebaClsForm.calculatedRate) : base;
      const res = await apiRequest("POST", `/api/admin/au-awards/eba/${inspectCode}/classifications`, {
        financialYear: inspectFy || selectedFy,
        classification: ebaClsForm.classification,
        parentClassificationName: ebaClsForm.parentClassificationName || null,
        baseRate: base,
        baseRateType: ebaClsForm.baseRateType,
        calculatedRate: hourly,
      });
      return res.json();
    },
    onSuccess: () => {
      invalidateAwards();
      setEbaClsForm({
        classification: "",
        parentClassificationName: "",
        baseRate: "",
        baseRateType: "Hourly",
        calculatedRate: "",
      });
      toast({ title: "Classification added to EBA" });
    },
    onError: (err) => {
      toast({
        title: "Failed to add classification",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    },
  });

  const deleteEbaClsMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("DELETE", `/api/admin/au-awards/eba/${inspectCode}/classifications/${id}`);
      return res.json();
    },
    onSuccess: () => {
      invalidateAwards();
      toast({ title: "Classification removed" });
    },
  });

  const addEbaPenMutation = useMutation({
    mutationFn: async () => {
      if (!inspectCode) throw new Error("No EBA selected");
      const res = await apiRequest("POST", `/api/admin/au-awards/eba/${inspectCode}/penalties`, {
        financialYear: inspectFy || selectedFy,
        employmentBasis: ebaPenForm.employmentBasis,
        basePayRateId: ebaPenForm.basePayRateId === "ALL" ? null : ebaPenForm.basePayRateId,
        clauseDescription: ebaPenForm.clauseDescription,
        penaltyDescription: ebaPenForm.penaltyDescription,
        rate: ebaPenForm.rate ? Number(ebaPenForm.rate) : null,
        penaltyCalculatedValue: ebaPenForm.penaltyCalculatedValue
          ? Number(ebaPenForm.penaltyCalculatedValue)
          : null,
      });
      return res.json();
    },
    onSuccess: () => {
      invalidateAwards();
      setEbaPenForm({
        employmentBasis: "casual",
        basePayRateId: "ALL",
        clauseDescription: "",
        penaltyDescription: "",
        rate: "",
        penaltyCalculatedValue: "",
      });
      toast({ title: "Penalty / overtime rate added to EBA" });
    },
    onError: (err) => {
      toast({
        title: "Failed to add penalty",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    },
  });

  const deleteEbaPenMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("DELETE", `/api/admin/au-awards/eba/${inspectCode}/penalties/${id}`);
      return res.json();
    },
    onSuccess: () => {
      invalidateAwards();
      toast({ title: "Penalty removed" });
    },
  });

  const addEbaAlwMutation = useMutation({
    mutationFn: async () => {
      if (!inspectCode) throw new Error("No EBA selected");
      const res = await apiRequest("POST", `/api/admin/au-awards/eba/${inspectCode}/allowances`, {
        financialYear: inspectFy || selectedFy,
        allowanceType: ebaAlwForm.allowanceType,
        clauses: ebaAlwForm.clauses || null,
        allowance: ebaAlwForm.allowance,
        isAllPurpose: ebaAlwForm.isAllPurpose,
        allowanceAmount: Number(ebaAlwForm.allowanceAmount),
        paymentFrequency: ebaAlwForm.paymentFrequency || "per hour",
      });
      return res.json();
    },
    onSuccess: () => {
      invalidateAwards();
      setEbaAlwForm({
        allowanceType: "wage",
        clauses: "",
        allowance: "",
        isAllPurpose: false,
        allowanceAmount: "",
        paymentFrequency: "per hour",
      });
      toast({ title: "Allowance added to EBA" });
    },
    onError: (err) => {
      toast({
        title: "Failed to add allowance",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    },
  });

  const deleteEbaAlwMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("DELETE", `/api/admin/au-awards/eba/${inspectCode}/allowances/${id}`);
      return res.json();
    },
    onSuccess: () => {
      invalidateAwards();
      toast({ title: "Allowance removed" });
    },
  });

  const seedHolidaysMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/admin/public-holidays/seed-au");
      return res.json();
    },
    onSuccess: (data) => {
      invalidateHolidays();
      toast({
        title: "Australian public holidays seeded",
        description: `Added ${data.inserted} new entries (${data.total} baseline entries checked across all 8 states/territories). Review and verify against state gazettes.`,
      });
    },
    onError: (err) => {
      toast({
        title: "Seed failed",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    },
  });

  const saveHolidayMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        countryCode: "AU",
        jurisdiction: holidayForm.jurisdiction,
        holidayDate: holidayForm.holidayDate,
        name: holidayForm.name,
        isPartDay: holidayForm.isPartDay,
        partDayStart: holidayForm.isPartDay ? holidayForm.partDayStart : null,
        partDayEnd: holidayForm.isPartDay ? holidayForm.partDayEnd : null,
        isRegional: holidayForm.isRegional,
        regionalNote: holidayForm.isRegional ? holidayForm.regionalNote : null,
        source: holidayForm.source || "Manual admin entry",
        isVerified: holidayForm.isVerified,
      };
      const res = editingHoliday
        ? await apiRequest("PUT", `/api/admin/public-holidays/${editingHoliday.id}`, payload)
        : await apiRequest("POST", "/api/admin/public-holidays", payload);
      return res.json();
    },
    onSuccess: () => {
      invalidateHolidays();
      setHolidayModalOpen(false);
      setEditingHoliday(null);
      toast({ title: editingHoliday ? "Public holiday updated" : "Public holiday added" });
    },
    onError: (err) => {
      toast({
        title: "Save failed",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    },
  });

  const deleteHolidayMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("DELETE", `/api/admin/public-holidays/${id}`);
      return res.json();
    },
    onSuccess: () => {
      invalidateHolidays();
      toast({ title: "Public holiday deleted" });
    },
    onError: (err) => {
      toast({
        title: "Delete failed",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    },
  });

  const bulkVerifyHolidaysMutation = useMutation({
    mutationFn: async ({ ids, verified }: { ids: string[]; verified: boolean }) => {
      const res = await apiRequest("PATCH", "/api/admin/public-holidays/verify-bulk", {
        ids,
        verified,
      });
      return res.json();
    },
    onSuccess: (data, vars) => {
      invalidateHolidays();
      toast({
        title: vars.verified
          ? `Verified ${data.updated} public holidays`
          : `Cleared verification on ${data.updated} public holidays`,
      });
    },
    onError: (err) => {
      toast({
        title: "Bulk update failed",
        description: extractApiErrorMessage(err),
        variant: "destructive",
      });
    },
  });

  const openAddHoliday = () => {
    setEditingHoliday(null);
    setHolidayForm({
      jurisdiction: holidayState !== "ALL" ? holidayState : "NSW",
      holidayDate: "2026-10-05",
      name: "",
      isPartDay: false,
      partDayStart: "19:00",
      partDayEnd: "24:00",
      isRegional: false,
      regionalNote: "",
      source: "",
      isVerified: false,
    });
    setHolidayModalOpen(true);
  };

  const openEditHoliday = (h: PublicHoliday) => {
    setEditingHoliday(h);
    setHolidayForm({
      jurisdiction: h.jurisdiction,
      holidayDate: h.holidayDate,
      name: h.name,
      isPartDay: h.isPartDay,
      partDayStart: h.partDayStart || "19:00",
      partDayEnd: h.partDayEnd || "24:00",
      isRegional: h.isRegional,
      regionalNote: h.regionalNote || "",
      source: h.source || "",
      isVerified: h.isVerified,
    });
    setHolidayModalOpen(true);
  };

  const visibleHolidays = holidaysData?.holidays ?? [];
  const unverifiedVisibleIds = useMemo(
    () => visibleHolidays.filter((h) => !h.isVerified).map((h) => h.id),
    [visibleHolidays],
  );

  const classificationNameByBaseRateId = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of inspectData?.classifications ?? []) {
      if (c.basePayRateId && !map.has(c.basePayRateId)) {
        map.set(c.basePayRateId, c.classification);
      }
    }
    return map;
  }, [inspectData?.classifications]);

  const penaltyBasisCounts = useMemo(() => {
    const rows = inspectData?.penalties ?? [];
    let casual = 0;
    let fullPartTime = 0;
    for (const p of rows) {
      if (p.employmentBasis === "casual") casual += 1;
      else if (p.employmentBasis === "full_part_time") fullPartTime += 1;
    }
    return { total: rows.length, casual, fullPartTime };
  }, [inspectData?.penalties]);

  const penaltyClauseOptions = useMemo(() => {
    const rows = inspectData?.penalties ?? [];
    const filteredByBasis =
      penaltyBasisFilter === "all"
        ? rows
        : rows.filter((p) => p.employmentBasis === penaltyBasisFilter);
    return Array.from(
      new Set(filteredByBasis.map((p) => p.clauseDescription).filter((x): x is string => Boolean(x))),
    ).sort();
  }, [inspectData?.penalties, penaltyBasisFilter]);

  const filteredPenalties = useMemo(() => {
    const rows = inspectData?.penalties ?? [];
    return rows.filter((p) => {
      if (penaltyBasisFilter !== "all" && p.employmentBasis !== penaltyBasisFilter) return false;
      if (penaltyClauseFilter !== "ALL" && p.clauseDescription !== penaltyClauseFilter) return false;
      if (penaltyClassFilter !== "ALL" && p.basePayRateId !== penaltyClassFilter) return false;
      return true;
    });
  }, [inspectData?.penalties, penaltyBasisFilter, penaltyClauseFilter, penaltyClassFilter]);

  return {
    userLoading,
    isSdp,
    canMutate,
    selectedFy,
    setSelectedFy,
    awardSearch,
    setAwardSearch,
    awardFilter,
    setAwardFilter,
    syncingCode,
    inspectCode,
    setInspectCode,
    inspectFy,
    setInspectFy,
    penaltyBasisFilter,
    setPenaltyBasisFilter,
    penaltyClauseFilter,
    setPenaltyClauseFilter,
    penaltyClassFilter,
    setPenaltyClassFilter,
    ebaModalOpen,
    setEbaModalOpen,
    ebaForm,
    setEbaForm,
    ebaClsForm,
    setEbaClsForm,
    ebaPenForm,
    setEbaPenForm,
    ebaAlwForm,
    setEbaAlwForm,
    holidayState,
    setHolidayState,
    holidayFy,
    setHolidayFy,
    holidaySearch,
    setHolidaySearch,
    holidayModalOpen,
    setHolidayModalOpen,
    editingHoliday,
    holidayForm,
    setHolidayForm,
    summary,
    awardsData,
    awardsLoading,
    inspectData,
    inspectLoading,
    holidaysLoading,
    syncCatalogMutation,
    syncAwardMutation,
    refreshSyncedMutation,
    verifyAwardMutation,
    createEbaMutation,
    deleteEbaMutation,
    addEbaClsMutation,
    deleteEbaClsMutation,
    addEbaPenMutation,
    deleteEbaPenMutation,
    addEbaAlwMutation,
    deleteEbaAlwMutation,
    seedHolidaysMutation,
    saveHolidayMutation,
    deleteHolidayMutation,
    bulkVerifyHolidaysMutation,
    openAddHoliday,
    openEditHoliday,
    visibleHolidays,
    unverifiedVisibleIds,
    classificationNameByBaseRateId,
    penaltyBasisCounts,
    penaltyClauseOptions,
    filteredPenalties,
  };
}

export type AuAwardsPageState = ReturnType<typeof useAuAwardsPage>;
