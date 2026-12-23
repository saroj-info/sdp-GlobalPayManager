/**
 * Which businesses an SDP user may work with. Pure: no database.
 *
 * Super admins and admins are unrestricted. An agent is limited to
 * `accessibleBusinessIds`, and an empty list means NONE (it used to mean all, so
 * an agent nobody had configured could read every customer).
 */

export interface ScopedUser {
  userType?: string | null;
  activeRole?: string | null;
  sdpRole?: string | null;
  accessibleBusinessIds?: string[] | null;
}

export function isSdpAdmin(user: ScopedUser | null | undefined): boolean {
  return (
    !!user &&
    (user.activeRole ?? user.userType) === "sdp_internal" &&
    (user.sdpRole === "sdp_super_admin" || user.sdpRole === "sdp_admin")
  );
}

/** `null` = every business (admins). Otherwise only these ids; `[]` = none. */
export function sdpBusinessIds(user: ScopedUser | null | undefined): string[] | null {
  if (isSdpAdmin(user)) return null;
  if (!user || (user.activeRole ?? user.userType) !== "sdp_internal") return [];
  return Array.isArray(user.accessibleBusinessIds) ? user.accessibleBusinessIds : [];
}

/** True when an SDP user may work with at least one of these businesses. */
export function sdpCanAccessAny(
  user: ScopedUser | null | undefined,
  ...businessIds: Array<string | null | undefined>
): boolean {
  const ids = sdpBusinessIds(user);
  if (ids === null) return true;
  return businessIds.some((id) => !!id && ids.includes(id));
}

/** Keep only the businesses an SDP user may see: assigned ones and their host clients. */
export function filterBusinessesForSdp<T extends { id: string; parentBusinessId?: string | null }>(
  user: ScopedUser | null | undefined,
  rows: T[],
): T[] {
  return rows.filter((b) => sdpCanAccessAny(user, b.id, b.parentBusinessId));
}
