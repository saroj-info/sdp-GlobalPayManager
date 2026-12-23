/**
 * Where to go after login. Accepts only a path on this site: browsers strip tabs and newlines
 * from URLs and read "\" as "/", so "/\t/evil.com" would otherwise leave the site.
 */
export function sanitizeRedirect(raw: string | null, origin: string = window.location.origin): string | null {
  if (!raw || !raw.startsWith("/")) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return null;
  try {
    const url = new URL(raw, origin);
    if (url.origin !== origin) return null;
    const path = url.pathname + url.search + url.hash;
    if (path.startsWith("//") || url.pathname.startsWith("/login")) return null;
    return path;
  } catch {
    return null;
  }
}
