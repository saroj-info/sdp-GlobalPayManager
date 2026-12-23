/** Remuneration rules of PUT /api/contracts/:id. */
import { insertRemunerationLineSchema, type InsertRemunerationLineType } from "@shared/schema";

/**
 * Remuneration lines sent with PUT /api/contracts/:id. Rows echoed back from the
 * list carry id / contractId / createdAt / updatedAt (ISO strings), which the
 * timestamp columns reject, so strip them; skip rows without an amount (POST
 * semantics); '' on enum / FK columns becomes null. Validated before any write.
 */
export function parseRemunerationLinesForReplace(
  raw: unknown,
  contractId: string,
): { ok: true; lines: InsertRemunerationLineType[] } | { ok: false; message: string } {
  if (!Array.isArray(raw)) return { ok: false, message: "remunerationLines must be an array" };
  const nullable = (v: unknown) => (v === '' || v === undefined ? null : v);
  const lines: InsertRemunerationLineType[] = [];
  for (const row of raw) {
    if (!row || typeof row !== 'object') return { ok: false, message: "Each remuneration line must be an object" };
    const { id, contractId: _c, createdAt, updatedAt, amount, ...rest } = row as Record<string, unknown>;
    void id; void _c; void createdAt; void updatedAt;
    // A blank amount is the wizard's empty placeholder row: skip it. Anything
    // else that is not a number is a bad request, never a silent drop.
    if (amount === '' || amount === null || amount === undefined) continue;
    if (Number.isNaN(Number(amount))) return { ok: false, message: `Remuneration line amount "${String(amount)}" is not a number` };
    const parsed = insertRemunerationLineSchema.safeParse({
      ...rest,
      amount,
      contractId,
      payItemId: nullable(rest.payItemId),
      type: nullable(rest.type),
      description: nullable(rest.description),
      frequency: nullable(rest.frequency),
      paymentTrigger: nullable(rest.paymentTrigger),
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return { ok: false, message: `Remuneration line ${issue?.path?.join('.') || 'field'}: ${issue?.message ?? 'invalid'}` };
    }
    lines.push(parsed.data);
  }
  return { ok: true, lines };
}

/** True when both values are finite numbers and differ. */
export function rateChanged(before: unknown, after: unknown): boolean {
  const a = Number(before);
  const b = Number(after);
  return Number.isFinite(a) && Number.isFinite(b) && a !== b;
}
