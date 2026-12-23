/** Timesheets: list, create, edit, submit and delete. */
import type { Response } from "express";
import { z } from "zod";
import { emailService, getEmailBaseUrl } from "../../emailService";
import { sdpCanAccessAny } from "../../lib/agentScope";
import { storage } from "../../storage";
import { issueApprovalToken, summarizeForApprover } from "../timesheet-approval";
import { isTimesheetEditable, resolveTimesheetAccess } from "./authorize";

// Timesheet routes
export async function listAllTimesheets(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const userType = req.user?.userType;

    // Helper to attach the contract's approver role, identifying info and customerBusinessId
    // so the UI can both gate action buttons and show which contract a timesheet belongs to.
    // Hoisted above the worker branch so worker timesheets also get the contract name etc.
    const attachContractMeta = async (ts: any) => {
      if (!ts.contractId) {
        return ts;
      }
      try {
        const c: any = await storage.getContractById(ts.contractId);
        // Resolve role title text so the UI doesn't have to look it up — gives us a third
        // fallback when neither contractName nor customRoleTitle is set on the contract.
        let roleTitleText: string | null = null;
        if (c?.roleTitleId) {
          try {
            const rt: any = await storage.getRoleTitle(c.roleTitleId);
            roleTitleText = rt?.title || null;
          } catch {}
        }
        return {
          ...ts,
          timesheetApproverRole: c?.timesheetApproverRole || null,
          contractEmployingBusinessId: c?.businessId || null,
          contractCustomerBusinessId: c?.customerBusinessId || null,
          contractName: c?.contractName || null,
          contractCustomRoleTitle: c?.customRoleTitle || null,
          contractRoleTitleId: c?.roleTitleId || null,
          contractRoleTitle: roleTitleText,
          contractStartDate: c?.startDate || null,
          contractEndDate: c?.endDate || null,
          contractRateType: c?.rateType || null,
          // Full contract object so consumers (e.g. Create Consolidated Invoice
          // modal) can read rate/rateType/currency directly without a second fetch.
          contract: c
            ? {
                id: c.id,
                contractName: c.contractName,
                customRoleTitle: c.customRoleTitle,
                roleTitleId: c.roleTitleId,
                rate: c.rate,
                rateType: c.rateType,
                currency: c.currency,
                customerBillingRate: userType === 'worker' || (userType === 'business_user' && !c.isForClient) ? null : c.customerBillingRate,
                customerBillingRateType: c.customerBillingRateType,
                customerCurrency: userType === 'worker' ? null : c.customerCurrency,
                isForClient: c.isForClient,
                businessId: c.businessId,
                customerBusinessId: c.customerBusinessId,
                startDate: c.startDate,
                endDate: c.endDate,
              }
            : null,
        };
      } catch {
        return ts;
      }
    };

    if (userType === 'worker') {
      // Workers see their own timesheets
      const worker = await storage.getWorkerByUserId(userId);
      if (!worker) {
        return res.status(404).json({ message: "Worker profile not found" });
      }
      const timesheets = await storage.getTimesheetsByWorker(worker.id);

      // Tag each timesheet with `hasInvoice` so the worker's "create invoice" picker can
      // hide timesheets that are already covered by:
      //   1. a contractor invoice (legacy `invoices` table — direct timesheetId)
      //   2. an SDP-side invoice with a direct timesheetId column reference
      //   3. an SDP-side consolidated invoice that links to the timesheet via the
      //      `sdp_invoice_timesheets` junction table.
      const [contractorInvoices, allSdpInvoices] = await Promise.all([
        storage.getInvoicesByContractor(worker.id),
        storage.getAllSdpInvoices(),
      ]);
      const timesheetIdsWithInvoice = new Set<string>();

      // (1) Legacy contractor invoices.
      contractorInvoices.forEach((i: any) => { if (i.timesheetId) timesheetIdsWithInvoice.add(i.timesheetId); });

      // (2) SDP invoices linked directly via timesheetId, scoped to this worker.
      const workerSdpInvoiceIds: string[] = [];
      allSdpInvoices.forEach((i: any) => {
        if (i.workerId === worker.id) {
          workerSdpInvoiceIds.push(i.id);
          if (i.timesheetId) timesheetIdsWithInvoice.add(i.timesheetId);
        }
      });

      // (3) SDP invoices linked via the junction table (consolidated invoices) — fetch the
      //     timesheet IDs for every worker-scoped SDP invoice and add them to the set.
      if (workerSdpInvoiceIds.length > 0) {
        const junctionResults = await Promise.all(
          workerSdpInvoiceIds.map((invId) => storage.getSdpInvoiceTimesheets(invId).catch(() => []))
        );
        junctionResults.forEach((rows) => {
          rows.forEach((r: any) => { if (r.timesheetId) timesheetIdsWithInvoice.add(r.timesheetId); });
        });
      }

      // Enrich each timesheet with contract metadata (contractName, role, dates, approver role)
      // so the worker's timesheet cards can show which contract each timesheet belongs to.
      const timesheetsWithFlag = await Promise.all(
        timesheets.map((t: any) => attachContractMeta({
          ...t,
          hasInvoice: timesheetIdsWithInvoice.has(t.id),
        }))
      );
      res.json(timesheetsWithFlag);
      return;
    }

    if (userType === 'sdp_internal') {
      // SDP internal users can see all timesheets; include sdpInvoiced flag
      const allTimesheets = (await storage.getAllTimesheets()).filter((ts: any) => sdpCanAccessAny(req.user, ts.businessId));
      const timesheetsWithFlag = await Promise.all(allTimesheets.map(async (ts) => {
        const link = await storage.getTimesheetSdpInvoiceLink(ts.id);
        const sdpInvoiced = !!link && link.invoiceStatus !== 'void' && link.invoiceStatus !== 'cancelled';
        return await attachContractMeta({ ...ts, sdpInvoiced });
      }));
      res.json(timesheetsWithFlag);
      return;
    }

    const business = await storage.getPrimaryBusinessForUser(userId);

    if (!business) {
      return res.status(404).json({ message: "Business not found" });
    }

    // Get own timesheets (workers on contracts where this business is the employer)
    const ownTimesheets = await storage.getTimesheetsByBusiness(business.id);
    const ownTimesheetsWithFlag = await Promise.all(ownTimesheets.map(t => attachContractMeta({ ...t, isProvided: false, providedByBusinessName: null })));

    // Also get timesheets for workers provided TO this business by other businesses
    // (contracts where this business is the customerBusinessId — host client scenario)
    const providedTimesheets = await storage.getTimesheetsByCustomerBusiness(business.id);
    const providedTimesheetsWithFlag = await Promise.all(providedTimesheets.map(t => attachContractMeta({ ...t, isProvided: true })));

    res.json([...ownTimesheetsWithFlag, ...providedTimesheetsWithFlag]);
  } catch (error: any) {
    console.error("Error fetching timesheets:", error);
    res.status(500).json({ message: "Failed to fetch timesheets" });
  }
}

