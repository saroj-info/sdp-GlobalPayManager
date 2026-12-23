/** Emails about invoices. */
import { renderEmailFromDatabase, sendEmail } from "./sender";
import {
  getInvoiceApprovedTemplate,
  getInvoiceRejectedTemplate,
  getSdpInvoiceTemplate,
} from "./templates/invoices";

export async function sendInvoiceApprovedEmail(to: string, workerName: string, invoiceNumber: string, amount: string): Promise<boolean> {
  // Try database template first, fallback to hardcoded
  let template = await renderEmailFromDatabase('invoice_approved', {
    workerName,
    invoiceNumber,
    amount,
  });
  
  if (!template) {
    template = getInvoiceApprovedTemplate(workerName, invoiceNumber, amount);
  }
  
  return sendEmail({
    to,
    subject: template.subject,
    html: template.html,
    text: template.text,
  });
}

export async function sendInvoiceRejectedEmail(to: string, workerName: string, invoiceNumber: string, reason: string): Promise<boolean> {
  // Try database template first, fallback to hardcoded
  let template = await renderEmailFromDatabase('invoice_rejected', {
    workerName,
    invoiceNumber,
    reason,
  });
  
  if (!template) {
    template = getInvoiceRejectedTemplate(workerName, invoiceNumber, reason);
  }
  
  return sendEmail({
    to,
    subject: template.subject,
    html: template.html,
    text: template.text,
  });
}

export async function sendSdpInvoiceEmail(
  to: string, 
  businessName: string, 
  invoiceNumber: string, 
  amount: string, 
  currency: string, 
  dueDate: string,
  description: string,
  fromCountryName: string,
  viewLink?: string,
  stripePaymentLink?: string
): Promise<boolean> {
  // Try database template first, fallback to hardcoded
  let template = await renderEmailFromDatabase('sdp_invoice', {
    businessName,
    invoiceNumber,
    amount,
    currency,
    dueDate,
    description,
    fromCountryName,
    viewLink,
    stripePaymentLink,
  });
  
  if (!template) {
    template = getSdpInvoiceTemplate(
      businessName, 
      invoiceNumber, 
      amount, 
      currency, 
      dueDate, 
      description, 
      fromCountryName,
      viewLink,
      stripePaymentLink
    );
  }
  
  return sendEmail({
    to,
    subject: template.subject,
    html: template.html,
    text: template.text,
  });
}
