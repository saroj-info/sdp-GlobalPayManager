/**
 * Fair Work Commission (FWC) Modern Awards Pay Database (MAPD) API client.
 * Base URL: https://api.fwc.gov.au/api/v1
 * Auth header: Ocp-Apim-Subscription-Key (primary key with secondary key fallback)
 */

import { AppError, badRequest } from "../../lib/errors";
const FWC_BASE_URL = "https://api.fwc.gov.au/api/v1";
const PAGE_LIMIT = 100;
const MAX_PAGES = 100; // safety guard (10,000 records max per endpoint)
const REQUEST_TIMEOUT_MS = 25_000;

export interface ParsedFinancialYear {
  financialYear: string; // e.g. '2026-27'
  startYear: number; // e.g. 2026
  endYear: number; // e.g. 2027
  operativeFrom: string; // e.g. '2026-07-01'
  operativeTo: string; // e.g. '2027-06-30'
}

export function parseFinancialYear(fy: string): ParsedFinancialYear {
  const trimmed = String(fy || "").trim();
  const match = trimmed.match(/^(\d{4})-(\d{2}|\d{4})$/);
  if (!match) {
    throw badRequest(`Invalid financial year "${fy}". Expected format like "2026-27".`);
  }
  const startYear = Number(match[1]);
  const endPart = match[2];
  const endYear = endPart.length === 2 ? Math.floor(startYear / 100) * 100 + Number(endPart) : Number(endPart);
  if (endYear !== startYear + 1 || startYear < 2020 || startYear > 2050) {
    throw badRequest(`Invalid financial year "${fy}". End year must immediately follow start year.`);
  }
  const shortEnd = String(endYear).slice(-2);
  return {
    financialYear: `${startYear}-${shortEnd}`,
    startYear,
    endYear,
    operativeFrom: `${startYear}-07-01`,
    operativeTo: `${endYear}-06-30`,
  };
}

export function getFinancialYearForDate(isoDate: string): string {
  const match = String(isoDate || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "2026-27";
  const year = Number(match[1]);
  const month = Number(match[2]);
  const startYear = month >= 7 ? year : year - 1;
  const endShort = String(startYear + 1).slice(-2);
  return `${startYear}-${endShort}`;
}

export type PenaltyEmploymentBasis = "casual" | "full_part_time" | "all";

/**
 * Derive whether an FWC penalty/overtime row applies to Casual employees,
 * Full-time/Part-time employees (used for both Permanent and Fixed-Term contracts),
 * or All/unspecified employees based on FWC clause and penalty descriptions.
 */
export function classifyPenaltyEmploymentBasis(
  clauseDescription?: string | null,
  _penaltyDescription?: string | null,
): PenaltyEmploymentBasis {
  // FWC places employment basis in clause_description (e.g. "Casual adult shiftworkers..."
  // vs "Full-time and part-time adult employees..."). Avoid checking penalty_description
  // or bare "permanent" because "Permanent night" is a shift type, not employment status.
  const text = (clauseDescription ?? "").toLowerCase();
  const isCasual = /\bcasual\b/.test(text);
  const isFullPartTime = /\bfull[-\s]?time\b|\bpart[-\s]?time\b/.test(text);
  if (isCasual && !isFullPartTime) return "casual";
  if (isFullPartTime && !isCasual) return "full_part_time";
  return "all";
}

export function isFwcConfigured(): boolean {
  return Boolean(process.env.FWC_API_PRIMARY_KEY || process.env.FWC_API_SECONDARY_KEY);
}

function getApiKeys(): string[] {
  const keys: string[] = [];
  if (process.env.FWC_API_PRIMARY_KEY) keys.push(process.env.FWC_API_PRIMARY_KEY);
  if (process.env.FWC_API_SECONDARY_KEY) keys.push(process.env.FWC_API_SECONDARY_KEY);
  if (keys.length === 0) {
    throw new AppError(503, "FWC API credentials are not configured (FWC_API_PRIMARY_KEY missing).");
  }
  return keys;
}

interface FwcPageResponse<T> {
  _meta?: {
    result_count?: number;
    limit?: number;
    page?: number;
  };
  results?: T[];
}

async function fetchJsonWithKeyFallback<T>(url: string): Promise<T> {
  const keys = getApiKeys();
  let lastError: Error | null = null;

  for (let i = 0; i < keys.length; i++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        headers: {
          "Ocp-Apim-Subscription-Key": keys[i],
          Accept: "application/json",
        },
        signal: controller.signal,
      });

      if ((res.status === 401 || res.status === 403) && i < keys.length - 1) {
        lastError = new Error(`FWC API returned HTTP ${res.status} with primary key`);
        continue;
      }

      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new AppError(502, `FWC API HTTP ${res.status}: ${body.slice(0, 200)}`);
      }

      return (await res.json()) as T;
    } catch (err: any) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (i === keys.length - 1) throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError ?? new Error("FWC API request failed");
}

