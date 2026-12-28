/** Rate, tier discount, billing and remuneration lines of a contract. */
import { handle } from "../../../middleware/errorHandler";
import { sendResult } from "../../../lib/result";
import * as service from "./service";

export const listRateLines = handle("Failed to fetch rate lines", async (req, res) =>
  sendResult(res, await service.listRateLines({ params: req.params, viewer: req.contractViewer })));

export const listTierDiscounts = handle("Failed to fetch tier discounts", async (req, res) =>
  sendResult(res, await service.listTierDiscounts({ params: req.params, actor: req.user })));

export const createRateLine = handle("Failed to create rate line", async (req, res) =>
  sendResult(res, await service.createRateLine({ params: req.params, actor: req.user, body: req.body })));

export const replaceRateLines = handle("Failed to replace rate lines", async (req, res) =>
  sendResult(res, await service.replaceRateLines({ params: req.params, body: req.body, actor: req.user })));

export const updateRateLine = handle("Failed to update rate line", async (req, res) =>
  sendResult(res, await service.updateRateLine({ params: req.params, actor: req.user, body: req.body, contract: req.contract })));

export const deleteRateLine = handle("Failed to delete rate line", async (req, res) =>
  sendResult(res, await service.deleteRateLine({ params: req.params })));

export const listBillingLines = handle("Failed to fetch billing lines", async (req, res) =>
  sendResult(res, await service.listBillingLines({ params: req.params })));

export const createBillingLine = handle("Failed to create billing line", async (req, res) =>
  sendResult(res, await service.createBillingLine({ params: req.params, body: req.body })));

export const replaceBillingLines = handle("Failed to replace billing lines", async (req, res) =>
  sendResult(res, await service.replaceBillingLines({ params: req.params, body: req.body })));

export const updateBillingLine = handle("Failed to update billing line", async (req, res) =>
  sendResult(res, await service.updateBillingLine({ params: req.params, body: req.body })));

export const deleteBillingLine = handle("Failed to delete billing line", async (req, res) =>
  sendResult(res, await service.deleteBillingLine({ params: req.params })));

export const listRemunerationLines = handle("Failed to fetch remuneration lines", async (req, res) =>
  sendResult(res, await service.listRemunerationLines({ params: req.params })));

export const createRemunerationLine = handle("Failed to create remuneration line", async (req, res) =>
  sendResult(res, await service.createRemunerationLine({ params: req.params, body: req.body })));

export const updateRemunerationLine = handle("Failed to update remuneration line", async (req, res) =>
  sendResult(res, await service.updateRemunerationLine({ params: req.params, body: req.body })));

export const deleteRemunerationLine = handle("Failed to delete remuneration line", async (req, res) =>
  sendResult(res, await service.deleteRemunerationLine({ params: req.params })));
