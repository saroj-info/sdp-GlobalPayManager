# SDP Global Pay payroll: build document

This is the working document for building payroll. It turns the Global Payroll Functional Specification (version 6) into an order of work: what to build first, which tables and files to add, how payroll connects to the main app, and how to check each step.

**Goal of the first release:** Australian payroll, calculated by our own system. Users see one website and sign in once. New Zealand and other countries follow later.

Where this document and the specification differ, follow this document. Where neither gives an answer, stop and ask.

## 1. How to work with this document

1. Build **one step** of part 7 at a time, in order. At the end, report what you built, what you checked and what you could not check. Do not start the next step without a yes.
2. Work in this repository. It already holds the main app; payroll becomes a second program beside it. Do not start a new codebase.
3. Before a step, check that its open questions (part 8) are answered. Do not guess an answer.
4. After every change run `npm run check` and `npm test`. Both must pass. Never delete or weaken a test to make it pass.
5. Never change a database yourself. For the **main** database write an SQL script in `scripts/sql/` that only adds things and can be run twice; the owner reviews and runs it. For the **payroll** database say when `npm run payroll:db:push` is needed.
6. Work in the Dev projects only. Production follows when Dev works.
7. Never ask for a secret in chat, and never print one. The owner enters secrets by hand (`docs/guides/payroll-replit-setup.md`).

## 2. What we are building

### Two programs, one codebase

| | Main app | Payroll AU |
|---|---|---|
| Replit project | The existing one | A new one, published in Australia |
| Code | `client/`, `server/`, `shared/` | `payroll/`, plus plain helpers from `shared/` |
| Address | `sdpglobalpay.com` | `payroll-au.sdpglobalpay.com` |
| Database | The existing one | Its own |
| Holds | Users, businesses, workers, contracts, timesheets, leave, invoices | Tax, bank and super details, pay runs, payslips |
| Screens | All of them, payroll screens included | None, only an API |

How they connect:

1. The user signs in to the main app as today.
2. For a payroll screen, the browser asks the main app for a **payroll pass**: a signed token that lasts 5 minutes and works for one region.
3. The browser calls Payroll AU directly with that pass. Payroll details never travel through the main app.
4. The main app's server sends approved contracts, timesheets, leave and expenses to payroll (part 6).

Each region gets its own payroll project and database. The region follows the **legal employer's country**. A country without a region has no payroll; there is no fallback.

### What this document adds to the specification

| In the specification | Problem | What we do |
|---|---|---|
| 17 sections of requirements without a build order | Everything looks equally urgent | Seven steps, each with a goal, checks and an end (part 7) |
| Many countries and later features beside the first release | Too much at once, and details are not settled | Australia only. The rest is listed for later (part 9) |
| No database design | Tables would be invented along the way | 40 tables, ready to use (part 5) |
| Payroll is separate, but receives data from the main app | How is not described | The main server sends signed copies (part 6) |
| "Sign in once" for SDP, workers and other employers | How payroll knows who is calling is not described | Payroll passes, and every route names who may use it (steps 2 and 3) |
| Prevent duplicate payments | Easy to miss in code | The database itself refuses to use one input twice |
| Rates and rules edited on screens | One wrong rate affects everyone | An official source is required, and a second person approves |
| Salary, bank and tax details change | Overwriting loses what old pay was based on | A change adds a new record |
| Year-to-date totals are kept | A saved total can become wrong | It can always be rebuilt from the locked pay runs |
| Reuse approved leave and expenses | Leave has no contract and expenses have no tax treatment in the main app | Both gaps are closed in step 4 |
| Bank account changes | A common way to steal wages | A second person verifies, and the worker is told |

### Where each section of the specification is built

| Specification | Here |
|---|---|
| 1.2 Architecture and data residency | Steps 2 and 3 |
| 2 Contract payroll configuration; 6 Pay categories and items | Step 1 |
| 3 Worker payroll and remuneration | Steps 3 and 4 |
| 4 Multiple contracts; 5 Processing method; 7 Calculation bases; 8 Country rules; 9 Inputs | Step 4 |
| 12 Calculation engine (without 12.4); 15.2 Australia | Step 5 |
| 14.1 to 14.9 Pay runs; 16.1 Dashboard; 17.2 Journals | Step 6 |
| 14.10 Connections and authority | Steps 6 and 7 |
| 10, 11, 12.4, 13, 15.3 onwards, 16.2, 16.3, 17.1 | Later (part 9) |

## 3. Existing code to reuse

Do not build these again.

| Need | Use |
|---|---|
| Contracts: `employmentType`, `rateType`, `rate`, `payFrequency`, `contractorCompliance` (true on a contractor = Contractor of Record) | `shared/schema.ts`, `server/modules/contracts/` |
| Pay cycles and period dates | `shared/payPeriods.ts` |
| Pay items and the regular pay lines of a contract | `pay_items`, `remuneration_lines`, `server/modules/payItems/` |
| Award results of a timesheet | `server/modules/payInterpretation/`; take the lines to pay from `buildPayableLines` in `payable.ts` |
| Legal employers: SDP per country, or a business's own approved entity | `contracts.employerType`, `sdpEntityId`, `businessEntityId`; `server/modules/businessEntities/` |
| Payslip upload | `server/modules/payslips/` |
| What each kind of viewer may see of a contract | `contractForViewer` and `withoutClientBilling` in `server/lib/access.ts` |
| Which businesses an SDP agent may see | `server/lib/agentScope.ts` |
| Request handling and errors | `server/middleware/errorHandler.ts`, `server/lib/errors.ts`, `server/lib/result.ts` |
| Login and two-factor | `server/middleware/jwtAuth.ts`, `server/modules/auth/twoFactor/` |

## 4. Rules that must not be broken

**Data and secrets**

1. Payroll has its **own database**. Never give it the main app's `DATABASE_URL`, `JWT_SECRET` or any other secret, and never add payroll tables to `shared/schema.ts`.
2. `payroll/` must not import `server/db.ts`, `server/storage/` or `shared/schema.ts`. It may use only these server files: `server/lib/errors.ts`, `dbError.ts`, `logger.ts`, `result.ts` and `server/middleware/errorHandler.ts`, `named.ts`, `rateLimit.ts`. Add a test that follows every import and fails otherwise.
3. Tax numbers, bank details, birth dates and addresses are encrypted with `createFieldCipher` (step 2). Columns that hold them end in `Enc`. The context is `<table>:<row id>:<column>`, so make the row's id in code before you encrypt.
4. These values never pass through the main app, never go into a log, an error message, a URL or the audit log, and are never sent to an AI service.
5. A list shows a hint such as the last three digits. Opening a full value is its own request, and it is recorded.
6. Use invented people and numbers everywhere except the live system.

**Money**

7. The app never moves money. It makes a file; a person releases it at the bank.
8. One input (a timesheet, a leave request, an expense, a salary period) is paid once.
9. Nobody types over a calculated amount. Correct the source, or add an adjustment line with a reason.
10. **Never invent a rate, threshold, tax table, deadline or formula, and never take one from memory.** Each comes from the authority's own page (`source_url` is required) and a payroll expert approves it before it is used.
11. A missing rule, mapping or detail is a **blocking issue**, never zero and never a guess.
12. Calculate with a decimal library or integers, never with JavaScript floating-point numbers. Keep full precision while calculating and round each pay line to cents at the end, unless the authority's rule says otherwise.

**People**

13. Whoever prepared or edited a run cannot approve it. A run is never approved automatically.
14. A run is locked once it is approved. Any change before that raises its `version` and removes every approval.
15. Every view and change of payroll data is recorded with `recordAudit`, with field names and never the values.

**Code style of this repository**

16. A route has three parts: `routes.ts` (address and access), `controller.ts` (request and response), `service.ts` (rules, no `req` or `res`). Copy the shape of `server/modules/payItems/`.
17. Wrap controllers in `handle("Failed to …", …)`. Every error answers `{ message, code, errors? }`. Do not write `res.status(400).json(…)`; use `fail(…)` from `server/lib/result.ts` or the helpers in `server/lib/errors.ts`.
18. Every body is checked with a Zod schema. Never save a request body as it came.
19. Files stay under about 400 lines. Never define a React component inside another component: inputs lose focus.
20. A new route of the main app must be added to `tests/route-inventory.txt`.
21. For payroll calls on the client use `payrollRequest` (step 2), never `apiRequest`.
22. `payroll/index.ts` runs on an autoscale deployment that can sleep. Do not use timers for work that must happen. Start it from a screen or a scheduled deployment.

## 5. Database tables

40 tables for the first release, to be added to the code. Use the code as written: the constraints are part of the safety rules.

How to add them:

1. Create the folder `payroll/tables/` with the files below.
2. Add the export lines at the end of `payroll/schema.ts`. Keep the two tables from step 2.
3. Ask the owner to run `npm run payroll:db:push`. Never `npm run db:push`: that one is for the main app.

Add all tables at once at the start of step 3. Empty tables do no harm, and later steps then need no change unless an answer in part 8 changes one.

| File | Tables | Used from step |
|---|---|---|
| `setup.ts` | Legal employers, their authority for SDP, pay groups, calendar, processing method | 3, 4 |
| `workers.ts` | Worker profile, contract copy, tax, bank, retirement, remuneration, opening balances | 3, 4 |
| `leave.ts` | Leave types, settings, balance history | 4 |
| `rules.ts` | Pay item settings, input mappings, calculation bases, base mappings, country rules | 4, 5 |
| `runs.ts` | Runs, workers in a run, inputs, lines, explanations, issues, approvals, changes, year to date | 5, 6 |
| `outputs.ts` | Payslips, bank files, payments, filings | 3, 6, 7 |
| `accounting.ts` | Accounts, mappings, journals | 6 |

Good to know:

- An id of the main app (worker, contract, user, pay item) is plain text here. It is another database, so there can be no foreign key.
- For an SDP employer, `contracts.sdpEntityId` in the main app holds a **country id**: SDP is one legal employer per country.
- History is kept by adding rows. A new bank account, tax declaration or salary never overwrites the old one, because old pay was made from it.

### What the database refuses by itself

- The same input in two runs, unless the first run released it
- A second regular run for the same pay group and period
- A second active payroll for one worker (first release only)
- An approved run without a lock time, and a second live approval of the same stage
- A worker marked Ready with negative net pay, and a Blocked issue that is "confirmed"
- An adjustment or override without a reason and a name
- A second payslip for a worker in a run, and a second live payment to the same account in a run
- A filing sent without a declaration, and a rule approved by the person who wrote it
- A journal line with both a debit and a credit, or with neither

### What your code must check

- The approver did not create the run and is in none of its `payroll_run_changes`
- The approval is for the current `version`; add 1 in the same transaction as every change
- No change once `locked_at` is set. Lock the run row (`select … for update`) in every write, then check
- Every worker not held is Ready, or Check with every issue confirmed
- Dates of the same rule, mapping, package or setting do not overlap
- Shares of one salary between contracts add up to 100
- Payment totals equal the net pay of the workers not held; journals balance
- A worker in a run belongs to the run's employer, and a worker contract belongs to that worker

### `payroll/schema.ts`: add at the end

```ts
export * from "./tables/setup";
export * from "./tables/workers";
export * from "./tables/leave";
export * from "./tables/rules";
export * from "./tables/runs";
export * from "./tables/outputs";
export * from "./tables/accounting";
```

### `payroll/tables/columns.ts`

