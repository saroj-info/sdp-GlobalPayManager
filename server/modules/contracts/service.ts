/** Contracts: list, create, edit and change history. */
import { desc, eq as drizzleEq } from "drizzle-orm";
import { followRateOnRemunerationLines, withoutAcknowledgmentNote } from "@shared/contractLifecycle";
import { checkPayFrequency } from "@shared/payPeriods";
import {
  contractChangeLog,
  insertContractSchema,
  users as usersTable,
  type InsertRemunerationLineType,
  type Worker,
} from "@shared/schema";
import { db as drizzleDb } from "../../db";
import { emailService } from "../../emailService";
import { contractForViewer, withoutClientBilling } from "../../lib/access";
import { sdpCanAccessAny } from "../../lib/agentScope";
import { stripContractControlFields } from "../../lib/fields";
import { fail, ok, type Result } from "../../lib/result";
import { storage } from "../../storage";
import { auAwardsService } from "../auAwards";
import {
  checkBillingTermsForCreate,
  checkBillingTermsForUpdate,
  hardDeleteContract,
  recordBillingTermsAcceptance,
} from "../billingTerms";
import { businessEntitiesService } from "../businessEntities";
import { checkBusinessProfileForContract } from "../businessProfile";
import { provisionQuoteWorkerLogin, quotesService } from "../quotes";
import { isWorkerLinkedToBusiness, upsertContractAssociation } from "../workforce/associations";
import { logContractChanges, TRACKED_CONTRACT_FIELDS } from "./changeLog";
import {
  applyHostClientSnapshot,
  checkClientBillingFields,
  createContractControlSchema,
  needsHostClientSnapshot,
  resolveContractCreateTarget,
} from "./createChecks";
import {
  addBillingLinesToContracts,
  addDerivedStatusToContracts,
  addRateLinesToContracts,
  addRemunerationLinesToContracts,
} from "./enrichment";
import { parseRemunerationLinesForReplace, rateChanged } from "./remunerationEdit";
import { findPastEffectiveTier, normalizeTierDiscounts, serializeTiers } from "./tierDiscounts";

// Contract routes
export async function listAllContracts({ actor }: { actor: any }): Promise<Result> {
  const userId = actor?.id;
  const userType = actor?.userType;
 
  
  if (userType === 'worker') {
    // Workers see their own contracts
    const worker = await storage.getWorkerByUserId(userId);
    if (!worker) {
      return fail(404, { message: "Worker profile not found" });
    }
    const contracts = await storage.getContractsByWorker(worker.id);

    const contractsWithStatus = await addDerivedStatusToContracts(contracts);
    const contractsWithRemuneration = await addRemunerationLinesToContracts(contractsWithStatus);
    const contractsWithRateLines = await addRateLinesToContracts(contractsWithRemuneration);
    return ok(contractsWithRateLines.map((c: any) => withoutClientBilling(withoutAcknowledgmentNote(c))));
  }

  if (userType === 'sdp_internal') {
    // SDP internal users can see all contracts including billing lines
    const allContracts = (await storage.getAllContracts()).filter((c: any) => sdpCanAccessAny(actor, c.businessId));
    const contractsWithStatus = await addDerivedStatusToContracts(allContracts);
    const contractsWithRemuneration = await addRemunerationLinesToContracts(contractsWithStatus);
    const contractsWithBillingLines = await addBillingLinesToContracts(contractsWithRemuneration);
    const contractsWithRateLines = await addRateLinesToContracts(contractsWithBillingLines);
    return ok(contractsWithRateLines);
  }
  
  const business = await storage.getPrimaryBusinessForUser(userId);

  if (!business) {
    return fail(404, { message: "Business not found" });
  }

  // Contracts where this business is the employing business
  const ownContracts = await storage.getContractsByBusiness(business.id);
  // Contracts where this business is the host client (read-only view)
  const hostClientContracts = await storage.getContractsByCustomerBusiness(business.id);
  // Tag host-client contracts so the frontend can render them read-only
  const hostClientTagged = hostClientContracts.map((c: any) => ({ ...withoutAcknowledgmentNote(c), viewerRole: 'host_client', readOnly: true }));
  const ownTagged = ownContracts.map((c: any) => ({ ...c, viewerRole: 'employing_business', readOnly: false }));

  // Merge, dedupe by id (in case a business is both employing and host client somehow)
  const seen = new Set<string>();
  const merged = [...ownTagged, ...hostClientTagged].filter((c: any) => {
    if (seen.has(c.id)) return false;
    seen.add(c.id);
    return true;
  });

  const contractsWithStatus = await addDerivedStatusToContracts(merged);
  const contractsWithRemuneration = await addRemunerationLinesToContracts(contractsWithStatus);

  // Enrich with customer business name for contracts with a host client
  const enriched = await Promise.all(
    contractsWithRemuneration.map(async (c: any) => {
      if (c.customerBusinessId) {
        const customerBusiness = await storage.getBusinessById(c.customerBusinessId);
        return { ...c, customerBusiness: customerBusiness || null };
      }
      return c;
    })
  );

  const enrichedWithRateLines = await addRateLinesToContracts(enriched);
  return ok(enrichedWithRateLines.map((c: any) => contractForViewer(c, c.readOnly ? 'host_client' : 'employer')));
}

