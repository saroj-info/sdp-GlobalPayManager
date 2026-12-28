# SDP Global Pay

Workforce management for global hiring: contracts, timesheets, invoices and payslips for employees and contractors, with an SDP admin console.

React 18 and Vite on the client, Express and Drizzle on Postgres on the server, shared types in `shared/`.

## Run it

1. `npm install`
2. Create `.env` with at least `DATABASE_URL`, `JWT_SECRET` and `TOTP_ENCRYPTION_KEY` (32 characters or more). Set `USE_LOCAL_OBJECT_STORAGE=true` to keep uploads on disk.
3. `npm run db:push` to create the tables.
4. `npm run dev`, then open http://localhost:5000.

| Command | Does |
|---|---|
| `npm run dev` | API and client on one port, restarts on save |
| `npm run check` | Type check |
| `npm test` | Tests (no database needed) |
| `npm run build` / `npm run start` | Production build / run it |
| `npm run db:push` | Applies `shared/schema.ts` to the database |

## Layout

| Folder | Holds |
|---|---|
| `client/src/features/<feature>/` | Pages, components, hooks and helpers of one feature |
| `client/src/components/` | Shared components and layout |
| `server/modules/<feature>/` | `routes.ts` (URLs and access), `controller.ts` (request and response), `service.ts` (rules) |
| `server/storage/` | Database queries |
| `server/lib/`, `server/middleware/` | Shared helpers, authentication, error handling |
| `shared/` | Database schema and rules used by both sides |
| `scripts/` | One-off scripts and template seeds |
| `docs/` | Guides, feature files, designs and plans; start at [docs/README.md](docs/README.md) |

## Errors

Every failed request answers `{ "message", "code", "errors"? }`. On the server, throw an error from `server/lib/errors.ts` or return `fail(…)`, and wrap controllers in `handle()`. On the client, requests throw an `ApiError` (`client/src/lib/apiError.ts`).

Deployment: [docs/guides/deployment.md](docs/guides/deployment.md).
