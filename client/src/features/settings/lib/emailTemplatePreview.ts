/** Sample email bodies shown in the admin page's template editor and preview. */
// Email template content mapping
export function getEmailTemplateContent(key: string): string {
  const templates: Record<string, string> = {
    welcome_after_signup: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: linear-gradient(135deg, #1e40af 0%, #3b82f6 100%); padding: 30px; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 28px;">Welcome to SDP Global Pay</h1>
          <p style="color: #bfdbfe; margin: 10px 0 0 0; font-size: 16px; font-weight: 500;">Global Contracting Made Easy</p>
        </div>
        
        <div style="padding: 30px; background: #ffffff;">
          <h2 style="color: #1e40af; margin-bottom: 20px;">Hello {{workerName}},</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Congratulations! Your onboarding with <strong>{{businessName}}</strong> through SDP Global Pay has been completed successfully.
          </p>
          
          <div style="background: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="color: #1e40af; margin-top: 0;">What's Next?</h3>
            <ul style="color: #374151; line-height: 1.6;">
              <li>Access your dashboard to view contracts and submit timesheets</li>
              <li>Upload invoices and track payment status</li>
              <li>Manage your personal and business information</li>
              <li>Submit leave requests when needed</li>
            </ul>
          </div>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="{{dashboardUrl}}" 
               style="background: linear-gradient(135deg, #1e40af 0%, #3b82f6 100%); color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; font-weight: bold;">
              Access Your Dashboard
            </a>
          </div>
          
          <p style="color: #6b7280; font-size: 14px; margin-top: 30px;">
            If you have any questions, please don't hesitate to contact our support team at {{supportEmail}}.
          </p>
        </div>
        
        <div style="background: #f9fafb; padding: 20px; text-align: center; color: #6b7280; font-size: 12px;">
          <p>© 2025 SDP Global Pay. Making global contracting and employment easy.</p>
        </div>
      </div>
    `,
    email_verification: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: linear-gradient(135deg, #7c3aed 0%, #8b5cf6 100%); padding: 30px; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 28px;">Verify Your Email</h1>
          <p style="color: #ddd6fe; margin: 10px 0 0 0; font-size: 16px;">Secure your SDP Global Pay account</p>
        </div>
        
        <div style="padding: 30px; background: #ffffff;">
          <h2 style="color: #7c3aed; margin-bottom: 20px;">Hello {{firstName}},</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Welcome to SDP Global Pay! Please verify your email address to complete your account setup.
          </p>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="{{verificationLink}}" 
               style="background: linear-gradient(135deg, #7c3aed 0%, #8b5cf6 100%); color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; font-weight: bold;">
              Verify Email Address
            </a>
          </div>
          
          <p style="color: #6b7280; font-size: 14px;">
            If the button doesn't work, copy and paste this link: {{verificationLink}}
          </p>
          
          <p style="color: #6b7280; font-size: 14px; margin-top: 20px;">
            This verification link will expire in 24 hours. If you didn't create this account, please ignore this email.
          </p>
        </div>
      </div>
    `,
    invoice_approved: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: linear-gradient(135deg, #059669 0%, #10b981 100%); padding: 30px; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 28px;">Invoice Approved</h1>
        </div>
        
        <div style="padding: 30px; background: #ffffff;">
          <h2 style="color: #059669; margin-bottom: 20px;">Great news, {{workerName}}!</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Your invoice <strong>#{{invoiceNumber}}</strong> for <strong>{{amount}} {{currency}}</strong> has been approved and is now being processed for payment.
          </p>
          
          <div style="background: #f0fdf4; border-left: 4px solid #10b981; padding: 20px; margin: 20px 0;">
            <p style="color: #374151; margin: 0;">
              <strong>Payment Timeline:</strong> Payments are typically processed within 3-5 business days after approval. Expected payment date: {{paymentDate}}
            </p>
          </div>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="{{invoicesUrl}}" 
               style="background: linear-gradient(135deg, #059669 0%, #10b981 100%); color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; font-weight: bold;">
              View Invoice Details
            </a>
          </div>
        </div>
      </div>
    `,
    invoice_rejected: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: linear-gradient(135deg, #dc2626 0%, #ef4444 100%); padding: 30px; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 28px;">Invoice Review Required</h1>
        </div>
        
        <div style="padding: 30px; background: #ffffff;">
          <h2 style="color: #dc2626; margin-bottom: 20px;">Hello {{workerName}},</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Your invoice <strong>#{{invoiceNumber}}</strong> requires some adjustments before it can be processed.
          </p>
          
          <div style="background: #fef2f2; border-left: 4px solid #ef4444; padding: 20px; margin: 20px 0;">
            <p style="color: #374151; margin: 0;">
              <strong>Reason:</strong> {{reason}}
            </p>
          </div>
          
          <p style="color: #374151; line-height: 1.6;">
            Please review and resubmit your invoice with the necessary corrections. Contact {{supportEmail}} if you need assistance.
          </p>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="{{invoicesUrl}}" 
               style="background: linear-gradient(135deg, #dc2626 0%, #ef4444 100%); color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; font-weight: bold;">
              Review Invoice
            </a>
          </div>
        </div>
      </div>
    `,
    contract_ready: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: linear-gradient(135deg, #1e40af 0%, #3b82f6 100%); padding: 30px; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 28px;">Contract Ready</h1>
        </div>
        
        <div style="padding: 30px; background: #ffffff;">
          <h2 style="color: #1e40af; margin-bottom: 20px;">Hello {{workerName}},</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Your {{contractType}} contract with <strong>{{businessName}}</strong> has been prepared and is ready for your review and signature.
          </p>
          
          <div style="background: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="color: #1e40af; margin-top: 0;">Next Steps:</h3>
            <ol style="color: #374151; line-height: 1.6;">
              <li>Review the contract terms carefully</li>
              <li>Contact us if you have any questions</li>
              <li>Sign the contract electronically</li>
              <li>Begin working once the contract is executed</li>
            </ol>
          </div>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="{{signingLink}}" 
               style="background: linear-gradient(135deg, #1e40af 0%, #3b82f6 100%); color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; font-weight: bold;">
              Review Contract
            </a>
          </div>
        </div>
      </div>
    `,
    contract_request_notification: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: linear-gradient(135deg, #f59e0b 0%, #f97316 100%); padding: 30px; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 28px;">New Contract Created</h1>
        </div>
        
        <div style="padding: 30px; background: #ffffff;">
          <h2 style="color: #f59e0b; margin-bottom: 20px;">SDP Team,</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            <strong>{{requestorName}}</strong> from <strong>{{businessName}}</strong> has created a new contract. It does not need SDP's approval.
          </p>
          
          <div style="background: #fef3c7; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #f59e0b;">
            <h3 style="color: #92400e; margin-top: 0;">Contract Details:</h3>
            <ul style="color: #92400e; line-height: 1.6; margin-bottom: 0;">
              <li><strong>Worker:</strong> {{workerName}}</li>
              <li><strong>Business:</strong> {{businessName}}</li>
              <li><strong>Contract Type:</strong> {{contractType}}</li>
              <li><strong>Role:</strong> {{roleName}}</li>
              <li><strong>Submitted by:</strong> {{requestorName}}</li>
            </ul>
          </div>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="{{contractsUrl}}" 
               style="background: linear-gradient(135deg, #f59e0b 0%, #f97316 100%); color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; font-weight: bold;">
              View Contracts
            </a>
          </div>
          
          <p style="color: #6b7280; font-size: 14px; margin-top: 20px;">
            Log into the SDP dashboard to see the contract.
          </p>
        </div>
        
        <div style="background: #f9fafb; padding: 20px; text-align: center; color: #6b7280; font-size: 12px;">
          <p>© 2025 SDP Global Pay. Making global contracting and employment easy.</p>
        </div>
      </div>
    `,
    password_reset: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: linear-gradient(135deg, #f59e0b 0%, #fbbf24 100%); padding: 30px; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 28px;">Reset Your Password</h1>
        </div>
        
        <div style="padding: 30px; background: #ffffff;">
          <h2 style="color: #f59e0b; margin-bottom: 20px;">Hello {{firstName}},</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            You requested a password reset for your SDP Global Pay account. Click the button below to create a new password.
          </p>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="{{resetLink}}" 
               style="background: linear-gradient(135deg, #f59e0b 0%, #fbbf24 100%); color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; font-weight: bold;">
              Reset Password
            </a>
          </div>
          
          <p style="color: #6b7280; font-size: 14px;">
            This reset link will expire in {{expiryTime}}. If you didn't request this reset, please ignore this email.
          </p>
        </div>
      </div>
    `,
    user_invite_sdp: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: linear-gradient(135deg, #1e40af 0%, #3b82f6 100%); padding: 30px; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 28px;">SDP Team Invitation</h1>
          <p style="color: #bfdbfe; margin: 10px 0 0 0; font-size: 16px;">Join the SDP Global Pay Internal Team</p>
        </div>
        
        <div style="padding: 30px; background: #ffffff;">
          <h2 style="color: #1e40af; margin-bottom: 20px;">Hello {{inviteeName}},</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            <strong>{{inviterName}}</strong> has invited you to join the SDP Global Pay internal team as a <strong>{{role}}</strong>.
          </p>
          
          <div style="background: #f0f9ff; border-left: 4px solid #3b82f6; padding: 20px; margin: 20px 0;">
            <p style="color: #1e40af; margin: 0; font-weight: bold;">
              Role: {{role}}
            </p>
            <p style="color: #374151; margin: 10px 0 0 0;">
              This invitation expires on {{expiryDate}}
            </p>
          </div>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="{{setupLink}}" 
               style="background: linear-gradient(135deg, #1e40af 0%, #3b82f6 100%); color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; font-weight: bold;">
              Accept Invitation
            </a>
          </div>
        </div>
      </div>
    `,
    registration_confirmation: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: linear-gradient(135deg, #059669 0%, #10b981 100%); padding: 30px; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 28px;">Registration Successful</h1>
        </div>
        
        <div style="padding: 30px; background: #ffffff;">
          <h2 style="color: #059669; margin-bottom: 20px;">Welcome {{firstName}} {{lastName}}!</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Your {{accountType}} account has been successfully created on SDP Global Pay.
          </p>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="{{loginLink}}" 
               style="background: linear-gradient(135deg, #059669 0%, #10b981 100%); color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; font-weight: bold;">
              Login to Your Account
            </a>
          </div>
          
          <p style="color: #6b7280; font-size: 14px;">
            You can now access all features available to your account type.
          </p>
        </div>
      </div>
    `,
    business_invitation: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: linear-gradient(135deg, #7c3aed 0%, #8b5cf6 100%); padding: 30px; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 28px;">Business Partnership Invitation</h1>
        </div>
        
        <div style="padding: 30px; background: #ffffff;">
          <h2 style="color: #7c3aed; margin-bottom: 20px;">Hello {{contactName}},</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            <strong>{{inviterName}}</strong> has invited <strong>{{businessName}}</strong> to partner with SDP Global Pay for global workforce management.
          </p>
          
          <div style="background: #faf5ff; border-left: 4px solid #8b5cf6; padding: 20px; margin: 20px 0;">
            <h3 style="color: #7c3aed; margin-top: 0;">Partnership Benefits:</h3>
            <ul style="color: #374151; line-height: 1.6;">
              <li>Global contractor and employee management</li>
              <li>Automated compliance across 10+ countries</li>
              <li>Streamlined onboarding and payments</li>
              <li>Professional contract generation</li>
            </ul>
          </div>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="{{setupLink}}" 
               style="background: linear-gradient(135deg, #7c3aed 0%, #8b5cf6 100%); color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; font-weight: bold;">
              Get Started
            </a>
          </div>
          
          <p style="color: #6b7280; font-size: 14px;">
            This invitation expires on {{expiryDate}}
          </p>
        </div>
      </div>
    `,
    worker_approval_request: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: linear-gradient(135deg, #f59e0b 0%, #fbbf24 100%); padding: 30px; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 28px;">Worker Approval Required</h1>
        </div>
        
        <div style="padding: 30px; background: #ffffff;">
          <h2 style="color: #f59e0b; margin-bottom: 20px;">{{businessName}} Team,</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            <strong>{{workerName}}</strong> has completed their onboarding as a <strong>{{workerType}}</strong> and requires your approval to begin working.
          </p>
          
          <div style="background: #fffbeb; border-left: 4px solid #fbbf24; padding: 20px; margin: 20px 0;">
            <h3 style="color: #f59e0b; margin-top: 0;">Worker Details:</h3>
            <div style="color: #374151;">{{workerDetails}}</div>
          </div>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="{{approvalLink}}" 
               style="background: linear-gradient(135deg, #f59e0b 0%, #fbbf24 100%); color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; font-weight: bold;">
              Review & Approve
            </a>
          </div>
        </div>
      </div>
    `,
    business_user_invite: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: linear-gradient(135deg, #0891b2 0%, #06b6d4 100%); padding: 30px; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 28px;">Team Invitation</h1>
        </div>
        
        <div style="padding: 30px; background: #ffffff;">
          <h2 style="color: #0891b2; margin-bottom: 20px;">Hello {{inviteeName}},</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            <strong>{{inviterName}}</strong> has invited you to join <strong>{{businessName}}</strong> on SDP Global Pay as a <strong>{{role}}</strong>.
          </p>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="{{setupLink}}" 
               style="background: linear-gradient(135deg, #0891b2 0%, #06b6d4 100%); color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; font-weight: bold;">
              Join {{businessName}}
            </a>
          </div>
        </div>
      </div>
    `,
    report_generation: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); padding: 30px; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 28px;">Report Ready</h1>
        </div>
        
        <div style="padding: 30px; background: #ffffff;">
          <h2 style="color: #0f172a; margin-bottom: 20px;">Hello {{recipientName}},</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Your requested <strong>{{reportName}}</strong> ({{reportType}}) has been generated and is ready for download.
          </p>
          
          <div style="background: #f8fafc; border-left: 4px solid #1e293b; padding: 20px; margin: 20px 0;">
            <p style="color: #374151; margin: 0;">
              <strong>Generated:</strong> {{generationDate}}
            </p>
          </div>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="{{downloadLink}}" 
               style="background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; font-weight: bold;">
              Download Report
            </a>
          </div>
        </div>
      </div>
    `
  };
  
  return templates[key] || `<p>Template content for ${key} not found</p>`;
}

export function getEmailTemplatePreview(key: string): string {
  const content = getEmailTemplateContent(key);
  
  // Replace variables with sample data for preview
  const sampleData: Record<string, string> = {
    workerName: "John Smith",
    businessName: "Acme Corporation",
    firstName: "John",
    lastName: "Smith",
    invoiceNumber: "INV-2025-001",
    amount: "$2,500.00",
    currency: "USD",
    paymentDate: "March 15, 2025",
    contractType: "Employment Contract",
    reason: "Missing timesheet details",
    supportEmail: "support@sdpglobalpay.com",
    dashboardUrl: "https://sdpglobalpay.replit.app/dashboard",
    invoicesUrl: "https://sdpglobalpay.replit.app/invoices",
    verificationLink: "https://sdpglobalpay.replit.app/verify-email/sample-token",
    resetLink: "https://sdpglobalpay.replit.app/reset-password/sample-token",
    signingLink: "https://sdpglobalpay.replit.app/contracts/sign/sample-id",
    expiryTime: "2 hours",
    inviteeName: "Sarah Johnson",
    inviterName: "Michael Chen",
    role: "Senior Administrator",
    setupLink: "https://sdpglobalpay.replit.app/setup/invite-token",
    expiryDate: "March 31, 2025",
    accountType: "Business Account",
    loginLink: "https://sdpglobalpay.replit.app/login",
    contactName: "David Wilson",
    workerType: "Independent Contractor",
    approvalLink: "https://sdpglobalpay.replit.app/workers/approve/sample-id",
    workerDetails: "Full-stack developer with 5+ years experience in React and Node.js",
    reportName: "Monthly Payroll Summary",
    reportType: "Payroll Report",
    generationDate: "March 1, 2025",
    downloadLink: "https://sdpglobalpay.replit.app/reports/download/sample-id",
    recipientName: "Alex Rodriguez"
  };
  
  let preview = content;
  Object.entries(sampleData).forEach(([key, value]) => {
    const regex = new RegExp(`{{${key}}}`, 'g');
    preview = preview.replace(regex, value);
  });
  
  return preview;
}