// Get contracts by specific business (for SDP internal filtering)
export async function listContractsByBusiness({ actor, params }: { actor: any; params: Record<string, string> }): Promise<Result> {
  const userId = actor?.id;
  const userType = actor?.userType;
  const { businessId } = params;
  
  // Only SDP internal users can filter by any business
  if (userType !== 'sdp_internal') {
    return fail(403, { message: "Access denied. SDP internal users only." });
  }
  
  if (!sdpCanAccessAny(actor, businessId)) return fail(403, { message: "This business is outside your access." });
  const contracts = await storage.getContractsByBusiness(businessId);
  const contractsWithStatus = await addDerivedStatusToContracts(contracts);
  const contractsWithRemuneration = await addRemunerationLinesToContracts(contractsWithStatus);
  const contractsWithBillingLines = await addBillingLinesToContracts(contractsWithRemuneration);
  const contractsWithRateLines = await addRateLinesToContracts(contractsWithBillingLines);
  return ok(contractsWithRateLines);
}

// Get contracts by specific worker (for SDP/Business users creating timesheets on behalf)
export async function listContractsByWorker({ actor, params }: { actor: any; params: Record<string, string> }): Promise<Result> {
  const userId = actor?.id;
  const userType = actor?.userType;
  const accessibleBusinessIds = actor?.accessibleBusinessIds;
  const { workerId } = params;
  
  // Get all contracts for the worker
  let contracts = await storage.getContractsByWorker(workerId);
  
  // Filter based on user type and access
  if (userType === 'business_user') {
    // Business users can only see contracts for workers in their business
    const business = await storage.getPrimaryBusinessForUser(userId);
    if (!business) {
      return fail(404, { message: "Business not found" });
    }
    contracts = contracts.filter(contract => contract.businessId === business.id);
  } else if (userType === 'sdp_internal') {
    // SDP agents can only see contracts for their accessible businesses; admins see all
    const sdpRole = actor?.sdpRole;
    if (sdpRole !== 'sdp_super_admin' && sdpRole !== 'sdp_admin') {
      if (!accessibleBusinessIds || !Array.isArray(accessibleBusinessIds) || accessibleBusinessIds.length === 0) {
        return ok([]);
      }
      contracts = contracts.filter(contract => accessibleBusinessIds.includes(contract.businessId));
    }
  } else if (userType === 'worker') {
    // Workers can only see their own contracts
    return fail(403, { message: "Access denied" });
  }
  
  const contractsWithStatus = await addDerivedStatusToContracts(contracts);
  const contractsWithRemuneration = await addRemunerationLinesToContracts(contractsWithStatus);
  return ok(contractsWithRemuneration);
}

