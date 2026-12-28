/**
 * Contract lifecycle service: renewal (clone a contract into a new row and
 * copy its lines), extension (end date only), host client confirmation,
 * an acknowledgment recorded on behalf of the worker, and deletion (only when nothing has been recorded against the contract).
 * Built through a factory so the logic can be exercised without a database.
 *
 * Why dedicated endpoints: PUT /api/contracts/:id validates the whole row
 * (insertContractSchema, not partial) and nulls every optional field that is
 * missing, so a partial update through it would wipe columns.
 */
import type {
  Business,
  Contract,
  ContractTemplate,
  InsertContract,
  InsertContractBillingLine,
  InsertContractRateLine,
  InsertContractTierDiscount,
  InsertRemunerationLineType,
  RemunerationLine,
  SelectContractBillingLine,
  SelectContractRateLine,
  SelectContractTierDiscount,
  User,
  Worker,
} from "@shared/schema";
import {
  dateToDay,
  dayToDate,
  describeContractDeleteBlock,
  describeContractForLog,
  hasContractDeleteBlockers,
  extendContractSchema,
  followRateOnRemunerationLines,
  getAcknowledgmentRefusal,
  hostClientConfirmationSchema,
  isEndDateLater,
  recordAcknowledgmentSchema,
  renewContractSchema,
  SIGNED_ON_BEHALF,
} from "@shared/contractLifecycle";
import { logError as log } from "../../lib/logger";
import { storage } from "../../storage";
import { sdpCanAccessAny } from "../../lib/agentScope";
import { ObjectStorageService } from "../../lib/objectStorage/objectStorage";
import { claimUploadedObject, isUploadOwnedBy, UPLOAD_CODE } from "../../lib/objectStorage/uploadClaims";
import { checkBusinessProfileForContract, type ContractProfileBlock } from "../businessProfile";
import { businessEntitiesService, type EmployerCheckBlock } from "../businessEntities";
import { deactivateAssociation, isWorkerLinkedToBusiness, upsertContractAssociation } from "../workforce/associations";
import { logContractChanges } from "../contracts/changeLog";
import { notifySalaryContract, notifySdpOfContractRequest, sendAcknowledgmentRecordedEmail } from "./notifications";
import {
  countContractActivity,
  countContractsForWorkerAndBusiness,
  deleteContractWithLinks,
  recordAcknowledgmentIfUnsigned,
} from "./repository";
import type {
  AcknowledgmentRecordedEmail,
  AuthUser,
  ConfirmationResult,
  ContractActivityCounts,
  DeleteContractResult,
  DeleteOutcome,
  DeletionCheck,
  ExtendResult,
  OnBehalfAcknowledgment,
  RecordAcknowledgmentResult,
  RenewResult,
  Result,
} from "./types";

export interface ContractLifecycleDeps {
  getContract(id: string): Promise<Contract | undefined>;
  getBusinessById(id: string): Promise<Business | undefined>;
  getPrimaryBusinessForUser(userId: string): Promise<Business | undefined>;
  getWorkerById(id: string): Promise<Worker | undefined>;
  isWorkerLinkedToBusiness(workerId: string, businessId: string): Promise<boolean>;
  checkBusinessProfileForContract(business: Business, callerUserType: string): ContractProfileBlock | null;
  /** Normalises and validates employerType / businessEntityId on `data` in place. */
  checkEmployerForContract(input: { data: Record<string, any>; businessId: string | null | undefined; countryId: string | null | undefined; billingMode: string | null | undefined }): Promise<EmployerCheckBlock | null>;
  getContractTemplateById(id: string): Promise<ContractTemplate | undefined>;
  /** The uploaded object at `path` was claimed by `userId` (server/lib/objectStorage/uploadClaims.ts). */
  isUploadOwnedBy(path: string, userId: string): Promise<boolean>;
  createContract(row: InsertContract): Promise<Contract>;
  updateContract(id: string, updates: Partial<InsertContract>): Promise<Contract>;
  getRemunerationLines(contractId: string): Promise<RemunerationLine[]>;
  createRemunerationLines(lines: InsertRemunerationLineType[]): Promise<void>;
  getRateLines(contractId: string): Promise<SelectContractRateLine[]>;
  replaceRateLines(contractId: string, lines: InsertContractRateLine[]): Promise<unknown>;
  getBillingLines(contractId: string): Promise<SelectContractBillingLine[]>;
  replaceBillingLines(contractId: string, lines: InsertContractBillingLine[]): Promise<unknown>;
  getTierDiscounts(contractId: string): Promise<SelectContractTierDiscount[]>;
  replaceTierDiscounts(contractId: string, rows: InsertContractTierDiscount[]): Promise<unknown>;
  upsertContractAssociation(workerId: string, businessId: string, sourceContractId: string, addedBy: string): Promise<void>;
  /** Renders the contract document from its template; null when there is no template. */
  generateContractDocument(contract: Contract): Promise<string | null>;
  logContractChanges(params: { contractId: string; before: Record<string, any>; after: Record<string, any>; changedBy: string | null }): Promise<unknown>;
  notifySdpOfContractRequest(contract: Contract, business: Business, worker: Worker, requesterUserId: string): Promise<void>;
  notifySalaryContract(contract: Contract, business: Business, worker: Worker): Promise<void>;
  getUser(id: string): Promise<User | undefined>;
  /** Writes the acknowledgment only while `signedAt` is null; undefined = someone was first. */
  recordAcknowledgmentIfUnsigned(contractId: string, values: OnBehalfAcknowledgment): Promise<Contract | undefined>;
  sendAcknowledgmentRecordedEmail(email: AcknowledgmentRecordedEmail): Promise<boolean>;
  // Deletion (repository.ts); behind deps so the factory stays DB-free in tests.
  countContractActivity(contractId: string): Promise<ContractActivityCounts>;
  deleteContractWithLinks(contractId: string): Promise<DeleteOutcome>;
  countContractsForWorkerAndBusiness(workerId: string, businessId: string): Promise<number>;
  deactivateAssociation(workerId: string, businessId: string): Promise<void>;
  now?: () => Date;
}

