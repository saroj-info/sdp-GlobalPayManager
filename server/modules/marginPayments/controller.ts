/** Margin payments to businesses. */
import type { Response } from "express";
import { sdpBillableBusinessIds } from "../../lib/access";
import { pick } from "../../lib/fields";
import { storage } from "../../storage";
import { canBillBusiness } from "../sdpInvoices/access";

// Margin Payment routes (for tracking margin payments to businesses from customer invoices)
export async function listMarginPayments(req: any, res: Response) {
  try {
    const { invoiceId, businessId } = req.query;
    const userType = req.user?.userType;
    const isSdpInternal = userType === 'sdp_internal';

    // Business users only see margins owed to them. `margin_payments.businessId`
    // points to the *host client* (the invoice's toBusinessId), so we resolve
    // the logged-in employing business → its host-clients → margins against
    // those host-client ids. The query `?businessId=<myBusiness.id>` is
    // accepted as a self-identification check; rejected if it doesn't match.
    if (!isSdpInternal) {
      if (userType !== 'business_user') {
        return res.status(403).json({ message: 'Forbidden' });
      }
      const myBusiness = await storage.getPrimaryBusinessForUser(req.user.id);
      if (!myBusiness) {
        return res.status(403).json({ message: 'No business associated with this account' });
      }
      if (!businessId || businessId !== myBusiness.id) {
        return res.status(403).json({ message: 'Forbidden — businessId must match your own business' });
      }
      const hostClients = await storage.getHostClientsForBusiness(myBusiness.id);
      if (hostClients.length === 0) {
        return res.json([]);
      }
      const payments = await storage.getMarginPaymentsForBusinessIds(hostClients.map(h => h.id));
      return res.json(payments);
    }

    let payments;
    if (invoiceId) {
      payments = await storage.getMarginPaymentsByInvoice(invoiceId);
    } else if (businessId) {
      payments = await storage.getMarginPaymentsByBusiness(businessId);
    } else {
      payments = await storage.getAllMarginPayments();
    }

    const billable = await sdpBillableBusinessIds(req.user);
    res.json(billable ? payments.filter((p: any) => billable.has(p.businessId)) : payments);
  } catch (error: any) {
    console.error('Error fetching margin payments:', error);
    res.status(500).json({ message: 'Failed to fetch margin payments' });
  }
}

export async function createMarginPayment(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const { sdpInvoiceId, businessId, contractId, marginAmount, currency, status, paidDate, referenceNumber, suggestedMargin, notes } = req.body;
    
    // Validate required fields
    if (!sdpInvoiceId || !businessId || !marginAmount || !currency) {
      return res.status(400).json({ message: 'Invoice ID, business ID, margin amount, and currency are required' });
    }
    
    // Validate that the invoice exists and matches the business
    const invoice = await storage.getSdpInvoiceById(sdpInvoiceId);
    if (!invoice) {
      return res.status(404).json({ message: 'SDP invoice not found' });
    }
    
    if (invoice.toBusinessId !== businessId) {
      return res.status(400).json({ message: 'Business ID does not match invoice business' });
    }
    
    if (!(await canBillBusiness(req, businessId))) return res.status(403).json({ message: "This business is outside your access." });

    // Validate that the invoice is a customer billing invoice
    if (invoice.invoiceCategory !== 'customer_billing') {
      return res.status(400).json({ message: 'Margin payments can only be created for customer billing invoices' });
    }
    
    // Validate that currency matches invoice currency
    if (currency !== invoice.currency) {
      return res.status(400).json({ message: 'Margin payment currency must match invoice currency' });
    }
    
    // Create margin payment
    const payment = await storage.createMarginPayment({
      sdpInvoiceId,
      businessId,
      contractId: contractId || null,
      marginAmount,
      currency,
      status: status || 'pending',
      paidDate: paidDate ? new Date(paidDate) : undefined,
      paidByUserId: status === 'paid' ? userId : null,
      referenceNumber: referenceNumber || null,
      suggestedMargin: suggestedMargin || null,
      notes: notes || null,
    });
    
    res.json(payment);
  } catch (error: any) {
    console.error('Error creating margin payment:', error);
    res.status(500).json({ message: 'Failed to create margin payment' });
  }
}

export async function updateMarginPayment(req: any, res: Response) {
  try {
    const { id } = req.params;
    const userId = req.user?.id;
    const updates: any = pick(req.body, ['marginAmount', 'currency', 'status', 'paidDate', 'referenceNumber', 'notes']);
    
    // Get all payments to find the current one (needed to determine invoice ID)
    const allPayments = await storage.getAllMarginPayments();
    const currentPayment = allPayments.find(p => p.id === id);
    
    if (!currentPayment) {
      return res.status(404).json({ message: 'Margin payment not found' });
    }
    
    if (!(await canBillBusiness(req, currentPayment.businessId))) return res.status(403).json({ message: "This business is outside your access." });

    // If the currency is being updated, validate
    if (updates.currency) {
      const invoiceId = currentPayment.sdpInvoiceId;
      const invoice = await storage.getSdpInvoiceById(invoiceId);
      
      if (!invoice) {
        return res.status(404).json({ message: 'SDP invoice not found' });
      }
      
      // Validate invoice category
      if (invoice.invoiceCategory !== 'customer_billing') {
        return res.status(400).json({ message: 'Margin payments can only be created for customer billing invoices' });
      }
      
      // Validate currency matches invoice
      const newCurrency = updates.currency || currentPayment.currency;
      if (newCurrency !== invoice.currency) {
        return res.status(400).json({ message: 'Margin payment currency must match invoice currency' });
      }
    }
    
    // If marking as paid, set paidByUserId
    if (updates.status === 'paid') {
      updates.paidByUserId = userId;
    }
    
    // Convert date strings to Date objects
    if (updates.paidDate) {
      updates.paidDate = new Date(updates.paidDate);
    }
    
    const payment = await storage.updateMarginPayment(id, updates);
    res.json(payment);
  } catch (error: any) {
    console.error('Error updating margin payment:', error);
    res.status(500).json({ message: 'Failed to update margin payment' });
  }
}

export async function deleteMarginPayment(req: any, res: Response) {
  try {
    const { id } = req.params;
    
    // Get the margin payment to check if it's paid
    const allPayments = await storage.getAllMarginPayments();
    const payment = allPayments.find(p => p.id === id);
    
    if (!payment) {
      return res.status(404).json({ message: 'Margin payment not found' });
    }
    
    if (!(await canBillBusiness(req, payment.businessId))) return res.status(403).json({ message: "This business is outside your access." });

    // Prevent deletion of paid margin payments for auditability
    if (payment.status === 'paid' || payment.paidByUserId) {
      return res.status(400).json({ message: 'Cannot delete paid margin payments. This would undermine financial auditability.' });
    }
    
    await storage.deleteMarginPayment(id);
    res.json({ message: 'Margin payment deleted successfully' });
  } catch (error: any) {
    console.error('Error deleting margin payment:', error);
    res.status(500).json({ message: 'Failed to delete margin payment' });
  }
}
