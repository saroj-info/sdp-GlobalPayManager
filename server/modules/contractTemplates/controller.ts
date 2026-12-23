/** Contract templates, the universal preview and legacy contract instances. */
import type { Response } from "express";
import { insertContractTemplateSchema } from "@shared/schema";
import { sdpCanAccessAny } from "../../lib/agentScope";
import { storage } from "../../storage";
import { isWorkerLinkedToBusiness } from "../workforce/associations";

// Contract Template Management Routes (SDP Super Admin and Admin only)
export async function listTemplates(req: any, res: Response) {
  try {
    const templates = await storage.getContractTemplates();
    res.json(templates);
  } catch (error: any) {
    console.error('Error fetching contract templates:', error);
    res.status(500).json({ message: 'Failed to fetch contract templates' });
  }
}

// Get contract templates filtered by country (for contract creation)
export async function listTemplatesByCountry(req: any, res: Response) {
  try {
    const { countryId } = req.params;
    const { employmentType } = req.query;

    console.log(`[TEMPLATE FILTER] Country: ${countryId}, Employment Type: ${employmentType}`);
    const templates = await storage.getContractTemplatesByCountry(countryId, employmentType as string);
    console.log(`[TEMPLATE FILTER] Found ${templates.length} templates:`, templates.map(t => ({ name: t.name, employmentType: t.employmentType, countryId: t.countryId })));
    res.json(templates);
  } catch (error: any) {
    console.error('Error fetching contract templates by country:', error);
    res.status(500).json({ message: 'Failed to fetch contract templates' });
  }
}

export async function createTemplate(req: any, res: Response) {
  try {
    const userId = req.user?.id;

    const data = insertContractTemplateSchema.parse({
      ...req.body,
      uploadedBy: userId,
    });

    const template = await storage.createContractTemplate(data);
    res.json(template);
  } catch (error: any) {
    console.error('Error creating contract template:', error);
    res.status(400).json({ message: 'Failed to create contract template' });
  }
}

export async function updateTemplate(req: any, res: Response) {
  try {
    const { id } = req.params;

    const data = insertContractTemplateSchema.parse(req.body);
    const template = await storage.updateContractTemplate(id, data);
    res.json(template);
  } catch (error: any) {
    console.error('Error updating contract template:', error);
    res.status(400).json({ message: 'Failed to update contract template' });
  }
}

export async function deleteTemplate(req: any, res: Response) {
  try {
    const { id } = req.params;

    await storage.deleteContractTemplate(id);
    res.json({ message: 'Contract template deleted successfully' });
  } catch (error: any) {
    console.error('Error deleting contract template:', error);
    res.status(400).json({ message: 'Failed to delete contract template' });
  }
}

// Universal Contract Generation Routes
export async function getUniversalTemplate(req: any, res: Response) {
  try {
    // Get the universal independent contractor agreement template
    const templates = await storage.getContractTemplates();
    const universalTemplate = templates.find(t => 
      t.name === 'Universal Independent Contractor Agreement' && t.countryId === null
    );
    
    if (!universalTemplate) {
      return res.status(404).json({ message: 'Universal contract template not found' });
    }

    res.json(universalTemplate);
  } catch (error: any) {
    console.error('Error fetching universal contract template:', error);
    res.status(500).json({ message: 'Failed to fetch universal contract template' });
  }
}

export async function previewUniversalContract(req: any, res: Response) {
  try {
    const { templateId, businessId, workerId, contractData } = req.body;
    
    if (!templateId || !businessId || !workerId) {
      return res.status(400).json({ 
        message: 'Template ID, business ID, and worker ID are required' 
      });
    }

    // SDP or the employing business only, and only for a worker they may contract.
    const isSdp = req.user?.userType === 'sdp_internal';
    const ownBusiness = isSdp ? null : await storage.getPrimaryBusinessForUser(req.user?.id);
    const businessAllowed = isSdp
      ? sdpCanAccessAny(req.user, businessId)
      : req.user?.userType === 'business_user' && ownBusiness?.id === businessId;
    const previewWorker = businessAllowed ? await storage.getWorkerById(workerId) : undefined;
    let workerAllowed = !!previewWorker
      && (previewWorker.businessId === businessId || await isWorkerLinkedToBusiness(previewWorker.id, businessId));
    // An SDP employee can be contracted to any business SDP may act for.
    if (!workerAllowed && isSdp && previewWorker?.businessId) {
      workerAllowed = !!(await storage.getBusinessById(previewWorker.businessId))?.isSdpOwned;
    }
    if (!workerAllowed) {
      return res.status(403).json({ message: 'You do not have access to this business or worker' });
    }

    // Generate contract preview without saving
    const result = await storage.generateUniversalContract(
      templateId, 
      businessId, 
      workerId, 
      contractData || {}
    );

    res.json({
      content: result.content,
      variables: result.variables,
      message: 'Contract preview generated successfully'
    });
  } catch (error: any) {
    console.error('Error generating universal contract preview:', error);
    res.status(400).json({ message: 'Failed to generate contract preview' });
  }
}

// Contract Instance Management Routes
export async function listContractInstances(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const user = await storage.getUser(userId);
    
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    let contracts;
    if (req.user.userType === 'sdp_internal') {
      // SDP internal users can see all contracts
      contracts = (await storage.getContractInstances()).filter((c: any) => sdpCanAccessAny(req.user, c.businessId));
    } else if (req.user.userType === 'business_user') {
      // Business users can see contracts for their business
      const business = await storage.getPrimaryBusinessForUser(userId);
      if (!business) {
        return res.status(404).json({ message: 'Business not found' });
      }
      contracts = await storage.getContractInstancesByBusinessId(business.id);
    } else if (req.user.userType === 'worker') {
      // Workers can see contracts assigned to them
      const worker = await storage.getWorkerByUserId(userId);
      if (!worker) {
        return res.status(404).json({ message: 'Worker profile not found' });
      }
      contracts = await storage.getContractInstancesByWorkerId(worker.id);
    } else {
      return res.status(403).json({ message: 'Access denied' });
    }

    res.json(contracts);
  } catch (error: any) {
    console.error('Error fetching contract instances:', error);
    res.status(500).json({ message: 'Failed to fetch contract instances' });
  }
}
