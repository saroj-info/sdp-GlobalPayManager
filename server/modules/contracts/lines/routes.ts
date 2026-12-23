import type { Express, RequestHandler } from "express";
import { guardContract } from "../../../lib/access";
import { sdpOnlyMiddleware } from "../../../middleware/sdpOnly";
import * as controller from "./controller";

/** Rate, tier discount, billing and remuneration lines of a contract. */
export function registerContractLineRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/contracts/:id/rate-lines", authMiddleware, guardContract("read"), controller.listRateLines);
  app.get("/api/contracts/:id/tier-discounts", authMiddleware, guardContract("read_internal"), controller.listTierDiscounts);
  app.post("/api/contracts/:id/rate-lines", authMiddleware, guardContract("write"), controller.createRateLine);
  app.post("/api/contracts/:id/rate-lines/replace", authMiddleware, guardContract("write"), controller.replaceRateLines);
  app.patch("/api/contracts/:id/rate-lines/:lineId", authMiddleware, guardContract("write"), controller.updateRateLine);
  app.delete("/api/contracts/:id/rate-lines/:lineId", authMiddleware, guardContract("write"), controller.deleteRateLine);
  app.get("/api/contracts/:id/billing-lines", authMiddleware, sdpOnlyMiddleware, guardContract("sdp"), controller.listBillingLines);
  app.post("/api/contracts/:id/billing-lines", authMiddleware, sdpOnlyMiddleware, guardContract("sdp"), controller.createBillingLine);
  app.put("/api/contracts/:id/billing-lines", authMiddleware, sdpOnlyMiddleware, guardContract("sdp"), controller.replaceBillingLines);
  app.patch("/api/contracts/:id/billing-lines/:lineId", authMiddleware, sdpOnlyMiddleware, guardContract("sdp"), controller.updateBillingLine);
  app.delete("/api/contracts/:id/billing-lines/:lineId", authMiddleware, sdpOnlyMiddleware, guardContract("sdp"), controller.deleteBillingLine);
  app.get("/api/contracts/:id/remuneration-lines", authMiddleware, sdpOnlyMiddleware, guardContract("sdp"), controller.listRemunerationLines);
  app.post("/api/contracts/:id/remuneration-lines", authMiddleware, sdpOnlyMiddleware, guardContract("sdp"), controller.createRemunerationLine);
  app.patch("/api/contracts/:id/remuneration-lines/:lineId", authMiddleware, sdpOnlyMiddleware, guardContract("sdp"), controller.updateRemunerationLine);
  app.delete("/api/contracts/:id/remuneration-lines/:lineId", authMiddleware, sdpOnlyMiddleware, guardContract("sdp"), controller.deleteRemunerationLine);
}
