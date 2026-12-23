/** Payslips and their files. */
import type { Request, Response } from "express";
import { insertPayslipSchema } from "@shared/schema";
import { isSdpAdmin, sdpCanAccessAny } from "../../lib/agentScope";
import { clientErrorMessage } from "../../lib/dbError";
import { ObjectNotFoundError, ObjectStorageService } from "../../objectStorage";
import { storage } from "../../storage";
import { claimUploadedObject, DOCUMENT_LIMITS, UPLOAD_CODE } from "../../uploadClaims";
import { businessEntitiesService } from "../businessEntities";
import { isWorkerLinkedToBusiness } from "../workforce/associations";
import { businessOwnsPayslip } from "./access";
import { presentPayslips } from "./presenter";

export async function listPayslips(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const user = await storage.getUser(userId);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // Workers: return only their own payslips. The /payslips page on the
    // worker sidebar reuses this endpoint so we don't need a separate route.
    if (req.user.userType === 'worker') {
      const worker = await storage.getWorkerByUserId(user.id);
      if (!worker) return res.status(404).json({ message: "Worker profile not found" });
      const payslips = await storage.getPayslipsByWorker(worker.id);
      return res.json(await presentPayslips(payslips));
    }

    // Business users: their business's payslips (those SDP uploaded and those
    // their own entity issued).
    if (req.user?.userType === 'business_user') {
      const business = await storage.getPrimaryBusinessForUser(user.id);
      if (!business) return res.status(404).json({ message: "Business not found" });
      const payslips = await storage.getPayslipsByBusiness(business.id);
      return res.json(await presentPayslips(payslips));
    }

    // SDP internal: super-admin / admin see everything; agents are
    // narrowed to their `accessibleCountries`. (Previously the gate ALSO
    // required `accessibleCountries.length > 0`, which 403'd super-admins
    // whose list is empty by design.)
    if (req.user.userType !== 'sdp_internal') {
      return res.status(403).json({ message: "Access denied." });
    }

    const isAgent = !isSdpAdmin(req.user);
    const countryIds = isAgent ? (user.accessibleCountries || []) : [];

    // Agent with no country access still gets a 403 — otherwise they'd see
    // an unrestricted list which contradicts their scoping.
    if (isAgent && countryIds.length === 0) {
      return res.status(403).json({ message: "No accessible countries assigned to this agent." });
    }

    const payslips = (await storage.getPayslipsByCountries(countryIds)).filter((p) => sdpCanAccessAny(req.user, p.businessId));
    res.json(await presentPayslips(payslips));
  } catch (error: any) {
    console.error("Error fetching payslips:", error?.message ?? error);
    res.status(500).json({ message: "Failed to fetch payslips" });
  }
}

export async function listPayslipsByBusiness(req: any, res: Response) {
  try {
    const { businessId } = req.params;
    const userId = req.user?.id;
    const business = await storage.getPrimaryBusinessForUser(userId);

    if (!business || business.id !== businessId) {
      return res.status(403).json({ message: "Access denied" });
    }

    const payslips = await storage.getPayslipsByBusiness(businessId);
    res.json(await presentPayslips(payslips));
  } catch (error: any) {
    console.error("Error fetching business payslips:", error);
    res.status(500).json({ message: "Failed to fetch business payslips" });
  }
}

export async function listPayslipsByWorker(req: any, res: Response) {
  try {
    const { workerId } = req.params;
    const userType = req.user?.userType;
    // Same policy as download-url: SDP, the worker themself, or the business
    // the payslips were issued for (rows of other businesses are filtered out).
    let payslips = await storage.getPayslipsByWorker(workerId);
    if (userType === 'sdp_internal') {
      payslips = payslips.filter((p: any) => sdpCanAccessAny(req.user, p.businessId));
    } else if (userType === 'worker') {
      const me = await storage.getWorkerByUserId(req.user.id);
      if (!me || me.id !== workerId) return res.status(403).json({ message: "Access denied" });
    } else if (userType === 'business_user') {
      const business = await storage.getPrimaryBusinessForUser(req.user.id);
      if (!business) return res.status(403).json({ message: "Access denied" });
      payslips = payslips.filter((p: any) => p.businessId === business.id);
    } else {
      return res.status(403).json({ message: "Access denied" });
    }
    res.json(await presentPayslips(payslips));
  } catch (error: any) {
    console.error("Error fetching worker payslips:", error);
    res.status(500).json({ message: "Failed to fetch worker payslips" });
  }
}

