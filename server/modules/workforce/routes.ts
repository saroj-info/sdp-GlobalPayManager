import type { Express, RequestHandler } from "express";
import * as controller from "./controller";
import { listWorkersPage } from "./listController";

/** Workers. */
export function registerWorkforceRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/workers", authMiddleware, controller.listAllWorkers);
  app.get("/api/workers/provided", authMiddleware, controller.listProvidedWorkers);
  app.post("/api/workers", authMiddleware, controller.createWorker);
  app.get("/api/workers/profile", authMiddleware, controller.getMyWorkerProfile);
  app.patch("/api/workers/profile", authMiddleware, controller.updateMyWorkerProfile);
  app.patch("/api/workers/:id", authMiddleware, controller.updateWorker);
  app.get("/api/workers/:id/lock-status", authMiddleware, controller.getWorkerLockStatus);
  app.get("/api/workers/:id/change-log", authMiddleware, controller.getWorkerChangeLog);
  app.post("/api/workers/:id/unlink-business", authMiddleware, controller.unlinkWorkerFromBusiness);
  app.post("/api/workers/:id/resend-invitation", authMiddleware, controller.resendWorkerInvitation);
  app.get("/api/workers/list", authMiddleware, listWorkersPage);
}
