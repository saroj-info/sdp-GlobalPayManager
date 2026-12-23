/** Request handlers; the URLs and access checks are in routes.ts. */
import type { Request, Response } from "express";
import { storage } from "../../storage";
import { sdpCanAccessAny } from "../../lib/agentScope";
import { ObjectStorageService } from "../../objectStorage";
import { claimUploadedObject, UPLOAD_CODE } from "../../uploadClaims";
import { billingTermsService as svc } from "./service";
import type { Result } from "./types";

function sendError(res: any, r: Extract<Result<unknown>, { ok: false }>) {
  return res.status(r.status).json({ message: r.message, ...(r.code ? { code: r.code } : {}), ...(r.extra ?? {}) });
}

async function canReadContract(user: any, contract: any): Promise<boolean> {
  if (user?.userType === 'sdp_internal') return sdpCanAccessAny(user, contract.businessId);
  const business = await storage.getPrimaryBusinessForUser(user?.id);
  return !!business && (contract.businessId === business.id || contract.customerBusinessId === business.id);
}

export async function getCurrentTerms(req: any, res: Response) {
  try {
    const user = req.user;
    if (!user?.id) return res.status(401).json({ message: "Unauthorized" });
    let businessId: string | undefined;
    if (user.userType === 'business_user') {
      const business = await storage.getPrimaryBusinessForUser(user.id);
      if (!business) return res.status(404).json({ message: "No business found for your account", code: 'BUSINESS_NOT_FOUND' });
      businessId = business.id;
    } else if (user.userType === 'sdp_internal') {
      businessId = typeof req.query.businessId === 'string' ? req.query.businessId : undefined;
      if (!businessId) return res.status(400).json({ message: "businessId is required", code: 'BUSINESS_ID_REQUIRED' });
      if (!sdpCanAccessAny(user, businessId)) return res.status(403).json({ message: "This business is outside your access." });
    } else {
      return res.status(403).json({ message: "Your account cannot accept billing terms." });
    }
    const business = await storage.getBusinessById(businessId);
    if (!business) return res.status(404).json({ message: "Business not found", code: 'BUSINESS_NOT_FOUND' });
    const countryId = typeof req.query.countryId === 'string' && req.query.countryId ? req.query.countryId : (business as any).registrationCountryId;
    const result = await svc.getCurrentRenderedTerms(businessId, countryId);
    if (!result.ok) return sendError(res, result);
    const { hash, placeholders, ...wire } = result.data;
    void hash; void placeholders;
    return res.json(wire);
  } catch (error: any) {
    console.error("[billing-terms] current failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to load billing terms" });
  }
}

export async function claimSignedDocument(req: any, res: Response) {
  try {
    const user = req.user;
    if (!user?.id) return res.status(401).json({ message: "Unauthorized" });
    if (user.userType !== 'sdp_internal' && user.userType !== 'business_user') return res.status(403).json({ message: "Your account cannot upload a signed agreement." });
    // Claims only a fresh upload and never overwrites another owner (server/uploadClaims.ts).
    const claimed = await claimUploadedObject(user.id, req.body?.documentURL, {
      maxBytes: 10 * 1024 * 1024,
      sizeMessage: "Files must be 10 MB or smaller.",
    });
    if (!claimed.ok) return res.status(claimed.status).json({ message: claimed.message, code: UPLOAD_CODE[claimed.reason] });
    return res.json({ objectPath: claimed.data.objectPath });
  } catch (error: any) {
    console.error("[billing-terms] signed-document ACL failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to store the signed document" });
  }
}

export async function getAcceptance(req: any, res: Response) {
  try {
    const contract = await storage.getContract(req.params.id);
    if (!contract) return res.status(404).json({ message: "Contract not found" });
    if (!(await canReadContract(req.user, contract))) return res.status(403).json({ message: "Unauthorized" });
    const { view } = await svc.getAcceptanceForContract(contract.id);
    return res.json({ acceptance: view });
  } catch (error: any) {
    console.error("[billing-terms] acceptance read failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to load billing terms acceptance" });
  }
}

