import test from "node:test";
import assert from "node:assert/strict";
import {
  deriveAuInstrumentRules,
  interpretAuTimesheet,
} from "../shared/payInterpretationEngine";
import {
  doesContractRequireInterpretation,
  registerPayInterpreter,
} from "../server/modules/pay-interpretation/registry";
import { auPayInterpreterPlugin } from "../server/modules/pay-interpretation/auPlugin";
import { buildPayableLines, computeOverrideTotals } from "../server/modules/pay-interpretation/payable";
import { canBulkConfirm, fitInterpretationLine, INTERPRETATION_LINE_LIMITS } from "../shared/payInterpretation";

// Representative MA000002 synced FWC penalty rows (matching actual DB values)
const MA000002_PENALTIES = [
  { employmentBasis: "full_part_time", clauseDescription: "Full-time and part-time adult employees other than shiftworkers—ordinary and penalty rates", penaltyDescription: "Monday to Friday", rate: "100.0000" },
  { employmentBasis: "full_part_time", clauseDescription: "Full-time and part-time adult employees other than shiftworkers—ordinary and penalty rates", penaltyDescription: "Saturday", rate: "125.0000" },
  { employmentBasis: "full_part_time", clauseDescription: "Full-time and part-time adult employees other than shiftworkers—ordinary and penalty rates", penaltyDescription: "Sunday", rate: "200.0000" },
  { employmentBasis: "full_part_time", clauseDescription: "Full-time and part-time adult employees other than shiftworkers—ordinary and penalty rates", penaltyDescription: "Public holiday", rate: "250.0000" },
  { employmentBasis: "full_part_time", clauseDescription: "Full-time and part-time adult employees other than shiftworkers—overtime rates", penaltyDescription: "Monday to Saturday - first 2 hours", rate: "150.0000" },
  { employmentBasis: "full_part_time", clauseDescription: "Full-time and part-time adult employees other than shiftworkers—overtime rates", penaltyDescription: "Monday to Saturday - after 2 hours", rate: "200.0000" },
  { employmentBasis: "casual", clauseDescription: "Casual adult employees other than shiftworkers—ordinary and penalty rates", penaltyDescription: "Monday to Friday", rate: "125.0000" },
  { employmentBasis: "casual", clauseDescription: "Casual adult employees other than shiftworkers—ordinary and penalty rates", penaltyDescription: "Saturday", rate: "150.0000" },
  { employmentBasis: "casual", clauseDescription: "Casual adult employees other than shiftworkers—ordinary and penalty rates", penaltyDescription: "Sunday", rate: "225.0000" },
  { employmentBasis: "casual", clauseDescription: "Casual adult employees other than shiftworkers—ordinary and penalty rates", penaltyDescription: "Public holiday", rate: "275.0000" },
];

test("deriveAuInstrumentRules uses exact FWC casual percentages without double-compounding casual loading", () => {
  const casualRules = deriveAuInstrumentRules({
    awardCode: "MA000002",
    awardName: "Clerks - Private Sector Award",
    employmentType: "casual",
    penalties: MA000002_PENALTIES,
  });

  assert.equal(casualRules.employmentBasis, "casual");
  assert.equal(casualRules.rules.ordinary.pct, 125);
  assert.equal(casualRules.rules.ordinary.source, "instrument_penalties");
  assert.equal(casualRules.rules.sat.pct, 150);
  assert.equal(casualRules.rules.sun.pct, 225);
  assert.equal(casualRules.rules.ph.pct, 275);
  // Casual OT derived transparently from permanent OT + 25% when casual OT row absent
  assert.equal(casualRules.rules.ot1.pct, 175);
  assert.equal(casualRules.rules.ot1.source, "derived_from_instrument");
  assert.equal(casualRules.rules.ot2.pct, 225);
});

