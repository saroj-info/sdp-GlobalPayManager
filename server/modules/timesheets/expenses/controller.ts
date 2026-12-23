/** Expenses on a timesheet. */
import type { Response } from "express";
import { storage } from "../../../storage";
import { claimUploadedObject, DOCUMENT_LIMITS, UPLOAD_CODE } from "../../../uploadClaims";
import { loadTimesheetForExpenses } from "./access";

export async function listExpenses(req: any, res: Response) {
  try {
    if (!(await loadTimesheetForExpenses(req, res, 'read'))) return;
    const expenses = await storage.getExpensesByTimesheetId(req.params.id);
    res.json(expenses);
  } catch (error: any) {
    res.status(500).json({ message: "Failed to fetch expenses" });
  }
}

export async function createExpense(req: any, res: Response) {
  try {
    if (!(await loadTimesheetForExpenses(req, res, 'manage'))) return;
    const { date, category, description, amount, currency, receiptUrl, notes } = req.body ?? {};
    if (!description || !amount || !date) {
      return res.status(400).json({ message: "date, description and amount are required" });
    }
    if (Number.isNaN(Number(amount)) || Number.isNaN(new Date(date).getTime())) {
      return res.status(400).json({ message: "amount must be a number and date a valid date" });
    }
    let receiptPath: string | null = null;
    if (receiptUrl) {
      const claimed = await claimUploadedObject(req.user?.id, receiptUrl, DOCUMENT_LIMITS);
      if (!claimed.ok) return res.status(claimed.status).json({ message: claimed.message, code: UPLOAD_CODE[claimed.reason] });
      receiptPath = claimed.data.objectPath;
    }
    const expense = await storage.createTimesheetExpense({
      timesheetId: req.params.id,
      date,
      category: category || 'other',
      description,
      amount: String(amount),
      currency: currency || 'AUD',
      receiptUrl: receiptPath,
      notes: notes || null,
    });
    res.json(expense);
  } catch (error: any) {
    console.error("Error creating expense:", error?.message ?? String(error));
    res.status(500).json({ message: "Failed to create expense" });
  }
}

export async function updateExpense(req: any, res: Response) {
  try {
    if (!(await loadTimesheetForExpenses(req, res, 'manage'))) return;
    const body = req.body ?? {};
    const patch: Record<string, unknown> = {};
    for (const key of ['category', 'description', 'currency', 'notes'] as const) {
      if (body[key] !== undefined) patch[key] = body[key];
    }
    if (body.receiptUrl === null || body.receiptUrl === '') {
      patch.receiptUrl = null;
    } else if (body.receiptUrl !== undefined) {
      const claimed = await claimUploadedObject(req.user?.id, body.receiptUrl, DOCUMENT_LIMITS);
      if (!claimed.ok) return res.status(claimed.status).json({ message: claimed.message, code: UPLOAD_CODE[claimed.reason] });
      patch.receiptUrl = claimed.data.objectPath;
    }
    if (body.amount !== undefined) {
      if (Number.isNaN(Number(body.amount))) return res.status(400).json({ message: "amount must be a number" });
      patch.amount = String(body.amount);
    }
    if (body.date !== undefined) {
      const d = new Date(body.date);
      if (Number.isNaN(d.getTime())) return res.status(400).json({ message: "date must be a valid date" });
      patch.date = d;
    }
    const expense = await storage.updateTimesheetExpense(req.params.expenseId, patch as any, req.params.id);
    if (!expense) return res.status(404).json({ message: "Expense not found on this timesheet" });
    res.json(expense);
  } catch (error: any) {
    res.status(500).json({ message: "Failed to update expense" });
  }
}

export async function deleteExpense(req: any, res: Response) {
  try {
    if (!(await loadTimesheetForExpenses(req, res, 'manage'))) return;
    await storage.deleteTimesheetExpense(req.params.expenseId, req.params.id);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ message: "Failed to delete expense" });
  }
}
