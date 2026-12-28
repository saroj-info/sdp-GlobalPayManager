import { badRequest, conflict, forbidden, notFound, toErrorResponse } from "../../lib/errors";
import { storage } from "../../storage";
import { findAwardClassification, round2 } from "../../../shared/auRateCalculation";
import {
  interpretAuTimesheet,
  type InterpretationShiftInput,
} from "../../../shared/payInterpretationEngine";
import {
  canBulkConfirm,
  updateInterpretationLinesSchema,
  type InvoicingGateStatus,
  type UpdateInterpretationLinesInput,
} from "../../../shared/payInterpretation";
import { auAwardsRepository } from "../auAwards/repository";
import { runAutoInvoiceForApproval } from "../timesheetApproval/service";
import type { InvoiceLineItem } from "../timesheetApproval/types";
import {
  doesContractRequireInterpretation,
  getInterpreterForContract,
} from "./registry";
import { loadAuHolidays } from "./holidays";
import { buildPayableLines, computeOverrideTotals, type PayableLine } from "./payable";
import { payInterpretationRepository } from "./repository";
import { canAccessInterpretationBusiness, type InterpretationAccess } from "./authorize";

function assertBusinessAccess(access: InterpretationAccess, businessId: string): void {
  if (!canAccessInterpretationBusiness(access, businessId)) throw forbidden();
}

function assertCanWrite(access: InterpretationAccess): void {
  if (!access.canWrite) throw forbidden();
}

function determineInitialInvoicingStatus(contract: any): InvoicingGateStatus {
  const rateType = contract.rateType || "hourly";
  if (rateType === "annual" && !contract.isForClient) return "not_applicable";
  if (!contract.isForClient) return "not_applicable";
  const billingMode =
    contract.billingMode || (contract.invoiceCustomer ? "invoice_through_platform" : null);
  if (!billingMode) return "not_applicable";
  return "held_pending_confirmation";
}

function buildInvoiceLineItems(
  lines: PayableLine[],
  contract: any,
): { workerCost: number; workerCostLineItems: InvoiceLineItem[] } {
  const currency = contract.currency || "AUD";
  // Group lines by payCategory + effectiveRate for clean invoice line items
  const groups = new Map<
    string,
    { label: string; units: number; unitType: string; rate: number; amount: number; lineType: string }
  >();

  for (const l of lines) {
    const units = Number(l.units) || 0;
    const rate = Number(l.effectiveRate) || 0;
    const amount = Number(l.amount) || 0;
    if (amount === 0 && units === 0) continue;
    const key = `${l.lineType}|${l.payCode}|${rate.toFixed(4)}`;
    const existing = groups.get(key);
    if (existing) {
      existing.units += units;
      existing.amount = round2(existing.amount + amount);
    } else {
      groups.set(key, {
        label: l.payCategory || l.payCode,
        units,
        unitType: l.unitType || "hours",
        rate,
        amount: round2(amount),
        lineType: l.lineType || "earnings",
      });
    }
  }

  let sortOrder = 0;
  const items: InvoiceLineItem[] = [];
  let total = 0;
  for (const g of groups.values()) {
    total = round2(total + g.amount);
    const unitSuffix = g.unitType === "fixed" ? "fixed" : g.unitType === "days" ? "d" : "h";
    const desc =
      g.unitType === "fixed"
        ? `${g.label} (${currency} ${g.amount.toFixed(2)})`
        : `${g.label} — ${round2(g.units)}${unitSuffix} @ ${currency} ${g.rate.toFixed(2)}/${unitSuffix === "d" ? "day" : "hr"}`;
    items.push({
      description: desc,
      quantity: g.unitType === "fixed" ? "1" : round2(g.units).toString(),
      unitPrice: (g.unitType === "fixed" ? g.amount : g.rate).toFixed(2),
      amount: g.amount.toFixed(2),
      sortOrder: sortOrder++,
    });
  }

  return { workerCost: total, workerCostLineItems: items };
}