async function fetchAllPages<T>(
  path: string,
  queryParams: Record<string, string | number | undefined>,
): Promise<T[]> {
  const all: T[] = [];
  let page = 1;

  while (page <= MAX_PAGES) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(queryParams)) {
      if (v !== undefined && v !== "") qs.set(k, String(v));
    }
    qs.set("limit", String(PAGE_LIMIT));
    qs.set("page", String(page));

    const url = `${FWC_BASE_URL}${path}?${qs.toString()}`;
    const json = await fetchJsonWithKeyFallback<FwcPageResponse<T>>(url);
    const rows = Array.isArray(json?.results) ? json.results : [];
    all.push(...rows);

    const totalCount = json?._meta?.result_count;
    if (rows.length < PAGE_LIMIT) break;
    if (typeof totalCount === "number" && all.length >= totalCount) break;
    page += 1;
  }

  return all;
}

export interface FwcApiAward {
  award_fixed_id?: number | null;
  award_id?: number | null;
  code: string;
  name: string;
  published_year?: number | null;
  version_number?: number | null;
  award_operative_from?: string | null;
  award_operative_to?: string | null;
  last_modified_datetime?: string | null;
}

export interface FwcApiPayRate {
  classification_fixed_id?: number | null;
  classification: string;
  parent_classification_name?: string | null;
  classification_level?: number | null;
  employee_rate_type_code?: string | null;
  base_pay_rate_id?: string | null;
  base_rate?: number | null;
  base_rate_type?: string | null;
  calculated_pay_rate_id?: string | null;
  calculated_rate?: number | null;
  calculated_rate_type?: string | null;
  operative_from?: string | null;
  operative_to?: string | null;
  published_year?: number | null;
  version_number?: number | null;
  last_modified_datetime?: string | null;
}

export interface FwcApiPenalty {
  penalty_fixed_id?: number | null;
  clause_fixed_id?: number | null;
  clause_description?: string | null;
  penalty_description?: string | null;
  classification_level?: number | null;
  base_pay_rate_id?: string | null;
  employee_rate_type_code?: string | null;
  rate?: number | null;
  penalty_calculated_value?: number | null;
  calculated_includes_all_purpose?: boolean | null;
  operative_from?: string | null;
  operative_to?: string | null;
  published_year?: number | null;
  version_number?: number | null;
}

export interface FwcApiWageAllowance {
  wage_allowance_fixed_id?: number | null;
  clause_fixed_id?: number | null;
  clauses?: string | null;
  allowance: string;
  parent_allowance?: string | null;
  is_all_purpose?: boolean | null;
  base_pay_rate_id?: string | null;
  rate?: number | null;
  rate_unit?: string | null;
  allowance_amount?: number | null;
  payment_frequency?: string | null;
  operative_from?: string | null;
  operative_to?: string | null;
  published_year?: number | null;
  version_number?: number | null;
}

export interface FwcApiExpenseAllowance {
  expense_allowance_fixed_id?: number | null;
  clause_fixed_id?: number | null;
  clauses?: string | null;
  allowance: string;
  parent_allowance?: string | null;
  is_all_purpose?: boolean | null;
  allowance_amount?: number | null;
  payment_frequency?: string | null;
  operative_from?: string | null;
  operative_to?: string | null;
  published_year?: number | null;
  version_number?: number | null;
}

