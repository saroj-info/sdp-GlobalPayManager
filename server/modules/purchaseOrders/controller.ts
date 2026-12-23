/** Purchase orders of a contract. */
import type { Response } from "express";
import { insertPurchaseOrderSchema } from "@shared/schema";
import { contractForViewer } from "../../lib/access";
import { sdpCanAccessAny } from "../../lib/agentScope";
import { storage } from "../../storage";
import { contractAllows } from "./access";

export async function listPurchaseOrders(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const userType = req.user?.userType;
    const { contractId, businessId: queryBusinessId } = req.query;

    if (contractId) {
      if (!(await contractAllows(req, String(contractId), 'write'))) {
        return res.status(403).json({ message: "You do not have access to this contract" });
      }
      const pos = await storage.getPurchaseOrdersByContract(contractId as string);
      return res.json(pos);
    }

    if (userType === 'sdp_internal') {
      if (queryBusinessId) {
        if (!sdpCanAccessAny(req.user, String(queryBusinessId))) return res.json([]);
        const pos = await storage.getPurchaseOrdersForBusiness(queryBusinessId as string);
        return res.json(pos);
      }
      const pos = await storage.getAllPurchaseOrders();
      return res.json(pos.filter((po: any) => sdpCanAccessAny(req.user, po.contract?.businessId)));
    }

    if (userType !== 'business_user') return res.status(403).json({ message: "Access denied" });
    const business = await storage.getPrimaryBusinessForUser(userId);
    if (!business) return res.json([]);
    const pos = await storage.getPurchaseOrdersForBusiness(business.id);
    res.json(pos.map((po: any) => ({ ...po, contract: po.contract ? contractForViewer(po.contract, 'employer') : po.contract })));
  } catch (error: any) {
    console.error("Error fetching purchase orders:", error);
    res.status(500).json({ message: "Failed to fetch purchase orders" });
  }
}

export async function createPurchaseOrder(req: any, res: Response) {
  try {
    const parsed = insertPurchaseOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = parsed.error.errors[0];
      return res.status(400).json({
        message: firstError?.message || 'Invalid purchase order data',
        errors: parsed.error.errors,
      });
    }
    if (!(await contractAllows(req, parsed.data.contractId, 'write'))) {
      return res.status(403).json({ message: "You do not have access to this contract" });
    }
    const po = await storage.createPurchaseOrder(parsed.data as any);
    res.status(201).json(po);
  } catch (error: any) {
    console.error("Error creating purchase order:", error);
    res.status(500).json({ message: "Failed to create purchase order" });
  }
}

export async function updatePurchaseOrder(req: any, res: Response) {
  try {
    const { id } = req.params;
    const existing = await storage.getPurchaseOrderById(id);
    if (!existing) return res.status(404).json({ message: "Purchase order not found" });
    if (!(await contractAllows(req, existing.contractId, 'write'))) {
      return res.status(403).json({ message: "You do not have access to this purchase order" });
    }
    // PATCH is a partial update — derive an optional/partial shape from the
    // insert schema so callers can send just the fields they want to change.
    const parsed = insertPurchaseOrderSchema.omit({ contractId: true }).partial().safeParse(req.body);
    if (!parsed.success) {
      const firstError = parsed.error.errors[0];
      return res.status(400).json({
        message: firstError?.message || 'Invalid purchase order data',
        errors: parsed.error.errors,
      });
    }
    const po = await storage.updatePurchaseOrder(id, parsed.data as any);
    res.json(po);
  } catch (error: any) {
    console.error("Error updating purchase order:", error);
    res.status(500).json({ message: "Failed to update purchase order" });
  }
}

export async function deletePurchaseOrder(req: any, res: Response) {
  try {
    const { id } = req.params;
    const existing = await storage.getPurchaseOrderById(id);
    if (!existing) return res.status(404).json({ message: "Purchase order not found" });
    if (!(await contractAllows(req, existing.contractId, 'write'))) {
      return res.status(403).json({ message: "You do not have access to this purchase order" });
    }
    await storage.deletePurchaseOrder(id);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ message: "Failed to delete purchase order" });
  }
}
