/** Workers. */
import { handle } from "../../middleware/errorHandler";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export const listAllWorkers = handle("Failed to fetch workers", async (req, res) =>
  sendResult(res, await service.listAllWorkers({ actor: req.user })));

export const listProvidedWorkers = handle("Failed to fetch provided workers", async (req, res) =>
  sendResult(res, await service.listProvidedWorkers({ actor: req.user })));

export const createWorker = handle("Failed to create worker. Please check your information and try again.", async (req, res) =>
  sendResult(res, await service.createWorker({ actor: req.user, body: req.body })), {
  messages: {
    CONFLICT: "A worker with this email already exists",
    INVALID_REFERENCE: "Invalid business or country reference",
    MISSING_FIELD: "Missing required fields. Please fill in all required information.",
  },
});

export const getMyWorkerProfile = handle("Failed to fetch worker profile", async (req, res) =>
  sendResult(res, await service.getMyWorkerProfile({ actor: req.user })));

export const updateMyWorkerProfile = handle("Failed to update worker profile", async (req, res) =>
  sendResult(res, await service.updateMyWorkerProfile({ actor: req.user, body: req.body })));

export const updateWorker = handle("Failed to update worker", async (req, res) =>
  sendResult(res, await service.updateWorker({ actor: req.user, params: req.params, body: req.body })));

export const getWorkerLockStatus = handle("Failed to fetch worker lock status", async (req, res) =>
  sendResult(res, await service.getWorkerLockStatus({ params: req.params, actor: req.user })));

export const getWorkerChangeLog = handle("Failed to fetch worker change log", async (req, res) =>
  sendResult(res, await service.getWorkerChangeLog({ params: req.params, query: req.query, actor: req.user })));

export const unlinkWorkerFromBusiness = handle("Failed to unlink worker from business", async (req, res) =>
  sendResult(res, await service.unlinkWorkerFromBusiness({ actor: req.user, params: req.params, body: req.body })));

export const resendWorkerInvitation = handle("Failed to resend invitation", async (req, res) =>
  sendResult(res, await service.resendWorkerInvitation({ params: req.params, actor: req.user })));
