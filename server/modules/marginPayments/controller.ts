/** Margin payments to businesses. */
import { handle } from "../../middleware/errorHandler";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export const listMarginPayments = handle("Failed to fetch margin payments", async (req, res) =>
  sendResult(res, await service.listMarginPayments({ query: req.query, actor: req.user })));

export const createMarginPayment = handle("Failed to create margin payment", async (req, res) =>
  sendResult(res, await service.createMarginPayment({ actor: req.user, body: req.body })));

export const updateMarginPayment = handle("Failed to update margin payment", async (req, res) =>
  sendResult(res, await service.updateMarginPayment({ params: req.params, actor: req.user, body: req.body })));

export const deleteMarginPayment = handle("Failed to delete margin payment", async (req, res) =>
  sendResult(res, await service.deleteMarginPayment({ params: req.params, actor: req.user })));
