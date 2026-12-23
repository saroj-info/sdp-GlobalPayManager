/** Sending an SDP invoice and paying it, through Stripe or by hand. */
import type { Response } from "express";
import { emailService, getEmailBaseUrl } from "../../../emailService";
import { clientErrorMessage } from "../../../lib/dbError";
import { stripe } from "../../../lib/stripe";
import { storage } from "../../../storage";
import { loadInvoiceTimesheets } from "../../timesheet-approval";

// Public invoice view route — no authentication required
// Allows host clients (and anyone with the link) to view invoice details
export async function viewInvoiceByToken(req: any, res: Response) {
  try {
    const { token } = req.params;
    
    // Find invoice by viewToken
    const invoiceRow = await storage.getSdpInvoiceByToken(token);
    
    if (!invoiceRow) {
      return res.status(404).json({ message: 'Invoice not found' });
    }
    
    // Enrich with line items
    const lineItems = await storage.getSdpInvoiceLineItems(invoiceRow.id);
    
    // Enrich with business names
    const toBusiness = invoiceRow.toBusinessId ? await storage.getBusinessById(invoiceRow.toBusinessId) : null;
    const fromBusiness = invoiceRow.fromBusinessId ? await storage.getBusinessById(invoiceRow.fromBusinessId) : null;
    const fromCountry = invoiceRow.fromCountryId ? await storage.getCountryById(invoiceRow.fromCountryId) : null;
    
    // Enrich with timesheet details if linked
    let timesheetDetails = null;
    if (invoiceRow.payPeriodKey) {
      const { timesheet } = await loadInvoiceTimesheets(invoiceRow);
      if (timesheet) {
        timesheetDetails = {
          periodStart: timesheet.periodStart,
          periodEnd: timesheet.periodEnd,
          totalHours: timesheet.totalHours,
          workerName: timesheet.workerName ?? null,
          status: timesheet.status,
        };
      }
    } else if (invoiceRow.timesheetId) {
      const ts = await storage.getTimesheetById(invoiceRow.timesheetId);
      if (ts) {
        const worker = ts.workerId ? await storage.getWorkerById(ts.workerId) : null;
        const workerUser = worker?.userId ? await storage.getUser(worker.userId) : null;
        timesheetDetails = {
          periodStart: ts.periodStart,
          periodEnd: ts.periodEnd,
          totalHours: ts.totalHours,
          workerName: workerUser ? `${workerUser.firstName} ${workerUser.lastName}` : null,
          status: ts.status,
        };
      }
    }
    
    // Public page: keep SDP's margin, the author and the raw ids of our people off it.
    const { suggestedMargin: _margin, createdBy: _createdBy, approvedBy: _approvedBy, ...publicInvoice } = invoiceRow as any;
    void _margin; void _createdBy; void _approvedBy;
    res.json({
      ...publicInvoice,
      lineItems,
      toBusiness: toBusiness ? { id: toBusiness.id, name: toBusiness.name } : null,
      fromBusiness: fromBusiness ? { id: fromBusiness.id, name: fromBusiness.name } : null,
      fromCountry: fromCountry ? { id: fromCountry.id, name: fromCountry.name } : null,
      timesheetDetails,
    });
  } catch (error: any) {
    console.error('Error fetching public invoice view:', error);
    res.status(500).json({ message: 'Failed to load invoice' });
  }
}

// Stripe Payment routes for SDP invoices (referenced from Stripe integration blueprint)
export async function createPaymentIntent(req: any, res: Response) {
  try {
    if (!stripe) {
      return res.status(503).json({ message: 'Payment processing is not configured. Please contact support.' });
    }

    const { id } = req.params;
    const userId = req.user?.id;
    
    // Check if user is authorized to pay this invoice (business user from the invoice's business)
    const invoice = await storage.getSdpInvoiceById(id);
    if (!invoice) {
      return res.status(404).json({ message: 'SDP invoice not found' });
    }

    // Only business users from the invoiced business can pay
    if (req.user?.userType !== 'business_user') {
      return res.status(403).json({ message: 'Only business users can pay invoices' });
    }

    // Verify the user belongs to the business being invoiced
    const userBusiness = await storage.getPrimaryBusinessForUser(userId);
    if (!userBusiness || userBusiness.id !== invoice.toBusinessId) {
      return res.status(403).json({ message: 'You can only pay invoices for your own business' });
    }

    // Only allow payment creation for issued or overdue invoices
    if (!['issued', 'overdue'].includes(invoice.status ?? '')) {
      return res.status(400).json({ message: 'Invoice cannot be paid in its current status' });
    }

    // Create payment intent for the total amount
    const totalAmountInCents = Math.round(parseFloat(invoice.totalAmount) * 100);
    
    const paymentIntent = await stripe.paymentIntents.create({
      amount: totalAmountInCents,
      currency: invoice.currency.toLowerCase(),
      automatic_payment_methods: {
        enabled: true
      },
      metadata: {
        sdpInvoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        businessId: invoice.toBusinessId,
        userId: userId
      }
    });

    res.json({ 
      clientSecret: paymentIntent.client_secret,
      amount: invoice.totalAmount,
      currency: invoice.currency,
      invoiceNumber: invoice.invoiceNumber
    });
  } catch (error: any) {
    console.error('Error creating payment intent for SDP invoice:', error);
    res.status(500).json({ message: 'Error creating payment intent' });
  }
}

