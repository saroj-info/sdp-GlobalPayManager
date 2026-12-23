/** Tokens of SDP, team and business invitations. */
import crypto from "crypto";

// SDP User Management Routes
// Generate invitation token
export function generateInviteToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export const SDP_INVITE_TTL_MS = 48 * 60 * 60 * 1000;
