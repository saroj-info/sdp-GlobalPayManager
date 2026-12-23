import { clientErrorMessage } from "../../lib/dbError";
import type { Express, RequestHandler, Response } from "express";
import { upsertPayInterpretationRuleSchema } from "../../../shared/payInterpretation";
import { payInterpretationService } from "./service";
import { resolveInterpretationAccess, type InterpretationAccess } from "./authorize";
import { isAuAwardsEnabled, isPayInterpretationEnabled } from "../../featureFlags";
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
    res.status(404).json({ message: "Not found" });
    return null;
  }
  const result = await resolveInterpretationAccess(req.user);
  if (!result.allowed) {
    res.status(result.status).json({ message: result.message });
    return null;
  }
  return result.access;
}

function errorStatus(err: any, fallback: number): number {
  return err?.message === "Forbidden" ? 403 : fallback;
}

export function registerPayInterpretationRoutes(
  app: Express,
  authMiddleware: RequestHandler,
): void {
  // List registered country engines (supports multi-country extensibility)
  app.get("/api/pay-interpretations/engines", authMiddleware, async (req: any, res) => {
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
  app.get("/api/pay-interpretations", authMiddleware, async (req: any, res) => {
    try {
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
    } catch (err: any) {
      console.error("[pay-interpretation] list error:", err);
      res.status(500).json({ message: clientErrorMessage(err, "Failed to load pay interpretations") });
    }
  });

  // Payroll-ready CSV export of confirmed pay lines
  app.get("/api/pay-interpretations/export/payroll-csv", authMiddleware, async (req: any, res) => {
    try {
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
    } catch (err: any) {
      console.error("[pay-interpretation] export error:", err);
      res.status(500).json({ message: clientErrorMessage(err, "Failed to export payroll CSV") });
    }
  });

  // Preview scenario using the real Phase 3 Award/EBA model (used by Negotiated Rate Work Pattern Checker)
  app.post("/api/pay-interpretations/preview-scenario", authMiddleware, async (req: any, res) => {
    try {
      const access = await accessOrRespond(req, res, { alsoWithAwards: true });
      if (!access) return;
      const result = await payInterpretationService.previewAuScenario(req.body ?? {});
      res.json(result);
    } catch (err: any) {
      console.error("[pay-interpretation] preview-scenario error:", err);
      res.status(400).json({ message: clientErrorMessage(err, "Failed to calculate award interpretation preview") });
    }
  });

  // Get or auto-run interpretation for a specific timesheet
  app.get("/api/pay-interpretations/timesheet/:timesheetId", authMiddleware, async (req: any, res) => {
    try {
      const access = await accessOrRespond(req, res);
      if (!access) return;
      const detail = await payInterpretationService.getOrRunForTimesheet(
        req.params.timesheetId,
        access,
      );
      if (!detail) return res.status(404).json({ message: "Interpretation not found" });
      res.json(detail);
    } catch (err: any) {
      const status = errorStatus(err, 400);
      res.status(status).json({ message: clientErrorMessage(err, "Failed to load interpretation") });
    }
  });

  // Explicitly run / re-run engine for a timesheet
  app.post("/api/pay-interpretations/timesheet/:timesheetId/run", authMiddleware, async (req: any, res) => {
    try {
      const access = await accessOrRespond(req, res);
      if (!access) return;
      const detail = await payInterpretationService.runForTimesheet(
        req.params.timesheetId,
        access,
      );
      res.json(detail);
    } catch (err: any) {
      res.status(errorStatus(err, 400)).json({ message: clientErrorMessage(err, "Failed to run pay interpretation") });
    }
  });

  // Bulk confirm clean interpretations (shortfalls & incomplete rules are automatically skipped)
  app.post("/api/pay-interpretations/bulk-confirm", authMiddleware, async (req: any, res) => {
    try {
      const access = await accessOrRespond(req, res);
      if (!access) return;
      const ids = Array.isArray(req.body?.interpretationIds)
        ? req.body.interpretationIds.map(String)
        : [];
      if (!ids.length) {
        return res.status(400).json({ message: "Select at least one interpretation to confirm." });
      }
      const result = await payInterpretationService.bulkConfirmClean(ids, access);
      res.json(result);
    } catch (err: any) {
      console.error("[pay-interpretation] bulk-confirm error:", err);
      res.status(500).json({ message: clientErrorMessage(err, "Bulk confirmation failed") });
    }
  });

  // Get single interpretation detail + timesheet entries
  app.get("/api/pay-interpretations/:id", authMiddleware, async (req: any, res) => {
    try {
      const access = await accessOrRespond(req, res);
      if (!access) return;
      const detail = await payInterpretationService.getDetailById(req.params.id, access);
      if (!detail) return res.status(404).json({ message: "Interpretation not found" });
      res.json(detail);
    } catch (err: any) {
      const status = errorStatus(err, 500);
      res.status(status).json({ message: clientErrorMessage(err, "Failed to load interpretation") });
    }
  });

  // Save manual overrides / edits to interpreted lines
  app.put("/api/pay-interpretations/:id/lines", authMiddleware, async (req: any, res) => {
    try {
      const access = await accessOrRespond(req, res);
      if (!access) return;
      const updated = await payInterpretationService.saveOverrides(
        req.params.id,
        req.body,
        access,
      );
      res.json(updated);
    } catch (err: any) {
      const status = errorStatus(err, 400);
      res.status(status).json({ message: clientErrorMessage(err, "Failed to save overrides") });
    }
  });

  // Reset overrides back to fresh engine calculation
  app.post("/api/pay-interpretations/:id/reset", authMiddleware, async (req: any, res) => {
    try {
      const access = await accessOrRespond(req, res);
      if (!access) return;
      const reset = await payInterpretationService.resetToEngine(req.params.id, access);
      res.json(reset);
    } catch (err: any) {
      res.status(errorStatus(err, 400)).json({ message: clientErrorMessage(err, "Failed to reset interpretation") });
    }
  });

  // Confirm single interpretation → marks Payroll-Ready & releases held auto-invoices
  app.post("/api/pay-interpretations/:id/confirm", authMiddleware, async (req: any, res) => {
    try {
      const access = await accessOrRespond(req, res);
      if (!access) return;
      const confirmed = await payInterpretationService.confirmAndRelease(req.params.id, access);
      res.json(confirmed);
    } catch (err: any) {
      const status = errorStatus(err, 400);
      res.status(status).json({ message: clientErrorMessage(err, "Failed to confirm interpretation") });
    }
  });

  // ── Admin-configurable Pay Interpretation Rules ────────────────────────────

  app.get("/api/pay-interpretation-rules", authMiddleware, async (req: any, res) => {
    try {
      const access = await accessOrRespond(req, res, { alsoWithAwards: true });
      if (!access) return;
      const rules = await payInterpretationRepository.listRules({
        countryCode: req.query?.countryCode ? String(req.query.countryCode) : undefined,
        instrumentCode: req.query?.instrumentCode ? String(req.query.instrumentCode) : undefined,
      });
      res.json({ rules });
    } catch (err: any) {
      console.error("[pay-interpretation-rules] list error:", err);
      res.status(500).json({ message: clientErrorMessage(err, "Failed to load interpretation rules") });
    }
  });

  app.put("/api/pay-interpretation-rules", authMiddleware, async (req: any, res) => {
    try {
      const access = await accessOrRespond(req, res, { alsoWithAwards: true });
      if (!access) return;
      if (!access.canEditRules) {
        return res.status(403).json({ message: "Only SDP administrators can edit interpretation rules" });
      }
      const parsed = upsertPayInterpretationRuleSchema.parse(req.body ?? {});
      const rule = await payInterpretationRepository.upsertRule(parsed, access.userId);
      res.json({ rule });
    } catch (err: any) {
      console.error("[pay-interpretation-rules] upsert error:", err);
      res.status(400).json({ message: clientErrorMessage(err, "Failed to save interpretation rule") });
    }
  });

  app.delete("/api/pay-interpretation-rules/:id", authMiddleware, async (req: any, res) => {
    try {
      const access = await accessOrRespond(req, res, { alsoWithAwards: true });
      if (!access) return;
      if (!access.canEditRules) {
        return res.status(403).json({ message: "Only SDP administrators can delete interpretation rules" });
      }
      const deleted = await payInterpretationRepository.deleteRule(req.params.id);
      if (!deleted) return res.status(404).json({ message: "Rule not found" });
      res.json({ ok: true });
    } catch (err: any) {
      console.error("[pay-interpretation-rules] delete error:", err);
      res.status(500).json({ message: clientErrorMessage(err, "Failed to delete interpretation rule") });
    }
  });
}