test("interpretAuTimesheet splits weekday ordinary + OT tiers and applies Saturday & Public Holiday penalties", () => {
  const res = interpretAuTimesheet({
    awardCode: "MA000002",
    awardName: "Clerks - Private Sector Award",
    classificationName: "Level 2",
    workState: "NSW",
    employmentType: "permanent",
    rateMode: "standard_award",
    contractHourlyRate: 30,
    rateStatutoryBasis: "exclusive",
    statutoryRatePct: 12,
    casualLoadingIncluded: false,
    awardBaseHourlyRate: 30,
    ordinaryDailyLimit: 7.6,
    otFirstHours: 2,
    penalties: MA000002_PENALTIES,
    holidayDates: new Set(["2026-06-08"]), // King's Birthday Monday in NSW
    awardRatesVerified: true,
    awardRulesVerified: true,
    shifts: [
      // Monday public holiday: 7.6h @ 250% ($75) = $570.00
      { id: "s1", date: "2026-06-08", start: "09:00", end: "17:06", breakMinutes: 30 },
      // Tuesday long day: 10.6h -> 7.6h @ 100% ($228) + 2h @ 150% ($90) + 1h @ 200% ($60) = $378.00
      { id: "s2", date: "2026-06-09", start: "08:00", end: "19:06", breakMinutes: 30 },
      // Saturday: 4h @ 125% ($37.50) = $150.00
      { id: "s3", date: "2026-06-13", start: "09:00", end: "13:00", breakMinutes: 0 },
    ],
  });

  assert.equal(res.totalHours, 22.2);
  assert.equal(res.interpretedPayTotal, 1098);
  assert.equal(res.payableTotal, 1098);
  assert.equal(res.hasShortfall, false);
  // 5 lines: PH ordinary, Tue ordinary, Tue OT1, Tue OT2, Sat ordinary
  assert.equal(res.lines.length, 5);
  assert.equal(res.lines[0].payCode, "PUBLIC_HOLIDAY");
  assert.equal(res.lines[0].amount, 570);
});

test("interpretAuTimesheet detects per-period Negotiated Rate shortfall and requires review", () => {
  const res = interpretAuTimesheet({
    awardCode: "MA000002",
    awardName: "Clerks - Private Sector Award",
    workState: "NSW",
    employmentType: "casual",
    rateMode: "negotiated_flat_rate",
    contractHourlyRate: 40, // ex super
    rateStatutoryBasis: "exclusive",
    statutoryRatePct: 12,
    casualLoadingIncluded: true,
    awardBaseHourlyRate: 30,
    ordinaryDailyLimit: 7.6,
    otFirstHours: 2,
    penalties: MA000002_PENALTIES,
    holidayDates: new Set(),
    awardRatesVerified: true,
    awardRulesVerified: true,
    shifts: [
      // Sunday 8h casual: every hour @ 225% ($67.50), overtime included (175% would be less) = $540.00
      { id: "sun1", date: "2026-06-14", start: "08:00", end: "16:30", breakMinutes: 30 },
    ],
  });

  assert.equal(res.totalHours, 8);
  assert.equal(res.contractPayTotal, 320); // 8 * $40
  assert.equal(res.interpretedPayTotal, 540);
  assert.equal(res.hasShortfall, true);
  assert.equal(res.shortfallAmount, 220);
  assert.equal(res.topUpAmount, 220);
  assert.equal(res.payableTotal, 540); // contractPayTotal + topUpAmount
  assert.equal(res.status, "needs_review");
});

test("interpretAuTimesheet flags incomplete_rules when no synced penalties exist", () => {
  const res = interpretAuTimesheet({
    awardCode: "MA000099",
    awardName: "Unsynced Award",
    workState: "VIC",
    employmentType: "permanent",
    rateMode: "standard_award",
    contractHourlyRate: 30,
    rateStatutoryBasis: "exclusive",
    statutoryRatePct: 12,
    casualLoadingIncluded: false,
    awardBaseHourlyRate: 30,
    penalties: [],
    holidayDates: new Set(),
    awardRatesVerified: false,
    awardRulesVerified: false,
    shifts: [{ id: "s1", date: "2026-06-09", start: "09:00", end: "17:06", breakMinutes: 30 }],
  });

  assert.equal(res.status, "incomplete_rules");
  assert.equal(res.resolvedRules.hasFallbackEstimates, true);
  assert.ok(res.warnings.some((w) => w.includes("No synced penalty rates")));
});

