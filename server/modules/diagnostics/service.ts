/** Email diagnostics for SDP super admins. */
import { emailService } from "../../emailService";
import { fail, ok, type Result } from "../../lib/result";

/** Sends one sample email, to check delivery. */
export async function sendTestEmail({ body }: { body: any }): Promise<Result> {
  const { to, type = 'welcome' } = body;
  
  if (!to) {
    return fail(400, { message: 'Email address is required' });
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
      return fail(400, { message: 'Invalid email type' });
  }

  if (success) {
    return ok({ message: 'Test email sent successfully' });
  } else {
    return fail(500, { message: 'Failed to send test email' });
  }
}

export async function testEmailConnection(): Promise<Result> {
  const isConnected = await emailService.testConnection();
  return ok({ 
    connected: isConnected,
    provider: 'Resend',
    configured: !!process.env.RESEND_API_KEY
  });
}
