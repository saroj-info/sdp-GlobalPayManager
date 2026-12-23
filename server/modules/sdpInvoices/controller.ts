/** SDP invoices: list, create, edit and status. */
import type { Response } from "express";
import { normaliseContractStatus } from "@shared/contractHelpers";
import { sdpInvoiceStatusEnum } from "@shared/schema";
import { sdpCanAccessAny } from "../../lib/agentScope";
import { pick } from "../../lib/fields";
import { storage } from "../../storage";
import { loadInvoiceTimesheets } from "../timesheet-approval";
import { canBillBusiness, filterSdpInvoices, poMatchesBusiness } from "./access";

// SDP Invoice routes (for billing businesses)
export async function listSdpInvoices(req: any, res: Response) {
  try {
    const { businessId, countryId } = req.query;
    
    let invoices;
    if (businessId) {
      invoices = await storage.getSdpInvoicesByBusiness(businessId);
    } else if (countryId) {
      invoices = await storage.getSdpInvoicesByCountry(countryId);
    } else {
      invoices = await storage.getAllSdpInvoices();
    }
    
    invoices = await filterSdpInvoices(req, invoices);

    // Attach line items, contract info, and timesheet info to all invoices
    const enrichedInvoices = await Promise.all(
      invoices.map(async (inv) => {
        const lineItems = await storage.getSdpInvoiceLineItems(inv.id);
        let contract = null;
        if (inv.contractId) {
          const c: any = await storage.getContractById(inv.contractId);
          if (c) {
            let resolvedTitle = c.customRoleTitle || '';
            if (!resolvedTitle && c.roleTitleId) {
              try {
                const rt = await storage.getRoleTitle(c.roleTitleId);
                resolvedTitle = rt?.title || '';
              } catch {}
            }
            // Multi-rate contracts: fetch the rate lines so the SDP admin card can show
            // each project rate (which is what the invoice line items are actually billed at).
            let rateLines: any[] = [];
            if (c.rateStructure === 'multiple') {
              try { rateLines = await storage.getContractRateLines(c.id); } catch {}
            }
            contract = {
              id: c.id,
              contractName: c.contractName || null,
              jobTitle: resolvedTitle || c.jobDescription || '',
              rateType: c.rateType || '',
              rate: c.rate || '',
              currency: c.currency || '',
              status: normaliseContractStatus(c.status) || '',
              startDate: c.startDate || null,
              endDate: c.endDate || null,
              rateStructure: c.rateStructure || 'single',
              rateLines,
              customerBillingRate: c.customerBillingRate || null,
              customerBillingRateType: c.customerBillingRateType || null,
              customerCurrency: c.customerCurrency || null,
              clientBillingType: c.clientBillingType || null,
              fixedBillingAmount: c.fixedBillingAmount || null,
              fixedBillingFrequency: c.fixedBillingFrequency || null,
            };
          }
        }
        const { timesheet, payPeriod } = await loadInvoiceTimesheets(inv);
        return { ...inv, lineItems, contract, timesheet, payPeriod };
      })
    );

    res.json(enrichedInvoices);
  } catch (error: any) {
    console.error('Error fetching SDP invoices:', error);
    res.status(500).json({ message: 'Failed to fetch SDP invoices' });
  }
}

