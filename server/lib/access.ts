/**
 * Who may see or change a contract, a worker or an SDP invoice, for the routes
 * in server/modules. The decisions are pure (tested without a database); the
 * guards at the bottom load the row and answer 404 / 403 before the handler.
 */
import { logError } from "./logger";
import { sendError } from "./result";
import { named } from "../middleware/named";
import type { RequestHandler } from "express";
import { filterBusinessesForSdp, sdpBusinessIds, sdpCanAccessAny, type ScopedUser } from "./agentScope";

export type ContractViewer = "sdp" | "employer" | "host_client" | "worker";
export type ContractAccess = "read" | "read_internal" | "write" | "sdp";

interface ContractParties {
  businessId: string;
  workerId: string;
  customerBusinessId?: string | null;
}

const roleOf = (user: ScopedUser) => user.activeRole ?? user.userType;

/** The caller's relation to a contract, or null when there is none. */
export function contractViewer(
  user: ScopedUser,
  contract: ContractParties,
  own: { businessId?: string | null; workerId?: string | null },
): ContractViewer | null {
  switch (roleOf(user)) {
    case "sdp_internal":
      return sdpCanAccessAny(user, contract.businessId) ? "sdp" : null;
    case "business_user":
      if (own.businessId && own.businessId === contract.businessId) return "employer";
      if ((user.accessibleBusinessIds ?? []).includes(contract.businessId)) return "employer";
      if (own.businessId && own.businessId === contract.customerBusinessId) return "host_client";
      return null;
    case "worker":
      return own.workerId && own.workerId === contract.workerId ? "worker" : null;
    default:
      return null;
  }
}

/** `read` = any party; `read_internal` and `write` = SDP or the employer; `sdp` = SDP only. */
export function viewerAllows(viewer: ContractViewer | null, access: ContractAccess): boolean {
  if (!viewer) return false;
  if (access === "read") return true;
  if (access === "sdp") return viewer === "sdp";
  return viewer === "sdp" || viewer === "employer";
}

/**
 * What the host client pays: never for a worker or a public page.
 * `customerBillingRateType` stays: getTrackingUnit needs it on the worker's timesheet.
 */
const CLIENT_BILLING_FIELDS = [
  "customerBillingRate",
  "customerCurrency",
  "fixedBillingAmount",
  "fixedBillingFrequency",
  "billingLines",
] as const;

/** For any contract that goes to a worker or a public page. */
export function withoutClientBilling<T extends object>(contract: T): T {
  const copy: any = { ...contract };
  for (const key of CLIENT_BILLING_FIELDS) delete copy[key];
  if (Array.isArray(copy.rateLines)) copy.rateLines = copy.rateLines.map(withoutClientRate);
  return copy;
}

export function withoutClientRate<T extends object>(line: T): T {
  const { clientRate, ...rest } = line as any;
  void clientRate;
  return rest;
}

/**
 * A contract as this viewer may see it. SDP: everything. Employer: no SDP billing
 * lines, and on internal work not the rate SDP charges it. Host client: no SDP
 * billing lines. Worker: no client billing at all.
 */
export function contractForViewer<T extends object>(contract: T, viewer: ContractViewer): T {
  // Screens only need to know that a link was issued; the stored value stays on the server.
  if ((contract as any).signingToken) contract = { ...contract, signingToken: "issued" };
  if (viewer === "sdp") return contract;
  if (viewer === "worker") return withoutClientBilling(contract);
  const { billingLines, ...copy } = contract as any;
  void billingLines;
  if (viewer === "employer" && !copy.isForClient) {
    delete copy.customerBillingRate;
    if (Array.isArray(copy.rateLines)) copy.rateLines = copy.rateLines.map(withoutClientRate);
  }
  return copy;
}

/** An SDP invoice is in scope through either business on it, or its contract's business. */
export function sdpInvoiceInScope(
  user: ScopedUser,
  invoice: { toBusinessId?: string | null; fromBusinessId?: string | null },
  contractBusinessId?: string | null,
): boolean {
  return sdpCanAccessAny(user, invoice.toBusinessId, invoice.fromBusinessId, contractBusinessId);
}