export async function createContract({ actor, body, ip, userAgent }: { actor: any; body: any; ip: any; userAgent: any }): Promise<Result> {
  const userId = actor?.id;
  const userType = actor?.userType;
  const accessibleBusinessIds = actor?.accessibleBusinessIds;
  
  // Validate onBehalf control fields (modules/contracts/createChecks.ts)
  const parsedControlFields = createContractControlSchema.parse(body);
  const { onBehalf, selectedBusinessId, workerId } = parsedControlFields;
  const contractData: any = stripContractControlFields(body ?? {});
  delete contractData.onBehalf;
  delete contractData.selectedBusinessId;
  // SDP billing terms acceptance rides the body but is not a contract column.
  const billingTermsAcceptanceRaw = body.billingTermsAcceptance;
  delete contractData.billingTermsAcceptance;
  // "Convert quote to contract": the wizard names the quote it was prefilled
  // from; checked before any write, linked after the contract exists.
  const sourceQuoteId: string | null =
    typeof body.sourceQuoteId === 'string' && body.sourceQuoteId.trim() ? body.sourceQuoteId.trim() : null;
  delete contractData.sourceQuoteId;
  
  // Who the contract is for: SDP on behalf of a business, SDP with the
  // worker's own business, or a business user's own business. The rules and
  // their messages live in modules/contracts/createChecks.ts.
  const target = await resolveContractCreateTarget(
    {
      getBusinessById: (id) => storage.getBusinessById(id),
      getWorkerById: (id) => storage.getWorkerById(id),
      getPrimaryBusinessForUser: (id) => storage.getPrimaryBusinessForUser(id),
      isWorkerLinkedToBusiness,
    },
    { id: userId, userType, sdpRole: actor?.sdpRole, accessibleBusinessIds },
    { onBehalf, selectedBusinessId, workerId },
  );
  if (!target.ok) {
    return fail(target.status, { message: target.message });
  }
  const business = target.business;
  const targetBusinessId = business.id;
  // Used by the post-create association upsert (below `storage.createContract`)
  // to see which worker was contracted and whether it's a cross-business share.
  const resolvedWorker: Worker | undefined = target.worker;
  const auditFields: { createdByUserId: any; createdOnBehalfOfBusinessId: string | null } = {
    createdByUserId: userId,
    createdOnBehalfOfBusinessId: target.createdOnBehalfOfBusinessId,
  };

  // No new contract for a customer business whose profile details
  // (address, country, registration number) are missing — whoever is
  // creating it. Host clients and the SDP-owned row are never blocked.
  const profileBlock = checkBusinessProfileForContract(business, userType);
  if (profileBlock) {
    return fail(profileBlock.status, profileBlock.body);
  }

  // Snapshot-fill: a payload that names a host client but leaves the
  // snapshot columns (clientName / clientContactEmail / clientAddress)
  // empty gets them from the host client row (createChecks.ts).
  if (needsHostClientSnapshot(contractData)) {
    try {
      applyHostClientSnapshot(contractData, await storage.getBusinessById(contractData.customerBusinessId));
    } catch {
      // Best-effort backfill — if the lookup fails, fall through and let
      // the row be inserted with whatever the caller supplied.
    }
  }

  // Parse contract data without audit fields (they're omitted from schema)
  const parseResult = insertContractSchema.safeParse({
    ...contractData,
    businessId: targetBusinessId, // Explicitly override any incoming businessId
  });
  if (!parseResult.success) {
    const firstError = parseResult.error.errors[0];
    return fail(400, { message: firstError?.message || 'Invalid contract data', errors: parseResult.error.errors });
  }
  const data = parseResult.data;
  // On internal work this is the rate SDP charges the business: SDP only.
  if (userType !== 'sdp_internal' && !data.isForClient) (data as any).customerBillingRate = null;

  // Optional tier discounts ride the raw body (insertContractSchema strips
  // the key, same as remunerationLines). No past-date rule on create — the
  // contract is just being configured.
  const tierParse = normalizeTierDiscounts(body.tierDiscounts);
  if (!tierParse.ok) {
    return fail(400, { message: tierParse.error });
  }

  // Add audit fields after parsing (since they're omitted from insertContractSchema)
  const finalContractData = {
    ...data,
    ...auditFields,
  };

  // Signed outside the platform: no template, no generated document — the worker
  // acknowledges an emailed summary instead (shared/contractSummary.ts).
  if ((finalContractData as any).signingMode === 'acknowledgment') {
    (finalContractData as any).templateId = null;
  }
  
  // Validate customer billing fields for all client-work billing modes
  const billingMode = (finalContractData as any).billingMode;
  const clientBillingProblem = checkClientBillingFields(finalContractData as any);
  if (clientBillingProblem) {
    return fail(400, { message: clientBillingProblem });
  }

  // SDP as billing entity (Billing Agent / Auto Invoice) needs the business's
  // acceptance of SDP's billing terms on every contract. Validated before any
  // write; the acceptance row is inserted right after the contract below.
  const termsCheck = await checkBillingTermsForCreate({
    billingMode,
    isForClient: finalContractData.isForClient,
    acceptanceRaw: billingTermsAcceptanceRaw,
    callerUserType: userType,
    callerUserId: actor?.id,
  });
  if (!termsCheck.ok) {
    return fail(termsCheck.status, { message: termsCheck.message, code: termsCheck.code, ...(termsCheck.extra ?? {}) });
  }
  const validatedBillingTerms = termsCheck.data;

  // Who employs the worker: SDP (default) or the business's own legal entity
  // in the contract's country (SaaS mode). Normalises employerType /
  // businessEntityId in place. The AI chat never sends employerType, so it
  // stays SDP-only.
  const employerBlock = await businessEntitiesService.checkEmployerForContract({
    data: finalContractData as any,
    businessId: targetBusinessId,
    countryId: finalContractData.countryId,
    billingMode,
  });
  if (employerBlock) {
    return fail(employerBlock.status, employerBlock.body);
  }

  const payFrequencyProblem = checkPayFrequency(finalContractData as any);
  if (payFrequencyProblem) {
    return fail(400, { message: payFrequencyProblem, code: 'PAY_FREQUENCY_INVALID' });
  }

  const awardBlock = await auAwardsService.checkAwardForContract((finalContractData as any).auAwardCode);
  if (awardBlock) {
    return fail(awardBlock.status, awardBlock.body);
  }

  // Last point with no writes (the role-title upsert below inserts a row):
  // a quote that cannot be converted refuses the whole request here.
  if (sourceQuoteId) {
    if (userType !== 'sdp_internal') {
      return fail(403, { message: "Only SDP users can convert a quote to a contract", code: "QUOTE_CONVERT_FORBIDDEN" });
    }
    const convertible = await quotesService.assertConvertible(sourceQuoteId);
    if (!convertible.ok) {
      return fail(convertible.status, { message: convertible.message, code: convertible.code });
    }
  }
  
  // If a custom role title is provided, create it as a reusable role title.
  // Description sources, in order: finalContractData.jobDescription (wizard's
  // submit-time mapped field), then finalContractData.roleDescription
  // (AI modal's canonical field, in case the client didn't map it), then
  // empty string. This means the AI's auto-generated description also
  // lands on role_titles.description — visible to future contracts that
  // pick this role via searchRoleTitles.
  if (finalContractData.customRoleTitle && !finalContractData.roleTitleId) {
    const roleDesc =
      (finalContractData as any).jobDescription ||
      (finalContractData as any).roleDescription ||
      '';
    try {
      const existingRole = await storage.getRoleTitleByName(finalContractData.customRoleTitle, targetBusinessId);
      if (!existingRole) {
        const newRoleTitle = await storage.createRoleTitle({
          title: finalContractData.customRoleTitle,
          description: roleDesc,
          businessId: targetBusinessId,
          applicableCountries: [finalContractData.countryId]
        });
        // Update the contract data to reference the newly created role title
        finalContractData.roleTitleId = newRoleTitle.id;
        finalContractData.customRoleTitle = null;
      } else {
        // Use the existing role title
        finalContractData.roleTitleId = existingRole.id;
        finalContractData.customRoleTitle = null;
      }
    } catch (roleError: any) {
      console.log("Could not create role title, proceeding with custom title:", roleError);
      // Continue with custom role title if creation fails
    }
  }
  
  // Pre-insert FK guard: validate templateId exists BEFORE hitting the
  // database constraint. Turns a raw Postgres FK crash into a
  // user-friendly 400 the AI modal can surface as a targeted toast.
  // Reuses storage.getContractTemplateById (already imported elsewhere
  // in this file). Skipped when templateId is null/undefined — the
  // upstream `requiresClientBilling` block already covers missing IDs
  // for client-facing contracts.
  if (finalContractData.templateId) {
    const tpl = await storage.getContractTemplateById(finalContractData.templateId).catch(() => undefined);
    if (!tpl) {
      return fail(400, {
        code: "INVALID_TEMPLATE",
        message: "The selected contract template no longer exists. Please pick another template.",
      });
    }
  }

  const contract = await storage.createContract(finalContractData as any);

  if (validatedBillingTerms) {
    try {
      await recordBillingTermsAcceptance(validatedBillingTerms, {
        contractId: contract.id,
        businessId: contract.businessId,
        countryId: contract.countryId,
        billingMode: billingMode,
        recordedByUserId: userId,
        acceptedByUserId: validatedBillingTerms.input.method === 'in_app' ? userId : null,
        ip: ip,
        userAgent: userAgent,
      });
    } catch (termsErr: any) {
      console.error("[billing-terms] acceptance insert failed, removing contract:", termsErr?.message ?? String(termsErr));
      await hardDeleteContract(contract.id).catch(() => {});
      return fail(500, { message: "Could not record the billing terms acceptance; the contract was not created.", code: "BILLING_TERMS_RECORD_FAILED" });
    }
  }

  // Link the quote the contract was converted from (after the billing-terms
  // path above, so a rolled-back contract never marks the quote). Best
  // effort: the contract exists either way.
  let workerLoginEmailSent: boolean | null = null;
  if (sourceQuoteId) {
    try {
      const marked = await quotesService.markConverted(sourceQuoteId, contract.id);
      if (!marked) console.error(`[quotes] quote ${sourceQuoteId} not found when linking contract ${contract.id}`);
    } catch (quoteErr: any) {
      console.error(`[quotes] could not link quote ${sourceQuoteId} to contract ${contract.id}:`, quoteErr?.message ?? String(quoteErr));
    }
    // The quote's employee (created by POST /api/quotes/:id/worker) gets a
    // login and a temporary-password email. Best effort, never throws.
    workerLoginEmailSent = (await provisionQuoteWorkerLogin(sourceQuoteId, contract)).loginEmailSent;
  }

  // If the contract's business differs from the worker's home business,
  // the worker is being shared into another business — upsert the
  // association so they appear on the target's workforce, guards let
  // that business use them, and future unlink can be blocked while
  // this contract is live.
  if (resolvedWorker && resolvedWorker.businessId && resolvedWorker.businessId !== contract.businessId) {
    try {
      await upsertContractAssociation(
        resolvedWorker.id,
        contract.businessId,
        contract.id,
        userId,
      );
    } catch (assocError: any) {
      console.error('Failed to upsert worker-business association:', assocError?.message ?? assocError);
      // Non-fatal — the contract exists. The next contract or an SDP-admin
      // repair action can re-establish the association.
    }
  }

  // Handle remuneration lines if provided
  const remunerationLines = body.remunerationLines;
  if (remunerationLines && Array.isArray(remunerationLines) && remunerationLines.length > 0) {
    try {
      // Filter out lines with empty amounts and validate
      const validLines = remunerationLines
        .filter((line: any) => line.amount !== '' && line.amount !== null && line.amount !== undefined && !isNaN(Number(line.amount)))
        .map((line: any) => ({
          ...line,
          amount: String(line.amount),
          contractId: contract.id,
        }));
      if (validLines.length > 0) {
        await storage.createRemunerationLines(validLines);
      }
    } catch (remunError: any) {
      console.error('Failed to create remuneration lines:', remunError);
    }
  }

  // Persist tier discounts if provided
  if (tierParse.tiers.length > 0) {
    try {
      await storage.replaceContractTierDiscounts(contract.id, tierParse.tiers.map((t, i) => ({
        contractId: contract.id,
        monthsAfterStart: t.monthsAfterStart,
        discountPercent: t.discountPercent.toFixed(2), // decimal column takes a string
        sortOrder: i,
      })));
    } catch (tierErr: any) {
      console.error('Failed to create tier discounts:', tierErr?.message ?? tierErr);
    }
  }

  // Tell SDP users about a contract a business created (information only, nothing waits for SDP)
  if (userType !== 'sdp_internal') {
    try {
      // Get contract details for email
      const worker = await storage.getWorkerById(contract.workerId);
      const roleTitle = contract.roleTitleId 
        ? await storage.getRoleTitle(contract.roleTitleId)
        : null;
      const requestorUser = await storage.getUser(userId);
      
      const contractTypeDisplay = contract.employmentType
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (l: string) => l.toUpperCase());
      
      const roleName = roleTitle?.title || contract.customRoleTitle || 'Unknown Role';
      const requestorName = requestorUser 
        ? `${requestorUser.firstName} ${requestorUser.lastName}`
        : 'Unknown User';

      // Get all SDP internal users to notify
      const sdpUsers = await storage.getUsersByType('sdp_internal');
      
      // Send email notification to all SDP users
      for (const sdpUser of sdpUsers) {
        if (sdpUser.email && emailService && worker) {
          await emailService.sendContractRequestEmail(
            sdpUser.email,
            business.name,
            `${worker.firstName} ${worker.lastName}`,
            contractTypeDisplay,
            roleName,
            requestorName
          );
        }
      }
    } catch (emailError: any) {
      console.error('Failed to send new contract notification email:', emailError);
      // Don't fail the contract creation if email fails
    }
  }

  // Send salary contract notification to SDP when a business user creates a salary contract
  if (contract.rateType === 'annual' && userType !== 'sdp_internal') {
    try {
      const notifyWorker = await storage.getWorkerById(contract.workerId);
      if (notifyWorker && emailService) {
        await emailService.sendSalaryContractNotification(contract, business, notifyWorker);
      }
    } catch (salaryEmailError: any) {
      console.error('Failed to send salary contract notification email:', salaryEmailError);
    }
  }

  return ok(workerLoginEmailSent === null ? contract : { ...contract, workerLoginEmailSent });
}

