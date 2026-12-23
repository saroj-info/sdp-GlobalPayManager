/**
 * Ends sessions early. A JWT is valid for 24 h by itself, so every request also checks two
 * columns of the user's row: `isActive`, and `tokenVersion`, which goes up when the password,
 * login email, role, scope or status changes. Cached for 30 s per process, so a revoked
 * session on another process ends within that time.
 */
import { eq } from "drizzle-orm";
import { users } from "@shared/schema";
import { db } from "../db";

export interface SessionState {
  tokenVersion: number;
  isActive: boolean;
}

const TTL_MS = 30_000;
const MAX_ENTRIES = 5_000;
const cache = new Map<string, { state: SessionState | null; expires: number }>();

/** Pure rule: is a token issued at `tokenVersion` still good for this user? */
export function isSessionCurrent(tokenVersion: number | undefined, state: SessionState | null): boolean {
  return !!state && state.isActive && tokenVersion === state.tokenVersion;
}

export async function getSessionState(userId: string): Promise<SessionState | null> {
  const hit = cache.get(userId);
  if (hit && hit.expires > Date.now()) return hit.state;
  const [row] = await db
    .select({ tokenVersion: users.tokenVersion, isActive: users.isActive })
    .from(users)
    .where(eq(users.id, userId));
  const state = row ? { tokenVersion: row.tokenVersion, isActive: row.isActive !== false } : null;
  if (cache.size >= MAX_ENTRIES) cache.clear();
  cache.set(userId, { state, expires: Date.now() + TTL_MS });
  return state;
}

/** Call after any write that changes `tokenVersion` or `isActive`. */
export function forgetSessionState(userId: string): void {
  cache.delete(userId);
}
