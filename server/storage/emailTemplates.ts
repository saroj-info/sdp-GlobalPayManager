/** Email templates, versions and settings. */
import { and, eq } from "drizzle-orm";
import { escapeHtml } from "@shared/escapeHtml";
import {
  emailSettings,
  emailTemplateDefinitions,
  emailTemplates,
  emailTemplateVersions,
  type InsertEmailSettingsType,
  type InsertEmailTemplateDefinitionType,
  type InsertEmailTemplateType,
  type InsertEmailTemplateVersionType,
  type SelectEmailSettingsType,
  type SelectEmailTemplateDefinitionType,
  type SelectEmailTemplateType,
  type SelectEmailTemplateVersionType,
} from "@shared/schema";
import { db } from "../db";

// Email Template Management Implementation
// =======================================

// Template Definitions
export async function getEmailTemplateDefinitions(): Promise<SelectEmailTemplateDefinitionType[]> {
  return await db.select().from(emailTemplateDefinitions);
}

export async function getEmailTemplateDefinitionByKey(key: string): Promise<SelectEmailTemplateDefinitionType | undefined> {
  const [definition] = await db.select().from(emailTemplateDefinitions).where(eq(emailTemplateDefinitions.key, key));
  return definition;
}

export async function createEmailTemplateDefinition(definition: InsertEmailTemplateDefinitionType): Promise<SelectEmailTemplateDefinitionType> {
  const [created] = await db.insert(emailTemplateDefinitions).values(definition).returning();
  return created;
}

export async function updateEmailTemplateDefinition(id: string, updates: Partial<InsertEmailTemplateDefinitionType>): Promise<SelectEmailTemplateDefinitionType> {
  const [updated] = await db
    .update(emailTemplateDefinitions)
    .set({ ...updates, updatedAt: new Date() })
    .where(eq(emailTemplateDefinitions.id, id))
    .returning();
  return updated;
}

// Email Templates
export async function getEmailTemplates(): Promise<SelectEmailTemplateType[]> {
  return await db.select().from(emailTemplates);
}

export async function getEmailTemplatesByDefinition(definitionId: string): Promise<SelectEmailTemplateType[]> {
  return await db.select().from(emailTemplates).where(eq(emailTemplates.definitionId, definitionId));
}

export async function getPublishedEmailTemplate(key: string, locale = 'en', scopeType = 'global', scopeId?: string): Promise<SelectEmailTemplateType | undefined> {
  // Join with definitions to filter by key, then look for published templates
  // Priority: business > country > global scope
  const templates = await db
    .select({
      id: emailTemplates.id,
      definitionId: emailTemplates.definitionId,
      locale: emailTemplates.locale,
      scopeType: emailTemplates.scopeType,
      scopeId: emailTemplates.scopeId,
      subjectTemplate: emailTemplates.subjectTemplate,
      htmlTemplate: emailTemplates.htmlTemplate,
      textTemplate: emailTemplates.textTemplate,
      fromDisplayName: emailTemplates.fromDisplayName,
      fromLocalPart: emailTemplates.fromLocalPart,
      status: emailTemplates.status,
      versionNumber: emailTemplates.versionNumber,
      publishedAt: emailTemplates.publishedAt,
      publishedByUserId: emailTemplates.publishedByUserId,
      createdByUserId: emailTemplates.createdByUserId,
      createdAt: emailTemplates.createdAt,
      updatedAt: emailTemplates.updatedAt,
    })
    .from(emailTemplates)
    .innerJoin(emailTemplateDefinitions, eq(emailTemplates.definitionId, emailTemplateDefinitions.id))
    .where(
      and(
        eq(emailTemplateDefinitions.key, key),
        eq(emailTemplates.locale, locale),
        eq(emailTemplates.status, 'published')
      )
    );

  // Find the highest priority template (business > country > global)
  let bestTemplate = templates.find(t => t.scopeType === 'business' && t.scopeId === scopeId);
  if (!bestTemplate) {
    bestTemplate = templates.find(t => t.scopeType === 'country' && t.scopeId === scopeId);
  }
  if (!bestTemplate) {
    bestTemplate = templates.find(t => t.scopeType === 'global');
  }

  // Fallback to 'en' locale if no template found for requested locale
  if (!bestTemplate && locale !== 'en') {
    return getPublishedEmailTemplate(key, 'en', scopeType, scopeId);
  }

  return bestTemplate;
}

