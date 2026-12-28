/** Expenses on a timesheet. */
import { handle } from "../../../middleware/errorHandler";
import { sendResult } from "../../../lib/result";
import * as service from "./service";

export const listExpenses = handle("Failed to fetch expenses", async (req, res) =>
  sendResult(res, await service.listExpenses({ actor: req.user, params: req.params })));

export const createExpense = handle("Failed to create expense", async (req, res) =>
  sendResult(res, await service.createExpense({ actor: req.user, params: req.params, body: req.body })));

export const updateExpense = handle("Failed to update expense", async (req, res) =>
  sendResult(res, await service.updateExpense({ actor: req.user, params: req.params, body: req.body })));

export const deleteExpense = handle("Failed to delete expense", async (req, res) =>
  sendResult(res, await service.deleteExpense({ actor: req.user, params: req.params })));
