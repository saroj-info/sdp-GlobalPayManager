/** Templates: invoices. */
import { escapeHtml } from "@shared/escapeHtml";
import { getEmailBaseUrl } from "../baseUrl";
import { type EmailTemplate } from "../types";

export function getInvoiceApprovedTemplate(workerName: string, invoiceNumber: string, amount: string): EmailTemplate {
  return {
    subject: `Invoice ${invoiceNumber} Approved - Payment Processing`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <div style="background-color: #059669; padding: 30px; text-align: center;">
          <h1 style="color: #ffffff !important; margin: 0; font-size: 28px; font-weight: bold;">Invoice Approved</h1>
        </div>
        
        <div style="padding: 30px; background-color: #ffffff;">
          <h2 style="color: #059669; margin-bottom: 20px; font-weight: bold;">Great news, ${escapeHtml(workerName)}!</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Your invoice <strong>#${escapeHtml(invoiceNumber)}</strong> for <strong>${escapeHtml(amount)}</strong> has been approved and is now being processed for payment.
          </p>
          
          <div style="background-color: #f0fdf4; border-left: 4px solid #10b981; padding: 20px; margin: 20px 0;">
            <p style="color: #374151; margin: 0;">
              <strong>Payment Timeline:</strong> Payments are typically processed within 3-5 business days after approval.
            </p>
          </div>
          
          <table width="100%" cellpadding="0" cellspacing="0" style="margin: 30px 0;">
            <tr>
              <td align="center">
                <a href="${getEmailBaseUrl()}/invoices" 
                   style="display: inline-block; background-color: #059669; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">
                  View Invoice Details
                </a>
              </td>
            </tr>
          </table>
        </div>
      </div>
    `,
    text: `Invoice Approved - ${workerName}\n\nYour invoice #${invoiceNumber} for ${amount} has been approved and is being processed for payment.\n\nView details: ${getEmailBaseUrl()}/invoices`
  };
}

export function getInvoiceRejectedTemplate(workerName: string, invoiceNumber: string, reason: string): EmailTemplate {
  return {
    subject: `Invoice ${invoiceNumber} Requires Attention`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <div style="background-color: #dc2626; padding: 30px; text-align: center;">
          <h1 style="color: #ffffff !important; margin: 0; font-size: 28px; font-weight: bold;">Invoice Review Required</h1>
        </div>
        
        <div style="padding: 30px; background-color: #ffffff;">
          <h2 style="color: #dc2626; margin-bottom: 20px; font-weight: bold;">Hello ${escapeHtml(workerName)},</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Your invoice <strong>#${escapeHtml(invoiceNumber)}</strong> requires some adjustments before it can be processed.
          </p>
          
          <div style="background-color: #fef2f2; border-left: 4px solid #ef4444; padding: 20px; margin: 20px 0;">
            <p style="color: #374151; margin: 0;">
              <strong>Reason:</strong> ${escapeHtml(reason)}
            </p>
          </div>
          
          <p style="color: #374151; line-height: 1.6;">
            Please review and resubmit your invoice with the necessary corrections.
          </p>
          
          <table width="100%" cellpadding="0" cellspacing="0" style="margin: 30px 0;">
            <tr>
              <td align="center">
                <a href="${getEmailBaseUrl()}/invoices" 
                   style="display: inline-block; background-color: #dc2626; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">
                  Review Invoice
                </a>
              </td>
            </tr>
          </table>
        </div>
      </div>
    `,
    text: `Invoice Review Required - ${workerName}\n\nYour invoice #${invoiceNumber} requires adjustments.\n\nReason: ${reason}\n\nReview: ${getEmailBaseUrl()}/invoices`
  };
}

