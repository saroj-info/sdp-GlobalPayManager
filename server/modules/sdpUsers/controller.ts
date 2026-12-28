/** SDP staff accounts and their invitations. */
import { handle } from "../../middleware/errorHandler";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export const inviteSdpUser = handle("Failed to create invitation", async (req, res) =>
  sendResult(res, await service.inviteSdpUser({ actor: req.user, body: req.body })));

export const getSdpUserInvite = handle("Failed to fetch invitation", async (req, res) =>
  sendResult(res, await service.getSdpUserInvite({ params: req.params })));

export const acceptSdpUserInvite = handle("Failed to create account", async (req, res) =>
  sendResult(res, await service.acceptSdpUserInvite({ body: req.body })));

export const listSdpUsers = handle("Failed to fetch users", async (req, res) =>
  sendResult(res, await service.listSdpUsers({ actor: req.user })));

export const listPendingInvites = handle("Failed to fetch pending invitations", async (req, res) =>
  sendResult(res, await service.listPendingInvites({ actor: req.user })));

export const resendInvite = handle("Failed to resend invitation", async (req, res) =>
  sendResult(res, await service.resendInvite({ params: req.params, actor: req.user })));

export const updateSdpUser = handle("Failed to update user", async (req, res) =>
  sendResult(res, await service.updateSdpUser({ params: req.params, body: req.body, actor: req.user })));
