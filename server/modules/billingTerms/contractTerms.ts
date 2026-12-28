/**
 * The billing terms as one caller may use them: who may read or accept the terms of a
 * business or contract. The rules of the terms themselves are in service.ts.
 */
import { sdpCanAccessAny } from "../../lib/agentScope";
import type { ServiceFailure } from "../../lib/result";
import { ObjectStorageService } from "../../lib/objectStorage/objectStorage";
import { storage } from "../../storage";
import { claimUploadedObject, UPLOAD_CODE } from "../../lib/objectStorage/uploadClaims";
import { billingTermsService as svc } from "./service";

const fail = (status: number, message: string, code?: string): ServiceFailure => ({ ok: false, status, message, code });
const ok = <T>(data: T) => ({ ok: true as const, data });

async function canReadContract(user: any, contract: any): Promise<boolean> {
  if (user?.userType === 'sdp_internal') return sdpCanAccessAny(user, contract.businessId);
  const business = await storage.getPrimaryBusinessForUser(user?.id);
  return !!business && (contract.businessId === business.id || contract.customerBusinessId === business.id);
}

/** The published terms, filled in for the caller's business (SDP names the business). */
export async function getCurrentTerms(user: any, query: any) {
  if (!user?.id) return fail(401, "Unauthorized");
  let businessId: string | undefined;
  if (user.userType === 'business_user') {
    businessId = (await storage.getPrimaryBusinessForUser(user.id))?.id;
    if (!businessId) return fail(404, "No business found for your account", 'BUSINESS_NOT_FOUND');
  } else if (user.userType === 'sdp_internal') {
    businessId = typeof query.businessId === 'string' ? query.businessId : undefined;
    if (!businessId) return fail(400, "businessId is required", 'BUSINESS_ID_REQUIRED');
    if (!sdpCanAccessAny(user, businessId)) return fail(403, "This business is outside your access.");
  } else {
    return fail(403, "Your account cannot accept billing terms.");
  }
  const business: any = await storage.getBusinessById(businessId);
  if (!business) return fail(404, "Business not found", 'BUSINESS_NOT_FOUND');
  const countryId = typeof query.countryId === 'string' && query.countryId ? query.countryId : business.registrationCountryId;
  const result = await svc.getCurrentRenderedTerms(businessId, countryId);
  if (!result.ok) return result;
  const { hash: _hash, placeholders: _placeholders, ...terms } = result.data;
  return ok(terms);
}

/** Takes ownership of an uploaded signed copy, before it is saved with an acceptance. */
export async function claimSignedDocument(user: any, documentURL: any) {
  if (!user?.id) return fail(401, "Unauthorized");
  if (user.userType !== 'sdp_internal' && user.userType !== 'business_user') return fail(403, "Your account cannot upload a signed agreement.");
  const claimed = await claimUploadedObject(user.id, documentURL, {
    maxBytes: 10 * 1024 * 1024,
    sizeMessage: "Files must be 10 MB or smaller.",
  });
  if (!claimed.ok) return fail(claimed.status, claimed.message, UPLOAD_CODE[claimed.reason]);
  return ok({ objectPath: claimed.data.objectPath });
}

export async function getAcceptance(user: any, contractId: string) {
  const contract = await storage.getContract(contractId);
  if (!contract) return fail(404, "Contract not found");
  if (!(await canReadContract(user, contract))) return fail(403, "Unauthorized");
  const { view } = await svc.getAcceptanceForContract(contract.id);
  return ok({ acceptance: view });
}

/** Only the contract's own business (not the host client) or SDP may accept. */
export async function acceptTerms(user: any, contractId: string, { acceptance, ip, userAgent }: { acceptance: any; ip?: any; userAgent?: string }) {
  if (!user?.id) return fail(401, "Unauthorized");
  const contract = await storage.getContract(contractId);
  if (!contract) return fail(404, "Contract not found");
  if (user.userType === 'business_user') {
    const business = await storage.getPrimaryBusinessForUser(user.id);
    if (!business || contract.businessId !== business.id) return fail(403, "Unauthorized");
  } else if (user.userType !== 'sdp_internal' || !sdpCanAccessAny(user, contract.businessId)) {
    return fail(403, "Your account cannot accept billing terms.");
  }
  const result = await svc.acceptForExistingContract({
    contract: {
      id: contract.id,
      businessId: contract.businessId,
      countryId: contract.countryId ?? null,
      billingMode: contract.billingMode ?? null,
      isForClient: contract.isForClient ?? null,
    },
    acceptanceRaw: acceptance,
    callerUserType: user.userType,
    callerUserId: user.id,
    ip,
    userAgent,
  });
  return result.ok ? ok({ acceptance: result.data }) : result;
}

export async function getSignedDocumentUrl(user: any, contractId: string) {
  const contract = await storage.getContract(contractId);
  if (!contract) return fail(404, "Contract not found");
  if (!(await canReadContract(user, contract))) return fail(403, "Unauthorized");
  const { row } = await svc.getAcceptanceForContract(contract.id);
  if (!row?.signedDocumentPath) return fail(404, "No signed document on file");
  return ok({ url: await new ObjectStorageService().getDownloadURL(row.signedDocumentPath) });
}