export function getSdpInvoiceTemplate(
  businessName: string, 
  invoiceNumber: string, 
  amount: string, 
  currency: string, 
  dueDate: string,
  description: string,
  fromCountryName: string,
  viewLink?: string,
  stripePaymentLink?: string
): EmailTemplate {
  const viewInvoiceButton = viewLink
    ? `<a href="${escapeHtml(viewLink)}" style="display: inline-block; background-color: #1e40af; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px; margin-right: 10px;">View Invoice</a>`
    : `<a href="${getEmailBaseUrl()}/dashboard" style="display: inline-block; background-color: #1e40af; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px; margin-right: 10px;">View Invoice Online</a>`;
  
  const payNowButton = stripePaymentLink
    ? `<a href="${escapeHtml(stripePaymentLink)}" style="display: inline-block; background-color: #059669; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">Pay Now</a>`
    : `<a href="${getEmailBaseUrl()}/invoices" style="display: inline-block; background-color: #059669; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">Make Payment</a>`;

  return {
    subject: `SDP Global Pay Invoice ${invoiceNumber} - ${businessName}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <div style="background-color: #1e40af; padding: 30px; text-align: center;">
          <h1 style="color: #ffffff !important; margin: 0; font-size: 28px; font-weight: bold;">SDP Global Pay</h1>
          <p style="color: #e5e7eb !important; margin: 10px 0 0 0; font-size: 16px;">Employment Services Invoice</p>
        </div>
        
        <div style="padding: 30px; background-color: #ffffff;">
          <h2 style="color: #1e40af; margin-bottom: 20px; font-weight: bold;">Invoice ${escapeHtml(invoiceNumber)}</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Dear ${escapeHtml(businessName)} Team,
          </p>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Please find your invoice for employment services provided by SDP Global Pay ${escapeHtml(fromCountryName)}.
          </p>
          
          <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px; margin: 20px 0;">
            <h3 style="color: #1e40af; margin: 0 0 15px 0; font-size: 18px; font-weight: bold;">Invoice Details</h3>
            <table style="width: 100%; color: #374151;">
              <tr style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 8px 0; font-weight: bold;">Invoice Number:</td>
                <td style="padding: 8px 0;">${escapeHtml(invoiceNumber)}</td>
              </tr>
              <tr style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 8px 0; font-weight: bold;">Amount:</td>
                <td style="padding: 8px 0; font-size: 18px; font-weight: bold; color: #1e40af;">${escapeHtml(amount)} ${escapeHtml(currency)}</td>
              </tr>
              <tr style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 8px 0; font-weight: bold;">Due Date:</td>
                <td style="padding: 8px 0;">${escapeHtml(dueDate)}</td>
              </tr>
              <tr>
                <td style="padding: 8px 0; font-weight: bold;">Services:</td>
                <td style="padding: 8px 0;">${escapeHtml(description)}</td>
              </tr>
            </table>
          </div>
          
          <div style="background-color: #ecfdf5; border-left: 4px solid #10b981; padding: 20px; margin: 20px 0;">
            <p style="color: #374151; margin: 0;">
              <strong>Payment Instructions:</strong> Please remit payment by the due date to avoid any service interruptions.${stripePaymentLink ? ' Click <strong>Pay Now</strong> below to pay securely online — no account required.' : ' You can pay online through your SDP Global Pay dashboard or contact us for alternative payment methods.'}
            </p>
          </div>
          
          <table width="100%" cellpadding="0" cellspacing="0" style="margin: 30px 0;">
            <tr>
              <td align="center">
                ${viewInvoiceButton}
                ${payNowButton}
              </td>
            </tr>
          </table>
          
          <p style="color: #6b7280; font-size: 14px; margin-top: 30px;">
            For any questions regarding this invoice, please contact our billing team at billing@sdpglobalpay.com or through your dashboard.
          </p>
        </div>
        
        <div style="background-color: #f9fafb; padding: 20px; text-align: center; color: #6b7280; font-size: 12px;">
          <p style="margin: 0;">© 2025 SDP Global Pay. Making global contracting and employment easy.</p>
          <p style="margin: 5px 0 0 0;">This invoice was generated automatically. Please do not reply to this email.</p>
        </div>
      </div>
    `,
    text: `SDP Global Pay Invoice ${invoiceNumber}

Dear ${businessName} Team,

Please find your invoice for employment services provided by SDP Global Pay ${fromCountryName}.

Invoice Details:
- Invoice Number: ${invoiceNumber}
- Amount: ${amount} ${currency}
- Due Date: ${dueDate}
- Services: ${description}

${viewLink ? `View invoice: ${viewLink}` : `View invoice online: ${getEmailBaseUrl()}/dashboard`}
${stripePaymentLink ? `Pay now: ${stripePaymentLink}` : `Make payment: ${getEmailBaseUrl()}/invoices`}

For questions, contact: billing@sdpglobalpay.com

© 2025 SDP Global Pay. Making global contracting and employment easy.`
  };
}
