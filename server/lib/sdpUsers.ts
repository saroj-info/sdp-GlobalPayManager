/** Who may manage which SDP user, and which fields an update may carry. */
import { z } from "zod";

export const SDP_ROLES = ["sdp_super_admin", "sdp_admin", "sdp_agent"] as const;

/** Super admins manage everyone, admins manage agents, agents manage nobody. */
export function canManageSdpRole(actorRole: string | null | undefined, targetRole: string | null | undefined): boolean {
  if (actorRole === "sdp_super_admin") return true;
  return actorRole === "sdp_admin" && targetRole === "sdp_agent";
}

/** Unknown keys (passwordHash, email, userType…) are refused, never saved. */
export const updateSdpUserSchema = z
  .object({
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().min(1).max(100),
    sdpRole: z.enum(SDP_ROLES),
    accessibleCountries: z.array(z.string().max(100)).max(500),
    accessibleBusinessIds: z.array(z.string().max(100)).max(5000),
    isActive: z.boolean(),
  })
  .partial()
  .strict();

export type UpdateSdpUser = z.infer<typeof updateSdpUserSchema>;

/** Null when allowed, else the message for a 403. */
export function checkSdpUserUpdate(
  actor: { id: string; sdpRole?: string | null },
  target: { id: string; sdpRole?: string | null },
  updates: UpdateSdpUser,
): string | null {
  if (!canManageSdpRole(actor.sdpRole, target.sdpRole)) return "Cannot update this user";
  if (updates.sdpRole && !canManageSdpRole(actor.sdpRole, updates.sdpRole)) return "You cannot grant this role";
  if (actor.id === target.id) {
    const restricted = ["sdpRole", "accessibleCountries", "accessibleBusinessIds", "isActive"] as const;
    if (restricted.some((k) => updates[k] !== undefined)) return "You cannot change your own role, access or status";
  }
  return null;
}
