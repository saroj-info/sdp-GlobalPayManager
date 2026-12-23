import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { usePageHeader } from "@/contexts/AuthenticatedLayoutContext";
import { apiRequest, extractApiErrorMessage, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Database,
  ExternalLink,
  Eye,
  History,
  Pencil,
  Plus,
  RefreshCw,
  Scale,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { PayInterpretationRulesPanel } from "@/features/awards/components/PayInterpretationRulesPanel";

const FINANCIAL_YEARS = ["2026-27", "2027-28", "2028-29"] as const;
const AU_STATES = ["ALL", "NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"] as const;

interface AwardSummary {
  totalAwards: number;
  totalEbas: number;
  syncedAwards: number;
  verifiedAwards: number;
  storedClassifications: number;
  storedPenalties: number;
  storedAllowances: number;
  totalPublicHolidays: number;
  verifiedPublicHolidays: number;
  fwcApiConfigured: boolean;
  defaultFinancialYear: string;
  recentLogs: SyncLogRow[];
}

interface FwcAward {
  code: string;
  instrumentType: "modern_award" | "eba";
  name: string;
  ebaAgreementId: string | null;
  ebaEmployerName: string | null;
  ebaNotes: string | null;
  publishedYear: number | null;
  versionNumber: number | null;
  fwcUrl: string | null;
  isEnabled: boolean;
  syncedFinancialYears: string[];
  latestSyncedFy: string | null;
  lastSyncedAt: string | null;
  classificationCount: number;
  penaltyCount: number;
  allowanceCount: number;
  ratesVerified: boolean;
  ratesVerifiedAt: string | null;
  rulesStatus: string;
}

interface AwardDetailsPayload {
  award: FwcAward;
  financialYear: string | null;
  classifications: Array<{
    id: string;
    classification: string;
    parentClassificationName: string | null;
    classificationLevel: number | null;
    employeeRateTypeCode: string;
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
    classificationLevel: number | null;
    basePayRateId: string | null;
    employmentBasis: "casual" | "full_part_time" | "all";
    rate: string | null;
    penaltyCalculatedValue: string | null;
    operativeFrom: string | null;
  }>;
  allowances: Array<{
    id: string;
    allowanceType: string;
    clauses: string | null;
    allowance: string;
    isAllPurpose: boolean;
    rate: string | null;
    rateUnit: string | null;
    allowanceAmount: string | null;
    paymentFrequency: string | null;
    operativeFrom: string | null;
  }>;
}

interface SyncLogRow {
  id: string;
  syncType: string;
  awardCode: string | null;
  financialYear: string | null;
  status: string;
  recordsSynced: number;
  summary: string | null;
  errorMessage: string | null;
  startedAt: string;
  completedAt: string | null;
}

interface PublicHoliday {
  id: string;
  countryCode: string;
  jurisdiction: string;
  holidayDate: string;
  name: string;
  isPartDay: boolean;
  partDayStart: string | null;
  partDayEnd: string | null;
  isRegional: boolean;
  regionalNote: string | null;
  financialYear: string | null;
  source: string | null;
  isVerified: boolean;
}

const formatMoney = (v: string | number | null | undefined) => {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(n);
};

const formatDateTime = (iso: string | null | undefined) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-AU", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const dayOfWeek = (isoDate: string) => {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()];
};

