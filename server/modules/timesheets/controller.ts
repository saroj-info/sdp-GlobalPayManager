/** Timesheets: list, create, edit, submit and delete. */
import type { Response } from "express";
import { z } from "zod";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export async function listAllTimesheets(req: any, res: Response) {
  try {
    return sendResult(res, await service.listAllTimesheets({ actor: req.user }));
  } catch (error: any) {
    console.error("Error fetching timesheets:", error);
    res.status(500).json({ message: "Failed to fetch timesheets" });
  }
}

export async function createTimesheet(req: any, res: Response) {
  try {
    return sendResult(res, await service.createTimesheet({ actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error("Error creating timesheet:", error);
    res.status(400).json({ message: "Failed to create timesheet" });
  }
}

export async function submitTimesheet(req: any, res: Response) {
  try {
    return sendResult(res, await service.submitTimesheet({ params: req.params, actor: req.user }));
  } catch (error: any) {
    console.error("Error submitting timesheet:", error);
    res.status(400).json({ message: "Failed to submit timesheet" });
  }
}

export async function updateTimesheet(req: any, res: Response) {
  try {
    return sendResult(res, await service.updateTimesheet({ params: req.params, actor: req.user, body: req.body }));
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: "Invalid input", errors: error.errors });
    }
    console.error("Error updating timesheet:", error?.message ?? String(error));
    res.status(500).json({ message: "Failed to update timesheet" });
  }
}

export async function deleteTimesheet(req: any, res: Response) {
  try {
    return sendResult(res, await service.deleteTimesheet({ params: req.params, actor: req.user }));
  } catch (error: any) {
    console.error("Error deleting timesheet:", error);
    res.status(400).json({ message: "Failed to delete timesheet" });
  }
}
