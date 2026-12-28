/** Payslips and their files. */
import { insertPayslipSchema } from "@shared/schema";
import { isSdpAdmin, sdpCanAccessAny } from "../../lib/agentScope";
import { fail, ok, type Result } from "../../lib/result";
import { ObjectStorageService } from "../../lib/objectStorage/objectStorage";
import { storage } from "../../storage";
import { claimUploadedObject, DOCUMENT_LIMITS, UPLOAD_CODE } from "../../lib/objectStorage/uploadClaims";
import { businessEntitiesService } from "../businessEntities";
import { isWorkerLinkedToBusiness } from "../workforce/associations";
import { businessOwnsPayslip } from "./access";
import { presentPayslips } from "./presenter";

export async function listPayslips({ actor }: { actor: any }): Promise<Result> {
  const userId = actor?.id;
  const user = await storage.getUser(userId);

  if (!user) {
    return fail(404, { message: "User not found" });
  }

  // Workers: return only their own payslips. The /payslips page on the
  // worker sidebar reuses this endpoint so we don't need a separate route.
  if (actor.userType === 'worker') {
    const worker = await storage.getWorkerByUserId(user.id);
    if (!worker) return fail(404, { message: "Worker profile not found" });
    const payslips = await storage.getPayslipsByWorker(worker.id);
    return ok(await presentPayslips(payslips));
  }

  // Business users: their business's payslips (those SDP uploaded and those
  // their own entity issued).
  if (actor?.userType === 'business_user') {
    const business = await storage.getPrimaryBusinessForUser(user.id);
    if (!business) return fail(404, { message: "Business not found" });
    const payslips = await storage.getPayslipsByBusiness(business.id);
    return ok(await presentPayslips(payslips));
  }

  // SDP internal: super-admin / admin see everything; agents are
  // narrowed to their `accessibleCountries`. (Previously the gate ALSO
  // required `accessibleCountries.length > 0`, which 403'd super-admins
  // whose list is empty by design.)
  if (actor.userType !== 'sdp_internal') {
    return fail(403, { message: "Access denied." });
  }

  const isAgent = !isSdpAdmin(actor);
  const countryIds = isAgent ? (user.accessibleCountries || []) : [];

  // Agent with no country access still gets a 403 — otherwise they'd see
  // an unrestricted list which contradicts their scoping.
  if (isAgent && countryIds.length === 0) {
    return fail(403, { message: "No accessible countries assigned to this agent." });
  }

  const payslips = (await storage.getPayslipsByCountries(countryIds)).filter((p) => sdpCanAccessAny(actor, p.businessId));
  return ok(await presentPayslips(payslips));
}

export async function listPayslipsByBusiness({ params, actor }: { params: Record<string, string>; actor: any }): Promise<Result> {
  const { businessId } = params;
  const userId = actor?.id;
  const business = await storage.getPrimaryBusinessForUser(userId);

  if (!business || business.id !== businessId) {
    return fail(403, { message: "Access denied" });
  }

  const payslips = await storage.getPayslipsByBusiness(businessId);
  return ok(await presentPayslips(payslips));
}

export async function listPayslipsByWorker({ params, actor }: { params: Record<string, string>; actor: any }): Promise<Result> {
  const { workerId } = params;
  const userType = actor?.userType;
  // Same policy as download-url: SDP, the worker themself, or the business
  // the payslips were issued for (rows of other businesses are filtered out).
  let payslips = await storage.getPayslipsByWorker(workerId);
  if (userType === 'sdp_internal') {
    payslips = payslips.filter((p: any) => sdpCanAccessAny(actor, p.businessId));
  } else if (userType === 'worker') {
    const me = await storage.getWorkerByUserId(actor.id);
    if (!me || me.id !== workerId) return fail(403, { message: "Access denied" });
  } else if (userType === 'business_user') {
    const business = await storage.getPrimaryBusinessForUser(actor.id);
    if (!business) return fail(403, { message: "Access denied" });
    payslips = payslips.filter((p: any) => p.businessId === business.id);
  } else {
    return fail(403, { message: "Access denied" });
  }
  return ok(await presentPayslips(payslips));
}

