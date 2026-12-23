/** Invoices a worker (contractor) sends to a business. */
import type { Response } from "express";
import { insertInvoiceSchema, invoiceStatusEnum, type Business, type Worker } from "@shared/schema";
import { emailService } from "../../emailService";
import { sdpCanAccessAny } from "../../lib/agentScope";
import { clientErrorMessage } from "../../lib/dbError";
import { pick } from "../../lib/fields";
import { storage } from "../../storage";
import { loadInvoiceTimesheets } from "../timesheet-approval";
import { isWorkerLinkedToBusiness } from "../workforce/associations";

// Invoice routes
export async function listInvoices(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const user = await storage.getUser(userId);
    
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    let invoices: any[] = [];
    if (req.user.userType === 'sdp_internal') {
      invoices = (await storage.getAllInvoices()).filter((inv: any) => sdpCanAccessAny(req.user, inv.businessId));
    } else if (req.user.userType === 'business_user') {
      const business = await storage.getPrimaryBusinessForUser(userId);
      if (!business) {
        return res.status(404).json({ message: 'Business not found' });
      }
      invoices = await storage.getInvoicesByBusiness(business.id);
    } else if (req.user.userType === 'worker') {
      const worker = await storage.getWorkerByUserId(userId);
      if (!worker) {
        return res.status(404).json({ message: 'Worker profile not found' });
      }
      if (worker.workerType !== 'contractor') {
        return res.status(403).json({ message: 'Only contractors can access invoices' });
      }
      invoices = await storage.getInvoicesByContractor(worker.id);
    } else {
      return res.status(403).json({ message: 'Access denied' });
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

    res.json(enriched);
  } catch (error: any) {
    console.error('Error fetching invoices:', error);
    res.status(500).json({ message: 'Failed to fetch invoices' });
  }
}

export async function createInvoice(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const user = await storage.getUser(userId);
    
    if (!user) {
      return res.status(403).json({ message: 'Unauthorized' });
    }

    let contractorId: string;
    let businessId: string;
    let invoiceWorker: Worker;

    // Worker users creating their own invoices
    if (req.user.userType === 'worker') {
      const worker = await storage.getWorkerByUserId(userId);
      if (!worker || worker.workerType !== 'contractor') {
        return res.status(403).json({ message: 'Only contractors can create invoices' });
      }
      contractorId = worker.id;
      invoiceWorker = worker;
      businessId = req.body.businessId;
      
      if (!businessId) {
        return res.status(400).json({ message: 'Business ID is required' });
      }
    } 
    // Business users creating invoices for their third-party workers
    else if (req.user.userType === 'business_user' || req.user.userType === 'sdp_internal') {
      contractorId = req.body.contractorId;
      businessId = req.body.businessId;
      
      if (!contractorId) {
        return res.status(400).json({ message: 'Contractor ID is required for business users' });
      }
      
      if (!businessId) {
        return res.status(400).json({ message: 'Business ID is required' });
      }

      // Verify the worker exists and is a third-party worker
      const worker = await storage.getWorkerById(contractorId);
      if (!worker) {
        return res.status(404).json({ message: 'Worker not found' });
      }
      invoiceWorker = worker;
      if (req.user.userType === 'sdp_internal' && !sdpCanAccessAny(req.user, businessId)) {
        return res.status(403).json({ message: "This business is outside your access." });
      }

      // Verify business user has access to this worker — own worker OR a
      // worker shared into this business via an active association.
      if (req.user.userType === 'business_user') {
        const businesses = await storage.getBusinessesForUser(userId);
        const isOwnerOfTarget = businesses.some((b: Business) => b.id === businessId);
        if (!isOwnerOfTarget) {
          return res.status(403).json({ message: 'You do not have access to create invoices for this worker' });
        }
        const linked = worker.businessId === businessId
          || await isWorkerLinkedToBusiness(worker.id, businessId);
        if (!linked) {
          return res.status(403).json({ message: 'You do not have access to create invoices for this worker' });
        }
      }
    } else {
      return res.status(403).json({ message: 'Unauthorized to create invoices' });
    }

    // The business, contract and timesheet named must all be this worker's.
    const workerContracts = await storage.getContractsByWorker(contractorId);
    const { contractId, timesheetId } = req.body;
    const timesheet = timesheetId ? await storage.getTimesheetById(timesheetId) : null;
    const linkedToBusiness = invoiceWorker.businessId === businessId
      || workerContracts.some((c: any) => c.businessId === businessId)
      || await isWorkerLinkedToBusiness(contractorId, businessId);
    const contractOk = !contractId || workerContracts.some((c: any) => c.id === contractId && c.businessId === businessId);
    const timesheetOk = !timesheetId || (timesheet?.workerId === contractorId && timesheet?.businessId === businessId);
    if (!linkedToBusiness || !contractOk || !timesheetOk) {
      return res.status(403).json({ message: 'The business, contract or timesheet does not belong to this worker' });
    }

    const data = insertInvoiceSchema.parse({
      ...pick(req.body, [
        'invoiceNumber', 'invoiceDate', 'dueDate', 'periodStart', 'periodEnd', 'description', 'hoursWorked', 'hourlyRate',
        'subtotal', 'taxAmount', 'totalAmount', 'currency', 'notes', 'contractId', 'timesheetId',
      ]),
      // Approval and payment go through PATCH /api/invoices/:id/status.
      status: req.body.status === 'submitted' ? 'submitted' : 'draft',
      contractorId,
      businessId,
    });

    const invoice = await storage.createInvoice(data);
    res.json(invoice);
  } catch (error: any) {
    console.error('Error creating invoice:', error?.message || String(error));
    res.status(400).json({ message: clientErrorMessage(error, 'Failed to create invoice') });
  }
}

