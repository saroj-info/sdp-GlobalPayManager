import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

/** Password reset and change. */
export function registerPasswordRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.post("/api/password-reset/request", controller.requestPasswordReset);
  app.post("/api/password-reset/reset", controller.resetPassword);
  app.post("/api/account/change-password", authMiddleware, controller.changePassword);
}
