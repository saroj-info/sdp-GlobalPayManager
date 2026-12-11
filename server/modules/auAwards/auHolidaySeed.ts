/**
 * Baseline Australian National & State/Territory public holidays for 2026 and 2027.
 * All seeded rows start with isVerified = false so an authorised SDP admin can
 * verify them against official state/territory gazettes (especially regional and
 * part-day holidays) before relying on them for payroll reconciliation.
 */
import { AU_JURISDICTIONS, type AuJurisdiction } from "../../../shared/auAwards";
import { getFinancialYearForDate } from "./fwcClient";

export interface SeedPublicHoliday {
  countryCode: "AU";
  jurisdiction: AuJurisdiction;
  holidayDate: string; // YYYY-MM-DD
  name: string;
  isPartDay: boolean;
  partDayStart?: string | null;
  partDayEnd?: string | null;
  isRegional: boolean;
  regionalNote?: string | null;
  financialYear: string;
  source: string;
}

const DEFAULT_SOURCE = "Baseline seed (2026–2027) — verify against official state gazette";

function make(
  jurisdictions: readonly AuJurisdiction[],
  holidayDate: string,
  name: string,
  opts?: {
    isPartDay?: boolean;
    partDayStart?: string;
    partDayEnd?: string;
    isRegional?: boolean;
    regionalNote?: string;
  },
): SeedPublicHoliday[] {
  const fy = getFinancialYearForDate(holidayDate);
  return jurisdictions.map((jurisdiction) => ({
    countryCode: "AU",
    jurisdiction,
    holidayDate,
    name,
    isPartDay: opts?.isPartDay ?? false,
    partDayStart: opts?.partDayStart ?? null,
    partDayEnd: opts?.partDayEnd ?? null,
    isRegional: opts?.isRegional ?? false,
    regionalNote: opts?.regionalNote ?? null,
    financialYear: fy,
    source: DEFAULT_SOURCE,
  }));
}

