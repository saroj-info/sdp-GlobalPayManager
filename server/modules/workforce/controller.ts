/** Workers. */
import type { Response } from "express";
import { desc, eq as drizzleEq } from "drizzle-orm";
import { z } from "zod";
import { normaliseContractStatus } from "@shared/contractHelpers";
import { insertWorkerSchema, updateWorkerSchema, users as usersTable, workerChangeLog } from "@shared/schema";
import { db as drizzleDb } from "../../db";
import { emailService } from "../../emailService";
import { canAccessWorker } from "../../lib/access";
import { sdpCanAccessAny } from "../../lib/agentScope";
import { pgErrorCode } from "../../lib/dbError";
import { pick } from "../../lib/fields";
import { storage } from "../../storage";
import { deactivateAssociation } from "./associations";
import { diffWorkerFields, logWorkerChanges, maskSensitive, TRACKED_WORKER_FIELDS } from "./changeLog";
import { describeEmailConflict, findEmailConflict, normalizeEmail } from "./emailConflicts";
import { workerInvitations } from "./invitations";

// Worker routes
export async function listAllWorkers(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const userType = req.user?.userType;
    
    if (userType === 'worker') {
      // Workers see their own profile
      const worker = await storage.getWorkerByUserId(userId);
      if (!worker) {
        return res.status(404).json({ message: "Worker profile not found" });
      }
      res.json([worker]); // Return as array to match expected format
      return;
    }
    
    if (userType === 'sdp_internal') {
      // Admins see every worker. An agent sees its businesses' workers, plus the
      // names of SDP's own employees (candidates for an on-behalf contract).
      const allWorkers = await storage.getAllWorkers();
      res.json(allWorkers.flatMap((w: any) => {
        if (sdpCanAccessAny(req.user, w.businessId)) return [w];
        if (!w.business?.isSdpOwned) return [];
        return [{
          ...pick(w, ['id', 'firstName', 'lastName', 'email', 'workerType', 'countryId', 'businessId', 'country']),
          business: pick(w.business, ['id', 'name', 'isSdpOwned']),
        }];
      }));
      return;
    }
    
    const business = await storage.getPrimaryBusinessForUser(userId);
    
    if (!business) {
      return res.status(404).json({ message: "Business not found" });
    }
    
    const workers = await storage.getWorkersByBusiness(business.id);
    res.json(workers);
  } catch (error: any) {
    console.error("Error fetching workers:", error);
    res.status(500).json({ message: "Failed to fetch workers" });
  }
}

// Get workers by specific business (for SDP internal filtering)
// Returns workers provided TO the current business by other businesses (host client scenario)
export async function listProvidedWorkers(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const userType = req.user?.userType;

    if (userType === 'worker' || userType === 'sdp_internal') {
      return res.json([]);
    }

    const business = await storage.getPrimaryBusinessForUser(userId);
    if (!business) {
      return res.status(404).json({ message: "Business not found" });
    }

    const contractsForCustomer = await storage.getContractsByCustomerBusiness(business.id);

    // Group workers by providing business
    const workerMap = new Map<string, any>();
    for (const contract of contractsForCustomer) {
      const workerId = contract.worker.id;
      if (!workerMap.has(workerId)) {
        workerMap.set(workerId, {
          ...contract.worker,
          providedByBusinessId: contract.business.id,
          providedByBusinessName: contract.business.name,
          contractCountry: contract.country.name,
          contractStatus: normaliseContractStatus(contract.status),
        });
      }
    }

    res.json(Array.from(workerMap.values()));
  } catch (error: any) {
    console.error("Error fetching provided workers:", error);
    res.status(500).json({ message: "Failed to fetch provided workers" });
  }
}

