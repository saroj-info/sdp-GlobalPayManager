/** Uploaded objects and static assets. */
import type { Request, Response } from "express";
import path from "path";
import { resolveInside } from "../../lib/safePath";
import { ObjectNotFoundError, ObjectStorageService } from "../../objectStorage";

// Serve favicon
export function getFavicon(req: Request, res: Response) {
  const faviconPath = path.join(process.cwd(), 'client', 'favicon.png');
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=86400'); // Cache for 1 day
  res.sendFile(faviconPath, (err) => {
    if (err && !res.headersSent) {
      console.error('Error serving favicon:', err);
      res.status(404).send('Favicon not found');
    }
  });
}

// Serve assets (videos and images) from attached_assets folder
export function getAttachedAsset(req: Request, res: Response) {
  const filename = req.params.filename;
  const filePath = resolveInside(path.join(process.cwd(), 'attached_assets'), filename);
  if (!filePath) return res.status(404).json({ error: 'Asset file not found' });
  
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
      console.error('Error serving asset file:', err);
      res.status(404).json({ error: 'Asset file not found' });
    }
  });
}

// Serve video poster image - actual frame from the video
export function getVideoPoster(req: Request, res: Response) {
  const posterPath = path.join(process.cwd(), 'attached_assets', 'video_poster.jpg');
  
  res.setHeader('Content-Type', 'image/jpeg');
  res.sendFile(posterPath, (err) => {
    if (err && !res.headersSent) {
      console.error('Error serving video poster:', err);
      res.status(404).json({ error: 'Video poster not found' });
    }
  });
}

// Object storage routes for payslip files
export async function createUploadUrl(req: Request, res: Response) {
  const objectStorageService = new ObjectStorageService();
  const uploadURL = await objectStorageService.getObjectEntityUploadURL();
  res.json({ uploadURL });
}

export async function getObject(req: Request, res: Response) {
  const userId = req.user?.id;
  const objectStorageService = new ObjectStorageService();
  try {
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
  } catch (error: any) {
    console.error("Error checking object access:", error);
    if (error instanceof ObjectNotFoundError) {
      return res.sendStatus(404);
    }
    return res.sendStatus(500);
  }
}
