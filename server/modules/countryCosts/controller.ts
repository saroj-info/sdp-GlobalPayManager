/** Request handlers; the URLs and access checks are in routes.ts. */
import { sendFailure } from "../../lib/result";
import { handle } from "../../middleware/errorHandler";
import { countryCostsService as service } from "./service";

function countryParam(req: any): string {
  return String(req.params.countryId ?? "").trim().slice(0, 10);
}

function authUser(req: any) {
  return { id: String(req.user?.id), userType: String(req.user?.userType ?? ""), sdpRole: req.user?.sdpRole ?? null };
}

export const listCountryCosts = handle("Failed to load cost items", async (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const result = await service.getAll();
  if (!result.ok) return sendFailure(res, result);
  return res.json({ items: result.data });
});

export const getCountryCosts = handle("Failed to load cost items", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const result = await service.getForCountry(countryParam(req), { includeInactive: false });
  if (!result.ok) return sendFailure(res, result);
  return res.json(result.data);
});

export const getAdminCountryCosts = handle("Failed to load cost items", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const result = await service.getForCountry(countryParam(req), { includeInactive: true });
  if (!result.ok) return sendFailure(res, result);
  return res.json(result.data);
});

export const replaceCountryCosts = handle("Failed to save cost items", async (req, res) => {
  const result = await service.replace(authUser(req), countryParam(req), req.body);
  if (!result.ok) return sendFailure(res, result);
  return res.json(result.data);
});

export const restoreDefaultCosts = handle("Failed to restore the default cost items", async (req, res) => {
  const result = await service.restoreDefaults(authUser(req), countryParam(req));
  if (!result.ok) return sendFailure(res, result);
  return res.json(result.data);
});
