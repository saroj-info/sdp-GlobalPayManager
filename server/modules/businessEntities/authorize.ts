/**
 * Who may see or manage a business's own legal entities, and for which business.
 *
 *   business_user                 → their own primary business only (read + write)
 *   sdp_super_admin / sdp_admin   → any customer business within canAccessBusiness (read + write)
 *   sdp_agent                     → read only, within canAccessBusiness
 *   everyone else                 → 403
 *
 * Host clients and the SDP-owned employer row cannot own an entity. Entities are
 * siloed: every endpoint resolves the business here and then checks that the
 * entity row belongs to it.
 */

import type { Business } from "@shared/schema";
import { requiresBusinessProfile } from "@shared/businessProfile";
import { canAccessBusiness } from "../../middleware/jwtAuth";
import { storage } from "../../storage";
import type { AuthUser, EntityAccessMode } from "./types";

export const ENTITY_EDIT_SDP_ROLES = ["sdp_super_admin", "sdp_admin"];

export type EntityBusinessResult =
  | { ok: true; business: Business }
  | { ok: false; status: number; message: string; code: string };

export function canEditEntitiesAsSdp(user: Pick<AuthUser, "userType" | "sdpRole">): boolean {
  return user.userType === "sdp_internal" && !!user.sdpRole && ENTITY_EDIT_SDP_ROLES.includes(user.sdpRole);
}

/** `target` is a business id, or "me" / undefined for the caller's own business. */
export async function resolveEntityBusiness(
  user: AuthUser,
  target: string | undefined,
  mode: EntityAccessMode,
): Promise<EntityBusinessResult> {
  let business: Business | undefined;

  if (user.userType === "business_user") {
    // Always resolved from the database, never trusted from the request.
    business = await storage.getPrimaryBusinessForUser(user.id);
    if (!business) return { ok: false, status: 404, message: "Business not found", code: "BUSINESS_NOT_FOUND" };
    if (target && target !== "me" && target !== business.id) {
      return { ok: false, status: 403, message: "You can only manage your own business's entities", code: "BUSINESS_NOT_ACCESSIBLE" };
    }
  } else if (user.userType === "sdp_internal" && user.sdpRole) {
    if (mode === "write" && !canEditEntitiesAsSdp(user)) {
      return { ok: false, status: 403, message: "Only SDP super admins and admins can manage business entities", code: "NOT_AUTHORIZED" };
    }
    if (!target || target === "me") {
      return { ok: false, status: 400, message: "Choose a business", code: "BUSINESS_ID_REQUIRED" };
    }
    business = await storage.getBusinessById(target);
    if (!business) return { ok: false, status: 404, message: "Business not found", code: "BUSINESS_NOT_FOUND" };
    if (!canAccessBusiness(user, business.id)) {
      return { ok: false, status: 403, message: "You do not have access to this business", code: "BUSINESS_NOT_ACCESSIBLE" };
    }
  } else {
    return { ok: false, status: 403, message: "Not authorized", code: "NOT_AUTHORIZED" };
  }

  if (!requiresBusinessProfile(business)) {
    return { ok: false, status: 403, message: "This business cannot own a legal entity", code: "ENTITY_BUSINESS_NOT_ELIGIBLE" };
  }
  return { ok: true, business };
}
