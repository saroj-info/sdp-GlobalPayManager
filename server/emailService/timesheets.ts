/** Emails about timesheets: approval request and SDP's decision. */
import { escapeHtml } from "@shared/escapeHtml";
import { type ApproverDayRow } from "../modules/timesheet-approval/types";
import { sendEmail } from "./sender";

/** The per-day table of a timesheet (one row per day, weekends included) used by the timesheet emails. */
function timesheetDayTableHtml(rows: ApproverDayRow[], totalLabel: string): string {
  if (rows.length === 0) return '';
  const esc = escapeHtml;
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

/**
 * Sent to whoever has approval authority on a contract (business, host client or SDP) when
 * a worker submits a timesheet for review. Lists every day of the period (weekends included)
 * and, when `approveLink` / `rejectLink` are given, two buttons that open the public confirm
 * page (no sign-in). `reviewLink` opens the timesheet in the app.
 */
export async function sendTimesheetSubmittedEmail(opts: {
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

  return sendEmail({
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
export async function sendTimesheetDecidedBySdpEmail(opts: {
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
  const esc = escapeHtml;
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

  return sendEmail({
    to: opts.to,
    subject: `Timesheet from ${opts.workerName} ${word} by SDP Global Pay`,
    html,
    text,
  });
}
