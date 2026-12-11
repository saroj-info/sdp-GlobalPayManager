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
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { users, contracts } from "./schema";

export const AU_JURISDICTIONS = [
  "NSW",
  "VIC",
  "QLD",
  "WA",
  "SA",
  "TAS",
  "ACT",
  "NT",
] as const;

export type AuJurisdiction = (typeof AU_JURISDICTIONS)[number];

export const fwcAwards = pgTable(
  "fwc_awards",
  {
    code: varchar("code", { length: 32 }).primaryKey(), // e.g. 'MA000002' or 'EBA-ACME-2026'
    instrumentType: varchar("instrument_type", { length: 24 })
      .default("modern_award")
      .notNull(), // 'modern_award' | 'eba'
    awardFixedId: integer("award_fixed_id"),
    awardId: integer("award_id"),
    name: varchar("name", { length: 300 }).notNull(),
    ebaAgreementId: varchar("eba_agreement_id", { length: 64 }),
    ebaEmployerName: varchar("eba_employer_name", { length: 200 }),
    ebaNotes: text("eba_notes"),
    publishedYear: integer("published_year"),
    versionNumber: integer("version_number"),
    awardOperativeFrom: varchar("award_operative_from", { length: 20 }),
    awardOperativeTo: varchar("award_operative_to", { length: 20 }),
    lastModifiedDatetime: varchar("last_modified_datetime", { length: 64 }),
    fwcUrl: varchar("fwc_url", { length: 500 }),
    isEnabled: boolean("is_enabled").default(false).notNull(),
    syncedFinancialYears: jsonb("synced_financial_years")
      .$type<string[]>()
      .default(sql`'[]'::jsonb`)
      .notNull(),
    latestSyncedFy: varchar("latest_synced_fy", { length: 16 }),
    lastSyncedAt: timestamp("last_synced_at"),
    classificationCount: integer("classification_count").default(0).notNull(),
    penaltyCount: integer("penalty_count").default(0).notNull(),
    allowanceCount: integer("allowance_count").default(0).notNull(),
    ratesVerified: boolean("rates_verified").default(false).notNull(),
    ratesVerifiedByUserId: varchar("rates_verified_by_user_id").references(() => users.id),
    ratesVerifiedAt: timestamp("rates_verified_at"),
    rulesStatus: varchar("rules_status", { length: 32 }).default("incomplete").notNull(), // 'incomplete' | 'needs_review' | 'approved'
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_fwc_awards_name").on(table.name),
    index("idx_fwc_awards_enabled").on(table.isEnabled),
    index("idx_fwc_awards_instrument_type").on(table.instrumentType),
  ],
);

