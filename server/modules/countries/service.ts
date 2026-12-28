/** Countries and the SDP entity in each of them. */
import { z } from "zod";
import { insertCountryDocumentSchema, insertCountryPartySchema, insertCountrySchema } from "@shared/schema";
import { logError } from "../../lib/logger";
import { emailService, getEmailBaseUrl } from "../../emailService";
import { fail, ok, type Result } from "../../lib/result";
import { storage } from "../../storage";

// ===== SUPER ADMIN COUNTRY MANAGEMENT ROUTES =====
// Only Super Admins can manage countries (create, update, delete, activate)

// Get all countries including inactive (Super Admin and Admin only)
export async function listCountriesForAdmin(): Promise<Result> {
  const countries = await storage.getAllCountriesAdmin();
  return ok(countries);
}

// Create new country (Super Admin and Admin only)
export async function createCountry({ body, actor }: { body: any; actor: any }): Promise<Result> {
  const { entities, ...countryData } = body;
  const data = insertCountrySchema.parse(countryData);
  
  // Check if country with this ID already exists
  const existingCountry = await storage.getCountryById(data.id);
  if (existingCountry) {
    return fail(400, { 
      message: "Country with this ID already exists",
      errors: [{ field: "id", message: "Country ID must be unique" }]
    });
  }
  
  // Create the country first
  const country = await storage.createCountry(data);
  
  // If entities are provided, create them
  if (entities) {
    const user = actor;
    const createdEntities: {
      shareholders: any[];
      directors: any[];
      taxAdvisors: any[];
      documents: any[];
    } = {
      shareholders: [],
      directors: [],
      taxAdvisors: [],
      documents: []
    };

    try {
      // Create shareholders
      if (entities.shareholders && entities.shareholders.length > 0) {
        for (const shareholder of entities.shareholders) {
          const shareholderData = insertCountryPartySchema.parse({
            ...shareholder,
            countryId: country.id,
            type: 'shareholder',
            ownershipPercent: shareholder.equity || null
          });
          const createdShareholder = await storage.createCountryParty(shareholderData);
          createdEntities.shareholders.push(createdShareholder);
        }
      }

      // Create directors
      if (entities.directors && entities.directors.length > 0) {
        for (const director of entities.directors) {
          const directorData = insertCountryPartySchema.parse({
            ...director,
            countryId: country.id,
            type: 'director',
            titleOrRole: director.role || null
          });
          const createdDirector = await storage.createCountryParty(directorData);
          createdEntities.directors.push(createdDirector);
        }
      }

      // Create tax advisors
      if (entities.taxAdvisors && entities.taxAdvisors.length > 0) {
        for (const taxAdvisor of entities.taxAdvisors) {
          const taxAdvisorData = insertCountryPartySchema.parse({
            ...taxAdvisor,
            countryId: country.id,
            type: 'tax_advisor',
            titleOrRole: taxAdvisor.specialization || null
          });
          const createdTaxAdvisor = await storage.createCountryParty(taxAdvisorData);
          createdEntities.taxAdvisors.push(createdTaxAdvisor);
        }
      }

      // Create documents
      if (entities.documents && entities.documents.length > 0) {
        for (const document of entities.documents) {
          const documentData = insertCountryDocumentSchema.parse({
            ...document,
            countryId: country.id,
            uploadedByUserId: user?.id
          });
          const createdDocument = await storage.createCountryDocument(documentData);
          createdEntities.documents.push(createdDocument);
        }
      }

      // Return country with created entities
      return ok({
        ...country,
        entities: createdEntities
      }, 201);
    } catch (entityError: any) {
      logError("Error creating entities for country", entityError);
      // Country was created but entities failed - log this but don't fail the request
      // In a production system, you might want to implement cleanup or transaction rollback
      return ok({
        ...country,
        entities: createdEntities,
        warnings: ["Some entities could not be created"]
      }, 201);
    }
  } else {
    return ok(country, 201);
  }
}

// Get specific country by ID (Super Admin and Admin only)
export async function getCountry({ params }: { params: Record<string, string> }): Promise<Result> {
  const { id } = params;
  const country = await storage.getCountryById(id);
  
  if (!country) {
    return fail(404, { message: "Country not found" });
  }
  
  return ok(country);
}

// Update existing country (Super Admin and Admin only)
export async function updateCountry({ params, body }: { params: Record<string, string>; body: any }): Promise<Result> {
  const { id } = params;
  
  // Check if country exists
  const existingCountry = await storage.getCountryById(id);
  if (!existingCountry) {
    return fail(404, { message: "Country not found" });
  }
  
  // Validate the update data (excluding id from validation since it's in params)
  const updateData = insertCountrySchema.omit({ id: true }).parse(body);

  const updatedCountry = await storage.updateCountry(id, updateData);
  return ok(updatedCountry);
}

