/** Purchase orders of a contract. */
import { handle } from "../../middleware/errorHandler";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export const listPurchaseOrders = handle("Failed to fetch purchase orders", async (req, res) =>
  sendResult(res, await service.listPurchaseOrders({ actor: req.user, query: req.query })));

export const createPurchaseOrder = handle("Failed to create purchase order", async (req, res) =>
  sendResult(res, await service.createPurchaseOrder({ body: req.body, actor: req.user })));

export const updatePurchaseOrder = handle("Failed to update purchase order", async (req, res) =>
  sendResult(res, await service.updatePurchaseOrder({ params: req.params, actor: req.user, body: req.body })));

export const deletePurchaseOrder = handle("Failed to delete purchase order", async (req, res) =>
  sendResult(res, await service.deletePurchaseOrder({ params: req.params, actor: req.user })));
