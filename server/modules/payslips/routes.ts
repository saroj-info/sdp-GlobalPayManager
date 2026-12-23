import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

/** Payslips and their files. */
export function registerPayslipRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/payslips", authMiddleware, controller.listPayslips);
  app.get("/api/payslips/business/:businessId", authMiddleware, controller.listPayslipsByBusiness);
  app.get("/api/payslips/worker/:workerId", authMiddleware, controller.listPayslipsByWorker);
  app.get("/api/payslips/:id/download-url", authMiddleware, controller.getPayslipDownloadUrl);
  app.post("/api/payslips", authMiddleware, controller.createPayslip);
  app.patch("/api/payslips/:id", authMiddleware, controller.updatePayslip);
  app.delete("/api/payslips/:id", authMiddleware, controller.deletePayslip);
  app.put("/api/payslip-documents", authMiddleware, controller.claimPayslipDocument);
}