```ts
/** Column helpers shared by the payroll tables. Do not import anything from shared/schema.ts here. */
import { sql, type SQL } from "drizzle-orm";
import { numeric, timestamp, varchar, type AnyPgColumn } from "drizzle-orm/pg-core";

export const id = () => varchar("id").primaryKey().default(sql`gen_random_uuid()`);
/** An id of the main app (user, worker, contract, pay item…). Another database, so never a foreign key. */
export const mainId = (name: string) => varchar(name, { length: 64 });
export const money = (name: string) => numeric(name, { precision: 14, scale: 2 });
/** Rates, quantities and percentages keep full precision; only a pay line's amount is rounded. */
export const precise = (name: string) => numeric(name, { precision: 18, scale: 6 });
export const at = (name: string) => timestamp(name, { withTimezone: true });
export const stamps = () => ({
  createdAt: at("created_at").defaultNow().notNull(),
  updatedAt: at("updated_at").defaultNow().notNull(),
});

/** CHECK that a text column holds one of these values. The values are constants in code, never user input. */
export const oneOf = (column: AnyPgColumn, values: readonly string[]): SQL =>
  sql`${column} in (${sql.raw(values.map((v) => `'${v}'`).join(", "))})`;
/** CHECK that an end date is empty or not before the start date. */
export const inOrder = (from: AnyPgColumn, to: AnyPgColumn): SQL => sql`${to} is null or ${to} >= ${from}`;
```

### `payroll/tables/setup.ts`

```ts
/** Legal employers, pay groups and calendars. */
import { sql } from "drizzle-orm";
import { boolean, check, date, foreignKey, index, pgTable, text, uniqueIndex, varchar } from "drizzle-orm/pg-core";
import { at, id, inOrder, mainId, oneOf, stamps } from "./columns";

/** A legal employer: an SDP entity, or a business that employs through its own entity. */
export const payrollEmployers = pgTable("payroll_employers", {
  id: id(),
  kind: varchar("kind", { length: 20 }).notNull(),
  /** Main app: contracts.sdpEntityId for SDP (a countries.id), business_entities.id for a business. */
  mainEntityId: mainId("main_entity_id").notNull(),
  /** The business that gives the final approval; empty for SDP. */
  businessId: mainId("business_id"),
  countryId: varchar("country_id", { length: 10 }).notNull(),
  legalName: varchar("legal_name", { length: 200 }).notNull(),
  registrationNumber: varchar("registration_number", { length: 50 }), // ABN, NZBN
  /** The account wages are paid from: encrypted JSON. */
  bankDetailsEnc: text("bank_details_enc"),
  isActive: boolean("is_active").default(true).notNull(),
  ...stamps(),
}, (t) => [
  uniqueIndex("uniq_payroll_employers_main").on(t.kind, t.mainEntityId, t.countryId),
  check("payroll_employers_kind", oneOf(t.kind, ["sdp", "business_entity"])),
  check("payroll_employers_business", sql`${t.kind} = 'sdp' or ${t.businessId} is not null`),
]);

/** An outside employer's authority for SDP to prepare, lodge or pay for it. Needed before its first run. */
export const payrollEmployerAuthorities = pgTable("payroll_employer_authorities", {
  id: id(),
  employerId: varchar("employer_id").notNull(),
  kind: varchar("kind", { length: 30 }).notNull(),
  signedByName: varchar("signed_by_name", { length: 200 }).notNull(),
  documentPath: text("document_path").notNull(),
  validFrom: date("valid_from").notNull(),
  validTo: date("valid_to"),
  recordedBy: mainId("recorded_by").notNull(),
  revokedAt: at("revoked_at"),
  revokedBy: mainId("revoked_by"),
  ...stamps(),
}, (t) => [
  foreignKey({ name: "fk_payroll_employer_authorities_employer", columns: [t.employerId], foreignColumns: [payrollEmployers.id] }),
  index("idx_payroll_employer_authorities_employer").on(t.employerId),
  check("payroll_employer_authorities_kind", oneOf(t.kind, ["prepare_payroll", "lodge_tax", "submit_super"])),
  check("payroll_employer_authorities_dates", inOrder(t.validFrom, t.validTo)),
]);

/** Workers of one employer who are paid on the same cycle, such as "AU Weekly". */
export const payrollPayGroups = pgTable("payroll_pay_groups", {
  id: id(),
  employerId: varchar("employer_id").references(() => payrollEmployers.id).notNull(),
  name: varchar("name", { length: 120 }).notNull(),
  frequency: varchar("frequency", { length: 20 }).notNull(), // PAY_FREQUENCIES in shared/payPeriods.ts
  currency: varchar("currency", { length: 3 }).notNull(),
  prorationMethod: varchar("proration_method", { length: 20 }).default("working_days").notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  ...stamps(),
}, (t) => [
  uniqueIndex("uniq_payroll_pay_groups_name").on(t.employerId, t.name),
  check("payroll_pay_groups_frequency", oneOf(t.frequency, ["weekly", "fortnightly", "semi_monthly", "monthly"])),
  check("payroll_pay_groups_proration", oneOf(t.prorationMethod, ["working_days", "calendar_days", "hours"])),
]);

/** One pay period of a group, with its deadlines. */
export const payrollCalendarPeriods = pgTable("payroll_calendar_periods", {
  id: id(),
  payGroupId: varchar("pay_group_id").references(() => payrollPayGroups.id).notNull(),
  periodStart: date("period_start").notNull(),
  periodEnd: date("period_end").notNull(),
  timesheetCutoff: at("timesheet_cutoff"),
  processingDate: date("processing_date"),
  payDate: date("pay_date").notNull(),
  /** Statutory deadlines worked out from the rules, by filing type. */
  taxDueDate: date("tax_due_date"),
  retirementDueDate: date("retirement_due_date"),
  ...stamps(),
}, (t) => [
  uniqueIndex("uniq_payroll_calendar_periods_start").on(t.payGroupId, t.periodStart),
  index("idx_payroll_calendar_periods_pay_date").on(t.payDate),
  check("payroll_calendar_periods_dates", inOrder(t.periodStart, t.periodEnd)),
]);

/** Who calculates and processes payroll. The most specific row wins: pay group, employer, country. */
export const payrollProcessingMethods = pgTable("payroll_processing_methods", {
  id: id(),
  countryId: varchar("country_id", { length: 10 }).notNull(),
  employerId: varchar("employer_id").references(() => payrollEmployers.id),
  payGroupId: varchar("pay_group_id"),
  calculationSystem: varchar("calculation_system", { length: 20 }).notNull(),
  processor: varchar("processor", { length: 20 }).notNull(),
  externalSystemName: varchar("external_system_name", { length: 120 }),
  externalProviderName: varchar("external_provider_name", { length: 120 }),
  ...stamps(),
}, (t) => [
  foreignKey({ name: "fk_payroll_processing_methods_pay_group", columns: [t.payGroupId], foreignColumns: [payrollPayGroups.id] }),
  uniqueIndex("uniq_payroll_processing_country").on(t.countryId).where(sql`employer_id is null and pay_group_id is null`),
  uniqueIndex("uniq_payroll_processing_employer").on(t.employerId).where(sql`employer_id is not null and pay_group_id is null`),
  uniqueIndex("uniq_payroll_processing_group").on(t.payGroupId).where(sql`pay_group_id is not null`),
  check("payroll_processing_system", oneOf(t.calculationSystem, ["global_pay", "external"])),
  check("payroll_processing_processor", oneOf(t.processor, ["sdp", "external_provider"])),
]);
```

### `payroll/tables/workers.ts`

