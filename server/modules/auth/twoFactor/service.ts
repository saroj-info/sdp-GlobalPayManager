/** Two-factor authentication. */
import { fail, ok, type Result } from "../../../lib/result";
import { createAuthToken, getPending2FASession, tokenFieldsFor } from "../../../middleware/jwtAuth";
import { clearRateLimit } from "../../../middleware/rateLimit";
import { storage } from "../../../storage";
import {
  decrypt,
  encrypt,
  generateBackupCodes,
  generateQRCode,
  generateTOTPSecret,
  getRecentAuditLogs,
  getUserTwoFactorAuth,
  hashBackupCodes,
  log2FAEvent,
  trustDevice,
  verifyBackupCode,
  verifyTOTPCode,
} from "../../../twoFactorAuth";

// Check if user has 2FA enabled
export async function getStatus({ actor }: { actor: any }): Promise<Result> {
  const userId = actor?.userId;
  if (!userId) {
    return fail(401, { message: 'Unauthorized' });
  }

  const twoFactorAuth = await getUserTwoFactorAuth(userId);
  return ok({
    enabled: twoFactorAuth?.isEnabled || false,
    method: twoFactorAuth?.method || null,
    enabledAt: twoFactorAuth?.enabledAt || null,
  });
}

// Start 2FA enrollment - generate secret and QR code
export async function enroll({ actor, ip, userAgent }: { actor: any; ip: any; userAgent: any }): Promise<Result> {
  const userId = actor?.userId;
  const userEmail = actor?.email;

  if (!userId || !userEmail) {
    return fail(401, { message: 'Unauthorized' });
  }

  // Check if 2FA is already enabled
  const existing2FA = await getUserTwoFactorAuth(userId);
  if (existing2FA?.isEnabled) {
    return fail(400, { message: '2FA is already enabled' });
  }

  // Generate TOTP secret
  const { secret, otpauthUrl } = generateTOTPSecret(userEmail);

  // Generate QR code
  const qrCodeDataUrl = await generateQRCode(otpauthUrl);

  // Store encrypted secret (but don't enable yet - requires verification)
  const encryptedSecret = encrypt(secret);

  // Upsert 2FA record
  await storage.upsertUserTwoFactorAuth({
    userId,
    method: 'totp',
    totpSecret: encryptedSecret,
    isEnabled: false,
  });

  // Log enrollment started
  await log2FAEvent({
    userId,
    eventType: 'enrollment_started',
    ipAddress: ip,
    userAgent: userAgent,
    success: true,
  });

  return ok({
    secret,
    qrCodeDataUrl,
    message: 'Scan QR code with your authenticator app',
  });
}

// Verify enrollment - confirm TOTP code and enable 2FA (rate limited)
export async function verifyEnrollment({ actor, body, ip, userAgent }: { actor: any; body: any; ip: any; userAgent: any }): Promise<Result> {
  const userId = actor?.userId;
  const { code } = body;

  if (!userId) {
    return fail(401, { message: 'Unauthorized' });
  }

  if (!code || typeof code !== 'string') {
    return fail(400, { message: 'Verification code is required' });
  }

  // Get 2FA record
  const twoFactorAuth = await getUserTwoFactorAuth(userId);
  if (!twoFactorAuth || !twoFactorAuth.totpSecret) {
    return fail(400, { message: '2FA enrollment not started' });
  }

  // Decrypt secret and verify code
  const secret = decrypt(twoFactorAuth.totpSecret);
  const isValid = verifyTOTPCode(secret, code);

  if (!isValid) {
    await log2FAEvent({
      userId,
      eventType: 'enrollment_verification_failed',
      ipAddress: ip,
      userAgent: userAgent,
      success: false,
    });

    return fail(400, { message: 'Invalid verification code' });
  }

  // Generate backup codes
  const backupCodes = generateBackupCodes(10);
  const hashedBackupCodes = await hashBackupCodes(backupCodes);

  // Enable 2FA
  await storage.enableUserTwoFactorAuth(userId, hashedBackupCodes);

  // Log enrollment completed
  await log2FAEvent({
    userId,
    eventType: 'enrollment_completed',
    ipAddress: ip,
    userAgent: userAgent,
    success: true,
  });

  return ok({
    message: '2FA enabled successfully',
    backupCodes,
  });
}

