import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

/** Signed-in user, login, logout and switching between roles. */
export function registerAuthRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/auth/user", controller.getCurrentUser);
  app.post("/api/login", controller.login);
  app.post("/api/logout", controller.logout);
  app.post("/api/auth/switch-role", authMiddleware, controller.switchRole);
  app.post("/api/auth/setup-business", authMiddleware, controller.setupBusiness);
  app.post("/api/auth/setup-worker", authMiddleware, controller.setupWorker);
}
