/** Postgres error code (`23505` unique, `23503` foreign key…). Drizzle wraps the driver's error in `cause`. */
export function pgErrorCode(error: any): string | undefined {
  const code = error?.cause?.code ?? error?.code;
  return typeof code === "string" ? code : undefined;
}
