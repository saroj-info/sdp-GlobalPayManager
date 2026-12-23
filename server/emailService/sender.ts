/** Sends one email through Resend: sender address, headers and the last-send record. */
import { Resend } from "resend";
import { storage } from "../storage";
import { type EmailOptions, type EmailTemplate } from "./types";

// Initialize Resend with API key from environment variables (only if available)
let resend: Resend | null = null;
if (process.env.RESEND_API_KEY) {
  resend = new Resend(process.env.RESEND_API_KEY);
}

// Use EMAIL_FROM environment variable or default to Resend's onboarding email
// Resend's onboarding@resend.dev requires no domain verification and works immediately
const emailFrom = process.env.EMAIL_FROM || 'onboarding@resend.dev';
export const defaultFrom = `SDP Global Pay <${emailFrom}>`;

// Log the effective email configuration on startup
console.log(`📧 Email Service Configuration:`);
console.log(`   Default From: ${defaultFrom}`);
console.log(`   Domain: ${emailFrom.split('@')[1]}`);
if (emailFrom.includes('resend.dev')) {
  console.log(`   Using Resend's onboarding email (no verification needed) ✅`);
} else {
  console.log(`   Using custom domain - ensure it's verified in Resend dashboard`);
}

let lastEmailAudit: any = null;

// Database template rendering with fallback to hardcoded templates
export async function renderEmailFromDatabase(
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
async function resolveSenderConfig(overrideFrom?: string): Promise<{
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

export async function sendEmail(options: EmailOptions): Promise<boolean> {
  if (!process.env.RESEND_API_KEY || !resend) {
    console.warn('RESEND_API_KEY not configured - email functionality disabled');
    return false;
  }

  try {
    const senderConfig = await resolveSenderConfig(options.from);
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
    lastEmailAudit = {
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
    const fromAddress = options.from || defaultFrom;
    lastEmailAudit = {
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

export function getLastEmailAudit() {
  return lastEmailAudit;
}

export async function testConnection(): Promise<boolean> {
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
