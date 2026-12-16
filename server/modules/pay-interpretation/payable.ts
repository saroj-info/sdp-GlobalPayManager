/**
 * What an interpretation really pays. Pure, no DB.
 *
 * The stored lines of a negotiated flat rate are the AWARD comparison (what the award would have
 * paid), not the wage, so they must never be invoiced or exported as they are. Both the invoice
 * and the payroll file go through `buildPayableLines`, so the two cannot differ.
 */
import { round2 } from "../../../shared/auRateCalculation";

export interface PayableLine {
  workDate: string | null;
  lineType: string;
  payCode: string;
  payCategory: string;
  units: number;
  unitType: string;
  baseRate: number;
  multiplier: number;
  effectiveRate: number;
  amount: number;
  isManualOverride: boolean;
  overrideNote: string | null;
}

const num = (v: unknown) => Number(v) || 0;

export function buildPayableLines(
  interpretation: {
    rateMode?: string | null;
    totalHours?: string | number | null;
    contractPayTotal?: string | number | null;
    topUpAmount?: string | number | null;
    instrumentCode?: string | null;
    hasManualOverrides?: boolean | null;
    assumptions?: any;
  },
  lines: any[],
): PayableLine[] {
  if (interpretation.rateMode !== "negotiated_flat_rate") {
    return lines.map((l) => ({
      workDate: l.workDate ?? null,
      lineType: l.lineType || "earnings",
      payCode: l.payCode,
      payCategory: l.payCategory || l.payCode,
      units: num(l.units),
      unitType: l.unitType || "hours",
      baseRate: num(l.baseRate),
      multiplier: num(l.multiplier),
      effectiveRate: num(l.effectiveRate),
      amount: num(l.amount),
      isManualOverride: Boolean(l.isManualOverride),
      overrideNote: l.overrideNote ?? null,
    }));
  }

  const hours = num(interpretation.totalHours);
  const contractPay = round2(num(interpretation.contractPayTotal));
  const wage = num(interpretation.assumptions?.contractWageExSuper) || (hours > 0 ? contractPay / hours : 0);
  const common = {
    workDate: null,
    multiplier: 1,
    isManualOverride: Boolean(interpretation.hasManualOverrides),
    overrideNote: null,
  };
  const payable: PayableLine[] = [
    {
      ...common,
      lineType: "earnings",
      payCode: "NEGOTIATED_FLAT_RATE",
      payCategory: "Negotiated Flat Rate",
      units: hours,
      unitType: "hours",
      baseRate: wage,
      effectiveRate: wage,
      amount: contractPay,
    },
  ];
  const topUp = round2(num(interpretation.topUpAmount));
  if (topUp > 0) {
    payable.push({
      ...common,
      lineType: "top_up",
      payCode: "NEGOTIATED_TOP_UP",
      payCategory: `Award Shortfall Top-Up (${interpretation.instrumentCode || "AU Award"}, this period)`,
      units: 1,
      unitType: "fixed",
      baseRate: topUp,
      effectiveRate: topUp,
      amount: topUp,
    });
  }
  return payable;
}

/** Totals after a reviewer edited the lines. */
export function computeOverrideTotals(args: {
  lines: Array<{ lineType: string; unitType: string; units: number; amount: number }>;
  rateMode: string | null | undefined;
  wageExSuper: number;
  /** Sent by the reviewer for a negotiated rate; a standard award only counts its top-up lines. */
  topUpAmount?: number;
}) {
  const earned = args.lines.filter((l) => l.lineType !== "top_up");
  const explicitTopUp = round2(
    args.lines.filter((l) => l.lineType === "top_up").reduce((s, l) => s + l.amount, 0),
  );
  const totalHours = round2(earned.filter((l) => l.unitType === "hours").reduce((s, l) => s + l.units, 0));
  const interpretedPayTotal = round2(earned.reduce((s, l) => s + l.amount, 0));

  const isNegotiated = args.rateMode === "negotiated_flat_rate";
  const contractPayTotal = isNegotiated ? round2(totalHours * args.wageExSuper) : interpretedPayTotal;
  const varianceAmount = round2(contractPayTotal - interpretedPayTotal);
  const shortfallAmount = isNegotiated ? round2(Math.max(0, interpretedPayTotal - contractPayTotal)) : 0;

  let topUpAmount = explicitTopUp;
  if (isNegotiated) {
    if (args.topUpAmount !== undefined) topUpAmount = round2(args.topUpAmount);
    else if (explicitTopUp <= 0) topUpAmount = shortfallAmount;
  }

  return {
    totalHours,
    interpretedPayTotal,
    contractPayTotal,
    varianceAmount,
    shortfallAmount,
    topUpAmount,
    payableTotal: round2(contractPayTotal + topUpAmount),
    hasShortfall: shortfallAmount > 0,
  };
}