export async function confirmPayment(req: any, res: Response) {
  try {
    const { id } = req.params;
    const { paymentIntentId } = req.body;
    const userId = req.user?.id;

    if (!stripe) {
      return res.status(503).json({ message: 'Payment processing is not configured' });
    }

    // Get the invoice and verify it exists
    const invoice = await storage.getSdpInvoiceById(id);
    if (!invoice) {
      return res.status(404).json({ message: 'SDP invoice not found' });
    }

    // Only business users from the invoiced business can confirm payment
    if (req.user?.userType !== 'business_user') {
      return res.status(403).json({ message: 'Only business users can confirm invoice payments' });
    }

    // Verify the user belongs to the business being invoiced
    const userBusiness = await storage.getPrimaryBusinessForUser(userId);
    if (!userBusiness || userBusiness.id !== invoice.toBusinessId) {
      return res.status(403).json({ message: 'You can only confirm payments for your own business invoices' });
    }

    // Only allow payment confirmation for issued or overdue invoices
    if (!['issued', 'overdue'].includes(invoice.status ?? '')) {
      return res.status(400).json({ message: 'Invoice cannot be paid in its current status' });
    }

    // Verify payment intent was successful
    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
    
    if (paymentIntent.status !== 'succeeded') {
      return res.status(400).json({ message: 'Payment was not successful' });
    }

    // CRITICAL SECURITY VALIDATION: Verify the payment intent matches this specific invoice
    if (paymentIntent.metadata.sdpInvoiceId !== id) {
      return res.status(400).json({ message: 'Payment intent does not match invoice' });
    }

    if (paymentIntent.metadata.businessId !== invoice.toBusinessId) {
      return res.status(400).json({ message: 'Payment intent business does not match invoice business' });
    }

    if (paymentIntent.metadata.userId !== userId) {
      return res.status(400).json({ message: 'Payment intent user does not match current user' });
    }

    // Verify payment amount matches invoice total (convert to cents for comparison)
    const invoiceAmountInCents = Math.round(parseFloat(invoice.totalAmount) * 100);
    if (paymentIntent.amount !== invoiceAmountInCents) {
      return res.status(400).json({ message: 'Payment amount does not match invoice total' });
    }

    // Verify currency matches
    if (paymentIntent.currency.toLowerCase() !== invoice.currency.toLowerCase()) {
      return res.status(400).json({ message: 'Payment currency does not match invoice currency' });
    }

    // Update invoice status to paid (this automatically sets paidAt timestamp)
    await storage.updateSdpInvoiceStatus(id, 'paid');

    const updatedInvoice = await storage.getSdpInvoiceById(id);
    
    res.json({ 
      message: 'Payment confirmed successfully',
      invoice: updatedInvoice,
      paymentIntentId: paymentIntent.id
    });
  } catch (error: any) {
    console.error('Error confirming payment for SDP invoice:', error);
    res.status(500).json({ message: clientErrorMessage(error, 'Error confirming payment') });
  }
}

