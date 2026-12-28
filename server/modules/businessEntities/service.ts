/**
 * Business-owned entities: the "Request to engage workers through your business"
 * flow (submit → SDP review → approved / rejected / more info → revoke), the
 * contract check, and the one resolver of "who employs the worker on this contract".
 *
 * One entity per business per country. In the business's registration country
 * the entity is the business itself and its identity fields are a snapshot of
 * the business profile at submission; in any other country it is a subsidiary
 * or branch whose identity is typed in on the request. Contracts may use an
 * entity only in its own country, once SDP approved it.
 */

import { pgErrorCode } from "../../lib/dbError";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "../../db";
import { businessEntities, contracts, countries, type Business, type BusinessEntity, type Country } from "@shared/schema";
import {
  bankDetailsSchema,
  canReviewEntityRequest,
  canSubmitEntityRequest,
  ENTITY_DOCUMENT_CONTENT_TYPES,
  ENTITY_DOCUMENT_MAX_BYTES,
  entityIdentitySchema,
  entityReviewSchema,
  entityRevokeSchema,
  formatEmployerAddress,
  isBillingModeAllowedFor,
  normaliseEmployerType,
  submitEntityRequestSchema,
  type BusinessEntityStatus,
  type EmployerDetails,
  type EmployerType,
  type EntityDocument,
  type EntityDocumentKind,
  type EntityHistoryEntry,
} from "@shared/employerEntity";
import { describeMissingBusinessDetails, getMissingBusinessDetails } from "@shared/businessProfile";
import { storage } from "../../storage";
import { emailService } from "../../emailService";
import { ObjectStorageService } from "../../lib/objectStorage/objectStorage";
import { claimUploadedObject, isUploadOwnedBy, uploadInfo, type UploadInfo } from "../../lib/objectStorage/uploadClaims";
import { canEditEntitiesAsSdp, resolveEntityBusiness } from "./authorize";
import { businessEntitiesRepository as repo, type EntityRow } from "./repository";
import type { AuthUser, EmployerCheckBlock, Result } from "./types";

const fail = (status: number, message: string, code: string): Result<never> => ({ ok: false, status, message, code });

function zodMessage(error: any): string {
  return error?.issues?.[0]?.message || "Invalid details";
}

function historyEntry(user: AuthUser, action: string, note?: string | null): EntityHistoryEntry {
  return { at: new Date().toISOString(), byUserId: user.id, action, note: note || null };
}

/** The row as the business and SDP see it: history entries carry the actor's name. */
export type EntityView = EntityRow & { history: EntityHistoryEntry[] };

async function toView(row: EntityRow | undefined): Promise<EntityView | null> {
  if (!row) return null;
  const history = (Array.isArray(row.history) ? row.history : []) as EntityHistoryEntry[];
  const names = await repo.userNames(history.map((h) => h.byUserId ?? "").filter(Boolean));
  return { ...row, history: history.map((h) => ({ ...h, byName: h.byUserId ? names.get(h.byUserId) ?? null : null })) };
}

/** What the request would snapshot from the business profile right now. */
async function profileSnapshot(business: Business) {
  const country = business.registrationCountryId ? await storage.getCountryById(business.registrationCountryId) : undefined;
  return {
    legalName: business.name,
    countryId: business.registrationCountryId ?? null,
    countryName: country?.name ?? null,
    registrationNumber: business.registrationNumber ?? null,
    taxIdentificationNumber: business.taxNumber ?? null,
    address: business.address ?? null,
    countryActive: !!country && country.isActive !== false,
  };
}

// ─── Read ───────────────────────────────────────────────────────────────────

