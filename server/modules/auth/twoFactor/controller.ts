/** Two-factor authentication. */
import type { Request, Response } from "express";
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
  TRUSTED_DEVICE_TTL_MS,
  trustedDeviceCookieName,
  verifyBackupCode,
  verifyTOTPCode,
} from "../../../twoFactorAuth";

// Check if user has 2FA enabled
export async function getStatus(req: any, res: Response) {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const twoFactorAuth = await getUserTwoFactorAuth(userId);
    res.json({
      enabled: twoFactorAuth?.isEnabled || false,
      method: twoFactorAuth?.method || null,
      enabledAt: twoFactorAuth?.enabledAt || null,
    });
  } catch (error: any) {
    console.error('Error checking 2FA status:', error);
    res.status(500).json({ message: 'Failed to check 2FA status' });
  }
}

// Start 2FA enrollment - generate secret and QR code
export async function enroll(req: any, res: Response) {
  try {
    const userId = req.user?.userId;
    const userEmail = req.user?.email;

    if (!userId || !userEmail) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    // Check if 2FA is already enabled
    const existing2FA = await getUserTwoFactorAuth(userId);
    if (existing2FA?.isEnabled) {
      return res.status(400).json({ message: '2FA is already enabled' });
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
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
      success: true,
    });

    res.json({
      secret,
      qrCodeDataUrl,
      message: 'Scan QR code with your authenticator app',
    });
  } catch (error: any) {
    console.error('Error starting 2FA enrollment:', error);
    res.status(500).json({ message: 'Failed to start 2FA enrollment' });
  }
}

// Verify enrollment - confirm TOTP code and enable 2FA (rate limited)
export async function verifyEnrollment(req: any, res: Response) {
  try {
    const userId = req.user?.userId;
    const { code } = req.body;

    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    if (!code || typeof code !== 'string') {
      return res.status(400).json({ message: 'Verification code is required' });
    }

    // Get 2FA record
    const twoFactorAuth = await getUserTwoFactorAuth(userId);
    if (!twoFactorAuth || !twoFactorAuth.totpSecret) {
      return res.status(400).json({ message: '2FA enrollment not started' });
    }

    // Decrypt secret and verify code
    const secret = decrypt(twoFactorAuth.totpSecret);
    const isValid = verifyTOTPCode(secret, code);

    if (!isValid) {
      await log2FAEvent({
        userId,
        eventType: 'enrollment_verification_failed',
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
        success: false,
      });

      return res.status(400).json({ message: 'Invalid verification code' });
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
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
      success: true,
    });

    res.json({
      message: '2FA enabled successfully',
      backupCodes,
    });
  } catch (error: any) {
    console.error('Error verifying 2FA enrollment:', error);
    res.status(500).json({ message: 'Failed to verify 2FA enrollment' });
  }
}

// Verify 2FA code during login (rate limited - most critical endpoint)
export async function verifyLogin(req: Request, res: Response) {
   // Debug log
  try {
    const { userId, code, useBackupCode, trustThisDevice, pendingToken } = req.body;

    if (!userId || !code) {
      return res.status(400).json({ message: 'User ID and code are required' });
    }

    // SECURITY FIX: Verify pending session exists and is valid
    
    // The password step comes first: no pending token, no code check.
    const pendingSession = typeof pendingToken === 'string' ? getPending2FASession(pendingToken) : null;
    if (!pendingSession || pendingSession.id !== userId) {
      return res.status(401).json({ message: 'Your sign-in session has expired. Please sign in again.' });
    }
    const loginUser = await storage.getUser(userId);
    if (!loginUser || loginUser.isActive === false || loginUser.tokenVersion !== pendingSession.tokenVersion) {
      return res.status(401).json({ message: 'Your sign-in session has expired. Please sign in again.' });
    }

    // Get 2FA record
    const twoFactorAuth = await getUserTwoFactorAuth(userId);
    if (!twoFactorAuth || !twoFactorAuth.isEnabled) {
      return res.status(400).json({ message: '2FA not enabled for this user' });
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
          ipAddress: req.ip,
          userAgent: req.get('user-agent'),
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
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
        success: false,
      });

      return res.status(401).json({ message: 'Invalid verification code' });
    }

    // Trust device if requested: a random value in an httpOnly cookie, good for 30 days.
    if (trustThisDevice) {
      const value = await trustDevice({ userId, ipAddress: req.ip, userAgent: req.get('user-agent') });
      res.cookie(trustedDeviceCookieName(userId), value, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/api',
        maxAge: TRUSTED_DEVICE_TTL_MS,
      });
    }

    await log2FAEvent({
      userId,
      eventType: 'verification_success',
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
      success: true,
    });

    // Clear rate limit on successful verification to allow immediate re-authentication
    clearRateLimit(req.ip || '', userId);

    const { token, userData } = createAuthToken(tokenFieldsFor(loginUser));
    res.json({
      message: '2FA verification successful - authenticated',
      verified: true,
      token,
      user: userData,
    });
  } catch (error: any) {
    console.error('Error verifying 2FA login:', error);
    res.status(500).json({ message: 'Failed to verify 2FA' });
  }
}

// Generate new backup codes
export async function regenerateBackupCodes(req: any, res: Response) {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const twoFactorAuth = await getUserTwoFactorAuth(userId);
    if (!twoFactorAuth || !twoFactorAuth.isEnabled) {
      return res.status(400).json({ message: '2FA not enabled' });
    }

    // Generate new backup codes
    const backupCodes = generateBackupCodes(10);
    const hashedBackupCodes = await hashBackupCodes(backupCodes);

    // Update backup codes
    await storage.updateBackupCodes(userId, hashedBackupCodes);

    await log2FAEvent({
      userId,
      eventType: 'backup_codes_regenerated',
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
      success: true,
    });

    res.json({
      message: 'Backup codes regenerated successfully',
      backupCodes,
    });
  } catch (error: any) {
    console.error('Error regenerating backup codes:', error);
    res.status(500).json({ message: 'Failed to regenerate backup codes' });
  }
}

// Disable 2FA (rate limited)
export async function disable(req: any, res: Response) {
  try {
    const userId = req.user?.userId;
    const { code } = req.body;

    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    if (!code) {
      return res.status(400).json({ message: 'Verification code is required to disable 2FA' });
    }

    const twoFactorAuth = await getUserTwoFactorAuth(userId);
    if (!twoFactorAuth || !twoFactorAuth.isEnabled) {
      return res.status(400).json({ message: '2FA not enabled' });
    }

    // Verify code before disabling
    const secret = decrypt(twoFactorAuth.totpSecret!);
    const isValid = verifyTOTPCode(secret, code);

    if (!isValid) {
      await log2FAEvent({
        userId,
        eventType: 'disable_failed',
        eventDetails: 'Invalid verification code',
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
        success: false,
      });

      return res.status(401).json({ message: 'Invalid verification code' });
    }

    // Disable 2FA
    await storage.disableUserTwoFactorAuth(userId);

    await log2FAEvent({
      userId,
      eventType: 'disabled',
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
      success: true,
    });

    res.json({ message: '2FA disabled successfully' });
  } catch (error: any) {
    console.error('Error disabling 2FA:', error);
    res.status(500).json({ message: 'Failed to disable 2FA' });
  }
}

// Get 2FA audit logs
export async function getAuditLogs(req: any, res: Response) {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const logs = await getRecentAuditLogs(userId, 50);
    res.json(logs);
  } catch (error: any) {
    console.error('Error fetching 2FA audit logs:', error);
    res.status(500).json({ message: 'Failed to fetch audit logs' });
  }
}
