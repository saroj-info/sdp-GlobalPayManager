import type { Express, RequestHandler } from "express";
import { guardContract } from "../../lib/access";
import * as controller from "./controller";
import { listContractsPage } from "./listController";

/** Contracts: list, create, edit and change history. */
export function registerContractsRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/contracts", authMiddleware, controller.listAllContracts);
  app.get("/api/contracts/business/:businessId", authMiddleware, controller.listContractsByBusiness);
  app.get("/api/contracts/worker/:workerId", authMiddleware, controller.listContractsByWorker);
  app.post("/api/contracts", authMiddleware, controller.createContract);
  app.put("/api/contracts/:id", authMiddleware, guardContract("write"), controller.updateContract);
  app.post("/api/contracts/:id/refresh-document", authMiddleware, guardContract("write"), controller.refreshContractDocument);
  app.get("/api/contracts/:id/change-log", authMiddleware, controller.getContractChangeLog);
  app.post("/api/contracts/:id/renegotiate", authMiddleware, guardContract("sdp"), controller.renegotiateContract);
  app.get("/api/contracts/list", authMiddleware, listContractsPage);
}
