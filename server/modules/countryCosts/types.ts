/**
 * Internal types for the Cost Settings module. Wire shapes live in
 * shared/countryCosts.ts.
 */
export type { ServiceResult as Result } from "../../lib/result";

export interface AuthUser {
  id: string;
  userType: string;
  sdpRole?: string | null;
}

