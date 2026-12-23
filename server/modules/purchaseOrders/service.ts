/** Purchase orders of a contract. */
import { insertPurchaseOrderSchema } from "@shared/schema";
import { contractForViewer } from "../../lib/access";
import { sdpCanAccessAny } from "../../lib/agentScope";
import { fail, ok, type Result } from "../../lib/result";
import { storage } from "../../storage";
import { contractAllows } from "./access";

export async function listPurchaseOrders({ actor, query }: { actor: any; query: any }): Promise<Result> {
  const userId = actor?.id;
  const userType = actor?.userType;
  const { contractId, businessId: queryBusinessId } = query;

  if (contractId) {
    if (!(await contractAllows(actor, String(contractId), 'write'))) {
      return fail(403, { message: "You do not have access to this contract" });
    }
    const pos = await storage.getPurchaseOrdersByContract(contractId as string);
    return ok(pos);
  }

  if (userType === 'sdp_internal') {
    if (queryBusinessId) {
      if (!sdpCanAccessAny(actor, String(queryBusinessId))) return ok([]);
      const pos = await storage.getPurchaseOrdersForBusiness(queryBusinessId as string);
      return ok(pos);
    }
    const pos = await storage.getAllPurchaseOrders();
    return ok(pos.filter((po: any) => sdpCanAccessAny(actor, po.contract?.businessId)));
  }

  if (userType !== 'business_user') return fail(403, { message: "Access denied" });
  const business = await storage.getPrimaryBusinessForUser(userId);
  if (!business) return ok([]);
  const pos = await storage.getPurchaseOrdersForBusiness(business.id);
  return ok(pos.map((po: any) => ({ ...po, contract: po.contract ? contractForViewer(po.contract, 'employer') : po.contract })));
}

export async function createPurchaseOrder({ body, actor }: { body: any; actor: any }): Promise<Result> {
  const parsed = insertPurchaseOrderSchema.safeParse(body);
  if (!parsed.success) {
    const firstError = parsed.error.errors[0];
    return fail(400, {
      message: firstError?.message || 'Invalid purchase order data',
      errors: parsed.error.errors,
    });
  }
  if (!(await contractAllows(actor, parsed.data.contractId, 'write'))) {
    return fail(403, { message: "You do not have access to this contract" });
  }
  const po = await storage.createPurchaseOrder(parsed.data as any);
  return ok(po, 201);
}

export async function updatePurchaseOrder({ params, actor, body }: { params: Record<string, string>; actor: any; body: any }): Promise<Result> {
  const { id } = params;
  const existing = await storage.getPurchaseOrderById(id);
  if (!existing) return fail(404, { message: "Purchase order not found" });
  if (!(await contractAllows(actor, existing.contractId, 'write'))) {
    return fail(403, { message: "You do not have access to this purchase order" });
  }
  // PATCH is a partial update — derive an optional/partial shape from the
  // insert schema so callers can send just the fields they want to change.
  const parsed = insertPurchaseOrderSchema.omit({ contractId: true }).partial().safeParse(body);
  if (!parsed.success) {
    const firstError = parsed.error.errors[0];
    return fail(400, {
      message: firstError?.message || 'Invalid purchase order data',
      errors: parsed.error.errors,
    });
  }
  const po = await storage.updatePurchaseOrder(id, parsed.data as any);
  return ok(po);
}

export async function deletePurchaseOrder({ params, actor }: { params: Record<string, string>; actor: any }): Promise<Result> {
  const { id } = params;
  const existing = await storage.getPurchaseOrderById(id);
  if (!existing) return fail(404, { message: "Purchase order not found" });
  if (!(await contractAllows(actor, existing.contractId, 'write'))) {
    return fail(403, { message: "You do not have access to this purchase order" });
  }
  await storage.deletePurchaseOrder(id);
  return ok({ success: true });
}
