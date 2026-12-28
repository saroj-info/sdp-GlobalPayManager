/**
 * Local-only object storage fallback, active when USE_LOCAL_OBJECT_STORAGE=true.
 * Mirrors the Replit sidecar's signed-URL flow but writes to ./uploads/ on disk,
 * so uploads work outside the Replit runtime. Never active in production.
 */
import express, { type Express } from "express";
import { promises as fsp, createReadStream, existsSync, mkdirSync, statSync } from "fs";
import path from "path";
import { logError } from "../../lib/logger";
import { sendError } from "../../lib/result";
import { localObjectPath, sniffContentType, verifyLocalUpload } from "../../lib/localUploads";
import { resolveInside } from "../../lib/safePath";

export function registerDevUploadRoutes(app: Express): void {
  if (process.env.USE_LOCAL_OBJECT_STORAGE !== 'true') return;

  const UPLOAD_ROOT = path.resolve(process.cwd(), 'uploads');
  if (!existsSync(UPLOAD_ROOT)) mkdirSync(UPLOAD_ROOT, { recursive: true });

  // Only a URL this server signed for that method opens a file.
  const signedLocalPath = (req: any, method: 'PUT' | 'GET'): string | null => {
    const objectPath = localObjectPath(req.originalUrl);
    if (!objectPath || !verifyLocalUpload(objectPath, method, req.query)) return null;
    return resolveInside(UPLOAD_ROOT, objectPath);
  };

  // PUT — raw body, write to disk. Accept any content type up to 25MB.
  app.put(
    '/api/dev-uploads/*',
    express.raw({ type: '*/*', limit: '25mb' }),
    async (req: any, res) => {
      try {
        const filePath = signedLocalPath(req, 'PUT');
        if (!filePath) return sendError(res, 403, { message: 'Invalid or expired upload link' });
        await fsp.mkdir(path.dirname(filePath), { recursive: true });
        await fsp.writeFile(filePath, req.body);
        return res.status(200).json({ ok: true });
      } catch (err: any) {
        logError('[dev-uploads] write failed', err);
        return sendError(res, 500, { message: 'Failed to save upload' });
      }
    },
  );

  // GET — stream the file back.
  app.get('/api/dev-uploads/*', async (req: any, res) => {
    try {
      const filePath = signedLocalPath(req, 'GET');
      if (!filePath) return sendError(res, 403, { message: 'Invalid or expired link' });
      if (!existsSync(filePath)) {
        return sendError(res, 404, { message: 'Not found' });
      }
      const stat = statSync(filePath);
      const handle = await fsp.open(filePath, 'r');
      const head = Buffer.alloc(16);
      await handle.read(head, 0, 16, 0).finally(() => handle.close());
      const type = sniffContentType(head);
      res.setHeader('Content-Type', type ?? 'application/octet-stream');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (!type) res.setHeader('Content-Disposition', 'attachment');
      res.setHeader('Content-Length', String(stat.size));
      createReadStream(filePath).pipe(res);
    } catch (err: any) {
      logError('[dev-uploads] read failed', err);
      return sendError(res, 500, { message: 'Failed to read upload' });
    }
  });

  console.log(`[dev-uploads] Local object-storage fallback enabled; files at ${UPLOAD_ROOT}`);
}