```ts
/** A worker's payroll details. Columns ending in `Enc` hold values from createFieldCipher (payroll/encryption.ts). */
import { sql } from "drizzle-orm";
import { boolean, check, date, foreignKey, index, integer, jsonb, pgTable, text, uniqueIndex, varchar } from "drizzle-orm/pg-core";
import { at, id, inOrder, mainId, money, oneOf, precise, stamps } from "./columns";
import { payrollEmployers, payrollPayGroups } from "./setup";

/** One worker at one legal employer in one country. */
export const payrollWorkerProfiles = pgTable("payroll_worker_profiles", {
  id: id(),
  workerId: mainId("worker_id").notNull(), // workers.id in the main app
  employerId: varchar("employer_id").references(() => payrollEmployers.id).notNull(),
  countryId: varchar("country_id", { length: 10 }).notNull(),
  state: varchar("state", { length: 16 }), // state of work; decides payroll tax and holidays
  payGroupId: varchar("pay_group_id").references(() => payrollPayGroups.id),
  payrollNumber: varchar("payroll_number", { length: 40 }).notNull(),
  status: varchar("status", { length: 20 }).default("incomplete").notNull(),
  legalName: varchar("legal_name", { length: 200 }).notNull(),
  /** Encrypted JSON: birth date and home address, needed for tax reporting. */
  personalDetailsEnc: text("personal_details_enc"),
  startDate: date("start_date").notNull(),
  /** Earlier start when service continues from another contract or employer. */
  continuousServiceFrom: date("continuous_service_from"),
  endDate: date("end_date"),
  terminationReason: varchar("termination_reason", { length: 60 }),
  standardHoursPerWeek: precise("standard_hours_per_week"),
  /** ISO weekdays, Monday = 1. */
  workingDays: jsonb("working_days").$type<number[]>(),
  fte: precise("fte"),
  ...stamps(),
}, (t) => [
  uniqueIndex("uniq_payroll_worker_profiles_employer").on(t.workerId, t.countryId, t.employerId),
  uniqueIndex("uniq_payroll_worker_profiles_number").on(t.employerId, t.payrollNumber),
  // First release: one active payroll per worker (specification 1.3). Remove this index to allow more.
  uniqueIndex("uniq_payroll_worker_profiles_one_active").on(t.workerId).where(sql`status <> 'ended'`),
  index("idx_payroll_worker_profiles_group").on(t.payGroupId),
  check("payroll_worker_profiles_status", oneOf(t.status, ["incomplete", "active", "ended"])),
  check("payroll_worker_profiles_dates", inOrder(t.startDate, t.endDate)),
]);

/** The contract terms payroll works with: a copy from the main app, replaced when the contract changes. */
export const payrollWorkerContracts = pgTable("payroll_worker_contracts", {
  id: id(),
  profileId: varchar("profile_id").notNull(),
  contractId: mainId("contract_id").notNull(),
  businessId: mainId("business_id").notNull(), // decides which SDP agents may see the worker
  clientName: varchar("client_name", { length: 200 }),
  payDetailsFrom: varchar("pay_details_from", { length: 30 }).notNull(),
  payInputSource: varchar("pay_input_source", { length: 30 }).notNull(),
  payrollTreatment: varchar("payroll_treatment", { length: 30 }).notNull(),
  rateType: varchar("rate_type", { length: 10 }).notNull(),
  rate: precise("rate").notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  startDate: date("start_date").notNull(),
  endDate: date("end_date"),
  /** Everything else the calculation reads (super basis, casual loading, award), exactly as received. */
  terms: jsonb("terms").$type<Record<string, unknown>>().notNull(),
  /** Updated time of the contract this copy was made from; an older copy never replaces a newer one. */
  sourceUpdatedAt: at("source_updated_at").notNull(),
  ...stamps(),
}, (t) => [
  foreignKey({ name: "fk_payroll_worker_contracts_profile", columns: [t.profileId], foreignColumns: [payrollWorkerProfiles.id] }),
  uniqueIndex("uniq_payroll_worker_contracts_contract").on(t.contractId),
  index("idx_payroll_worker_contracts_profile").on(t.profileId),
  index("idx_payroll_worker_contracts_business").on(t.businessId),
  check("payroll_worker_contracts_details", oneOf(t.payDetailsFrom, ["contract", "worker_remuneration"])),
  check("payroll_worker_contracts_source", oneOf(t.payInputSource, ["approved_timesheet", "regular_salary", "approved_invoice", "roster"])),
  check("payroll_worker_contracts_treatment", oneOf(t.payrollTreatment, ["employee", "contractor_of_record", "contractor"])),
  check("payroll_worker_contracts_rate_type", oneOf(t.rateType, ["annual", "hourly", "daily"])),
  check("payroll_worker_contracts_dates", inOrder(t.startDate, t.endDate)),
]);

/** Tax declarations. A change adds a row; old rows stay because old pay was calculated from them. */
export const payrollWorkerTaxDetails = pgTable("payroll_worker_tax_details", {
  id: id(),
  profileId: varchar("profile_id").notNull(),
  effectiveFrom: date("effective_from").notNull(),
  taxNumberEnc: text("tax_number_enc"), // TFN (AU), IRD number (NZ)
  taxNumberStatus: varchar("tax_number_status", { length: 30 }).notNull(),
  residency: varchar("residency", { length: 30 }).notNull(),
  taxFreeThresholdClaimed: boolean("tax_free_threshold_claimed"), // AU
  hasStudyLoan: boolean("has_study_loan").default(false).notNull(),
  taxCode: varchar("tax_code", { length: 20 }), // NZ
  /** Other answers of that country's declaration, such as offsets or a variation. No identity numbers. */
  answers: jsonb("answers").$type<Record<string, unknown>>().default({}).notNull(),
  declaredAt: at("declared_at").notNull(),
  declaredBy: mainId("declared_by").notNull(),
  createdAt: at("created_at").defaultNow().notNull(),
}, (t) => [
  foreignKey({ name: "fk_payroll_worker_tax_details_profile", columns: [t.profileId], foreignColumns: [payrollWorkerProfiles.id] }),
  index("idx_payroll_worker_tax_details_profile").on(t.profileId, t.effectiveFrom),
  check("payroll_worker_tax_details_status", oneOf(t.taxNumberStatus, ["provided", "applied_for", "exempt", "not_provided"])),
  check("payroll_worker_tax_details_number", sql`(${t.taxNumberStatus} = 'provided') = (${t.taxNumberEnc} is not null)`),
]);

/** Where the net pay goes. A change adds a new account and retires the old one. */
export const payrollWorkerBankAccounts = pgTable("payroll_worker_bank_accounts", {
  id: id(),
  profileId: varchar("profile_id").notNull(),
  accountNameEnc: text("account_name_enc").notNull(),
  routingCodeEnc: text("routing_code_enc"), // BSB
  accountNumberEnc: text("account_number_enc").notNull(),
  /** Last three digits, so a list never has to decrypt. */
  accountHint: varchar("account_hint", { length: 3 }).notNull(),
  priority: integer("priority").default(1).notNull(),
  splitType: varchar("split_type", { length: 20 }).default("remainder").notNull(),
  splitValue: precise("split_value"),
  status: varchar("status", { length: 20 }).default("unverified").notNull(),
  verifiedAt: at("verified_at"),
  verifiedBy: mainId("verified_by"),
  createdBy: mainId("created_by").notNull(),
  ...stamps(),
}, (t) => [
  foreignKey({ name: "fk_payroll_worker_bank_accounts_profile", columns: [t.profileId], foreignColumns: [payrollWorkerProfiles.id] }),
  index("idx_payroll_worker_bank_accounts_profile").on(t.profileId),
  uniqueIndex("uniq_payroll_worker_bank_accounts_remainder").on(t.profileId).where(sql`split_type = 'remainder' and status = 'verified'`),
  check("payroll_worker_bank_accounts_split", oneOf(t.splitType, ["remainder", "fixed", "percentage"])),
  check("payroll_worker_bank_accounts_value", sql`(${t.splitType} = 'remainder') = (${t.splitValue} is null) and (${t.splitValue} is null or ${t.splitValue} > 0) and (${t.splitType} <> 'percentage' or ${t.splitValue} <= 100)`),
  check("payroll_worker_bank_accounts_status", oneOf(t.status, ["unverified", "verified", "retired"])),
  check("payroll_worker_bank_accounts_verified", sql`${t.status} <> 'verified' or (${t.verifiedAt} is not null and ${t.verifiedBy} is not null)`),
]);

/** Super, KiwiSaver and other retirement schemes. */
export const payrollWorkerRetirementAccounts = pgTable("payroll_worker_retirement_accounts", {
  id: id(),
  profileId: varchar("profile_id").notNull(),
  scheme: varchar("scheme", { length: 30 }).notNull(), // superannuation, kiwisaver
  fundName: varchar("fund_name", { length: 200 }).notNull(),
  fundIdentifier: varchar("fund_identifier", { length: 60 }), // USI
  fundRegistrationNumber: varchar("fund_registration_number", { length: 50 }), // fund ABN
  memberNumberEnc: text("member_number_enc"),
  /** Self-managed fund: encrypted JSON with its bank account and electronic address. */
  selfManagedDetailsEnc: text("self_managed_details_enc"),
  /** How the fund was picked. */
  choice: varchar("choice", { length: 30 }).notNull(),
  employeeRate: precise("employee_rate"), // KiwiSaver election, percent
  effectiveFrom: date("effective_from").notNull(),
  effectiveTo: date("effective_to"),
  createdBy: mainId("created_by").notNull(),
  ...stamps(),
}, (t) => [
  foreignKey({ name: "fk_payroll_worker_retirement_accounts_profile", columns: [t.profileId], foreignColumns: [payrollWorkerProfiles.id] }),
  index("idx_payroll_worker_retirement_profile").on(t.profileId, t.effectiveFrom),
  check("payroll_worker_retirement_choice", oneOf(t.choice, ["worker_choice", "stapled", "employer_default"])),
  check("payroll_worker_retirement_dates", inOrder(t.effectiveFrom, t.effectiveTo)),
]);

/** What was agreed from a date on. A salary review adds a package; it does not change the old one. */
export const payrollRemunerationPackages = pgTable("payroll_remuneration_packages", {
  id: id(),
  profileId: varchar("profile_id").notNull(),
  basis: varchar("basis", { length: 30 }).notNull(),
  agreedAmount: money("agreed_amount").notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  effectiveFrom: date("effective_from").notNull(),
  effectiveTo: date("effective_to"),
  status: varchar("status", { length: 20 }).default("draft").notNull(),
  reason: text("reason"),
  createdBy: mainId("created_by").notNull(),
  approvedBy: mainId("approved_by"),
  approvedAt: at("approved_at"),
  ...stamps(),
}, (t) => [
  foreignKey({ name: "fk_payroll_remuneration_packages_profile", columns: [t.profileId], foreignColumns: [payrollWorkerProfiles.id] }),
  index("idx_payroll_remuneration_packages_profile").on(t.profileId, t.effectiveFrom),
  check("payroll_remuneration_packages_basis", oneOf(t.basis, ["base_salary", "total_package", "cost_to_company", "hourly", "daily", "fixed_periodic"])),
  check("payroll_remuneration_packages_status", oneOf(t.status, ["draft", "approved", "superseded"])),
  check("payroll_remuneration_packages_approved", sql`${t.status} = 'draft' or (${t.approvedBy} is not null and ${t.approvedAt} is not null)`),
  check("payroll_remuneration_packages_amount", sql`${t.agreedAmount} >= 0`),
  check("payroll_remuneration_packages_dates", inOrder(t.effectiveFrom, t.effectiveTo)),
]);

/** The parts of a package: base salary, super, allowances, deductions. */
export const payrollRemunerationComponents = pgTable("payroll_remuneration_components", {
  id: id(),
  packageId: varchar("package_id").notNull(),
  payItemId: mainId("pay_item_id").notNull(),
  /** Every pay line links back to a contract; several rows share one salary between contracts. */
  workerContractId: varchar("worker_contract_id").notNull(),
  allocationPercent: precise("allocation_percent").default("100").notNull(),
  amount: precise("amount"),
  percentage: precise("percentage"),
  frequency: varchar("frequency", { length: 20 }).notNull(),
  /** False = an employer cost on top of the agreed package. */
  insidePackage: boolean("inside_package").default(true).notNull(),
  ...stamps(),
}, (t) => [
  foreignKey({ name: "fk_payroll_remuneration_components_package", columns: [t.packageId], foreignColumns: [payrollRemunerationPackages.id] }).onDelete("cascade"),
  foreignKey({ name: "fk_payroll_remuneration_components_worker_contract", columns: [t.workerContractId], foreignColumns: [payrollWorkerContracts.id] }),
  index("idx_payroll_remuneration_components_package").on(t.packageId),
  check("payroll_remuneration_components_value", sql`num_nonnulls(${t.amount}, ${t.percentage}) = 1`),
  check("payroll_remuneration_components_allocation", sql`${t.allocationPercent} > 0 and ${t.allocationPercent} <= 100`),
  check("payroll_remuneration_components_frequency", oneOf(t.frequency, ["annual", "monthly", "per_pay", "one_off"])),
]);

/** Pay and leave history from before Global Pay payroll. */
export const payrollOpeningBalances = pgTable("payroll_opening_balances", {
  id: id(),
  profileId: varchar("profile_id").notNull(),
  asAt: date("as_at").notNull(),
  yearStart: date("year_start").notNull(), // first day of the tax year the amount belongs to
  kind: varchar("kind", { length: 20 }).notNull(),
  /** Which one: a calculation base or leave type code; empty for gross and tax. */
  code: varchar("code", { length: 40 }).default("").notNull(),
  amount: precise("amount").notNull(),
  unit: varchar("unit", { length: 10 }).default("money").notNull(),
  createdBy: mainId("created_by").notNull(),
  ...stamps(),
}, (t) => [
  foreignKey({ name: "fk_payroll_opening_balances_profile", columns: [t.profileId], foreignColumns: [payrollWorkerProfiles.id] }),
  uniqueIndex("uniq_payroll_opening_balances").on(t.profileId, t.yearStart, t.kind, t.code),
  check("payroll_opening_balances_kind", oneOf(t.kind, ["gross", "tax", "retirement", "base", "leave"])),
  check("payroll_opening_balances_unit", oneOf(t.unit, ["money", "hours", "days"])),
  check("payroll_opening_balances_leave", sql`(${t.kind} = 'leave') = (${t.unit} <> 'money')`),
]);
```

### `payroll/tables/leave.ts`

```ts
/** Leave types, entitlements and balances. */
import { sql } from "drizzle-orm";
import { boolean, check, date, foreignKey, index, pgTable, text, uniqueIndex, varchar } from "drizzle-orm/pg-core";
import { at, id, inOrder, mainId, oneOf, precise, stamps } from "./columns";
import { payrollEmployers } from "./setup";
import { payrollWorkerProfiles } from "./workers";

export const payrollLeaveTypes = pgTable("payroll_leave_types", {
  id: id(),
  countryId: varchar("country_id", { length: 10 }).notNull(),
  code: varchar("code", { length: 40 }).notNull(),
  name: varchar("name", { length: 120 }).notNull(),
  /** Value of leave_type in the main app (annual, sick, personal…) that means this type. */
  mainLeaveType: varchar("main_leave_type", { length: 20 }),
  isPaid: boolean("is_paid").notNull(),
  unit: varchar("unit", { length: 10 }).default("hours").notNull(),
  paidOutOnTermination: boolean("paid_out_on_termination").default(false).notNull(),
  payItemId: mainId("pay_item_id"),
  isActive: boolean("is_active").default(true).notNull(),
  ...stamps(),
}, (t) => [
  uniqueIndex("uniq_payroll_leave_types_code").on(t.countryId, t.code),
  check("payroll_leave_types_unit", oneOf(t.unit, ["hours", "days"])),
]);

/** Entitlement and accrual. No ids = country default; employer overrides country; worker overrides employer. */
export const payrollLeaveSettings = pgTable("payroll_leave_settings", {
  id: id(),
  leaveTypeId: varchar("leave_type_id").references(() => payrollLeaveTypes.id).notNull(),
  employerId: varchar("employer_id").references(() => payrollEmployers.id),
  profileId: varchar("profile_id").references(() => payrollWorkerProfiles.id),
  accrualMethod: varchar("accrual_method", { length: 30 }).notNull(),
  entitlementPerYear: precise("entitlement_per_year"),
  maximumBalance: precise("maximum_balance"),
  effectiveFrom: date("effective_from").notNull(),
  effectiveTo: date("effective_to"),
  createdBy: mainId("created_by").notNull(),
  ...stamps(),
}, (t) => [
  index("idx_payroll_leave_settings_type").on(t.leaveTypeId, t.effectiveFrom),
  check("payroll_leave_settings_scope", sql`num_nonnulls(${t.employerId}, ${t.profileId}) <= 1`),
  check("payroll_leave_settings_method", oneOf(t.accrualMethod, ["per_hour_worked", "per_pay_period", "yearly_grant", "none"])),
  check("payroll_leave_settings_dates", inOrder(t.effectiveFrom, t.effectiveTo)),
]);

/** Every change of a balance. The balance is the sum; rows are never edited or deleted. */
export const payrollLeaveTransactions = pgTable("payroll_leave_transactions", {
  id: id(),
  profileId: varchar("profile_id").notNull(),
  leaveTypeId: varchar("leave_type_id").notNull(),
  kind: varchar("kind", { length: 20 }).notNull(),
  quantity: precise("quantity").notNull(), // negative = leave taken or paid out
  effectiveDate: date("effective_date").notNull(),
  /** What caused it, such as "run_worker:<id>" or "leave_request:<id>". */
  sourceRef: varchar("source_ref", { length: 120 }).notNull(),
  note: text("note"),
  createdBy: mainId("created_by"), // empty = the system
  createdAt: at("created_at").defaultNow().notNull(),
}, (t) => [
  foreignKey({ name: "fk_payroll_leave_transactions_profile", columns: [t.profileId], foreignColumns: [payrollWorkerProfiles.id] }),
  foreignKey({ name: "fk_payroll_leave_transactions_leave_type", columns: [t.leaveTypeId], foreignColumns: [payrollLeaveTypes.id] }),
  uniqueIndex("uniq_payroll_leave_transactions_source").on(t.profileId, t.leaveTypeId, t.kind, t.sourceRef),
  index("idx_payroll_leave_transactions_profile").on(t.profileId, t.leaveTypeId, t.effectiveDate),
  check("payroll_leave_transactions_kind", oneOf(t.kind, ["opening", "accrual", "taken", "paid_out", "adjustment", "reversal"])),
  check("payroll_leave_transactions_note", sql`${t.kind} <> 'adjustment' or ${t.note} is not null`),
]);
```

