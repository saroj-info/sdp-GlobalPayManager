/** What a failed API request throws. The server answers `{ message, code, errors? }` (server/lib/errors.ts). */

export interface FieldError {
  field: string;
  message: string;
}

const NO_CONNECTION = "Could not reach the server. Please check your connection and try again.";
const NO_DETAILS = "Something went wrong. Please try again.";

export class ApiError extends Error {
  readonly code?: string;
  /** One entry per invalid field, only for invalid input. */
  readonly errors: FieldError[];

  constructor(
    /** HTTP status, or 0 when no answer arrived. */
    readonly status: number,
    /** The JSON body, for the extra fields some errors carry (such as `blockers`). Null when it was not JSON. */
    readonly body: Record<string, any> | null,
  ) {
    super(typeof body?.message === "string" && body.message ? body.message : status === 0 ? NO_CONNECTION : NO_DETAILS);
    this.name = "ApiError";
    this.code = typeof body?.code === "string" ? body.code : undefined;
    this.errors = Array.isArray(body?.errors) ? body.errors : [];
  }
}

/** The error in a response that is not ok. Never rejects, also when a proxy answered with HTML. */
export async function readApiError(res: Response): Promise<ApiError> {
  const body = await res.json().catch(() => null);
  return new ApiError(res.status, body && typeof body === "object" ? body : null);
}

/** `fetch` that throws an ApiError when no answer arrives. */
export async function apiFetch(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new ApiError(0, null);
  }
}

/** The text to show for any thrown value; `fallback` when the server gave no message. */
export function extractApiErrorMessage(err: unknown, fallback = NO_DETAILS): string {
  if (err instanceof ApiError) return err.body?.message || err.status === 0 ? err.message : fallback;
  if (err instanceof Error) return err.message || fallback;
  return typeof err === "string" && err ? err : fallback;
}

/** The server's JSON error body, or null. Use it for `code` and the extra fields. */
export function extractApiErrorBody(err: unknown): Record<string, any> | null {
  return err instanceof ApiError ? err.body : null;
}

/**
 * True when a list could not load because of a fault (server error, no connection).
 * A 4xx is an answer: an account that is not set up yet gets 403 or 404 and keeps its empty state.
 */
export function isLoadFailure(err: unknown): boolean {
  return !!err && !(err instanceof ApiError && err.status >= 400 && err.status < 500);
}
