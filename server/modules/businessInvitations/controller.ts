/** A contractor invites a business, and the business approves the worker. */
import { handle } from "../../middleware/errorHandler";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export const createBusinessInvitation = handle("Failed to create business invitation", async (req, res) =>
  sendResult(res, await service.createBusinessInvitation({ actor: req.user, body: req.body })));

export const listBusinessInvitations = handle("Failed to fetch business invitations", async (req, res) =>
  sendResult(res, await service.listBusinessInvitations({ actor: req.user })));

export const getBusinessInvitation = handle("Failed to fetch business invitation", async (req, res) =>
  sendResult(res, await service.getBusinessInvitation({ params: req.params })));

export const registerInvitedBusiness = handle("Failed to process registration", async (req, res) =>
  sendResult(res, await service.registerInvitedBusiness({ params: req.params, body: req.body })));

export const decideWorkerApproval = handle("Failed to process approval", async (req, res) =>
  sendResult(res, await service.decideWorkerApproval({ params: req.params, body: req.body })));