async function getForBusiness(user: AuthUser, businessId: string | undefined) {
  const access = await resolveEntityBusiness(user, businessId, "read");
  if (!access.ok) return access;
  const business = access.business;
  const missing = getMissingBusinessDetails(business);
  const [rows, allCountries] = await Promise.all([repo.listByBusiness(business.id), storage.getCountries()]);
  const byCountry = new Map(rows.map((r) => [r.countryId, r]));
  // Countries a new request (or a resubmission) can be sent for: active, and
  // either no request yet or one waiting on the business.
  const availableCountries = allCountries
    .filter((c) => c.isActive !== false)
    .filter((c) => canSubmitEntityRequest((byCountry.get(c.id)?.status ?? null) as BusinessEntityStatus | null))
    .map((c) => ({ id: c.id, name: c.name, isHome: c.id === business.registrationCountryId, hasRequest: byCountry.has(c.id) }))
    .sort((a, b) => Number(b.isHome) - Number(a.isHome) || a.name.localeCompare(b.name));
  const entities = await Promise.all(rows.map((r) => toView(r)));
  return {
    ok: true as const,
    data: {
      business: { id: business.id, name: business.name },
      profile: await profileSnapshot(business),
      profileMissing: missing,
      profileMissingText: missing.length ? describeMissingBusinessDetails(missing, business.registrationCountryId) : null,
      entities: entities.filter((e): e is EntityView => !!e),
      availableCountries,
      canReview: canEditEntitiesAsSdp(user),
    },
  };
}

/** For the wizard, payslips and the sidebar: every approved entity of the business (one per country). */
async function listUsable(
  user: AuthUser,
  businessId: string | undefined,
): Promise<Result<Array<{ id: string; legalName: string; countryId: string; countryName: string | null }>>> {
  const access = await resolveEntityBusiness(user, businessId, "read");
  if (!access.ok) return access;
  const rows = await repo.listApprovedByBusiness(access.business.id);
  return { ok: true, data: rows.map((r) => ({ id: r.id, legalName: r.legalName, countryId: r.countryId, countryName: r.countryName })) };
}

/** SDP "Employing Entities" page: the request queue and every entity. */
async function adminOverview(user: AuthUser, query: { status?: string; search?: string }) {
  if (user.userType !== "sdp_internal" || !user.sdpRole) return fail(403, "Not authorized", "NOT_AUTHORIZED");
  const statuses = query.status && query.status !== "all" ? query.status.split(",") : [];
  const search = query.search?.trim() || undefined;
  // "All entities": SDP's entity per country plus every business that is or was
  // an employer (approved or revoked), each with its status.
  const [requests, businessEntityRows, sdpEntities] = await Promise.all([
    repo.list({ statuses, search }),
    repo.list({ statuses: ["approved", "revoked"], search }),
    repo.listSdpCountryEntities(),
  ]);
  const q = search?.toLowerCase();
  const entities = [
    ...sdpEntities
      .filter((c) => !q || `${c.legalName} ${c.countryName}`.toLowerCase().includes(q))
      .map((c) => ({
        kind: "sdp" as const,
        id: c.id,
        legalName: c.legalName,
        countryId: c.id,
        countryName: c.countryName,
        registrationNumber: c.registrationNumber ?? null,
        ownerBusinessId: null,
        ownerName: "SDP Global Pay",
        status: "approved" as BusinessEntityStatus,
        contractCount: null as number | null,
      })),
    ...businessEntityRows.map((r) => ({
      kind: "business_entity" as const,
      id: r.id,
      legalName: r.legalName,
      countryId: r.countryId,
      countryName: r.countryName,
      registrationNumber: r.registrationNumber ?? null,
      ownerBusinessId: r.businessId,
      ownerName: r.businessName,
      status: r.status as BusinessEntityStatus,
      contractCount: r.contractCount,
    })),
  ].sort((a, b) => (a.countryName ?? "").localeCompare(b.countryName ?? "") || (a.kind === "sdp" ? -1 : 1));
  return { ok: true as const, data: { requests: await Promise.all(requests.map((r) => toView(r))), entities, canReview: canEditEntitiesAsSdp(user) } };
}

// ─── Write ──────────────────────────────────────────────────────────────────

async function notifySdp(business: Business, countryName: string | null, resubmission: boolean) {
  try {
    const sent = await emailService.sendEntityRequestSubmittedEmail({ businessName: business.name, countryName: countryName ?? "its country", resubmission });
    if (!sent) console.warn(`[business-entities] SDP notification not sent for business ${business.id}`);
  } catch (e: any) {
    console.error(`[business-entities] SDP notification failed: ${e?.message ?? String(e)}`);
  }
}