export async function createWorker(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const userType = req.user?.userType;
    const accessibleBusinessIds = req.user?.accessibleBusinessIds;
    
    // Validate onBehalf control fields
    const controlFieldsSchema = z.object({
      onBehalf: z.boolean().optional(),
      selectedBusinessId: z.string().optional().transform(val => val === '' ? undefined : val),
      workerType: z.string(),
      sendInvitation: z.boolean().optional().default(true), // Default to true for backward compatibility
    }).refine((data) => {
      // If onBehalf is true, selectedBusinessId must be provided
      if (data.onBehalf === true && !data.selectedBusinessId) {
        return false;
      }
      return true;
    }, {
      message: "selectedBusinessId is required when onBehalf is true",
    });
    
    const parsedControlFields = controlFieldsSchema.parse(req.body);
    const { workerType, onBehalf, selectedBusinessId, sendInvitation } = parsedControlFields;
    // The invitation columns are written only by the invitation service.
    const { invitationToken: _token, invitationTokenExpiresAt: _tokenExpiry, ...workerData } = req.body ?? {};
    void _token; void _tokenExpiry;
    delete workerData.workerType;
    delete workerData.onBehalf;
    delete workerData.selectedBusinessId;
    delete workerData.sendInvitation;
    
    let business;
    let targetBusinessId;
    let auditFields: { createdByUserId: any; createdOnBehalfOfBusinessId: string | null } = {
      createdByUserId: userId,
      createdOnBehalfOfBusinessId: null,
    };

    // Handle on-behalf creation for SDP internal users
    if (onBehalf && userType === 'sdp_internal') {
      if (!selectedBusinessId) {
        return res.status(400).json({ message: "Selected business ID is required when creating on behalf" });
      }
      
      const sdpRole = req.user?.sdpRole;
      
      // Super admins and admins have global access, agents must be restricted by accessibleBusinessIds
      if (sdpRole !== 'sdp_super_admin' && sdpRole !== 'sdp_admin') {
        if (!accessibleBusinessIds || !Array.isArray(accessibleBusinessIds) || accessibleBusinessIds.length === 0) {
          return res.status(403).json({ message: "Access denied: No accessible businesses configured for your account" });
        }
        
        if (!accessibleBusinessIds.includes(selectedBusinessId)) {
          return res.status(403).json({ message: "Access denied: You don't have permission to create workers for this business" });
        }
      }
      
      // Get the selected business
      business = await storage.getBusinessById(selectedBusinessId);
      if (!business) {
        return res.status(404).json({ message: "Selected business not found" });
      }
      
      targetBusinessId = business.id;
      auditFields.createdOnBehalfOfBusinessId = business.id;
      
    } else {
      if (userType === 'sdp_internal') {
        // SDP admin creating a worker without on-behalf → worker is
        // employed directly by SDP. Route them to the single SDP-owned
        // business row so every downstream join keeps working.
        business = await storage.ensureSdpOwnedBusiness();
      } else {
        // Standard creation - get business by owner
        business = await storage.getPrimaryBusinessForUser(userId);
        if (!business) {
          return res.status(404).json({ message: "Business not found" });
        }
      }
      targetBusinessId = business.id;
    }
    
    // Refuse an email that is already in use anywhere a login or a pending
    // invitation lives (users, workers, SDP and team-member invites,
    // third-party contacts). Checked here so the conflict shows up before
    // an invitation goes out, not when the person tries to sign up.
    const workerEmail = normalizeEmail(workerData.email);
    if (workerEmail) {
      const conflict = await findEmailConflict(workerEmail);
      if (conflict) {
        return res.status(409).json({ message: describeEmailConflict(conflict, workerEmail), code: "EMAIL_IN_USE" });
      }
      workerData.email = workerEmail;
    }

    let thirdPartyBusinessId = null;

    // Handle third-party worker creation
    if (workerType === 'third_party_worker') {
      const {
        thirdPartyBusinessName,
        thirdPartyContactPerson,
        thirdPartyEmail,
        thirdPartyPhone,
        thirdPartyCountryId,
        ...cleanWorkerData
      } = workerData;
      
      // Check if third-party business already exists
      let thirdPartyBusiness = await storage.getThirdPartyBusinessByDetails(
        thirdPartyBusinessName,
        thirdPartyEmail,
        targetBusinessId
      );
      
      // Create third-party business if it doesn't exist
      if (!thirdPartyBusiness) {
        thirdPartyBusiness = await storage.createThirdPartyBusiness({
          name: thirdPartyBusinessName,
          contactPerson: thirdPartyContactPerson,
          email: thirdPartyEmail,
          phone: thirdPartyPhone,
          countryId: thirdPartyCountryId,
          employingBusinessId: targetBusinessId,
        });
      }
      
      thirdPartyBusinessId = thirdPartyBusiness.id;
      
      // Update worker data for third-party worker
      const data = insertWorkerSchema.parse({
        ...cleanWorkerData,
        workerType,
        businessId: targetBusinessId,
        thirdPartyBusinessId,
        ...auditFields,
      });
      
      let worker = await storage.createWorker(data);
      
      // Invitation goes to the third-party business contact. The worker is
      // created either way; `invitationEmailSent` tells the client whether
      // the email went out so it can point at Resend Invitation.
      let invitationEmailSent: boolean | null = null;
      if (sendInvitation) {
        try {
          const result = await workerInvitations.issueInvitation(worker);
          worker = result.worker;
          invitationEmailSent = result.sent;
          if (result.sent) console.log(`Third-party worker invitation sent to ${result.to}`);
          else console.error(`Third-party worker invitation could not be sent to ${result.to}`);
        } catch (emailError: any) {
          console.error('Failed to send third-party worker invitation:', emailError?.message || emailError);
          invitationEmailSent = false;
        }
      } else {
        console.log(`Worker created without sending invitation (sendInvitation=${sendInvitation})`);
      }
      
      res.json({ worker, thirdPartyBusiness, invitationEmailSent });
    } else {
      // Handle regular employee/contractor creation
      const data = insertWorkerSchema.parse({
        ...workerData,
        workerType,
        businessId: targetBusinessId, // Explicitly override any incoming businessId
        ...auditFields,
      });
      
      let worker = await storage.createWorker(data);

      // Issue the signup link (token hash on the row, raw token in the
      // email). The worker is created either way; `invitationEmailSent`
      // tells the client whether the email went out.
      let invitationEmailSent: boolean | null = null;
      if (sendInvitation) {
        try {
          const result = await workerInvitations.issueInvitation(worker);
          worker = result.worker;
          invitationEmailSent = result.sent;
          if (result.sent) console.log(`Worker invitation email sent to ${result.to}`);
          else console.error(`Worker invitation email could not be sent to ${result.to}`);
        } catch (emailError: any) {
          console.error('Failed to send worker invitation email:', emailError?.message || emailError);
          invitationEmailSent = false;
        }
      } else {
        console.log(`Worker created without sending invitation (sendInvitation=${sendInvitation})`);
      }

      res.json({ worker, invitationEmailSent });
    }
  } catch (error: any) {
    console.error("Error creating worker:", error);
    
    // Handle Zod validation errors
    if (error instanceof z.ZodError) {
      const errorMessages = error.errors.map(err => `${err.path.join('.')}: ${err.message}`).join(', ');
      return res.status(400).json({ 
        message: "Validation error", 
        details: errorMessages
      });
    }
    
    // Handle database constraint errors
    if (error && typeof error === 'object' && 'code' in error) {
      if (pgErrorCode(error) === '23505') {
        return res.status(400).json({ message: "A worker with this email already exists" });
      }
      if (pgErrorCode(error) === '23503') {
        return res.status(400).json({ message: "Invalid business or country reference" });
      }
      if (pgErrorCode(error) === '23502') {
        return res.status(400).json({ message: "Missing required fields. Please fill in all required information." });
      }
    }
    
    res.status(400).json({ message: "Failed to create worker. Please check your information and try again." });
  }
}

