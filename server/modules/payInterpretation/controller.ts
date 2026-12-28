/** Request handlers; the URLs and access checks are in routes.ts. */
import type { Response } from "express";
import { sendError, sendFailure } from "../../lib/result";
import { handle } from "../../middleware/errorHandler";
import { upsertPayInterpretationRuleSchema } from "../../../shared/payInterpretation";
import { payInterpretationService } from "./service";
import { resolveInterpretationAccess, type InterpretationAccess } from "./authorize";
import { isAuAwardsEnabled, isPayInterpretationEnabled } from "../../lib/featureFlags";
import { payInterpretationRepository } from "./repository";
import { getRegisteredPayInterpreters } from "./registry";

/**
 * Resolves the caller's access, or answers and returns null. Every route goes through
 * it: 404 while the feature is off, 401 / 403 / 404 from `resolveInterpretationAccess`.
 */
async function accessOrRespond(
  req: any,
  res: Response,
  opts: { alsoWithAwards?: boolean } = {},
): Promise<InterpretationAccess | null> {
  // The rate checker preview and the per-award rules belong to the awards library too.
  const enabled = isPayInterpretationEnabled() || (opts.alsoWithAwards === true && isAuAwardsEnabled());
  if (!enabled) {
    sendError(res, 404, { message: "Not found" });
    return null;
  }
  const result = await resolveInterpretationAccess(req.user);
  if (!result.allowed) {
    sendFailure(res, result);
    return null;
  }
  return result.access;
}

// List registered country engines (supports multi-country extensibility)
export const listEngines = handle("Failed to load the pay engines", async (req, res) => {
  const access = await accessOrRespond(req, res);
  if (!access) return;
  const engines = getRegisteredPayInterpreters().map((p) => ({
    countryCode: p.countryCode,
    engineKey: p.engineKey,
    displayName: p.displayName,
  }));
  res.json({ engines });
});

// Batch queue with KPIs & filters (designed for 15-20+ timesheets)
export const listInterpretations = handle("Failed to load pay interpretations", async (req, res) => {
  const access = await accessOrRespond(req, res);
  if (!access) return;
  const q = req.query ?? {};
  const data = await payInterpretationService.listQueue(
    {
      status: q.status ? String(q.status) : undefined,
      payrollStatus: q.payrollStatus ? String(q.payrollStatus) : undefined,
      countryCode: q.countryCode ? String(q.countryCode) : undefined,
      search: q.search ? String(q.search) : undefined,
      onlyIssues: q.onlyIssues === "true",
      page: q.page ? Number(q.page) : 1,
      pageSize: q.pageSize ? Number(q.pageSize) : 25,
    },
    access,
  );
  res.json(data);
});

