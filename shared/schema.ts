import { sql, relations } from 'drizzle-orm';
import {
  index,
  uniqueIndex,
  integer,
  jsonb,
  pgTable,
  timestamp,
  varchar,
  text,
  boolean,
  decimal,
  pgEnum,
  time,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import type { QuoteCostLine, QuoteFeeLine, QuoteTotals } from "./quotes";
// auAwards.ts imports this file back; only read it inside lazy `.references(() => …)` callbacks.
import { fwcAwards } from "./auAwards";

// Session storage table.
// (IMPORTANT) This table is mandatory for Replit Auth, don't drop it.
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// User types enum
export const userTypeEnum = pgEnum('user_type', ['business_user', 'sdp_internal', 'worker', 'third_party_business']);

// SDP role enum for internal users
export const sdpRoleEnum = pgEnum('sdp_role', ['sdp_super_admin', 'sdp_admin', 'sdp_agent']);

// Legal entity type enum for SDP entities
export const legalEntityTypeEnum = pgEnum('legal_entity_type', ['company', 'corporation', 'partnership', 'limited_liability_company', 'sole_proprietorship', 'trust', 'other']);

// Email template scope type enum
export const emailTemplateScopeTypeEnum = pgEnum('email_template_scope_type', ['global', 'country', 'business']);

// Email template status enum  
export const emailTemplateStatusEnum = pgEnum('email_template_status', ['draft', 'published']);

// Country party type enum for shareholders, directors, and tax advisors
export const countryPartyTypeEnum = pgEnum('country_party_type', ['shareholder', 'director', 'tax_advisor']);

// Fee period enum for tax advisor fees
export const feePeriodEnum = pgEnum('fee_period', ['monthly', 'annual']);

// Cost Settings calculation type (country_cost_items)
export const costCalcTypeEnum = pgEnum('cost_calc_type', ['percent', 'percent_with_cap', 'flat']);

// User storage table.
// (IMPORTANT) This table is mandatory for Replit Auth, don't drop it.
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").unique(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  phoneNumber: varchar("phone_number"),
  jobTitle: varchar("job_title"),
  company: varchar("company"),
  address: varchar("address"),
  city: varchar("city"),
  state: varchar("state"),
  postcode: varchar("postcode"),
  country: varchar("country"),
  userType: userTypeEnum("user_type").default('business_user'),
  addedRole: userTypeEnum("added_role"), // Optional second role for dual-role users (worker<->business_user). Never set for sdp_internal.
  sdpRole: sdpRoleEnum("sdp_role"), // Required for sdp_internal users
  accessibleCountries: text("accessible_countries").array().default([]), // for SDP internal users
  accessibleBusinessIds: text("accessible_business_ids").array().default([]), // for client scoping
  isActive: boolean("is_active").default(true), // for activating/deactivating users
  
  // Authentication fields
  passwordHash: varchar("password_hash"), // Hashed password for direct signup users
  emailVerified: boolean("email_verified").default(false), // Email verification status
  emailVerificationToken: varchar("email_verification_token"), // Token for email verification
  emailVerificationExpiresAt: timestamp("email_verification_expires_at"), // Token expiry
  
  // Password reset fields
  passwordResetToken: varchar("password_reset_token"), // Token for password reset
  passwordResetExpiresAt: timestamp("password_reset_expires_at"), // Token expiry (1 hour)
  passwordResetRequestedAt: timestamp("password_reset_requested_at"), // When reset was requested

  // Goes up when the password, login email, role, scope or status changes; a JWT carrying
  // an older value is refused (server/lib/sessionState.ts).
  tokenVersion: integer("token_version").default(0).notNull(),

  // Login email change waiting for the new address to confirm it
  pendingEmail: varchar("pending_email"),
  pendingEmailTokenHash: varchar("pending_email_token_hash"), // sha256 of the emailed token
  pendingEmailExpiresAt: timestamp("pending_email_expires_at"),
  
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Business entities that use the platform
export const businesses = pgTable("businesses", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name").notNull(),
  ownerId: varchar("owner_id").references(() => users.id).notNull(),
  accessibleCountries: text("accessible_countries").array().default([]),
  isRegistered: boolean("is_registered").default(true).notNull(),
  parentBusinessId: varchar("parent_business_id"),
  contactEmail: varchar("contact_email"),
  contactName: varchar("contact_name"),
  address: text("address"), // optional postal/business address — shown on contract preview/signing pages for host clients
  // Business profile details, entered by the business on /business-profile
  // (PATCH /api/businesses/me). Completeness rules: shared/businessProfile.ts.
  // Deliberately not named `countryId`: SDP invoice code reads
  // `business.countryId` to decide GST and must not pick this up by accident.
  registrationCountryId: varchar("registration_country_id").references(() => countries.id),
  registrationNumber: varchar("registration_number", { length: 50 }),
  taxNumber: varchar("tax_number", { length: 50 }),
  // Marks the single "SDP as employer" row. Workers hired directly by SDP
  // (no customer business) point their businessId at this row so every
  // downstream join / tenant guard keeps working unchanged.
  isSdpOwned: boolean("is_sdp_owned").default(false).notNull(),
  // Business logo shown in the app instead of the SDP Global Pay logo. The
  // value is the public image URL `/api/businesses/<id>/logo?v=<hash>`; the
  // bytes live in `business_logos`. Written only by the logo endpoints
  // (server/modules/businesses).
  logoUrl: varchar("logo_url"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_businesses_owner").on(table.ownerId),
  index("idx_businesses_parent").on(table.parentBusinessId),
  uniqueIndex("uniq_businesses_sdp_owned").on(table.isSdpOwned).where(sql`is_sdp_owned = true`),
]);

// Logo image of a business, one row per business, served by
// GET /api/businesses/:id/logo. Kept out of `businesses` so list payloads stay
// small. `data` is base64 (no built-in bytea column type in drizzle 0.39 and
// db.ts switches between the Neon and node-postgres drivers).
export const businessLogos = pgTable("business_logos", {
  businessId: varchar("business_id").primaryKey().references(() => businesses.id, { onDelete: "cascade" }),
  contentType: varchar("content_type", { length: 32 }).notNull(),
  byteSize: integer("byte_size").notNull(),
  sha256: varchar("sha256", { length: 64 }).notNull(),
  data: text("data").notNull(),
  uploadedByUserId: varchar("uploaded_by_user_id").references(() => users.id),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Countries and their SDP entities
export const countries = pgTable("countries", {
  id: varchar("id").primaryKey(),
  name: varchar("name").notNull(),
  code: varchar("code", { length: 2 }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  isActive: boolean("is_active").default(true),
  
  // Company Details
  companyName: varchar("company_name").notNull(), // Renamed from sdpEntity for clarity
  companyRegistrationNumber: varchar("company_registration_number"),
  legalEntityType: legalEntityTypeEnum("legal_entity_type"),
  
  // Address Information
  streetAddress: varchar("street_address"),
  city: varchar("city"),
  stateProvince: varchar("state_province"),
  postalCode: varchar("postal_code"),
  country: varchar("country"), // For completeness in address
  
  // Tax & Compliance
  taxIdentificationNumber: varchar("tax_identification_number"), // TIN
  vatGstRegistrationNumber: varchar("vat_gst_registration_number"), // VAT/GST number
  gstRate: decimal("gst_rate", { precision: 5, scale: 2 }), // Default GST/VAT rate % for this country
  otherTaxDetails: text("other_tax_details"), // JSON string for additional tax info
  
  // Banking Information
  bankName: varchar("bank_name"),
  bankAccountNumber: varchar("bank_account_number"),
  swiftBicCode: varchar("swift_bic_code"),
  iban: varchar("iban"),
  
  // Contact Information
  phoneNumber: varchar("phone_number"),
  email: varchar("email"),
  website: varchar("website"),
  
  // Operational Details
  timezone: varchar("timezone"),
  businessHours: text("business_hours"), // JSON string for structured business hours
  invoicePrefix: varchar("invoice_prefix"),
  invoiceFormat: varchar("invoice_format"), // Format pattern for invoice numbers
  
  // Entity & Compliance Details
  entityNotes: text("entity_notes"), // Detailed notes about the entity

  // Audit fields
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// A customer business acting as the employer of record itself (SaaS mode) in a
// country where SDP approved it: the business (or its subsidiary / branch in
// that country) employs and pays the worker there; SDP provides the software
// and invoices its fee lines only. In every other country SDP's entity stays the
// employer. One row per business per country, created by the business's
// "Request to engage workers through your business" and moved through `status`
// by SDP's review; only `approved` can be chosen on contracts. The identity
// fields are a SNAPSHOT taken at submission (from the business profile for its
// registration country, typed in for any other country), so SDP reviews exactly
// what was sent and later profile edits do not change an approved entity.
// Rules: shared/employerEntity.ts; endpoints: server/modules/businessEntities.
export const businessEntityStatusEnum = pgEnum('business_entity_status', ['pending', 'more_info_requested', 'approved', 'rejected', 'revoked']);
export const businessEntities = pgTable("business_entities", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  businessId: varchar("business_id").references(() => businesses.id).notNull(),
  countryId: varchar("country_id").references(() => countries.id).notNull(),
  legalName: varchar("legal_name").notNull(),
  registrationNumber: varchar("registration_number", { length: 50 }),
  taxIdentificationNumber: varchar("tax_identification_number", { length: 50 }),
  address: text("address"),
  bankName: varchar("bank_name"),
  bankAccountNumber: varchar("bank_account_number", { length: 50 }),
  swiftBicCode: varchar("swift_bic_code", { length: 20 }),
  iban: varchar("iban", { length: 50 }),
  // Supporting documents sent with the request (`EntityDocument` in shared/employerEntity.ts).
  documents: jsonb("documents").$type<Array<{
    path: string;
    name: string;
    kind: string;
    contentType: string | null;
    size: number | null;
    uploadedAt: string;
    uploadedByUserId: string | null;
  }>>().default([]).notNull(),
  status: businessEntityStatusEnum("status").notNull().default('pending'),
  submittedAt: timestamp("submitted_at"),
  submittedByUserId: varchar("submitted_by_user_id").references(() => users.id),
  reviewedAt: timestamp("reviewed_at"),
  reviewedByUserId: varchar("reviewed_by_user_id").references(() => users.id),
  reviewNote: text("review_note"), // SDP's latest message to the business
  history: jsonb("history").$type<Array<{ at: string; byUserId: string | null; action: string; note?: string | null }>>().default([]).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("idx_business_entities_status").on(table.status),
  // One entity per business per country.
  uniqueIndex("uniq_business_entities_business_country").on(table.businessId, table.countryId),
]);

// Country parties (shareholders, directors, tax advisors)
export const countryParties = pgTable("country_parties", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  countryId: varchar("country_id").references(() => countries.id).notNull(),
  type: countryPartyTypeEnum("type").notNull(),
  name: varchar("name").notNull(),
  email: varchar("email"),
  phone: varchar("phone"),
  titleOrRole: varchar("title_or_role"),
  address: text("address"),
  
  // Shareholder-specific fields
  ownershipPercent: decimal("ownership_percent"),
  isCorporate: boolean("is_corporate").default(false),
  
  // Tax advisor-specific fields
  firmName: varchar("firm_name"),
  
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Country party contacts (for detailed contact information)
export const countryPartyContacts = pgTable("country_party_contacts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  partyId: varchar("party_id").references(() => countryParties.id).notNull(),
  name: varchar("name").notNull(),
  email: varchar("email"),
  phone: varchar("phone"),
  title: varchar("title"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Country advisor fees (for tax advisor fee information)
export const countryAdvisorFees = pgTable("country_advisor_fees", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  partyId: varchar("party_id").references(() => countryParties.id).notNull(),
  amount: decimal("amount").notNull(),
  period: feePeriodEnum("period").notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Country documents (incorporation docs, insurance, etc.)
export const countryDocuments = pgTable("country_documents", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  countryId: varchar("country_id").references(() => countries.id).notNull(),
  name: varchar("name").notNull(),
  category: varchar("category").notNull(), // e.g., 'incorporation', 'insurance', 'tax'
  objectKey: varchar("object_key").notNull(), // Object storage key
  size: decimal("size"), // File size in bytes
  contentType: varchar("content_type"),
  uploadedByUserId: varchar("uploaded_by_user_id").references(() => users.id).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Role titles and descriptions
export const roleTitles = pgTable("role_titles", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: varchar("title").notNull(),
  description: text("description"),
  businessId: varchar("business_id").references(() => businesses.id), // null means global/admin role
  applicableCountries: text("applicable_countries").array().default([]), // empty means all countries
  createdAt: timestamp("created_at").defaultNow(),
});

// Third-party businesses that provide workers
export const thirdPartyBusinesses = pgTable("third_party_businesses", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name").notNull(),
  contactPerson: varchar("contact_person").notNull(),
  email: varchar("email").notNull(),
  phone: varchar("phone").notNull(),
  countryId: varchar("country_id").references(() => countries.id).notNull(),
  userId: varchar("user_id").references(() => users.id), // The login account for this third-party business
  employingBusinessId: varchar("employing_business_id").references(() => businesses.id).notNull(), // Which business they're providing workers to
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// SDP user invitations
export const sdpUserInvites = pgTable("sdp_user_invites", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").notNull(),
  firstName: varchar("first_name").notNull(),
  lastName: varchar("last_name").notNull(),
  phoneNumber: varchar("phone_number").notNull(),
  sdpRole: sdpRoleEnum("sdp_role").notNull(),
  accessibleCountries: text("accessible_countries").array().default([]),
  accessibleBusinessIds: text("accessible_business_ids").array().default([]),
  invitedByUserId: varchar("invited_by_user_id").references(() => users.id).notNull(),
  token: varchar("token").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  acceptedAt: timestamp("accepted_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Business user invitations (for business users to invite others to access their business)
export const businessUserInvites = pgTable("business_user_invites", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").notNull(),
  businessId: varchar("business_id").references(() => businesses.id).notNull(),
  invitedByUserId: varchar("invited_by_user_id").references(() => users.id).notNull(),
  token: varchar("token").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  acceptedAt: timestamp("accepted_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Business invitations - When contractors invite businesses to join the platform
export const businessInvitations = pgTable("business_invitations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  contractorId: varchar("contractor_id").references(() => workers.id).notNull(),
  businessEmail: varchar("business_email").notNull(),
  businessName: varchar("business_name").notNull(),
  contractorMessage: text("contractor_message"), // Optional message from contractor
  token: varchar("token").notNull().unique(),
  status: varchar("status").notNull().default('sent'), // 'sent', 'registered', 'expired'
  registeredBusinessId: varchar("registered_business_id").references(() => businesses.id), // Set when business registers
  expiresAt: timestamp("expires_at").notNull(),
  registeredAt: timestamp("registered_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Worker-Business Associations - Many-to-many relationship between workers and businesses
export const workerBusinessAssociations = pgTable("worker_business_associations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  workerId: varchar("worker_id").references(() => workers.id).notNull(),
  businessId: varchar("business_id").references(() => businesses.id).notNull(),
  status: varchar("status").notNull().default('active'), // 'active', 'removed', 'pending'
  addedBy: varchar("added_by").references(() => users.id), // Who added this association (business user or system)
  addedViaInvitation: boolean("added_via_invitation").default(false), // True if added through contractor invitation
  businessInvitationId: varchar("business_invitation_id").references(() => businessInvitations.id), // Link to original invitation
  // The contract that surfaced this worker to the business. Used both for audit
  // and to power the "block unlink while any active contract references this
  // link" check. Nullable so pre-existing rows (added via invitation flow)
  // don't fail the migration.
  sourceContractId: varchar("source_contract_id").references(() => contracts.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  uniqueIndex("uniq_worker_business_active").on(table.workerId, table.businessId).where(sql`status = 'active'`),
]);

// Worker approval tokens - For single-click worker approval via email
export const workerApprovals = pgTable("worker_approvals", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  workerId: varchar("worker_id").references(() => workers.id).notNull(),
  businessId: varchar("business_id").references(() => businesses.id).notNull(),
  businessInvitationId: varchar("business_invitation_id").references(() => businessInvitations.id).notNull(),
  token: varchar("token").notNull().unique(),
  status: varchar("status").notNull().default('pending'), // 'pending', 'approved', 'rejected', 'expired'
  approvedAt: timestamp("approved_at"),
  rejectedAt: timestamp("rejected_at"),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Workers (employees, contractors, and third-party workers)
export const workerTypeEnum = pgEnum('worker_type', ['employee', 'contractor', 'third_party_worker']);
export const businessStructureEnum = pgEnum('business_structure', ['sole_trader', 'company', 'partnership', 'trust']);

export const workers = pgTable("workers", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  businessId: varchar("business_id").references(() => businesses.id), // The business using the worker (nullable for independent contractors)
  thirdPartyBusinessId: varchar("third_party_business_id").references(() => thirdPartyBusinesses.id), // If this is a third-party worker
  userId: varchar("user_id").references(() => users.id), // null for third-party workers (they don't get direct login)
  
  // Personal Details
  firstName: varchar("first_name").notNull(),
  lastName: varchar("last_name").notNull(),
  email: varchar("email").notNull(),
  phoneNumber: varchar("phone_number"),
  dateOfBirth: timestamp("date_of_birth"),
  
  // Address Details
  streetAddress: varchar("street_address"),
  suburb: varchar("suburb"),
  state: varchar("state"),
  postcode: varchar("postcode"),
  countryId: varchar("country_id").references(() => countries.id), // Nullable for initial signup
  
  // Employment Details
  workerType: workerTypeEnum("worker_type").notNull(),
  
  // Business Structure (for contractors)
  businessStructure: businessStructureEnum("business_structure"), // null for employees
  businessName: varchar("business_name"), // for companies
  businessAddress: text("business_address"), // for companies if different from personal
  businessPhone: varchar("business_phone"),
  businessEmail: varchar("business_email"),
  
  // Tax Information
  taxFileNumber: varchar("tax_file_number"), // Australia TFN
  abn: varchar("abn"), // Australian Business Number
  acn: varchar("acn"), // Australian Company Number
  // New Zealand
  irdNumber: varchar("ird_number"), // IRD Number
  // USA
  ssn: varchar("ssn"), // Social Security Number
  ein: varchar("ein"), // Employer Identification Number
  // UK
  niNumber: varchar("ni_number"), // National Insurance Number
  utrNumber: varchar("utr_number"), // Unique Taxpayer Reference
  // Canada
  sin: varchar("sin"), // Social Insurance Number
  businessNumber: varchar("business_number"), // Canada Business Number
  
  // GST/VAT Registration
  gstRegistered: boolean("gst_registered").default(false),
  gstNumber: varchar("gst_number"),
  
  // Bank Details
  accountName: varchar("account_name"),
  bankName: varchar("bank_name"),
  bsb: varchar("bsb"), // Bank State Branch (Australia)
  accountNumber: varchar("account_number"),
  iban: varchar("iban"), // International Bank Account Number
  swiftCode: varchar("swift_code"),
  
  // Emergency Contact
  emergencyContactName: varchar("emergency_contact_name"),
  emergencyContactRelationship: varchar("emergency_contact_relationship"),
  emergencyContactPhone: varchar("emergency_contact_phone"),
  emergencyContactEmail: varchar("emergency_contact_email"),
  
  // Pension/Superannuation Details
  // Australia
  superFundName: varchar("super_fund_name"),
  superFundAbn: varchar("super_fund_abn"),
  superMemberNumber: varchar("super_member_number"),
  superFundAddress: text("super_fund_address"),
  // New Zealand - KiwiSaver
  kiwiSaverProvider: varchar("kiwi_saver_provider"),
  kiwiSaverNumber: varchar("kiwi_saver_number"),
  // USA - 401k
  plan401kProvider: varchar("plan_401k_provider"),
  plan401kNumber: varchar("plan_401k_number"),
  // UK - Pension
  pensionProvider: varchar("pension_provider"),
  pensionNumber: varchar("pension_number"),
  // Canada - CPP/QPP
  cppNumber: varchar("cpp_number"),
  qppNumber: varchar("qpp_number"),
  
  // Invitation / Onboarding Token (set when business or SDP admin adds worker, cleared after worker signs up)
  invitationToken: varchar("invitation_token"), // hashed token stored here
  invitationTokenExpiresAt: timestamp("invitation_token_expires_at"),

  // Onboarding Status
  invitationSent: boolean("invitation_sent").default(false),
  personalDetailsCompleted: boolean("personal_details_completed").default(false),
  businessDetailsCompleted: boolean("business_details_completed").default(false),
  bankDetailsCompleted: boolean("bank_details_completed").default(false),
  onboardingCompleted: boolean("onboarding_completed").default(false),
  
  // Audit fields
  createdByUserId: varchar("created_by_user_id").references(() => users.id), // Who created this worker
  createdOnBehalfOfBusinessId: varchar("created_on_behalf_of_business_id").references(() => businesses.id), // If created on behalf of a business
  
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_workers_business").on(table.businessId),
  index("idx_workers_user").on(table.userId),
  index("idx_workers_email").on(table.email),
]);

// Employment and contract types
export const employmentTypeEnum = pgEnum('employment_type', ['contractor', 'permanent', 'fixed_term', 'casual', 'third_party_worker', 'zero_hours', 'at_will', 'gig_worker', 'on_call', 'seasonal', 'part_time']);
// 'pending_sdp_review' is no longer written (see normaliseContractStatus); kept for old rows.
export const contractStatusEnum = pgEnum('contract_status', ['draft', 'pending_sdp_review', 'ready_to_issue', 'pending', 'active', 'completed', 'terminated']);
export const rateTypeEnum = pgEnum('rate_type', ['annual', 'hourly', 'daily']);
// Host client confirmation of a Customer Work contract (recorded by the business or SDP).
export const hostClientConfirmationStatusEnum = pgEnum('host_client_confirmation_status', ['pending', 'confirmed', 'declined']);
// How the worker accepts a contract: 'electronic' = generated from a template and signed on the
// platform; 'acknowledgment' = signed outside the platform, the worker acknowledges an emailed
// summary of the key terms (no template, no generated document; see shared/contractSummary.ts).
export const contractSigningModeEnum = pgEnum('contract_signing_mode', ['electronic', 'acknowledgment']);

// Timesheet and leave types
export const timesheetFrequencyEnum = pgEnum('timesheet_frequency', ['weekly', 'fortnightly', 'semi_monthly', 'monthly']);
export const timesheetStatusEnum = pgEnum('timesheet_status', ['draft', 'submitted', 'approved', 'rejected']);
export const leaveTypeEnum = pgEnum('leave_type', ['annual', 'sick', 'personal', 'parental', 'compassionate', 'unpaid']);
export const leaveStatusEnum = pgEnum('leave_status', ['pending', 'approved', 'rejected', 'cancelled']);
export const invoicingFrequencyEnum = pgEnum('invoicing_frequency', ['weekly', 'fortnightly', 'monthly', 'quarterly']);
export const billingModeEnum = pgEnum('billing_mode', ['direct', 'invoice_through_platform', 'invoice_separately', 'auto_invoice']);

export const contracts = pgTable("contracts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  // Legacy, unused: left in the database by a removed "client quotes" feature that this repo never
  // contained (every value is NULL). Declared here so `db:push` does not try to drop it; the current
  // quotes feature lives in the `quotes` table (shared/quotes.ts).
  sourceQuoteId: varchar("source_quote_id"),
  contractName: varchar("contract_name"), // human-friendly name shown in dropdowns/lists (nullable)
  businessId: varchar("business_id").references(() => businesses.id).notNull(),
  workerId: varchar("worker_id").references(() => workers.id).notNull(),
  countryId: varchar("country_id").references(() => countries.id).notNull(),
  roleTitleId: varchar("role_title_id").references(() => roleTitles.id),
  customRoleTitle: varchar("custom_role_title"), // if not using predefined role
  templateId: varchar("template_id").references(() => contractTemplates.id), // contract template used to generate this contract
  // 'acknowledgment' ⇒ templateId and contractDocument are null (enforced by POST / PUT /api/contracts);
  // the acknowledgment reuses the signing columns below (signedAt, signatureText = typed name).
  signingMode: contractSigningModeEnum("signing_mode").notNull().default('electronic'),
  contractorCompliance: boolean("contractor_compliance").default(false), // For contractor engagements: opted into SDP compliance review/protection
  employmentType: employmentTypeEnum("employment_type").notNull(),
  rateType: rateTypeEnum("rate_type").notNull(),
  rate: decimal("rate", { precision: 12, scale: 2 }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  startDate: timestamp("start_date").notNull(),
  endDate: timestamp("end_date"), // null for permanent contracts
  status: contractStatusEnum("status").default('draft'),
  jobDescription: text("job_description"),
  contractDocument: text("contract_document"), // generated contract content
  requiresTimesheet: boolean("requires_timesheet").default(false),
  timesheetFrequency: timesheetFrequencyEnum("timesheet_frequency"),
  // How often the worker is paid: approved timesheets are combined into one draft invoice per pay
  // period (shared/payPeriods.ts). Null (older contracts) = one set of invoices per timesheet.
  payFrequency: timesheetFrequencyEnum("pay_frequency"),
  firstTimesheetStartDate: timestamp("first_timesheet_start_date"), // First period start date calculated from contract wizard
  
  // Who is responsible for approving timesheets on this contract: 'sdp' | 'business' | 'host_client'. Null = legacy (any may approve).
  timesheetApproverRole: varchar("timesheet_approver_role"),

  // Timesheet Period Configuration
  timesheetCalculationMethod: varchar("timesheet_calculation_method"), // For weekly: 'monday_sunday', 'tuesday_monday', etc. For fortnightly: 'week_1' or 'week_2'. For monthly: day number (1-28). For semi-monthly: '1st_15th'
  paymentScheduleType: varchar("payment_schedule_type"), // 'days_after' or 'specific_day'
  paymentDay: varchar("payment_day"), // 'Monday', 'Tuesday', etc.
  paymentDaysAfterPeriod: integer("payment_days_after_period"), // e.g., 3 for 3 days after period ends
  paymentHolidayRule: boolean("payment_holiday_rule").default(true), // If true, pay on previous working day when payment day is holiday
  
  // Termination Notice Period
  noticePeriodDays: integer("notice_period_days"), // Number of days notice required for termination
  
  // Pay rate structure
  rateStructure: varchar("rate_structure"), // 'single' | 'multiple' — single rate or multiple project/penalty rates
  // Global statutory rate basis: 'exclusive' (rate excludes super/pension) | 'inclusive' (rate includes statutory retirement contribution)
  rateStatutoryBasis: varchar("rate_statutory_basis", { length: 16 }).default('exclusive').notNull(),
  // Australia casual contracts: true when the entered rate already includes casual loading (e.g. 25%)
  casualLoadingIncluded: boolean("casual_loading_included").default(false).notNull(),
  totalPackageValue: decimal("total_package_value", { precision: 12, scale: 2 }), // For salary contracts: total CTC entered by business

  // Australian Modern Award / EBA linkage (Phase 2)
  auAwardCode: varchar("au_award_code", { length: 32 }).references((): AnyPgColumn => fwcAwards.code),
  auAwardFy: varchar("au_award_fy", { length: 16 }),
  // Row id in fwc_classifications. An award re-sync re-creates those rows with new ids, so this
  // can go stale: always resolve through `findAwardClassification` (shared/auRateCalculation.ts).
  auClassificationId: varchar("au_classification_id"),
  auClassificationFixedId: integer("au_classification_fixed_id"), // FWC's own id, survives a re-sync; null for EBAs
  auClassificationName: varchar("au_classification_name", { length: 300 }),
  auWorkState: varchar("au_work_state", { length: 16 }), // NSW | VIC | QLD | WA | SA | TAS | ACT | NT
  auRateMode: varchar("au_rate_mode", { length: 24 }), // 'standard_award' | 'negotiated_flat_rate'
  auAwardMinHourlyRate: decimal("au_award_min_hourly_rate", { precision: 12, scale: 4 }),
  auCoveredEntitlements: jsonb("au_covered_entitlements").$type<string[]>(),

  // Customer/Client Work Fields
  isForClient: boolean("is_for_client").default(false), // true if work is for external client
  clientName: varchar("client_name"),
  clientAddress: text("client_address"),
  clientCity: varchar("client_city"),
  clientCountry: varchar("client_country"),
  clientContactEmail: varchar("client_contact_email"),
  clientContactPhone: varchar("client_contact_phone"),
  
  // 3rd Party Vendor Reference (for third_party_worker employment type)
  thirdPartyBusinessId: varchar("third_party_business_id").references(() => thirdPartyBusinesses.id), // Vendor company providing the worker (UC4)

  // SDP Entity Override (which SDP country entity handles this contract, defaults to countryId)
  sdpEntityId: varchar("sdp_entity_id").references(() => countries.id),

  // Who employs the worker: 'sdp' (SDP's entity for the country, PaaS / EOR)
  // or 'business_entity' (the business's own entity, SaaS; `businessEntityId`
  // set). Checked by checkEmployerForContract (server/modules/businessEntities).
  employerType: varchar("employer_type", { length: 20 }).default('sdp').notNull(),
  businessEntityId: varchar("business_entity_id").references(() => businessEntities.id),

  // Customer Invoicing Fields (for third-party billing)
  billingMode: billingModeEnum("billing_mode"), // Explicit billing path: direct | invoice_through_platform | invoice_separately | auto_invoice
  invoiceCustomer: boolean("invoice_customer").default(false), // Legacy: true if SDP invoices the customer (derived from billingMode)
  customerBusinessId: varchar("customer_business_id").references(() => businesses.id), // The customer business entity to invoice (required when invoiceCustomer=true)
  customerBillingRate: decimal("customer_billing_rate", { precision: 12, scale: 2 }), // rate charged to customer
  customerBillingRateType: varchar("customer_billing_rate_type"), // 'hourly', 'daily', 'salary', 'per_occurrence'
  customerCurrency: varchar("customer_currency", { length: 3 }),
  invoicingFrequency: invoicingFrequencyEnum("invoicing_frequency"),
  paymentTerms: varchar("payment_terms"), // e.g., "30" for Net 30

  // Client billing type (rate-based vs fixed price)
  clientBillingType: varchar("client_billing_type"), // 'rate_based' | 'fixed_price'
  fixedBillingAmount: decimal("fixed_billing_amount", { precision: 12, scale: 2 }), // for fixed_price billing
  fixedBillingFrequency: varchar("fixed_billing_frequency"), // 'weekly' | 'fortnightly' | 'monthly' | 'per_project'
  
  // Email-based signing audit trail
  emailSentAt: timestamp("email_sent_at"),
  emailViewedAt: timestamp("email_viewed_at"),
  signedAt: timestamp("signed_at"),
  signingIpAddress: varchar("signing_ip_address"),
  signingLocation: text("signing_location"), // JSON string with location data
  signingUserAgent: text("signing_user_agent"),
  signingToken: varchar("signing_token"), // `sha256:<hash>` of the signing link's token (server/lib/signingToken.ts)
  signingTokenExpiresAt: timestamp("signing_token_expires_at"), // Null on links sent before expiry existed
  signatureText: varchar("signature_text"), // The typed signature
  // An acknowledgment recorded by SDP or the business instead of the worker
  // (modules/contractLifecycle). Null `signedVia` = the worker used the emailed link.
  signedVia: varchar("signed_via", { length: 20 }), // 'on_behalf' | null
  signedOnBehalfByUserId: varchar("signed_on_behalf_by_user_id").references(() => users.id),
  signedOnBehalfByName: varchar("signed_on_behalf_by_name"), // Name at the time, for display
  signedOnBehalfDate: timestamp("signed_on_behalf_date"), // Day it was acknowledged outside the platform
  signedOnBehalfNote: text("signed_on_behalf_note"), // Internal: never sent to workers or host clients
  
  // Audit fields
  createdByUserId: varchar("created_by_user_id").references(() => users.id), // Who created this contract
  createdOnBehalfOfBusinessId: varchar("created_on_behalf_of_business_id").references(() => businesses.id), // If created on behalf of a business

  // Contract lifecycle (shared/contractLifecycle.ts). A renewal is a new row
  // cloned from the source contract; the link is kept here.
  renewedFromContractId: varchar("renewed_from_contract_id").references((): AnyPgColumn => contracts.id),

  // Host client confirmation of a Customer Work contract: recorded by the
  // employing business or SDP, never by the host client. Null status = never recorded.
  hostClientConfirmationStatus: hostClientConfirmationStatusEnum("host_client_confirmation_status"),
  hostClientConfirmedAt: timestamp("host_client_confirmed_at"),
  hostClientReference: varchar("host_client_reference"), // PO / SOW / reference number
  hostClientConfirmationNote: text("host_client_confirmation_note"),
  hostClientConfirmationDocumentPath: text("host_client_confirmation_document_path"), // /objects/... (object storage)
  hostClientConfirmationUpdatedAt: timestamp("host_client_confirmation_updated_at"),
  hostClientConfirmationUpdatedByUserId: varchar("host_client_confirmation_updated_by_user_id").references(() => users.id),

  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_contracts_business").on(table.businessId),
  index("idx_contracts_worker").on(table.workerId),
  index("idx_contracts_country").on(table.countryId),
  index("idx_contracts_status").on(table.status),
  index("idx_contracts_created_at").on(table.createdAt),
  index("idx_contracts_renewed_from").on(table.renewedFromContractId),
]);

// Remuneration types for multiple compensation lines
export const remunerationTypeEnum = pgEnum('remuneration_type', ['base_salary', 'bonus', 'commission', 'allowance', 'overtime', 'other']);
export const remunerationFrequencyEnum = pgEnum('remuneration_frequency', ['annual', 'monthly', 'per_occurrence', 'hourly', 'daily']);

// Pay Item type — used by reusable Pay Items
export const payItemTypeEnum = pgEnum('pay_item_type', [
  'earnings',
  'discretionary_earnings',
  'addition_before_tax',
  'deduction_before_tax',
  'addition_after_tax',
  'deduction_after_tax',
  'retirement_benefits',
]);

// Reusable Pay Items: business-scoped (businessId set) or global (businessId null, created by SDP)
export const payItems = pgTable("pay_items", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  businessId: varchar("business_id").references(() => businesses.id, { onDelete: 'cascade' }), // null = global (SDP-created)
  countryId: varchar("country_id").references(() => countries.id), // null = applies to all countries
  name: varchar("name").notNull(),
  type: payItemTypeEnum("type").notNull(),
  defaultAmount: decimal("default_amount", { precision: 12, scale: 2 }),
  defaultFrequency: remunerationFrequencyEnum("default_frequency"),
  defaultPaymentTrigger: varchar("default_payment_trigger"), // 'scheduled' | 'timesheet_period' | 'event_triggered'
  isActive: boolean("is_active").default(true).notNull(),
  createdBy: varchar("created_by"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_pay_items_business").on(table.businessId),
  index("idx_pay_items_country").on(table.countryId),
]);

// Remuneration Lines - Multiple compensation entries per contract
export const remunerationLines = pgTable("remuneration_lines", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  contractId: varchar("contract_id").references(() => contracts.id, { onDelete: 'cascade' }).notNull(),
  payItemId: varchar("pay_item_id").references(() => payItems.id), // links to the reusable Pay Item; nullable for legacy rows
  type: remunerationTypeEnum("type"), // legacy column; new rows derive from payItem; nullable for backward compat
  description: varchar("description"), // legacy column; new rows use the Pay Item's name
  amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
  frequency: remunerationFrequencyEnum("frequency"), // override of pay item's defaultFrequency; null = inherit
  paymentTrigger: varchar("payment_trigger"), // override of pay item's defaultPaymentTrigger; null = inherit
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Contract Rate Lines - multiple project rates per contract
export const contractRateLines = pgTable("contract_rate_lines", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  contractId: varchar("contract_id").references(() => contracts.id, { onDelete: 'cascade' }).notNull(),
  projectName: varchar("project_name").notNull(),
  projectCode: varchar("project_code"),
  rateType: rateTypeEnum("rate_type").notNull(),
  rate: decimal("rate", { precision: 12, scale: 2 }).notNull(),
  clientRate: decimal("client_rate", { precision: 12, scale: 2 }),
  currency: varchar("currency", { length: 3 }).notNull(),
  startDate: timestamp("start_date"),
  endDate: timestamp("end_date"),
  isDefault: boolean("is_default").default(false),
  notes: text("notes"),
  sortOrder: integer("sort_order").default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Purchase Orders / SOW tracking
export const purchaseOrderStatusEnum = pgEnum('purchase_order_status', ['open', 'closed', 'exhausted', 'cancelled']);

export const purchaseOrders = pgTable("purchase_orders", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  contractId: varchar("contract_id").references(() => contracts.id, { onDelete: 'cascade' }).notNull(),
  rateLinkId: varchar("rate_link_id").references(() => contractRateLines.id), // link to a specific project rate line (optional)
  poNumber: varchar("po_number").notNull(),
  sowNumber: varchar("sow_number"),
  projectName: varchar("project_name").notNull(),
  authorisedValue: decimal("authorised_value", { precision: 14, scale: 2 }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  invoicedToDate: decimal("invoiced_to_date", { precision: 14, scale: 2 }).default('0'),
  startDate: timestamp("start_date"),
  endDate: timestamp("end_date"),
  status: purchaseOrderStatusEnum("status").default('open'),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type SelectContractRateLine = typeof contractRateLines.$inferSelect;
export type InsertContractRateLine = typeof contractRateLines.$inferInsert;

// Contract Billing Lines — SDP-only fee breakdown that makes up the SDP→Business invoice
// Business users have ZERO visibility into these lines
export const contractBillingLines = pgTable("contract_billing_lines", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  contractId: varchar("contract_id").references(() => contracts.id, { onDelete: 'cascade' }).notNull(),
  description: varchar("description").notNull(), // e.g. "Management Fee", "Employer Super Contribution"
  lineType: varchar("line_type").notNull(), // 'percentage_of_pay' | 'fixed_amount' | 'fixed_percentage'
  rate: decimal("rate", { precision: 8, scale: 4 }), // for percentage types: e.g. 0.15 = 15%
  amount: decimal("amount", { precision: 12, scale: 2 }), // computed or override amount
  currency: varchar("currency", { length: 3 }),
  frequency: varchar("frequency"), // 'per_timesheet_period' | 'monthly' | 'annual'
  paidBy: varchar("paid_by").default('business'), // 'business' | 'host_client' — who this line is billed to
  isActive: boolean("is_active").default(true),
  sortOrder: integer("sort_order").default(0),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_contract_billing_lines_contract").on(table.contractId),
]);

export type SelectContractBillingLine = typeof contractBillingLines.$inferSelect;
export type InsertContractBillingLine = typeof contractBillingLines.$inferInsert;

export const insertContractBillingLineSchema = createInsertSchema(contractBillingLines).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// Contract Tier Discounts — time-based discount steps applied to the
// HOST-CLIENT invoice only (e.g. after 3 months → 10% off client billing).
// Worker pay and SDP fee lines are never discounted.
export const contractTierDiscounts = pgTable("contract_tier_discounts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  contractId: varchar("contract_id").references(() => contracts.id, { onDelete: 'cascade' }).notNull(),
  monthsAfterStart: integer("months_after_start").notNull(),
  discountPercent: decimal("discount_percent", { precision: 5, scale: 2 }).notNull(),
  sortOrder: integer("sort_order").default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_contract_tier_discounts_contract").on(table.contractId),
]);

export type SelectContractTierDiscount = typeof contractTierDiscounts.$inferSelect;
export type InsertContractTierDiscount = typeof contractTierDiscounts.$inferInsert;

export type SelectPurchaseOrder = typeof purchaseOrders.$inferSelect;
export type InsertPurchaseOrder = typeof purchaseOrders.$inferInsert;

// Coerce the start/end date fields from the HTML `<input type="date">` shape
// ("YYYY-MM-DD" string) into Date objects. Empty string / null → null so the
// optional columns can be cleared. Without this drizzle's timestamp adapter
// crashes with `value.toISOString is not a function`.
const dateInput = z
  .union([z.string(), z.date(), z.null()])
  .optional()
  .transform((v) => {
    if (v === undefined) return undefined;
    if (v === null || v === '') return null;
    if (v instanceof Date) return v;
    const d = new Date(v);
    return isNaN(d.getTime()) ? null : d;
  });

export const insertPurchaseOrderSchema = createInsertSchema(purchaseOrders).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  startDate: dateInput,
  endDate: dateInput,
});

export type InsertPurchaseOrderType = z.infer<typeof insertPurchaseOrderSchema>;

// Contract templates for different employment types and countries
export const contractTemplates = pgTable("contract_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name").notNull(),
  employmentType: employmentTypeEnum("employment_type").notNull(),
  countryId: varchar("country_id").references(() => countries.id), // null for global templates
  template: text("template").notNull(), // template content with placeholders
  templateFileUrl: text("template_file_url"), // Object storage path for uploaded template
  variables: text("variables"), // JSON array of template variables like ["workerName", "businessName"]
  uploadedBy: varchar("uploaded_by").references(() => users.id), // Admin user who uploaded
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Contract signature statuses
export const contractSignatureStatusEnum = pgEnum('contract_signature_status', [
  'draft', 'sent_for_signature', 'partially_signed', 'fully_signed', 'expired', 'declined'
]);

// Contract instances - individual contracts sent for signing
export const contractInstances = pgTable("contract_instances", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  templateId: varchar("template_id").references(() => contractTemplates.id).notNull(),
  businessId: varchar("business_id").references(() => businesses.id).notNull(),
  workerId: varchar("worker_id").references(() => workers.id).notNull(),
  countryId: varchar("country_id").references(() => countries.id).notNull(),
  contractTitle: varchar("contract_title").notNull(),
  
  // Pre-filled contract details
  workerName: varchar("worker_name").notNull(),
  businessName: varchar("business_name").notNull(),
  startDate: timestamp("start_date"),
  endDate: timestamp("end_date"),
  salaryAmount: decimal("salary_amount", { precision: 12, scale: 2 }),
  currency: varchar("currency", { length: 3 }),
  rateType: rateTypeEnum("rate_type"),
  
  // Generated contract content
  contractContent: text("contract_content").notNull(), // Final contract with filled variables
  contractFileUrl: text("contract_file_url"), // Generated PDF contract for signing
  
  // Signature tracking
  signatureStatus: contractSignatureStatusEnum("signature_status").default('draft'),
  workerSignedAt: timestamp("worker_signed_at"),
  businessSignedAt: timestamp("business_signed_at"),
  workerSignatureUrl: text("worker_signature_url"), // Digital signature image
  businessSignatureUrl: text("business_signature_url"),
  
  // Workflow tracking
  sentAt: timestamp("sent_at"),
  expiresAt: timestamp("expires_at"),
  declinedAt: timestamp("declined_at"),
  declineReason: text("decline_reason"),
  
  // SDP workflow
  sdpNotified: boolean("sdp_notified").default(false),
  sdpNotifiedAt: timestamp("sdp_notified_at"),
  assignedSdpUserId: varchar("assigned_sdp_user_id").references(() => users.id),
  
  // Audit trail
  createdBy: varchar("created_by").references(() => users.id).notNull(), // Business user who created
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_contract_instances_business").on(table.businessId),
  index("idx_contract_instances_worker").on(table.workerId),
  index("idx_contract_instances_country").on(table.countryId),
  index("idx_contract_instances_created_at").on(table.createdAt),
]);

// Append-only audit log of contract field edits. One row per changed field per
// PUT /api/contracts/:id call. Used to render a "Change History" timeline on
// the contract details modal — particularly useful after renegotiation when
// SDP edits worker rate / client billing rate / etc.
export const contractChangeLog = pgTable("contract_change_log", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  contractId: varchar("contract_id").references(() => contracts.id, { onDelete: 'cascade' }).notNull(),
  fieldName: varchar("field_name").notNull(),
  oldValue: text("old_value"),
  newValue: text("new_value"),
  changedBy: varchar("changed_by").references(() => users.id),
  changedAt: timestamp("changed_at").defaultNow().notNull(),
}, (table) => [
  index("idx_contract_change_log_contract").on(table.contractId, table.changedAt),
]);

export type ContractChangeLog = typeof contractChangeLog.$inferSelect;
export type InsertContractChangeLog = typeof contractChangeLog.$inferInsert;

// ---------------------------------------------------------------------------
// SDP Billing Terms — the legal text a business accepts when a contract uses a
// billing mode where SDP acts as the billing entity (shared/billingTerms.ts
// holds the trigger rule). One row per version: at most one `draft` and one
// `published` at a time; publishing supersedes the previous published row.
// ---------------------------------------------------------------------------
export const billingTermsStatusEnum = pgEnum('billing_terms_status', ['draft', 'published', 'superseded']);
export const billingTermsAcceptanceMethodEnum = pgEnum('billing_terms_acceptance_method', ['in_app', 'sdp_offline']);

export const billingTermsVersions = pgTable("billing_terms_versions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  versionNumber: integer("version_number").notNull(),
  title: varchar("title").notNull().default('SDP Billing Terms & Conditions'),
  bodyTemplate: text("body_template").notNull(), // raw text with {{placeholders}}
  bodyHash: varchar("body_hash", { length: 64 }), // sha256 of bodyTemplate, set at publish
  changelog: text("changelog"),
  status: billingTermsStatusEnum("status").notNull().default('draft'),
  publishedAt: timestamp("published_at"),
  publishedByUserId: varchar("published_by_user_id").references(() => users.id),
  createdByUserId: varchar("created_by_user_id").references(() => users.id).notNull(),
  updatedByUserId: varchar("updated_by_user_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  uniqueIndex("uniq_billing_terms_published").on(table.status).where(sql`status = 'published'`),
  uniqueIndex("uniq_billing_terms_draft").on(table.status).where(sql`status = 'draft'`),
  uniqueIndex("uniq_billing_terms_version_number").on(table.versionNumber),
]);

// One row per acceptance. Several per contract are possible (an edit that moves
// the contract into a triggering mode asks again); the latest is the current one.
// The rendered text and its hash are frozen here so the record stands even if a
// version row were edited later.
export const contractBillingTermsAcceptances = pgTable("contract_billing_terms_acceptances", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  contractId: varchar("contract_id").references(() => contracts.id, { onDelete: 'cascade' }).notNull(),
  businessId: varchar("business_id").references(() => businesses.id).notNull(),
  termsVersionId: varchar("terms_version_id").references(() => billingTermsVersions.id).notNull(),
  termsVersionNumber: integer("terms_version_number").notNull(),
  termsText: text("terms_text").notNull(), // rendered text as shown to the accepter
  termsHash: varchar("terms_hash", { length: 64 }).notNull(), // sha256 of termsText
  billingMode: billingModeEnum("billing_mode").notNull(),
  method: billingTermsAcceptanceMethodEnum("method").notNull(),
  acceptedByUserId: varchar("accepted_by_user_id").references(() => users.id), // in_app: the business user; sdp_offline: null
  recordedByUserId: varchar("recorded_by_user_id").references(() => users.id).notNull(), // who made the request
  acceptedAt: timestamp("accepted_at").notNull(), // in_app: now; sdp_offline: the signer's date
  ipAddress: varchar("ip_address"),
  userAgent: text("user_agent"),
  signerName: varchar("signer_name"), // sdp_offline
  signerEmail: varchar("signer_email"), // sdp_offline, optional
  signedDocumentPath: text("signed_document_path"), // sdp_offline, '/objects/…', optional
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_cbta_contract").on(table.contractId, table.createdAt),
  index("idx_cbta_business").on(table.businessId),
  index("idx_cbta_version").on(table.termsVersionId),
]);

export type BillingTermsVersion = typeof billingTermsVersions.$inferSelect;
export type InsertBillingTermsVersion = typeof billingTermsVersions.$inferInsert;
export type ContractBillingTermsAcceptance = typeof contractBillingTermsAcceptances.$inferSelect;
export type InsertContractBillingTermsAcceptance = typeof contractBillingTermsAcceptances.$inferInsert;

// ─── Quotes (SDP cost quotes) ────────────────────────────────────────────────
// One worker in one country, local currency + USD. `costLines` / `feeLines` are
// JSONB documents validated by shared/quotes.ts; `totals` is a snapshot the
// server recomputes on every save. The engagement / billing / rate columns use
// the contract vocabulary so a quote can later be converted into a contract.
// Server: modules/quotes. Admin fee schedule: quote_fee_defaults.
export const quoteStatusEnum = pgEnum('quote_status', ['draft', 'sent', 'accepted', 'declined']);

export const quotes = pgTable("quotes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  quoteNumber: varchar("quote_number", { length: 20 }).notNull().unique(), // Q-2026-0001
  quoteYear: integer("quote_year").notNull(),
  quoteSeq: integer("quote_seq").notNull(),
  title: varchar("title", { length: 160 }).notNull(),
  status: quoteStatusEnum("status").notNull().default('draft'),
  countryId: varchar("country_id").references(() => countries.id).notNull(),
  currency: varchar("currency", { length: 3 }).notNull(), // the country's currency at save time
  jurisdiction: varchar("jurisdiction", { length: 120 }), // state / province name (country_cost_items.stateProvince)
  engagementCategory: varchar("engagement_category", { length: 30 }).notNull(), // employment | contractor_standard | contractor_of_record
  employmentType: employmentTypeEnum("employment_type").notNull(),
  contractorCompliance: boolean("contractor_compliance"), // null (employment) | false (standard) | true (contractor of record)
  isForClient: boolean("is_for_client").notNull().default(false), // Internal Work (false) | Host Client Work (true)
  billingMode: billingModeEnum("billing_mode").notNull().default('direct'),
  sdpIsBillingAgent: boolean("sdp_is_billing_agent").notNull().default(false),
  rateType: rateTypeEnum("rate_type").notNull(),
  rate: decimal("rate", { precision: 12, scale: 2 }).notNull(), // local currency
  hoursPerWeek: decimal("hours_per_week", { precision: 5, scale: 2 }).notNull().default('38'),
  daysPerWeek: integer("days_per_week").notNull().default(5),
  weeksPerYear: integer("weeks_per_year").notNull().default(52),
  rateIncludesOnCosts: boolean("rate_includes_on_costs").notNull().default(false), // the rate is the all-inclusive amount; gross pay is derived
  presentationBasis: varchar("presentation_basis", { length: 10 }).notNull().default('monthly'),
  comparisonCurrency: varchar("comparison_currency", { length: 3 }), // second currency shown next to every figure; null = none
  fxLocalPerComparison: decimal("fx_local_per_comparison", { precision: 18, scale: 8 }), // local units per 1 comparison unit
  fxLocalPerUsd: decimal("fx_local_per_usd", { precision: 18, scale: 8 }), // local units per 1 USD — converts the fixed USD fee lines
  fxRateSource: varchar("fx_rate_source", { length: 40 }).notNull(), // 'open.er-api.com' | 'manual'
  fxRateAsOf: timestamp("fx_rate_as_of"),
  costLines: jsonb("cost_lines").$type<QuoteCostLine[]>().notNull().default([]),
  feeLines: jsonb("fee_lines").$type<QuoteFeeLine[]>().notNull().default([]),
  totals: jsonb("totals").$type<QuoteTotals>().notNull(),
  notes: text("notes"),
  clientName: varchar("client_name", { length: 200 }), // "Prepared for"
  businessId: varchar("business_id").references(() => businesses.id),
  // Optional employee the quote is for. The name prints on the client's quote;
  // the email stays internal. On convert, POST /api/quotes/:id/worker creates
  // (or reuses) the worker and stores it in workerId so a retry never duplicates;
  // POST /api/contracts then creates the login and emails a temporary password.
  workerFirstName: varchar("worker_first_name", { length: 100 }),
  workerLastName: varchar("worker_last_name", { length: 100 }),
  workerEmail: varchar("worker_email", { length: 255 }),
  workerId: varchar("worker_id").references(() => workers.id),
  validUntil: timestamp("valid_until"),
  convertedContractId: varchar("converted_contract_id").references(() => contracts.id), // set by POST /api/contracts when a contract is created from the quote
  // One "send" round at a time (modules/quotes/service.ts `send`): the email's
  // Accept / Reject links carry a raw token whose sha256 is stored here; a new
  // send replaces the link and clears the earlier answer.
  sentTo: varchar("sent_to", { length: 254 }),
  sentAt: timestamp("sent_at"),
  sentByUserId: varchar("sent_by_user_id").references(() => users.id),
  responseTokenHash: varchar("response_token_hash", { length: 64 }),
  responseTokenExpiresAt: timestamp("response_token_expires_at"),
  respondedAt: timestamp("responded_at"),
  responseAction: varchar("response_action", { length: 10 }), // 'accepted' | 'declined'
  responseNote: text("response_note"), // the reason given with a rejection
  responseFeedback: text("response_feedback"), // optional feedback after an acceptance
  responseFeedbackAt: timestamp("response_feedback_at"),
  createdByUserId: varchar("created_by_user_id").references(() => users.id).notNull(),
  updatedByUserId: varchar("updated_by_user_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("uniq_quotes_year_seq").on(table.quoteYear, table.quoteSeq),
  uniqueIndex("uniq_quotes_response_token_hash").on(table.responseTokenHash),
  index("idx_quotes_country").on(table.countryId),
  index("idx_quotes_status").on(table.status),
  index("idx_quotes_updated").on(table.updatedAt),
]);

// Admin-maintained default SDP fee lines per engagement category × billing agent.
export const quoteFeeDefaults = pgTable("quote_fee_defaults", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  engagementCategory: varchar("engagement_category", { length: 30 }).notNull(),
  sdpIsBillingAgent: boolean("sdp_is_billing_agent").notNull().default(false),
  description: varchar("description", { length: 200 }).notNull(),
  lineType: varchar("line_type", { length: 30 }).notNull(), // 'percentage_of_pay' | 'fixed_amount' (USD per month)
  rate: decimal("rate", { precision: 8, scale: 4 }),
  amountUsd: decimal("amount_usd", { precision: 12, scale: 2 }),
  paidBy: varchar("paid_by", { length: 20 }).notNull().default('business'), // 'business' | 'host_client'
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  updatedByUserId: varchar("updated_by_user_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("idx_quote_fee_defaults_key").on(table.engagementCategory, table.sdpIsBillingAgent),
]);

// One row per successful exchange-rate fetch (modules/fx). The latest row is
// the fallback when the provider is unreachable.
export const fxRateSnapshots = pgTable("fx_rate_snapshots", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  base: varchar("base", { length: 3 }).notNull().default('USD'),
  rates: jsonb("rates").$type<Record<string, number>>().notNull(),
  source: varchar("source", { length: 60 }).notNull(),
  providerAsOf: timestamp("provider_as_of"),
  fetchedAt: timestamp("fetched_at").defaultNow().notNull(),
}, (table) => [
  index("idx_fx_snapshots_fetched").on(table.fetchedAt),
]);

export type Quote = typeof quotes.$inferSelect;
export type InsertQuote = typeof quotes.$inferInsert;
export type QuoteFeeDefault = typeof quoteFeeDefaults.$inferSelect;
export type InsertQuoteFeeDefault = typeof quoteFeeDefaults.$inferInsert;
export type FxRateSnapshot = typeof fxRateSnapshots.$inferSelect;

// Cost Settings: statutory / employer cost items per country, country-wide
// (state_province null) or per state. Seeded at boot from
// shared/countryCostSeed.ts for a country with no rows; edited on
// /platform-config → Cost Settings (server: modules/countryCosts). Read by the
// quote defaults, the AI country tools, the wizard's country panel and the
// /resources calculator. Vocabulary + Zod: shared/countryCosts.ts.
export const countryCostItems = pgTable("country_cost_items", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  countryId: varchar("country_id").references(() => countries.id).notNull(),
  stateProvince: varchar("state_province", { length: 120 }), // null = country-wide
  itemKey: varchar("item_key", { length: 60 }).notNull(), // seed id (super, nsw_payroll_tax) or custom_<rand>
  name: varchar("name", { length: 120 }).notNull(),
  description: text("description").notNull().default(''),
  appliesTo: text("applies_to").array().notNull().default([]), // employment | contractor_standard | contractor_of_record
  calcType: costCalcTypeEnum("calc_type").notNull(),
  value: decimal("value", { precision: 10, scale: 4 }).notNull(), // percent, or the annual local amount for flat
  capAmount: decimal("cap_amount", { precision: 14, scale: 2 }), // percent_with_cap: annual wage cap, local currency
  basisCostKeys: text("basis_cost_keys").array().notNull().default([]),
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  updatedByUserId: varchar("updated_by_user_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("idx_country_cost_items_country").on(table.countryId, table.stateProvince, table.sortOrder),
]);

export type CountryCostItemRow = typeof countryCostItems.$inferSelect;
export type InsertCountryCostItem = typeof countryCostItems.$inferInsert;

// Append-only audit log of worker profile edits. Same shape/purpose as
// contractChangeLog. Rendered as "Change History" on the workforce details
// modal so operators can see who touched a bank account / tax ID / etc.
export const workerChangeLog = pgTable("worker_change_log", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  workerId: varchar("worker_id").references(() => workers.id, { onDelete: 'cascade' }).notNull(),
  fieldName: varchar("field_name").notNull(),
  oldValue: text("old_value"),
  newValue: text("new_value"),
  changedBy: varchar("changed_by").references(() => users.id),
  changedAt: timestamp("changed_at").defaultNow().notNull(),
}, (table) => [
  index("idx_worker_change_log_worker").on(table.workerId, table.changedAt),
]);

export type WorkerChangeLog = typeof workerChangeLog.$inferSelect;
export type InsertWorkerChangeLog = typeof workerChangeLog.$inferInsert;

// Audit trail for AI-mediated actions (currently: contract draft-from-prompt).
// One row per /api/ai/* request. Powers cost tracking, debugging ("what did the
// AI see when this went wrong?"), and adversarial-input review.
export const aiPromptLog = pgTable("ai_prompt_log", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id),
  businessId: varchar("business_id").references(() => businesses.id),
  endpoint: varchar("endpoint").notNull(), // e.g. 'contract-draft'
  model: varchar("model"),
  promptHash: varchar("prompt_hash"),
  promptPreview: text("prompt_preview"), // first ~200 chars; full text only when AI_LOG_FULL_PROMPTS=true
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  toolCalls: jsonb("tool_calls"), // [{tool, args, resultHash}]
  latencyMs: integer("latency_ms"),
  resultStatus: varchar("result_status"), // 'ok' | 'validation_failed' | 'upstream_error' | 'unauthorized'
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_ai_prompt_log_user").on(table.userId, table.createdAt),
  index("idx_ai_prompt_log_endpoint").on(table.endpoint, table.createdAt),
  index("idx_ai_prompt_log_business").on(table.businessId, table.createdAt),
]);

export type AiPromptLog = typeof aiPromptLog.$inferSelect;
export type InsertAiPromptLog = typeof aiPromptLog.$inferInsert;

// Global AI settings — singleton row (emailSettings idiom). dailyTokenLimit is
// tokens (input+output) each business may spend per UTC day across ALL AI
// features (search, contract draft, country intel, role suggest); null or 0 =
// unlimited. sdp_internal callers are exempt from the limit.
export const aiSettings = pgTable("ai_settings", {
  id: varchar("id").primaryKey().default('singleton'), // Only one row allowed
  dailyTokenLimit: integer("daily_token_limit"),
  updatedByUserId: varchar("updated_by_user_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type AiSettings = typeof aiSettings.$inferSelect;
export type InsertAiSettings = typeof aiSettings.$inferInsert;

// Persistent chat sessions for AI conversation features. One row per "chat"
// (like a Claude conversation), ordered by lastMessageAt so sidebars render
// newest-first. `feature` scopes rows to the surface that owns them:
// 'search' (⌘K AI search) or 'country-intel' (wizard country Q&A).
export const aiSearchSessions = pgTable("ai_search_sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  businessId: varchar("business_id").references(() => businesses.id),
  role: varchar("role").notNull(),
  feature: varchar("feature").notNull().default("search"), // 'search' | 'country-intel'
  title: varchar("title").notNull().default("New chat"),
  lastMessageAt: timestamp("last_message_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  archivedAt: timestamp("archived_at"),
}, (table) => [
  index("idx_ai_search_sessions_user").on(table.userId, table.lastMessageAt),
]);

export type AiSearchSession = typeof aiSearchSessions.$inferSelect;
export type InsertAiSearchSession = typeof aiSearchSessions.$inferInsert;

// One row per user or assistant turn inside a session. Assistant turns carry
// the full structured payload (rows / citations / toolCalls / followUp / mode)
// so a resumed session re-renders instantly without replaying tool calls.
export const aiSearchMessages = pgTable("ai_search_messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").notNull().references(() => aiSearchSessions.id, { onDelete: "cascade" }),
  role: varchar("role").notNull(),
  content: text("content").notNull(),
  payload: jsonb("payload"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_ai_search_messages_session").on(table.sessionId, table.createdAt),
]);

export type AiSearchMessage = typeof aiSearchMessages.$inferSelect;
export type InsertAiSearchMessage = typeof aiSearchMessages.$inferInsert;

// Timesheets for tracking worker hours
export const timesheets = pgTable("timesheets", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  contractId: varchar("contract_id").references(() => contracts.id).notNull(),
  workerId: varchar("worker_id").references(() => workers.id).notNull(),
  businessId: varchar("business_id").references(() => businesses.id).notNull(),
  periodStart: timestamp("period_start").notNull(),
  periodEnd: timestamp("period_end").notNull(),
  totalHours: decimal("total_hours", { precision: 8, scale: 2 }).default('0'),
  status: timesheetStatusEnum("status").default('draft'),
  submittedAt: timestamp("submitted_at"),
  approvedAt: timestamp("approved_at"),
  rejectedAt: timestamp("rejected_at"),
  rejectionReason: text("rejection_reason"),
  approvedBy: varchar("approved_by").references(() => users.id),
  // How the submitted timesheet was decided (approved OR rejected): 'app' = a signed-in user,
  // 'email_link' = the single-use link in the approval email (modules/timesheet-approval/tokens.ts).
  approvedVia: varchar("approved_via", { length: 20 }),
  approvedByEmail: varchar("approved_by_email", { length: 255 }),
  createdBy: varchar("created_by").references(() => users.id), // Track who created (worker or SDP user)
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_timesheets_worker").on(table.workerId),
  index("idx_timesheets_business").on(table.businessId),
  index("idx_timesheets_status").on(table.status),
  index("idx_timesheets_created_at").on(table.createdAt),
]);

// Timesheet entries for daily hour tracking
export const timesheetEntries = pgTable("timesheet_entries", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  timesheetId: varchar("timesheet_id").references(() => timesheets.id).notNull(),
  date: timestamp("date").notNull(),
  hoursWorked: decimal("hours_worked", { precision: 5, scale: 2 }), // Optional for hourly contracts (auto-calculated)
  daysWorked: decimal("days_worked", { precision: 5, scale: 2 }), // For daily rate contracts (1 = full day, 0.5 = half day)
  projectRateLineId: varchar("project_rate_line_id").references(() => contractRateLines.id), // For multiple rates contracts
  
  // Hourly time tracking fields (for hourly rate contracts)
  startTime: time("start_time", { precision: 0 }), // e.g., 09:00:00
  endTime: time("end_time", { precision: 0 }), // e.g., 17:00:00
  breakHours: decimal("break_hours", { precision: 4, scale: 2 }), // e.g., 1.0 for 1 hour break
  
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  // Composite index to prevent duplicate entries per day and speed up lookups
  index("idx_timesheet_entries_timesheet_date").on(table.timesheetId, table.date),
]);

// Single-use approve / reject links in the "timesheet awaiting approval" email. Only the sha256
// of the raw token is stored; the raw token exists in the email link alone. One live token per
// submission: re-submitting revokes the earlier ones, and a used or revoked token can never act
// again. Issued and checked by server/modules/timesheet-approval/tokens.ts.
export const timesheetApprovalTokens = pgTable("timesheet_approval_tokens", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  timesheetId: varchar("timesheet_id").references(() => timesheets.id, { onDelete: 'cascade' }).notNull(),
  tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
  approverEmail: varchar("approver_email", { length: 255 }).notNull(),
  approverUserId: varchar("approver_user_id").references(() => users.id), // null when no login has that address
  approverRole: varchar("approver_role", { length: 20 }).notNull(), // 'host_client' | 'business' | 'sdp'
  submittedAt: timestamp("submitted_at"), // the timesheet's submittedAt this link was issued for
  expiresAt: timestamp("expires_at").notNull(),
  usedAt: timestamp("used_at"),
  usedAction: varchar("used_action", { length: 20 }), // 'approved' | 'rejected'
  revokedAt: timestamp("revoked_at"),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  index("idx_timesheet_approval_tokens_timesheet").on(table.timesheetId),
]);

// Timesheet attachments for supporting documents
export const timesheetAttachments = pgTable("timesheet_attachments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  timesheetId: varchar("timesheet_id").references(() => timesheets.id).notNull(),
  fileName: varchar("file_name", { length: 255 }).notNull(),
  fileUrl: text("file_url").notNull(),
  fileSize: integer("file_size"),
  mimeType: varchar("mime_type", { length: 100 }),
  uploadedBy: varchar("uploaded_by").references(() => users.id).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  index("idx_timesheet_attachments_timesheet").on(table.timesheetId),
]);

// Timesheet expenses for reimbursable claims
export const timesheetExpenses = pgTable("timesheet_expenses", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  timesheetId: varchar("timesheet_id").references(() => timesheets.id).notNull(),
  date: timestamp("date").notNull(),
  category: varchar("category", { length: 50 }).notNull().default('other'), // travel, meals, accommodation, equipment, communication, other
  description: text("description").notNull(),
  amount: decimal("amount", { precision: 10, scale: 2 }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull().default('AUD'),
  receiptUrl: text("receipt_url"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_timesheet_expenses_timesheet").on(table.timesheetId),
]);

// Leave requests for workers
export const leaveRequests = pgTable("leave_requests", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  workerId: varchar("worker_id").references(() => workers.id).notNull(),
  businessId: varchar("business_id").references(() => businesses.id).notNull(),
  leaveType: leaveTypeEnum("leave_type").notNull(),
  startDate: timestamp("start_date").notNull(),
  endDate: timestamp("end_date").notNull(),
  totalDays: decimal("total_days", { precision: 5, scale: 1 }).notNull(),
  reason: text("reason"),
  status: leaveStatusEnum("status").default('pending'),
  submittedAt: timestamp("submitted_at").defaultNow(),
  approvedAt: timestamp("approved_at"),
  rejectedAt: timestamp("rejected_at"),
  rejectionReason: text("rejection_reason"),
  approvedBy: varchar("approved_by").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Payslips uploaded by SDP Global Pay internal users
export const payslips = pgTable("payslips", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  workerId: varchar("worker_id").references(() => workers.id).notNull(),
  businessId: varchar("business_id").references(() => businesses.id).notNull(),
  uploadedBy: varchar("uploaded_by").references(() => users.id).notNull(), // SDP internal user
  payDate: timestamp("pay_date").notNull(),
  payPeriodStart: timestamp("pay_period_start").notNull(),
  payPeriodEnd: timestamp("pay_period_end").notNull(),
  grossTaxableWages: decimal("gross_taxable_wages", { precision: 12, scale: 2 }).notNull(),
  tax: decimal("tax", { precision: 12, scale: 2 }).notNull(),
  netPay: decimal("net_pay", { precision: 12, scale: 2 }).notNull(),
  superannuation: decimal("superannuation", { precision: 12, scale: 2 }).default('0'), // Australia
  providentFund: decimal("provident_fund", { precision: 12, scale: 2 }).default('0'), // Singapore/India
  kiwiSaver: decimal("kiwi_saver", { precision: 12, scale: 2 }).default('0'), // New Zealand
  currency: varchar("currency", { length: 3 }).notNull(),
  payslipFileUrl: text("payslip_file_url"), // Object storage path
  notes: text("notes"),
  // Set when the payslip was issued by the business's own entity (SaaS mode).
  businessEntityId: varchar("business_entity_id").references(() => businessEntities.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Invoice statuses
export const invoiceStatusEnum = pgEnum('invoice_status', ['draft', 'submitted', 'under_review', 'approved', 'rejected', 'paid']);

// Invoices submitted by contractor workers
export const invoices = pgTable("invoices", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  contractorId: varchar("contractor_id").references(() => workers.id).notNull(),
  businessId: varchar("business_id").references(() => businesses.id).notNull(),
  invoiceNumber: varchar("invoice_number").notNull(),
  invoiceDate: timestamp("invoice_date").notNull(),
  dueDate: timestamp("due_date").notNull(),
  periodStart: timestamp("period_start").notNull(),
  periodEnd: timestamp("period_end").notNull(),
  description: text("description"),
  hoursWorked: decimal("hours_worked", { precision: 8, scale: 2 }),
  hourlyRate: decimal("hourly_rate", { precision: 8, scale: 2 }),
  subtotal: decimal("subtotal", { precision: 12, scale: 2 }).notNull(),
  taxAmount: decimal("tax_amount", { precision: 12, scale: 2 }).default('0'),
  totalAmount: decimal("total_amount", { precision: 12, scale: 2 }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  status: invoiceStatusEnum("status").default('draft'),
  invoiceFileUrl: text("invoice_file_url"), // Object storage path for uploaded invoice document
  notes: text("notes"),
  // Contract reference — when the invoice covers work under a specific contract
  contractId: varchar("contract_id").references(() => contracts.id),
  // Timesheet reference if created from timesheet
  timesheetId: varchar("timesheet_id").references(() => timesheets.id),
  submittedAt: timestamp("submitted_at"),
  reviewedAt: timestamp("reviewed_at"),
  reviewedBy: varchar("reviewed_by").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_invoices_business").on(table.businessId),
  index("idx_invoices_contractor").on(table.contractorId),
  index("idx_invoices_status").on(table.status),
  index("idx_invoices_created_at").on(table.createdAt),
]);

// SDP Invoice statuses - for invoices FROM SDP entities TO businesses
export const sdpInvoiceStatusEnum = pgEnum('sdp_invoice_status', ['draft', 'issued', 'sent', 'paid', 'overdue', 'cancelled']);

// SDP Invoice categories - type of invoice
export const invoiceCategoryEnum = pgEnum('invoice_category', ['customer_billing', 'sdp_services', 'business_to_client']);

// Margin payment statuses - tracking payment of margins to businesses
export const marginPaymentStatusEnum = pgEnum('margin_payment_status', ['pending', 'partial', 'paid']);

// SDP Invoices - Bills sent from SDP entities to businesses for services
export const sdpInvoices = pgTable("sdp_invoices", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  
  // Invoice basics
  invoiceNumber: varchar("invoice_number").notNull().unique(), // Sequential number with country prefix
  invoiceDate: timestamp("invoice_date").notNull(),
  dueDate: timestamp("due_date").notNull(),
  invoiceCategory: invoiceCategoryEnum("invoice_category").default('sdp_services'), // Type of invoice
  
  // From/To parties
  fromCountryId: varchar("from_country_id").references(() => countries.id).notNull(), // SDP entity
  toBusinessId: varchar("to_business_id").references(() => businesses.id).notNull(), // Client business
  fromBusinessId: varchar("from_business_id").references(() => businesses.id), // Set for business_to_client invoices (the raising business)
  fromBusinessEntityId: varchar("from_business_entity_id").references(() => businessEntities.id), // business_to_client invoice of a contract employed by the business's own entity
  
  // Financial details
  subtotal: decimal("subtotal", { precision: 12, scale: 2 }).notNull(),
  gstVatAmount: decimal("gst_vat_amount", { precision: 12, scale: 2 }).default('0'),
  gstVatRate: decimal("gst_vat_rate", { precision: 5, scale: 2 }).default('0'), // e.g. 10.00 for 10%
  totalAmount: decimal("total_amount", { precision: 12, scale: 2 }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  
  // Service details
  description: text("description").notNull(),
  serviceType: varchar("service_type").notNull(), // e.g., 'employment_services', 'timesheet_processing'
  periodStart: timestamp("period_start"),
  periodEnd: timestamp("period_end"),
  
  // Cross-border flags
  isCrossBorder: boolean("is_cross_border").default(false), // True if no GST/VAT applicable
  businessCountry: varchar("business_country"), // Business's country for GST calculation
  
  // Status and workflow
  status: sdpInvoiceStatusEnum("status").default('draft'),
  issuedAt: timestamp("issued_at"),
  sentAt: timestamp("sent_at"), // When invoice was sent to client
  paidAt: timestamp("paid_at"), // When payment was received
  paidAmount: decimal("paid_amount", { precision: 12, scale: 2 }).default('0'), // Amount actually paid (supports partial payments)
  lastModified: timestamp("last_modified").defaultNow(), // Audit trail for edits
  
  // Customer billing specific (only for invoiceCategory='customer_billing')
  suggestedMargin: decimal("suggested_margin", { precision: 12, scale: 2 }), // Auto-calculated margin for customer billing invoices
  
  // Related entities
  timesheetId: varchar("timesheet_id").references(() => timesheets.id), // If created from timesheet
  // Set when the invoice collects a pay period's timesheets (PayPeriod.key, shared/payPeriods.ts).
  // `timesheetId` is then null and the timesheets are in sdp_invoice_timesheets.
  payPeriodKey: varchar("pay_period_key", { length: 40 }),
  contractId: varchar("contract_id").references(() => contracts.id), // If related to specific contract
  workerId: varchar("worker_id").references(() => workers.id), // If for specific worker services
  
  // Purchase Order linkage (optional)
  purchaseOrderId: varchar("purchase_order_id").references(() => purchaseOrders.id),

  // File storage
  invoiceFileUrl: text("invoice_file_url"), // Generated PDF invoice
  
  // Audit and notes
  notes: text("notes"),
  createdBy: varchar("created_by").references(() => users.id).notNull(), // SDP internal user
  approvedBy: varchar("approved_by").references(() => users.id), // For approval workflow if needed
  
  // Secure public view link (no login required)
  viewToken: varchar("view_token").unique().default(sql`gen_random_uuid()`),
  
  // Uploaded document (for business_to_client uploaded invoices)
  documentUrl: text("document_url"),
  
  // Stripe payment link (for unregistered host clients paying via Stripe)
  stripePaymentLink: varchar("stripe_payment_link"),
  
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// SDP Invoice Line Items - Individual line items for SDP invoices
export const sdpInvoiceLineItems = pgTable("sdp_invoice_line_items", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  invoiceId: varchar("invoice_id").references(() => sdpInvoices.id, { onDelete: 'cascade' }).notNull(),
  description: text("description").notNull(),
  quantity: decimal("quantity", { precision: 10, scale: 2 }).notNull().default('1'),
  unitPrice: decimal("unit_price", { precision: 12, scale: 2 }).notNull(),
  amount: decimal("amount", { precision: 12, scale: 2 }).notNull(), // quantity * unitPrice
  sortOrder: integer("sort_order").notNull().default(0), // For maintaining order of line items
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_sdp_invoice_line_items_invoice").on(table.invoiceId),
]);

// SDP Invoice Timesheets - Junction table linking consolidated SDP invoices to their source timesheets
export const sdpInvoiceTimesheets = pgTable("sdp_invoice_timesheets", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  invoiceId: varchar("invoice_id").references(() => sdpInvoices.id, { onDelete: 'cascade' }).notNull(),
  timesheetId: varchar("timesheet_id").references(() => timesheets.id, { onDelete: 'cascade' }).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  uniqueIndex("idx_sdp_invoice_timesheets_unique").on(table.invoiceId, table.timesheetId),
  index("idx_sdp_invoice_timesheets_invoice").on(table.invoiceId),
  index("idx_sdp_invoice_timesheets_timesheet").on(table.timesheetId),
]);

export const insertSdpInvoiceTimesheetSchema = createInsertSchema(sdpInvoiceTimesheets).omit({
  id: true,
  createdAt: true,
});
export type InsertSdpInvoiceTimesheetType = z.infer<typeof insertSdpInvoiceTimesheetSchema>;
export type SelectSdpInvoiceTimesheetType = typeof sdpInvoiceTimesheets.$inferSelect;

// Margin Payments - Tracking margins paid to businesses from customer invoices
export const marginPayments = pgTable("margin_payments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  
  // Links to invoice and business
  sdpInvoiceId: varchar("sdp_invoice_id").references(() => sdpInvoices.id, { onDelete: 'cascade' }).notNull(),
  businessId: varchar("business_id").references(() => businesses.id, { onDelete: 'restrict' }).notNull(),
  contractId: varchar("contract_id").references(() => contracts.id, { onDelete: 'restrict' }), // For reporting joins
  
  // Payment details
  marginAmount: decimal("margin_amount", { precision: 12, scale: 2 }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  status: marginPaymentStatusEnum("status").default('pending'),
  
  // Payment tracking
  paidDate: timestamp("paid_date"),
  paidByUserId: varchar("paid_by_user_id").references(() => users.id, { onDelete: 'set null' }),
  
  // Metadata
  referenceNumber: varchar("reference_number"), // For reconciliation
  suggestedMargin: decimal("suggested_margin", { precision: 12, scale: 2 }), // Auto-calculated suggestion
  notes: text("notes"),
  
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_margin_payments_invoice").on(table.sdpInvoiceId),
  index("idx_margin_payments_business").on(table.businessId),
  index("idx_margin_payments_contract").on(table.contractId),
  index("idx_margin_payments_status").on(table.status),
  index("idx_margin_payments_paid_date").on(table.paidDate),
]);

// Relations
export const usersRelations = relations(users, ({ many, one }) => ({
  ownedBusinesses: many(businesses),
  workerProfile: one(workers, {
    fields: [users.id],
    references: [workers.userId],
  }),
}));

export const businessesRelations = relations(businesses, ({ one, many }) => ({
  owner: one(users, {
    fields: [businesses.ownerId],
    references: [users.id],
  }),
  workers: many(workers),
  contracts: many(contracts),
  customRoleTitles: many(roleTitles),
  registeredFromInvitations: many(businessInvitations),
  workerBusinessAssociations: many(workerBusinessAssociations),
  workerApprovals: many(workerApprovals),
}));

export const countriesRelations = relations(countries, ({ many }) => ({
  workers: many(workers),
  contracts: many(contracts),
  contractTemplates: many(contractTemplates),
}));

export const roleTitlesRelations = relations(roleTitles, ({ one, many }) => ({
  business: one(businesses, {
    fields: [roleTitles.businessId],
    references: [businesses.id],
  }),
  contracts: many(contracts),
}));

export const workersRelations = relations(workers, ({ one, many }) => ({
  business: one(businesses, {
    fields: [workers.businessId],
    references: [businesses.id],
  }),
  user: one(users, {
    fields: [workers.userId],
    references: [users.id],
  }),
  country: one(countries, {
    fields: [workers.countryId],
    references: [countries.id],
  }),
  contracts: many(contracts),
  payslips: many(payslips),
  businessInvitations: many(businessInvitations),
  workerBusinessAssociations: many(workerBusinessAssociations),
  workerApprovals: many(workerApprovals),
}));

export const contractsRelations = relations(contracts, ({ one, many }) => ({
  business: one(businesses, {
    fields: [contracts.businessId],
    references: [businesses.id],
  }),
  worker: one(workers, {
    fields: [contracts.workerId],
    references: [workers.id],
  }),
  country: one(countries, {
    fields: [contracts.countryId],
    references: [countries.id],
  }),
  roleTitle: one(roleTitles, {
    fields: [contracts.roleTitleId],
    references: [roleTitles.id],
  }),
  timesheets: many(timesheets),
  renewedFrom: one(contracts, {
    fields: [contracts.renewedFromContractId],
    references: [contracts.id],
    relationName: 'contract_renewal',
  }),
  renewals: many(contracts, { relationName: 'contract_renewal' }),
}));

export const timesheetsRelations = relations(timesheets, ({ one, many }) => ({
  contract: one(contracts, {
    fields: [timesheets.contractId],
    references: [contracts.id],
  }),
  worker: one(workers, {
    fields: [timesheets.workerId],
    references: [workers.id],
  }),
  business: one(businesses, {
    fields: [timesheets.businessId],
    references: [businesses.id],
  }),
  approver: one(users, {
    fields: [timesheets.approvedBy],
    references: [users.id],
  }),
  creator: one(users, {
    fields: [timesheets.createdBy],
    references: [users.id],
  }),
  entries: many(timesheetEntries),
  attachments: many(timesheetAttachments),
  expenses: many(timesheetExpenses),
}));

export const timesheetEntriesRelations = relations(timesheetEntries, ({ one }) => ({
  timesheet: one(timesheets, {
    fields: [timesheetEntries.timesheetId],
    references: [timesheets.id],
  }),
}));

export const timesheetExpensesRelations = relations(timesheetExpenses, ({ one }) => ({
  timesheet: one(timesheets, {
    fields: [timesheetExpenses.timesheetId],
    references: [timesheets.id],
  }),
}));

export const timesheetAttachmentsRelations = relations(timesheetAttachments, ({ one }) => ({
  timesheet: one(timesheets, {
    fields: [timesheetAttachments.timesheetId],
    references: [timesheets.id],
  }),
  uploader: one(users, {
    fields: [timesheetAttachments.uploadedBy],
    references: [users.id],
  }),
}));

export const leaveRequestsRelations = relations(leaveRequests, ({ one }) => ({
  worker: one(workers, {
    fields: [leaveRequests.workerId],
    references: [workers.id],
  }),
  business: one(businesses, {
    fields: [leaveRequests.businessId],
    references: [businesses.id],
  }),
  approver: one(users, {
    fields: [leaveRequests.approvedBy],
    references: [users.id],
  }),
}));

export const payslipsRelations = relations(payslips, ({ one }) => ({
  worker: one(workers, {
    fields: [payslips.workerId],
    references: [workers.id],
  }),
  business: one(businesses, {
    fields: [payslips.businessId],
    references: [businesses.id],
  }),
  uploadedByUser: one(users, {
    fields: [payslips.uploadedBy],
    references: [users.id],
  }),
}));

export const invoicesRelations = relations(invoices, ({ one }) => ({
  contractor: one(workers, {
    fields: [invoices.contractorId],
    references: [workers.id],
  }),
  business: one(businesses, {
    fields: [invoices.businessId],
    references: [businesses.id],
  }),
  timesheet: one(timesheets, {
    fields: [invoices.timesheetId],
    references: [timesheets.id],
  }),
  reviewer: one(users, {
    fields: [invoices.reviewedBy],
    references: [users.id],
  }),
}));

// Relations for new business invitation tables
export const businessInvitationsRelations = relations(businessInvitations, ({ one, many }) => ({
  contractor: one(workers, {
    fields: [businessInvitations.contractorId],
    references: [workers.id],
  }),
  registeredBusiness: one(businesses, {
    fields: [businessInvitations.registeredBusinessId],
    references: [businesses.id],
  }),
  workerBusinessAssociations: many(workerBusinessAssociations),
  workerApprovals: many(workerApprovals),
}));

export const workerBusinessAssociationsRelations = relations(workerBusinessAssociations, ({ one }) => ({
  worker: one(workers, {
    fields: [workerBusinessAssociations.workerId],
    references: [workers.id],
  }),
  business: one(businesses, {
    fields: [workerBusinessAssociations.businessId],
    references: [businesses.id],
  }),
  addedByUser: one(users, {
    fields: [workerBusinessAssociations.addedBy],
    references: [users.id],
  }),
  businessInvitation: one(businessInvitations, {
    fields: [workerBusinessAssociations.businessInvitationId],
    references: [businessInvitations.id],
  }),
}));

export const workerApprovalsRelations = relations(workerApprovals, ({ one }) => ({
  worker: one(workers, {
    fields: [workerApprovals.workerId],
    references: [workers.id],
  }),
  business: one(businesses, {
    fields: [workerApprovals.businessId],
    references: [businesses.id],
  }),
  businessInvitation: one(businessInvitations, {
    fields: [workerApprovals.businessInvitationId],
    references: [businessInvitations.id],
  }),
}));

export const contractTemplatesRelations = relations(contractTemplates, ({ one, many }) => ({
  country: one(countries, {
    fields: [contractTemplates.countryId],
    references: [countries.id],
  }),
  uploadedByUser: one(users, {
    fields: [contractTemplates.uploadedBy],
    references: [users.id],
  }),
  instances: many(contractInstances),
}));

export const contractInstancesRelations = relations(contractInstances, ({ one }) => ({
  template: one(contractTemplates, {
    fields: [contractInstances.templateId],
    references: [contractTemplates.id],
  }),
  business: one(businesses, {
    fields: [contractInstances.businessId],
    references: [businesses.id],
  }),
  worker: one(workers, {
    fields: [contractInstances.workerId],
    references: [workers.id],
  }),
  country: one(countries, {
    fields: [contractInstances.countryId],
    references: [countries.id],
  }),
  createdByUser: one(users, {
    fields: [contractInstances.createdBy],
    references: [users.id],
  }),
  assignedSdpUser: one(users, {
    fields: [contractInstances.assignedSdpUserId],
    references: [users.id],
  }),
}));

// Schema types
// User sessions table for secure authentication
export const userSessions = pgTable("user_sessions", {
  id: varchar("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  token: varchar("token").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  lastUsedAt: timestamp("last_used_at").defaultNow(),
  ipAddress: varchar("ip_address"),
  userAgent: varchar("user_agent"),
});

// Two-Factor Authentication tables
export const userTwoFactorAuth = pgTable("user_two_factor_auth", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }).unique(),
  method: varchar("method").notNull().default('totp'), // 'totp', 'email'
  totpSecret: text("totp_secret"), // Encrypted TOTP secret
  backupCodes: text("backup_codes").array(), // Encrypted hashed backup codes
  isEnabled: boolean("is_enabled").default(false).notNull(),
  enabledAt: timestamp("enabled_at"),
  lastUsedAt: timestamp("last_used_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Trusted devices for adaptive authentication
export const trustedDevices = pgTable("trusted_devices", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  deviceFingerprint: varchar("device_fingerprint").notNull(), // sha256 of the random device cookie
  expiresAt: timestamp("expires_at"), // Null = trusted under the old IP + browser rule, no longer accepted
  deviceName: varchar("device_name"),
  ipAddress: varchar("ip_address"),
  userAgent: text("user_agent"),
  isTrusted: boolean("is_trusted").default(true).notNull(),
  lastUsedAt: timestamp("last_used_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Audit log for 2FA events
export const twoFactorAuditLog = pgTable("two_factor_audit_log", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  eventType: varchar("event_type").notNull(), // 'enrollment_started', 'enrollment_completed', 'verification_success', 'verification_failed', 'backup_code_used', 'disabled', 'backup_codes_regenerated'
  eventDetails: text("event_details"), // Additional context as JSON string
  ipAddress: varchar("ip_address"),
  userAgent: text("user_agent"),
  deviceFingerprint: varchar("device_fingerprint"),
  success: boolean("success").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_2fa_audit_user").on(table.userId),
  index("idx_2fa_audit_created").on(table.createdAt),
]);

export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;
export type UserSession = typeof userSessions.$inferSelect;
export type InsertUserSession = typeof userSessions.$inferInsert;

export type UserTwoFactorAuth = typeof userTwoFactorAuth.$inferSelect;
export type InsertUserTwoFactorAuth = typeof userTwoFactorAuth.$inferInsert;

export type TrustedDevice = typeof trustedDevices.$inferSelect;
export type InsertTrustedDevice = typeof trustedDevices.$inferInsert;

export type TwoFactorAuditLog = typeof twoFactorAuditLog.$inferSelect;
export type InsertTwoFactorAuditLog = typeof twoFactorAuditLog.$inferInsert;

export type InsertBusiness = typeof businesses.$inferInsert;
export type Business = typeof businesses.$inferSelect;
export type BusinessLogo = typeof businessLogos.$inferSelect;
export type BusinessEntity = typeof businessEntities.$inferSelect;
export type InsertBusinessEntity = typeof businessEntities.$inferInsert;
export type InsertBusinessLogo = typeof businessLogos.$inferInsert;

export type InsertCountry = typeof countries.$inferInsert;
export type Country = typeof countries.$inferSelect;

export type InsertRoleTitle = typeof roleTitles.$inferInsert;
export type RoleTitle = typeof roleTitles.$inferSelect;

export type InsertWorker = typeof workers.$inferInsert;
export type Worker = typeof workers.$inferSelect;

export type InsertContract = typeof contracts.$inferInsert;
export type Contract = typeof contracts.$inferSelect;

export type RemunerationLine = typeof remunerationLines.$inferSelect;

export type InsertContractTemplate = typeof contractTemplates.$inferInsert;
export type ContractTemplate = typeof contractTemplates.$inferSelect;

export type InsertContractInstance = typeof contractInstances.$inferInsert;
export type ContractInstance = typeof contractInstances.$inferSelect;

export type InsertTimesheet = typeof timesheets.$inferInsert;
export type Timesheet = typeof timesheets.$inferSelect;

export type InsertTimesheetApprovalToken = typeof timesheetApprovalTokens.$inferInsert;
export type TimesheetApprovalToken = typeof timesheetApprovalTokens.$inferSelect;

export type InsertTimesheetEntry = typeof timesheetEntries.$inferInsert;
export type TimesheetEntry = typeof timesheetEntries.$inferSelect;

export type InsertTimesheetAttachment = typeof timesheetAttachments.$inferInsert;
export type TimesheetAttachment = typeof timesheetAttachments.$inferSelect;

export type InsertTimesheetExpense = typeof timesheetExpenses.$inferInsert;
export type TimesheetExpense = typeof timesheetExpenses.$inferSelect;

export type InsertLeaveRequest = typeof leaveRequests.$inferInsert;
export type LeaveRequest = typeof leaveRequests.$inferSelect;

export type InsertPayslip = typeof payslips.$inferInsert;
export type Payslip = typeof payslips.$inferSelect;

export type InsertInvoice = typeof invoices.$inferInsert;
export type Invoice = typeof invoices.$inferSelect;

export type InsertBusinessInvitation = typeof businessInvitations.$inferInsert;
export type BusinessInvitation = typeof businessInvitations.$inferSelect;

export type InsertWorkerBusinessAssociation = typeof workerBusinessAssociations.$inferInsert;
export type WorkerBusinessAssociation = typeof workerBusinessAssociations.$inferSelect;

export type InsertWorkerApproval = typeof workerApprovals.$inferInsert;
export type WorkerApproval = typeof workerApprovals.$inferSelect;

export type InsertThirdPartyBusiness = typeof thirdPartyBusinesses.$inferInsert;
export type ThirdPartyBusiness = typeof thirdPartyBusinesses.$inferSelect;

// Insert schemas
export const insertBusinessSchema = createInsertSchema(businesses).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  // Profile details are written only through the profile endpoints
  // (PATCH /api/businesses/me, PATCH /api/businesses/:id/profile) and the logo
  // only through the logo endpoints.
  registrationCountryId: true,
  registrationNumber: true,
  taxNumber: true,
  logoUrl: true,
});

export const insertCountrySchema = createInsertSchema(countries).omit({
  createdAt: true,
  updatedAt: true,
}).extend({
  // Ensure businessHours and otherTaxDetails are properly validated as JSON strings
  businessHours: z.string().optional(),
  otherTaxDetails: z.string().optional(),
});

export const insertWorkerSchema = createInsertSchema(workers).omit({
  id: true,
  userId: true,
  invitationSent: true,
  personalDetailsCompleted: true,
  businessDetailsCompleted: true,
  bankDetailsCompleted: true,
  onboardingCompleted: true,
  createdByUserId: true,
  createdOnBehalfOfBusinessId: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  dateOfBirth: z.string().optional().transform((val) => val ? new Date(val) : undefined),
  // Fields for SDP Internal users creating workers on behalf of businesses
  onBehalf: z.boolean().optional(), // UI flag to indicate creating on behalf
  selectedBusinessId: z.string().optional(), // The business ID when creating on behalf
});

// Update-side validator. Whitelist covers every column an SDP admin can edit
// on the workforce details modal. System columns (ids, tokens, audit,
// *Completed flags) are intentionally NOT in the omit list — createInsertSchema
// doesn't include primary key / references here anyway, but we keep the
// .partial() so an edit can send any subset of fields.
// The `workerType` field is accepted at the schema layer; the route handler
// enforces the "no active contracts" guard before persisting.
export const updateWorkerSchema = createInsertSchema(workers)
  .omit({
    id: true,
    businessId: true,
    thirdPartyBusinessId: true,
    userId: true,
    invitationToken: true,
    invitationTokenExpiresAt: true,
    invitationSent: true,
    personalDetailsCompleted: true,
    businessDetailsCompleted: true,
    bankDetailsCompleted: true,
    onboardingCompleted: true,
    createdByUserId: true,
    createdOnBehalfOfBusinessId: true,
    createdAt: true,
    updatedAt: true,
  })
  .partial()
  .extend({
    // "" (empty picker) → null; "YYYY-MM-DD" → Date. Matches the coercion
    // pattern the ad-hoc PATCH handler used before this schema existed.
    dateOfBirth: z
      .union([z.string(), z.date(), z.null()])
      .optional()
      .transform((val) => {
        if (val === null || val === undefined) return val ?? undefined;
        if (val instanceof Date) return val;
        if (typeof val === 'string') return val === '' ? null : new Date(val);
        return undefined;
      }),
  });

export const insertBusinessInvitationSchema = createInsertSchema(businessInvitations).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// Schema for user input when creating business invitations (only the fields the user provides)
export const createBusinessInvitationInputSchema = createInsertSchema(businessInvitations).pick({
  businessName: true,
  businessEmail: true,
  contractorMessage: true,
});

export const insertWorkerBusinessAssociationSchema = createInsertSchema(workerBusinessAssociations).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertWorkerApprovalSchema = createInsertSchema(workerApprovals).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertTimesheetApprovalTokenSchema = createInsertSchema(timesheetApprovalTokens).omit({
  id: true,
  createdAt: true,
});

// Onboarding step schemas
export const personalDetailsSchema = z.object({
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
  email: z.string().email("Valid email is required"),
  phoneNumber: z.string().min(1, "Phone number is required"),
  dateOfBirth: z.string().min(1, "Date of birth is required"),
  streetAddress: z.string().min(1, "Street address is required"),
  suburb: z.string().min(1, "Suburb/City is required"),
  state: z.string().min(1, "State/Province is required"),
  postcode: z.string().min(1, "Postcode/Zip code is required"),
  // `countries.id` ('au', 'nz', ...). Drives which business, bank and tax
  // fields the worker's My Details page shows.
  countryId: z.string().min(1, "Country is required"),
});

export const businessStructureSchema = z.object({
  businessStructure: z.enum(['sole_trader', 'company', 'partnership', 'trust']),
  businessName: z.string().optional(),
  businessAddress: z.string().optional(),
  businessPhone: z.string().optional(),
  businessEmail: z.string().email().optional().or(z.literal("")),
  // Per-country business identifiers; the page shows the ones for the
  // worker's country (AU: abn/acn, NZ: irdNumber, US: ein, UK: utrNumber, CA: businessNumber).
  abn: z.string().optional(),
  acn: z.string().optional(),
  irdNumber: z.string().optional(),
  ein: z.string().optional(),
  utrNumber: z.string().optional(),
  businessNumber: z.string().optional(),
  gstRegistered: z.boolean().default(false),
  gstNumber: z.string().optional(),
});

export const bankDetailsSchema = z.object({
  accountName: z.string().min(1, "Account name is required"),
  bankName: z.string().min(1, "Bank name is required"),
  bsb: z.string().optional(),
  accountNumber: z.string().min(1, "Account number is required"),
  iban: z.string().optional(),
  swiftCode: z.string().optional(),
});

// Which tax field is required depends on the worker's country (TFN in AU,
// IRD number in NZ, SSN in the US ...), so the page builds the required
// rules from its per-country declaration config; this base keeps the shape.
export const taxDetailsSchema = z.object({
  taxFileNumber: z.string().optional(),
});

export const insertContractSchema = createInsertSchema(contracts).omit({
  id: true,
  contractDocument: true,
  createdByUserId: true,
  createdOnBehalfOfBusinessId: true,
  createdAt: true,
  updatedAt: true,
  // Lifecycle columns are written only by modules/contractLifecycle, never by
  // the contract create/edit payload.
  renewedFromContractId: true,
  hostClientConfirmationStatus: true,
  hostClientConfirmedAt: true,
  hostClientReference: true,
  hostClientConfirmationNote: true,
  hostClientConfirmationDocumentPath: true,
  hostClientConfirmationUpdatedAt: true,
  hostClientConfirmationUpdatedByUserId: true,
  signedVia: true,
  signedOnBehalfByUserId: true,
  signedOnBehalfByName: true,
  signedOnBehalfDate: true,
  signedOnBehalfNote: true,
  // Legacy empty column (see the contracts table); never accepted from a payload.
  sourceQuoteId: true,
}).extend({
  rate: z.union([z.string(), z.number()]).refine(
    (val) => val !== '' && val !== null && val !== undefined && !isNaN(Number(val)),
    { message: 'Rate is required and must be a valid number' }
  ).transform((val) => String(val)),
  startDate: z.string().transform((val) => new Date(val)),
  // Empty / missing → null (not undefined), so clearing an end date on edit is
  // saved; drizzle skips undefined and would keep the old value.
  endDate: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) => val ? new Date(val) : null),
  firstTimesheetStartDate: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) => val ? new Date(val) : null),
  // The signing columns (emailSentAt, signedAt, signingToken, signatureText, …) have no
  // transform on purpose: the wizard never sends them and drizzle skips undefined, which
  // is what preserves the signing audit on an edit. Do not add a ''→null transform to them.
  // `signingMode` likewise has no Zod default: a PUT that omits it must keep the stored mode.
  // Handle numeric fields that might be empty strings
  totalPackageValue: z.union([z.string(), z.number(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  fixedBillingAmount: z.union([z.string(), z.number(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  customerBillingRate: z.union([z.string(), z.number(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  paymentDaysAfterPeriod: z.union([z.string(), z.number(), z.null(), z.undefined()]).optional().transform((val) => 
    val === '' || val === null || val === undefined ? null : (typeof val === 'string' ? parseInt(val) : val)
  ),
  noticePeriodDays: z.union([z.string(), z.number(), z.null(), z.undefined()]).optional().transform((val) => 
    val === '' || val === null || val === undefined ? null : (typeof val === 'string' ? parseInt(val) : val)
  ),
  // FK fields — empty string should become null
  thirdPartyBusinessId: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  sdpEntityId: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  // No SDP review step any more: a page loaded before that change may still send the old status.
  status: z.enum(contractStatusEnum.enumValues).nullish().transform((val) =>
    val === 'pending_sdp_review' ? 'ready_to_issue' as const : val
  ),
  employerType: z.enum(['sdp', 'business_entity']).optional(),
  // FK to fwc_awards.code (stored upper-case). Missing stays undefined so a PUT keeps the stored code.
  auAwardCode: z.string().max(32).nullish().transform((val) =>
    val === undefined ? undefined : (val?.trim().toUpperCase() || null)
  ),
  businessEntityId: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  customerBusinessId: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  roleTitleId: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  // String fields that should be null when empty. Kept broad — every tracked
  // enum-string column must land in the DB as `null` (not `""`) so the first
  // Edit-save after an AI-created contract doesn't diff shape-only changes
  // (null → "" or null → 'weekly') as user-visible history.
  paymentDay: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  timesheetCalculationMethod: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  paymentTerms: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  invoicingFrequency: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  timesheetApproverRole: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  clientBillingType: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  fixedBillingFrequency: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  customerBillingRateType: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  customerCurrency: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  timesheetFrequency: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  // Missing stays undefined so a PUT that does not send it keeps the stored value.
  payFrequency: z.enum(timesheetFrequencyEnum.enumValues).or(z.literal('')).nullish().transform((val) =>
    val === '' ? null : val
  ),
  paymentScheduleType: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  rateStructure: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  clientName: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  clientAddress: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  clientCity: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  clientCountry: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  clientContactEmail: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  clientContactPhone: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  customRoleTitle: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  contractName: z.union([z.string(), z.null(), z.undefined()]).optional().transform((val) =>
    val === '' || val === null || val === undefined ? null : val
  ),
  // billingMode — explicit billing path for customer-work contracts
  billingMode: z.enum(['direct', 'invoice_through_platform', 'invoice_separately', 'auto_invoice']).nullable().optional(),
  // Fields for SDP Internal users creating contracts on behalf of businesses
  onBehalf: z.boolean().optional(), // UI flag to indicate creating on behalf
  selectedBusinessId: z.string().optional(), // The business ID when creating on behalf
});

export const insertRemunerationLineSchema = createInsertSchema(remunerationLines).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  amount: z.union([z.string(), z.number()]).refine(
    (val) => val !== '' && val !== null && val !== undefined && !isNaN(Number(val)),
    { message: 'Remuneration amount is required and must be a valid number' }
  ).transform((val) => String(val)),
});

export type InsertRemunerationLineType = z.infer<typeof insertRemunerationLineSchema>;

export const insertPayItemSchema = createInsertSchema(payItems).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  businessId: z.string().nullable().optional(),
  countryId: z.string().nullable().optional(),
  defaultAmount: z.union([z.string(), z.number()]).optional().nullable().transform((val) =>
    val === '' || val === null || val === undefined ? null : String(val)
  ),
});

export type InsertPayItemType = z.infer<typeof insertPayItemSchema>;
export type PayItem = typeof payItems.$inferSelect;

export const insertRoleTitleSchema = createInsertSchema(roleTitles).omit({
  id: true,
  createdAt: true,
});

export const insertContractTemplateSchema = createInsertSchema(contractTemplates).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  countryId: z.string().nullable().optional(), // Allow null for global templates
});

export const insertContractInstanceSchema = createInsertSchema(contractInstances).omit({
  id: true,
  sentAt: true,
  workerSignedAt: true,
  businessSignedAt: true,
  declinedAt: true,
  sdpNotifiedAt: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  startDate: z.string().optional().transform((val) => val ? new Date(val) : undefined),
  endDate: z.string().optional().transform((val) => val ? new Date(val) : undefined),
  expiresAt: z.string().optional().transform((val) => val ? new Date(val) : undefined),
  salaryAmount: z.string().optional().transform((val) => val),
});

export type InsertContractTemplateType = z.infer<typeof insertContractTemplateSchema>;
export type InsertContractInstanceType = z.infer<typeof insertContractInstanceSchema>;

export const insertTimesheetSchema = createInsertSchema(timesheets).omit({
  id: true,
  submittedAt: true,
  approvedAt: true,
  rejectedAt: true,
  approvedBy: true,
  approvedVia: true,
  approvedByEmail: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  periodStart: z.string().transform((val) => new Date(val)),
  periodEnd: z.string().transform((val) => new Date(val)),
});

export const insertTimesheetEntrySchema = createInsertSchema(timesheetEntries).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  date: z.string().transform((val) => new Date(val)),
});

export const insertTimesheetAttachmentSchema = createInsertSchema(timesheetAttachments).omit({
  id: true,
  createdAt: true,
});

export const insertTimesheetExpenseSchema = createInsertSchema(timesheetExpenses).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  date: z.string().transform((val) => new Date(val)),
  amount: z.string(),
});

export const insertLeaveRequestSchema = createInsertSchema(leaveRequests).omit({
  id: true,
  submittedAt: true,
  approvedAt: true,
  rejectedAt: true,
  approvedBy: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  startDate: z.string().transform((val) => new Date(val)),
  endDate: z.string().transform((val) => new Date(val)),
});

export const insertPayslipSchema = createInsertSchema(payslips).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  payDate: z.string().transform((val) => new Date(val)),
  payPeriodStart: z.string().transform((val) => new Date(val)),
  payPeriodEnd: z.string().transform((val) => new Date(val)),
  grossTaxableWages: z.string().transform((val) => val),
  tax: z.string().transform((val) => val),
  netPay: z.string().transform((val) => val),
  superannuation: z.string().optional().transform((val) => val || '0'),
  providentFund: z.string().optional().transform((val) => val || '0'),
  kiwiSaver: z.string().optional().transform((val) => val || '0'),
});

export const insertInvoiceSchema = createInsertSchema(invoices).omit({
  id: true,
  submittedAt: true,
  reviewedAt: true,
  reviewedBy: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  invoiceDate: z.string().transform((val) => new Date(val)),
  dueDate: z.string().transform((val) => new Date(val)),
  periodStart: z.string().transform((val) => new Date(val)),
  periodEnd: z.string().transform((val) => new Date(val)),
  subtotal: z.string().transform((val) => val),
  taxAmount: z.string().optional().transform((val) => val || '0'),
  totalAmount: z.string().transform((val) => val),
  hoursWorked: z.string().optional().transform((val) => val),
  hourlyRate: z.string().optional().transform((val) => val),
  kiwiSaver: z.string().optional().transform((val) => val || '0'),
});

// Third-party business schema
export const insertThirdPartyBusinessSchema = createInsertSchema(thirdPartyBusinesses).omit({
  id: true,
  userId: true,
  createdAt: true,
  updatedAt: true,
});

// SDP user invite schema  
export const insertSdpUserInviteSchema = createInsertSchema(sdpUserInvites).omit({
  id: true,
  token: true,
  invitedByUserId: true, // Set server-side from req.user.id
  expiresAt: true, // Set server-side
  acceptedAt: true,
  createdAt: true,
});

// Business user invite schema
export const insertBusinessUserInviteSchema = createInsertSchema(businessUserInvites).omit({
  id: true,
  token: true,
  invitedByUserId: true, // Set server-side from req.user.id
  expiresAt: true, // Set server-side
  acceptedAt: true,
  createdAt: true,
});

// SDP Invoice schema  
export const insertSdpInvoiceSchema = createInsertSchema(sdpInvoices).omit({
  id: true,
  issuedAt: true,
  sentAt: true,
  paidAt: true,
  paidAmount: true,
  lastModified: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  invoiceDate: z.string().transform((val) => new Date(val)),
  dueDate: z.string().transform((val) => new Date(val)),
  periodStart: z.string().optional().transform((val) => val ? new Date(val) : undefined),
  periodEnd: z.string().optional().transform((val) => val ? new Date(val) : undefined),
  subtotal: z.string().transform((val) => val),
  gstVatAmount: z.string().optional().transform((val) => val || '0'),
  gstVatRate: z.string().optional().transform((val) => val || '0'),
  totalAmount: z.string().transform((val) => val),
});

// SDP Invoice Line Items schema
export const insertSdpInvoiceLineItemSchema = createInsertSchema(sdpInvoiceLineItems).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  quantity: z.string().optional().transform((val) => val || '1'),
  unitPrice: z.string().transform((val) => val),
  amount: z.string().transform((val) => val),
});

// Margin Payments schema
export const insertMarginPaymentSchema = createInsertSchema(marginPayments).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  marginAmount: z.string().transform((val) => val),
  suggestedMargin: z.string().optional().transform((val) => val || undefined),
  paidDate: z.string().optional().transform((val) => val ? new Date(val) : undefined),
});

