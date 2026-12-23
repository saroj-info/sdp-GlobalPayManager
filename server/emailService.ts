import { Resend } from 'resend';
import { storage } from './storage';
import { escapeHtml } from '@shared/escapeHtml';
import type { ApproverDayRow } from './modules/timesheet-approval/types';
import { groupContractSummary, type ContractSummaryRow } from '@shared/contractSummary';
import { getEngagementTypeLabel } from '@shared/engagementTypes';
import {
  QUOTE_ENGAGEMENT_CATEGORY_LABELS,
  QUOTE_RATE_TYPE_LABELS,
  QUOTE_RATE_UNIT_LABELS,
  fmtQuoteMoney,
  quoteCandidateName,
  type QuoteEngagementCategory,
  type QuoteRateType,
} from '@shared/quotes';
import type { QuoteEmailArgs, QuoteResponseEmailArgs } from './modules/quotes/types';

// Initialize Resend with API key from environment variables (only if available)
let resend: Resend | null = null;
if (process.env.RESEND_API_KEY) {
  resend = new Resend(process.env.RESEND_API_KEY);
}

export interface EmailOptions {
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  from?: string;
  cc?: string | string[];
  bcc?: string | string[];
  attachments?: Array<{
    filename: string;
    content?: Buffer | string;
    path?: string;
    contentType?: string;
  }>;
}

export interface EmailTemplate {
  subject: string;
  html: string;
  text?: string;
}

const escHtml = escapeHtml;

/** The per-day table of a timesheet (one row per day, weekends included) used by the timesheet emails. */
function timesheetDayTableHtml(rows: ApproverDayRow[], totalLabel: string): string {
  if (rows.length === 0) return '';
  const esc = escHtml;
  const cell = 'padding: 6px 8px; border-bottom: 1px solid #e5e7eb; font-size: 13px;';
  const head = 'padding: 6px 8px; font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.04em;';
  const rowsHtml = rows.map((r) => {
    const color = r.hasEntry ? '#111827' : '#9ca3af';
    const bg = r.isWeekend ? '#f9fafb' : '#ffffff';
    const time = r.startTime && r.endTime
      ? `${esc(r.startTime)} – ${esc(r.endTime)}${r.breakHours ? ` <span style="color:#b45309;">(${esc(r.breakHours)}h break)</span>` : ''}`
      : '';
    return `<tr style="background-color: ${bg};">
          <td style="${cell} color: ${color}; white-space: nowrap;">${esc(r.label)}${r.isWeekend ? ' <span style="color:#9ca3af; font-size:11px;">(weekend)</span>' : ''}</td>
          <td style="${cell} color: #6b7280; font-size: 12px;">${time}</td>
          <td style="${cell} color: ${color}; font-weight: 600; text-align: right; white-space: nowrap;">${esc(r.valueLabel)}</td>
          <td style="${cell} color: #374151; font-size: 12px;">${esc(r.description ?? '')}</td>
        </tr>`;
  }).join('');
  return `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse; margin: 8px 0 16px 0;">
        <tr style="background-color: #f3f4f6;">
          <th align="left" style="${head}">Day</th>
          <th align="left" style="${head}">Time</th>
          <th align="right" style="${head}">Hours / days</th>
          <th align="left" style="${head}">Notes</th>
        </tr>
        ${rowsHtml}
        <tr>
          <td colspan="2" style="padding: 8px; font-size: 13px; font-weight: 600; color: #111827;">Total</td>
          <td style="padding: 8px; font-size: 13px; font-weight: 700; color: #111827; text-align: right;">${esc(totalLabel)}</td>
          <td></td>
        </tr>
      </table>`;
}

/** The same rows for the plain-text part of the email. */
function timesheetDayRowsText(rows: ApproverDayRow[]): string {
  return rows.map((r) => {
    const time = r.startTime && r.endTime ? ` (${r.startTime}–${r.endTime}${r.breakHours ? `, ${r.breakHours}h break` : ''})` : '';
    return `  ${r.label}${r.isWeekend ? ' (weekend)' : ''}: ${r.valueLabel}${time}${r.description ? ` — ${r.description}` : ''}`;
  }).join('\n');
}

class EmailService {
  private defaultFrom: string;
  private lastEmailAudit: any = null;

  constructor() {
    // Use EMAIL_FROM environment variable or default to Resend's onboarding email
    // Resend's onboarding@resend.dev requires no domain verification and works immediately
    const emailFrom = process.env.EMAIL_FROM || 'onboarding@resend.dev';
    this.defaultFrom = `SDP Global Pay <${emailFrom}>`;
    
    // Log the effective email configuration on startup
    console.log(`📧 Email Service Configuration:`);
    console.log(`   Default From: ${this.defaultFrom}`);
    console.log(`   Domain: ${emailFrom.split('@')[1]}`);
    if (emailFrom.includes('resend.dev')) {
      console.log(`   Using Resend's onboarding email (no verification needed) ✅`);
    } else {
      console.log(`   Using custom domain - ensure it's verified in Resend dashboard`);
    }
  }

  // Database template rendering with fallback to hardcoded templates
  private async renderEmailFromDatabase(
    templateKey: string,
    variables: Record<string, any>,
    options?: { locale?: string; scopeType?: string; scopeId?: string }
  ): Promise<EmailTemplate | null> {
    try {
      const rendered = await storage.renderEmailTemplate(templateKey, variables, options);
      if (rendered) {
        return {
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
        };
      }
    } catch (error) {
      console.warn(`⚠️ Failed to render template from database for key "${templateKey}":`, error);
      console.log(`   Falling back to hardcoded template...`);
    }
    return null;
  }

  /**
   * Resolve the sender configuration for the outgoing mail.
   *
   * Priority (highest wins):
   *   1. Per-call `options.from` (existing behaviour — used by tests / edge
   *      cases; when present, headers derive their domain from it too).
   *   2. `email_settings` row (singleton table, admin-editable). Provides
   *      the display name, local part, and reply-to local part; domain is
   *      still taken from `EMAIL_FROM` since DNS isn't in the DB.
   *   3. `EMAIL_FROM` env var — full address, wrapped in the "SDP Global
   *      Pay <...>" display name.
   *   4. Resend's shared onboarding domain (`onboarding@resend.dev`) as
   *      a last-resort fallback. Emails sent from here will almost
   *      always land in spam; production should always set EMAIL_FROM.
   */
  private async resolveSenderConfig(overrideFrom?: string): Promise<{
    from: string;
    replyTo?: string;
    domain: string;
  }> {
    if (overrideFrom) {
      const domain = overrideFrom.match(/@([^>\s]+)/)?.[1] ?? 'resend.dev';
      return { from: overrideFrom, domain };
    }

    const envFrom = process.env.EMAIL_FROM || 'onboarding@resend.dev';
    const envDomain = envFrom.split('@')[1] || 'resend.dev';

    let displayName = 'SDP Global Pay';
    let localPart = envFrom.split('@')[0];
    let replyToLocalPart: string | undefined;
    try {
      const settings = await storage.getEmailSettings();
      if (settings) {
        if (settings.defaultFromDisplayName) displayName = settings.defaultFromDisplayName;
        if (settings.defaultFromLocalPart)  localPart = settings.defaultFromLocalPart;
        if (settings.replyToLocalPart)      replyToLocalPart = settings.replyToLocalPart;
      }
    } catch (err) {
      // Never let a DB blip stop mail — fall back to env-only.
      console.warn('[email] getEmailSettings failed, using env fallback:', (err as any)?.message ?? err);
    }

    const from = `${displayName} <${localPart}@${envDomain}>`;
    const replyTo = replyToLocalPart
      ? `${replyToLocalPart}@${envDomain}`
      : (process.env.EMAIL_REPLY_TO || undefined);

    return { from, replyTo, domain: envDomain };
  }

  async sendEmail(options: EmailOptions): Promise<boolean> {
    if (!process.env.RESEND_API_KEY || !resend) {
      console.warn('RESEND_API_KEY not configured - email functionality disabled');
      return false;
    }

    try {
      const senderConfig = await this.resolveSenderConfig(options.from);
      const fromAddress = senderConfig.from;

      // Deliverability headers. `List-Unsubscribe` is required by Gmail /
      // Yahoo / Outlook 2024 rules for bulk-ish mail; missing it silently
      // lowers the domain's reputation. `List-Unsubscribe-Post` opts in to
      // Gmail's one-click unsubscribe UX. `mailto:unsubscribe@<domain>`
      // doesn't need to be a real inbox — a catch-all rule handles it.
      const deliverabilityHeaders: Record<string, string> = {
        'List-Unsubscribe': `<mailto:unsubscribe@${senderConfig.domain}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      };

      const { data, error } = await resend.emails.send({
        from: fromAddress,
        to: Array.isArray(options.to) ? options.to : [options.to],
        cc: options.cc ? (Array.isArray(options.cc) ? options.cc : [options.cc]) : undefined,
        bcc: options.bcc ? (Array.isArray(options.bcc) ? options.bcc : [options.bcc]) : undefined,
        replyTo: senderConfig.replyTo,
        subject: options.subject,
        text: options.text || '',
        html: options.html,
        headers: deliverabilityHeaders,
        attachments: options.attachments?.map(att => ({
          filename: att.filename,
          content: att.content,
          path: att.path,
          contentType: att.contentType,
        })),
      });

      if (error) {
        console.error('Failed to send email:', error);
        return false;
      }

      console.log('Email sent successfully:', data?.id);
      
      // Track the email audit for diagnostics
      this.lastEmailAudit = {
        timestamp: new Date().toISOString(),
        from: fromAddress,
        to: Array.isArray(options.to) ? options.to : [options.to],
        subject: options.subject,
        domain: fromAddress.split('@')[1]?.split('>')[0],
        resendMessageId: data?.id,
        success: true
      };
      
      return true;
    } catch (error) {
      console.error('Failed to send email:', error);
      
      // Track failed email audit for diagnostics
      const fromAddress = options.from || this.defaultFrom;
      this.lastEmailAudit = {
        timestamp: new Date().toISOString(),
        from: fromAddress,
        to: Array.isArray(options.to) ? options.to : [options.to],
        subject: options.subject,
        domain: fromAddress.split('@')[1]?.split('>')[0],
        error: error,
        success: false
      };
      
      return false;
    }
  }

  getLastEmailAudit() {
    return this.lastEmailAudit;
  }

  // Convenience methods for common email types
  async sendWelcomeEmail(to: string, workerName: string, businessName: string): Promise<boolean> {
    // Try database template first, fallback to hardcoded
    let template = await this.renderEmailFromDatabase('welcome_after_signup', {
      workerName,
      businessName,
    });
    
    if (!template) {
      template = getWelcomeEmailTemplate(workerName, businessName);
    }
    
    return this.sendEmail({
      to,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
  }

  async sendInvoiceApprovedEmail(to: string, workerName: string, invoiceNumber: string, amount: string): Promise<boolean> {
    // Try database template first, fallback to hardcoded
    let template = await this.renderEmailFromDatabase('invoice_approved', {
      workerName,
      invoiceNumber,
      amount,
    });
    
    if (!template) {
      template = getInvoiceApprovedTemplate(workerName, invoiceNumber, amount);
    }
    
    return this.sendEmail({
      to,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
  }

  async sendInvoiceRejectedEmail(to: string, workerName: string, invoiceNumber: string, reason: string): Promise<boolean> {
    // Try database template first, fallback to hardcoded
    let template = await this.renderEmailFromDatabase('invoice_rejected', {
      workerName,
      invoiceNumber,
      reason,
    });
    
    if (!template) {
      template = getInvoiceRejectedTemplate(workerName, invoiceNumber, reason);
    }
    
    return this.sendEmail({
      to,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
  }

  async sendSdpInvoiceEmail(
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
    let template = await this.renderEmailFromDatabase('sdp_invoice', {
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
    
    return this.sendEmail({
      to,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
  }

  async sendContractReadyEmail(to: string, workerName: string, businessName: string, contractType: string): Promise<boolean> {
    // Try database template first, fallback to hardcoded
    let template = await this.renderEmailFromDatabase('contract_ready', {
      workerName,
      businessName,
      contractType,
    });
    
    if (!template) {
      template = getContractReadyTemplate(workerName, businessName, contractType);
    }
    
    return this.sendEmail({
      to,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
  }

  async sendContractRequestEmail(to: string, businessName: string, workerName: string, contractType: string, roleName: string, requestorName: string): Promise<boolean> {
    // Try database template first, fallback to hardcoded
    let template = await this.renderEmailFromDatabase('contract_request_submitted', {
      businessName,
      workerName,
      contractType,
      roleName,
      requestorName,
    });
    
    if (!template) {
      template = getContractRequestTemplate(businessName, workerName, contractType, roleName, requestorName);
    }
    
    return this.sendEmail({
      to,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
  }

  async sendReportEmail(options: {
    to: string[];
    subject?: string;
    message?: string;
    reportData: any[];
    reportType: string;
    format: string;
  }): Promise<boolean> {
    const template = getReportEmailTemplate(options.message, options.reportType, options.format);
    
    // Generate the report file content
    let attachmentContent: Buffer;
    let filename: string;
    let contentType: string;
    
    if (options.format === 'xlsx') {
      const XLSX = await import('xlsx');
      const worksheet = XLSX.utils.json_to_sheet(options.reportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, options.reportType);
      
      attachmentContent = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
      filename = `${options.reportType}-report.xlsx`;
      contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    } else if (options.format === 'pdf') {
      // For PDF, we'll use pdfkit which is Node.js compatible
      const { default: PDFDocument } = await import('pdfkit');
      
      const doc = new PDFDocument();
      const chunks: Buffer[] = [];
      
      // Capture PDF content in memory
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      
      // Create PDF content
      doc.fontSize(20);
      doc.text(`${options.reportType.toUpperCase()} Report`, 50, 50);
      doc.moveDown();
      
      if (options.reportData.length > 0) {
        doc.fontSize(12);
        
        // Add table headers
        const columns = Object.keys(options.reportData[0]);
        let currentY = doc.y + 20;
        
        // Simple table implementation
        columns.forEach((col, i) => {
          doc.text(col, 50 + (i * 100), currentY, { width: 100 });
        });
        
        currentY += 20;
        
        // Add data rows (limit to prevent oversized PDFs)
        const maxRows = Math.min(options.reportData.length, 50);
        for (let row = 0; row < maxRows; row++) {
          const rowData = options.reportData[row];
          columns.forEach((col, i) => {
            const value = rowData[col] || '';
            doc.text(String(value).substring(0, 15), 50 + (i * 100), currentY, { width: 100 });
          });
          currentY += 15;
          
          // Add new page if needed
          if (currentY > 700) {
            doc.addPage();
            currentY = 50;
          }
        }
        
        if (options.reportData.length > maxRows) {
          doc.text(`... and ${options.reportData.length - maxRows} more rows`, 50, currentY);
        }
      }
      
      // End the document and wait for completion
      await new Promise<void>((resolve) => {
        doc.on('end', resolve);
        doc.end();
      });
      
      attachmentContent = Buffer.concat(chunks);
      filename = `${options.reportType}-report.pdf`;
      contentType = 'application/pdf';
    } else {
      throw new Error(`Unsupported format: ${options.format}`);
    }
    
    return this.sendEmail({
      to: options.to,
      subject: options.subject || template.subject,
      html: template.html,
      text: template.text,
      attachments: [{
        filename,
        content: attachmentContent,
        contentType,
      }],
    });
  }

  async sendSdpUserInvite(to: string, inviteToken: string, invitedByName: string, sdpRole: string): Promise<boolean> {
    const template = getSdpUserInviteTemplate(inviteToken, invitedByName, sdpRole);
    return this.sendEmail({
      to,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
  }

  async sendBusinessUserInvite(to: string, inviteToken: string, invitedByName: string, businessName: string): Promise<boolean> {
    const template = getBusinessUserInviteTemplate(inviteToken, invitedByName, businessName);
    return this.sendEmail({
      to,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
  }

  async sendHostClientCredentialsEmail(to: string, firstName: string, businessName: string, tempPassword: string): Promise<boolean> {
    const loginLink = `${getEmailBaseUrl()}/login`;
    const safeName = firstName?.trim() || 'there';
    return this.sendEmail({
      to,
      subject: `Your SDP Global Pay account for ${businessName} is ready`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Welcome, ${escHtml(safeName)}!</h2>
          <p>An account has been created for you on SDP Global Pay so that <strong>${escHtml(businessName)}</strong> can review and approve work performed for your business.</p>
          <p>You can sign in with the following temporary credentials:</p>
          <div style="background:#f3f4f6;padding:12px 16px;border-radius:6px;margin:12px 0;font-family:monospace;">
            <div><strong>Email:</strong> ${escHtml(to)}</div>
            <div><strong>Temporary password:</strong> ${escHtml(tempPassword)}</div>
          </div>
          <p>Please log in and change your password from <em>Settings → Change Password</em> as soon as possible.</p>
          <a href="${escHtml(loginLink)}" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;font-weight:bold;">Log in to SDP Global Pay</a>
          <p style="margin-top:16px;color:#6b7280;font-size:14px;">If you did not expect this, you can safely ignore this email.</p>
        </div>
      `,
      text: `Welcome ${safeName}!\n\nAn account has been created for you on SDP Global Pay for ${businessName}.\n\nEmail: ${to}\nTemporary password: ${tempPassword}\n\nLog in: ${loginLink}\n\nPlease change your password after first login from Settings > Change Password.`,
    });
  }