async function notifyBusiness(entity: BusinessEntity, decision: "approved" | "rejected" | "more_info_requested" | "revoked", note: string | null) {
  try {
    const business = await storage.getBusinessById(entity.businessId);
    if (!business) return;
    let to = business.contactEmail || null;
    if (!to && business.ownerId) to = (await storage.getUser(business.ownerId))?.email ?? null;
    if (!to) {
      console.warn(`[business-entities] no email for business ${business.id}; decision ${decision} not sent`);
      return;
    }
    const country = await storage.getCountryById(entity.countryId);
    const sent = await emailService.sendEntityRequestDecisionEmail({
      to, businessName: business.name, countryName: country?.name ?? "your country", decision, note,
    });
    if (!sent) console.warn(`[business-entities] decision email not sent for business ${business.id}`);
  } catch (e: any) {
    console.error(`[business-entities] decision email failed: ${e?.message ?? String(e)}`);
  }
}

// ─── Supporting documents ───────────────────────────────────────────────────
//
// Upload: the client gets a signed PUT URL (POST /api/objects/upload), puts the
// file, then calls storeDocument, which makes the caller the owner of the file
// (server/lib/objectStorage/uploadClaims.ts). On submit, every file not already on the request
// must be owned by the caller, so a path someone else uploaded can never be
// attached (and then downloaded through documentUrl). Files are served only
// through documentUrl.

function documentsOf(row: { documents?: unknown } | null | undefined): EntityDocument[] {
  return Array.isArray(row?.documents) ? (row!.documents as EntityDocument[]) : [];
}

const DOCUMENT_CODE: Record<string, string> = {
  invalid: "ENTITY_DOCUMENT_INVALID",
  not_owner: "ENTITY_DOCUMENT_INVALID",
  not_found: "ENTITY_DOCUMENT_NOT_FOUND",
  type: "ENTITY_DOCUMENT_TYPE",
  too_large: "ENTITY_DOCUMENT_TOO_LARGE",
};

/** PUT /api/business-entity/documents: claim a just-uploaded file for the caller. */
async function storeDocument(user: AuthUser, body: unknown): Promise<Result<UploadInfo>> {
  if (user.userType !== "business_user" && !canEditEntitiesAsSdp(user)) {
    return fail(403, "Your account cannot upload documents for this request.", "NOT_AUTHORIZED");
  }
  const claimed = await claimUploadedObject(user.id, (body as any)?.documentURL, {
    contentTypes: ENTITY_DOCUMENT_CONTENT_TYPES,
    maxBytes: ENTITY_DOCUMENT_MAX_BYTES,
    typeMessage: "Upload a PDF, PNG or JPEG file.",
    sizeMessage: "Files must be 10 MB or smaller.",
  });
  if (!claimed.ok) return fail(claimed.status, claimed.message, DOCUMENT_CODE[claimed.reason]);
  return claimed;
}

/**
 * The submitted list as stored: files already on the request keep their record
 * (name and type may change); new files must be owned by the caller.
 */
async function resolveSubmittedDocuments(
  user: AuthUser,
  input: Array<{ path: string; name: string; kind: EntityDocumentKind }>,
  stored: EntityDocument[],
): Promise<Result<EntityDocument[]>> {
  const byPath = new Map(stored.map((d) => [d.path, d]));
  const out: EntityDocument[] = [];
  for (const doc of input) {
    const kept = byPath.get(doc.path);
    if (kept) {
      out.push({ ...kept, name: doc.name, kind: doc.kind });
      continue;
    }
    if (!(await isUploadOwnedBy(doc.path, user.id))) {
      return fail(400, `"${doc.name}" could not be attached. Upload it again.`, "ENTITY_DOCUMENT_INVALID");
    }
    out.push({ path: doc.path, name: doc.name, kind: doc.kind, ...(await uploadInfo(doc.path)), uploadedAt: new Date().toISOString(), uploadedByUserId: user.id });
  }
  return { ok: true, data: out };
}

