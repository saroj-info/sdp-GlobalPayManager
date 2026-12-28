/**
 * Internal types for business-owned legal entities (SaaS mode).
 * Rules and wire schemas: shared/employerEntity.ts.
 */

export type { ServiceResult as Result } from "../../lib/result";

export interface AuthUser {
  id: string;
  userType: string; // the active (effective) role
  sdpRole?: string | null;
  accessibleBusinessIds?: string[] | null;
}

export type EntityAccessMode = "read" | "write";

/** Answer of `checkEmployerForContract`: null = fine, else an HTTP error. */
export type EmployerCheckBlock = { status: number; body: { message: string; code: string } };