// Worker profile routes
export async function getMyWorkerProfile(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const userType = req.user?.userType;
    
    // Only workers can access this endpoint
    if (userType !== 'worker') {
      return res.status(403).json({ message: "Access denied - workers only" });
    }
    
    const worker = await storage.getWorkerByUserId(userId);
    if (!worker) {
      return res.status(404).json({ message: "Worker profile not found" });
    }
    
    res.json(worker);
  } catch (error: any) {
    console.error('Error fetching worker profile:', error);
    res.status(500).json({ message: 'Failed to fetch worker profile' });
  }
}

export async function updateMyWorkerProfile(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const userType = req.user?.userType;

    // Only workers can access this endpoint
    if (userType !== 'worker') {
      return res.status(403).json({ message: "Access denied - workers only" });
    }

    const worker = await storage.getWorkerByUserId(userId);
    if (!worker) {
      return res.status(404).json({ message: "Worker profile not found" });
    }

    // Whitelisted by updateWorkerSchema; the engagement type is the employer's to change.
    const parsedProfile = updateWorkerSchema.omit({ workerType: true }).safeParse(
      // An unset dropdown is sent as ''; the enum column needs null.
      { ...(req.body ?? {}), ...(req.body?.businessStructure === '' ? { businessStructure: null } : {}) },
    );
    if (!parsedProfile.success) {
      return res.status(400).json({ message: 'Validation error', errors: parsedProfile.error.errors });
    }
    const updates: Record<string, any> = parsedProfile.data;
    // Finishing the onboarding form is the one flag the worker sets itself.
    if (req.body?.onboardingCompleted === true) updates.onboardingCompleted = true;

    // A changed email must not collide with any other login or invitation.
    if (typeof updates.email === 'string') {
      const nextEmail = normalizeEmail(updates.email);
      if (nextEmail && nextEmail !== normalizeEmail(worker.email)) {
        const conflict = await findEmailConflict(nextEmail, { excludeWorkerId: worker.id, excludeUserId: userId });
        if (conflict) {
          return res.status(409).json({ message: describeEmailConflict(conflict, nextEmail), code: "EMAIL_IN_USE" });
        }
      }
      if (nextEmail) updates.email = nextEmail;
    }

    // Auto-derive completion flags from the merged record
    const merged: any = { ...worker, ...updates };
    const nonEmpty = (v: any) => v !== null && v !== undefined && String(v).trim() !== '';

    if (nonEmpty(merged.firstName) && nonEmpty(merged.lastName) && nonEmpty(merged.email)
        && nonEmpty(merged.phoneNumber) && nonEmpty(merged.dateOfBirth)
        && nonEmpty(merged.streetAddress) && nonEmpty(merged.suburb)
        && nonEmpty(merged.state) && nonEmpty(merged.postcode)) {
      updates.personalDetailsCompleted = true;
    }

    if (nonEmpty(merged.accountName) && nonEmpty(merged.bankName) && nonEmpty(merged.accountNumber)) {
      updates.bankDetailsCompleted = true;
    }

    if (merged.workerType === 'contractor' && nonEmpty(merged.businessStructure)) {
      updates.businessDetailsCompleted = true;
    }

    const updatedWorker = await storage.updateWorkerProfile(worker.id, updates);
    res.json(updatedWorker);
  } catch (error: any) {
    console.error('Error updating worker profile:', error);
    res.status(500).json({ message: 'Failed to update worker profile' });
  }
}