// Returns a short-lived presigned GET URL for a payslip's stored file.
// The browser can then load that URL directly (in an iframe / img) without
// sending an Authorization header — which it can't do for iframe/img
// requests anyway. Auth + access gating happens here, not in /objects/*.
export async function getPayslipDownloadUrl({ actor, params }: { actor: any; params: Record<string, string> }): Promise<Result> {
  const userId = actor?.id;
  const user = await storage.getUser(userId);
  if (!user) return fail(404, { message: "User not found" });

  const { id } = params;
  const payslip = await storage.getPayslipById(id);
  if (!payslip) return fail(404, { message: "Payslip not found" });
  if (!payslip.payslipFileUrl) return fail(404, { message: "No document attached to this payslip" });

  // Access policy: SDP internal users, the owning worker's account,
  // and the employing business owner can fetch the URL.
  let allowed = false;
  if (actor.userType === 'sdp_internal') {
    allowed = sdpCanAccessAny(actor, payslip.businessId);
  } else if (actor.userType === 'worker') {
    const worker = await storage.getWorkerByUserId(user.id);
    if (worker && worker.id === payslip.workerId) allowed = true;
  } else if (actor.userType === 'business_user') {
    const business = await storage.getPrimaryBusinessForUser(user.id);
    if (business && business.id === payslip.businessId) allowed = true;
  }
  if (!allowed) return fail(403, { message: "Not allowed to view this payslip document" });

  const objectStorageService = new ObjectStorageService();
  const url = await objectStorageService.getDownloadURL(String(payslip.payslipFileUrl));
  return ok({ url });
}

