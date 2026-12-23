/** Account security: two-factor records, password resets and ending sessions. */
import { eq, sql } from "drizzle-orm";
import { trustedDevices, users, userTwoFactorAuth, type UpsertUser, type User } from "@shared/schema";
import { db } from "../db";
import { forgetSessionState } from "../lib/sessionState";

// Two-Factor Authentication Operations
export async function upsertUserTwoFactorAuth(data: { userId: string; method: string; totpSecret: string; isEnabled: boolean }): Promise<any> {
  const [result] = await db
    .insert(userTwoFactorAuth)
    .values({
      userId: data.userId,
      method: data.method,
      totpSecret: data.totpSecret,
      isEnabled: data.isEnabled,
    })
    .onConflictDoUpdate({
      target: userTwoFactorAuth.userId,
      set: {
        method: data.method,
        totpSecret: data.totpSecret,
        isEnabled: data.isEnabled,
        updatedAt: new Date(),
      },
    })
    .returning();
  return result;
}

export async function enableUserTwoFactorAuth(userId: string, hashedBackupCodes: string[]): Promise<any> {
  const [result] = await db
    .update(userTwoFactorAuth)
    .set({
      isEnabled: true,
      enabledAt: new Date(),
      backupCodes: hashedBackupCodes,
      updatedAt: new Date(),
    })
    .where(eq(userTwoFactorAuth.userId, userId))
    .returning();
  return result;
}

export async function disableUserTwoFactorAuth(userId: string): Promise<any> {
  const [result] = await db
    .update(userTwoFactorAuth)
    .set({
      isEnabled: false,
      totpSecret: null,
      backupCodes: null,
      updatedAt: new Date(),
    })
    .where(eq(userTwoFactorAuth.userId, userId))
    .returning();
  return result;
}

export async function updateBackupCodes(userId: string, hashedBackupCodes: string[]): Promise<any> {
  const [result] = await db
    .update(userTwoFactorAuth)
    .set({
      backupCodes: hashedBackupCodes,
      updatedAt: new Date(),
    })
    .where(eq(userTwoFactorAuth.userId, userId))
    .returning();
  return result;
}

export async function removeUsedBackupCode(userId: string, usedIndex: number): Promise<any> {
  // Get current 2FA record
  const [current] = await db
    .select()
    .from(userTwoFactorAuth)
    .where(eq(userTwoFactorAuth.userId, userId));

  if (!current || !current.backupCodes) {
    return null;
  }

  // Remove the used backup code
  const updatedBackupCodes = current.backupCodes.filter((_, index) => index !== usedIndex);

  // Update with remaining codes
  const [result] = await db
    .update(userTwoFactorAuth)
    .set({
      backupCodes: updatedBackupCodes,
      updatedAt: new Date(),
    })
    .where(eq(userTwoFactorAuth.userId, userId))
    .returning();
  return result;
}

// Password Reset Operations
export async function getUserByPasswordResetToken(token: string): Promise<User | undefined> {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.passwordResetToken, token));
  return user;
}

export async function createPasswordResetToken(userId: string, token: string, expiresAt: Date): Promise<void> {
  // Block super admin from password reset - their password is managed via SUPER_ADMIN_PASSWORD secret
  if (userId === 'test-user-sdpultimateadmin' || userId === 'sdpultimateadmin') {
    console.log('Password reset token creation blocked for super admin user');
    return; // Silently ignore - request endpoint handles the user-facing message
  }
  
  await db
    .update(users)
    .set({
      passwordResetToken: token,
      passwordResetExpiresAt: expiresAt,
      passwordResetRequestedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));
}

export async function resetPassword(token: string, newPasswordHash: string): Promise<boolean> {
  // Check if token exists and is valid
  const user = await getUserByPasswordResetToken(token);
  
  if (!user || !user.passwordResetExpiresAt) {
    return false;
  }

  // Block super admin from password reset - their password is managed via SUPER_ADMIN_PASSWORD secret
  if (user.id === 'test-user-sdpultimateadmin' || user.id === 'sdpultimateadmin') {
    console.log('Password reset blocked for super admin user');
    return false;
  }

  // Check if token has expired
  if (user.passwordResetExpiresAt < new Date()) {
    return false;
  }

  // Update password and clear reset token
  await db
    .update(users)
    .set({
      passwordHash: newPasswordHash,
      passwordResetToken: null,
      passwordResetExpiresAt: null,
      passwordResetRequestedAt: null,
      tokenVersion: sql`${users.tokenVersion} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(users.id, user.id));
  await endTrustedDevices(user.id);

  return true;
}

export async function clearPasswordResetToken(userId: string): Promise<void> {
  await db
    .update(users)
    .set({
      passwordResetToken: null,
      passwordResetExpiresAt: null,
      passwordResetRequestedAt: null,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));
}

/** A new password ends every session and trusted device of the user. */
export async function updatePasswordHash(userId: string, newPasswordHash: string): Promise<User> {
  const user = await updateUserAndEndSessions(userId, { passwordHash: newPasswordHash });
  await endTrustedDevices(userId);
  return user;
}

/** For changes to role, scope, status, login email or password. Returns the updated row. */
export async function updateUserAndEndSessions(userId: string, updates: Partial<UpsertUser>): Promise<User> {
  const [user] = await db
    .update(users)
    .set({ ...updates, tokenVersion: sql`${users.tokenVersion} + 1`, updatedAt: new Date() })
    .where(eq(users.id, userId))
    .returning();
  forgetSessionState(userId);
  return user;
}

async function endTrustedDevices(userId: string): Promise<void> {
  await db.delete(trustedDevices).where(eq(trustedDevices.userId, userId));
  forgetSessionState(userId);
}

export async function getUserByPendingEmailToken(tokenHash: string): Promise<User | undefined> {
  const [user] = await db.select().from(users).where(eq(users.pendingEmailTokenHash, tokenHash));
  return user;
}
