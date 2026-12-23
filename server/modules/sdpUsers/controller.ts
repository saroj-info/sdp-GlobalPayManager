/** SDP staff accounts and their invitations. */
import type { Response } from "express";
import { clientErrorMessage } from "../../lib/dbError";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export async function inviteSdpUser(req: any, res: Response) {
  try {
    return sendResult(res, await service.inviteSdpUser({ actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error("Error creating SDP user invitation:", error);
    if (error.name === 'ZodError') {
      const firstError = error.errors?.[0];
      const message = firstError 
        ? `${firstError.path.join('.')}: ${firstError.message}`
        : "Validation failed";
      return res.status(400).json({ message });
    }
    res.status(400).json({ message: clientErrorMessage(error, "Failed to create invitation") });
  }
}

export async function getSdpUserInvite(req: any, res: Response) {
  try {
    return sendResult(res, await service.getSdpUserInvite({ params: req.params }));
  } catch (error: any) {
    console.error("Error fetching invitation:", error);
    res.status(500).json({ message: "Failed to fetch invitation" });
  }
}

export async function acceptSdpUserInvite(req: any, res: Response) {
  try {
    return sendResult(res, await service.acceptSdpUserInvite({ body: req.body }));
  } catch (error: any) {
    console.error("Error accepting invitation:", error);
    res.status(400).json({ message: "Failed to create account" });
  }
}

export async function listSdpUsers(req: any, res: Response) {
  try {
    return sendResult(res, await service.listSdpUsers({ actor: req.user }));
  } catch (error: any) {
    console.error("Error fetching SDP users:", error);
    res.status(500).json({ message: "Failed to fetch users" });
  }
}

export async function listPendingInvites(req: any, res: Response) {
  try {
    return sendResult(res, await service.listPendingInvites({ actor: req.user }));
  } catch (error: any) {
    console.error("Error fetching pending SDP user invitations:", error);
    res.status(500).json({ message: "Failed to fetch pending invitations" });
  }
}

export async function resendInvite(req: any, res: Response) {
  try {
    return sendResult(res, await service.resendInvite({ params: req.params, actor: req.user }));
  } catch (error: any) {
    console.error("Error resending invitation:", error);
    res.status(400).json({ message: "Failed to resend invitation" });
  }
}

export async function updateSdpUser(req: any, res: Response) {
  try {
    return sendResult(res, await service.updateSdpUser({ params: req.params, body: req.body, actor: req.user }));
  } catch (error: any) {
    console.error("Error updating SDP user:", error);
    res.status(400).json({ message: "Failed to update user" });
  }
}