// Payroll-ready CSV export of confirmed pay lines
export const exportPayrollCsv = handle("Failed to export payroll CSV", async (req, res) => {
  const access = await accessOrRespond(req, res);
  if (!access) return;
  const csv = await payInterpretationService.exportPayrollCsv(
    { countryCode: req.query?.countryCode ? String(req.query.countryCode) : undefined },
    access,
  );
  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="payroll-ready-lines-${stamp}.csv"`,
  );
  res.send(csv);
});

// Preview scenario using the real Phase 3 Award/EBA model (used by Negotiated Rate Work Pattern Checker)
export const previewScenario = handle("Failed to calculate award interpretation preview", async (req, res) => {
  const access = await accessOrRespond(req, res, { alsoWithAwards: true });
  if (!access) return;
  const result = await payInterpretationService.previewAuScenario(req.body ?? {});
  res.json(result);
});

// Get or auto-run interpretation for a specific timesheet
export const getForTimesheet = handle("Failed to load interpretation", async (req, res) => {
  const access = await accessOrRespond(req, res);
  if (!access) return;
  const detail = await payInterpretationService.getOrRunForTimesheet(
    req.params.timesheetId,
    access,
  );
  if (!detail) return sendError(res, 404, { message: "Interpretation not found" });
  res.json(detail);
});

// Explicitly run / re-run engine for a timesheet
export const runForTimesheet = handle("Failed to run pay interpretation", async (req, res) => {
  const access = await accessOrRespond(req, res);
  if (!access) return;
  const detail = await payInterpretationService.runForTimesheet(
    req.params.timesheetId,
    access,
  );
  res.json(detail);
});

// Bulk confirm clean interpretations (shortfalls & incomplete rules are automatically skipped)
export const bulkConfirm = handle("Bulk confirmation failed", async (req, res) => {
  const access = await accessOrRespond(req, res);
  if (!access) return;
  const ids = Array.isArray(req.body?.interpretationIds)
    ? req.body.interpretationIds.map(String)
    : [];
  if (!ids.length) {
    return sendError(res, 400, { message: "Select at least one interpretation to confirm." });
  }
  const result = await payInterpretationService.bulkConfirmClean(ids, access);
  res.json(result);
});

// Get single interpretation detail + timesheet entries
export const getInterpretation = handle("Failed to load interpretation", async (req, res) => {
  const access = await accessOrRespond(req, res);
  if (!access) return;
  const detail = await payInterpretationService.getDetailById(req.params.id, access);
  if (!detail) return sendError(res, 404, { message: "Interpretation not found" });
  res.json(detail);
});

// Save manual overrides / edits to interpreted lines
export const overrideLines = handle("Failed to save overrides", async (req, res) => {
  const access = await accessOrRespond(req, res);
  if (!access) return;
  const updated = await payInterpretationService.saveOverrides(
    req.params.id,
    req.body,
    access,
  );
  res.json(updated);
});

// Reset overrides back to fresh engine calculation
export const resetInterpretation = handle("Failed to reset interpretation", async (req, res) => {
  const access = await accessOrRespond(req, res);
  if (!access) return;
  const reset = await payInterpretationService.resetToEngine(req.params.id, access);
  res.json(reset);
});

// Confirm single interpretation → marks Payroll-Ready & releases held auto-invoices
export const confirmInterpretation = handle("Failed to confirm interpretation", async (req, res) => {
  const access = await accessOrRespond(req, res);
  if (!access) return;
  const confirmed = await payInterpretationService.confirmAndRelease(req.params.id, access);
  res.json(confirmed);
});

// ── Admin-configurable Pay Interpretation Rules ────────────────────────────
export const listRules = handle("Failed to load interpretation rules", async (req, res) => {
  const access = await accessOrRespond(req, res, { alsoWithAwards: true });
  if (!access) return;
  const rules = await payInterpretationRepository.listRules({
    countryCode: req.query?.countryCode ? String(req.query.countryCode) : undefined,
    instrumentCode: req.query?.instrumentCode ? String(req.query.instrumentCode) : undefined,
  });
  res.json({ rules });
});

export const saveRule = handle("Failed to save interpretation rule", async (req, res) => {
  const access = await accessOrRespond(req, res, { alsoWithAwards: true });
  if (!access) return;
  if (!access.canEditRules) {
    return sendError(res, 403, { message: "Only SDP administrators can edit interpretation rules" });
  }
  const parsed = upsertPayInterpretationRuleSchema.parse(req.body ?? {});
  const rule = await payInterpretationRepository.upsertRule(parsed, access.userId);
  res.json({ rule });
});

export const deleteRule = handle("Failed to delete interpretation rule", async (req, res) => {
  const access = await accessOrRespond(req, res, { alsoWithAwards: true });
  if (!access) return;
  if (!access.canEditRules) {
    return sendError(res, 403, { message: "Only SDP administrators can delete interpretation rules" });
  }
  const deleted = await payInterpretationRepository.deleteRule(req.params.id);
  if (!deleted) return sendError(res, 404, { message: "Rule not found" });
  res.json({ ok: true });
});