### `payroll/tables/rules.ts`

```ts
/** Country payroll rules, calculation bases and how each pay item counts. */
import { sql } from "drizzle-orm";
import { boolean, check, date, foreignKey, index, integer, jsonb, pgTable, text, uniqueIndex, varchar } from "drizzle-orm/pg-core";
import { at, id, inOrder, mainId, oneOf, precise, stamps } from "./columns";

/** Payroll's copy of a pay item of the main app, plus the settings only payroll needs. */
export const payrollItemSettings = pgTable("payroll_item_settings", {
  payItemId: mainId("pay_item_id").primaryKey(), // pay_items.id in the main app
  code: varchar("code", { length: 20 }).notNull(),
  name: varchar("name", { length: 200 }).notNull(),
  category: varchar("category", { length: 40 }).notNull(), // PAY_ITEM_CATEGORY_LABELS in shared/payItems.ts
  calculationMethod: varchar("calculation_method", { length: 30 }).notNull(),
  cashImpact: varchar("cash_impact", { length: 20 }).notNull(),
  contributionType: varchar("contribution_type", { length: 20 }).notNull(),
  paymentRecipient: varchar("payment_recipient", { length: 30 }).notNull(),
  // Payroll only:
  payslipSection: varchar("payslip_section", { length: 40 }),
  payslipLabel: varchar("payslip_label", { length: 120 }),
  showOnPayslip: boolean("show_on_payslip").default(true).notNull(),
  /** Reporting code of the authority, such as the Single Touch Payroll income type. */
  reportingCode: varchar("reporting_code", { length: 40 }),
  /** Statutory item: only the engine writes it. */
  isProtected: boolean("is_protected").default(false).notNull(),
  linkedPayItemId: mainId("linked_pay_item_id"),
  sourceUpdatedAt: at("source_updated_at").notNull(),
  ...stamps(),
}, (t) => [
  foreignKey({ name: "fk_payroll_item_settings_linked", columns: [t.linkedPayItemId], foreignColumns: [t.payItemId] }),
  index("idx_payroll_item_settings_code").on(t.code),
  check("payroll_item_settings_cash", oneOf(t.cashImpact, ["increases_pay", "reduces_pay", "no_impact"])),
]);

/** Which pay item an incoming line becomes: an award pay code, an expense category. */
export const payrollInputMappings = pgTable("payroll_input_mappings", {
  id: id(),
  countryId: varchar("country_id", { length: 10 }).notNull(),
  sourceType: varchar("source_type", { length: 30 }).notNull(),
  sourceCode: varchar("source_code", { length: 60 }).notNull(),
  payItemId: varchar("pay_item_id", { length: 64 }).notNull(),
  ...stamps(),
}, (t) => [
  foreignKey({ name: "fk_payroll_input_mappings_pay_item", columns: [t.payItemId], foreignColumns: [payrollItemSettings.payItemId] }),
  uniqueIndex("uniq_payroll_input_mappings").on(t.countryId, t.sourceType, t.sourceCode),
  check("payroll_input_mappings_type", oneOf(t.sourceType, ["award_line", "timesheet", "expense"])),
]);

/** An amount something is calculated on, such as "PAYG taxable earnings". */
export const payrollCalculationBases = pgTable("payroll_calculation_bases", {
  id: id(),
  code: varchar("code", { length: 20 }).notNull(), // AU01
  countryId: varchar("country_id", { length: 10 }).notNull(),
  state: varchar("state", { length: 16 }).default("ALL").notNull(),
  name: varchar("name", { length: 160 }).notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  ...stamps(),
}, (t) => [uniqueIndex("uniq_payroll_calculation_bases_code").on(t.code)]);

/** Does this pay item count towards this base? No row = an exception, never "no". */
export const payrollItemBaseMappings = pgTable("payroll_item_base_mappings", {
  id: id(),
  payItemId: varchar("pay_item_id", { length: 64 }).notNull(),
  baseId: varchar("base_id").notNull(),
  treatment: varchar("treatment", { length: 20 }).notNull(),
  percentage: precise("percentage"),
  /** Name of a condition written and tested in code, never a formula typed by a user. */
  conditionKey: varchar("condition_key", { length: 60 }),
  effectiveFrom: date("effective_from").notNull(),
  effectiveTo: date("effective_to"),
  approvedBy: mainId("approved_by"), // empty = not validated: native payroll may not use it
  approvedAt: at("approved_at"),
  createdBy: mainId("created_by").notNull(),
  ...stamps(),
}, (t) => [
  foreignKey({ name: "fk_payroll_item_base_mappings_pay_item", columns: [t.payItemId], foreignColumns: [payrollItemSettings.payItemId] }),
  foreignKey({ name: "fk_payroll_item_base_mappings_base", columns: [t.baseId], foreignColumns: [payrollCalculationBases.id] }),
  uniqueIndex("uniq_payroll_item_base_mappings").on(t.payItemId, t.baseId, t.effectiveFrom),
  index("idx_payroll_item_base_mappings_base").on(t.baseId),
  check("payroll_item_base_mappings_treatment", oneOf(t.treatment, ["include", "exclude", "reduce", "partial", "conditional"])),
  check("payroll_item_base_mappings_partial", sql`(${t.treatment} = 'partial') = (${t.percentage} is not null) and (${t.percentage} is null or (${t.percentage} > 0 and ${t.percentage} < 100))`),
  check("payroll_item_base_mappings_condition", sql`(${t.treatment} = 'conditional') = (${t.conditionKey} is not null)`),
  check("payroll_item_base_mappings_dates", inOrder(t.effectiveFrom, t.effectiveTo)),
]);

/** Rates, thresholds, tax tables and deadlines. An approved row never changes: a correction is a new version. */
export const payrollRules = pgTable("payroll_rules", {
  id: id(),
  countryId: varchar("country_id", { length: 10 }).notNull(),
  state: varchar("state", { length: 16 }).default("ALL").notNull(),
  category: varchar("category", { length: 30 }).notNull(),
  code: varchar("code", { length: 60 }).notNull(),
  version: integer("version").default(1).notNull(),
  effectiveFrom: date("effective_from").notNull(),
  effectiveTo: date("effective_to"),
  /** Shape depends on `code`; a Zod schema per code checks it on save. */
  value: jsonb("value").notNull(),
  sourceUrl: text("source_url").notNull(), // the official page or file
  status: varchar("status", { length: 20 }).default("draft").notNull(),
  createdBy: mainId("created_by").notNull(),
  approvedBy: mainId("approved_by"),
  approvedAt: at("approved_at"),
  ...stamps(),
}, (t) => [
  uniqueIndex("uniq_payroll_rules_version").on(t.countryId, t.state, t.code, t.effectiveFrom, t.version),
  uniqueIndex("uniq_payroll_rules_approved").on(t.countryId, t.state, t.code, t.effectiveFrom).where(sql`status = 'approved'`),
  check("payroll_rules_category", oneOf(t.category, ["income_tax", "retirement", "social_security", "employer_tax", "workers_compensation", "minimum_pay", "public_holiday", "leave", "termination", "financial_period", "reporting"])),
  check("payroll_rules_status", oneOf(t.status, ["draft", "approved", "replaced"])),
  check("payroll_rules_approved", sql`${t.status} = 'draft' or (${t.approvedBy} is not null and ${t.approvedAt} is not null and ${t.approvedBy} <> ${t.createdBy})`),
  check("payroll_rules_dates", inOrder(t.effectiveFrom, t.effectiveTo)),
]);
```

### `payroll/tables/runs.ts`