export async function createEmailTemplate(template: InsertEmailTemplateType & { createdByUserId: string }): Promise<SelectEmailTemplateType> {
  const [created] = await db.insert(emailTemplates).values(template).returning();
  return created;
}

export async function updateEmailTemplate(id: string, updates: Partial<InsertEmailTemplateType>): Promise<SelectEmailTemplateType> {
  const [updated] = await db
    .update(emailTemplates)
    .set({ ...updates, updatedAt: new Date() })
    .where(eq(emailTemplates.id, id))
    .returning();
  return updated;
}

export async function publishEmailTemplate(id: string, publishedByUserId: string): Promise<SelectEmailTemplateType> {
  const [published] = await db
    .update(emailTemplates)
    .set({
      status: 'published',
      publishedAt: new Date(),
      publishedByUserId,
      updatedAt: new Date(),
    })
    .where(eq(emailTemplates.id, id))
    .returning();
  return published;
}

// Email Template Versions
export async function getEmailTemplateVersions(templateId: string): Promise<SelectEmailTemplateVersionType[]> {
  return await db
    .select()
    .from(emailTemplateVersions)
    .where(eq(emailTemplateVersions.templateId, templateId))
    .orderBy(emailTemplateVersions.createdAt);
}

export async function createEmailTemplateVersion(version: InsertEmailTemplateVersionType & { createdByUserId: string }): Promise<SelectEmailTemplateVersionType> {
  const [created] = await db.insert(emailTemplateVersions).values(version).returning();
  return created;
}

// Email Settings
export async function getEmailSettings(): Promise<SelectEmailSettingsType | undefined> {
  const [settings] = await db.select().from(emailSettings).where(eq(emailSettings.id, 'singleton'));
  return settings;
}

export async function updateEmailSettings(updates: Partial<InsertEmailSettingsType>): Promise<SelectEmailSettingsType> {
  // Upsert pattern for singleton settings
  const [updated] = await db
    .insert(emailSettings)
    .values({ ...updates, id: 'singleton' })
    .onConflictDoUpdate({
      target: emailSettings.id,
      set: { ...updates, updatedAt: new Date() },
    })
    .returning();
  return updated;
}

// Template Rendering Support
export async function renderEmailTemplate(
  key: string,
  variables: Record<string, any>,
  options?: { locale?: string; scopeType?: string; scopeId?: string }
): Promise<{ subject: string; html: string; text?: string; fromDisplayName?: string; fromLocalPart?: string } | undefined> {
  const template = await getPublishedEmailTemplate(
    key,
    options?.locale,
    options?.scopeType,
    options?.scopeId
  );

  if (!template) {
    return undefined;
  }

  const settings = await getEmailSettings();

  // Simple template variable replacement (using {{variable}} syntax)
  const renderTemplate = (templateString: string, encode: (v: unknown) => string = String) => {
    return templateString.replace(/\{\{(\w+)\}\}/g, (match, varName) => {
      return variables[varName] ? encode(variables[varName]) : match; // Leave unmatched variables as-is
    });
  };

  return {
    subject: renderTemplate(template.subjectTemplate),
    html: renderTemplate(template.htmlTemplate, escapeHtml),
    text: template.textTemplate ? renderTemplate(template.textTemplate) : undefined,
    fromDisplayName: template.fromDisplayName || settings?.defaultFromDisplayName || 'SDP Global Pay',
    fromLocalPart: template.fromLocalPart || settings?.defaultFromLocalPart || 'onboard',
  };
}