export async function updateContract({
  params,
  actor,
  body,
  ip,
  userAgent,
  viewer,
}: {
  params: Record<string, string>;
  actor: any;
  body: any;
  ip: any;
  userAgent: any;
  viewer: any;
}): Promise<Result> {
  const { id } = params;
  const userId = actor?.id;
  const userType = actor?.userType;
  
  // Get the existing contract to verify ownership
  const existingContract = await storage.getContract(id);
  if (!existingContract) {
    return fail(404, { message: "Contract not found" });
  }
  
  // Check permissions
  if (userType !== 'sdp_internal') {
    const business = await storage.getPrimaryBusinessForUser(userId);
    if (!business || existingContract.businessId !== business.id) {
      return fail(403, { message: "Unauthorized to update this contract" });
    }
  }
  
  // Extract contractDocument before schema parsing (it's omitted from insertContractSchema)
  const { contractDocument, billingTermsAcceptance: billingTermsAcceptanceRaw, ...rawBody } = body;
  // Signing columns and most statuses have their own routes (lib/fields.ts).
  const bodyWithoutDoc = stripContractControlFields(rawBody) as any;

  // If only contractDocument is being updated, skip full schema validation
  if (contractDocument !== undefined && Object.keys(bodyWithoutDoc).length === 0) {
    if ((existingContract as any).signingMode === 'acknowledgment') {
      return fail(400, {
        message: "This contract is acknowledged, not generated — it has no document.",
        code: 'SIGNING_MODE_NO_DOCUMENT',
      });
    }
    const updatedContract = await storage.updateContract(id, { contractDocument } as any);
    return ok(updatedContract);
  }

  const data = insertContractSchema.parse({
    ...bodyWithoutDoc,
    businessId: existingContract.businessId, // Keep original business ID
  });
  // The rate SDP charges the business on internal work: SDP only, never shown to or set by the business.
  if (userType !== 'sdp_internal' && !data.isForClient) {
    (data as any).customerBillingRate = existingContract.isForClient ? null : undefined;
  }

  // Tier discounts: validate + enforce the future-effective-date rule
  // BEFORE any write, so a 400 leaves the contract completely untouched.
  // New/changed tiers whose effective date has passed are rejected;
  // unchanged tiers are preserved even if past, removals are allowed.
  const rawTiers = body.tierDiscounts;
  let parsedTiers: { monthsAfterStart: number; discountPercent: number }[] | null = null;
  let existingTiers: Awaited<ReturnType<typeof storage.getContractTierDiscounts>> = [];
  if (rawTiers !== undefined) {
    const tierParse = normalizeTierDiscounts(rawTiers);
    if (!tierParse.ok) {
      return fail(400, { message: tierParse.error });
    }
    parsedTiers = tierParse.tiers;
    existingTiers = await storage.getContractTierDiscounts(id);
    // Use the startDate this update will land (schema transforms it to a Date).
    const effectiveStart = data.startDate instanceof Date
      ? data.startDate
      : new Date(existingContract.startDate as any);
    const pastTier = findPastEffectiveTier({
      incoming: parsedTiers,
      existing: existingTiers,
      startDate: effectiveStart,
    });
    if (pastTier) {
      return fail(400, {
        code: "TIER_DISCOUNT_IN_PAST",
        message: `Tier discount at ${pastTier.monthsAfterStart} months (${pastTier.discountPercent}%) would take effect on a date that has already passed. New or changed tiers must take effect on a future date.`,
      });
    }
  }

  // An acceptance of SDP's billing terms may ride an edit (moving into Billing
  // Agent / Auto Invoice, or accepting later after a skip). Validated before any write.
  const termsUpdate = await checkBillingTermsForUpdate({
    before: { billingMode: (existingContract as any).billingMode, isForClient: existingContract.isForClient },
    after: { billingMode: (data as any).billingMode, isForClient: data.isForClient },
    acceptanceRaw: billingTermsAcceptanceRaw,
    callerUserType: userType,
    callerUserId: actor?.id,
  });
  if (!termsUpdate.ok) {
    return fail(termsUpdate.status, { message: termsUpdate.message, code: termsUpdate.code, ...(termsUpdate.extra ?? {}) });
  }

  // Employer (SDP or the business's own entity). A body without
  // `employerType` keeps the stored employer: the schema maps a missing
  // businessEntityId to null, which must not silently move the contract to SDP.
  if (!('employerType' in bodyWithoutDoc)) {
    (data as any).employerType = (existingContract as any).employerType ?? 'sdp';
    (data as any).businessEntityId = (existingContract as any).businessEntityId ?? null;
  }
  const employerBlock = await businessEntitiesService.checkEmployerForContract({
    data: data as any,
    businessId: existingContract.businessId,
    countryId: (data as any).countryId ?? existingContract.countryId,
    billingMode: (data as any).billingMode,
    existingEntityId: (existingContract as any).businessEntityId ?? null,
  });
  if (employerBlock) {
    return fail(employerBlock.status, employerBlock.body);
  }

  const payFrequencyProblem = checkPayFrequency({
    payFrequency: data.payFrequency === undefined ? existingContract.payFrequency : data.payFrequency,
    timesheetFrequency: data.timesheetFrequency,
    requiresTimesheet: data.requiresTimesheet,
  });
  if (payFrequencyProblem) {
    return fail(400, { message: payFrequencyProblem, code: 'PAY_FREQUENCY_INVALID' });
  }

  const awardBlock = await auAwardsService.checkAwardForContract((data as any).auAwardCode);
  if (awardBlock) {
    return fail(awardBlock.status, awardBlock.body);
  }

  // Remuneration lines are SDP-managed (the line routes are sdpOnly). A sent
  // list is validated here, before any write; a non-SDP caller's list is
  // ignored rather than applied (the list endpoint hides lines from some
  // business users, so echoing [] back must never wipe them).
  let replacementLines: InsertRemunerationLineType[] | null = null;
  if (body.remunerationLines !== undefined) {
    if (userType !== 'sdp_internal') {
      console.warn(`[contracts] PUT /api/contracts/${id}: remunerationLines ignored for ${userType} (SDP-managed)`);
    } else {
      const parsedLines = parseRemunerationLinesForReplace(body.remunerationLines, id);
      if (!parsedLines.ok) {
        return fail(400, { message: parsedLines.message, code: 'REMUNERATION_LINES_INVALID' });
      }
      replacementLines = parsedLines.lines;
    }
  }

  // If contractDocument is provided alongside other fields, include it in the update.
  // An acknowledgment contract (signed outside the platform) never has a template or a
  // document: both are nulled whatever the body carried.
  const resultingSigningMode = (data as any).signingMode ?? (existingContract as any).signingMode;
  const updateData: Record<string, unknown> = contractDocument !== undefined
    ? { ...data, contractDocument }
    : { ...data };
  if (resultingSigningMode === 'acknowledgment') {
    updateData.templateId = null;
    updateData.contractDocument = null;
  }

  const updatedContract = await storage.updateContract(id, updateData as any);

  if (termsUpdate.data) {
    try {
      await recordBillingTermsAcceptance(termsUpdate.data, {
        contractId: id,
        businessId: existingContract.businessId,
        countryId: (updatedContract as any)?.countryId ?? existingContract.countryId,
        // Accept-later edits leave the mode unchanged, so fall back to the stored one.
        billingMode: (data as any).billingMode ?? (existingContract as any).billingMode,
        recordedByUserId: userId,
        acceptedByUserId: termsUpdate.data.input.method === 'in_app' ? userId : null,
        ip: ip,
        userAgent: userAgent,
      });
    } catch (termsErr: any) {
      console.error("[billing-terms] acceptance insert failed on update:", termsErr?.message ?? String(termsErr));
    }
  }

  // Write a row per changed field to the change-log. Fire-and-forget
  // (catch + log) so a logging hiccup never aborts a contract update.
  try {
    await logContractChanges({
      contractId: id,
      before: existingContract as any,
      after: updateData as any,
      changedBy: userId ?? null,
    });
  } catch (logErr) {
    console.error("Failed to write contract change-log:", logErr);
  }

  // Remuneration lines: replace in one transaction (a failed insert keeps the
  // previous lines). Without a sent list, a line equal to the old rate follows
  // a changed rate on an unsigned contract (the renewal rule), so the base pay
  // line and the regenerated document do not contradict the new rate.
  if (replacementLines !== null) {
    try {
      await storage.replaceRemunerationLines(id, replacementLines);
    } catch (remunError: any) {
      console.error('[contracts] remuneration lines not replaced, previous lines kept:', remunError?.message ?? String(remunError));
    }
  } else if (!existingContract.signedAt && rateChanged(existingContract.rate, (updatedContract as any)?.rate)) {
    try {
      const lines = await storage.getRemunerationLinesByContractId(id);
      const followed = followRateOnRemunerationLines(lines, { oldRate: existingContract.rate, newRate: (updatedContract as any).rate });
      for (let i = 0; i < lines.length; i++) {
        if (followed[i].amount !== lines[i].amount) {
          await storage.updateRemunerationLine(lines[i].id, { amount: followed[i].amount });
        }
      }
    } catch (remunError: any) {
      console.error('[contracts] base pay line did not follow the new rate:', remunError?.message ?? String(remunError));
    }
  }

  // Handle tier discounts if provided (replace-all, mirrors remuneration lines)
  if (parsedTiers !== null) {
    try {
      await storage.replaceContractTierDiscounts(id, parsedTiers.map((t, i) => ({
        contractId: id,
        monthsAfterStart: t.monthsAfterStart,
        discountPercent: t.discountPercent.toFixed(2),
        sortOrder: i,
      })));
      // Explicit change-log entry — tierDiscounts never survives
      // insertContractSchema parsing, so the logContractChanges call
      // above can't see it.
      const oldSerialized = serializeTiers(existingTiers);
      const newSerialized = serializeTiers(parsedTiers);
      if (oldSerialized !== newSerialized) {
        await logContractChanges({
          contractId: id,
          before: { tierDiscounts: oldSerialized },
          after: { tierDiscounts: newSerialized },
          changedBy: userId ?? null,
        }).catch((e: any) => console.error("Failed to log tier discount change:", e?.message ?? e));
      }
    } catch (tierErr: any) {
      console.error('Failed to update tier discounts:', tierErr?.message ?? tierErr);
    }
  }

  return ok(contractForViewer(updatedContract as any, viewer));
}