// Send SDP Invoice via email
export async function sendInvoice(req: any, res: Response) {
  try {
    const { id } = req.params;
    
    // Get invoice details
    const invoice = await storage.getSdpInvoiceById(id);
    if (!invoice) {
      return res.status(404).json({ message: 'SDP invoice not found' });
    }
    
    // Only allow sending of issued invoices
    if (invoice.status !== 'issued') {
      return res.status(400).json({ 
        message: 'Can only send invoices in issued status' 
      });
    }
    
    // Get business details for email
    const business = await storage.getBusinessById(invoice.toBusinessId);
    if (!business) {
      return res.status(404).json({ message: 'Business not found' });
    }
    
    // Get business owner for email address
    const businessOwner = await storage.getUser(business.ownerId);
    if (!businessOwner || !businessOwner.email) {
      return res.status(400).json({ 
        message: 'Business owner email not found' 
      });
    }
    
    // Get country details for email
    const country = await storage.getCountryById(invoice.fromCountryId);
    if (!country) {
      return res.status(404).json({ message: 'Country not found' });
    }
    
    // Format due date for email
    const dueDate = new Date(invoice.dueDate).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
    
    // Build secure view link for this invoice
    const baseUrl = getEmailBaseUrl();
    const viewLink = (invoice as any).viewToken ? `${baseUrl}/invoice/view/${(invoice as any).viewToken}` : null;
    
    // For unregistered host clients (no platform access), generate Stripe Payment Link
    // Registered businesses use the in-platform Stripe checkout instead
    let stripePaymentLink: string | null = null;
    if (business.isRegistered === false && stripe) {
      try {
        const amountInCents = Math.round(parseFloat(invoice.totalAmount) * 100);
        // Create a Stripe Price on-the-fly for this invoice amount
        const price = await stripe.prices.create({
          currency: invoice.currency.toLowerCase(),
          unit_amount: amountInCents,
          product_data: {
            name: `Invoice ${invoice.invoiceNumber}`,
            metadata: { sdpInvoiceId: invoice.id },
          },
        });
        // Create Payment Link — payer bears Stripe processing fees (standard behaviour)
        const paymentLink = await stripe.paymentLinks.create({
          line_items: [{ price: price.id, quantity: 1 }],
          metadata: { sdpInvoiceId: invoice.id },
          after_completion: { type: 'redirect', redirect: { url: viewLink || baseUrl } },
        });
        stripePaymentLink = paymentLink.url;
        // Persist the payment link on the invoice record
        await storage.updateSdpInvoice(id, { stripePaymentLink } as any);
        console.log(`Generated Stripe Payment Link for unregistered host client invoice ${invoice.invoiceNumber}`);
      } catch (stripeErr: any) {
        console.error('Failed to generate Stripe Payment Link:', stripeErr);
        // Don't block sending — payment link is optional
      }
    }
    
    // Determine recipient email: registered business uses ownerId, unregistered uses contactEmail
    const recipientEmail = businessOwner?.email || (business as any).contactEmail;
    if (!recipientEmail) {
      return res.status(400).json({ message: 'No email address found for invoice recipient' });
    }
    
    // Send email using the email service
    const emailSent = await emailService.sendSdpInvoiceEmail(
      recipientEmail,
      business.name,
      invoice.invoiceNumber,
      invoice.totalAmount,
      invoice.currency,
      dueDate,
      invoice.description,
      country.name,
      viewLink || undefined,
      stripePaymentLink || undefined
    );
    
    if (emailSent) {
      // Mark invoice as sent
      await storage.markSdpInvoiceAsSent(id);
      
      const updatedInvoice = await storage.getSdpInvoiceById(id);
      res.json({ 
        message: 'Invoice sent successfully',
        invoice: updatedInvoice,
        viewLink,
        stripePaymentLink,
      });
    } else {
      res.status(500).json({ message: 'Failed to send invoice email' });
    }
  } catch (error: any) {
    console.error('Error sending SDP invoice:', error);
    res.status(500).json({ message: 'Failed to send SDP invoice' });
  }
}

// Mark SDP Invoice as paid (manual payment tracking)
export async function markInvoicePaid(req: any, res: Response) {
  try {
    const { id } = req.params;
    const { paidAmount, paidDate } = req.body;
    
    // Validate required fields
    if (!paidAmount || isNaN(parseFloat(paidAmount))) {
      return res.status(400).json({ message: 'Valid paid amount is required' });
    }
    
    // Get current invoice
    const invoice = await storage.getSdpInvoiceById(id);
    if (!invoice) {
      return res.status(404).json({ message: 'SDP invoice not found' });
    }
    
    // Only allow marking as paid for sent, issued, or overdue invoices
    if (!['sent', 'issued', 'overdue'].includes(invoice.status ?? '')) {
      return res.status(400).json({ 
        message: 'Can only mark sent, issued, or overdue invoices as paid' 
      });
    }
    
    // Parse and validate dates
    const paymentDate = paidDate ? new Date(paidDate) : new Date();
    
    // Mark as paid
    await storage.markSdpInvoiceAsPaid(id, paidAmount, paymentDate);

    const updatedInvoice = await storage.getSdpInvoiceById(id);
    res.json({
      message: 'Invoice marked as paid successfully',
      invoice: updatedInvoice
    });
  } catch (error: any) {
    console.error('Error marking SDP invoice as paid:', error);
    res.status(500).json({ message: 'Failed to mark SDP invoice as paid' });
  }
}

