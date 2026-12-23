import type { Express, RequestHandler } from "express";
import { optionalAuthMiddleware } from "../../middleware/optionalAuth";
import * as controller from "./controller";

/** Uploaded objects and static assets. */
export function registerFileRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/favicon.png", controller.getFavicon);
  app.get("/attached-assets/:filename", controller.getAttachedAsset);
  app.get("/api/placeholder-video-poster.jpg", controller.getVideoPoster);
  app.post("/api/objects/upload", authMiddleware, controller.createUploadUrl);
  app.get("/objects/:objectPath(*)", optionalAuthMiddleware, controller.getObject);
}
