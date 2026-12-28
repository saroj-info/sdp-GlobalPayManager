/** Request handlers; the URLs and access checks are in routes.ts. */
import { sendFailure } from "../../lib/result";
import { handle } from "../../middleware/errorHandler";
import * as requests from "./contractTerms";
import { billingTermsService as svc } from "./service";

export const getCurrentTerms = handle("Failed to load billing terms", async (req, res) => {
  const result = await requests.getCurrentTerms(req.user, req.query);
  return result.ok ? res.json(result.data) : sendFailure(res, result);
});

export const claimSignedDocument = handle("Failed to store the signed document", async (req, res) => {
  const result = await requests.claimSignedDocument(req.user, req.body?.documentURL);
  return result.ok ? res.json(result.data) : sendFailure(res, result);
});

export const getAcceptance = handle("Failed to load billing terms acceptance", async (req, res) => {
  const result = await requests.getAcceptance(req.user, req.params.id);
  return result.ok ? res.json(result.data) : sendFailure(res, result);
});

export const acceptTerms = handle("Failed to record the billing terms acceptance", async (req, res) => {
  const result = await requests.acceptTerms(req.user, req.params.id, {
    acceptance: req.body?.billingTermsAcceptance ?? req.body,
    ip: req.ip || req.connection?.remoteAddress || req.headers['x-forwarded-for'],
    userAgent: req.headers['user-agent'],
  });
  return result.ok ? res.status(201).json(result.data) : sendFailure(res, result);
});

export const getSignedDocumentUrl = handle("Failed to generate download URL", async (req, res) => {
  const result = await requests.getSignedDocumentUrl(req.user, req.params.id);
  return result.ok ? res.json(result.data) : sendFailure(res, result);
});

// ---- admin ---------------------------------------------------------------
export const getAdminOverview = handle("Failed to load billing terms", async (_req, res) =>
  res.json(await svc.adminOverview()));

export const listVersions = handle("Failed to load versions", async (_req, res) =>
  res.json({ items: await svc.listVersions() }));

export const previewTerms = handle("Failed to preview the terms", async (req, res) => {
  const result = svc.adminPreview(req.body);
  if (!result.ok) return sendFailure(res, result);
  return res.json(result.data);
});

export const createDraft = handle("Failed to save draft", async (req, res) => {
  const result = await svc.adminCreateDraft(req.user.id, req.body);
  if (!result.ok) return sendFailure(res, result);
  return res.status(201).json(result.data);
});

export const updateDraft = handle("Failed to save draft", async (req, res) => {
  const result = await svc.adminUpdateDraft(req.user.id, req.params.id, req.body);
  if (!result.ok) return sendFailure(res, result);
  return res.json(result.data);
});

export const publishDraft = handle("Failed to publish", async (req, res) => {
  const result = await svc.adminPublish(req.user.id, req.params.id, req.body ?? {});
  if (!result.ok) return sendFailure(res, result);
  return res.json(result.data);
});