export function buildAuPublicHolidaySeed(): SeedPublicHoliday[] {
  const ALL = AU_JURISDICTIONS;

  return [
    // ── 2026 (H1: Jan–Jun 2026, FY 2025-26) ───────────────────────────────────
    ...make(ALL, "2026-01-01", "New Year's Day"),
    ...make(ALL, "2026-01-26", "Australia Day"),
    ...make(["TAS"], "2026-02-09", "Royal Hobart Regatta", {
      isRegional: true,
      regionalNote: "Southern Tasmania only",
    }),
    ...make(["WA"], "2026-03-02", "Labour Day"),
    ...make(["VIC"], "2026-03-09", "Labour Day"),
    ...make(["ACT"], "2026-03-09", "Canberra Day"),
    ...make(["SA"], "2026-03-09", "Adelaide Cup Day"),
    ...make(["TAS"], "2026-03-09", "Eight Hours Day"),
    ...make(ALL, "2026-04-03", "Good Friday"),
    ...make(["NSW", "VIC", "QLD", "SA", "ACT", "NT"], "2026-04-04", "Easter Saturday"),
    ...make(["NSW", "VIC", "QLD", "WA", "ACT"], "2026-04-05", "Easter Sunday"),
    ...make(ALL, "2026-04-06", "Easter Monday"),
    ...make(ALL, "2026-04-25", "Anzac Day"),
    // 25 April 2026 is a Saturday; WA & ACT observe an additional Monday holiday
    ...make(["WA", "ACT"], "2026-04-27", "Anzac Day (Additional Public Holiday)"),
    ...make(["QLD"], "2026-05-04", "Labour Day"),
    ...make(["NT"], "2026-05-04", "May Day"),
    ...make(["ACT"], "2026-06-01", "Reconciliation Day"),
    ...make(["WA"], "2026-06-01", "Western Australia Day"),
    ...make(["NSW", "VIC", "SA", "TAS", "ACT", "NT"], "2026-06-08", "King's Birthday"),

    // ── 2026 (H2: Jul–Dec 2026, FY 2026-27) ───────────────────────────────────
    ...make(["NT"], "2026-08-03", "Picnic Day"),
    ...make(["QLD"], "2026-08-12", "Royal Queensland Show (Ekka)", {
      isRegional: true,
      regionalNote: "Brisbane area only",
    }),
    ...make(["VIC"], "2026-09-25", "Friday before the AFL Grand Final"),
    ...make(["WA"], "2026-09-28", "King's Birthday"),
    ...make(["NSW", "SA", "ACT"], "2026-10-05", "Labour Day"),
    ...make(["QLD"], "2026-10-05", "King's Birthday"),
    ...make(["TAS"], "2026-11-02", "Recreation Day", {
      isRegional: true,
      regionalNote: "Northern Tasmania (areas not observing Royal Hobart Regatta)",
    }),
    ...make(["VIC"], "2026-11-03", "Melbourne Cup Day", {
      isRegional: true,
      regionalNote: "All of Victoria unless alternate local day arranged",
    }),
    ...make(["SA"], "2026-12-24", "Christmas Eve (Part-Day)", {
      isPartDay: true,
      partDayStart: "19:00",
      partDayEnd: "24:00",
    }),
    ...make(["QLD"], "2026-12-24", "Christmas Eve (Part-Day)", {
      isPartDay: true,
      partDayStart: "18:00",
      partDayEnd: "24:00",
    }),
    ...make(["NT"], "2026-12-24", "Christmas Eve (Part-Day)", {
      isPartDay: true,
      partDayStart: "19:00",
      partDayEnd: "24:00",
    }),
    ...make(ALL, "2026-12-25", "Christmas Day"),
    // 26 Dec 2026 is a Saturday — observed on Sat 26 Dec and substitute Mon 28 Dec
    ...make(["NSW", "VIC", "QLD", "WA", "TAS", "ACT", "NT"], "2026-12-26", "Boxing Day"),
    ...make(["SA"], "2026-12-26", "Proclamation Day / Boxing Day"),
    ...make(["NSW", "VIC", "QLD", "WA", "TAS", "ACT", "NT"], "2026-12-28", "Boxing Day (Additional / Substitute Day)"),
    ...make(["SA"], "2026-12-28", "Proclamation Day (Substitute Day)"),
    ...make(["SA"], "2026-12-31", "New Year's Eve (Part-Day)", {
      isPartDay: true,
      partDayStart: "19:00",
      partDayEnd: "24:00",
    }),
    ...make(["NT"], "2026-12-31", "New Year's Eve (Part-Day)", {
      isPartDay: true,
      partDayStart: "19:00",
      partDayEnd: "24:00",
    }),

    // ── 2027 (H1: Jan–Jun 2027, FY 2026-27) ───────────────────────────────────
    ...make(ALL, "2027-01-01", "New Year's Day"),
    ...make(ALL, "2027-01-26", "Australia Day"),
    ...make(["TAS"], "2027-02-08", "Royal Hobart Regatta", {
      isRegional: true,
      regionalNote: "Southern Tasmania only",
    }),
    ...make(["WA"], "2027-03-01", "Labour Day"),
    ...make(["VIC"], "2027-03-08", "Labour Day"),
    ...make(["ACT"], "2027-03-08", "Canberra Day"),
    ...make(["SA"], "2027-03-08", "Adelaide Cup Day"),
    ...make(["TAS"], "2027-03-08", "Eight Hours Day"),
    ...make(ALL, "2027-03-26", "Good Friday"),
    ...make(["NSW", "VIC", "QLD", "SA", "ACT", "NT"], "2027-03-27", "Easter Saturday"),
    ...make(["NSW", "VIC", "QLD", "WA", "ACT"], "2027-03-28", "Easter Sunday"),
    ...make(ALL, "2027-03-29", "Easter Monday"),
    ...make(ALL, "2027-04-25", "Anzac Day"),
    // 25 April 2027 is a Sunday — most states observe Monday 26 April
    ...make(["NSW", "QLD", "WA", "SA", "ACT", "NT"], "2027-04-26", "Anzac Day (Substitute Public Holiday)"),
    ...make(["QLD"], "2027-05-03", "Labour Day"),
    ...make(["NT"], "2027-05-03", "May Day"),
    ...make(["ACT"], "2027-05-31", "Reconciliation Day"),
    ...make(["WA"], "2027-06-07", "Western Australia Day"),
    ...make(["NSW", "VIC", "SA", "TAS", "ACT", "NT"], "2027-06-14", "King's Birthday"),

    // ── 2027 (H2: Jul–Dec 2027, FY 2027-28) ───────────────────────────────────
    ...make(["NT"], "2027-08-02", "Picnic Day"),
    ...make(["QLD"], "2027-08-11", "Royal Queensland Show (Ekka)", {
      isRegional: true,
      regionalNote: "Brisbane area only",
    }),
    ...make(["VIC"], "2027-09-24", "Friday before the AFL Grand Final"),
    ...make(["WA"], "2027-09-27", "King's Birthday"),
    ...make(["NSW", "SA", "ACT"], "2027-10-04", "Labour Day"),
    ...make(["QLD"], "2027-10-04", "King's Birthday"),
    ...make(["TAS"], "2027-11-01", "Recreation Day", {
      isRegional: true,
      regionalNote: "Northern Tasmania (areas not observing Royal Hobart Regatta)",
    }),
    ...make(["VIC"], "2027-11-02", "Melbourne Cup Day", {
      isRegional: true,
      regionalNote: "All of Victoria unless alternate local day arranged",
    }),
    ...make(["SA"], "2027-12-24", "Christmas Eve (Part-Day)", {
      isPartDay: true,
      partDayStart: "19:00",
      partDayEnd: "24:00",
    }),
    ...make(["QLD"], "2027-12-24", "Christmas Eve (Part-Day)", {
      isPartDay: true,
      partDayStart: "18:00",
      partDayEnd: "24:00",
    }),
    ...make(["NT"], "2027-12-24", "Christmas Eve (Part-Day)", {
      isPartDay: true,
      partDayStart: "19:00",
      partDayEnd: "24:00",
    }),
    ...make(ALL, "2027-12-25", "Christmas Day"),
    ...make(["NSW", "VIC", "QLD", "WA", "TAS", "ACT", "NT"], "2027-12-26", "Boxing Day"),
    ...make(["SA"], "2027-12-26", "Proclamation Day / Boxing Day"),
    // 25 Dec 2027 (Sat) and 26 Dec 2027 (Sun) -> Mon 27 Dec & Tue 28 Dec substitute days
    ...make(ALL, "2027-12-27", "Christmas Day (Substitute Public Holiday)"),
    ...make(["NSW", "VIC", "QLD", "WA", "TAS", "ACT", "NT"], "2027-12-28", "Boxing Day (Substitute Public Holiday)"),
    ...make(["SA"], "2027-12-28", "Proclamation Day (Substitute Public Holiday)"),
    ...make(["SA"], "2027-12-31", "New Year's Eve (Part-Day)", {
      isPartDay: true,
      partDayStart: "19:00",
      partDayEnd: "24:00",
    }),
    ...make(["NT"], "2027-12-31", "New Year's Eve (Part-Day)", {
      isPartDay: true,
      partDayStart: "19:00",
      partDayEnd: "24:00",
    }),
  ];
}
