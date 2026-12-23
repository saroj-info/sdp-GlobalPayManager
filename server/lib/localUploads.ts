/**
 * Signed `/api/dev-uploads/…` URLs for the on-disk storage fallback
 * (USE_LOCAL_OBJECT_STORAGE=true), so a stored path alone opens nothing.
 */
import crypto from "crypto";

const PREFIX = "/api/dev-uploads/";
/** Per process on purpose: links live 15 minutes at most. */
const SECRET = crypto.randomBytes(32);

function signature(objectPath: string, method: string, expires: string): string {
  return crypto.createHmac("sha256", SECRET).update(`${method}\n${expires}\n${objectPath}`).digest("hex");
}

/** `objectPath` is `<bucket>/<object name>`, not URL-encoded. */
export function signLocalUploadURL(objectPath: string, method: string, ttlSec: number): string {
  const [bucket, ...rest] = objectPath.split("/");
  const expires = String(Date.now() + ttlSec * 1000);
  const sig = signature(objectPath, method, expires);
  return `${PREFIX}${encodeURIComponent(bucket)}/${encodeURIComponent(rest.join("/"))}?method=${method}&expires=${expires}&sig=${sig}`;
}

/** `<bucket>/<object name>` of a stored local path or URL, or null. */
export function localObjectPath(url: string): string | null {
  const clean = url.split("?")[0];
  if (!clean.startsWith(PREFIX)) return null;
  try {
    const decoded = decodeURIComponent(clean.slice(PREFIX.length));
    return decoded && !decoded.split("/").includes("..") ? decoded : null;
  } catch {
    return null;
  }
}

export function verifyLocalUpload(objectPath: string, method: string, query: Record<string, unknown>): boolean {
  const { expires, sig } = query;
  if (typeof expires !== "string" || typeof sig !== "string" || !(Number(expires) > Date.now())) return false;
  const expected = Buffer.from(signature(objectPath, method, expires));
  const given = Buffer.from(sig);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

/** Type from the first bytes; anything unknown is only ever downloaded. */
export function sniffContentType(head: Buffer): string | null {
  if (head.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "image/jpeg";
  if (head.subarray(0, 4).toString("latin1") === "RIFF" && head.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}