// Returns a short-lived presigned GET URL for a payslip's stored file.
// The browser can then load that URL directly (in an iframe / img) without
// sending an Authorization header — which it can't do for iframe/img
// requests anyway. Auth + access gating happens here, not in /objects/*.
export async function getPayslipDownloadUrl(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const user = await storage.getUser(userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    const { id } = req.params;
    const payslip = await storage.getPayslipById(id);
    if (!payslip) return res.status(404).json({ message: "Payslip not found" });
    if (!payslip.payslipFileUrl) return res.status(404).json({ message: "No document attached to this payslip" });

    // Access policy: SDP internal users, the owning worker's account,
    // and the employing business owner can fetch the URL.
    let allowed = false;
    if (req.user.userType === 'sdp_internal') {
      allowed = sdpCanAccessAny(req.user, payslip.businessId);
    } else if (req.user.userType === 'worker') {
      const worker = await storage.getWorkerByUserId(user.id);
      if (worker && worker.id === payslip.workerId) allowed = true;
    } else if (req.user.userType === 'business_user') {
      const business = await storage.getPrimaryBusinessForUser(user.id);
      if (business && business.id === payslip.businessId) allowed = true;
    }
    if (!allowed) return res.status(403).json({ message: "Not allowed to view this payslip document" });

    const objectStorageService = new ObjectStorageService();
    const url = await objectStorageService.getDownloadURL(String(payslip.payslipFileUrl));
    res.json({ url });
  } catch (error: any) {
    if (error instanceof ObjectNotFoundError) return res.status(404).json({ message: "The document is not available. Upload it again." });
    console.error("Error generating payslip download URL:", error?.message ?? error);
    res.status(500).json({ message: "Failed to generate download URL" });
  }
}

export async function createPayslip(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const user = await storage.getUser(userId);
    const isBusinessUploader = req.user?.userType === 'business_user';

    if (!user || (req.user.userType !== 'sdp_internal' && !isBusinessUploader)) {
      return res.status(403).json({ message: "Access denied." });
    }

    // Who issues the payslip. A business user only for a worker that its own
    // legal entity employs (SaaS mode); businessId / businessEntityId are
    // always set here, never taken from the body. SDP may upload for anyone;
    // the entity is filled in when the worker has an own-entity contract.
    let issuer: { businessId?: string; businessEntityId: string | null } = { businessEntityId: null };
    if (isBusinessUploader) {
      const business = await storage.getPrimaryBusinessForUser(userId);
      const workerId = req.body?.workerId ? String(req.body.workerId) : '';
      const entityId = business && workerId ? await businessEntitiesService.ownEntityIdForWorker(workerId, business.id) : null;
      if (!business || !entityId) {
        return res.status(403).json({
          message: "You can upload payslips only for workers employed by your own legal entity.",
          code: "PAYSLIP_NOT_OWN_ENTITY",
        });
      }
      issuer = { businessId: business.id, businessEntityId: entityId };
    } else if (req.body?.workerId && req.body?.businessId) {
      // Business in the SDP user's scope, and the worker works for it.
      const worker = await storage.getWorkerById(String(req.body.workerId));
      const businessId = String(req.body.businessId);
      const allowed = !!worker && sdpCanAccessAny(req.user, businessId)
        && (worker.businessId === businessId
          || await isWorkerLinkedToBusiness(worker.id, businessId)
          || (await storage.getContractsByWorker(worker.id)).some((c: any) => c.businessId === businessId));
      if (!allowed) return res.status(403).json({ message: "You cannot upload a payslip for this worker and business." });
      issuer = {
        businessEntityId: await businessEntitiesService.ownEntityIdForWorker(String(req.body.workerId), String(req.body.businessId)),
      };
    }
    
    // The client sends `documentURL` (UI naming); the DB column is
    // `payslipFileUrl`. Map it before Zod-parsing so the upload URL
    // actually persists. Without this, the field is silently dropped
    // and the row saves with `payslipFileUrl = null`.
    const { documentURL, payslipFileUrl: _ignored, ...rest } = req.body || {};

    // Only a file the caller uploaded can be attached: the download route
    // signs whatever path is stored here.
    let normalizedFileUrl: string | null = null;
    if (documentURL) {
      const claimed = await claimUploadedObject(userId, documentURL, DOCUMENT_LIMITS);
      if (!claimed.ok) return res.status(claimed.status).json({ message: claimed.message, code: UPLOAD_CODE[claimed.reason] });
      normalizedFileUrl = claimed.data.objectPath;
    }

    const data = insertPayslipSchema.parse({
      ...rest,
      ...(normalizedFileUrl ? { payslipFileUrl: normalizedFileUrl } : {}),
      ...(issuer.businessId ? { businessId: issuer.businessId } : {}),
      businessEntityId: issuer.businessEntityId,
      uploadedBy: userId,
    });

    const payslip = await storage.createPayslip(data);
    res.json(payslip);
  } catch (error: any) {
    // Defensive logging: Node v25's util.inspect crashes on certain error
    // shapes (e.g. some Zod / drizzle wrappers) → take down the whole
    // process. Stringify the bits we actually care about so the handler
    // can keep running and the client still gets a 400 back.
    const safe = {
      name: error?.name,
      message: error?.message,
      code: error?.code,
      issues: error?.issues, // Zod
    };
    try {
      console.error("Error creating payslip:", JSON.stringify(safe));
    } catch {
      console.error("Error creating payslip (unloggable):", error?.message);
    }
    // Surface the validation message so the toast tells the user WHY.
    const message = error?.issues
      ? `Validation error: ${error.issues.map((i: any) => `${i.path?.join('.')}: ${i.message}`).join('; ')}`
      : (clientErrorMessage(error, 'Failed to create payslip'));
    res.status(400).json({ message });
  }
}

