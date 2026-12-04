/**
 * HTTP layer for business-owned entities ("Request to engage workers through
 * your business").
 *
 *   GET   /api/business-entity?businessId=             the business's request / entity + profile snapshot
 *   PUT   /api/business-entity                         submit or resubmit (bank details + documents; businessId for SDP)
 *   PUT   /api/business-entity/documents               { documentURL }: claim a just-uploaded file → { objectPath }
 *   GET   /api/business-entity/:id/document-url?path=  short-lived link to one supporting document
 *   POST  /api/business-entity/:id/review              SDP: { action: approve | reject | request_info, note }
 *   POST  /api/business-entity/:id/revoke              SDP: { note }
 *   PATCH /api/business-entity/:id                     SDP: correct bank details on an approved entity
 *   GET   /api/business-entities/usable?businessId=    the approved entity as a list (wizard, payslips, sidebar)
 *   GET   /api/admin/employing-entities?status=&search= SDP: request queue + all entities
 */

import type { Express, RequestHandler, Response } from "express";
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

export function registerBusinessEntitiesRoutes(app: Express, authMiddleware: RequestHandler): void {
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

  app.get("/api/business-entity", authMiddleware,
    handle("get", "Failed to load the request", (u, req) => service.getForBusiness(u, q(req.query.businessId)) as any));
  app.put("/api/business-entity", authMiddleware,
    handle("submit", "Failed to submit the request", (u, req) => service.submit(u, req.body)));
  app.put("/api/business-entity/documents", authMiddleware,
    handle("document", "Failed to store the file", (u, req) => service.storeDocument(u, req.body)));
  app.get("/api/business-entity/:id/document-url", authMiddleware,
    handle("document-url", "Failed to open the file", (u, req) => service.documentUrl(u, req.params.id, q(req.query.path))));
  app.post("/api/business-entity/:id/review", authMiddleware,
    handle("review", "Failed to save the review", (u, req) => service.review(u, req.params.id, req.body)));
  app.post("/api/business-entity/:id/revoke", authMiddleware,
    handle("revoke", "Failed to revoke", (u, req) => service.revoke(u, req.params.id, req.body)));
  app.patch("/api/business-entity/:id", authMiddleware,
    handle("bank", "Failed to save the bank details", (u, req) => service.updateBank(u, req.params.id, req.body)));
  app.get("/api/business-entities/usable", authMiddleware,
    handle("usable", "Failed to load the employing entity", (u, req) => service.listUsable(u, q(req.query.businessId))));
  app.get("/api/admin/employing-entities", authMiddleware,
    handle("admin", "Failed to load employing entities", (u, req) => service.adminOverview(u, { status: q(req.query.status), search: q(req.query.search) }) as any));
}
