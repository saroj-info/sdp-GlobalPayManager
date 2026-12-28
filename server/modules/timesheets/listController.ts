/** Express controller of `GET /api/timesheets/list`. */

import { sendError, sendFailure } from "../../lib/result";
import { handle } from "../../middleware/errorHandler";
import { listTimesheets } from "./listService";
import type { SortKey, TimesheetListQuery } from "./types";

const ALLOWED_SORT_KEYS: SortKey[] = ["recent", "period_end", "period_start", "status", "submitted", "worker"];
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

function toPositiveInt(v: any, fallback: number): number {
  const n = parseInt(v as string);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function parseQuery(req: any): TimesheetListQuery {
  const q = req.query ?? {};
  // Default to `recent` (createdAt DESC) so freshly-submitted timesheets surface on page 1
  // regardless of which period they cover. Operators care about "what just landed".
  const sortBy: SortKey = ALLOWED_SORT_KEYS.includes(q.sortBy) ? q.sortBy : "recent";
  return {
    page: toPositiveInt(q.page, 1),
    pageSize: Math.min(MAX_PAGE_SIZE, toPositiveInt(q.pageSize, DEFAULT_PAGE_SIZE)),
    status: q.status ? String(q.status) : undefined,
    id: q.id ? String(q.id) : undefined,
    contractId: q.contractId ? String(q.contractId) : undefined,
    search: q.search ? String(q.search).trim() || undefined : undefined,
    countryId: q.countryId ? String(q.countryId) : undefined,
    businessId: q.businessId ? String(q.businessId) : undefined,
    hostClientName: q.hostClientName ? String(q.hostClientName) : undefined,
    sortBy,
  };
}

export const listTimesheetsPage = handle("Failed to list timesheets", async (req, res) => {
  const userId = req.user?.id;
  const userType = req.user?.userType;
  if (!userId) return sendError(res, 401, { message: "Unauthorized" });

  const result = await listTimesheets(
    { id: userId, userType, activeRole: req.user?.activeRole, availableRoles: req.user?.availableRoles, sdpRole: req.user?.sdpRole ?? null, accessibleBusinessIds: req.user?.accessibleBusinessIds ?? [] },
    parseQuery(req),
  );
  if (!result.ok) return sendFailure(res, result);
  return res.json(result.data);
});
