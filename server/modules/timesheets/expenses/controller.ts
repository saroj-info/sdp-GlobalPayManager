/** Expenses on a timesheet. */
import type { Response } from "express";
import { sendResult } from "../../../lib/result";
import * as service from "./service";

export async function listExpenses(req: any, res: Response) {
  try {
    return sendResult(res, await service.listExpenses({ actor: req.user, params: req.params }));
  } catch (error: any) {
    res.status(500).json({ message: "Failed to fetch expenses" });
  }
}

export async function createExpense(req: any, res: Response) {
  try {
    return sendResult(res, await service.createExpense({ actor: req.user, params: req.params, body: req.body }));
  } catch (error: any) {
    console.error("Error creating expense:", error?.message ?? String(error));
    res.status(500).json({ message: "Failed to create expense" });
  }
}

export async function updateExpense(req: any, res: Response) {
  try {
    return sendResult(res, await service.updateExpense({ actor: req.user, params: req.params, body: req.body }));
  } catch (error: any) {
    res.status(500).json({ message: "Failed to update expense" });
  }
}

export async function deleteExpense(req: any, res: Response) {
  try {
    return sendResult(res, await service.deleteExpense({ actor: req.user, params: req.params }));
  } catch (error: any) {
    res.status(500).json({ message: "Failed to delete expense" });
  }
}
