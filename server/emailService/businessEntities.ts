/** Emails about requests to engage workers through a business's own entity. */
import { getEmailBaseUrl } from "./baseUrl";
import { sendEmail } from "./sender";

/** A business asked to engage workers through itself: tell SDP (SDP_NOTIFY_EMAIL). */
export async function sendEntityRequestSubmittedEmail(opts: { businessName: string; countryName: string; resubmission: boolean }): Promise<boolean> {
  const esc = (v: unknown) => String(v ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const link = `${getEmailBaseUrl()}/employing-entities`;
  const verb = opts.resubmission ? 'resubmitted its request' : 'requested';
  return sendEmail({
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
export async function sendEntityRequestDecisionEmail(opts: {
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
  return sendEmail({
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
