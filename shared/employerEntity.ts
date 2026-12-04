/**
 * Business-owned entities (SaaS / PaaS hybrid).
 *
 * A contract is employed either by SDP (`employerType = 'sdp'`: SDP's entity for
 * the contract's country, the EOR / PaaS model) or by the business itself
 * (`'business_entity'`: the business is the employer and runs payroll outside the
 * platform; SDP is the software provider and invoices its SDP billing lines only,
 * never worker cost).
 *
 * A business may have one entity per country: the business itself in its
 * registration country (identity copied from the business profile), or its
 * subsidiary / branch in another country (identity typed in on the request).
 * It may employ through itself only where SDP approved an entity (a UK business
 * with an approved UK entity may use itself or SDP UK for UK work; for NZ work
 * only SDP NZ unless it also has an approved NZ entity). It is not
 * self-service: each country is its own "Request to engage workers through your
 * business" (identity + bank details + supporting documents) and SDP approves,
 * rejects or asks for more information. Only an `approved` entity can be chosen.
 *
 * One set of rules for client and server. Table: `business_entities` (one row
 * per business per country); endpoints: server/modules/businessEntities.
 */

import { z } from "zod";

export const EMPLOYER_TYPES = ["sdp", "business_entity"] as const;
export type EmployerType = (typeof EMPLOYER_TYPES)[number];

export const EMPLOYER_TYPE_LABEL: Record<EmployerType, string> = {
  sdp: "SDP as employer (EOR)",
  business_entity: "Own entity (SaaS)",
};

/** Short badge text for lists. */
export const EMPLOYER_TYPE_BADGE: Record<EmployerType, string> = {
  sdp: "SDP EOR",
  business_entity: "Own entity",
};

export function normaliseEmployerType(v: unknown): EmployerType {
  return v === "business_entity" ? "business_entity" : "sdp";
}

/**
 * Billing modes a contract may use for its employer. With the business as the
 * employer SDP cannot act as billing agent towards the host client for another
 * company's employee, so `invoice_through_platform` is refused.
 */
export const BILLING_MODES_NOT_ALLOWED_FOR_OWN_ENTITY = ["invoice_through_platform"] as const;

export function isBillingModeAllowedFor(employerType: EmployerType, billingMode: string | null | undefined): boolean {
  if (employerType !== "business_entity" || !billingMode) return true;
  return !(BILLING_MODES_NOT_ALLOWED_FOR_OWN_ENTITY as readonly string[]).includes(billingMode);
}

// ─── The request ────────────────────────────────────────────────────────────

export const BUSINESS_ENTITY_STATUSES = ["pending", "more_info_requested", "approved", "rejected", "revoked"] as const;
export type BusinessEntityStatus = (typeof BUSINESS_ENTITY_STATUSES)[number];

export const BUSINESS_ENTITY_STATUS_LABEL: Record<BusinessEntityStatus, string> = {
  pending: "Under review",
  more_info_requested: "More information needed",
  approved: "Approved",
  rejected: "Rejected",
  revoked: "Revoked",
};

/** Wording of the request everywhere a business sees it. */
export const ENTITY_REQUEST_TITLE = "Request to engage workers through your business";

/** The business may (re)submit with no request yet, or after SDP asked for more or rejected. */
export function canSubmitEntityRequest(status: BusinessEntityStatus | null | undefined): boolean {
  return !status || status === "more_info_requested" || status === "rejected";
}

/** SDP may decide a request that is waiting on it or on the business. */
export function canReviewEntityRequest(status: BusinessEntityStatus | null | undefined): boolean {
  return status === "pending" || status === "more_info_requested";
}

const optText = (max: number) =>
  z
    .union([z.string(), z.null(), z.undefined()])
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .refine((v) => v.length <= max, { message: `Must be at most ${max} characters` })
    .transform((v) => (v === "" ? null : v));

/** Bank details: with the supporting documents, what the request collects beyond the business profile. */
export const bankDetailsSchema = z
  .object({
    bankName: optText(150),
    bankAccountNumber: optText(50),
    swiftBicCode: optText(20),
    iban: optText(50),
  })
  .refine((v) => !!v.bankName && (!!v.bankAccountNumber || !!v.iban), {
    message: "Enter the bank name and an account number or IBAN",
    path: ["bankAccountNumber"],
  });
export type BankDetailsInput = z.infer<typeof bankDetailsSchema>;

// ─── Supporting documents ───────────────────────────────────────────────────

export const ENTITY_DOCUMENT_KINDS = ["registration_certificate", "employer_registration", "bank_proof", "other"] as const;
export type EntityDocumentKind = (typeof ENTITY_DOCUMENT_KINDS)[number];

export const ENTITY_DOCUMENT_KIND_LABEL: Record<EntityDocumentKind, string> = {
  registration_certificate: "Certificate of registration / incorporation",
  employer_registration: "Employer / payroll registration",
  bank_proof: "Bank account proof",
  other: "Other",
};

