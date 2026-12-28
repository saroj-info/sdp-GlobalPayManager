/** Invoices a worker (contractor) sends to a business. */
import { insertInvoiceSchema, invoiceStatusEnum, type Business, type Worker } from "@shared/schema";
import { logError } from "../../lib/logger";
import { emailService } from "../../emailService";
import { sdpCanAccessAny } from "../../lib/agentScope";
import { pick } from "../../lib/fields";
import { fail, ok, type Result } from "../../lib/result";
import { storage } from "../../storage";
import { loadInvoiceTimesheets } from "../timesheetApproval";
import { isWorkerLinkedToBusiness } from "../workforce/associations";

// Invoice routes
export async function listInvoices({ actor }: { actor: any }): Promise<Result> {
  const userId = actor?.id;
  const user = await storage.getUser(userId);
  
  if (!user) {
    return fail(404, { message: 'User not found' });
  }

  let invoices: any[] = [];
  if (actor.userType === 'sdp_internal') {
    invoices = (await storage.getAllInvoices()).filter((inv: any) => sdpCanAccessAny(actor, inv.businessId));
  } else if (actor.userType === 'business_user') {
    const business = await storage.getPrimaryBusinessForUser(userId);
    if (!business) {
      return fail(404, { message: 'Business not found' });
    }
    invoices = await storage.getInvoicesByBusiness(business.id);
  } else if (actor.userType === 'worker') {
    const worker = await storage.getWorkerByUserId(userId);
    if (!worker) {
      return fail(404, { message: 'Worker profile not found' });
    }
    if (worker.workerType !== 'contractor') {
      return fail(403, { message: 'Only contractors can access invoices' });
    }
    invoices = await storage.getInvoicesByContractor(worker.id);
  } else {
    return fail(403, { message: 'Access denied' });
  }

  // Enrich each invoice with the linked contract (job title, role, dates) and timesheet
  // (period dates, hours/days) so the UI can show what work the invoice represents.
  const enriched = await Promise.all(invoices.map(async (inv: any) => {
    let contract: any = null;
    if (inv.contractId) {
      try {
        const c: any = await storage.getContractById(inv.contractId);
        if (c) {
          let title = c.customRoleTitle || '';
          if (!title && c.roleTitleId) {
            try {
              const rt = await storage.getRoleTitle(c.roleTitleId);
              title = rt?.title || '';
            } catch {}
          }
          contract = {
            id: c.id,
            contractName: c.contractName || null,
            jobTitle: title || c.jobDescription || '',
            rateType: c.rateType,
            rate: c.rate,
            currency: c.currency,
            startDate: c.startDate,
            endDate: c.endDate,
          };
        }
      } catch {}
    }
    const { timesheet } = await loadInvoiceTimesheets(inv);
    return { ...inv, contract, timesheet };
  }));

  return ok(enriched);
}

export async function createInvoice({ actor, body }: { actor: any; body: any }): Promise<Result> {
  const userId = actor?.id;
  const user = await storage.getUser(userId);
  
  if (!user) {
    return fail(403, { message: 'Unauthorized' });
  }

  let contractorId: string;
  let businessId: string;
  let invoiceWorker: Worker;

  // Worker users creating their own invoices
  if (actor.userType === 'worker') {
    const worker = await storage.getWorkerByUserId(userId);
    if (!worker || worker.workerType !== 'contractor') {
      return fail(403, { message: 'Only contractors can create invoices' });
    }
    contractorId = worker.id;
    invoiceWorker = worker;
    businessId = body.businessId;
    
    if (!businessId) {
      return fail(400, { message: 'Business ID is required' });
    }
  } 
  // Business users creating invoices for their third-party workers
  else if (actor.userType === 'business_user' || actor.userType === 'sdp_internal') {
    contractorId = body.contractorId;
    businessId = body.businessId;
    
    if (!contractorId) {
      return fail(400, { message: 'Contractor ID is required for business users' });
    }
    
    if (!businessId) {
      return fail(400, { message: 'Business ID is required' });
    }

    // Verify the worker exists and is a third-party worker
    const worker = await storage.getWorkerById(contractorId);
    if (!worker) {
      return fail(404, { message: 'Worker not found' });
    }
    invoiceWorker = worker;
    if (actor.userType === 'sdp_internal' && !sdpCanAccessAny(actor, businessId)) {
      return fail(403, { message: "This business is outside your access." });
    }

    // Verify business user has access to this worker — own worker OR a
    // worker shared into this business via an active association.
    if (actor.userType === 'business_user') {
      const businesses = await storage.getBusinessesForUser(userId);
      const isOwnerOfTarget = businesses.some((b: Business) => b.id === businessId);
      if (!isOwnerOfTarget) {
        return fail(403, { message: 'You do not have access to create invoices for this worker' });
      }
      const linked = worker.businessId === businessId
        || await isWorkerLinkedToBusiness(worker.id, businessId);
      if (!linked) {
        return fail(403, { message: 'You do not have access to create invoices for this worker' });
      }
    }
  } else {
    return fail(403, { message: 'Unauthorized to create invoices' });
  }

  // The business, contract and timesheet named must all be this worker's.
  const workerContracts = await storage.getContractsByWorker(contractorId);
  const { contractId, timesheetId } = body;
  const timesheet = timesheetId ? await storage.getTimesheetById(timesheetId) : null;
  const linkedToBusiness = invoiceWorker.businessId === businessId
    || workerContracts.some((c: any) => c.businessId === businessId)
    || await isWorkerLinkedToBusiness(contractorId, businessId);
  const contractOk = !contractId || workerContracts.some((c: any) => c.id === contractId && c.businessId === businessId);
  const timesheetOk = !timesheetId || (timesheet?.workerId === contractorId && timesheet?.businessId === businessId);
  if (!linkedToBusiness || !contractOk || !timesheetOk) {
    return fail(403, { message: 'The business, contract or timesheet does not belong to this worker' });
  }

  const data = insertInvoiceSchema.parse({
    ...pick(body, [
      'invoiceNumber', 'invoiceDate', 'dueDate', 'periodStart', 'periodEnd', 'description', 'hoursWorked', 'hourlyRate',
      'subtotal', 'taxAmount', 'totalAmount', 'currency', 'notes', 'contractId', 'timesheetId',
    ]),
    // Approval and payment go through PATCH /api/invoices/:id/status.
    status: body.status === 'submitted' ? 'submitted' : 'draft',
    contractorId,
    businessId,
  });

  const invoice = await storage.createInvoice(data);
  return ok(invoice);
}

