/** Pay items. */
import { insertPayItemSchema } from "@shared/schema";
import { isSdpAdmin, sdpCanAccessAny } from "../../lib/agentScope";
import { pick } from "../../lib/fields";
import { fail, ok, type Result } from "../../lib/result";
import { storage } from "../../storage";

// ─── Pay Items ────────────────────────────────────────────────────────────
// Visibility: business_user sees own + globals; SDP user sees all.
// Globals (businessId = null) are created/edited only by SDP users.
export async function listPayItems({ actor, query }: { actor: any; query: any }): Promise<Result> {
  const userId = actor?.userId;
  const sdpRole = actor?.sdpRole;
  const userType = actor?.userType;
  const countryId = (query.countryId as string | undefined) || undefined;
  if (sdpRole) {
    const items = await storage.getAllPayItems(countryId);
    return ok(items.filter((i: any) => !i.businessId || sdpCanAccessAny(actor, i.businessId)));
  }
  if (userType === 'business_user' && userId) {
    const business = await storage.getPrimaryBusinessForUser(userId);
    const items = await storage.getPayItemsForBusiness(business?.id ?? null, countryId);
    return ok(items);
  }
  // workers and any other types: globals only
  const items = await storage.getPayItemsForBusiness(null, countryId);
  return ok(items);
}

export async function createPayItem({ actor, body }: { actor: any; body: any }): Promise<Result> {
  const userId = actor?.userId;
  const sdpRole = actor?.sdpRole;
  const userType = actor?.userType;
  if (!userId) return fail(401, { message: 'Unauthorized' });

  const parsed = insertPayItemSchema.safeParse({ ...body, createdBy: userId });
  if (!parsed.success) {
    return fail(400, { message: 'Invalid pay item data', errors: parsed.error.errors });
  }
  const data = parsed.data;

  let businessId: string | null = null;
  if (sdpRole) {
    // SDP users may create global (businessId=null) or business-scoped
    businessId = data.businessId ?? null;
    if (businessId ? !sdpCanAccessAny(actor, businessId) : !isSdpAdmin(actor)) {
      return fail(403, { message: 'Not authorized to create this pay item' });
    }
  } else if (userType === 'business_user') {
    const business = await storage.getPrimaryBusinessForUser(userId);
    if (!business) return fail(403, { message: 'No business found for user' });
    // Force-scope to caller's business — ignore any client-supplied businessId
    businessId = business.id;
  } else {
    return fail(403, { message: 'Not authorized to create pay items' });
  }

  const created = await storage.createPayItem({ ...data, businessId } as any);
  return ok(created);
}

export async function updatePayItem({ params, actor, body }: { params: Record<string, string>; actor: any; body: any }): Promise<Result> {
  const { id } = params;
  const userId = actor?.userId;
  const sdpRole = actor?.sdpRole;
  const userType = actor?.userType;
  const existing = await storage.getPayItem(id);
  if (!existing) return fail(404, { message: 'Pay item not found' });

  // Authorization: SDP can edit any; business user can only edit own
  if (sdpRole) {
    if (existing.businessId ? !sdpCanAccessAny(actor, existing.businessId) : !isSdpAdmin(actor)) {
      return fail(403, { message: 'Not authorized for this pay item' });
    }
  } else if (userType === 'business_user' && userId) {
    const business = await storage.getPrimaryBusinessForUser(userId);
    if (!business || existing.businessId !== business.id) {
      return fail(403, { message: 'Not authorized to edit this pay item' });
    }
  } else {
    return fail(403, { message: 'Not authorized' });
  }

  // Only an SDP admin moves a row between businesses or to global.
  const parsedItem = insertPayItemSchema.partial().safeParse(body ?? {});
  if (!parsedItem.success) {
    return fail(400, { message: 'Invalid pay item data', errors: parsedItem.error.errors });
  }
  const update: any = pick(parsedItem.data, [
    'name', 'type', 'countryId', 'defaultAmount', 'defaultFrequency', 'defaultPaymentTrigger', 'isActive',
    ...(isSdpAdmin(actor) ? ['businessId'] : []),
  ]);

  const updated = await storage.updatePayItem(id, update);
  return ok(updated);
}

export async function deletePayItem({ params, actor }: { params: Record<string, string>; actor: any }): Promise<Result> {
  const { id } = params;
  const userId = actor?.userId;
  const sdpRole = actor?.sdpRole;
  const userType = actor?.userType;
  const existing = await storage.getPayItem(id);
  if (!existing) return fail(404, { message: 'Pay item not found' });
  if (sdpRole) {
    if (existing.businessId ? !sdpCanAccessAny(actor, existing.businessId) : !isSdpAdmin(actor)) {
      return fail(403, { message: 'Not authorized for this pay item' });
    }
  } else if (userType === 'business_user' && userId) {
    const business = await storage.getPrimaryBusinessForUser(userId);
    if (!business || existing.businessId !== business.id) {
      return fail(403, { message: 'Not authorized to delete this pay item' });
    }
  } else {
    return fail(403, { message: 'Not authorized' });
  }
  await storage.deletePayItem(id);
  return ok({ success: true });
}
