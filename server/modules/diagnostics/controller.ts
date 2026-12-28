/** Email diagnostics for SDP super admins. */
import type { Request, Response } from "express";
import { handle } from "../../middleware/errorHandler";
import { emailService } from "../../emailService";
import { sendResult } from "../../lib/result";
import * as service from "./service";

// Email configuration diagnostic endpoint
export function getEmailConfig(req: Request, res: Response) {
  const config = (emailService as any).defaultFrom;
  const domain = config ? config.split('@')[1] : 'not configured';
  const isPlatformDomain = domain.includes('platform.');
  
  res.json({
    fromAddress: config,
    domain: domain,
    isPlatformDomain: isPlatformDomain,
    status: isPlatformDomain ? '❌ Using platform domain' : '✅ Using correct domain'
  });
}

// Email audit endpoint - shows the last email configuration used
export function getLastEmailAudit(req: Request, res: Response) {
  const lastAudit = (emailService as any).getLastEmailAudit();
  res.json({
    lastEmailSent: lastAudit || null,
    message: lastAudit ? 'Last email audit available' : 'No email audit records yet'
  });
}

export const sendTestEmail = handle("Failed to send the test email", async (req, res) =>
  sendResult(res, await service.sendTestEmail({ body: req.body })));

export const testEmailConnection = handle("Failed to test email connection", async (_req, res) =>
  sendResult(res, await service.testEmailConnection()));
