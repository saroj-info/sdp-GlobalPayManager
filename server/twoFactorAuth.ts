import { TOTP, Secret } from 'otpauth';
import QRCode from 'qrcode';
import crypto from 'crypto';
import bcrypt from 'bcrypt';
import { db } from './db';
import { createTotpCipher } from './lib/totpCrypto';
import { hashToken, newToken } from './lib/tokens';
import { userTwoFactorAuth, twoFactorAuditLog, trustedDevices } from '@shared/schema';
import { eq, and, desc, gt } from 'drizzle-orm';

// SECURITY: Encryption key MUST be set in environment variables
// Fail immediately if not provided - no insecure fallback
if (!process.env.TOTP_ENCRYPTION_KEY) {
  throw new Error(
    'CRITICAL SECURITY ERROR: TOTP_ENCRYPTION_KEY environment variable is not set!\n' +
    'This key is required for encrypting 2FA secrets.\n' +
    'Generate a secure 32-byte key and set it in Replit Secrets:\n' +
    '  Example: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'base64\'))"'
  );
}

if (process.env.TOTP_ENCRYPTION_KEY.length < 32) {
  throw new Error(
    'CRITICAL SECURITY ERROR: TOTP_ENCRYPTION_KEY must be at least 32 characters long for AES-256 encryption!'
  );
}

export const { encrypt, decrypt } = createTotpCipher(process.env.TOTP_ENCRYPTION_KEY);

/**
 * Generate a new TOTP secret for a user
 */
export function generateTOTPSecret(userEmail: string, issuer: string = 'SDP Global Pay'): {
  secret: string;
  otpauthUrl: string;
} {
  const secret = new Secret({ size: 20 }); // 160 bits
  const totp = new TOTP({
    issuer,
    label: userEmail,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret,
  });

  return {
    secret: secret.base32,
    otpauthUrl: totp.toString(),
  };
}

/**
 * Generate QR code as data URL for enrollment
 */
export async function generateQRCode(otpauthUrl: string): Promise<string> {
  try {
    return await QRCode.toDataURL(otpauthUrl);
  } catch (error) {
    console.error('Error generating QR code:', error);
    throw new Error('Failed to generate QR code');
  }
}

/**
 * Verify TOTP code with time window tolerance.
 *
 * Default window is 2 (±60 s / 150 s total accepted range). Widened from
 * the industry-common `1` (±30 s) because real-world clock skew between
 * user phones and our server routinely exceeds 30 s — cloud VMs drift
 * between NTP syncs, phones drift after airplane mode / power saving,
 * etc. The user-visible symptom of a too-narrow window is exactly what
 * we saw: "the same code fails once, then works when I re-submit a few
 * seconds later" — the phone's slot advances into the server's ±window
 * only after a beat.
 *
 * A code stolen and replayed within 60 s of expiry is a threat that's
 * already open with `window: 1`, so we're not meaningfully weakening
 * security by going to 2. Google's own docs recommend 1-2 slots.
 */
export function verifyTOTPCode(secret: string, token: string, window: number = 2): boolean {
  try {
    const totp = new TOTP({
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret: Secret.fromBase32(secret),
    });

    // Verify with window tolerance
    const delta = totp.validate({ token, window });
    if (delta === null) {
      // Diagnostic: if we're consistently rejecting valid-looking codes
      // (6 digits) the underlying cause is almost always clock skew, not
      // a wrong code. This log lets us confirm.
      if (/^\d{6}$/.test(token)) {
        console.warn('[TOTP] validation failed for a well-formed 6-digit code — likely clock skew. window=' + window);
      }
      return false;
    }
    return true;
  } catch (error) {
    console.error('Error verifying TOTP code:', error);
    return false;
  }
}

/**
 * Generate cryptographically secure backup codes
 */
export function generateBackupCodes(count: number = 10): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    // 64 random bits, shown as XXXX-XXXX-XXXX-XXXX
    const code = crypto.randomBytes(8).toString('hex').toUpperCase();
    codes.push(code.match(/.{4}/g)!.join('-'));
  }
  return codes;
}

/**
 * Hash backup codes for secure storage
 */
export async function hashBackupCodes(codes: string[]): Promise<string[]> {
  const saltRounds = 12;
  const hashedCodes = await Promise.all(
    codes.map((code) => bcrypt.hash(code, saltRounds))
  );
  return hashedCodes;
}

