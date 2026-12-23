/** Templates: a contractor invites a business, and the business approves a worker. */
import { escapeHtml } from "@shared/escapeHtml";
import { getEmailBaseUrl } from "../baseUrl";
import { type EmailTemplate } from "../types";

// Business invitation template - when contractors invite businesses to register
export function getBusinessInvitationTemplate(contractorName: string, businessName: string, contractorMessage: string | null, invitationToken: string): EmailTemplate {
  return {
    subject: `${contractorName} has invited ${businessName} to join SDP Global Pay`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <div style="background-color: #1e40af; padding: 30px; text-align: center;">
          <h1 style="color: #ffffff !important; margin: 0; font-size: 28px; font-weight: bold;">You're Invited to SDP Global Pay</h1>
          <p style="color: #bfdbfe !important; margin: 10px 0 0 0; font-size: 16px; font-weight: 500;">Global Employment Made Simple</p>
        </div>
        
        <div style="padding: 30px; background-color: #ffffff;">
          <h2 style="color: #1e40af; margin-bottom: 20px; font-weight: bold;">Hello ${escapeHtml(businessName)},</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            <strong>${escapeHtml(contractorName)}</strong> has indicated they would like to work with you and has invited you to register with <strong>SDP Global Pay</strong> to manage your global workforce easily.
          </p>
          
          ${contractorMessage ? `
          <div style="background-color: #f0f9ff; border-left: 4px solid #3b82f6; padding: 20px; margin: 20px 0;">
            <h3 style="color: #1e40af; margin-top: 0; font-weight: bold;">Message from ${escapeHtml(contractorName)}:</h3>
            <p style="color: #374151; margin: 0; font-style: italic;">
              "${escapeHtml(contractorMessage)}"
            </p>
          </div>
          ` : ''}
          
          <div style="background-color: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="color: #1e40af; margin-top: 0; font-weight: bold;">Why Choose SDP Global Pay?</h3>
            <ul style="color: #374151; line-height: 1.6; margin: 0; padding-left: 20px;">
              <li>Compliant employment across 10+ countries</li>
              <li>Automated contract generation and e-signatures</li>
              <li>Streamlined payroll and invoice management</li>
              <li>Transparent pricing with no setup fees</li>
              <li>24/7 support from our global team</li>
            </ul>
          </div>
          
          <table width="100%" cellpadding="0" cellspacing="0" style="margin: 30px 0;">
            <tr>
              <td align="center">
                <a href="${getEmailBaseUrl()}/invite/business/${invitationToken}" 
                   style="display: inline-block; background-color: #059669; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">
                  Accept Invitation & Register
                </a>
              </td>
            </tr>
          </table>
          
          <p style="color: #6b7280; font-size: 14px; margin-top: 30px;">
            By registering through this invitation, you'll automatically be connected with ${escapeHtml(contractorName)} to begin your working relationship through SDP Global Pay.
          </p>
        </div>
        
        <div style="background-color: #f9fafb; padding: 20px; text-align: center; color: #6b7280; font-size: 12px;">
          <p style="margin: 0;">© 2025 SDP Global Pay. Making global contracting and employment easy.</p>
        </div>
      </div>
    `,
    text: `You're Invited to SDP Global Pay\n\n${contractorName} has indicated they would like to work with you and has invited ${businessName} to register with SDP Global Pay.\n\n${contractorMessage ? `Message from ${contractorName}: "${contractorMessage}"\n\n` : ''}Accept your invitation: ${getEmailBaseUrl()}/invite/business/${invitationToken}\n\nWhy SDP Global Pay?\n- Compliant employment across 10+ countries\n- Automated contracts and e-signatures\n- Streamlined payroll and invoicing\n- Transparent pricing, no setup fees\n- 24/7 global support\n\nBest regards,\nSDP Global Pay Team`
  };
}

// Worker approval request template - when businesses register and workers need to approve the association
export function getWorkerApprovalRequestTemplate(workerName: string, businessName: string, businessContactEmail: string, approvalToken: string): EmailTemplate {
  return {
    subject: `${businessName} has registered - Approve to start working together`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <div style="background-color: #059669; padding: 30px; text-align: center;">
          <h1 style="color: #ffffff !important; margin: 0; font-size: 28px; font-weight: bold;">Great News!</h1>
          <p style="color: #d1fae5 !important; margin: 10px 0 0 0; font-size: 16px; font-weight: 500;">Your Client Has Registered</p>
        </div>
        
        <div style="padding: 30px; background-color: #ffffff;">
          <h2 style="color: #059669; margin-bottom: 20px; font-weight: bold;">Hello ${escapeHtml(workerName)},</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Excellent news! <strong>${escapeHtml(businessName)}</strong> has successfully registered with SDP Global Pay using your invitation.
          </p>
          
          <div style="background-color: #f0fdf4; border-left: 4px solid #10b981; padding: 20px; margin: 20px 0;">
            <h3 style="color: #059669; margin-top: 0; font-weight: bold;">Next Step Required</h3>
            <p style="color: #374151; margin: 0;">
              To begin working with ${escapeHtml(businessName)}, please approve sharing your profile details with them. This will allow them to:
            </p>
            <ul style="color: #374151; line-height: 1.6; margin: 10px 0 0 20px;">
              <li>View your contact information and work history</li>
              <li>Create contracts and manage your employment</li>
              <li>Process payroll and payments</li>
            </ul>
          </div>
          
          <div style="background-color: #f9fafb; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <p style="color: #374151; margin: 0;"><strong>Business Contact:</strong> ${escapeHtml(businessContactEmail)}</p>
          </div>
          
          <table width="100%" cellpadding="0" cellspacing="0" style="margin: 30px 0;">
            <tr>
              <td align="center">
                <a href="${getEmailBaseUrl()}/api/worker-approval/${approvalToken}?action=approve" 
                   style="display: inline-block; background-color: #059669; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">
                  Approve & Connect
                </a>
              </td>
            </tr>
          </table>
          
          <p style="color: #6b7280; font-size: 14px; text-align: center; margin-top: 20px;">
            <a href="${getEmailBaseUrl()}/api/worker-approval/${approvalToken}?action=reject" 
               style="color: #dc2626; text-decoration: none; font-weight: bold;">
              Decline this invitation
            </a>
          </p>
          
          <p style="color: #6b7280; font-size: 14px; margin-top: 30px;">
            Your approval connects you with ${escapeHtml(businessName)} for seamless contract management and payments through SDP Global Pay.
          </p>
        </div>
        
        <div style="background-color: #f9fafb; padding: 20px; text-align: center; color: #6b7280; font-size: 12px;">
          <p style="margin: 0;">© 2025 SDP Global Pay. Making global contracting and employment easy.</p>
        </div>
      </div>
    `,
    text: `Great News! ${businessName} has registered with SDP Global Pay\n\nHello ${workerName},\n\n${businessName} has successfully registered using your invitation and would like to begin working with you.\n\nBusiness Contact: ${businessContactEmail}\n\nTo start working together, please approve sharing your details:\n\n✅ Approve: ${getEmailBaseUrl()}/api/worker-approval/${approvalToken}?action=approve\n\n❌ Decline: ${getEmailBaseUrl()}/api/worker-approval/${approvalToken}?action=reject\n\nBest regards,\nSDP Global Pay Team`
  };
}