// Email Template Management System
// ================================

// Email template definitions - defines what email types exist and their metadata
export const emailTemplateDefinitions = pgTable("email_template_definitions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  key: varchar("key").notNull().unique(), // e.g., 'welcome_after_signup', 'email_verification'
  name: varchar("name").notNull(), // Display name for UI
  category: varchar("category").notNull(), // e.g., 'user_account', 'business', 'notifications'
  description: text("description").notNull(), // When this email is triggered
  triggeredFromScreen: varchar("triggered_from_screen").notNull(), // Which screen/page triggers this
  allowedVariables: text("allowed_variables").array().default([]), // Variables available for templates
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Email templates - actual template content with versioning and scoping
export const emailTemplates = pgTable("email_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  definitionId: varchar("definition_id").references(() => emailTemplateDefinitions.id).notNull(),
  locale: varchar("locale").default('en'), // Language/locale for template
  scopeType: emailTemplateScopeTypeEnum("scope_type").default('global'), // global, country, business
  scopeId: varchar("scope_id"), // null for global, country id or business id for scoped
  subjectTemplate: text("subject_template").notNull(), // Subject line template with variables
  htmlTemplate: text("html_template").notNull(), // HTML email template
  textTemplate: text("text_template"), // Plain text fallback
  fromDisplayName: varchar("from_display_name"), // Override display name for this template
  fromLocalPart: varchar("from_local_part"), // Override email local part (before @) 
  status: emailTemplateStatusEnum("status").default('draft'), // draft or published
  versionNumber: varchar("version_number").default('1.0'), // Version for tracking changes
  publishedAt: timestamp("published_at"),
  publishedByUserId: varchar("published_by_user_id").references(() => users.id),
  createdByUserId: varchar("created_by_user_id").references(() => users.id).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_email_templates_lookup").on(table.definitionId, table.locale, table.scopeType, table.scopeId, table.status),
]);