export const ENTITY_DOCUMENTS_MIN = 1;
export const ENTITY_DOCUMENTS_MAX = 10;
export const ENTITY_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;
export const ENTITY_DOCUMENT_CONTENT_TYPES: readonly string[] = ["application/pdf", "image/png", "image/jpeg"];
/** For the file picker's `accept`. */
export const ENTITY_DOCUMENT_ACCEPT = ".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg";
export const ENTITY_DOCUMENT_HELP = "PDF, PNG or JPEG, up to 10 MB each";

/** A supporting document as stored on the request (`business_entities.documents`). */
export type EntityDocument = {
  /** `/objects/<id>` (or `/api/dev-uploads/…` with the local storage fallback). */
  path: string;
  name: string;
  kind: EntityDocumentKind;
  contentType: string | null;
  size: number | null;
  uploadedAt: string;
  uploadedByUserId: string | null;
};

/** What the client sends per document; the server stamps the rest. */
export const entityDocumentInputSchema = z.object({
  path: z.string().trim().min(1).max(500),
  name: z.string().trim().min(1, "Name the file").max(200),
  kind: z.enum(ENTITY_DOCUMENT_KINDS),
});

const entityDocumentsSchema = z
  .array(entityDocumentInputSchema)
  .min(ENTITY_DOCUMENTS_MIN, "Attach at least one supporting document")
  .max(ENTITY_DOCUMENTS_MAX, `Attach at most ${ENTITY_DOCUMENTS_MAX} documents`)
  .refine((docs) => new Set(docs.map((d) => d.path)).size === docs.length, { message: "The same file is attached twice" })
  .default([]);

/**
 * Identity of an entity outside the business's registration country (a
 * subsidiary or branch). For the registration country the server copies the
 * business profile instead and ignores this.
 */
export const entityIdentitySchema = z.object({
  legalName: z.string({ required_error: "Enter the entity's legal name", invalid_type_error: "Enter the entity's legal name" }).trim().min(1, "Enter the entity's legal name").max(200),
  registrationNumber: z.string({ required_error: "Enter the entity's registration number", invalid_type_error: "Enter the entity's registration number" }).trim().min(1, "Enter the entity's registration number").max(50),
  taxIdentificationNumber: optText(50),
  address: z.string({ required_error: "Enter the entity's registered address", invalid_type_error: "Enter the entity's registered address" }).trim().min(1, "Enter the entity's registered address").max(1000),
});
export type EntityIdentityInput = z.infer<typeof entityIdentitySchema>;

export const submitEntityRequestSchema = z
  .object({
    businessId: z.string().optional(),
    countryId: z.string({ required_error: "Choose the country", invalid_type_error: "Choose the country" }).trim().min(1, "Choose the country"),
    identity: z.unknown().optional(),
    documents: entityDocumentsSchema,
  })
  .and(bankDetailsSchema);

export const ENTITY_REVIEW_ACTIONS = ["approve", "reject", "request_info"] as const;
export type EntityReviewAction = (typeof ENTITY_REVIEW_ACTIONS)[number];

export const entityReviewSchema = z
  .object({
    action: z.enum(ENTITY_REVIEW_ACTIONS),
    note: z.union([z.string(), z.null(), z.undefined()]).transform((v) => (typeof v === "string" ? v.trim() : "")),
  })
  .refine((v) => v.action === "approve" || v.note.length > 0, {
    message: "Add a note for the business",
    path: ["note"],
  })
  .refine((v) => v.note.length <= 2000, { message: "Keep the note under 2000 characters", path: ["note"] });

export const entityRevokeSchema = z.object({
  note: z.string().trim().min(1, "Give a reason").max(2000),
});

/** What the request tab and the SDP review read. */
export type EntityHistoryEntry = { at: string; byUserId: string | null; byName?: string | null; action: string; note?: string | null };

// ─── Employer details (contracts, documents) ────────────────────────────────

/** Employer details in one shape, whether they come from `countries` or `business_entities`. */
export type EmployerDetails = {
  kind: EmployerType;
  /** countries.id for SDP, business_entities.id for the business. */
  id: string | null;
  countryId: string | null;
  name: string;
  registrationNumber: string | null;
  countryName: string | null;
  address: string;
  taxId: string | null;
  vatNumber: string | null;
  bankName: string | null;
  bankAccountNumber: string | null;
  swiftBicCode: string | null;
  iban: string | null;
  phone: string | null;
  email: string | null;
};

export function formatEmployerAddress(parts: {
  streetAddress?: string | null;
  city?: string | null;
  stateProvince?: string | null;
  postalCode?: string | null;
  countryName?: string | null;
}): string {
  return [parts.streetAddress, parts.city, parts.stateProvince, parts.postalCode, parts.countryName]
    .map((p) => (p ?? "").toString().trim())
    .filter(Boolean)
    .join(", ");
}
