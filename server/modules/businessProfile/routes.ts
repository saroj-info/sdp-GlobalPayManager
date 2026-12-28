/**
 * HTTP layer for business profile details and the business logo.
 *
 *   PATCH  /api/businesses/me              own business (business user)
 *   PATCH  /api/businesses/:id/profile     any customer business (SDP admin) or own ("me")
 *   PUT    /api/businesses/:id/logo        raw image body → stored, returns the business
 *   DELETE /api/businesses/:id/logo        returns the business
 *   GET    /api/businesses/:id/logo        public image (an <img> cannot send a bearer)
 *
 * `/me` literals register before the `/:id/...` paths. Never add a bare
 * `/api/businesses/:id` here: it would shadow `/me` and `/host-clients` for that verb.
 */
import express, { type Express, type RequestHandler } from "express";
import { BUSINESS_LOGO_MAX_BYTES, BUSINESS_LOGO_TYPES } from "@shared/businessLogo";
import { sendError } from "../../lib/result";
import * as controller from "./controller";

/**
 * Buffers an `image/*` body for the logo upload. `express.json()` never sees
 * these requests (the body is not JSON), so its 100 KB limit does not apply.
 * Parser errors are answered here because the global handler rethrows.
 */
const rawImageBody: RequestHandler = (req, res, next) => {
  const parser = express.raw({ type: [...BUSINESS_LOGO_TYPES], limit: BUSINESS_LOGO_MAX_BYTES + 1024 });
  parser(req, res, (err?: any) => {
    if (!err) return next();
    if (err.type === "entity.too.large") {
      return sendError(res, 413, { message: "The logo must be 1 MB or smaller", code: "LOGO_TOO_LARGE" });
    }
    console.error(`[businesses] logo body: ${err?.message ?? String(err)}`);
    return sendError(res, 400, { message: "Could not read the uploaded image", code: "LOGO_BODY_INVALID" });
  });
};

export function registerBusinessProfileRoutes(app: Express, authMiddleware: RequestHandler): void {
  app.patch("/api/businesses/me", authMiddleware, controller.updateOwnProfile);
  app.patch("/api/businesses/:id/profile", authMiddleware, controller.updateBusinessProfile);
  app.put("/api/businesses/:id/logo", authMiddleware, rawImageBody, controller.uploadLogo);
  app.delete("/api/businesses/:id/logo", authMiddleware, controller.removeLogo);
  app.get("/api/businesses/:id/logo", controller.getLogo);
}
