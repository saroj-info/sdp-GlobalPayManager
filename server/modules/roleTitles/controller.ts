/** Role titles. */
import type { Response } from "express";
import { insertRoleTitleSchema } from "@shared/schema";
import { sdpCanAccessAny } from "../../lib/agentScope";
import { storage } from "../../storage";

// Role title routes
export async function listRoleTitles(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const userType = req.user?.userType;
    
    if (userType === 'worker') {
      // Global titles and those of the businesses the worker has contracts with.
      const worker = await storage.getWorkerByUserId(userId);
      const own = new Set((worker ? await storage.getContractsByWorker(worker.id) : []).map((c: any) => c.businessId));
      const roleTitles = await storage.getAllRoleTitles();
      res.json(roleTitles.filter((r) => !r.businessId || own.has(r.businessId)));
      return;
    }
    
    if (userType === 'sdp_internal') {
      const roleTitles = await storage.getAllRoleTitles();
      res.json(roleTitles.filter((r) => !r.businessId || sdpCanAccessAny(req.user, r.businessId)));
      return;
    }
    
    const business = await storage.getPrimaryBusinessForUser(userId);
    
    if (!business) {
      return res.status(404).json({ message: "Business not found" });
    }
    
    const [businessRoles, globalRoles] = await Promise.all([
      storage.getRoleTitlesByBusiness(business.id),
      storage.getGlobalRoleTitles(),
    ]);
    
    res.json([...globalRoles, ...businessRoles]);
  } catch (error: any) {
    console.error("Error fetching role titles:", error);
    res.status(500).json({ message: "Failed to fetch role titles" });
  }
}

export async function createRoleTitle(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    if (req.user?.userType !== 'business_user') return res.status(403).json({ message: "Access denied" });
    const business = await storage.getPrimaryBusinessForUser(userId);
    
    if (!business) {
      return res.status(404).json({ message: "Business not found" });
    }
    
    const data = insertRoleTitleSchema.parse({
      ...req.body,
      businessId: business.id,
    });
    
    const roleTitle = await storage.createRoleTitle(data);
    res.json(roleTitle);
  } catch (error: any) {
    console.error("Error creating role title:", error);
    res.status(400).json({ message: "Failed to create role title" });
  }
}