```ts
/** Pay runs: inputs, calculated lines, checks and approvals. */
import { sql } from "drizzle-orm";
import { check, date, foreignKey, index, integer, jsonb, pgTable, text, uniqueIndex, varchar, type AnyPgColumn } from "drizzle-orm/pg-core";
import { at, id, inOrder, mainId, money, oneOf, precise, stamps } from "./columns";
import { payrollCalculationBases, payrollItemSettings } from "./rules";
import { payrollCalendarPeriods, payrollEmployers, payrollPayGroups } from "./setup";
import { payrollWorkerContracts, payrollWorkerProfiles } from "./workers";

export const payrollRuns = pgTable("payroll_runs", {
  id: id(),
  employerId: varchar("employer_id").references(() => payrollEmployers.id).notNull(),
  payGroupId: varchar("pay_group_id").references(() => payrollPayGroups.id),
  calendarPeriodId: varchar("calendar_period_id").references(() => payrollCalendarPeriods.id),
  type: varchar("type", { length: 20 }).notNull(),
  scope: varchar("scope", { length: 20 }).notNull(),
  periodStart: date("period_start").notNull(),
  periodEnd: date("period_end").notNull(),
  payDate: date("pay_date").notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  status: varchar("status", { length: 30 }).default("draft").notNull(),
  /** Goes up with every change. An approval counts only for the version it was given for. */
  version: integer("version").default(1).notNull(),
  previousRunId: varchar("previous_run_id").references((): AnyPgColumn => payrollRuns.id),
  // Totals of the workers that are not held; the engine writes them, nobody types them.
  grossPay: money("gross_pay").default("0").notNull(),
  tax: money("tax").default("0").notNull(),
  retirement: money("retirement").default("0").notNull(),
  netPay: money("net_pay").default("0").notNull(),
  employerCost: money("employer_cost").default("0").notNull(),
  calculatedAt: at("calculated_at"),
  lockedAt: at("locked_at"),
  createdBy: mainId("created_by"), // empty = the system
  ...stamps(),
}, (t) => [
  uniqueIndex("uniq_payroll_runs_regular").on(t.calendarPeriodId).where(sql`type = 'regular' and scope = 'pay_group'`),
  index("idx_payroll_runs_status").on(t.status, t.payDate),
  index("idx_payroll_runs_employer").on(t.employerId, t.payDate),
  check("payroll_runs_type", oneOf(t.type, ["regular", "off_cycle", "bonus", "termination", "adjustment"])),
  check("payroll_runs_scope", oneOf(t.scope, ["pay_group", "selected_workers", "single_worker"])),
  check("payroll_runs_group", sql`${t.scope} <> 'pay_group' or ${t.payGroupId} is not null`),
  check("payroll_runs_regular", sql`${t.type} <> 'regular' or ${t.calendarPeriodId} is not null`),
  check("payroll_runs_status", oneOf(t.status, ["draft", "in_review", "awaiting_employer", "approved", "sent", "closed"])),
  check("payroll_runs_locked", sql`(${t.status} in ('approved', 'sent', 'closed')) = (${t.lockedAt} is not null)`),
  check("payroll_runs_dates", inOrder(t.periodStart, t.periodEnd)),
]);

export const payrollRunWorkers = pgTable("payroll_run_workers", {
  id: id(),
  runId: varchar("run_id").references(() => payrollRuns.id, { onDelete: "cascade" }).notNull(),
  profileId: varchar("profile_id").references(() => payrollWorkerProfiles.id).notNull(),
  readiness: varchar("readiness", { length: 10 }).default("blocked").notNull(),
  /** Held: left out of this run and paid in a later one. Its inputs are released. */
  heldAt: at("held_at"),
  heldBy: mainId("held_by"),
  heldReason: text("held_reason"),
  /** Latest day this worker may lawfully be paid; shown while held. */
  payDeadline: date("pay_deadline"),
  grossPay: money("gross_pay").default("0").notNull(),
  taxableEarnings: money("taxable_earnings").default("0").notNull(),
  tax: money("tax").default("0").notNull(),
  retirement: money("retirement").default("0").notNull(),
  netPay: money("net_pay").default("0").notNull(),
  employerCost: money("employer_cost").default("0").notNull(),
  ...stamps(),
}, (t) => [
  uniqueIndex("uniq_payroll_run_workers").on(t.runId, t.profileId),
  index("idx_payroll_run_workers_profile").on(t.profileId),
  check("payroll_run_workers_readiness", oneOf(t.readiness, ["ready", "check", "blocked"])),
  check("payroll_run_workers_held", sql`(${t.heldAt} is null) = (${t.heldReason} is null)`),
  // A negative result may be stored so it can be shown, but never as ready.
  check("payroll_run_workers_net", sql`${t.netPay} >= 0 or ${t.readiness} = 'blocked'`),
]);

/**
 * What a run pays for, copied as it was. An input can be active only once, in open and finished
 * runs alike, so it cannot be paid twice. Releasing it (worker held, draft changed) frees it.
 */
export const payrollRunInputs = pgTable("payroll_run_inputs", {
  id: id(),
  runWorkerId: varchar("run_worker_id").references(() => payrollRunWorkers.id, { onDelete: "cascade" }).notNull(),
  workerContractId: varchar("worker_contract_id").notNull(),
  sourceType: varchar("source_type", { length: 30 }).notNull(),
  /** Id in the main app; a salary uses "<component id>:<period start>". */
  sourceId: varchar("source_id", { length: 120 }).notNull(),
  sourceUpdatedAt: at("source_updated_at").notNull(),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  releasedAt: at("released_at"),
  createdAt: at("created_at").defaultNow().notNull(),
}, (t) => [
  foreignKey({ name: "fk_payroll_run_inputs_worker_contract", columns: [t.workerContractId], foreignColumns: [payrollWorkerContracts.id] }),
  uniqueIndex("uniq_payroll_run_inputs_active").on(t.sourceType, t.sourceId).where(sql`released_at is null`),
  index("idx_payroll_run_inputs_worker").on(t.runWorkerId),
  check("payroll_run_inputs_type", oneOf(t.sourceType, ["timesheet", "award_result", "salary", "component", "leave", "expense", "adjustment"])),
]);

export const payrollRunLines = pgTable("payroll_run_lines", {
  id: id(),
  runWorkerId: varchar("run_worker_id").references(() => payrollRunWorkers.id, { onDelete: "cascade" }).notNull(),
  /** Empty only for amounts worked out for the worker as a whole, such as tax. */
  workerContractId: varchar("worker_contract_id"),
  inputId: varchar("input_id").references(() => payrollRunInputs.id),
  kind: varchar("kind", { length: 20 }).default("calculated").notNull(),
  // The pay item as it was when the line was made.
  payItemId: varchar("pay_item_id", { length: 64 }).notNull(),
  code: varchar("code", { length: 20 }).notNull(),
  name: varchar("name", { length: 200 }).notNull(),
  category: varchar("category", { length: 40 }).notNull(),
  cashImpact: varchar("cash_impact", { length: 20 }).notNull(),
  quantity: precise("quantity"),
  rate: precise("rate"),
  multiplier: precise("multiplier"),
  amount: money("amount").notNull(),
  reason: text("reason"),
  createdBy: mainId("created_by"), // empty = the engine
  sortOrder: integer("sort_order").default(0).notNull(),
  createdAt: at("created_at").defaultNow().notNull(),
}, (t) => [
  foreignKey({ name: "fk_payroll_run_lines_worker_contract", columns: [t.workerContractId], foreignColumns: [payrollWorkerContracts.id] }),
  foreignKey({ name: "fk_payroll_run_lines_pay_item", columns: [t.payItemId], foreignColumns: [payrollItemSettings.payItemId] }),
  index("idx_payroll_run_lines_worker").on(t.runWorkerId, t.sortOrder),
  index("idx_payroll_run_lines_contract").on(t.workerContractId),
  check("payroll_run_lines_kind", oneOf(t.kind, ["calculated", "adjustment", "override"])),
  check("payroll_run_lines_cash", oneOf(t.cashImpact, ["increases_pay", "reduces_pay", "no_impact"])),
  check("payroll_run_lines_manual", sql`${t.kind} = 'calculated' or (${t.reason} is not null and ${t.createdBy} is not null)`),
]);

/** Why a line is what it is: base, formula and the rule versions used. */
export const payrollRunLineExplanations = pgTable("payroll_run_line_explanations", {
  lineId: varchar("line_id").primaryKey().references(() => payrollRunLines.id, { onDelete: "cascade" }),
  baseId: varchar("base_id"),
  baseAmount: precise("base_amount"),
  formula: text("formula").notNull(),
  ruleIds: jsonb("rule_ids").$type<string[]>().default([]).notNull(),
  steps: jsonb("steps").$type<Array<{ label: string; value: string }>>().default([]).notNull(),
}, (t) => [
  foreignKey({ name: "fk_payroll_run_line_explanations_base", columns: [t.baseId], foreignColumns: [payrollCalculationBases.id] }),
]);

/** Each calculation base of a worker in a run. The year to date is summed from these. */
export const payrollRunBaseTotals = pgTable("payroll_run_base_totals", {
  id: id(),
  runWorkerId: varchar("run_worker_id").references(() => payrollRunWorkers.id, { onDelete: "cascade" }).notNull(),
  baseId: varchar("base_id").references(() => payrollCalculationBases.id).notNull(),
  amount: precise("amount").notNull(),
}, (t) => [uniqueIndex("uniq_payroll_run_base_totals").on(t.runWorkerId, t.baseId)]);

/** Something a person must look at. Blocked issues cannot be waved through. */
export const payrollRunIssues = pgTable("payroll_run_issues", {
  id: id(),
  runWorkerId: varchar("run_worker_id").references(() => payrollRunWorkers.id, { onDelete: "cascade" }).notNull(),
  severity: varchar("severity", { length: 10 }).notNull(),
  code: varchar("code", { length: 60 }).notNull(),
  message: text("message").notNull(),
  status: varchar("status", { length: 20 }).default("open").notNull(),
  confirmedBy: mainId("confirmed_by"),
  confirmedAt: at("confirmed_at"),
  note: text("note"),
  ...stamps(),
}, (t) => [
  uniqueIndex("uniq_payroll_run_issues").on(t.runWorkerId, t.code),
  check("payroll_run_issues_severity", oneOf(t.severity, ["check", "blocked"])),
  check("payroll_run_issues_status", oneOf(t.status, ["open", "confirmed", "resolved"])),
  check("payroll_run_issues_confirmed", sql`${t.status} <> 'confirmed' or (${t.severity} = 'check' and ${t.confirmedBy} is not null)`),
]);

export const payrollRunApprovals = pgTable("payroll_run_approvals", {
  id: id(),
  runId: varchar("run_id").references(() => payrollRuns.id, { onDelete: "cascade" }).notNull(),
  runVersion: integer("run_version").notNull(),
  stage: varchar("stage", { length: 20 }).notNull(),
  decision: varchar("decision", { length: 20 }).notNull(),
  comment: text("comment"),
  decidedBy: mainId("decided_by").notNull(),
  decidedAt: at("decided_at").defaultNow().notNull(),
  /** Set when the run changes or is reopened. */
  revokedAt: at("revoked_at"),
}, (t) => [
  uniqueIndex("uniq_payroll_run_approvals_active").on(t.runId, t.stage).where(sql`decision = 'approved' and revoked_at is null`),
  check("payroll_run_approvals_stage", oneOf(t.stage, ["sdp", "employer"])),
  check("payroll_run_approvals_decision", oneOf(t.decision, ["approved", "returned"])),
  check("payroll_run_approvals_comment", sql`${t.decision} <> 'returned' or ${t.comment} is not null`),
]);

/** Who changed what in a run, with old and new values. Never tax numbers or bank details. */
export const payrollRunChanges = pgTable("payroll_run_changes", {
  id: id(),
  runId: varchar("run_id").references(() => payrollRuns.id, { onDelete: "cascade" }).notNull(),
  runWorkerId: varchar("run_worker_id").references(() => payrollRunWorkers.id, { onDelete: "cascade" }),
  action: varchar("action", { length: 60 }).notNull(),
  oldValue: jsonb("old_value"),
  newValue: jsonb("new_value"),
  reason: text("reason"),
  changedBy: mainId("changed_by"), // empty = the system
  changedAt: at("changed_at").defaultNow().notNull(),
}, (t) => [index("idx_payroll_run_changes_run").on(t.runId, t.changedAt)]);

/** Year-to-date totals: a saved sum of opening balances and locked runs that can always be rebuilt. */
export const payrollYtdTotals = pgTable("payroll_ytd_totals", {
  id: id(),
  profileId: varchar("profile_id").references(() => payrollWorkerProfiles.id).notNull(),
  yearStart: date("year_start").notNull(),
  measure: varchar("measure", { length: 40 }).notNull(), // gross, tax, net, retirement or a base code
  amount: precise("amount").notNull(),
  lastRunId: varchar("last_run_id").references(() => payrollRuns.id),
  updatedAt: at("updated_at").defaultNow().notNull(),
}, (t) => [uniqueIndex("uniq_payroll_ytd_totals").on(t.profileId, t.yearStart, t.measure)]);
```

### `payroll/tables/outputs.ts`