// Business view of SDP invoices sent to them
export async function listInvoicesForBusiness(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const userType = req.user?.userType;

    // Only allow business users to access this endpoint
    if (userType !== 'business_user') {
      return res.status(403).json({ message: 'Access denied. Business users only.' });
    }

    // Get the business for this user
    const business = await storage.getPrimaryBusinessForUser(userId);
    if (!business) {
      return res.status(404).json({ message: 'Business not found for this user' });
    }

    // Get SDP invoices sent to this business
    const invoices = await storage.getSdpInvoicesByBusiness(business.id);

    // Attach line items, contract info, timesheet info, worker info
    const enrichedInvoices = await Promise.all(
      invoices.map(async (inv) => {
        const lineItems = await storage.getSdpInvoiceLineItems(inv.id);
        let contract = null;
        if (inv.contractId) {
          const c: any = await storage.getContractById(inv.contractId);
          if (c) {
            let resolvedTitle = c.customRoleTitle || '';
            if (!resolvedTitle && c.roleTitleId) {
              try {
                const rt = await storage.getRoleTitle(c.roleTitleId);
                resolvedTitle = rt?.title || '';
              } catch {}
            }
            contract = {
              id: c.id,
              contractName: c.contractName || null,
              jobTitle: resolvedTitle || c.jobDescription || '',
              customRoleTitle: c.customRoleTitle || null,
              employmentType: c.employmentType || '',
              rateType: c.rateType || '',
              rate: c.rate || '',
              currency: c.currency || '',
              rateStructure: c.rateStructure || '',
              billingMode: c.billingMode || '',
              paymentTerms: c.paymentTerms || '',
              status: normaliseContractStatus(c.status) || '',
              startDate: c.startDate || null,
              endDate: c.endDate || null,
              noticePeriodDays: c.noticePeriodDays ?? null,
              timesheetFrequency: c.timesheetFrequency || '',
              timesheetApproverRole: c.timesheetApproverRole || null,
            };
          }
        }
        const { timesheet, payPeriod } = await loadInvoiceTimesheets(inv);
        let worker = null;
        if (inv.workerId) {
          try {
            const w: any = await storage.getWorkerById(inv.workerId);
            if (w) worker = { id: w.id, firstName: w.firstName, lastName: w.lastName, email: w.email };
          } catch {}
        }
        // Resolve the raising business for business_to_client invoices so
        // host clients see "Raised By: {Business Name}" on the card. The
        // base join only returns the toBusiness, not fromBusiness.
        let fromBusiness = null;
        if ((inv as any).fromBusinessId) {
          try {
            const fb: any = await storage.getBusinessById((inv as any).fromBusinessId);
            if (fb) fromBusiness = { id: fb.id, name: fb.name };
          } catch {}
        }
        // The margin is between SDP and the employing business, never for the billed host client.
        return { ...inv, suggestedMargin: null, lineItems, contract, timesheet, payPeriod, worker, fromBusiness };
      })
    );

    res.json(enrichedInvoices);
  } catch (error: any) {
    console.error('Error fetching business SDP invoices:', error);
    res.status(500).json({ message: 'Failed to fetch SDP invoices' });
  }
}