export const fwcClassifications = pgTable(
  "fwc_classifications",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    awardCode: varchar("award_code", { length: 32 })
      .references(() => fwcAwards.code, { onDelete: "cascade" })
      .notNull(),
    financialYear: varchar("financial_year", { length: 16 }).notNull(), // e.g. '2026-27'
    classificationFixedId: integer("classification_fixed_id"),
    classification: varchar("classification", { length: 300 }).notNull(),
    parentClassificationName: varchar("parent_classification_name", { length: 300 }),
    classificationLevel: integer("classification_level"),
    employeeRateTypeCode: varchar("employee_rate_type_code", { length: 16 })
      .default("AD")
      .notNull(),
    basePayRateId: varchar("base_pay_rate_id", { length: 64 }),
    baseRate: decimal("base_rate", { precision: 12, scale: 4 }),
    baseRateType: varchar("base_rate_type", { length: 32 }),
    calculatedPayRateId: varchar("calculated_pay_rate_id", { length: 64 }),
    calculatedRate: decimal("calculated_rate", { precision: 12, scale: 4 }),
    calculatedRateType: varchar("calculated_rate_type", { length: 32 }),
    operativeFrom: varchar("operative_from", { length: 20 }),
    operativeTo: varchar("operative_to", { length: 20 }),
    publishedYear: integer("published_year"),
    versionNumber: integer("version_number"),
    lastModifiedDatetime: varchar("last_modified_datetime", { length: 64 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_fwc_classifications_award_fy").on(table.awardCode, table.financialYear),
    index("idx_fwc_classifications_base_rate_id").on(table.awardCode, table.basePayRateId),
  ],
);

export const fwcPenalties = pgTable(
  "fwc_penalties",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    awardCode: varchar("award_code", { length: 32 })
      .references(() => fwcAwards.code, { onDelete: "cascade" })
      .notNull(),
    financialYear: varchar("financial_year", { length: 16 }).notNull(),
    penaltyFixedId: integer("penalty_fixed_id"),
    clauseFixedId: integer("clause_fixed_id"),
    clauseDescription: text("clause_description"),
    penaltyDescription: text("penalty_description"),
    classificationLevel: integer("classification_level"),
    basePayRateId: varchar("base_pay_rate_id", { length: 64 }),
    employeeRateTypeCode: varchar("employee_rate_type_code", { length: 16 })
      .default("AD")
      .notNull(),
    // Derived from FWC clause_description during sync so Permanent/Fixed-Term ('full_part_time')
    // and Casual ('casual') contracts query segregated rates directly from PostgreSQL.
    employmentBasis: varchar("employment_basis", { length: 24 })
      .default("all")
      .notNull(), // 'casual' | 'full_part_time' | 'all'
    rate: decimal("rate", { precision: 10, scale: 4 }),
    penaltyCalculatedValue: decimal("penalty_calculated_value", { precision: 12, scale: 4 }),
    calculatedIncludesAllPurpose: boolean("calculated_includes_all_purpose")
      .default(false)
      .notNull(),
    operativeFrom: varchar("operative_from", { length: 20 }),
    operativeTo: varchar("operative_to", { length: 20 }),
    publishedYear: integer("published_year"),
    versionNumber: integer("version_number"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_fwc_penalties_award_fy").on(table.awardCode, table.financialYear),
    index("idx_fwc_penalties_base_rate_id").on(table.awardCode, table.basePayRateId),
    index("idx_fwc_penalties_emp_basis").on(
      table.awardCode,
      table.financialYear,
      table.employmentBasis,
    ),
  ],
);

export const fwcAllowances = pgTable(
  "fwc_allowances",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    awardCode: varchar("award_code", { length: 32 })
      .references(() => fwcAwards.code, { onDelete: "cascade" })
      .notNull(),
    financialYear: varchar("financial_year", { length: 16 }).notNull(),
    allowanceType: varchar("allowance_type", { length: 16 }).notNull(), // 'wage' | 'expense'
    sourceFixedId: integer("source_fixed_id"),
    clauseFixedId: integer("clause_fixed_id"),
    clauses: varchar("clauses", { length: 120 }),
    allowance: text("allowance").notNull(),
    parentAllowance: text("parent_allowance"),
    isAllPurpose: boolean("is_all_purpose").default(false).notNull(),
    basePayRateId: varchar("base_pay_rate_id", { length: 64 }),
    rate: decimal("rate", { precision: 12, scale: 4 }),
    rateUnit: varchar("rate_unit", { length: 32 }),
    allowanceAmount: decimal("allowance_amount", { precision: 12, scale: 4 }),
    paymentFrequency: varchar("payment_frequency", { length: 64 }),
    operativeFrom: varchar("operative_from", { length: 20 }),
    operativeTo: varchar("operative_to", { length: 20 }),
    publishedYear: integer("published_year"),
    versionNumber: integer("version_number"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_fwc_allowances_award_fy").on(table.awardCode, table.financialYear),
  ],
);

export const fwcSyncLogs = pgTable(
  "fwc_sync_logs",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    syncType: varchar("sync_type", { length: 32 }).notNull(), // 'catalog' | 'award' | 'annual_refresh'
    awardCode: varchar("award_code", { length: 32 }),
    financialYear: varchar("financial_year", { length: 16 }),
    status: varchar("status", { length: 24 }).notNull(), // 'running' | 'success' | 'failed'
    recordsSynced: integer("records_synced").default(0).notNull(),
    summary: text("summary"),
    errorMessage: text("error_message"),
    triggeredByUserId: varchar("triggered_by_user_id").references(() => users.id),
    startedAt: timestamp("started_at").defaultNow().notNull(),
    completedAt: timestamp("completed_at"),
  },
  (table) => [
    index("idx_fwc_sync_logs_started_at").on(table.startedAt),
    index("idx_fwc_sync_logs_award_code").on(table.awardCode),
  ],
);

