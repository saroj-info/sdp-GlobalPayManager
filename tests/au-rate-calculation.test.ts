import test from "node:test";
import assert from "node:assert/strict";
import {
  buildScaledAwardRateLines,
  buildSpecialConditionsDraft,
  DEFAULT_NRC_MULTIPLIERS,
  evaluateNegotiatedRateScenario,
  extractAuStateFromAddress,
  findAwardClassification,
  normalizeEnteredRate,
  round2,
} from "../shared/auRateCalculation";

test("extractAuStateFromAddress detects state codes and major AU cities", () => {
  assert.equal(extractAuStateFromAddress("Level 10, 123 Pitt St, Sydney NSW 2000"), "NSW");
  assert.equal(extractAuStateFromAddress("400 Collins Street, Melbourne VIC"), "VIC");
  assert.equal(extractAuStateFromAddress("Brisbane, Queensland"), "QLD");
  assert.equal(extractAuStateFromAddress("Perth"), "WA");
  assert.equal(extractAuStateFromAddress("Adelaide SA 5000"), "SA");
  assert.equal(extractAuStateFromAddress("Hobart"), "TAS");
  assert.equal(extractAuStateFromAddress("Canberra ACT"), "ACT");
  assert.equal(extractAuStateFromAddress("Darwin NT 0800"), "NT");
  assert.equal(extractAuStateFromAddress("123 High St, London, UK"), "");
  assert.equal(extractAuStateFromAddress(""), "");
});

test("normalizeEnteredRate matches $50/hr table across super-exclusive/inclusive and casual loading", () => {
  // 1) $50 ex super, ex casual loading (Casual)
  const r1 = normalizeEnteredRate({
    enteredRate: 50,
    rateStatutoryBasis: "exclusive",
    statutoryRatePct: 12,
    isCasual: true,
    casualLoadingIncluded: false,
  });
  assert.equal(round2(r1.wageExStatutory), 50.0);
  assert.equal(round2(r1.baseOrdinaryRate), 50.0);
  assert.equal(round2(r1.casualOrdinaryRate!), 62.5);

  // 2) $50 ex super, incl 25% casual loading (Casual)
  const r2 = normalizeEnteredRate({
    enteredRate: 50,
    rateStatutoryBasis: "exclusive",
    statutoryRatePct: 12,
    isCasual: true,
    casualLoadingIncluded: true,
  });
  assert.equal(round2(r2.wageExStatutory), 50.0);
  assert.equal(round2(r2.baseOrdinaryRate), 40.0);
  assert.equal(round2(r2.casualOrdinaryRate!), 50.0);

  // 3) $50 incl 12% super, incl 25% casual loading (Casual)
  const r3 = normalizeEnteredRate({
    enteredRate: 50,
    rateStatutoryBasis: "inclusive",
    statutoryRatePct: 12,
    isCasual: true,
    casualLoadingIncluded: true,
  });
  assert.equal(round2(r3.wageExStatutory), 44.64);
  assert.equal(round2(r3.baseOrdinaryRate), 35.71);
  assert.equal(round2(r3.casualOrdinaryRate!), 44.64);

  // 4) Permanent / Fixed-Term $50 incl 12% super (no casual loading)
  const r4 = normalizeEnteredRate({
    enteredRate: 50,
    rateStatutoryBasis: "inclusive",
    statutoryRatePct: 12,
    isCasual: false,
    casualLoadingIncluded: true, // ignored when not casual
  });
  assert.equal(round2(r4.wageExStatutory), 44.64);
  assert.equal(round2(r4.baseOrdinaryRate), 44.64);
  assert.equal(r4.casualOrdinaryRate, null);
});

test("buildScaledAwardRateLines applies FWC multipliers to normalized base rate by employment basis", () => {
  const penalties = [
    {
      clauseDescription: "Casual adult employees other than shiftworkers—ordinary and penalty rates",
      penaltyDescription: "Monday to Friday",
      employmentBasis: "casual",
      basePayRateId: "BR1",
      rate: "125",
    },
    {
      clauseDescription: "Casual adult employees other than shiftworkers—ordinary and penalty rates",
      penaltyDescription: "Saturday",
      employmentBasis: "casual",
      basePayRateId: "BR1",
      rate: "150",
    },
    {
      clauseDescription: "Full-time and part-time adult employees other than shiftworkers—ordinary and penalty rates",
      penaltyDescription: "Monday to Friday",
      employmentBasis: "full_part_time",
      basePayRateId: "BR1",
      rate: "100",
    },
  ];

  // Casual with $40 normalized base -> 125% = $50.00, 150% = $60.00
  const casualLines = buildScaledAwardRateLines({
    baseOrdinaryRate: 40,
    employmentType: "casual",
    basePayRateId: "BR1",
    penalties,
    awardCode: "MA000002",
    classificationName: "Level 1—Year 1",
  });
  assert.equal(casualLines.length, 2);
  assert.equal(casualLines[0].rate, "50.00");
  assert.equal(casualLines[0].isDefault, true);
  assert.equal(casualLines[1].rate, "60.00");

  // Permanent/Fixed-Term with $40 base -> 100% = $40.00
  const permLines = buildScaledAwardRateLines({
    baseOrdinaryRate: 40,
    employmentType: "fixed_term",
    basePayRateId: "BR1",
    penalties,
    awardCode: "MA000002",
    classificationName: "Level 1—Year 1",
  });
  assert.equal(permLines.length, 1);
  assert.equal(permLines[0].rate, "40.00");
  assert.equal(permLines[0].isDefault, true);
});