export async function createInvoiceFromTimesheet({ actor, params, body }: { actor: any; params: Record<string, string>; body: any }): Promise<Result> {
  const userId = actor?.id;
  const user = await storage.getUser(userId);
  const { timesheetId } = params;
  
  if (!user || actor.userType !== 'worker') {
    return fail(403, { message: 'Only worker users can create invoices from timesheets' });
  }

  const worker = await storage.getWorkerByUserId(userId);
  if (!worker || worker.workerType !== 'contractor') {
    return fail(403, { message: 'Only contractors can create invoices' });
  }

  const timesheet = await storage.getTimesheetById(timesheetId);
  if (!timesheet || timesheet.workerId !== worker.id) {
    return fail(404, { message: 'Timesheet not found' });
  }

  // Amounts, business and status always come from the timesheet.
  const invoice = await storage.createInvoiceFromTimesheet(timesheetId, pick(body, ['currency', 'notes']));
  return ok(invoice);
}

export async function updateInvoiceStatus({ params, body, actor }: { params: Record<string, string>; body: any; actor: any }): Promise<Result> {
  const { id } = params;
  const { status, rejectionReason } = body;
  const userId = actor?.id;
  const user = await storage.getUser(userId);

  if (!(invoiceStatusEnum.enumValues as readonly string[]).includes(status)) {
    return fail(400, { message: 'Invalid status' });
  }

  if (!user) {
    return fail(403, { message: 'Access denied' });
  }

  // Get invoice details before updating for email purposes
  const invoice = await storage.getInvoiceById(id);
  if (!invoice) {
    return fail(404, { message: 'Invoice not found' });
  }

  // Workers may only flip their OWN draft invoice to "submitted" (i.e. send for approval).
  // Anything else (approve/reject/paid) stays restricted to business / SDP users.
  if (actor.userType === 'worker') {
    const worker = await storage.getWorkerByUserId(userId);
    const isOwn = !!worker && worker.id === invoice.contractorId;
    const isSendForApproval = invoice.status === 'draft' && status === 'submitted';
    if (!isOwn || !isSendForApproval) {
      return fail(403, { message: 'Workers can only submit their own draft invoices' });
    }
  } else if (actor.userType === 'business_user') {
    const business = await storage.getPrimaryBusinessForUser(userId);
    if (!business || business.id !== invoice.businessId) {
      return fail(403, { message: 'This invoice belongs to another business' });
    }
  } else if (!sdpCanAccessAny(actor, invoice.businessId)) {
    return fail(403, { message: 'Access denied' });
  }

  await storage.updateInvoiceStatus(id, status, userId);

  // Send email notifications based on status change
  try {
    const contractor = await storage.getWorkerById(invoice.contractorId);
    if (contractor?.email) {
      const workerName = `${contractor.firstName} ${contractor.lastName}`;
      
      if (status === 'approved') {
        const amount = `${invoice.currency} ${parseFloat(invoice.totalAmount).toFixed(2)}`;
        await emailService.sendInvoiceApprovedEmail(
          contractor.email,
          workerName,
          invoice.invoiceNumber,
          amount
        );
      } else if (status === 'rejected' && rejectionReason) {
        await emailService.sendInvoiceRejectedEmail(
          contractor.email,
          workerName,
          invoice.invoiceNumber,
          rejectionReason
        );
      }
    }
  } catch (emailError: any) {
    logError("Failed to send invoice status email", emailError);
    // Don't fail the request if email fails
  }

  return ok({ message: 'Invoice status updated successfully' });
}