export const payInterpretationService = {
  doesContractRequireInterpretation,

  /**
   * Automatically called on timesheet approval when the contract requires pay-rule interpretation.
   * Runs the registered country interpreter, persists the interpretation & lines, and holds
   * auto-invoicing (`held_pending_confirmation`) until an authorised reviewer confirms it.
   */
  async runInterpretationOnApproval(args: { contract: any; timesheet: any }) {
    const { contract, timesheet } = args;
    const plugin = getInterpreterForContract(contract);
    if (!plugin) return null;

    // A confirmed interpretation is final: approving the same timesheet again must not
    // reopen it (and release its invoices a second time).
    const existing = await payInterpretationRepository.getByTimesheetId(timesheet.id);
    if (
      existing &&
      (existing.interpretation.status === "approved" ||
        existing.interpretation.invoicingStatus === "triggered")
    ) {
      console.log(`[pay-interpretation] timesheet=${timesheet.id} already confirmed, left as is`);
      return existing;
    }

    const fullTimesheet = await storage.getTimesheetById(timesheet.id);
    const entries = fullTimesheet?.entries || timesheet.entries || [];

    let result;
    try {
      result = await plugin.interpret({
        contract,
        timesheet: fullTimesheet || timesheet,
        entries,
      });
    } catch (err: any) {
      // The invoice is on hold, so the timesheet must stay visible: store a `failed` row
      // the reviewer can re-run from the queue.
      console.error(
        `[pay-interpretation] engine failed for timesheet=${timesheet.id}: ${err?.message}`,
      );
      await payInterpretationRepository.recordFailure({
        timesheet: fullTimesheet || timesheet,
        contract,
        countryCode: plugin.countryCode,
        engineKey: plugin.engineKey,
        message: String(err?.message || "unknown error").slice(0, 500),
        invoicingStatus: determineInitialInvoicingStatus(contract),
      });
      return null;
    }

    const invoicingStatus = determineInitialInvoicingStatus(contract);
    const saved = await payInterpretationRepository.upsertFromEngine({
      timesheet: fullTimesheet || timesheet,
      contract,
      result,
      invoicingStatus,
    });

    console.log(
      `[pay-interpretation] timesheet=${timesheet.id} country=${result.countryCode} ` +
        `status=${result.status} shortfall=${result.shortfallAmount} invoicingStatus=${invoicingStatus}`,
    );

    return saved;
  },

  async runForTimesheet(timesheetId: string, access: InterpretationAccess) {
    assertCanWrite(access);
    const timesheet = await storage.getTimesheetById(timesheetId);
    if (!timesheet) throw notFound("Timesheet not found");

    assertBusinessAccess(access, timesheet.businessId);

    const contract = await storage.getContractById(timesheet.contractId);
    if (!contract) throw notFound("Contract not found");

    const plugin = getInterpreterForContract(contract);
    if (!plugin) {
      throw badRequest(
        "This contract does not use an automated pay interpretation engine (only award/EBA-linked hourly/daily contracts are currently interpreted).",
      );
    }

    const existing = await payInterpretationRepository.getByTimesheetId(timesheetId);
    if (existing?.interpretation?.status === "approved") {
      throw conflict("This interpretation is already confirmed and can no longer be re-run.");
    }
    const preserveTriggered = existing?.interpretation?.invoicingStatus === "triggered";

    const result = await plugin.interpret({
      contract,
      timesheet,
      entries: timesheet.entries || [],
    });

    const invoicingStatus: InvoicingGateStatus = preserveTriggered
      ? "triggered"
      : determineInitialInvoicingStatus(contract);

    await payInterpretationRepository.upsertFromEngine({
      timesheet,
      contract,
      result,
      invoicingStatus,
    });

    return payInterpretationRepository.getByTimesheetId(timesheetId);
  },

  async listQueue(
    filters: {
      status?: string;
      payrollStatus?: string;
      countryCode?: string;
      search?: string;
      onlyIssues?: boolean;
      page?: number;
      pageSize?: number;
    },
    access: InterpretationAccess,
  ) {
    return payInterpretationRepository.listQueue({
      ...filters,
      businessIds: access.businessIds ?? undefined,
    });
  },

  async getDetailById(id: string, access: InterpretationAccess) {
    const detail = await payInterpretationRepository.getByIdWithContext(id);
    if (!detail) return null;
    assertBusinessAccess(access, detail.interpretation.businessId);
    return detail;
  },

  async getOrRunForTimesheet(timesheetId: string, access: InterpretationAccess) {
    const existing = await payInterpretationRepository.getByTimesheetId(timesheetId);
    if (existing) {
      assertBusinessAccess(access, existing.interpretation.businessId);
      return existing;
    }
    // Nothing stored yet: only a reviewer may start a run.
    return this.runForTimesheet(timesheetId, access);
  },

  async saveOverrides(
    interpretationId: string,
    rawInput: unknown,
    access: InterpretationAccess,
  ) {
    assertCanWrite(access);
    const parsed: UpdateInterpretationLinesInput = updateInterpretationLinesSchema.parse(rawInput);
    const detail = await payInterpretationRepository.getByIdWithContext(interpretationId);
    if (!detail) throw notFound("Interpretation not found");

    assertBusinessAccess(access, detail.interpretation.businessId);
    if (
      detail.interpretation.invoicingStatus === "triggered" ||
      detail.interpretation.status === "approved"
    ) {
      throw conflict("This interpretation is already confirmed; overrides are locked.");
    }

    const normalizedLines = parsed.lines.map((l) => {
      const effectiveRate =
        l.unitType === "fixed"
          ? l.effectiveRate || l.amount
          : l.effectiveRate > 0
            ? l.effectiveRate
            : round2(l.baseRate * l.multiplier);
      const amount =
        l.unitType === "fixed" ? round2(l.amount) : round2(l.units * effectiveRate);
      return {
        ...l,
        effectiveRate,
        amount,
      };
    });

    const totals = computeOverrideTotals({
      lines: normalizedLines,
      rateMode: detail.interpretation.rateMode,
      wageExSuper:
        Number(detail.interpretation.assumptions?.contractWageExSuper) ||
        Number(detail.contract.rate) ||
        0,
      topUpAmount: parsed.topUpAmount,
    });

    await payInterpretationRepository.saveManualOverrides({
      interpretationId,
      userId: access.userId,
      overrideReason: parsed.overrideReason,
      lines: normalizedLines,
      totals,
    });

    return payInterpretationRepository.getByIdWithContext(interpretationId);
  },

  async resetToEngine(interpretationId: string, access: InterpretationAccess) {
    const detail = await payInterpretationRepository.getByIdWithContext(interpretationId);
    if (!detail) throw notFound("Interpretation not found");
    assertBusinessAccess(access, detail.interpretation.businessId);
    if (detail.interpretation.invoicingStatus === "triggered") {
      throw conflict("Cannot reset an interpretation after invoices have been released.");
    }
    return this.runForTimesheet(detail.interpretation.timesheetId, access);
  },

  async confirmAndRelease(interpretationId: string, access: InterpretationAccess) {
    assertCanWrite(access);
    const detail = await payInterpretationRepository.getByIdWithContext(interpretationId);
    if (!detail) throw notFound("Interpretation not found");
    assertBusinessAccess(access, detail.interpretation.businessId);

    if (detail.timesheet.status !== "approved") {
      throw badRequest("The underlying timesheet must be approved before confirming interpretation.");
    }
    const previousStatus = detail.interpretation.status;
    if (previousStatus === "approved") {
      throw conflict("This interpretation is already confirmed.");
    }
    if (previousStatus === "failed") {
      throw badRequest("The pay interpretation did not run for this timesheet. Re-run it before confirming.");
    }
    // Unverified award rates or rules: a reviewer has to look at the lines and save them
    // with a reason first (the same rule the bulk confirm applies).
    if (previousStatus === "incomplete_rules" && !detail.interpretation.hasManualOverrides) {
      throw badRequest(
        "The award rates or rules for this timesheet are not verified. Verify them and re-run, or review the pay lines and save them with a reason, before confirming.",
      );
    }

    // The lock against a second click or a parallel bulk confirm.
    const claimed = await payInterpretationRepository.claimForConfirmation(interpretationId, access.userId);
    if (!claimed) throw conflict("This interpretation is already confirmed.");

    const contract = detail.contract;
    const timesheet = { ...detail.timesheet, entries: detail.entries };
    const shouldInvoice =
      detail.interpretation.invoicingStatus === "held_pending_confirmation" &&
      determineInitialInvoicingStatus(contract) === "held_pending_confirmation";

    let finalInvoicingStatus: InvoicingGateStatus = detail.interpretation
      .invoicingStatus as InvoicingGateStatus;
    let invoicedAt: Date | null = detail.interpretation.invoicedAt ?? null;

    if (shouldInvoice) {
      const workerCostOverride = buildInvoiceLineItems(
        buildPayableLines(detail.interpretation, detail.lines),
        contract,
      );

      try {
        await runAutoInvoiceForApproval({
          contract,
          timesheet,
          userId: access.userId,
          workerCostOverride,
        });
      } catch (err) {
        // Nothing was released: hand the row back so the reviewer can try again.
        await payInterpretationRepository.releaseConfirmation(interpretationId, previousStatus);
        throw err;
      }
      finalInvoicingStatus = "triggered";
      invoicedAt = new Date();
    } else if (finalInvoicingStatus === "held_pending_confirmation") {
      finalInvoicingStatus = "not_applicable";
    }

    await payInterpretationRepository.markConfirmed({
      interpretationId,
      userId: access.userId,
      invoicingStatus: finalInvoicingStatus,
      invoicedAt,
    });

    return payInterpretationRepository.getByIdWithContext(interpretationId);
  },

  async bulkConfirmClean(interpretationIds: string[], access: InterpretationAccess) {
    const confirmed: string[] = [];
    const skipped: Array<{ id: string; reason: string }> = [];

    for (const id of interpretationIds) {
      try {
        const detail = await payInterpretationRepository.getByIdWithContext(id);
        if (!detail || !canAccessInterpretationBusiness(access, detail.interpretation.businessId)) {
          skipped.push({ id, reason: "Not found" });
          continue;
        }
        if (detail.interpretation.status === "approved") {
          skipped.push({ id, reason: "Already confirmed" });
          continue;
        }
        if (detail.interpretation.hasShortfall) {
          skipped.push({
            id,
            reason: `Shortfall of $${Number(detail.interpretation.shortfallAmount).toFixed(2)} — must be reviewed individually`,
          });
          continue;
        }
        if (detail.interpretation.status === "failed") {
          skipped.push({ id, reason: "The interpretation did not run. Re-run it first" });
          continue;
        }
        if (detail.interpretation.status === "incomplete_rules") {
          skipped.push({
            id,
            reason: "Incomplete rules — verify award rates before confirming",
          });
          continue;
        }
        if (!canBulkConfirm(detail.interpretation)) {
          skipped.push({ id, reason: "Has warnings — must be reviewed individually" });
          continue;
        }
        await this.confirmAndRelease(id, access);
        confirmed.push(id);
      } catch (err: any) {
        skipped.push({ id, reason: toErrorResponse(err, { fallback: "Failed to confirm" }).body.message });
      }
    }

    return { confirmedCount: confirmed.length, confirmed, skipped };
  },

  async exportPayrollCsv(
    filters: { countryCode?: string },
    access: InterpretationAccess,
  ): Promise<string> {
    const rows = await payInterpretationRepository.listConfirmedPayrollLines({
      businessIds: access.businessIds ?? undefined,
      countryCode: filters.countryCode,
    });

    const escapeCsv = (v: any) => {
      const s = String(v ?? "");
      if (s.includes(",") || s.includes('"') || s.includes("\n")) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const header = [
      "Country",
      "Business",
      "Worker",
      "Worker Email",
      "Period Start",
      "Period End",
      "Instrument",
      "Rate Mode",
      "Work Date",
      "Line Type",
      "Pay Code",
      "Pay Category",
      "Units",
      "Unit Type",
      "Base Rate",
      "Multiplier",
      "Effective Rate",
      "Amount",
      "Currency",
      "Manual Override",
      "Override Note",
    ];

    // One interpretation's lines together, turned into what is really payable.
    const byInterpretation = new Map<string, typeof rows>();
    for (const r of rows) {
      const group = byInterpretation.get(r.interpretation.id);
      if (group) group.push(r);
      else byInterpretation.set(r.interpretation.id, [r]);
    }

    const csvLines = [header.join(",")];
    for (const group of byInterpretation.values()) {
      const { interpretation, workerFirstName, workerLastName, workerEmail, businessName } = group[0];
      const workerName = `${workerFirstName || ""} ${workerLastName || ""}`.trim();
      for (const line of buildPayableLines(interpretation, group.map((r) => r.line))) {
        csvLines.push(
          [
            interpretation.countryCode,
            businessName,
            workerName,
            workerEmail,
            interpretation.periodStart?.toISOString().slice(0, 10) || "",
            interpretation.periodEnd?.toISOString().slice(0, 10) || "",
            interpretation.instrumentCode || "",
            interpretation.rateMode,
            line.workDate || "",
            line.lineType,
            line.payCode,
            line.payCategory,
            round2(line.units),
            line.unitType,
            line.baseRate.toFixed(4),
            line.multiplier.toFixed(4),
            line.effectiveRate.toFixed(4),
            line.amount.toFixed(2),
            interpretation.currency,
            line.isManualOverride ? "Yes" : "No",
            line.overrideNote || interpretation.overrideReason || "",
          ]
            .map(escapeCsv)
            .join(","),
        );
      }
    }

    return csvLines.join("\n");
  },

  /**
   * Preview scenario for the Phase 2 Negotiated Rate Work Pattern Checker using the real
   * Phase 3 Award/EBA interpretation model + synced penalties + state public holidays.
   */
  async previewAuScenario(args: {
    awardCode: string;
    financialYear?: string;
    classificationId?: string | null;
    classificationName?: string | null;
    workState?: string | null;
    employmentType: string;
    enteredFlatRate: number;
    rateStatutoryBasis: "exclusive" | "inclusive";
    statutoryRatePct: number;
    awardBaseHourlyRate: number;
    casualLoadingPct?: number;
    allowancePerHour?: number;
    ordinaryDailyLimit?: number;
    otFirstHours?: number;
    includeShiftPremium?: boolean;
    shifts: InterpretationShiftInput[];
  }) {
    const code = String(args.awardCode || "").trim().toUpperCase();
    const fy = args.financialYear || "2026-27";
    const awardDetail = code ? await auAwardsRepository.getAwardDetails(code, fy) : null;
    const penalties = awardDetail?.penalties || [];
    const classifications = awardDetail?.classifications || [];

    const matchedCls = findAwardClassification(classifications, {
      id: args.classificationId,
      name: args.classificationName,
    });

    const dates = args.shifts.map((s) => String(s.date || "").slice(0, 10)).filter(Boolean).sort();
    const holidays = await loadAuHolidays({
      workState: args.workState ? args.workState.toUpperCase() : null,
      fromDate: dates[0] ?? "",
      toDate: dates[dates.length - 1] ?? "",
    });
    const empBasis: "casual" | "full_part_time" =
      String(args.employmentType || "").toLowerCase() === "casual"
        ? "casual"
        : "full_part_time";
    const adminRule = code
      ? await payInterpretationRepository.getRuleForInstrument("AU", code, empBasis)
      : null;

    return interpretAuTimesheet({
      awardCode: code || "UNSPECIFIED",
      awardName: awardDetail?.award?.name || code || "Unspecified Instrument",
      classificationName: args.classificationName || matchedCls?.classification || null,
      workState: args.workState || null,
      employmentType: args.employmentType || "casual",
      rateMode: "negotiated_flat_rate",
      contractHourlyRate: Number(args.enteredFlatRate) || 0,
      rateStatutoryBasis: args.rateStatutoryBasis || "exclusive",
      statutoryRatePct: Number(args.statutoryRatePct) || 12,
      casualLoadingIncluded: String(args.employmentType || "").toLowerCase() === "casual",
      casualLoadingPct: Number(args.casualLoadingPct ?? 25),
      awardBaseHourlyRate:
        Number(args.awardBaseHourlyRate) ||
        Number(matchedCls?.calculatedRate || matchedCls?.baseRate || 0),
      allowancePerHour: Number(args.allowancePerHour) || 0,
      ordinaryDailyLimit: Number(args.ordinaryDailyLimit) || 7.6,
      otFirstHours: Number(args.otFirstHours) || 2,
      includeShiftPremium: Boolean(args.includeShiftPremium),
      penalties,
      basePayRateId: matchedCls?.basePayRateId ?? null,
      ...holidays,
      awardRatesVerified: Boolean(awardDetail?.award?.ratesVerified),
      awardRulesVerified: Boolean(adminRule?.isVerified) || awardDetail?.award?.rulesStatus === "approved",
      adminRule,
      shifts: args.shifts,
    });
  },
};
