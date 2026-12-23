/** Request handlers; the URLs and access checks are in routes.ts. */
import type { NextFunction, Request, Response } from "express";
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

function sendResult<T>(res: Response, result: Result<T>) {
  if (!result.ok) {
    return res.status(result.status).json(result.code ? { message: result.message, code: result.code } : { message: result.message });
  }
  return res.json(result.data);
}

function logError(where: string, error: any) {
  console.error(`[businesses] ${where}: ${error?.message ?? String(error)}`);
}

export async function updateOwnProfile(req: any, res: Response) {
  try {
    const user = toAuthUser(req);
    if (!user) return res.status(401).json({ message: "Unauthorized" });
    return sendResult(res, await businessesService.updateBusinessProfile(user, "me", req.body));
  } catch (error: any) {
    logError("Error saving profile details", error);
    return res.status(500).json({ message: "Failed to save business details" });
  }
}

export async function updateBusinessProfile(req: any, res: Response) {
  try {
    const user = toAuthUser(req);
    if (!user) return res.status(401).json({ message: "Unauthorized" });
    return sendResult(res, await businessesService.updateBusinessProfile(user, req.params.id, req.body));
  } catch (error: any) {
    logError("Error saving profile details", error);
    return res.status(500).json({ message: "Failed to save business details" });
  }
}

export async function uploadLogo(req: any, res: Response) {
  try {
    const user = toAuthUser(req);
    if (!user) return res.status(401).json({ message: "Unauthorized" });
    if (!Buffer.isBuffer(req.body)) {
      return res.status(415).json({ message: "The logo must be a PNG, JPEG or WebP image", code: "LOGO_INVALID_TYPE" });
    }
    return sendResult(res, await businessesService.setBusinessLogo(user, req.params.id, req.body));
  } catch (error: any) {
    logError("Error saving logo", error);
    return res.status(500).json({ message: "Failed to save the logo" });
  }
}

export async function removeLogo(req: any, res: Response) {
  try {
    const user = toAuthUser(req);
    if (!user) return res.status(401).json({ message: "Unauthorized" });
    return sendResult(res, await businessesService.removeBusinessLogo(user, req.params.id));
  } catch (error: any) {
    logError("Error removing logo", error);
    return res.status(500).json({ message: "Failed to remove the logo" });
  }
}

// Public on purpose: the sidebar <img> cannot send Authorization. Ids are
// UUIDs and the response is a logo the business chose to show.
export async function getLogo(req: Request, res: Response, _next: NextFunction) {
  try {
    const row = await businessesService.getBusinessLogo(req.params.id);
    if (!row) return res.status(404).json({ message: "No logo", code: "LOGO_NOT_FOUND" });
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
  } catch (error: any) {
    logError("Error reading logo", error);
    return res.status(500).json({ message: "Failed to load the logo" });
  }
}
