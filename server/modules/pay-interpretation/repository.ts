import { db } from "../../db";
import { containsPattern } from "../../lib/like";
import {
  timesheetInterpretations,
  timesheetInterpretationLines,
  payInterpretationRules,
  fwcAwards,
  timesheets,
  timesheetEntries,
  contracts,
  workers,
  businesses,
  users,
  type TimesheetInterpretationRow,
  type TimesheetInterpretationLineRow,
  type PayInterpretationRuleRow,
  type UpsertPayInterpretationRuleInput,
} from "../../../shared/schema";
import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import type { NormalizedPayLine, PayInterpretationEngineResult } from "../../../shared/payInterpretationEngine";
import { fitInterpretationLine } from "../../../shared/payInterpretation";
import type { InvoicingGateStatus, PayrollHandoffStatus } from "../../../shared/payInterpretation";

/** `business_id IN (…)`; an empty list matches nothing. */
function businessScope(businessIds: string[]) {
  return businessIds.length > 0
    ? inArray(timesheetInterpretations.businessId, businessIds)
    : sql`false`;
}

export interface InterpretationListFilters {
  status?: string;
  payrollStatus?: string;
  countryCode?: string;
  /** Only these businesses; leave out for every business. */
  businessIds?: string[];
  search?: string;
  onlyIssues?: boolean;
  page?: number;
  pageSize?: number;
}

export interface InterpretationSummaryBadge {
  id: string;
  timesheetId: string;
  countryCode: string;
  instrumentCode: string | null;
  rateMode: string;
  status: string;
  payrollStatus: string;
  invoicingStatus: string;
  totalHours: string;
  interpretedPayTotal: string;
  contractPayTotal: string;
  shortfallAmount: string;
  payableTotal: string;
  hasShortfall: boolean;
  hasWarnings: boolean;
  hasManualOverrides: boolean;
}

