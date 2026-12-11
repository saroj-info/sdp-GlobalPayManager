import test from "node:test";
import assert from "node:assert/strict";
import {
  parseFinancialYear,
  getFinancialYearForDate,
  classifyPenaltyEmploymentBasis,
} from "../server/modules/auAwards/fwcClient";
import { buildAuPublicHolidaySeed } from "../server/modules/auAwards/auHolidaySeed";
import {
  AU_JURISDICTIONS,
  createEbaSchema,
  insertPublicHolidaySchema,
} from "../shared/auAwards";

test("parseFinancialYear parses 2026-27 and 2026-2027 cleanly", () => {
  const fy1 = parseFinancialYear("2026-27");
  assert.deepEqual(fy1, {
    financialYear: "2026-27",
    startYear: 2026,
    endYear: 2027,
    operativeFrom: "2026-07-01",
    operativeTo: "2027-06-30",
  });

  const fy2 = parseFinancialYear("2027-2028");
  assert.equal(fy2.financialYear, "2027-28");
  assert.equal(fy2.operativeFrom, "2027-07-01");
  assert.equal(fy2.operativeTo, "2028-06-30");

  assert.throws(() => parseFinancialYear("2026-28"), /Invalid financial year/);
  assert.throws(() => parseFinancialYear("not-a-year"), /Invalid financial year/);
});

test("getFinancialYearForDate assigns July+ to the starting FY and Jan-Jun to prior FY", () => {
  assert.equal(getFinancialYearForDate("2026-06-30"), "2025-26");
  assert.equal(getFinancialYearForDate("2026-07-01"), "2026-27");
  assert.equal(getFinancialYearForDate("2027-01-26"), "2026-27");
  assert.equal(getFinancialYearForDate("2027-06-30"), "2026-27");
  assert.equal(getFinancialYearForDate("2027-07-01"), "2027-28");
});

test("buildAuPublicHolidaySeed covers all 8 AU jurisdictions with no duplicate keys", () => {
  const rows = buildAuPublicHolidaySeed();
  assert.ok(rows.length >= 150, `Expected >= 150 seeded AU holiday rows, got ${rows.length}`);

  const seen = new Set<string>();
  const jurisdictionsPresent = new Set<string>();

  for (const row of rows) {
    assert.equal(row.countryCode, "AU");
    assert.match(row.holidayDate, /^\d{4}-\d{2}-\d{2}$/);
    jurisdictionsPresent.add(row.jurisdiction);
    const key = `${row.countryCode}|${row.jurisdiction}|${row.holidayDate}|${row.name}`;
    assert.ok(!seen.has(key), `Duplicate holiday seed key: ${key}`);
    seen.add(key);
  }

  for (const j of AU_JURISDICTIONS) {
    assert.ok(jurisdictionsPresent.has(j), `Missing jurisdiction ${j} in AU holiday seed`);
  }

  // Confirm SA part-day Christmas Eve & regional QLD Ekka are represented
  const saXmasEve = rows.find(
    (r) => r.jurisdiction === "SA" && r.holidayDate === "2026-12-24" && r.isPartDay,
  );
  assert.ok(saXmasEve, "Expected SA 2026 Christmas Eve part-day holiday");
  assert.equal(saXmasEve.partDayStart, "19:00");
  assert.equal(saXmasEve.partDayEnd, "24:00");

  const qldEkka = rows.find(
    (r) => r.jurisdiction === "QLD" && r.holidayDate === "2026-08-12" && r.isRegional,
  );
  assert.ok(qldEkka, "Expected QLD 2026 Ekka regional holiday");
});

test("insertPublicHolidaySchema validates YYYY-MM-DD dates and required fields", () => {
  const ok = insertPublicHolidaySchema.parse({
    countryCode: "AU",
    jurisdiction: "NSW",
    holidayDate: "2026-10-05",
    name: "Labour Day",
  });
  assert.equal(ok.jurisdiction, "NSW");
  assert.equal(ok.holidayDate, "2026-10-05");

  assert.throws(() =>
    insertPublicHolidaySchema.parse({
      countryCode: "AU",
      jurisdiction: "NSW",
      holidayDate: "05/10/2026",
      name: "Labour Day",
    }),
  );
});

test("classifyPenaltyEmploymentBasis separates casual vs full-time/part-time accurately", () => {
  assert.equal(
    classifyPenaltyEmploymentBasis("Casual adult employees other than shiftworkers—ordinary and penalty rates"),
    "casual",
  );
  assert.equal(
    classifyPenaltyEmploymentBasis("Casual rates—inclusive of 25% casual loading in accordance with clause 11.1(a)"),
    "casual",
  );
  assert.equal(
    classifyPenaltyEmploymentBasis("Full-time and part-time adult employees other than shiftworkers—overtime rates"),
    "full_part_time",
  );
  assert.equal(
    classifyPenaltyEmploymentBasis("Registered nurses—aged care employees: Full-time and part-time employees—ordinary and penalty rates"),
    "full_part_time",
  );
  assert.equal(
    classifyPenaltyEmploymentBasis(
      "Casual adult shiftworkers—ordinary and penalty rates",
      "Permanent night",
    ),
    "casual",
  );
  assert.equal(
    classifyPenaltyEmploymentBasis("General overtime rates"),
    "all",
  );
});

test("createEbaSchema validates EBA code and required fields", () => {
  const ok = createEbaSchema.parse({
    code: "EBA-ACME-2026",
    name: "Acme Resources Enterprise Agreement 2026",
    ebaAgreementId: "AE521400",
    ebaEmployerName: "Acme Resources Pty Ltd",
    financialYear: "2026-27",
  });
  assert.equal(ok.code, "EBA-ACME-2026");

  assert.throws(() =>
    createEbaSchema.parse({
      code: "bad code with spaces",
      name: "Test EBA",
    }),
  );
});
