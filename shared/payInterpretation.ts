import {
  pgTable,
  varchar,
  text,
  integer,
  boolean,
  decimal,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { users, contracts, timesheets, workers, businesses } from "./schema";

export const INTERPRETATION_STATUSES = [
  "needs_review",
  "incomplete_rules",
  "calculation_complete",
  "approved",
  // The engine threw for an approved timesheet; the row holds the invoice until someone re-runs it.
  "failed",
] as const;
export type InterpretationStatus = (typeof INTERPRETATION_STATUSES)[number];

/**
 * Bulk confirm is for calculations with nothing to look at. Anything with a warning (unverified
 * award rates, missing holidays, pay below the minimum…) is `needs_review` and is confirmed one by one.
 */
export function canBulkConfirm(row: { status: string; hasShortfall?: boolean | null }): boolean {
  return row.status === "calculation_complete" && !row.hasShortfall;
}

export const PAYROLL_HANDOFF_STATUSES = [
  "pending_interpretation",
  "needs_review",
  "ready_for_payroll",
  "exported",
] as const;
export type PayrollHandoffStatus = (typeof PAYROLL_HANDOFF_STATUSES)[number];

export const INVOICING_GATE_STATUSES = [
  "not_applicable",
  "held_pending_confirmation",
  "triggered",
  "skipped",
] as const;
export type InvoicingGateStatus = (typeof INVOICING_GATE_STATUSES)[number];

export const INTERPRETATION_LINE_TYPES = [
  "earnings",
  "allowance",
  "top_up",
  "adjustment",
] as const;
export type InterpretationLineType = (typeof INTERPRETATION_LINE_TYPES)[number];

export const timesheetInterpretations = pgTable(
  "timesheet_interpretations",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    timesheetId: varchar("timesheet_id")
      .references(() => timesheets.id, { onDelete: "cascade" })
      .notNull(),
    contractId: varchar("contract_id")
      .references(() => contracts.id, { onDelete: "cascade" })
      .notNull(),
    workerId: varchar("worker_id")
      .references(() => workers.id)
      .notNull(),
    businessId: varchar("business_id")
      .references(() => businesses.id)
      .notNull(),
    countryCode: varchar("country_code", { length: 10 }).notNull(),
    engineKey: varchar("engine_key", { length: 48 }).notNull(),
    instrumentCode: varchar("instrument_code", { length: 64 }),
    instrumentName: varchar("instrument_name", { length: 300 }),
    classificationName: varchar("classification_name", { length: 300 }),
    jurisdiction: varchar("jurisdiction", { length: 32 }),
    rateMode: varchar("rate_mode", { length: 32 }).default("standard_award").notNull(),
    currency: varchar("currency", { length: 8 }).default("AUD").notNull(),
    periodStart: timestamp("period_start").notNull(),
    periodEnd: timestamp("period_end").notNull(),
    status: varchar("status", { length: 32 }).default("needs_review").notNull(),
    payrollStatus: varchar("payroll_status", { length: 32 }).default("needs_review").notNull(),
    invoicingStatus: varchar("invoicing_status", { length: 32 })
      .default("held_pending_confirmation")
      .notNull(),
    totalHours: decimal("total_hours", { precision: 10, scale: 4 }).default("0").notNull(),
    engineInterpretedTotal: decimal("engine_interpreted_total", { precision: 12, scale: 2 })
      .default("0")
      .notNull(),
    interpretedPayTotal: decimal("interpreted_pay_total", { precision: 12, scale: 2 })
      .default("0")
      .notNull(),
    contractPayTotal: decimal("contract_pay_total", { precision: 12, scale: 2 })
      .default("0")
      .notNull(),
    varianceAmount: decimal("variance_amount", { precision: 12, scale: 2 })
      .default("0")
      .notNull(),
    shortfallAmount: decimal("shortfall_amount", { precision: 12, scale: 2 })
      .default("0")
      .notNull(),
    topUpAmount: decimal("top_up_amount", { precision: 12, scale: 2 }).default("0").notNull(),
    payableTotal: decimal("payable_total", { precision: 12, scale: 2 }).default("0").notNull(),
    hasShortfall: boolean("has_shortfall").default(false).notNull(),
    hasWarnings: boolean("has_warnings").default(false).notNull(),
    hasManualOverrides: boolean("has_manual_overrides").default(false).notNull(),
    warnings: jsonb("warnings")
      .$type<string[]>()
      .default(sql`'[]'::jsonb`)
      .notNull(),
    assumptions: jsonb("assumptions").$type<Record<string, any>>(),
    overrideReason: text("override_reason"),
    overriddenByUserId: varchar("overridden_by_user_id").references(() => users.id),
    overriddenAt: timestamp("overridden_at"),
    confirmedByUserId: varchar("confirmed_by_user_id").references(() => users.id),
    confirmedAt: timestamp("confirmed_at"),
    invoicedAt: timestamp("invoiced_at"),
    interpretedAt: timestamp("interpreted_at").defaultNow().notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_timesheet_interpretations_timesheet").on(table.timesheetId),
    index("idx_timesheet_interpretations_country_status").on(table.countryCode, table.status),
    index("idx_timesheet_interpretations_payroll_status").on(table.payrollStatus),
    index("idx_timesheet_interpretations_business").on(table.businessId),
    index("idx_timesheet_interpretations_period").on(table.periodStart, table.periodEnd),
  ],
);

