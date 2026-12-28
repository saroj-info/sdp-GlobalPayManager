/** Expenses on a timesheet. */
import { fail, ok, type Result } from "../../../lib/result";
import { storage } from "../../../storage";
import { claimUploadedObject, DOCUMENT_LIMITS, UPLOAD_CODE } from "../../../lib/objectStorage/uploadClaims";
import { checkExpenseAccess } from "./access";

export async function listExpenses({ actor, params }: { actor: any; params: Record<string, string> }): Promise<Result> {
  const refused = await checkExpenseAccess(actor, params.id, 'read');
  if (refused) return refused;
  const expenses = await storage.getExpensesByTimesheetId(params.id);
  return ok(expenses);
}

export async function createExpense({ actor, params, body }: { actor: any; params: Record<string, string>; body: any }): Promise<Result> {
  const refused = await checkExpenseAccess(actor, params.id, 'manage');
  if (refused) return refused;
  const { date, category, description, amount, currency, receiptUrl, notes } = body ?? {};
  if (!description || !amount || !date) {
    return fail(400, { message: "date, description and amount are required" });
  }
  if (Number.isNaN(Number(amount)) || Number.isNaN(new Date(date).getTime())) {
    return fail(400, { message: "amount must be a number and date a valid date" });
  }
  let receiptPath: string | null = null;
  if (receiptUrl) {
    const claimed = await claimUploadedObject(actor?.id, receiptUrl, DOCUMENT_LIMITS);
    if (!claimed.ok) return fail(claimed.status, { message: claimed.message, code: UPLOAD_CODE[claimed.reason] });
    receiptPath = claimed.data.objectPath;
  }
  const expense = await storage.createTimesheetExpense({
    timesheetId: params.id,
    date,
    category: category || 'other',
    description,
    amount: String(amount),
    currency: currency || 'AUD',
    receiptUrl: receiptPath,
    notes: notes || null,
  });
  return ok(expense);
}

export async function updateExpense({ actor, params, body: input }: { actor: any; params: Record<string, string>; body: any }): Promise<Result> {
  const refused = await checkExpenseAccess(actor, params.id, 'manage');
  if (refused) return refused;
  const body = input ?? {};
  const patch: Record<string, unknown> = {};
  for (const key of ['category', 'description', 'currency', 'notes'] as const) {
    if (body[key] !== undefined) patch[key] = body[key];
  }
  if (body.receiptUrl === null || body.receiptUrl === '') {
    patch.receiptUrl = null;
  } else if (body.receiptUrl !== undefined) {
    const claimed = await claimUploadedObject(actor?.id, body.receiptUrl, DOCUMENT_LIMITS);
    if (!claimed.ok) return fail(claimed.status, { message: claimed.message, code: UPLOAD_CODE[claimed.reason] });
    patch.receiptUrl = claimed.data.objectPath;
  }
  if (body.amount !== undefined) {
    if (Number.isNaN(Number(body.amount))) return fail(400, { message: "amount must be a number" });
    patch.amount = String(body.amount);
  }
  if (body.date !== undefined) {
    const d = new Date(body.date);
    if (Number.isNaN(d.getTime())) return fail(400, { message: "date must be a valid date" });
    patch.date = d;
  }
  const expense = await storage.updateTimesheetExpense(params.expenseId, patch as any, params.id);
  if (!expense) return fail(404, { message: "Expense not found on this timesheet" });
  return ok(expense);
}

export async function deleteExpense({ actor, params }: { actor: any; params: Record<string, string> }): Promise<Result> {
  const refused = await checkExpenseAccess(actor, params.id, 'manage');
  if (refused) return refused;
  await storage.deleteTimesheetExpense(params.expenseId, params.id);
  return ok({ success: true });
}
