/** Sending, viewing, signing and recalling a contract. */
import { handle } from "../../../middleware/errorHandler";
import { sendResult } from "../../../lib/result";
import * as service from "./service";

export const getContractForSigning = handle("Failed to fetch contract", async (req, res) =>
  sendResult(res, await service.getContractForSigning({ params: req.params })));

export const recordContractView = handle("Failed to record view", async (req, res) =>
  sendResult(res, await service.recordContractView({ params: req.params, body: req.body, ip: req.ip || req.connection?.remoteAddress || req.headers['x-forwarded-for'], userAgent: req.headers['user-agent'] })));

export const signContract = handle("Failed to sign contract", async (req, res) =>
  sendResult(res, await service.signContract({ params: req.params, body: req.body, ip: req.ip || req.connection?.remoteAddress || req.headers['x-forwarded-for'], userAgent: req.headers['user-agent'] })));

export const listPendingSignatures = handle("Failed to fetch pending contracts", async (req, res) =>
  sendResult(res, await service.listPendingSignatures({ actor: req.user })));

export const createSigningLink = handle("Failed to open the contract for signing", async (req, res) =>
  sendResult(res, await service.createSigningLink({ params: req.params, actor: req.user })));

export const sendForSigning = handle("Failed to send contract", async (req, res) =>
  sendResult(res, await service.sendForSigning({ params: req.params, actor: req.user })));

export const recallContract = handle("Failed to recall contract", async (req, res) =>
  sendResult(res, await service.recallContract({ params: req.params, actor: req.user })));
