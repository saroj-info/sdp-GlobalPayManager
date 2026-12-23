/** Request handlers; the URLs and access checks are in routes.ts. */
import type { RequestHandler, Response } from "express";
import { businessEntitiesService as service } from "./service";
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

function send<T>(res: Response, result: Result<T>, okStatus = 200) {
  if (!result.ok) {
    return res.status(result.status).json(result.code ? { message: result.message, code: result.code } : { message: result.message });
  }
  return res.status(okStatus).json(result.data);
}

function logError(where: string, error: any) {
  console.error(`[business-entities] ${where}: ${error?.message ?? String(error)}`);
}

const q = (v: unknown) => (typeof v === "string" && v ? v : undefined);

const handle = (where: string, fallback: string, fn: (user: AuthUser, req: any) => Promise<Result<any>>, okStatus = 200): RequestHandler =>
  async (req: any, res) => {
    try {
      const user = toAuthUser(req);
      if (!user) return res.status(401).json({ message: "Unauthorized" });
      return send(res, await fn(user, req), okStatus);
    } catch (error: any) {
      logError(where, error);
      return res.status(500).json({ message: fallback });
    }
  };

export const getEntities = handle("get", "Failed to load the request", (u, req) => service.getForBusiness(u, q(req.query.businessId)) as any);

export const submitEntityRequest = handle("submit", "Failed to submit the request", (u, req) => service.submit(u, req.body));

export const storeEntityDocument = handle("document", "Failed to store the file", (u, req) => service.storeDocument(u, req.body));

export const getEntityDocumentUrl = handle("document-url", "Failed to open the file", (u, req) => service.documentUrl(u, req.params.id, q(req.query.path)));

export const reviewEntityRequest = handle("review", "Failed to save the review", (u, req) => service.review(u, req.params.id, req.body));

export const revokeEntity = handle("revoke", "Failed to revoke", (u, req) => service.revoke(u, req.params.id, req.body));

export const updateEntityBank = handle("bank", "Failed to save the bank details", (u, req) => service.updateBank(u, req.params.id, req.body));

export const listUsableEntities = handle("usable", "Failed to load the employing entity", (u, req) => service.listUsable(u, q(req.query.businessId)));

export const listEmployingEntities = handle("admin", "Failed to load employing entities", (u, req) => service.adminOverview(u, { status: q(req.query.status), search: q(req.query.search) }) as any);
