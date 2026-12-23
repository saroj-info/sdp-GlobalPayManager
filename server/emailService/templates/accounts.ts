/** Templates: accounts, invitations and passwords. */
import { escapeHtml } from "@shared/escapeHtml";
import { getEmailBaseUrl } from "../baseUrl";
import { type EmailTemplate } from "../types";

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
          <h2 style="color: #1e40af; margin-bottom: 20px; font-weight: bold;">Hello ${escapeHtml(workerName)},</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Congratulations! Your onboarding with <strong>${escapeHtml(businessName)}</strong> through SDP Global Pay has been completed successfully.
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
          <h2 style="color: #1e40af; margin-bottom: 20px; font-weight: bold;">Hello ${escapeHtml(firstName)},</h2>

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
            <strong>${escapeHtml(invitedByName)}</strong> has invited you to join the SDP Global Pay team as a <strong>${escapeHtml(roleDisplayName)}</strong>.
          </p>
          
          <div style="background-color: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="color: #7c3aed; margin-top: 0; font-weight: bold;">Your Role:</h3>
            <p style="color: #374151; margin: 0; font-weight: bold;">${escapeHtml(roleDisplayName)}</p>
          </div>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Click the button below to accept your invitation and set up your account:
          </p>
          
          <!-- Button with table for Outlook compatibility -->
          <table width="100%" cellpadding="0" cellspacing="0" style="margin: 30px 0;">
            <tr>
              <td align="center">
                <a href="${escapeHtml(inviteUrl)}" 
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
          <p style="color: #bfdbfe !important; margin: 10px 0 0 0; font-size: 16px; font-weight: 500;">Join ${escapeHtml(businessName)} on SDP Global Pay</p>
        </div>
        
        <div style="padding: 30px; background-color: #ffffff;">
          <h2 style="color: #1e40af; margin-bottom: 20px; font-weight: bold;">You're Invited!</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            <strong>${escapeHtml(invitedByName)}</strong> has invited you to join <strong>${escapeHtml(businessName)}</strong> on SDP Global Pay, the world's leading global employment and contractor management platform.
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
                <a href="${escapeHtml(inviteUrl)}" 
                   style="display: inline-block; background-color: #1e40af; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">
                  Accept Invitation
                </a>
              </td>
            </tr>
          </table>
          
          <p style="color: #6b7280; font-size: 14px; margin-top: 30px; line-height: 1.5;">
            This invitation link will expire in 7 days. If you have any questions, please contact ${escapeHtml(invitedByName)} directly.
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
          <h2 style="color: #1e40af; margin-bottom: 20px; font-weight: bold;">Hello ${escapeHtml(firstName)},</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Congratulations! Your <strong>${escapeHtml(accountTypeText)}</strong> account with SDP Global Pay has been successfully created.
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
          <h2 style="color: #059669; margin-bottom: 20px;">Hello ${escapeHtml(firstName)},</h2>
          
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
                      <a href="${escapeHtml(signupUrl)}" 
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
      <h2 style="color:#1e40af;margin:0;padding:15px 15px 0 15px;font-size:18px;">Hello ${escapeHtml(firstName)},</h2>
      <p style="color:#374151;margin:0;padding:5px 15px;">Welcome to SDP Global Pay! Please verify your email:</p>
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0;">
        <tr>
          <td align="center" style="padding:15px;">
            <table cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td align="center" style="background-color:#059669;border-radius:4px;">
                  <a href="${escapeHtml(verificationUrl)}" style="background-color:#059669;color:#ffffff !important;padding:12px 24px;text-decoration:none;border-radius:4px;font-weight:bold;display:inline-block;">Verify Email</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
      <p style="color:#666;font-size:12px;margin:0;padding:0 15px 15px 15px;text-align:center;">
        Link expires in 24 hours. <a href="${escapeHtml(verificationUrl)}" style="color:#059669;">Click here if button doesn't work</a>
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
      <h2 style="color:#1e40af;margin:0;padding:15px 15px 0 15px;font-size:18px;">Hello ${escapeHtml(firstName)},</h2>
      <p style="color:#374151;margin:0;padding:5px 15px;">We received a request to reset your password. Click the button below to create a new password:</p>
      <div style="text-align:center;padding:15px;">
        <table cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;">
          <tr>
            <td style="background-color:#dc2626;border-radius:4px;">
              <a href="${escapeHtml(resetLink)}" style="background-color:#dc2626;color:#ffffff !important;padding:12px 24px;text-decoration:none;border-radius:4px;font-weight:bold;display:inline-block;">Reset Password</a>
            </td>
          </tr>
        </table>
      </div>
      <p style="color:#666;font-size:12px;margin:0;padding:0 15px 15px 15px;text-align:center;">
        Link expires in 1 hour. If you didn't request this reset, please ignore this email. <a href="${escapeHtml(resetLink)}" style="color:#dc2626;">Click here if button doesn't work</a>
      </p>
    </div>
  </div>
</body>
</html>
    `,
    text: `Reset Your Password - SDP Global Pay\n\nHello ${firstName},\n\nWe received a request to reset your password for your SDP Global Pay account.\n\nReset your password: ${resetLink}\n\nFor security:\n- This link will expire in 1 hour\n- If you didn't request this reset, please ignore this email\n- Your password will not change until you create a new one using this link\n\nNeed help? Contact our support team at support@sdpglobalpay.com\n\nBest regards,\nSDP Global Pay Team`
  };
}
