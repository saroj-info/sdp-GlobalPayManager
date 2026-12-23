import type { Express, RequestHandler } from "express";
import { sdpStaff } from "../../middleware/sdpRoles";
import * as controller from "./controller";

/** Margin payments to businesses. */
export function registerMarginPaymentRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/margin-payments", authMiddleware, controller.listMarginPayments);
  app.post("/api/margin-payments", authMiddleware, sdpStaff, controller.createMarginPayment);
  app.patch("/api/margin-payments/:id", authMiddleware, sdpStaff, controller.updateMarginPayment);
  app.delete("/api/margin-payments/:id", authMiddleware, sdpStaff, controller.deleteMarginPayment);
}