// Admin endpoint to update any worker by ID.
//
// Wire-level shape is enforced by `updateWorkerSchema` — the client can
// only send business-editable columns; system columns (ids, tokens,
// *Completed flags, audit) are dropped. Business users can still hit
// this route but only for workers on their own business; the field
// surface they see in the UI is narrower — the schema does not enforce
// that today (matching prior behaviour).
//
// On success we (a) log every changed field to `worker_change_log`,
// (b) email the worker a summary with sensitive values masked to last 4.
export async function updateWorker(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const { id: workerId } = req.params;

    const worker = await storage.getWorkerById(workerId);
    if (!worker) {
      return res.status(404).json({ message: "Worker not found" });
    }

    // The worker's home business or SDP (agents: assigned businesses only).
    if (!(await canAccessWorker(req.user, worker, 'edit'))) {
      return res.status(403).json({ message: "Access denied - can only update your own workers" });
    }

    // Whitelist the incoming shape. Anything not in the schema is dropped.
    let updates: Record<string, any>;
    try {
      updates = updateWorkerSchema.parse(req.body) as Record<string, any>;
    } catch (e: any) {
      if (e instanceof z.ZodError) {
        return res.status(400).json({ message: 'Validation error', errors: e.errors });
      }
      throw e;
    }

    // workerType guard: can't switch engagement type while live contracts exist.
    if (
      'workerType' in updates &&
      updates.workerType !== worker.workerType &&
      (await storage.hasLiveContractForWorker(workerId))
    ) {
      return res.status(409).json({
        message: 'Cannot change engagement type while this worker has active contracts. End or terminate them first.',
        code: 'WORKER_TYPE_LOCKED',
      });
    }

    // A changed email must not collide with any other login or invitation
    // (the signup step would refuse it later, after the invite went out).
    const nextEmail = typeof updates.email === 'string' ? normalizeEmail(updates.email) : null;
    const emailChanged = !!nextEmail && nextEmail !== normalizeEmail(worker.email);
    if (emailChanged) {
      const conflict = await findEmailConflict(nextEmail!, { excludeWorkerId: workerId, excludeUserId: worker.userId });
      if (conflict) {
        return res.status(409).json({ message: describeEmailConflict(conflict, nextEmail!), code: "EMAIL_IN_USE" });
      }
    }
    if (nextEmail) updates.email = nextEmail;

    let updatedWorker = await storage.updateWorkerProfile(workerId, updates);

    // The invitation went to the old address. When the worker has not signed
    // up yet, send a fresh link to the new address at once; the old link
    // stops working. `resent: false` means the email could not be sent.
    let invitation: { resent: boolean; to: string } | null = null;
    if (emailChanged && !worker.userId && worker.invitationSent) {
      try {
        const result = await workerInvitations.issueInvitation(updatedWorker);
        updatedWorker = result.worker;
        invitation = { resent: result.sent, to: result.to };
        if (result.sent) console.log(`Worker invitation re-sent to ${result.to} after an email change`);
        else console.error(`Worker invitation could not be re-sent to ${result.to} after an email change`);
      } catch (inviteErr: any) {
        console.error('Failed to re-send worker invitation after email change:', inviteErr?.message || inviteErr);
        invitation = { resent: false, to: updatedWorker.email };
      }
    }

    // Change log + email — best-effort; failures here do not roll the
    // write back. Skip both when nothing actually changed. The "profile
    // updated" notice is skipped when an invitation was just sent to the
    // new address: that email is the relevant one.
    try {
      const changes = diffWorkerFields(worker as any, updates);
      if (changes.length > 0) {
        await logWorkerChanges({
          workerId,
          before: worker as any,
          after: updates,
          changedBy: userId ?? null,
        });

        try {
          const actor = await storage.getUser(userId);
          const changedByName = actor
            ? `${actor.firstName ?? ''} ${actor.lastName ?? ''}`.trim() || actor.email || 'an administrator'
            : 'an administrator';
          const notifyChanges = changes.map((c) => ({
            label: c.label,
            oldValueDisplay: c.sensitive ? maskSensitive(c.oldValue) : (c.oldValue ?? '—'),
            newValueDisplay: c.sensitive ? maskSensitive(c.newValue) : (c.newValue ?? '—'),
          }));
          if (updatedWorker.email && !invitation) {
            await emailService.sendWorkerDetailsUpdatedEmail({
              to: updatedWorker.email,
              workerName: `${updatedWorker.firstName ?? ''} ${updatedWorker.lastName ?? ''}`.trim() || 'there',
              changedByName,
              changes: notifyChanges,
            });
          }
        } catch (emailErr: any) {
          console.error('Failed to send worker profile-updated email:', emailErr?.message || emailErr);
        }
      }
    } catch (logErr: any) {
      console.error('Failed to write worker change-log:', logErr?.message || logErr);
    }

    res.json({ ...updatedWorker, invitation });
  } catch (error: any) {
    console.error('Error updating worker:', error);
    res.status(500).json({ message: 'Failed to update worker' });
  }
}