// Update a payslip (SDP internal only). Same field mapping as create:
// client may send `documentURL` for the file → normalize → save as
// `payslipFileUrl`. Dates come in as strings → coerced to Date.
export async function updatePayslip(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const user = await storage.getUser(userId);
    if (!user) return res.status(403).json({ message: "Access denied." });

    const { id } = req.params;
    const existing = await storage.getPayslipById(id);
    if (!existing) return res.status(404).json({ message: "Payslip not found" });

    const isSdp = req.user.userType === 'sdp_internal';
    if (isSdp && !sdpCanAccessAny(req.user, existing.businessId)) return res.status(403).json({ message: "This business is outside your access." });
    if (!isSdp && !(req.user?.userType === 'business_user' && await businessOwnsPayslip(userId, existing as any))) {
      return res.status(403).json({ message: "Access denied." });
    }

    const { documentURL } = req.body || {};
    const editable = [
      'payDate', 'payPeriodStart', 'payPeriodEnd', 'grossTaxableWages', 'tax', 'netPay',
      'superannuation', 'providentFund', 'kiwiSaver', 'currency', 'notes',
      ...(isSdp ? ['workerId', 'businessId'] : []),
    ];
    const updates: any = {};
    for (const key of editable) if (req.body?.[key] !== undefined) updates[key] = req.body[key];

    if (updates.businessId && !sdpCanAccessAny(req.user, updates.businessId)) return res.status(403).json({ message: "This business is outside your access." });

    // Coerce date strings → Date so drizzle doesn't crash on the timestamp column.
    for (const k of ['payDate', 'payPeriodStart', 'payPeriodEnd']) {
      if (updates[k] !== undefined && updates[k] !== null && updates[k] !== '') {
        if (typeof updates[k] === 'string') updates[k] = new Date(updates[k]);
      } else if (updates[k] === '') {
        updates[k] = null;
      }
    }

    // Keep the stored file, clear it, or attach one the caller uploaded.
    if (documentURL !== undefined && documentURL !== existing.payslipFileUrl) {
      if (!documentURL) {
        updates.payslipFileUrl = null;
      } else {
        const claimed = await claimUploadedObject(userId, documentURL, DOCUMENT_LIMITS);
        if (!claimed.ok) return res.status(claimed.status).json({ message: claimed.message, code: UPLOAD_CODE[claimed.reason] });
        updates.payslipFileUrl = claimed.data.objectPath;
      }
    }

    const updated = await storage.updatePayslip(id, updates);
    res.json(updated);
  } catch (error: any) {
    const safe = { name: error?.name, message: error?.message, code: error?.code, issues: error?.issues };
    try { console.error("Error updating payslip:", JSON.stringify(safe)); } catch {}
    const message = error?.issues
      ? `Validation error: ${error.issues.map((i: any) => `${i.path?.join('.')}: ${i.message}`).join('; ')}`
      : (clientErrorMessage(error, 'Failed to update payslip'));
    res.status(400).json({ message });
  }
}

export async function deletePayslip(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const user = await storage.getUser(userId);
    if (!user) return res.status(403).json({ message: "Access denied." });

    const { id } = req.params;
    const existing = await storage.getPayslipById(id);
    if (!existing) return res.status(404).json({ message: "Payslip not found" });

    if (req.user.userType !== 'sdp_internal' && !(req.user?.userType === 'business_user' && await businessOwnsPayslip(userId, existing as any))) {
      return res.status(403).json({ message: "Access denied." });
    }

    if (req.user.userType === 'sdp_internal' && !sdpCanAccessAny(req.user, existing.businessId)) {
      return res.status(403).json({ message: "This business is outside your access." });
    }

    await storage.deletePayslip(id);
    res.json({ ok: true });
  } catch (error: any) {
    console.error("Error deleting payslip:", error?.message ?? error);
    res.status(400).json({ message: clientErrorMessage(error, 'Failed to delete payslip') });
  }
}

export async function claimPayslipDocument(req: Request, res: Response) {
  if (!req.body.payslipURL) {
    return res.status(400).json({ error: "payslipURL is required" });
  }

  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  const user = await storage.getUser(userId);

  if (!user || (user.userType !== 'sdp_internal' && req.user?.userType !== 'business_user')) {
    return res.status(403).json({ message: "Access denied." });
  }

  try {
    const claimed = await claimUploadedObject(userId, req.body.payslipURL, DOCUMENT_LIMITS);
    if (!claimed.ok) return res.status(claimed.status).json({ message: claimed.message, code: UPLOAD_CODE[claimed.reason] });
    res.status(200).json({ objectPath: claimed.data.objectPath });
  } catch (error: any) {
    console.error("Error setting payslip document:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}