export async function createSdpInvoice(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    
    // Parse and validate input, but ignore client-provided amounts
    const {
      fromCountryId,
      toBusinessId,
      contractId: rawContractId,
      serviceType,
      description,
      subtotal,
      gstVatRate: rawGstVatRate,
      gstVatAmount: rawGstVatAmount,
      currency,
      invoiceDate,
      dueDate,
      periodStart,
      periodEnd,
      notes,
    } = req.body;

    // Validate basic fields
    if (!fromCountryId || !toBusinessId || !serviceType || !description || !subtotal || !currency) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    if (!(await canBillBusiness(req, toBusinessId))) return res.status(403).json({ message: "This business is outside your access." });
    if (rawContractId) {
      const contract = await storage.getContractById(rawContractId);
      if (!contract || (contract.businessId !== toBusinessId && contract.customerBusinessId !== toBusinessId)) {
        return res.status(400).json({ message: 'The contract does not belong to the selected business' });
      }
    }
    if (req.body.purchaseOrderId && !(await poMatchesBusiness(req.body.purchaseOrderId, toBusinessId))) {
      return res.status(400).json({ message: 'The purchase order does not belong to the selected business' });
    }

    // Get business and country data for cross-border determination
    const [fromCountry, toBusiness] = await Promise.all([
      storage.getCountryById(fromCountryId),
      storage.getBusinessById(toBusinessId)
    ]);

    if (!fromCountry || !toBusiness) {
      return res.status(400).json({ message: 'Invalid country or business' });
    }

    // Determine invoice category: host clients (isRegistered=false) get
    // 'customer_billing' so margin-payment tracking unlocks; registered
    // businesses stay on 'sdp_services'.
    const invoiceCategory = (toBusiness as any).isRegistered === false
      ? 'customer_billing'
      : 'sdp_services';

    // Determine business country (use primary country or first accessible)
    const businessCountry = (toBusiness as any).countryId || toBusiness.accessibleCountries?.[0];
    const isCrossBorder = businessCountry && businessCountry !== fromCountryId;

    // Tax handling — use what the user submitted; no hardcoded country fallback.
    // If a rate (%) is provided but no amount → derive amount from rate.
    // If an amount is provided → use as-is.
    // If neither is provided → tax is zero.
    const subtotalAmount = parseFloat(subtotal);
    const parsedRate = parseFloat(rawGstVatRate ?? '');
    const parsedAmount = parseFloat(rawGstVatAmount ?? '');
    let gstVatRate = Number.isFinite(parsedRate) ? parsedRate : 0;
    let gstVatAmount = Number.isFinite(parsedAmount) ? parsedAmount : 0;
    if (!Number.isFinite(parsedAmount) && Number.isFinite(parsedRate) && parsedRate > 0) {
      gstVatAmount = subtotalAmount * (gstVatRate / 100);
    }

    const totalAmount = subtotalAmount + gstVatAmount;

    // Generate invoice number
    const invoiceNumber = await storage.generateSdpInvoiceNumber(fromCountryId);

    const invoiceData = {
      invoiceNumber,
      invoiceCategory,
      fromCountryId,
      toBusinessId,
      contractId: rawContractId || null,
      serviceType,
      description,
      subtotal: subtotalAmount.toString(),
      gstVatAmount: gstVatAmount.toString(),
      gstVatRate: gstVatRate.toString(),
      totalAmount: totalAmount.toString(),
      currency,
      invoiceDate: new Date(invoiceDate),
      dueDate: new Date(dueDate),
      periodStart: periodStart ? new Date(periodStart) : null,
      periodEnd: periodEnd ? new Date(periodEnd) : null,
      isCrossBorder: !!isCrossBorder,
      businessCountry,
      status: 'draft' as const,
      createdBy: userId,
      notes: notes || null,
    };

    const invoice = await storage.createSdpInvoice(invoiceData as any);
    
    // Handle line items if provided
    const { lineItems, purchaseOrderId } = req.body;
    if (lineItems && Array.isArray(lineItems) && lineItems.length > 0) {
      await storage.createSdpInvoiceLineItems(invoice.id, lineItems);
    }

    // Link PO and update invoiced amount
    if (purchaseOrderId) {
      try {
        const po = await storage.getPurchaseOrderById(purchaseOrderId);
        if (po && po.status === 'open') {
          await storage.updateSdpInvoice(invoice.id, { purchaseOrderId } as any);
          await storage.updatePurchaseOrderInvoicedAmount(purchaseOrderId, totalAmount);
        }
      } catch (poErr: any) {
        console.error('Failed to link PO to invoice:', poErr);
      }
    }
    
    // Fetch invoice with line items for response
    const invoiceWithLineItems = {
      ...invoice,
      purchaseOrderId: purchaseOrderId || null,
      lineItems: await storage.getSdpInvoiceLineItems(invoice.id),
    };
    
    res.json(invoiceWithLineItems);
  } catch (error: any) {
    console.error('Error creating SDP invoice:', error);
    res.status(400).json({ message: 'Failed to create SDP invoice' });
  }
}

