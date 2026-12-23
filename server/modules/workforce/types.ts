/**
 * Internal types for the workforce module.
 *
 * Public surface is the controller's `GET /api/workers/list` endpoint, which accepts
 * `WorkerListQuery` as a query string and returns `WorkerListResult`.
 */

export interface AuthUser {
  id: string;
  userType: string;
  activeRole?: string;        // Dual-role: the role this session is acting as (defaults to userType)
  availableRoles?: string[];
  sdpRole?: string | null;
  accessibleBusinessIds?: string[] | null;
}

export type SortKey = "name" | "country" | "type" | "business" | "created";

/** Parsed + validated representation of the request query string. */
export interface WorkerListQuery {
  page: number;
  pageSize: number;
  search?: string;
  countryId?: string;
  workerType?: string;
  businessId?: string;
  sortBy: SortKey;
  // Opt-in for the "worker picker for sharing" flow: when true AND
  // scope='all' AND businessId is set, the result also includes SDP-direct
  // workers that could be shared into that business. Default false — for
  // browsing an existing business's workforce, SDP-direct workers only
  // appear if they've been actively shared in via an association row.
  includeSdpCandidates?: boolean;
}

/** Paginated envelope returned to the client. */
export interface WorkerListResult {
  items: any[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * Authorization-derived scope. Controls which workers the repository is allowed to fetch
 * before any user-supplied filter is applied. Returned by `resolveWorkerListScope`.
 */
export type WorkerListScope =
  | { kind: "all" }                              // SDP super admin / admin — sees every worker
  | { kind: "businesses"; businessIds: string[] } // SDP agent — workers of assigned businesses only ([] = none)
  | { kind: "own_business"; businessId: string } // business user — sees own employees
  | { kind: "own_business_or_host_client"; businessId: string } // business user — sees own employees + workers placed at them via contracts.customerBusinessId
  | { kind: "self"; workerId: string }           // worker — sees only themselves
  | { kind: "denied"; status: number; message: string };

/** Tagged result the controller translates to an HTTP response. */
export type ListWorkersResult =
  | { ok: true; data: WorkerListResult }
  | { ok: false; status: number; message: string };
