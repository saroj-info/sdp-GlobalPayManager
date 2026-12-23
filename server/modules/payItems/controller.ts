/** Pay items. */
import type { Response } from "express";
import { insertPayItemSchema } from "@shared/schema";
import { isSdpAdmin, sdpCanAccessAny } from "../../lib/agentScope";
import { pick } from "../../lib/fields";
import { storage } from "../../storage";

// ─── Pay Items ────────────────────────────────────────────────────────────
// Visibility: business_user sees own + globals; SDP user sees all.
// Globals (businessId = null) are created/edited only by SDP users.
export async function listPayItems(req: any, res: Response) {
  try {
    const userId = req.user?.userId;
    const sdpRole = req.user?.sdpRole;
    const userType = req.user?.userType;
    const countryId = (req.query.countryId as string | undefined) || undefined;
    if (sdpRole) {
      const items = await storage.getAllPayItems(countryId);
      return res.json(items.filter((i: any) => !i.businessId || sdpCanAccessAny(req.user, i.businessId)));
    }
    if (userType === 'business_user' && userId) {
      const business = await storage.getPrimaryBusinessForUser(userId);
      const items = await storage.getPayItemsForBusiness(business?.id ?? null, countryId);
      return res.json(items);
    }
    // workers and any other types: globals only
    const items = await storage.getPayItemsForBusiness(null, countryId);
    res.json(items);
  } catch (error: any) {
    console.error('Error fetching pay items:', error);
    res.status(500).json({ message: 'Failed to fetch pay items' });
  }
}

export async function createPayItem(req: any, res: Response) {
  try {
    const userId = req.user?.userId;
    const sdpRole = req.user?.sdpRole;
    const userType = req.user?.userType;
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });

    const parsed = insertPayItemSchema.safeParse({ ...req.body, createdBy: userId });
    if (!parsed.success) {
      return res.status(400).json({ message: 'Invalid pay item data', errors: parsed.error.errors });
    }
    const data = parsed.data;

    let businessId: string | null = null;
    if (sdpRole) {
      // SDP users may create global (businessId=null) or business-scoped
      businessId = data.businessId ?? null;
      if (businessId ? !sdpCanAccessAny(req.user, businessId) : !isSdpAdmin(req.user)) {
        return res.status(403).json({ message: 'Not authorized to create this pay item' });
      }
    } else if (userType === 'business_user') {
      const business = await storage.getPrimaryBusinessForUser(userId);
      if (!business) return res.status(403).json({ message: 'No business found for user' });
      // Force-scope to caller's business — ignore any client-supplied businessId
      businessId = business.id;
    } else {
      return res.status(403).json({ message: 'Not authorized to create pay items' });
    }

    const created = await storage.createPayItem({ ...data, businessId } as any);
    res.json(created);
  } catch (error: any) {
    console.error('Error creating pay item:', error);
    res.status(500).json({ message: 'Failed to create pay item' });
  }
}

export async function updatePayItem(req: any, res: Response) {
  try {
    const { id } = req.params;
    const userId = req.user?.userId;
    const sdpRole = req.user?.sdpRole;
    const userType = req.user?.userType;
    const existing = await storage.getPayItem(id);
    if (!existing) return res.status(404).json({ message: 'Pay item not found' });

    // Authorization: SDP can edit any; business user can only edit own
    if (sdpRole) {
      if (existing.businessId ? !sdpCanAccessAny(req.user, existing.businessId) : !isSdpAdmin(req.user)) {
        return res.status(403).json({ message: 'Not authorized for this pay item' });
      }
    } else if (userType === 'business_user' && userId) {
      const business = await storage.getPrimaryBusinessForUser(userId);
      if (!business || existing.businessId !== business.id) {
        return res.status(403).json({ message: 'Not authorized to edit this pay item' });
      }
    } else {
      return res.status(403).json({ message: 'Not authorized' });
    }

    // Only an SDP admin moves a row between businesses or to global.
    const parsedItem = insertPayItemSchema.partial().safeParse(req.body ?? {});
    if (!parsedItem.success) {
      return res.status(400).json({ message: 'Invalid pay item data', errors: parsedItem.error.errors });
    }
    const update: any = pick(parsedItem.data, [
      'name', 'type', 'countryId', 'defaultAmount', 'defaultFrequency', 'defaultPaymentTrigger', 'isActive',
      ...(isSdpAdmin(req.user) ? ['businessId'] : []),
    ]);

    const updated = await storage.updatePayItem(id, update);
    res.json(updated);
  } catch (error: any) {
    console.error('Error updating pay item:', error);
    res.status(500).json({ message: 'Failed to update pay item' });
  }
}

export async function deletePayItem(req: any, res: Response) {
  try {
    const { id } = req.params;
    const userId = req.user?.userId;
    const sdpRole = req.user?.sdpRole;
    const userType = req.user?.userType;
    const existing = await storage.getPayItem(id);
    if (!existing) return res.status(404).json({ message: 'Pay item not found' });
    if (sdpRole) {
      if (existing.businessId ? !sdpCanAccessAny(req.user, existing.businessId) : !isSdpAdmin(req.user)) {
        return res.status(403).json({ message: 'Not authorized for this pay item' });
      }
    } else if (userType === 'business_user' && userId) {
      const business = await storage.getPrimaryBusinessForUser(userId);
      if (!business || existing.businessId !== business.id) {
        return res.status(403).json({ message: 'Not authorized to delete this pay item' });
      }
    } else {
      return res.status(403).json({ message: 'Not authorized' });
    }
    await storage.deletePayItem(id);
    res.json({ success: true });
  } catch (error: any) {
    console.error('Error deleting pay item:', error);
    res.status(500).json({ message: 'Failed to delete pay item' });
  }
}
