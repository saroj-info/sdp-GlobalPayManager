/** Request handlers; the URLs and access checks are in routes.ts. */
import type { Request, Response } from "express";
import { clientErrorMessage } from "../../lib/dbError";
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

// ── Admin FWC Awards ───────────────────────────────────────────────────────
export async function getAwardsSummary(_req: Request, res: Response) {
  res.setHeader("Cache-Control", "no-store");
  try {
    return res.json(await auAwardsService.getSummary());
  } catch (err) {
    return handleRouteError(res, "summary", err);
  }
}

export async function listAdminAwards(req: any, res: Response) {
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
}

export async function getAdminAwardDetails(req: any, res: Response) {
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
}

export async function syncCatalog(req: any, res: Response) {
  try {
    const result = await auAwardsService.syncCatalog(authUser(req));
    return res.json(result);
  } catch (err) {
    return handleRouteError(res, "sync-catalog", err);
  }
}

export async function syncAward(req: any, res: Response) {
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
}

export async function refreshSyncedAwards(req: any, res: Response) {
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
}

export async function verifyAward(req: any, res: Response) {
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
}

// ── Admin Custom Enterprise Agreements (EBAs) ──────────────────────────────
export async function createEba(req: any, res: Response) {
  try {
    const eba = await auAwardsService.createEba(req.body);
    return res.status(201).json({ award: eba });
  } catch (err) {
    return handleRouteError(res, "create-eba", err);
  }
}

export async function updateEba(req: any, res: Response) {
  try {
    const eba = await auAwardsService.updateEba(req.params.code, req.body);
    return res.json({ award: eba });
  } catch (err) {
    return handleRouteError(res, "update-eba", err);
  }
}

export async function deleteEba(req: any, res: Response) {
  try {
    const result = await auAwardsService.deleteEba(req.params.code);
    return res.json(result);
  } catch (err) {
    return handleRouteError(res, "delete-eba", err);
  }
}

export async function addEbaClassification(req: any, res: Response) {
  try {
    const row = await auAwardsService.addEbaClassification(req.params.code, req.body);
    return res.status(201).json({ classification: row });
  } catch (err) {
    return handleRouteError(res, "add-eba-classification", err);
  }
}

export async function deleteEbaClassification(req: any, res: Response) {
  try {
    return res.json(await auAwardsService.deleteEbaClassification(req.params.code, req.params.id));
  } catch (err) {
    return handleRouteError(res, "delete-eba-classification", err);
  }
}

export async function addEbaPenalty(req: any, res: Response) {
  try {
    const row = await auAwardsService.addEbaPenalty(req.params.code, req.body);
    return res.status(201).json({ penalty: row });
  } catch (err) {
    return handleRouteError(res, "add-eba-penalty", err);
  }
}

export async function deleteEbaPenalty(req: any, res: Response) {
  try {
    return res.json(await auAwardsService.deleteEbaPenalty(req.params.code, req.params.id));
  } catch (err) {
    return handleRouteError(res, "delete-eba-penalty", err);
  }
}

export async function addEbaAllowance(req: any, res: Response) {
  try {
    const row = await auAwardsService.addEbaAllowance(req.params.code, req.body);
    return res.status(201).json({ allowance: row });
  } catch (err) {
    return handleRouteError(res, "add-eba-allowance", err);
  }
}

export async function deleteEbaAllowance(req: any, res: Response) {
  try {
    return res.json(await auAwardsService.deleteEbaAllowance(req.params.code, req.params.id));
  } catch (err) {
    return handleRouteError(res, "delete-eba-allowance", err);
  }
}

// ── Admin Public Holidays ──────────────────────────────────────────────────
export async function listAdminHolidays(req: any, res: Response) {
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
}

export async function createHoliday(req: any, res: Response) {
  try {
    const holiday = await auAwardsService.createPublicHoliday(authUser(req), req.body);
    return res.status(201).json({ holiday });
  } catch (err) {
    return handleRouteError(res, "create-holiday", err);
  }
}

export async function updateHoliday(req: any, res: Response) {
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
}

export async function deleteHoliday(req: any, res: Response) {
  try {
    const result = await auAwardsService.deletePublicHoliday(req.params.id);
    return res.json(result);
  } catch (err) {
    return handleRouteError(res, "delete-holiday", err);
  }
}

export async function seedAuHolidays(req: any, res: Response) {
  try {
    const result = await auAwardsService.seedAuPublicHolidays(authUser(req));
    return res.json(result);
  } catch (err) {
    return handleRouteError(res, "seed-holidays", err);
  }
}

export async function verifyHolidays(req: any, res: Response) {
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
}

// ── Authenticated read endpoints (used by Phase 2/3 contracts & timesheets) ─
export async function listAwards(req: any, res: Response) {
  res.setHeader("Cache-Control", "no-store");
  try {
    const search = typeof req.query.search === "string" ? req.query.search : undefined;
    const filter = req.query.syncedOnly === "true" ? "synced" : "all";
    const awards = await auAwardsService.listAwards({ search, filter });
    return res.json({ awards });
  } catch (err) {
    return handleRouteError(res, "auth-list-awards", err);
  }
}

export async function getAwardDetails(req: any, res: Response) {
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
}

export async function listHolidays(req: any, res: Response) {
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
}

// ── Phase 2: Pre-Engagement Negotiated Rate Compliance Checker per Contract ─
export async function getRateAssessment(req: any, res: Response) {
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
  }

export async function saveRateAssessment(req: any, res: Response) {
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
  }

export async function reviewRateAssessment(req: any, res: Response) {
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
  }

// Reusable AU Work-Pattern / FIFO Roster Presets (award-aware intelligence)
export async function listRosterPresets(req: any, res: Response) {
  try {
    const awardCode = typeof req.query.awardCode === "string" ? req.query.awardCode : null;
    const presets = await auAwardsRepository.listRosterPresets(awardCode);
    return res.json({ presets });
  } catch (err) {
    return handleRouteError(res, "list-roster-presets", err);
  }
}

export async function createRosterPreset(req: any, res: Response) {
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
}

export async function useRosterPreset(req: any, res: Response) {
  try {
    await auAwardsRepository.incrementRosterPresetUsage(req.params.id);
    return res.json({ ok: true });
  } catch (err) {
    return handleRouteError(res, "use-roster-preset", err);
  }
}
