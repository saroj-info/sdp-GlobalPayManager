/** Request handlers; the URLs and access checks are in routes.ts. */
import { sendError } from "../../lib/result";
import { handle } from "../../middleware/errorHandler";
import { auAwardsService } from "./service";
import { auAwardsRepository } from "./repository";

function authUser(req: any) {
  return {
    id: String(req.user?.id ?? ""),
    userType: String(req.user?.userType ?? ""),
    sdpRole: req.user?.sdpRole ?? null,
    accessibleBusinessIds: req.user?.accessibleBusinessIds ?? [],
  };
}

// ── Admin FWC Awards ───────────────────────────────────────────────────────
export const getAwardsSummary = handle("Something went wrong. Please try again.", async (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  return res.json(await auAwardsService.getSummary());
});

export const listAdminAwards = handle("Something went wrong. Please try again.", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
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
});

export const getAdminAwardDetails = handle("Something went wrong. Please try again.", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const fy = typeof req.query.financialYear === "string" ? req.query.financialYear : undefined;
  const details = await auAwardsService.getAwardDetails(req.params.code, fy);
  if (!details.award) {
    return sendError(res, 404, { message: `Award ${req.params.code} not found` });
  }
  return res.json(details);
});

export const syncCatalog = handle("Something went wrong. Please try again.", async (req, res) => {
  const result = await auAwardsService.syncCatalog(authUser(req));
  return res.json(result);
});

export const syncAward = handle("Something went wrong. Please try again.", async (req, res) => {
  const financialYear =
    typeof req.body?.financialYear === "string" ? req.body.financialYear : undefined;
  const includeNonAdult = Boolean(req.body?.includeNonAdult);
  const result = await auAwardsService.syncAward(authUser(req), req.params.code, {
    financialYear,
    includeNonAdult,
  });
  return res.json(result);
});

export const refreshSyncedAwards = handle("Something went wrong. Please try again.", async (req, res) => {
  const financialYear =
    typeof req.body?.financialYear === "string" ? req.body.financialYear : undefined;
  const result = await auAwardsService.refreshSyncedAwardsForYear(
    authUser(req),
    financialYear,
  );
  return res.json(result);
});

export const verifyAward = handle("Something went wrong. Please try again.", async (req, res) => {
  const verified = Boolean(req.body?.verified);
  const updated = await auAwardsService.verifyAwardRates(
    authUser(req),
    req.params.code,
    verified,
  );
  return res.json({ award: updated });
});

// ── Admin Custom Enterprise Agreements (EBAs) ──────────────────────────────
export const createEba = handle("Something went wrong. Please try again.", async (req, res) => {
  const eba = await auAwardsService.createEba(req.body);
  return res.status(201).json({ award: eba });
});

export const updateEba = handle("Something went wrong. Please try again.", async (req, res) => {
  const eba = await auAwardsService.updateEba(req.params.code, req.body);
  return res.json({ award: eba });
});

export const deleteEba = handle("Something went wrong. Please try again.", async (req, res) => {
  const result = await auAwardsService.deleteEba(req.params.code);
  return res.json(result);
});

export const addEbaClassification = handle("Something went wrong. Please try again.", async (req, res) => {
  const row = await auAwardsService.addEbaClassification(req.params.code, req.body);
  return res.status(201).json({ classification: row });
});

export const deleteEbaClassification = handle("Something went wrong. Please try again.", async (req, res) =>
  res.json(await auAwardsService.deleteEbaClassification(req.params.code, req.params.id)));

export const addEbaPenalty = handle("Something went wrong. Please try again.", async (req, res) => {
  const row = await auAwardsService.addEbaPenalty(req.params.code, req.body);
  return res.status(201).json({ penalty: row });
});

export const deleteEbaPenalty = handle("Something went wrong. Please try again.", async (req, res) =>
  res.json(await auAwardsService.deleteEbaPenalty(req.params.code, req.params.id)));

export const addEbaAllowance = handle("Something went wrong. Please try again.", async (req, res) => {
  const row = await auAwardsService.addEbaAllowance(req.params.code, req.body);
  return res.status(201).json({ allowance: row });
});

export const deleteEbaAllowance = handle("Something went wrong. Please try again.", async (req, res) =>
  res.json(await auAwardsService.deleteEbaAllowance(req.params.code, req.params.id)));

// ── Admin Public Holidays ──────────────────────────────────────────────────
export const listAdminHolidays = handle("Something went wrong. Please try again.", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const holidays = await auAwardsService.listPublicHolidays({
    countryCode: typeof req.query.countryCode === "string" ? req.query.countryCode : "AU",
    jurisdiction: typeof req.query.jurisdiction === "string" ? req.query.jurisdiction : undefined,
    financialYear: typeof req.query.financialYear === "string" ? req.query.financialYear : undefined,
    year: typeof req.query.year === "string" ? req.query.year : undefined,
    search: typeof req.query.search === "string" ? req.query.search : undefined,
  });
  return res.json({ holidays });
});

