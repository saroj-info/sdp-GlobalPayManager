/** Pay items. */
import { handle } from "../../middleware/errorHandler";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export const listPayItems = handle("Failed to fetch pay items", async (req, res) =>
  sendResult(res, await service.listPayItems({ actor: req.user, query: req.query })));

export const createPayItem = handle("Failed to create pay item", async (req, res) =>
  sendResult(res, await service.createPayItem({ actor: req.user, body: req.body })));

export const updatePayItem = handle("Failed to update pay item", async (req, res) =>
  sendResult(res, await service.updatePayItem({ params: req.params, actor: req.user, body: req.body })));

export const deletePayItem = handle("Failed to delete pay item", async (req, res) =>
  sendResult(res, await service.deletePayItem({ params: req.params, actor: req.user })));
