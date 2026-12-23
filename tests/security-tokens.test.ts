/** Sessions, links, encryption, escaping, redirects, CORS and error text. Run: npm test */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import { sanitizeRedirect } from "../client/src/features/auth/lib/safeRedirect";
import { clientErrorMessage, pgErrorCode } from "../server/lib/dbError";
import { isOriginAllowed } from "../server/lib/httpSecurity";
import { containsPattern } from "../server/lib/like";
import { isSessionCurrent } from "../server/lib/sessionState";
import { SIGNING_LINK_TTL_MS, isSigningLinkLive, isSigningTokenShape, storedSigningToken } from "../server/lib/signingToken";
import { hashToken, newToken } from "../server/lib/tokens";
import { createTotpCipher } from "../server/lib/totpCrypto";
import { escapeHtml, safeHttpsUrl } from "../shared/escapeHtml";

test("a session ends when the version changes or the user is deactivated", () => {
  assert.equal(isSessionCurrent(2, { tokenVersion: 2, isActive: true }), true);
  assert.equal(isSessionCurrent(1, { tokenVersion: 2, isActive: true }), false);
  assert.equal(isSessionCurrent(2, { tokenVersion: 2, isActive: false }), false);
  assert.equal(isSessionCurrent(undefined, { tokenVersion: 0, isActive: true }), false);
  assert.equal(isSessionCurrent(0, null), false);
});

test("signing links are stored hashed and expire", () => {
  const raw = newToken();
  assert.match(raw, /^[0-9a-f]{64}$/);
  assert.equal(storedSigningToken(raw), `sha256:${hashToken(raw)}`);
  assert.equal(isSigningTokenShape(raw), true);
  assert.equal(isSigningTokenShape(storedSigningToken(raw)), false);
  const now = new Date("2026-12-23T00:00:00Z");
  assert.equal(isSigningLinkLive({ signingTokenExpiresAt: new Date(+now + 1) }, now), true);
  assert.equal(isSigningLinkLive({ signingTokenExpiresAt: now, emailSentAt: now }, now), false);
  assert.equal(isSigningLinkLive({ emailSentAt: new Date(+now - SIGNING_LINK_TTL_MS + 1) }, now), true);
  assert.equal(isSigningLinkLive({ emailSentAt: new Date(+now - SIGNING_LINK_TTL_MS) }, now), false);
  assert.equal(isSigningLinkLive({}, now), false);
});

test("TOTP secrets: new values detect tampering, old values still decrypt", () => {
  const key = "0123456789abcdef0123456789abcdef-extra";
  const { encrypt, decrypt } = createTotpCipher(key);
  const value = encrypt("JBSWY3DPEHPK3PXP");
  assert.match(value, /^v2:/);
  assert.equal(decrypt(value), "JBSWY3DPEHPK3PXP");
  const last = value.slice(-1) === "0" ? "1" : "0";
  assert.throws(() => decrypt(value.slice(0, -1) + last));
  assert.throws(() => createTotpCipher("another-key-another-key-another-key").decrypt(value));

  const iv = crypto.randomBytes(16);
  const cbc = crypto.createCipheriv("aes-256-cbc", Buffer.from(key.slice(0, 32)), iv);
  assert.equal(decrypt(`${iv.toString("hex")}:${cbc.update("OLDSECRET", "utf8", "hex")}${cbc.final("hex")}`), "OLDSECRET");
});

test("escapeHtml and safeHttpsUrl", () => {
  assert.equal(escapeHtml(`<img src=x onerror="a('b')">&`), "&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;");
  assert.equal(escapeHtml(null), "");
  assert.equal(escapeHtml(0), "0");
  assert.equal(safeHttpsUrl("https://pay.example/x"), "https://pay.example/x");
  for (const bad of ["javascript:alert(1)", "http://x.y", "//x.y", "", null]) assert.equal(safeHttpsUrl(bad), null, String(bad));
});

test("after login only a path on this site is followed", () => {
  const origin = "https://app.example";
  assert.equal(sanitizeRedirect("/timesheets?open=1#x", origin), "/timesheets?open=1#x");
  for (const bad of ["//evil.com", "/\\evil.com", "/\t/evil.com", "/\n/evil.com", "https://evil.com", "javascript:alert(1)", "/x/..//evil.com", "/login?redirect=/x", "", null]) {
    assert.equal(sanitizeRedirect(bad, origin), null, JSON.stringify(bad));
  }
});

test("CORS: the app's own addresses, and localhost only in development", () => {
  const env = { NODE_ENV: "production", FRONTEND_URL: "https://app.example/", REPLIT_DOMAINS: "a.replit.app, b.replit.app" } as any;
  for (const ok of ["https://app.example", "https://a.replit.app", "https://b.replit.app"]) assert.equal(isOriginAllowed(ok, env), true, ok);
  for (const bad of ["https://evil.example", "http://app.example", "https://app.example.evil.com", "http://localhost:3000", "null"]) assert.equal(isOriginAllowed(bad, env), false, bad);
  assert.equal(isOriginAllowed("http://localhost:3000", { NODE_ENV: "development" } as any), true);
  assert.equal(isOriginAllowed("http://localhost.evil.com", { NODE_ENV: "development" } as any), false);
});

test("database errors are recognised through Drizzle's wrapper and never shown", () => {
  const wrapped = Object.assign(new Error("Failed query: select secret"), { cause: { code: "23505" } });
  assert.equal(pgErrorCode(wrapped), "23505");
  assert.equal(pgErrorCode({ code: "23503" }), "23503");
  assert.equal(clientErrorMessage(wrapped, "Could not save"), "Could not save");
  assert.equal(clientErrorMessage(Object.assign(new Error("duplicate key"), { code: "23505" }), "Could not save"), "Could not save");
  assert.equal(clientErrorMessage(new Error("Pick a worker"), "Could not save"), "Pick a worker");
  assert.equal(clientErrorMessage(undefined, "Could not save"), "Could not save");
});

test("search text is matched literally", () => {
  assert.equal(containsPattern("ann"), "%ann%");
  assert.equal(containsPattern("50%_\\"), "%50\\%\\_\\\\%");
});
