/**
 * Writes an error to the server log.
 *
 * Only plain text is printed: Node's own printing of an error object can crash
 * on some Zod and Drizzle errors. A database error is reduced to its code and
 * the driver's sentence, because Drizzle's message holds the query's values.
 */
import { pgErrorCode } from "./dbError";

export function describeError(error: unknown): string {
  const e = error as any;
  if (!(e instanceof Error)) {
    if (typeof e?.message === "string") return e.message;
    return typeof e === "object" ? "(unknown error object)" : String(e);
  }
  if (e.name === "ZodError") {
    return `ZodError ${((e as any).issues ?? []).map((i: any) => `${i.path?.join(".")}: ${i.message}`).join("; ")}`;
  }
  const where = (e.stack ?? "").split("\n").filter((line) => /^\s+at /.test(line)).slice(0, 8).join("\n");
  const pg = pgErrorCode(e);
  if (e.name === "DrizzleQueryError" || /^Failed query:/.test(e.message)) {
    return `Database error ${pg ?? ""}: ${(e.cause as any)?.message ?? "query failed"}\n${where}`;
  }
  return `${e.name}: ${e.message}\n${where}`;
}

export function logError(what: string, error?: unknown): void {
  console.error(error === undefined ? what : `${what}: ${describeError(error)}`);
}
