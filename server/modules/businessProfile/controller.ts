/** Request handlers; the URLs and access checks are in routes.ts. */
import type { Response } from "express";
import { sendError, sendFailure } from "../../lib/result";
import { handle } from "../../middleware/errorHandler";
import { businessesService } from "./service";
import type { AuthUser, Result } from "./types";

function toAuthUser(req: any): AuthUser | null {
  const u = req.user;
  if (!u?.id) return null;
  return {
    id: u.id,
    userType: u.userType,
    sdpRole: u.sdpRole ?? null,
    accessibleBusinessIds: Array.isArray(u.accessibleBusinessIds) ? u.accessibleBusinessIds : null,
  };
}

const send = <T>(res: Response, result: Result<T>) => (result.ok ? res.json(result.data) : sendFailure(res, result));

export const updateOwnProfile = handle("Failed to save business details", async (req, res) => {
  const user = toAuthUser(req);
  if (!user) return sendError(res, 401, { message: "Unauthorized" });
  return send(res, await businessesService.updateBusinessProfile(user, "me", req.body));
});

export const updateBusinessProfile = handle("Failed to save business details", async (req, res) => {
  const user = toAuthUser(req);
  if (!user) return sendError(res, 401, { message: "Unauthorized" });
  return send(res, await businessesService.updateBusinessProfile(user, req.params.id, req.body));
});

export const uploadLogo = handle("Failed to save the logo", async (req, res) => {
  const user = toAuthUser(req);
  if (!user) return sendError(res, 401, { message: "Unauthorized" });
  if (!Buffer.isBuffer(req.body)) {
    return sendError(res, 415, { message: "The logo must be a PNG, JPEG or WebP image", code: "LOGO_INVALID_TYPE" });
  }
  return send(res, await businessesService.setBusinessLogo(user, req.params.id, req.body));
});

export const removeLogo = handle("Failed to remove the logo", async (req, res) => {
  const user = toAuthUser(req);
  if (!user) return sendError(res, 401, { message: "Unauthorized" });
  return send(res, await businessesService.removeBusinessLogo(user, req.params.id));
});

// Public on purpose: the sidebar <img> cannot send Authorization. Ids are
// UUIDs and the response is a logo the business chose to show.
export const getLogo = handle("Failed to load the logo", async (req, res, _next) => {
  const row = await businessesService.getBusinessLogo(req.params.id);
  if (!row) return sendError(res, 404, { message: "No logo", code: "LOGO_NOT_FOUND" });
  res.set({
    "Content-Type": row.contentType,
    "Cache-Control": "public, max-age=86400",
    ETag: `"${row.sha256}"`,
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": "inline",
  });
  if (req.fresh) return res.status(304).end();
  const bytes = Buffer.from(row.data, "base64");
  res.set("Content-Length", String(bytes.length));
  return res.send(bytes);
});
