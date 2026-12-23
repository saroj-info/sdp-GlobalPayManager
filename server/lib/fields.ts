/** Body whitelists: only the listed keys that were actually sent. */
export function pick<K extends string>(body: unknown, keys: readonly K[]): Partial<Record<K, any>> {
  const out: Partial<Record<K, any>> = {};
  if (!body || typeof body !== "object") return out;
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(body, key) && (body as any)[key] !== undefined) out[key] = (body as any)[key];
  }
  return out;
}

export const RATE_LINE_FIELDS = [
  "projectName", "projectCode", "rateType", "rate", "clientRate", "currency", "startDate", "endDate", "isDefault", "notes", "sortOrder",
] as const;

/** Written only by the signing, acknowledgment and send routes, never by a contract create / edit body. */
const SIGNING_COLUMNS = [
  "emailSentAt", "emailViewedAt", "signedAt", "signingIpAddress", "signingLocation", "signingUserAgent", "signingToken", "signingTokenExpiresAt", "signatureText",
] as const;

/** The statuses a create / edit body may set; every other status is reached through its own route. */
const EDITABLE_CONTRACT_STATUSES = ["draft", "ready_to_issue", "pending_sdp_review"];

export function stripContractControlFields<T extends object>(body: T): T {
  const copy: any = { ...body };
  for (const key of SIGNING_COLUMNS) delete copy[key];
  if (copy.status !== undefined && !EDITABLE_CONTRACT_STATUSES.includes(copy.status)) delete copy.status;
  return copy;
}