export async function createSdpInvoiceFromTimesheet(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const { timesheetId } = req.params;
    const { purchaseOrderId } = req.body;
    
    const timesheet = await storage.getTimesheetById(timesheetId);
    if (!timesheet) return res.status(404).json({ message: 'Timesheet not found' });
    if (!sdpCanAccessAny(req.user, timesheet.businessId)) return res.status(403).json({ message: "This business is outside your access." });
    if (purchaseOrderId && !(await poMatchesBusiness(purchaseOrderId, timesheet.businessId))) {
      return res.status(400).json({ message: 'The purchase order does not belong to this business' });
    }

    const invoice = await storage.createSdpInvoiceFromTimesheet(timesheetId, {
      ...pick(req.body, ['currency', 'notes']),
      createdBy: userId,
    });

    // Link PO if provided
    if (purchaseOrderId) {
      try {
        const po = await storage.getPurchaseOrderById(purchaseOrderId);
        if (po && po.status === 'open') {
          await storage.updateSdpInvoice(invoice.id, { purchaseOrderId } as any);
          await storage.updatePurchaseOrderInvoicedAmount(purchaseOrderId, parseFloat(invoice.totalAmount));
        }
      } catch (poErr: any) {
        console.error('Failed to link PO on from-timesheet invoice:', poErr);
      }
    }
    
    res.json(invoice);
  } catch (error: any) {
    console.error('Error creating SDP invoice from timesheet:', error);
    res.status(400).json({ message: 'Failed to create SDP invoice from timesheet' });
  }
}

