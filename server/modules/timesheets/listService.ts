/** Orchestrator: authorize → fetch (paginated + counts) → enrich → tag. */

import { withoutAcknowledgmentNote } from "@shared/contractLifecycle";
import { logError } from "../../lib/logger";
import { storage } from "../../storage";
import { resolveTimesheetListScope } from "./authorize";
import { fetchTimesheetList } from "./listRepository";
import type { AuthUser, ListTimesheetsResult, TimesheetListQuery } from "./types";
import {
  doesContractRequireInterpretation,
  payInterpretationRepository,
} from "../payInterpretation";
import { isPayInterpretationEnabled } from "../../lib/featureFlags";

/**
 * For business users we mark each row as `isProvided` (worker provided to this business
 * by another business — host-client view) so the UI can render them in a separate section.
 */
function tagProvidedFlag(scope: any, items: any[]): any[] {
  if (scope.kind !== "business") return items;
  return items.map(item => {
    const isProvided = item.contract?.customerBusinessId === scope.businessId
      && item.contract?.businessId !== scope.businessId;
    return { ...item, isProvided, providedByBusinessName: isProvided ? item.business?.name : null };
  });
}

/** Attach the contract's approver role + identifying info on each timesheet so the UI
 *  can gate action buttons and label timesheets without follow-up requests. */
async function attachContractMeta(item: any): Promise<any> {
  if (!item.contract) return item;
  const c = item.contract;
  let roleTitleText: string | null = null;
  if (c.roleTitleId) {
    try {
      const rt: any = await storage.getRoleTitle(c.roleTitleId);
      roleTitleText = rt?.title || null;
    } catch {}
  }
  return {
    ...item,
    timesheetApproverRole: c.timesheetApproverRole || null,
    contractEmployingBusinessId: c.businessId || null,
    contractCustomerBusinessId: c.customerBusinessId || null,
    contractName: c.contractName || null,
    contractCustomRoleTitle: c.customRoleTitle || null,
    contractRoleTitleId: c.roleTitleId || null,
    contractRoleTitle: roleTitleText,
    contractStartDate: c.startDate || null,
    contractEndDate: c.endDate || null,
    contractRateType: c.rateType || null,
  };
}

export async function listTimesheets(user: AuthUser, query: TimesheetListQuery): Promise<ListTimesheetsResult> {
  const scope = await resolveTimesheetListScope(user);
  if (scope.kind === "denied") {
    return { ok: false, status: scope.status, message: scope.message };
  }

  const raw = await fetchTimesheetList(scope, query);

  let items = tagProvidedFlag(scope, raw.items);
  items = await Promise.all(items.map(attachContractMeta));
  items = items.map((t: any) =>
    t.contract && (user.userType === "worker" || t.isProvided)
      ? { ...t, contract: withoutAcknowledgmentNote(t.contract) }
      : t,
  );

  // Pay interpretation badges, only while the feature is on. A failure here (for example
  // the table not pushed yet) must never break the timesheet list.
  if (isPayInterpretationEnabled()) {
    let interpMap = new Map<string, unknown>();
    try {
      interpMap = await payInterpretationRepository.getSummariesByTimesheetIds(
        items.map((t: any) => t.id),
      );
    } catch (err: any) {
      logError("[timesheets] pay interpretation badges skipped", err);
    }
    items = items.map((t: any) => ({
      ...t,
      requiresInterpretation: doesContractRequireInterpretation(t.contract),
      interpretation: interpMap.get(t.id) ?? null,
    }));
  }

  return {
    ok: true,
    data: {
      items,
      total: raw.total,
      page: query.page,
      pageSize: query.pageSize,
      statusCounts: raw.statusCounts,
    },
  };
}
