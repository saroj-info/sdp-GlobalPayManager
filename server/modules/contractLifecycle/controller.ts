/** Request handlers; the URLs and access checks are in routes.ts. */
import { sendError, sendFailure } from "../../lib/result";
import { handle } from "../../middleware/errorHandler";
import { claimConfirmationUpload, contractLifecycleService as svc, getConfirmationDownloadUrl } from "./service";
import type { AuthUser } from "./types";

function toAuthUser(req: any): AuthUser | null {
  const u = req.user;
  if (!u?.id) return null;
  return {
    id: u.id,
    userType: u.userType,
    sdpRole: u.sdpRole ?? null,
    accessibleBusinessIds: Array.isArray(u.accessibleBusinessIds) ? u.accessibleBusinessIds : null,
  };
}

export const renewContract = handle("Failed to renew the contract", async (req, res) => {
  const user = toAuthUser(req);
  if (!user) return sendError(res, 401, { message: "Unauthorized" });
  const result = await svc.renewContract(user, req.params.id, req.body ?? {});
  if (!result.ok) return sendFailure(res, result);
  return res.status(201).json(result.data);
});

export const extendContract = handle("Failed to extend the contract", async (req, res) => {
  const user = toAuthUser(req);
  if (!user) return sendError(res, 401, { message: "Unauthorized" });
  const result = await svc.extendContract(user, req.params.id, req.body ?? {});
  if (!result.ok) return sendFailure(res, result);
  return res.json(result.data);
});

export const saveHostClientConfirmation = handle("Failed to save the host client confirmation", async (req, res) => {
  const user = toAuthUser(req);
  if (!user) return sendError(res, 401, { message: "Unauthorized" });
  const result = await svc.setHostClientConfirmation(user, req.params.id, req.body ?? {});
  if (!result.ok) return sendFailure(res, result);
  return res.json(result.data);
});

export const recordAcknowledgment = handle("Failed to record the acknowledgment", async (req, res) => {
  const user = toAuthUser(req);
  if (!user) return sendError(res, 401, { message: "Unauthorized" });
  const result = await svc.recordAcknowledgment(user, req.params.id, req.body ?? {});
  if (!result.ok) return sendFailure(res, result);
  return res.json(result.data);
});

export const checkDeletion = handle("Failed to check the contract", async (req, res) => {
  const user = toAuthUser(req);
  if (!user) return sendError(res, 401, { message: "Unauthorized" });
  const result = await svc.getDeletionCheck(user, req.params.id);
  if (!result.ok) return sendFailure(res, result);
  res.setHeader("Cache-Control", "no-store");
  return res.json(result.data);
});

export const deleteContract = handle("Failed to delete the contract", async (req, res) => {
  const user = toAuthUser(req);
  if (!user) return sendError(res, 401, { message: "Unauthorized" });
  const result = await svc.deleteContract(user, req.params.id);
  if (!result.ok) return sendFailure(res, result);
  return res.status(204).end();
});

export const claimConfirmationDocument = handle("Failed to store the confirmation file", async (req, res) => {
  const user = toAuthUser(req);
  if (!user) return sendError(res, 401, { message: "Unauthorized" });
  const result = await claimConfirmationUpload(user, req.body?.documentURL);
  return result.ok ? res.json(result.data) : sendFailure(res, result);
});

export const getConfirmationDocumentUrl = handle("Failed to generate download URL", async (req, res) => {
  const result = await getConfirmationDownloadUrl(req.user, req.params.id);
  return result.ok ? res.json(result.data) : sendFailure(res, result);
});