// Lightweight status flags for the workforce details modal (currently just
// the "live contracts" boolean used to gate engagement-type changes). Kept
// separate from the list endpoint so the list query stays cheap.
export async function getWorkerLockStatus(req: any, res: Response) {
  try {
    const { id: workerId } = req.params;

    const worker = await storage.getWorkerById(workerId);
    if (!worker) return res.status(404).json({ message: 'Worker not found' });

    // Home business, a business the worker is shared with (read-only), or SDP.
    if (!(await canAccessWorker(req.user, worker, 'use'))) {
      return res.status(403).json({ message: "Access denied" });
    }

    const hasLiveContracts = await storage.hasLiveContractForWorker(workerId);
    res.json({ hasLiveContracts });
  } catch (error: any) {
    console.error('Error fetching worker lock status:', error?.message || error);
    res.status(500).json({ message: 'Failed to fetch worker lock status' });
  }
}

// Change history for a worker. Same tenant guard as the PATCH above.
export async function getWorkerChangeLog(req: any, res: Response) {
  try {
    const { id: workerId } = req.params;
    const limit = Math.min(parseInt(String(req.query.limit ?? '100'), 10) || 100, 500);

    const worker = await storage.getWorkerById(workerId);
    if (!worker) return res.status(404).json({ message: 'Worker not found' });

    // Home business, a business the worker is shared with (read-only), or SDP.
    if (!(await canAccessWorker(req.user, worker, 'use'))) {
      return res.status(403).json({ message: "Access denied" });
    }

    const rows = await drizzleDb
      .select({
        id: workerChangeLog.id,
        fieldName: workerChangeLog.fieldName,
        oldValue: workerChangeLog.oldValue,
        newValue: workerChangeLog.newValue,
        changedAt: workerChangeLog.changedAt,
        changedBy: workerChangeLog.changedBy,
        actorFirstName: usersTable.firstName,
        actorLastName: usersTable.lastName,
        actorEmail: usersTable.email,
      })
      .from(workerChangeLog)
      .leftJoin(usersTable, drizzleEq(workerChangeLog.changedBy, usersTable.id))
      .where(drizzleEq(workerChangeLog.workerId, workerId))
      .orderBy(desc(workerChangeLog.changedAt))
      .limit(limit);

    const labelByKey = new Map(TRACKED_WORKER_FIELDS.map((f) => [f.key, f]));
    const enriched = rows.map((r) => {
      const meta = labelByKey.get(r.fieldName);
      const sensitive = !!meta?.sensitive;
      return {
        id: r.id,
        fieldName: r.fieldName,
        label: meta?.label ?? r.fieldName,
        oldValueDisplay: sensitive ? maskSensitive(r.oldValue) : (r.oldValue ?? '—'),
        newValueDisplay: sensitive ? maskSensitive(r.newValue) : (r.newValue ?? '—'),
        changedAt: r.changedAt,
        changedByName:
          r.actorFirstName || r.actorLastName
            ? `${r.actorFirstName ?? ''} ${r.actorLastName ?? ''}`.trim()
            : r.actorEmail || 'System',
      };
    });

    res.json(enriched);
  } catch (error: any) {
    console.error('Error fetching worker change log:', error?.message || error);
    res.status(500).json({ message: 'Failed to fetch worker change log' });
  }
}

