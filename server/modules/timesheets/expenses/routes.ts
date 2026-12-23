import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

/** Expenses on a timesheet. */
export function registerTimesheetExpenseRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/timesheets/:id/expenses", authMiddleware, controller.listExpenses);
  app.post("/api/timesheets/:id/expenses", authMiddleware, controller.createExpense);
  app.patch("/api/timesheets/:id/expenses/:expenseId", authMiddleware, controller.updateExpense);
  app.delete("/api/timesheets/:id/expenses/:expenseId", authMiddleware, controller.deleteExpense);
}
