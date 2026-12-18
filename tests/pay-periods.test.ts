import { test } from "node:test";
import assert from "node:assert/strict";
import {
  adjustPayFrequency,
  allowedPayFrequencies,
  checkPayFrequency,
  fixedPricePeriodsFor,
  payPeriodFor,
  type PayPeriodContract,
} from "../shared/payPeriods";
import { countTimesheetPeriods, generatePeriodSchedule, groupScheduleByPayPeriod } from "../shared/timesheetPeriodCalculator";

const weekly = (over: Partial<PayPeriodContract> = {}): PayPeriodContract => ({
  payFrequency: "monthly",
  timesheetFrequency: "weekly",
  timesheetCalculationMethod: "monday_sunday",
  startDate: "2026-12-07", // Monday
  endDate: null,
  ...over,
});

const span = (p: { start: string; end: string } | null) => p && `${p.start}..${p.end}`;

// ─── Which frequencies are offered ──────────────────────────────────────────

test("pay can never be more frequent than timesheets", () => {
  assert.deepEqual(allowedPayFrequencies("weekly"), ["weekly", "fortnightly", "semi_monthly", "monthly"]);
  assert.deepEqual(allowedPayFrequencies("fortnightly"), ["fortnightly", "monthly"]);
  assert.deepEqual(allowedPayFrequencies("semi_monthly"), ["semi_monthly", "monthly"]);
  assert.deepEqual(allowedPayFrequencies("monthly"), ["monthly"]);
});

test("the check refuses a pay frequency the timesheets cannot fill", () => {
  assert.equal(checkPayFrequency({ payFrequency: "monthly", timesheetFrequency: "weekly", requiresTimesheet: true }), null);
  assert.equal(checkPayFrequency({ payFrequency: null, timesheetFrequency: "weekly", requiresTimesheet: true }), null);
  assert.match(checkPayFrequency({ payFrequency: "weekly", timesheetFrequency: "monthly", requiresTimesheet: true })!, /Pay frequency/);
  assert.match(checkPayFrequency({ payFrequency: "daily", timesheetFrequency: "weekly", requiresTimesheet: true })!, /Pay frequency/);
  // Without timesheets the field means nothing, so it cannot block a save.
  assert.equal(checkPayFrequency({ payFrequency: "weekly", timesheetFrequency: "monthly", requiresTimesheet: false }), null);
});

test("changing the timesheet frequency keeps the pay frequency valid", () => {
  // Same as the timesheet before → follows it.
  assert.equal(adjustPayFrequency({ pay: "weekly", previousTimesheet: "weekly", nextTimesheet: "fortnightly" }), "fortnightly");
  // Chosen separately and still possible → kept.
  assert.equal(adjustPayFrequency({ pay: "monthly", previousTimesheet: "weekly", nextTimesheet: "fortnightly" }), "monthly");
  // No longer possible → the timesheet frequency.
  assert.equal(adjustPayFrequency({ pay: "fortnightly", previousTimesheet: "weekly", nextTimesheet: "monthly" }), "monthly");
  // An old contract with no pay frequency stays that way.
  assert.equal(adjustPayFrequency({ pay: "", previousTimesheet: "weekly", nextTimesheet: "monthly" }), "");
});

// ─── Which pay period a timesheet belongs to ────────────────────────────────

test("no pay frequency means no pay period (one invoice per timesheet, as before)", () => {
  assert.equal(payPeriodFor(weekly({ payFrequency: null }), "2026-12-13"), null);
  assert.equal(payPeriodFor(weekly({ payFrequency: "" }), "2026-12-13"), null);
});

test("weekly timesheets paid monthly: the month the week ends in", () => {
  assert.equal(span(payPeriodFor(weekly(), "2026-12-27")), "2026-12-07..2026-12-31");
  // 28 Dec – 3 Jan goes on January.
  assert.equal(span(payPeriodFor(weekly(), "2027-01-03")), "2027-01-01..2027-01-31");
});

test("timestamps and plain dates give the same period", () => {
  const a = payPeriodFor(weekly({ startDate: new Date("2026-12-07T00:00:00Z") }), new Date("2027-01-03T00:00:00Z"));
  assert.deepEqual(a, payPeriodFor(weekly(), "2027-01-03"));
});

