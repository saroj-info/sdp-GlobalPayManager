import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

/** Purchase orders of a contract. */
export function registerPurchaseOrderRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/purchase-orders", authMiddleware, controller.listPurchaseOrders);
  app.post("/api/purchase-orders", authMiddleware, controller.createPurchaseOrder);
  app.patch("/api/purchase-orders/:id", authMiddleware, controller.updatePurchaseOrder);
  app.delete("/api/purchase-orders/:id", authMiddleware, controller.deletePurchaseOrder);
}