function isRowInFinancialYear(
  row: { published_year?: number | null; operative_from?: string | null; operative_to?: string | null },
  fy: ParsedFinancialYear,
): boolean {
  if (row.operative_from && row.operative_from >= fy.operativeFrom && row.operative_from <= fy.operativeTo) {
    return true;
  }
  if (row.published_year === fy.startYear && (!row.operative_to || row.operative_to >= fy.operativeFrom)) {
    return true;
  }
  return false;
}

export async function fetchAwardsCatalog(): Promise<FwcApiAward[]> {
  const rows = await fetchAllPages<FwcApiAward>("/awards", {});
  // Deduplicate by award code, preferring highest published_year / version_number
  const byCode = new Map<string, FwcApiAward>();
  for (const row of rows) {
    if (!row?.code) continue;
    const existing = byCode.get(row.code);
    if (
      !existing ||
      (row.published_year ?? 0) > (existing.published_year ?? 0) ||
      ((row.published_year ?? 0) === (existing.published_year ?? 0) &&
        (row.version_number ?? 0) > (existing.version_number ?? 0))
    ) {
      byCode.set(row.code, row);
    }
  }
  return Array.from(byCode.values()).sort((a, b) => a.code.localeCompare(b.code));
}

export async function fetchAwardPayRates(
  awardCode: string,
  fy: ParsedFinancialYear,
  includeNonAdult = false,
): Promise<FwcApiPayRate[]> {
  const baseParams: Record<string, string | undefined> = {
    operative_from: fy.operativeFrom,
    ...(includeNonAdult ? {} : { employee_rate_type_code: "AD" }),
  };

  let rows = await fetchAllPages<FwcApiPayRate>(
    `/awards/${encodeURIComponent(awardCode)}/pay-rates`,
    baseParams,
  );

  // Fallback for awards whose phased increase starts on another date in the FY (e.g. Oct 1)
  if (rows.length === 0) {
    const unfiltered = await fetchAllPages<FwcApiPayRate>(
      `/awards/${encodeURIComponent(awardCode)}/pay-rates`,
      includeNonAdult ? {} : { employee_rate_type_code: "AD" },
    );
    rows = unfiltered.filter((r) => isRowInFinancialYear(r, fy));
  }

  return rows;
}

export async function fetchAwardPenalties(
  awardCode: string,
  fy: ParsedFinancialYear,
  includeNonAdult = false,
): Promise<FwcApiPenalty[]> {
  const baseParams: Record<string, string | undefined> = {
    operative_from: fy.operativeFrom,
    ...(includeNonAdult ? {} : { employee_rate_type_code: "AD" }),
  };

  let rows = await fetchAllPages<FwcApiPenalty>(
    `/awards/${encodeURIComponent(awardCode)}/penalties`,
    baseParams,
  );

  if (rows.length === 0) {
    const unfiltered = await fetchAllPages<FwcApiPenalty>(
      `/awards/${encodeURIComponent(awardCode)}/penalties`,
      includeNonAdult ? {} : { employee_rate_type_code: "AD" },
    );
    rows = unfiltered.filter((r) => isRowInFinancialYear(r, fy));
  }

  return rows;
}

export async function fetchAwardAllowances(
  awardCode: string,
  fy: ParsedFinancialYear,
): Promise<{ wage: FwcApiWageAllowance[]; expense: FwcApiExpenseAllowance[] }> {
  let [wage, expense] = await Promise.all([
    fetchAllPages<FwcApiWageAllowance>(
      `/awards/${encodeURIComponent(awardCode)}/wage-allowances`,
      { operative_from: fy.operativeFrom },
    ),
    fetchAllPages<FwcApiExpenseAllowance>(
      `/awards/${encodeURIComponent(awardCode)}/expense-allowances`,
      { operative_from: fy.operativeFrom },
    ),
  ]);

  if (wage.length === 0) {
    const allWage = await fetchAllPages<FwcApiWageAllowance>(
      `/awards/${encodeURIComponent(awardCode)}/wage-allowances`,
      {},
    );
    wage = allWage.filter((r) => isRowInFinancialYear(r, fy));
  }

  if (expense.length === 0) {
    const allExpense = await fetchAllPages<FwcApiExpenseAllowance>(
      `/awards/${encodeURIComponent(awardCode)}/expense-allowances`,
      {},
    );
    expense = allExpense.filter((r) => isRowInFinancialYear(r, fy));
  }

  return { wage, expense };
}
