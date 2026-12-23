/** Email diagnostics for SDP super admins. */
import type { Request, Response } from "express";
import { emailService } from "../../emailService";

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

/** Sends one sample email, to check delivery. */
export async function sendTestEmail(req: Request, res: Response) {
  try {
    const { to, type = 'welcome' } = req.body;
    
    if (!to) {
      return res.status(400).json({ error: 'Email address is required' });
    }

    let success = false;
    
    switch (type) {
      case 'welcome':
        success = await emailService.sendWelcomeEmail(to, 'Test User', 'SDP Global Pay');
        break;
        
      case 'invoice-approved':
        success = await emailService.sendInvoiceApprovedEmail(to, 'Test User', 'INV-001', 'AUD $1,500.00');
        break;
        
      case 'invoice-rejected':
        success = await emailService.sendInvoiceRejectedEmail(to, 'Test User', 'INV-001', 'Missing timesheet documentation');
        break;
        
      case 'contract-ready':
        success = await emailService.sendContractReadyEmail(to, 'Test User', 'SDP Global Pay', 'Contractor Agreement');
        break;
        
      case 'business-registration':
        success = await emailService.sendBusinessRegistrationConfirmation(to, 'Test User', 'enterprise');
        break;
        
      case 'contractor-registration':
        success = await emailService.sendContractorRegistrationConfirmation(to, 'Test User');
        break;
        
      default:
        return res.status(400).json({ error: 'Invalid email type' });
    }

    if (success) {
      res.json({ message: 'Test email sent successfully' });
    } else {
      res.status(500).json({ error: 'Failed to send test email' });
    }
  } catch (error) {
    console.error('Error sending test email:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function testEmailConnection(req: Request, res: Response) {
  try {
    const isConnected = await emailService.testConnection();
    res.json({ 
      connected: isConnected,
      provider: 'Resend',
      configured: !!process.env.RESEND_API_KEY
    });
  } catch (error) {
    console.error('Error testing email connection:', error);
    res.status(500).json({ error: 'Failed to test email connection' });
  }
}
