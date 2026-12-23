/** Countries and the SDP entity in each of them. */
import type { Request, Response } from "express";
import { z } from "zod";
import { insertCountryDocumentSchema, insertCountryPartySchema, insertCountrySchema } from "@shared/schema";
import { emailService, getEmailBaseUrl } from "../../emailService";
import { storage } from "../../storage";

// ===== SUPER ADMIN COUNTRY MANAGEMENT ROUTES =====
// Only Super Admins can manage countries (create, update, delete, activate)

// Get all countries including inactive (Super Admin and Admin only)
export async function listCountriesForAdmin(req: any, res: Response) {
  try {
    const countries = await storage.getAllCountriesAdmin();
    res.json(countries);
  } catch (error: any) {
    console.error("Error fetching all countries:", error);
    res.status(500).json({ message: "Failed to fetch countries" });
  }
}

// Create new country (Super Admin and Admin only)
export async function createCountry(req: any, res: Response) {
  try {
    const { entities, ...countryData } = req.body;
    const data = insertCountrySchema.parse(countryData);
    
    // Check if country with this ID already exists
    const existingCountry = await storage.getCountryById(data.id);
    if (existingCountry) {
      return res.status(400).json({ 
        message: "Country with this ID already exists",
        errors: [{ field: "id", message: "Country ID must be unique" }]
      });
    }
    
    // Create the country first
    const country = await storage.createCountry(data);
    
    // If entities are provided, create them
    if (entities) {
      const user = req.user;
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
        res.status(201).json({
          ...country,
          entities: createdEntities
        });
      } catch (entityError: any) {
        console.error("Error creating entities for country:", entityError);
        // Country was created but entities failed - log this but don't fail the request
        // In a production system, you might want to implement cleanup or transaction rollback
        res.status(201).json({
          ...country,
          entities: createdEntities,
          warnings: ["Some entities could not be created"]
        });
      }
    } else {
      res.status(201).json(country);
    }
  } catch (error: any) {
    console.error("Error creating country:", error);
    
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        message: "Validation failed",
        errors: error.errors.map(err => ({
          field: err.path.join('.'),
          message: err.message
        }))
      });
    }
    
    res.status(500).json({ message: "Failed to create country" });
  }
}

// Get specific country by ID (Super Admin and Admin only)
export async function getCountry(req: any, res: Response) {
  try {
    const { id } = req.params;
    const country = await storage.getCountryById(id);
    
    if (!country) {
      return res.status(404).json({ message: "Country not found" });
    }
    
    res.json(country);
  } catch (error: any) {
    console.error("Error fetching country:", error);
    res.status(500).json({ message: "Failed to fetch country" });
  }
}

// Update existing country (Super Admin and Admin only)
export async function updateCountry(req: any, res: Response) {
  try {
    const { id } = req.params;
    
    // Check if country exists
    const existingCountry = await storage.getCountryById(id);
    if (!existingCountry) {
      return res.status(404).json({ message: "Country not found" });
    }
    
    // Validate the update data (excluding id from validation since it's in params)
    const updateData = insertCountrySchema.omit({ id: true }).parse(req.body);

    const updatedCountry = await storage.updateCountry(id, updateData);
    res.json(updatedCountry);
  } catch (error: any) {
    console.error("Error updating country:", error);
    
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        message: "Validation failed",
        errors: error.errors.map(err => ({
          field: err.path.join('.'),
          message: err.message
        }))
      });
    }
    
    if (error.message?.includes('not found')) {
      return res.status(404).json({ message: "Country not found" });
    }
    
    res.status(500).json({ message: "Failed to update country" });
  }
}

// Soft delete country (Super Admin and Admin only)
export async function deactivateCountry(req: any, res: Response) {
  try {
    const { id } = req.params;
    
    // Check if country exists
    const existingCountry = await storage.getCountryById(id);
    if (!existingCountry) {
      return res.status(404).json({ message: "Country not found" });
    }
    
    if (!existingCountry.isActive) {
      return res.status(400).json({ message: "Country is already inactive" });
    }
    
    await storage.deleteCountry(id);
    res.json({ message: "Country deactivated successfully" });
  } catch (error: any) {
    console.error("Error deleting country:", error);
    
    if (error.message?.includes('not found')) {
      return res.status(404).json({ message: "Country not found" });
    }
    
    res.status(500).json({ message: "Failed to deactivate country" });
  }
}

