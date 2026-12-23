/**
 * What of a `users` row may leave the server. Password hashes, reset and
 * verification tokens never do. Every response that carries a user goes
 * through one of these two helpers.
 */
import type { User } from "@shared/schema";

export const SECRET_USER_FIELDS = [
  "passwordHash",
  "passwordResetToken",
  "passwordResetExpiresAt",
  "passwordResetRequestedAt",
  "emailVerificationToken",
  "emailVerificationExpiresAt",
  "tokenVersion",
  "pendingEmailTokenHash",
  "pendingEmailExpiresAt",
] as const;

export type PublicUser = Omit<User, (typeof SECRET_USER_FIELDS)[number]>;

/** The row without its secret columns; extra (joined) keys are kept. */
export function toPublicUser<T extends Partial<User>>(user: T): Omit<T, (typeof SECRET_USER_FIELDS)[number]> {
  const copy: any = { ...user };
  for (const key of SECRET_USER_FIELDS) delete copy[key];
  return copy;
}

/** A user joined onto another record (uploader, creator): only what a table shows. */
export function toUserRef(user: Partial<User> | null | undefined): User | null {
  if (!user?.id) return null;
  return {
    id: user.id,
    firstName: user.firstName ?? null,
    lastName: user.lastName ?? null,
    email: user.email ?? null,
  } as User;
}
