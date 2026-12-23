/** Emails about contracts: ready, request, signing and acknowledgment. */
import { groupContractSummary, type ContractSummaryRow } from "@shared/contractSummary";
import { escapeHtml } from "@shared/escapeHtml";
import { renderEmailFromDatabase, sendEmail } from "./sender";
import { getContractReadyTemplate, getContractRequestTemplate } from "./templates/contracts";

export async function sendContractReadyEmail(to: string, workerName: string, businessName: string, contractType: string): Promise<boolean> {
  // Try database template first, fallback to hardcoded
  let template = await renderEmailFromDatabase('contract_ready', {
    workerName,
    businessName,
    contractType,
  });
  
  if (!template) {
    template = getContractReadyTemplate(workerName, businessName, contractType);
  }
  
  return sendEmail({
    to,
    subject: template.subject,
    html: template.html,
    text: template.text,
  });
}

export async function sendContractRequestEmail(to: string, businessName: string, workerName: string, contractType: string, roleName: string, requestorName: string): Promise<boolean> {
  // Try database template first, fallback to hardcoded
  let template = await renderEmailFromDatabase('contract_request_submitted', {
    businessName,
    workerName,
    contractType,
    roleName,
    requestorName,
  });
  
  if (!template) {
    template = getContractRequestTemplate(businessName, workerName, contractType, roleName, requestorName);
  }
  
  return sendEmail({
    to,
    subject: template.subject,
    html: template.html,
    text: template.text,
  });
}

export async function sendSalaryContractNotification(contract: any, business: any, worker: any): Promise<boolean> {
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
        <tr><td style="padding: 8px 0; color: #6b7280; font-size: 14px; width: 40%;">Worker</td><td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 600;">${escapeHtml(workerName)}</td></tr>
        <tr><td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Worker Email</td><td style="padding: 8px 0; color: #111827; font-size: 14px;">${escapeHtml(worker.email || 'N/A')}</td></tr>
        <tr><td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Country</td><td style="padding: 8px 0; color: #111827; font-size: 14px;">${escapeHtml(worker.country || 'N/A')}</td></tr>
        <tr><td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Business</td><td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 600;">${escapeHtml(businessName)}</td></tr>
        <tr><td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Employment Type</td><td style="padding: 8px 0; color: #111827; font-size: 14px; text-transform: capitalize;">${escapeHtml(employmentType)}</td></tr>
        <tr><td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Total Annual Package (CTC)</td><td style="padding: 8px 0; color: #059669; font-size: 16px; font-weight: 700;">${escapeHtml(currency)} ${parseFloat(packageAmount).toLocaleString()}</td></tr>
        <tr><td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Contract Start Date</td><td style="padding: 8px 0; color: #111827; font-size: 14px;">${escapeHtml(startDate)}</td></tr>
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

  return sendEmail({
    to: notifyEmail,
    subject: `New Salary Contract Requires Pay Breakdown — ${workerName} at ${businessName}`,
    html,
    text,
  });
}

export async function sendContractSigningEmail(to: string, workerName: string, businessName: string, contractType: string, signingLink: string): Promise<boolean> {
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
      <p style="color: #111827; font-size: 16px; margin: 0 0 16px 0;">Hello ${escapeHtml(workerName)},</p>
      <p style="color: #374151; font-size: 14px; line-height: 1.6;">Your <strong>${escapeHtml(contractType)}</strong> contract with <strong>${escapeHtml(businessName)}</strong> is ready for your review and signature.</p>
      <p style="color: #374151; font-size: 14px; line-height: 1.6;">Please click the button below to review the contract details and sign electronically.</p>
      <div style="text-align: center; margin: 32px 0;">
        <a href="${escapeHtml(signingLink)}" style="display: inline-block; background-color: #1e3a5f; color: #ffffff; padding: 14px 32px; border-radius: 6px; text-decoration: none; font-size: 16px; font-weight: 600;">Review & Sign Contract</a>
      </div>
      <p style="color: #6b7280; font-size: 13px; line-height: 1.5;">If the button above doesn't work, copy and paste this link into your browser:</p>
      <p style="color: #2563eb; font-size: 13px; word-break: break-all;">${escapeHtml(signingLink)}</p>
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

  return sendEmail({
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
export async function sendContractAcknowledgmentEmail(opts: {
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

  return sendEmail({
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
export async function sendContractAcknowledgmentRecordedEmail(opts: {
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
  return sendEmail({
    to: opts.to,
    subject: `Your contract with ${opts.businessName} was recorded as acknowledged`,
    html,
    text,
  });
}
