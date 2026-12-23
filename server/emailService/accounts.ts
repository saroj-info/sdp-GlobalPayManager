/** Emails about accounts, invitations, credentials and passwords. */
import { escapeHtml } from "@shared/escapeHtml";
import { getEmailBaseUrl } from "./baseUrl";
import { renderEmailFromDatabase, sendEmail } from "./sender";
import {
  getBusinessRegistrationTemplate,
  getBusinessUserInviteTemplate,
  getContractorRegistrationTemplate,
  getEmailVerificationTemplate,
  getPasswordResetTemplate,
  getSdpAccountReadyTemplate,
  getSdpUserInviteTemplate,
  getWelcomeEmailTemplate,
} from "./templates/accounts";

// Convenience methods for common email types
export async function sendWelcomeEmail(to: string, workerName: string, businessName: string): Promise<boolean> {
  // Try database template first, fallback to hardcoded
  let template = await renderEmailFromDatabase('welcome_after_signup', {
    workerName,
    businessName,
  });
  
  if (!template) {
    template = getWelcomeEmailTemplate(workerName, businessName);
  }
  
  return sendEmail({
    to,
    subject: template.subject,
    html: template.html,
    text: template.text,
  });
}

export async function sendSdpUserInvite(to: string, inviteToken: string, invitedByName: string, sdpRole: string): Promise<boolean> {
  const template = getSdpUserInviteTemplate(inviteToken, invitedByName, sdpRole);
  return sendEmail({
    to,
    subject: template.subject,
    html: template.html,
    text: template.text,
  });
}

export async function sendBusinessUserInvite(to: string, inviteToken: string, invitedByName: string, businessName: string): Promise<boolean> {
  const template = getBusinessUserInviteTemplate(inviteToken, invitedByName, businessName);
  return sendEmail({
    to,
    subject: template.subject,
    html: template.html,
    text: template.text,
  });
}

export async function sendHostClientCredentialsEmail(to: string, firstName: string, businessName: string, tempPassword: string): Promise<boolean> {
  const loginLink = `${getEmailBaseUrl()}/login`;
  const safeName = firstName?.trim() || 'there';
  return sendEmail({
    to,
    subject: `Your SDP Global Pay account for ${businessName} is ready`,
    html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Welcome, ${escapeHtml(safeName)}!</h2>
          <p>An account has been created for you on SDP Global Pay so that <strong>${escapeHtml(businessName)}</strong> can review and approve work performed for your business.</p>
          <p>You can sign in with the following temporary credentials:</p>
          <div style="background:#f3f4f6;padding:12px 16px;border-radius:6px;margin:12px 0;font-family:monospace;">
            <div><strong>Email:</strong> ${escapeHtml(to)}</div>
            <div><strong>Temporary password:</strong> ${escapeHtml(tempPassword)}</div>
          </div>
          <p>Please log in and change your password from <em>Settings → Change Password</em> as soon as possible.</p>
          <a href="${escapeHtml(loginLink)}" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;font-weight:bold;">Log in to SDP Global Pay</a>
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
export async function sendWorkerCredentialsEmail(opts: { to: string; firstName: string; businessName: string; tempPassword: string }): Promise<boolean> {
  const esc = (v: unknown) => String(v ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const loginLink = `${getEmailBaseUrl()}/login`;
  const name = opts.firstName?.trim() || 'there';
  return sendEmail({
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

export async function sendWorkerInvitationEmail(to: string, firstName: string, inviteToken: string, businessName: string): Promise<boolean> {
  const signupLink = `${getEmailBaseUrl()}/signup?token=${inviteToken}&accountType=contractor`;
  return sendEmail({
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
export async function sendWorkerDetailsUpdatedEmail(params: {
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
            <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;font-weight:600;">${escapeHtml(c.label)}</td>
            <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#6b7280;">${escapeHtml(c.oldValueDisplay || '—')}</td>
            <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#111827;">${escapeHtml(c.newValueDisplay || '—')}</td>
          </tr>`,
    )
    .join('');
  const textRows = changes
    .map((c) => `- ${c.label}: ${c.oldValueDisplay || '—'} → ${c.newValueDisplay || '—'}`)
    .join('\n');
  return sendEmail({
    to,
    subject: 'Your SDP Global Pay profile was updated',
    html: `
        <div style="font-family: Arial, sans-serif; max-width: 640px; margin: 0 auto;">
          <h2>Hi ${escapeHtml(workerName)},</h2>
          <p>Your profile on SDP Global Pay was just updated by <strong>${escapeHtml(changedByName)}</strong>.</p>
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

export async function sendBusinessRegistrationConfirmation(to: string, firstName: string, accountType: string): Promise<boolean> {
  const template = getBusinessRegistrationTemplate(firstName, accountType);
  return sendEmail({
    to,
    subject: template.subject,
    html: template.html,
    text: template.text,
  });
}

export async function sendContractorRegistrationConfirmation(to: string, firstName: string, lastName?: string, phoneNumber?: string): Promise<boolean> {
  const template = getContractorRegistrationTemplate(firstName, lastName, to, phoneNumber);
  return sendEmail({
    to,
    subject: template.subject,
    html: template.html,
    text: template.text,
  });
}

export async function sendSdpAccountReadyEmail(to: string, firstName: string): Promise<boolean> {
  // Try database template first, fallback to hardcoded
  let template = await renderEmailFromDatabase('sdp_account_ready', {
    firstName,
  });

  if (!template) {
    template = getSdpAccountReadyTemplate(firstName);
  }

  return sendEmail({
    to,
    subject: template.subject,
    html: template.html,
    text: template.text,
  });
}

export async function sendEmailVerification(to: string, firstName: string, verificationToken: string): Promise<boolean> {
  // Try database template first, fallback to hardcoded
  let template = await renderEmailFromDatabase('email_verification', {
    firstName,
    verificationToken,
    verificationLink: `${getEmailBaseUrl()}/api/verify-email/${verificationToken}`,
  });
  
  if (!template) {
    template = getEmailVerificationTemplate(firstName, verificationToken);
  }
  
  return sendEmail({
    to,
    subject: template.subject,
    html: template.html,
    text: template.text,
  });
}

/** Sent to the NEW address; the login email changes only when its link is opened. */
export async function sendEmailChangeConfirmation(to: string, firstName: string, token: string): Promise<boolean> {
  const link = `${getEmailBaseUrl()}/api/confirm-email-change/${token}`;
  const name = firstName.trim() || 'there';
  return sendEmail({
    to,
    subject: 'Confirm your new email address - SDP Global Pay',
    html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Hello ${escapeHtml(name)},</h2>
          <p>Confirm this address to use it to sign in to SDP Global Pay. You will be signed out and can then sign in with it.</p>
          <a href="${escapeHtml(link)}" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;font-weight:bold;">Confirm email address</a>
          <p style="margin-top:16px;color:#6b7280;font-size:14px;">The link expires in 24 hours. If you did not ask for this, ignore this email.</p>
        </div>
      `,
    text: `Hello ${name},\n\nConfirm this address to use it to sign in to SDP Global Pay:\n${link}\n\nThe link expires in 24 hours. If you did not ask for this, ignore this email.`,
  });
}

export async function sendPasswordResetEmail(to: string, firstName: string, resetLink: string): Promise<boolean> {
  // Try database template first, fallback to hardcoded
  let template = await renderEmailFromDatabase('password_reset', {
    firstName,
    resetLink,
  });
  
  if (!template) {
    template = getPasswordResetTemplate(firstName, resetLink);
  }
  
  return sendEmail({
    to,
    subject: template.subject,
    html: template.html,
    text: template.text,
  });
}
