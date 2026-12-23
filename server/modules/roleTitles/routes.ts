import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

/** Role titles. */
export function registerRoleTitleRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/role-titles", authMiddleware, controller.listRoleTitles);
  app.post("/api/role-titles", authMiddleware, controller.createRoleTitle);
}
