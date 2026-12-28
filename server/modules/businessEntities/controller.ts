/** Request handlers; the URLs and access checks are in routes.ts. */
import { sendError, sendFailure } from "../../lib/result";
import { handle } from "../../middleware/errorHandler";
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

const q = (v: unknown) => (typeof v === "string" && v ? v : undefined);

const route = (fallback: string, fn: (user: AuthUser, req: any) => Promise<Result<any>>) =>
  handle(fallback, async (req, res) => {
    const user = toAuthUser(req);
    if (!user) return sendError(res, 401, { message: "Unauthorized" });
    const result = await fn(user, req);
    return result.ok ? res.json(result.data) : sendFailure(res, result);
  });

export const getEntities = route("Failed to load the request", (u, req) => service.getForBusiness(u, q(req.query.businessId)) as any);

export const submitEntityRequest = route("Failed to submit the request", (u, req) => service.submit(u, req.body));

export const storeEntityDocument = route("Failed to store the file", (u, req) => service.storeDocument(u, req.body));

export const getEntityDocumentUrl = route("Failed to open the file", (u, req) => service.documentUrl(u, req.params.id, q(req.query.path)));

export const reviewEntityRequest = route("Failed to save the review", (u, req) => service.review(u, req.params.id, req.body));

export const revokeEntity = route("Failed to revoke", (u, req) => service.revoke(u, req.params.id, req.body));

export const updateEntityBank = route("Failed to save the bank details", (u, req) => service.updateBank(u, req.params.id, req.body));

export const listUsableEntities = route("Failed to load the employing entity", (u, req) => service.listUsable(u, q(req.query.businessId)));

export const listEmployingEntities = route("Failed to load employing entities", (u, req) => service.adminOverview(u, { status: q(req.query.status), search: q(req.query.search) }) as any);