/**
 * Verify a backup code against hashed codes
 */
export async function verifyBackupCode(
  code: string,
  hashedCodes: string[]
): Promise<{ valid: boolean; usedIndex: number }> {
  // Dashes and spaces are optional when typing. Codes made at enrolment were hashed with their
  // dashes, codes from an SDP invite without them (and those hashes were also encrypted).
  const plain = String(code).replace(/[^0-9a-z]/gi, '').toUpperCase();
  if (plain.length !== 8 && plain.length !== 16) return { valid: false, usedIndex: -1 };
  const dashed = plain.match(/.{4}/g)!.join('-');
  const forms = plain.length === 8 ? [dashed, plain] : [dashed];
  for (let i = 0; i < hashedCodes.length; i++) {
    const hash = hashedCodes[i].startsWith('$2') ? hashedCodes[i] : decrypt(hashedCodes[i]);
    for (const form of forms) {
      if (await bcrypt.compare(form, hash)) return { valid: true, usedIndex: i };
    }
  }
  return { valid: false, usedIndex: -1 };
}

/**
 * Log 2FA audit event
 */
export async function log2FAEvent(params: {
  userId: string;
  eventType: string;
  eventDetails?: string;
  ipAddress?: string;
  userAgent?: string;
  deviceFingerprint?: string;
  success: boolean;
}): Promise<void> {
  try {
    await db.insert(twoFactorAuditLog).values({
      id: crypto.randomUUID(),
      userId: params.userId,
      eventType: params.eventType,
      eventDetails: params.eventDetails,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      deviceFingerprint: params.deviceFingerprint,
      success: params.success,
    });
  } catch (error) {
    console.error('Error logging 2FA event:', error);
  }
}

/**
 * Get user's 2FA settings
 */
export async function getUserTwoFactorAuth(userId: string) {
  const [twoFactorAuth] = await db
    .select()
    .from(userTwoFactorAuth)
    .where(eq(userTwoFactorAuth.userId, userId));
  
  return twoFactorAuth || null;
}

/**
 * Check if user has 2FA enabled
 */
export async function is2FAEnabled(userId: string): Promise<boolean> {
  const twoFactorAuth = await getUserTwoFactorAuth(userId);
  return twoFactorAuth?.isEnabled || false;
}

/** "Trust this device" lasts this long, on this browser only. */
export const TRUSTED_DEVICE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** One cookie per account, so two people can trust the same browser. */
export function trustedDeviceCookieName(userId: string): string {
  return `sdp_td_${hashToken(userId).slice(0, 16)}`;
}

/** Is the browser holding this cookie value trusted for the user, and not expired? */
export async function isDeviceTrusted(userId: string, cookieValue: unknown): Promise<boolean> {
  if (typeof cookieValue !== 'string' || !/^[0-9a-f]{64}$/.test(cookieValue)) return false;
  const [device] = await db
    .update(trustedDevices)
    .set({ lastUsedAt: new Date() })
    .where(
      and(
        eq(trustedDevices.userId, userId),
        eq(trustedDevices.deviceFingerprint, hashToken(cookieValue)),
        eq(trustedDevices.isTrusted, true),
        gt(trustedDevices.expiresAt, new Date()),
      )
    )
    .returning({ id: trustedDevices.id });
  return !!device;
}

/** Records a trusted browser and returns the value for its cookie; only the hash is stored. */
export async function trustDevice(params: {
  userId: string;
  ipAddress?: string;
  userAgent?: string;
}): Promise<string> {
  const value = newToken();
  await db.insert(trustedDevices).values({
    userId: params.userId,
    deviceFingerprint: hashToken(value),
    expiresAt: new Date(Date.now() + TRUSTED_DEVICE_TTL_MS),
    ipAddress: params.ipAddress,
    userAgent: params.userAgent,
    isTrusted: true,
    lastUsedAt: new Date(),
  });
  return value;
}

/**
 * Get recent 2FA audit logs for a user
 */
export async function getRecentAuditLogs(userId: string, limit: number = 20) {
  return await db
    .select()
    .from(twoFactorAuditLog)
    .where(eq(twoFactorAuditLog.userId, userId))
    .orderBy(desc(twoFactorAuditLog.createdAt))
    .limit(limit);
}