// Consolidated invoice — create a single SDP invoice for multiple workers/timesheets
export async function createConsolidatedInvoice(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const { fromCountryId, toBusinessId, timesheetIds, currency, invoiceDate, dueDate, purchaseOrderId, gstVatRate: gstVatRateInput, notes } = req.body;

    if (!fromCountryId || !toBusinessId || !Array.isArray(timesheetIds) || timesheetIds.length === 0 || !currency || !invoiceDate || !dueDate) {
      return res.status(400).json({ message: 'Missing required fields: fromCountryId, toBusinessId, timesheetIds, currency, invoiceDate, dueDate' });
    }

    if (!sdpCanAccessAny(req.user, toBusinessId)) return res.status(403).json({ message: "This business is outside your access." });
    if (purchaseOrderId && !(await poMatchesBusiness(purchaseOrderId, toBusinessId))) {
      return res.status(400).json({ message: 'The purchase order does not belong to the selected business' });
    }

    // Check none of the timesheets are already linked to an active (non-void) SDP invoice
    const alreadyInvoiced: string[] = [];
    for (const tsId of timesheetIds) {
      const link = await storage.getTimesheetSdpInvoiceLink(tsId);
      if (link && link.invoiceStatus !== 'void' && link.invoiceStatus !== 'cancelled') {
        alreadyInvoiced.push(tsId);
      }
    }
    if (alreadyInvoiced.length > 0) {
      return res.status(409).json({ message: `${alreadyInvoiced.length} timesheet(s) are already included in an active SDP invoice. Retract or void the existing invoice first.`, timesheetIds: alreadyInvoiced });
    }

    // Load all timesheets with their contracts and workers
    const [fromCountry, toBusiness] = await Promise.all([
      storage.getCountryById(fromCountryId),
      storage.getBusinessById(toBusinessId),
    ]);
    if (!fromCountry || !toBusiness) {
      return res.status(400).json({ message: 'Invalid country or business' });
    }

    const lineItems: { description: string; quantity: string; unitPrice: string; amount: string; sortOrder: number }[] = [];
    let subtotalAmount = 0;

    for (let i = 0; i < timesheetIds.length; i++) {
      const ts = await storage.getTimesheetById(timesheetIds[i]);
      if (!ts) return res.status(400).json({ message: `Timesheet ${timesheetIds[i]} not found` });
      if (ts.status !== 'approved') return res.status(400).json({ message: `Timesheet ${timesheetIds[i]} is not approved` });

      const contract = await storage.getContractById(ts.contractId);
      if (!contract) return res.status(400).json({ message: `Contract not found for timesheet ${timesheetIds[i]}` });
      if (contract.businessId !== toBusinessId) return res.status(400).json({ message: `Timesheet ${timesheetIds[i]} does not belong to the selected business` });

      const workerName = ts.worker ? `${ts.worker.firstName} ${ts.worker.lastName}` : 'Worker';
      const rateType = contract.rateType || 'hourly';
      const rate = parseFloat(contract.rate || '0');
      let qty = 0;

      if (rateType === 'daily') {
        qty = ts.entries.reduce((sum: number, e: any) => sum + parseFloat(e.daysWorked || '0'), 0);
      } else {
        qty = ts.entries.reduce((sum: number, e: any) => sum + parseFloat(e.hoursWorked || '0'), 0);
      }

      const amount = qty * rate;
      subtotalAmount += amount;
      const unit = rateType === 'daily' ? 'day' : 'hr';
      const period = `${ts.periodStart?.toString().slice(0, 10) ?? ''} – ${ts.periodEnd?.toString().slice(0, 10) ?? ''}`;
      lineItems.push({
        description: `${workerName} — ${period} (${qty} ${unit}${qty !== 1 ? 's' : ''} @ ${contract.currency} ${rate}/${unit})`,
        quantity: qty.toFixed(2),
        unitPrice: rate.toFixed(2),
        amount: amount.toFixed(2),
        sortOrder: i,
      });
    }

    // GST/VAT calculation — caller-provided rate only. No hardcoded country
    // fallback (matches the project's "tax only when entered" rule). Cross-
    // border invoices skip tax entirely.
    const businessCountry = (toBusiness as any).countryId || (toBusiness as any).accessibleCountries?.[0];
    const isCrossBorder = businessCountry && businessCountry !== fromCountryId;
    let gstVatRate = 0;
    let gstVatAmount = 0;
    if (!isCrossBorder && gstVatRateInput !== undefined && gstVatRateInput !== null && gstVatRateInput !== '') {
      const parsed = parseFloat(String(gstVatRateInput));
      if (!isNaN(parsed) && parsed > 0) {
        gstVatRate = parsed;
        gstVatAmount = subtotalAmount * (gstVatRate / 100);
      }
    }
    const totalAmount = subtotalAmount + gstVatAmount;

    const invoiceNumber = await storage.generateSdpInvoiceNumber(fromCountryId);
    const consolidatedCategory = (toBusiness as any).isRegistered === false
      ? 'customer_billing'
      : 'sdp_services';
    const invoice = await storage.createSdpInvoice({
      invoiceNumber,
      invoiceDate: new Date(invoiceDate),
      dueDate: new Date(dueDate),
      invoiceCategory: consolidatedCategory,
      fromCountryId,
      toBusinessId,
      serviceType: 'Employment Services — Consolidated',
      description: `Consolidated worker invoice for ${timesheetIds.length} worker(s)`,
      subtotal: subtotalAmount.toFixed(2),
      gstVatAmount: gstVatAmount.toFixed(2),
      gstVatRate: gstVatRate.toFixed(2),
      totalAmount: totalAmount.toFixed(2),
      currency,
      isCrossBorder: !!isCrossBorder,
      businessCountry: businessCountry || null,
      status: 'draft',
      createdBy: userId,
      purchaseOrderId: purchaseOrderId || null,
      notes: notes || null,
    } as any);

    await storage.createSdpInvoiceLineItems(invoice.id, lineItems);
    await storage.linkTimesheetsToSdpInvoice(invoice.id, timesheetIds);

    if (purchaseOrderId) {
      try {
        const po = await storage.getPurchaseOrderById(purchaseOrderId);
        if (po && po.status === 'open') {
          await storage.updatePurchaseOrderInvoicedAmount(purchaseOrderId, totalAmount);
        }
      } catch (poErr: any) {
        console.error('Failed to link PO on consolidated invoice:', poErr);
      }
    }

    res.json({
      ...invoice,
      lineItems: await storage.getSdpInvoiceLineItems(invoice.id),
      timesheetIds,
    });
  } catch (error: any) {
    console.error('Error creating consolidated SDP invoice:', error);
    res.status(500).json({ message: 'Failed to create consolidated invoice' });
  }
}