```ts
/** What leaves an approved run: payslips, payments and filings. */
import { sql } from "drizzle-orm";
import { check, date, foreignKey, index, integer, jsonb, pgTable, text, uniqueIndex, varchar } from "drizzle-orm/pg-core";
import { at, id, inOrder, mainId, money, oneOf, stamps } from "./columns";
import { payrollRunWorkers, payrollRuns } from "./runs";
import { payrollWorkerBankAccounts, payrollWorkerProfiles } from "./workers";

/** Payslips made here, and payslips uploaded from an external payroll. */
export const payrollPayslips = pgTable("payroll_payslips", {
  id: id(),
  profileId: varchar("profile_id").references(() => payrollWorkerProfiles.id).notNull(),
  source: varchar("source", { length: 20 }).notNull(),
  runWorkerId: varchar("run_worker_id").references(() => payrollRunWorkers.id),
  /** payslips.id of the main app when it was moved from there. */
  movedFromId: mainId("moved_from_id"),
  periodStart: date("period_start").notNull(),
  periodEnd: date("period_end").notNull(),
  payDate: date("pay_date").notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  grossTaxableWages: money("gross_taxable_wages").notNull(),
  tax: money("tax").notNull(),
  netPay: money("net_pay").notNull(),
  superannuation: money("superannuation").default("0").notNull(),
  providentFund: money("provident_fund").default("0").notNull(),
  kiwiSaver: money("kiwi_saver").default("0").notNull(),
  filePath: text("file_path"),
  notes: text("notes"),
  /** Workers see it from this time on. */
  publishAt: at("publish_at").notNull(),
  createdBy: mainId("created_by"),
  ...stamps(),
}, (t) => [
  uniqueIndex("uniq_payroll_payslips_run_worker").on(t.runWorkerId),
  uniqueIndex("uniq_payroll_payslips_moved").on(t.movedFromId),
  index("idx_payroll_payslips_profile").on(t.profileId, t.payDate),
  check("payroll_payslips_source", sql`(${t.source} = 'native' and ${t.runWorkerId} is not null) or (${t.source} = 'external' and ${t.runWorkerId} is null)`),
  check("payroll_payslips_dates", inOrder(t.periodStart, t.periodEnd)),
]);

/** One bank file. The app creates it; a person releases the money at the bank. */
export const payrollPaymentBatches = pgTable("payroll_payment_batches", {
  id: id(),
  runId: varchar("run_id").references(() => payrollRuns.id).notNull(),
  sequence: integer("sequence").default(1).notNull(), // 2 and up = only the payments that failed before
  status: varchar("status", { length: 20 }).default("ready").notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  totalAmount: money("total_amount").notNull(),
  paymentCount: integer("payment_count").notNull(),
  filePath: text("file_path"),
  fileHash: varchar("file_hash", { length: 64 }), // SHA-256
  createdBy: mainId("created_by").notNull(),
  sentBy: mainId("sent_by"),
  sentAt: at("sent_at"),
  ...stamps(),
}, (t) => [
  uniqueIndex("uniq_payroll_payment_batches").on(t.runId, t.sequence),
  check("payroll_payment_batches_status", oneOf(t.status, ["ready", "sent", "accepted", "rejected"])),
  check("payroll_payment_batches_total", sql`${t.totalAmount} > 0 and ${t.paymentCount} > 0`),
]);

export const payrollPaymentInstructions = pgTable("payroll_payment_instructions", {
  id: id(),
  batchId: varchar("batch_id").notNull(),
  runWorkerId: varchar("run_worker_id").notNull(),
  bankAccountId: varchar("bank_account_id").notNull(),
  amount: money("amount").notNull(),
  reference: varchar("reference", { length: 40 }).notNull(),
  status: varchar("status", { length: 20 }).default("ready").notNull(),
  failureReason: text("failure_reason"),
  /** The failed payment this one repeats. */
  replacesId: varchar("replaces_id"),
  ...stamps(),
}, (t) => [
  foreignKey({ name: "fk_payroll_payment_instructions_batch", columns: [t.batchId], foreignColumns: [payrollPaymentBatches.id] }),
  foreignKey({ name: "fk_payroll_payment_instructions_run_worker", columns: [t.runWorkerId], foreignColumns: [payrollRunWorkers.id] }),
  foreignKey({ name: "fk_payroll_payment_instructions_bank_account", columns: [t.bankAccountId], foreignColumns: [payrollWorkerBankAccounts.id] }),
  foreignKey({ name: "fk_payroll_payment_instructions_replaces", columns: [t.replacesId], foreignColumns: [t.id] }),
  uniqueIndex("uniq_payroll_payment_instructions").on(t.batchId, t.runWorkerId, t.bankAccountId),
  uniqueIndex("uniq_payroll_payment_instructions_replaces").on(t.replacesId),
  // One live payment per worker and account in a run; a failed one frees the place for its repeat.
  uniqueIndex("uniq_payroll_payment_instructions_live").on(t.runWorkerId, t.bankAccountId).where(sql`status <> 'failed'`),
  check("payroll_payment_instructions_status", oneOf(t.status, ["ready", "sent", "paid", "failed"])),
  check("payroll_payment_instructions_amount", sql`${t.amount} > 0`),
]);

/** A report or contribution sent to an authority or clearing house. */
export const payrollFilings = pgTable("payroll_filings", {
  id: id(),
  runId: varchar("run_id").references(() => payrollRuns.id).notNull(),
  type: varchar("type", { length: 30 }).notNull(),
  sequence: integer("sequence").default(1).notNull(), // 2 and up = a correction
  status: varchar("status", { length: 20 }).default("ready").notNull(),
  dueDate: date("due_date"),
  amount: money("amount"),
  /** Sent with the request, so a repeat after a lost answer is recognised. */
  idempotencyKey: varchar("idempotency_key", { length: 100 }).notNull(),
  externalReference: varchar("external_reference", { length: 120 }),
  /** The authorised declaration made before sending. */
  declaredBy: mainId("declared_by"),
  declaredAt: at("declared_at"),
  /** The file or message that was sent: encrypted, it holds tax numbers. */
  contentEnc: text("content_enc"),
  ...stamps(),
}, (t) => [
  uniqueIndex("uniq_payroll_filings").on(t.runId, t.type, t.sequence),
  uniqueIndex("uniq_payroll_filings_key").on(t.idempotencyKey),
  index("idx_payroll_filings_due").on(t.status, t.dueDate),
  check("payroll_filings_type", oneOf(t.type, ["stp_pay_event", "stp_update", "super_contribution", "nz_employment_information"])),
  check("payroll_filings_status", oneOf(t.status, ["ready", "sent", "accepted", "rejected"])),
  check("payroll_filings_declared", sql`${t.status} = 'ready' or (${t.declaredBy} is not null and ${t.declaredAt} is not null)`),
]);

/** Every step of a filing. Rows are only added. */
export const payrollFilingEvents = pgTable("payroll_filing_events", {
  id: id(),
  filingId: varchar("filing_id").references(() => payrollFilings.id).notNull(),
  status: varchar("status", { length: 20 }).notNull(),
  message: text("message"),
  /** Error codes of the receiver. No tax numbers or names. */
  details: jsonb("details").$type<Record<string, unknown>>(),
  actorId: mainId("actor_id"), // empty = the system
  at: at("at").defaultNow().notNull(),
}, (t) => [index("idx_payroll_filing_events_filing").on(t.filingId, t.at)]);
```

### `payroll/tables/accounting.ts`

```ts
/** Ledger accounts and journals made from finished runs. */
import { sql } from "drizzle-orm";
import { boolean, check, date, foreignKey, index, pgTable, text, uniqueIndex, varchar } from "drizzle-orm/pg-core";
import { at, id, inOrder, mainId, money, oneOf, stamps } from "./columns";
import { payrollItemSettings } from "./rules";
import { payrollRunLines, payrollRuns } from "./runs";
import { payrollEmployers } from "./setup";

export const payrollAccounts = pgTable("payroll_accounts", {
  id: id(),
  employerId: varchar("employer_id").references(() => payrollEmployers.id).notNull(),
  code: varchar("code", { length: 40 }).notNull(),
  name: varchar("name", { length: 160 }).notNull(),
  kind: varchar("kind", { length: 20 }).notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  ...stamps(),
}, (t) => [
  uniqueIndex("uniq_payroll_accounts_code").on(t.employerId, t.code),
  check("payroll_accounts_kind", oneOf(t.kind, ["expense", "liability", "asset", "bank"])),
]);

/** Which accounts a pay item is posted to for one employer. */
export const payrollAccountMappings = pgTable("payroll_account_mappings", {
  id: id(),
  employerId: varchar("employer_id").references(() => payrollEmployers.id).notNull(),
  payItemId: varchar("pay_item_id", { length: 64 }).notNull(),
  debitAccountId: varchar("debit_account_id").notNull(),
  creditAccountId: varchar("credit_account_id").notNull(),
  costCentre: varchar("cost_centre", { length: 60 }),
  trackingCategory: varchar("tracking_category", { length: 60 }),
  effectiveFrom: date("effective_from").notNull(),
  effectiveTo: date("effective_to"),
  ...stamps(),
}, (t) => [
  foreignKey({ name: "fk_payroll_account_mappings_pay_item", columns: [t.payItemId], foreignColumns: [payrollItemSettings.payItemId] }),
  foreignKey({ name: "fk_payroll_account_mappings_debit_account", columns: [t.debitAccountId], foreignColumns: [payrollAccounts.id] }),
  foreignKey({ name: "fk_payroll_account_mappings_credit_account", columns: [t.creditAccountId], foreignColumns: [payrollAccounts.id] }),
  uniqueIndex("uniq_payroll_account_mappings").on(t.employerId, t.payItemId, t.effectiveFrom),
  check("payroll_account_mappings_accounts", sql`${t.debitAccountId} <> ${t.creditAccountId}`),
  check("payroll_account_mappings_dates", inOrder(t.effectiveFrom, t.effectiveTo)),
]);

export const payrollJournals = pgTable("payroll_journals", {
  id: id(),
  runId: varchar("run_id").references(() => payrollRuns.id).notNull(),
  type: varchar("type", { length: 30 }).notNull(),
  journalDate: date("journal_date").notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  status: varchar("status", { length: 20 }).default("ready").notNull(),
  exportedAt: at("exported_at"),
  exportedBy: mainId("exported_by"),
  ...stamps(),
}, (t) => [
  uniqueIndex("uniq_payroll_journals_live").on(t.runId, t.type).where(sql`status <> 'reversed'`),
  check("payroll_journals_type", oneOf(t.type, ["payroll", "payment", "liability_payment", "adjustment", "reversal"])),
  check("payroll_journals_status", oneOf(t.status, ["ready", "exported", "reversed"])),
]);

export const payrollJournalLines = pgTable("payroll_journal_lines", {
  id: id(),
  journalId: varchar("journal_id").references(() => payrollJournals.id, { onDelete: "cascade" }).notNull(),
  accountId: varchar("account_id").references(() => payrollAccounts.id).notNull(),
  runLineId: varchar("run_line_id").references(() => payrollRunLines.id),
  description: text("description").notNull(),
  debit: money("debit").default("0").notNull(),
  credit: money("credit").default("0").notNull(),
}, (t) => [
  index("idx_payroll_journal_lines_journal").on(t.journalId),
  check("payroll_journal_lines_side", sql`${t.debit} >= 0 and ${t.credit} >= 0 and (${t.debit} = 0) <> (${t.credit} = 0)`),
]);
```

## 6. What payroll gets from the main app

Contracts, timesheets, leave and expenses stay in the main app. Payroll works with **copies**, so a paid run never changes when a contract does.

### How it is sent

The browser must not carry these inputs, because a user could change them on the way. Payroll must not call the main app, because it would need a secret of the main app. So **the main app's server sends them to payroll's server**:

1. A new route in the main app, `POST /api/payroll/send-inputs` (SDP only), collects the inputs of one employer and period and sends them to payroll.
2. It signs the call with a new kind of pass, `kind: "service"`: valid one minute, one region, holding the SHA-256 of the body. Payroll checks both. A service pass opens only the `/api/inputs/…` routes, and no other pass opens those.
3. Payroll saves by the source's id and updated time. Sending the same thing twice changes nothing, and an older copy never replaces a newer one.
4. After a contract change, a timesheet decision, a leave decision or a pay item change, the main app also sends that one record. If that fails, the user's own action still succeeds and the error is logged.
5. A "Refresh inputs" button on the run sends them again. A run cannot be approved unless its inputs were refreshed after the last calculation started.

### What is sent

| Input | From (main app) | Notes |
|---|---|---|
| Contract terms | `contracts` | `employmentType`, `contractorCompliance`, `payDetailsFrom`, `payInputSource`, `rateType`, `rate`, `currency`, dates, `payFrequency`, `rateStatutoryBasis` (does the rate include super), `casualLoadingIncluded`, the `au…` award fields |
| Regular pay lines | `remuneration_lines` | With their pay item |
| Pay items | `pay_items` | Only those with a code and all payroll fields. An older item without them blocks the run |
| Timesheets | `timesheets`, `timesheet_entries` | Approved only |
| Award results | `timesheet_interpretations` and its lines | Confirmed only, and **only through `buildPayableLines`** (`server/modules/payInterpretation/payable.ts`). On a negotiated flat rate the stored lines are the award comparison, not the wage |
| Leave | `leave_requests` | Approved only. See below |
| Expenses | `timesheet_expenses` | Those of approved timesheets. See below |

Never send tax, bank or retirement details this way.

`payrollTreatment` of a contract:

| Contract | Value |
|---|---|
| Employee types | `employee` |
| `employmentType = contractor`, `contractorCompliance = true` | `contractor_of_record` |
| Other contractor, gig worker, third-party worker | `contractor`: paid as a supplier, not in a pay run |

