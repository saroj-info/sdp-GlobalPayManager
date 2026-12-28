/** A business's team members and their invitations. */
import { handle } from "../../middleware/errorHandler";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export const listBusinessUsers = handle("Failed to fetch business users", async (req, res) =>
  sendResult(res, await service.listBusinessUsers({ query: req.query, actor: req.user })));

export const getBusinessUsersOverview = handle("Failed to fetch business users overview", async (req, res) =>
  sendResult(res, await service.getBusinessUsersOverview({ query: req.query, actor: req.user })));

export const inviteBusinessUser = handle("Failed to create invitation", async (req, res) =>
  sendResult(res, await service.inviteBusinessUser({ actor: req.user, body: req.body })));

export const getBusinessUserInvite = handle("Failed to fetch invitation", async (req, res) =>
  sendResult(res, await service.getBusinessUserInvite({ params: req.params })));

export const acceptBusinessUserInvite = handle("Failed to create account", async (req, res) =>
  sendResult(res, await service.acceptBusinessUserInvite({ body: req.body })));

export const acceptInviteAsExistingUser = handle("Failed to accept invitation", async (req, res) =>
  sendResult(res, await service.acceptInviteAsExistingUser({ body: req.body, actor: req.user })));

export const listInvites = handle("Failed to fetch invitations", async (req, res) =>
  sendResult(res, await service.listInvites({ actor: req.user })));

export const cancelInvite = handle("Failed to cancel invitation", async (req, res) =>
  sendResult(res, await service.cancelInvite({ params: req.params, actor: req.user })));

export const listMembers = handle("Failed to list team members", async (req, res) =>
  sendResult(res, await service.listMembers({ actor: req.user })));

export const removeMember = handle("Failed to remove member", async (req, res) =>
  sendResult(res, await service.removeMember({ actor: req.user, params: req.params })));
