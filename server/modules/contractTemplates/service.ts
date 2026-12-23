/** Contract templates, the universal preview and legacy contract instances. */
import { insertContractTemplateSchema } from "@shared/schema";
import { sdpCanAccessAny } from "../../lib/agentScope";
import { fail, ok, type Result } from "../../lib/result";
import { storage } from "../../storage";
import { isWorkerLinkedToBusiness } from "../workforce/associations";

// Contract Template Management Routes (SDP Super Admin and Admin only)
export async function listTemplates(): Promise<Result> {
  const templates = await storage.getContractTemplates();
  return ok(templates);
}

// Get contract templates filtered by country (for contract creation)
export async function listTemplatesByCountry({ params, query }: { params: Record<string, string>; query: any }): Promise<Result> {
  const { countryId } = params;
  const { employmentType } = query;

  console.log(`[TEMPLATE FILTER] Country: ${countryId}, Employment Type: ${employmentType}`);
  const templates = await storage.getContractTemplatesByCountry(countryId, employmentType as string);
  console.log(`[TEMPLATE FILTER] Found ${templates.length} templates:`, templates.map(t => ({ name: t.name, employmentType: t.employmentType, countryId: t.countryId })));
  return ok(templates);
}

export async function createTemplate({ actor, body }: { actor: any; body: any }): Promise<Result> {
  const userId = actor?.id;

  const data = insertContractTemplateSchema.parse({
    ...body,
    uploadedBy: userId,
  });

  const template = await storage.createContractTemplate(data);
  return ok(template);
}

export async function updateTemplate({ params, body }: { params: Record<string, string>; body: any }): Promise<Result> {
  const { id } = params;

  const data = insertContractTemplateSchema.parse(body);
  const template = await storage.updateContractTemplate(id, data);
  return ok(template);
}

export async function deleteTemplate({ params }: { params: Record<string, string> }): Promise<Result> {
  const { id } = params;

  await storage.deleteContractTemplate(id);
  return ok({ message: 'Contract template deleted successfully' });
}

// Universal Contract Generation Routes
export async function getUniversalTemplate(): Promise<Result> {
  // Get the universal independent contractor agreement template
  const templates = await storage.getContractTemplates();
  const universalTemplate = templates.find(t => 
    t.name === 'Universal Independent Contractor Agreement' && t.countryId === null
  );
  
  if (!universalTemplate) {
    return fail(404, { message: 'Universal contract template not found' });
  }

  return ok(universalTemplate);
}

export async function previewUniversalContract({ body, actor }: { body: any; actor: any }): Promise<Result> {
  const { templateId, businessId, workerId, contractData } = body;
  
  if (!templateId || !businessId || !workerId) {
    return fail(400, { 
      message: 'Template ID, business ID, and worker ID are required' 
    });
  }

  // SDP or the employing business only, and only for a worker they may contract.
  const isSdp = actor?.userType === 'sdp_internal';
  const ownBusiness = isSdp ? null : await storage.getPrimaryBusinessForUser(actor?.id);
  const businessAllowed = isSdp
    ? sdpCanAccessAny(actor, businessId)
    : actor?.userType === 'business_user' && ownBusiness?.id === businessId;
  const previewWorker = businessAllowed ? await storage.getWorkerById(workerId) : undefined;
  let workerAllowed = !!previewWorker
    && (previewWorker.businessId === businessId || await isWorkerLinkedToBusiness(previewWorker.id, businessId));
  // An SDP employee can be contracted to any business SDP may act for.
  if (!workerAllowed && isSdp && previewWorker?.businessId) {
    workerAllowed = !!(await storage.getBusinessById(previewWorker.businessId))?.isSdpOwned;
  }
  if (!workerAllowed) {
    return fail(403, { message: 'You do not have access to this business or worker' });
  }

  // Generate contract preview without saving
  const result = await storage.generateUniversalContract(
    templateId, 
    businessId, 
    workerId, 
    contractData || {}
  );

  return ok({
    content: result.content,
    variables: result.variables,
    message: 'Contract preview generated successfully'
  });
}

// Contract Instance Management Routes
export async function listContractInstances({ actor }: { actor: any }): Promise<Result> {
  const userId = actor?.id;
  const user = await storage.getUser(userId);
  
  if (!user) {
    return fail(404, { message: 'User not found' });
  }

  let contracts;
  if (actor.userType === 'sdp_internal') {
    // SDP internal users can see all contracts
    contracts = (await storage.getContractInstances()).filter((c: any) => sdpCanAccessAny(actor, c.businessId));
  } else if (actor.userType === 'business_user') {
    // Business users can see contracts for their business
    const business = await storage.getPrimaryBusinessForUser(userId);
    if (!business) {
      return fail(404, { message: 'Business not found' });
    }
    contracts = await storage.getContractInstancesByBusinessId(business.id);
  } else if (actor.userType === 'worker') {
    // Workers can see contracts assigned to them
    const worker = await storage.getWorkerByUserId(userId);
    if (!worker) {
      return fail(404, { message: 'Worker profile not found' });
    }
    contracts = await storage.getContractInstancesByWorkerId(worker.id);
  } else {
    return fail(403, { message: 'Access denied' });
  }

  return ok(contracts);
}
