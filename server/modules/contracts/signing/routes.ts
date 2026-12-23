import type { Express, RequestHandler } from "express";
import { guardContract } from "../../../lib/access";
import * as controller from "./controller";

/** Sending, viewing, signing and recalling a contract. */
export function registerContractSigningRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/contracts/sign/:token", controller.getContractForSigning);
  app.post("/api/contracts/:id/viewed", controller.recordContractView);
  app.post("/api/contracts/:id/sign", controller.signContract);
  app.get("/api/contracts/pending-signatures", authMiddleware, controller.listPendingSignatures);
  app.post("/api/contracts/:id/signing-link", authMiddleware, controller.createSigningLink);
  app.post("/api/contracts/:id/send-for-signing", authMiddleware, guardContract("write"), controller.sendForSigning);
  app.post("/api/contracts/:id/recall", authMiddleware, guardContract("write"), controller.recallContract);
}