test("evaluateNegotiatedRateScenario calculates weekday, weekend, public holiday, and shortfall cleanly", () => {
  const res = evaluateNegotiatedRateScenario({
    shifts: [
      { id: "1", date: "2026-10-05", start: "09:00", end: "17:30", breakMinutes: 30 }, // NSW Labour Day PH (8 hrs)
      { id: "2", date: "2026-10-06", start: "09:00", end: "17:30", breakMinutes: 30 }, // Tue ordinary (8 hrs)
    ],
    negotiatedWageExSuper: 45,
    awardBaseHourlyRate: 26.97,
    casualLoadingPct: 25,
    allowancePerHour: 0,
    ordinaryDailyLimit: 8,
    otFirstHours: 2,
    multipliers: DEFAULT_NRC_MULTIPLIERS,
    shiftStartAfternoon: 12,
    shiftStartNight: 18,
    includeShiftPremium: false,
    holidayDates: new Set(["2026-10-05"]),
    verifiedRates: false,
    verifiedRules: false,
    approvedContract: false,
  });

  assert.equal(res.totalHours, 16);
  assert.equal(res.negotiatedTotal, 720);
  // PH 8h * (26.97*1.25*2.5) + Tue 8h * (26.97*1.25*1)
  assert.ok(res.awardTotal > 900);
  assert.ok(res.shortfall > 0);
  assert.ok(res.warnings.some((w) => /shortfall/i.test(w)));

  const draft = buildSpecialConditionsDraft({
    workerName: "Alex Example",
    clientOrBusinessName: "Example Pty Ltd",
    awardCode: "MA000002",
    awardName: "Clerks—Private Sector Award 2020",
    classificationName: "Level 1—Year 1",
    workState: "NSW",
    payCycle: "Weekly",
    negotiatedWageExSuper: 45,
    awardBaseHourlyRate: 26.97,
    casualLoadingPct: 25,
    coveredEntitlements: ["Ordinary wages", "Casual loading", "Public holiday penalties"],
    excludedEntitlements: ["Allowances"],
    shifts: [{ id: "1", date: "2026-10-05", start: "09:00", end: "17:30", breakMinutes: 30 }],
    calc: res,
  });
  assert.match(draft, /NEGOTIATED FLAT RATE/);
  assert.match(draft, /does not constitute a statutory BOOT pass/);
});

test("findAwardClassification keeps the contract's classification after an award re-sync", () => {
  const link = { id: "old-row-id", fixedId: 42, name: "Level 1" };
  const rows = [
    { id: "new-a", classification: "Level 1", classificationFixedId: 41 }, // same name, other stream
    { id: "new-b", classification: "Level 1", classificationFixedId: 42 },
    { id: "new-c", classification: "Level 2", classificationFixedId: 43 },
  ];
  // The row id is gone and the name alone would pick the wrong stream: the fixed id decides
  assert.equal(findAwardClassification(rows, link)?.id, "new-b");
  // A live row id always wins
  assert.equal(findAwardClassification(rows, { ...link, id: "new-c" })?.id, "new-c");
  // Several rows on one fixed id: the same-named one
  const shared = [
    { id: "s1", classification: "Level 1 - trainee", classificationFixedId: 42 },
    { id: "s2", classification: "level 1 ", classificationFixedId: 42 },
  ];
  assert.equal(findAwardClassification(shared, link)?.id, "s2");
});

test("findAwardClassification handles EBA rows, name-only links and no match", () => {
  const eba = [{ id: "eba-1", classification: "Operator", classificationFixedId: null }];
  assert.equal(findAwardClassification(eba, { id: "eba-1", fixedId: null, name: "Operator" })?.id, "eba-1");
  assert.equal(findAwardClassification(eba, { id: "gone", fixedId: null, name: "OPERATOR" })?.id, "eba-1");
  assert.equal(findAwardClassification(eba, { id: "", fixedId: null, name: "" }), null);
  assert.equal(findAwardClassification(undefined, { id: "eba-1" }), null);
});