export const publicHolidays = pgTable(
  "public_holidays",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    countryCode: varchar("country_code", { length: 10 }).default("AU").notNull(),
    jurisdiction: varchar("jurisdiction", { length: 32 }).notNull(), // 'NSW' | 'VIC' | ... | 'NATIONAL'
    holidayDate: varchar("holiday_date", { length: 10 }).notNull(), // YYYY-MM-DD
    name: varchar("name", { length: 200 }).notNull(),
    isPartDay: boolean("is_part_day").default(false).notNull(),
    partDayStart: varchar("part_day_start", { length: 8 }), // e.g. '19:00'
    partDayEnd: varchar("part_day_end", { length: 8 }), // e.g. '24:00'
    isRegional: boolean("is_regional").default(false).notNull(),
    regionalNote: varchar("regional_note", { length: 300 }),
    financialYear: varchar("financial_year", { length: 16 }),
    source: varchar("source", { length: 200 }),
    isVerified: boolean("is_verified").default(false).notNull(),
    verifiedByUserId: varchar("verified_by_user_id").references(() => users.id),
    verifiedAt: timestamp("verified_at"),
    createdByUserId: varchar("created_by_user_id").references(() => users.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_public_holidays_key").on(
      table.countryCode,
      table.jurisdiction,
      table.holidayDate,
      table.name,
    ),
    index("idx_public_holidays_lookup").on(
      table.countryCode,
      table.jurisdiction,
      table.holidayDate,
    ),
  ],
);

export const insertPublicHolidaySchema = createInsertSchema(publicHolidays)
  .omit({
    id: true,
    verifiedByUserId: true,
    verifiedAt: true,
    createdByUserId: true,
    createdAt: true,
    updatedAt: true,
  })
  .extend({
    holidayDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
    name: z.string().trim().min(1, "Holiday name is required").max(200),
    jurisdiction: z.string().trim().min(2).max(32),
    countryCode: z.string().trim().min(2).max(10).default("AU"),
  });

export const createEbaSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Agreement code is required")
    .max(32, "Code must be 32 characters or fewer")
    .regex(/^[A-Za-z0-9_-]+$/, "Code may only contain letters, numbers, hyphens, and underscores"),
  name: z.string().trim().min(2, "Agreement name is required").max(300),
  ebaAgreementId: z.string().trim().max(64).optional().nullable(),
  ebaEmployerName: z.string().trim().max(200).optional().nullable(),
  ebaNotes: z.string().trim().max(2000).optional().nullable(),
  awardOperativeFrom: z.string().trim().max(20).optional().nullable(),
  awardOperativeTo: z.string().trim().max(20).optional().nullable(),
  fwcUrl: z.string().trim().max(500).optional().nullable(),
  financialYear: z.string().trim().default("2026-27"),
});

export const createEbaClassificationSchema = z.object({
  financialYear: z.string().trim().default("2026-27"),
  classification: z.string().trim().min(1, "Classification name is required").max(300),
  parentClassificationName: z.string().trim().max(300).optional().nullable(),
  classificationLevel: z.coerce.number().int().min(0).max(99).optional().nullable(),
  baseRate: z.coerce.number().min(0, "Base rate must be 0 or greater"),
  baseRateType: z.enum(["Hourly", "Weekly", "Annual"]).default("Hourly"),
  calculatedRate: z.coerce.number().min(0, "Hourly rate must be 0 or greater"),
  operativeFrom: z.string().trim().max(20).optional().nullable(),
});

export const createEbaPenaltySchema = z.object({
  financialYear: z.string().trim().default("2026-27"),
  employmentBasis: z.enum(["casual", "full_part_time", "all"]).default("all"),
  basePayRateId: z.string().trim().max(64).optional().nullable(),
  clauseDescription: z.string().trim().min(1, "Clause / category is required").max(300),
  penaltyDescription: z.string().trim().min(1, "Penalty description is required").max(300),
  rate: z.coerce.number().min(0).max(1000).optional().nullable(),
  penaltyCalculatedValue: z.coerce.number().min(0).optional().nullable(),
  operativeFrom: z.string().trim().max(20).optional().nullable(),
});

export const createEbaAllowanceSchema = z.object({
  financialYear: z.string().trim().default("2026-27"),
  allowanceType: z.enum(["wage", "expense"]).default("wage"),
  clauses: z.string().trim().max(120).optional().nullable(),
  allowance: z.string().trim().min(1, "Allowance name is required").max(300),
  isAllPurpose: z.boolean().default(false),
  allowanceAmount: z.coerce.number().min(0),
  paymentFrequency: z.string().trim().max(64).default("per hour"),
  operativeFrom: z.string().trim().max(20).optional().nullable(),
});