// Verify 2FA code during login (rate limited - most critical endpoint)
export async function verifyLogin({
  body,
  ip,
  userAgent,
  rememberDevice,
}: {
  body: any;
  ip: any;
  userAgent: any;
  rememberDevice: (userId: string, value: string) => void;
}): Promise<Result> {
  const { userId, code, useBackupCode, trustThisDevice, pendingToken } = body;

  if (!userId || !code) {
    return fail(400, { message: 'User ID and code are required' });
  }

  // SECURITY FIX: Verify pending session exists and is valid
  
  // The password step comes first: no pending token, no code check.
  const pendingSession = typeof pendingToken === 'string' ? getPending2FASession(pendingToken) : null;
  if (!pendingSession || pendingSession.id !== userId) {
    return fail(401, { message: 'Your sign-in session has expired. Please sign in again.' });
  }
  const loginUser = await storage.getUser(userId);
  if (!loginUser || loginUser.isActive === false || loginUser.tokenVersion !== pendingSession.tokenVersion) {
    return fail(401, { message: 'Your sign-in session has expired. Please sign in again.' });
  }

  // Get 2FA record
  const twoFactorAuth = await getUserTwoFactorAuth(userId);
  if (!twoFactorAuth || !twoFactorAuth.isEnabled) {
    return fail(400, { message: '2FA not enabled for this user' });
  }

  let isValid = false;

  if (useBackupCode) {
    // Verify backup code
    const { valid, usedIndex } = await verifyBackupCode(
      code,
      twoFactorAuth.backupCodes || []
    );

    if (valid && usedIndex !== -1) {
      isValid = true;

      // Remove used backup code
      await storage.removeUsedBackupCode(userId, usedIndex);

      await log2FAEvent({
        userId,
        eventType: 'backup_code_used',
        eventDetails: `Backup code at index ${usedIndex} used`,
        ipAddress: ip,
        userAgent: userAgent,
        success: true,
      });
    }
  } else {
    // Verify TOTP code
    const secret = decrypt(twoFactorAuth.totpSecret!);
    isValid = verifyTOTPCode(secret, code);
  }

  if (!isValid) {
    await log2FAEvent({
      userId,
      eventType: 'verification_failed',
      ipAddress: ip,
      userAgent: userAgent,
      success: false,
    });

    return fail(401, { message: 'Invalid verification code' });
  }

  // Trust device if requested: a random value in an httpOnly cookie, good for 30 days.
  if (trustThisDevice) {
    const value = await trustDevice({ userId, ipAddress: ip, userAgent: userAgent });
    rememberDevice(userId, value);
  }

  await log2FAEvent({
    userId,
    eventType: 'verification_success',
    ipAddress: ip,
    userAgent: userAgent,
    success: true,
  });

  // Clear rate limit on successful verification to allow immediate re-authentication
  clearRateLimit(ip || '', userId);

  const { token, userData } = createAuthToken(tokenFieldsFor(loginUser));
  return ok({
    message: '2FA verification successful - authenticated',
    verified: true,
    token,
    user: userData,
  });
}

// Generate new backup codes
export async function regenerateBackupCodes({ actor, ip, userAgent }: { actor: any; ip: any; userAgent: any }): Promise<Result> {
  const userId = actor?.userId;

  if (!userId) {
    return fail(401, { message: 'Unauthorized' });
  }

  const twoFactorAuth = await getUserTwoFactorAuth(userId);
  if (!twoFactorAuth || !twoFactorAuth.isEnabled) {
    return fail(400, { message: '2FA not enabled' });
  }

  // Generate new backup codes
  const backupCodes = generateBackupCodes(10);
  const hashedBackupCodes = await hashBackupCodes(backupCodes);

  // Update backup codes
  await storage.updateBackupCodes(userId, hashedBackupCodes);

  await log2FAEvent({
    userId,
    eventType: 'backup_codes_regenerated',
    ipAddress: ip,
    userAgent: userAgent,
    success: true,
  });

  return ok({
    message: 'Backup codes regenerated successfully',
    backupCodes,
  });
}

// Disable 2FA (rate limited)
export async function disable({ actor, body, ip, userAgent }: { actor: any; body: any; ip: any; userAgent: any }): Promise<Result> {
  const userId = actor?.userId;
  const { code } = body;

  if (!userId) {
    return fail(401, { message: 'Unauthorized' });
  }

  if (!code) {
    return fail(400, { message: 'Verification code is required to disable 2FA' });
  }

  const twoFactorAuth = await getUserTwoFactorAuth(userId);
  if (!twoFactorAuth || !twoFactorAuth.isEnabled) {
    return fail(400, { message: '2FA not enabled' });
  }

  // Verify code before disabling
  const secret = decrypt(twoFactorAuth.totpSecret!);
  const isValid = verifyTOTPCode(secret, code);

  if (!isValid) {
    await log2FAEvent({
      userId,
      eventType: 'disable_failed',
      eventDetails: 'Invalid verification code',
      ipAddress: ip,
      userAgent: userAgent,
      success: false,
    });

    return fail(401, { message: 'Invalid verification code' });
  }

  // Disable 2FA
  await storage.disableUserTwoFactorAuth(userId);

  await log2FAEvent({
    userId,
    eventType: 'disabled',
    ipAddress: ip,
    userAgent: userAgent,
    success: true,
  });

  return ok({ message: '2FA disabled successfully' });
}

// Get 2FA audit logs
export async function getAuditLogs({ actor }: { actor: any }): Promise<Result> {
  const userId = actor?.userId;

  if (!userId) {
    return fail(401, { message: 'Unauthorized' });
  }

  const logs = await getRecentAuditLogs(userId, 50);
  return ok(logs);
}
