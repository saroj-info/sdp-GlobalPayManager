import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

/** Pay items. */
export function registerPayItemRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/pay-items", authMiddleware, controller.listPayItems);
  app.post("/api/pay-items", authMiddleware, controller.createPayItem);
  app.patch("/api/pay-items/:id", authMiddleware, controller.updatePayItem);
  app.delete("/api/pay-items/:id", authMiddleware, controller.deletePayItem);
}
