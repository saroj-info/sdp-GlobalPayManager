/** Purchase orders of a contract. */
import type { Response } from "express";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export async function listPurchaseOrders(req: any, res: Response) {
  try {
    return sendResult(res, await service.listPurchaseOrders({ actor: req.user, query: req.query }));
  } catch (error: any) {
    console.error("Error fetching purchase orders:", error);
    res.status(500).json({ message: "Failed to fetch purchase orders" });
  }
}

export async function createPurchaseOrder(req: any, res: Response) {
  try {
    return sendResult(res, await service.createPurchaseOrder({ body: req.body, actor: req.user }));
  } catch (error: any) {
    console.error("Error creating purchase order:", error);
    res.status(500).json({ message: "Failed to create purchase order" });
  }
}

export async function updatePurchaseOrder(req: any, res: Response) {
  try {
    return sendResult(res, await service.updatePurchaseOrder({ params: req.params, actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error("Error updating purchase order:", error);
    res.status(500).json({ message: "Failed to update purchase order" });
  }
}

export async function deletePurchaseOrder(req: any, res: Response) {
  try {
    return sendResult(res, await service.deletePurchaseOrder({ params: req.params, actor: req.user }));
  } catch (error: any) {
    res.status(500).json({ message: "Failed to delete purchase order" });
  }
}
