# Quote presentation and calculation bases

> Design record from when this was built; it is not kept up to date. How it works now: [quotes.md](../features/quotes.md).

## Scope

This change implements compact preview explanations, independent client quote
units, and calculation bases for employer costs and percentage SDP fees.
Worker remuneration packages, employee deductions, and payroll execution are
not implemented in this phase. Future pay-item definitions must reuse the
contract remuneration source rather than create a quote-only catalogue.

## Using the quote editor

- **Present client quote as** selects hourly, daily, monthly, or annual figures
  independently of the worker's pay basis. Existing saved quotes default to
  monthly presentation.
- Hourly conversion divides annual figures by hours/week × weeks/year. Daily
  conversion uses days/week × weeks/year. Monthly divides by 12.
- Preview and PDF use the same conversions for pay, every cost, fees, totals,
  and comparison-currency amounts. Display changes do not change annual costs.
- Working-time assumptions are shown when needed, including when annual pay
  is presented hourly or daily. Blank/zero required assumptions block saving.
- Cost information buttons show the description, calculation basis, included
  costs, and effective annual base. PDFs place explanations in an appendix.

## Maintaining calculation bases

In the existing country/state Cost Settings, each percentage employer cost can
include selected other cost items in addition to gross pay. No selection means
gross pay only. Dependencies use stable country item keys. Quote defaults copy
the selected rules and resolve them to the quote's own cost-line IDs.

For example, to estimate Australian payroll tax on wages plus employer super,
select the super item in the state payroll-tax item's calculation base. Leave
the super item's additional-cost selection empty: it must not include itself.
Rates and eligibility remain the administrator's responsibility. This change
does not certify statutory assumptions or automatically rewrite existing rules.
Costs inapplicable to the selected engagement, or unticked on the quote, do not
contribute to another item's calculation base.

Rules are evaluated by dependency, not display order. Missing references,
duplicate references, self-references, and circular dependencies are rejected.
Percentage caps apply to the calculated base, and flat items remain annual
fixed amounts. Removing a cost from the editor also removes references to it.

Each quote percentage fee can use:

1. Gross worker pay.
2. Total employer cost before SDP fees.
3. Gross pay plus selected employer costs.
4. Existing behavior, retained for older fee lines: gross pay normally, or the
   entered all-inclusive package for all-inclusive quotes.

New manually added fee lines explicitly default to gross pay. Fixed USD/month
fees and their FX conversion retain their existing behavior. SDP fees never
form part of another fee's or statutory cost's base.

All-inclusive reverse calculations use the same dependency rules. They solve
gross pay plus applicable employer costs against the inclusive budget. SDP fees
are added separately. A budget below fixed employer costs remains flagged as
insufficient rather than producing negative pay.

## Saved quotes

Cost dependencies and fee bases are stored in existing JSON snapshots.
Presentation basis has its own column. Saving/reopening and duplicating preserve
the selections; default-setting changes do not rewrite historical snapshots.
Explicitly reloading cost defaults replaces the current quote's cost rules.

## Production rollout

Apply `scripts/sql/quote-calculation-bases.sql` before deploying code that reads
the new columns. It is transactional, additive, and safe to run repeatedly:

- `quotes.presentation_basis`, default `monthly`.
- `country_cost_items.basis_cost_keys`, default empty array.

The migration has been applied to development only. No production data was
changed. No forced schema-wide database push is required.

After release, configure required employer-cost dependencies in Cost Settings;
existing country rules are deliberately not silently changed by migration.

## Verification

Run:

```sh
node --import tsx --test tests/quote-enhancements.test.ts
npm run check
npm run build
```

Tests cover dependent/capped/fixed costs, inclusive reverse calculations,
excluded costs, fee bases, invalid graphs, currency/unit conversions, legacy
behavior, draft round trips, missing conversion inputs, and actual PDF creation.
Development database persistence was also checked in a rolled-back transaction.

Component-level eligible earnings, employee tax/deductions, salary sacrifice,
and year-to-date payroll calculations remain future pay-package/payroll work.