/** GET /api/business-entity/:id/document-url?path=: a short-lived link to one file of the request. */
async function documentUrl(user: AuthUser, id: string, path: string | undefined): Promise<Result<{ url: string; name: string }>> {
  const entity = await repo.getById(id);
  if (!entity) return fail(404, "Request not found", "ENTITY_NOT_FOUND");
  const access = await resolveEntityBusiness(user, entity.businessId, "read");
  if (!access.ok) return access;
  const doc = documentsOf(entity).find((d) => d.path === path);
  if (!doc) return fail(404, "Document not found", "ENTITY_DOCUMENT_NOT_FOUND");
  return { ok: true, data: { url: await new ObjectStorageService().getDownloadURL(doc.path), name: doc.name } };
}

/**
 * Submit or resubmit the request for one country. In the registration country
 * the identity is a snapshot of the profile; elsewhere it comes from
 * `identity` (subsidiary / branch). Bank details and supporting documents come
 * from the body; sets `pending`. Allowed with no request for that country yet,
 * or after SDP asked for more information or rejected.
 */
async function submit(user: AuthUser, body: unknown): Promise<Result<EntityView>> {
  const parsed = submitEntityRequestSchema.safeParse(body ?? {});
  if (!parsed.success) return fail(400, zodMessage(parsed.error), "ENTITY_REQUEST_INVALID");
  const { businessId, countryId, identity: identityIn, documents: documentsIn, ...bank } = parsed.data as any;

  const access = await resolveEntityBusiness(user, businessId, "write");
  if (!access.ok) return access;
  const business = access.business;

  const missing = getMissingBusinessDetails(business);
  if (missing.length) {
    return fail(409, `Complete your business details first (missing: ${describeMissingBusinessDetails(missing, business.registrationCountryId)}).`, "BUSINESS_PROFILE_INCOMPLETE");
  }
  const country = await storage.getCountryById(countryId);
  if (!country || country.isActive === false) {
    return fail(409, "SDP Global Pay does not operate in that country yet.", "ENTITY_COUNTRY_UNAVAILABLE");
  }

  let identity: { legalName: string; registrationNumber: string | null; taxIdentificationNumber: string | null; address: string | null };
  if (country.id === business.registrationCountryId) {
    const snap = await profileSnapshot(business);
    identity = {
      legalName: snap.legalName,
      registrationNumber: snap.registrationNumber,
      taxIdentificationNumber: snap.taxIdentificationNumber,
      address: snap.address,
    };
  } else {
    const parsedIdentity = entityIdentitySchema.safeParse(identityIn ?? {});
    if (!parsedIdentity.success) return fail(400, zodMessage(parsedIdentity.error), "ENTITY_REQUEST_INVALID");
    identity = parsedIdentity.data;
  }

  const existing = await repo.getByBusinessAndCountry(business.id, country.id);
  if (existing && !canSubmitEntityRequest(existing.status as BusinessEntityStatus)) {
    const msg = existing.status === "pending"
      ? `Your request for ${country.name} is already with SDP Global Pay for review.`
      : existing.status === "approved"
        ? `Your business is already approved in ${country.name}.`
        : `The request for ${country.name} cannot be changed now. Contact SDP Global Pay.`;
    return fail(409, msg, "ENTITY_REQUEST_LOCKED");
  }

  const documents = await resolveSubmittedDocuments(user, documentsIn, documentsOf(existing));
  if (!documents.ok) return documents;
  const documentsNote = `${documents.data.length} supporting document${documents.data.length === 1 ? "" : "s"}`;

  const now = new Date();
  const values = {
    countryId: country.id,
    legalName: identity.legalName,
    registrationNumber: identity.registrationNumber,
    taxIdentificationNumber: identity.taxIdentificationNumber,
    address: identity.address,
    bankName: bank.bankName,
    bankAccountNumber: bank.bankAccountNumber,
    swiftBicCode: bank.swiftBicCode,
    iban: bank.iban,
    documents: documents.data,
    status: "pending" as const,
    submittedAt: now,
    submittedByUserId: user.id,
  };

  let row: BusinessEntity | undefined;
  if (!existing) {
    try {
      row = await repo.insert({ ...values, businessId: business.id, history: [historyEntry(user, "submitted", documentsNote)] });
    } catch (e: any) {
      if (pgErrorCode(e) === "23505") return fail(409, `A request for ${country.name} already exists. Reload the page.`, "ENTITY_REQUEST_LOCKED");
      throw e;
    }
  } else {
    const history = [...((existing.history as EntityHistoryEntry[]) ?? []), historyEntry(user, "resubmitted", documentsNote)];
    row = await repo.updateIfStatus(existing.id, ["more_info_requested", "rejected"], { ...values, history });
    if (!row) return fail(409, "The request changed while you were editing it. Reload the page.", "ENTITY_REQUEST_LOCKED");
  }

  void notifySdp(business, country.name, !!existing);
  return { ok: true, data: (await toView(await repo.getRowById(row.id)))! };
}

