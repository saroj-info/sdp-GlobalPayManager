/** Public contact form. */
import type { Response } from "express";
import { escapeHtml } from "@shared/escapeHtml";
import { emailService, getEmailBaseUrl } from "../../emailService";
import { contactFormSchema } from "./schema";

// Contact form endpoint (public - no auth required)
export async function submitContactForm(req: any, res: Response) {
  try {
    const parsed = contactFormSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: 'Please fill in every field with a valid value' });
    }
    const form = parsed.data;
    const { firstName, lastName, email, company, country, hiringCountry, subject, message } = form;
    // Everything below goes into HTML emails.
    const h = Object.fromEntries(
      Object.entries(form).map(([k, v]) => [k, escapeHtml(v)]),
    ) as Record<keyof typeof form, string>;

    // Send notification email to SDP team
    const contactSubject = `New Contact Form Submission: ${subject}`;
    const contactHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #1e40af;">New Contact Form Submission</h2>
          
          <div style="background: #f8fafc; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="color: #334155; margin-top: 0;">Contact Information</h3>
            <p><strong>Name:</strong> ${h.firstName} ${h.lastName}</p>
            <p><strong>Email:</strong> ${h.email}</p>
            <p><strong>Phone:</strong> ${h.phone}</p>
            <p><strong>Company:</strong> ${h.company}</p>
            <p><strong>Country:</strong> ${h.country}</p>
            <p><strong>Looking to hire in:</strong> ${h.hiringCountry}</p>
          </div>
          
          <div style="background: #f1f5f9; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="color: #334155; margin-top: 0;">Inquiry Details</h3>
            <p><strong>Subject:</strong> ${h.subject}</p>
            <p><strong>Message:</strong></p>
            <div style="background: white; padding: 15px; border-radius: 4px; border-left: 4px solid #3b82f6;">
              ${h.message.replace(/\n/g, '<br>')}
            </div>
          </div>
          
          <div style="text-align: center; margin: 30px 0;">
            <p style="color: #64748b; font-size: 14px;">
              Submitted on ${new Date().toLocaleString()}
            </p>
          </div>
        </div>
      `;

    // Send email to SDP team
    const emailSent = await emailService.sendEmail({
      to: 'team@sdpglobalpay.com',
      subject: contactSubject,
      html: contactHtml,
      text: `New contact form submission from ${firstName} ${lastName} (${email})\n\nCompany: ${company}\nCountry: ${country}\nLooking to hire in: ${hiringCountry}\n\nSubject: ${subject}\nMessage: ${message}`
    });

    // Send confirmation email to user
    const confirmationSubject = 'Thank you for contacting SDP Global Pay';
    const confirmationHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="text-align: center; padding: 20px 0;">
            <h1 style="color: #1e40af;">SDP Global Pay</h1>
          </div>
          
          <h2 style="color: #334155;">Thank you for contacting us!</h2>
          
          <p>Hi ${h.firstName},</p>
          
          <p>Thank you for reaching out to SDP Global Pay. We've received your inquiry about international hiring and our team will get back to you within 24 hours.</p>
          
          <div style="background: #f8fafc; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="color: #334155; margin-top: 0;">Your inquiry details:</h3>
            <p><strong>Subject:</strong> ${h.subject}</p>
            <p><strong>Company:</strong> ${h.company}</p>
            <p><strong>Looking to hire in:</strong> ${h.hiringCountry}</p>
          </div>
          
          <p>In the meantime, feel free to explore our resources:</p>
          <ul>
            <li><a href="${getEmailBaseUrl()}/solutions" style="color: #3b82f6;">Our Solutions</a></li>
            <li><a href="${getEmailBaseUrl()}/resources" style="color: #3b82f6;">Cost Calculator & Resources</a></li>
            <li><a href="${getEmailBaseUrl()}/country-guides" style="color: #3b82f6;">Country Guides</a></li>
          </ul>
          
          <p>Best regards,<br>The SDP Global Pay Team</p>
          
          <div style="border-top: 1px solid #e2e8f0; margin: 30px 0; padding-top: 20px; text-align: center; color: #64748b; font-size: 14px;">
            <p>SDP Global Pay - Making Global Contracting and Employment Easy</p>
          </div>
        </div>
      `;

    await emailService.sendEmail({
      to: email,
      subject: confirmationSubject,
      html: confirmationHtml,
      text: `Thank you for contacting SDP Global Pay, ${firstName}. We've received your inquiry and will get back to you within 24 hours.`
    });

    res.json({ 
      message: 'Contact form submitted successfully',
      success: true 
    });

  } catch (error: any) {
    console.error('Error processing contact form:', error);
    res.status(500).json({ 
      message: 'Failed to process contact form submission',
      success: false 
    });
  }
}
