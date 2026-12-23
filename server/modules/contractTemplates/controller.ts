/** Contract templates, the universal preview and legacy contract instances. */
import type { Response } from "express";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export async function listTemplates(_req: any, res: Response) {
  try {
    return sendResult(res, await service.listTemplates());
  } catch (error: any) {
    console.error('Error fetching contract templates:', error);
    res.status(500).json({ message: 'Failed to fetch contract templates' });
  }
}

export async function listTemplatesByCountry(req: any, res: Response) {
  try {
    return sendResult(res, await service.listTemplatesByCountry({ params: req.params, query: req.query }));
  } catch (error: any) {
    console.error('Error fetching contract templates by country:', error);
    res.status(500).json({ message: 'Failed to fetch contract templates' });
  }
}

export async function createTemplate(req: any, res: Response) {
  try {
    return sendResult(res, await service.createTemplate({ actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error('Error creating contract template:', error);
    res.status(400).json({ message: 'Failed to create contract template' });
  }
}

export async function updateTemplate(req: any, res: Response) {
  try {
    return sendResult(res, await service.updateTemplate({ params: req.params, body: req.body }));
  } catch (error: any) {
    console.error('Error updating contract template:', error);
    res.status(400).json({ message: 'Failed to update contract template' });
  }
}

export async function deleteTemplate(req: any, res: Response) {
  try {
    return sendResult(res, await service.deleteTemplate({ params: req.params }));
  } catch (error: any) {
    console.error('Error deleting contract template:', error);
    res.status(400).json({ message: 'Failed to delete contract template' });
  }
}

export async function getUniversalTemplate(_req: any, res: Response) {
  try {
    return sendResult(res, await service.getUniversalTemplate());
  } catch (error: any) {
    console.error('Error fetching universal contract template:', error);
    res.status(500).json({ message: 'Failed to fetch universal contract template' });
  }
}

export async function previewUniversalContract(req: any, res: Response) {
  try {
    return sendResult(res, await service.previewUniversalContract({ body: req.body, actor: req.user }));
  } catch (error: any) {
    console.error('Error generating universal contract preview:', error);
    res.status(400).json({ message: 'Failed to generate contract preview' });
  }
}

export async function listContractInstances(req: any, res: Response) {
  try {
    return sendResult(res, await service.listContractInstances({ actor: req.user }));
  } catch (error: any) {
    console.error('Error fetching contract instances:', error);
    res.status(500).json({ message: 'Failed to fetch contract instances' });
  }
}
