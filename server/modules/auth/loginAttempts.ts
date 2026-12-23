/** Login lockout: 5 failed attempts block a sign-in name for 15 minutes. One shared counter, in memory. */
// Simple in-memory rate limiting for login attempts
export const loginAttempts = new Map<string, { count: number; lastAttempt: Date; lockedUntil?: Date }>();

export function isLoginRateLimited(key: string): { limited: boolean; remainingTime?: number } {
  const attempts = loginAttempts.get(key);
  if (!attempts) return { limited: false };

  const now = new Date();
  
  // Check if account is temporarily locked
  if (attempts.lockedUntil && now < attempts.lockedUntil) {
    const remainingMs = attempts.lockedUntil.getTime() - now.getTime();
    return { limited: true, remainingTime: Math.ceil(remainingMs / 1000) };
  }

  // Reset if last attempt was more than 15 minutes ago
  if (now.getTime() - attempts.lastAttempt.getTime() > 15 * 60 * 1000) {
    loginAttempts.delete(key);
    return { limited: false };
  }

  return { limited: false };
}

export function recordLoginAttempt(key: string, success: boolean) {
  const attempts = loginAttempts.get(key) || { count: 0, lastAttempt: new Date() };
  
  if (success) {
    // Clear rate limit on successful login
    loginAttempts.delete(key);
    return;
  }

  // Increment failed attempts
  attempts.count += 1;
  attempts.lastAttempt = new Date();

  // Lock account after 5 failed attempts for 15 minutes
  if (attempts.count >= 5) {
    attempts.lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
  }

  loginAttempts.set(key, attempts);
}
