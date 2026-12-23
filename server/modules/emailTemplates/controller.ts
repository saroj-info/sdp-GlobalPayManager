/** Email templates, their versions and the sender settings (SDP). */
import type { Request, Response } from "express";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export async function listDefinitions(_req: Request, res: Response) {
  try {
    return sendResult(res, await service.listDefinitions());
  } catch (error: any) {
    console.error('Error fetching email template definitions:', error);
    res.status(500).json({ error: 'Failed to fetch email template definitions' });
  }
}

export async function getDefinition(req: Request, res: Response) {
  try {
    return sendResult(res, await service.getDefinition({ params: req.params }));
  } catch (error: any) {
    console.error('Error fetching email template definition:', error);
    res.status(500).json({ error: 'Failed to fetch email template definition' });
  }
}

export async function listTemplates(_req: Request, res: Response) {
  try {
    return sendResult(res, await service.listTemplates());
  } catch (error: any) {
    console.error('Error fetching email templates:', error);
    res.status(500).json({ error: 'Failed to fetch email templates' });
  }
}

export async function listTemplatesByDefinition(req: Request, res: Response) {
  try {
    return sendResult(res, await service.listTemplatesByDefinition({ params: req.params }));
  } catch (error: any) {
    console.error('Error fetching email templates by definition:', error);
    res.status(500).json({ error: 'Failed to fetch email templates' });
  }
}

export async function getPublishedTemplate(req: Request, res: Response) {
  try {
    return sendResult(res, await service.getPublishedTemplate({ query: req.query, params: req.params }));
  } catch (error: any) {
    console.error('Error fetching published email template:', error);
    res.status(500).json({ error: 'Failed to fetch published email template' });
  }
}

export async function createTemplate(req: Request, res: Response) {
  try {
    return sendResult(res, await service.createTemplate({ actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error('Error creating email template:', error);
    res.status(500).json({ error: 'Failed to create email template' });
  }
}

export async function updateTemplate(req: Request, res: Response) {
  try {
    return sendResult(res, await service.updateTemplate({ params: req.params, body: req.body }));
  } catch (error: any) {
    console.error('Error updating email template:', error);
    res.status(500).json({ error: 'Failed to update email template' });
  }
}

export async function publishTemplate(req: Request, res: Response) {
  try {
    return sendResult(res, await service.publishTemplate({ actor: req.user, params: req.params }));
  } catch (error: any) {
    console.error('Error publishing email template:', error);
    res.status(500).json({ error: 'Failed to publish email template' });
  }
}

export async function listVersions(req: Request, res: Response) {
  try {
    return sendResult(res, await service.listVersions({ params: req.params }));
  } catch (error: any) {
    console.error('Error fetching email template versions:', error);
    res.status(500).json({ error: 'Failed to fetch email template versions' });
  }
}

export async function createVersion(req: Request, res: Response) {
  try {
    return sendResult(res, await service.createVersion({ actor: req.user, body: req.body, params: req.params }));
  } catch (error: any) {
    console.error('Error creating email template version:', error);
    res.status(500).json({ error: 'Failed to create email template version' });
  }
}

export async function getSettings(_req: Request, res: Response) {
  try {
    return sendResult(res, await service.getSettings());
  } catch (error: any) {
    console.error('Error fetching email settings:', error);
    res.status(500).json({ error: 'Failed to fetch email settings' });
  }
}

export async function updateSettings(req: Request, res: Response) {
  try {
    return sendResult(res, await service.updateSettings({ body: req.body }));
  } catch (error: any) {
    console.error('Error updating email settings:', error);
    res.status(500).json({ error: 'Failed to update email settings' });
  }
}

export async function renderTemplate(req: Request, res: Response) {
  try {
    return sendResult(res, await service.renderTemplate({ body: req.body, params: req.params }));
  } catch (error: any) {
    console.error('Error rendering email template:', error);
    res.status(500).json({ error: 'Failed to render email template' });
  }
}

export async function sendTestEmail(req: Request, res: Response) {
  try {
    return sendResult(res, await service.sendTestEmail({ body: req.body, params: req.params }));
  } catch (error: any) {
    console.error('Error sending test email:', error);
    res.status(500).json({ error: 'Failed to send test email' });
  }
}
