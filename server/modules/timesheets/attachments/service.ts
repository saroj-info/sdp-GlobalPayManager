/** Files attached to a timesheet. */
import { fail, ok, type Result } from "../../../lib/result";
import { storage } from "../../../storage";
import { claimUploadedObject, DOCUMENT_LIMITS, UPLOAD_CODE } from "../../../lib/objectStorage/uploadClaims";
import { resolveTimesheetAccess } from "../authorize";

// Timesheet attachment routes
export async function addAttachment({ params, actor, body }: { params: Record<string, string>; actor: any; body: any }): Promise<Result> {
  const { id: timesheetId } = params;
  const userId = actor?.id;
  const { fileName, fileUrl, fileSize, mimeType } = body;
  
  // Validate required fields
  if (!fileName || !fileUrl) {
    return fail(400, { message: "fileName and fileUrl are required" });
  }
  
  // Get the timesheet to verify access
  const timesheet = await storage.getTimesheetById(timesheetId);
  if (!timesheet) {
    return fail(404, { message: "Timesheet not found" });
  }
  
  const access = await resolveTimesheetAccess(actor, timesheet, 'manage');
  if (!access.allowed) return fail(access.status, { message: access.message });

  // The timesheet dialog only records the file's name (`local://<name>`);
  // a real path must be a file this user uploaded.
  let storedUrl = String(fileUrl);
  if (!storedUrl.startsWith('local://')) {
    const claimed = await claimUploadedObject(userId, storedUrl, DOCUMENT_LIMITS);
    if (!claimed.ok) return fail(claimed.status, { message: claimed.message, code: UPLOAD_CODE[claimed.reason] });
    storedUrl = claimed.data.objectPath;
  }

  const attachment = await storage.createTimesheetAttachment({
    timesheetId,
    fileName,
    fileUrl: storedUrl,
    fileSize,
    mimeType,
    uploadedBy: userId,
  });
  
  return ok(attachment);
}

export async function listAttachments({ params, actor }: { params: Record<string, string>; actor: any }): Promise<Result> {
  const { id: timesheetId } = params;
  
  // Get the timesheet to verify access
  const timesheet = await storage.getTimesheetById(timesheetId);
  if (!timesheet) {
    return fail(404, { message: "Timesheet not found" });
  }
  
  const access = await resolveTimesheetAccess(actor, timesheet, 'read');
  if (!access.allowed) return fail(access.status, { message: access.message });

  const attachments = await storage.getTimesheetAttachments(timesheetId);
  return ok(attachments);
}

export async function deleteAttachment({ params, actor }: { params: Record<string, string>; actor: any }): Promise<Result> {
  const { timesheetId, attachmentId } = params;
  
  // Get the timesheet to verify access
  const timesheet = await storage.getTimesheetById(timesheetId);
  if (!timesheet) {
    return fail(404, { message: "Timesheet not found" });
  }
  
  const access = await resolveTimesheetAccess(actor, timesheet, 'manage');
  if (!access.allowed) return fail(access.status, { message: access.message });

  const attachments = await storage.getTimesheetAttachments(timesheetId);
  if (!attachments.some((a) => a.id === attachmentId)) {
    return fail(404, { message: "Attachment not found on this timesheet" });
  }
  await storage.deleteTimesheetAttachment(attachmentId);
  return ok({ message: "Attachment deleted successfully" });
}