// Reactivate country (Super Admin and Admin only)
export async function activateCountry(req: any, res: Response) {
  try {
    const { id } = req.params;
    
    // Check if country exists
    const existingCountry = await storage.getCountryById(id);
    if (!existingCountry) {
      return res.status(404).json({ message: "Country not found" });
    }
    
    if (existingCountry.isActive) {
      return res.status(400).json({ message: "Country is already active" });
    }
    
    const reactivatedCountry = await storage.activateCountry(id);
    res.json(reactivatedCountry);
  } catch (error: any) {
    console.error("Error reactivating country:", error);
    
    if (error.message?.includes('not found')) {
      return res.status(404).json({ message: "Country not found" });
    }
    
    res.status(500).json({ message: "Failed to reactivate country" });
  }
}

// Country Entity Management Routes (Super Admin and Admin only)

// Get country with complete entity information including parties, contacts, fees, and documents
export async function getCountryEntities(req: any, res: Response) {
  try {
    const { id } = req.params;
    const countryWithEntities = await storage.getCountryWithParties(id);
    
    if (!countryWithEntities) {
      return res.status(404).json({ message: "Country not found" });
    }
    
    res.json(countryWithEntities);
  } catch (error: any) {
    console.error("Error fetching country entities:", error);
    res.status(500).json({ message: "Failed to fetch country entities" });
  }
}

// Country Notes Routes
// Update country entity notes
export async function updateCountryNotes(req: any, res: Response) {
  try {
    const { id } = req.params;
    const { notes } = req.body;
    
    if (typeof notes !== 'string') {
      return res.status(400).json({ message: "Notes must be a string" });
    }
    
    const country = await storage.updateCountryNotes(id, notes);
    res.json(country);
  } catch (error: any) {
    console.error("Error updating country notes:", error);
    if (error.message?.includes('not found')) {
      return res.status(404).json({ message: "Country not found" });
    }
    res.status(500).json({ message: "Failed to update country notes" });
  }
}

// Country routes
export async function listCountries(req: Request, res: Response) {
  try {
    const countries = await storage.getAllCountries();
    res.json(countries);
  } catch (error: any) {
    console.error("Error fetching countries:", error);
    res.status(500).json({ message: "Failed to fetch countries" });
  }
}

// Send entity information email
export async function sendEntityInfo(req: Request, res: Response) {
  try {
    // Validate request body with Zod
    const sendEntityEmailSchema = z.object({
      recipientEmail: z.string().email('Invalid email format'),
      recipientName: z.string().min(1, 'Recipient name is required'),
      message: z.string().optional()
    });

    const { countryId } = req.params;
    const validatedBody = sendEntityEmailSchema.parse(req.body);
    const { recipientEmail, recipientName, message } = validatedBody;
    const userId = req.user?.id;

    // Verify country exists
    const country = await storage.getCountryById(countryId);
    if (!country) {
      return res.status(404).json({ error: "Country not found" });
    }

    // Get sender information
    const sender = userId ? await storage.getUser(userId) : undefined;
    if (!sender) {
      return res.status(404).json({ error: "Sender not found" });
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
    console.log(`📧 Entity information email sent for ${country.name} (${country.code}) to ${recipientEmail} by ${sender.email}`);

    res.json({ 
      success: true, 
      message: `Entity information for ${country.name} has been sent to ${recipientEmail}`,
      emailVariables: {
        ...emailVariables,
        // Don't expose internal access link in response
        accessLink: undefined
      }
    });

  } catch (error: any) {
    console.error("Error sending entity information email:", error);
    
    // Handle Zod validation errors
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        error: "Validation failed", 
        details: error.errors.map(err => ({
          field: err.path.join('.'),
          message: err.message
        }))
      });
    }
    
    res.status(500).json({ error: "Failed to send entity information email" });
  }
}