  /**
   * Login details for a worker created from a converted quote
   * (modules/quotes/quoteWorker.ts). The contract itself arrives separately
   * when SDP sends it for signing.
   */
  async sendWorkerCredentialsEmail(opts: { to: string; firstName: string; businessName: string; tempPassword: string }): Promise<boolean> {
    const esc = (v: unknown) => String(v ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const loginLink = `${getEmailBaseUrl()}/login`;
    const name = opts.firstName?.trim() || 'there';
    return this.sendEmail({
      to: opts.to,
      subject: `Your SDP Global Pay login for ${opts.businessName}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Welcome, ${esc(name)}!</h2>
          <p>An SDP Global Pay account has been created for you for your engagement with <strong>${esc(opts.businessName)}</strong>. You will use it to review and sign your contract, submit timesheets and view your payslips.</p>
          <p>You can sign in with these temporary details:</p>
          <div style="background:#f3f4f6;padding:12px 16px;border-radius:6px;margin:12px 0;font-family:monospace;">
            <div><strong>Email:</strong> ${esc(opts.to)}</div>
            <div><strong>Temporary password:</strong> ${esc(opts.tempPassword)}</div>
          </div>
          <p>Please log in and change your password from <em>Settings → Change Password</em> as soon as possible.</p>
          <a href="${loginLink}" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;font-weight:bold;">Log in to SDP Global Pay</a>
          <p style="margin-top:16px;color:#374151;font-size:14px;">Your contract will be sent to you in a separate email when it is ready for signing.</p>
          <p style="margin-top:16px;color:#6b7280;font-size:14px;">If you did not expect this, you can safely ignore this email.</p>
        </div>
      `,
      text: `Welcome ${name}!\n\nAn SDP Global Pay account has been created for you for your engagement with ${opts.businessName}.\n\nEmail: ${opts.to}\nTemporary password: ${opts.tempPassword}\n\nLog in: ${loginLink}\n\nPlease change your password after first login from Settings > Change Password.\nYour contract will be sent to you in a separate email when it is ready for signing.`,
    });
  }

  /** A business asked to engage workers through itself: tell SDP (SDP_NOTIFY_EMAIL). */
  async sendEntityRequestSubmittedEmail(opts: { businessName: string; countryName: string; resubmission: boolean }): Promise<boolean> {
    const esc = (v: unknown) => String(v ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const link = `${getEmailBaseUrl()}/employing-entities`;
    const verb = opts.resubmission ? 'resubmitted its request' : 'requested';
    return this.sendEmail({
      to: process.env.SDP_NOTIFY_EMAIL || 'onboard@sdpglobalpay.com',
      subject: `${opts.businessName} ${opts.resubmission ? 'resubmitted' : 'requested'} to engage workers through its own business`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Request to review</h2>
          <p><strong>${esc(opts.businessName)}</strong> has ${verb} to engage workers through its own business in <strong>${esc(opts.countryName)}</strong>.</p>
          <a href="${link}" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;font-weight:bold;">Review the request</a>
        </div>
      `,
      text: `${opts.businessName} has ${verb} to engage workers through its own business in ${opts.countryName}.\n\nReview it: ${link}`,
    });
  }

  /** SDP decided a business's request: tell the business. */
  async sendEntityRequestDecisionEmail(opts: {
    to: string;
    businessName: string;
    countryName: string;
    decision: 'approved' | 'rejected' | 'more_info_requested' | 'revoked';
    note?: string | null;
  }): Promise<boolean> {
    const esc = (v: unknown) => String(v ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const link = `${getEmailBaseUrl()}/business-profile?tab=employing`;
    const headline: Record<typeof opts.decision, string> = {
      approved: `You can now engage workers through ${opts.businessName} in ${opts.countryName}`,
      rejected: `Your request to engage workers through ${opts.businessName} was not approved`,
      more_info_requested: `SDP Global Pay needs more information about your request`,
      revoked: `Engaging workers through ${opts.businessName} has been turned off`,
    };
    const body: Record<typeof opts.decision, string> = {
      approved: `When you create a contract for work in ${opts.countryName}, you can now choose your own business as the employer. You run payroll for those workers; SDP Global Pay invoices its fees only. Other countries continue to use SDP Global Pay as the employer.`,
      rejected: `Contracts in ${opts.countryName} continue to use SDP Global Pay as the employer. You can submit a new request from your business details.`,
      more_info_requested: `Please update your request from your business details and resubmit it.`,
      revoked: `New contracts in ${opts.countryName} will use SDP Global Pay as the employer. Existing contracts are not changed.`,
    };
    const note = opts.note?.trim();
    return this.sendEmail({
      to: opts.to,
      subject: headline[opts.decision],
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>${esc(headline[opts.decision])}</h2>
          <p>${esc(body[opts.decision])}</p>
          ${note ? `<div style="background:#f3f4f6;padding:12px 16px;border-radius:6px;margin:12px 0;"><strong>Message from SDP Global Pay:</strong><br/>${esc(note).replace(/\n/g, '<br/>')}</div>` : ''}
          <a href="${link}" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;font-weight:bold;">Open your request</a>
        </div>
      `,
      text: `${headline[opts.decision]}\n\n${body[opts.decision]}${note ? `\n\nMessage from SDP Global Pay:\n${note}` : ''}\n\nOpen your request: ${link}`,
    });
  }

  async sendWorkerInvitationEmail(to: string, firstName: string, inviteToken: string, businessName: string): Promise<boolean> {
    const signupLink = `${getEmailBaseUrl()}/signup?token=${inviteToken}&accountType=contractor`;
    return this.sendEmail({
      to,
      subject: `You've been invited to join ${businessName} on SDP Global Pay`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Welcome, ${firstName}!</h2>
          <p>${businessName} has added you to SDP Global Pay.</p>
          <p>Please click the button below to set up your account and complete onboarding:</p>
          <a href="${signupLink}" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;font-weight:bold;">Set Up My Account</a>
          <p style="margin-top:16px;color:#6b7280;font-size:14px;">This invitation link expires in 72 hours.</p>
          <p style="color:#6b7280;font-size:14px;">If you did not expect this invitation, you can safely ignore this email.</p>
        </div>
      `,
      text: `Welcome ${firstName}!\n\n${businessName} has added you to SDP Global Pay.\n\nSet up your account here: ${signupLink}\n\nThis link expires in 72 hours.`,
    });
  }

  /**
   * Notify the worker that an admin edited their profile. Sensitive fields
   * (bank account, tax IDs) arrive with their old/new values already masked
   * by the caller via `maskSensitive`. The intent is a heads-up + audit
   * trail, not a value re-broadcast, so we deliberately do not reprint the
   * raw new values here.
   */
  async sendWorkerDetailsUpdatedEmail(params: {
    to: string;
    workerName: string;
    changedByName: string;
    changes: Array<{ label: string; oldValueDisplay: string; newValueDisplay: string }>;
  }): Promise<boolean> {
    const { to, workerName, changedByName, changes } = params;
    const rows = changes
      .map(
        (c) => `
          <tr>
            <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;font-weight:600;">${escHtml(c.label)}</td>
            <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#6b7280;">${escHtml(c.oldValueDisplay || '—')}</td>
            <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#111827;">${escHtml(c.newValueDisplay || '—')}</td>
          </tr>`,
      )
      .join('');
    const textRows = changes
      .map((c) => `- ${c.label}: ${c.oldValueDisplay || '—'} → ${c.newValueDisplay || '—'}`)
      .join('\n');
    return this.sendEmail({
      to,
      subject: 'Your SDP Global Pay profile was updated',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 640px; margin: 0 auto;">
          <h2>Hi ${escHtml(workerName)},</h2>
          <p>Your profile on SDP Global Pay was just updated by <strong>${escHtml(changedByName)}</strong>.</p>
          <p style="color:#6b7280;font-size:14px;">Sensitive values (bank account, tax IDs) show only the last 4 characters below for security.</p>
          <table style="width:100%;border-collapse:collapse;margin-top:16px;">
            <thead>
              <tr style="background:#f3f4f6;">
                <th align="left" style="padding:8px 12px;border-bottom:1px solid #e5e7eb;">Field</th>
                <th align="left" style="padding:8px 12px;border-bottom:1px solid #e5e7eb;">From</th>
                <th align="left" style="padding:8px 12px;border-bottom:1px solid #e5e7eb;">To</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
          <p style="margin-top:24px;color:#6b7280;font-size:14px;">If this wasn't expected, please contact SDP support immediately.</p>
        </div>
      `,
      text:
        `Hi ${workerName},\n\n` +
        `Your profile on SDP Global Pay was just updated by ${changedByName}.\n` +
        `(Sensitive values show only the last 4 characters.)\n\n` +
        `Changes:\n${textRows}\n\n` +
        `If this wasn't expected, contact SDP support.`,
    });
  }

  async sendBusinessRegistrationConfirmation(to: string, firstName: string, accountType: string): Promise<boolean> {
    const template = getBusinessRegistrationTemplate(firstName, accountType);
    return this.sendEmail({
      to,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
  }

  async sendContractorRegistrationConfirmation(to: string, firstName: string, lastName?: string, phoneNumber?: string): Promise<boolean> {
    const template = getContractorRegistrationTemplate(firstName, lastName, to, phoneNumber);
    return this.sendEmail({
      to,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
  }

  async sendSdpAccountReadyEmail(to: string, firstName: string): Promise<boolean> {
    // Try database template first, fallback to hardcoded
    let template = await this.renderEmailFromDatabase('sdp_account_ready', {
      firstName,
    });

    if (!template) {
      template = getSdpAccountReadyTemplate(firstName);
    }

    return this.sendEmail({
      to,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
  }

  async sendEmailVerification(to: string, firstName: string, verificationToken: string): Promise<boolean> {
    // Try database template first, fallback to hardcoded
    let template = await this.renderEmailFromDatabase('email_verification', {
      firstName,
      verificationToken,
      verificationLink: `${getEmailBaseUrl()}/api/verify-email/${verificationToken}`,
    });
    
    if (!template) {
      template = getEmailVerificationTemplate(firstName, verificationToken);
    }
    
    return this.sendEmail({
      to,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
  }

  /** Sent to the NEW address; the login email changes only when its link is opened. */
  async sendEmailChangeConfirmation(to: string, firstName: string, token: string): Promise<boolean> {
    const link = `${getEmailBaseUrl()}/api/confirm-email-change/${token}`;
    const name = firstName.trim() || 'there';
    return this.sendEmail({
      to,
      subject: 'Confirm your new email address - SDP Global Pay',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Hello ${escHtml(name)},</h2>
          <p>Confirm this address to use it to sign in to SDP Global Pay. You will be signed out and can then sign in with it.</p>
          <a href="${escHtml(link)}" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;font-weight:bold;">Confirm email address</a>
          <p style="margin-top:16px;color:#6b7280;font-size:14px;">The link expires in 24 hours. If you did not ask for this, ignore this email.</p>
        </div>
      `,
      text: `Hello ${name},\n\nConfirm this address to use it to sign in to SDP Global Pay:\n${link}\n\nThe link expires in 24 hours. If you did not ask for this, ignore this email.`,
    });
  }

  async sendPasswordResetEmail(to: string, firstName: string, resetLink: string): Promise<boolean> {
    // Try database template first, fallback to hardcoded
    let template = await this.renderEmailFromDatabase('password_reset', {
      firstName,
      resetLink,
    });
    
    if (!template) {
      template = getPasswordResetTemplate(firstName, resetLink);
    }
    
    return this.sendEmail({
      to,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
  }

  async sendSalaryContractNotification(contract: any, business: any, worker: any): Promise<boolean> {
    const notifyEmail = process.env.SDP_NOTIFY_EMAIL || 'onboard@sdpglobalpay.com';
    const workerName = `${worker.firstName || ''} ${worker.lastName || ''}`.trim();
    const businessName = business?.name || 'Unknown Business';
    const packageAmount = contract.totalPackageValue || contract.rate || '0';
    const currency = contract.currency || 'USD';
    const startDate = contract.startDate ? new Date(contract.startDate).toLocaleDateString('en-AU', { year: 'numeric', month: 'long', day: 'numeric' }) : 'Not specified';
    const employmentType = (contract.employmentType || '').replace(/_/g, ' ');

    const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>New Salary Contract Requires Pay Breakdown</title></head>
<body style="font-family: Arial, sans-serif; background-color: #f9fafb; margin: 0; padding: 20px;">
  <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
    <div style="background-color: #1e3a5f; padding: 32px 40px; text-align: center;">
      <h1 style="color: #ffffff; margin: 0; font-size: 22px;">SDP Global Pay</h1>
      <p style="color: #93c5fd; margin: 8px 0 0 0; font-size: 14px;">Internal Notification</p>
    </div>
    <div style="padding: 32px 40px;">
      <div style="background-color: #fef3c7; border: 1px solid #f59e0b; border-radius: 6px; padding: 16px; margin-bottom: 24px;">
        <strong style="color: #92400e;">Action Required:</strong>
        <span style="color: #92400e;"> A new salary contract has been submitted and needs SDP to allocate the pay breakdown into remuneration lines and configure billing lines. The business can send the contract to the worker at any time, so please do this soon.</span>
      </div>
      <h2 style="color: #1e3a5f; font-size: 18px; margin: 0 0 20px 0;">New Salary Contract Details</h2>
      <table style="width: 100%; border-collapse: collapse;">
        <tr><td style="padding: 8px 0; color: #6b7280; font-size: 14px; width: 40%;">Worker</td><td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 600;">${escHtml(workerName)}</td></tr>
        <tr><td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Worker Email</td><td style="padding: 8px 0; color: #111827; font-size: 14px;">${escHtml(worker.email || 'N/A')}</td></tr>
        <tr><td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Country</td><td style="padding: 8px 0; color: #111827; font-size: 14px;">${escHtml(worker.country || 'N/A')}</td></tr>
        <tr><td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Business</td><td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 600;">${escHtml(businessName)}</td></tr>
        <tr><td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Employment Type</td><td style="padding: 8px 0; color: #111827; font-size: 14px; text-transform: capitalize;">${escHtml(employmentType)}</td></tr>
        <tr><td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Total Annual Package (CTC)</td><td style="padding: 8px 0; color: #059669; font-size: 16px; font-weight: 700;">${escHtml(currency)} ${parseFloat(packageAmount).toLocaleString()}</td></tr>
        <tr><td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Contract Start Date</td><td style="padding: 8px 0; color: #111827; font-size: 14px;">${escHtml(startDate)}</td></tr>
      </table>
      <div style="margin-top: 24px; padding: 16px; background-color: #f3f4f6; border-radius: 6px;">
        <p style="margin: 0; color: #374151; font-size: 14px;"><strong>Next Steps:</strong></p>
        <ol style="margin: 8px 0 0 0; padding-left: 20px; color: #374151; font-size: 14px; line-height: 1.6;">
          <li>Log into the SDP Admin platform and locate this contract.</li>
          <li>Review the total package value and allocate the breakdown across remuneration lines (base salary, allowances, superannuation/pension).</li>
          <li>Configure the SDP billing lines (management fee, employer contributions, etc.).</li>
        </ol>
      </div>
    </div>
    <div style="background-color: #f3f4f6; padding: 16px 40px; text-align: center;">
      <p style="margin: 0; color: #9ca3af; font-size: 12px;">SDP Global Pay — Internal Notification System</p>
    </div>
  </div>
</body>
</html>`;

    const text = `New Salary Contract Requires Pay Breakdown\n\nWorker: ${workerName}\nBusiness: ${businessName}\nTotal Package: ${currency} ${parseFloat(packageAmount).toLocaleString()}\nStart Date: ${startDate}\n\nPlease log into SDP Admin to allocate remuneration and billing lines.`;

    return this.sendEmail({
      to: notifyEmail,
      subject: `New Salary Contract Requires Pay Breakdown — ${workerName} at ${businessName}`,
      html,
      text,
    });
  }

  async sendContractSigningEmail(to: string, workerName: string, businessName: string, contractType: string, signingLink: string): Promise<boolean> {
    const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Contract Ready for Signing</title></head>
<body style="font-family: Arial, sans-serif; background-color: #f9fafb; margin: 0; padding: 20px;">
  <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
    <div style="background-color: #1e3a5f; padding: 32px 40px; text-align: center;">
      <h1 style="color: #ffffff; margin: 0; font-size: 22px;">SDP Global Pay</h1>
      <p style="color: #93c5fd; margin: 8px 0 0 0; font-size: 14px;">Contract Signing</p>
    </div>
    <div style="padding: 32px 40px;">
      <p style="color: #111827; font-size: 16px; margin: 0 0 16px 0;">Hello ${escHtml(workerName)},</p>
      <p style="color: #374151; font-size: 14px; line-height: 1.6;">Your <strong>${escHtml(contractType)}</strong> contract with <strong>${escHtml(businessName)}</strong> is ready for your review and signature.</p>
      <p style="color: #374151; font-size: 14px; line-height: 1.6;">Please click the button below to review the contract details and sign electronically.</p>
      <div style="text-align: center; margin: 32px 0;">
        <a href="${escHtml(signingLink)}" style="display: inline-block; background-color: #1e3a5f; color: #ffffff; padding: 14px 32px; border-radius: 6px; text-decoration: none; font-size: 16px; font-weight: 600;">Review & Sign Contract</a>
      </div>
      <p style="color: #6b7280; font-size: 13px; line-height: 1.5;">If the button above doesn't work, copy and paste this link into your browser:</p>
      <p style="color: #2563eb; font-size: 13px; word-break: break-all;">${escHtml(signingLink)}</p>
      <div style="margin-top: 24px; padding: 16px; background-color: #fef3c7; border-radius: 6px;">
        <p style="margin: 0; color: #92400e; font-size: 13px;"><strong>Important:</strong> This signing link is unique to you. Do not share it with anyone else. By signing, you agree to the terms outlined in the contract.</p>
      </div>
    </div>
    <div style="background-color: #f3f4f6; padding: 16px 40px; text-align: center;">
      <p style="margin: 0; color: #9ca3af; font-size: 12px;">SDP Global Pay — Global Workforce Management</p>
    </div>
  </div>
</body>
</html>`;

    const text = `Hello ${workerName},\n\nYour ${contractType} contract with ${businessName} is ready for signing.\n\nPlease visit the following link to review and sign:\n${signingLink}\n\nThis link is unique to you — do not share it.\n\nSDP Global Pay`;

    return this.sendEmail({
      to,
      subject: `Action Required: Sign Your ${contractType} Contract with ${businessName}`,
      html,
      text,
    });
  }

  /**
   * Sent to the worker when a contract that was signed OUTSIDE the platform
   * (`contracts.signingMode = 'acknowledgment'`) is issued: no generated document,
   * a summary of the key terms (shared/contractSummary.ts) and one button that opens
   * the public /acknowledge/<token> page. Mirrors sendContractSigningEmail.
   */
  async sendContractAcknowledgmentEmail(opts: {
    to: string;
    workerName: string;
    businessName: string;
    contractLabel: string;
    rows: ContractSummaryRow[];
    acknowledgeLink: string;
  }): Promise<boolean> {
    const esc = (v: unknown) => String(v ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const cell = 'padding: 6px 8px; border-bottom: 1px solid #e5e7eb; font-size: 13px; vertical-align: top;';
    const head = 'padding: 10px 8px 4px 8px; font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.04em;';
    const groups = groupContractSummary(opts.rows);
    const tableHtml = groups.length > 0 ? `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse; margin: 8px 0 16px 0;">
        ${groups.map((g) => `
        <tr style="background-color: #f3f4f6;"><td colspan="2" style="${head}">${esc(g.section)}</td></tr>
        ${g.rows.map((r) => `
        <tr>
          <td style="${cell} color: #6b7280; width: 40%; white-space: nowrap;">${esc(r.label)}</td>
          <td style="${cell} color: #111827; font-weight: 600;">${esc(r.value)}</td>
        </tr>`).join('')}`).join('')}
      </table>` : '';
    const workerName = esc(opts.workerName);
    const businessName = esc(opts.businessName);
    const contractLabel = esc(opts.contractLabel);

    const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Contract Acknowledgment</title></head>
<body style="font-family: Arial, sans-serif; background-color: #f9fafb; margin: 0; padding: 20px;">
  <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
    <div style="background-color: #1e3a5f; padding: 32px 40px; text-align: center;">
      <h1 style="color: #ffffff; margin: 0; font-size: 22px;">SDP Global Pay</h1>
      <p style="color: #93c5fd; margin: 8px 0 0 0; font-size: 14px;">Contract Acknowledgment</p>
    </div>
    <div style="padding: 32px 40px;">
      <p style="color: #111827; font-size: 16px; margin: 0 0 16px 0;">Hello ${workerName},</p>
      <p style="color: #374151; font-size: 14px; line-height: 1.6;"><strong>${businessName}</strong> has recorded the contract you signed with them for <strong>${contractLabel}</strong> on SDP Global Pay. Please review this summary of its key terms and acknowledge it so your timesheets and payments can start.</p>
      ${tableHtml}
      <div style="text-align: center; margin: 32px 0;">
        <a href="${opts.acknowledgeLink}" style="display: inline-block; background-color: #1e3a5f; color: #ffffff; padding: 14px 32px; border-radius: 6px; text-decoration: none; font-size: 16px; font-weight: 600;">Acknowledge Contract</a>
      </div>
      <p style="color: #6b7280; font-size: 13px; line-height: 1.5;">If the button above doesn't work, copy and paste this link into your browser:</p>
      <p style="color: #2563eb; font-size: 13px; word-break: break-all;">${opts.acknowledgeLink}</p>
      <div style="margin-top: 24px; padding: 16px; background-color: #fef3c7; border-radius: 6px;">
        <p style="margin: 0; color: #92400e; font-size: 13px;"><strong>Important:</strong> This acknowledgment link is unique to you. Do not share it with anyone else. By acknowledging, you confirm you have read this summary of the contract you signed with ${businessName}. The summary does not replace the signed contract; if anything looks wrong, contact ${businessName} before acknowledging.</p>
      </div>
    </div>
    <div style="background-color: #f3f4f6; padding: 16px 40px; text-align: center;">
      <p style="margin: 0; color: #9ca3af; font-size: 12px;">SDP Global Pay — Global Workforce Management</p>
    </div>
  </div>
</body>
</html>`;

    const textRows = groups.map((g) => `${g.section}\n${g.rows.map((r) => `  ${r.label}: ${r.value}`).join('\n')}`).join('\n\n');
    const text = `Hello ${opts.workerName},\n\n${opts.businessName} has recorded the contract you signed with them for ${opts.contractLabel} on SDP Global Pay. Please review this summary of its key terms and acknowledge it so your timesheets and payments can start.\n\nSUMMARY\n${textRows}\n\nAcknowledge at: ${opts.acknowledgeLink}\n\nThis link is unique to you — do not share it. The summary does not replace the signed contract; if anything looks wrong, contact ${opts.businessName} before acknowledging.\n\nSDP Global Pay`;

    return this.sendEmail({
      to: opts.to,
      subject: `Action Required: Acknowledge Your Contract with ${opts.businessName}`,
      html,
      text,
    });
  }

  /**
   * Tells the worker that SDP or the business recorded the acknowledgment for them
   * (modules/contractLifecycle), so they can object if it is wrong. No link, no action.
   */
  async sendContractAcknowledgmentRecordedEmail(opts: {
    to: string;
    workerName: string;
    businessName: string;
    contractLabel: string;
    recordedBy: string;
    acknowledgedBy: string;
    acknowledgedOn: string;
  }): Promise<boolean> {
    const esc = (v: unknown) => String(v ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const day = new Date(`${opts.acknowledgedOn}T00:00:00Z`).toLocaleDateString('en-GB', {
      day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
    });
    const greeting = opts.workerName || 'there';
    const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Contract Acknowledgment Recorded</title></head>
<body style="font-family: Arial, sans-serif; background-color: #f9fafb; margin: 0; padding: 20px;">
  <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
    <div style="background-color: #1e3a5f; padding: 32px 40px; text-align: center;">
      <h1 style="color: #ffffff; margin: 0; font-size: 22px;">SDP Global Pay</h1>
      <p style="color: #93c5fd; margin: 8px 0 0 0; font-size: 14px;">Contract Acknowledgment Recorded</p>
    </div>
    <div style="padding: 32px 40px;">
      <p style="color: #111827; font-size: 16px; margin: 0 0 16px 0;">Hello ${esc(greeting)},</p>
      <p style="color: #374151; font-size: 14px; line-height: 1.6;"><strong>${esc(opts.recordedBy)}</strong> recorded on your behalf that your contract with <strong>${esc(opts.businessName)}</strong> (${esc(opts.contractLabel)}) was acknowledged by <strong>${esc(opts.acknowledgedBy)}</strong> on <strong>${esc(day)}</strong>.</p>
      <p style="color: #374151; font-size: 14px; line-height: 1.6;">You do not need to do anything. If you received an earlier email asking you to acknowledge this contract, you can ignore it.</p>
      <p style="color: #374151; font-size: 14px; line-height: 1.6;">If this is not correct, please contact ${esc(opts.recordedBy)} as soon as possible.</p>
    </div>
    <div style="background-color: #f3f4f6; padding: 16px 40px; text-align: center;">
      <p style="margin: 0; color: #9ca3af; font-size: 12px;">SDP Global Pay — Global Workforce Management</p>
    </div>
  </div>
</body>
</html>`;
    const text = `Hello ${greeting},\n\n${opts.recordedBy} recorded on your behalf that your contract with ${opts.businessName} (${opts.contractLabel}) was acknowledged by ${opts.acknowledgedBy} on ${day}.\n\nYou do not need to do anything. If you received an earlier email asking you to acknowledge this contract, you can ignore it.\n\nIf this is not correct, please contact ${opts.recordedBy} as soon as possible.\n\nSDP Global Pay`;
    return this.sendEmail({
      to: opts.to,
      subject: `Your contract with ${opts.businessName} was recorded as acknowledged`,
      html,
      text,
    });
  }

  /**
   * Sent to whoever has approval authority on a contract (business, host client or SDP) when
   * a worker submits a timesheet for review. Lists every day of the period (weekends included)
   * and, when `approveLink` / `rejectLink` are given, two buttons that open the public confirm
   * page (no sign-in). `reviewLink` opens the timesheet in the app.
   */
  async sendTimesheetSubmittedEmail(opts: {
    to: string;
    approverName: string;       // e.g. "Anish" or business name
    workerName: string;
    contractLabel: string;      // contract name / role title for display
    periodStart: Date | string;
    periodEnd: Date | string;
    totalLabel: string;         // e.g. "8.0h" or "5d"
    reviewLink: string;         // deep link into the timesheets page on the platform
    rows?: ApproverDayRow[];    // one row per day of the period (plus one per extra entry)
    approveLink?: string;       // public confirm page, action=approve
    rejectLink?: string;        // public confirm page, action=reject
    linksExpireAt?: Date;
  }): Promise<boolean> {
    const esc = (v: unknown) => String(v ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const fmt = (d: Date | string) => new Date(d).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
    const period = `${fmt(opts.periodStart)} – ${fmt(opts.periodEnd)}`;
    const rows = opts.rows ?? [];
    const hasLinks = Boolean(opts.approveLink && opts.rejectLink);
    const expiry = opts.linksExpireAt ? fmt(opts.linksExpireAt) : null;
    const entriesTable = timesheetDayTableHtml(rows, opts.totalLabel);

    const decisionButtons = hasLinks ? `
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin: 24px auto 8px auto;">
        <tr>
          <td style="padding: 0 8px;">
            <a href="${opts.approveLink}" style="display: inline-block; background-color: #059669; color: #ffffff; padding: 14px 32px; border-radius: 6px; text-decoration: none; font-size: 16px; font-weight: 600;">Approve timesheet</a>
          </td>
          <td style="padding: 0 8px;">
            <a href="${opts.rejectLink}" style="display: inline-block; background-color: #dc2626; color: #ffffff; padding: 14px 32px; border-radius: 6px; text-decoration: none; font-size: 16px; font-weight: 600;">Reject</a>
          </td>
        </tr>
      </table>
      <p style="color: #6b7280; font-size: 12px; text-align: center; margin: 0 0 24px 0;">
        Each button opens a page where you confirm your decision. No sign-in is needed. The links can be used once${expiry ? ` and expire on ${esc(expiry)}` : ''}.
      </p>` : '';

    const reviewBlock = hasLinks
      ? `<p style="color: #6b7280; font-size: 13px; line-height: 1.5; text-align: center;">
        Prefer to review it in the app? <a href="${opts.reviewLink}" style="color: #2563eb;">Open the timesheet in SDP Global Pay</a> (sign-in required).
      </p>`
      : `<div style="text-align: center; margin: 32px 0;">
        <a href="${opts.reviewLink}" style="display: inline-block; background-color: #1e3a5f; color: #ffffff; padding: 14px 32px; border-radius: 6px; text-decoration: none; font-size: 16px; font-weight: 600;">Review Timesheet</a>
      </div>
      <p style="color: #6b7280; font-size: 13px; line-height: 1.5;">
        If the button doesn't work, copy and paste this link into your browser:<br/>
        <span style="color: #2563eb; word-break: break-all;">${opts.reviewLink}</span>
      </p>`;

    const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Timesheet Awaiting Your Approval</title></head>
<body style="font-family: Arial, sans-serif; background-color: #f9fafb; margin: 0; padding: 20px;">
  <div style="max-width: 640px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
    <div style="background-color: #1e3a5f; padding: 32px 40px; text-align: center;">
      <h1 style="color: #ffffff; margin: 0; font-size: 22px;">SDP Global Pay</h1>
      <p style="color: #93c5fd; margin: 8px 0 0 0; font-size: 14px;">Timesheet Awaiting Approval</p>
    </div>
    <div style="padding: 32px 40px;">
      <p style="color: #111827; font-size: 16px; margin: 0 0 16px 0;">Hello ${esc(opts.approverName)},</p>
      <p style="color: #374151; font-size: 14px; line-height: 1.6;">
        <strong>${esc(opts.workerName)}</strong> has submitted a timesheet for your approval.
      </p>
      <table style="width: 100%; margin: 16px 0; border-collapse: collapse;">
        <tr><td style="padding: 6px 0; color: #6b7280; font-size: 13px;">Contract</td><td style="padding: 6px 0; color: #111827; font-size: 13px; font-weight: 600;">${esc(opts.contractLabel)}</td></tr>
        <tr><td style="padding: 6px 0; color: #6b7280; font-size: 13px;">Period</td><td style="padding: 6px 0; color: #111827; font-size: 13px; font-weight: 600;">${period}</td></tr>
        <tr><td style="padding: 6px 0; color: #6b7280; font-size: 13px;">Total</td><td style="padding: 6px 0; color: #111827; font-size: 13px; font-weight: 600;">${esc(opts.totalLabel)}</td></tr>
      </table>
      ${entriesTable}
      ${decisionButtons}
      ${reviewBlock}
    </div>
    <div style="background-color: #f3f4f6; padding: 16px 40px; text-align: center;">
      <p style="margin: 0; color: #9ca3af; font-size: 12px;">SDP Global Pay — Global Workforce Management</p>
    </div>
  </div>
</body>
</html>`;

    const textRows = timesheetDayRowsText(rows);
    const textLinks = hasLinks
      ? `\nApprove: ${opts.approveLink}\nReject: ${opts.rejectLink}\n(Each link opens a page to confirm, can be used once${expiry ? ` and expires on ${expiry}` : ''}.)\n\nOr review in the app: ${opts.reviewLink}`
      : `\nReview at: ${opts.reviewLink}`;
    const text = `Hello ${opts.approverName},\n\n${opts.workerName} has submitted a timesheet for your approval.\n\nContract: ${opts.contractLabel}\nPeriod: ${period}\nTotal: ${opts.totalLabel}\n${textRows ? `\n${textRows}\n` : ''}${textLinks}\n\nSDP Global Pay`;

    return this.sendEmail({
      to: opts.to,
      subject: `Timesheet from ${opts.workerName} awaiting approval`,
      html,
      text,
    });
  }

  /**
   * Tells the usual approver (host client or employing business) that an SDP admin decided
   * their timesheet (modules/timesheet-approval). Information only: no decision links.
   */
  async sendTimesheetDecidedBySdpEmail(opts: {
    to: string;
    recipientName: string;
    workerName: string;
    contractLabel: string;
    periodStart: Date | string;
    periodEnd: Date | string;
    totalLabel: string;
    decision: 'approved' | 'rejected';
    rejectionReason?: string | null;
    reviewLink: string;
    rows?: ApproverDayRow[];
  }): Promise<boolean> {
    const esc = escHtml;
    const fmt = (d: Date | string) => new Date(d).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
    const period = `${fmt(opts.periodStart)} – ${fmt(opts.periodEnd)}`;
    const rows = opts.rows ?? [];
    const approved = opts.decision === 'approved';
    const word = approved ? 'approved' : 'rejected';
    const reason = !approved && opts.rejectionReason ? String(opts.rejectionReason) : '';
    const banner = approved ? '#059669' : '#dc2626';

    const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Timesheet ${approved ? 'Approved' : 'Rejected'}</title></head>
<body style="font-family: Arial, sans-serif; background-color: #f9fafb; margin: 0; padding: 20px;">
  <div style="max-width: 640px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
    <div style="background-color: #1e3a5f; padding: 32px 40px; text-align: center;">
      <h1 style="color: #ffffff; margin: 0; font-size: 22px;">SDP Global Pay</h1>
      <p style="color: #93c5fd; margin: 8px 0 0 0; font-size: 14px;">Timesheet ${approved ? 'Approved' : 'Rejected'}</p>
    </div>
    <div style="padding: 32px 40px;">
      <p style="color: #111827; font-size: 16px; margin: 0 0 16px 0;">Hello ${esc(opts.recipientName)},</p>
      <p style="color: #374151; font-size: 14px; line-height: 1.6;">
        The timesheet below from <strong>${esc(opts.workerName)}</strong> was
        <strong style="color: ${banner};">${word} by SDP Global Pay</strong>. No action is needed from you.
        Please review it and contact SDP Global Pay if anything looks wrong.
      </p>
      ${reason ? `<p style="color: #374151; font-size: 14px; line-height: 1.6;"><strong>Reason:</strong> ${esc(reason)}</p>` : ''}
      <table style="width: 100%; margin: 16px 0; border-collapse: collapse;">
        <tr><td style="padding: 6px 0; color: #6b7280; font-size: 13px;">Contract</td><td style="padding: 6px 0; color: #111827; font-size: 13px; font-weight: 600;">${esc(opts.contractLabel)}</td></tr>
        <tr><td style="padding: 6px 0; color: #6b7280; font-size: 13px;">Period</td><td style="padding: 6px 0; color: #111827; font-size: 13px; font-weight: 600;">${period}</td></tr>
        <tr><td style="padding: 6px 0; color: #6b7280; font-size: 13px;">Total</td><td style="padding: 6px 0; color: #111827; font-size: 13px; font-weight: 600;">${esc(opts.totalLabel)}</td></tr>
      </table>
      ${timesheetDayTableHtml(rows, opts.totalLabel)}
      <p style="color: #6b7280; font-size: 13px; line-height: 1.5; text-align: center;">
        <a href="${opts.reviewLink}" style="color: #2563eb;">Open the timesheet in SDP Global Pay</a> (sign-in required).
      </p>
      <p style="color: #6b7280; font-size: 12px; line-height: 1.5; text-align: center;">
        An earlier email may hold Approve / Reject links for this timesheet. They no longer work.
      </p>
    </div>
    <div style="background-color: #f3f4f6; padding: 16px 40px; text-align: center;">
      <p style="margin: 0; color: #9ca3af; font-size: 12px;">SDP Global Pay — Global Workforce Management</p>
    </div>
  </div>
</body>
</html>`;

    const textRows = timesheetDayRowsText(rows);
    const text = `Hello ${opts.recipientName},\n\nThe timesheet from ${opts.workerName} was ${word} by SDP Global Pay. No action is needed from you.\n${reason ? `Reason: ${reason}\n` : ''}\nContract: ${opts.contractLabel}\nPeriod: ${period}\nTotal: ${opts.totalLabel}\n${textRows ? `\n${textRows}\n` : ''}\nOpen it in the app: ${opts.reviewLink}\n\nSDP Global Pay`;

    return this.sendEmail({
      to: opts.to,
      subject: `Timesheet from ${opts.workerName} ${word} by SDP Global Pay`,
      html,
      text,
    });
  }

  // ── Quotes ────────────────────────────────────────────────────────────────

  /**
   * "Send quote": the PDF (built by the client) attached, a short message, the
   * key figures, and Accept / Reject buttons that open the public page
   * /quote-response/<token> (modules/quotes). Same shell as the timesheet
   * approval email; the GET behind the links never changes state.
   */
  async sendQuoteEmail(opts: QuoteEmailArgs): Promise<boolean> {
    const esc = (v: unknown) => String(v ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const fmtDate = (d: Date | string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const q = opts.quote;
    const currency = q.currency;
    const totals = q.totals;
    const cmp = q.comparisonCurrency && totals?.comparison ? q.comparisonCurrency : null;
    const money = (local: number, comparison: number | null | undefined) =>
      `${esc(fmtQuoteMoney(local, currency))}${cmp && comparison != null ? ` <span style="color: #6b7280; font-size: 12px; font-weight: 400;">≈ ${esc(fmtQuoteMoney(comparison, cmp))}</span>` : ''}`;
    const rateType = q.rateType as QuoteRateType;
    const payBasis = `${QUOTE_RATE_TYPE_LABELS[rateType] ?? q.rateType} · ${fmtQuoteMoney(Number(q.rate), currency)} ${QUOTE_RATE_UNIT_LABELS[rateType] ?? ''}${q.rateIncludesOnCosts ? ' (all-inclusive)' : ''}`;
    const engagement = `${QUOTE_ENGAGEMENT_CATEGORY_LABELS[q.engagementCategory as QuoteEngagementCategory] ?? q.engagementCategory} · ${getEngagementTypeLabel(q.employmentType)}`;
    const expiry = fmtDate(opts.expiresAt);
    const messageHtml = esc(opts.message).replace(/\r?\n/g, '<br/>');

    const rows: Array<[string, string]> = [
      ['Quote', esc(q.quoteNumber)],
      ['Title', esc(q.title)],
      ...(q.clientName ? ([['Prepared for', esc(q.clientName)]] as Array<[string, string]>) : []),
      ...(quoteCandidateName(q) ? ([['Candidate', esc(quoteCandidateName(q))]] as Array<[string, string]>) : []),
      ['Country', esc(`${opts.countryName}${q.jurisdiction ? ` · ${q.jurisdiction}` : ''}`)],
      ['Engagement', esc(engagement)],
      ['Pay basis', esc(payBasis)],
      ['Gross pay per year', money(totals.local.annual.pay, totals.comparison?.annual.pay)],
      ['Total employer cost per year', money(totals.local.annual.employerCost, totals.comparison?.annual.employerCost)],
      ['SDP fees per year', money(totals.local.annual.fees, totals.comparison?.annual.fees)],
      ['Total quote per year', money(totals.local.annual.total, totals.comparison?.annual.total)],
      ...(q.validUntil ? ([['Valid until', esc(fmtDate(q.validUntil as unknown as string))]] as Array<[string, string]>) : []),
    ];
    const rowsHtml = rows.map(([k, v], i) => {
      const bold = k === 'Total quote per year';
      return `<tr>
          <td style="padding: 6px 0; color: #6b7280; font-size: 13px; vertical-align: top; width: 42%;">${k}</td>
          <td style="padding: 6px 0; color: #111827; font-size: 13px; font-weight: ${bold ? 700 : 600}; ${i === rows.length - 1 ? '' : ''}">${v}</td>
        </tr>`;
    }).join('');

    const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Your quote from SDP Global Pay</title></head>
<body style="font-family: Arial, sans-serif; background-color: #f9fafb; margin: 0; padding: 20px;">
  <div style="max-width: 640px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
    <div style="background-color: #1e3a5f; padding: 32px 40px; text-align: center;">
      <h1 style="color: #ffffff; margin: 0; font-size: 22px;">SDP Global Pay</h1>
      <p style="color: #93c5fd; margin: 8px 0 0 0; font-size: 14px;">Quote ${esc(q.quoteNumber)}</p>
    </div>
    <div style="padding: 32px 40px;">
      <p style="color: #374151; font-size: 15px; line-height: 1.6; margin: 0 0 20px 0;">${messageHtml}</p>
      <table style="width: 100%; margin: 0 0 8px 0; border-collapse: collapse;">
        ${rowsHtml}
      </table>
      <p style="color: #6b7280; font-size: 12px; line-height: 1.5; margin: 4px 0 0 0;">
        The full breakdown — pay, statutory and employer costs, SDP fees — is in the attached PDF${cmp ? `, with every figure also shown in ${esc(cmp)}` : ''}.
      </p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin: 24px auto 8px auto;">
        <tr>
          <td style="padding: 0 8px;">
            <a href="${opts.acceptUrl}" style="display: inline-block; background-color: #059669; color: #ffffff; padding: 14px 32px; border-radius: 6px; text-decoration: none; font-size: 16px; font-weight: 600;">Accept quote</a>
          </td>
          <td style="padding: 0 8px;">
            <a href="${opts.rejectUrl}" style="display: inline-block; background-color: #dc2626; color: #ffffff; padding: 14px 32px; border-radius: 6px; text-decoration: none; font-size: 16px; font-weight: 600;">Reject quote</a>
          </td>
        </tr>
      </table>
      <p style="color: #6b7280; font-size: 12px; text-align: center; margin: 0 0 24px 0;">
        Each button opens a page where you confirm your decision. No sign-in is needed. The link can be used once and expires on ${esc(expiry)}.
      </p>
      <p style="color: #6b7280; font-size: 13px; line-height: 1.5; text-align: center;">
        Want to look first? <a href="${opts.reviewUrl}" style="color: #2563eb;">Review the quote online</a>, where you can also download the PDF.
      </p>
      <p style="color: #6b7280; font-size: 12px; line-height: 1.5; margin: 16px 0 0 0;">
        If the buttons don't work, copy and paste this link into your browser:<br/>
        <span style="color: #2563eb; word-break: break-all;">${opts.reviewUrl}</span>
      </p>
    </div>
    <div style="background-color: #f3f4f6; padding: 16px 40px; text-align: center;">
      <p style="margin: 0; color: #9ca3af; font-size: 12px;">SDP Global Pay — Global Workforce Management</p>
    </div>
  </div>
</body>
</html>`;

    const textRows = rows.map(([k, v]) => `${k}: ${v.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')}`).join('\n');
    const text = `${opts.message}\n\n${textRows}\n\nThe full breakdown is in the attached PDF.\n\nAccept: ${opts.acceptUrl}\nReject: ${opts.rejectUrl}\n(Each link opens a page to confirm, can be used once and expires on ${expiry}.)\n\nReview online: ${opts.reviewUrl}\n\nSDP Global Pay`;

    const safeNumber = String(q.quoteNumber).replace(/[^A-Za-z0-9-]/g, '-');
    return this.sendEmail({
      to: opts.to,
      subject: `Quote ${q.quoteNumber} from SDP Global Pay`,
      html,
      text,
      attachments: [{ filename: `Quote-${safeNumber}.pdf`, content: opts.pdf, contentType: 'application/pdf' }],
    });
  }

  /** Tells the SDP user who sent a quote that the client accepted / declined it, or added feedback. */
  async sendQuoteResponseEmail(opts: QuoteResponseEmailArgs): Promise<boolean> {
    const esc = (v: unknown) => String(v ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const when = new Date(opts.at).toLocaleString('en-AU', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const q = opts.quote;
    const verb = opts.action === 'accepted' ? 'accepted' : 'declined';
    const isFeedback = opts.kind === 'feedback';
    const subject = isFeedback
      ? `Feedback on quote ${q.quoteNumber}`
      : `Quote ${q.quoteNumber} ${verb} by ${opts.respondedBy}`;
    const headline = isFeedback
      ? `${esc(opts.respondedBy)} added feedback on quote <strong>${esc(q.quoteNumber)}</strong> (${esc(q.title)}).`
      : `${esc(opts.respondedBy)} <strong>${verb}</strong> quote <strong>${esc(q.quoteNumber)}</strong> (${esc(q.title)}) on ${esc(when)}.`;
    const quoted = isFeedback ? opts.feedback : opts.note;
    const quotedLabel = isFeedback ? 'Their feedback' : 'Their reason';
    const quotedBlock = quoted?.trim()
      ? `<div style="margin: 16px 0; padding: 12px 16px; background-color: #f9fafb; border-left: 3px solid ${isFeedback ? '#2563eb' : '#dc2626'}; border-radius: 4px;">
          <div style="font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 4px;">${quotedLabel}</div>
          <div style="font-size: 14px; color: #111827; white-space: pre-wrap;">${esc(quoted)}</div>
        </div>`
      : '';
    const color = isFeedback ? '#1e3a5f' : opts.action === 'accepted' ? '#059669' : '#dc2626';

    const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${esc(subject)}</title></head>
<body style="font-family: Arial, sans-serif; background-color: #f9fafb; margin: 0; padding: 20px;">
  <div style="max-width: 640px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
    <div style="background-color: #1e3a5f; padding: 32px 40px; text-align: center;">
      <h1 style="color: #ffffff; margin: 0; font-size: 22px;">SDP Global Pay</h1>
      <p style="color: #93c5fd; margin: 8px 0 0 0; font-size: 14px;">${isFeedback ? 'Quote feedback' : `Quote ${verb}`}</p>
    </div>
    <div style="padding: 32px 40px;">
      <p style="color: #374151; font-size: 15px; line-height: 1.6; margin: 0 0 8px 0;">${headline}</p>
      ${quotedBlock}
      <div style="text-align: center; margin: 24px 0 8px 0;">
        <a href="${opts.quoteUrl}" style="display: inline-block; background-color: ${color}; color: #ffffff; padding: 14px 32px; border-radius: 6px; text-decoration: none; font-size: 16px; font-weight: 600;">Open the quote</a>
      </div>
      ${!isFeedback && opts.action === 'accepted' ? `<p style="color: #6b7280; font-size: 13px; text-align: center; margin: 0;">From the quote you can convert it to a contract.</p>` : ''}
    </div>
    <div style="background-color: #f3f4f6; padding: 16px 40px; text-align: center;">
      <p style="margin: 0; color: #9ca3af; font-size: 12px;">SDP Global Pay — Global Workforce Management</p>
    </div>
  </div>
</body>
</html>`;
    const text = `${isFeedback ? `${opts.respondedBy} added feedback on quote ${q.quoteNumber} (${q.title}).` : `${opts.respondedBy} ${verb} quote ${q.quoteNumber} (${q.title}) on ${when}.`}${quoted?.trim() ? `\n\n${quotedLabel}:\n${quoted}` : ''}\n\nOpen the quote: ${opts.quoteUrl}\n\nSDP Global Pay`;

    return this.sendEmail({ to: opts.to, subject, html, text });
  }

  async testConnection(): Promise<boolean> {
    if (!process.env.RESEND_API_KEY) {
      console.error('RESEND_API_KEY not configured');
      return false;
    }

    try {
      // Test with a simple API call to verify the key
      const { error } = await resend!.domains.list();
      if (error) {
        console.error('Resend connection test failed:', error);
        return false;
      }
      console.log('Resend connection verified');
      return true;
    } catch (error) {
      console.error('Resend connection test failed:', error);
      return false;
    }
  }
}

// Email template functions for SDP Global Pay communications
// These will be used once an email provider is configured

export function getWelcomeEmailTemplate(workerName: string, businessName: string): EmailTemplate {
  return {
    subject: 'Welcome to SDP Global Pay - Your Onboarding is Complete',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <div style="background-color: #1e40af; padding: 30px; text-align: center;">
          <h1 style="color: #ffffff !important; margin: 0; font-size: 28px; font-weight: bold;">Welcome to SDP Global Pay</h1>
          <p style="color: #bfdbfe !important; margin: 10px 0 0 0; font-size: 16px; font-weight: 500;">Global Contracting Made Easy</p>
        </div>
        
        <div style="padding: 30px; background-color: #ffffff;">
          <h2 style="color: #1e40af; margin-bottom: 20px; font-weight: bold;">Hello ${escHtml(workerName)},</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Congratulations! Your onboarding with <strong>${escHtml(businessName)}</strong> through SDP Global Pay has been completed successfully.
          </p>
          
          <div style="background-color: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="color: #1e40af; margin-top: 0; font-weight: bold;">What's Next?</h3>
            <ul style="color: #374151; line-height: 1.6;">
              <li>Access your dashboard to view contracts and submit timesheets</li>
              <li>Upload invoices and track payment status</li>
              <li>Manage your personal and business information</li>
              <li>Submit leave requests when needed</li>
            </ul>
          </div>
          
          <table width="100%" cellpadding="0" cellspacing="0" style="margin: 30px 0;">
            <tr>
              <td align="center">
                <a href="${getEmailBaseUrl()}/dashboard" 
                   style="display: inline-block; background-color: #1e40af; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">
                  Access Your Dashboard
                </a>
              </td>
            </tr>
          </table>
          
          <p style="color: #6b7280; font-size: 14px; margin-top: 30px;">
            If you have any questions, please don't hesitate to contact our support team.
          </p>
        </div>
        
        <div style="background-color: #f9fafb; padding: 20px; text-align: center; color: #6b7280; font-size: 12px;">
          <p style="margin: 0;">© 2025 SDP Global Pay. Making global contracting and employment easy.</p>
        </div>
      </div>
    `,
    text: `Welcome to SDP Global Pay, ${workerName}!\n\nYour onboarding with ${businessName} has been completed successfully.\n\nYou can now access your dashboard at: ${getEmailBaseUrl()}/dashboard\n\nBest regards,\nSDP Global Pay Team`
  };
}

/**
 * Sent to an SDP internal user the moment they finish 2FA enrollment.
 * Confirms their account is live and summarises what they can do on the platform.
 */
export function getSdpAccountReadyTemplate(firstName: string): EmailTemplate {
  return {
    subject: 'Welcome to SDP Global Pay — Your Account is Ready',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <div style="background-color: #1e40af; padding: 30px; text-align: center;">
          <h1 style="color: #ffffff !important; margin: 0; font-size: 28px; font-weight: bold;">Welcome to SDP Global Pay</h1>
          <p style="color: #bfdbfe !important; margin: 10px 0 0 0; font-size: 16px; font-weight: 500;">Your Account is Ready</p>
        </div>

        <div style="padding: 30px; background-color: #ffffff;">
          <h2 style="color: #1e40af; margin-bottom: 20px; font-weight: bold;">Hello ${escHtml(firstName)},</h2>

          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Congratulations! Your account with <strong>SDP Global Pay</strong> has been successfully created.
          </p>

          <div style="background-color: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="color: #1e40af; margin-top: 0; font-weight: bold;">What You Can Do Now:</h3>
            <ul style="color: #374151; line-height: 1.6; padding-left: 20px;">
              <li>Manage all contracts for our customers</li>
              <li>All admin's activities to deliver our service</li>
              <li>Upload payslips that we generate on other platforms to SDP Global Pay</li>
            </ul>
          </div>

          <table width="100%" cellpadding="0" cellspacing="0" style="margin: 30px 0;">
            <tr>
              <td align="center">
                <a href="${getEmailBaseUrl()}/dashboard"
                   style="display: inline-block; background-color: #1e40af; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">
                  Go to Dashboard
                </a>
              </td>
            </tr>
          </table>

          <p style="color: #6b7280; font-size: 14px; margin-top: 30px;">
            If you have any questions, please don't hesitate to contact our support team.
          </p>
        </div>

        <div style="background-color: #f9fafb; padding: 20px; text-align: center; color: #6b7280; font-size: 12px;">
          <p style="margin: 0;">© 2025 SDP Global Pay. Making global contracting and employment easy.</p>
        </div>
      </div>
    `,
    text: `Hello ${firstName},\n\nCongratulations! Your account with SDP Global Pay has been successfully created.\n\nWhat You Can Do Now:\n• Manage all contracts for our customers\n• All admin's activities to deliver our service\n• Upload payslips that we generate on other platforms to SDP Global Pay\n\nAccess your dashboard: ${getEmailBaseUrl()}/dashboard\n\nBest regards,\nSDP Global Pay Team`,
  };
}

export function getInvoiceApprovedTemplate(workerName: string, invoiceNumber: string, amount: string): EmailTemplate {
  return {
    subject: `Invoice ${invoiceNumber} Approved - Payment Processing`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <div style="background-color: #059669; padding: 30px; text-align: center;">
          <h1 style="color: #ffffff !important; margin: 0; font-size: 28px; font-weight: bold;">Invoice Approved</h1>
        </div>
        
        <div style="padding: 30px; background-color: #ffffff;">
          <h2 style="color: #059669; margin-bottom: 20px; font-weight: bold;">Great news, ${escHtml(workerName)}!</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Your invoice <strong>#${escHtml(invoiceNumber)}</strong> for <strong>${escHtml(amount)}</strong> has been approved and is now being processed for payment.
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
          <h2 style="color: #dc2626; margin-bottom: 20px; font-weight: bold;">Hello ${escHtml(workerName)},</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Your invoice <strong>#${escHtml(invoiceNumber)}</strong> requires some adjustments before it can be processed.
          </p>
          
          <div style="background-color: #fef2f2; border-left: 4px solid #ef4444; padding: 20px; margin: 20px 0;">
            <p style="color: #374151; margin: 0;">
              <strong>Reason:</strong> ${escHtml(reason)}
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
    ? `<a href="${escHtml(viewLink)}" style="display: inline-block; background-color: #1e40af; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px; margin-right: 10px;">View Invoice</a>`
    : `<a href="${getEmailBaseUrl()}/dashboard" style="display: inline-block; background-color: #1e40af; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px; margin-right: 10px;">View Invoice Online</a>`;
  
  const payNowButton = stripePaymentLink
    ? `<a href="${escHtml(stripePaymentLink)}" style="display: inline-block; background-color: #059669; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">Pay Now</a>`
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
          <h2 style="color: #1e40af; margin-bottom: 20px; font-weight: bold;">Invoice ${escHtml(invoiceNumber)}</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Dear ${escHtml(businessName)} Team,
          </p>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Please find your invoice for employment services provided by SDP Global Pay ${escHtml(fromCountryName)}.
          </p>
          
          <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px; margin: 20px 0;">
            <h3 style="color: #1e40af; margin: 0 0 15px 0; font-size: 18px; font-weight: bold;">Invoice Details</h3>
            <table style="width: 100%; color: #374151;">
              <tr style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 8px 0; font-weight: bold;">Invoice Number:</td>
                <td style="padding: 8px 0;">${escHtml(invoiceNumber)}</td>
              </tr>
              <tr style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 8px 0; font-weight: bold;">Amount:</td>
                <td style="padding: 8px 0; font-size: 18px; font-weight: bold; color: #1e40af;">${escHtml(amount)} ${escHtml(currency)}</td>
              </tr>
              <tr style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 8px 0; font-weight: bold;">Due Date:</td>
                <td style="padding: 8px 0;">${escHtml(dueDate)}</td>
              </tr>
              <tr>
                <td style="padding: 8px 0; font-weight: bold;">Services:</td>
                <td style="padding: 8px 0;">${escHtml(description)}</td>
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

export function getContractReadyTemplate(workerName: string, businessName: string, contractType: string): EmailTemplate {
  return {
    subject: 'Your Contract is Ready for Review',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <div style="background-color: #1e40af; padding: 30px; text-align: center;">
          <h1 style="color: #ffffff !important; margin: 0; font-size: 28px; font-weight: bold;">Contract Ready</h1>
        </div>
        
        <div style="padding: 30px; background-color: #ffffff;">
          <h2 style="color: #1e40af; margin-bottom: 20px; font-weight: bold;">Hello ${escHtml(workerName)},</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Your ${escHtml(contractType)} contract with <strong>${escHtml(businessName)}</strong> has been prepared and is ready for your review and signature.
          </p>
          
          <div style="background-color: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="color: #1e40af; margin-top: 0; font-weight: bold;">Next Steps:</h3>
            <ol style="color: #374151; line-height: 1.6;">
              <li>Review the contract terms carefully</li>
              <li>Contact us if you have any questions</li>
              <li>Sign the contract electronically</li>
              <li>Begin working once the contract is executed</li>
            </ol>
          </div>
          
          <table width="100%" cellpadding="0" cellspacing="0" style="margin: 30px 0;">
            <tr>
              <td align="center">
                <a href="${getEmailBaseUrl()}/contracts" 
                   style="display: inline-block; background-color: #1e40af; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">
                  Review Contract
                </a>
              </td>
            </tr>
          </table>
        </div>
      </div>
    `,
    text: `Contract Ready - ${workerName}\n\nYour ${contractType} contract with ${businessName} is ready for review.\n\nReview: ${getEmailBaseUrl()}/contracts`
  };
}

export function getContractRequestTemplate(businessName: string, workerName: string, contractType: string, roleName: string, requestorName: string): EmailTemplate {
  return {
    subject: 'New Contract Created',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <div style="background-color: #f59e0b; padding: 30px; text-align: center;">
          <h1 style="color: #ffffff !important; margin: 0; font-size: 28px; font-weight: bold;">New Contract Created</h1>
        </div>
        
        <div style="padding: 30px; background-color: #ffffff;">
          <h2 style="color: #f59e0b; margin-bottom: 20px; font-weight: bold;">SDP Team,</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            <strong>${escHtml(requestorName)}</strong> from <strong>${escHtml(businessName)}</strong> has created a new contract. It does not need SDP's approval.
          </p>
          
          <div style="background-color: #fef3c7; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #f59e0b;">
            <h3 style="color: #92400e; margin-top: 0; font-weight: bold;">Contract Details:</h3>
            <ul style="color: #92400e; line-height: 1.6; margin-bottom: 0;">
              <li><strong>Worker:</strong> ${escHtml(workerName)}</li>
              <li><strong>Business:</strong> ${escHtml(businessName)}</li>
              <li><strong>Role:</strong> ${escHtml(roleName)}</li>
              <li><strong>Employment Type:</strong> ${escHtml(contractType)}</li>
              <li><strong>Created by:</strong> ${escHtml(requestorName)}</li>
            </ul>
          </div>
          
          <table width="100%" cellpadding="0" cellspacing="0" style="margin: 30px 0;">
            <tr>
              <td align="center">
                <a href="${getEmailBaseUrl()}/contracts" 
                   style="display: inline-block; background-color: #f59e0b; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">
                  View Contracts
                </a>
              </td>
            </tr>
          </table>
        </div>
      </div>
    `,
    text: `New Contract Created - SDP Team\n\n${businessName} has created a new contract. It does not need SDP's approval.\n\nWorker: ${workerName}\nRole: ${roleName}\nType: ${contractType}\nCreated by: ${requestorName}\n\nView: ${getEmailBaseUrl()}/contracts`
  };
}

export function getSdpUserInviteTemplate(inviteToken: string, invitedByName: string, sdpRole: string): EmailTemplate {
  const roleDisplayNames: Record<string, string> = {
    'sdp_super_admin': 'Super Administrator',
    'sdp_admin': 'Administrator', 
    'sdp_agent': 'Agent'
  };
  
  const roleDisplayName = roleDisplayNames[sdpRole] || sdpRole;
  const inviteUrl = `${getEmailBaseUrl()}/invite/${inviteToken}`;
  
  return {
    subject: 'Invitation to Join SDP Global Pay Team',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <!-- Header with solid background for Outlook compatibility -->
        <div style="background-color: #7c3aed; padding: 30px; text-align: center;">
          <h1 style="color: #ffffff !important; margin: 0; font-size: 28px; font-weight: bold;">Team Invitation</h1>
          <p style="color: #e9d5ff !important; margin: 10px 0 0 0; font-size: 16px; font-weight: 500;">Join the SDP Global Pay Team</p>
        </div>
        
        <div style="padding: 30px; background-color: #ffffff;">
          <h2 style="color: #7c3aed; margin-bottom: 20px; font-weight: bold;">You're Invited!</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            <strong>${escHtml(invitedByName)}</strong> has invited you to join the SDP Global Pay team as a <strong>${escHtml(roleDisplayName)}</strong>.
          </p>
          
          <div style="background-color: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="color: #7c3aed; margin-top: 0; font-weight: bold;">Your Role:</h3>
            <p style="color: #374151; margin: 0; font-weight: bold;">${escHtml(roleDisplayName)}</p>
          </div>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Click the button below to accept your invitation and set up your account:
          </p>
          
          <!-- Button with table for Outlook compatibility -->
          <table width="100%" cellpadding="0" cellspacing="0" style="margin: 30px 0;">
            <tr>
              <td align="center">
                <a href="${escHtml(inviteUrl)}" 
                   style="display: inline-block; background-color: #7c3aed; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">
                  Accept Invitation
                </a>
              </td>
            </tr>
          </table>
          
          <p style="color: #6b7280; font-size: 14px; margin-top: 30px; line-height: 1.5;">
            This invitation link will expire in 48 hours. If you have any questions, please contact your administrator.
          </p>
        </div>
        
        <div style="background-color: #f9fafb; padding: 20px; text-align: center; color: #6b7280; font-size: 12px;">
          <p style="margin: 0;">© 2025 SDP Global Pay. Making global contracting and employment easy.</p>
        </div>
      </div>
    `,
    text: `Team Invitation - SDP Global Pay\n\n${invitedByName} has invited you to join the SDP Global Pay team as a ${roleDisplayName}.\n\nAccept your invitation: ${inviteUrl}\n\nThis link expires in 48 hours.\n\nBest regards,\nSDP Global Pay Team`
  };
}

export function getBusinessUserInviteTemplate(inviteToken: string, invitedByName: string, businessName: string): EmailTemplate {
  const inviteUrl = `${getEmailBaseUrl()}/invite/business/${inviteToken}`;
  
  return {
    subject: `Invitation to Join ${businessName} on SDP Global Pay`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <!-- Header with solid background for Outlook compatibility -->
        <div style="background-color: #1e40af; padding: 30px; text-align: center;">
          <h1 style="color: #ffffff !important; margin: 0; font-size: 28px; font-weight: bold;">Business Invitation</h1>
          <p style="color: #bfdbfe !important; margin: 10px 0 0 0; font-size: 16px; font-weight: 500;">Join ${escHtml(businessName)} on SDP Global Pay</p>
        </div>
        
        <div style="padding: 30px; background-color: #ffffff;">
          <h2 style="color: #1e40af; margin-bottom: 20px; font-weight: bold;">You're Invited!</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            <strong>${escHtml(invitedByName)}</strong> has invited you to join <strong>${escHtml(businessName)}</strong> on SDP Global Pay, the world's leading global employment and contractor management platform.
          </p>
          
          <div style="background-color: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="color: #1e40af; margin-top: 0; font-weight: bold;">What You'll Get Access To:</h3>
            <ul style="color: #374151; line-height: 1.6; margin: 10px 0;">
              <li>Manage global contractors and employees</li>
              <li>View and approve timesheets and invoices</li>
              <li>Handle contracts and compliance</li>
              <li>Access payroll and payment systems</li>
              <li>Generate analytics and reports</li>
            </ul>
          </div>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Click the button below to accept your invitation and create your account:
          </p>
          
          <!-- Button with table for Outlook compatibility -->
          <table width="100%" cellpadding="0" cellspacing="0" style="margin: 30px 0;">
            <tr>
              <td align="center">
                <a href="${escHtml(inviteUrl)}" 
                   style="display: inline-block; background-color: #1e40af; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">
                  Accept Invitation
                </a>
              </td>
            </tr>
          </table>
          
          <p style="color: #6b7280; font-size: 14px; margin-top: 30px; line-height: 1.5;">
            This invitation link will expire in 7 days. If you have any questions, please contact ${escHtml(invitedByName)} directly.
          </p>
        </div>
        
        <div style="background-color: #f9fafb; padding: 20px; text-align: center; color: #6b7280; font-size: 12px;">
          <p style="margin: 0;">© 2025 SDP Global Pay. Making global contracting and employment easy.</p>
        </div>
      </div>
    `,
    text: `Business Invitation - ${businessName}\n\n${invitedByName} has invited you to join ${businessName} on SDP Global Pay.\n\nSDP Global Pay is the world's leading global employment and contractor management platform.\n\nAccept your invitation: ${inviteUrl}\n\nThis link expires in 7 days.\n\nBest regards,\n${invitedByName} and the SDP Global Pay Team`
  };
}

export function getBusinessRegistrationTemplate(firstName: string, accountType: string): EmailTemplate {
  const accountTypeText = accountType === 'enterprise' ? 'Business / Enterprise' : 'Agency / Recruiter';
  
  return {
    subject: 'Welcome to SDP Global Pay - Your Account is Ready',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <!-- Header with solid background for Outlook compatibility -->
        <div style="background-color: #1e40af; padding: 30px; text-align: center;">
          <h1 style="color: #ffffff !important; margin: 0; font-size: 28px; font-weight: bold;">Welcome to SDP Global Pay</h1>
          <p style="color: #bfdbfe !important; margin: 10px 0 0 0; font-size: 16px; font-weight: 500;">Global Employment Made Easy</p>
        </div>
        
        <div style="padding: 30px; background-color: #ffffff;">
          <h2 style="color: #1e40af; margin-bottom: 20px; font-weight: bold;">Hello ${escHtml(firstName)},</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Congratulations! Your <strong>${escHtml(accountTypeText)}</strong> account with SDP Global Pay has been successfully created.
          </p>
          
          <div style="background-color: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="color: #1e40af; margin-top: 0; font-weight: bold;">What You Can Do Now:</h3>
            <ul style="color: #374151; line-height: 1.6;">
              <li>Hire employees and contractors globally across 10+ countries</li>
              <li>Manage contracts, compliance, and payroll seamlessly</li>
              <li>Create and approve timesheets and invoices</li>
              <li>Access comprehensive analytics and reporting</li>
              <li>Ensure full legal compliance in each jurisdiction</li>
            </ul>
          </div>
          
          <!-- Button with table for Outlook compatibility -->
          <table width="100%" cellpadding="0" cellspacing="0" style="margin: 30px 0;">
            <tr>
              <td align="center">
                <a href="${getEmailBaseUrl()}/dashboard" 
                   style="display: inline-block; background-color: #1e40af; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">
                  Access Your Dashboard
                </a>
              </td>
            </tr>
          </table>
          
          <p style="color: #6b7280; font-size: 14px; margin-top: 30px; line-height: 1.5;">
            Ready to get started? Our team is here to help you every step of the way. Contact us if you have any questions about hiring globally with SDP Global Pay.
          </p>
        </div>
        
        <div style="background-color: #f9fafb; padding: 20px; text-align: center; color: #6b7280; font-size: 12px;">
          <p style="margin: 0;">© 2025 SDP Global Pay. Making global contracting and employment easy.</p>
        </div>
      </div>
    `,
    text: `Welcome to SDP Global Pay, ${firstName}!\n\nYour ${accountTypeText} account has been successfully created.\n\nYou can now hire employees and contractors globally, manage contracts and compliance, and access comprehensive analytics.\n\nAccess your dashboard: ${getEmailBaseUrl()}/dashboard\n\nBest regards,\nSDP Global Pay Team`
  };
}

export function getEmailBaseUrl(): string {
  if (process.env.FRONTEND_URL) {
    return process.env.FRONTEND_URL;
  } 

  return 'https://sdpglobalpay.com';
}

export function getContractorRegistrationTemplate(firstName: string, lastName?: string, email?: string, phoneNumber?: string): EmailTemplate {
  // Build signup URL with pre-filled parameters
  const baseUrl = getEmailBaseUrl();
  const params = new URLSearchParams();
  if (firstName) params.append('firstName', firstName);
  if (lastName) params.append('lastName', lastName);
  if (email) params.append('email', email);
  if (phoneNumber) params.append('phoneNumber', phoneNumber);
  params.append('accountType', 'contractor');
  const signupUrl = `${baseUrl}/signup?${params.toString()}`;

  return {
    subject: 'Welcome to SDP Global Pay - Start Your Global Journey',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <!-- Header with solid background color for Outlook compatibility -->
        <div style="background-color: #059669; padding: 30px; text-align: center;">
          <h1 style="color: #ffffff !important; margin: 0; font-size: 28px; font-weight: bold;">Welcome to SDP Global Pay</h1>
          <p style="color: #ffffff !important; margin: 10px 0 0 0; font-size: 16px; font-weight: 500; opacity: 0.9;">Your Gateway to Global Opportunities</p>
        </div>
        
        <div style="padding: 30px; background-color: #ffffff;">
          <h2 style="color: #059669; margin-bottom: 20px;">Hello ${escHtml(firstName)},</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Welcome to SDP Global Pay! Your contractor account has been successfully created and you're now ready to access global opportunities.
          </p>
          
          <div style="background-color: #f0fdf4; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="color: #059669; margin-top: 0;">Your Contractor Benefits:</h3>
            <ul style="color: #374151; line-height: 1.6;">
              <li>Access to global employment opportunities</li>
              <li>Streamlined contract and compliance management</li>
              <li>Easy timesheet submission and invoice tracking</li>
              <li>Secure and timely payments</li>
              <li>Professional support in multiple countries</li>
            </ul>
          </div>
          
          <!-- Button using table structure for better email client support -->
          <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 30px 0;">
            <tr>
              <td align="center">
                <table cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td align="center" style="background-color: #059669; border-radius: 6px;">
                      <a href="${escHtml(signupUrl)}" 
                         style="background-color: #059669; color: #ffffff !important; padding: 14px 32px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px; display: inline-block; font-family: Arial, sans-serif;">
                        Get Started - Create Account
                      </a>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
          
          <p style="color: #6b7280; font-size: 14px; margin-top: 30px; line-height: 1.6;">
            Complete your profile to start receiving contract opportunities from businesses worldwide. We're here to support your global contracting journey!
          </p>
        </div>
        
        <!-- Footer with dark text on light background -->
        <div style="background-color: #f3f4f6; padding: 20px; text-align: center;">
          <p style="color: #6b7280 !important; font-size: 12px; margin: 0;">© 2025 SDP Global Pay. Making global contracting and employment easy.</p>
        </div>
      </div>
    `,
    text: `Welcome to SDP Global Pay, ${firstName}!\n\nYour contractor account has been successfully created.\n\nAccess global opportunities, streamlined contracts, easy timesheet submission, and secure payments.\n\nGet started - create your account: ${signupUrl}\n\nOnce registered, complete your profile to start receiving contract opportunities!\n\nBest regards,\nSDP Global Pay Team`
  };
}

// Business invitation template - when contractors invite businesses to register
export function getBusinessInvitationTemplate(contractorName: string, businessName: string, contractorMessage: string | null, invitationToken: string): EmailTemplate {
  return {
    subject: `${contractorName} has invited ${businessName} to join SDP Global Pay`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <div style="background-color: #1e40af; padding: 30px; text-align: center;">
          <h1 style="color: #ffffff !important; margin: 0; font-size: 28px; font-weight: bold;">You're Invited to SDP Global Pay</h1>
          <p style="color: #bfdbfe !important; margin: 10px 0 0 0; font-size: 16px; font-weight: 500;">Global Employment Made Simple</p>
        </div>
        
        <div style="padding: 30px; background-color: #ffffff;">
          <h2 style="color: #1e40af; margin-bottom: 20px; font-weight: bold;">Hello ${escHtml(businessName)},</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            <strong>${escHtml(contractorName)}</strong> has indicated they would like to work with you and has invited you to register with <strong>SDP Global Pay</strong> to manage your global workforce easily.
          </p>
          
          ${contractorMessage ? `
          <div style="background-color: #f0f9ff; border-left: 4px solid #3b82f6; padding: 20px; margin: 20px 0;">
            <h3 style="color: #1e40af; margin-top: 0; font-weight: bold;">Message from ${escHtml(contractorName)}:</h3>
            <p style="color: #374151; margin: 0; font-style: italic;">
              "${escHtml(contractorMessage)}"
            </p>
          </div>
          ` : ''}
          
          <div style="background-color: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="color: #1e40af; margin-top: 0; font-weight: bold;">Why Choose SDP Global Pay?</h3>
            <ul style="color: #374151; line-height: 1.6; margin: 0; padding-left: 20px;">
              <li>Compliant employment across 10+ countries</li>
              <li>Automated contract generation and e-signatures</li>
              <li>Streamlined payroll and invoice management</li>
              <li>Transparent pricing with no setup fees</li>
              <li>24/7 support from our global team</li>
            </ul>
          </div>
          
          <table width="100%" cellpadding="0" cellspacing="0" style="margin: 30px 0;">
            <tr>
              <td align="center">
                <a href="${getEmailBaseUrl()}/invite/business/${invitationToken}" 
                   style="display: inline-block; background-color: #059669; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">
                  Accept Invitation & Register
                </a>
              </td>
            </tr>
          </table>
          
          <p style="color: #6b7280; font-size: 14px; margin-top: 30px;">
            By registering through this invitation, you'll automatically be connected with ${escHtml(contractorName)} to begin your working relationship through SDP Global Pay.
          </p>
        </div>
        
        <div style="background-color: #f9fafb; padding: 20px; text-align: center; color: #6b7280; font-size: 12px;">
          <p style="margin: 0;">© 2025 SDP Global Pay. Making global contracting and employment easy.</p>
        </div>
      </div>
    `,
    text: `You're Invited to SDP Global Pay\n\n${contractorName} has indicated they would like to work with you and has invited ${businessName} to register with SDP Global Pay.\n\n${contractorMessage ? `Message from ${contractorName}: "${contractorMessage}"\n\n` : ''}Accept your invitation: ${getEmailBaseUrl()}/invite/business/${invitationToken}\n\nWhy SDP Global Pay?\n- Compliant employment across 10+ countries\n- Automated contracts and e-signatures\n- Streamlined payroll and invoicing\n- Transparent pricing, no setup fees\n- 24/7 global support\n\nBest regards,\nSDP Global Pay Team`
  };
}

// Worker approval request template - when businesses register and workers need to approve the association
export function getWorkerApprovalRequestTemplate(workerName: string, businessName: string, businessContactEmail: string, approvalToken: string): EmailTemplate {
  return {
    subject: `${businessName} has registered - Approve to start working together`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <div style="background-color: #059669; padding: 30px; text-align: center;">
          <h1 style="color: #ffffff !important; margin: 0; font-size: 28px; font-weight: bold;">Great News!</h1>
          <p style="color: #d1fae5 !important; margin: 10px 0 0 0; font-size: 16px; font-weight: 500;">Your Client Has Registered</p>
        </div>
        
        <div style="padding: 30px; background-color: #ffffff;">
          <h2 style="color: #059669; margin-bottom: 20px; font-weight: bold;">Hello ${escHtml(workerName)},</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Excellent news! <strong>${escHtml(businessName)}</strong> has successfully registered with SDP Global Pay using your invitation.
          </p>
          
          <div style="background-color: #f0fdf4; border-left: 4px solid #10b981; padding: 20px; margin: 20px 0;">
            <h3 style="color: #059669; margin-top: 0; font-weight: bold;">Next Step Required</h3>
            <p style="color: #374151; margin: 0;">
              To begin working with ${escHtml(businessName)}, please approve sharing your profile details with them. This will allow them to:
            </p>
            <ul style="color: #374151; line-height: 1.6; margin: 10px 0 0 20px;">
              <li>View your contact information and work history</li>
              <li>Create contracts and manage your employment</li>
              <li>Process payroll and payments</li>
            </ul>
          </div>
          
          <div style="background-color: #f9fafb; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <p style="color: #374151; margin: 0;"><strong>Business Contact:</strong> ${escHtml(businessContactEmail)}</p>
          </div>
          
          <table width="100%" cellpadding="0" cellspacing="0" style="margin: 30px 0;">
            <tr>
              <td align="center">
                <a href="${getEmailBaseUrl()}/api/worker-approval/${approvalToken}?action=approve" 
                   style="display: inline-block; background-color: #059669; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">
                  Approve & Connect
                </a>
              </td>
            </tr>
          </table>
          
          <p style="color: #6b7280; font-size: 14px; text-align: center; margin-top: 20px;">
            <a href="${getEmailBaseUrl()}/api/worker-approval/${approvalToken}?action=reject" 
               style="color: #dc2626; text-decoration: none; font-weight: bold;">
              Decline this invitation
            </a>
          </p>
          
          <p style="color: #6b7280; font-size: 14px; margin-top: 30px;">
            Your approval connects you with ${escHtml(businessName)} for seamless contract management and payments through SDP Global Pay.
          </p>
        </div>
        
        <div style="background-color: #f9fafb; padding: 20px; text-align: center; color: #6b7280; font-size: 12px;">
          <p style="margin: 0;">© 2025 SDP Global Pay. Making global contracting and employment easy.</p>
        </div>
      </div>
    `,
    text: `Great News! ${businessName} has registered with SDP Global Pay\n\nHello ${workerName},\n\n${businessName} has successfully registered using your invitation and would like to begin working with you.\n\nBusiness Contact: ${businessContactEmail}\n\nTo start working together, please approve sharing your details:\n\n✅ Approve: ${getEmailBaseUrl()}/api/worker-approval/${approvalToken}?action=approve\n\n❌ Decline: ${getEmailBaseUrl()}/api/worker-approval/${approvalToken}?action=reject\n\nBest regards,\nSDP Global Pay Team`
  };
}

export function getReportEmailTemplate(message?: string, reportType?: string, format?: string): EmailTemplate {
  const reportTypeDisplay = reportType?.replace('-', ' ').replace(/\b\w/g, l => l.toUpperCase()) || 'Report';
  const formatDisplay = format?.toUpperCase() || 'File';
  
  return {
    subject: `SDP Global Pay ${reportTypeDisplay}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <div style="background-color: #1e40af; padding: 30px; text-align: center;">
          <h1 style="color: #ffffff !important; margin: 0; font-size: 28px; font-weight: bold;">SDP Global Pay Report</h1>
          <p style="color: #bfdbfe !important; margin: 10px 0 0 0; font-size: 16px; font-weight: 500;">${escHtml(reportTypeDisplay)}</p>
        </div>
        
        <div style="padding: 30px; background-color: #ffffff;">
          <h2 style="color: #1e40af; margin-bottom: 20px; font-weight: bold;">Report Ready</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            ${escHtml(message || `Your ${reportTypeDisplay} has been generated and is attached to this email.`)}
          </p>
          
          <div style="background-color: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="color: #1e40af; margin-top: 0; font-weight: bold;">Report Details:</h3>
            <ul style="color: #374151; line-height: 1.6;">
              <li><strong>Type:</strong> ${escHtml(reportTypeDisplay)}</li>
              <li><strong>Format:</strong> ${escHtml(formatDisplay)} file</li>
              <li><strong>Generated:</strong> ${new Date().toLocaleString()}</li>
            </ul>
          </div>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            The report file is attached to this email. Please download and review the data as needed.
          </p>
          
          <table width="100%" cellpadding="0" cellspacing="0" style="margin: 30px 0;">
            <tr>
              <td align="center">
                <a href="${getEmailBaseUrl()}/reports" 
                   style="display: inline-block; background-color: #1e40af; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">
                  Generate More Reports
                </a>
              </td>
            </tr>
          </table>
          
          <p style="color: #6b7280; font-size: 14px; margin-top: 30px;">
            If you have any questions about this report, please contact our support team.
          </p>
        </div>
        
        <div style="background-color: #f9fafb; padding: 20px; text-align: center; color: #6b7280; font-size: 12px;">
          <p style="margin: 0;">© 2025 SDP Global Pay. Making global contracting and employment easy.</p>
        </div>
      </div>
    `,
    text: `SDP Global Pay ${reportTypeDisplay}\n\n${message || `Your ${reportTypeDisplay} has been generated and is attached to this email.`}\n\nReport Details:\n- Type: ${reportTypeDisplay}\n- Format: ${formatDisplay} file\n- Generated: ${new Date().toLocaleString()}\n\nGenerate more reports: ${getEmailBaseUrl()}/reports\n\nBest regards,\nSDP Global Pay Team`
  };
}

// Email verification template
export function getEmailVerificationTemplate(firstName: string, verificationToken: string): EmailTemplate {
  const verificationUrl = `${getEmailBaseUrl()}/api/verify-email/${verificationToken}`;
  
  return {
    subject: 'Verify Your Email Address - SDP Global Pay',
    html: `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:0;font-family:Arial,sans-serif;">
  <div style="max-width:600px;margin:0 auto;background-color:#ffffff;">
    <div style="background-color:#1e40af;padding:15px;text-align:center;">
      <h1 style="color:#ffffff !important;margin:0;font-size:24px;font-weight:bold;">SDP Global Pay</h1>
    </div>
    <div style="padding:0;">
      <h2 style="color:#1e40af;margin:0;padding:15px 15px 0 15px;font-size:18px;">Hello ${escHtml(firstName)},</h2>
      <p style="color:#374151;margin:0;padding:5px 15px;">Welcome to SDP Global Pay! Please verify your email:</p>
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0;">
        <tr>
          <td align="center" style="padding:15px;">
            <table cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td align="center" style="background-color:#059669;border-radius:4px;">
                  <a href="${escHtml(verificationUrl)}" style="background-color:#059669;color:#ffffff !important;padding:12px 24px;text-decoration:none;border-radius:4px;font-weight:bold;display:inline-block;">Verify Email</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
      <p style="color:#666;font-size:12px;margin:0;padding:0 15px 15px 15px;text-align:center;">
        Link expires in 24 hours. <a href="${escHtml(verificationUrl)}" style="color:#059669;">Click here if button doesn't work</a>
      </p>
    </div>
  </div>
</body>
</html>
    `,
    text: `Verify Your Email Address - SDP Global Pay\n\nHello ${firstName},\n\nWelcome to SDP Global Pay! To complete your account setup and ensure secure communications, please verify your email address.\n\nVerify your email: ${verificationUrl}\n\nWhy verify your email?\n- Secure your account and protect your data\n- Receive important notifications about contracts and payments\n- Access all platform features without restrictions\n- Ensure smooth communication with clients and colleagues\n\nThis verification link will expire in 24 hours. If you didn't create an account with SDP Global Pay, please ignore this email.\n\nBest regards,\nSDP Global Pay Team`
  };
}

// Password reset template
export function getPasswordResetTemplate(firstName: string, resetLink: string): EmailTemplate {
  return {
    subject: 'Reset Your Password - SDP Global Pay',
    html: `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:0;font-family:Arial,sans-serif;">
  <div style="max-width:600px;margin:0 auto;background-color:#ffffff;">
    <div style="background-color:#1e40af;padding:15px;text-align:center;">
      <h1 style="color:#ffffff !important;margin:0;font-size:24px;font-weight:bold;">SDP Global Pay</h1>
    </div>
    <div style="padding:0;">
      <h2 style="color:#1e40af;margin:0;padding:15px 15px 0 15px;font-size:18px;">Hello ${escHtml(firstName)},</h2>
      <p style="color:#374151;margin:0;padding:5px 15px;">We received a request to reset your password. Click the button below to create a new password:</p>
      <div style="text-align:center;padding:15px;">
        <table cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;">
          <tr>
            <td style="background-color:#dc2626;border-radius:4px;">
              <a href="${escHtml(resetLink)}" style="background-color:#dc2626;color:#ffffff !important;padding:12px 24px;text-decoration:none;border-radius:4px;font-weight:bold;display:inline-block;">Reset Password</a>
            </td>
          </tr>
        </table>
      </div>
      <p style="color:#666;font-size:12px;margin:0;padding:0 15px 15px 15px;text-align:center;">
        Link expires in 1 hour. If you didn't request this reset, please ignore this email. <a href="${escHtml(resetLink)}" style="color:#dc2626;">Click here if button doesn't work</a>
      </p>
    </div>
  </div>
</body>
</html>
    `,
    text: `Reset Your Password - SDP Global Pay\n\nHello ${firstName},\n\nWe received a request to reset your password for your SDP Global Pay account.\n\nReset your password: ${resetLink}\n\nFor security:\n- This link will expire in 1 hour\n- If you didn't request this reset, please ignore this email\n- Your password will not change until you create a new one using this link\n\nNeed help? Contact our support team at support@sdpglobalpay.com\n\nBest regards,\nSDP Global Pay Team`
  };
}

// Export singleton instance
export const emailService = new EmailService();