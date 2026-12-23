import type { Express, RequestHandler } from "express";
import * as controller from "./controller";

/** The signed-in user's own profile and picture. */
export function registerProfileRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.get("/api/profile", authMiddleware, controller.getProfile);
  app.put("/api/profile", authMiddleware, controller.updateProfile);
  app.get("/api/profile/upload-url", authMiddleware, controller.getPictureUploadUrl);
  app.delete("/api/profile/delete-picture", authMiddleware, controller.deletePicture);
  app.post("/api/profile/upload-picture", authMiddleware, controller.uploadPicture);
}