export const timesheetInterpretationLines = pgTable(
  "timesheet_interpretation_lines",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    interpretationId: varchar("interpretation_id")
      .references(() => timesheetInterpretations.id, { onDelete: "cascade" })
      .notNull(),
    timesheetEntryId: varchar("timesheet_entry_id"),
    workDate: varchar("work_date", { length: 10 }),
    lineType: varchar("line_type", { length: 24 }).default("earnings").notNull(),
    payCode: varchar("pay_code", { length: 48 }).notNull(),
    payCategory: varchar("pay_category", { length: 120 }).notNull(),
    units: decimal("units", { precision: 10, scale: 4 }).default("0").notNull(),
    unitType: varchar("unit_type", { length: 16 }).default("hours").notNull(),
    baseRate: decimal("base_rate", { precision: 12, scale: 4 }).default("0").notNull(),
    multiplier: decimal("multiplier", { precision: 8, scale: 4 }).default("1").notNull(),
    effectiveRate: decimal("effective_rate", { precision: 12, scale: 4 }).default("0").notNull(),
    amount: decimal("amount", { precision: 12, scale: 2 }).default("0").notNull(),
    ruleExplanation: text("rule_explanation"),
    clauseReference: varchar("clause_reference", { length: 200 }),
    isManualOverride: boolean("is_manual_override").default(false).notNull(),
    overrideNote: text("override_note"),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_timesheet_interp_lines_interp").on(table.interpretationId),
  ],
);

/** Sizes of the `timesheet_interpretation_lines` text columns that have a limit. */
export const INTERPRETATION_LINE_LIMITS = { payCode: 48, payCategory: 120, clauseReference: 200 } as const;

const cutTo = (value: string, max: number): string =>
  value.length <= max ? value : `${value.slice(0, max - 1).trimEnd()}…`;

/**
 * Makes a pay line fit its columns before it is stored. A clause reference can be an admin
 * rule's free-text notes (up to 2000 characters): it is cut to the column size and the full
 * text is kept at the end of `ruleExplanation`, which has no limit.
 */
export function fitInterpretationLine<
  T extends { payCode: string; payCategory: string; clauseReference?: string | null; ruleExplanation?: string | null },
>(line: T): T {
  const clause = line.clauseReference ?? null;
  const clauseTooLong = clause !== null && clause.length > INTERPRETATION_LINE_LIMITS.clauseReference;
  return {
    ...line,
    payCode: cutTo(line.payCode, INTERPRETATION_LINE_LIMITS.payCode),
    payCategory: cutTo(line.payCategory, INTERPRETATION_LINE_LIMITS.payCategory),
    clauseReference: clause === null ? clause : cutTo(clause, INTERPRETATION_LINE_LIMITS.clauseReference),
    ruleExplanation: clauseTooLong
      ? [line.ruleExplanation, `Clause reference in full: ${clause}`].filter(Boolean).join("\n")
      : line.ruleExplanation,
  };
}

export const updateInterpretationLinesSchema = z.object({
  overrideReason: z.string().trim().min(1, "Please provide a brief reason for this change").max(1000),
  topUpAmount: z.coerce.number().min(0).optional(),
  lines: z
    .array(
      z.object({
        id: z.string().optional(),
        timesheetEntryId: z.string().nullable().optional(),
        workDate: z.string().max(10).nullable().optional(),
        lineType: z.enum(INTERPRETATION_LINE_TYPES).default("earnings"),
        payCode: z.string().trim().min(1).max(48),
        payCategory: z.string().trim().min(1).max(120),
        units: z.coerce.number().min(0),
        unitType: z.enum(["hours", "days", "fixed"]).default("hours"),
        baseRate: z.coerce.number().min(0),
        multiplier: z.coerce.number().min(0).default(1),
        effectiveRate: z.coerce.number().min(0),
        amount: z.coerce.number(),
        ruleExplanation: z.string().max(1000).nullable().optional(),
        clauseReference: z.string().max(200).nullable().optional(),
        isManualOverride: z.boolean().default(true),
        overrideNote: z.string().max(500).nullable().optional(),
      }),
    )
    .min(1, "At least one pay line is required"),
});

