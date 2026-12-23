/** Files attached to a timesheet. */
import type { Response } from "express";
import { storage } from "../../../storage";
import { claimUploadedObject, DOCUMENT_LIMITS, UPLOAD_CODE } from "../../../uploadClaims";
import { resolveTimesheetAccess } from "../authorize";

// Timesheet attachment routes
export async function addAttachment(req: any, res: Response) {
  try {
    const { id: timesheetId } = req.params;
    const userId = req.user?.id;
    const { fileName, fileUrl, fileSize, mimeType } = req.body;
    
    // Validate required fields
    if (!fileName || !fileUrl) {
      return res.status(400).json({ message: "fileName and fileUrl are required" });
    }
    
    // Get the timesheet to verify access
    const timesheet = await storage.getTimesheetById(timesheetId);
    if (!timesheet) {
      return res.status(404).json({ message: "Timesheet not found" });
    }
    
    const access = await resolveTimesheetAccess(req.user, timesheet, 'manage');
    if (!access.allowed) return res.status(access.status).json({ message: access.message });

    // The timesheet dialog only records the file's name (`local://<name>`);
    // a real path must be a file this user uploaded.
    let storedUrl = String(fileUrl);
    if (!storedUrl.startsWith('local://')) {
      const claimed = await claimUploadedObject(userId, storedUrl, DOCUMENT_LIMITS);
      if (!claimed.ok) return res.status(claimed.status).json({ message: claimed.message, code: UPLOAD_CODE[claimed.reason] });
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
    
    res.json(attachment);
  } catch (error: any) {
    console.error("Error creating timesheet attachment:", error);
    res.status(400).json({ message: "Failed to create timesheet attachment" });
  }
}

export async function listAttachments(req: any, res: Response) {
  try {
    const { id: timesheetId } = req.params;
    
    // Get the timesheet to verify access
    const timesheet = await storage.getTimesheetById(timesheetId);
    if (!timesheet) {
      return res.status(404).json({ message: "Timesheet not found" });
    }
    
    const access = await resolveTimesheetAccess(req.user, timesheet, 'read');
    if (!access.allowed) return res.status(access.status).json({ message: access.message });

    const attachments = await storage.getTimesheetAttachments(timesheetId);
    res.json(attachments);
  } catch (error: any) {
    console.error("Error fetching timesheet attachments:", error);
    res.status(500).json({ message: "Failed to fetch timesheet attachments" });
  }
}

export async function deleteAttachment(req: any, res: Response) {
  try {
    const { timesheetId, attachmentId } = req.params;
    
    // Get the timesheet to verify access
    const timesheet = await storage.getTimesheetById(timesheetId);
    if (!timesheet) {
      return res.status(404).json({ message: "Timesheet not found" });
    }
    
    const access = await resolveTimesheetAccess(req.user, timesheet, 'manage');
    if (!access.allowed) return res.status(access.status).json({ message: access.message });

    const attachments = await storage.getTimesheetAttachments(timesheetId);
    if (!attachments.some((a) => a.id === attachmentId)) {
      return res.status(404).json({ message: "Attachment not found on this timesheet" });
    }
    await storage.deleteTimesheetAttachment(attachmentId);
    res.json({ message: "Attachment deleted successfully" });
  } catch (error: any) {
    console.error("Error deleting timesheet attachment:", error);
    res.status(400).json({ message: "Failed to delete timesheet attachment" });
  }
}
