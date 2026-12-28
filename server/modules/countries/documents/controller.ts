/** Documents of a country's entity. */
import { handle } from "../../../middleware/errorHandler";
import { sendResult } from "../../../lib/result";
import { ObjectStorageService } from "../../../lib/objectStorage/objectStorage";
import * as service from "./service";

export const listCountryDocuments = handle("Failed to fetch country documents", async (req, res) =>
  sendResult(res, await service.listCountryDocuments({ params: req.params, query: req.query })));

export const createCountryDocument = handle("Failed to create country document", async (req, res) =>
  sendResult(res, await service.createCountryDocument({ params: req.params, actor: req.user, body: req.body })));

export const deleteCountryDocument = handle("Failed to delete country document", async (req, res) =>
  sendResult(res, await service.deleteCountryDocument({ params: req.params })));

export const getDocumentUploadUrl = handle("Failed to prepare the upload", async (req, res) =>
  sendResult(res, await service.getDocumentUploadUrl({ params: req.params, query: req.query })));

export const saveUploadedDocument = handle("Failed to save the document", async (req, res) =>
  sendResult(res, await service.saveUploadedDocument({ params: req.params, actor: req.user, body: req.body })));

export const listDocuments = handle("Failed to load the documents", async (req, res) =>
  sendResult(res, await service.listDocuments({ params: req.params })));

export const downloadDocument = handle("Failed to download the document", async (req, res) => {
  const { document, file } = await service.getDocumentFile({ params: req.params });
  res.set({
    'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(document.name)}`,
    'X-Document-Type': document.category,
  });
  await new ObjectStorageService().downloadObject(file, res);
}, { messages: { OBJECT_NOT_FOUND: "Document not found" } });