async function loadForSdpWrite(user: AuthUser, id: string): Promise<Result<BusinessEntity>> {
  if (!canEditEntitiesAsSdp(user)) return fail(403, "Only SDP super admins and admins can review these requests", "NOT_AUTHORIZED");
  const entity = await repo.getById(id);
  if (!entity) return fail(404, "Request not found", "ENTITY_NOT_FOUND");
  const access = await resolveEntityBusiness(user, entity.businessId, "write");
  if (!access.ok) return access;
  return { ok: true, data: entity };
}

/** SDP: approve, reject or ask for more information. */
async function review(user: AuthUser, id: string, body: unknown): Promise<Result<EntityView>> {
  const parsed = entityReviewSchema.safeParse(body ?? {});
  if (!parsed.success) return fail(400, zodMessage(parsed.error), "ENTITY_REVIEW_INVALID");
  const loaded = await loadForSdpWrite(user, id);
  if (!loaded.ok) return loaded;
  const entity = loaded.data;
  if (!canReviewEntityRequest(entity.status as BusinessEntityStatus)) {
    return fail(409, `This request is ${entity.status.replace(/_/g, " ")} and cannot be reviewed.`, "ENTITY_REQUEST_LOCKED");
  }

  const { action, note } = parsed.data;
  const status = action === "approve" ? "approved" : action === "reject" ? "rejected" : "more_info_requested";
  const history = [...((entity.history as EntityHistoryEntry[]) ?? []), historyEntry(user, status, note || null)];
  const row = await repo.updateIfStatus(id, ["pending", "more_info_requested"], {
    status,
    reviewedAt: new Date(),
    reviewedByUserId: user.id,
    reviewNote: note || null,
    history,
  });
  if (!row) return fail(409, "The request changed while you were reviewing it. Reload the page.", "ENTITY_REQUEST_LOCKED");
  void notifyBusiness(row, status, note || null);
  return { ok: true, data: (await toView(await repo.getRowById(row.id)))! };
}

/** SDP: turn off an approved entity. Refused while it employs workers on live contracts. */
async function revoke(user: AuthUser, id: string, body: unknown): Promise<Result<EntityView>> {
  const parsed = entityRevokeSchema.safeParse(body ?? {});
  if (!parsed.success) return fail(400, zodMessage(parsed.error), "ENTITY_REVIEW_INVALID");
  const loaded = await loadForSdpWrite(user, id);
  if (!loaded.ok) return loaded;
  const entity = loaded.data;
  if (entity.status !== "approved") return fail(409, "Only an approved entity can be revoked.", "ENTITY_NOT_APPROVED");
  const live = await repo.countLiveContracts(id);
  if (live > 0) {
    return fail(409, `This business employs workers on ${live} live contract${live === 1 ? "" : "s"} through itself. End or move those contracts first.`, "ENTITY_IN_USE");
  }
  const history = [...((entity.history as EntityHistoryEntry[]) ?? []), historyEntry(user, "revoked", parsed.data.note)];
  const row = await repo.updateIfStatus(id, ["approved"], {
    status: "revoked",
    reviewedAt: new Date(),
    reviewedByUserId: user.id,
    reviewNote: parsed.data.note,
    history,
  });
  if (!row) return fail(409, "The entity changed while you were working. Reload the page.", "ENTITY_REQUEST_LOCKED");
  void notifyBusiness(row, "revoked", parsed.data.note);
  return { ok: true, data: (await toView(await repo.getRowById(row.id)))! };
}