// Get timesheets linked to an SDP invoice
export async function listInvoiceTimesheets(req: any, res: Response) {
  try {
    const { id } = req.params;
    const rows = await storage.getSdpInvoiceTimesheets(id);
    res.json(rows);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch invoice timesheets' });
  }
}

// Retract (void) an SDP invoice — frees linked timesheets for re-consolidation
export async function retractInvoice(req: any, res: Response) {
  try {
    const { id } = req.params;
    const invoice = await storage.getSdpInvoiceById(id);
    if (!invoice) return res.status(404).json({ message: 'Invoice not found' });
    if (invoice.status === 'paid') {
      return res.status(409).json({ message: 'Cannot retract an invoice where payment has been received.' });
    }
    await storage.updateSdpInvoice(id, { status: 'cancelled' } as any);
    // Reverse PO invoiced amount if linked
    if ((invoice as any).purchaseOrderId) {
      try {
        await storage.updatePurchaseOrderInvoicedAmount((invoice as any).purchaseOrderId, -parseFloat(invoice.totalAmount));
      } catch (poErr: any) { console.error('PO reversal failed:', poErr); }
    }
    const updated = await storage.getSdpInvoiceById(id);
    res.json(updated);
  } catch (error: any) {
    console.error('Error retracting SDP invoice:', error);
    res.status(500).json({ message: 'Failed to retract invoice' });
  }
}

// Delete an SDP invoice — blocked if paid
export async function deleteSdpInvoice(req: any, res: Response) {
  try {
    const { id } = req.params;
    const invoice = await storage.getSdpInvoiceById(id);
    if (!invoice) return res.status(404).json({ message: 'Invoice not found' });
    if (invoice.status === 'paid') {
      return res.status(403).json({ message: 'Cannot delete an invoice where payment has been received.' });
    }
    // Reverse PO invoiced amount if linked
    if ((invoice as any).purchaseOrderId) {
      try {
        await storage.updatePurchaseOrderInvoicedAmount((invoice as any).purchaseOrderId, -parseFloat(invoice.totalAmount));
      } catch (poErr: any) { console.error('PO reversal on delete failed:', poErr); }
    }
    await storage.deleteSdpInvoiceById(id);
    res.json({ success: true });
  } catch (error: any) {
    console.error('Error deleting SDP invoice:', error);
    res.status(500).json({ message: 'Failed to delete invoice' });
  }
}