export const createHoliday = handle("Something went wrong. Please try again.", async (req, res) => {
  const holiday = await auAwardsService.createPublicHoliday(authUser(req), req.body);
  return res.status(201).json({ holiday });
});

export const updateHoliday = handle("Something went wrong. Please try again.", async (req, res) => {
  const holiday = await auAwardsService.updatePublicHoliday(
    authUser(req),
    req.params.id,
    req.body,
  );
  return res.json({ holiday });
});

export const deleteHoliday = handle("Something went wrong. Please try again.", async (req, res) => {
  const result = await auAwardsService.deletePublicHoliday(req.params.id);
  return res.json(result);
});

export const seedAuHolidays = handle("Something went wrong. Please try again.", async (req, res) => {
  const result = await auAwardsService.seedAuPublicHolidays(authUser(req));
  return res.json(result);
});

export const verifyHolidays = handle("Something went wrong. Please try again.", async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
  const verified = Boolean(req.body?.verified);
  const result = await auAwardsService.verifyPublicHolidaysBulk(
    authUser(req),
    ids,
    verified,
  );
  return res.json(result);
});

// ── Authenticated read endpoints (used by Phase 2/3 contracts & timesheets) ─
export const listAwards = handle("Something went wrong. Please try again.", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const search = typeof req.query.search === "string" ? req.query.search : undefined;
  const filter = req.query.syncedOnly === "true" ? "synced" : "all";
  const awards = await auAwardsService.listAwards({ search, filter });
  return res.json({ awards });
});

export const getAwardDetails = handle("Something went wrong. Please try again.", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const fy = typeof req.query.financialYear === "string" ? req.query.financialYear : undefined;
  const details = await auAwardsService.getAwardDetails(req.params.code, fy);
  if (!details.award) {
    return sendError(res, 404, { message: `Award ${req.params.code} not found` });
  }
  return res.json(details);
});

export const listHolidays = handle("Something went wrong. Please try again.", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const holidays = await auAwardsService.listPublicHolidays({
    countryCode: typeof req.query.countryCode === "string" ? req.query.countryCode : "AU",
    jurisdiction: typeof req.query.jurisdiction === "string" ? req.query.jurisdiction : undefined,
    financialYear: typeof req.query.financialYear === "string" ? req.query.financialYear : undefined,
    fromDate: typeof req.query.fromDate === "string" ? req.query.fromDate : undefined,
    toDate: typeof req.query.toDate === "string" ? req.query.toDate : undefined,
  });
  return res.json({ holidays });
});

// ── Phase 2: Pre-Engagement Negotiated Rate Compliance Checker per Contract ─
export const getRateAssessment = handle("Something went wrong. Please try again.", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const result = await auAwardsService.getContractNegotiatedRateAssessment(
    authUser(req),
    req.params.contractId,
  );
  return res.json(result);
});

export const saveRateAssessment = handle("Something went wrong. Please try again.", async (req, res) => {
  const result = await auAwardsService.saveContractNegotiatedRateAssessment(
    authUser(req),
    req.params.contractId,
    req.body,
  );
  return res.json(result);
});

export const reviewRateAssessment = handle("Something went wrong. Please try again.", async (req, res) => {
  const result = await auAwardsService.reviewContractNegotiatedRateAssessment(
    authUser(req),
    req.params.contractId,
    req.body,
  );
  return res.json(result);
});

// Reusable AU Work-Pattern / FIFO Roster Presets (award-aware intelligence)
export const listRosterPresets = handle("Something went wrong. Please try again.", async (req, res) => {
  const awardCode = typeof req.query.awardCode === "string" ? req.query.awardCode : null;
  const presets = await auAwardsRepository.listRosterPresets(awardCode);
  return res.json({ presets });
});

export const createRosterPreset = handle("Something went wrong. Please try again.", async (req, res) => {
  const user = authUser(req);
  const name = String(req.body?.name || "").trim();
  if (!name) return sendError(res, 400, { message: "Preset name is required" });
  const patternShifts = Array.isArray(req.body?.patternShifts) ? req.body.patternShifts : [];
  if (patternShifts.length === 0) {
    return sendError(res, 400, { message: "At least one day is required in the pattern" });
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
});

export const useRosterPreset = handle("Something went wrong. Please try again.", async (req, res) => {
  await auAwardsRepository.incrementRosterPresetUsage(req.params.id);
  return res.json({ ok: true });
});
