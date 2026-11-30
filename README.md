# Pekárna Košile – bakery pilot

A web application for a small Czech bakery. It replaces the paper reservation sheets and the owner's spreadsheet planning with one system for reservations (online and by phone), production planning, purchasing, stock, costing and a small owner dashboard. It is a multi-tenant SaaS pilot; the only tenant is the fictional bakery Pekárna Košile.

## What problem it solves

- Reservations were written by hand; the bakery had no reliable overview of what is reserved, sold or left over.
- Production planning was intuitive, so capacity, labour and availability sometimes disagreed with the reservations.
- The owner ordered ingredients from experience and occasionally ran out of a raw material.
- Pricing was corrected occasionally from monthly totals; per-product cost and margin were hard to see.

The business case is in [projekt/index.md](projekt/index.md); the normative implementation plan is [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).

## Features by role

- **Customer (public):** catalog with per-day and per-slot availability, allergens, seasonality and prep-day-before hints; basket; online reservation within the rules; my reservations with cancellation.
- **STAFF (prodavačka):** phone reservations with customer search and inline creation, pickup by slot with status changes and a print sheet, reservation list/edit, day closure, standing orders and their conflicts, the e-mail outbox, read-only production plan.
- **BAKER:** production plan with task check-off, timeline, oven/labour usage, walk-in overrides (read-only for tasks), stock with inventory count and write-off, purchase order receiving and printing.
- **OWNER:** everything above plus the dashboard, plan closing and walk-in overrides, catalog administration (ingredients with price history, intermediates, products and defaults), operations settings, costing/pricing with simulations, chart of reservation channels and demo reset in demo mode.

## Architecture

- `packages/domain` – pure TypeScript business logic (time, calendar, recipes, capacity, planning, availability, rules, purchasing, costing), tested with Vitest. No I/O, so it is shared by the API and – where useful – the web.
- `packages/contracts` – zod schemas and DTO types shared by API and web.
- `packages/db` – Drizzle schema, migrations, `createDb`, migrations helpers. Business dates are strings, money is integer haléře, quantities are base units.
- `apps/api` – NestJS 12 REST API: tenancy, auth, catalog, operations, reservations, standing orders, inventory/purchasing, planning, costing, dashboard, scheduled jobs, seed CLI and demo simulation.
- `apps/web` – Next.js 16 App Router UI in Czech: public catalog, customer portal, staff screens, owner administration, dashboard and demo banner.

One-line key decisions:

- Business time comes from the API clock (`ClockService`), never from the browser; one domain rule set is used by both sides.
- The plan is the single source of truth for availability and purchasing; orders are proposed when a cycle closes.
- Staff product metadata comes from the availability endpoint (so phone-only products stay visible); the public catalog is only for public pages.
- The demo runs through the real services and a deterministic PRNG, so the history is reproducible and the plausibility checks are meaningful.

## Local setup and commands

Node 24 and pnpm 10.33 are required.

```bash
nvm use                                      # Node 24
corepack enable pnpm
docker compose up -d postgres                # Postgres 17 on 127.0.0.1:54329
cp -n .env.example .env
pnpm install
pnpm typecheck                               # builds packages and typechecks all projects
pnpm test:unit                               # domain and contracts unit tests
pnpm test:api                                # API integration tests (bakery_test)
pnpm test:e2e                                # Playwright end-to-end tests
pnpm seed:base                               # base master data into bakery_dev
pnpm seed:demo                               # full 90-day demo history into bakery_dev
pnpm dev:api                                 # API on :4000
pnpm dev:web                                 # web on :3000
```

Other scripts: `pnpm build:packages`, `pnpm db:generate`, `pnpm db:migrate`, `pnpm format`, and in `apps/web` the `screenshots` script.

## Demo accounts

All demo users use the password `Kosile2026!`. All names, addresses and companies are fictional.

| E-mail | Role |
|---|---|
| `majitel@kosile.example` | OWNER (Karel Košťál) |
| `prodavacka@kosile.example` | STAFF (Jana Malá) |
| `pekar@kosile.example` | BAKER (Petr Vlček) |
| `pekar2@kosile.example` | BAKER (Tomáš Holub) |
| `zakaznik@kosile.example` | CUSTOMER (Eva Svobodová) |
| `zakaznik2@kosile.example` | CUSTOMER (Martin Dvořák) |
| `firma@kosile.example` | CUSTOMER (Kavárna Na Rohu, B2B) |

`pnpm seed:demo` creates a deterministic 90-day history plus 240 fictional retail customers; the demo mode banner and nightly reset are described in stage E33 of the plan.

## Deployment

The production stack for Roští.cz, image builds and the local production smoke test are described in [docs/deployment.md](docs/deployment.md).

## Documentation

- [docs/demo-guide.cs.md](docs/demo-guide.cs.md) – 12-step demo walkthrough (Czech).
- [docs/pitch-notes.cs.md](docs/pitch-notes.cs.md) – notes for writing the application text (Czech).
- [docs/deployment.md](docs/deployment.md) – deployment to Roští.cz.
