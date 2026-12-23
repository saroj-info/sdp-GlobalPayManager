/** A business's team members and their invitations. */
import type { Response } from "express";
import { clientErrorMessage } from "../../lib/dbError";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export async function listBusinessUsers(req: any, res: Response) {
  try {
    return sendResult(res, await service.listBusinessUsers({ query: req.query, actor: req.user }));
  } catch (error: any) {
    console.error('Error fetching business users:', error);
    res.status(500).json({ message: "Failed to fetch business users" });
  }
}

export async function getBusinessUsersOverview(req: any, res: Response) {
  try {
    return sendResult(res, await service.getBusinessUsersOverview({ query: req.query, actor: req.user }));
  } catch (error: any) {
    console.error('Error fetching business users overview:', error);
    res.status(500).json({ message: "Failed to fetch business users overview" });
  }
}

export async function inviteBusinessUser(req: any, res: Response) {
  try {
    return sendResult(res, await service.inviteBusinessUser({ actor: req.user, body: req.body }));
  } catch (error: any) {
    // Manual stringify — see comment above. The raw error here can be a
    // ZodError from insertBusinessUserInviteSchema.parse whose property
    // descriptors crash Node v25's util.inspect.
    console.error("Error creating business user invitation:", {
      message: error?.message ?? String(error),
      code: error?.code,
      issues: Array.isArray(error?.issues) ? error.issues : undefined,
    });
    // Surface a meaningful 400 to the client when validation failed so the
    // toast shows something useful instead of the generic "Failed to create
    // invitation" message.
    const isValidationError = Array.isArray(error?.issues) || error?.name === 'ZodError';
    const firstIssue = isValidationError ? error.issues?.[0]?.message : undefined;
    res.status(400).json({
      message: firstIssue || clientErrorMessage(error, "Failed to create invitation"),
    });
  }
}

export async function getBusinessUserInvite(req: any, res: Response) {
  try {
    return sendResult(res, await service.getBusinessUserInvite({ params: req.params }));
  } catch (error: any) {
    console.error("Error fetching business user invitation:", error);
    res.status(500).json({ message: "Failed to fetch invitation" });
  }
}

export async function acceptBusinessUserInvite(req: any, res: Response) {
  try {
    return sendResult(res, await service.acceptBusinessUserInvite({ body: req.body }));
  } catch (error: any) {
    console.error("Error accepting business user invitation:", error);
    res.status(400).json({ message: "Failed to create account" });
  }
}

export async function acceptInviteAsExistingUser(req: any, res: Response) {
  try {
    return sendResult(res, await service.acceptInviteAsExistingUser({ body: req.body, actor: req.user }));
  } catch (error: any) {
    console.error("Error accepting invitation for an existing user:", error?.message ?? String(error));
    res.status(500).json({ message: "Failed to accept invitation" });
  }
}

export async function listInvites(req: any, res: Response) {
  try {
    return sendResult(res, await service.listInvites({ actor: req.user }));
  } catch (error: any) {
    console.error("Error fetching business user invitations:", error);
    res.status(500).json({ message: "Failed to fetch invitations" });
  }
}

export async function cancelInvite(req: any, res: Response) {
  try {
    return sendResult(res, await service.cancelInvite({ params: req.params, actor: req.user }));
  } catch (error: any) {
    console.error("Error cancelling business user invitation:", error);
    res.status(500).json({ message: "Failed to cancel invitation" });
  }
}

export async function listMembers(req: any, res: Response) {
  try {
    return sendResult(res, await service.listMembers({ actor: req.user }));
  } catch (error: any) {
    console.error("Error listing business members:", error);
    res.status(500).json({ message: "Failed to list team members" });
  }
}

export async function removeMember(req: any, res: Response) {
  try {
    return sendResult(res, await service.removeMember({ actor: req.user, params: req.params }));
  } catch (error: any) {
    console.error("Error removing business member:", error);
    res.status(500).json({ message: "Failed to remove member" });
  }
}
