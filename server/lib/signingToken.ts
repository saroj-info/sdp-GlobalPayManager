/**
 * Contract signing links (/sign/<raw>, /acknowledge/<raw>).
 *
 * `contracts.signingToken` holds `sha256:<hash>`; the raw token exists only in the link.
 * Links sent before this change were stored raw (64 hex characters) and keep working until
 * they are 30 days old. The prefix keeps the two apart: a stored hash can never be presented
 * as a token, because a raw token never contains ":".
 */
import { hashToken } from "./tokens";

export const SIGNING_LINK_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const RAW_TOKEN = /^[0-9a-f]{64}$/;

export const isSigningTokenShape = (raw: unknown): raw is string => typeof raw === "string" && RAW_TOKEN.test(raw);
export const storedSigningToken = (raw: string): string => `sha256:${hashToken(raw)}`;

/** True when the link may still be used. Links from before the expiry column count from the send date. */
export function isSigningLinkLive(
  contract: { signingTokenExpiresAt?: Date | string | null; emailSentAt?: Date | string | null },
  now: Date = new Date(),
): boolean {
  if (contract.signingTokenExpiresAt) return new Date(contract.signingTokenExpiresAt) > now;
  if (!contract.emailSentAt) return false;
  return new Date(contract.emailSentAt).getTime() + SIGNING_LINK_TTL_MS > now.getTime();
}
