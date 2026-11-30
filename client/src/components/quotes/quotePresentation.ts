import type { QuoteMoney } from "@shared/quotes";

export const QUOTE_PRESENTATION_BASES = ["hourly", "daily", "monthly", "annual"] as const;
export type QuotePresentationBasis = (typeof QUOTE_PRESENTATION_BASES)[number];

export const QUOTE_PRESENTATION_LABELS: Record<QuotePresentationBasis, string> = {
  hourly: "Hourly",
  daily: "Daily",
  monthly: "Monthly",
  annual: "Annual",
};

export const QUOTE_PRESENTATION_UNIT_LABELS: Record<QuotePresentationBasis, string> = {
  hourly: "per hour",
  daily: "per day",
  monthly: "per month",
  annual: "per year",
};

export function quotePresentationBasis(value: unknown): QuotePresentationBasis {
  return (QUOTE_PRESENTATION_BASES as readonly unknown[]).includes(value)
    ? (value as QuotePresentationBasis)
    : "monthly";
}

/**
 * Number of units in a year for the selected display basis. Returning null for
 * invalid working-time inputs lets callers show an em dash instead of
 * accidentally presenting a zero-divided or misleading amount.
 */
export function quotePresentationDivisor(
  basis: QuotePresentationBasis,
  args: { hoursPerWeek: number; daysPerWeek: number; weeksPerYear: number },
): number | null {
  if (basis === "annual") return 1;
  if (basis === "monthly") return 12;
  const unitsPerWeek = basis === "hourly" ? args.hoursPerWeek : args.daysPerWeek;
  const divisor = unitsPerWeek * args.weeksPerYear;
  return Number.isFinite(divisor) && divisor > 0 ? divisor : null;
}

export function quoteMoneyInBasis(money: QuoteMoney, divisor: number | null): QuoteMoney | null {
  if (divisor == null || !Number.isFinite(divisor) || divisor <= 0) return null;
  return {
    local: money.local / divisor,
    comparison: money.comparison == null ? null : money.comparison / divisor,
  };
}