export async function createPayslip({ actor, body }: { actor: any; body: any }): Promise<Result> {
  const userId = actor?.id;
  const user = await storage.getUser(userId);
  const isBusinessUploader = actor?.userType === 'business_user';

  if (!user || (actor.userType !== 'sdp_internal' && !isBusinessUploader)) {
    return fail(403, { message: "Access denied." });
  }

  // Who issues the payslip. A business user only for a worker that its own
  // legal entity employs (SaaS mode); businessId / businessEntityId are
  // always set here, never taken from the body. SDP may upload for anyone;
  // the entity is filled in when the worker has an own-entity contract.
  let issuer: { businessId?: string; businessEntityId: string | null } = { businessEntityId: null };
  if (isBusinessUploader) {
    const business = await storage.getPrimaryBusinessForUser(userId);
    const workerId = body?.workerId ? String(body.workerId) : '';
    const entityId = business && workerId ? await businessEntitiesService.ownEntityIdForWorker(workerId, business.id) : null;
    if (!business || !entityId) {
      return fail(403, {
        message: "You can upload payslips only for workers employed by your own legal entity.",
        code: "PAYSLIP_NOT_OWN_ENTITY",
      });
    }
    issuer = { businessId: business.id, businessEntityId: entityId };
  } else if (body?.workerId && body?.businessId) {
    // Business in the SDP user's scope, and the worker works for it.
    const worker = await storage.getWorkerById(String(body.workerId));
    const businessId = String(body.businessId);
    const allowed = !!worker && sdpCanAccessAny(actor, businessId)
      && (worker.businessId === businessId
        || await isWorkerLinkedToBusiness(worker.id, businessId)
        || (await storage.getContractsByWorker(worker.id)).some((c: any) => c.businessId === businessId));
    if (!allowed) return fail(403, { message: "You cannot upload a payslip for this worker and business." });
    issuer = {
      businessEntityId: await businessEntitiesService.ownEntityIdForWorker(String(body.workerId), String(body.businessId)),
    };
  }
  
  // The client sends `documentURL` (UI naming); the DB column is
  // `payslipFileUrl`. Map it before Zod-parsing so the upload URL
  // actually persists. Without this, the field is silently dropped
  // and the row saves with `payslipFileUrl = null`.
  const { documentURL, payslipFileUrl: _ignored, ...rest } = body || {};

  // Only a file the caller uploaded can be attached: the download route
  // signs whatever path is stored here.
  let normalizedFileUrl: string | null = null;
  if (documentURL) {
    const claimed = await claimUploadedObject(userId, documentURL, DOCUMENT_LIMITS);
    if (!claimed.ok) return fail(claimed.status, { message: claimed.message, code: UPLOAD_CODE[claimed.reason] });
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
  return ok(payslip);
}

// Update a payslip (SDP internal only). Same field mapping as create:
// client may send `documentURL` for the file → normalize → save as
// `payslipFileUrl`. Dates come in as strings → coerced to Date.
export async function updatePayslip({ actor, params, body }: { actor: any; params: Record<string, string>; body: any }): Promise<Result> {
  const userId = actor?.id;
  const user = await storage.getUser(userId);
  if (!user) return fail(403, { message: "Access denied." });

  const { id } = params;
  const existing = await storage.getPayslipById(id);
  if (!existing) return fail(404, { message: "Payslip not found" });

  const isSdp = actor.userType === 'sdp_internal';
  if (isSdp && !sdpCanAccessAny(actor, existing.businessId)) return fail(403, { message: "This business is outside your access." });
  if (!isSdp && !(actor?.userType === 'business_user' && await businessOwnsPayslip(userId, existing as any))) {
    return fail(403, { message: "Access denied." });
  }

  const { documentURL } = body || {};
  const editable = [
    'payDate', 'payPeriodStart', 'payPeriodEnd', 'grossTaxableWages', 'tax', 'netPay',
    'superannuation', 'providentFund', 'kiwiSaver', 'currency', 'notes',
    ...(isSdp ? ['workerId', 'businessId'] : []),
  ];
  const updates: any = {};
  for (const key of editable) if (body?.[key] !== undefined) updates[key] = body[key];

  if (updates.businessId && !sdpCanAccessAny(actor, updates.businessId)) return fail(403, { message: "This business is outside your access." });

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
      if (!claimed.ok) return fail(claimed.status, { message: claimed.message, code: UPLOAD_CODE[claimed.reason] });
      updates.payslipFileUrl = claimed.data.objectPath;
    }
  }

  const updated = await storage.updatePayslip(id, updates);
  return ok(updated);
}

export async function deletePayslip({ actor, params }: { actor: any; params: Record<string, string> }): Promise<Result> {
  const userId = actor?.id;
  const user = await storage.getUser(userId);
  if (!user) return fail(403, { message: "Access denied." });

  const { id } = params;
  const existing = await storage.getPayslipById(id);
  if (!existing) return fail(404, { message: "Payslip not found" });

  if (actor.userType !== 'sdp_internal' && !(actor?.userType === 'business_user' && await businessOwnsPayslip(userId, existing as any))) {
    return fail(403, { message: "Access denied." });
  }

  if (actor.userType === 'sdp_internal' && !sdpCanAccessAny(actor, existing.businessId)) {
    return fail(403, { message: "This business is outside your access." });
  }

  await storage.deletePayslip(id);
  return ok({ ok: true });
}

/** Takes ownership of an uploaded payslip file, before it is saved on a payslip. */
export async function claimPayslipDocument({ actor, body }: { actor: any; body: any }): Promise<Result> {
  if (!body.payslipURL) return fail(400, { message: "payslipURL is required" });
  if (!actor?.id) return fail(401, { message: "Unauthorized" });
  const user = await storage.getUser(actor.id);
  if (!user || (user.userType !== 'sdp_internal' && actor.userType !== 'business_user')) {
    return fail(403, { message: "Access denied." });
  }
  const claimed = await claimUploadedObject(actor.id, body.payslipURL, DOCUMENT_LIMITS);
  if (!claimed.ok) return fail(claimed.status, { message: claimed.message, code: UPLOAD_CODE[claimed.reason] });
  return ok({ objectPath: claimed.data.objectPath });
}
