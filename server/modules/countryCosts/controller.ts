/** Request handlers; the URLs and access checks are in routes.ts. */
import type { Request, Response } from "express";
import { countryCostsService as service } from "./service";
import type { Result } from "./types";

function sendError(res: any, r: Extract<Result<unknown>, { ok: false }>) {
  return res.status(r.status).json({ message: r.message, ...(r.code ? { code: r.code } : {}), ...(r.extra ?? {}) });
}

function countryParam(req: any): string {
  return String(req.params.countryId ?? "").trim().slice(0, 10);
}

function authUser(req: any) {
  return { id: String(req.user?.id), userType: String(req.user?.userType ?? ""), sdpRole: req.user?.sdpRole ?? null };
}

export async function listCountryCosts(_req: Request, res: Response) {
  res.setHeader("Cache-Control", "no-store");
  try {
    const result = await service.getAll();
    if (!result.ok) return sendError(res, result);
    return res.json({ items: result.data });
  } catch (error: any) {
    console.error("[country-costs] list failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to load cost items" });
  }
}

export async function getCountryCosts(req: any, res: Response) {
  res.setHeader("Cache-Control", "no-store");
  try {
    const result = await service.getForCountry(countryParam(req), { includeInactive: false });
    if (!result.ok) return sendError(res, result);
    return res.json(result.data);
  } catch (error: any) {
    console.error("[country-costs] country read failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to load cost items" });
  }
}

export async function getAdminCountryCosts(req: any, res: Response) {
  res.setHeader("Cache-Control", "no-store");
  try {
    const result = await service.getForCountry(countryParam(req), { includeInactive: true });
    if (!result.ok) return sendError(res, result);
    return res.json(result.data);
  } catch (error: any) {
    console.error("[country-costs] admin read failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to load cost items" });
  }
}

export async function replaceCountryCosts(req: any, res: Response) {
  try {
    const result = await service.replace(authUser(req), countryParam(req), req.body);
    if (!result.ok) return sendError(res, result);
    return res.json(result.data);
  } catch (error: any) {
    console.error("[country-costs] save failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to save cost items" });
  }
}

export async function restoreDefaultCosts(req: any, res: Response) {
  try {
    const result = await service.restoreDefaults(authUser(req), countryParam(req));
    if (!result.ok) return sendError(res, result);
    return res.json(result.data);
  } catch (error: any) {
    console.error("[country-costs] restore failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to restore the default cost items" });
  }
}