test("country-agnostic registry gates only award-linked non-salary AU employees by default", () => {
  registerPayInterpreter(auPayInterpreterPlugin);
  const awardCasualHourly = {
    countryId: "AU",
    employmentType: "casual",
    rateType: "hourly",
    auAwardCode: "MA000002",
  };

  // Switched off ("false"): nothing is gated, every timesheet invoices on approval as before
  process.env.AU_PAY_INTERPRETATION_ENABLED = "false";
  assert.equal(doesContractRequireInterpretation(awardCasualHourly), false);

  // On by default: no env var needed
  delete process.env.AU_PAY_INTERPRETATION_ENABLED;
  assert.equal(doesContractRequireInterpretation(awardCasualHourly), true);
  // Daily-rate contracts are not interpreted (the engine reads rates and entries as hourly)
  assert.equal(
    doesContractRequireInterpretation({ ...awardCasualHourly, rateType: "daily" }),
    false,
  );
  // AU contractor does NOT require award interpretation
  assert.equal(
    doesContractRequireInterpretation({
      countryId: "AU",
      employmentType: "contractor",
      rateType: "hourly",
      auAwardCode: "MA000002",
    }),
    false,
  );
  // AU salary employee does NOT require hourly timesheet interpretation
  assert.equal(
    doesContractRequireInterpretation({
      countryId: "AU",
      employmentType: "permanent",
      rateType: "annual",
      auAwardCode: "MA000002",
    }),
    false,
  );
  // Unregistered country does NOT hold auto-invoicing
  assert.equal(
    doesContractRequireInterpretation({
      countryId: "NZ",
      employmentType: "casual",
      rateType: "hourly",
    }),
    false,
  );
});

test("interpretAuTimesheet honors admin-defined daily ordinary limit (e.g. 10h) and multiplier overrides", () => {
  const res = interpretAuTimesheet({
    awardCode: "MA000011",
    awardName: "Mining Industry Award 2020",
    workState: "WA",
    employmentType: "casual",
    rateMode: "standard_award",
    contractHourlyRate: 40,
    rateStatutoryBasis: "exclusive",
    statutoryRatePct: 12,
    casualLoadingIncluded: false,
    awardBaseHourlyRate: 40,
    penalties: [],
    holidayDates: new Set(),
    awardRatesVerified: true,
    awardRulesVerified: true,
    adminRule: {
      employmentBasis: "casual",
      ordinaryDailyLimit: "10.00",
      otFirstHours: "2.00",
      multOrdinaryPct: "125",
      multOt1Pct: "175",
      multOt2Pct: "225",
      isVerified: true,
      clauseNotes: "Clause 17 — 10h ordinary shifts",
    },
    shifts: [
      // 11h shift -> 10h ordinary @ 125% ($50 = $500) + 1h OT1 @ 175% ($70 = $70) = $570
      { id: "fifo1", date: "2026-06-09", start: "06:00", end: "17:30", breakMinutes: 30 },
    ],
  });

  assert.equal(res.resolvedRules.ordinaryDailyLimit, 10);
  assert.equal(res.resolvedRules.rules.ordinary.source, "admin_rule");
  assert.equal(res.lines.length, 2);
  assert.equal(res.lines[0].units, 10);
  assert.equal(res.lines[0].amount, 500);
  assert.equal(res.lines[1].units, 1);
  assert.equal(res.lines[1].amount, 70);
  assert.equal(res.interpretedPayTotal, 570);
});

// ─── Pay must never fall below the award (review of 2026-12-16) ──────────────────

const PERMANENT_30 = {
  awardCode: "MA000002",
  awardName: "Clerks - Private Sector Award",
  workState: "NSW",
  employmentType: "permanent",
  rateMode: "standard_award" as "standard_award" | "negotiated_flat_rate",
  contractHourlyRate: 30,
  rateStatutoryBasis: "exclusive" as const,
  statutoryRatePct: 12,
  casualLoadingIncluded: false,
  awardBaseHourlyRate: 30,
  ordinaryDailyLimit: 7.6,
  otFirstHours: 2,
  penalties: MA000002_PENALTIES,
  holidayDates: new Set<string>(),
  holidaysLoaded: true,
  awardRatesVerified: true,
  awardRulesVerified: true,
};
const shift = (id: string, date: string, start: string, end: string) => ({ id, date, start, end, breakMinutes: 0 });

