import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

export function registerPayInterpretationRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/pay-interpretations/engines", authMiddleware, controller.listEngines);
  app.get("/api/pay-interpretations", authMiddleware, controller.listInterpretations);
  app.get("/api/pay-interpretations/export/payroll-csv", authMiddleware, controller.exportPayrollCsv);
  app.post("/api/pay-interpretations/preview-scenario", authMiddleware, controller.previewScenario);
  app.get("/api/pay-interpretations/timesheet/:timesheetId", authMiddleware, controller.getForTimesheet);
  app.post("/api/pay-interpretations/timesheet/:timesheetId/run", authMiddleware, controller.runForTimesheet);
  app.post("/api/pay-interpretations/bulk-confirm", authMiddleware, controller.bulkConfirm);
  app.get("/api/pay-interpretations/:id", authMiddleware, controller.getInterpretation);
  app.put("/api/pay-interpretations/:id/lines", authMiddleware, controller.overrideLines);
  app.post("/api/pay-interpretations/:id/reset", authMiddleware, controller.resetInterpretation);
  app.post("/api/pay-interpretations/:id/confirm", authMiddleware, controller.confirmInterpretation);
  app.get("/api/pay-interpretation-rules", authMiddleware, controller.listRules);
  app.put("/api/pay-interpretation-rules", authMiddleware, controller.saveRule);
  app.delete("/api/pay-interpretation-rules/:id", authMiddleware, controller.deleteRule);
}