// Soft delete country (Super Admin and Admin only)
export async function deactivateCountry({ params }: { params: Record<string, string> }): Promise<Result> {
  const { id } = params;
  
  // Check if country exists
  const existingCountry = await storage.getCountryById(id);
  if (!existingCountry) {
    return fail(404, { message: "Country not found" });
  }
  
  if (!existingCountry.isActive) {
    return fail(400, { message: "Country is already inactive" });
  }
  
  await storage.deleteCountry(id);
  return ok({ message: "Country deactivated successfully" });
}

// Reactivate country (Super Admin and Admin only)
export async function activateCountry({ params }: { params: Record<string, string> }): Promise<Result> {
  const { id } = params;
  
  // Check if country exists
  const existingCountry = await storage.getCountryById(id);
  if (!existingCountry) {
    return fail(404, { message: "Country not found" });
  }
  
  if (existingCountry.isActive) {
    return fail(400, { message: "Country is already active" });
  }
  
  const reactivatedCountry = await storage.activateCountry(id);
  return ok(reactivatedCountry);
}

// Country Entity Management Routes (Super Admin and Admin only)

// Get country with complete entity information including parties, contacts, fees, and documents
export async function getCountryEntities({ params }: { params: Record<string, string> }): Promise<Result> {
  const { id } = params;
  const countryWithEntities = await storage.getCountryWithParties(id);
  
  if (!countryWithEntities) {
    return fail(404, { message: "Country not found" });
  }
  
  return ok(countryWithEntities);
}

// Country Notes Routes
// Update country entity notes
export async function updateCountryNotes({ params, body }: { params: Record<string, string>; body: any }): Promise<Result> {
  const { id } = params;
  const { notes } = body;
  
  if (typeof notes !== 'string') {
    return fail(400, { message: "Notes must be a string" });
  }
  
  const country = await storage.updateCountryNotes(id, notes);
  return ok(country);
}

// Country routes
export async function listCountries(): Promise<Result> {
  const countries = await storage.getAllCountries();
  return ok(countries);
}

// Send entity information email
export async function sendEntityInfo({ params, body, actor }: { params: Record<string, string>; body: any; actor: any }): Promise<Result> {
  // Validate request body with Zod
  const sendEntityEmailSchema = z.object({
    recipientEmail: z.string().email('Invalid email format'),
    recipientName: z.string().min(1, 'Recipient name is required'),
    message: z.string().optional()
  });

  const { countryId } = params;
  const validatedBody = sendEntityEmailSchema.parse(body);
  const { recipientEmail, recipientName } = validatedBody;
  const userId = actor?.id;

  // Verify country exists
  const country = await storage.getCountryById(countryId);
  if (!country) {
    return fail(404, { message: "Country not found" });
  }

  // Get sender information
  const sender = userId ? await storage.getUser(userId) : undefined;
  if (!sender) {
    return fail(404, { message: "Sender not found" });
  }

  // Gather entity information
  const parties = await storage.getCountryParties(countryId);
  const documents = await storage.getCountryDocuments(countryId);

  // Format party information by type
  const shareholders = (parties as any[]).filter(p => p.type === 'shareholder')
    .map((p: any) => `${p.name} (${p.ownershipPercent || 0}%)`)
    .join(', ') || 'None listed';

  const directors = (parties as any[]).filter(p => p.type === 'director')
    .map((p: any) => `${p.name} (${p.titleOrRole || 'Director'})`)
    .join(', ') || 'None listed';

  const taxAdvisors = (parties as any[]).filter(p => p.type === 'tax_advisor')
    .map((p: any) => `${p.name} (${p.titleOrRole || 'Tax Advisor'})`)
    .join(', ') || 'None listed';

  // Prepare email variables
  const emailVariables = {
    recipientName,
    senderName: `${sender.firstName} ${sender.lastName}`,
    countryName: country.name,
    countryCode: country.code,
    entityName: (country as any).entityName || `${country.name} SDP Entity`,
    shareholders,
    directors,
    taxAdvisors,
    documentsCount: documents.length.toString(),
    complianceNotes: country.entityNotes || 'No specific compliance notes recorded',
    lastUpdated: new Date().toLocaleDateString(),
    accessLink: `${getEmailBaseUrl()}/country-management`,
    supportEmail: 'support@sdpglobalpay.com'
  };

  // Send email using EmailService
  await emailService.sendEmail({
    to: recipientEmail,
    templateKey: 'entity_information_sharing',
    variables: emailVariables,
    options: {
      locale: 'en',
      scopeType: 'global'
    }
  } as any);

  // Log the activity
  console.log(`Entity information email sent for ${country.name} (${country.code}) by user ${sender.id}`);

  return ok({ 
    success: true, 
    message: `Entity information for ${country.name} has been sent to ${recipientEmail}`,
    emailVariables: {
      ...emailVariables,
      // Don't expose internal access link in response
      accessLink: undefined
    }
  });
}
