/** Files attached to a timesheet. */
import type { Response } from "express";
import { sendResult } from "../../../lib/result";
import * as service from "./service";

export async function addAttachment(req: any, res: Response) {
  try {
    return sendResult(res, await service.addAttachment({ params: req.params, actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error("Error creating timesheet attachment:", error);
    res.status(400).json({ message: "Failed to create timesheet attachment" });
  }
}

export async function listAttachments(req: any, res: Response) {
  try {
    return sendResult(res, await service.listAttachments({ params: req.params, actor: req.user }));
  } catch (error: any) {
    console.error("Error fetching timesheet attachments:", error);
    res.status(500).json({ message: "Failed to fetch timesheet attachments" });
  }
}

export async function deleteAttachment(req: any, res: Response) {
  try {
    return sendResult(res, await service.deleteAttachment({ params: req.params, actor: req.user }));
  } catch (error: any) {
    console.error("Error deleting timesheet attachment:", error);
    res.status(400).json({ message: "Failed to delete timesheet attachment" });
  }
}
