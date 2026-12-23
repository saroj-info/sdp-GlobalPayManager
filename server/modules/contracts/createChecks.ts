/**
 * The rules `POST /api/contracts` applies before it writes anything, kept out
 * of the controller so they can be exercised without a database
 * (tests/contract-creation-target.test.ts):
 *   - the control fields of the body (`onBehalf`, `selectedBusinessId`, `workerId`);
 *   - who the contract is for: which business and worker the caller may use;
 *   - the host client snapshot columns;
 *   - the customer billing fields a host client contract needs.
 *
 * No storage or db import here: the route passes the lookups in. Statuses and
 * messages are the route's own; change them here only.
 */
import { z } from "zod";
import type { Business, Worker } from "@shared/schema";
import { sdpCanAccessAny } from "../../lib/agentScope";

// ─── Control fields ──────────────────────────────────────────────────────────

/** Body fields that steer the create and are not contract columns. */
export const createContractControlSchema = z.object({
  onBehalf: z.boolean().optional(),
  selectedBusinessId: z.string().min(1).optional(), // Business IDs are not UUIDs in this system
  workerId: z.string(),
}).refine((data) => {
  // If onBehalf is true, selectedBusinessId must be provided
  if (data.onBehalf === true && !data.selectedBusinessId) {
    return false;
  }
  return true;
}, {
  message: "selectedBusinessId is required when onBehalf is true",
});

// ─── Who the contract is for ─────────────────────────────────────────────────

export interface CreateContractCaller {
  id: string;
  userType?: string | null;
  sdpRole?: string | null;
  accessibleBusinessIds?: string[] | null;
}

export interface CreateContractTargetInput {
  onBehalf?: boolean;
  selectedBusinessId?: string;
  workerId?: string;
}

export interface CreateContractTargetDeps {
  getBusinessById(id: string): Promise<Business | undefined>;
  getWorkerById(id: string): Promise<Worker | undefined>;
  getPrimaryBusinessForUser(userId: string): Promise<Business | undefined>;
  isWorkerLinkedToBusiness(workerId: string, businessId: string): Promise<boolean>;
}

export type CreateContractTarget =
  | {
      ok: true;
      /** The business the contract is filed under. */
      business: Business;
      worker: Worker;
      /** Set only when an SDP user creates the contract on behalf of the business. */
      createdOnBehalfOfBusinessId: string | null;
    }
  | { ok: false; status: number; message: string };

const refuse = (status: number, message: string): CreateContractTarget => ({ ok: false, status, message });

/**
 * Resolves the business and the worker of a new contract and checks that the
 * caller may use them. Three cases:
 *   1. SDP on behalf of a business (`onBehalf` + `selectedBusinessId`);
 *   2. SDP, not on behalf: the business is the worker's own;
 *   3. everyone else: the caller's own business.
 */
export async function resolveContractCreateTarget(
  deps: CreateContractTargetDeps,
  caller: CreateContractCaller,
  input: CreateContractTargetInput,
): Promise<CreateContractTarget> {
  const { onBehalf, selectedBusinessId, workerId } = input;
  const { userType, accessibleBusinessIds } = caller;

  // Handle on-behalf creation for SDP internal users
  if (onBehalf && userType === 'sdp_internal') {
    if (!selectedBusinessId) {
      return refuse(400, "Selected business ID is required when creating on behalf");
    }

    // Super admins and admins have global access, agents must be restricted by accessibleBusinessIds
    if (caller.sdpRole !== 'sdp_super_admin' && caller.sdpRole !== 'sdp_admin') {
      if (!accessibleBusinessIds || !Array.isArray(accessibleBusinessIds) || accessibleBusinessIds.length === 0) {
        return refuse(403, "Access denied: No accessible businesses configured for your account");
      }

      if (!accessibleBusinessIds.includes(selectedBusinessId)) {
        return refuse(403, "Access denied: You don't have permission to create contracts for this business");
      }
    }

    // Get the selected business
    const business = await deps.getBusinessById(selectedBusinessId);
    if (!business) {
      return refuse(404, "Selected business not found");
    }

    // CRITICAL: Verify worker belongs to the target business (prevent cross-tenant linkage)
    if (!workerId) {
      return refuse(400, "Worker ID is required");
    }

    const worker = await deps.getWorkerById(workerId);
    if (!worker) {
      return refuse(404, "Worker not found");
    }

    if (worker.businessId !== selectedBusinessId) {
      // Allow SDP-direct workers to be contracted into a customer business —
      // that's the whole "share an SDP employee with a customer" feature.
      // Everything else (customer_A_worker → customer_B) stays forbidden.
      const workerBusiness = worker.businessId
        ? await deps.getBusinessById(worker.businessId)
        : undefined;
      if (!workerBusiness?.isSdpOwned) {
        return refuse(403, "Access denied: Worker does not belong to the selected business");
      }
    }

    return { ok: true, business, worker, createdOnBehalfOfBusinessId: business.id };
  }

  if (userType === 'sdp_internal') {
    // Standard SDP internal creation - determine business from the selected worker
    if (!workerId) {
      return refuse(400, "Worker ID is required");
    }

    const worker = await deps.getWorkerById(workerId);
    if (!worker) {
      return refuse(404, "Worker not found");
    }

    const business = worker.businessId ? await deps.getBusinessById(worker.businessId) : undefined;
    if (!business) {
      return refuse(404, "Worker's business not found");
    }
    // An agent creates only for an assigned business.
    if (!sdpCanAccessAny(caller, business.id)) {
      return refuse(403, "Access denied: You don't have permission to create contracts for this business");
    }
    return { ok: true, business, worker, createdOnBehalfOfBusinessId: null };
  }

  // For regular business users, get their own business
  const business = await deps.getPrimaryBusinessForUser(caller.id);

  if (!business) {
    return refuse(404, "Business not found");
  }

  // CRITICAL: Verify worker belongs to the user's business (prevent cross-tenant linkage)
  if (!workerId) {
    return refuse(400, "Worker ID is required");
  }

  const worker = await deps.getWorkerById(workerId);
  if (!worker) {
    return refuse(404, "Worker not found");
  }

  if (worker.businessId !== business.id) {
    // Business_user may create a follow-on contract for a worker who has
    // been shared into their business (e.g. an SDP-direct worker linked
    // via an SDP-issued contract). Accept an active association as
    // equivalent to owning the worker for the purposes of this write.
    const linked = await deps.isWorkerLinkedToBusiness(worker.id, business.id);
    if (!linked) {
      return refuse(403, "Access denied: Worker does not belong to your business");
    }
  }

  return { ok: true, business, worker, createdOnBehalfOfBusinessId: null };
}

