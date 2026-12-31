# Documentation

| Folder | Holds | Kept up to date? |
|---|---|---|
| [features/](features/) | How each feature works today: rules, server, client | Yes, with every change |
| [handbook/](handbook/) | Two PDFs for people new to the project: [project guide](handbook/sdp-global-pay-guide.pdf), [roles and access](handbook/roles-and-access.pdf). Made from `handbook/source/` with `node docs/handbook/source/build.mjs` | When a role or a main flow changes |
| [guides/](guides/) | How to do something, and the system overview | Yes |
| [design/](design/) | Why and how a feature was first built | No, a record |
| [plans/](plans/) | Work that is not built yet | Until it is built, then it moves to `design/` |
| [security/](security/) | Security audit and what was fixed | With each audit |

`features/`, `handbook/`, `security/` and `design/ai-integration.md` are ignored by git, like the `CLAUDE.md` files, so they exist only on machines that have them.

## Features

[contracts](features/contracts.md) · [contract-signing](features/contract-signing.md) · [contract-lifecycle](features/contract-lifecycle.md) · [billing-terms](features/billing-terms.md) · [invoicing](features/invoicing.md) · [timesheets](features/timesheets.md) · [workers](features/workers.md) · [businesses](features/businesses.md) · [employing-entities](features/employing-entities.md) · [quotes](features/quotes.md) · [cost-settings](features/cost-settings.md) · [au-awards](features/au-awards.md) · [ai](features/ai.md) · [ai-contract-drafting](features/ai-contract-drafting.md)

## Guides

- [payroll-dev-setup-for-claude.md](guides/payroll-dev-setup-for-claude.md): the same for the Dev projects, written as a task for Claude in the browser
- [payroll-replit-setup.md](guides/payroll-replit-setup.md): what to set up by hand on Replit for payroll
- [deployment.md](guides/deployment.md): deploying to production
- [system-overview.md](guides/system-overview.md): roles, features and architecture in plain words

## Design records

- [quotes.md](design/quotes.md), [quote-calculation-bases.md](design/quote-calculation-bases.md)
- [pay-frequency.md](design/pay-frequency.md)
- [billing-terms.md](design/billing-terms.md)
- [ai-integration.md](design/ai-integration.md)

## Plans

- [payroll-build.md](plans/payroll-build.md): how payroll is built, step by step, for Replit
- [worker-country-onboarding.md](plans/worker-country-onboarding.md): worker details per country (not built)

## Security

- [security-audit.md](security/security-audit.md)

## Rules

- File names: lower case with dashes, no dates and no `PLAN-` prefix; the folder says what it is.
- Only `README.md`, `CLAUDE.md` and `replit.md` (read by Replit) live in the project root.
