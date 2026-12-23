/**
 * HTTP routes for Phase 1: Australian FWC Modern Awards Sync & Public Holidays.
 *
 * Admin routes (SDP roles):
 *   GET    /api/admin/au-awards/summary
 *   GET    /api/admin/au-awards
 *   GET    /api/admin/au-awards/:code/details
 *   POST   /api/admin/au-awards/sync-catalog
 *   POST   /api/admin/au-awards/:code/sync
 *   POST   /api/admin/au-awards/refresh-synced
 *   PATCH  /api/admin/au-awards/:code/verify
 *
 *   GET    /api/admin/public-holidays
 *   POST   /api/admin/public-holidays
 *   PUT    /api/admin/public-holidays/:id
 *   DELETE /api/admin/public-holidays/:id
 *   POST   /api/admin/public-holidays/seed-au
 *   PATCH  /api/admin/public-holidays/verify-bulk
 *
 * Authenticated read routes (for Phase 2/3 contract setup & timesheet checks):
 *   GET    /api/au-awards
 *   GET    /api/au-awards/:code/details
 *   GET    /api/public-holidays
 */
import { clientErrorMessage } from "../../lib/dbError";
import type { Express, RequestHandler } from "express";
import { ZodError } from "zod";
import { auAwardsService, AwardInUseError } from "./service";
import { auAwardsRepository } from "./repository";
import { storage } from "../../storage";

function authUser(req: any) {
  return {
    id: String(req.user?.id ?? ""),
    userType: String(req.user?.userType ?? ""),
    sdpRole: req.user?.sdpRole ?? null,
    accessibleBusinessIds: req.user?.accessibleBusinessIds ?? [],
  };
}

/** The contract assessment routes also serve the employing business, on its own contracts. */
async function assessmentUser(req: any) {
  const user = authUser(req);
  const business =
    user.userType === "business_user" ? await storage.getPrimaryBusinessForUser(user.id) : undefined;
  return { ...user, businessId: business?.id ?? null };
}

function handleRouteError(res: any, label: string, err: any) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      message: err.errors[0]?.message || "Invalid input",
      errors: err.errors,
    });
  }
  if (err instanceof AwardInUseError) {
    return res.status(409).json({ message: err.message, code: err.code });
  }
  const msg = clientErrorMessage(err, "Something went wrong. Please try again.");
  const status =
    /not found/i.test(msg) ? 404 : /invalid|expected format|required/i.test(msg) ? 400 : 500;
  if (status === 500) {
    console.error(`[au-awards] ${label} failed:`, err?.message ?? String(err));
  }
  return res.status(status).json({ message: msg });
}