### Gaps in the main app to close in step 4

- **Leave requests have no contract**, only a worker and a business. Add a nullable contract and fill it in when the worker has exactly one active contract with that business. Otherwise SDP picks it, and until then the worker is Blocked.
- **Leave is counted in days**, but many balances are in hours. Convert with the worker's standard hours, and block when they are missing.
- **Expenses have no tax treatment.** Payroll maps the category to a pay item (`payroll_input_mappings`). A category without a mapping is a blocking issue.
- **Salaried workers on paid leave** must not receive the salary and the leave as well. Take the leave out of the ordinary line and show it as its own line.

## 7. Build steps

### Step 1. Contract and pay item settings (main app)

**Goal:** a contract says how payroll must pay it, and a pay item says what it is.
**Needs:** nothing. This step can start now.

1. **Contract settings.** Two nullable columns on `contracts`, as enums:

| Column | Values |
|---|---|
| `payDetailsFrom` | `contract`, `worker_remuneration` |
| `payInputSource` | `approved_timesheet`, `regular_salary`, `approved_invoice`, `roster` |

2. **Suggested values**, in one shared function used by the wizard and the server:

| Contract | Pay Details From | Pay Input Source |
|---|---|---|
| Employee, hourly or daily | Contract | Approved Timesheet |
| Employee, salary | Worker Remuneration Configuration | Regular Salary |
| Contractor of Record, hourly or daily | Contract | Approved Timesheet |
| Any other contractor, gig worker, third-party worker | Contract | Approved Invoice |

   - Refuse `roster` with a clear message: the app has no rosters yet.
   - Only SDP users see and change these settings. Put them in the Pay Structure card of the contract wizard and in the contract details.
   - Remove both fields from what everyone else receives, the change history included. Check every route that answers with a contract: `contracts/`, `contracts/signing/`, `contractLifecycle/`, `marginPayments/`, `timesheets/`.
   - A renewal copies them. A value sent by a user who is not SDP is ignored, and the stored one stays.
   - **Invoicing must not read them.** It works exactly as before.
3. **Pay item fields** on `pay_items`:

| Column | Values |
|---|---|
| `code` | Letters, numbers, `-` and `_`, up to 20, stored in upper case. Unique among the active items of one business, and among the active global items |
| `calculationMethod` | `fixed_amount`, `rate_x_units`, `percentage`, `formula`, `system_calculated` |
| `cashImpact` | `increases_pay`, `reduces_pay`, `no_impact` |
| `contributionType` | `employee`, `employer`, `not_applicable` |
| `paymentRecipient` | `worker`, `employer`, `third_party`, `statutory_authority` |
| `effectiveFrom`, `effectiveTo` | Plain dates, optional, in order |

   - The first five are required on a new item. An older item may stay without them, but a value that is set cannot be cleared.
   - Add the missing categories to `payItemTypeEnum`, after the existing ones: `additional_earnings`, `paid_leave`, `tax`, `employer_statutory_costs`, `other_employer_costs`, `non_cash_benefits`, `termination_payments`, `adjustments`, `provisions`. Do not rename or remove a value.
   - Suggest cash impact, contribution type and recipient from the category; the user may change them.
4. Write the SQL script for these changes: new types, new category values, new empty columns and new indexes. No drop, rename, change of type, delete or update. It must match `shared/schema.ts` exactly. The owner runs it **before** this code is published. Contract and pay item queries read the new columns, so without them those pages fail.

**Check:** each row of the suggestion table; a business user and a worker never receive the two settings; an invoice made before and after the change is the same; a duplicate code is refused; an old pay item can still be saved.
**Done when:** SDP can save the settings on a contract and create a complete pay item.

### Step 2. The payroll service, live and empty

**Goal:** Payroll AU runs in Australia, and the main app shows "Connected". It holds no personal data yet.
**Needs:** nothing for the code. Publishing needs the legal answer on data location (part 8).

1. **The program**, in a new folder `payroll/`:

| File | What it does |
|---|---|
| `index.ts`, `config.ts` | Start and settings. Refuses to start when a setting is missing, and when it finds a secret of the main app (`JWT_SECRET`, `TOTP_ENCRYPTION_KEY`, `PAYROLL_PASS_PRIVATE_KEY`). Replit adds its own `SESSION_SECRET` to a new project: ignore it, never use it. Listens on `PORT`, and logs `[payroll-au] serving on port …` |
| `app.ts` | Routes. `GET /health` is public and answers `{ region, status }`. Everything under `/api` needs a pass, a route added later included. `GET /api/status` gives the region and the database state |
| `access.ts` | Checks the pass (401 `PAYROLL_PASS_INVALID`). Browser calls only from `MAIN_APP_URL` (403 `ORIGIN_NOT_ALLOWED`), with the matching CORS answers |
| `encryption.ts` | `createFieldCipher(key)` with `encrypt(value, context)` and `decrypt(stored, context)`: AES-256-GCM, a new random IV each time, the context as additional authenticated data, stored as `v1:<iv>:<tag>:<data>` |
| `schema.ts` | The two tables below |
| `store.ts`, `db.ts` | Queries and connection |
| `audit.ts` | `recordAudit`: who did what. When it cannot be recorded, the request fails |
| `drizzle.config.ts` | Reads `.env.payroll`, never `.env`. Refuses to run unless `SERVICE` is `payroll`. `tablesFilter: ["payroll_*"]` |

   `payroll/schema.ts`:

```ts
/**
 * Tables of a payroll database: one database per region, never the main one. Every table name
 * starts with `payroll_`; payroll/drizzle.config.ts only looks at those.
 */
import { sql } from "drizzle-orm";
import { check, index, integer, jsonb, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";

/** One row: which region this database belongs to, and a value that shows the encryption key is the right one. */
export const payrollSystem = pgTable("payroll_system", {
  id: integer("id").primaryKey().default(1),
  region: varchar("region", { length: 10 }).notNull(),
  keyCheck: text("key_check").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [check("payroll_system_one_row", sql`${table.id} = 1`)]);

/** Who looked at or changed what. Rows are only ever added. */
export const payrollAuditLog = pgTable("payroll_audit_log", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  at: timestamp("at", { withTimezone: true }).defaultNow().notNull(),
  userId: varchar("user_id").notNull(), // users.id in the main app
  userRole: varchar("user_role", { length: 40 }).notNull(),
  passId: varchar("pass_id").notNull(),
  action: varchar("action", { length: 80 }).notNull(),
  targetType: varchar("target_type", { length: 60 }),
  targetId: varchar("target_id"),
  /** Names of the fields involved, never their values. */
  fields: jsonb("fields").$type<string[]>(),
  ip: varchar("ip", { length: 64 }),
}, (table) => [
  index("idx_payroll_audit_log_at").on(table.at),
  index("idx_payroll_audit_log_target").on(table.targetType, table.targetId),
]);
```

   On its first start payroll writes the one row of `payroll_system`: its region, and a known text encrypted with its key. On every later start it refuses to run when the region or the key is a different one. This row also matters for publishing: Replit creates the live database only when the development database holds data.
2. **Regions**, in `shared/payrollRegions.ts`: `au`, label "Australia", countries `au` and `nz`, and a function from country to region that gives null when there is none.
3. **The pass**, in `shared/payrollPass.ts`: a JWT signed with ES256, 5 minutes, issuer `sdp-global-pay`, audience `payroll-<region>`. It holds `kind`, `sub` (user id), `jti`, `sdpRole`, `businessIds` (null = all, `[]` = none) and `twoFactor: true`. Never a name or an email. Payroll accepts only ES256, this issuer, its own audience and an age of at most 5 minutes.
4. **Main app**, in `server/modules/payroll/`, SDP staff only:

| Route | Answer |
|---|---|
| `GET /api/payroll/regions` | The regions, and whether each is set up |
| `POST /api/payroll/pass` with `{ region }` | `{ pass, url, expiresAt }`. Errors: 400 `PAYROLL_REGION_UNKNOWN`, 403 `TWO_FACTOR_REQUIRED`, 503 `PAYROLL_NOT_CONFIGURED` |

   - Add the payroll address to `connectSrc` in `server/lib/httpSecurity.ts`; the browser blocks the calls otherwise.
   - Without the payroll secrets the main app works as before and shows no payroll menu item: `featureFlags.payrollEnabled` in `GET /api/auth/user`.
5. **Client**, in `client/src/features/payroll/`: `payrollRequest(region, method, path, data?)` gets a pass, keeps it in memory only and renews it. A page `/payroll` shows each region as connected, not set up, or why not. The menu item is for SDP staff.
6. **Settings.** Use exactly these names; the owner's guide uses them too:

| Project | Secrets |
|---|---|
| Payroll AU | `SERVICE=payroll`, `REGION=au`, `DATABASE_URL`, `PAYROLL_PASS_PUBLIC_KEY`, `PAYROLL_ENCRYPTION_KEY` (64 hexadecimal characters), `MAIN_APP_URL` (one address, or several with commas) |
| Main | `PAYROLL_PASS_PRIVATE_KEY`, `PAYROLL_AU_URL` |

   The two pass keys are PEM text in base64 on one line.
7. **Commands** in `package.json`:

| Command | What it does |
|---|---|
| `npm run build` | Builds the main app as today, and `payroll/index.ts` to `dist/payroll/index.js` |
| `npm run start` | Starts a small script, `scripts/start.mjs`: payroll when `SERVICE=payroll`, the main app when `SERVICE` is not set. `.replit` is shared by both projects, so it must not change |
| `npm run payroll:dev` | Runs payroll for development, with `.env.payroll` or the project's secrets |
| `npm run payroll:db:push` | Pushes the payroll tables |
| `npm run payroll:keys` | Prints a new private key, public key and encryption key once, and saves nothing |

   Make the main `drizzle.config.ts` refuse to run when `SERVICE` is `payroll`, so the main tables can never land in the payroll database. Add `payroll/**/*` to `tsconfig.json`, a file `.env.payroll.example` without values, and an exception for that file in `.gitignore`.
8. **Then the owner** creates and publishes the payroll project with `docs/guides/payroll-replit-setup.md`.

**Check:** a pass that is expired, forged, for another region or signed with another method is refused; an SDP user without two-factor gets no pass; a business user and a worker get none; another website is refused; an encrypted value moved to another row does not open; payroll does not start with a secret of the main app; the main app starts and works without any payroll secret.
**Done when:** the Payroll page of the live main app shows "Connected".

### Step 3. Worker details and payslips

**Goal:** tax, bank and super details live only in payroll, and payslips move there.
**Needs:** step 2 live, questions 1 to 4.

1. **Tables:** add all of part 5.
2. **Passes.** Step 2 made passes for SDP staff only. Add the other kinds:

| Kind | Who | Holds | May do |
|---|---|---|---|
| `sdp` (from step 2) | SDP staff with 2FA | Role, `businessIds` (null = all, `[]` = none) | As its role allows |
| `worker` | A worker | Their own `workers.id` values, looked up by the server | Own details and payslips |
| `employer` | A business user of an approved employing entity, with 2FA | Their `business_entities.id` values | See and approve that employer's runs |
| `service` | The main app's server | Hash of the body | Send inputs |

   - **Every payroll route names the kinds it accepts. No kind named = refused.** Add a test that goes through all routes.
   - Only an SDP pass has an SDP role. For the others the audit log records the kind.
   - Open `POST /api/payroll/pass` to the new kinds. The server decides the kind from the signed-in user, never from the request.
   - An SDP agent sees a worker only when **all** of that worker's payroll contracts are in the agent's businesses, and a run only when that is true for every worker in it.
   - Business users: the 2FA setup when accepting an invitation is switched off for now (`server/modules/businessUsers/service.ts`). An employer pass needs it back, or 2FA turned on in Security Settings.
   - Workers do not need 2FA today. Ask before you decide; at least a bank change should need it.