export async function createTimesheet(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const userType = req.user?.userType;
    
    if (userType === 'worker') {
      // Workers can create their own timesheets — but only against signed contracts.
      const worker = await storage.getWorkerByUserId(userId);
      if (!worker) {
        return res.status(404).json({ message: "Worker profile not found" });
      }

      const contracts = await storage.getContractsByWorker(worker.id);
      const { contractId: requestedContractId } = req.body || {};
      const candidates = requestedContractId
        ? contracts.filter(c => c.id === requestedContractId)
        : contracts.filter(c => c.status === 'active');
      const activeContract = candidates.find(c => c.status === 'active' && !!c.signedAt);

      if (!activeContract) {
        // Surface the right reason: unsigned vs missing-active.
        const hasUnsignedActive = candidates.some(c => c.status === 'active' && !c.signedAt);
        if (hasUnsignedActive) {
          return res.status(400).json({ message: "Cannot create a timesheet yet: the worker has not signed or acknowledged this contract." });
        }
        return res.status(400).json({ message: "No active signed or acknowledged contract found for worker" });
      }

      const timesheetData = {
        ...req.body,
        contractId: activeContract.id,
        workerId: worker.id,
        // Timesheet ownership follows the CONTRACT, not the worker's home
        // business. Critical for shared workers: an SDP-direct worker on
        // a customer's on-behalf contract lands the timesheet under the
        // customer's tenant, not SDP's, so the customer's list and their
        // approver actually see it.
        businessId: activeContract.businessId,
        createdBy: userId,
      };

      const timesheet = await storage.createTimesheetWithEntries(timesheetData);
      res.json(timesheet);
    } else if (userType === 'sdp_internal' || userType === 'business_user') {
      // SDP internal and business users can create timesheets on behalf of workers
      const { workerId, contractId } = req.body;

      // Validate required fields
      if (!workerId || !contractId) {
        return res.status(400).json({ message: "workerId and contractId are required" });
      }

      // Get the worker and verify access
      const worker = await storage.getWorkerById(workerId);
      if (!worker) {
        return res.status(404).json({ message: "Worker not found" });
      }

      // Load the contract up front — auth AND businessId derivation both
      // key off contract.businessId (see comment on the worker path).
      const contract = await storage.getContractById(contractId);
      if (!contract) {
        return res.status(404).json({ message: "Contract not found" });
      }

      if (contract.workerId !== workerId) {
        return res.status(400).json({ message: "Contract does not belong to the specified worker" });
      }

      // Business users can only create timesheets for contracts they can
      // act on. Compare against contract.businessId, not worker.businessId —
      // shared workers have contracts under multiple businesses.
      if (userType === 'business_user') {
        const accessibleBusinessIds = req.user?.accessibleBusinessIds || [];
        const ownedBusiness = await storage.getPrimaryBusinessForUser(userId);
        const hasAccess = (ownedBusiness && ownedBusiness.id === contract.businessId) ||
                         accessibleBusinessIds.includes(contract.businessId);

        if (!hasAccess) {
          return res.status(403).json({ message: "Unauthorized to create timesheets for this worker" });
        }
      }

      if (userType === 'sdp_internal' && !sdpCanAccessAny(req.user, contract.businessId)) {
        return res.status(403).json({ message: "This business is outside your access." });
      }

      if (!contract.requiresTimesheet) {
        return res.status(400).json({ message: "Contract does not require timesheets" });
      }

      if (!contract.signedAt) {
        return res.status(400).json({ message: "Cannot create a timesheet yet: the worker has not signed or acknowledged this contract." });
      }

      const timesheetData = {
        ...req.body,
        businessId: contract.businessId,
        createdBy: userId,
      };

      const timesheet = await storage.createTimesheetWithEntries(timesheetData);
      res.json(timesheet);
    } else {
      return res.status(403).json({ message: "Unauthorized to create timesheets" });
    }
  } catch (error: any) {
    console.error("Error creating timesheet:", error);
    res.status(400).json({ message: "Failed to create timesheet" });
  }
}