/** SDP: correct the bank details of an approved entity (the business cannot change it). */
async function updateBank(user: AuthUser, id: string, body: unknown): Promise<Result<EntityView>> {
  const parsed = bankDetailsSchema.safeParse(body ?? {});
  if (!parsed.success) return fail(400, zodMessage(parsed.error), "ENTITY_REQUEST_INVALID");
  const loaded = await loadForSdpWrite(user, id);
  if (!loaded.ok) return loaded;
  const entity = loaded.data;
  if (entity.status !== "approved") return fail(409, "Bank details can be corrected here only on an approved entity.", "ENTITY_NOT_APPROVED");
  const history = [...((entity.history as EntityHistoryEntry[]) ?? []), historyEntry(user, "bank_details_updated")];
  const row = await repo.updateIfStatus(id, ["approved"], { ...parsed.data, history });
  if (!row) return fail(409, "The entity changed while you were working. Reload the page.", "ENTITY_REQUEST_LOCKED");
  return { ok: true, data: (await toView(await repo.getRowById(row.id)))! };
}

// ─── Contracts ──────────────────────────────────────────────────────────────

/**
 * Normalises the employer fields of a contract payload in place and validates
 * them. Call before any write in POST / PUT /api/contracts and renewal. Returns
 * null when the payload is fine, else the error to send.
 *
 * A business's entity may be chosen only when it is approved, belongs to the
 * contract's business and the contract is in that entity's country.
 */
async function checkEmployerForContract(input: {
  data: Record<string, any>;
  businessId: string | null | undefined;
  countryId: string | null | undefined;
  billingMode: string | null | undefined;
  /** On an edit: the entity the contract already uses. Keeping it is allowed even after a revoke. */
  existingEntityId?: string | null;
}): Promise<EmployerCheckBlock | null> {
  const { data } = input;
  const employerType = normaliseEmployerType(data.employerType);
  data.employerType = employerType;
  if (employerType === "sdp") {
    data.businessEntityId = null;
    return null;
  }

  const invalid = (message: string): EmployerCheckBlock => ({ status: 400, body: { message, code: "EMPLOYER_ENTITY_INVALID" } });
  if (!data.businessEntityId) return invalid("Choose whether SDP or your business employs the worker.");
  const entity = await repo.getById(String(data.businessEntityId));
  if (!entity) return invalid("The business's employing entity was not found.");
  if (!input.businessId || entity.businessId !== input.businessId) {
    return invalid("That employing entity does not belong to this contract's business.");
  }
  if (!input.countryId || entity.countryId !== input.countryId) {
    return invalid("That employing entity is in another country. A business can employ workers through itself only in a country where SDP approved its entity; use SDP for this work location.");
  }
  const keepsExisting = !!input.existingEntityId && input.existingEntityId === entity.id;
  if (entity.status !== "approved" && !keepsExisting) {
    return {
      status: 409,
      body: { message: "This business is not approved to engage workers through itself. Use SDP as the employer.", code: "ENTITY_NOT_APPROVED" },
    };
  }
  if (!isBillingModeAllowedFor(employerType, input.billingMode)) {
    return {
      status: 400,
      body: {
        message: "SDP cannot act as billing agent when your business employs the worker. Choose another billing option.",
        code: "BILLING_MODE_NOT_ALLOWED_FOR_OWN_ENTITY",
      },
    };
  }
  return null;
}

function fromCountry(c: Country): EmployerDetails {
  const countryName = c.country || c.name || null;
  return {
    kind: "sdp",
    id: c.id,
    countryId: c.id,
    name: c.companyName || "SDP Global Pay",
    registrationNumber: c.companyRegistrationNumber ?? null,
    countryName,
    address: formatEmployerAddress({ ...c, countryName }),
    taxId: c.taxIdentificationNumber ?? null,
    vatNumber: c.vatGstRegistrationNumber ?? null,
    bankName: c.bankName ?? null,
    bankAccountNumber: c.bankAccountNumber ?? null,
    swiftBicCode: c.swiftBicCode ?? null,
    iban: c.iban ?? null,
    phone: c.phoneNumber ?? null,
    email: c.email ?? null,
  };
}

