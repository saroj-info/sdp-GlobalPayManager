/**
 * Outgoing email. `emailService` joins the send functions of the files in this
 * folder, one file per area; the HTML of the older emails is in templates/.
 * Every send function returns false on failure and never throws.
 */
import { defaultFrom, getLastEmailAudit, sendEmail, testConnection } from "./sender";
import * as accounts from "./accounts";
import * as contracts from "./contracts";
import * as timesheets from "./timesheets";
import * as invoices from "./invoices";
import * as businessEntities from "./businessEntities";
import * as quotes from "./quotes";
import * as reports from "./reports";

export type { EmailOptions, EmailTemplate } from "./types";
export { getEmailBaseUrl } from "./baseUrl";
export { getBusinessInvitationTemplate, getWorkerApprovalRequestTemplate } from "./templates/businessInvitations";

export const emailService = {
  /** Shown by GET /api/email-config. */
  defaultFrom,
  sendEmail,
  getLastEmailAudit,
  testConnection,
  ...accounts,
  ...contracts,
  ...timesheets,
  ...invoices,
  ...businessEntities,
  ...quotes,
  ...reports,
};
