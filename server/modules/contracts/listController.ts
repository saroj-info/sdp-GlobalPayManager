/**
 * Express controller of `GET /api/contracts/list`.
 * Strictly HTTP concerns: parse query → call service → translate result to response.
 */

import { sendError, sendFailure } from "../../lib/result";
import { handle } from "../../middleware/errorHandler";
import { listContracts } from "./listService";
import type { ContractListQuery, SortKey } from "./types";

const ALLOWED_SORT_KEYS: SortKey[] = ["worker", "role", "country", "status", "date"];
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

function toPositiveInt(v: any, fallback: number): number {
  const n = parseInt(v as string);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function parseQuery(req: any): ContractListQuery {
  const q = req.query ?? {};
  const sortBy: SortKey = ALLOWED_SORT_KEYS.includes(q.sortBy) ? q.sortBy : "date";
  return {
    page: toPositiveInt(q.page, 1),
    pageSize: Math.min(MAX_PAGE_SIZE, toPositiveInt(q.pageSize, DEFAULT_PAGE_SIZE)),
    search: q.search ? String(q.search).trim() || undefined : undefined,
    status: q.status ? String(q.status) : undefined,
    businessId: q.businessId ? String(q.businessId) : undefined,
    hostClientId: q.hostClientId ? String(q.hostClientId) : undefined,
    countryId: q.countryId ? String(q.countryId) : undefined,
    sortBy,
  };
}

export const listContractsPage = handle("Failed to list contracts", async (req, res) => {
  const userId = req.user?.id;
  const userType = req.user?.userType;
  if (!userId) return sendError(res, 401, { message: "Unauthorized" });

  const result = await listContracts(
    { id: userId, userType, activeRole: req.user?.activeRole, availableRoles: req.user?.availableRoles, sdpRole: req.user?.sdpRole ?? null, accessibleBusinessIds: req.user?.accessibleBusinessIds ?? [] },
    parseQuery(req),
  );
  if (!result.ok) return sendFailure(res, result);
  return res.json(result.data);
});
