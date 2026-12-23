import type { Express, RequestHandler } from "express";
import { twoFARateLimiter } from "../../../middleware/rateLimit";
import * as controller from "./controller";

/** Two-factor authentication. */
export function registerTwoFactorRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/2fa/status", authMiddleware, controller.getStatus);
  app.post("/api/2fa/enroll", authMiddleware, controller.enroll);
  app.post("/api/2fa/verify-enrollment", authMiddleware, twoFARateLimiter(5, 30000), controller.verifyEnrollment);
  app.post("/api/2fa/verify-login", twoFARateLimiter(5, 30000), controller.verifyLogin);
  app.post("/api/2fa/regenerate-backup-codes", authMiddleware, controller.regenerateBackupCodes);
  app.post("/api/2fa/disable", authMiddleware, twoFARateLimiter(5, 30000), controller.disable);
  app.get("/api/2fa/audit-logs", authMiddleware, controller.getAuditLogs);
}
