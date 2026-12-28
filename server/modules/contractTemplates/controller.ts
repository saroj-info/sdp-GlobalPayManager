/** Contract templates, the universal preview and legacy contract instances. */
import { handle } from "../../middleware/errorHandler";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export const listTemplates = handle("Failed to fetch contract templates", async (_req, res) =>
  sendResult(res, await service.listTemplates()));

export const listTemplatesByCountry = handle("Failed to fetch contract templates", async (req, res) =>
  sendResult(res, await service.listTemplatesByCountry({ params: req.params, query: req.query })));

export const createTemplate = handle("Failed to create contract template", async (req, res) =>
  sendResult(res, await service.createTemplate({ actor: req.user, body: req.body })));

export const updateTemplate = handle("Failed to update contract template", async (req, res) =>
  sendResult(res, await service.updateTemplate({ params: req.params, body: req.body })));

export const deleteTemplate = handle("Failed to delete contract template", async (req, res) =>
  sendResult(res, await service.deleteTemplate({ params: req.params })));

export const getUniversalTemplate = handle("Failed to fetch universal contract template", async (_req, res) =>
  sendResult(res, await service.getUniversalTemplate()));

export const previewUniversalContract = handle("Failed to generate contract preview", async (req, res) =>
  sendResult(res, await service.previewUniversalContract({ body: req.body, actor: req.user })));

export const listContractInstances = handle("Failed to fetch contract instances", async (req, res) =>
  sendResult(res, await service.listContractInstances({ actor: req.user })));
