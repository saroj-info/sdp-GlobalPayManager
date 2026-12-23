/**
 * Suggested periods in the create-timesheet dialog: picking one generates the day fields.
 * Run: npm test
 */
import assert from "node:assert/strict";
import test from "node:test";
import { breakProblem, calcHours, existingPeriodKeysFor, suggestedPeriodCutoff } from "../client/src/features/timesheets/lib/timesheetDraft";
import { generatePeriodSchedule } from "../shared/timesheetPeriodCalculator";

test("an open-ended contract still gets periods long after it started", () => {
  const today = new Date(2026, 11, 17);
  const ahead = new Date(2027, 2, 17);
  for (const timesheetFrequency of ["weekly", "fortnightly", "semi_monthly", "monthly"]) {
    const schedule = generatePeriodSchedule(
      { startDate: "2023-01-02", until: ahead, timesheetFrequency, timesheetCalculationMethod: null },
      24,
    );
    assert.ok(schedule.some((p) => p.start <= today && p.end >= today), `${timesheetFrequency}: covers today`);
    assert.ok(schedule[schedule.length - 1].end >= ahead, `${timesheetFrequency}: reaches the lookahead`);
  }
});

test("without `until` the number of periods is unchanged", () => {
  const input = { startDate: "2026-01-05", timesheetFrequency: "weekly", timesheetCalculationMethod: "monday_sunday" };
  assert.equal(generatePeriodSchedule(input).length, 8);
  assert.equal(generatePeriodSchedule(input, 24).length, 24);
});

test("`until` does not run past the contract end", () => {
  const schedule = generatePeriodSchedule(
    { startDate: "2026-12-07", endDate: "2026-12-19", until: new Date(2027, 2, 1), timesheetFrequency: "weekly" },
    24,
  );
  assert.equal(schedule.length, 2);
  assert.equal(schedule[1].end.getDate(), 19);
});

test("only the selected contract's own timesheets hide a period", () => {
  const timesheets = [
    { contractId: "a", status: "draft", periodStart: "2026-12-01", periodEnd: "2026-12-31" },
    { contractId: "b", status: "approved", periodStart: "2026-11-01", periodEnd: "2026-11-30" },
  ];
  assert.deepEqual([...existingPeriodKeysFor(timesheets, "a")], ["2026-12-01_2026-12-31"]);
  assert.deepEqual([...existingPeriodKeysFor(timesheets, "b")], ["2026-11-01_2026-11-30"]);
  assert.deepEqual([...existingPeriodKeysFor(timesheets, "c")], []);
});

test("a contract that has ended offers all its periods, for every frequency", () => {
  const today = new Date(2026, 11, 17);
  const expected = { weekly: 5, fortnightly: 3, semi_monthly: 2, monthly: 1 };
  for (const [timesheetFrequency, count] of Object.entries(expected)) {
    const schedule = generatePeriodSchedule({ startDate: "2026-10-01", endDate: "2026-10-31", timesheetFrequency }, 200);
    const cutoff = suggestedPeriodCutoff(today, schedule[schedule.length - 1].end);
    assert.equal(schedule.filter((p) => !cutoff || p.end >= cutoff).length, count, timesheetFrequency);
  }
});

test("a running contract only offers periods that ended within the last week", () => {
  const today = new Date(2026, 11, 17);
  assert.deepEqual(suggestedPeriodCutoff(today, new Date(2027, 1, 28)), new Date(2026, 11, 10));
  assert.deepEqual(suggestedPeriodCutoff(today, new Date(2026, 11, 10)), new Date(2026, 11, 10));
});

test("a long contract with an end date still reaches today", () => {
  const schedule = generatePeriodSchedule(
    { startDate: "2021-01-04", endDate: "2030-12-31", until: new Date(2026, 11, 17), timesheetFrequency: "weekly" },
    200,
  );
  assert.ok(schedule[schedule.length - 1].end >= new Date(2026, 11, 17));
});

test("hours are the shift less the break, and the break is in hours", () => {
  assert.equal(calcHours("09:00", "17:00", ""), 8);
  assert.equal(calcHours("09:00", "17:00", "1"), 7);
  assert.equal(calcHours("09:00", "17:00", "0.5"), 7.5);
  assert.equal(calcHours("22:00", "06:00", "0.5"), 7.5, "a night shift ends the next day");
  assert.equal(calcHours("09:00", "", "1"), 0, "no end time yet");
  assert.equal(calcHours("09:00", "17:00", "30"), 0, "minutes typed as hours leave nothing");
});

test("a break as long as the shift is reported, not silently turned into zero hours", () => {
  assert.equal(breakProblem("09:00", "17:00", "1"), null);
  assert.equal(breakProblem("09:00", "17:00", ""), null);
  assert.equal(breakProblem("09:00", "", "30"), null, "nothing to compare with yet");
  assert.match(breakProblem("09:00", "17:00", "30") ?? "", /0\.5 = 30 minutes/);
  assert.match(breakProblem("09:00", "17:00", "8") ?? "", /longer than the shift/);
  assert.equal(breakProblem("22:00", "06:00", "7.5"), null, "night shift of 8 hours");
});