const fail = (status: number, message: string, code?: string, extra?: Record<string, unknown>): Result<never> =>
  ({ ok: false, status, message, code, extra });

const logError = (what: string, error: unknown) => log(`[contract-lifecycle] ${what}`, error);

/** Columns copied from the source contract onto a renewal unchanged. */
const COPIED_COLUMNS = [
  "businessId", "workerId", "countryId", "roleTitleId", "customRoleTitle", "contractorCompliance",
  "employmentType", "rateType", "currency", "jobDescription",
  "requiresTimesheet", "timesheetFrequency", "payFrequency", "timesheetApproverRole", "timesheetCalculationMethod",
  "paymentScheduleType", "paymentDay", "paymentDaysAfterPeriod", "paymentHolidayRule", "noticePeriodDays",
  "rateStructure", "rateStatutoryBasis", "casualLoadingIncluded",
  "auAwardCode", "auAwardFy", "auClassificationId", "auClassificationFixedId", "auClassificationName",
  "auWorkState", "auRateMode", "auAwardMinHourlyRate", "auCoveredEntitlements",
  "isForClient", "clientName", "clientAddress", "clientCity", "clientCountry", "clientContactEmail", "clientContactPhone",
  "thirdPartyBusinessId", "sdpEntityId",
  "billingMode", "invoiceCustomer", "customerBusinessId", "customerBillingRateType", "customerCurrency",
  "invoicingFrequency", "paymentTerms", "clientBillingType", "fixedBillingFrequency",
  "signingMode", "employerType", "businessEntityId",
] as const satisfies readonly (keyof Contract)[];

/** Drop the row identity and timestamps before re-inserting a line under a new contract. */
function stripLine<T extends Record<string, any>>(row: T): Omit<T, "id" | "contractId" | "createdAt" | "updatedAt"> {
  const { id, contractId, createdAt, updatedAt, ...rest } = row;
  void id; void contractId; void createdAt; void updatedAt;
  return rest;
}

const firstIssue = (error: { issues: Array<{ message: string }> }, fallback: string) =>
  error.issues[0]?.message ?? fallback;

