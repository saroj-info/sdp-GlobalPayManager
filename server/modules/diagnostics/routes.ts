import type { Express, RequestHandler } from "express";
import { requireSdpRole } from "../../middleware/jwtAuth";
import * as controller from "./controller";

/** Email diagnostics for SDP super admins. */
export function registerDiagnosticsRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.post("/api/test-email", authMiddleware, requireSdpRole("sdp_super_admin"), controller.sendTestEmail);
  app.get("/api/test-email-connection", authMiddleware, requireSdpRole("sdp_super_admin"), controller.testEmailConnection);
  app.get("/api/email-config", authMiddleware, requireSdpRole("sdp_super_admin"), controller.getEmailConfig);
  app.get("/api/email-last-audit", authMiddleware, requireSdpRole("sdp_super_admin"), controller.getLastEmailAudit);
}
