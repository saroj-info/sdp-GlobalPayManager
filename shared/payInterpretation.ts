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
] as const;
export type InterpretationStatus = (typeof INTERPRETATION_STATUSES)[number];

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
    index("idx_timesheet_interp_lines_date").on(table.workDate),
  ],
);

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
