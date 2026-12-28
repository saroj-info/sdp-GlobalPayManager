/** Email templates, their versions and the sender settings (SDP). */
import { handle } from "../../middleware/errorHandler";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export const listDefinitions = handle("Failed to fetch email template definitions", async (_req, res) =>
  sendResult(res, await service.listDefinitions()));

export const getDefinition = handle("Failed to fetch email template definition", async (req, res) =>
  sendResult(res, await service.getDefinition({ params: req.params })));

export const listTemplates = handle("Failed to fetch email templates", async (_req, res) =>
  sendResult(res, await service.listTemplates()));

export const listTemplatesByDefinition = handle("Failed to fetch email templates", async (req, res) =>
  sendResult(res, await service.listTemplatesByDefinition({ params: req.params })));

export const getPublishedTemplate = handle("Failed to fetch published email template", async (req, res) =>
  sendResult(res, await service.getPublishedTemplate({ query: req.query, params: req.params })));

export const createTemplate = handle("Failed to create email template", async (req, res) =>
  sendResult(res, await service.createTemplate({ actor: req.user, body: req.body })));

export const updateTemplate = handle("Failed to update email template", async (req, res) =>
  sendResult(res, await service.updateTemplate({ params: req.params, body: req.body })));

export const publishTemplate = handle("Failed to publish email template", async (req, res) =>
  sendResult(res, await service.publishTemplate({ actor: req.user, params: req.params })));

export const listVersions = handle("Failed to fetch email template versions", async (req, res) =>
  sendResult(res, await service.listVersions({ params: req.params })));

export const createVersion = handle("Failed to create email template version", async (req, res) =>
  sendResult(res, await service.createVersion({ actor: req.user, body: req.body, params: req.params })));

export const getSettings = handle("Failed to fetch email settings", async (_req, res) =>
  sendResult(res, await service.getSettings()));

export const updateSettings = handle("Failed to update email settings", async (req, res) =>
  sendResult(res, await service.updateSettings({ body: req.body })));

export const renderTemplate = handle("Failed to render email template", async (req, res) =>
  sendResult(res, await service.renderTemplate({ body: req.body, params: req.params })));

export const sendTestEmail = handle("Failed to send test email", async (req, res) =>
  sendResult(res, await service.sendTestEmail({ body: req.body, params: req.params })));
