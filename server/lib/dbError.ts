/** Postgres error code (`23505` unique, `23503` foreign key…). Drizzle wraps the driver's error in `cause`. */
export function pgErrorCode(error: any): string | undefined {
  const code = error?.cause?.code ?? error?.code;
  return typeof code === "string" ? code : undefined;
}

/**
 * An error's message for a response. A database error is replaced by the fallback: its message
 * holds the whole query and its values.
 */
export function clientErrorMessage(error: any, fallback: string): string {
  if (error?.name === "DrizzleQueryError" || /^Failed query:/.test(error?.message ?? "") || /^[0-9A-Z]{5}$/.test(pgErrorCode(error) ?? "")) {
    return fallback;
  }
  return error?.message || fallback;
}