export const payInterpretationRepository = {
  async upsertFromEngine(args: {
    timesheet: any;
    contract: any;
    result: PayInterpretationEngineResult;
    invoicingStatus: InvoicingGateStatus;
    clearOverrides?: boolean;
  }): Promise<{ interpretation: TimesheetInterpretationRow; lines: TimesheetInterpretationLineRow[] }> {
    const { timesheet, contract, result, invoicingStatus } = args;
    const now = new Date();
    const payrollStatus: PayrollHandoffStatus =
      result.status === "approved" ? "ready_for_payroll" : "needs_review";

    const existing = await db
      .select()
      .from(timesheetInterpretations)
      .where(eq(timesheetInterpretations.timesheetId, timesheet.id))
      .limit(1);

    const payload = {
      contractId: contract.id,
      workerId: timesheet.workerId,
      businessId: timesheet.businessId,
      countryCode: result.countryCode,
      engineKey: result.engineKey,
      instrumentCode: result.assumptions.awardCode || contract.auAwardCode || null,
      instrumentName: result.assumptions.awardName || null,
      classificationName: result.assumptions.classificationName || contract.auClassificationName || null,
      jurisdiction: result.assumptions.workState || contract.auWorkState || null,
      rateMode: result.assumptions.rateMode || "standard_award",
      currency: contract.currency || "AUD",
      periodStart: new Date(timesheet.periodStart),
      periodEnd: new Date(timesheet.periodEnd),
      status: result.status,
      payrollStatus,
      invoicingStatus,
      totalHours: result.totalHours.toFixed(4),
      engineInterpretedTotal: result.interpretedPayTotal.toFixed(2),
      interpretedPayTotal: result.interpretedPayTotal.toFixed(2),
      contractPayTotal: result.contractPayTotal.toFixed(2),
      varianceAmount: result.varianceAmount.toFixed(2),
      shortfallAmount: result.shortfallAmount.toFixed(2),
      topUpAmount: result.topUpAmount.toFixed(2),
      payableTotal: result.payableTotal.toFixed(2),
      hasShortfall: result.hasShortfall,
      hasWarnings: result.hasWarnings,
      hasManualOverrides: false,
      warnings: result.warnings,
      assumptions: result.assumptions,
      overrideReason: null,
      overriddenByUserId: null,
      overriddenAt: null,
      confirmedByUserId: null,
      confirmedAt: null,
      interpretedAt: now,
      updatedAt: now,
    };

    // Row and lines change together: a failed insert must not leave a total without its lines
    return db.transaction(async (tx) => {
      let interpretation: TimesheetInterpretationRow;

      if (existing[0]) {
        const [updated] = await tx
          .update(timesheetInterpretations)
          .set(payload)
          .where(eq(timesheetInterpretations.id, existing[0].id))
          .returning();
        interpretation = updated;
        await tx
          .delete(timesheetInterpretationLines)
          .where(eq(timesheetInterpretationLines.interpretationId, interpretation.id));
      } else {
        const [created] = await tx
          .insert(timesheetInterpretations)
          .values({
            timesheetId: timesheet.id,
            ...payload,
          })
          .returning();
        interpretation = created;
      }

      const lineValues = result.lines.map((line: NormalizedPayLine, idx: number) => ({
        interpretationId: interpretation.id,
        timesheetEntryId: line.timesheetEntryId,
        workDate: line.workDate,
        lineType: line.lineType,
        payCode: line.payCode,
        payCategory: line.payCategory,
        units: line.units.toFixed(4),
        unitType: line.unitType,
        baseRate: line.baseRate.toFixed(4),
        multiplier: line.multiplier.toFixed(4),
        effectiveRate: line.effectiveRate.toFixed(4),
        amount: line.amount.toFixed(2),
        ruleExplanation: line.ruleExplanation,
        clauseReference: line.clauseReference,
        isManualOverride: false,
        overrideNote: null,
        sortOrder: idx,
      }));

      // If negotiated flat rate has a shortfall, add a visible top-up line so the payroll
      // handoff explicitly shows the per-period shortfall top-up separately.
      if (result.shortfallAmount > 0 && result.assumptions.rateMode === "negotiated_flat_rate") {
        lineValues.push({
          interpretationId: interpretation.id,
          timesheetEntryId: null,
          workDate: null,
          lineType: "top_up",
          payCode: "NEGOTIATED_TOP_UP",
          payCategory: "Negotiated Rate Shortfall Top-Up (this period)",
          units: "1.0000",
          unitType: "fixed",
          baseRate: result.shortfallAmount.toFixed(4),
          multiplier: "1.0000",
          effectiveRate: result.shortfallAmount.toFixed(4),
          amount: result.shortfallAmount.toFixed(2),
          ruleExplanation:
            `Per-period reconciliation shortfall ($${result.interpretedPayTotal.toFixed(2)} award min vs $${result.contractPayTotal.toFixed(2)} negotiated wage ex super). Surpluses from other periods cannot offset this shortfall.`,
          clauseReference: "Contractual set-off reconciliation",
          isManualOverride: false,
          overrideNote: null,
          sortOrder: lineValues.length,
        });
      }

      const lines =
        lineValues.length > 0
          ? await tx.insert(timesheetInterpretationLines).values(lineValues.map(fitInterpretationLine)).returning()
          : [];

      return { interpretation, lines };
    });
  },

  async getByIdWithContext(id: string) {
    const [row] = await db
      .select({
        interpretation: timesheetInterpretations,
        timesheet: timesheets,
        contract: contracts,
        worker: workers,
        business: businesses,
      })
      .from(timesheetInterpretations)
      .innerJoin(timesheets, eq(timesheetInterpretations.timesheetId, timesheets.id))
      .innerJoin(contracts, eq(timesheetInterpretations.contractId, contracts.id))
      .innerJoin(workers, eq(timesheetInterpretations.workerId, workers.id))
      .innerJoin(businesses, eq(timesheetInterpretations.businessId, businesses.id))
      .where(eq(timesheetInterpretations.id, id))
      .limit(1);

    if (!row) return null;

    const [lines, entries] = await Promise.all([
      db
        .select()
        .from(timesheetInterpretationLines)
        .where(eq(timesheetInterpretationLines.interpretationId, row.interpretation.id))
        .orderBy(asc(timesheetInterpretationLines.sortOrder), asc(timesheetInterpretationLines.workDate)),
      db
        .select()
        .from(timesheetEntries)
        .where(eq(timesheetEntries.timesheetId, row.timesheet.id))
        .orderBy(asc(timesheetEntries.date), asc(timesheetEntries.startTime)),
    ]);

    return { ...row, lines, entries };
  },

  async getByTimesheetId(timesheetId: string) {
    const [existing] = await db
      .select({ id: timesheetInterpretations.id })
      .from(timesheetInterpretations)
      .where(eq(timesheetInterpretations.timesheetId, timesheetId))
      .limit(1);
    if (!existing) return null;
    return this.getByIdWithContext(existing.id);
  },

  async getSummariesByTimesheetIds(
    timesheetIds: string[],
  ): Promise<Map<string, InterpretationSummaryBadge>> {
    const map = new Map<string, InterpretationSummaryBadge>();
    if (!timesheetIds.length) return map;

    const rows = await db
      .select({
        id: timesheetInterpretations.id,
        timesheetId: timesheetInterpretations.timesheetId,
        countryCode: timesheetInterpretations.countryCode,
        instrumentCode: timesheetInterpretations.instrumentCode,
        rateMode: timesheetInterpretations.rateMode,
        status: timesheetInterpretations.status,
        payrollStatus: timesheetInterpretations.payrollStatus,
        invoicingStatus: timesheetInterpretations.invoicingStatus,
        totalHours: timesheetInterpretations.totalHours,
        interpretedPayTotal: timesheetInterpretations.interpretedPayTotal,
        contractPayTotal: timesheetInterpretations.contractPayTotal,
        shortfallAmount: timesheetInterpretations.shortfallAmount,
        payableTotal: timesheetInterpretations.payableTotal,
        hasShortfall: timesheetInterpretations.hasShortfall,
        hasWarnings: timesheetInterpretations.hasWarnings,
        hasManualOverrides: timesheetInterpretations.hasManualOverrides,
      })
      .from(timesheetInterpretations)
      .where(inArray(timesheetInterpretations.timesheetId, timesheetIds));

    for (const r of rows) {
      map.set(r.timesheetId, r);
    }
    return map;
  },

  async listQueue(filters: InterpretationListFilters) {
    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 25));
    const conditions: any[] = [];

    if (filters.businessIds) {
      conditions.push(businessScope(filters.businessIds));
    }
    if (filters.countryCode) {
      conditions.push(eq(timesheetInterpretations.countryCode, filters.countryCode.toUpperCase()));
    }
    if (filters.status && filters.status !== "all") {
      if (filters.status === "awaiting_review") {
        conditions.push(
          inArray(timesheetInterpretations.status, [
            "needs_review",
            "incomplete_rules",
            "calculation_complete",
          ]),
        );
      } else if (filters.status === "shortfalls") {
        conditions.push(eq(timesheetInterpretations.hasShortfall, true));
      } else {
        conditions.push(eq(timesheetInterpretations.status, filters.status));
      }
    }
    if (filters.payrollStatus && filters.payrollStatus !== "all") {
      conditions.push(eq(timesheetInterpretations.payrollStatus, filters.payrollStatus));
    }
    if (filters.onlyIssues) {
      conditions.push(
        or(
          eq(timesheetInterpretations.hasShortfall, true),
          eq(timesheetInterpretations.hasWarnings, true),
          eq(timesheetInterpretations.status, "incomplete_rules"),
        ),
      );
    }
    if (filters.search?.trim()) {
      const q = containsPattern(filters.search.trim());
      conditions.push(
        or(
          ilike(workers.firstName, q),
          ilike(workers.lastName, q),
          ilike(businesses.name, q),
          ilike(timesheetInterpretations.instrumentCode, q),
          ilike(timesheetInterpretations.instrumentName, q),
        ),
      );
    }

    const whereClause = conditions.length ? and(...conditions) : undefined;

    // KPI counts scoped by businessId (when business user) so badges stay accurate across filters
    const kpiConditions = filters.businessIds
      ? [businessScope(filters.businessIds)]
      : [];
    const kpiWhere = kpiConditions.length ? and(...kpiConditions) : undefined;

    const [kpiRow] = await db
      .select({
        total: sql<number>`count(*)::int`,
        awaitingReview: sql<number>`count(*) filter (where ${timesheetInterpretations.status} != 'approved')::int`,
        shortfallsAndWarnings: sql<number>`count(*) filter (where ${timesheetInterpretations.status} != 'approved' and (${timesheetInterpretations.hasShortfall} = true or ${timesheetInterpretations.hasWarnings} = true or ${timesheetInterpretations.status} = 'incomplete_rules'))::int`,
        readyToConfirm: sql<number>`count(*) filter (where ${timesheetInterpretations.status} = 'calculation_complete' and ${timesheetInterpretations.hasShortfall} = false and ${timesheetInterpretations.hasWarnings} = false)::int`,
        confirmedPayrollReady: sql<number>`count(*) filter (where ${timesheetInterpretations.status} = 'approved')::int`,
        heldInvoices: sql<number>`count(*) filter (where ${timesheetInterpretations.invoicingStatus} = 'held_pending_confirmation')::int`,
      })
      .from(timesheetInterpretations)
      .where(kpiWhere);

    const [countRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(timesheetInterpretations)
      .innerJoin(workers, eq(timesheetInterpretations.workerId, workers.id))
      .innerJoin(businesses, eq(timesheetInterpretations.businessId, businesses.id))
      .where(whereClause);

    const rows = await db
      .select({
        interpretation: timesheetInterpretations,
        timesheetStatus: timesheets.status,
        timesheetSubmittedAt: timesheets.submittedAt,
        timesheetApprovedAt: timesheets.approvedAt,
        workerFirstName: workers.firstName,
        workerLastName: workers.lastName,
        workerEmail: workers.email,
        businessName: businesses.name,
        contractRate: contracts.rate,
        contractEmploymentType: contracts.employmentType,
        contractIsForClient: contracts.isForClient,
        confirmedByFirstName: users.firstName,
        confirmedByLastName: users.lastName,
      })
      .from(timesheetInterpretations)
      .innerJoin(timesheets, eq(timesheetInterpretations.timesheetId, timesheets.id))
      .innerJoin(contracts, eq(timesheetInterpretations.contractId, contracts.id))
      .innerJoin(workers, eq(timesheetInterpretations.workerId, workers.id))
      .innerJoin(businesses, eq(timesheetInterpretations.businessId, businesses.id))
      .leftJoin(users, eq(timesheetInterpretations.confirmedByUserId, users.id))
      .where(whereClause)
      .orderBy(
        // Put shortfalls & unconfirmed items first so reviewers handle exceptions immediately
        sql`CASE WHEN ${timesheetInterpretations.status} = 'approved' THEN 2 WHEN ${timesheetInterpretations.hasShortfall} = true THEN 0 ELSE 1 END`,
        desc(timesheetInterpretations.periodEnd),
        desc(timesheetInterpretations.updatedAt),
      )
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    return {
      items: rows.map((r) => ({
        ...r.interpretation,
        timesheetStatus: r.timesheetStatus,
        timesheetSubmittedAt: r.timesheetSubmittedAt,
        timesheetApprovedAt: r.timesheetApprovedAt,
        workerName: `${r.workerFirstName || ""} ${r.workerLastName || ""}`.trim() || r.workerEmail,
        businessName: r.businessName,
        contractRate: r.contractRate,
        contractEmploymentType: r.contractEmploymentType,
        contractIsForClient: r.contractIsForClient,
        confirmedByName: r.confirmedByFirstName
          ? `${r.confirmedByFirstName} ${r.confirmedByLastName || ""}`.trim()
          : null,
      })),
      total: countRow?.count ?? 0,
      page,
      pageSize,
      kpis: kpiRow ?? {
        total: 0,
        awaitingReview: 0,
        shortfallsAndWarnings: 0,
        readyToConfirm: 0,
        confirmedPayrollReady: 0,
        heldInvoices: 0,
      },
    };
  },

  async saveManualOverrides(args: {
    interpretationId: string;
    userId: string;
    overrideReason: string;
    lines: Array<{
      timesheetEntryId?: string | null;
      workDate?: string | null;
      lineType: string;
      payCode: string;
      payCategory: string;
      units: number;
      unitType: string;
      baseRate: number;
      multiplier: number;
      effectiveRate: number;
      amount: number;
      ruleExplanation?: string | null;
      clauseReference?: string | null;
      isManualOverride: boolean;
      overrideNote?: string | null;
    }>;
    totals: {
      totalHours: number;
      interpretedPayTotal: number;
      contractPayTotal: number;
      varianceAmount: number;
      shortfallAmount: number;
      topUpAmount: number;
      payableTotal: number;
      hasShortfall: boolean;
    };
  }) {
    const now = new Date();
    return db.transaction(async (tx) => {
      await tx
        .delete(timesheetInterpretationLines)
        .where(eq(timesheetInterpretationLines.interpretationId, args.interpretationId));

      const insertedLines = await tx
        .insert(timesheetInterpretationLines)
        .values(
          args.lines.map(fitInterpretationLine).map((l, idx) => ({
            interpretationId: args.interpretationId,
            timesheetEntryId: l.timesheetEntryId ?? null,
            workDate: l.workDate ?? null,
            lineType: l.lineType,
            payCode: l.payCode,
            payCategory: l.payCategory,
            units: l.units.toFixed(4),
            unitType: l.unitType,
            baseRate: l.baseRate.toFixed(4),
            multiplier: l.multiplier.toFixed(4),
            effectiveRate: l.effectiveRate.toFixed(4),
            amount: l.amount.toFixed(2),
            ruleExplanation: l.ruleExplanation ?? null,
            clauseReference: l.clauseReference ?? null,
            isManualOverride: l.isManualOverride,
            overrideNote: l.overrideNote ?? null,
            sortOrder: idx,
            updatedAt: now,
          })),
        )
        .returning();

      const [updated] = await tx
        .update(timesheetInterpretations)
        .set({
          totalHours: args.totals.totalHours.toFixed(4),
          interpretedPayTotal: args.totals.interpretedPayTotal.toFixed(2),
          contractPayTotal: args.totals.contractPayTotal.toFixed(2),
          varianceAmount: args.totals.varianceAmount.toFixed(2),
          shortfallAmount: args.totals.shortfallAmount.toFixed(2),
          topUpAmount: args.totals.topUpAmount.toFixed(2),
          payableTotal: args.totals.payableTotal.toFixed(2),
          hasShortfall: args.totals.hasShortfall,
          hasManualOverrides: true,
          overrideReason: args.overrideReason,
          overriddenByUserId: args.userId,
          overriddenAt: now,
          status: "needs_review",
          payrollStatus: "needs_review",
          updatedAt: now,
        })
        .where(eq(timesheetInterpretations.id, args.interpretationId))
        .returning();

      return { interpretation: updated, lines: insertedLines };
    });
  },

  async markConfirmed(args: {
    interpretationId: string;
    userId: string;
    invoicingStatus: InvoicingGateStatus;
    invoicedAt?: Date | null;
  }) {
    const now = new Date();
    const [updated] = await db
      .update(timesheetInterpretations)
      .set({
        status: "approved",
        payrollStatus: "ready_for_payroll",
        invoicingStatus: args.invoicingStatus,
        invoicedAt: args.invoicedAt ?? undefined,
        confirmedByUserId: args.userId,
        confirmedAt: now,
        updatedAt: now,
      })
      .where(eq(timesheetInterpretations.id, args.interpretationId))
      .returning();
    return updated;
  },

  /**
   * The lock against a double click on Confirm: flips the row to `approved` only when it
   * is not approved yet. `undefined` means another request got there first.
   */
  async claimForConfirmation(interpretationId: string, userId: string) {
    const now = new Date();
    const [claimed] = await db
      .update(timesheetInterpretations)
      .set({ status: "approved", confirmedByUserId: userId, confirmedAt: now, updatedAt: now })
      .where(
        and(
          eq(timesheetInterpretations.id, interpretationId),
          sql`${timesheetInterpretations.status} <> 'approved'`,
        ),
      )
      .returning();
    return claimed;
  },

  /** Undo `claimForConfirmation` when releasing the invoices failed. */
  async releaseConfirmation(interpretationId: string, previousStatus: string) {
    await db
      .update(timesheetInterpretations)
      .set({ status: previousStatus, confirmedByUserId: null, confirmedAt: null, updatedAt: new Date() })
      .where(eq(timesheetInterpretations.id, interpretationId));
  },

  /**
   * The engine could not run for an approved timesheet. Stores a `failed` row so the
   * timesheet shows in the review queue (its invoice is on hold) instead of vanishing.
   * Never replaces a row that already has a result.
   */
  async recordFailure(args: {
    timesheet: any;
    contract: any;
    countryCode: string;
    engineKey: string;
    message: string;
    invoicingStatus: InvoicingGateStatus;
  }) {
    const { timesheet, contract } = args;
    const now = new Date();
    await db
      .insert(timesheetInterpretations)
      .values({
        timesheetId: timesheet.id,
        contractId: contract.id,
        workerId: timesheet.workerId,
        businessId: timesheet.businessId,
        countryCode: args.countryCode,
        engineKey: args.engineKey,
        instrumentCode: contract.auAwardCode || null,
        classificationName: contract.auClassificationName || null,
        jurisdiction: contract.auWorkState || null,
        rateMode: contract.auRateMode || "standard_award",
        currency: contract.currency || "AUD",
        periodStart: new Date(timesheet.periodStart),
        periodEnd: new Date(timesheet.periodEnd),
        status: "failed",
        payrollStatus: "needs_review",
        invoicingStatus: args.invoicingStatus,
        hasWarnings: true,
        warnings: [`The pay interpretation could not run: ${args.message}`],
        interpretedAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing({ target: timesheetInterpretations.timesheetId });
  },

  async listConfirmedPayrollLines(filters: {
    businessIds?: string[];
    countryCode?: string;
  }) {
    const conditions: any[] = [eq(timesheetInterpretations.status, "approved")];
    if (filters.businessIds) {
      conditions.push(businessScope(filters.businessIds));
    }
    if (filters.countryCode) {
      conditions.push(eq(timesheetInterpretations.countryCode, filters.countryCode.toUpperCase()));
    }

    return db
      .select({
        interpretation: timesheetInterpretations,
        line: timesheetInterpretationLines,
        workerFirstName: workers.firstName,
        workerLastName: workers.lastName,
        workerEmail: workers.email,
        businessName: businesses.name,
      })
      .from(timesheetInterpretationLines)
      .innerJoin(
        timesheetInterpretations,
        eq(timesheetInterpretationLines.interpretationId, timesheetInterpretations.id),
      )
      .innerJoin(workers, eq(timesheetInterpretations.workerId, workers.id))
      .innerJoin(businesses, eq(timesheetInterpretations.businessId, businesses.id))
      .where(and(...conditions))
      .orderBy(
        desc(timesheetInterpretations.periodEnd),
        asc(workers.lastName),
        asc(timesheetInterpretationLines.sortOrder),
      );
  },

  // ── Admin-Configurable Pay Interpretation Rules ────────────────────────────

  async listRules(filters?: { countryCode?: string; instrumentCode?: string }) {
    const conditions: any[] = [];
    if (filters?.countryCode) {
      conditions.push(eq(payInterpretationRules.countryCode, filters.countryCode.toUpperCase()));
    }
    if (filters?.instrumentCode) {
      conditions.push(
        eq(payInterpretationRules.instrumentCode, filters.instrumentCode.trim().toUpperCase()),
      );
    }

    const rows = await db
      .select({
        rule: payInterpretationRules,
        instrumentName: fwcAwards.name,
        instrumentType: fwcAwards.instrumentType,
      })
      .from(payInterpretationRules)
      .leftJoin(fwcAwards, eq(payInterpretationRules.instrumentCode, fwcAwards.code))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(
        asc(payInterpretationRules.countryCode),
        asc(payInterpretationRules.instrumentCode),
        asc(payInterpretationRules.employmentBasis),
      );

    return rows.map((r) => ({
      ...r.rule,
      instrumentName: r.instrumentName || r.rule.instrumentCode,
      instrumentType: r.instrumentType || "modern_award",
    }));
  },

  async getRuleForInstrument(
    countryCode: string,
    instrumentCode: string,
    employmentBasis: "casual" | "full_part_time",
  ): Promise<PayInterpretationRuleRow | null> {
    const cc = countryCode.toUpperCase();
    const ic = instrumentCode.trim().toUpperCase();
    const rows = await db
      .select()
      .from(payInterpretationRules)
      .where(
        and(
          eq(payInterpretationRules.countryCode, cc),
          eq(payInterpretationRules.instrumentCode, ic),
          inArray(payInterpretationRules.employmentBasis, [employmentBasis, "all"]),
        ),
      );

    return (
      rows.find((r) => r.employmentBasis === employmentBasis) ||
      rows.find((r) => r.employmentBasis === "all") ||
      null
    );
  },

  async upsertRule(
    input: UpsertPayInterpretationRuleInput,
    userId: string,
  ): Promise<PayInterpretationRuleRow> {
    const now = new Date();
    const cc = input.countryCode.toUpperCase();
    const ic = input.instrumentCode.trim().toUpperCase();
    const decOrNull = (v: number | null | undefined) =>
      v === null || v === undefined ? null : v.toFixed(3);

    const existing = await db
      .select()
      .from(payInterpretationRules)
      .where(
        and(
          eq(payInterpretationRules.countryCode, cc),
          eq(payInterpretationRules.instrumentCode, ic),
          eq(payInterpretationRules.employmentBasis, input.employmentBasis),
        ),
      )
      .limit(1);

    const values = {
      countryCode: cc,
      instrumentCode: ic,
      employmentBasis: input.employmentBasis,
      ordinaryDailyLimit: input.ordinaryDailyLimit.toFixed(2),
      ordinaryWeeklyLimit:
        input.ordinaryWeeklyLimit !== null && input.ordinaryWeeklyLimit !== undefined
          ? input.ordinaryWeeklyLimit.toFixed(2)
          : null,
      otFirstHours: input.otFirstHours.toFixed(2),
      multOrdinaryPct: decOrNull(input.multOrdinaryPct),
      multOt1Pct: decOrNull(input.multOt1Pct),
      multOt2Pct: decOrNull(input.multOt2Pct),
      multSatPct: decOrNull(input.multSatPct),
      multSunPct: decOrNull(input.multSunPct),
      multPhPct: decOrNull(input.multPhPct),
      multAfternoonPct: decOrNull(input.multAfternoonPct),
      multNightPct: decOrNull(input.multNightPct),
      shiftStartAfternoon: input.shiftStartAfternoon,
      shiftStartNight: input.shiftStartNight,
      includeShiftPremium: input.includeShiftPremium,
      clauseNotes: input.clauseNotes ?? null,
      isVerified: input.isVerified,
      verifiedByUserId: input.isVerified ? userId : null,
      verifiedAt: input.isVerified ? now : null,
      updatedByUserId: userId,
      updatedAt: now,
    };

    let saved: PayInterpretationRuleRow;
    if (existing[0]) {
      const [updated] = await db
        .update(payInterpretationRules)
        .set(values)
        .where(eq(payInterpretationRules.id, existing[0].id))
        .returning();
      saved = updated;
    } else {
      const [created] = await db.insert(payInterpretationRules).values(values).returning();
      saved = created;
    }

    // Keep fwc_awards.rulesStatus in sync when AU award rules are saved/verified
    if (cc === "AU") {
      await db
        .update(fwcAwards)
        .set({
          rulesStatus: input.isVerified ? "approved" : "needs_review",
          updatedAt: now,
        })
        .where(eq(fwcAwards.code, ic));
    }

    return saved;
  },

  async deleteRule(id: string): Promise<boolean> {
    const deleted = await db
      .delete(payInterpretationRules)
      .where(eq(payInterpretationRules.id, id))
      .returning({ id: payInterpretationRules.id });
    return deleted.length > 0;
  },
};