export async function updateInvoiceStatus(req: any, res: Response) {
  try {
    const { id } = req.params;
    const { status, notes } = req.body;
    
    if (!(sdpInvoiceStatusEnum.enumValues as readonly string[]).includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    await storage.updateSdpInvoiceStatus(id, status, notes);
    
    // Get updated invoice for response
    const updatedInvoice = await storage.getSdpInvoiceById(id);
    res.json(updatedInvoice);
  } catch (error: any) {
    console.error('Error updating SDP invoice status:', error);
    res.status(500).json({ message: 'Failed to update SDP invoice status' });
  }
}

export async function getSdpInvoice(req: any, res: Response) {
  try {
    const { id } = req.params;
    const invoice = await storage.getSdpInvoiceById(id);
    
    if (!invoice) {
      return res.status(404).json({ message: 'SDP invoice not found' });
    }
    
    res.json(invoice);
  } catch (error: any) {
    console.error('Error fetching SDP invoice:', error);
    res.status(500).json({ message: 'Failed to fetch SDP invoice' });
  }
}

// New SDP Invoice management endpoints

// Edit SDP Invoice (only draft and issued status allowed)
export async function updateSdpInvoice(req: any, res: Response) {
  try {
    const { id } = req.params;
    const updates = req.body;
    
    // Get current invoice to check status
    const currentInvoice = await storage.getSdpInvoiceById(id);
    if (!currentInvoice) {
      return res.status(404).json({ message: 'SDP invoice not found' });
    }
    
    // Only allow editing of draft and issued invoices
    if (!['draft', 'issued'].includes(currentInvoice.status ?? '')) {
      return res.status(400).json({ 
        message: 'Can only edit invoices in draft or issued status' 
      });
    }
    
    // Extract line items from updates (if present)
    const { lineItems } = updates;
    // Status, payment, numbering, file and view-link columns have their own routes.
    const invoiceUpdates = pick(updates, [
      'fromCountryId', 'toBusinessId', 'contractId', 'serviceType', 'description', 'subtotal', 'gstVatRate', 'gstVatAmount',
      'totalAmount', 'currency', 'invoiceDate', 'dueDate', 'periodStart', 'periodEnd', 'isCrossBorder', 'businessCountry', 'notes',
    ]);
    if (invoiceUpdates.toBusinessId && !(await canBillBusiness(req, invoiceUpdates.toBusinessId))) {
      return res.status(403).json({ message: "This business is outside your access." });
    }
    
    // Coerce date fields. Three states a timestamp column may receive:
    //   - non-empty string → Date object (parsed)
    //   - empty string / null → null (clear the column)
    //   - already a Date or missing → unchanged
    // Without the empty-string handling drizzle crashes with
    // `value.toISOString is not a function` because "" is truthy in PG-driver
    // territory but doesn't implement Date.
    const processedUpdates: any = { ...invoiceUpdates };
    const coerceDate = (key: string) => {
      if (!(key in processedUpdates)) return;
      const v = processedUpdates[key];
      if (v === null || v === undefined || v === '') {
        processedUpdates[key] = null;
      } else if (typeof v === 'string') {
        const d = new Date(v);
        processedUpdates[key] = isNaN(d.getTime()) ? null : d;
      }
    };
    ['invoiceDate', 'dueDate', 'periodStart', 'periodEnd'].forEach(coerceDate);
    
    // Update the invoice
    const updatedInvoice = await storage.updateSdpInvoice(id, processedUpdates);
    
    // Handle line items update if provided
    if (lineItems && Array.isArray(lineItems)) {
      await storage.updateSdpInvoiceLineItems(id, lineItems);
    }
    
    // Fetch invoice with line items for response
    const invoiceWithLineItems = {
      ...updatedInvoice,
      lineItems: await storage.getSdpInvoiceLineItems(id),
    };
    
    res.json(invoiceWithLineItems);
  } catch (error: any) {
    console.error('Error updating SDP invoice:', error);
    res.status(500).json({ message: 'Failed to update SDP invoice' });
  }
}

// Revise SDP Invoice (resets a sent invoice back to draft for re-editing)
export async function reviseInvoice(req: any, res: Response) {
  try {
    const { id } = req.params;

    const invoice = await storage.getSdpInvoiceById(id);
    if (!invoice) {
      return res.status(404).json({ message: 'SDP invoice not found' });
    }

    if (!['sent', 'overdue'].includes(invoice.status ?? '')) {
      return res.status(400).json({ message: 'Only sent or overdue invoices can be revised' });
    }

    await storage.updateSdpInvoice(id, {
      status: 'draft',
      sentAt: null,
      lastModified: new Date(),
    } as any);

    const updatedInvoice = await storage.getSdpInvoiceById(id);
    res.json({ message: 'Invoice reset to draft for revision', invoice: updatedInvoice });
  } catch (error: any) {
    console.error('Error revising SDP invoice:', error);
    res.status(500).json({ message: 'Failed to revise SDP invoice' });
  }
}