// Unlink a shared worker (SDP-direct) from a customer business. SDP-only.
// Blocks the unlink while live contracts under that business exist.
export async function unlinkWorkerFromBusiness(req: any, res: Response) {
  try {
    const userType = req.user?.userType;
    const { id: workerId } = req.params;
    const { businessId } = req.body ?? {};

    if (userType !== 'sdp_internal') {
      return res.status(403).json({ message: 'Only SDP admins can unlink shared workers' });
    }
    if (!businessId || typeof businessId !== 'string') {
      return res.status(400).json({ message: 'businessId is required in the request body' });
    }

    if (!sdpCanAccessAny(req.user, businessId)) return res.status(403).json({ message: "This business is outside your access." });

    const worker = await storage.getWorkerById(workerId);
    if (!worker) return res.status(404).json({ message: 'Worker not found' });

    const liveContracts = await storage.getLiveContractsForWorkerAndBusiness(workerId, businessId);
    if (liveContracts.length > 0) {
      return res.status(409).json({
        code: 'HAS_LIVE_CONTRACTS',
        message: `Cannot unlink — worker has ${liveContracts.length} active contract(s) with this business. End the contracts first.`,
      });
    }

    await deactivateAssociation(workerId, businessId);
    res.json({ ok: true });
  } catch (error: any) {
    console.error('Error unlinking worker from business:', error?.message || error);
    res.status(500).json({ message: 'Failed to unlink worker from business' });
  }
}

// Resend worker invitation email
export async function resendWorkerInvitation(req: any, res: Response) {
  try {
    const { id: workerId } = req.params;

    const worker = await storage.getWorkerById(workerId);
    if (!worker) {
      return res.status(404).json({ message: "Worker not found" });
    }

    if (!(await canAccessWorker(req.user, worker, 'edit'))) {
      return res.status(403).json({ message: "Access denied - can only resend invitations for your own workers" });
    }

    // The worker may already have signed up — in that case the invite-token
    // flow is over and there is nothing to resend.
    if (worker.userId) {
      return res.status(400).json({ message: "This worker has already accepted their invitation and signed up." });
    }

    // Fresh token + 72 h expiry, persisted before the email goes out; the
    // service restores the previous token when the send fails, so the
    // link the person already has keeps working (see modules/workforce/invitations.ts).
    let result;
    try {
      result = await workerInvitations.issueInvitation(worker);
    } catch (error: any) {
      console.error('Error issuing worker invitation:', error?.message || error);
      return res.status(500).json({ message: 'Failed to resend invitation' });
    }
    if (!result.sent) {
      return res.status(502).json({
        message: 'Could not send the invitation email. The previous link, if any, still works.',
        code: 'EMAIL_SEND_FAILED',
      });
    }
    console.log(`Worker invitation resent to ${result.to}`);
    res.json({ message: `Invitation email sent to ${result.to}`, worker: result.worker, expiresAt: result.expiresAt });
  } catch (error: any) {
    console.error('Error resending invitation:', error?.message || error);
    res.status(500).json({ message: 'Failed to resend invitation' });
  }
}