test("overtime on a public holiday, Sunday or Saturday never drops below that day's rate", () => {
  const holiday = interpretAuTimesheet({
    ...PERMANENT_30,
    holidayDates: new Set(["2026-12-25"]),
    shifts: [shift("h", "2026-12-25", "08:00", "18:00")],
  });
  assert.equal(holiday.payableTotal, 750); // 10h @ 250%
  assert.deepEqual(holiday.lines.map((l) => l.payCode), ["PUBLIC_HOLIDAY", "OT_TIER_1", "OT_TIER_2"]);
  assert.equal(holiday.lines[1].effectiveRate, 75);
  assert.match(holiday.lines[1].payCategory, /Public holiday/);

  const sunday = interpretAuTimesheet({ ...PERMANENT_30, shifts: [shift("s", "2026-12-13", "08:00", "18:00")] });
  assert.equal(sunday.payableTotal, 600); // 10h @ 200%

  // Saturday overtime is dearer than the Saturday rate, so the overtime rate stays.
  const saturday = interpretAuTimesheet({ ...PERMANENT_30, shifts: [shift("t", "2026-12-12", "08:00", "18:00")] });
  assert.equal(saturday.payableTotal, 285 + 90 + 24);
});

test("two entries on one day share one daily limit, in start order", () => {
  const split = interpretAuTimesheet({
    ...PERMANENT_30,
    shifts: [shift("pm", "2026-12-14", "13:00", "18:00"), shift("am", "2026-12-14", "06:00", "11:00")],
  });
  const single = interpretAuTimesheet({ ...PERMANENT_30, shifts: [shift("d", "2026-12-14", "08:00", "18:00")] });
  assert.equal(single.payableTotal, 342);
  assert.equal(split.payableTotal, 342);
  assert.equal(split.lines[0].units, 5); // the morning entry is all ordinary time

  const twoDays = interpretAuTimesheet({
    ...PERMANENT_30,
    shifts: [shift("a", "2026-12-14", "08:00", "13:00"), shift("b", "2026-12-15", "08:00", "13:00")],
  });
  assert.equal(twoDays.payableTotal, 300);
});

test("a standard award contract below the minimum is paid at the minimum, with a warning", () => {
  const res = interpretAuTimesheet({
    ...PERMANENT_30,
    contractHourlyRate: 20,
    shifts: [shift("d", "2026-12-14", "09:00", "16:00")],
  });
  assert.equal(res.payableTotal, 210);
  assert.equal(res.status, "needs_review");
  assert.match(res.warnings.join(" "), /below the MA000002 minimum/);

  const above = interpretAuTimesheet({
    ...PERMANENT_30,
    contractHourlyRate: 40,
    shifts: [shift("d", "2026-12-14", "09:00", "16:00")],
  });
  assert.equal(above.payableTotal, 280);
});

test("an unknown award minimum is incomplete, never 'calculation complete'", () => {
  for (const rateMode of ["negotiated_flat_rate", "standard_award"] as const) {
    const res = interpretAuTimesheet({
      ...PERMANENT_30,
      rateMode,
      contractHourlyRate: 15,
      awardBaseHourlyRate: 0,
      shifts: [shift("d", "2026-12-14", "09:00", "16:00")],
    });
    assert.equal(res.status, "incomplete_rules");
    assert.match(res.warnings.join(" "), /minimum rate/i);
  }
});

test("missing public holiday data needs a review", () => {
  const shifts = [shift("d", "2026-12-14", "09:00", "16:00")];
  assert.equal(interpretAuTimesheet({ ...PERMANENT_30, shifts }).status, "calculation_complete");
  const res = interpretAuTimesheet({ ...PERMANENT_30, holidaysLoaded: false, shifts });
  assert.equal(res.status, "needs_review");
  assert.match(res.warnings.join(" "), /public holidays/i);
});

