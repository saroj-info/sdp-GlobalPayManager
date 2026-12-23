import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

/** Customer businesses and their host clients. */
export function registerBusinessRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.post("/api/businesses", authMiddleware, controller.createBusiness);
  app.get("/api/businesses", authMiddleware, controller.listBusinesses);
  app.get("/api/businesses/host-clients", authMiddleware, controller.listHostClients);
  app.post("/api/businesses/host-clients", authMiddleware, controller.createHostClient);
  app.get("/api/businesses/me", authMiddleware, controller.getMyBusiness);
}