// Email template versions - historical record of all template changes
export const emailTemplateVersions = pgTable("email_template_versions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  templateId: varchar("template_id").references(() => emailTemplates.id).notNull(),
  versionNumber: varchar("version_number").notNull(),
  subjectTemplate: text("subject_template").notNull(),
  htmlTemplate: text("html_template").notNull(), 
  textTemplate: text("text_template"),
  fromDisplayName: varchar("from_display_name"),
  fromLocalPart: varchar("from_local_part"),
  changelog: text("changelog"), // Description of what changed in this version
  createdByUserId: varchar("created_by_user_id").references(() => users.id).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Email settings - global email configuration
export const emailSettings = pgTable("email_settings", {
  id: varchar("id").primaryKey().default('singleton'), // Only one row allowed
  defaultFromDisplayName: varchar("default_from_display_name").default('SDP Global Pay'),
  defaultFromLocalPart: varchar("default_from_local_part").default('onboard'),
  replyToLocalPart: varchar("reply_to_local_part").default('support'),
  bounceHandling: text("bounce_handling"), // JSON config for bounce handling
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Email template insert schemas
export const insertEmailTemplateDefinitionSchema = createInsertSchema(emailTemplateDefinitions).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertEmailTemplateSchema = createInsertSchema(emailTemplates).omit({
  id: true,
  publishedAt: true,
  publishedByUserId: true,
  createdByUserId: true, // Set from authenticated user
  createdAt: true,
  updatedAt: true,
});

export const insertEmailTemplateVersionSchema = createInsertSchema(emailTemplateVersions).omit({
  id: true,
  createdByUserId: true, // Set from authenticated user
  createdAt: true,
});

export const insertEmailSettingsSchema = createInsertSchema(emailSettings).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// Email template select types
export type SelectEmailTemplateDefinitionType = typeof emailTemplateDefinitions.$inferSelect;
export type SelectEmailTemplateType = typeof emailTemplates.$inferSelect;
export type SelectEmailTemplateVersionType = typeof emailTemplateVersions.$inferSelect;
export type SelectEmailSettingsType = typeof emailSettings.$inferSelect;

// Email template insert types
export type InsertEmailTemplateDefinitionType = z.infer<typeof insertEmailTemplateDefinitionSchema>;
export type InsertEmailTemplateType = z.infer<typeof insertEmailTemplateSchema>;
export type InsertEmailTemplateVersionType = z.infer<typeof insertEmailTemplateVersionSchema>;
export type InsertEmailSettingsType = z.infer<typeof insertEmailSettingsSchema>;

// Country entity management insert schemas
export const insertCountryPartySchema = createInsertSchema(countryParties).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertCountryPartyContactSchema = createInsertSchema(countryPartyContacts).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertCountryAdvisorFeeSchema = createInsertSchema(countryAdvisorFees).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertCountryDocumentSchema = createInsertSchema(countryDocuments).omit({
  id: true,
  uploadedByUserId: true, // Set from authenticated user
  createdAt: true,
});

// Country entity management select types
export type SelectCountryPartyType = typeof countryParties.$inferSelect;
export type SelectCountryPartyContactType = typeof countryPartyContacts.$inferSelect;
export type SelectCountryAdvisorFeeType = typeof countryAdvisorFees.$inferSelect;
export type SelectCountryDocumentType = typeof countryDocuments.$inferSelect;

// Country entity management insert types
export type InsertCountryPartyType = z.infer<typeof insertCountryPartySchema>;
export type InsertCountryPartyContactType = z.infer<typeof insertCountryPartyContactSchema>;
export type InsertCountryAdvisorFeeType = z.infer<typeof insertCountryAdvisorFeeSchema>;
export type InsertCountryDocumentType = z.infer<typeof insertCountryDocumentSchema>;

export type InsertThirdPartyBusinessType = z.infer<typeof insertThirdPartyBusinessSchema>;
export type InsertSdpUserInviteType = z.infer<typeof insertSdpUserInviteSchema>;
export type InsertBusinessUserInviteType = z.infer<typeof insertBusinessUserInviteSchema>;
export type InsertCountryType = z.infer<typeof insertCountrySchema>;
export type InsertWorkerType = z.infer<typeof insertWorkerSchema>;
export type InsertPayslipType = z.infer<typeof insertPayslipSchema>;
export type InsertInvoiceType = z.infer<typeof insertInvoiceSchema>;
export type InsertSdpInvoiceType = z.infer<typeof insertSdpInvoiceSchema>;
export type SelectSdpInvoiceType = typeof sdpInvoices.$inferSelect;
export type InsertSdpInvoiceLineItemType = z.infer<typeof insertSdpInvoiceLineItemSchema>;
export type SelectSdpInvoiceLineItemType = typeof sdpInvoiceLineItems.$inferSelect;
export type InsertMarginPaymentType = z.infer<typeof insertMarginPaymentSchema>;
export type SelectMarginPaymentType = typeof marginPayments.$inferSelect;

export * from "./auAwards";
export * from "./payInterpretation";