const payLine = (over: Record<string, unknown>) => ({
  lineType: "earnings", payCode: "ORDINARY", payCategory: "Ordinary hours", units: "7.0000", unitType: "hours",
  baseRate: "30.0000", multiplier: "1.0000", effectiveRate: "30.0000", amount: "210.00", workDate: "2026-12-14",
  isManualOverride: false, overrideNote: null, ...over,
});
const sum = (lines: Array<{ amount: number }>) => Math.round(lines.reduce((s, l) => s + l.amount, 0) * 100) / 100;

test("payable lines add up to the payable total, for the invoice and the payroll file alike", () => {
  const topUp = payLine({ lineType: "top_up", payCode: "NEGOTIATED_TOP_UP", unitType: "fixed", units: "1", effectiveRate: "35", amount: "35.00" });
  const negotiated = (rate: string, contractPay: string, top: string) => ({
    rateMode: "negotiated_flat_rate", totalHours: "7.0000", contractPayTotal: contractPay, topUpAmount: top,
    instrumentCode: "MA000002", assumptions: { contractWageExSuper: Number(rate) },
  });

  const below = buildPayableLines(negotiated("25", "175.00", "35.00"), [payLine({}), topUp]);
  assert.equal(sum(below), 210);
  assert.deepEqual(below.map((l) => l.lineType), ["earnings", "top_up"]);
  assert.equal(below[0].effectiveRate, 25);

  const above = buildPayableLines(negotiated("40", "280.00", "0.00"), [payLine({})]);
  assert.equal(sum(above), 280);

  const standard = buildPayableLines({ rateMode: "standard_award" }, [payLine({}), payLine({ payCode: "SATURDAY", amount: "75.00" })]);
  assert.equal(sum(standard), 285);
  assert.equal(standard[0].workDate, "2026-12-14");
});

test("a top-up line added to a standard award timesheet counts in the payable total", () => {
  const lines = [
    { lineType: "earnings", unitType: "hours", units: 7, amount: 210 },
    { lineType: "top_up", unitType: "fixed", units: 1, amount: 50 },
  ];
  const standard = computeOverrideTotals({ lines, rateMode: "standard_award", wageExSuper: 30 });
  assert.equal(standard.payableTotal, 260);
  assert.equal(standard.interpretedPayTotal, 210);

  const negotiated = computeOverrideTotals({ lines: lines.slice(0, 1), rateMode: "negotiated_flat_rate", wageExSuper: 25 });
  assert.equal(negotiated.shortfallAmount, 35);
  assert.equal(negotiated.payableTotal, 210);
});

test("only a clean calculation can be bulk confirmed", () => {
  assert.equal(canBulkConfirm({ status: "calculation_complete", hasShortfall: false }), true);
  assert.equal(canBulkConfirm({ status: "calculation_complete", hasShortfall: true }), false);
  for (const status of ["needs_review", "incomplete_rules", "failed", "approved"]) {
    assert.equal(canBulkConfirm({ status, hasShortfall: false }), false);
  }
});

test("a pay line is made to fit its columns, and a long clause is kept in the explanation", () => {
  const short = { payCode: "ORD", payCategory: "Ordinary hours", clauseReference: "Clause 25.2", ruleExplanation: "Base rate" };
  assert.deepEqual(fitInterpretationLine(short), short);

  const notes = "Admin rule notes. ".repeat(40); // 720 characters, as typed into the rules panel
  const fitted = fitInterpretationLine({ ...short, clauseReference: notes });
  assert.equal(fitted.clauseReference!.length, INTERPRETATION_LINE_LIMITS.clauseReference);
  assert.ok(fitted.clauseReference!.endsWith("…"));
  assert.ok(fitted.ruleExplanation!.startsWith("Base rate\n"));
  assert.ok(fitted.ruleExplanation!.includes(notes), "the full text is not lost");

  const noExplanation = fitInterpretationLine({ ...short, ruleExplanation: null, clauseReference: notes });
  assert.ok(noExplanation.ruleExplanation!.startsWith("Clause reference in full: "));

  const none = fitInterpretationLine({ ...short, clauseReference: null });
  assert.equal(none.clauseReference, null);
  assert.equal(fitInterpretationLine({ ...short, payCategory: "x".repeat(300) }).payCategory.length, 120);
});