export async function createInvoiceFromTimesheet(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const user = await storage.getUser(userId);
    const { timesheetId } = req.params;
    
    if (!user || req.user.userType !== 'worker') {
      return res.status(403).json({ message: 'Only worker users can create invoices from timesheets' });
    }

    const worker = await storage.getWorkerByUserId(userId);
    if (!worker || worker.workerType !== 'contractor') {
      return res.status(403).json({ message: 'Only contractors can create invoices' });
    }

    const timesheet = await storage.getTimesheetById(timesheetId);
    if (!timesheet || timesheet.workerId !== worker.id) {
      return res.status(404).json({ message: 'Timesheet not found' });
    }

    // Amounts, business and status always come from the timesheet.
    const invoice = await storage.createInvoiceFromTimesheet(timesheetId, pick(req.body, ['currency', 'notes']));
    res.json(invoice);
  } catch (error: any) {
    console.error('Error creating invoice from timesheet:', error);
    res.status(400).json({ message: 'Failed to create invoice from timesheet' });
  }
}

export async function updateInvoiceStatus(req: any, res: Response) {
  try {
    const { id } = req.params;
    const { status, rejectionReason } = req.body;
    const userId = req.user?.id;
    const user = await storage.getUser(userId);

    if (!(invoiceStatusEnum.enumValues as readonly string[]).includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    if (!user) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Get invoice details before updating for email purposes
    const invoice = await storage.getInvoiceById(id);
    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }

    // Workers may only flip their OWN draft invoice to "submitted" (i.e. send for approval).
    // Anything else (approve/reject/paid) stays restricted to business / SDP users.
    if (req.user.userType === 'worker') {
      const worker = await storage.getWorkerByUserId(userId);
      const isOwn = !!worker && worker.id === invoice.contractorId;
      const isSendForApproval = invoice.status === 'draft' && status === 'submitted';
      if (!isOwn || !isSendForApproval) {
        return res.status(403).json({ message: 'Workers can only submit their own draft invoices' });
      }
    } else if (req.user.userType === 'business_user') {
      const business = await storage.getPrimaryBusinessForUser(userId);
      if (!business || business.id !== invoice.businessId) {
        return res.status(403).json({ message: 'This invoice belongs to another business' });
      }
    } else if (!sdpCanAccessAny(req.user, invoice.businessId)) {
      return res.status(403).json({ message: 'Access denied' });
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
      console.error("Failed to send invoice status email:", emailError);
      // Don't fail the request if email fails
    }

    res.json({ message: 'Invoice status updated successfully' });
  } catch (error: any) {
    console.error('Error updating invoice status:', error);
    res.status(400).json({ message: 'Failed to update invoice status' });
  }
}
