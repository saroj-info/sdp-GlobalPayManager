/** A contractor invites a business, and the business approves the worker. */
import type { Response } from "express";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export async function createBusinessInvitation(req: any, res: Response) {
  try {
    return sendResult(res, await service.createBusinessInvitation({ actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error("Error creating business invitation:", error);
    res.status(400).json({ message: "Failed to create business invitation" });
  }
}

export async function listBusinessInvitations(req: any, res: Response) {
  try {
    return sendResult(res, await service.listBusinessInvitations({ actor: req.user }));
  } catch (error: any) {
    console.error("Error fetching business invitations:", error);
    res.status(500).json({ message: "Failed to fetch business invitations" });
  }
}

export async function getBusinessInvitation(req: any, res: Response) {
  try {
    return sendResult(res, await service.getBusinessInvitation({ params: req.params }));
  } catch (error: any) {
    console.error("Error fetching business invitation:", error);
    res.status(500).json({ message: "Failed to fetch business invitation" });
  }
}

export async function registerInvitedBusiness(req: any, res: Response) {
  try {
    return sendResult(res, await service.registerInvitedBusiness({ params: req.params, body: req.body }));
  } catch (error: any) {
    console.error("Error processing business registration:", error);
    res.status(400).json({ message: "Failed to process registration" });
  }
}

export async function decideWorkerApproval(req: any, res: Response) {
  try {
    return sendResult(res, await service.decideWorkerApproval({ params: req.params, body: req.body }));
  } catch (error: any) {
    console.error("Error processing worker approval:", error);
    res.status(500).json({ message: "Failed to process approval" });
  }
}