export function createContractLifecycleService(deps: ContractLifecycleDeps) {
  const now = deps.now ?? (() => new Date());

  // PUT semantics: SDP may change any contract; a business user only their own.
  async function authorizeWrite(user: AuthUser, contract: Contract): Promise<Result<true>> {
    if (user.userType === 'sdp_internal') {
      if (sdpCanAccessAny(user, contract.businessId)) return { ok: true, data: true };
      return fail(403, "You do not have access to this contract's business.", 'BUSINESS_NOT_ACCESSIBLE');
    }
    if (user.userType === 'business_user') {
      const business = await deps.getPrimaryBusinessForUser(user.id);
      if (business && business.id === contract.businessId) return { ok: true, data: true };
    }
    return fail(403, "You cannot change this contract.", 'NOT_AUTHORIZED');
  }

  // POST semantics for a renewal (a new contract): the SDP caller must be able
  // to access the business; a business user must own the contract and the
  // worker must still be on their workforce (home or shared).
  async function authorizeCreate(user: AuthUser, source: Contract): Promise<Result<{ business: Business; worker: Worker }>> {
    if (user.userType === 'sdp_internal') {
      if (!sdpCanAccessAny(user, source.businessId)) {
        return fail(403, "You do not have access to this contract's business.", 'BUSINESS_NOT_ACCESSIBLE');
      }
      const business = await deps.getBusinessById(source.businessId);
      if (!business) return fail(404, "Business not found", 'BUSINESS_NOT_FOUND');
      const worker = await deps.getWorkerById(source.workerId);
      if (!worker) return fail(404, "Worker not found", 'WORKER_NOT_FOUND');
      return { ok: true, data: { business, worker } };
    }
    if (user.userType === 'business_user') {
      const business = await deps.getPrimaryBusinessForUser(user.id);
      if (!business || business.id !== source.businessId) return fail(403, "You cannot renew this contract.", 'NOT_AUTHORIZED');
      const worker = await deps.getWorkerById(source.workerId);
      if (!worker) return fail(404, "Worker not found", 'WORKER_NOT_FOUND');
      const linked = worker.businessId === business.id || (await deps.isWorkerLinkedToBusiness(worker.id, business.id));
      if (!linked) {
        return fail(403, "This worker is no longer linked to your business, so the contract cannot be renewed here. Contact SDP.", 'WORKER_NOT_LINKED');
      }
      return { ok: true, data: { business, worker } };
    }
    return fail(403, "Your account cannot renew contracts.", 'NOT_AUTHORIZED');
  }

  // Deletion is destructive, so it is stricter than authorizeWrite: SDP
  // admins may delete any contract; an SDP agent only one on a business in
  // their accessibleBusinessIds (an empty list refuses); a business user only
  // their own contract (the host-client view never matches businessId).
  async function authorizeDelete(user: AuthUser, contract: Contract): Promise<Result<true>> {
    if (user.userType === 'sdp_internal') {
      if (!sdpCanAccessAny(user, contract.businessId)) {
        return fail(403, "You do not have access to this contract's business.", 'BUSINESS_NOT_ACCESSIBLE');
      }
      return { ok: true, data: true };
    }
    if (user.userType === 'business_user') {
      const business = await deps.getPrimaryBusinessForUser(user.id);
      if (business && business.id === contract.businessId) return { ok: true, data: true };
    }
    return fail(403, "You cannot delete this contract.", 'NOT_AUTHORIZED');
  }

  function buildDeletionCheck(contract: Contract, counts: ContractActivityCounts): DeletionCheck {
    const { purchaseOrders, ...blockers } = counts;
    return {
      canDelete: !hasContractDeleteBlockers(blockers),
      blockers,
      related: { purchaseOrders },
      signed: !!contract.signedAt,
      awaitingSignature: !!contract.signingToken && !contract.signedAt,
    };
  }

  async function regenerateDocument(contract: Contract): Promise<{ contract: Contract; regenerated: boolean }> {
    if (!contract.templateId) return { contract, regenerated: false };
    try {
      const content = await deps.generateContractDocument(contract);
      if (!content) return { contract, regenerated: false };
      const updated = await deps.updateContract(contract.id, { contractDocument: content });
      return { contract: updated, regenerated: true };
    } catch (error) {
      logError(`document generation for ${contract.id} failed (Send for Signing regenerates it)`, error);
      return { contract, regenerated: false };
    }
  }

  // ---- Renewal --------------------------------------------------------------

  async function renewContract(user: AuthUser, sourceId: string, body: unknown): Promise<Result<RenewResult>> {
    const source = await deps.getContract(sourceId);
    if (!source) return fail(404, "Contract not found", 'CONTRACT_NOT_FOUND');

    const auth = await authorizeCreate(user, source);
    if (!auth.ok) return auth;
    const { business, worker } = auth.data;

    const profileBlock = deps.checkBusinessProfileForContract(business, user.userType);
    if (profileBlock) {
      const { message, code, missing } = profileBlock.body;
      return fail(profileBlock.status, message, code, { missing });
    }

    const parsed = renewContractSchema.safeParse(body);
    if (!parsed.success) return fail(400, firstIssue(parsed.error, "Invalid renewal details"), 'RENEWAL_INVALID');
    const input = parsed.data;

    const startDate = dayToDate(input.startDate);
    if (startDate <= new Date(source.startDate)) {
      return fail(400, "The renewal must start after the current contract's start date.", 'RENEWAL_START_INVALID');
    }
    const endDate = input.endDate ? dayToDate(input.endDate) : null;
    if (endDate && endDate <= startDate) {
      return fail(400, "The renewal's end date must be after its start date.", 'RENEWAL_END_INVALID');
    }

    const isMultiRate = source.rateStructure === 'multiple';
    const [sourceRemuneration, sourceRateLines, sourceBillingLines, sourceTiers] = await Promise.all([
      deps.getRemunerationLines(source.id).catch((e) => { logError("reading remuneration lines failed", e); return [] as RemunerationLine[]; }),
      isMultiRate ? deps.getRateLines(source.id).catch((e) => { logError("reading rate lines failed", e); return [] as SelectContractRateLine[]; }) : Promise.resolve([] as SelectContractRateLine[]),
      deps.getBillingLines(source.id).catch((e) => { logError("reading billing lines failed", e); return [] as SelectContractBillingLine[]; }),
      deps.getTierDiscounts(source.id).catch((e) => { logError("reading tier discounts failed", e); return [] as SelectContractTierDiscount[]; }),
    ]);

    // Worker rate(s). Multi-rate: overrides by source line id; the contract's
    // own `rate` mirrors the default (or first) line, as the wizard does.
    let newRate: string;
    let newRateLines: Omit<InsertContractRateLine, 'contractId'>[] = [];
    const rateLineChanges: Array<{ projectName: string | null; oldRate: string; newRate: string }> = [];
    if (isMultiRate && sourceRateLines.length > 0) {
      const overrides = new Map((input.rateLines ?? []).map((l) => [l.id, l]));
      for (const id of overrides.keys()) {
        if (!sourceRateLines.some((l) => l.id === id)) return fail(400, "One of the project rates does not belong to this contract.", 'RATE_LINE_UNKNOWN');
      }
      newRateLines = sourceRateLines.map((line, index) => {
        const override = overrides.get(line.id);
        const rate = override?.rate ?? line.rate;
        if (rate !== line.rate) rateLineChanges.push({ projectName: line.projectName, oldRate: line.rate, newRate: rate });
        return {
          ...stripLine(line),
          rate,
          clientRate: override && override.clientRate !== undefined ? override.clientRate : line.clientRate,
          // Per-project windows belonged to the old term.
          startDate: null,
          endDate: null,
          sortOrder: line.sortOrder ?? index,
        };
      });
      const defaultLine = newRateLines.find((l) => l.isDefault) ?? newRateLines[0];
      newRate = String(defaultLine.rate);
    } else {
      if (input.rate === undefined) return fail(400, "Enter the worker rate for the renewal.", 'RENEWAL_RATE_REQUIRED');
      newRate = input.rate;
    }

    // Host client billing.
    let customerBillingRate = source.customerBillingRate;
    let fixedBillingAmount = source.fixedBillingAmount;
    if (source.isForClient) {
      if (source.clientBillingType === 'fixed_price') {
        if (input.fixedBillingAmount !== undefined) fixedBillingAmount = input.fixedBillingAmount;
      } else {
        const defaultLine = newRateLines.find((l) => l.isDefault) ?? newRateLines[0];
        if (isMultiRate && defaultLine?.clientRate) customerBillingRate = String(defaultLine.clientRate);
        else if (input.customerBillingRate !== undefined) customerBillingRate = input.customerBillingRate;
      }
    }

    const warnings: string[] = [];
    let templateId = source.templateId ?? null;
    if (source.signingMode === 'acknowledgment') {
      // Signed outside the platform: the renewal is acknowledged from a summary too,
      // so it never has a template or a document (regenerateDocument then no-ops).
      templateId = null;
    } else if (templateId && !(await deps.getContractTemplateById(templateId))) {
      templateId = null;
      warnings.push('TEMPLATE_MISSING');
    }
    if (source.customerBusinessId && !(await deps.getBusinessById(source.customerBusinessId))) {
      return fail(409, "The host client on this contract no longer exists. Edit the contract before renewing it.", 'HOST_CLIENT_NOT_FOUND');
    }

    const copied: Partial<InsertContract> = {};
    for (const key of COPIED_COLUMNS) (copied as any)[key] = source[key];

    const row: InsertContract = {
      ...(copied as InsertContract),
      templateId,
      contractName: input.contractName ?? source.contractName,
      startDate,
      endDate,
      rate: newRate,
      totalPackageValue: source.rateType === 'annual' ? newRate : source.totalPackageValue,
      customerBillingRate,
      fixedBillingAmount,
      firstTimesheetStartDate: source.requiresTimesheet ? startDate : null,
      status: 'ready_to_issue',
      // A renewal is unsigned and undocumented until it goes through signing.
      contractDocument: null,
      emailSentAt: null,
      emailViewedAt: null,
      signedAt: null,
      signingIpAddress: null,
      signingLocation: null,
      signingUserAgent: null,
      signingToken: null,
      signingTokenExpiresAt: null,
      signatureText: null,
      signedVia: null,
      signedOnBehalfByUserId: null,
      signedOnBehalfByName: null,
      signedOnBehalfDate: null,
      signedOnBehalfNote: null,
      createdByUserId: user.id,
      createdOnBehalfOfBusinessId: user.userType === 'sdp_internal' ? source.createdOnBehalfOfBusinessId : null,
      renewedFromContractId: source.id,
      hostClientConfirmationStatus: null,
      hostClientConfirmedAt: null,
      hostClientReference: null,
      hostClientConfirmationNote: null,
      hostClientConfirmationDocumentPath: null,
      hostClientConfirmationUpdatedAt: null,
      hostClientConfirmationUpdatedByUserId: null,
    };

    // Own-entity contracts are re-validated (entity still active, country still allowed).
    const employerBlock = await deps.checkEmployerForContract({
      data: row as any,
      businessId: row.businessId,
      countryId: row.countryId,
      billingMode: row.billingMode,
    });
    if (employerBlock) return fail(employerBlock.status, employerBlock.body.message, employerBlock.body.code);

    const created = await deps.createContract(row);

    // Copy the lines (each best effort, like POST /api/contracts).
    if (sourceRemuneration.length > 0) {
      try {
        const followed = followRateOnRemunerationLines(sourceRemuneration, { oldRate: source.rate, newRate, rateLineChanges });
        await deps.createRemunerationLines(
          followed.map((line) => ({
            contractId: created.id,
            payItemId: line.payItemId ?? null,
            type: line.type ?? null,
            description: line.description ?? null,
            amount: String(line.amount),
            frequency: line.frequency ?? null,
            paymentTrigger: line.paymentTrigger ?? null,
          }) as InsertRemunerationLineType),
        );
      } catch (error) { logError(`copying remuneration lines to ${created.id} failed`, error); }
    }
    if (newRateLines.length > 0) {
      try { await deps.replaceRateLines(created.id, newRateLines.map((l) => ({ ...l, contractId: created.id }))); }
      catch (error) { logError(`copying rate lines to ${created.id} failed`, error); }
    }
    if (sourceBillingLines.length > 0) {
      try {
        await deps.replaceBillingLines(created.id, sourceBillingLines.map((line, index) => ({
          ...stripLine(line),
          contractId: created.id,
          sortOrder: line.sortOrder ?? index,
        })));
      } catch (error) { logError(`copying billing lines to ${created.id} failed`, error); }
    }
    if (sourceTiers.length > 0) {
      try {
        await deps.replaceTierDiscounts(created.id, sourceTiers.map((tier, index) => ({
          contractId: created.id,
          monthsAfterStart: tier.monthsAfterStart,
          discountPercent: tier.discountPercent,
          sortOrder: tier.sortOrder ?? index,
        })));
      } catch (error) { logError(`copying tier discounts to ${created.id} failed`, error); }
    }

    if (worker.businessId && worker.businessId !== created.businessId) {
      try { await deps.upsertContractAssociation(worker.id, created.businessId, created.id, user.id); }
      catch (error) { logError("worker-business association failed", error); }
    }

    // The document reads the remuneration lines, so it comes after the copies.
    const { contract: withDocument, regenerated } = await regenerateDocument(created);

    try {
      await deps.logContractChanges({ contractId: created.id, before: {}, after: { renewedFrom: describeContractForLog(source) }, changedBy: user.id });
      await deps.logContractChanges({ contractId: source.id, before: {}, after: { renewedAs: describeContractForLog(withDocument) }, changedBy: user.id });
    } catch (error) { logError("change log failed", error); }

    if (user.userType !== 'sdp_internal') {
      try { await deps.notifySdpOfContractRequest(withDocument, business, worker, user.id); }
      catch (error) { logError("new contract email failed", error); }
    }
    if (withDocument.rateType === 'annual' && user.userType !== 'sdp_internal') {
      try { await deps.notifySalaryContract(withDocument, business, worker); }
      catch (error) { logError("salary contract email failed", error); }
    }

    const fresh = (await deps.getContract(created.id)) ?? withDocument;
    return { ok: true, data: { contract: fresh, documentRegenerated: regenerated, warnings } };
  }

  // ---- Extension ------------------------------------------------------------

  async function extendContract(user: AuthUser, id: string, body: unknown): Promise<Result<ExtendResult>> {
    const contract = await deps.getContract(id);
    if (!contract) return fail(404, "Contract not found", 'CONTRACT_NOT_FOUND');
    const auth = await authorizeWrite(user, contract);
    if (!auth.ok) return auth;

    const parsed = extendContractSchema.safeParse(body);
    if (!parsed.success) return fail(400, firstIssue(parsed.error, "Invalid end date"), 'EXTENSION_INVALID');

    if (!contract.endDate) return fail(400, "This contract has no end date (ongoing), so there is nothing to extend.", 'CONTRACT_HAS_NO_END_DATE');
    if (contract.status === 'terminated') return fail(409, "A terminated contract cannot be extended. Create a renewal instead.", 'CONTRACT_TERMINATED');
    if (!isEndDateLater(contract.endDate, parsed.data.endDate)) {
      return fail(400, "The new end date must be after the current end date.", 'END_DATE_NOT_LATER');
    }

    const newEndDate = dayToDate(parsed.data.endDate);
    let updated = await deps.updateContract(id, { endDate: newEndDate });
    try {
      await deps.logContractChanges({ contractId: id, before: contract, after: { endDate: newEndDate }, changedBy: user.id });
    } catch (error) { logError("change log failed", error); }

    // Signed contracts keep the text the worker signed; unsigned ones get a
    // fresh render so the new end date shows in the document.
    let documentRegenerated = false;
    if (!contract.signedAt && contract.templateId) {
      const result = await regenerateDocument(updated);
      updated = result.contract;
      documentRegenerated = result.regenerated;
    }

    return { ok: true, data: { contract: updated, previousEndDate: dateToDay(contract.endDate), documentRegenerated } };
  }

  // ---- Host client confirmation ---------------------------------------------

  async function setHostClientConfirmation(user: AuthUser, id: string, body: unknown): Promise<Result<ConfirmationResult>> {
    const contract = await deps.getContract(id);
    if (!contract) return fail(404, "Contract not found", 'CONTRACT_NOT_FOUND');
    const auth = await authorizeWrite(user, contract);
    if (!auth.ok) return auth;
    if (!contract.isForClient) {
      return fail(400, "Only Customer Work contracts (work for a host client) have a host client confirmation.", 'CONTRACT_NOT_FOR_CLIENT');
    }

    const parsed = hostClientConfirmationSchema.safeParse(body);
    if (!parsed.success) return fail(400, firstIssue(parsed.error, "Invalid confirmation details"), 'CONFIRMATION_INVALID');
    const input = parsed.data;
    // A new file must have been uploaded (and claimed) by the caller; re-sending
    // the stored path is fine.
    if (input.documentPath && input.documentPath !== contract.hostClientConfirmationDocumentPath
      && !(await deps.isUploadOwnedBy(input.documentPath, user.id))) {
      return fail(400, "The confirmation file could not be attached. Upload it again.", 'CONFIRMATION_DOCUMENT_INVALID');
    }

    const updates: Partial<InsertContract> = {
      hostClientConfirmationStatus: input.status,
      hostClientConfirmedAt: input.confirmedAt ? dayToDate(input.confirmedAt) : null,
      hostClientReference: input.reference ? input.reference : null,
      hostClientConfirmationNote: input.note ? input.note : null,
      hostClientConfirmationUpdatedAt: now(),
      hostClientConfirmationUpdatedByUserId: user.id,
    };
    if (input.documentPath !== undefined) updates.hostClientConfirmationDocumentPath = input.documentPath ? input.documentPath : null;

    const updated = await deps.updateContract(id, updates);

    try {
      await deps.logContractChanges({
        contractId: id,
        before: { ...contract, hostClientConfirmationDocument: contract.hostClientConfirmationDocumentPath ? 'Attached' : null },
        after: {
          hostClientConfirmationStatus: updates.hostClientConfirmationStatus,
          hostClientConfirmedAt: updates.hostClientConfirmedAt,
          hostClientReference: updates.hostClientReference,
          hostClientConfirmationNote: updates.hostClientConfirmationNote,
          ...(input.documentPath !== undefined ? { hostClientConfirmationDocument: input.documentPath ? 'Attached' : null } : {}),
        },
        changedBy: user.id,
      });
    } catch (error) { logError("change log failed", error); }

    return { ok: true, data: { contract: updated } };
  }

  // ---- Acknowledgment on behalf of the worker ---------------------------------

  /**
   * SDP or the employing business records that the worker acknowledged a contract signed
   * outside the platform. Same effect as the worker's own link (`signedAt`, active), so
   * every check on `signedAt` keeps working.
   */
  async function recordAcknowledgment(user: AuthUser, id: string, body: unknown): Promise<Result<RecordAcknowledgmentResult>> {
    const contract = await deps.getContract(id);
    if (!contract) return fail(404, "Contract not found", 'CONTRACT_NOT_FOUND');
    const auth = await authorizeWrite(user, contract);
    if (!auth.ok) return auth;
    const refusal = getAcknowledgmentRefusal(contract);
    if (refusal) return fail(refusal.status, refusal.message, refusal.code);

    const parsed = recordAcknowledgmentSchema.safeParse(body);
    if (!parsed.success) return fail(400, firstIssue(parsed.error, "Invalid acknowledgment details"), 'ACKNOWLEDGMENT_INVALID');
    const input = parsed.data;

    const [business, recorder] = await Promise.all([deps.getBusinessById(contract.businessId), deps.getUser(user.id)]);
    const businessName = business?.name || "the business";
    const recordedBy = user.userType === 'sdp_internal' ? "SDP Global Pay" : businessName;
    const recorderName = `${recorder?.firstName ?? ''} ${recorder?.lastName ?? ''}`.trim() || recorder?.email || null;

    const updated = await deps.recordAcknowledgmentIfUnsigned(id, {
      signedAt: now(),
      signatureText: input.acknowledgedBy,
      signedVia: SIGNED_ON_BEHALF,
      signedOnBehalfByUserId: user.id,
      signedOnBehalfByName: recorderName ? `${recorderName} (${recordedBy})` : recordedBy,
      signedOnBehalfDate: dayToDate(input.acknowledgedOn),
      signedOnBehalfNote: input.note,
    });
    if (!updated) return fail(409, "This contract is already acknowledged.", 'CONTRACT_ALREADY_ACKNOWLEDGED');

    try {
      // Without the note: a host client can read the change history.
      await deps.logContractChanges({
        contractId: id,
        before: {},
        after: { acknowledgmentRecorded: `${input.acknowledgedBy} on ${input.acknowledgedOn}` },
        changedBy: user.id,
      });
    } catch (error) { logError("change log failed", error); }

    let emailSent = false;
    try {
      const worker = await deps.getWorkerById(contract.workerId);
      if (worker?.email) {
        emailSent = await deps.sendAcknowledgmentRecordedEmail({
          to: worker.email,
          workerName: `${worker.firstName ?? ''} ${worker.lastName ?? ''}`.trim(),
          businessName,
          contractLabel: contract.contractName || contract.customRoleTitle || "your contract",
          recordedBy,
          acknowledgedBy: input.acknowledgedBy,
          acknowledgedOn: input.acknowledgedOn,
        });
      }
    } catch (error) { logError("acknowledgment email failed", error); }

    return { ok: true, data: { contract: updated, emailSent } };
  }

  // ---- Deletion -----------------------------------------------------------------

  /** What a delete would do: blockers (timesheets, invoices, …), what cascades, signing state. */
  async function getDeletionCheck(user: AuthUser, contractId: string): Promise<Result<DeletionCheck>> {
    const contract = await deps.getContract(contractId);
    if (!contract) return fail(404, "Contract not found", 'CONTRACT_NOT_FOUND');
    const auth = await authorizeDelete(user, contract);
    if (!auth.ok) return auth;
    const counts = await deps.countContractActivity(contractId);
    return { ok: true, data: buildDeletionCheck(contract, counts) };
  }

  /**
   * Delete a contract that has no activity. Signed contracts are allowed (the
   * caller confirms in the dialog). The change log cascades with the contract,
   * so the server log line below is the only trace of who deleted what.
   */
  async function deleteContract(user: AuthUser, contractId: string): Promise<Result<DeleteContractResult>> {
    const contract = await deps.getContract(contractId);
    if (!contract) return fail(404, "Contract not found", 'CONTRACT_NOT_FOUND');
    const auth = await authorizeDelete(user, contract);
    if (!auth.ok) return auth;

    const blocked = (counts: ContractActivityCounts) => {
      const check = buildDeletionCheck(contract, counts);
      return fail(409, describeContractDeleteBlock(check.blockers), 'CONTRACT_HAS_ACTIVITY', { blockers: check.blockers });
    };

    const counts = await deps.countContractActivity(contractId);
    if (hasContractDeleteBlockers(buildDeletionCheck(contract, counts).blockers)) return blocked(counts);

    const outcome = await deps.deleteContractWithLinks(contractId);
    if (outcome.outcome === 'missing') return fail(404, "Contract not found", 'CONTRACT_NOT_FOUND');
    if (outcome.outcome === 'in_use') return blocked(await deps.countContractActivity(contractId));

    // After commit: an association this contract created stays only while the
    // pair still has a contract (of any status). Best effort, never fails the delete.
    for (const assoc of outcome.clearedAssociations) {
      if (assoc.status !== 'active') continue;
      try {
        const remaining = await deps.countContractsForWorkerAndBusiness(assoc.workerId, assoc.businessId);
        if (remaining === 0) await deps.deactivateAssociation(assoc.workerId, assoc.businessId);
      } catch (error) {
        logError(`association cleanup after deleting ${contractId}`, error);
      }
    }

    console.log(
      `[contract-lifecycle] contract ${contractId} deleted by ${user.id} (${user.userType}${user.sdpRole ? '/' + user.sdpRole : ''}): ` +
      `${describeContractForLog(contract)}; signed=${!!contract.signedAt}; status=${contract.status}`,
    );
    return { ok: true, data: { deleted: true, id: contractId } };
  }

  return { renewContract, extendContract, setHostClientConfirmation, recordAcknowledgment, getDeletionCheck, deleteContract };
}