// ─── Database lookups and route guards ───────────────────────────────────────

const db = async () => (await import("../storage")).storage;

export async function resolveContractViewer(
  user: ScopedUser & { id: string },
  contract: ContractParties,
): Promise<ContractViewer | null> {
  const storage = await db();
  const role = roleOf(user);
  return contractViewer(user, contract, {
    businessId: role === "business_user" ? (await storage.getPrimaryBusinessForUser(user.id))?.id : null,
    workerId: role === "worker" ? (await storage.getWorkerByUserId(user.id))?.id : null,
  });
}

export type WorkerAccess = "use" | "edit";

/**
 * `use`: the worker's home business, or a business the worker is shared with.
 * `edit`: the home business only (SDP owns the profile of a shared worker).
 * An SDP agent needs an assigned business among them.
 */
export async function canAccessWorker(
  user: ScopedUser & { id: string },
  worker: { id: string; businessId?: string | null; userId?: string | null },
  access: WorkerAccess,
): Promise<boolean> {
  const role = roleOf(user);
  if (role === "worker") return access === "use" && !!worker.userId && worker.userId === user.id;
  if (role === "sdp_internal" && sdpCanAccessAny(user, worker.businessId)) return true;
  if (role === "sdp_internal") {
    if (access === "edit") return false;
    const { getActiveAssociations } = await import("../modules/workforce/associations");
    return sdpCanAccessAny(user, ...(await getActiveAssociations(worker.id)).map((a) => a.businessId));
  }
  if (role !== "business_user") return false;
  const business = await (await db()).getPrimaryBusinessForUser(user.id);
  if (!business) return false;
  if (business.id === worker.businessId) return true;
  if (access === "edit") return false;
  const { isWorkerLinkedToBusiness } = await import("../modules/workforce/associations");
  return isWorkerLinkedToBusiness(worker.id, business.id);
}

/** Loads `:id`, checks access and leaves `req.contract` and `req.contractViewer` for the handler. */
export function guardContract(access: ContractAccess): RequestHandler {
  return named(`guardContract(${access})`, async (req: any, res, next) => {
    try {
      const contract = await (await db()).getContractById(req.params.id);
      if (!contract) return sendError(res, 404, { message: "Contract not found" });
      const viewer = await resolveContractViewer(req.user, contract as any);
      if (!viewerAllows(viewer, access)) {
        return sendError(res, 403, { message: "You do not have access to this contract", code: "CONTRACT_FORBIDDEN" });
      }
      req.contract = contract;
      req.contractViewer = viewer;
      next();
    } catch (error: any) {
      logError("[access] contract check failed", error);
      sendError(res, 500, { message: "Failed to check access" });
    }
  });
}

/**
 * Every business id an SDP user may bill: the assigned ones and their host
 * clients. `null` = no limit (admins).
 */
export async function sdpBillableBusinessIds(user: ScopedUser): Promise<Set<string> | null> {
  if (sdpBusinessIds(user) === null) return null;
  return new Set(filterBusinessesForSdp(user, await (await db()).getBusinesses()).map((b) => b.id));
}

/** SDP invoices (`:id`), after requireSdpRole: an agent only for its assigned businesses. */
export const guardSdpInvoice: RequestHandler = async (req: any, res, next) => {
  try {
    const storage = await db();
    const invoice: any = await storage.getSdpInvoiceById(req.params.id);
    if (!invoice) return sendError(res, 404, { message: "SDP invoice not found" });
    let inScope = sdpInvoiceInScope(req.user, invoice);
    if (!inScope) inScope = !!(await sdpBillableBusinessIds(req.user))?.has(invoice.toBusinessId);
    if (!inScope && invoice.contractId) {
      const contract = await storage.getContractById(invoice.contractId);
      inScope = sdpInvoiceInScope(req.user, invoice, contract?.businessId);
    }
    if (!inScope) return sendError(res, 403, { message: "This invoice belongs to a business outside your access." });
    next();
  } catch (error: any) {
    logError("[access] invoice check failed", error);
    sendError(res, 500, { message: "Failed to check access" });
  }
};
