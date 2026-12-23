/** Templates: contracts. */
import { escapeHtml } from "@shared/escapeHtml";
import { getEmailBaseUrl } from "../baseUrl";
import { type EmailTemplate } from "../types";

export function getContractReadyTemplate(workerName: string, businessName: string, contractType: string): EmailTemplate {
  return {
    subject: 'Your Contract is Ready for Review',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <div style="background-color: #1e40af; padding: 30px; text-align: center;">
          <h1 style="color: #ffffff !important; margin: 0; font-size: 28px; font-weight: bold;">Contract Ready</h1>
        </div>
        
        <div style="padding: 30px; background-color: #ffffff;">
          <h2 style="color: #1e40af; margin-bottom: 20px; font-weight: bold;">Hello ${escapeHtml(workerName)},</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            Your ${escapeHtml(contractType)} contract with <strong>${escapeHtml(businessName)}</strong> has been prepared and is ready for your review and signature.
          </p>
          
          <div style="background-color: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="color: #1e40af; margin-top: 0; font-weight: bold;">Next Steps:</h3>
            <ol style="color: #374151; line-height: 1.6;">
              <li>Review the contract terms carefully</li>
              <li>Contact us if you have any questions</li>
              <li>Sign the contract electronically</li>
              <li>Begin working once the contract is executed</li>
            </ol>
          </div>
          
          <table width="100%" cellpadding="0" cellspacing="0" style="margin: 30px 0;">
            <tr>
              <td align="center">
                <a href="${getEmailBaseUrl()}/contracts" 
                   style="display: inline-block; background-color: #1e40af; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">
                  Review Contract
                </a>
              </td>
            </tr>
          </table>
        </div>
      </div>
    `,
    text: `Contract Ready - ${workerName}\n\nYour ${contractType} contract with ${businessName} is ready for review.\n\nReview: ${getEmailBaseUrl()}/contracts`
  };
}

export function getContractRequestTemplate(businessName: string, workerName: string, contractType: string, roleName: string, requestorName: string): EmailTemplate {
  return {
    subject: 'New Contract Created',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <div style="background-color: #f59e0b; padding: 30px; text-align: center;">
          <h1 style="color: #ffffff !important; margin: 0; font-size: 28px; font-weight: bold;">New Contract Created</h1>
        </div>
        
        <div style="padding: 30px; background-color: #ffffff;">
          <h2 style="color: #f59e0b; margin-bottom: 20px; font-weight: bold;">SDP Team,</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            <strong>${escapeHtml(requestorName)}</strong> from <strong>${escapeHtml(businessName)}</strong> has created a new contract. It does not need SDP's approval.
          </p>
          
          <div style="background-color: #fef3c7; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #f59e0b;">
            <h3 style="color: #92400e; margin-top: 0; font-weight: bold;">Contract Details:</h3>
            <ul style="color: #92400e; line-height: 1.6; margin-bottom: 0;">
              <li><strong>Worker:</strong> ${escapeHtml(workerName)}</li>
              <li><strong>Business:</strong> ${escapeHtml(businessName)}</li>
              <li><strong>Role:</strong> ${escapeHtml(roleName)}</li>
              <li><strong>Employment Type:</strong> ${escapeHtml(contractType)}</li>
              <li><strong>Created by:</strong> ${escapeHtml(requestorName)}</li>
            </ul>
          </div>
          
          <table width="100%" cellpadding="0" cellspacing="0" style="margin: 30px 0;">
            <tr>
              <td align="center">
                <a href="${getEmailBaseUrl()}/contracts" 
                   style="display: inline-block; background-color: #f59e0b; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">
                  View Contracts
                </a>
              </td>
            </tr>
          </table>
        </div>
      </div>
    `,
    text: `New Contract Created - SDP Team\n\n${businessName} has created a new contract. It does not need SDP's approval.\n\nWorker: ${workerName}\nRole: ${roleName}\nType: ${contractType}\nCreated by: ${requestorName}\n\nView: ${getEmailBaseUrl()}/contracts`
  };
}
