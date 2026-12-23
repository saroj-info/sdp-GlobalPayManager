/** Leave requests. */
import type { Response } from "express";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export async function listLeaveRequests(req: any, res: Response) {
  try {
    return sendResult(res, await service.listLeaveRequests({ actor: req.user }));
  } catch (error: any) {
    console.error("Error fetching leave requests:", error);
    res.status(500).json({ message: "Failed to fetch leave requests" });
  }
}

export async function createLeaveRequest(req: any, res: Response) {
  try {
    return sendResult(res, await service.createLeaveRequest({ actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error("Error creating leave request:", error);
    res.status(400).json({ message: "Failed to create leave request" });
  }
}

export async function decideLeaveRequest(req: any, res: Response) {
  try {
    return sendResult(res, await service.decideLeaveRequest({ params: req.params, body: req.body, actor: req.user }));
  } catch (error: any) {
    console.error("Error updating leave request status:", error);
    res.status(400).json({ message: "Failed to update leave request status" });
  }
}

export async function updateLeaveRequest(req: any, res: Response) {
  try {
    return sendResult(res, await service.updateLeaveRequest({ params: req.params, actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error("Error editing leave request:", error);
    res.status(400).json({ message: "Failed to edit leave request" });
  }
}