3. **Worker details:** profile, tax declaration, bank account, retirement account. A new bank account starts `unverified`. An SDP user who did not enter it verifies it. The worker is told of every bank change through the email address in the main app.
4. **Screens:** the My Details page and worker onboarding (`client/src/features/workforce/`) and the SDP worker view read and write payroll details through `payrollRequest`, behind a feature flag. Workers in countries without a region keep the present screens.
5. **Move the data:** a script the owner runs, with a trial run that only reports. It reads the columns of `workers` in the main app and compares every field after the copy, printing counts and row ids and never values. It may be run again safely. Real data only goes to the live payroll database.
6. **Payslips:** the upload, list, download and delete of `server/modules/payslips/` move to payroll with their files. `moved_from_id` keeps a payslip from being copied twice. Files need their own private storage in the payroll project and are opened with a link that lasts a minute.
7. **Later, only after a separate yes:** empty the old columns, clean `worker_change_log` (it holds full old and new values) and stop contract documents printing these details (`server/storage/contractDocuments.ts`).

**Check:** a worker opens only their own details; another worker's id gives 404; a business user cannot see bank or tax details; every record matches after the move; no value appears in a log.
**Done when:** a worker and SDP can keep the details up to date in payroll, and old payslips open from there.

### Step 4. Payroll setup

**Goal:** everything a calculation needs can be entered and checked.
**Needs:** step 3, questions 5 to 7.

1. Legal employers, pay groups and pay calendars. Reuse the period rules in `shared/payPeriods.ts`.
2. The input sending of part 6, and the gaps listed there.
3. Remuneration packages and components with dates and approval. Propose a breakdown from a template per country and the approved rules: package, base salary, employer super, unallocated amount. Keep parts of the agreed package apart from extra employer costs. Show the unallocated amount; a package can only be approved when it is zero. A salary shared between contracts is allocated, never paid twice.
4. Opening balances with their as-at date.
5. Leave types, settings and balances. A worker's setting beats the employer's, which beats the country's. The balance is always the sum of `payroll_leave_transactions`.
6. Pay item settings, calculation bases and the mapping between them (spec 7). Example bases: PAYG Taxable Earnings, Superannuation Qualifying Earnings, Payroll Tax Wages per state, Workers Compensation Wages per state.
7. Country rules with versions, official source and approval by a second person. One Zod schema per rule code.
8. A "Payroll readiness" view per worker: what is missing before this worker can be paid.

**Check:** a missing mapping blocks; two rules with overlapping dates are refused; an approved rule cannot be edited; the leave balance equals its history.
**Done when:** an Australian test employer and three test workers (salaried, casual, Contractor of Record) show nothing missing.

### Step 5. Australian calculation

**Goal:** correct gross, tax, super and net for one worker and period, with an explanation of every line.
**Needs:** step 4, questions 8 and 9, and a payroll expert who provides and approves the rules and the expected results.

1. Put the engine in `payroll/engine/`: plain functions, no database, no clock. The same input always gives the same result. Shared steps in one place, one file per country, like `server/modules/payInterpretation/registry.ts`.
2. Order of work:
   1. Turn inputs into lines: hours, award lines, salary, leave, expenses. Prorate for starts, ends and salary changes inside the period.
   2. When the rate includes super, take the super out first. Do not add casual loading that is already in the rate.
   3. Add up the lines of all the worker's contracts with this employer.
   4. Work out each calculation base on its own, from the mappings.
   5. Tax on the period, with the worker's declaration. Bonuses, back pay and terminations use their own ATO method (Schedules 5 and 11). Study loans: Schedule 8.
   6. Employer super on its own base, with limits. Salary sacrifice lowers taxable earnings and does not lower the base for employer super.
   7. Payroll tax and workers compensation: employer costs, by state.
   8. Net pay. Each item affects it once, by its cash impact.
3. Award results:

| Result | Treatment |
|---|---|
| Ordinary hours; penalties, shift loadings and casual loading on ordinary hours | Taxable, counts for super |
| Overtime | Separate pay item. Taxable. Genuine overtime does not count for super |
| Allowances | Set for each allowance type |
| Top-up of a negotiated rate | Separate pay item. Taxable. Super follows the hours being topped up |

4. Proration is a setting per country and legal employer: working days (default for Australia), calendar days or hours.
5. Net pay below zero: Blocked. Never cut it off at zero without telling anyone. A lawful recovery moves to a later run.
6. Save the source, the quantity, the rate, the base, the formula, the steps and the rule ids of every line in `payroll_run_line_explanations`.
7. Year to date = opening balances + locked runs. `payroll_ytd_totals` is only a saved sum: write a function that rebuilds it, and test that both agree.

**Check:** the ATO's published sample results pass to the cent, with the source named in each test; the expert signs off a set of worked examples: salary, casual with penalties, overtime, two contracts, rate including super, mid-period start, bonus, study loan, no tax file number, termination.
**Done when:** the expert has approved the results in writing.

### Step 6. Pay runs

**Goal:** SDP prepares, checks, approves and finishes a pay run.
**Needs:** step 5, the bank file details (question 1), question 11.

1. **Statuses** (spec 14.4):

| From | To | Who |
|---|---|---|
| Draft | In review | SDP |
| In review | Approved | SDP approver, when SDP is the employer |
| In review | Awaiting employer | SDP approver, for any other employer |
| Awaiting employer | Approved | That employer |
| Awaiting employer | In review | That employer, with a comment |
| Approved | In review | SDP with a reason, only while **nothing** has been sent |
| Approved | Sent | When the first output is sent |
| Sent | Closed | When every output is accepted |

2. **Prepare:** find the next period, the workers and their inputs, calculate, compare with the last run, list the issues. When an input changes, recalculate the draft.
3. **Issues** (spec 14.5). Blocked: no verified bank account, negative net pay, possible duplicate, pay below the award minimum, missing setup. Check: large change, new or leaving worker, bank account changed since the last run, manual line. The limits for "large" can be set.
4. **Scope:** a run covers a pay group, selected workers or one worker. Types: regular, off-cycle, bonus, termination, adjustment.
5. **Tax or super override:** needs its own permission and a reason.
6. **Hold a worker:** release their inputs and show their pay deadline. They go into a later run.
7. **Dashboard** (spec 16.1): upcoming runs and workers due to be paid; runs waiting for review or approval; timesheets, leave and expenses waiting for a decision; incomplete setup and calculation issues; recent bank or salary changes; failed payments; upcoming deadlines and outputs not yet accepted.
8. **Reminders:** remind the approver when an approval is due, and tell the next responsible person when it is late. Start them from a scheduled deployment. Never approve automatically.
9. **Screens:** list of runs; one run with totals and Ready / Check / Blocked; one worker with lines, explanation and last pay; approval; the employer's approval page.
10. **Outputs after approval:** payslips published on their date, the bank file, journals. Each is made in one transaction with its unique key, so a double click cannot make two.
11. **After something was sent:** no editing. Correct it in an adjustment or off-cycle run.
12. An employer other than SDP needs a valid row in `payroll_employer_authorities` before its first run.
13. Payroll must never create a client invoice. The main app already makes it from the approved timesheet; only link to it.

**Check:** the person who edited cannot approve; a change after approval removes it; two people approving at once give one approval; the same timesheet cannot be paid in two runs; the file total equals the net pay; a held worker is not in the file; an employer sees only its own runs.
**Done when:** a full test run goes from Draft to Closed with test data.

### Step 7. Lodgement and go-live

**Goal:** report to the tax office and pay super, safely.
**Needs:** step 6, questions 10 and 11, a chosen sending service provider for Single Touch Payroll, and access to Beam.

1. Use the provider's test system first. Keep each provider behind one small interface.
2. A person makes the declaration before anything is sent. Track Ready, Sent, Accepted, Rejected, and show what is overdue. Super must reach the fund within 7 business days of payday (spec 15.2).
3. When an answer is lost, ask the provider for the status by the idempotency key before sending again.
4. Run at least two real pay periods beside the present process. Explain every difference, down to the cent, before switching.

**Done when:** the client approves the comparison in writing.

## 8. Open questions for the client

Ask before the step that needs the answer. "Proposed" is our suggestion, not a decision.

| # | Question | Blocks |
|---|---|---|
| 1 | The specification does not yet have the sections on data migration, access and record retention, and on the bank, super and tax files | 3 (first two), 6 and 7 (files) |
| 2 | Which country decides the region: where the worker lives, or the legal employer's country? Proposed: the legal employer's | 3 |
| 3 | Which personal details may stay in the main app: address, birth date, salary? | 3 |
| 4 | One worker with several legal employers: the main app allows it, the specification does not yet. Proposed: refuse the second with a clear message | 3 |
| 5 | Which parts of sections 3 to 17 are in the first release? Proposed: the steps above | 4 |
| 6 | Award pay is worked out per timesheet and never again. Overtime that only shows when two timesheets or contracts are added together would be missed, which could underpay a worker. Is that accepted? | 4, 5 |
| 7 | One worker, two contracts, two pay cycles: which cycle counts? | 4 |
| 8 | A Contractor of Record is a contractor contract with `contractorCompliance = true`. How is one paid who has an annual or fixed amount instead of a rate? | 5 |
| 9 | Australian cases that are not described: no tax file number, choosing a super fund, the first super payment of a new employee | 5 |
| 10 | Is SDP registered as a BAS or tax agent? The ATO asks this of businesses that report payroll for others, with exceptions | 7 |
| 11 | Who releases the money from the bank account of an employer other than SDP? | 6, 7 |

Also needed: legal advice on which data must stay in the country (step 2), written confirmation of where Replit keeps backups and logs (step 3), and whether businesses may still see and issue payslips as they can today (step 3).

## 9. Later releases: do not build now

Payroll & Benefits request forms (spec 10), standalone expenses (11), fringe benefits (12.4), contractor supplier payments (13), risk alerts and SDP responsibility allocation (16.2, 16.3), the full set of reports (17.1), rosters, New Zealand and the other countries (15). No tables are given for these on purpose: their details are not settled.

## 10. Prompts

Paste one at a time into Replit Agent, in the **main project**. Check the result before you go on.

**First: read and plan, no code**

> Read `docs/plans/payroll-build.md` completely. Do not write code yet. Tell me: which existing code you will reuse, your plan for step 1 only, what could break in the main app, and which open questions block which step. Then add a short "Payroll" section to `replit.md` that says: payroll work follows `docs/plans/payroll-build.md`, one step at a time, and part 4 of it is binding.

**Step 1**

> Build only step 1 of `docs/plans/payroll-build.md`. Follow part 4. Write the tests under "Check". Invoicing must not change. Do not touch any database: write the SQL script and show it to me. Stop when "Done when" is met and report what you could not check.

**Step 2**

> Step 1 is finished. Build only step 2 of `docs/plans/payroll-build.md`. Use the file names, setting names and commands exactly as written, because my setup guide uses them. Do not ask me for secret values. Write the tests under "Check". Do not start step 3. At the end, tell me that I can begin with `docs/guides/payroll-replit-setup.md`.

**Step 3**

> Step 2 is live and shows "Connected". Build only step 3 of `docs/plans/payroll-build.md`. First tell me your plan and which open questions still block you. Start with the tables of part 5 exactly as written, then the pass kinds with their tests, then the rest. Use invented people only. Do not push any database and do not start step 4.

**Step 4**

> Step 3 is finished. Build only step 4 of `docs/plans/payroll-build.md`. First tell me your plan and which open questions still block you. Do not enter any real rate or tax table: build the screens and checks, and use clearly marked test values. Do not start step 5.

**Step 5**

> Step 4 is finished. Build only step 5 of `docs/plans/payroll-build.md`, as plain functions in `payroll/engine/` with tests first. Take every rule from the approved rows in `payroll_rules`. When a rule is missing, stop and tell me which official source it should come from. Do not invent expected results in tests. Do not start step 6.

**Step 6**

> Step 5 is finished and approved by our payroll expert. Build only step 6 of `docs/plans/payroll-build.md`. Write the tests under "Check" first. Nothing may send money or a filing. Do not start step 7.

**Step 7**

> Step 6 is finished. Build only step 7 of `docs/plans/payroll-build.md`, against the providers' test systems. Do not connect to a live provider until I say so in writing.