export const contractNegotiatedRateAssessments = pgTable(
  "contract_negotiated_rate_assessments",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    contractId: varchar("contract_id")
      .references(() => contracts.id, { onDelete: "cascade" })
      .notNull(),
    awardCode: varchar("award_code", { length: 32 }),
    financialYear: varchar("financial_year", { length: 16 }),
    classificationName: varchar("classification_name", { length: 300 }),
    workState: varchar("work_state", { length: 16 }),
    payCycle: varchar("pay_cycle", { length: 24 }).default("Weekly").notNull(),
    enteredFlatRate: decimal("entered_flat_rate", { precision: 12, scale: 4 }),
    rateStatutoryBasis: varchar("rate_statutory_basis", { length: 16 })
      .default("exclusive")
      .notNull(),
    statutoryRatePct: decimal("statutory_rate_pct", { precision: 6, scale: 3 })
      .default("12.000")
      .notNull(),
    negotiatedWageExSuper: decimal("negotiated_wage_ex_super", { precision: 12, scale: 4 }),
    awardBaseHourlyRate: decimal("award_base_hourly_rate", { precision: 12, scale: 4 }),
    casualLoadingPct: decimal("casual_loading_pct", { precision: 6, scale: 2 })
      .default("25.00")
      .notNull(),
    allowancePerHour: decimal("allowance_per_hour", { precision: 12, scale: 4 })
      .default("0.0000")
      .notNull(),
    coveredEntitlements: jsonb("covered_entitlements")
      .$type<string[]>()
      .default(sql`'[]'::jsonb`)
      .notNull(),
    excludedEntitlements: jsonb("excluded_entitlements")
      .$type<string[]>()
      .default(sql`'[]'::jsonb`)
      .notNull(),
    clauseReferences: text("clause_references"),
    assumptions: jsonb("assumptions").$type<Record<string, any>>(),
    rosterShifts: jsonb("roster_shifts")
      .$type<Array<{ id: string; date: string; start: string; end: string; breakMinutes: number; notes?: string }>>()
      .default(sql`'[]'::jsonb`)
      .notNull(),
    calculationSnapshot: jsonb("calculation_snapshot").$type<Record<string, any>>(),
    specialConditionsDraft: text("special_conditions_draft"),
    reviewStatus: varchar("review_status", { length: 32 })
      .default("needs_review")
      .notNull(), // 'needs_review' | 'incomplete_rules' | 'calculation_complete' | 'approved'
    verifiedRates: boolean("verified_rates").default(false).notNull(),
    verifiedRules: boolean("verified_rules").default(false).notNull(),
    approvedContract: boolean("approved_contract").default(false).notNull(),
    reviewerNotes: text("reviewer_notes"),
    reviewedByUserId: varchar("reviewed_by_user_id").references(() => users.id),
    reviewedAt: timestamp("reviewed_at"),
    createdByUserId: varchar("created_by_user_id").references(() => users.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_contract_nrc_contract").on(table.contractId),
    index("idx_contract_nrc_status").on(table.reviewStatus),
  ],
);

export type ContractNegotiatedRateAssessmentRow =
  typeof contractNegotiatedRateAssessments.$inferSelect;

export interface RosterPresetShiftTemplate {
  dayOffset: number; // 0 = Monday of cycle start
  isWorking: boolean;
  start: string;
  end: string;
  breakMinutes: number;
}

export const auRosterPresets = pgTable(
  "au_roster_presets",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 160 }).notNull(),
    description: varchar("description", { length: 300 }),
    awardCode: varchar("award_code", { length: 32 }),
    payCycle: varchar("pay_cycle", { length: 32 }).default("Weekly").notNull(),
    daysOn: integer("days_on"),
    daysOff: integer("days_off"),
    ordinaryDailyLimit: decimal("ordinary_daily_limit", { precision: 5, scale: 2 })
      .default("7.60")
      .notNull(),
    patternShifts: jsonb("pattern_shifts")
      .$type<RosterPresetShiftTemplate[]>()
      .default(sql`'[]'::jsonb`)
      .notNull(),
    usageCount: integer("usage_count").default(0).notNull(),
    isSystem: boolean("is_system").default(false).notNull(),
    createdByUserId: varchar("created_by_user_id").references(() => users.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_au_roster_presets_award").on(table.awardCode),
    index("idx_au_roster_presets_usage").on(table.usageCount),
  ],
);

export type AuRosterPresetRow = typeof auRosterPresets.$inferSelect;

export type FwcAwardRow = typeof fwcAwards.$inferSelect;
export type FwcClassificationRow = typeof fwcClassifications.$inferSelect;
export type FwcPenaltyRow = typeof fwcPenalties.$inferSelect;
export type FwcAllowanceRow = typeof fwcAllowances.$inferSelect;
export type FwcSyncLogRow = typeof fwcSyncLogs.$inferSelect;
export type PublicHolidayRow = typeof publicHolidays.$inferSelect;
export type InsertPublicHolidayInput = z.infer<typeof insertPublicHolidaySchema>;
