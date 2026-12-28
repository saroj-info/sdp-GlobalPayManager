/** Uploaded objects and static assets. */
import type { Request, Response } from "express";
import path from "path";
import { logError } from "../../lib/logger";
import { sendError } from "../../lib/result";
import { handle } from "../../middleware/errorHandler";
import { resolveInside } from "../../lib/safePath";
import { ObjectStorageService } from "../../lib/objectStorage/objectStorage";

// Serve favicon
export function getFavicon(req: Request, res: Response) {
  const faviconPath = path.join(process.cwd(), 'client', 'favicon.png');
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=86400'); // Cache for 1 day
  res.sendFile(faviconPath, (err) => {
    if (err && !res.headersSent) {
      logError('Error serving favicon', err);
      res.status(404).send('Favicon not found');
    }
  });
}

// Serve assets (videos and images) from attached_assets folder
export function getAttachedAsset(req: Request, res: Response) {
  const filename = req.params.filename;
  const filePath = resolveInside(path.join(process.cwd(), 'attached_assets'), filename);
  if (!filePath) return sendError(res, 404, { message: 'Asset file not found' });
  
  // Set appropriate content type based on file extension
  if (filename.endsWith('.mp4') || filename.endsWith('.webm') || filename.endsWith('.ogg')) {
    res.setHeader('Content-Type', 'video/mp4');
  } else if (filename.endsWith('.png')) {
    res.setHeader('Content-Type', 'image/png');
  } else if (filename.endsWith('.jpg') || filename.endsWith('.jpeg')) {
    res.setHeader('Content-Type', 'image/jpeg');
  } else if (filename.endsWith('.gif')) {
    res.setHeader('Content-Type', 'image/gif');
  } else if (filename.endsWith('.svg')) {
    res.setHeader('Content-Type', 'image/svg+xml');
  }
  
  res.sendFile(filePath, (err) => {
    if (err && !res.headersSent) {
      logError('Error serving asset file', err);
      sendError(res, 404, { message: 'Asset file not found' });
    }
  });
}

// Serve video poster image - actual frame from the video
export function getVideoPoster(req: Request, res: Response) {
  const posterPath = path.join(process.cwd(), 'attached_assets', 'video_poster.jpg');
  
  res.setHeader('Content-Type', 'image/jpeg');
  res.sendFile(posterPath, (err) => {
    if (err && !res.headersSent) {
      logError('Error serving video poster', err);
      sendError(res, 404, { message: 'Video poster not found' });
    }
  });
}

// Object storage routes for payslip files
export const createUploadUrl = handle("Failed to prepare the upload", async (req, res) => {
  const objectStorageService = new ObjectStorageService();
  const uploadURL = await objectStorageService.getObjectEntityUploadURL();
  res.json({ uploadURL });
});

export const getObject = handle("Failed to open the file", async (req, res) => {
  const userId = req.user?.id;
  const objectStorageService = new ObjectStorageService();
  const objectFile = await objectStorageService.getObjectEntityFile(
    req.path,
  );

  const canAccess = await objectStorageService.canAccessObjectEntity({
    objectFile,
    userId: userId,
    requestedPermission: 'read' as any,
  });
  if (!canAccess) {
    return res.sendStatus(403);
  }
  objectStorageService.downloadObject(objectFile, res);
});