export function registerAuAwardsRoutes(
  app: Express,
  authMiddleware: RequestHandler,
  requireSdp: RequestHandler,
  requireAdmin: RequestHandler,
): void {
  // ── Admin FWC Awards ───────────────────────────────────────────────────────

  app.get("/api/admin/au-awards/summary", authMiddleware, requireSdp, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      return res.json(await auAwardsService.getSummary());
    } catch (err) {
      return handleRouteError(res, "summary", err);
    }
  });

  app.get("/api/admin/au-awards", authMiddleware, requireSdp, async (req: any, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const search = typeof req.query.search === "string" ? req.query.search : undefined;
      const filterRaw = typeof req.query.filter === "string" ? req.query.filter : "all";
      const filter =
        filterRaw === "synced" ||
        filterRaw === "verified" ||
        filterRaw === "modern_award" ||
        filterRaw === "eba"
          ? filterRaw
          : "all";
      const awards = await auAwardsService.listAwards({ search, filter });
      return res.json({ awards });
    } catch (err) {
      return handleRouteError(res, "list", err);
    }
  });

  app.get("/api/admin/au-awards/:code/details", authMiddleware, requireSdp, async (req: any, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const fy = typeof req.query.financialYear === "string" ? req.query.financialYear : undefined;
      const details = await auAwardsService.getAwardDetails(req.params.code, fy);
      if (!details.award) {
        return res.status(404).json({ message: `Award ${req.params.code} not found` });
      }
      return res.json(details);
    } catch (err) {
      return handleRouteError(res, "details", err);
    }
  });

  app.post("/api/admin/au-awards/sync-catalog", authMiddleware, requireAdmin, async (req: any, res) => {
    try {
      const result = await auAwardsService.syncCatalog(authUser(req));
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, "sync-catalog", err);
    }
  });

  app.post("/api/admin/au-awards/:code/sync", authMiddleware, requireAdmin, async (req: any, res) => {
    try {
      const financialYear =
        typeof req.body?.financialYear === "string" ? req.body.financialYear : undefined;
      const includeNonAdult = Boolean(req.body?.includeNonAdult);
      const result = await auAwardsService.syncAward(authUser(req), req.params.code, {
        financialYear,
        includeNonAdult,
      });
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, "sync-award", err);
    }
  });

  app.post("/api/admin/au-awards/refresh-synced", authMiddleware, requireAdmin, async (req: any, res) => {
    try {
      const financialYear =
        typeof req.body?.financialYear === "string" ? req.body.financialYear : undefined;
      const result = await auAwardsService.refreshSyncedAwardsForYear(
        authUser(req),
        financialYear,
      );
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, "refresh-synced", err);
    }
  });

  app.patch("/api/admin/au-awards/:code/verify", authMiddleware, requireAdmin, async (req: any, res) => {
    try {
      const verified = Boolean(req.body?.verified);
      const updated = await auAwardsService.verifyAwardRates(
        authUser(req),
        req.params.code,
        verified,
      );
      return res.json({ award: updated });
    } catch (err) {
      return handleRouteError(res, "verify-award", err);
    }
  });

  // ── Admin Custom Enterprise Agreements (EBAs) ──────────────────────────────

  app.post("/api/admin/au-awards/eba", authMiddleware, requireAdmin, async (req: any, res) => {
    try {
      const eba = await auAwardsService.createEba(req.body);
      return res.status(201).json({ award: eba });
    } catch (err) {
      return handleRouteError(res, "create-eba", err);
    }
  });

  app.put("/api/admin/au-awards/eba/:code", authMiddleware, requireAdmin, async (req: any, res) => {
    try {
      const eba = await auAwardsService.updateEba(req.params.code, req.body);
      return res.json({ award: eba });
    } catch (err) {
      return handleRouteError(res, "update-eba", err);
    }
  });

  app.delete("/api/admin/au-awards/eba/:code", authMiddleware, requireAdmin, async (req: any, res) => {
    try {
      const result = await auAwardsService.deleteEba(req.params.code);
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, "delete-eba", err);
    }
  });

  app.post("/api/admin/au-awards/eba/:code/classifications", authMiddleware, requireAdmin, async (req: any, res) => {
    try {
      const row = await auAwardsService.addEbaClassification(req.params.code, req.body);
      return res.status(201).json({ classification: row });
    } catch (err) {
      return handleRouteError(res, "add-eba-classification", err);
    }
  });

  app.delete("/api/admin/au-awards/eba/:code/classifications/:id", authMiddleware, requireAdmin, async (req: any, res) => {
    try {
      return res.json(await auAwardsService.deleteEbaClassification(req.params.code, req.params.id));
    } catch (err) {
      return handleRouteError(res, "delete-eba-classification", err);
    }
  });

  app.post("/api/admin/au-awards/eba/:code/penalties", authMiddleware, requireAdmin, async (req: any, res) => {
    try {
      const row = await auAwardsService.addEbaPenalty(req.params.code, req.body);
      return res.status(201).json({ penalty: row });
    } catch (err) {
      return handleRouteError(res, "add-eba-penalty", err);
    }
  });

  app.delete("/api/admin/au-awards/eba/:code/penalties/:id", authMiddleware, requireAdmin, async (req: any, res) => {
    try {
      return res.json(await auAwardsService.deleteEbaPenalty(req.params.code, req.params.id));
    } catch (err) {
      return handleRouteError(res, "delete-eba-penalty", err);
    }
  });

  app.post("/api/admin/au-awards/eba/:code/allowances", authMiddleware, requireAdmin, async (req: any, res) => {
    try {
      const row = await auAwardsService.addEbaAllowance(req.params.code, req.body);
      return res.status(201).json({ allowance: row });
    } catch (err) {
      return handleRouteError(res, "add-eba-allowance", err);
    }
  });

  app.delete("/api/admin/au-awards/eba/:code/allowances/:id", authMiddleware, requireAdmin, async (req: any, res) => {
    try {
      return res.json(await auAwardsService.deleteEbaAllowance(req.params.code, req.params.id));
    } catch (err) {
      return handleRouteError(res, "delete-eba-allowance", err);
    }
  });

  // ── Admin Public Holidays ──────────────────────────────────────────────────

  app.get("/api/admin/public-holidays", authMiddleware, requireSdp, async (req: any, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const holidays = await auAwardsService.listPublicHolidays({
        countryCode: typeof req.query.countryCode === "string" ? req.query.countryCode : "AU",
        jurisdiction: typeof req.query.jurisdiction === "string" ? req.query.jurisdiction : undefined,
        financialYear: typeof req.query.financialYear === "string" ? req.query.financialYear : undefined,
        year: typeof req.query.year === "string" ? req.query.year : undefined,
        search: typeof req.query.search === "string" ? req.query.search : undefined,
      });
      return res.json({ holidays });
    } catch (err) {
      return handleRouteError(res, "list-holidays", err);
    }
  });

  app.post("/api/admin/public-holidays", authMiddleware, requireAdmin, async (req: any, res) => {
    try {
      const holiday = await auAwardsService.createPublicHoliday(authUser(req), req.body);
      return res.status(201).json({ holiday });
    } catch (err) {
      return handleRouteError(res, "create-holiday", err);
    }
  });

  app.put("/api/admin/public-holidays/:id", authMiddleware, requireAdmin, async (req: any, res) => {
    try {
      const holiday = await auAwardsService.updatePublicHoliday(
        authUser(req),
        req.params.id,
        req.body,
      );
      return res.json({ holiday });
    } catch (err) {
      return handleRouteError(res, "update-holiday", err);
    }
  });

  app.delete("/api/admin/public-holidays/:id", authMiddleware, requireAdmin, async (req: any, res) => {
    try {
      const result = await auAwardsService.deletePublicHoliday(req.params.id);
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, "delete-holiday", err);
    }
  });

  app.post("/api/admin/public-holidays/seed-au", authMiddleware, requireAdmin, async (req: any, res) => {
    try {
      const result = await auAwardsService.seedAuPublicHolidays(authUser(req));
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, "seed-holidays", err);
    }
  });

  app.patch("/api/admin/public-holidays/verify-bulk", authMiddleware, requireAdmin, async (req: any, res) => {
    try {
      const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
      const verified = Boolean(req.body?.verified);
      const result = await auAwardsService.verifyPublicHolidaysBulk(
        authUser(req),
        ids,
        verified,
      );
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, "verify-holidays-bulk", err);
    }
  });

  // ── Authenticated read endpoints (used by Phase 2/3 contracts & timesheets) ─

  app.get("/api/au-awards", authMiddleware, async (req: any, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const search = typeof req.query.search === "string" ? req.query.search : undefined;
      const filter = req.query.syncedOnly === "true" ? "synced" : "all";
      const awards = await auAwardsService.listAwards({ search, filter });
      return res.json({ awards });
    } catch (err) {
      return handleRouteError(res, "auth-list-awards", err);
    }
  });

  app.get("/api/au-awards/:code/details", authMiddleware, async (req: any, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const fy = typeof req.query.financialYear === "string" ? req.query.financialYear : undefined;
      const details = await auAwardsService.getAwardDetails(req.params.code, fy);
      if (!details.award) {
        return res.status(404).json({ message: `Award ${req.params.code} not found` });
      }
      return res.json(details);
    } catch (err) {
      return handleRouteError(res, "auth-award-details", err);
    }
  });

  app.get("/api/public-holidays", authMiddleware, async (req: any, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const holidays = await auAwardsService.listPublicHolidays({
        countryCode: typeof req.query.countryCode === "string" ? req.query.countryCode : "AU",
        jurisdiction: typeof req.query.jurisdiction === "string" ? req.query.jurisdiction : undefined,
        financialYear: typeof req.query.financialYear === "string" ? req.query.financialYear : undefined,
        fromDate: typeof req.query.fromDate === "string" ? req.query.fromDate : undefined,
        toDate: typeof req.query.toDate === "string" ? req.query.toDate : undefined,
      });
      return res.json({ holidays });
    } catch (err) {
      return handleRouteError(res, "auth-list-holidays", err);
    }
  });

  // ── Phase 2: Pre-Engagement Negotiated Rate Compliance Checker per Contract ─

  app.get(
    "/api/contracts/:contractId/negotiated-rate-assessment",
    authMiddleware,
    async (req: any, res) => {
      res.setHeader("Cache-Control", "no-store");
      try {
        const result = await auAwardsService.getContractNegotiatedRateAssessment(
          await assessmentUser(req),
          req.params.contractId,
        );
        return res.json(result);
      } catch (err: any) {
        if (/access denied/i.test(err?.message ?? "")) {
          return res.status(403).json({ message: "Access denied" });
        }
        return handleRouteError(res, "get-nrc-assessment", err);
      }
    },
  );

  app.put(
    "/api/contracts/:contractId/negotiated-rate-assessment",
    authMiddleware,
    async (req: any, res) => {
      try {
        const result = await auAwardsService.saveContractNegotiatedRateAssessment(
          await assessmentUser(req),
          req.params.contractId,
          req.body,
        );
        return res.json(result);
      } catch (err: any) {
        if (/access denied/i.test(err?.message ?? "")) {
          return res.status(403).json({ message: "Access denied" });
        }
        return handleRouteError(res, "save-nrc-assessment", err);
      }
    },
  );

  app.patch(
    "/api/contracts/:contractId/negotiated-rate-assessment/review",
    authMiddleware,
    requireAdmin,
    async (req: any, res) => {
      try {
        const result = await auAwardsService.reviewContractNegotiatedRateAssessment(
          authUser(req),
          req.params.contractId,
          req.body,
        );
        return res.json(result);
      } catch (err) {
        return handleRouteError(res, "review-nrc-assessment", err);
      }
    },
  );

  // Reusable AU Work-Pattern / FIFO Roster Presets (award-aware intelligence)
  app.get("/api/au-awards/roster-presets", authMiddleware, async (req: any, res) => {
    try {
      const awardCode = typeof req.query.awardCode === "string" ? req.query.awardCode : null;
      const presets = await auAwardsRepository.listRosterPresets(awardCode);
      return res.json({ presets });
    } catch (err) {
      return handleRouteError(res, "list-roster-presets", err);
    }
  });

  app.post("/api/au-awards/roster-presets", authMiddleware, async (req: any, res) => {
    try {
      const user = authUser(req);
      const name = String(req.body?.name || "").trim();
      if (!name) return res.status(400).json({ message: "Preset name is required" });
      const patternShifts = Array.isArray(req.body?.patternShifts) ? req.body.patternShifts : [];
      if (patternShifts.length === 0) {
        return res.status(400).json({ message: "At least one day is required in the pattern" });
      }
      const workingCount = patternShifts.filter((s: any) => s.isWorking !== false).length;
      const offCount = patternShifts.length - workingCount;
      const preset = await auAwardsRepository.createRosterPreset({
        name: name.slice(0, 160),
        description: req.body?.description ? String(req.body.description).trim().slice(0, 300) : null,
        awardCode: req.body?.linkToAward && req.body?.awardCode
          ? String(req.body.awardCode).trim().toUpperCase()
          : null,
        payCycle: String(req.body?.payCycle || "Weekly").slice(0, 32),
        daysOn: workingCount,
        daysOff: offCount,
        ordinaryDailyLimit: String(Number(req.body?.ordinaryDailyLimit) || 7.6),
        patternShifts,
        usageCount: 1,
        isSystem: false,
        createdByUserId: user.id,
      });
      return res.status(201).json({ preset });
    } catch (err) {
      return handleRouteError(res, "create-roster-preset", err);
    }
  });

  app.post("/api/au-awards/roster-presets/:id/use", authMiddleware, async (req: any, res) => {
    try {
      await auAwardsRepository.incrementRosterPresetUsage(req.params.id);
      return res.json({ ok: true });
    } catch (err) {
      return handleRouteError(res, "use-roster-preset", err);
    }
  });
}