function fromEntity(e: BusinessEntity, country: Country | undefined): EmployerDetails {
  return {
    kind: "business_entity",
    id: e.id,
    countryId: e.countryId,
    name: e.legalName,
    registrationNumber: e.registrationNumber ?? null,
    countryName: country?.country || country?.name || null,
    address: e.address ?? "",
    taxId: e.taxIdentificationNumber ?? null,
    vatNumber: null,
    bankName: e.bankName ?? null,
    bankAccountNumber: e.bankAccountNumber ?? null,
    swiftBicCode: e.swiftBicCode ?? null,
    iban: e.iban ?? null,
    phone: null,
    email: null,
  };
}

/**
 * The employer of a contract: the business's entity when
 * `employerType = 'business_entity'`, else SDP's entity in `sdpEntityId ?? countryId`.
 */
async function resolveContractEmployer(contract: {
  employerType?: string | null;
  businessEntityId?: string | null;
  sdpEntityId?: string | null;
  countryId?: string | null;
}): Promise<EmployerDetails | null> {
  if (normaliseEmployerType(contract.employerType) === "business_entity" && contract.businessEntityId) {
    const entity = await repo.getById(contract.businessEntityId);
    if (entity) return fromEntity(entity, await storage.getCountryById(entity.countryId));
  }
  const countryId = contract.sdpEntityId || contract.countryId;
  if (!countryId) return null;
  const country = await storage.getCountryById(countryId);
  return country ? fromCountry(country) : null;
}

/** Batch: employer label per contract, for list enrichment (two queries max). */
async function employerLabelsFor(
  rows: Array<{ id: string; employerType?: string | null; businessEntityId?: string | null; sdpEntityId?: string | null; countryId?: string | null }>,
): Promise<Map<string, { kind: EmployerType; name: string | null }>> {
  const out = new Map<string, { kind: EmployerType; name: string | null }>();
  const entityIds = Array.from(new Set(rows.map((r) => r.businessEntityId).filter((x): x is string => !!x)));
  const countryIds = Array.from(new Set(rows.map((r) => r.sdpEntityId || r.countryId).filter((x): x is string => !!x)));
  const [entities, ctrys] = await Promise.all([
    entityIds.length
      ? db.select({ id: businessEntities.id, name: businessEntities.legalName }).from(businessEntities).where(inArray(businessEntities.id, entityIds))
      : Promise.resolve([] as { id: string; name: string }[]),
    countryIds.length
      ? db.select({ id: countries.id, name: countries.companyName }).from(countries).where(inArray(countries.id, countryIds))
      : Promise.resolve([] as { id: string; name: string }[]),
  ]);
  const eName = new Map(entities.map((e) => [e.id, e.name]));
  const cName = new Map(ctrys.map((c) => [c.id, c.name]));
  for (const r of rows) {
    const kind = normaliseEmployerType(r.employerType);
    const name = kind === "business_entity"
      ? eName.get(r.businessEntityId ?? "") ?? null
      : cName.get(r.sdpEntityId || r.countryId || "") ?? null;
    out.set(r.id, { kind, name });
  }
  return out;
}

/**
 * The business's entity that employs this worker (latest own-entity contract of
 * the worker with that business, any status), or null. Used by the payslip
 * routes: a business may issue payslips only for workers it employs itself.
 */
async function ownEntityIdForWorker(workerId: string, businessId: string): Promise<string | null> {
  const [row] = await db
    .select({ entityId: contracts.businessEntityId })
    .from(contracts)
    .where(and(
      eq(contracts.workerId, workerId),
      eq(contracts.businessId, businessId),
      eq(contracts.employerType, "business_entity"),
    ))
    .orderBy(desc(contracts.createdAt))
    .limit(1);
  return row?.entityId ?? null;
}

/** Legal names of entities by id (payslip display). */
async function entityNames(ids: string[]): Promise<Map<string, string>> {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  if (unique.length === 0) return new Map();
  const rows = await db
    .select({ id: businessEntities.id, name: businessEntities.legalName })
    .from(businessEntities)
    .where(inArray(businessEntities.id, unique));
  return new Map(rows.map((r) => [r.id, r.name]));
}

export const businessEntitiesService = {
  getForBusiness,
  listUsable,
  adminOverview,
  storeDocument,
  documentUrl,
  submit,
  review,
  revoke,
  updateBank,
  checkEmployerForContract,
  resolveContractEmployer,
  employerLabelsFor,
  ownEntityIdForWorker,
  entityNames,
  getEntityById: repo.getById,
};