// Re-render saved contractDocument for a single contract.
// Useful when remuneration lines / role title / job description were filled in *after*
// the contract was originally generated and the saved document needs to catch up.
export async function refreshContractDocument({ params, actor }: { params: Record<string, string>; actor: any }): Promise<Result> {
  const { id } = params;
  const userId = actor?.id;
  const userType = actor?.userType;

  const contract = await storage.getContract(id);
  if (!contract) return fail(404, { message: "Contract not found" });
  if ((contract as any).signingMode === 'acknowledgment') {
    return fail(400, {
      message: "This contract is acknowledged, not generated — there is no document to refresh.",
      code: 'SIGNING_MODE_NO_DOCUMENT',
    });
  }
  if (!(contract as any).templateId) {
    return fail(400, { message: "Contract has no template — cannot regenerate document" });
  }

  // Same authorisation as send-for-signing: SDP internal, or the owning business.
  if (userType !== 'sdp_internal') {
    const business = await storage.getPrimaryBusinessForUser(userId);
    if (!business || contract.businessId !== business.id) {
      return fail(403, { message: "Unauthorized" });
    }
  }

  const regen = await storage.generateUniversalContract(
    (contract as any).templateId,
    contract.businessId,
    contract.workerId,
    {
      contractId: contract.id,
      agreementDate: new Date().toLocaleDateString(),
      serviceDescription: (contract as any).jobDescription || '',
      startDate: contract.startDate,
      endDate: contract.endDate || '',
      rateAmount: contract.rate,
      rateCurrency: contract.currency,
      rateType: contract.rateType || 'hourly',
      noticePeriodDays: (contract as any).noticePeriodDays || 30,
    },
  );
  if (!regen?.content) return fail(500, { message: "Re-render produced empty content" });
  await storage.updateContract(id, { contractDocument: regen.content } as any);
  return ok({ success: true });
}

