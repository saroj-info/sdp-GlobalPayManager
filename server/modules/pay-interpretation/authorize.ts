/** Who may see and act on pay interpretations. */

import { storage } from "../../storage";
import { effectiveRole } from "../../jwtAuth";

export interface InterpretationAccess {
  userId: string;
  /** `null` = every business. Otherwise only these. */
  businessIds: string[] | null;
  /** Override lines, reset, re-run and confirm. SDP only: the confirmed figure sets what the business is invoiced. */
  canWrite: boolean;
  /** Edit the per-award interpretation rules. SDP super admin / admin. */
  canEditRules: boolean;
}

export type InterpretationAccessResult =
  | { allowed: true; access: InterpretationAccess }
  | { allowed: false; status: number; message: string };

export async function resolveInterpretationAccess(user: any): Promise<InterpretationAccessResult> {
  if (!user?.id) return { allowed: false, status: 401, message: "Unauthorized" };
  const role = effectiveRole(user);

  if (role === "sdp_internal") {
    // An agent's `accessibleBusinessIds` limits them; an empty list means every business.
    const ids: string[] = Array.isArray(user.accessibleBusinessIds) ? user.accessibleBusinessIds : [];
    return {
      allowed: true,
      access: {
        userId: user.id,
        businessIds: ids.length > 0 ? ids : null,
        canWrite: true,
        canEditRules: user.sdpRole === "sdp_super_admin" || user.sdpRole === "sdp_admin",
      },
    };
  }

  if (role === "business_user") {
    const business = await storage.getPrimaryBusinessForUser(user.id);
    if (!business) return { allowed: false, status: 404, message: "Business not found" };
    return {
      allowed: true,
      access: { userId: user.id, businessIds: [business.id], canWrite: false, canEditRules: false },
    };
  }

  return { allowed: false, status: 403, message: "Access denied" };
}

export function canAccessInterpretationBusiness(access: InterpretationAccess, businessId: string): boolean {
  return access.businessIds === null || access.businessIds.includes(businessId);
}
