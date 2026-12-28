/** Contracts: list, create, edit and change history. */
import { handle } from "../../middleware/errorHandler";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export const listAllContracts = handle("Failed to fetch contracts", async (req, res) =>
  sendResult(res, await service.listAllContracts({ actor: req.user })));

export const listContractsByBusiness = handle("Failed to fetch contracts", async (req, res) =>
  sendResult(res, await service.listContractsByBusiness({ actor: req.user, params: req.params })));

export const listContractsByWorker = handle("Failed to fetch contracts", async (req, res) =>
  sendResult(res, await service.listContractsByWorker({ actor: req.user, params: req.params })));

export const createContract = handle("Failed to create contract. Please check your information and try again.", async (req, res) =>
  sendResult(res, await service.createContract({ actor: req.user, body: req.body, ip: req.ip || req.connection?.remoteAddress || req.headers['x-forwarded-for'], userAgent: req.headers['user-agent'] })), {
  messages: {
    CONFLICT: "A contract with these details already exists",
    INVALID_REFERENCE: "Invalid reference: Please check the worker, business, country, or template selection",
    MISSING_FIELD: "Missing required fields. Please fill in all required contract information.",
  },
});

export const updateContract = handle("Failed to update contract. Please check your information and try again.", async (req, res) =>
  sendResult(res, await service.updateContract({ params: req.params, actor: req.user, body: req.body, ip: req.ip || req.connection?.remoteAddress || req.headers['x-forwarded-for'], userAgent: req.headers['user-agent'], viewer: req.contractViewer })), {
  messages: {
    CONFLICT: "A contract with these details already exists",
    INVALID_REFERENCE: "Invalid reference: Please check the worker, business, country, or template selection",
    MISSING_FIELD: "Missing required fields. Please fill in all required contract information.",
  },
});

export const refreshContractDocument = handle("Failed to refresh contract document", async (req, res) =>
  sendResult(res, await service.refreshContractDocument({ params: req.params, actor: req.user })));

export const getContractChangeLog = handle("Failed to fetch change log", async (req, res) =>
  sendResult(res, await service.getContractChangeLog({ params: req.params, actor: req.user })));

export const renegotiateContract = handle("Failed to renegotiate contract", async (req, res) =>
  sendResult(res, await service.renegotiateContract({ params: req.params, actor: req.user })));
