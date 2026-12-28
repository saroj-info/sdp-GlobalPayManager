/** Documents of a country's entity. */
import { insertCountryDocumentSchema } from "@shared/schema";
import { notFound } from "../../../lib/errors";
import { fail, ok, type Result } from "../../../lib/result";
import { ObjectStorageService } from "../../../lib/objectStorage/objectStorage";
import { storage } from "../../../storage";
import { claimUploadedObject, DOCUMENT_LIMITS, UPLOAD_CODE } from "../../../lib/objectStorage/uploadClaims";

// Country Documents Routes
// Get documents for a country
export async function listCountryDocuments({ params, query }: { params: Record<string, string>; query: any }): Promise<Result> {
  const { countryId } = params;
  const { category } = query;
  
  let documents;
  if (category) {
    documents = await storage.getCountryDocumentsByCategory(countryId, category as string);
  } else {
    documents = await storage.getCountryDocuments(countryId);
  }
  
  return ok(documents);
}

// Create new country document
export async function createCountryDocument({ params, actor, body }: { params: Record<string, string>; actor: any; body: any }): Promise<Result> {
  const { countryId } = params;
  const user = actor;
  
  const data = insertCountryDocumentSchema.parse({
    ...body,
    countryId,
  });
  const claimed = await claimUploadedObject(user.id, data.objectKey, DOCUMENT_LIMITS);
  if (!claimed.ok) return fail(claimed.status, { message: claimed.message, code: UPLOAD_CODE[claimed.reason] });
  
  const document = await storage.createCountryDocument({
    ...data,
    objectKey: claimed.data.objectPath,
    uploadedByUserId: user.id,
  } as any);
  return ok(document, 201);
}

// Delete country document
export async function deleteCountryDocument({ params }: { params: Record<string, string> }): Promise<Result> {
  const { id } = params;
  await storage.deleteCountryDocument(id);
  return ok(undefined, 204);
}

async function requireCountry(countryId: string) {
  const country = await storage.getCountryById(countryId);
  if (!country) throw notFound("Country not found");
  return country;
}

/** A signed URL for uploading one document of a country. */
export async function getDocumentUploadUrl({ params, query }: { params: Record<string, string>; query: any }): Promise<Result> {
  const { documentType } = query;
  if (!documentType || typeof documentType !== 'string') {
    return fail(400, { message: "documentType query parameter is required" });
  }
  await requireCountry(params.countryId);
  return ok({ uploadURL: await new ObjectStorageService().getCountryDocumentUploadURL(params.countryId, documentType) });
}

/** Takes ownership of the uploaded file and stores the document. */
export async function saveUploadedDocument({ params, actor, body }: { params: Record<string, string>; actor: any; body: any }): Promise<Result> {
  const { documentURL, documentType, fileName } = body;
  if (!documentURL || !documentType || !fileName) {
    return fail(400, { message: "documentURL, documentType, and fileName are required" });
  }
  await requireCountry(params.countryId);

  const claimed = await claimUploadedObject(actor?.id, documentURL, DOCUMENT_LIMITS);
  if (!claimed.ok) return fail(claimed.status, { message: claimed.message, code: UPLOAD_CODE[claimed.reason] });
  const { objectPath } = claimed.data;

  const document = await storage.createCountryDocument({
    countryId: params.countryId,
    category: documentType,
    name: fileName,
    objectKey: objectPath,
    uploadedByUserId: actor?.id,
  } as any);
  return ok({ document, objectPath });
}

export async function listDocuments({ params }: { params: Record<string, string> }): Promise<Result> {
  await requireCountry(params.countryId);
  return ok({ documents: await storage.getCountryDocuments(params.countryId) });
}

/** The document and its stored file, for the download. */
export async function getDocumentFile({ params }: { params: Record<string, string> }) {
  await requireCountry(params.countryId);
  const documents: any[] = await storage.getCountryDocuments(params.countryId);
  const document = documents.find((d) => d.id === params.documentId);
  if (!document) throw notFound("Document not found");
  return { document, file: await new ObjectStorageService().getObjectEntityFile(document.objectKey) };
}