export async function acceptTerms(req: any, res: Response) {
  try {
    const user = req.user;
    if (!user?.id) return res.status(401).json({ message: "Unauthorized" });
    const contract = await storage.getContract(req.params.id);
    if (!contract) return res.status(404).json({ message: "Contract not found" });
    // Only the contract's own business (not the host client) or SDP may accept.
    if (user.userType === 'business_user') {
      const business = await storage.getPrimaryBusinessForUser(user.id);
      if (!business || contract.businessId !== business.id) return res.status(403).json({ message: "Unauthorized" });
    } else if (user.userType !== 'sdp_internal' || !sdpCanAccessAny(user, contract.businessId)) {
      return res.status(403).json({ message: "Your account cannot accept billing terms." });
    }
    const result = await svc.acceptForExistingContract({
      contract: {
        id: contract.id,
        businessId: contract.businessId,
        countryId: contract.countryId ?? null,
        billingMode: contract.billingMode ?? null,
        isForClient: contract.isForClient ?? null,
      },
      acceptanceRaw: req.body?.billingTermsAcceptance ?? req.body,
      callerUserType: user.userType,
      callerUserId: user.id,
      ip: req.ip || req.connection?.remoteAddress || req.headers['x-forwarded-for'],
      userAgent: req.headers['user-agent'],
    });
    if (!result.ok) return sendError(res, result);
    return res.status(201).json({ acceptance: result.data });
  } catch (error: any) {
    console.error("[billing-terms] accept-later failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to record the billing terms acceptance" });
  }
}

export async function getSignedDocumentUrl(req: any, res: Response) {
  try {
    const contract = await storage.getContract(req.params.id);
    if (!contract) return res.status(404).json({ message: "Contract not found" });
    if (!(await canReadContract(req.user, contract))) return res.status(403).json({ message: "Unauthorized" });
    const { row } = await svc.getAcceptanceForContract(contract.id);
    if (!row?.signedDocumentPath) return res.status(404).json({ message: "No signed document on file" });
    const url = await new ObjectStorageService().getDownloadURL(row.signedDocumentPath);
    return res.json({ url });
  } catch (error: any) {
    console.error("[billing-terms] document-url failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to generate download URL" });
  }
}

// ---- admin ---------------------------------------------------------------
export async function getAdminOverview(_req: Request, res: Response) {
  try {
    return res.json(await svc.adminOverview());
  } catch (error: any) {
    console.error("[billing-terms] overview failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to load billing terms" });
  }
}

export async function listVersions(_req: Request, res: Response) {
  try {
    return res.json({ items: await svc.listVersions() });
  } catch (error: any) {
    console.error("[billing-terms] versions failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to load versions" });
  }
}

export function previewTerms(req: any, res: Response) {
  const result = svc.adminPreview(req.body);
  if (!result.ok) return sendError(res, result);
  return res.json(result.data);
}

export async function createDraft(req: any, res: Response) {
  try {
    const result = await svc.adminCreateDraft(req.user.id, req.body);
    if (!result.ok) return sendError(res, result);
    return res.status(201).json(result.data);
  } catch (error: any) {
    console.error("[billing-terms] create draft failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to save draft" });
  }
}

export async function updateDraft(req: any, res: Response) {
  try {
    const result = await svc.adminUpdateDraft(req.user.id, req.params.id, req.body);
    if (!result.ok) return sendError(res, result);
    return res.json(result.data);
  } catch (error: any) {
    console.error("[billing-terms] update draft failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to save draft" });
  }
}

export async function publishDraft(req: any, res: Response) {
  try {
    const result = await svc.adminPublish(req.user.id, req.params.id, req.body ?? {});
    if (!result.ok) return sendError(res, result);
    return res.json(result.data);
  } catch (error: any) {
    console.error("[billing-terms] publish failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to publish" });
  }
}
