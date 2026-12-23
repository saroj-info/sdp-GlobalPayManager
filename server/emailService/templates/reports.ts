/** Template: report email. */
import { escapeHtml } from "@shared/escapeHtml";
import { getEmailBaseUrl } from "../baseUrl";
import { type EmailTemplate } from "../types";

export function getReportEmailTemplate(message?: string, reportType?: string, format?: string): EmailTemplate {
  const reportTypeDisplay = reportType?.replace('-', ' ').replace(/\b\w/g, l => l.toUpperCase()) || 'Report';
  const formatDisplay = format?.toUpperCase() || 'File';
  
  return {
    subject: `SDP Global Pay ${reportTypeDisplay}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <div style="background-color: #1e40af; padding: 30px; text-align: center;">
          <h1 style="color: #ffffff !important; margin: 0; font-size: 28px; font-weight: bold;">SDP Global Pay Report</h1>
          <p style="color: #bfdbfe !important; margin: 10px 0 0 0; font-size: 16px; font-weight: 500;">${escapeHtml(reportTypeDisplay)}</p>
        </div>
        
        <div style="padding: 30px; background-color: #ffffff;">
          <h2 style="color: #1e40af; margin-bottom: 20px; font-weight: bold;">Report Ready</h2>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            ${escapeHtml(message || `Your ${reportTypeDisplay} has been generated and is attached to this email.`)}
          </p>
          
          <div style="background-color: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="color: #1e40af; margin-top: 0; font-weight: bold;">Report Details:</h3>
            <ul style="color: #374151; line-height: 1.6;">
              <li><strong>Type:</strong> ${escapeHtml(reportTypeDisplay)}</li>
              <li><strong>Format:</strong> ${escapeHtml(formatDisplay)} file</li>
              <li><strong>Generated:</strong> ${new Date().toLocaleString()}</li>
            </ul>
          </div>
          
          <p style="color: #374151; line-height: 1.6; margin-bottom: 20px;">
            The report file is attached to this email. Please download and review the data as needed.
          </p>
          
          <table width="100%" cellpadding="0" cellspacing="0" style="margin: 30px 0;">
            <tr>
              <td align="center">
                <a href="${getEmailBaseUrl()}/reports" 
                   style="display: inline-block; background-color: #1e40af; color: #ffffff !important; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">
                  Generate More Reports
                </a>
              </td>
            </tr>
          </table>
          
          <p style="color: #6b7280; font-size: 14px; margin-top: 30px;">
            If you have any questions about this report, please contact our support team.
          </p>
        </div>
        
        <div style="background-color: #f9fafb; padding: 20px; text-align: center; color: #6b7280; font-size: 12px;">
          <p style="margin: 0;">© 2025 SDP Global Pay. Making global contracting and employment easy.</p>
        </div>
      </div>
    `,
    text: `SDP Global Pay ${reportTypeDisplay}\n\n${message || `Your ${reportTypeDisplay} has been generated and is attached to this email.`}\n\nReport Details:\n- Type: ${reportTypeDisplay}\n- Format: ${formatDisplay} file\n- Generated: ${new Date().toLocaleString()}\n\nGenerate more reports: ${getEmailBaseUrl()}/reports\n\nBest regards,\nSDP Global Pay Team`
  };
}
