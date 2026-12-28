/** Email templates, their versions and the sender settings (SDP). */
import { emailService } from "../../emailService";
import { pick } from "../../lib/fields";
import { fail, ok, type Result } from "../../lib/result";
import { storage } from "../../storage";

// Email Template Management Routes (SDP Super Admin Only)
// =====================================================

// Get all email template definitions with metadata
export async function listDefinitions(): Promise<Result> {
  const definitions = await storage.getEmailTemplateDefinitions();
  return ok(definitions);
}

// Get specific email template definition by key
export async function getDefinition({ params }: { params: Record<string, string> }): Promise<Result> {
  const definition = await storage.getEmailTemplateDefinitionByKey(params.key);
  if (!definition) {
    return fail(404, { message: 'Email template definition not found' });
  }
  return ok(definition);
}

// Get all email templates
export async function listTemplates(): Promise<Result> {
  const templates = await storage.getEmailTemplates();
  return ok(templates);
}

// Get templates for specific definition
export async function listTemplatesByDefinition({ params }: { params: Record<string, string> }): Promise<Result> {
  const templates = await storage.getEmailTemplatesByDefinition(params.definitionId);
  return ok(templates);
}

// Get published template for preview/testing
export async function getPublishedTemplate({ query, params }: { query: any; params: Record<string, string> }): Promise<Result> {
  const { locale = 'en', scopeType = 'global', scopeId } = query;
  const template = await storage.getPublishedEmailTemplate(
    params.key,
    locale as string,
    scopeType as string,
    scopeId as string
  );
  
  if (!template) {
    return fail(404, { message: 'Published email template not found' });
  }
  
  return ok(template);
}

// Create new email template
export async function createTemplate({ actor, body }: { actor: any; body: any }): Promise<Result> {
  const user = actor;
  if (!user?.id) {
    return fail(401, { message: 'User not authenticated' });
  }

  const templateData = {
    ...body,
    createdByUserId: user.id,
  };

  const template = await storage.createEmailTemplate(templateData);
  return ok(template, 201);
}

// Update email template
export async function updateTemplate({ params, body }: { params: Record<string, string>; body: any }): Promise<Result> {
  const template = await storage.updateEmailTemplate(params.id, body);
  return ok(template);
}

// Publish email template
export async function publishTemplate({ actor, params }: { actor: any; params: Record<string, string> }): Promise<Result> {
  const user = actor;
  if (!user?.id) {
    return fail(401, { message: 'User not authenticated' });
  }

  const template = await storage.publishEmailTemplate(params.id, user.id);
  return ok(template);
}

// Get template versions
export async function listVersions({ params }: { params: Record<string, string> }): Promise<Result> {
  const versions = await storage.getEmailTemplateVersions(params.id);
  return ok(versions);
}

// Create template version (for history tracking)
export async function createVersion({ actor, body, params }: { actor: any; body: any; params: Record<string, string> }): Promise<Result> {
  const user = actor;
  if (!user?.id) {
    return fail(401, { message: 'User not authenticated' });
  }

  const versionData = {
    ...body,
    templateId: params.id,
    createdByUserId: user.id,
  };

  const version = await storage.createEmailTemplateVersion(versionData);
  return ok(version, 201);
}

// Get email settings
export async function getSettings(): Promise<Result> {
  const settings = await storage.getEmailSettings();
  return ok(settings || {});
}

// Update email settings
export async function updateSettings({ body }: { body: any }): Promise<Result> {
  const settings = await storage.updateEmailSettings(pick(body, ['defaultFromDisplayName', 'defaultFromLocalPart', 'replyToLocalPart', 'bounceHandling']));
  return ok(settings);
}

// Render template with variables (for preview)
export async function renderTemplate({ body, params }: { body: any; params: Record<string, string> }): Promise<Result> {
  const { variables = {}, locale = 'en', scopeType = 'global', scopeId } = body;
  
  const rendered = await storage.renderEmailTemplate(params.key, variables, {
    locale,
    scopeType,
    scopeId,
  });
  
  if (!rendered) {
    return fail(404, { message: 'Template not found or could not be rendered' });
  }
  
  return ok(rendered);
}

// Send test email using template
export async function sendTestEmail({ body, params }: { body: any; params: Record<string, string> }): Promise<Result> {
  const { to, variables = {}, locale = 'en', scopeType = 'global', scopeId } = body;
  
  if (!to) {
    return fail(400, { message: 'Recipient email address is required' });
  }
  
  const rendered = await storage.renderEmailTemplate(params.key, variables, {
    locale,
    scopeType,
    scopeId,
  });
  
  if (!rendered) {
    return fail(404, { message: 'Template not found or could not be rendered' });
  }
  
  const success = await emailService.sendEmail({
    to,
    subject: `[TEST] ${rendered.subject}`,
    html: rendered.html,
    text: rendered.text,
  });
  
  if (success) {
    return ok({ message: 'Test email sent successfully' });
  } else {
    return fail(500, { message: 'Failed to send test email' });
  }
}
