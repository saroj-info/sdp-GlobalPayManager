/** Role titles. */
import { insertRoleTitleSchema } from "@shared/schema";
import { sdpCanAccessAny } from "../../lib/agentScope";
import { fail, ok, type Result } from "../../lib/result";
import { storage } from "../../storage";

// Role title routes
export async function listRoleTitles({ actor }: { actor: any }): Promise<Result> {
  const userId = actor?.id;
  const userType = actor?.userType;
  
  if (userType === 'worker') {
    // Global titles and those of the businesses the worker has contracts with.
    const worker = await storage.getWorkerByUserId(userId);
    const own = new Set((worker ? await storage.getContractsByWorker(worker.id) : []).map((c: any) => c.businessId));
    const roleTitles = await storage.getAllRoleTitles();
    return ok(roleTitles.filter((r) => !r.businessId || own.has(r.businessId)));
  }
  
  if (userType === 'sdp_internal') {
    const roleTitles = await storage.getAllRoleTitles();
    return ok(roleTitles.filter((r) => !r.businessId || sdpCanAccessAny(actor, r.businessId)));
  }
  
  const business = await storage.getPrimaryBusinessForUser(userId);
  
  if (!business) {
    return fail(404, { message: "Business not found" });
  }
  
  const [businessRoles, globalRoles] = await Promise.all([
    storage.getRoleTitlesByBusiness(business.id),
    storage.getGlobalRoleTitles(),
  ]);
  
  return ok([...globalRoles, ...businessRoles]);
}

export async function createRoleTitle({ actor, body }: { actor: any; body: any }): Promise<Result> {
  const userId = actor?.id;
  if (actor?.userType !== 'business_user') return fail(403, { message: "Access denied" });
  const business = await storage.getPrimaryBusinessForUser(userId);
  
  if (!business) {
    return fail(404, { message: "Business not found" });
  }
  
  const data = insertRoleTitleSchema.parse({
    ...body,
    businessId: business.id,
  });
  
  const roleTitle = await storage.createRoleTitle(data);
  return ok(roleTitle);
}