test("the key does not change when the contract is extended", () => {
  const short = payPeriodFor(weekly({ endDate: "2027-01-20" }), "2027-01-10")!;
  const extended = payPeriodFor(weekly({ endDate: "2027-06-30" }), "2027-01-10")!;
  assert.equal(short.end, "2027-01-20");
  assert.equal(extended.end, "2027-01-31");
  assert.equal(short.key, extended.key);
});

test("semi-monthly halves, February included", () => {
  const c = weekly({ payFrequency: "semi_monthly", startDate: "2027-02-01" });
  assert.equal(span(payPeriodFor(c, "2027-02-14")), "2027-02-01..2027-02-15");
  assert.equal(span(payPeriodFor(c, "2027-02-21")), "2027-02-16..2027-02-28");
});

test("weekly timesheets paid fortnightly: the first two weeks, then every two weeks", () => {
  const c = weekly({ payFrequency: "fortnightly", startDate: "2026-12-09" }); // Wednesday
  assert.equal(span(payPeriodFor(c, "2026-12-13")), "2026-12-09..2026-12-20");
  assert.equal(span(payPeriodFor(c, "2026-12-20")), "2026-12-09..2026-12-20");
  assert.equal(span(payPeriodFor(c, "2026-12-27")), "2026-12-21..2027-01-03");
  assert.equal(span(payPeriodFor(c, "2027-01-03")), "2026-12-21..2027-01-03");
});

test("monthly timesheets that start on the 15th are paid on that same month", () => {
  const c = weekly({ timesheetFrequency: "monthly", timesheetCalculationMethod: "15", startDate: "2026-12-15" });
  assert.equal(span(payPeriodFor(c, "2027-01-14")), "2026-12-15..2027-01-14");
  assert.equal(span(payPeriodFor(c, "2027-02-14")), "2027-01-15..2027-02-14");
});

test("same frequency for both: every timesheet period is its own pay period", () => {
  const cases: Array<[string, string]> = [
    ["weekly", "monday_sunday"], ["weekly", "thursday_wednesday"], ["weekly", "sunday_saturday"],
    ["fortnightly", "week_1"], ["fortnightly", "week_2"],
    ["semi_monthly", "1st_15th"], ["monthly", "1"], ["monthly", "20"],
  ];
  for (const [frequency, method] of cases) {
    for (const startDate of ["2026-12-06", "2026-12-09", "2026-12-31"]) {
      const c = weekly({ payFrequency: frequency, timesheetFrequency: frequency, timesheetCalculationMethod: method, startDate });
      for (const p of generatePeriodSchedule(c, 8)) {
        const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        assert.equal(span(payPeriodFor(c, day(p.end))), `${day(p.start)}..${day(p.end)}`, `${frequency}/${method} from ${startDate}`);
      }
    }
  }
});

// ─── How many timesheets a pay period waits for ─────────────────────────────

test("expected timesheets per pay period", () => {
  const c = weekly();
  assert.equal(countTimesheetPeriods(c, payPeriodFor(c, "2026-12-27")!), 3); // ends 13, 20, 27 Dec
  assert.equal(countTimesheetPeriods(c, payPeriodFor(c, "2027-01-03")!), 5); // ends 3, 10, 17, 24, 31 Jan
  const ending = weekly({ endDate: "2027-01-13" });
  assert.equal(countTimesheetPeriods(ending, payPeriodFor(ending, "2027-01-03")!), 3); // 3, 10 and the short last week
});

test("expected timesheets still work years into an open contract", () => {
  const c = weekly({ startDate: "2020-01-06" });
  assert.equal(countTimesheetPeriods(c, payPeriodFor(c, "2027-01-10")!), 5);
});

// ─── Pay dates ──────────────────────────────────────────────────────────────

