/** Invoices from a business to its host clients. */
import type { Response } from "express";
import { storage } from "../../storage";
import { filterSdpInvoices } from "../sdpInvoices/access";
import { loadInvoiceTimesheets } from "../timesheet-approval";

// Client invoices: invoices raised by a business TO their host clients.
// Includes both auto-generated customer_billing (from timesheet approval) and
// manually created business_to_client invoices. Both categories use fromBusinessId
// to track which employing business they belong to.
export async function listClientInvoices(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const userType = req.user?.userType;

    // Helper: enrich an invoice with line items + contract + timesheet + worker + host client business
    const enrich = async (inv: any) => {
      const lineItems = await storage.getSdpInvoiceLineItems(inv.id);
      let contract: any = null;
      if (inv.contractId) {
        try {
          const c: any = await storage.getContractById(inv.contractId);
          if (c) {
            let title = c.customRoleTitle || '';
            if (!title && c.roleTitleId) {
              const rt = await storage.getRoleTitle(c.roleTitleId);
              title = rt?.title || '';
            }
            contract = {
              id: c.id,
              contractName: c.contractName || null,
              jobTitle: title || c.jobDescription || '',
              customRoleTitle: c.customRoleTitle || null,
              employmentType: c.employmentType,
              rateType: c.rateType,
              rate: c.rate,
              currency: c.currency,
              rateStructure: c.rateStructure,
              customerBillingRate: c.customerBillingRate,
              customerCurrency: c.customerCurrency,
              customerBillingRateType: c.customerBillingRateType,
              clientBillingType: c.clientBillingType,
              billingMode: c.billingMode,
              paymentTerms: c.paymentTerms,
              startDate: c.startDate,
              endDate: c.endDate,
              noticePeriodDays: c.noticePeriodDays ?? null,
              timesheetFrequency: c.timesheetFrequency || '',
              timesheetApproverRole: c.timesheetApproverRole || null,
              invoicingFrequency: c.invoicingFrequency || '',
            };
          }
        } catch {}
      }
      const { timesheet, payPeriod } = await loadInvoiceTimesheets(inv);
      let worker: any = null;
      if (inv.workerId) {
        try {
          const w: any = await storage.getWorkerById(inv.workerId);
          if (w) worker = { id: w.id, firstName: w.firstName, lastName: w.lastName, email: w.email };
        } catch {}
      }
      let toBusiness: any = null;
      if (inv.toBusinessId) {
        try {
          const b: any = await storage.getBusinessById(inv.toBusinessId);
          if (b) toBusiness = { id: b.id, name: b.name, contactEmail: b.contactEmail, contactName: b.contactName };
        } catch {}
      }
      return { ...inv, lineItems, contract, timesheet, payPeriod, worker, toBusiness };
    };

    if (userType === 'sdp_internal') {
      const allInvoices = await filterSdpInvoices(req, await storage.getAllSdpInvoices());
      const clientInvoices = allInvoices.filter(inv =>
        inv.invoiceCategory === 'business_to_client' || inv.invoiceCategory === 'customer_billing'
      );
      const enriched = await Promise.all(clientInvoices.map(enrich));
      return res.json(enriched);
    }

    if (userType !== 'business_user') {
      return res.status(403).json({ message: 'Access denied' });
    }

    const business = await storage.getPrimaryBusinessForUser(userId);
    if (!business) return res.status(404).json({ message: 'Business not found' });

    const allInvoices = await storage.getAllSdpInvoices();
    const clientInvoices = allInvoices.filter(inv =>
      inv.fromBusinessId === business.id &&
      (inv.invoiceCategory === 'business_to_client' || inv.invoiceCategory === 'customer_billing')
    );
    const enriched = await Promise.all(clientInvoices.map(enrich));
    res.json(enriched);
  } catch (error: any) {
    console.error('Error fetching client invoices:', error);
    res.status(500).json({ message: 'Failed to fetch client invoices' });
  }
}

export async function createClientInvoice(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const userType = req.user?.userType;

    if (userType !== 'business_user') {
      return res.status(403).json({ message: 'Only business users can create client invoices' });
    }

    const business = await storage.getPrimaryBusinessForUser(userId);
    if (!business) return res.status(404).json({ message: 'Business not found' });

    const {
      toBusinessId,
      contractId,
      description,
      lineItems,
      subtotal,
      totalAmount,
      currency,
      invoiceDate,
      dueDate,
      periodStart,
      periodEnd,
      notes,
      fromCountryId,
    } = req.body;

    if (!toBusinessId || !description || !subtotal || !totalAmount || !currency || !invoiceDate || !dueDate || !fromCountryId) {
      return res.status(400).json({ message: 'Missing required fields: toBusinessId, description, subtotal, totalAmount, currency, invoiceDate, dueDate, fromCountryId' });
    }

    // Bill only this business's own host clients, for its own contracts.
    const ownContracts = await storage.getContractsByBusiness(business.id);
    const toBusiness = await storage.getBusinessById(toBusinessId);
    if (!toBusiness || (toBusiness.parentBusinessId !== business.id && !ownContracts.some((c: any) => c.customerBusinessId === toBusinessId))) {
      return res.status(403).json({ message: 'You can only invoice your own host clients' });
    }
    if (contractId && !ownContracts.some((c: any) => c.id === contractId)) {
      return res.status(403).json({ message: 'This contract belongs to another business' });
    }

    // Generate invoice number
    const allInvoices = await storage.getAllSdpInvoices();
    const btcInvoices = allInvoices.filter(inv => inv.invoiceCategory === 'business_to_client');
    const invoiceNumber = `BTC-${String(btcInvoices.length + 1).padStart(5, '0')}`;

    const invoice = await storage.createSdpInvoice({
      invoiceNumber,
      invoiceDate: new Date(invoiceDate),
      dueDate: new Date(dueDate),
      invoiceCategory: 'business_to_client' as any,
      fromCountryId,
      toBusinessId,
      fromBusinessId: business.id,
      contractId: contractId || null,
      subtotal: subtotal.toString(),
      gstVatAmount: '0',
      gstVatRate: '0',
      totalAmount: totalAmount.toString(),
      currency,
      description,
      serviceType: 'client_services',
      periodStart: periodStart ? new Date(periodStart) : null,
      periodEnd: periodEnd ? new Date(periodEnd) : null,
      isCrossBorder: false,
      businessCountry: null,
      status: 'draft' as any,
      notes: notes || null,
      createdBy: userId,
    } as any);

    if (lineItems && Array.isArray(lineItems) && lineItems.length > 0) {
      await storage.createSdpInvoiceLineItems(invoice.id, lineItems);
    }

    res.status(201).json(invoice);
  } catch (error: any) {
    console.error('Error creating client invoice:', error);
    res.status(500).json({ message: 'Failed to create client invoice' });
  }
}