export default function AuAwardsPage() {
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

  if (userLoading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading...</div>;
  }

  if (!isSdp) {
    return (
      <div className="p-6">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Access restricted. Only SDP internal staff can manage Australian Modern Awards and public holidays.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const totalStoredRows =
    (summary?.storedClassifications ?? 0) +
    (summary?.storedPenalties ?? 0) +
    (summary?.storedAllowances ?? 0);

  return (
    <div className="p-6 space-y-6">
      {summary && !summary.fwcApiConfigured && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Fair Work Commission API key is not configured. Add FWC_API_PRIMARY_KEY in workspace secrets to sync awards.
          </AlertDescription>
        </Alert>
      )}

      {/* Summary KPI cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Scale className="h-4 w-4 text-blue-600" />
              Awards &amp; EBAs
            </CardDescription>
            <CardTitle className="text-2xl">
              {(summary?.totalAwards ?? 0) + (summary?.totalEbas ?? 0)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {summary?.totalAwards ?? 0} Modern Awards ({summary?.syncedAwards ?? 0} synced) ·{" "}
            {summary?.totalEbas ?? 0} EBAs
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Database className="h-4 w-4 text-emerald-600" />
              Stored Award Rows (2026–27+)
            </CardDescription>
            <CardTitle className="text-2xl">{totalStoredRows.toLocaleString()}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {summary?.storedClassifications ?? 0} pay rates · {summary?.storedPenalties ?? 0} penalties ·{" "}
            {summary?.storedAllowances ?? 0} allowances
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-orange-600" />
              AU Public Holidays
            </CardDescription>
            <CardTitle className="text-2xl">{summary?.totalPublicHolidays ?? 0}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {summary?.verifiedPublicHolidays ?? 0} verified across all 8 states & territories
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-indigo-600" />
              FWC MAPD API Status
            </CardDescription>
            <CardTitle className="text-2xl">
              {summary?.fwcApiConfigured ? "Connected" : "Missing Key"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Adult rates only by default · FY {selectedFy}
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="awards" className="space-y-4">
        <TabsList>
          <TabsTrigger value="awards" className="gap-1.5">
            <Scale className="h-4 w-4" />
            Awards &amp; EBAs
          </TabsTrigger>
          <TabsTrigger value="rules" className="gap-1.5">
            <SlidersHorizontal className="h-4 w-4" />
            Interpretation Rules
          </TabsTrigger>
          <TabsTrigger value="holidays" className="gap-1.5">
            <Calendar className="h-4 w-4" />
            Public Holidays (AU)
          </TabsTrigger>
          <TabsTrigger value="logs" className="gap-1.5">
            <History className="h-4 w-4" />
            Sync History
          </TabsTrigger>
        </TabsList>

        {/* ── TAB 1: AWARDS & EBAs ── */}
        <TabsContent value="awards" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div>
                  <CardTitle>Modern Awards (FWC) &amp; Enterprise Agreements (EBAs)</CardTitle>
                  <CardDescription>
                    Sync 2026–27+ Fair Work Modern Award rates on demand, or add custom client Enterprise Agreements (EBAs) with their own pay rates, penalties, and allowances.
                  </CardDescription>
                </div>
                {canMutate && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="default"
                      onClick={() => {
                        setEbaForm((f) => ({ ...f, financialYear: selectedFy }));
                        setEbaModalOpen(true);
                      }}
                      data-testid="button-add-eba"
                    >
                      <Plus className="h-4 w-4 mr-2" />
                      Add EBA
                    </Button>

                    <Select value={selectedFy} onValueChange={setSelectedFy}>
                      <SelectTrigger className="w-32" data-testid="select-fy">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {FINANCIAL_YEARS.map((fy) => (
                          <SelectItem key={fy} value={fy}>
                            FY {fy}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Button
                      variant="outline"
                      onClick={() => syncCatalogMutation.mutate()}
                      disabled={syncCatalogMutation.isPending}
                      data-testid="button-sync-catalog"
                    >
                      <RefreshCw
                        className={`h-4 w-4 mr-2 ${syncCatalogMutation.isPending ? "animate-spin" : ""}`}
                      />
                      Sync Catalog (156)
                    </Button>

                    <Button
                      variant="outline"
                      onClick={() => refreshSyncedMutation.mutate()}
                      disabled={refreshSyncedMutation.isPending || (summary?.syncedAwards ?? 0) === 0}
                      data-testid="button-refresh-synced"
                    >
                      <RefreshCw
                        className={`h-4 w-4 mr-2 ${refreshSyncedMutation.isPending ? "animate-spin" : ""}`}
                      />
                      Refresh Synced ({summary?.syncedAwards ?? 0}) for {selectedFy}
                    </Button>
                  </div>
                )}
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Search by code, award/EBA name, or employer..."
                    value={awardSearch}
                    onChange={(e) => setAwardSearch(e.target.value)}
                    className="pl-9"
                    data-testid="input-award-search"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ["all", "All"],
                      ["modern_award", "Modern Awards"],
                      ["eba", "EBAs"],
                      ["synced", "Synced / Active"],
                      ["verified", "Verified"],
                    ] as const
                  ).map(([val, label]) => (
                    <Button
                      key={val}
                      size="sm"
                      variant={awardFilter === val ? "default" : "outline"}
                      onClick={() => setAwardFilter(val)}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="rounded-md border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-32">Code</TableHead>
                      <TableHead className="w-32">Type</TableHead>
                      <TableHead>Instrument Name</TableHead>
                      <TableHead>Active FYs</TableHead>
                      <TableHead className="text-right">Stored Rows</TableHead>
                      <TableHead>Verification</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {awardsLoading ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                          Loading awards &amp; EBAs...
                        </TableCell>
                      </TableRow>
                    ) : (awardsData?.awards?.length ?? 0) === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                          No instruments match this filter. Sync the Fair Work catalog or click "Add EBA".
                        </TableCell>
                      </TableRow>
                    ) : (
                      awardsData!.awards.map((award) => {
                        const isEba = award.instrumentType === "eba";
                        const isSynced = isEba || Boolean(award.lastSyncedAt);
                        const isRowSyncing = syncingCode === award.code && syncAwardMutation.isPending;
                        return (
                          <TableRow key={award.code}>
                            <TableCell className="font-mono font-medium">{award.code}</TableCell>
                            <TableCell>
                              {isEba ? (
                                <Badge className="bg-indigo-600 hover:bg-indigo-700 text-white whitespace-nowrap">
                                  EBA
                                </Badge>
                              ) : (
                                <Badge variant="secondary" className="whitespace-nowrap">
                                  Modern Award
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell>
                              <div className="font-medium">{award.name}</div>
                              {isEba ? (
                                <div className="text-xs text-muted-foreground">
                                  {[
                                    award.ebaEmployerName && `Employer: ${award.ebaEmployerName}`,
                                    award.ebaAgreementId && `FWC ID: ${award.ebaAgreementId}`,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ") || "Custom Enterprise Agreement"}
                                </div>
                              ) : award.lastSyncedAt ? (
                                <div className="text-xs text-muted-foreground">
                                  Last synced {formatDateTime(award.lastSyncedAt)}
                                </div>
                              ) : null}
                            </TableCell>
                            <TableCell>
                              {award.syncedFinancialYears?.length ? (
                                <div className="flex flex-wrap gap-1">
                                  {award.syncedFinancialYears.map((fy) => (
                                    <Badge key={fy} variant="secondary">
                                      {fy}
                                    </Badge>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-xs text-muted-foreground">Header only</span>
                              )}
                            </TableCell>
                            <TableCell className="text-right text-xs">
                              {isSynced ? (
                                <div>
                                  <span className="font-medium">{award.classificationCount}</span> rates ·{" "}
                                  <span className="font-medium">{award.penaltyCount}</span> pen ·{" "}
                                  <span className="font-medium">{award.allowanceCount}</span> alw
                                </div>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell>
                              {!isSynced ? (
                                <Badge variant="outline">Not synced</Badge>
                              ) : award.ratesVerified ? (
                                <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white">
                                  Rates Verified
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="border-amber-500 text-amber-700">
                                  Needs Review
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                {isSynced && (
                                  <Button
                                    size="sm"
                                    variant={isEba ? "default" : "outline"}
                                    onClick={() => {
                                      setInspectCode(award.code);
                                      setInspectFy(award.latestSyncedFy ?? undefined);
                                      setPenaltyBasisFilter("all");
                                      setPenaltyClauseFilter("ALL");
                                      setPenaltyClassFilter("ALL");
                                    }}
                                  >
                                    <Eye className="h-3.5 w-3.5 mr-1" />
                                    {isEba ? "Manage Rates" : "Inspect"}
                                  </Button>
                                )}
                                {canMutate && !isEba && (
                                  <Button
                                    size="sm"
                                    variant={isSynced ? "outline" : "default"}
                                    disabled={syncAwardMutation.isPending}
                                    onClick={() => syncAwardMutation.mutate(award.code)}
                                    data-testid={`button-sync-${award.code}`}
                                  >
                                    <RefreshCw
                                      className={`h-3.5 w-3.5 mr-1 ${isRowSyncing ? "animate-spin" : ""}`}
                                    />
                                    {isSynced ? `Re-sync ${selectedFy}` : `Sync ${selectedFy}`}
                                  </Button>
                                )}
                                {canMutate && isEba && (
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    title="Delete Enterprise Agreement"
                                    onClick={() => {
                                      if (window.confirm(`Delete Enterprise Agreement ${award.code} and all its stored rates?`)) {
                                        deleteEbaMutation.mutate(award.code);
                                      }
                                    }}
                                  >
                                    <Trash2 className="h-4 w-4 text-red-600" />
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── TAB 2: PUBLIC HOLIDAYS ── */}
        <TabsContent value="holidays" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div>
                  <CardTitle>Australian Public Holidays (by State & Territory)</CardTitle>
                  <CardDescription>
                    Used by award interpretation and negotiated-rate checks. Seeded dates start unverified so an authorised reviewer can confirm local gazettes, regional days, and part-day holidays.
                  </CardDescription>
                </div>
                {canMutate && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      onClick={() => seedHolidaysMutation.mutate()}
                      disabled={seedHolidaysMutation.isPending}
                      data-testid="button-seed-holidays"
                    >
                      <Calendar className="h-4 w-4 mr-2" />
                      Seed 2026–27 AU Holidays
                    </Button>
                    {unverifiedVisibleIds.length > 0 && (
                      <Button
                        variant="outline"
                        onClick={() =>
                          bulkVerifyHolidaysMutation.mutate({
                            ids: unverifiedVisibleIds,
                            verified: true,
                          })
                        }
                        disabled={bulkVerifyHolidaysMutation.isPending}
                      >
                        <CheckCircle2 className="h-4 w-4 mr-2 text-emerald-600" />
                        Verify Visible ({unverifiedVisibleIds.length})
                      </Button>
                    )}
                    <Button onClick={openAddHoliday} data-testid="button-add-holiday">
                      <Plus className="h-4 w-4 mr-2" />
                      Add Holiday
                    </Button>
                  </div>
                )}
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <Select value={holidayState} onValueChange={setHolidayState}>
                  <SelectTrigger className="w-40">
                    <SelectValue placeholder="State" />
                  </SelectTrigger>
                  <SelectContent>
                    {AU_STATES.map((st) => (
                      <SelectItem key={st} value={st}>
                        {st === "ALL" ? "All States / Territories" : st}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={holidayFy} onValueChange={setHolidayFy}>
                  <SelectTrigger className="w-36">
                    <SelectValue placeholder="Financial Year" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Years</SelectItem>
                    <SelectItem value="2025-26">FY 2025-26</SelectItem>
                    <SelectItem value="2026-27">FY 2026-27</SelectItem>
                    <SelectItem value="2027-28">FY 2027-28</SelectItem>
                  </SelectContent>
                </Select>

                <div className="relative flex-1 min-w-[200px] max-w-sm">
                  <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Search holiday name or regional note..."
                    value={holidaySearch}
                    onChange={(e) => setHolidaySearch(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="rounded-md border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-32">Date</TableHead>
                      <TableHead className="w-16">Day</TableHead>
                      <TableHead className="w-24">State</TableHead>
                      <TableHead>Holiday Name</TableHead>
                      <TableHead>Flags</TableHead>
                      <TableHead>Status</TableHead>
                      {canMutate && <TableHead className="text-right w-28">Actions</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {holidaysLoading ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                          Loading public holidays...
                        </TableCell>
                      </TableRow>
                    ) : visibleHolidays.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                          No public holidays stored for this filter. Click "Seed 2026–27 AU Holidays" or "Add Holiday".
                        </TableCell>
                      </TableRow>
                    ) : (
                      visibleHolidays.map((h) => (
                        <TableRow key={h.id}>
                          <TableCell className="font-mono text-sm">{h.holidayDate}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {dayOfWeek(h.holidayDate)}
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary">{h.jurisdiction}</Badge>
                          </TableCell>
                          <TableCell>
                            <div className="font-medium">{h.name}</div>
                            {h.regionalNote && (
                              <div className="text-xs text-muted-foreground">{h.regionalNote}</div>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {h.isPartDay && (
                                <Badge variant="outline" className="text-xs">
                                  Part-day {h.partDayStart}–{h.partDayEnd}
                                </Badge>
                              )}
                              {h.isRegional && (
                                <Badge variant="outline" className="text-xs">
                                  Regional
                                </Badge>
                              )}
                              {!h.isPartDay && !h.isRegional && (
                                <span className="text-xs text-muted-foreground">Full day</span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            {h.isVerified ? (
                              <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white">
                                Verified
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="border-amber-500 text-amber-700">
                                Unverified
                              </Badge>
                            )}
                          </TableCell>
                          {canMutate && (
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => openEditHoliday(h)}
                                  title="Edit holiday"
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => deleteHolidayMutation.mutate(h.id)}
                                  title="Delete holiday"
                                >
                                  <Trash2 className="h-4 w-4 text-red-600" />
                                </Button>
                              </div>
                            </TableCell>
                          )}
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── TAB 3: SYNC HISTORY ── */}
        <TabsContent value="logs">
          <Card>
            <CardHeader>
              <CardTitle>FWC Sync Audit History</CardTitle>
              <CardDescription>Recent catalog syncs, on-demand award syncs, and annual FY refreshes.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="rounded-md border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Started</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Award / FY</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Rows</TableHead>
                      <TableHead>Details</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(summary?.recentLogs?.length ?? 0) === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                          No sync runs recorded yet.
                        </TableCell>
                      </TableRow>
                    ) : (
                      summary!.recentLogs.map((log) => (
                        <TableRow key={log.id}>
                          <TableCell className="text-xs">{formatDateTime(log.startedAt)}</TableCell>
                          <TableCell className="capitalize text-sm">{log.syncType.replace("_", " ")}</TableCell>
                          <TableCell className="font-mono text-xs">
                            {log.awardCode || "Catalog"} {log.financialYear ? `(${log.financialYear})` : ""}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={log.status === "success" ? "default" : "destructive"}
                              className={log.status === "success" ? "bg-emerald-600" : ""}
                            >
                              {log.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs">
                            {log.recordsSynced.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground max-w-md truncate">
                            {log.errorMessage || log.summary || "—"}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── TAB: INTERPRETATION RULES ── */}
        <TabsContent value="rules" className="space-y-4">
          <PayInterpretationRulesPanel
            countryCode="AU"
            availableAwards={(awardsData?.awards || [])
              .filter((a) => a.lastSyncedAt || a.instrumentType === "eba")
              .map((a) => ({ code: a.code, name: a.name }))}
          />
        </TabsContent>
      </Tabs>

      {/* ── AWARD INSPECT DIALOG ── */}
      <Dialog open={Boolean(inspectCode)} onOpenChange={(open) => !open && setInspectCode(null)}>
        <DialogContent className="max-w-5xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between gap-4 pr-6">
              <span>
                {inspectData?.award?.code} — {inspectData?.award?.name}
              </span>
              {inspectData?.award?.fwcUrl && (
                <a
                  href={inspectData.award.fwcUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-normal text-blue-600 hover:underline inline-flex items-center gap-1"
                >
                  Official FWC Award <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </DialogTitle>
            <DialogDescription className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span>
                Synced FY: <strong>{inspectData?.financialYear ?? "—"}</strong> · Adult rates
              </span>
              {canMutate && inspectData?.award && (
                <div className="flex items-center gap-2">
                  {inspectData.award.syncedFinancialYears.length > 1 && (
                    <Select value={inspectFy} onValueChange={setInspectFy}>
                      <SelectTrigger className="w-32 h-8">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {inspectData.award.syncedFinancialYears.map((fy) => (
                          <SelectItem key={fy} value={fy}>
                            FY {fy}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <Button
                    size="sm"
                    variant={inspectData.award.ratesVerified ? "outline" : "default"}
                    onClick={() =>
                      verifyAwardMutation.mutate({
                        code: inspectData.award.code,
                        verified: !inspectData.award.ratesVerified,
                      })
                    }
                    disabled={verifyAwardMutation.isPending}
                  >
                    <CheckCircle2 className="h-4 w-4 mr-1.5" />
                    {inspectData.award.ratesVerified ? "Clear Verification" : "Mark Rates Verified"}
                  </Button>
                </div>
              )}
            </DialogDescription>
          </DialogHeader>

          {inspectLoading ? (
            <div className="py-8 text-center text-sm text-muted-foreground">Loading stored award rates...</div>
          ) : inspectData ? (
            <Tabs defaultValue="rates" className="mt-2">
              <TabsList>
                <TabsTrigger value="rates">
                  Classifications & Pay Rates ({inspectData.classifications.length})
                </TabsTrigger>
                <TabsTrigger value="penalties">
                  Penalties & Overtime ({inspectData.penalties.length})
                </TabsTrigger>
                <TabsTrigger value="allowances">
                  Allowances ({inspectData.allowances.length})
                </TabsTrigger>
                <TabsTrigger value="rules" className="gap-1">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Interpretation Rules
                </TabsTrigger>
              </TabsList>

              <TabsContent value="rates" className="mt-3 space-y-3">
                {canMutate && inspectData.award.instrumentType === "eba" && (
                  <div className="p-3 rounded-md border bg-muted/30 space-y-2">
                    <div className="text-xs font-semibold">Add EBA Classification / Pay Rate</div>
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                      <Input
                        placeholder="Classification (e.g. Level 2)"
                        value={ebaClsForm.classification}
                        onChange={(e) => setEbaClsForm((f) => ({ ...f, classification: e.target.value }))}
                        className="h-8 text-xs sm:col-span-2"
                      />
                      <Input
                        type="number"
                        step="0.01"
                        placeholder="Base rate ($)"
                        value={ebaClsForm.baseRate}
                        onChange={(e) => setEbaClsForm((f) => ({ ...f, baseRate: e.target.value }))}
                        className="h-8 text-xs"
                      />
                      <Input
                        type="number"
                        step="0.01"
                        placeholder="Hourly rate ($)"
                        value={ebaClsForm.calculatedRate}
                        onChange={(e) => setEbaClsForm((f) => ({ ...f, calculatedRate: e.target.value }))}
                        className="h-8 text-xs"
                      />
                      <Button
                        size="sm"
                        className="h-8"
                        disabled={
                          addEbaClsMutation.isPending ||
                          !ebaClsForm.classification.trim() ||
                          !ebaClsForm.baseRate
                        }
                        onClick={() => addEbaClsMutation.mutate()}
                      >
                        <Plus className="h-3.5 w-3.5 mr-1" />
                        Add Rate
                      </Button>
                    </div>
                  </div>
                )}
                <div className="rounded-md border max-h-[50vh] overflow-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Classification</TableHead>
                        <TableHead>Base Rate</TableHead>
                        <TableHead>Hourly Rate</TableHead>
                        <TableHead>Operative From</TableHead>
                        {canMutate && inspectData.award.instrumentType === "eba" && (
                          <TableHead className="w-12" />
                        )}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {inspectData.classifications.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center py-6 text-xs text-muted-foreground">
                            No classifications recorded yet.
                          </TableCell>
                        </TableRow>
                      ) : (
                        inspectData.classifications.map((c) => (
                          <TableRow key={c.id}>
                            <TableCell>
                              <div className="font-medium text-sm">{c.classification}</div>
                              {c.parentClassificationName && (
                                <div className="text-xs text-muted-foreground">
                                  {c.parentClassificationName}
                                </div>
                              )}
                            </TableCell>
                            <TableCell className="text-sm">
                              {formatMoney(c.baseRate)}{" "}
                              <span className="text-xs text-muted-foreground">{c.baseRateType}</span>
                            </TableCell>
                            <TableCell className="text-sm font-medium">
                              {formatMoney(c.calculatedRate)}{" "}
                              <span className="text-xs text-muted-foreground">
                                {c.calculatedRateType}
                              </span>
                            </TableCell>
                            <TableCell className="font-mono text-xs">{c.operativeFrom ?? "—"}</TableCell>
                            {canMutate && inspectData.award.instrumentType === "eba" && (
                              <TableCell className="text-right">
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7"
                                  onClick={() => deleteEbaClsMutation.mutate(c.id)}
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-red-600" />
                                </Button>
                              </TableCell>
                            )}
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </TabsContent>

              <TabsContent value="penalties" className="mt-3 space-y-3">
                {canMutate && inspectData.award.instrumentType === "eba" && (
                  <div className="p-3 rounded-md border bg-muted/30 space-y-2">
                    <div className="text-xs font-semibold">Add EBA Penalty / Overtime Rate</div>
                    <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
                      <Select
                        value={ebaPenForm.employmentBasis}
                        onValueChange={(v) =>
                          setEbaPenForm((f) => ({
                            ...f,
                            employmentBasis: v as "casual" | "full_part_time" | "all",
                          }))
                        }
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="casual">Casual</SelectItem>
                          <SelectItem value="full_part_time">Full-time / Part-time</SelectItem>
                          <SelectItem value="all">All</SelectItem>
                        </SelectContent>
                      </Select>
                      <Input
                        placeholder="Clause / category"
                        value={ebaPenForm.clauseDescription}
                        onChange={(e) => setEbaPenForm((f) => ({ ...f, clauseDescription: e.target.value }))}
                        className="h-8 text-xs"
                      />
                      <Input
                        placeholder="Penalty (e.g. Saturday)"
                        value={ebaPenForm.penaltyDescription}
                        onChange={(e) => setEbaPenForm((f) => ({ ...f, penaltyDescription: e.target.value }))}
                        className="h-8 text-xs"
                      />
                      <Input
                        type="number"
                        step="0.5"
                        placeholder="Rate % (e.g. 150)"
                        value={ebaPenForm.rate}
                        onChange={(e) => setEbaPenForm((f) => ({ ...f, rate: e.target.value }))}
                        className="h-8 text-xs"
                      />
                      <Input
                        type="number"
                        step="0.01"
                        placeholder="$/hr (optional)"
                        value={ebaPenForm.penaltyCalculatedValue}
                        onChange={(e) =>
                          setEbaPenForm((f) => ({ ...f, penaltyCalculatedValue: e.target.value }))
                        }
                        className="h-8 text-xs"
                      />
                      <Button
                        size="sm"
                        className="h-8"
                        disabled={
                          addEbaPenMutation.isPending ||
                          !ebaPenForm.clauseDescription.trim() ||
                          !ebaPenForm.penaltyDescription.trim()
                        }
                        onClick={() => addEbaPenMutation.mutate()}
                      >
                        <Plus className="h-3.5 w-3.5 mr-1" />
                        Add
                      </Button>
                    </div>
                  </div>
                )}
                <div className="flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant={penaltyBasisFilter === "all" ? "default" : "outline"}
                      onClick={() => {
                        setPenaltyBasisFilter("all");
                        setPenaltyClauseFilter("ALL");
                      }}
                      data-testid="filter-penalty-all"
                    >
                      All ({penaltyBasisCounts.total})
                    </Button>
                    <Button
                      size="sm"
                      variant={penaltyBasisFilter === "casual" ? "default" : "outline"}
                      onClick={() => {
                        setPenaltyBasisFilter("casual");
                        setPenaltyClauseFilter("ALL");
                      }}
                      data-testid="filter-penalty-casual"
                    >
                      Casual ({penaltyBasisCounts.casual})
                    </Button>
                    <Button
                      size="sm"
                      variant={penaltyBasisFilter === "full_part_time" ? "default" : "outline"}
                      onClick={() => {
                        setPenaltyBasisFilter("full_part_time");
                        setPenaltyClauseFilter("ALL");
                      }}
                      data-testid="filter-penalty-ftpt"
                    >
                      Full-time / Part-time · Perm &amp; Fixed-Term ({penaltyBasisCounts.fullPartTime})
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Select value={penaltyClauseFilter} onValueChange={setPenaltyClauseFilter}>
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Filter by clause category" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">All clause categories</SelectItem>
                        {penaltyClauseOptions.map((clause) => (
                          <SelectItem key={clause} value={clause}>
                            {clause}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Select value={penaltyClassFilter} onValueChange={setPenaltyClassFilter}>
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Filter by classification" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">All classifications</SelectItem>
                        {inspectData.classifications
                          .filter((c) => Boolean(c.basePayRateId))
                          .map((c) => (
                            <SelectItem key={c.id} value={c.basePayRateId!}>
                              {c.classification}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="rounded-md border max-h-[45vh] overflow-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-24">Basis</TableHead>
                        <TableHead>Classification</TableHead>
                        <TableHead>Clause / Category</TableHead>
                        <TableHead>Penalty Description</TableHead>
                        <TableHead className="text-right">Rate (%)</TableHead>
                        <TableHead className="text-right">Calculated $/hr</TableHead>
                        {canMutate && inspectData.award.instrumentType === "eba" && (
                          <TableHead className="w-12" />
                        )}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredPenalties.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center py-6 text-xs text-muted-foreground">
                            No penalty rows match the selected filters.
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredPenalties.slice(0, 250).map((p) => (
                          <TableRow key={p.id}>
                            <TableCell>
                              {p.employmentBasis === "casual" ? (
                                <Badge variant="secondary" className="text-[10px] whitespace-nowrap">
                                  Casual
                                </Badge>
                              ) : p.employmentBasis === "full_part_time" ? (
                                <Badge variant="outline" className="text-[10px] whitespace-nowrap">
                                  FT / PT
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-[10px] whitespace-nowrap">
                                  All
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-xs whitespace-nowrap">
                              {(p.basePayRateId && classificationNameByBaseRateId.get(p.basePayRateId)) ||
                                (p.classificationLevel ? `Level ${p.classificationLevel}` : "—")}
                            </TableCell>
                            <TableCell className="text-xs">{p.clauseDescription ?? "—"}</TableCell>
                            <TableCell className="text-xs font-medium">{p.penaltyDescription ?? "—"}</TableCell>
                            <TableCell className="text-right font-mono text-xs">
                              {p.rate ? `${Number(p.rate)}%` : "—"}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs">
                              {formatMoney(p.penaltyCalculatedValue)}
                            </TableCell>
                            {canMutate && inspectData.award.instrumentType === "eba" && (
                              <TableCell className="text-right">
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7"
                                  onClick={() => deleteEbaPenMutation.mutate(p.id)}
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-red-600" />
                                </Button>
                              </TableCell>
                            )}
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                  {filteredPenalties.length > 250 && (
                    <div className="p-2 text-center text-xs text-muted-foreground border-t">
                      Showing first 250 of {filteredPenalties.length} matching penalty rows. Filter by classification or clause to narrow further.
                    </div>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="allowances" className="mt-3 space-y-3">
                {canMutate && inspectData.award.instrumentType === "eba" && (
                  <div className="p-3 rounded-md border bg-muted/30 space-y-2">
                    <div className="text-xs font-semibold">Add EBA Allowance</div>
                    <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
                      <Select
                        value={ebaAlwForm.allowanceType}
                        onValueChange={(v) =>
                          setEbaAlwForm((f) => ({ ...f, allowanceType: v as "wage" | "expense" }))
                        }
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="wage">Wage</SelectItem>
                          <SelectItem value="expense">Expense</SelectItem>
                        </SelectContent>
                      </Select>
                      <Input
                        placeholder="Allowance name"
                        value={ebaAlwForm.allowance}
                        onChange={(e) => setEbaAlwForm((f) => ({ ...f, allowance: e.target.value }))}
                        className="h-8 text-xs sm:col-span-2"
                      />
                      <Input
                        placeholder="Clause (e.g. 18.2)"
                        value={ebaAlwForm.clauses}
                        onChange={(e) => setEbaAlwForm((f) => ({ ...f, clauses: e.target.value }))}
                        className="h-8 text-xs"
                      />
                      <Input
                        type="number"
                        step="0.01"
                        placeholder="Amount ($)"
                        value={ebaAlwForm.allowanceAmount}
                        onChange={(e) => setEbaAlwForm((f) => ({ ...f, allowanceAmount: e.target.value }))}
                        className="h-8 text-xs"
                      />
                      <Button
                        size="sm"
                        className="h-8"
                        disabled={
                          addEbaAlwMutation.isPending ||
                          !ebaAlwForm.allowance.trim() ||
                          !ebaAlwForm.allowanceAmount
                        }
                        onClick={() => addEbaAlwMutation.mutate()}
                      >
                        <Plus className="h-3.5 w-3.5 mr-1" />
                        Add
                      </Button>
                    </div>
                  </div>
                )}
                <div className="rounded-md border max-h-[50vh] overflow-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Type</TableHead>
                        <TableHead>Allowance</TableHead>
                        <TableHead>Clause</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                        <TableHead>Frequency</TableHead>
                        {canMutate && inspectData.award.instrumentType === "eba" && (
                          <TableHead className="w-12" />
                        )}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {inspectData.allowances.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center py-6 text-xs text-muted-foreground">
                            No allowances recorded yet.
                          </TableCell>
                        </TableRow>
                      ) : (
                        inspectData.allowances.map((a) => (
                          <TableRow key={a.id}>
                            <TableCell>
                              <Badge variant="outline" className="capitalize">
                                {a.allowanceType}
                              </Badge>
                              {a.isAllPurpose && (
                                <Badge className="ml-1 bg-blue-600 text-white text-[10px]">
                                  All-purpose
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-sm">{a.allowance}</TableCell>
                            <TableCell className="font-mono text-xs">{a.clauses ?? "—"}</TableCell>
                            <TableCell className="text-right font-mono text-sm">
                              {formatMoney(a.allowanceAmount)}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {a.paymentFrequency ?? "—"}
                            </TableCell>
                            {canMutate && inspectData.award.instrumentType === "eba" && (
                              <TableCell className="text-right">
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7"
                                  onClick={() => deleteEbaAlwMutation.mutate(a.id)}
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-red-600" />
                                </Button>
                              </TableCell>
                            )}
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </TabsContent>

              <TabsContent value="rules" className="mt-3">
                <PayInterpretationRulesPanel
                  countryCode="AU"
                  instrumentCode={inspectData.award.code}
                  instrumentName={inspectData.award.name}
                />
              </TabsContent>
            </Tabs>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* ── ADD / EDIT PUBLIC HOLIDAY MODAL ── */}
      <Dialog open={holidayModalOpen} onOpenChange={setHolidayModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingHoliday ? "Edit Public Holiday" : "Add Public Holiday"}</DialogTitle>
            <DialogDescription>
              Store Australian state, territory, regional, or part-day public holidays for award interpretation.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>State / Territory</Label>
                <Select
                  value={holidayForm.jurisdiction}
                  onValueChange={(v) => setHolidayForm((f) => ({ ...f, jurisdiction: v }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {AU_STATES.filter((s) => s !== "ALL").map((st) => (
                      <SelectItem key={st} value={st}>
                        {st}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Date</Label>
                <Input
                  type="date"
                  value={holidayForm.holidayDate}
                  onChange={(e) => setHolidayForm((f) => ({ ...f, holidayDate: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Holiday Name</Label>
              <Input
                placeholder="e.g. Labour Day"
                value={holidayForm.name}
                onChange={(e) => setHolidayForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>

            <div className="flex items-center space-x-2">
              <Checkbox
                id="holiday-part-day"
                checked={holidayForm.isPartDay}
                onCheckedChange={(v) => setHolidayForm((f) => ({ ...f, isPartDay: Boolean(v) }))}
              />
              <Label htmlFor="holiday-part-day">Part-day public holiday (e.g. SA/QLD/NT Christmas Eve)</Label>
            </div>

            {holidayForm.isPartDay && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Start Time (24h)</Label>
                  <Input
                    placeholder="19:00"
                    value={holidayForm.partDayStart}
                    onChange={(e) => setHolidayForm((f) => ({ ...f, partDayStart: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>End Time (24h)</Label>
                  <Input
                    placeholder="24:00"
                    value={holidayForm.partDayEnd}
                    onChange={(e) => setHolidayForm((f) => ({ ...f, partDayEnd: e.target.value }))}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center space-x-2">
              <Checkbox
                id="holiday-regional"
                checked={holidayForm.isRegional}
                onCheckedChange={(v) => setHolidayForm((f) => ({ ...f, isRegional: Boolean(v) }))}
              />
              <Label htmlFor="holiday-regional">Regional / local holiday only</Label>
            </div>

            {holidayForm.isRegional && (
              <div className="space-y-1.5">
                <Label>Regional Note</Label>
                <Input
                  placeholder="e.g. Brisbane area only"
                  value={holidayForm.regionalNote}
                  onChange={(e) => setHolidayForm((f) => ({ ...f, regionalNote: e.target.value }))}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label>Source / Gazette Reference</Label>
              <Input
                placeholder="e.g. NSW Public Holidays Act 2010"
                value={holidayForm.source}
                onChange={(e) => setHolidayForm((f) => ({ ...f, source: e.target.value }))}
              />
            </div>

            <div className="flex items-center space-x-2">
              <Checkbox
                id="holiday-verified"
                checked={holidayForm.isVerified}
                onCheckedChange={(v) => setHolidayForm((f) => ({ ...f, isVerified: Boolean(v) }))}
              />
              <Label htmlFor="holiday-verified">Verified against official state/territory gazette</Label>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setHolidayModalOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => saveHolidayMutation.mutate()}
              disabled={saveHolidayMutation.isPending || !holidayForm.name.trim()}
            >
              {editingHoliday ? "Save Changes" : "Add Holiday"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── CREATE ENTERPRISE AGREEMENT (EBA) MODAL ── */}
      <Dialog open={ebaModalOpen} onOpenChange={setEbaModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Enterprise Agreement (EBA)</DialogTitle>
            <DialogDescription>
              Register a custom Enterprise Agreement alongside Fair Work Modern Awards. After creating it, you can enter its classifications, penalty/overtime rates, and allowances.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Internal Code</Label>
                <Input
                  placeholder="e.g. EBA-ACME-2026"
                  value={ebaForm.code}
                  onChange={(e) => setEbaForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                  data-testid="input-eba-code"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Financial Year</Label>
                <Select
                  value={ebaForm.financialYear}
                  onValueChange={(v) => setEbaForm((f) => ({ ...f, financialYear: v }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FINANCIAL_YEARS.map((fy) => (
                      <SelectItem key={fy} value={fy}>
                        FY {fy}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Agreement Name</Label>
              <Input
                placeholder="e.g. Acme Resources Enterprise Agreement 2026"
                value={ebaForm.name}
                onChange={(e) => setEbaForm((f) => ({ ...f, name: e.target.value }))}
                data-testid="input-eba-name"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>FWC Agreement ID (optional)</Label>
                <Input
                  placeholder="e.g. AE521400"
                  value={ebaForm.ebaAgreementId}
                  onChange={(e) => setEbaForm((f) => ({ ...f, ebaAgreementId: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Employer / Client (optional)</Label>
                <Input
                  placeholder="e.g. Acme Resources Pty Ltd"
                  value={ebaForm.ebaEmployerName}
                  onChange={(e) => setEbaForm((f) => ({ ...f, ebaEmployerName: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Operative From</Label>
                <Input
                  type="date"
                  value={ebaForm.awardOperativeFrom}
                  onChange={(e) => setEbaForm((f) => ({ ...f, awardOperativeFrom: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Nominal Expiry (optional)</Label>
                <Input
                  type="date"
                  value={ebaForm.awardOperativeTo}
                  onChange={(e) => setEbaForm((f) => ({ ...f, awardOperativeTo: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Notes (optional)</Label>
              <Input
                placeholder="Scope, sites covered, or clause references"
                value={ebaForm.ebaNotes}
                onChange={(e) => setEbaForm((f) => ({ ...f, ebaNotes: e.target.value }))}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEbaModalOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => createEbaMutation.mutate()}
              disabled={
                createEbaMutation.isPending || !ebaForm.code.trim() || !ebaForm.name.trim()
              }
              data-testid="button-save-eba"
            >
              Create EBA
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