test("pay dates count from the end of the pay period", () => {
  const schedule = { paymentScheduleType: "days_after", paymentDaysAfterPeriod: 3 };
  const pay = (c: PayPeriodContract) =>
    generatePeriodSchedule({ ...c, ...schedule }, 4).map((p) => `${p.payDate.getFullYear()}-${p.payDate.getMonth() + 1}-${p.payDate.getDate()}`);
  assert.deepEqual(pay(weekly()), ["2027-1-3", "2027-1-3", "2027-1-3", "2027-2-3"]);
  assert.deepEqual(pay(weekly({ payFrequency: null })), ["2026-12-16", "2026-12-23", "2026-12-30", "2027-1-6"]);
});

// ─── Pay period shown beside each timesheet period ──────────────────────────

test("each timesheet period carries the pay period it is paid in", () => {
  const schedule = generatePeriodSchedule(weekly(), 8);
  // December is cut to the contract start; the week that ends on 3 Jan is paid with January.
  assert.deepEqual(schedule.map((p) => span(p.payPeriod)), [
    ...Array(3).fill("2026-12-07..2026-12-31"),
    ...Array(5).fill("2027-01-01..2027-01-31"),
  ]);
  assert.deepEqual(groupScheduleByPayPeriod(schedule).map((p) => p.payPeriodRowSpan), [3, 0, 0, 5, 0, 0, 0, 0]);
});

test("a schedule cut short spans only the rows it shows", () => {
  const rows = groupScheduleByPayPeriod(generatePeriodSchedule(weekly(), 5));
  assert.deepEqual(rows.map((p) => p.payPeriodRowSpan), [3, 0, 0, 2, 0]);
});

test("without a pay frequency every timesheet period stands alone", () => {
  const rows = groupScheduleByPayPeriod(generatePeriodSchedule(weekly({ payFrequency: null }), 4));
  assert.deepEqual(rows.map((p) => p.payPeriod), [null, null, null, null]);
  assert.deepEqual(rows.map((p) => p.payPeriodRowSpan), [1, 1, 1, 1]);
});

test("same frequency for both: one row per pay period", () => {
  const rows = groupScheduleByPayPeriod(generatePeriodSchedule(weekly({ payFrequency: "weekly" }), 4));
  assert.deepEqual(rows.map((p) => p.payPeriodRowSpan), [1, 1, 1, 1]);
  assert.equal(span(rows[1].payPeriod), "2026-12-14..2026-12-20");
});

// ─── Fixed client price ─────────────────────────────────────────────────────

const ranges = (c: PayPeriodContract & { fixedBillingFrequency?: string | null }, start: string, end: string) =>
  fixedPricePeriodsFor(c, start, end).map(span);

test("a fixed price follows its own billing frequency", () => {
  const monthly = { ...weekly(), fixedBillingFrequency: "monthly" };
  assert.deepEqual(ranges(monthly, "2026-12-14", "2026-12-20"), ["2026-12-07..2026-12-31"]);
  assert.deepEqual(ranges(monthly, "2026-12-28", "2027-01-03"), ["2027-01-01..2027-01-31"]);
  // The form shows "Monthly" when nothing is stored.
  assert.deepEqual(ranges({ ...weekly(), fixedBillingFrequency: null }, "2026-12-14", "2026-12-20"), ["2026-12-07..2026-12-31"]);
  assert.deepEqual(ranges({ ...weekly(), fixedBillingFrequency: "weekly" }, "2026-12-14", "2026-12-20"), ["2026-12-14..2026-12-20"]);
});

test("a weekly price on a monthly timesheet is charged for each week that ended in it", () => {
  const c = { ...weekly({ timesheetFrequency: "monthly", timesheetCalculationMethod: "1", startDate: "2026-12-01" }), fixedBillingFrequency: "weekly" };
  assert.equal(ranges(c, "2026-12-01", "2026-12-31").length, 4); // 6, 13, 20, 27 Dec
  assert.equal(ranges(c, "2027-01-01", "2027-01-31").length, 5); // 3, 10, 17, 24, 31 Jan
});

test("a per-project price has one key for the whole contract", () => {
  const c = { ...weekly(), fixedBillingFrequency: "per_project" };
  const a = fixedPricePeriodsFor(c, "2026-12-14", "2026-12-20");
  const b = fixedPricePeriodsFor(c, "2027-03-01", "2027-03-07");
  assert.equal(a.length, 1);
  assert.equal(a[0].key, b[0].key);
});
