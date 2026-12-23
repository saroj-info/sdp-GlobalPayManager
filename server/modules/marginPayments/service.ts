/** Margin payments to businesses. */
import { sdpBillableBusinessIds } from "../../lib/access";
import { pick } from "../../lib/fields";
import { fail, ok, type Result } from "../../lib/result";
import { storage } from "../../storage";
import { canBillBusiness } from "../sdpInvoices/access";

// Margin Payment routes (for tracking margin payments to businesses from customer invoices)
export async function listMarginPayments({ query, actor }: { query: any; actor: any }): Promise<Result> {
  const { invoiceId, businessId } = query;
  const userType = actor?.userType;
  const isSdpInternal = userType === 'sdp_internal';

  // Business users only see margins owed to them. `margin_payments.businessId`
  // points to the *host client* (the invoice's toBusinessId), so we resolve
  // the logged-in employing business → its host-clients → margins against
  // those host-client ids. The query `?businessId=<myBusiness.id>` is
  // accepted as a self-identification check; rejected if it doesn't match.
  if (!isSdpInternal) {
    if (userType !== 'business_user') {
      return fail(403, { message: 'Forbidden' });
    }
    const myBusiness = await storage.getPrimaryBusinessForUser(actor.id);
    if (!myBusiness) {
      return fail(403, { message: 'No business associated with this account' });
    }
    if (!businessId || businessId !== myBusiness.id) {
      return fail(403, { message: 'Forbidden — businessId must match your own business' });
    }
    const hostClients = await storage.getHostClientsForBusiness(myBusiness.id);
    if (hostClients.length === 0) {
      return ok([]);
    }
    const payments = await storage.getMarginPaymentsForBusinessIds(hostClients.map(h => h.id));
    return ok(payments);
  }

  let payments;
  if (invoiceId) {
    payments = await storage.getMarginPaymentsByInvoice(invoiceId);
  } else if (businessId) {
    payments = await storage.getMarginPaymentsByBusiness(businessId);
  } else {
    payments = await storage.getAllMarginPayments();
  }

  const billable = await sdpBillableBusinessIds(actor);
  return ok(billable ? payments.filter((p: any) => billable.has(p.businessId)) : payments);
}

export async function createMarginPayment({ actor, body }: { actor: any; body: any }): Promise<Result> {
  const userId = actor?.id;
  const { sdpInvoiceId, businessId, contractId, marginAmount, currency, status, paidDate, referenceNumber, suggestedMargin, notes } = body;
  
  // Validate required fields
  if (!sdpInvoiceId || !businessId || !marginAmount || !currency) {
    return fail(400, { message: 'Invoice ID, business ID, margin amount, and currency are required' });
  }
  
  // Validate that the invoice exists and matches the business
  const invoice = await storage.getSdpInvoiceById(sdpInvoiceId);
  if (!invoice) {
    return fail(404, { message: 'SDP invoice not found' });
  }
  
  if (invoice.toBusinessId !== businessId) {
    return fail(400, { message: 'Business ID does not match invoice business' });
  }
  
  if (!(await canBillBusiness(actor, businessId))) return fail(403, { message: "This business is outside your access." });

  // Validate that the invoice is a customer billing invoice
  if (invoice.invoiceCategory !== 'customer_billing') {
    return fail(400, { message: 'Margin payments can only be created for customer billing invoices' });
  }
  
  // Validate that currency matches invoice currency
  if (currency !== invoice.currency) {
    return fail(400, { message: 'Margin payment currency must match invoice currency' });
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
  
  return ok(payment);
}

export async function updateMarginPayment({ params, actor, body }: { params: Record<string, string>; actor: any; body: any }): Promise<Result> {
  const { id } = params;
  const userId = actor?.id;
  const updates: any = pick(body, ['marginAmount', 'currency', 'status', 'paidDate', 'referenceNumber', 'notes']);
  
  // Get all payments to find the current one (needed to determine invoice ID)
  const allPayments = await storage.getAllMarginPayments();
  const currentPayment = allPayments.find(p => p.id === id);
  
  if (!currentPayment) {
    return fail(404, { message: 'Margin payment not found' });
  }
  
  if (!(await canBillBusiness(actor, currentPayment.businessId))) return fail(403, { message: "This business is outside your access." });

  // If the currency is being updated, validate
  if (updates.currency) {
    const invoiceId = currentPayment.sdpInvoiceId;
    const invoice = await storage.getSdpInvoiceById(invoiceId);
    
    if (!invoice) {
      return fail(404, { message: 'SDP invoice not found' });
    }
    
    // Validate invoice category
    if (invoice.invoiceCategory !== 'customer_billing') {
      return fail(400, { message: 'Margin payments can only be created for customer billing invoices' });
    }
    
    // Validate currency matches invoice
    const newCurrency = updates.currency || currentPayment.currency;
    if (newCurrency !== invoice.currency) {
      return fail(400, { message: 'Margin payment currency must match invoice currency' });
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
  return ok(payment);
}

export async function deleteMarginPayment({ params, actor }: { params: Record<string, string>; actor: any }): Promise<Result> {
  const { id } = params;
  
  // Get the margin payment to check if it's paid
  const allPayments = await storage.getAllMarginPayments();
  const payment = allPayments.find(p => p.id === id);
  
  if (!payment) {
    return fail(404, { message: 'Margin payment not found' });
  }
  
  if (!(await canBillBusiness(actor, payment.businessId))) return fail(403, { message: "This business is outside your access." });

  // Prevent deletion of paid margin payments for auditability
  if (payment.status === 'paid' || payment.paidByUserId) {
    return fail(400, { message: 'Cannot delete paid margin payments. This would undermine financial auditability.' });
  }
  
  await storage.deleteMarginPayment(id);
  return ok({ message: 'Margin payment deleted successfully' });
}