// Convenient endpoint for workers to submit timesheets
export async function submitTimesheet(req: any, res: Response) {
  try {
    const { id } = req.params;
    const userId = req.user?.id;

    // Who may submit, and from which state: the worker, the employing
    // business or SDP; only a draft or a rejected timesheet, with entries.
    const current = await storage.getTimesheetById(id);
    if (!current) return res.status(404).json({ message: "Timesheet not found" });
    const access = await resolveTimesheetAccess(req.user, current, 'manage');
    if (!access.allowed) return res.status(access.status).json({ message: access.message });
    if (!isTimesheetEditable(current.status)) {
      return res.status(409).json({
        code: 'TIMESHEET_NOT_SUBMITTABLE',
        message: current.status === 'submitted'
          ? "This timesheet has already been submitted and is awaiting approval."
          : "An approved timesheet cannot be submitted again.",
      });
    }
    if (!current.entries || current.entries.length === 0) {
      return res.status(400).json({ code: 'TIMESHEET_EMPTY', message: "Log at least one entry before submitting." });
    }

    await storage.updateTimesheetStatus(id, 'submitted', userId);

    // Notify the approver (business / host client) by email so they don't have to poll the UI.
    // Failures here MUST NOT roll back the submission — it's a notification, not a contract.
    try {
      const ts: any = await storage.getTimesheetById(id);
      if (ts) {
        const contract: any = ts.contractId ? await storage.getContractById(ts.contractId) : null;
        const worker: any = ts.workerId ? await storage.getWorkerById(ts.workerId) : null;
        const workerName = worker ? `${worker.firstName || ''} ${worker.lastName || ''}`.trim() : 'A worker';

        // Resolve who should approve this contract's timesheets and find their email.
        const approverRole: string | null = contract?.timesheetApproverRole || null;
        let approverEmail: string | null = null;
        let approverName = 'Approver';
        if (contract) {
          if (approverRole === 'host_client' && contract.customerBusinessId) {
            const hc: any = await storage.getBusinessById(contract.customerBusinessId);
            approverEmail = hc?.contactEmail || null;
            approverName = hc?.contactName || hc?.name || 'Host Client';
          } else if (approverRole === 'sdp') {
            // SDP-approved timesheets — defer to the contract's createdByUserId as a sensible fallback.
            if (contract.createdByUserId) {
              const sdpUser: any = await storage.getUser(contract.createdByUserId);
              approverEmail = sdpUser?.email || null;
              approverName = sdpUser?.firstName || 'SDP Team';
            }
          } else {
            // 'business' or legacy default — email the employing business owner.
            const biz: any = contract.businessId ? await storage.getBusinessById(contract.businessId) : null;
            if (biz) {
              approverName = biz.contactName || biz.name || 'Approver';
              if (biz.contactEmail) {
                approverEmail = biz.contactEmail;
              } else if (biz.ownerId) {
                const ownerUser: any = await storage.getUser(biz.ownerId);
                approverEmail = ownerUser?.email || null;
                if (!approverName || approverName === 'Approver') {
                  approverName = ownerUser?.firstName || biz.name || 'Approver';
                }
              }
            }
          }
        }

        if (approverEmail) {
          const contractLabel = contract?.contractName
            || contract?.customRoleTitle
            || (contract?.roleTitleId ? (await storage.getRoleTitle(contract.roleTitleId).catch(() => null))?.title : '')
            || 'Contract';

          const baseUrl = getEmailBaseUrl();
          // Deep link to this timesheet. A visitor who is not signed in is sent to
          // /login?redirect=… by AuthenticatedLayout and lands back here afterwards.
          const reviewLink = `${baseUrl}/timesheets?open=${id}`;

          // Every day of the period (weekends included) for the email body.
          const summary = summarizeForApprover(ts, contract, worker);

          // Single-use approve / reject links (modules/timesheet-approval/tokens.ts), issued
          // BEFORE the send: a failed email leaves a harmless token behind, and a failed token
          // (for example the table not pushed yet) must not cost the approver the email itself.
          let approveLink: string | undefined;
          let rejectLink: string | undefined;
          let linksExpireAt: Date | undefined;
          try {
            const approverUser = await storage.getUserByEmail(approverEmail);
            const issued = await issueApprovalToken({
              timesheetId: id,
              approverEmail,
              approverUserId: approverUser?.id ?? null,
              approverRole: approverRole || 'business',
              submittedAt: ts.submittedAt ?? null,
            });
            approveLink = `${baseUrl}/timesheet-approval/${issued.rawToken}?action=approve`;
            rejectLink = `${baseUrl}/timesheet-approval/${issued.rawToken}?action=reject`;
            linksExpireAt = issued.expiresAt;
          } catch (tokenError: any) {
            console.error('[timesheet-submit] could not issue an approval link, sending the review link only:', tokenError?.message || tokenError);
          }

          const sent = await emailService.sendTimesheetSubmittedEmail({
            to: approverEmail,
            approverName,
            workerName,
            contractLabel,
            periodStart: ts.periodStart,
            periodEnd: ts.periodEnd,
            totalLabel: summary.totals.label,
            reviewLink,
            rows: summary.rows,
            approveLink,
            rejectLink,
            linksExpireAt,
          });
          console.log(`[timesheet-submit] approval email ${sent ? 'sent' : 'NOT sent'} to ${approverEmail} (${approverRole || 'business'}) for timesheet ${id}`);
        } else {
          console.warn(`[timesheet-submit] no approver email resolved for timesheet ${id} (approverRole=${approverRole}). Skipping notification.`);
        }
      }
    } catch (notifyError: any) {
      console.error('[timesheet-submit] failed to send approver notification:', notifyError?.message || notifyError);
    }

    res.json({ message: "Timesheet submitted for approval" });
  } catch (error: any) {
    console.error("Error submitting timesheet:", error);
    res.status(400).json({ message: "Failed to submit timesheet" });
  }
}

