# Pay frequency: design and plan

> Design record from when this was built; it is not kept up to date. How it works now: [invoicing.md](../features/invoicing.md).

Approved by the user on 2026-12-17.

## Why

Every approved timesheet created its own invoices, so weekly timesheets on a contract paid monthly gave 4 or 5
invoices a month. The contract now says how often the worker is paid, and invoices follow that.

## Rules

- `contracts.payFrequency`: weekly / fortnightly / semi_monthly / monthly. Shown beside Timesheet Frequency, default =
  the timesheet frequency, never more frequent than it. Fortnightly timesheets can be paid fortnightly or monthly
  (a half-month does not line up with fortnights).
- **Empty = the old behaviour** (one set of invoices per timesheet, fixed amounts on each). Existing contracts are
  not touched until someone sets a pay frequency.
- A timesheet belongs to the pay period its **last day** falls in (29 Dec – 4 Jan → January).
- Pay periods: monthly = calendar month, or the timesheet's own month when timesheets are monthly; semi-monthly =
  1–15 and 16–end; weekly = the timesheet week; fortnightly = the timesheet fortnight, or the first two timesheet
  weeks and then every two weeks.
- Pay dates count from the end of the pay period.
- Approval adds the timesheet's lines to the **draft** invoice of that pay period, or creates it. One draft per
  contract, invoice category and pay period. SDP issues and sends it as before.
- An invoice that was ever issued is never added to: a late timesheet gets a new one.
- A cancelled or deleted invoice frees its timesheets.
- Percentage fees are calculated per timesheet. Fixed fees are charged once per pay period and category.
- A fixed client price follows its own Billing Frequency (per project = once for the contract).
- The invoice date is the later of the pay period's end and the last approval; the due date keeps the payment terms.
- AU pay interpretation is unchanged: a timesheet joins the invoice when it is confirmed.

## Approaches considered

1. **Draft that fills up (chosen).** No scheduled job, nothing is blocked by a missing timesheet.
2. Create the invoice on the pay date. Needs a scheduler, which the app does not have (autoscale hosting).
3. Create it when every timesheet is approved. One missing timesheet holds the whole invoice back.

## Plan

1. `shared/payPeriods.ts` (pure) + `tests/pay-periods.test.ts`; `payFrequency` in `generatePeriodSchedule`.
2. Schema: `contracts.payFrequency`, `sdp_invoices.payPeriodKey` (**`npm run db:push`, run by the user**).
3. Server check on `POST` / `PUT /api/contracts` (`PAY_FREQUENCY_INVALID`), change log, renewal copy, key-terms summary.
4. `server/modules/timesheetApproval/`: pay period plan (what is already charged), draft create / append in one
   transaction under a per-contract lock, coverage through `sdp_invoice_timesheets`.
5. Invoice payloads: combined hours, the list of timesheets and "n of m timesheets approved".
6. Wizard, AI chat, contract details, signing page, invoice screens.
7. Full flow on a temporary database; docs.

## Cases the tests must pin

- A week that crosses two months, and a first partial week.
- A late timesheet after the invoice was issued: new invoice, fixed fee not repeated.
- The same timesheet approved twice: nothing is added twice.
- Two timesheets approved at the same moment: one draft, one fixed fee.
- Weekly pay with a monthly fixed price: the price once, and percentage fees do not fall back to the worker cost.