export const contractLifecycleService = createContractLifecycleService({
  getContract: (id) => storage.getContract(id),
  getBusinessById: (id) => storage.getBusinessById(id),
  getPrimaryBusinessForUser: (userId) => storage.getPrimaryBusinessForUser(userId),
  getWorkerById: (id) => storage.getWorkerById(id),
  isWorkerLinkedToBusiness,
  checkBusinessProfileForContract,
  checkEmployerForContract: (input) => businessEntitiesService.checkEmployerForContract(input),
  getContractTemplateById: (id) => storage.getContractTemplateById(id),
  isUploadOwnedBy,
  createContract: (row) => storage.createContract(row),
  updateContract: (id, updates) => storage.updateContract(id, updates),
  getRemunerationLines: (id) => storage.getRemunerationLinesByContractId(id),
  createRemunerationLines: (lines) => storage.createRemunerationLines(lines),
  getRateLines: (id) => storage.getContractRateLines(id),
  replaceRateLines: (id, lines) => storage.replaceContractRateLines(id, lines),
  getBillingLines: (id) => storage.getContractBillingLines(id),
  replaceBillingLines: (id, lines) => storage.replaceContractBillingLines(id, lines),
  getTierDiscounts: (id) => storage.getContractTierDiscounts(id),
  replaceTierDiscounts: (id, rows) => storage.replaceContractTierDiscounts(id, rows),
  upsertContractAssociation,
  // Same arguments as POST /api/contracts/:id/refresh-document.
  generateContractDocument: async (contract) => {
    if (!contract.templateId) return null;
    const regen = await storage.generateUniversalContract(contract.templateId, contract.businessId, contract.workerId, {
      contractId: contract.id,
      agreementDate: new Date().toLocaleDateString(),
      serviceDescription: contract.jobDescription || '',
      startDate: contract.startDate,
      endDate: contract.endDate || '',
      rateAmount: contract.rate,
      rateCurrency: contract.currency,
      rateType: contract.rateType || 'hourly',
      noticePeriodDays: contract.noticePeriodDays || 30,
    });
    return regen?.content || null;
  },
  logContractChanges,
  notifySdpOfContractRequest,
  notifySalaryContract,
  getUser: (id) => storage.getUser(id),
  recordAcknowledgmentIfUnsigned,
  sendAcknowledgmentRecordedEmail,
  countContractActivity,
  deleteContractWithLinks,
  countContractsForWorkerAndBusiness,
  deactivateAssociation,
});

