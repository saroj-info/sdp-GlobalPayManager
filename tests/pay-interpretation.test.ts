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
      // Sunday 8h casual: 7.6h @ 225% ($67.50 = $513.00) + 0.4h @ 175% ($52.50 = $21.00) = $534.00
      { id: "sun1", date: "2026-06-14", start: "08:00", end: "16:30", breakMinutes: 30 },
    ],
  });

  assert.equal(res.totalHours, 8);
  assert.equal(res.contractPayTotal, 320); // 8 * $40
  assert.equal(res.interpretedPayTotal, 534);
  assert.equal(res.hasShortfall, true);
  assert.equal(res.shortfallAmount, 214);
  assert.equal(res.topUpAmount, 214);
  assert.equal(res.payableTotal, 534); // contractPayTotal + topUpAmount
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
