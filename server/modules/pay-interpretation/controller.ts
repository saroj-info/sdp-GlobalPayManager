import type { Express, RequestHandler } from "express";
import { upsertPayInterpretationRuleSchema } from "../../../shared/payInterpretation";
import { payInterpretationService, type InterpretationAuthUser } from "./service";
import { payInterpretationRepository } from "./repository";
import { getRegisteredPayInterpreters } from "./registry";

function extractUser(req: any): InterpretationAuthUser | null {
  const u = req.user;
  if (!u?.id) return null;
  return {
    id: u.id,
    userType: u.userType,
    sdpRole: u.sdpRole ?? null,
    businessId: u.businessId ?? null,
  };
}

function canReviewInterpretations(user: InterpretationAuthUser): boolean {
  return user.userType === "sdp" || user.userType === "admin" || user.userType === "business" || Boolean(user.sdpRole);
}

export function registerPayInterpretationRoutes(
  app: Express,
  authMiddleware: RequestHandler,
): void {
  // List registered country engines (supports multi-country extensibility)
  app.get("/api/pay-interpretations/engines", authMiddleware, async (_req: any, res) => {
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
      const user = extractUser(req);
      if (!user) return res.status(401).json({ message: "Unauthorized" });
      if (!canReviewInterpretations(user)) {
        return res.status(403).json({ message: "Access denied" });
      }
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
        user,
      );
      res.json(data);
    } catch (err: any) {
      console.error("[pay-interpretation] list error:", err);
      res.status(500).json({ message: err?.message || "Failed to load pay interpretations" });
    }
  });

  // Payroll-ready CSV export of confirmed pay lines
  app.get("/api/pay-interpretations/export/payroll-csv", authMiddleware, async (req: any, res) => {
    try {
      const user = extractUser(req);
      if (!user) return res.status(401).json({ message: "Unauthorized" });
      if (!canReviewInterpretations(user)) {
        return res.status(403).json({ message: "Access denied" });
      }
      const csv = await payInterpretationService.exportPayrollCsv(
        { countryCode: req.query?.countryCode ? String(req.query.countryCode) : undefined },
        user,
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
      res.status(500).json({ message: err?.message || "Failed to export payroll CSV" });
    }
  });

  // Preview scenario using the real Phase 3 Award/EBA model (used by Negotiated Rate Work Pattern Checker)
  app.post("/api/pay-interpretations/preview-scenario", authMiddleware, async (req: any, res) => {
    try {
      const user = extractUser(req);
      if (!user) return res.status(401).json({ message: "Unauthorized" });
      const result = await payInterpretationService.previewAuScenario(req.body ?? {});
      res.json(result);
    } catch (err: any) {
      console.error("[pay-interpretation] preview-scenario error:", err);
      res.status(400).json({ message: err?.message || "Failed to calculate award interpretation preview" });
    }
  });

  // Get or auto-run interpretation for a specific timesheet
  app.get("/api/pay-interpretations/timesheet/:timesheetId", authMiddleware, async (req: any, res) => {
    try {
      const user = extractUser(req);
      if (!user) return res.status(401).json({ message: "Unauthorized" });
      if (!canReviewInterpretations(user)) {
        return res.status(403).json({ message: "Access denied" });
      }
      const detail = await payInterpretationService.getOrRunForTimesheet(
        req.params.timesheetId,
        user,
      );
      if (!detail) return res.status(404).json({ message: "Interpretation not found" });
      res.json(detail);
    } catch (err: any) {
      const status = err?.message === "Forbidden" ? 403 : 400;
      res.status(status).json({ message: err?.message || "Failed to load interpretation" });
    }
  });

  // Explicitly run / re-run engine for a timesheet
  app.post("/api/pay-interpretations/timesheet/:timesheetId/run", authMiddleware, async (req: any, res) => {
    try {
      const user = extractUser(req);
      if (!user) return res.status(401).json({ message: "Unauthorized" });
      if (!canReviewInterpretations(user)) {
        return res.status(403).json({ message: "Access denied" });
      }
      const detail = await payInterpretationService.runForTimesheet(
        req.params.timesheetId,
        user,
      );
      res.json(detail);
    } catch (err: any) {
      res.status(400).json({ message: err?.message || "Failed to run pay interpretation" });
    }
  });

  // Bulk confirm clean interpretations (shortfalls & incomplete rules are automatically skipped)
  app.post("/api/pay-interpretations/bulk-confirm", authMiddleware, async (req: any, res) => {
    try {
      const user = extractUser(req);
      if (!user) return res.status(401).json({ message: "Unauthorized" });
      if (!canReviewInterpretations(user)) {
        return res.status(403).json({ message: "Access denied" });
      }
      const ids = Array.isArray(req.body?.interpretationIds)
        ? req.body.interpretationIds.map(String)
        : [];
      if (!ids.length) {
        return res.status(400).json({ message: "Select at least one interpretation to confirm." });
      }
      const result = await payInterpretationService.bulkConfirmClean(ids, user);
      res.json(result);
    } catch (err: any) {
      console.error("[pay-interpretation] bulk-confirm error:", err);
      res.status(500).json({ message: err?.message || "Bulk confirmation failed" });
    }
  });

  // Get single interpretation detail + timesheet entries
  app.get("/api/pay-interpretations/:id", authMiddleware, async (req: any, res) => {
    try {
      const user = extractUser(req);
      if (!user) return res.status(401).json({ message: "Unauthorized" });
      if (!canReviewInterpretations(user)) {
        return res.status(403).json({ message: "Access denied" });
      }
      const detail = await payInterpretationService.getDetailById(req.params.id, user);
      if (!detail) return res.status(404).json({ message: "Interpretation not found" });
      res.json(detail);
    } catch (err: any) {
      const status = err?.message === "Forbidden" ? 403 : 500;
      res.status(status).json({ message: err?.message || "Failed to load interpretation" });
    }
  });

  // Save manual overrides / edits to interpreted lines
  app.put("/api/pay-interpretations/:id/lines", authMiddleware, async (req: any, res) => {
    try {
      const user = extractUser(req);
      if (!user) return res.status(401).json({ message: "Unauthorized" });
      if (!canReviewInterpretations(user)) {
        return res.status(403).json({ message: "Access denied" });
      }
      const updated = await payInterpretationService.saveOverrides(
        req.params.id,
        req.body,
        user,
      );
      res.json(updated);
    } catch (err: any) {
      const status = err?.message === "Forbidden" ? 403 : 400;
      res.status(status).json({ message: err?.message || "Failed to save overrides" });
    }
  });

  // Reset overrides back to fresh engine calculation
  app.post("/api/pay-interpretations/:id/reset", authMiddleware, async (req: any, res) => {
    try {
      const user = extractUser(req);
      if (!user) return res.status(401).json({ message: "Unauthorized" });
      if (!canReviewInterpretations(user)) {
        return res.status(403).json({ message: "Access denied" });
      }
      const reset = await payInterpretationService.resetToEngine(req.params.id, user);
      res.json(reset);
    } catch (err: any) {
      res.status(400).json({ message: err?.message || "Failed to reset interpretation" });
    }
  });

  // Confirm single interpretation → marks Payroll-Ready & releases held auto-invoices
  app.post("/api/pay-interpretations/:id/confirm", authMiddleware, async (req: any, res) => {
    try {
      const user = extractUser(req);
      if (!user) return res.status(401).json({ message: "Unauthorized" });
      if (!canReviewInterpretations(user)) {
        return res.status(403).json({ message: "Access denied" });
      }
      const confirmed = await payInterpretationService.confirmAndRelease(req.params.id, user);
      res.json(confirmed);
    } catch (err: any) {
      const status = err?.message === "Forbidden" ? 403 : 400;
      res.status(status).json({ message: err?.message || "Failed to confirm interpretation" });
    }
  });

  // ── Admin-configurable Pay Interpretation Rules ────────────────────────────

  app.get("/api/pay-interpretation-rules", authMiddleware, async (req: any, res) => {
    try {
      const user = extractUser(req);
      if (!user) return res.status(401).json({ message: "Unauthorized" });
      const rules = await payInterpretationRepository.listRules({
        countryCode: req.query?.countryCode ? String(req.query.countryCode) : undefined,
        instrumentCode: req.query?.instrumentCode ? String(req.query.instrumentCode) : undefined,
      });
      res.json({ rules });
    } catch (err: any) {
      console.error("[pay-interpretation-rules] list error:", err);
      res.status(500).json({ message: err?.message || "Failed to load interpretation rules" });
    }
  });

  app.put("/api/pay-interpretation-rules", authMiddleware, async (req: any, res) => {
    try {
      const user = extractUser(req);
      if (!user) return res.status(401).json({ message: "Unauthorized" });
      if (user.userType !== "sdp" && user.userType !== "admin" && !user.sdpRole) {
        return res.status(403).json({ message: "Only SDP administrators can edit interpretation rules" });
      }
      const parsed = upsertPayInterpretationRuleSchema.parse(req.body ?? {});
      const rule = await payInterpretationRepository.upsertRule(parsed, user.id);
      res.json({ rule });
    } catch (err: any) {
      console.error("[pay-interpretation-rules] upsert error:", err);
      res.status(400).json({ message: err?.message || "Failed to save interpretation rule" });
    }
  });

  app.delete("/api/pay-interpretation-rules/:id", authMiddleware, async (req: any, res) => {
    try {
      const user = extractUser(req);
      if (!user) return res.status(401).json({ message: "Unauthorized" });
      if (user.userType !== "sdp" && user.userType !== "admin" && !user.sdpRole) {
        return res.status(403).json({ message: "Only SDP administrators can delete interpretation rules" });
      }
      const deleted = await payInterpretationRepository.deleteRule(req.params.id);
      if (!deleted) return res.status(404).json({ message: "Rule not found" });
      res.json({ ok: true });
    } catch (err: any) {
      console.error("[pay-interpretation-rules] delete error:", err);
      res.status(500).json({ message: err?.message || "Failed to delete interpretation rule" });
    }
  });
}
