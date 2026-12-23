import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

/** Signup, worker invitation lookup and email verification. */
export function registerRegistrationRoutes(app: Express, _authMiddleware: RequestHandler): void {
  app.get("/api/worker-invite/:token", controller.getWorkerInvite);
  app.post("/api/signup", controller.signup);
  app.get("/api/confirm-email-change/:token", controller.confirmEmailChange);
  app.get("/api/verify-email/:token", controller.verifyEmail);
  app.post("/api/resend-verification", controller.resendVerification);
}
