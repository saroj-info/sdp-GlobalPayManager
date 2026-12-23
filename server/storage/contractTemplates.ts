/** Contract templates and legacy contract instances. */
import { and, eq, isNull, or } from "drizzle-orm";
import {
  businesses,
  contractInstances,
  contractTemplates,
  countries,
  users,
  workers,
  type Business,
  type ContractInstance,
  type ContractTemplate,
  type Country,
  type InsertContractInstance,
  type InsertContractTemplate,
  type User,
  type Worker,
} from "@shared/schema";
import { db } from "../db";
import { toUserRef } from "../lib/publicUser";

// Contract Template operations
export async function getContractTemplates(): Promise<(ContractTemplate & { country?: Country; uploadedByUser?: User })[]> {
  return await db
    .select()
    .from(contractTemplates)
    .leftJoin(countries, eq(contractTemplates.countryId, countries.id))
    .leftJoin(users, eq(contractTemplates.uploadedBy, users.id))
    .then(rows => rows.map(row => ({ 
      ...row.contract_templates, 
      country: row.countries || undefined,
      uploadedByUser: toUserRef(row.users) || undefined
    })));
}

export async function getContractTemplatesByCountry(countryId: string, employmentType?: string): Promise<(ContractTemplate & { country?: Country; uploadedByUser?: User })[]> {
  const conditions = [
    or(
      eq(contractTemplates.countryId, countryId), // Country-specific templates
      isNull(contractTemplates.countryId)         // Global templates (null countryId)
    ),
    eq(contractTemplates.isActive, true) // Only show active templates
  ];

  if (employmentType) {
    conditions.push(eq(contractTemplates.employmentType, employmentType as any));
  }

  return await db
    .select()
    .from(contractTemplates)
    .leftJoin(countries, eq(contractTemplates.countryId, countries.id))
    .leftJoin(users, eq(contractTemplates.uploadedBy, users.id))
    .where(and(...conditions))
    .then(rows => rows.map(row => ({ 
      ...row.contract_templates, 
      country: row.countries || undefined,
      uploadedByUser: toUserRef(row.users) || undefined
    })));
}

export async function createContractTemplate(template: InsertContractTemplate): Promise<ContractTemplate> {
  const [created] = await db.insert(contractTemplates).values(template).returning();
  return created;
}

export async function getContractTemplateById(id: string): Promise<ContractTemplate | undefined> {
  const [template] = await db.select().from(contractTemplates).where(eq(contractTemplates.id, id));
  return template;
}

export async function updateContractTemplate(id: string, updates: Partial<ContractTemplate>): Promise<ContractTemplate> {
  const [updated] = await db
    .update(contractTemplates)
    .set(updates)
    .where(eq(contractTemplates.id, id))
    .returning();
  return updated;
}

export async function deleteContractTemplate(id: string): Promise<void> {
  await db.delete(contractTemplates).where(eq(contractTemplates.id, id));
}

export async function getContractTemplateByType(employmentType: string, countryId?: string): Promise<ContractTemplate | undefined> {
  const conditions = [eq(contractTemplates.employmentType, employmentType as any)];
  
  if (countryId) {
    conditions.push(eq(contractTemplates.countryId, countryId));
  }

  const [template] = await db
    .select()
    .from(contractTemplates)
    .where(and(...conditions));
    
  return template;
}

// Contract Instance operations
export async function getContractInstances(): Promise<(ContractInstance & { template: ContractTemplate; worker: Worker; business: Business; country: Country })[]> {
  return await db
    .select()
    .from(contractInstances)
    .leftJoin(contractTemplates, eq(contractInstances.templateId, contractTemplates.id))
    .leftJoin(workers, eq(contractInstances.workerId, workers.id))
    .leftJoin(businesses, eq(contractInstances.businessId, businesses.id))
    .leftJoin(countries, eq(contractInstances.countryId, countries.id))
    .then(rows => rows.map(row => ({ 
      ...row.contract_instances, 
      template: row.contract_templates!,
      worker: row.workers!,
      business: row.businesses!,
      country: row.countries!
    })));
}

export async function getContractInstancesByBusinessId(businessId: string): Promise<(ContractInstance & { template: ContractTemplate; worker: Worker; country: Country })[]> {
  return await db
    .select()
    .from(contractInstances)
    .leftJoin(contractTemplates, eq(contractInstances.templateId, contractTemplates.id))
    .leftJoin(workers, eq(contractInstances.workerId, workers.id))
    .leftJoin(countries, eq(contractInstances.countryId, countries.id))
    .where(eq(contractInstances.businessId, businessId))
    .then(rows => rows.map(row => ({ 
      ...row.contract_instances, 
      template: row.contract_templates!,
      worker: row.workers!,
      country: row.countries!
    })));
}

export async function getContractInstancesByWorkerId(workerId: string): Promise<(ContractInstance & { template: ContractTemplate; business: Business; country: Country })[]> {
  return await db
    .select()
    .from(contractInstances)
    .leftJoin(contractTemplates, eq(contractInstances.templateId, contractTemplates.id))
    .leftJoin(businesses, eq(contractInstances.businessId, businesses.id))
    .leftJoin(countries, eq(contractInstances.countryId, countries.id))
    .where(eq(contractInstances.workerId, workerId))
    .then(rows => rows.map(row => ({ 
      ...row.contract_instances, 
      template: row.contract_templates!,
      business: row.businesses!,
      country: row.countries!
    })));
}

export async function createContractInstance(instance: InsertContractInstance): Promise<ContractInstance> {
  const [created] = await db.insert(contractInstances).values(instance).returning();
  return created;
}

export async function updateContractInstanceStatus(id: string, updates: Partial<ContractInstance>): Promise<void> {
  await db
    .update(contractInstances)
    .set(updates)
    .where(eq(contractInstances.id, id));
}