/**
 * Takes ownership of a file uploaded through POST /api/objects/upload. It is tied to a
 * contract when the confirmation is saved.
 */
export async function claimConfirmationUpload(user: AuthUser, documentURL: unknown): Promise<Result<{ objectPath: string }>> {
  if (user.userType !== 'sdp_internal' && user.userType !== 'business_user') {
    return fail(403, "Your account cannot upload a confirmation file.");
  }
  const claimed = await claimUploadedObject(user.id, documentURL as any, {
    maxBytes: 10 * 1024 * 1024,
    sizeMessage: "Files must be 10 MB or smaller.",
  });
  if (!claimed.ok) return fail(claimed.status, claimed.message, UPLOAD_CODE[claimed.reason]);
  return { ok: true, data: { objectPath: claimed.data.objectPath } };
}

/** For SDP, the employing business and the host client. */
export async function getConfirmationDownloadUrl(user: any, contractId: string): Promise<Result<{ url: string }>> {
  const contract: any = await storage.getContract(contractId);
  if (!contract) return fail(404, "Contract not found", 'CONTRACT_NOT_FOUND');
  if (user?.userType !== 'sdp_internal') {
    const business = await storage.getPrimaryBusinessForUser(user?.id);
    if (!business || (contract.businessId !== business.id && contract.customerBusinessId !== business.id)) return fail(403, "Unauthorized");
  }
  const path: string | null | undefined = contract.hostClientConfirmationDocumentPath;
  if (!path) return fail(404, "No confirmation file on file", 'NO_DOCUMENT');
  return { ok: true, data: { url: await new ObjectStorageService().getDownloadURL(path) } };
}