// Contract Rate Lines routes
// Audit log of contract field edits (newest first). Joined with users so the
// UI can show "changed by Name" without a second lookup.
export async function getContractChangeLog({ params, actor }: { params: Record<string, string>; actor: any }): Promise<Result> {
  const { id } = params;
  const contract = await storage.getContract(id);
  if (!contract) return fail(404, { message: "Contract not found" });

  // Same authorisation gate as other contract reads: SDP internal can see
  // everything; business users only see their own contracts.
  const userType = actor?.userType;
  if (userType === 'sdp_internal') {
    if (!sdpCanAccessAny(actor, contract.businessId)) return fail(403, { message: "Unauthorized" });
  } else if (userType !== 'business_user') {
    return fail(403, { message: "Unauthorized" });
  } else {
    const business = await storage.getPrimaryBusinessForUser(actor?.id);
    if (!business || (contract.businessId !== business.id && (contract as any).customerBusinessId !== business.id)) {
      return fail(403, { message: "Unauthorized" });
    }
  }

  const rows = await drizzleDb
    .select({
      id: contractChangeLog.id,
      fieldName: contractChangeLog.fieldName,
      oldValue: contractChangeLog.oldValue,
      newValue: contractChangeLog.newValue,
      changedAt: contractChangeLog.changedAt,
      changedByUserId: contractChangeLog.changedBy,
      changedByFirstName: usersTable.firstName,
      changedByLastName: usersTable.lastName,
      changedByEmail: usersTable.email,
    })
    .from(contractChangeLog)
    .leftJoin(usersTable, drizzleEq(contractChangeLog.changedBy, usersTable.id))
    .where(drizzleEq(contractChangeLog.contractId, id))
    .orderBy(desc(contractChangeLog.changedAt));

  // Decorate with the human-friendly label the UI cares about.
  const labelByKey = new Map(TRACKED_CONTRACT_FIELDS.map((f) => [f.key, f.label]));
  const items = rows.map((r) => ({
    ...r,
    fieldLabel: labelByKey.get(r.fieldName) ?? r.fieldName,
    changedByName: r.changedByFirstName || r.changedByLastName
      ? `${r.changedByFirstName ?? ''} ${r.changedByLastName ?? ''}`.trim()
      : (r.changedByEmail ?? 'System'),
  }));

  return ok({ items });
}

