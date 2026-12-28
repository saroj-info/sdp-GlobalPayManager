/**
 * Claiming files uploaded to object storage through a signed PUT URL
 * (`POST /api/objects/upload`), and checking who uploaded them.
 *
 * Why: an upload route that sets the ACL on any path from the request lets a
 * signed-in user take over another tenant's file (if they know its path) and
 * then download it through a route that signs whatever path is stored. So:
 *   - `claimUploadedObject` never overwrites an existing owner and only claims
 *     an unowned object uploaded within the last hour;
 *   - a save that stores a new path must check `isUploadOwnedBy(path, caller)`.
 *
 * With `USE_LOCAL_OBJECT_STORAGE=true` (development) files are `/api/dev-uploads/…`
 * paths on disk with no metadata: they are accepted without checks.
 */

import { ObjectNotFoundError, ObjectStorageService, isObjectPath } from "./objectStorage";
import { getObjectAclPolicy, setObjectAclPolicy } from "./objectAcl";

const LOCAL_PATH = /^\/api\/dev-uploads\/[A-Za-z0-9._%\/-]+$/;
/** An object without an owner may be claimed only this soon after its upload. */
export const UPLOAD_CLAIM_WINDOW_MS = 60 * 60 * 1000;

const usesLocalUploads = () => process.env.USE_LOCAL_OBJECT_STORAGE === "true";
export const isLocalUploadPath = (p: string) => usesLocalUploads() && LOCAL_PATH.test(p) && !p.includes("..");
export { isObjectPath };

export const DOCUMENT_CONTENT_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"] as const;
/** Limits shared by payslips, receipts, attachments and country documents. */
export const DOCUMENT_LIMITS = {
  contentTypes: DOCUMENT_CONTENT_TYPES,
  maxBytes: 10 * 1024 * 1024,
  typeMessage: "Upload a PDF, PNG, JPEG or WebP file.",
  sizeMessage: "Files must be 10 MB or smaller.",
};
const PUBLIC_PREFIX = "/objects/profile-pictures/";

export type UploadInfo = { objectPath: string; contentType: string | null; size: number | null };
export type UploadClaimFailure = {
  ok: false;
  status: number;
  reason: "invalid" | "not_owner" | "not_found" | "type" | "too_large";
  message: string;
};

async function loadObject(path: string) {
  try {
    const file = await new ObjectStorageService().getObjectEntityFile(path);
    const [meta] = await file.getMetadata();
    return { file, meta: meta as any, acl: await getObjectAclPolicy(file) };
  } catch (e) {
    if (e instanceof ObjectNotFoundError) return null;
    throw e;
  }
}

function contentTypeOf(meta: any): string | null {
  return typeof meta?.contentType === "string" ? meta.contentType.split(";")[0].trim().toLowerCase() : null;
}

/**
 * Makes `userId` the private owner of a just-uploaded object. `documentURL` is
 * the signed upload URL (or an `/objects/…` path). Optional type and size limits.
 * `visibility: "public"` is refused outside the profile picture folder.
 */
export async function claimUploadedObject(
  userId: string,
  documentURL: unknown,
  limits: { contentTypes?: readonly string[]; maxBytes?: number; typeMessage?: string; sizeMessage?: string; visibility?: "public" | "private" } = {},
): Promise<{ ok: true; data: UploadInfo } | UploadClaimFailure> {
  const raw = typeof documentURL === "string" ? documentURL.trim() : "";
  if (!raw) return { ok: false, status: 400, reason: "invalid", message: "documentURL is required" };

  const localPath = raw.split("?")[0];
  if (isLocalUploadPath(localPath)) return { ok: true, data: { objectPath: localPath, contentType: null, size: null } };

  const path = new ObjectStorageService().normalizeObjectEntityPath(raw);
  const visibility = limits.visibility ?? "private";
  if (!isObjectPath(path) || (visibility === "public" && !path.startsWith(PUBLIC_PREFIX))) {
    return { ok: false, status: 400, reason: "invalid", message: "Upload the file again." };
  }
  const obj = await loadObject(path);
  if (!obj) return { ok: false, status: 404, reason: "not_found", message: "The uploaded file was not found. Upload it again." };
  if (obj.acl && obj.acl.owner !== userId) return { ok: false, status: 403, reason: "not_owner", message: "Upload the file again." };
  const created = Date.parse(obj.meta?.timeCreated ?? "");
  if (!obj.acl && !(Date.now() - created <= UPLOAD_CLAIM_WINDOW_MS)) {
    return { ok: false, status: 400, reason: "invalid", message: "Upload the file again." };
  }

  const contentType = contentTypeOf(obj.meta);
  const size = Number(obj.meta?.size) || null;
  if (limits.contentTypes && (!contentType || !limits.contentTypes.includes(contentType))) {
    return { ok: false, status: 415, reason: "type", message: limits.typeMessage ?? "This file type is not accepted." };
  }
  if (limits.maxBytes && size && size > limits.maxBytes) {
    return { ok: false, status: 413, reason: "too_large", message: limits.sizeMessage ?? "The file is too large." };
  }

  if (!obj.acl) await setObjectAclPolicy(obj.file, { owner: userId, visibility });
  return { ok: true, data: { objectPath: path, contentType, size } };
}

/** The object at `path` exists and was claimed by `userId` (see above). */
export async function isUploadOwnedBy(path: string, userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  if (isLocalUploadPath(path)) return true;
  if (!isObjectPath(path)) return false;
  const obj = await loadObject(path);
  return !!obj && obj.acl?.owner === userId;
}

/** Type and size of an object (null when unknown or a local upload). */
export async function uploadInfo(path: string): Promise<{ contentType: string | null; size: number | null }> {
  if (isLocalUploadPath(path) || !isObjectPath(path)) return { contentType: null, size: null };
  const obj = await loadObject(path);
  return { contentType: obj ? contentTypeOf(obj.meta) : null, size: obj ? Number(obj.meta?.size) || null : null };
}

/** Error codes for routes that report a failed claim generically. */
export const UPLOAD_CODE: Record<UploadClaimFailure["reason"], string> = {
  invalid: "UPLOAD_INVALID",
  not_owner: "UPLOAD_INVALID",
  not_found: "UPLOAD_NOT_FOUND",
  type: "UPLOAD_TYPE",
  too_large: "UPLOAD_TOO_LARGE",
};