export type TimesheetInterpretationRow = typeof timesheetInterpretations.$inferSelect;
export type TimesheetInterpretationLineRow = typeof timesheetInterpretationLines.$inferSelect;
export type UpdateInterpretationLinesInput = z.infer<typeof updateInterpretationLinesSchema>;

/**
 * Country-agnostic admin-configurable pay interpretation rules per instrument & employment basis.
 * Lets admins define ordinary daily/weekly hour thresholds (e.g. 7.6h vs 10h), overtime tier
 * hours, shift-band starts, and optional multiplier overrides separately for Full-Time/Part-Time
 * vs Casual employees.
 */
export const payInterpretationRules = pgTable(
  "pay_interpretation_rules",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    countryCode: varchar("country_code", { length: 10 }).default("AU").notNull(),
    instrumentCode: varchar("instrument_code", { length: 64 }).notNull(),
    employmentBasis: varchar("employment_basis", { length: 24 }).default("all").notNull(), // 'all' | 'full_part_time' | 'casual'
    ordinaryDailyLimit: decimal("ordinary_daily_limit", { precision: 6, scale: 2 })
      .default("7.60")
      .notNull(),
    ordinaryWeeklyLimit: decimal("ordinary_weekly_limit", { precision: 6, scale: 2 }).default(
      "38.00",
    ),
    otFirstHours: decimal("ot_first_hours", { precision: 6, scale: 2 }).default("2.00").notNull(),
    // Optional multiplier overrides expressed as percentages of permanent ordinary base rate (e.g. 125 = 125%, 150 = 150%).
    // When null, the engine uses the synced FWC/EBA penalty rows.
    multOrdinaryPct: decimal("mult_ordinary_pct", { precision: 8, scale: 3 }),
    multOt1Pct: decimal("mult_ot1_pct", { precision: 8, scale: 3 }),
    multOt2Pct: decimal("mult_ot2_pct", { precision: 8, scale: 3 }),
    multSatPct: decimal("mult_sat_pct", { precision: 8, scale: 3 }),
    multSunPct: decimal("mult_sun_pct", { precision: 8, scale: 3 }),
    multPhPct: decimal("mult_ph_pct", { precision: 8, scale: 3 }),
    multAfternoonPct: decimal("mult_afternoon_pct", { precision: 8, scale: 3 }),
    multNightPct: decimal("mult_night_pct", { precision: 8, scale: 3 }),
    shiftStartAfternoon: integer("shift_start_afternoon").default(12).notNull(),
    shiftStartNight: integer("shift_start_night").default(18).notNull(),
    includeShiftPremium: boolean("include_shift_premium").default(false).notNull(),
    clauseNotes: text("clause_notes"),
    isVerified: boolean("is_verified").default(false).notNull(),
    verifiedByUserId: varchar("verified_by_user_id").references(() => users.id),
    verifiedAt: timestamp("verified_at"),
    updatedByUserId: varchar("updated_by_user_id").references(() => users.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_pay_interp_rules_key").on(
      table.countryCode,
      table.instrumentCode,
      table.employmentBasis,
    ),
  ],
);

const nullablePct = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
  z.number().min(0).max(1000).nullable().optional(),
);

export const upsertPayInterpretationRuleSchema = z.object({
  countryCode: z.string().trim().min(2).max(10).default("AU"),
  instrumentCode: z.string().trim().min(1, "Instrument code is required").max(64),
  employmentBasis: z.enum(["all", "full_part_time", "casual"]).default("all"),
  ordinaryDailyLimit: z.coerce.number().min(0.5, "Must be at least 0.5h").max(24),
  ordinaryWeeklyLimit: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().min(1).max(168).nullable().optional(),
  ),
  otFirstHours: z.coerce.number().min(0).max(12).default(2),
  multOrdinaryPct: nullablePct,
  multOt1Pct: nullablePct,
  multOt2Pct: nullablePct,
  multSatPct: nullablePct,
  multSunPct: nullablePct,
  multPhPct: nullablePct,
  multAfternoonPct: nullablePct,
  multNightPct: nullablePct,
  shiftStartAfternoon: z.coerce.number().int().min(0).max(23).default(12),
  shiftStartNight: z.coerce.number().int().min(0).max(23).default(18),
  includeShiftPremium: z.boolean().default(false),
  clauseNotes: z.string().trim().max(2000).nullable().optional(),
  isVerified: z.boolean().default(false),
});

export type PayInterpretationRuleRow = typeof payInterpretationRules.$inferSelect;
export type UpsertPayInterpretationRuleInput = z.infer<typeof upsertPayInterpretationRuleSchema>;