// ─── Host client snapshot ────────────────────────────────────────────────────

/**
 * Snapshot-fill: when the payload references a host client via
 * `customerBusinessId` but the snapshot columns (`clientName` /
 * `clientContactEmail` / `clientAddress`) are empty, they are filled from the
 * host client row. The wizard's edit view reads these columns directly (no
 * join fallback), so leaving them null makes "Host Client Name" and "Contact
 * Email" render blank on edit.
 */
export function needsHostClientSnapshot(contractData: Record<string, any>): boolean {
  return !!contractData.customerBusinessId
    && (!contractData.clientName || !contractData.clientContactEmail || !contractData.clientAddress);
}

/** Fills the empty snapshot columns of `contractData` in place; values the caller sent are kept. */
export function applyHostClientSnapshot(
  contractData: Record<string, any>,
  hostClient: { name?: string | null; contactEmail?: string | null; address?: string | null } | null | undefined,
): void {
  if (!hostClient) return;
  if (!contractData.clientName) contractData.clientName = hostClient.name ?? null;
  if (!contractData.clientContactEmail) contractData.clientContactEmail = hostClient.contactEmail ?? null;
  if (!contractData.clientAddress) contractData.clientAddress = hostClient.address ?? null;
}

// ─── Customer billing fields ─────────────────────────────────────────────────

export interface ClientBillingFields {
  isForClient?: boolean | null;
  billingMode?: string | null;
  invoiceCustomer?: boolean | null;
  customerBusinessId?: string | null;
  clientBillingType?: string | null;
  customerBillingRate?: string | number | null;
  customerCurrency?: string | null;
  invoicingFrequency?: string | null;
  paymentTerms?: string | null;
}

/**
 * Customer billing fields a host client contract must carry, in every
 * client-work billing mode. Returns the first problem (answered as 400), or
 * null when the contract is fine or is not billed to a host client.
 */
export function checkClientBillingFields(contract: ClientBillingFields): string | null {
  const billingMode = contract.billingMode;
  const requiresClientBilling = contract.isForClient &&
    (billingMode === 'invoice_through_platform' || billingMode === 'invoice_separately' || billingMode === 'auto_invoice' || contract.invoiceCustomer);
  if (!requiresClientBilling) return null;

  if (!contract.customerBusinessId) {
    return "Host client (customer business) is required for client work contracts";
  }
  const clientBillingType = contract.clientBillingType || 'rate_based';
  if (clientBillingType !== 'fixed_price' && !contract.customerBillingRate) {
    return "Customer billing rate is required for rate-based client billing";
  }
  if (!contract.customerCurrency) {
    return "Customer currency is required for client work contracts";
  }
  if (!contract.invoicingFrequency) {
    return "Invoicing frequency is required for client work contracts";
  }
  if (!contract.paymentTerms) {
    return "Payment terms are required for client work contracts";
  }
  return null;
}
