/** Types, lists and formatting of the AU awards page. */
export const FINANCIAL_YEARS = ["2026-27", "2027-28", "2028-29"] as const;

export const AU_STATES = ["ALL", "NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"] as const;

export interface AwardSummary {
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

export interface FwcAward {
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

export interface AwardDetailsPayload {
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

export interface SyncLogRow {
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

export interface PublicHoliday {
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

export const formatMoney = (v: string | number | null | undefined) => {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(n);
};

export const formatDateTime = (iso: string | null | undefined) => {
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

export const dayOfWeek = (isoDate: string) => {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()];
};