// Renegotiate / reissue a fully-signed contract. Marks the existing signed instance as
// expired (preserves audit trail) and clears the contract-row signing fields so the
// contract returns to a draft state — admins can then edit, refresh, and re-send for signing.
export async function renegotiateContract({ params, actor }: { params: Record<string, string>; actor: any }): Promise<Result> {
  const { id } = params;
  const userType = actor?.userType;

  const contract = await storage.getContract(id);
  if (!contract) return fail(404, { message: "Contract not found" });

  // Permission: SDP internal users only (super_admin / admin / agent).
  // Business users can no longer unilaterally reopen a signed contract — they need to ask SDP.
  if (userType !== 'sdp_internal') {
    return fail(403, { message: "Only SDP users can renegotiate signed contracts" });
  }

  // Sanity guard: only meaningful for fully-signed contracts
  if (!contract.signedAt) {
    return fail(400, { message: "Contract is not signed or acknowledged — use Edit / Recall instead" });
  }

  // Clear the signing audit fields on the contracts row + reset status to draft so the
  // modal returns to its editable state. contractDocument is intentionally left intact
  // so the admin can see the prior version while editing.
  // (contract_instances has no contractId column to filter on; the existing recall flow
  //  follows the same approach — derived status falls back to the contracts row.)
  await storage.updateContract(id, {
    signedAt: null,
    signatureText: null,
    signedVia: null,
    signedOnBehalfByUserId: null,
    signedOnBehalfByName: null,
    signedOnBehalfDate: null,
    signedOnBehalfNote: null,
    signingToken: null,
    signingTokenExpiresAt: null,
    signingIpAddress: null,
    signingLocation: null,
    signingUserAgent: null,
    emailSentAt: null,
    emailViewedAt: null,
    status: 'draft',
  } as any);

  const updated = await storage.getContract(id);
  return ok(updated);
}
