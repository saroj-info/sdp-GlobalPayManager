/** Documents of a country's entity. */
import type { Request, Response } from "express";
import { insertCountryDocumentSchema } from "@shared/schema";
import { ObjectNotFoundError, ObjectStorageService } from "../../../objectStorage";
import { storage } from "../../../storage";
import { claimUploadedObject, DOCUMENT_LIMITS, UPLOAD_CODE } from "../../../uploadClaims";

// Country Documents Routes
// Get documents for a country
export async function listCountryDocuments(req: any, res: Response) {
  try {
    const { countryId } = req.params;
    const { category } = req.query;
    
    let documents;
    if (category) {
      documents = await storage.getCountryDocumentsByCategory(countryId, category as string);
    } else {
      documents = await storage.getCountryDocuments(countryId);
    }
    
    res.json(documents);
  } catch (error: any) {
    console.error("Error fetching country documents:", error);
    res.status(500).json({ message: "Failed to fetch country documents" });
  }
}

// Create new country document
export async function createCountryDocument(req: any, res: Response) {
  try {
    const { countryId } = req.params;
    const user = req.user;
    
    const data = insertCountryDocumentSchema.parse({
      ...req.body,
      countryId,
    });
    const claimed = await claimUploadedObject(user.id, data.objectKey, DOCUMENT_LIMITS);
    if (!claimed.ok) return res.status(claimed.status).json({ message: claimed.message, code: UPLOAD_CODE[claimed.reason] });
    
    const document = await storage.createCountryDocument({
      ...data,
      objectKey: claimed.data.objectPath,
      uploadedByUserId: user.id,
    } as any);
    res.status(201).json(document);
  } catch (error: any) {
    console.error("Error creating country document:", error);
    if (error.name === 'ZodError') {
      return res.status(400).json({ message: "Invalid data format", errors: error.errors });
    }
    res.status(500).json({ message: "Failed to create country document" });
  }
}

// Delete country document
export async function deleteCountryDocument(req: any, res: Response) {
  try {
    const { id } = req.params;
    await storage.deleteCountryDocument(id);
    res.status(204).send();
  } catch (error: any) {
    console.error("Error deleting country document:", error);
    res.status(500).json({ message: "Failed to delete country document" });
  }
}

// Country document upload URL - Get signed URL for uploading country documents
export async function getDocumentUploadUrl(req: Request, res: Response) {
  const { countryId } = req.params;
  const { documentType } = req.query;

  if (!documentType || typeof documentType !== 'string') {
    return res.status(400).json({ error: "documentType query parameter is required" });
  }

  try {
    // Verify country exists
    const country = await storage.getCountryById(countryId);
    if (!country) {
      return res.status(404).json({ error: "Country not found" });
    }

    const objectStorageService = new ObjectStorageService();
    const uploadURL = await objectStorageService.getCountryDocumentUploadURL(countryId, documentType);

    res.json({ uploadURL });
  } catch (error: any) {
    console.error("Error generating country document upload URL:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Country document ACL setup - Set ACL policy after upload
export async function saveUploadedDocument(req: Request, res: Response) {
  const { countryId } = req.params;
  const { documentURL, documentType, fileName, description } = req.body;

  if (!documentURL || !documentType || !fileName) {
    return res.status(400).json({ error: "documentURL, documentType, and fileName are required" });
  }

  const userId = req.user?.id;

  try {
    // Verify country exists
    const country = await storage.getCountryById(countryId);
    if (!country) {
      return res.status(404).json({ error: "Country not found" });
    }

    const claimed = await claimUploadedObject(userId!, documentURL, DOCUMENT_LIMITS);
    if (!claimed.ok) return res.status(claimed.status).json({ message: claimed.message, code: UPLOAD_CODE[claimed.reason] });
    const objectPath = claimed.data.objectPath;

    // Save document metadata to database
    const document = await storage.createCountryDocument({
      countryId,
      category: documentType,
      name: fileName,
      objectKey: objectPath,
      uploadedByUserId: userId,
    } as any);

    res.status(200).json({
      document,
      objectPath
    });
  } catch (error: any) {
    console.error("Error setting country document ACL:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// List country documents
export async function listDocuments(req: Request, res: Response) {
  const { countryId } = req.params;

  try {
    // Verify country exists
    const country = await storage.getCountryById(countryId);
    if (!country) {
      return res.status(404).json({ error: "Country not found" });
    }

    const documents = await storage.getCountryDocuments(countryId);
    res.json({ documents });
  } catch (error: any) {
    console.error("Error fetching country documents:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Download country document
export async function downloadDocument(req: Request, res: Response) {
  const { countryId, documentId } = req.params;
  const userId = req.user?.id;

  try {
    // Verify country exists
    const country = await storage.getCountryById(countryId);
    if (!country) {
      return res.status(404).json({ error: "Country not found" });
    }

    // Get document metadata
    const allDocs = await storage.getCountryDocuments(countryId);
    const document = (allDocs as any[]).find((d) => d.id === documentId);
    if (!document || document.countryId !== countryId) {
      return res.status(404).json({ error: "Document not found" });
    }

    const objectStorageService = new ObjectStorageService();
    const objectFile = await objectStorageService.getObjectEntityFile(document.objectKey);

    // Set appropriate headers for file download
    res.set({
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(document.name)}`,
      'X-Document-Type': document.category,
    });

    await objectStorageService.downloadObject(objectFile, res);
  } catch (error: any) {
    console.error("Error downloading country document:", error);
    if (error instanceof ObjectNotFoundError) {
      return res.status(404).json({ error: "Document not found" });
    }
    res.status(500).json({ error: "Internal server error" });
  }
}
