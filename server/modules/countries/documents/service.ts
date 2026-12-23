/** Documents of a country's entity. */
import { insertCountryDocumentSchema } from "@shared/schema";
import { fail, ok, type Result } from "../../../lib/result";
import { storage } from "../../../storage";
import { claimUploadedObject, DOCUMENT_LIMITS, UPLOAD_CODE } from "../../../uploadClaims";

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