// Reverse a "mark as paid". Clears paidAt/paidAmount and demotes the invoice
// to `sent` / `issued` / `overdue` so the admin can edit it and mark paid
// again later.
export async function markInvoiceUnpaid(req: any, res: Response) {
  try {
    const { id } = req.params;
    const invoice = await storage.getSdpInvoiceById(id);
    if (!invoice) return res.status(404).json({ message: 'SDP invoice not found' });
    if (invoice.status !== 'paid') {
      return res.status(400).json({ message: 'Only paid invoices can be marked unpaid' });
    }

    await storage.markSdpInvoiceAsUnpaid(id);

    const updatedInvoice = await storage.getSdpInvoiceById(id);
    res.json({ message: 'Invoice marked as unpaid', invoice: updatedInvoice });
  } catch (error: any) {
    console.error('Error marking SDP invoice as unpaid:', error?.message ?? error);
    res.status(500).json({ message: 'Failed to mark SDP invoice as unpaid' });
  }
}

// Resend SDP Invoice (re-sends email for already-sent invoices)
export async function resendInvoice(req: any, res: Response) {
  try {
    const { id } = req.params;

    const invoice = await storage.getSdpInvoiceById(id);
    if (!invoice) {
      return res.status(404).json({ message: 'SDP invoice not found' });
    }

    if (!['issued', 'sent', 'overdue'].includes(invoice.status ?? '')) {
      return res.status(400).json({ message: 'Can only resend issued, sent, or overdue invoices' });
    }

    const business = await storage.getBusinessById(invoice.toBusinessId);
    if (!business) return res.status(404).json({ message: 'Business not found' });

    const businessOwner = await storage.getUser(business.ownerId);
    const country = await storage.getCountryById(invoice.fromCountryId);
    if (!country) return res.status(404).json({ message: 'Country not found' });

    const dueDate = new Date(invoice.dueDate).toLocaleDateString('en-US', {
      year: 'numeric', month: 'long', day: 'numeric'
    });

    const baseUrl = getEmailBaseUrl();
    const viewLink = (invoice as any).viewToken ? `${baseUrl}/invoice/view/${(invoice as any).viewToken}` : null;

    let stripePaymentLink: string | null = (invoice as any).stripePaymentLink || null;
    if (!stripePaymentLink && business.isRegistered === false && stripe) {
      try {
        const amountInCents = Math.round(parseFloat(invoice.totalAmount) * 100);
        const price = await stripe.prices.create({
          currency: invoice.currency.toLowerCase(),
          unit_amount: amountInCents,
          product_data: { name: `Invoice ${invoice.invoiceNumber}`, metadata: { sdpInvoiceId: invoice.id } },
        });
        const paymentLink = await stripe.paymentLinks.create({
          line_items: [{ price: price.id, quantity: 1 }],
          metadata: { sdpInvoiceId: invoice.id },
          after_completion: { type: 'redirect', redirect: { url: viewLink || baseUrl } },
        });
        stripePaymentLink = paymentLink.url;
        await storage.updateSdpInvoice(id, { stripePaymentLink } as any);
      } catch (stripeErr: any) {
        console.error('Failed to generate Stripe Payment Link on resend:', stripeErr);
      }
    }

    const recipientEmail = businessOwner?.email || (business as any).contactEmail;
    if (!recipientEmail) {
      return res.status(400).json({ message: 'No email address found for invoice recipient' });
    }

    const emailSent = await emailService.sendSdpInvoiceEmail(
      recipientEmail, business.name, invoice.invoiceNumber,
      invoice.totalAmount, invoice.currency, dueDate,
      invoice.description, country.name,
      viewLink || undefined, stripePaymentLink || undefined
    );

    if (emailSent) {
      if (invoice.status === 'issued') {
        await storage.markSdpInvoiceAsSent(id);
      }
      const updatedInvoice = await storage.getSdpInvoiceById(id);
      res.json({ message: 'Invoice resent successfully', invoice: updatedInvoice });
    } else {
      res.status(500).json({ message: 'Failed to resend invoice email' });
    }
  } catch (error: any) {
    console.error('Error resending SDP invoice:', error);
    res.status(500).json({ message: 'Failed to resend SDP invoice' });
  }
}