// Update timesheet (only draft timesheets)
// Edit a draft or rejected timesheet: period, notes and the whole entry list.
export async function updateTimesheet(req: any, res: Response) {
  try {
    const { id } = req.params;
    const timesheet = await storage.getTimesheetById(id);
    if (!timesheet) return res.status(404).json({ message: "Timesheet not found" });
    const access = await resolveTimesheetAccess(req.user, timesheet, 'manage');
    if (!access.allowed) return res.status(access.status).json({ message: access.message });
    if (!isTimesheetEditable(timesheet.status)) {
      return res.status(409).json({ code: 'TIMESHEET_NOT_EDITABLE', message: "Only draft or rejected timesheets can be edited." });
    }

    const decimalish = z.union([z.string(), z.number(), z.null()]).optional();
    const isoDay = z.string().min(1).refine((v) => !Number.isNaN(new Date(v).getTime()), 'Invalid date');
    const updateTimesheetSchema = z.object({
      periodStart: isoDay.optional(),
      periodEnd: isoDay.optional(),
      notes: z.string().nullable().optional(),
      entries: z.array(z.object({
        date: isoDay,
        hoursWorked: decimalish,
        daysWorked: decimalish,
        breakHours: decimalish,
        startTime: z.string().nullable().optional(),
        endTime: z.string().nullable().optional(),
        description: z.string().nullable().optional(),
        projectRateLineId: z.string().nullable().optional(),
      })).optional(), // unknown keys such as isPresent are stripped
    }).refine(
      (d) => !(d.periodStart && d.periodEnd) || new Date(d.periodStart) <= new Date(d.periodEnd),
      { message: 'Period end must be on or after period start', path: ['periodEnd'] },
    );

    const validated = updateTimesheetSchema.parse(req.body ?? {});
    const updated = await storage.updateTimesheet(id, validated);
    res.json(updated);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: "Invalid input", errors: error.errors });
    }
    console.error("Error updating timesheet:", error?.message ?? String(error));
    res.status(500).json({ message: "Failed to update timesheet" });
  }
}

// Delete timesheet (only draft timesheets)
export async function deleteTimesheet(req: any, res: Response) {
  try {
    const { id } = req.params;

    // Get the timesheet to verify access and status
    const timesheet = await storage.getTimesheetById(id);
    if (!timesheet) {
      return res.status(404).json({ message: "Timesheet not found" });
    }
    
    // Only draft timesheets can be deleted
    if (timesheet.status !== 'draft') {
      return res.status(400).json({ message: "Only draft timesheets can be deleted" });
    }
    
    const access = await resolveTimesheetAccess(req.user, timesheet, 'manage');
    if (!access.allowed) return res.status(access.status).json({ message: access.message });

    await storage.deleteTimesheet(id);
    res.json({ message: "Timesheet deleted successfully" });
  } catch (error: any) {
    console.error("Error deleting timesheet:", error);
    res.status(400).json({ message: "Failed to delete timesheet" });
  }
}
