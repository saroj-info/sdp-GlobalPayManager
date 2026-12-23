/** Email templates, their versions and the sender settings (SDP). */
import type { Request, Response } from "express";
import { emailService } from "../../emailService";
import { pick } from "../../lib/fields";
import { storage } from "../../storage";

// Email Template Management Routes (SDP Super Admin Only)
// =====================================================

// Get all email template definitions with metadata
export async function listDefinitions(req: Request, res: Response) {
  try {
    const definitions = await storage.getEmailTemplateDefinitions();
    res.json(definitions);
  } catch (error: any) {
    console.error('Error fetching email template definitions:', error);
    res.status(500).json({ error: 'Failed to fetch email template definitions' });
  }
}

// Get specific email template definition by key
export async function getDefinition(req: Request, res: Response) {
  try {
    const definition = await storage.getEmailTemplateDefinitionByKey(req.params.key);
    if (!definition) {
      return res.status(404).json({ error: 'Email template definition not found' });
    }
    res.json(definition);
  } catch (error: any) {
    console.error('Error fetching email template definition:', error);
    res.status(500).json({ error: 'Failed to fetch email template definition' });
  }
}

// Get all email templates
export async function listTemplates(req: Request, res: Response) {
  try {
    const templates = await storage.getEmailTemplates();
    res.json(templates);
  } catch (error: any) {
    console.error('Error fetching email templates:', error);
    res.status(500).json({ error: 'Failed to fetch email templates' });
  }
}

// Get templates for specific definition
export async function listTemplatesByDefinition(req: Request, res: Response) {
  try {
    const templates = await storage.getEmailTemplatesByDefinition(req.params.definitionId);
    res.json(templates);
  } catch (error: any) {
    console.error('Error fetching email templates by definition:', error);
    res.status(500).json({ error: 'Failed to fetch email templates' });
  }
}

// Get published template for preview/testing
export async function getPublishedTemplate(req: Request, res: Response) {
  try {
    const { locale = 'en', scopeType = 'global', scopeId } = req.query;
    const template = await storage.getPublishedEmailTemplate(
      req.params.key,
      locale as string,
      scopeType as string,
      scopeId as string
    );
    
    if (!template) {
      return res.status(404).json({ error: 'Published email template not found' });
    }
    
    res.json(template);
  } catch (error: any) {
    console.error('Error fetching published email template:', error);
    res.status(500).json({ error: 'Failed to fetch published email template' });
  }
}

// Create new email template
export async function createTemplate(req: Request, res: Response) {
  try {
    const user = req.user;
    if (!user?.id) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const templateData = {
      ...req.body,
      createdByUserId: user.id,
    };

    const template = await storage.createEmailTemplate(templateData);
    res.status(201).json(template);
  } catch (error: any) {
    console.error('Error creating email template:', error);
    res.status(500).json({ error: 'Failed to create email template' });
  }
}

// Update email template
export async function updateTemplate(req: Request, res: Response) {
  try {
    const template = await storage.updateEmailTemplate(req.params.id, req.body);
    res.json(template);
  } catch (error: any) {
    console.error('Error updating email template:', error);
    res.status(500).json({ error: 'Failed to update email template' });
  }
}

// Publish email template
export async function publishTemplate(req: Request, res: Response) {
  try {
    const user = req.user;
    if (!user?.id) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const template = await storage.publishEmailTemplate(req.params.id, user.id);
    res.json(template);
  } catch (error: any) {
    console.error('Error publishing email template:', error);
    res.status(500).json({ error: 'Failed to publish email template' });
  }
}

// Get template versions
export async function listVersions(req: Request, res: Response) {
  try {
    const versions = await storage.getEmailTemplateVersions(req.params.id);
    res.json(versions);
  } catch (error: any) {
    console.error('Error fetching email template versions:', error);
    res.status(500).json({ error: 'Failed to fetch email template versions' });
  }
}

// Create template version (for history tracking)
export async function createVersion(req: Request, res: Response) {
  try {
    const user = req.user;
    if (!user?.id) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const versionData = {
      ...req.body,
      templateId: req.params.id,
      createdByUserId: user.id,
    };

    const version = await storage.createEmailTemplateVersion(versionData);
    res.status(201).json(version);
  } catch (error: any) {
    console.error('Error creating email template version:', error);
    res.status(500).json({ error: 'Failed to create email template version' });
  }
}

// Get email settings
export async function getSettings(req: Request, res: Response) {
  try {
    const settings = await storage.getEmailSettings();
    res.json(settings || {});
  } catch (error: any) {
    console.error('Error fetching email settings:', error);
    res.status(500).json({ error: 'Failed to fetch email settings' });
  }
}

// Update email settings
export async function updateSettings(req: Request, res: Response) {
  try {
    const settings = await storage.updateEmailSettings(pick(req.body, ['defaultFromDisplayName', 'defaultFromLocalPart', 'replyToLocalPart', 'bounceHandling']));
    res.json(settings);
  } catch (error: any) {
    console.error('Error updating email settings:', error);
    res.status(500).json({ error: 'Failed to update email settings' });
  }
}

// Render template with variables (for preview)
export async function renderTemplate(req: Request, res: Response) {
  try {
    const { variables = {}, locale = 'en', scopeType = 'global', scopeId } = req.body;
    
    const rendered = await storage.renderEmailTemplate(req.params.key, variables, {
      locale,
      scopeType,
      scopeId,
    });
    
    if (!rendered) {
      return res.status(404).json({ error: 'Template not found or could not be rendered' });
    }
    
    res.json(rendered);
  } catch (error: any) {
    console.error('Error rendering email template:', error);
    res.status(500).json({ error: 'Failed to render email template' });
  }
}

// Send test email using template
export async function sendTestEmail(req: Request, res: Response) {
  try {
    const { to, variables = {}, locale = 'en', scopeType = 'global', scopeId } = req.body;
    
    if (!to) {
      return res.status(400).json({ error: 'Recipient email address is required' });
    }
    
    const rendered = await storage.renderEmailTemplate(req.params.key, variables, {
      locale,
      scopeType,
      scopeId,
    });
    
    if (!rendered) {
      return res.status(404).json({ error: 'Template not found or could not be rendered' });
    }
    
    const success = await emailService.sendEmail({
      to,
      subject: `[TEST] ${rendered.subject}`,
      html: rendered.html,
      text: rendered.text,
    });
    
    if (success) {
      res.json({ message: 'Test email sent successfully' });
    } else {
      res.status(500).json({ error: 'Failed to send test email' });
    }
  } catch (error: any) {
    console.error('Error sending test email:', error);
    res.status(500).json({ error: 'Failed to send test email' });
  }
}
