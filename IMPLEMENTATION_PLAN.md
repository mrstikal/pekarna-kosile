# Implementation Plan – Pekárna Košile pilot

Version 1.0 · 2026-11-29

**Product:** a web application for a small bakery. It covers reservations (online and by phone), production planning, purchasing, stock and costing. It is a multi-tenant SaaS pilot; the only tenant is Pekárna Košile.

**Sources:** [projekt/zakladni-plan.md](projekt/zakladni-plan.md) (approved basic plan, in Czech) and the business case [projekt/00–04](projekt/index.md). Where this plan and the basic plan differ, this plan is normative.

**Structure:**
- Part 0: rules for the implementing agent.
- Part A: technical conventions.
- Part B: domain specification.
- Part C: stages E01–E35.
- Part D: consistency check of the plan.

---

## Part 0 – Rules for the implementing agent

### 0.1 Execution

1. Implement the stages E01 to E35 strictly in order. Every stage has the sections Goal, Depends on, Files, Instructions, Acceptance and Out of scope.
2. Parts A and B are normative for every stage. A stage cites them by section id (for example `B7.3`). Read every cited section before you implement the stage.
3. Never implement anything that belongs to a later stage. When a later stage extends a file, do not leave stub logic, placeholder endpoints or TODO branches for it.
4. Never make an architectural or product decision that this plan does not state. If a needed decision is missing or contradictory, fail the stage with `PLAN_UNCLEAR` and name the exact gap.
5. **Do not run scaffolding generators:** `nest new`, `nest generate`, `create-next-app`, `shadcn`, `npm init`, `drizzle-kit push` or `playwright init`. They create extra files (including nested `AGENTS.md`). Create every file by hand, as listed.
6. **Do not add dependencies** that are not listed in A1. Use the exact versions from A1.
7. The files in `apps/api/seed-data/` are provided inputs. Do not edit them, except the keys that `simulation.json` lists under `tunable`, and only in stage E33.
8. **Languages:**
   - English for code, identifiers, comments, file names and test names.
   - Czech for every text a user can see: UI, e-mails and API error messages. Use correct diacritics.
9. **TypeScript:**
   - Keep `strict` mode. Do not use `@ts-ignore` or `@ts-expect-error`.
   - Use `any` only where a snippet in this plan uses it.
   - Never use `import type` for a class that NestJS injects through a constructor: dependency injection needs the runtime import.
10. Keep each file focused. If a file you create grows beyond about 400 lines, split it by responsibility inside the same folder.

### 0.2 Environment (run before working on any stage)

```bash
source ~/.nvm/nvm.sh && nvm use            # .nvmrc selects Node 24
command -v pnpm >/dev/null || corepack enable pnpm   # pnpm 10.33.0 under Node 24
docker compose up -d postgres              # root docker-compose.yml (from E01)
until docker compose exec -T postgres pg_isready -U bakery >/dev/null 2>&1; do sleep 1; done
cp -n .env.example .env                    # first time only
pnpm install                               # whenever a package.json changed
```

- Postgres listens on `127.0.0.1:54329`. Ports 5432 and 55432 on this machine belong to another project, so never use them.
- Ports: API dev 4000, web dev 3000. The e2e tests use API 4100 and web 3100.

### 0.3 Acceptance

- Every command listed under a stage's **Acceptance** must exit with code 0 and show the stated observation. Run all of them.
- Items marked *(visual)* need a human. Record them as `NOT RUN`; they never block the stage.
- Tests written in a stage are part of its deliverables. Never delete, skip or weaken a test from an earlier stage.
- When an acceptance item says "full API suite", run `pnpm test:api`, which takes several minutes. When it says "full e2e suite", run `pnpm test:e2e`.

---

## Part A – Technical foundation

### A1 Toolchain and dependencies (exact versions)

Write exact versions (no `^` or `~`) in every `package.json`.

| Package | Version | Used in |
|---|---|---|
| Node.js | 24 (`.nvmrc` contains `24`) | all |
| pnpm | 10.33.0 (`"packageManager": "pnpm@10.33.0"`) | root |
| typescript | 6.0.3 (never 7.x, because ts-jest needs < 7) | all |
| @types/node | 24.19.4 | all |
| prettier | 3.10.1 | root |
| vitest | 5.1.2 | packages/* |
| luxon / @types/luxon | 3.7.2 / 3.7.6 | domain, web |
| zod | 4.6.7 | contracts, api, web |
| drizzle-orm | 0.45.4 | db, api |
| drizzle-kit | 0.31.11 | db (dev) |
| pg / @types/pg | 8.23.1 / 8.23.1 | db, api |
| @nestjs/common, @nestjs/core, @nestjs/platform-express, @nestjs/testing | 12.6.3 | api |
| @nestjs/schedule | 12.0.4 | api |
| reflect-metadata | 0.2.2 | api |
| rxjs | 7.8.2 | api |
| cookie-parser / @types/cookie-parser | 1.4.7 / 1.4.10 | api |
| nodemailer / @types/nodemailer | 10.6.1 / 8.0.2 | api |
| @types/express | 5.0.6 | api (dev) |
| jest / ts-jest / @types/jest | 30.5.2 / 29.4.15 / 30.0.0 | api (dev) |
| supertest / @types/supertest | 7.3.2 / 7.2.1 | api (dev) |
| source-map-support | 0.5.21 | api |
| next | 16.4.6 | web |
| react / react-dom | 19.3.1 / 19.3.1 | web |
| @types/react / @types/react-dom | 19.3.3 / 19.3.0 | web (dev) |
| tailwindcss / @tailwindcss/postcss | 4.3.5 / 4.3.5 | web (dev) |
| @tanstack/react-query | 5.108.4 | web |
| @playwright/test | 1.65.1 | web (dev) |

Do not add: ESLint, Turborepo, shadcn/ui, Radix, class-validator, Swagger, @nestjs/config, @nestjs/throttler, ORMs other than Drizzle, date libraries other than Luxon, chart libraries, PDF libraries or UUID libraries (use `crypto.randomUUID`).

The combination Nest 12 (ESM-only packages) + a CommonJS API project + TypeScript 6 + Jest 30 + ts-jest 29.4 was verified on this machine. So was Next 16 rewrites forwarding `Set-Cookie`. Follow the configuration in A3 and E02 exactly.

### A2 Repository layout

```
/                       pnpm workspace root
├─ .nvmrc  .gitignore  .env.example  package.json  pnpm-workspace.yaml  tsconfig.base.json
├─ docker-compose.yml   dev Postgres only (E01)
├─ docker-compose.rosti.yml   production stack for Roští.cz (E34)
├─ infra/postgres/init.sql    creates bakery_test and bakery_e2e databases
├─ packages/
│  ├─ domain/      @bakery/domain     pure TypeScript business logic, no I/O (E06–E10)
│  ├─ contracts/   @bakery/contracts  zod schemas and DTO types shared by api and web
│  └─ db/          @bakery/db         Drizzle schema, migrations, DB client helpers
├─ apps/
│  ├─ api/         @bakery/api        NestJS 12 REST API, jobs, seed and simulation
│  │  └─ seed-data/                   PROVIDED master data (do not edit)
│  └─ web/         @bakery/web        Next.js 16 UI (Czech)
├─ docs/           README assets, screenshots (E35)
├─ projekt/        business case (Czech), not touched by stages
└─ IMPLEMENTATION_PLAN.md
```

**Dependency direction:**
- `domain`, `contracts` and `db` do not import each other.
- `api` imports all three.
- `web` imports `domain` and `contracts`, never `db`.

### A3 Module system and TypeScript configuration

- **packages/\* and apps/api are CommonJS projects.**
  - Their `package.json` has `"type": "commonjs"`.
  - Their tsconfig uses `"module": "nodenext"` and `"moduleResolution": "nodenext"`.
  - Relative imports have no file extension.
  - NestJS 12 packages are ESM-only; Node 24 loads them through `require(esm)`, so no conversion is needed.
- **apps/web** uses Next's bundler resolution (`"module": "esnext"`, `"moduleResolution": "bundler"`).
- **`tsconfig.base.json`** (root):

```json
{
  "compilerOptions": {
    "target": "ES2023",
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "resolvePackageJsonExports": true,
    "esModuleInterop": true,
    "isolatedModules": true,
    "strict": true,
    "skipLibCheck": true,
    "declaration": true,
    "sourceMap": true,
    "forceConsistentCasingInFileNames": true
  }
}
```

- **Workspace packages** (`packages/domain`, `packages/contracts`, `packages/db`) are compiled with `tsc` to `dist/`. Each one has the following files:
  - `package.json` with `"main": "dist/index.js"`, `"types": "dist/index.d.ts"`, `"files": ["dist"]` (db: `["dist", "drizzle"]`) and no `exports` field.
  - Scripts: `"build": "tsc -p tsconfig.build.json"`, `"typecheck": "tsc -p tsconfig.json --noEmit"` and `"test": "vitest run"` (db has no tests).
  - `tsconfig.json`: extends `../../tsconfig.base.json`, `"compilerOptions": { "rootDir": ".", "types": ["node"], "noEmit": true }`, `"include": ["src", "vitest.config.mts"]`.
  - `tsconfig.build.json`: extends `./tsconfig.json`, `"compilerOptions": { "noEmit": false, "rootDir": "src", "outDir": "dist" }`, `"include": ["src"]`, `"exclude": ["src/**/*.test.ts", "src/**/*.fixture.ts"]`.
  - `vitest.config.mts`: `import { defineConfig } from 'vitest/config'; export default defineConfig({ test: { include: ['src/**/*.test.ts'] } });`
  - `src/index.ts`, which re-exports the public modules.
- Apps consume packages through `dist`. **Always run `pnpm build:packages` after you change a package**, before you typecheck or test an app. The root scripts in A5 do this automatically.

### A4 Environment variables

All variables live in the root `.env`, which is copied from `.env.example`. The API scripts load it with `node --env-file-if-exists=../../.env`. The web reads `API_PROXY_TARGET` from its process environment.

| Variable | Default (`.env.example`) | Meaning |
|---|---|---|
| `DATABASE_URL` | `postgres://bakery:bakery@localhost:54329/bakery_dev` | API and seed database |
| `DATABASE_URL_TEST` | `postgres://bakery:bakery@localhost:54329/bakery_test` | Jest API tests |
| `DATABASE_URL_E2E` | `postgres://bakery:bakery@localhost:54329/bakery_e2e` | Playwright e2e |
| `API_PORT` | `4000` | API listen port |
| `SESSION_COOKIE_SECURE` | `false` | `true` in production |
| `MAIL_TRANSPORT` | `outbox` | `outbox` (store in DB only) or `smtp` |
| `MAIL_FROM` | `Pekárna Košile <rezervace@kosile.example>` | sender |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | empty | only for `smtp` |
| `JOBS_ENABLED` | `true` | scheduled jobs (B6.8, E24) |
| `DEMO_MODE` | `true` | demo banner, reset endpoint, nightly reset |
| `RATE_LIMIT_ENABLED` | `true` | login and registration limits |
| `CLOCK_FIXED_NOW` | empty | ISO instant with offset, e.g. `2026-12-01T09:30:00+01:00`; freezes the API clock |
| `API_PROXY_TARGET` | `http://localhost:4000` | target of the web's `/api/*` rewrite (evaluated at web build/start) |

`apps/api/src/config.ts` parses `process.env` with zod and exports `loadConfig()`, which returns a typed `AppConfig`:
- Boolean flags accept only `true` or `false`.
- An invalid configuration throws at start with a readable message.
- `DATABASE_URL` is required. Every other variable has the default from the table.

### A5 Root scripts (root `package.json`)

```json
{
  "scripts": {
    "build:packages": "pnpm -r --filter \"./packages/*\" run build",
    "typecheck": "pnpm build:packages && pnpm -r run typecheck",
    "test:unit": "pnpm build:packages && pnpm -r --filter \"./packages/*\" run test",
    "test:api": "pnpm build:packages && pnpm --filter @bakery/api run test",
    "test:e2e": "pnpm build:packages && pnpm --filter @bakery/web run test:e2e",
    "db:generate": "pnpm --filter @bakery/db run generate",
    "db:migrate": "pnpm --filter @bakery/db run build && pnpm --filter @bakery/db run migrate",
    "seed:base": "pnpm build:packages && pnpm --filter @bakery/api run seed:base",
    "seed:demo": "pnpm build:packages && pnpm --filter @bakery/api run seed:demo",
    "dev:api": "pnpm --filter @bakery/api run dev",
    "dev:web": "pnpm --filter @bakery/web run dev",
    "format": "prettier --write ."
  }
}
```

The `seed:demo` script exists from E01, but its target script in `apps/api` is added in E33.

To run a single API test file, use `pnpm --filter @bakery/api run test -- test/<file>.spec.ts`.

### A6 Database conventions

- PostgreSQL 17 (`postgres:17-alpine`). The schema is written with Drizzle in `packages/db/src/schema/*.ts` and re-exported from `packages/db/src/schema/index.ts`.
- **Names:** tables and columns use snake_case in SQL and camelCase in TypeScript (`tenantId: uuid('tenant_id')`).
- **Primary keys:** `id: uuid('id').primaryKey().defaultRandom()`, unless B14 defines a composite key.
- **Tenancy:** every tenant-owned table has `tenant_id uuid not null references tenants(id) on delete cascade`. Every query that touches tenant data filters by `tenantId`, which comes from the request context (A7.4). Never accept a tenant id from a request body.
- **Value types:**
  - Money: integer haléře (`integer`), never floats or `numeric`.
  - Quantities: integers in base units (`g`, `ml`, `pcs`).
  - Durations and times of day: integer minutes. A time of day is minutes after local midnight (405 = 6:45).
- **Dates and timestamps:**
  - Business dates: `date('x', { mode: 'string' })`, so values are `'YYYY-MM-DD'` strings.
  - Instants: `timestamp('x', { withTimezone: true, mode: 'date' })`.
- **Enumerations** are `text` columns with a Drizzle `check` constraint listing the allowed values (see B14). Do not use `pgEnum`.
- **Arrays:**
  - Integer arrays: `integer('x').array().notNull().default(sql\`'{}'::integer[]\`)`.
  - JSON payloads: `jsonb('payload').$type<Record<string, unknown>>().notNull().default({})`.
- **Migrations:**
  - Run `pnpm build:packages && pnpm --filter @bakery/db exec drizzle-kit generate --name <stage_id_lowercase>` (for example `--name e04`). It writes SQL into `packages/db/drizzle/`. Keep the generated SQL and the meta files.
  - Schema changes are additive only. Never rename or drop a column or table: drizzle-kit would ask interactive questions.
  - Never edit an already generated migration.
- **`packages/db` exports** (`src/index.ts`):
  - `* as schema` and every table.
  - `createDb(url)`, which returns `{ db, pool }`. `db` is a `NodePgDatabase<typeof schema>` built with `drizzle(pool, { schema })`.
  - The types `Db` and `Tx` (`Tx` = the transaction argument type of `db.transaction`).
  - `runMigrations(url)`, which uses `migrate()` from `drizzle-orm/node-postgres/migrator` with `migrationsFolder: path.join(__dirname, '..', 'drizzle')`.
  - `resetDatabase(url)`, which runs `DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS drizzle CASCADE; CREATE SCHEMA public;` and then `runMigrations(url)`.
  - `truncateAll(db)`, which truncates every table of schema `public` with `RESTART IDENTITY CASCADE`. It reads the table names from `information_schema.tables`.
- **Locking:** reservation and plan mutations serialize per tenant and day with transaction-scoped advisory locks. `lockDays(tx, tenantId, dates)` (in `apps/api/src/db/locks.ts`):
  1. Sort the distinct dates ascending.
  2. For each date, run ``tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${tenantId + ':' + date}, 0))`)``.

### A7 API conventions (apps/api)

**A7.1 Bootstrap.** `src/app.setup.ts` exports `configureApp(app: INestApplication, config: AppConfig)`. Both `main.ts` and the tests call it. It must:
- set the global prefix `api`;
- call `app.use(cookieParser())`;
- call `app.getHttpAdapter().getInstance().set('trust proxy', 1)`; only the directly connected reverse proxy is trusted, because the public web proxy may pass a client-supplied `X-Forwarded-For` chain through;
- apply the JSON-only middleware (A7.6);
- register the global exception filter (A7.5);
- call `app.enableShutdownHooks()`.

`main.ts` imports `reflect-metadata` first, creates the app with `NestFactory.create(AppModule)`, calls `configureApp` and listens on `config.API_PORT`.

**A7.2 Routing.**
- Every tenant route has the prefix `/api/t/:slug/…` (`@Controller('t/:slug/<area>')`).
- The only route without a tenant is `GET /api/health`.
- Request and response bodies are JSON with camelCase keys.
- Business dates are `'YYYY-MM-DD'` strings, times of day are integer minutes, money is integer haléře and ids are uuid strings.

**A7.3 Validation.** `src/common/zod-validation.pipe.ts`:

```ts
import { PipeTransform } from '@nestjs/common';
import { ZodType } from 'zod';
import { AppError } from './errors';
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}
  transform(value: unknown): T {
    const r = this.schema.safeParse(value);
    if (!r.success) {
      throw AppError.validation(r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
    }
    return r.data;
  }
}
```

- Use it as `@Body(new ZodValidationPipe(SomeInput)) body: SomeInput`.
- Validate query strings the same way: `@Query(new ZodValidationPipe(SomeQuery))`.
- Schemas come from `@bakery/contracts` (A7.9).

**A7.4 Tenancy, authentication and roles** (`src/auth/`, `src/tenancy/`).
- **`TenantGuard`** resolves `req.params.slug` to a tenant together with its `tenant_settings`. An unknown slug returns 404 `NOT_FOUND`. It stores `req.tenant`.
- **`AuthGuard`** reads the cookie `bakery_sid`, hashes it (sha256 hex) and loads a valid session (`expires_at > now`) together with its active user. The user must belong to `req.tenant`; otherwise the guard returns 401. It stores `req.user`.
  - **Sliding expiry:** when `last_seen_at` is older than 1 hour, update `last_seen_at` and set `expires_at = now + 30 days`; the authenticated response also renews the browser cookie with the same 30-day `maxAge`.
- **`RolesGuard`** reads the metadata of `@Roles(...roles)` (`SetMetadata('roles', roles)`) and returns 403 `FORBIDDEN` when the user's role is not listed.
- **Guard usage on controllers:**
  - Public routes: `@UseGuards(TenantGuard)`.
  - Authenticated routes: `@UseGuards(TenantGuard, AuthGuard, RolesGuard)` with `@Roles(...)`.
- **`@Ctx()`** is a parameter decorator returning `RequestContext = { tenant: TenantRow; settings: SettingsRow; user: UserRow | null }`.
- **Roles:** `OWNER`, `STAFF`, `BAKER` and `CUSTOMER`. The permission matrix is in B13.

**A7.5 Errors** (`src/common/errors.ts`, `src/common/http-exception.filter.ts`). `AppError extends HttpException` and carries `code`, a Czech `message` and optional `details`. Static constructors:

| Constructor | Status | Code | Default message |
|---|---|---|---|
| `validation(issues)` | 400 | `VALIDATION_ERROR` | "Zadané údaje nejsou platné." |
| `unauthenticated()` | 401 | `UNAUTHENTICATED` | "Přihlaste se prosím." |
| `invalidCredentials()` | 401 | `INVALID_CREDENTIALS` | "Nesprávný e-mail nebo heslo." |
| `forbidden()` | 403 | `FORBIDDEN` | "K této akci nemáte oprávnění." |
| `notFound(what)` | 404 | `NOT_FOUND` | "<what> nebyl nalezen." |
| `conflict(code, message)` | 409 | given | given |
| `notAvailable(items)` | 409 | `NOT_AVAILABLE` | "Některé položky už nejsou v požadovaném množství k dispozici." |
| `ruleViolation(violations)` | 422 | `RULE_VIOLATION` | first violation message |
| `rateLimited()` | 429 | `RATE_LIMITED` | "Příliš mnoho pokusů. Zkuste to prosím za chvíli." |
| `unsupportedMediaType()` | 415 | `UNSUPPORTED_MEDIA_TYPE` | "Požadavek musí být ve formátu JSON." |

The global filter turns every error into `{ "error": { "code": string, "message": string, "details"?: unknown } }`:
- Nest's own `HttpException`s map by status: 404 → `NOT_FOUND`, otherwise `HTTP_<status>`.
- Unknown errors return 500 `INTERNAL` with the message "Nastala neočekávaná chyba." and are logged with `Logger.error`.

**A7.6 CSRF protection.** Middleware rejects POST, PUT, PATCH and DELETE requests whose `content-type` does not start with `application/json`, with 415. Together with `SameSite=Lax` cookies this blocks cross-site form posts. The web client always sends a JSON body; it sends `{}` when there is nothing to send.

**A7.7 Rate limiting** (`src/common/rate-limit.guard.ts`).
- An in-memory fixed-window counter with two buckets per request: one keyed by `<name>:<tenant slug>:identity:<claimed account identity>` using only the body fields that the endpoint's input schema declares (login and registration e-mail), and one keyed by `<name>:<tenant slug>:client:<socket peer address>`, which the caller cannot influence. Both buckets must be under their limit. The socket bucket is a coarse aggregate backstop because all browser traffic reaches the API through the web proxy; the identity bucket carries the per-account protection and its limit is the advertised limit. Apply it with `@RateLimit({ name, limit, clientLimit, windowSeconds, identityFields })` metadata.
- Limits: login 10 per 60 s per claimed e-mail identity and 300 per 60 s per socket peer; register 5 per 60 s per claimed e-mail identity and 100 per 60 s per socket peer.
- Inactive when `RATE_LIMIT_ENABLED=false`.

**A7.8 Clock** (`src/common/clock.service.ts`, global provider). It has these methods:
- `now(): Date` returns the override (`setOverride(date | null)`, used by the simulation and tests), else `CLOCK_FIXED_NOW`, else `new Date()`.
- `business(): BusinessMoment` is `toBusinessMoment(now(), tenantTimezone)`.
- `today(): LocalDate` is the date part of `business()`.

Business code never calls `new Date()` or `Date.now()` directly.

**A7.9 Contracts.**
- `packages/contracts/src/<area>.ts` exports zod input schemas named `<Thing>Input` and query schemas named `<Thing>Query`.
- DTO response types are TypeScript interfaces named `<Thing>Dto`.
- Shared primitives live in `common.ts`:
  - `LocalDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)`, refined with a valid-calendar-date check;
  - `MinuteSchema = z.number().int().min(0).max(1439)`;
  - `IdSchema = z.uuid()`;
  - `HalersSchema = z.number().int().min(0)`;
  - `CodeSchema = z.string().regex(/^[A-Z0-9_]{2,40}$/)`.
- The API returns plain objects typed as DTOs. Responses are not validated at runtime.

**A7.10 Transactions.**
- Every mutation that touches more than one row runs in `db.transaction`.
- Services that participate in a caller's transaction accept an optional `tx: Tx` parameter and use `tx ?? this.db`.

**A7.11 Folder layout** (`apps/api/src/`):
- `common/` (errors, filter, pipe, middleware, clock, rate limit)
- `db/` (`DbModule` providing the `DB` token, `locks.ts`)
- `auth/`, `tenancy/`, `catalog/`, `operations/`, `customers/`, `mail/`, `planning/`, `reservations/`, `standing-orders/`, `inventory/`, `costing/`, `dashboard/`, `jobs/`, `demo/` (E33), `seed/`, `health/`

Each feature module has a `<area>.module.ts`, one or more controllers and services, and imports `DbModule`.

### A8 Web conventions (apps/web)

- **Routing:** Next.js App Router under `src/app/`. Pages that need data are client components (`'use client'` first line). They get the tenant slug with `useParams<{ slug: string }>()`. The root `layout.tsx` is a server component that renders `<html lang="cs">` and the client `Providers` (TanStack Query).
- **API access:**
  - Only through `src/lib/api.ts`. `apiFetch<T>(slug, path, init?)` calls `/api/t/${slug}${path}`.
  - Every request uses `credentials: 'same-origin'` and `Content-Type: application/json`. Non-GET requests send `JSON.stringify(body ?? {})`.
  - A non-2xx response throws `ApiError { status, code, message, details }` parsed from the error body (A7.5).
  - Queries and mutations are TanStack Query hooks in `src/lib/queries/<area>.ts`. Mutations invalidate the affected query keys. Query keys start with `[slug, '<area>', ...]`.
- **Rewrites:** `next.config.ts` rewrites `/api/:path*` to `${process.env.API_PROXY_TARGET ?? 'http://localhost:4000'}/api/:path*`. It also sets:
  - `output: 'standalone'`;
  - `outputFileTracingRoot: path.resolve(process.cwd(), '../..')`;
  - `turbopack: { root: path.resolve(process.cwd(), '../..') }`.
- **Business time comes from the API, never from the browser.** `GET /meta` returns `now.date`, `now.minute` and the settings (B15). The `useMeta()` hook caches it for 60 s. Default dates in forms are `meta.now.date`.
- **Styling:**
  - Tailwind 4. `src/app/globals.css` starts with `@import "tailwindcss";` and defines the design tokens in `@theme`: `--color-brand-50: #fbf6ef; --color-brand-100: #f3e6d3; --color-brand-500: #a8743f; --color-brand-600: #8a5a2b; --color-brand-700: #6e4521; --color-accent-500: #d97706; --color-ok-600: #15803d; --color-warn-600: #b45309; --color-bad-600: #b91c1c; --font-sans: ui-sans-serif, system-ui, sans-serif;`.
  - The page background is `bg-brand-50`.
  - `postcss.config.mjs`: `export default { plugins: { '@tailwindcss/postcss': {} } };`
- **Accessibility and target group:**
  - Base font 16 px. Interactive elements are at least 44 px high (`min-h-11`); the production tablet pages use `text-lg`.
  - Every input has a `<label>`. Focus is visible (`focus-visible:ring-2`).
  - Use native controls: `<select>`, `<input type="date">`, `<input type="time">`, `<dialog>`.
- **UI kit** (`src/components/ui/`, created in E25). Do not introduce other component libraries.
  - `Button` (variants `primary | secondary | danger | ghost`, sizes `md | lg`, `loading`)
  - `Input`, `Select`, `Textarea`, `Checkbox`
  - `Field` (label, hint, error)
  - `Card`, `Badge` (tones `neutral | ok | warn | bad | info`), `Alert` (same tones)
  - `Table` (`Table`, `THead`, `TBody`, `TR`, `TH`, `TD`). Every part forwards the native element props. A clickable row uses `TR onActivate`, which adds click, Enter/Space, `tabIndex` and focus styles.
  - `Dialog` (wraps `<dialog>` with `open` and `onClose`), `Tabs`
  - `Spinner`, `EmptyState`, `PageHeader`
  - `QuantityStepper` (− / number input / +, `min`, `max`, keyboard arrows)
  - `MoneyText` (formats haléře with `formatCzk`), `DateText`, `MinuteText`
- **Texts:** all UI strings are Czech literals inside components. Plural forms use `pluralCs` from `@bakery/domain`. Money, quantity, date and time formatting always goes through the domain helpers (B2, E06).
- **Print pages** live under `.../tisk` routes. They render plain tables, hide navigation with `print:hidden` and offer a "Tisk" button that calls `window.print()`.

### A9 Testing conventions

**Unit tests (`packages/*`)**
- Vitest. Tests sit beside the code as `src/<file>.test.ts`.
- Every exported domain function has tests covering the cases listed in its stage.

**API integration tests (`apps/api/test/**/*.spec.ts`)**
- Jest 30 with ts-jest, run in band against the real `bakery_test` database.
- `apps/api/jest.config.js` (CommonJS):

```js
module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testRegex: 'test/.*\\.spec\\.ts$',
  transform: { '^.+\\.(t|j)s$': 'ts-jest' },
  testEnvironment: 'node',
  globalSetup: '<rootDir>/test/global-setup.cjs',
  setupFiles: ['<rootDir>/test/setup-env.cjs'],
  testTimeout: 60000,
};
```

- `test/global-setup.cjs` (plain CommonJS):
  - loads `../../.env` with `process.loadEnvFile` if the file exists;
  - calls `require('@bakery/db').resetDatabase(process.env.DATABASE_URL_TEST)`.
- `test/setup-env.cjs`:
  - loads `.env` the same way;
  - sets `process.env.DATABASE_URL = process.env.DATABASE_URL_TEST`;
  - sets `JOBS_ENABLED=false`, `RATE_LIMIT_ENABLED=false`, `MAIL_TRANSPORT=outbox` and `DEMO_MODE=false`;
  - deletes `CLOCK_FIXED_NOW`.
- `apps/api/package.json` script: `"test": "node --experimental-vm-modules ./node_modules/jest/bin/jest.js --runInBand"`.
- `apps/api/tsconfig.json` sets `"types": ["node", "jest"]` and includes `src` and `test`.
- **Isolation:** every test creates its own tenant with a unique slug (`t-<random 8 hex>`) through the fixtures in `test/helpers/`. Tests never truncate tables and never depend on another test's data.
- **Test helpers** (created in E04 and E11, extended later):
  - `createTestApp()`: Nest app from `Test.createTestingModule({ imports: [AppModule] })` plus `configureApp`, `init()`, and access to `ClockService` and `DB`.
  - `createBareTenant(db, opts)`.
  - `createSeededTenant(db, opts)` (E15).
  - `login(app, slug, email, password)`, which returns the cookie header.
  - `api(app, cookie)`, a small supertest wrapper.

**E2E tests (`apps/web/e2e/*.spec.ts`)**
- Playwright, Chromium only, `workers: 1`. Details in E25.
- They run against a freshly prepared `bakery_e2e` database (base seed, B17.2) with `CLOCK_FIXED_NOW=2026-12-01T09:30:00+01:00`. That instant is a Tuesday.

**Rules**
- Never call external services in tests.
- E-mails go to the outbox table.

### A10 Logging

Use Nest's `Logger`. Log at `log` level:
- every scheduled job run that changed data;
- every cycle close;
- every demo reset.

Never log passwords, session tokens or full request bodies.

### A11 Git hygiene

- The `.gitignore` additions are listed in E01.
- The autopilot commits; stages never run git commands.
- Memory files (`agent-memory/`, `docs/PROGRESS.md`) are excluded from git by `.git/info/exclude`.

---
## Part B – Domain specification (normative)

### B1 Glossary

| Term | Czech UI term | Meaning |
|---|---|---|
| Tenant | pekárna | One bakery. Pilot slug `kosile`. |
| Business date `D` | den | Local calendar date in `Europe/Prague` (`'YYYY-MM-DD'`). |
| Minute | čas | Minutes after local midnight (420 = 7:00). |
| Ingredient | surovina | Purchased raw material with a base unit `g`, `ml` or `pcs`. |
| Intermediate | polotovar | Dough, filling, topping or starter with its own recipe and a yield in grams. |
| Product | výrobek | Sold item with a recipe, price, bake program and allowed waves. |
| Bake program | program pečení | A load type on one oven/fryer with a fixed cycle time; one load contains only products of one program. |
| Unit | plech / místo | Capacity unit of an oven/fryer load. Rotary oven: trays (16 per load). Deck oven: places (80 per load). Fryer: pieces (22 per batch). A product defines `piecesPerUnit`. |
| Wave | vlna pečení | Production batch of the day with `startMinute`, `ovenStartMinute` and `readyMinute`: Ranní (3:30, 4:15, 6:45), Dopolední (4:15, 6:45, 8:45), Polední (6:45, 9:15, 12:30). `startMinute` is the earliest start of dough preparation for the wave (UI: "Začátek přípravy těsta"); a later wave's doughs are mixed while the previous wave bakes. |
| Pickup slot | výdejní okno | 7–9, 9–11, 11–13, 13–15. A slot is served by waves whose `readyMinute ≤ slot.startMinute`. |
| Walk-in | prodej z pultu | Quantity planned for customers without a reservation. |
| Prep-day-before product | výrobek z těsta den předem | Product whose dough is made the previous afternoon in the prep window (12:30–15:00) and baked the next morning (retarder). Pilot: `CHLEB_KOSILE`, `CROISSANT`. |
| Order cycle `D` | uzávěrka pro závoz D | The set of production that the wholesaler delivery at 3:00 on date `D` must cover: **normal products produced on `D`** plus **prep-day-before products produced on `D+1`** (their dough is made on `D`). The cycle closes at `D−1` at `planCutoffMinute` (16:00). |
| Open / closed product-day | otevřený / uzavřený plán | Product `p` on date `X` is closed iff the order cycle `c(p, X)` is closed, where `c(p, X) = X − 1` if `p` is prep-day-before, else `X`. |
| Plan item | položka plánu | Frozen quantity of one product in one wave on one date, written when its cycle closes. |
| Day closure | uzávěrka dne | Staff input after closing time: leftovers and sold-out times per product. |

### B2 Business clock, calendar and formatting

**B2.1 Time.**
- The tenant timezone is `Europe/Prague`.
- An instant is converted to a `BusinessMoment { date, minute }` with Luxon (`DateTime.fromJSDate(d, { zone })`).
- A local `(date, minute)` is converted back to an instant with `DateTime.fromObject({ year, month, day, hour, minute }, { zone })`. Luxon moves nonexistent DST times forward. Use that behaviour; do not special-case it.
- Weekday numbering: 1 = Monday … 7 = Sunday.

**B2.2 Public holidays** (days of rest under Act 245/2000 Sb., as amended by 59/2026 Sb., which only added 30 March as a working "významný den").
- **Fixed dates:**
  - 1.1. *Den obnovy samostatného českého státu, Nový rok*
  - 1.5. *Svátek práce*
  - 8.5. *Den vítězství*
  - 5.7. *Den slovanských věrozvěstů Cyrila a Metoděje*
  - 6.7. *Den upálení mistra Jana Husa*
  - 28.9. *Den české státnosti*
  - 28.10. *Den vzniku samostatného československého státu*
  - 17.11. *Den boje za svobodu a demokracii a Mezinárodní den studentstva*
  - 24.12. *Štědrý den*
  - 25.12. *1. svátek vánoční*
  - 26.12. *2. svátek vánoční*
- **Movable dates:** *Velký pátek* (Easter Sunday − 2) and *Velikonoční pondělí* (Easter Sunday + 1).
- Easter Sunday is computed with the anonymous Gregorian algorithm (Meeus/Jones/Butcher).
- Test points:
  - 2026: Velký pátek 2026-04-03, Velikonoční pondělí 2026-04-06.
  - 2027: 2027-03-26 and 2027-03-29.

**B2.3 Open days.** `dayInfo(date)` checks the following in order and stops at the first match:
1. A calendar exception for the date: `isOpen` comes from the exception, `reason = 'EXCEPTION'` when it closes the day, `note` = the exception note.
2. The date is a public holiday: closed, `reason = 'HOLIDAY'`, `holidayName`.
3. The weekday is not in `openWeekdays` (default 1–6): closed, `reason = 'WEEKDAY'`.
4. Otherwise the day is open.

**B2.4 Formatting** (domain helpers, used by api e-mails and web):
- `formatCzk(590)` → `"5,90 Kč"`. Use `Intl.NumberFormat('cs-CZ', { style: 'currency', currency: 'CZK', minimumFractionDigits: 2 })`. Tests normalize the non-breaking spaces to plain spaces before comparing.
- `parseCzk("5,90")` → 590. `parseCzk("1 234,50")` → 123450. `parseCzk("62")` → 6200. Invalid input throws.
- `formatQuantity(1500, 'g')` → `"1,5 kg"`, `formatQuantity(800, 'g')` → `"800 g"`, `formatQuantity(2000, 'ml')` → `"2 l"`, `formatQuantity(12, 'pcs')` → `"12 ks"`. Kilograms and litres use at most 2 decimals and drop trailing zeros.
- `formatDateCs('2026-12-01')` → `"út 1. 12. 2026"`; `formatDateShortCs` → `"út 1. 12."`. Weekday abbreviations: po, út, st, čt, pá, so, ne.
- `formatMinute(405)` → `"6:45"`. `parseMinute("6:45")` → 405.
- `pluralCs(n, one, few, many)`: `n = 1` → one; `2 ≤ n ≤ 4` → few; anything else (0, 5+, non-integers) → many. Use the absolute value.
- `normalizePhone(input)`:
  1. Strip spaces, dashes, dots and parentheses.
  2. Normalize the prefix: `+420XXXXXXXXX` stays, `00420XXXXXXXXX` → `+420…`, and 9 digits starting with 2–9 → `+420…`.
  3. Anything else returns `null`.
- `formatPhone('+420777123456')` → `"+420 777 123 456"`.
- `normalizeSearch(text)`: lower-case, NFD, remove combining marks, collapse whitespace, trim.

### B3 Catalog and recipes

**B3.1 Ingredients.**
- `unit` ∈ {`g`, `ml`, `pcs`}. `packSize` is in base units. `packPriceHalers` is the price of one pack **without VAT**.
- Unit price = `packPriceHalers / packSize`, a float in haléře per base unit.
- `isPurchased = false` (water) means the ingredient is never ordered and never has stock checks; its cost still counts.
- Allergens are EU codes 1–14 (B3.4).
- **Price changes:** each change inserts an `ingredient_price_history` row with `validFrom ≤ today` and updates the ingredient's current `packPriceHalers` to the newest row with `validFrom ≤ today`. Future-dated changes are rejected with a VALIDATION_ERROR "Datum platnosti nesmí být v budoucnosti."

**B3.2 Recipes.**
- A recipe line has `componentType` (`INGREDIENT` or `INTERMEDIATE`), a component id and an integer `quantity`: base units for ingredients, grams for intermediates.
- **Intermediates** define their recipe per `yieldG` grams of output. Explosion uses `factor = requiredGrams / yieldG`.
- **Products** define their recipe per one piece.
- **Validation** (`validateRecipeBook`). Each failure is an error string:
  - unknown component id;
  - a cycle (an intermediate reachable from itself);
  - nesting deeper than product → intermediate → intermediate → ingredient;
  - `yieldG ≤ 0` or `quantity ≤ 0`;
  - a product without lines.
- Explosion returns fractional quantities per ingredient id. Rounding happens only where B6.5 (consumption) and B9.2 (order) say so.
- **Product allergens** are the sorted union of the allergens of all ingredients reachable from the product.

**B3.3 Product attributes.**

| Attribute | Meaning |
|---|---|
| `category` ∈ {BREAD, ROLLS, SWEET, SEASONAL} | Groups the catalog in the UI. |
| `priceHalers` | Retail price **with VAT** (MOC). |
| `vatPermille` | Default 120 (12 %). |
| `bakeProgramId`, `piecesPerUnit` | Load packing (B4.2). |
| `laborSeconds` | Baker work per piece on the bake day. |
| `prepLaborSeconds` | Baker work per piece on the previous day, used only when `prepDayBefore`. |
| `isBasic` | Basic assortment: gets a safety quantity, sold-out times are recorded. |
| `fillUpAllowed` | May fill free space of loads when a cycle closes. |
| `onlineReservable` | Customers may reserve it online. |
| `seasonFrom`, `seasonTo` | `'MM-DD'`, both inclusive, or both null (all year). If `seasonFrom > seasonTo`, the season wraps over New Year. Outside the season the product is not produced. |
| `waveIds` | Waves in which the product may be produced (at least one). |
| `defaults` | Per weekday (1–6) and wave: the owner's default walk-in quantity, used by the forecast cold start (B5). |

**B3.4 Allergens** (`ALLERGENS` constant, codes and Czech names):
1. Obiloviny obsahující lepek
2. Korýši
3. Vejce
4. Ryby
5. Arašídy
6. Sójové boby
7. Mléko
8. Skořápkové plody
9. Celer
10. Hořčice
11. Sezam
12. Oxid siřičitý a siřičitany
13. Vlčí bob
14. Měkkýši

**B3.5 Material cost** of a product = `Σ explodeProduct(p, 1)[i] × unitPrice(i)` over all ingredients, using current prices. The result is a float in haléře.

### B4 Capacity model

**B4.1 Resources.** Kinds: `MIXER`, `OVEN`, `FRYER`, `LABOR` and `OTHER`.
- `OTHER` resources are documentation only and never used in calculations.
- **Mixers are not capacity constraints.** They are only scheduled in the timeline (B6.7). Real doughs can be mixed in smaller or larger batches, and treating them as constraints would block production artificially.
- **Capacity constraints:** ovens and fryers, checked per wave (B4.2), and labor, checked per day (B4.3).

**B4.2 Oven and fryer capacity per wave.**
- Available minutes of resource `r` in wave `w`: `floor((w.readyMinute − w.ovenStartMinute) × r.efficiencyPermille / 1000)`.
- **Packing** (`packWave(items)` for one date and wave):
  1. For each program (ascending `sortOrder`), take its products with quantity > 0 in ascending product `sortOrder`.
  2. Each product needs `units = ceil(qty / piecesPerUnit)`.
  3. Fill the product's units sequentially into loads of `capacityUnits` (`resources.capacity_units` of the program's resource). A product may span two loads. A load never mixes programs.
- `usedMinutes(r, w) = Σ over programs on r: loads × program.cycleMinutes`.
- The wave **fits** iff `usedMinutes ≤ availableMinutes` for every oven and fryer.
- An oven or fryer with `capacityUnits < 1` makes every wave that uses it infeasible; the API rejects saving such a capacity.

**B4.3 Labor capacity per day.**
- `laborAvailable(X) = floor(Σ over shifts with weekday(X): (end − start) × bakers × laborEfficiencyPermille / 1000)`. It is 0 on closed days.
- `laborUsed(X) = Σ over products produced on X: planned × laborSeconds / 60 + Σ over prep-day-before products produced on X+1: planned × prepLaborSeconds / 60`.
- The day **fits** iff `laborUsed ≤ laborAvailable`.

**B4.4 Prep feasibility.** A prep-day-before product can be produced on `X` only if all of these hold:
- `X−1` is an open day;
- some shift on `weekday(X−1)` overlaps `[prepWindowStartMinute, prepWindowEndMinute)`;
- `X` is open.

With the seed shifts this is false on Mondays (Sunday is closed), on Sundays (closed) and on the day after a holiday. The reason code is `PREP_NOT_POSSIBLE` and the Czech text is "Tento výrobek připravujeme den předem, na zvolený den ho nabídnout nemůžeme."

**B4.5 Produced on date.** Product `p` is produced on `X` iff all of these hold:
- `p.isActive`;
- `X` is an open day;
- `X` is in the season (B3.3);
- `p.prepDayBefore` is false or B4.4 holds.

Products that are not produced get zero availability and no new demand. Production already frozen by a closed cycle remains in the plan, its oven loads, tasks and labor even if the product is deactivated afterwards.

### B5 Walk-in demand and forecast

**B5.1 Observations.** For a past date `d` with a submitted day closure (`production_days.closure_submitted_at` not null) and a product `p` produced on `d`:
- `planned = Σ plan_items.planned_qty(d, p)`.
- `pickedUp = Σ quantities of reservation lines for (d, p) with status PICKED_UP`.
- `leftover` = the closure line value. A missing line means 0.
- `soldOut` = the closure line `sold_out_minute` or null.
- `walkinSold = max(0, planned − pickedUp − leftover)`.
- `adjusted`:
  - if `soldOut` is not null and `soldOut < closingMinute`: `adjusted = walkinSold × min(1.3, (closingMinute − openingMinute) / max(1, soldOut − openingMinute))`;
  - otherwise `adjusted = walkinSold`.

**B5.2 Forecast** for product `p` on date `X` (`forecastWalkin`):
1. Take the most recent up to 6 dates `d < X` with `weekday(d) = weekday(X)` that have an observation for `p`.
2. If there are at least 4, `total = roundHalfUp(mean(adjusted))`. Otherwise `total = Σ defaults(p, weekday(X), *)` (cold start).
3. Split `total` across the product's waves proportionally to `defaults(p, weekday(X), wave)` with the largest-remainder method. Ties go to the wave with the lower `sortOrder`. If all defaults are 0, the whole total goes to the product's wave with the highest `sortOrder`.
4. A walk-in override for `(X, p, wave)` (B6.6) replaces the forecast of that wave.

**B5.3 Safety quantity.** `safety = isBasic ? ceil(walkin × walkinSafetyPermille / 1000) : 0` (default 5 %).

### B6 Order cycles, plans and timeline

**B6.1 Demand line.** For a date `X`, product `p` and wave `w`: `{ productId, waveId, reserved, walkin, frozen }`.
- **Open product-days:**
  - `reserved = Σ quantities of reservation lines for (X, p, w)` with status CONFIRMED, READY or PICKED_UP;
  - `walkin` = forecast (B5);
  - `frozen = false`;
  - `planned = reserved + walkin + safety`.
- **Closed product-days:** the line comes from `plan_items` with `frozen = true` and `planned = plan_items.planned_qty`. It is never changed.

**B6.2 `buildDayPlan(ctx, demand, opts)`** returns `items`, `loads` (per wave), oven usage, labor usage and `warnings`.
- `opts.capWalkin` (boolean).
- `opts.applyFillUp` (boolean).
- `opts.extraLaborMinutes`: the prep labor of `X+1` that counts on `X`.

Steps:
1. Compute `safety` and `planned` for non-frozen lines.
2. If `capWalkin` and the plan does not fit (B4.2 for every wave, B4.3 for the day), reduce non-frozen quantities **one piece at a time** in this priority order, re-checking after each piece:
   - (a) `safety` of all lines, products in descending `sortOrder`;
   - (b) `walkin` of non-basic products in descending `sortOrder`;
   - (c) `walkin` of basic products in descending `sortOrder`.

   Each product that was reduced gets one warning `WALKIN_CAPPED` "U výrobku <name> bylo kvůli kapacitě sníženo množství pro pult o <n> ks." Reserved quantities are never reduced. If the plan still does not fit, add `OVER_CAPACITY` "Rezervace překračují kapacitu: <resource>."
3. If `applyFillUp`:
   1. For each wave and each program, compute the free units of the program's **last** load.
   2. Products of that program with `fillUpAllowed` that have a demand line in that wave with `planned > 0` (ascending `sortOrder`) receive whole units round-robin: `fillup += piecesPerUnit` per unit.
   3. Before adding a unit, check that labor still fits; stop when it would not.
   4. `planned += fillup`.
4. Pack loads and compute usage for the result.

**B6.3 Closing a cycle `D`** (`closeCycle(tenantId, D, userId | null)`, one transaction, `lockDays(D, D+1)`):
1. If `order_cycles(D)` exists, return it unchanged (idempotent).
2. **Prep items for `D+1`:** for every prep-day-before product produced on `D+1`, for each wave:
   - `reserved` = active reservations, `walkin` = forecast or override, `safety` per B5.3;
   - `planned = reserved + walkin + safety`;
   - no capping, no fill-up.
3. **Normal items for `D`:**
   - Demand = all non-prep products produced on `D` (open lines) plus the frozen plan items of prep products for `D` (closed by cycle `D−1`; if missing, treat them as open lines).
   - Run `buildDayPlan(..., { capWalkin: true, applyFillUp: true, extraLaborMinutes: Σ prepItems.planned × prepLaborSeconds / 60 })`.
4. Insert `plan_items` for the normal items of `D` and the prep items of `D+1`, all with `cycle_delivery_date = D`. Persist every non-zero line and every line with `reserved > 0`.
5. Insert `order_cycles(D, closed_at = now, closed_by_user_id)`.
6. *(Added in E21)* Create the purchase order proposal for delivery `D` (B9.2) in the same transaction.
7. If `D` is closed, steps 2–4 and 6 produce nothing, but the row from step 5 is still inserted.

**B6.4 Due cycles** (`ensureDueCyclesClosed(tenantId)`):
- For each `D` in `[today, today + 2]` in ascending order: if `now ≥ instant(D − 1, planCutoffMinute)` and `order_cycles(D)` does not exist, call `closeCycle(D, null)`.
- It is called at the start of availability, reservation and plan endpoints, and every minute by the job (B6.8).

**B6.5 Consumption posting** (`postConsumption(tenantId, D)`):
- When `now ≥ instant(D, closingMinute)`, the cycle `D` is closed and `consumption_postings(D)` does not exist:
  1. Explode the planned quantities of all plan items with `cycle_delivery_date = D`.
  2. Insert one `CONSUMPTION` stock movement per ingredient with `quantity = −roundHalfUp(total)` and reference `cycle:<D>`. Skip ingredients with `isPurchased = false` and totals that round to 0.
  3. Insert `consumption_postings(D)`.
- It is idempotent.

**B6.6 Walk-in overrides.**
- The owner may set or clear a quantity per `(X, product, wave)` while the product-day is open and `X ≥ today`. The override replaces the forecast.
- Rejected when closed: `RULE_VIOLATION PLAN_CLOSED` "Plán pro tento den je už uzavřený."

**B6.7 Timeline** (`buildTimeline(plan, ctx)`) is information for bakers. It never changes quantities. Proofing times are not modelled; the timeline only guarantees that no load is baked before its dough is mixed and that a mixer or oven never runs two tasks at once.

- **Oven sequence:**
  - Per wave and oven or fryer (ascending `sortOrder`), list the loads in packing order (programs by `sortOrder`, loads by index).
  - Each load lasts `program.cycleMinutes`.
  - Key: `BAKE:<waveCode>:<resourceCode>:<n>`, with `n` counted per resource (stable for check-offs).
  - Title: `"<program name> – sázka <m>"`, with `m` counted per program within the wave. Detail: `"<resource name>: <product> <pieces> ks, …"`.
- **Mixer tasks:**
  - Doughs of a wave: every DOUGH intermediate with a mixer used by non-prep items. `grams = Σ planned × doughGramsPerPiece`, `batches = ceil(grams / mixer.capacityUnits)`, grams split evenly (integers, the remainder goes to the first batch).
  - **Order:** by `needBy` ascending, where `needBy` = the earliest naive start of a load containing a product that uses the dough (naive start = loads back-to-back from `wave.ovenStartMinute`). Ties go to the lowest product `sortOrder`, then the code.
  - **Mixers run continuously through the day:** waves in `sortOrder`; each batch starts at `max(mixer free time, wave.startMinute)` and lasts `mixer.cycleMinutes`.
  - Key: `MIX:<waveCode>:<intermediateCode>:<n>`. Title: `"<intermediate name> – dávka <n>/<batches> (<formatQuantity>)"`. Detail: the mixer name.
- **Oven tasks:** a load starts at `max(oven free time, wave.ovenStartMinute, end of the last batch of every non-prep dough of its products)`.
- **Shaping tasks:**
  - One per product per wave. Start = end of the last batch of its first mixer dough in that wave, or `wave.startMinute` when there is none.
  - Duration `ceil(planned × laborSeconds / 60)`. They are not resource-checked.
  - Key: `SHAPE:<waveCode>:<productCode>`.
- **Prep tasks** for the next day's prep items (shown on day `X` for items of `X+1`):
  - Sequential from `prepWindowStartMinute`, one per product, duration `ceil(planned × prepLaborSeconds / 60)`.
  - Key: `PREP:<productCode>`. Title: `"Příprava na zítřek: <name> <qty> ks"`.
- **Warnings:** at most one `OVEN_LATE` per wave and oven, when its last load ends after `wave.readyMinute`. The message is `"<resource name>: vlna <wave> bude upečená až v <H:MM>, má být hotová v <H:MM>."` followed by one of these:
  - when a load of that oven waited for dough: "Pec čeká na zadělání těsta. Začátek přípravy těsta pro vlnu lze posunout dřív v Provozu, nebo snižte množství pro pult.";
  - otherwise: "Sázky se do vlny nevejdou. Snižte množství pro pult."

**B6.8 Scheduled jobs** (E24). Every minute, for every tenant, in this order. Each task is idempotent and catches its own errors:
1. `ensureDueCyclesClosed`.
2. `markNoShows` (B8.3).
3. `postConsumption` for every closed cycle `D ≤ today` that is due (`ConsumptionService.postDue`).
4. `sendOrderReminders` (B9.3, `RemindersService.sendDue`).
5. `materializeStandingOrders` (B8.5, `MaterializerService.materializeAll`), once per business date per tenant (`job_runs` key `standing:<date>`).
6. *(E33)* `demoNightlyReset` when `DEMO_MODE` is true, `nowMinute ≥ 120` (02:00) and no `demo_resets` row has `finished_at` on today's business date. The table is global, so the reset runs once per night for the whole instance.

### B7 Availability and reservation rules

**B7.1 Availability of date `X`** (`availabilityForDay`) returns `free[productId][waveId]` and, per product, an `unavailableReason`:
- `DAY_CLOSED`, `OUT_OF_SEASON`, `PREP_NOT_POSSIBLE`, `INACTIVE` or null. The availability endpoints may additionally report `BEYOND_HORIZON` (B7.4).
- A product that is not produced has `free = 0` everywhere.

Rules:
- **Closed product-day:** the product-day's owning cycle `cycleDeliveryDateFor(X, product.prepDayBefore)` has an `order_cycles` row. `free = max(0, planned − currentReserved − (walkinReleased ? 0 : walkin))`.
  - `planned` and `walkin` come from `plan_items`; a missing row means zero quantities, so a closed product-day without a stored plan row is unavailable.
  - `currentReserved` = active reservations now (CONFIRMED, READY, PICKED_UP).
  - `walkinReleased` = `production_days.walkin_released`.
- **Open product-day:** `free` = the largest `q ≥ 0` (binary search over `[0, 2000]`) such that adding `q` to `reserved` of `(p, w)` still passes all three checks:
  - the wave packing of `X` (B4.2);
  - labor of `X` (B4.3, including `extraLaborMinutes` of the `X+1` prep items);
  - for prep products, labor of `X−1` with an additional `q × prepLaborSeconds / 60`.

  The plan used is the uncapped one: open lines `reserved + walkin + safety`, frozen lines as frozen.
- **Inputs:** the caller (`AvailabilityService`) loads the demand of `X−1`, `X` and `X+1`, so labor of `X` and `X−1` can be evaluated.

**B7.2 Line assignment** (`assignLines(input, lines, slotStartMinute)`):
1. Process the lines in the given order.
2. For each line, try the product's waves with `readyMinute ≤ slotStartMinute`, from the latest `readyMinute` to the earliest.
3. Accept the first wave where the line fits, given the lines already accepted:
   - open product-days: the same three checks as in B7.1;
   - closed product-days: `free ≥ qty`.
4. A line with no accepting wave is `failed` with `maxAvailable` = the largest single-line availability over the eligible waves.

In a mixed request, an accepted line for a closed product-day consumes only that product-day's free stock; it must not increase the frozen `planned` quantity used by the capacity checks.

**B7.3 Request rules** (`checkReservationRequest`). Each violation has a code, a Czech message and an optional product id:

| Code | Applies to | Condition | Czech message |
|---|---|---|---|
| `EMPTY` | all | no lines, or a quantity < 1 | "Rezervace musí obsahovat alespoň jednu položku." |
| `DUPLICATE_PRODUCT` | all | same product twice | "Každý výrobek může být v rezervaci jen jednou." |
| `DATE_IN_PAST` | all | `X < today` | "Na tento den už rezervovat nelze." |
| `BEYOND_HORIZON` | ONLINE, PHONE | `X > today + horizonDays`; for a line with a SEASONAL product the limit is `seasonalHorizonDays` | "Rezervace přijímáme nejvýše <n> dní dopředu." |
| `DAY_CLOSED` | all | day closed | "V tento den máme zavřeno." |
| `SLOT_TOO_SOON` | ONLINE | `X = today` and `slot.start − nowMinute < sameDayLeadMinutes` | "Na toto výdejní okno už online rezervovat nelze. Zavolejte nám prosím." |
| `SLOT_PASSED` | PHONE | `X = today` and `nowMinute ≥ slot.end` | "Toto výdejní okno už skončilo." |
| `STANDING_TOO_SOON` | STANDING | `X ≤ today` | "Stálá objednávka se vytváří nejdříve na zítřek." |
| `PRODUCT_INACTIVE` / `OUT_OF_SEASON` / `PREP_NOT_POSSIBLE` | all | B4.5 | "<name> není v tento den k dispozici." / "<name> pečeme jen v sezóně." / B4.4 text |
| `PRODUCT_NOT_ONLINE` | ONLINE | `!onlineReservable` | "<name> lze objednat jen telefonicky." |
| `LINE_LIMIT` | ONLINE | qty > `onlineMaxLineQty` | "Online lze objednat nejvýše <n> ks jednoho výrobku. Větší množství objednejte telefonicky." |
| `TOTAL_LIMIT` | ONLINE | Σ qty > `onlineMaxTotalQty` | "Online lze objednat nejvýše <n> ks celkem. Větší objednávku vyřídíme telefonicky." |
| `NOT_LINKED` | ONLINE | user has no linked customer | "Váš účet zatím čeká na potvrzení v prodejně." |
| `CUSTOMER_BLOCKED` | ONLINE | no-shows in the last `noShowWindowDays` ≥ `noShowBlockThreshold` | "Kvůli opakovaně nevyzvednutým rezervacím je online rezervace pozastavena. Zavolejte nám prosím." |

PHONE requests from a customer with ≥ 1 no-show in the window return the warning `CUSTOMER_HAS_NO_SHOWS` in the response (not a violation).

**B7.4 Slot availability for display.**
- For product `p`, date `X` and slot `s`: `available = max over p's waves with readyMinute ≤ s.startMinute of free[p][w]`.
- It is 0 when the channel rules fail for the slot: ONLINE uses `SLOT_TOO_SOON`, PHONE uses `SLOT_PASSED`.
- For ONLINE it is also limited to `onlineMaxLineQty`.
- It is 0 with `unavailableReason = 'BEYOND_HORIZON'` for products whose horizon (B7.3) ends before the date.

**B7.5 Customer cancellation** is allowed iff all of these hold:
- the status is CONFIRMED;
- the user is the reservation's customer;
- every line's product-day is still open.

Otherwise `RULE_VIOLATION CANCEL_TOO_LATE` "Rezervaci už nelze zrušit online. Zavolejte nám prosím."

### B8 Reservations, standing orders, customers and e-mails

**B8.1 Statuses and transitions.**

| From | To | Who |
|---|---|---|
| CONFIRMED | READY | staff |
| CONFIRMED, READY | PICKED_UP | staff |
| NO_SHOW (only when the reservation date = today) | PICKED_UP | staff |
| CONFIRMED, READY | CANCELLED | staff; customer per B7.5 |
| CONFIRMED, READY | NO_SHOW | job only |

Any other transition returns 409 `INVALID_TRANSITION` "Tuto změnu stavu nelze provést."

Every change writes a `reservation_events` row with `type` = the new status (or `CREATED` / `UPDATED`), the user id and a payload (`{ from, to }` or `{ lines }`). It also sets `updated_at` and the matching timestamp (`picked_up_at`, `cancelled_at`).

**B8.2 Creation** (`ReservationsService.create(ctx, input, channel, actorUserId)`):
1. `ensureDueCyclesClosed`.
2. Open a transaction and call `lockDays([X−1, X, X+1])`.
3. Load the availability input.
4. Check the rules (B7.3). Any violation → 422.
5. Assign the lines (B7.2). Any failed line → 409 `NOT_AVAILABLE` with `details.items = [{ productId, requested, maxAvailable }]`.
6. Insert the reservation with `total = Σ qty × unit price`, where the unit price is the product's current `priceHalers` (snapshot). Insert the lines (with `waveId`) and the `CREATED` event.
7. If the customer has an e-mail, send `reservationConfirmed` (B8.6).
8. Return the DTO.

**Editing (staff only)** follows the same flow:
- the status must be CONFIRMED or READY;
- the reservation's own lines are excluded from the reserved quantities;
- the lines are replaced, an `UPDATED` event is written and `reservationChanged` is sent.

**B8.3 No-shows** (`markNoShows`). Reservations with status CONFIRMED or READY whose `instant(date, slot.endMinute + noShowGraceMinutes) ≤ now` become NO_SHOW, each with an event.

**B8.4 Customers.**
- Phones are stored normalized (`+420…`) and are unique per tenant. `search_text = normalizeSearch(name + ' ' + phoneDigits + ' ' + (email ?? ''))`.
- **Search `q`:** if `q` contains ≥ 3 digits, match phone digits containing those digits; otherwise `search_text LIKE '%' || normalizeSearch(q) || '%'`. At most 20 results, ordered by name.
- **Registration** (CUSTOMER) with name, e-mail, phone, password and consent:
  - The e-mail must be unique in the tenant (409 `EMAIL_TAKEN` "Tento e-mail je již registrován.").
  - **No customer with that phone:** create a PERSON customer with the e-mail and link it to the user.
  - **A customer with that phone exists:** create the user without a link plus a `customer_link_requests` row (PENDING). The user cannot reserve until staff approves (B7.3 `NOT_LINKED`) and cannot see that customer's history.
- **Approving** sets `users.customer_id`, fills `customers.email` when it is empty and sends `linkApproved`. **Rejecting** only sets the status. Staff decides through the UI (E26).

**B8.5 Standing orders.**
- A standing order has a customer, a slot, `weekdays` (subset of 1–6), `validFrom`, an optional `validTo`, `isActive` and lines.
- **Materialization:** for every date `X` in `[today + 1, today + horizonDays]` that is open, whose weekday is listed and that lies in the validity range, skip it if a reservation with `(standing_order_id, X)` or a conflict row exists. Otherwise:
  1. Check every line on its own against the rules (channel STANDING) and availability.
  2. Create one reservation (channel STANDING, `standing_order_id`, `created_by_user_id = null`) with the lines that pass.
  3. If at least one line failed, insert a `standing_order_conflicts` row with reason `PARTIAL` or `FAILED` and the Czech message "Pro <date> se nepodařilo zařadit: <name> (<reason>)…".
  4. If no line passed, no reservation is created and the reason is `FAILED`.
- Conflicts are shown to staff until resolved (`resolved = true`).

**B8.6 E-mails** (`MailService`, `src/mail/`).
- `send({ tenantId, to, subject, body, kind, relatedId })` always inserts an `email_outbox` row.
- A caller whose database work must not fail because of an external mail outage may use `queue(input, tx?)` to insert the outbox row transactionally and attempt SMTP delivery after the commit. The jobs tick retries undelivered SMTP rows with a bounded `delivery_attempts` counter (at most three attempts).
- With `MAIL_TRANSPORT=smtp` it also sends through nodemailer and sets `delivered_at`.
- `mailService.suppressed = true` skips everything; the simulation uses it.
- **Templates** (`templates.ts`): plain-text Czech functions returning `{ subject, body }`.
  - `reservationConfirmed(r)`: subject "Potvrzení rezervace č. <number> na <formatDateShortCs(date)>". Body: greeting, list "<qty> × <name> – <price>", total, pickup window "<start>–<end>", the line "Platí se při výdeji.", the cancellation rule and a signature with the bakery name and phone.
  - `reservationChanged(r)`, `reservationCancelled(r)`.
  - `linkApproved(customer)`.
  - `orderToSupplier(order)`: subject "Objednávka surovin – závoz <date> – Pekárna Košile", one line per item "<name>: <packs> × <pack size> (<formatQuantity>)".
  - `orderReminder(order)`: subject "Připomínka: objednávka surovin na <date> ještě nebyla odeslána".

### B9 Inventory and purchasing

**B9.1 Stock.**
- Stock of an ingredient = `Σ stock_movements.quantity`. Movement types: RECEIPT (+), CONSUMPTION (−), ADJUSTMENT (±) and WRITE_OFF (−).
- **Inventory count:** `ADJUSTMENT = counted − current`.
- `belowSafety = stock < safetyStock` for purchased ingredients.

**B9.2 Order proposal** for delivery date `D` (`proposeOrder`, created when cycle `D` closes):
1. `need[i] = ceil(Σ explosion of plan items with cycle_delivery_date = D)`.
2. `pending[i] = ceil(Σ explosion of plan items of cycles c with today ≤ c < D and no consumption_postings(c))`.
3. `incoming[i] = Σ quantity of purchase order lines of orders with today ≤ delivery_date < D and status SENT`.
4. `projected = stockNow − pending + incoming`.
5. `required = need + safetyStock − projected`.
6. `packs = required > 0 ? max(minOrderPacks, ceil(required / packSize)) : 0`.

Only purchased ingredients with `packs > 0` get a line. Each line stores `needQty`, `projectedStock`, `safetyStock`, `packs`, `packSize`, `quantity = packs × packSize`, `packPriceHalers` (current price) and `lineTotalHalers = packs × packPriceHalers`. `total` is the sum of the lines.

`explainOrderLine(line, unit)` returns the Czech text "Potřeba <need> + pojistná zásoba <safety> − očekávaný stav <projected> = <required> → <packs> × <packSize>", with every number formatted by `formatQuantity`. A line with `required ≤ 0` never exists.

**B9.3 Order lifecycle.**

| State | Action | Effect |
|---|---|---|
| DRAFT | owner edits packs (≥ 0) | recompute line and order totals |
| DRAFT | owner sends | status SENT, `sent_at`, e-mail `orderToSupplier` to `settings.supplierEmail` |
| SENT | owner or baker receives with `receivedQty` per line (default = quantity) | status RECEIVED, `received_at`, one RECEIPT movement per line with `receivedQty > 0`, reference `order:<id>` |

**Reminder:** when the order is DRAFT, `reminder_sent_at` is null and `now ≥ instant(D − 1, orderReminderMinute)`, send `orderReminder` to every active OWNER user and set `reminder_sent_at`.

**CSV export:**
- UTF-8 with BOM, separator `;`.
- Header `kod;nazev;mnozstvi;jednotka;baleni;pocet_baleni;cena_baleni_kc;cena_celkem_kc`.
- Kč values use a decimal comma.

### B10 Day closure

- For date `X ≤ today`, staff enters per produced product `leftoverQty ≥ 0` and an optional `soldOutMinute` (`openingMinute ≤ m < closingMinute`).
- Saving upserts `day_closure_lines` and sets `production_days.closure_submitted_at` / `_by`. The closure can be saved again.
- The GET returns, per product with `planned > 0` on `X`: `planned`, `pickedUpReserved`, `noShowReserved`, `counterStock = planned − pickedUpReserved` and the saved values.

### B11 Costing and pricing

**B11.1 Overheads.** Monthly amounts per category (WAGES, OWNER_WAGE, ENERGY, LEASING, RENT, OTHER) in haléře.
- Wage pool = WAGES + OWNER_WAGE.
- Operational pool = ENERGY + LEASING + RENT + OTHER.

**B11.2 Rates.**
- **Rate month:** the last full calendar month before the current one that has overhead entries and closed plan items. If there is none, use the current month. If that has no data either, the rates are null and the pricing endpoint returns `ratesAvailable = false` with the message "Pro výpočet sazeb chybí data o režii nebo výrobě."
- `laborMinutes(M) = Σ plan_items (dates in M) planned × (laborSeconds + prepLaborSeconds) / 60`.
- `ovenMinutes(M) = Σ planned × ovenMinutesPerPiece(p)`, where `ovenMinutesPerPiece = cycleMinutes / (capacityUnits × piecesPerUnit)`.
- `wageRate = wagePool / laborMinutes`. `operationalRate = operationalPool / ovenMinutes`. Both in haléře per minute (floats).

**B11.3 Product cost per sold piece** (floats in haléře):
- `material` = B3.5.
- `labor = (laborSeconds + prepLaborSeconds) / 60 × wageRate`.
- `operational = ovenMinutesPerPiece × operationalRate`.
- `unsoldRate = min(0.5, Σ leftover / Σ planned)` over closures of the last 28 days (0 when there is no data).
- `total = (material + labor + operational) / (1 − unsoldRate)`.

**B11.4 Margin and recommendation.**
- `priceExcl = priceHalers / (1 + vatPermille / 1000)`.
- `marginPermille = roundHalfUp((priceExcl − total) / priceExcl × 1000)`.
- `recommended = roundRetailPrice(total / (1 − targetMarginPermille / 1000) × (1 + vatPermille / 1000))`.
- `roundRetailPrice(v)`: if `v < 2000`, return the smallest `k × 100 + 90 ≥ v` (k ≥ 0 integer), so 5,37 → 5,90 Kč. Otherwise return `ceil(v / 100) × 100` (whole koruny).
- `belowTarget = marginPermille < targetMarginPermille`.

**B11.5 Simulation.** The same computation with temporary ingredient pack prices. Nothing is stored. The response contains both the current and the simulated values per product.

**B11.6 Apply price.** Sets the product's `priceHalers` and inserts `product_price_history(validFrom = today)`. Existing reservations keep their snapshot prices.

### B12 Dashboard (OWNER, `GET /dashboard`)

| Block | Content |
|---|---|
| `today` | day info. Per slot: reservation count (non-cancelled), picked-up count, sum of pieces. Count of NO_SHOW today. |
| `tomorrow` | next open day `N`: cycle state, close instant (`N−1` at cutoff), oven usage per wave and labor usage in % (from the plan preview or the closed plan), warnings count. |
| `order` | purchase order for `N` if it exists: status, total, deadline instant (`N−1` at `orderDeadlineMinute`), `minutesToDeadline` (≥ 0). |
| `lowStock` | purchased ingredients below the safety stock: name, stock, safety. |
| `pricing` | count of products below target, top 5 by lowest margin (name, margin %, recommended price). Empty when the rates are unavailable. |
| `alerts` | counts: unresolved standing order conflicts, pending link requests, DRAFT orders with `delivery_date ≥ today` past their reminder time. |
| `channels` | for each of the last 12 ISO weeks: count of reservations by channel (ONLINE, PHONE, STANDING), non-cancelled, by reservation date. |

### B13 Roles and permissions

| Area | OWNER | STAFF | BAKER | CUSTOMER | public |
|---|---|---|---|---|---|
| meta, public catalog, public days, public availability | ✓ | ✓ | ✓ | ✓ | ✓ |
| login, logout, me, register | ✓ | ✓ | ✓ | ✓ | login and register only |
| my reservations (list, create, cancel) | – | – | – | ✓ | – |
| customers, link requests | ✓ | ✓ | – | – | – |
| staff reservations, availability, pickup | ✓ | ✓ | – | – | – |
| standing orders and conflicts | ✓ | ✓ | – | – | – |
| plan view | ✓ | ✓ (read) | ✓ | – | – |
| plan close, walk-in overrides | ✓ | – | – | – | – |
| release walk-in protection | ✓ | ✓ | – | – | – |
| task check-off | ✓ | – | ✓ | – | – |
| day closure | ✓ | ✓ | – | – | – |
| stock view, inventory count, write-off | ✓ | – | ✓ | – | – |
| purchase orders: view, receive | ✓ | – | ✓ | – | – |
| purchase orders: edit, send, CSV | ✓ | – | – | – | – |
| catalog admin, operations config | ✓ | – | – | – | – |
| costing, pricing, overheads, dashboard | ✓ | – | – | – | – |
| e-mail outbox | ✓ | ✓ | – | – | – |
| employees (add, edit, remove STAFF and BAKER accounts) | ✓ | – | – | – | – |
| demo reset | ✓ (only when `DEMO_MODE`) | – | – | – | – |

### B14 Database schema

Notation: `column type [constraints]`.
- Unless stated otherwise, every column is `NOT NULL`, and `tenant_id` is a foreign key with cascade delete as in A6.
- `id` = uuid primary key with a random default.
- `ts` = timestamptz with `mode: 'date'`. `date` = `mode: 'string'`.
- `check(...)` = a Drizzle check constraint.
- Files: `packages/db/src/schema/<file>.ts`.

**Stage E04 – `platform.ts`, `catalog.ts`, `operations.ts`**

- `tenants`: `id`; `slug text unique`; `name text`; `created_at ts default now()`.
- `tenant_settings`:
  - key: `tenant_id uuid primary key references tenants`;
  - texts: `timezone text default 'Europe/Prague'`;
  - array: `open_weekdays integer[] default '{1,2,3,4,5,6}'`;
  - integer minutes: `opening_minute int default 420`; `closing_minute int default 900`; `plan_cutoff_minute int default 960`; `order_reminder_minute int default 1020`; `order_deadline_minute int default 1080`; `prep_window_start_minute int default 750`; `prep_window_end_minute int default 900`; `same_day_lead_minutes int default 60`; `no_show_grace_minutes int default 30`;
  - integer limits: `no_show_block_threshold int default 3`; `no_show_window_days int default 90`; `horizon_days int default 14`; `seasonal_horizon_days int default 30`; `online_max_line_qty int default 30`; `online_max_total_qty int default 60`;
  - permille: `walkin_safety_permille int default 50`; `labor_efficiency_permille int default 850`; `target_margin_permille int default 200`;
  - contact texts: `supplier_name text default ''`; `supplier_email text default ''`; `contact_phone text default ''`; `address text default ''`.
- `users`: `id`; `tenant_id`; `email text` (stored lower-case); `password_hash text`; `role text check in (OWNER, STAFF, BAKER, CUSTOMER)`; `display_name text`; `customer_id uuid null references customers on delete set null`; `is_active bool default true`; `created_at ts default now()`; `unique(tenant_id, email)`.
- `sessions`: `id`; `user_id uuid references users on delete cascade`; `token_hash text unique`; `created_at ts default now()`; `expires_at ts`; `last_seen_at ts default now()`.
- `customers`: `id`; `tenant_id`; `name text`; `phone text`; `email text null`; `kind text check in (PERSON, BUSINESS) default 'PERSON'`; `note text default ''`; `search_text text`; `created_by_user_id uuid null`; `created_at ts default now()`; `unique(tenant_id, phone)`.
- `customer_link_requests`: `id`; `tenant_id`; `user_id uuid references users on delete cascade`; `customer_id uuid references customers on delete cascade`; `status text check in (PENDING, APPROVED, REJECTED) default 'PENDING'`; `created_at ts default now()`; `decided_at ts null`; `decided_by_user_id uuid null`.
- `ingredients`: `id`; `tenant_id`; `code text`; `name text`; `unit text check in (g, ml, pcs)`; `pack_size int`; `pack_price_halers int`; `min_order_packs int default 1`; `safety_stock int default 0`; `allergens integer[] default '{}'`; `storage text check in (DRY, CHILLED, FROZEN) default 'DRY'`; `is_purchased bool default true`; `is_active bool default true`; `created_at ts default now()`; `unique(tenant_id, code)`.
- `ingredient_price_history`: `id`; `tenant_id`; `ingredient_id uuid references ingredients on delete cascade`; `valid_from date`; `pack_price_halers int`; `created_at ts default now()`; `unique(ingredient_id, valid_from)`.
- `resources`: `id`; `tenant_id`; `code text`; `name text`; `kind text check in (MIXER, OVEN, FRYER, LABOR, OTHER)`; `capacity_units int default 0`; `cycle_minutes int default 0`; `efficiency_permille int default 700`; `note text default ''`; `sort_order int`; `unique(tenant_id, code)`.
- `bake_programs`: `id`; `tenant_id`; `code text`; `name text`; `resource_id uuid references resources`; `cycle_minutes int`; `sort_order int`; `unique(tenant_id, code)`.
- `waves`: `id`; `tenant_id`; `code text`; `name text`; `start_minute int`; `oven_start_minute int`; `ready_minute int`; `sort_order int`; `unique(tenant_id, code)`.
- `pickup_slots`: `id`; `tenant_id`; `start_minute int`; `end_minute int`; `sort_order int`.
- `shifts`: `id`; `tenant_id`; `weekday int`; `start_minute int`; `end_minute int`; `bakers int`.
- `calendar_exceptions`: `id`; `tenant_id`; `date date`; `is_open bool`; `note text default ''`; `unique(tenant_id, date)`.
- `intermediates`: `id`; `tenant_id`; `code text`; `name text`; `kind text check in (DOUGH, FILLING, TOPPING, STARTER)`; `yield_g int`; `mixer_resource_id uuid null references resources`; `is_active bool default true`; `unique(tenant_id, code)`.
- `products`:
  - identity: `id`; `tenant_id`; `code text`; `name text`; `category text check in (BREAD, ROLLS, SWEET, SEASONAL)`; `description text default ''`;
  - price and size: `weight_g int`; `price_halers int`; `vat_permille int default 120`;
  - production: `bake_program_id uuid references bake_programs`; `pieces_per_unit int`; `labor_seconds int`; `prep_labor_seconds int default 0`; `prep_day_before bool default false`;
  - flags: `is_basic bool default false`; `fill_up_allowed bool default false`; `online_reservable bool default true`;
  - season and order: `season_from text null`; `season_to text null`; `sort_order int`;
  - state: `is_active bool default true`; `created_at ts default now()`;
  - `unique(tenant_id, code)`.
- `recipe_lines`: `id`; `tenant_id`; `owner_type text check in (INTERMEDIATE, PRODUCT)`; `owner_id uuid`; `component_type text check in (INGREDIENT, INTERMEDIATE)`; `ingredient_id uuid null references ingredients`; `intermediate_id uuid null references intermediates`; `quantity int`; `sort_order int`; `check((component_type = 'INGREDIENT' and ingredient_id is not null and intermediate_id is null) or (component_type = 'INTERMEDIATE' and intermediate_id is not null and ingredient_id is null))`; `index(owner_type, owner_id)`.
- `product_waves`: `tenant_id`; `product_id uuid references products on delete cascade`; `wave_id uuid references waves`; `primary key(product_id, wave_id)`.
- `product_defaults`: `tenant_id`; `product_id uuid references products on delete cascade`; `weekday int`; `wave_id uuid references waves`; `quantity int`; `primary key(product_id, weekday, wave_id)`.
- `product_price_history`: `id`; `tenant_id`; `product_id uuid references products on delete cascade`; `valid_from date`; `price_halers int`; `created_at ts default now()`.

**Stage E05 – `sales.ts`, `production.ts`, `inventory.ts`, `system.ts`**

- `reservations`:
  - identity: `id`; `tenant_id`; `number bigserial unique` (mode `number`);
  - booking: `customer_id uuid references customers`; `date date`; `slot_id uuid references pickup_slots`;
  - classification: `channel text check in (PHONE, ONLINE, STANDING)`; `status text check in (CONFIRMED, READY, PICKED_UP, NO_SHOW, CANCELLED) default 'CONFIRMED'`; `standing_order_id uuid null references standing_orders`;
  - content: `note text default ''`; `total_halers int`; `created_by_user_id uuid null`;
  - timestamps: `created_at ts default now()`; `updated_at ts default now()`; `picked_up_at ts null`; `cancelled_at ts null`;
  - `index(tenant_id, date)`; unique index `(standing_order_id, date) where standing_order_id is not null`.
- `reservation_lines`: `id`; `tenant_id`; `reservation_id uuid references reservations on delete cascade`; `product_id uuid references products`; `wave_id uuid references waves`; `quantity int`; `unit_price_halers int`; `index(reservation_id)`.
- `reservation_events`: `id`; `tenant_id`; `reservation_id uuid references reservations on delete cascade`; `at ts default now()`; `user_id uuid null`; `type text`; `payload jsonb default {}`.
- `standing_orders`: `id`; `tenant_id`; `customer_id uuid references customers`; `slot_id uuid references pickup_slots`; `weekdays integer[]`; `valid_from date`; `valid_to date null`; `is_active bool default true`; `note text default ''`; `created_at ts default now()`.
- `standing_order_lines`: `id`; `tenant_id`; `standing_order_id uuid references standing_orders on delete cascade`; `product_id uuid references products`; `quantity int`.
- `standing_order_conflicts`: `id`; `tenant_id`; `standing_order_id uuid references standing_orders on delete cascade`; `date date`; `reason text check in (PARTIAL, FAILED)`; `message text`; `resolved bool default false`; `created_at ts default now()`; `unique(standing_order_id, date)`.
- `order_cycles`: `id`; `tenant_id`; `delivery_date date`; `closed_at ts`; `closed_by_user_id uuid null`; `unique(tenant_id, delivery_date)`.
- `plan_items`: `id`; `tenant_id`; `date date`; `product_id uuid references products`; `wave_id uuid references waves`; `reserved_qty int`; `walkin_qty int`; `safety_qty int`; `fillup_qty int`; `planned_qty int`; `cycle_delivery_date date`; `created_at ts default now()`; `unique(tenant_id, date, product_id, wave_id)`.
- `production_days`: `tenant_id`; `date date`; `walkin_released bool default false`; `closure_submitted_at ts null`; `closure_submitted_by uuid null`; `primary key(tenant_id, date)`.
- `walkin_overrides`: `tenant_id`; `date date`; `product_id uuid references products on delete cascade`; `wave_id uuid references waves`; `quantity int`; `primary key(tenant_id, date, product_id, wave_id)`.
- `plan_task_checks`: `tenant_id`; `date date`; `task_key text`; `checked_at ts default now()`; `user_id uuid null`; `primary key(tenant_id, date, task_key)`.
- `day_closure_lines`: `tenant_id`; `date date`; `product_id uuid references products on delete cascade`; `leftover_qty int`; `sold_out_minute int null`; `primary key(tenant_id, date, product_id)`.
- `stock_movements`: `id`; `tenant_id`; `ingredient_id uuid references ingredients on delete cascade`; `at ts default now()`; `type text check in (RECEIPT, CONSUMPTION, ADJUSTMENT, WRITE_OFF)`; `quantity int`; `reference text default ''`; `note text default ''`; `user_id uuid null`; `index(tenant_id, ingredient_id)`.
- `consumption_postings`: `tenant_id`; `cycle_delivery_date date`; `posted_at ts default now()`; `primary key(tenant_id, cycle_delivery_date)`.
- `purchase_orders`: `id`; `tenant_id`; `delivery_date date`; `status text check in (DRAFT, SENT, RECEIVED) default 'DRAFT'`; `total_halers int default 0`; `created_at ts default now()`; `sent_at ts null`; `sent_by uuid null`; `received_at ts null`; `received_by uuid null`; `reminder_sent_at ts null`; `unique(tenant_id, delivery_date)`.
- `purchase_order_lines`: `id`; `tenant_id`; `purchase_order_id uuid references purchase_orders on delete cascade`; `ingredient_id uuid references ingredients`; `need_qty int`; `projected_stock int`; `safety_stock int`; `packs int`; `pack_size int`; `quantity int`; `pack_price_halers int`; `line_total_halers int`; `received_qty int null`.
- `overhead_entries`: `id`; `tenant_id`; `month text` (`'YYYY-MM'`); `category text check in (WAGES, OWNER_WAGE, ENERGY, LEASING, RENT, OTHER)`; `amount_halers int`; `unique(tenant_id, month, category)`.
- `email_outbox`: `id`; `tenant_id`; `to_address text`; `subject text`; `body_text text`; `kind text`; `related_id uuid null`; `transport text check in (outbox, smtp)`; `created_at ts default now()`; `delivered_at ts null`.
- `job_runs`: `id`; `tenant_id`; `key text`; `ran_at ts default now()`; `unique(tenant_id, key)`.
- `demo_resets`: `id`; `started_at ts default now()`; `finished_at ts null`; `error text null` (no tenant).

### B15 API endpoint catalogue

All paths are relative to `/api/t/:slug`, except `/api/health`. "Stage" is the stage that implements the endpoint. Request schemas live in `@bakery/contracts` under the name given (`…Input` / `…Query`).

| Method and path | Roles | Body / query | Response | Stage |
|---|---|---|---|---|
| GET `/api/health` | public | – | `{ status: 'ok', db: 'ok' }` (runs `select 1`) | E02/E04 |
| GET `/meta` | public | – | `MetaDto`: `tenant {slug,name,address,contactPhone}`, `now {date,minute,bakerShiftEndMinute}` (end of today's last shift, or the closing time when no shift is planned today), `demoMode`, `settings` (all minute and limit fields of tenant_settings except supplier fields), `slots [{id,startMinute,endMinute}]`, `waves [{id,code,name,readyMinute}]` | E11 |
| POST `/auth/login` | public, rate-limited | `LoginInput {email,password}` | `MeDto`, sets cookie | E11 |
| POST `/auth/logout` | any logged in | `{}` | 204, deletes the session, clears the cookie | E11 |
| GET `/auth/me` | any logged in | – | `MeDto {id,email,role,displayName,customer:{id,name,phone,email}\|null,pendingLink}` | E11 |
| POST `/auth/register` | public, rate-limited | `RegisterInput {name,email,phone,password,consent:true}` | `MeDto`, sets cookie (B8.4) | E11 (approval in E16) |
| GET `/public/catalog` | public | – | `PublicProductDto[]`: active and online-reservable products with `allergens` and `seasonFrom/To`, sorted by sortOrder | E13 |
| GET `/public/days` | public | – | `DayInfoDto[]` for `today … today+seasonalHorizonDays` | E14 |
| GET `/public/availability` | public | `AvailabilityQuery {date}` | `AvailabilityDto` with ONLINE rules (B7.4) | E18 |
| GET `/my/reservations` | CUSTOMER | – | `ReservationDto[]` (date ≥ today − 60), each with `canCancel` | E18 (`canCancel` in E19) |
| POST `/my/reservations` | CUSTOMER | `MyReservationInput {date,slotId,lines[{productId,quantity}],note?}` | `ReservationDto` | E18 |
| POST `/my/reservations/:id/cancel` | CUSTOMER | `{}` | `ReservationDto` | E19 |
| GET `/customers` | OWNER, STAFF | `CustomerQuery {q?}` | `CustomerDto[]` (≤ 20) | E16 |
| POST `/customers` | OWNER, STAFF | `CustomerInput {name,phone,email?,kind,note?}` | `CustomerDto` (409 `PHONE_TAKEN` "Zákazník s tímto telefonem už existuje.") | E16 |
| GET `/customers/:id` | OWNER, STAFF | – | `CustomerDetailDto` = CustomerDto + `recentReservations` (last 10) | E16 |
| PATCH `/customers/:id` | OWNER, STAFF | `CustomerPatchInput` | `CustomerDto` | E16 |
| GET `/customer-link-requests` | OWNER, STAFF | `{status?}` | `LinkRequestDto[]` | E16 |
| POST `/customer-link-requests/:id/approve` and `/reject` | OWNER, STAFF | `{}` | `LinkRequestDto` | E16 |
| GET `/availability` | OWNER, STAFF | `AvailabilityQuery {date}` | `AvailabilityDto` with PHONE rules, all active products | E18 |
| GET `/reservations` | OWNER, STAFF | `ReservationListQuery {date?,from?,to?,slotId?,status?,q?}` | `ReservationDto[]` (≤ 500, ordered by date, slot, number) | E18 |
| GET `/reservations/:id` | OWNER, STAFF | – | `ReservationDto` + `events` | E18 |
| POST `/reservations` | OWNER, STAFF | `StaffReservationInput {customerId,date,slotId,lines,note?}` | `ReservationDto` + `warnings` | E18 |
| PUT `/reservations/:id/lines` | OWNER, STAFF | `ReservationLinesInput {lines,note?}` | `ReservationDto` | E19 |
| POST `/reservations/:id/status` | OWNER, STAFF | `ReservationStatusInput {status: READY\|PICKED_UP\|CANCELLED}` | `ReservationDto` | E19 |
| GET `/standing-orders` | OWNER, STAFF | – | `StandingOrderDto[]` | E20 |
| POST `/standing-orders` | OWNER, STAFF | `StandingOrderInput {customerId,slotId,weekdays,validFrom,validTo?,note?,lines}` | `StandingOrderDto` | E20 |
| PUT `/standing-orders/:id` | OWNER, STAFF | `StandingOrderInput` (+ `isActive`) | `StandingOrderDto`. Changes apply to dates not yet materialized. | E20 |
| GET `/standing-order-conflicts` | OWNER, STAFF | `{resolved?: 'true'\|'false'}` | `ConflictDto[]` | E20 |
| POST `/standing-order-conflicts/:id/resolve` | OWNER, STAFF | `{}` | `ConflictDto` | E20 |
| GET `/plans/:date` | OWNER, STAFF, BAKER | – | `PlanViewDto` (E22 instructions) | E22 |
| POST `/plans/:date/close` | OWNER | `{}` | `PlanViewDto`. Closes cycle `date`. 422 `PLAN_CLOSED` if already closed, `DATE_IN_PAST` if `date < today`. | E22 |
| POST `/plans/:date/release-walkin` | OWNER, STAFF | `{}` | `PlanViewDto` (only `date = today`) | E22 |
| PUT `/plans/:date/walkin-overrides` | OWNER | `WalkinOverridesInput {items[{productId,waveId,quantity:int≥0\|null}]}` (null = clear) | `PlanViewDto` | E22 |
| POST `/plans/:date/tasks/check` | OWNER, BAKER | `TaskCheckInput {taskKey,checked}` | `{ taskKey, checked }` | E22 |
| GET `/closures/:date` | OWNER, STAFF | – | `ClosureDto` (B10) | E22 |
| PUT `/closures/:date` | OWNER, STAFF | `ClosureInput {lines[{productId,leftoverQty,soldOutMinute\|null}]}` | `ClosureDto` | E22 |
| GET `/stock` | OWNER, BAKER | – | `StockLevelDto[]` | E21 |
| GET `/stock/movements` | OWNER, BAKER | `MovementQuery {ingredientId?,from?,to?}` (default the last 14 days, ≤ 500 rows) | `MovementDto[]` | E21 |
| POST `/stock/adjustments` | OWNER, BAKER | `AdjustmentInput {ingredientId,countedQty,note?}` | `StockLevelDto` | E21 |
| POST `/stock/write-offs` | OWNER, BAKER | `WriteOffInput {ingredientId,quantity>0,note}` | `StockLevelDto` | E21 |
| GET `/purchase-orders` | OWNER, BAKER | `{from?,to?}` (default today−14 … today+3) | `PurchaseOrderSummaryDto[]` | E21 |
| GET `/purchase-orders/:id` | OWNER, BAKER | – | `PurchaseOrderDto` (lines with `explanation`, `emailText`) | E21 |
| PUT `/purchase-orders/:id/lines` | OWNER | `OrderLinesInput {lines[{lineId,packs}]}` | `PurchaseOrderDto` (DRAFT only) | E21 |
| POST `/purchase-orders/:id/send` | OWNER | `{}` | `PurchaseOrderDto` | E21 |
| POST `/purchase-orders/:id/receive` | OWNER, BAKER | `ReceiveInput {lines[{lineId,receivedQty}]}` | `PurchaseOrderDto` | E21 |
| GET `/purchase-orders/:id/csv` | OWNER | – | `text/csv` attachment `objednavka-<date>.csv` | E21 |
| GET/POST `/ingredients`, PUT `/ingredients/:id` | OWNER | `IngredientInput` | `IngredientDto` | E12 |
| POST `/ingredients/:id/price` | OWNER | `IngredientPriceInput {packPriceHalers,validFrom}` | `IngredientDto` + `history` | E12 |
| GET `/ingredients/:id` | OWNER | – | `IngredientDto` + `history` | E12 |
| GET/POST `/intermediates`, GET/PUT `/intermediates/:id` | OWNER | `IntermediateInput {code,name,kind,yieldG,mixerResourceId,isActive,lines[{componentType,componentId,quantity}]}` | `IntermediateDto` | E12 |
| GET/POST `/products`, GET/PUT `/products/:id` | OWNER | `ProductInput` (all B3.3 fields + `lines`, `waveIds`, `defaults[{weekday,waveId,quantity}]`) | `ProductDto` (+ `allergens`, `materialCostHalers`) | E13 |
| GET `/allergens` | any logged in | – | `{code,name}[]` | E13 |
| GET `/operations` | OWNER | – | `OperationsDto {settings,resources,bakePrograms,waves,slots,shifts,exceptions}` | E14 |
| PUT `/settings` | OWNER | `SettingsInput` (every tenant_settings column except `tenant_id`) | `OperationsDto` | E14 |
| PUT `/resources/:id` | OWNER | `ResourceInput {name,capacityUnits,cycleMinutes,efficiencyPermille,note}` | `OperationsDto` | E14 |
| PUT `/bake-programs/:id` | OWNER | `BakeProgramInput {name,cycleMinutes}` | `OperationsDto` | E14 |
| PUT `/waves/:id` | OWNER | `WaveInput {name,startMinute,ovenStartMinute,readyMinute}` (start ≤ ovenStart < ready) | `OperationsDto` | E14 |
| PUT `/slots` | OWNER | `SlotsInput {slots[{id,startMinute,endMinute}]}` (existing ids only, start < end, no overlaps) | `OperationsDto` | E14 |
| PUT `/shifts` | OWNER | `ShiftsInput {shifts[{weekday,startMinute,endMinute,bakers}]}` (replaces all) | `OperationsDto` | E14 |
| POST `/calendar-exceptions` | OWNER | `ExceptionInput {date,isOpen,note}` (upsert) | `OperationsDto` | E14 |
| DELETE `/calendar-exceptions/:date` | OWNER | `{}` | `OperationsDto` | E14 |
| GET `/calendar` | OWNER, STAFF, BAKER | `CalendarQuery {from,to}` (≤ 120 days) | `DayInfoDto[]` | E14 |
| GET `/overheads` | OWNER | `{month}` | `OverheadMonthDto {month, entries[{category,amountHalers}]}` | E23 |
| PUT `/overheads/:month` | OWNER | `OverheadInput {entries[…]}` | `OverheadMonthDto` | E23 |
| GET `/pricing` | OWNER | – | `PricingDto {ratesAvailable,message?,rateMonth,rates{wageRate,operationalRate,wagePool,operationalPool,laborMinutes,ovenMinutes},targetMarginPermille,products[PricingRowDto]}` | E23 |
| POST `/pricing/simulate` | OWNER | `PricingSimulationInput {ingredients[{ingredientId,packPriceHalers}]}` | `PricingSimulationDto` (rows with `current` and `simulated`) | E23 |
| POST `/products/:id/apply-price` | OWNER | `ApplyPriceInput {priceHalers}` | `ProductDto` | E23 |
| GET `/dashboard` | OWNER | – | `DashboardDto` (B12) | E23 |
| GET `/emails` | OWNER, STAFF | `{limit?≤200}` | `EmailDto[]` (newest first) | E23 |
| GET `/employees` | OWNER | – | `EmployeeDto[]` `{id,displayName,email,role: STAFF\|BAKER,createdAt}`: active employees sorted by name; owners and customers are not listed | post-plan |
| POST `/employees` | OWNER | `EmployeeInput {displayName 2–100, email, role: STAFF\|BAKER, password ≥ 8}` | `EmployeeDto` (201). The e-mail of a removed employee restores that account; any other existing e-mail → 409 `EMAIL_TAKEN` "Tento e-mail už používá jiný účet." | post-plan |
| PUT `/employees/:id` | OWNER | `EmployeeUpdateInput {displayName, email, role, password?: ≥ 8 or ''}` | `EmployeeDto`. A change of role, e-mail or password ends the employee's sessions. Owners, customers, removed accounts and other tenants → 404 | post-plan |
| DELETE `/employees/:id` | OWNER | `{}` | 204. Deactivates the account (`is_active = false`, the row stays for history) and ends its sessions | post-plan |
| POST `/demo/reset` | OWNER (`DEMO_MODE` only, else 404) | `{}` | 202 `{ resetId }` | E33 |
| GET `/demo/reset-status` | public (`DEMO_MODE` only) | – | `{ running, lastFinishedAt, lastError }` | E33 |

`PricingRowDto`: `productId, code, name, priceHalers, vatPermille, materialHalers, laborHalers, operationalHalers, unsoldRate, costHalers (rounded), marginPermille, recommendedPriceHalers, belowTarget`.

`AvailabilityDto`: `{ date, day: DayInfoDto, cycleClosed: boolean (normal products), products: [{ productId, state: 'OPEN'|'CLOSED', unavailableReason, slots: [{ slotId, available }] }] }`.

`ReservationDto`: `{ id, number, date, slot {id,startMinute,endMinute}, status, channel, customer {id,name,phone,email}, lines [{ productId, productName, waveId, quantity, unitPriceHalers, lineTotalHalers }], totalHalers, note, createdAt, canCancel? }`.

### B16 Web pages

All pages live under `src/app/[slug]/`. The root `/` redirects to `/kosile`.
- **Public pages** use `PublicLayout`: header with the bakery name, links *Nabídka*, *Moje rezervace*, *Pravidla*, *Přihlásit* and *Registrace* for visitors (*Odhlásit* when logged in), and a basket badge.
- **Admin pages** live under `sprava/` and use `AdminLayout`. Its navigation is filtered by role (B13) and includes the user name and logout.
- In demo mode every page shows the `DemoBanner` (E33).
- **Default day after the working day** (domain `workdayStart`, web `lib/workday.ts`). The day ends:
  - for STAFF users and the public catalog: at `closingMinute`;
  - for BAKER users: at `now.bakerShiftEndMinute`;
  - for the OWNER: never.

  After the end, or when the bakery is closed today, the day pickers of the catalog, the new reservation, the pickup page and the production plan hide "Dnes", and the default date is the next open day. The day closure keeps today.
- The admin sidebar shows "Odhlásit" directly under the user name.

| Route | Roles | Content | Stage |
|---|---|---|---|
| `/[slug]` | public | Catalog. **Day picker:** buttons for open days from `/public/days`. The label is `formatDateShortCs(date)`, with the prefix "Dnes – " for today and "Zítra – " for tomorrow (for example "Zítra – st 2. 12."). **Slot picker:** 4 buttons, disabled when available = 0 for all products. **Products by category:** card with name, weight, price, allergen codes (with names in `title`), availability badge ("K dispozici" / `lastPiecesCs(n)` when ≤ 5, i.e. "Poslední kus", "Poslední 3 kusy", "Posledních 5 kusů" / "Vyprodáno" / reason text) and a QuantityStepper limited to the available quantity. "Přidat do košíku". | E27 |
| `/[slug]/kosik` | public (login to submit) | Basket stored in `localStorage` (`basket:<slug>` = `{date, slotId, lines}`); one date and slot per basket, changing either asks before clearing. Lines, total, note, "Odeslat rezervaci". Unauthenticated users go to `/prihlaseni?next=/kosik`. Shows a success state with the number, or the API error list. | E27 |
| `/[slug]/prihlaseni` | public | E-mail and password. After login, redirect: CUSTOMER → `next` or `/[slug]`; others → `/[slug]/sprava`. Link "Nemáte účet? Zaregistrujte se" to the registration, keeping `next`. | E25 |
| `/[slug]/registrace` | public | Name, e-mail, phone, password (≥ 8), consent checkbox linking `/ochrana-udaju`. On success redirect to the safe `next` or `/[slug]`; on `pendingLink`, show "Váš účet čeká na potvrzení v prodejně. Ozveme se vám." Link "Už máte účet? Přihlaste se", keeping `next`. | E25 |
| `/[slug]/moje-rezervace` | CUSTOMER | Upcoming and past reservations; "Zrušit" when `canCancel`. | E27 |
| `/[slug]/pravidla` | public | Rules rendered from `/meta` settings: cutoff, horizon, same-day lead, limits, no-shows, payment at pickup. | E27 |
| `/[slug]/ochrana-udaju` | public | Short fictional privacy notice (controller, purposes, legal basis = reservation contract, retention 24 months after the last reservation, rights, contact). | E27 |
| `/[slug]/sprava` | OWNER: dashboard; STAFF → redirect `vydej`; BAKER → redirect `vyroba` | Dashboard (B12). | E32 |
| `/[slug]/sprava/rezervace/nova` | OWNER, STAFF | Phone reservation (E26). | E26 |
| `/[slug]/sprava/vydej` (+ `/tisk`) | OWNER, STAFF | Pickup by slot (E26). | E26 |
| `/[slug]/sprava/rezervace` | OWNER, STAFF | Search and list, detail dialog with events, edit lines. | E26 |
| `/[slug]/sprava/zakaznici` | OWNER, STAFF | Customers and link requests. | E26 |
| `/[slug]/sprava/stale-objednavky` | OWNER, STAFF | Standing orders and conflicts. | E31 |
| `/[slug]/sprava/vyroba` (+ `/tisk`) | OWNER, STAFF (read), BAKER | Production plan (E28). | E28 |
| `/[slug]/sprava/uzaverka` | OWNER, STAFF | Day closure. | E28 |
| `/[slug]/sprava/sklad` | OWNER, BAKER | Stock and movements. | E29 |
| `/[slug]/sprava/objednavky`, `/[id]` (+ `/[id]/tisk`) | OWNER, BAKER (view, receive) | Purchase orders. | E29 |
| `/[slug]/sprava/katalog/suroviny`, `/polotovary`, `/vyrobky` | OWNER | Catalog admin. | E30 |
| `/[slug]/sprava/provoz` | OWNER | Operations settings. | E31 |
| `/[slug]/sprava/zamestnanci` | OWNER | Employees: table (Jméno, E-mail, Role "Prodavač(ka)"/"Pekař(ka)"), "Přidat zaměstnance", "Upravit" and "Smazat" with a confirmation explaining that the name stays in the history. | post-plan |
| `/[slug]/sprava/naklady` | OWNER | Overheads, pricing, simulation. | E32 |
| `/[slug]/sprava/emaily` | OWNER, STAFF | Outbox. | E32 |

### B17 Seed data and demo simulation

**B17.1 Provided files** (`apps/api/seed-data/`).
- Format: UTF-8, separator `;`, header row, no quoting. Kč values use a decimal comma and are parsed with `parseCzk`. Times are `H:MM` and are parsed with `parseMinute`. Lists use `|`.

| File | Columns / content |
|---|---|
| `tenant.json` | slug, name, settings (times as `H:MM`), users (password in plain text, hashed on import; optional `customer {name,phone,kind}` or `customerCode`) |
| `resources.csv` | `code;name;kind;capacity_units;cycle_minutes;efficiency_permille;note;sort_order` |
| `bake_programs.csv` | `code;name;resource_code;cycle_minutes;sort_order` |
| `waves.csv` | `code;name;start;oven_start;ready;sort_order` |
| `slots.csv` | `start;end;sort_order` |
| `shifts.csv` | `weekday;start;end;bakers` |
| `ingredients.csv` | `code;name;unit;pack_size;pack_price_kc;min_order_packs;safety_stock;allergens;storage;is_purchased` |
| `ingredient_price_history.csv` | `ingredient_code;days_offset;pack_price_kc` (valid_from = today + days_offset) |
| `intermediates.csv` | `code;name;kind;yield_g;mixer_code` (empty = no mixer) |
| `recipe_lines.csv` | `owner_code;component_code;quantity;sort_order`. The owner is an intermediate or product code. The component is an ingredient or intermediate code; the two code sets are disjoint. |
| `products.csv` | `code;name;category;weight_g;moc_kc;vat_permille;program_code;pieces_per_unit;labor_seconds;prep_labor_seconds;prep_day_before;is_basic;fill_up_allowed;online_reservable;season_from;season_to;waves;sort_order;description` (booleans 0/1) |
| `product_defaults.csv` | `product_code;weekday;wave_code;quantity` |
| `customers_b2b.csv` | `code;name;phone;email;note` (kind BUSINESS) |
| `standing_orders.csv` | `customer_code;slot_start;weekdays;product_code;quantity`. Rows with the same customer and slot form one standing order. |
| `overheads.csv` | `category;amount_kc;note` (monthly template) |
| `names.json` | first names and gendered surname pairs for generated retail customers |
| `simulation.json` | simulation parameters (B17.3) |

The volumes in these files were checked against B4 with the B6 rules. Weekday plans use about 70–95 % of the morning ovens and 62–78 % of labor, and the reserved share is 42–48 %.

**B17.2 Base import** (`importMasterData(db, { slug, today, stockAt })`, one transaction):
1. Tenant, settings, resources, programs, waves, slots and shifts.
2. Ingredients. For each `ingredient_price_history` row, set `valid_from = today + days_offset`. The ingredient's current price is the row with the greatest `valid_from ≤ today`.
3. Intermediates and recipe lines, then validate the recipe book (B3.2). Any error throws.
4. Products with product waves and defaults.
5. B2B customers.
6. Users (scrypt hash). A user with `customer` creates a linked PERSON customer with `email` = the user's e-mail; a user with `customerCode` links to the B2B customer.
7. Standing orders, `valid_from = today − 120 days`.
8. Overheads for the months `M−3`, `M−2`, `M−1` and `M` (M = month of today), using `overheads.csv`. ENERGY is multiplied by 1.04, 0.97, 1.00 and 1.00 respectively.
9. Initial stock: one ADJUSTMENT per purchased ingredient with `quantity = 3 × safety_stock`, at `stockAt`, note "Počáteční stav".

`seed:base` (CLI) truncates the DB from `DATABASE_URL` and imports slug `kosile` with `today` = the clock's today and `stockAt = now`. `prepare-e2e` resets `DATABASE_URL_E2E` (`resetDatabase`) and imports in the same way. The clock respects `CLOCK_FIXED_NOW`.

**B17.3 History simulation** (E33, `simulateDemo(app, now, params)`). It runs through the real services, never through direct inserts, except the explicit story adjustments in step 6. The clock is set to each event's instant with `ClockService.setOverride`. `mailService.suppressed` is true for events older than `now − 48 h`.

1. **Base data.**
   - `today = business(now).date`, `start = today − historyDays`.
   - Truncate, then run the base import with `stockAt = instant(start − 1, 600)`.
   - Insert empty `order_cycles` rows (`closed_at = stockAt`) for every date from `start − 8` to `start − 1`. This is an explicit adjustment: the time before the simulation window counts as closed and empty, so lazy cycle closing never creates plans or orders before `start`.
2. **Retail customers.**
   - Create `retailCustomers` customers (index `i` from 0) with a deterministic PRNG: mulberry32 with seed `randomSeed`, used in this fixed order everywhere.
   - Gender alternates by `i % 2`. First names come from the gendered list, surnames from the pair, both picked by PRNG.
   - Phone `+420731` + `String(100000 + i).padStart(6, '0')`.
   - With probability `onlineAccountShare` the customer gets the e-mail `<ascii first>.<ascii last>.<i>@posta.example` and a CUSTOMER user (password `Kosile2026!`, hashed once and reused).
   - Customers created by phone have `created_by_user_id` = the STAFF user.
3. **Events.** Generate all events, sort by instant (within the same instant, the order of the list below), then execute every event with `instant ≤ now`.
   - **Day events for every day `e` in `[start − 1, today]`:**
     - **00:05** `materializeStandingOrders`.
     - **03:30** (`e ≥ start`) receive the SENT order with `delivery_date = e` (baker user, received = ordered). Skip if none.
     - **15:00** (open `e ≥ start`, and `e < today` or `now ≥` 15:00 today), in this order:
       1. For each non-cancelled reservation of `e`, ascending by `number`, compute `h = mulberry32(randomSeed ^ number)()`.
          - A retail reservation (ONLINE or PHONE) with `h < noShowShare` stays unpicked.
          - Every other one is picked up: set the clock to `slot.start + 5 + floor(h × (slotLength − 10))` minutes and call `changeStatus(PICKED_UP)` as the STAFF user.
       2. Reset the clock to 15:00 and call `markNoShows`.
       3. **Walk-in sales** per product produced on `e`:
          - `demand` is pre-generated when the event list is built: `round(Σ defaults(p, weekday, *) × walkinDemandFactor × clip(1 + N(0, walkinNoise), walkinNoiseClip))`, with N from a Box–Muller transform of the PRNG;
          - `counter = Σ planned − pickedUp`;
          - `sold = min(demand, counter)`, `leftover = counter − sold`;
          - `soldOut = demand > counter ? (counter = 0 ? 420 : 420 + floor(480 × counter / demand)) : null`, capped at 899.
       4. Save the closure through `ClosuresService`.
       5. `postConsumption(e)`.
     - **16:00** `ensureDueCyclesClosed` (closes cycle `e+1` and creates its order).
     - **17:30** the owner sends the DRAFT order for `e+1`.
   - **Retail reservation requests for every open target date `d` in `[start, today + futureDays]`:**
     - Count: `retailReservationsPerDay[weekday]`, plus `extraReservations` of a matching special day for its product.
     - Lead time: sampled from `leadDays`, or `seasonalLeadDays` when the first line is SEASONAL.
     - Creation instant: `(d − lead)` at a minute uniform in `[420, 1200)`. Same-day requests use `[420, slotStart − 60]`. Instants before `instant(start − 7, 0)` are dropped.
     - Channel: ONLINE if the customer has an account and PRNG < the online share (linear from `onlineShareStart` at `start` to `onlineShareEnd` at `today`). Otherwise PHONE, created by the STAFF user, with the minute clamped into `[420, 899]`.
     - Customer: uniform over retail customers. The two demo customers (`zakaznik@`, `zakaznik2@`) have weight 5.
     - Slot by `slotWeights`.
     - Lines: count by `linesPerReservation`. Distinct products by `productWeights`, restricted to products produced on `d` (B4.5) that have a wave serving the slot. Seasonal products are only in season.
     - Quantity uniform in `quantityRanges[category]`. For BREAD: 2 with probability `breadTwoPiecesShare`, else 1.
     - **On NOT_AVAILABLE or RULE_VIOLATION:** retry once without the failed lines. If nothing remains, skip.
     - **Cancellation:** with probability `cancelShare`, generate a cancel event for the request at a uniform instant between creation and slot start. When executed, it is a customer cancel if allowed, else a staff cancel. It is skipped if the request did not create a reservation.
   - All PRNG numbers are drawn while the event list is built; execution consumes none.
4. Stop the clock override after the last event (`setOverride(null)`).
5. Mail suppression ends.
6. **Story adjustments** (at `now`):
   - (a) **Morning bread.** If tomorrow is open, create PHONE reservations for random retail customers for `stories.tomorrowMorningBreadProduct` in slot 7:00 (2 pieces each, or less) until its available quantity in that slot is ≤ `tomorrowMorningBreadLeft`.
   - (b) **Low stock.** One WRITE_OFF of `stories.lowStockIngredient` so that its stock = `safety − lowStockBelowSafety`, note "Poškozené balení". Skip if the stock is already lower.
   - (c) **No-shows.** The customer of `noShowCustomerEmail` has exactly `noShowCount` NO_SHOW reservations within the last 90 days. Convert their latest PICKED_UP reservations to NO_SHOW (or the reverse) with events.
   - (d) **Pending link request.** Register the user from `pendingLinkRequest` with the phone of retail customer index `phoneOfExistingCustomerIndex`. This creates a PENDING link request; if that customer has an account, pick the next index without one.
7. Run the plausibility checks (B17.4). Print a table and throw if any check fails.

**B17.4 Plausibility checks** (`runPlausibilityChecks(db, tenantId, today)`):

| # | Check | Range |
|---|---|---|
| P1 | Running stock balance per purchased ingredient, ordered by `at`, never < 0 | min ≥ 0 |
| P2 | Every date with plan items fits B4.2 and B4.3 (recomputed from plan items) | all fit |
| P3 | Reserved pieces (non-cancelled lines) / planned pieces, open dates of the last 60 days | 0.35 – 0.60 |
| P4 | Σ leftover / Σ planned, last 60 days | 0.02 – 0.12 |
| P5a | Last full month: material cost (Σ CONSUMPTION × current unit price) / revenue without VAT (picked-up reservations + walk-in sold, at product prices) | 0.10 – 0.30 |
| P5b | Same month: (revenue − material − overheads) / revenue | 0.00 – 0.30 |
| P6 | Pricing: products with `belowTarget` | ≥ 2 |
| P7 | Non-cancelled reservations: today (if open) ≥ 10, next open day ≥ 10 (a Saturday has no standing orders, so ≥ 20 failed at random on Fridays); unresolved standing order conflicts ≥ 1 | true |

If a check fails, change only the `tunable` keys of `simulation.json` (for example `walkinDemandFactor` 1.0 → 1.1). Never change the rules or the checks.

**Modes** (`evaluateChecks`):
- **strict:** every failed check is fatal. Used by the CLI commands `demo` and `demo-e2e`.
- **lenient:** only the correctness checks P1 and P2 are fatal. Failed statistical checks P3–P7 are logged as `WARN` and the reset counts as successful. Used by the demo reset in a running stack (`DemoService`: manual reset and the nightly job) and by `demo-if-empty` at the first container start, which must not crash-loop.

**B17.5 Determinism.** Two runs with the same `now` and the same parameters produce identical fingerprints. The fingerprint is a JSON object with:
- row counts of `reservations`, `reservation_lines`, `stock_movements` and `plan_items`;
- `Σ reservations.total_halers`;
- `Σ stock_movements.quantity`;
- `Σ plan_items.planned_qty`.

---
## Part C – Stages

Every stage starts from the environment in 0.2. Paths are relative to the repository root.

### E01 – Workspace and shared package skeletons

**Goal:** a pnpm workspace with the shared TypeScript configuration, dev Postgres and two buildable, testable packages (`domain`, `contracts`).

**Depends on:** nothing. `.gitignore` and `apps/api/seed-data/` already exist; keep them.

**Files:**
- `.nvmrc`: `24`
- `package.json`:
  - `name: "pekarna-kosile"`, `private: true`, `packageManager: "pnpm@10.33.0"`, `engines: { node: ">=24 <25" }`;
  - the scripts from A5;
  - devDependencies `typescript`, `prettier`, `@types/node` (A1).
- `pnpm-workspace.yaml`: `packages: ["apps/*", "packages/*"]` and `onlyBuiltDependencies: ["esbuild"]`.
- `tsconfig.base.json`: exactly as in A3.
- `.prettierrc.json`: `{ "singleQuote": true, "printWidth": 120, "trailingComma": "all" }`.
- `.prettierignore`: `dist`, `.next`, `node_modules`, `packages/db/drizzle`, `apps/api/seed-data`, `projekt`, `pnpm-lock.yaml`, `*.md`.
- `.env.example`: every variable of A4 with its default value.
- `docker-compose.yml`:
  - top-level `name: pekarna-kosile`;
  - service `postgres` with image `postgres:17-alpine`;
  - env `POSTGRES_USER=bakery`, `POSTGRES_PASSWORD=bakery`, `POSTGRES_DB=bakery_dev`;
  - ports `"127.0.0.1:54329:5432"`;
  - volumes `pgdata:/var/lib/postgresql/data` and `./infra/postgres/init.sql:/docker-entrypoint-initdb.d/init.sql:ro`;
  - healthcheck `pg_isready -U bakery`;
  - top-level volume `pgdata`.
- `infra/postgres/init.sql`: `CREATE DATABASE bakery_test;` and `CREATE DATABASE bakery_e2e;`.
- `packages/domain/`:
  - `package.json`: name `@bakery/domain`, version `0.1.0`, private, fields as in A3, dependency `luxon`, devDependencies `typescript`, `@types/node`, `@types/luxon`, `vitest`;
  - `tsconfig.json`, `tsconfig.build.json`, `vitest.config.mts` (A3);
  - `src/index.ts`: `export * from './version';`;
  - `src/version.ts`: `export const DOMAIN_PACKAGE_VERSION = '0.1.0';`;
  - `src/version.test.ts`: asserts the constant.
- `packages/contracts/`:
  - `package.json`: name `@bakery/contracts`, dependency `zod`, dev as for domain without luxon;
  - tsconfigs and `vitest.config.mts`;
  - `src/common.ts`: the primitives of A7.9. The `LocalDateSchema` refinement: `const d = new Date(s + 'T00:00:00Z'); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;`;
  - `src/common.test.ts`;
  - `src/index.ts`: `export * from './common';`.

**Instructions:**
1. In `tsconfig.build.json` of both packages, set `"exclude": ["src/**/*.test.ts", "src/**/*.fixture.ts"]`.
2. `common.test.ts` covers:
   - `LocalDateSchema` accepts `2026-12-01` and `2028-02-29`;
   - it rejects `2026-02-30`, `2026-1-1` and `""`;
   - `MinuteSchema` rejects `1440` and `-1`;
   - `CodeSchema` accepts `ROHLIK_SEZAM` and rejects `rohlik`.
3. Run `pnpm install`, which creates `pnpm-lock.yaml`.

**Acceptance:**
- `pnpm install` → exit 0.
- `pnpm typecheck` → exit 0.
- `pnpm test:unit` → 2 test files, all tests pass.
- `docker compose up -d postgres`, then `docker compose exec -T postgres psql -U bakery -d bakery_dev -tAc "select datname from pg_database where datname like 'bakery_%' order by 1"` → prints `bakery_dev`, `bakery_e2e` and `bakery_test`.
- `ls packages/domain/dist/index.js packages/contracts/dist/index.d.ts` → both exist.

**Out of scope:** apps, db package, any domain logic.

---

### E02 – API skeleton

**Goal:** a NestJS 12 API with configuration, error format, validation pipe, JSON-only middleware, clock, health endpoint and a working Jest setup.

**Depends on:** E01.

**Files** (all under `apps/api/`):
- `package.json`:
  - name `@bakery/api`, `"type": "commonjs"`, private;
  - dependencies: `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`, `@nestjs/schedule`, `reflect-metadata`, `rxjs`, `cookie-parser`, `nodemailer`, `zod`, `source-map-support`, `@bakery/domain: "workspace:*"`, `@bakery/contracts: "workspace:*"`;
  - devDependencies: `typescript`, `@types/node`, `@types/express`, `@types/cookie-parser`, `@types/nodemailer`, `jest`, `ts-jest`, `@types/jest`, `supertest`, `@types/supertest`, `@nestjs/testing`.
  - Scripts:
    - `"build": "tsc -p tsconfig.build.json"`
    - `"typecheck": "tsc -p tsconfig.json --noEmit"`
    - `"start": "node --env-file-if-exists=../../.env --enable-source-maps dist/main.js"`
    - `"dev": "pnpm build && pnpm start"`
    - `"test": "node --experimental-vm-modules ./node_modules/jest/bin/jest.js --runInBand"`
- `tsconfig.json`: extends `../../tsconfig.base.json`, plus:

```json
{
  "compilerOptions": {
    "rootDir": ".",
    "outDir": "dist",
    "declaration": false,
    "emitDecoratorMetadata": true,
    "experimentalDecorators": true,
    "strictPropertyInitialization": false,
    "types": ["node", "jest"],
    "noEmit": true
  },
  "include": ["src", "test"]
}
```

- `tsconfig.build.json`: extends `./tsconfig.json`, `"compilerOptions": { "noEmit": false, "rootDir": "src", "outDir": "dist", "types": ["node"] }`, `"include": ["src"]`.
- `jest.config.js`: as in A9.
- `src/main.ts`, `src/app.module.ts`, `src/app.setup.ts` (A7.1).
- `src/config.ts` (A4): `loadConfig()` and `export const APP_CONFIG = Symbol('APP_CONFIG')`.
- `src/common/`:
  - `common.module.ts`: `@Global()`; provides `APP_CONFIG` (factory `loadConfig()`) and `ClockService`; exports both.
  - `errors.ts`: `AppError` with the constructors from A7.5.
  - `http-exception.filter.ts`: A7.5. A Nest 404 maps to `NOT_FOUND` "Požadovaný zdroj nebyl nalezen."
  - `zod-validation.pipe.ts`: A7.3.
  - `json-only.middleware.ts`: an Express function middleware. It writes the 415 JSON error body itself with `res.status(415).json(...)`, because Nest filters do not see Express-level middleware.
  - `clock.service.ts`: `now()` and `setOverride()` (A7.8). `business()` and `today()` are added in E11.
- `src/health/health.module.ts`, `src/health/health.controller.ts`: `GET /api/health` → `{ status: 'ok' }`.
- `test/global-setup.cjs`: loads `.env` only. The DB reset is added in E04.
- `test/setup-env.cjs`: A9.
- `test/helpers/app.ts`: `createTestApp(extra?: { controllers?: Type[] })`. It builds `Test.createTestingModule({ imports: [AppModule], controllers: extra?.controllers ?? [] })`, compiles it, creates the app, calls `configureApp(app, app.get(APP_CONFIG))` and `await app.init()`, and returns the app.
- `test/health.spec.ts`, `test/errors.spec.ts`.

**Instructions:**
1. `main.ts` starts with `import 'reflect-metadata';` and `import 'source-map-support/register';`.
2. `errors.spec.ts` declares a test-only controller **inside the test file** (`@Controller('t/:slug/test-errors')`) and passes it to `createTestApp`. Never add test controllers to `src`. Assertions:
   - POST with an invalid body through `ZodValidationPipe(z.object({ n: z.number() }))` → 400 with the body `{ error: { code: 'VALIDATION_ERROR', message, details: [{ path: 'n', message }] } }`;
   - a handler throwing `AppError.notFound('Výrobek')` → 404 `NOT_FOUND` "Výrobek nebyl nalezen.";
   - a handler throwing `new Error('x')` → 500 `INTERNAL`;
   - POST with `content-type: text/plain` → 415 `UNSUPPORTED_MEDIA_TYPE`;
   - GET `/api/does-not-exist` → 404 `NOT_FOUND`.
3. `health.spec.ts`: GET `/api/health` → 200 `{ status: 'ok' }`.
4. A clock unit test inside `health.spec.ts`: after `setOverride(new Date('2026-12-01T08:30:00Z'))`, `now().toISOString()` is that value; after `setOverride(null)`, `now()` is within 5 s of the real time.

**Acceptance:**
- `pnpm typecheck` → exit 0.
- `pnpm test:api` → `health.spec.ts` and `errors.spec.ts` pass.
- `pnpm --filter @bakery/api build && (cd apps/api && timeout 15 node --env-file-if-exists=../../.env dist/main.js &) && sleep 5 && curl -s localhost:4000/api/health` → `{"status":"ok"}`.

**Out of scope:** database, authentication, any business endpoint.

---

### E03 – Web skeleton

**Goal:** a Next.js 16 app with Tailwind 4 tokens, standalone output and the `/api` rewrite.

**Depends on:** E01. E02 is needed for the rewrite check.

**Files** (under `apps/web/`):
- `package.json`:
  - name `@bakery/web`, private;
  - dependencies `next`, `react`, `react-dom`, `@tanstack/react-query`, `zod`, `luxon`, `@bakery/domain: "workspace:*"`, `@bakery/contracts: "workspace:*"`;
  - devDependencies `typescript`, `@types/node`, `@types/react`, `@types/react-dom`, `@types/luxon`, `tailwindcss`, `@tailwindcss/postcss`;
  - scripts `"dev": "next dev --port 3000"`, `"build": "next build"`, `"start": "next start --port 3000"`, `"typecheck": "tsc --noEmit"`.
- `next.config.ts`:

```ts
import path from 'node:path';
import type { NextConfig } from 'next';
const target = process.env.API_PROXY_TARGET ?? 'http://localhost:4000';
const root = path.resolve(process.cwd(), '../..');
const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: root,
  turbopack: { root },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${target}/api/:path*` }];
  },
};
export default nextConfig;
```

- `tsconfig.json`:
  - `target ES2023`, `lib ["dom","dom.iterable","esnext"]`, `module esnext`, `moduleResolution bundler`, `jsx react-jsx`;
  - `strict`, `noEmit`, `skipLibCheck`, `esModuleInterop`, `resolveJsonModule`, `isolatedModules`, `incremental`;
  - `plugins [{ "name": "next" }]`, `paths { "@/*": ["./src/*"] }`;
  - include `["next-env.d.ts", "src/**/*.ts", "src/**/*.tsx", ".next/types/**/*.ts", "e2e/**/*.ts", "playwright.config.ts"]`.

  Do not extend `tsconfig.base.json`.
- `postcss.config.mjs`: A8.
- `src/app/globals.css`: `@import "tailwindcss";` plus the `@theme` tokens of A8, and `body { @apply bg-brand-50 text-neutral-900 antialiased; }`.
- `src/app/layout.tsx`: root layout with `<html lang="cs">`, `metadata` title "Pekárna Košile", importing `globals.css`.
- `src/app/page.tsx`: a server component rendering `<main className="p-8"><h1 className="text-2xl font-semibold text-brand-700">Pekárna Košile</h1></main>`. E25 replaces it with a redirect.
- `public/robots.txt`: `User-agent: *` and `Disallow: /`.

**Instructions:**
1. `next build` generates `next-env.d.ts`; keep the generated file.
2. Do not add any other page in this stage.

**Acceptance:**
- `pnpm --filter @bakery/web build` → exit 0; `apps/web/.next/standalone/apps/web/server.js` exists.
- `pnpm --filter @bakery/web typecheck` → exit 0.
- Start the API (E02) on 4000 and `cd apps/web && timeout 20 pnpm exec next start --port 3100 &`, wait 5 s:
  - `curl -s localhost:3100/` contains `Pekárna Košile`;
  - `curl -s localhost:3100/api/health` → `{"status":"ok"}` (rewrite works).
- *(visual)* the heading is brown (`brand-700`).

**Out of scope:** UI kit, data fetching, pages.

---

### E04 – Database package and schema part 1

**Goal:**
- the `@bakery/db` package with the client, migrations, reset helpers and the platform, catalog and operations tables;
- the API `DbModule`;
- test DB reset in Jest.

**Depends on:** E02.

**Files:**
- `packages/db/package.json`:
  - name `@bakery/db`, `"type": "commonjs"`, `files ["dist","drizzle"]`;
  - dependencies `drizzle-orm`, `pg`; devDependencies `drizzle-kit`, `@types/pg`, `typescript`, `@types/node`;
  - scripts `build`, `typecheck` (A3), `"generate": "drizzle-kit generate"`, `"migrate": "node --env-file-if-exists=../../.env dist/migrate.js"`.
- `packages/db/tsconfig.json`, `packages/db/tsconfig.build.json` (A3, no vitest).
- `packages/db/drizzle.config.ts`: `import { defineConfig } from 'drizzle-kit'; export default defineConfig({ dialect: 'postgresql', schema: './src/schema/index.ts', out: './drizzle' });`
- `packages/db/src/schema/platform.ts`: `tenants`, `tenant_settings`, `users`, `sessions`, `customers`, `customer_link_requests`.
- `packages/db/src/schema/catalog.ts`: `ingredients`, `ingredient_price_history`, `intermediates`, `products`, `recipe_lines`, `product_waves`, `product_defaults`, `product_price_history`.
- `packages/db/src/schema/operations.ts`: `resources`, `bake_programs`, `waves`, `pickup_slots`, `shifts`, `calendar_exceptions`.
- `packages/db/src/schema/index.ts`: re-exports all schema files.
- `packages/db/src/client.ts`: `createDb`, `Db` and `Tx` (A6).
- `packages/db/src/migrate.ts`: `runMigrations(url)`, plus `if (require.main === module)` runs it with `process.env.DATABASE_URL` and exits.
- `packages/db/src/reset.ts`: `resetDatabase`, `truncateAll` (A6).
- `packages/db/src/index.ts`: `export * as schema from './schema'; export * from './schema'; export * from './client'; export * from './migrate'; export * from './reset';`
- `packages/db/drizzle/*`: generated.
- `apps/api/package.json`: add dependencies `@bakery/db: "workspace:*"`, `drizzle-orm`, `pg`; devDependency `@types/pg`.
- `apps/api/src/db/db.module.ts`: `@Global()`.
  - Provides `DB_HANDLE` (factory: `createDb(config.DATABASE_URL)`), `DB` (factory: `handle.db`) and `DbShutdown` (calls `handle.pool.end()` in `onApplicationShutdown`).
  - Exports `DB`.
  - Tokens live in `src/db/db.tokens.ts` (`export const DB = Symbol('DB'); export const DB_HANDLE = Symbol('DB_HANDLE');`).
- `apps/api/src/db/locks.ts`: `lockDays` (A6).
- `apps/api/src/app.module.ts`: import `DbModule`.
- `apps/api/src/health/health.controller.ts`: also runs ``db.execute(sql`select 1`)`` and returns `{ status: 'ok', db: 'ok' }`.
- `apps/api/test/global-setup.cjs`: add `await require('@bakery/db').resetDatabase(process.env.DATABASE_URL_TEST)`.
- `apps/api/test/helpers/db.ts`: `getTestDb()` (lazy singleton `createDb(process.env.DATABASE_URL!)`) and `closeTestDb()`.
- `apps/api/test/db.spec.ts`.

**Instructions:**
1. Implement exactly the E04 tables of B14 (columns, defaults, checks, uniques, indexes and foreign keys).
   - `users.customer_id` references `customers.id`. Define both tables in `platform.ts` and reference lazily (`() => customers.id`).
   - Inject services with `@Inject(DB) private readonly db: Db`.
2. Run `pnpm build:packages`, then `pnpm --filter @bakery/db exec drizzle-kit generate --name e04`. Review the generated SQL: it must contain every table and check constraint.
3. `db.spec.ts`:
   - (a) every E04 table exists in `information_schema.tables`;
   - (b) inserting a tenant plus `tenant_settings` with only `tenant_id` yields `open_weekdays = [1,2,3,4,5,6]` and `plan_cutoff_minute = 960`;
   - (c) `lockDays` inside a transaction resolves;
   - (d) deleting the tenant cascades to `tenant_settings`;
   - (e) a `recipe_lines` row with `component_type = 'INGREDIENT'` and a null `ingredient_id` violates the check constraint.
4. Update `health.spec.ts` to expect `db: 'ok'`.

**Acceptance:**
- `pnpm typecheck` → exit 0.
- `pnpm db:migrate` → exit 0 against `bakery_dev`. Running it a second time → exit 0 (idempotent).
- `pnpm test:api` → all pass.

**Out of scope:** E05 tables, any endpoint that uses the tables.

---

### E05 – Database schema part 2

**Goal:** the sales, production, inventory and system tables.

**Depends on:** E04.

**Files:**
- `packages/db/src/schema/sales.ts`: `reservations`, `reservation_lines`, `reservation_events`, `standing_orders`, `standing_order_lines`, `standing_order_conflicts`.
- `packages/db/src/schema/production.ts`: `order_cycles`, `plan_items`, `production_days`, `walkin_overrides`, `plan_task_checks`, `day_closure_lines`.
- `packages/db/src/schema/inventory.ts`: `stock_movements`, `consumption_postings`, `purchase_orders`, `purchase_order_lines`, `overhead_entries`.
- `packages/db/src/schema/system.ts`: `email_outbox`, `job_runs`, `demo_resets`.
- `packages/db/src/schema/index.ts`: add the re-exports.
- `packages/db/drizzle/*`: new migration `e05`.
- `apps/api/test/db-schema2.spec.ts`.

**Instructions:**
1. Implement the E05 tables of B14.
   - `reservations.number`: `bigserial('number', { mode: 'number' }).notNull().unique()`.
   - The partial unique index: ``uniqueIndex('reservations_standing_date_uq').on(t.standingOrderId, t.date).where(sql`standing_order_id is not null`)``.
2. Generate with `pnpm --filter @bakery/db exec drizzle-kit generate --name e05`.
3. `db-schema2.spec.ts`:
   - every E05 table exists;
   - two reservations inserted in sequence get increasing `number` values;
   - two reservations with the same `standing_order_id` and `date` fail with Postgres code `23505`;
   - two reservations with `standing_order_id = null` and the same date succeed;
   - `plan_items` rejects a duplicate `(tenant_id, date, product_id, wave_id)`.

**Acceptance:**
- `pnpm typecheck`, `pnpm db:migrate` and `pnpm test:api` → all exit 0.

**Out of scope:** logic using these tables.

---

### E06 – Domain: money, Czech formatting, time, holidays, calendar, allergens

**Goal:** the basic pure helpers of B2 and B3.4.

**Depends on:** E01.

**Files** (under `packages/domain/src/`, each with a `.test.ts` beside it):
- `money.ts`:
  - `roundHalfUp(v: number): number` (`Math.sign(v) * Math.floor(Math.abs(v) + 0.5)`);
  - `formatCzk(halers: number): string`;
  - `parseCzk(input: string): number`;
  - `priceExclVat(priceHalers: number, vatPermille: number): number`.
- `czech.ts`: `pluralCs`, `formatQuantity(qty: number, unit: 'g' | 'ml' | 'pcs')`, `normalizeSearch`, `normalizePhone`, `formatPhone`.
- `time.ts`:
  - `type LocalDate = string`, `interface BusinessMoment { date: LocalDate; minute: number }`, `DEFAULT_TZ = 'Europe/Prague'`;
  - `toBusinessMoment(instant: Date, tz = DEFAULT_TZ)`, `toInstant(date: LocalDate, minute: number, tz = DEFAULT_TZ): Date`;
  - `addDays(date, n)`, `diffDays(a, b)` (= b − a in days), `weekday(date)` (1–7), `compareDates(a, b)`, `isValidLocalDate(s)`;
  - `datesBetween(from, to)` (inclusive), `monthOf(date)` (`'YYYY-MM'`), `previousMonth(month)`, `monthStart(month)`, `monthEnd(month)`;
  - `formatDateCs`, `formatDateShortCs`, `formatMinute`, `parseMinute`;
  - `isoWeekStart(date)` (Monday).
- `holidays.ts`: `easterSunday(year)`, `interface Holiday { date: LocalDate; name: string }`, `czechPublicHolidays(year): Holiday[]` (sorted, 13 entries), `holidayName(date): string | null`.
- `calendar.ts`:
  - `interface CalendarConfig { openWeekdays: number[]; exceptions: { date: LocalDate; isOpen: boolean; note: string }[] }`;
  - `type ClosedReason = 'WEEKDAY' | 'HOLIDAY' | 'EXCEPTION'`;
  - `interface DayInfo { date; isOpen: boolean; reason: ClosedReason | null; note: string | null; holidayName: string | null }`;
  - `dayInfo(date, cfg)` (B2.3), `isOpenDay(date, cfg)`, `nextOpenDay(after: LocalDate, cfg, maxDays = 30): LocalDate | null`.
- `allergens.ts`: `ALLERGENS: { code: number; name: string }[]` (B3.4) and `allergenName(code)`.
- `index.ts`: export all.

**Instructions:**
1. `time.ts` uses Luxon only. Implement every date operation through `DateTime.fromISO(date, { zone: 'UTC' })` to avoid local-time drift.
2. Tests must include:
   - **money:** `roundHalfUp(2.5) = 3`, `roundHalfUp(-2.5) = -3`; `formatCzk(590)` → `5,90 Kč`; `formatCzk(123450)` → `1 234,50 Kč` (spaces normalized); `parseCzk` with `5,90`, `62`, `1 234,50`, and an error for `abc`.
   - **czech:**
     - `pluralCs(1,…)`, `pluralCs(3,…)`, `pluralCs(5,…)`, `pluralCs(0,…)`;
     - `formatQuantity` with 800 g, 1500 g, 25000 g → `25 kg`, 2000 ml → `2 l`, 12 pcs;
     - `normalizePhone`: `777 123 456` → `+420777123456`, `00420777123456`, `+420 777-123-456`, `123` → null, `+421777123456` → null;
     - `normalizeSearch('  Kučerová  Jana ')` → `kucerova jana`.
   - **time:**
     - `toBusinessMoment(new Date('2026-12-01T08:30:00Z'))` → `{ date: '2026-12-01', minute: 570 }`;
     - summer time: `toBusinessMoment(new Date('2026-07-01T08:30:00Z'))` → minute 630;
     - `toInstant('2026-12-01', 405).toISOString()` → `2026-12-01T05:45:00.000Z`;
     - DST end: `toBusinessMoment(new Date('2026-10-25T01:30:00Z'))` → `{ date: '2026-10-25', minute: 150 }`;
     - DST start: `toBusinessMoment(toInstant('2026-03-29', 150))` has minute 210;
     - `weekday('2026-12-01') = 2`; `addDays('2026-12-31', 1) = '2027-01-01'`; `diffDays('2026-12-01', '2026-12-08') = 7`;
     - `formatDateCs('2026-12-01')` → `út 1. 12. 2026`; `formatMinute(405)` → `6:45`; `parseMinute('12:30')` → 750;
     - `isoWeekStart('2026-12-03') = '2026-11-30'`.
   - **holidays:** Easter 2024 → `2024-03-31`, 2026 → `2026-04-05`, 2027 → `2027-03-28`; `czechPublicHolidays(2026)` has 13 dates including `2026-04-03`, `2026-04-06` and `2026-12-24`; `holidayName('2026-11-17')` is the full Czech name.
   - **calendar:**
     - `dayInfo('2026-12-24')` → closed `HOLIDAY`; `2026-12-06` (Sunday) → closed `WEEKDAY`; `2026-12-02` → open;
     - an exception `{ 2026-12-24, isOpen: true }` → open;
     - an exception `{ 2026-12-09, isOpen: false, note: 'Sanitární den' }` → closed `EXCEPTION` with the note;
     - `nextOpenDay('2026-12-23')` → `2026-12-28`.

**Acceptance:**
- `pnpm --filter @bakery/domain test` → all pass.
- `pnpm typecheck` → exit 0.

**Out of scope:** recipes, capacity, planning.

---

### E07 – Domain: recipes, capacity and packing

**Goal:** recipe explosion and validation (B3.2, B3.5), capacity functions (B4) and load packing (B4.2).

**Depends on:** E06.

**Files** (under `packages/domain/src/`):
- `types.ts`:

```ts
export type ResourceKind = 'MIXER' | 'OVEN' | 'FRYER' | 'LABOR' | 'OTHER';
export interface ResourceDef { id: string; code: string; name: string; kind: ResourceKind; capacityUnits: number; cycleMinutes: number; efficiencyPermille: number; sortOrder: number }
export interface BakeProgramDef { id: string; code: string; name: string; resourceId: string; cycleMinutes: number; sortOrder: number }
export interface WaveDef { id: string; code: string; name: string; startMinute: number; ovenStartMinute: number; readyMinute: number; sortOrder: number }
export interface SlotDef { id: string; startMinute: number; endMinute: number; sortOrder: number }
export interface ShiftDef { weekday: number; startMinute: number; endMinute: number; bakers: number }
export interface ProductPlanDef { id: string; code: string; name: string; category: 'BREAD' | 'ROLLS' | 'SWEET' | 'SEASONAL'; programId: string; piecesPerUnit: number; laborSeconds: number; prepLaborSeconds: number; prepDayBefore: boolean; isBasic: boolean; fillUpAllowed: boolean; onlineReservable: boolean; isActive: boolean; seasonFrom: string | null; seasonTo: string | null; sortOrder: number; waveIds: string[] }
export interface OperationsSettings { openingMinute: number; closingMinute: number; planCutoffMinute: number; orderReminderMinute: number; orderDeadlineMinute: number; prepWindowStartMinute: number; prepWindowEndMinute: number; sameDayLeadMinutes: number; noShowGraceMinutes: number; noShowBlockThreshold: number; noShowWindowDays: number; horizonDays: number; seasonalHorizonDays: number; onlineMaxLineQty: number; onlineMaxTotalQty: number; walkinSafetyPermille: number; laborEfficiencyPermille: number; targetMarginPermille: number }
export interface PlanContext { products: ProductPlanDef[]; programs: BakeProgramDef[]; resources: ResourceDef[]; waves: WaveDef[]; shifts: ShiftDef[]; settings: OperationsSettings; calendar: import('./calendar').CalendarConfig }
```

- `recipes.ts`:
  - `RecipeComponent { type: 'INGREDIENT' | 'INTERMEDIATE'; id: string; quantity: number }`;
  - `IntermediateDef { id; code; name; kind: 'DOUGH' | 'FILLING' | 'TOPPING' | 'STARTER'; yieldG; mixerResourceId: string | null; lines: RecipeComponent[] }`;
  - `IngredientDef { id; code; name; unit: 'g' | 'ml' | 'pcs'; packSize; packPriceHalers; allergens: number[]; isPurchased: boolean }`;
  - `RecipeBook { ingredients: Record<string, IngredientDef>; intermediates: Record<string, IntermediateDef>; products: Record<string, { id: string; lines: RecipeComponent[] }> }`;
  - `validateRecipeBook(book): string[]` (error strings in Czech, e.g. `Polotovar T_X obsahuje cyklus.`);
  - `explodeProduct(book, productId, pieces): Record<string, number>` and `explodeIntermediate(book, intermediateId, grams)`;
  - `addQuantities(a, b)`;
  - `productAllergens(book, productId): number[]`;
  - `materialCostHalers(book, productId): number` (B3.5);
  - `doughGramsPerPiece(book, productId): { intermediateId: string; mixerResourceId: string; grams: number }[]`: the product's direct INTERMEDIATE lines whose intermediate has a mixer.
- `capacity.ts`:
  - `isInSeason(date, seasonFrom, seasonTo): boolean` (B3.3);
  - `ovenMinutesAvailable(wave, resource): number`;
  - `laborMinutesAvailable(date, ctx): number` (0 on closed days);
  - `prepFeasible(date, ctx): boolean` (B4.4);
  - `isProducedOn(product, date, ctx): { produced: boolean; reason: 'DAY_CLOSED' | 'OUT_OF_SEASON' | 'PREP_NOT_POSSIBLE' | 'INACTIVE' | null }` (B4.5; reasons are checked in the order INACTIVE, DAY_CLOSED, OUT_OF_SEASON, PREP_NOT_POSSIBLE).
- `packing.ts`:
  - `interface LoadEntry { productId: string; units: number; pieces: number }`;
  - `interface Load { programId: string; resourceId: string; index: number; entries: LoadEntry[]; usedUnits: number; capacityUnits: number }`;
  - `packWave(ctx, quantities: Record<string, number>): Load[]` (B4.2; only the products of the given map);
  - `ovenUsage(ctx, wave, loads): { resourceId: string; usedMinutes: number; availableMinutes: number }[]` (all OVEN and FRYER resources, including those with 0 use);
  - `waveFits(ctx, wave, loads): boolean`.
- `kosile.fixture.ts`: a test fixture with the exact seed values for:
  - waves, programs, resources (MIX_SPIRAL, MIX_PLANET, OVEN_DECK, OVEN_ROT, FRYER, LABOR), shifts, settings;
  - products ROHLIK, HOUSKA, CHLEB_KONZUMNI, CHLEB_KOSILE, CROISSANT, KOLAC_TVAROHOVY, BAGETA_SVETLA, KOBLIHA;
  - the recipe book subset for them (intermediates T_BILE, T_KONZUMNI, K_ZITNY_KVAS, T_KOSILE, T_CROISSANT, T_JEMNE, N_TVAROHOVA, N_DROBENKA, T_BAGETOVE, T_KOBLIHOVE and the needed ingredients).

  Copy the numbers from `apps/api/seed-data/*.csv`. Ids equal the codes.
- `recipes.test.ts`, `capacity.test.ts`, `packing.test.ts`; `index.ts` exports.

**Instructions and required tests:**
- **Explosion:**
  - `explodeProduct(book, 'ROHLIK', 350)['MOUKA_T530']` ≈ 10011.92 (± 0.01);
  - `explodeProduct(book, 'CHLEB_KONZUMNI', 1)['MOUKA_ZIT_T960']` ≈ 480.597 (± 0.001), because the rye starter contributes;
  - `SACEK` = 1.
- **Allergens:** `productAllergens('ROHLIK')` = `[1, 6]`; `CROISSANT` = `[1, 7]`; `KOBLIHA` = `[1, 3, 7]`.
- **Validation:** an intermediate containing itself through another intermediate → one error; an unknown component → one error; the fixture → `[]`.
- **Material cost:** `materialCostHalers('ROHLIK')` is between 40 and 55.
- **Capacity:**
  - `ovenMinutesAvailable(RANNI, OVEN_ROT) = 105`, `DOPOLEDNI = 84`, `POLEDNI = 136`;
  - `laborMinutesAvailable('2026-12-01') = 969`, `('2026-12-05') = 765`, `('2026-12-06') = 0`;
  - `prepFeasible('2026-12-07')` (Monday) false, `('2026-12-01')` true, `('2026-10-29')` false (28.10 holiday), `('2026-12-05')` (Saturday; Friday prep) true;
  - `isInSeason('2026-12-20','11-15','12-23')` true, `('2026-12-24', …)` false, `('2027-01-05','12-20','01-10')` true.
- **Packing:**
  - ROHLIK 350 + HOUSKA 120 in RANNI → 2 loads of P_ROT_BILE with used units 16 and 5; ROHLIK spans one load, HOUSKA 5 units;
  - CHLEB_KONZUMNI 70 + BAGETA_SVETLA 20 → one P_DECK_CHLEB load (70 units) and one P_DECK_BAGETA load (10 units); deck usage 80 min;
  - `waveFits` false when rotary usage exceeds 105.

**Acceptance:**
- `pnpm --filter @bakery/domain test` → all pass.
- `pnpm typecheck` → exit 0.

**Out of scope:** demand, plans, availability.

---

### E08 – Domain: forecast, plan building and timeline

**Goal:** B5 and B6.1–B6.2 and B6.7 as pure functions.

**Depends on:** E07.

**Files** (under `packages/domain/src/`):
- `demand.ts`:
  - `interface Observation { date: LocalDate; productId: string; planned: number; pickedUp: number; leftover: number; soldOutMinute: number | null }`;
  - `walkinSold(o)`, `adjustedWalkin(o, openingMinute, closingMinute)`;
  - `forecastWalkin(input: { date: LocalDate; product: ProductPlanDef; waves: WaveDef[]; observations: Observation[]; defaults: { weekday: number; waveId: string; quantity: number }[]; openingMinute: number; closingMinute: number }): Record<string, number>` (per wave id, B5.2 without overrides);
  - `splitLargestRemainder(total: number, weights: { key: string; weight: number; order: number }[]): Record<string, number>`.
- `planning.ts`:
  - `interface DemandLine { productId: string; waveId: string; reserved: number; walkin: number; frozen: boolean; frozenPlanned?: number }`;
  - `interface PlanItem { productId: string; waveId: string; reserved: number; walkin: number; safety: number; fillup: number; planned: number; frozen: boolean }`;
  - `interface PlanWarning { code: 'WALKIN_CAPPED' | 'OVER_CAPACITY' | 'OVEN_LATE'; message: string; productId?: string; waveId?: string }`;
  - `interface DayPlan { date: LocalDate; items: PlanItem[]; loadsByWave: Record<string, Load[]>; ovenUsage: { waveId: string; resourceId: string; usedMinutes: number; availableMinutes: number }[]; labor: { usedMinutes: number; availableMinutes: number }; warnings: PlanWarning[] }`;
  - `buildDayPlan(ctx: PlanContext, date: LocalDate, demand: DemandLine[], opts: { capWalkin: boolean; applyFillUp: boolean; extraLaborMinutes: number }): DayPlan` (B6.2);
  - `planFits(ctx, date, items: PlanItem[], extraLaborMinutes): boolean`;
  - `laborUsedMinutes(ctx, items, extraLaborMinutes): number` (B4.3, float).
- `timeline.ts`:
  - `interface TimelineTask { key: string; kind: 'MIX' | 'BAKE' | 'SHAPE' | 'PREP'; resourceId: string | null; waveId: string | null; startMinute: number; endMinute: number; title: string; detail: string }`;
  - `buildTimeline(ctx: PlanContext, book: RecipeBook, intermediateNames: Record<string, string>, plan: DayPlan, nextDayPrepItems: PlanItem[]): { tasks: TimelineTask[]; warnings: PlanWarning[] }` (B6.7). Tasks are sorted by `startMinute`, then key.
- Tests: `demand.test.ts`, `planning.test.ts`, `timeline.test.ts`.

**Required tests:**
- **Forecast:**
  - cold start: ROHLIK on a Tuesday with defaults RANNI 175, DOPOLEDNI 75, POLEDNI 100 and 3 observations → total 350 split exactly to the defaults;
  - largest remainder: total 10 with weights 1, 1, 1 → `{4, 3, 3}`, the extra going to the lowest `order`;
  - 4 observations with `walkinSold` 300, 320, 340, 360 and no sold-out → total 330;
  - sold-out adjustment: planned 400, pickedUp 100, leftover 0, soldOut 780 (13:00), opening 420, closing 900 → `walkinSold` 300 → `adjusted = 300 × min(1.3, 480/360) = 390`.
- **Plan building:**
  - fits: 3 products within capacity → planned = reserved + walkin + safety; safety only for `isBasic` (ROHLIK walkin 100 → safety 5);
  - capping: a demand exceeding rotary RANNI capacity → safety is removed first, then non-basic walk-in (higher sortOrder first); one `WALKIN_CAPPED` warning per reduced product; reserved untouched;
  - over capacity: reserved alone exceeds capacity → `OVER_CAPACITY`, nothing reduced below reserved;
  - fill-up: ROHLIK (fill-up allowed) RANNI planned 300 (14 units) → fill-up adds 2 units (44 pieces) to fill the 16-unit load;
  - frozen lines are kept exactly.
- **Timeline:**
  - with ROHLIK 350 and HOUSKA 120 in RANNI: 2 BAKE tasks starting at 255 and 280 (cycle 25);
  - MIX tasks for T_BILE: `ceil((350×48 + 120×61) / 45000) = 1` batch starting at 210;
  - keys `BAKE:RANNI:OVEN_ROT:1` and `MIX:RANNI:T_BILE:1`;
  - prep task for CROISSANT 60 pieces starting at 750 with duration 52.

**Acceptance:**
- `pnpm --filter @bakery/domain test` → all pass.
- `pnpm typecheck` → exit 0.

**Out of scope:** availability, rules, purchasing.

---

### E09 – Domain: availability and reservation rules

**Goal:** B7.1–B7.5 and the cycle helpers.

**Depends on:** E08.

**Files** (under `packages/domain/src/`):
- `cycles.ts`:
  - `cycleDeliveryDateFor(productionDate: LocalDate, prepDayBefore: boolean): LocalDate`;
  - `cycleCloseMoment(deliveryDate, settings): BusinessMoment` (`{ date: deliveryDate − 1, minute: planCutoffMinute }`);
  - `isMomentReached(now: BusinessMoment, target: BusinessMoment): boolean`;
  - `orderDeadlineMoment(deliveryDate, settings)`, `orderReminderMoment(deliveryDate, settings)`.
- `availability.ts`:
  - `interface DayDemand { date: LocalDate; lines: DemandLine[] }` (all products produced on that date);
  - `interface AvailabilityInput { ctx: PlanContext; date: LocalDate; prev: DayDemand; day: DayDemand; next: DayDemand; closedItems: Record<string, Record<string, { planned: number; walkin: number }>>; closedCycles: Set<string>; currentReserved: Record<string, Record<string, number>>; walkinReleased: boolean }`;
  - `availabilityForDay(input): { free: Record<string, Record<string, number>>; reasons: Record<string, string | null> }` (B7.1);
  - `assignLines(input, lines: { productId: string; quantity: number }[], slotStartMinute: number): { assigned: { productId: string; waveId: string; quantity: number }[]; failed: { productId: string; requested: number; maxAvailable: number }[] }` (B7.2);
  - `slotAvailability(input, product, slot, free, channel: 'ONLINE' | 'PHONE', now: BusinessMoment): number` (B7.4).
- `rules.ts`:
  - `type Channel = 'ONLINE' | 'PHONE' | 'STANDING'`;
  - `interface RuleViolation { code: string; message: string; productId?: string }`;
  - `checkReservationRequest(input: { ctx: PlanContext; channel: Channel; now: BusinessMoment; date: LocalDate; slot: SlotDef; lines: { productId: string; quantity: number }[]; customer: { linked: boolean; noShowCount: number } }): { violations: RuleViolation[]; warnings: string[] }` (B7.3);
  - `canCustomerCancel(input: { status: string; isOwnCustomer: boolean; lineProductDays: { closed: boolean }[] }): boolean`.
- Tests: `cycles.test.ts`, `availability.test.ts`, `rules.test.ts`.

**Instructions:**
1. Labor checks in `availabilityForDay` and `assignLines` use `laborUsedMinutes`:
   - **date `X`:** items of `day`, plus `extraLaborMinutes` from the prep products in `next`;
   - **date `X−1`** (prep products only): items of `prev`, plus prep labor of the prep products in `day`, including the candidate quantity.
2. Frozen lines in `day` carry `frozenPlanned` and use the closed formula. Open lines use `reserved + walkin + safety`.

**Required tests:**
- **Cycles:** `cycleDeliveryDateFor('2026-12-02', true) = '2026-12-01'`; `cycleCloseMoment('2026-12-02')` = `{ '2026-12-01', 960 }`.
- **Open product:** on an empty Tuesday with only ROHLIK defaults, `free[ROHLIK][RANNI]` equals the brute-force largest quantity for which `planFits` holds (compute it in the test with a loop).
- **Closed product:** planned 100, walkin 60, currentReserved 30 → free 10; with `walkinReleased` → 70.
- **`assignLines`:**
  - a slot at 780 (13:00) for ROHLIK chooses POLEDNI;
  - when POLEDNI has no room, it falls back to DOPOLEDNI;
  - two lines competing for the same rotary capacity: the second fails when the first consumes the room, although each fits alone.
- **Prep product:** CROISSANT availability for Monday `2026-12-07` → reason `PREP_NOT_POSSIBLE`, free 0.
- **Rules:** one test per violation code in B7.3, including:
  - `SLOT_TOO_SOON` at 10:01 for the 11:00 slot online;
  - PHONE allowed at 10:30 for the 11:00 slot;
  - `BEYOND_HORIZON` at today + 15 (non-seasonal) but not for VANOCKA at today + 25;
  - `CUSTOMER_BLOCKED` at 3 no-shows;
  - the warning `CUSTOMER_HAS_NO_SHOWS` for PHONE at 1 no-show.
- **`canCustomerCancel`:** true for CONFIRMED with all open; false with one closed; false for READY.

**Acceptance:**
- `pnpm --filter @bakery/domain test` → all pass.
- `pnpm typecheck` → exit 0.

**Out of scope:** DB access, purchasing, costing.

---

### E10 – Domain: purchasing and costing

**Goal:** B9.2 and B11 as pure functions.

**Depends on:** E09.

**Files** (under `packages/domain/src/`):
- `purchasing.ts`:
  - `interface OrderIngredient { id: string; code: string; name: string; unit: 'g' | 'ml' | 'pcs'; packSize: number; packPriceHalers: number; minOrderPacks: number; safetyStock: number; isPurchased: boolean }`;
  - `interface OrderLineProposal { ingredientId: string; needQty: number; projectedStock: number; safetyStock: number; requiredQty: number; packs: number; packSize: number; quantity: number; packPriceHalers: number; lineTotalHalers: number }`;
  - `proposeOrder(input: { ingredients: OrderIngredient[]; need: Record<string, number>; pending: Record<string, number>; incoming: Record<string, number>; stockNow: Record<string, number> }): OrderLineProposal[]` (sorted by ingredient code);
  - `explainOrderLine(line, unit): string`;
  - `orderCsv(lines: (OrderLineProposal & { code: string; name: string; unit: string })[]): string` (B9.3).
- `costing.ts`:
  - `ovenMinutesPerPiece(cycleMinutes, capacityUnits, piecesPerUnit)`;
  - `computeRates(input: { entries: { category: string; amountHalers: number }[]; laborMinutes: number; ovenMinutes: number }): { wagePool; operationalPool; wageRate; operationalRate } | null` (null when a denominator is 0 or the entries are empty);
  - `productCost(input: { materialHalers; laborSecondsTotal; ovenMinutesPerPiece; unsoldRate; rates }): { material; labor; operational; unsoldRate; total }`;
  - `marginPermille(priceHalers, vatPermille, costHalers)`;
  - `roundRetailPrice(v)`;
  - `recommendedPrice(costHalers, targetMarginPermille, vatPermille)`.
- Tests: `purchasing.test.ts`, `costing.test.ts`.

**Required tests:**
- **Proposal:** flour with need 62 400, pending 0, incoming 0, stock 14 100, safety 5 000, pack 25 000 → required 53 300, packs 3, quantity 75 000. The explanation equals `Potřeba 62,4 kg + pojistná zásoba 5 kg − očekávaný stav 14,1 kg = 53,3 kg → 3 × 25 kg`.
- **No line:** an ingredient with projected ≥ need + safety → no line. A non-purchased ingredient → no line.
- **`minOrderPacks` 2** with required 100 g → packs 2.
- **CSV:** starts with the BOM and the header of B9.3; the Kč values use a comma (`287,50`).
- **Rates:** pools from the seed `overheads.csv` values, with laborMinutes 20 000 and ovenMinutes 7 000 → `wageRate = 21 800 000 / 20 000 = 1090` hal/min. Empty entries → null.
- **Rounding:** `roundRetailPrice(537) = 590`, `(590) = 590`, `(1995) = 2090`, `(2000) = 2000`, `(2001) = 2100`, `(15731) = 15800`.
- **Margin:** price 590, VAT 120, cost 380 → `marginPermille = 279`. `recommendedPrice(380, 200, 120) = 590`.

**Acceptance:**
- `pnpm --filter @bakery/domain test` → all pass.
- `pnpm typecheck` → exit 0.

**Out of scope:** DB, API.

---

### E11 – API: tenancy, authentication and meta

**Goal:** tenant resolution, sessions, login, logout, me, registration with linking, roles, rate limiting, the business clock and `GET /meta`.

**Depends on:** E04, E06.

**Files:**
- `packages/contracts/src/auth.ts`:
  - `LoginInput {email: z.email(), password: z.string().min(1)}`;
  - `RegisterInput {name: 2–100 chars, email, phone: string, password: min 8, consent: z.literal(true)}`;
  - `MeDto`.
- `packages/contracts/src/meta.ts`: `MetaDto`, `DayInfoDto`.
- `apps/api/src/tenancy/`:
  - `tenancy.module.ts`;
  - `tenant.service.ts`: `findBySlug(slug)` returns the tenant and settings rows or null; `toOperationsSettings(settingsRow)` maps to the domain `OperationsSettings`;
  - `tenant.guard.ts`;
  - `meta.controller.ts`: `GET /t/:slug/meta`.
- `apps/api/src/auth/`:
  - `auth.module.ts`;
  - `password.ts`: `hashPassword(plain)` and `verifyPassword(plain, hash)` with Node `crypto.scrypt`. N = 16384, r = 8, p = 1, 16-byte random salt, 64-byte key. Format `scrypt$16384$8$1$<saltB64>$<hashB64>`. Compare with `timingSafeEqual`;
  - `session.service.ts`: `create(userId)` returns the raw token (`randomBytes(32).toString('base64url')`) and stores its sha256 hex; `resolve(rawToken)` applies sliding expiry; `revoke(rawToken)`;
  - `auth.service.ts`: `login`, `register` (B8.4), `toMeDto`;
  - `auth.controller.ts`;
  - `auth.guard.ts`, `roles.guard.ts`, `roles.decorator.ts`, `ctx.decorator.ts`, `request-context.ts`.
- `apps/api/src/common/rate-limit.guard.ts`: `RateLimitGuard` with `@RateLimit()` metadata (A7.7).
- `apps/api/src/common/clock.service.ts`: add `business(tz = 'Europe/Prague')` and `today(tz)`, using `@bakery/domain`.
- `apps/api/test/helpers/fixtures.ts`: `createBareTenant(db, { slug?, users? })`:
  - inserts the tenant, default settings, the 4 slots of `slots.csv` and the 3 waves of `waves.csv` (hard-coded values);
  - inserts the users with hashed passwords (default password `Test1234!`), optionally each with a linked PERSON customer;
  - returns ids.
- `apps/api/test/helpers/auth.ts`: `login(app, slug, email, password)` returns the cookie string.
- Tests: `test/auth.spec.ts`, `test/meta.spec.ts`, `test/rate-limit.spec.ts`.

**Instructions:**
1. **Cookie:** name `bakery_sid`, options `{ httpOnly: true, sameSite: 'lax', secure: config.SESSION_COOKIE_SECURE, path: '/', maxAge: 30 days }`. Logout clears it with the same options.
2. **Registration** implements B8.4 completely, including the PENDING link request. Phone validation uses `normalizePhone`; an invalid phone → 400 `VALIDATION_ERROR` with the message "Zadejte platné české telefonní číslo." On success it logs the user in.
3. **`GET /meta`:** `now` comes from `ClockService.business(settings.timezone)`, `demoMode` from the config, slots and waves are sorted by `sortOrder`.
4. **`auth.spec.ts`:**
   - successful login sets a cookie with `HttpOnly` and `SameSite=Lax`;
   - wrong password → 401 `INVALID_CREDENTIALS`;
   - `/auth/me` without a cookie → 401 and with a cookie → 200;
   - logout → `/auth/me` is 401 again;
   - a cookie of tenant A used on tenant B → 401;
   - an inactive user cannot log in;
   - a test-only controller (in the test file) with `@Roles('OWNER')` → 403 for STAFF, 200 for OWNER;
   - register with a new phone → `customer` is set and `pendingLink` false;
   - register with an existing customer's phone → `pendingLink` true and a PENDING row exists;
   - a duplicate e-mail → 409 `EMAIL_TAKEN`;
   - an invalid phone → 400.
5. **`meta.spec.ts`:** with `clock.setOverride(new Date('2026-12-01T08:30:00Z'))` → `now = { date: '2026-12-01', minute: 570 }`, 4 slots, 3 waves; an unknown slug → 404.
6. **`rate-limit.spec.ts`:** sets `process.env.RATE_LIMIT_ENABLED = 'true'` before `createTestApp()`. Ten failed logins → 401 each; the 11th → 429 `RATE_LIMITED`.

**Acceptance:**
- `pnpm typecheck` → exit 0.
- `pnpm test:api` → all pass.

**Out of scope:** customers endpoints (E16), link approval (E16), any web page.

---
### E12 – API: ingredients and intermediates

**Goal:** owner CRUD for ingredients (including price history) and intermediates (including recipe lines), and the recipe book loader.

**Depends on:** E07, E11.

**Files:**
- `packages/contracts/src/catalog.ts`:
  - `IngredientInput { code, name, unit, packSize: int ≥ 1, packPriceHalers: int ≥ 0, minOrderPacks: int ≥ 1, safetyStock: int ≥ 0, allergens: int 1–14[], storage, isPurchased, isActive }`;
  - `IngredientDto` = the input fields plus `id` and `unitPriceHalers` (float); `IngredientDetailDto` adds `history [{ validFrom, packPriceHalers }]`;
  - `IngredientPriceInput { packPriceHalers, validFrom: LocalDate }`;
  - `RecipeLineInput { componentType, componentId: uuid, quantity: int ≥ 1 }`;
  - `IntermediateInput { code, name, kind, yieldG: int ≥ 1, mixerResourceId: uuid | null, isActive, lines: RecipeLineInput[] (min 1) }`;
  - `IntermediateDto` = the input plus `id` and `lines[{ componentType, componentId, componentCode, componentName, unit, quantity }]`.
- `apps/api/src/catalog/`:
  - `catalog.module.ts`;
  - `recipe-book.service.ts`: `load(tenantId, tx?)` returns the domain `RecipeBook` with all ingredients, intermediates and products (lines from `recipe_lines`);
  - `ingredients.controller.ts`, `ingredients.service.ts`;
  - `intermediates.controller.ts`, `intermediates.service.ts`.
- `apps/api/test/helpers/fixtures.ts`: add `insertOperationsFixture(db, tenantId)`, which inserts the resources, bake programs and shifts of the seed CSV files as hard-coded values (waves and slots already come from `createBareTenant`). It returns a map from code to id.
- `apps/api/test/catalog-ingredients.spec.ts`.

**Instructions:**
1. Roles: OWNER only (B13).
2. Lists are sorted with `a.name.localeCompare(b.name, 'cs')`.
3. A duplicate code → 409 `CODE_TAKEN` "Kód už existuje."
4. The unit cannot change after creation → 400 `VALIDATION_ERROR` "Jednotku suroviny nelze po vytvoření změnit."
5. **Creating an ingredient** also inserts the price history row `(validFrom = today, packPriceHalers)`.
6. **`POST /ingredients/:id/price`** follows B3.1:
   - it upserts the history row for `validFrom`;
   - it recomputes the current price as the row with the greatest `validFrom ≤ today`;
   - a future `validFrom` → 400.
7. **Saving an intermediate** replaces its recipe lines in one transaction, validates the whole recipe book (with the new definition) via `validateRecipeBook` and returns 400 `VALIDATION_ERROR` with `details: errors[]` on failure. `mixerResourceId` must reference a resource of kind MIXER of the same tenant.
8. Every component id must belong to the same tenant, otherwise 400.
9. **`catalog-ingredients.spec.ts`:**
   - create, list, get and update an ingredient;
   - a duplicate code → 409;
   - a price change with `validFrom = today − 10` while a history row for `today` exists → the current price stays the one from today; a price change with `validFrom = today` → the current price updates;
   - a future date → 400;
   - an intermediate with ingredient lines → 200 with component names;
   - an intermediate whose line references itself → 400;
   - a STAFF user → 403.

**Acceptance:**
- `pnpm typecheck` → exit 0.
- `pnpm test:api` → all pass.

**Out of scope:** products, public catalog, import.

---

### E13 – API: products, allergens and public catalog

**Goal:** owner CRUD for products with recipes, waves and defaults; computed allergens and material cost; the public catalog.

**Depends on:** E12.

**Files:**
- `packages/contracts/src/catalog.ts`: add the following.
  - `ProductInput`: all B3.3 fields.
    - `seasonFrom` and `seasonTo` use `/^\d{2}-\d{2}$/` and are both null or both set.
    - `lines` (min 1), `waveIds` (min 1), `defaults[{ weekday 1–6, waveId, quantity ≥ 0 }]`.
    - `vatPermille` ∈ {0, 120, 210}.
  - `ProductDto` = the input plus `id`, `allergens: number[]`, `materialCostHalers: number` (rounded) and `lines` with names.
  - `PublicProductDto { id, code, name, category, description, weightG, priceHalers, allergens, seasonFrom, seasonTo, prepDayBefore }`.
  - `AllergenDto { code, name }`.
- `apps/api/src/catalog/`: `products.controller.ts`, `products.service.ts`, `public-catalog.controller.ts` (`GET /t/:slug/public/catalog`), `allergens.controller.ts` (`GET /t/:slug/allergens`).
- `apps/api/test/catalog-products.spec.ts`.

**Instructions:**
1. Saving a product (create or update) is one transaction:
   - replace `recipe_lines` (owner PRODUCT), `product_waves` and `product_defaults`;
   - validate the recipe book;
   - check that every `defaults.waveId` is in `waveIds`;
   - when `priceHalers` changed, insert `product_price_history(validFrom = today)`.
2. `allergens` and `materialCostHalers` are computed with the domain (`productAllergens`, `materialCostHalers`, rounded with `roundHalfUp`) from the loaded recipe book.
3. The public catalog returns active, online-reservable products sorted by `sortOrder`, without cost data.
4. **`catalog-products.spec.ts`** (uses `insertOperationsFixture` and creates ingredients and intermediates through the E12 endpoints):
   - create a product with two waves and defaults → allergens and material cost as expected;
   - defaults with a wave outside `waveIds` → 400;
   - update the price → a history row exists;
   - only `seasonFrom` set → 400;
   - the public catalog hides inactive and non-online products and works without a cookie;
   - `/allergens` returns 14 entries.

**Acceptance:**
- `pnpm typecheck` → exit 0.
- `pnpm test:api` → all pass.

**Out of scope:** pricing (E23), the seed import (E15).

---

### E14 – API: operations configuration and calendar

**Goal:** the endpoints for settings, resources, programs, waves, slots, shifts, calendar exceptions, the calendar and the public days.

**Depends on:** E11, E06.

**Files:**
- `packages/contracts/src/operations.ts`:
  - `SettingsInput` (B14 columns: minutes 0–1439, permille 0–1000, day counts 1–60, limits 1–500, e-mail fields optional strings);
  - `ResourceInput`, `BakeProgramInput`, `WaveInput`, `SlotsInput`, `ShiftsInput`, `ExceptionInput`, `CalendarQuery`;
  - `OperationsDto`.
- `apps/api/src/operations/`:
  - `operations.module.ts`;
  - `operations.service.ts`: `getOperations(tenantId)` and the updates;
  - `operations.controller.ts`;
  - `calendar.service.ts`: `calendarConfig(tenantId)` and `days(tenantId, from, to)`, returning `DayInfo[]` via the domain;
  - `calendar.controller.ts`: `GET /calendar`;
  - `public-days.controller.ts`: `GET /public/days`.
- `apps/api/test/operations.spec.ts`.

**Instructions:**
1. **Validation:**
   - waves: `startMinute ≤ ovenStartMinute < readyMinute`;
   - slots: existing ids only, `start < end`, no overlaps (sorted by start);
   - shifts: `weekday` 1–7, `start < end`, `bakers` 1–10;
   - exceptions: valid date, upsert by date;
   - calendar range: at most 120 days, else 400.
2. `GET /operations` returns everything sorted by `sortOrder`, the shifts by weekday and start, and the exceptions with `date ≥ today − 30`.
3. **`operations.spec.ts`:**
   - update the settings and read them back;
   - an invalid wave (ovenStart > ready) → 400;
   - overlapping slots → 400;
   - replace the shifts;
   - add an exception closing `2026-12-09` → `GET /calendar?from=2026-12-01&to=2026-12-31` shows 12-09 closed `EXCEPTION`, 12-24 to 12-26 `HOLIDAY` and Sundays `WEEKDAY`;
   - delete the exception;
   - `/public/days` returns `seasonalHorizonDays + 1` entries starting today;
   - STAFF → 403 on the PUT endpoints and 200 on `/calendar`.

**Acceptance:**
- `pnpm typecheck` → exit 0.
- `pnpm test:api` → all pass.

**Out of scope:** web UI.

---

### E15 – API: master data import and seed CLI

**Goal:** import `apps/api/seed-data/` into a tenant (B17.2), the CLI commands `base` and `prepare-e2e`, and the test helper `createSeededTenant`.

**Depends on:** E13, E14.

**Files:**
- `apps/api/src/seed/csv.ts`: `parseCsv(text): Record<string, string>[]` (separator `;`, first row = header, trims cells, skips empty lines, throws on a row with the wrong number of cells, naming the line number).
- `apps/api/src/seed/seed-files.ts`: `seedDataDir()` = `process.env.SEED_DATA_DIR ?? path.resolve(__dirname, '../../seed-data')`, plus `readCsv(name)` and `readJson<T>(name)`.
- `apps/api/src/seed/import-master-data.ts`: `importMasterData(db: Db, opts: { slug: string; today: LocalDate; now: Date; stockAt: Date }): Promise<{ tenantId: string; summary: Record<string, number> }>` (B17.2).
- `apps/api/src/seed/cli.ts`:
  - `node dist/seed/cli.js <command>`. `now` = `CLOCK_FIXED_NOW` if set, else `new Date()`. `today` = `toBusinessMoment(now).date`.
  - `base`: uses `DATABASE_URL`, runs `runMigrations`, `truncateAll`, then imports slug `kosile` with `stockAt = now`, prints the summary and exits 0.
  - `prepare-e2e`: uses `DATABASE_URL_E2E`, runs `resetDatabase`, imports in the same way and exits 0.
  - An unknown command → exit code 1.
- `apps/api/package.json`:
  - `"files": ["dist", "seed-data", "docker-entrypoint.sh"]`;
  - scripts `"seed:base": "pnpm build && node --env-file-if-exists=../../.env dist/seed/cli.js base"` and `"prepare:e2e": "pnpm build && CLOCK_FIXED_NOW=2026-12-01T09:30:00+01:00 node --env-file-if-exists=../../.env dist/seed/cli.js prepare-e2e"`.
- `apps/api/test/helpers/fixtures.ts`: add `createSeededTenant(db, { now?: Date })`. It calls `importMasterData` with slug `t-<8 hex>`, `today` from `now` (default `2026-12-01T09:30:00+01:00`) and `stockAt = now`, and returns `{ tenantId, slug }`.
- `apps/api/test/import.spec.ts`.

**Instructions:**
1. The import runs in one transaction and uses only Drizzle inserts (no HTTP). Hash passwords with `hashPassword`.
2. Look components up by code. If a code is ambiguous between ingredients and intermediates, or unknown, throw with the file and line.
3. Convert times with `parseMinute`, Kč with `parseCzk`, booleans `'1'`/`'0'`, lists with `|`.
4. Standing orders group the CSV rows by `(customer_code, slot_start)`; `slot_start` matches `pickup_slots.start_minute`.
5. **`import.spec.ts`**, on one seeded tenant:
   - counts: products 28, ingredients 36, intermediates 17, recipe_lines 162, product_waves 37, product_defaults 222, resources 11, bake_programs 7, waves 3, slots 4, shifts 11, customers 10, users 7, standing_orders 8 with 22 lines, overhead_entries 24, ingredient_price_history 38, stock movements 35;
   - MASLO `pack_price_halers = 109500` with history values 94500 (valid_from = today − 200) and 109500 (today − 21);
   - `GET /products` (owner login `majitel@kosile.example` / `Kosile2026!`): KOBLIHA allergens `[1,3,7]`, ROHLIK material cost 40–55, CHLEB_KONZUMNI material cost 900–1100;
   - user `firma@kosile.example` is linked to customer "Kavárna Na Rohu";
   - two imports with different slugs do not conflict.

**Acceptance:**
- `pnpm typecheck` → exit 0.
- `pnpm test:api` → all pass.
- `pnpm seed:base` → exit 0 and prints the summary.
- `pnpm --filter @bakery/api run prepare:e2e` → exit 0.

**Out of scope:** simulation (E33).

---

### E16 – API: customers, link requests and e-mail

**Goal:** customer management for staff, approval of link requests, and the mail service with templates and the outbox.

**Depends on:** E15.

**Files:**
- `packages/contracts/src/customers.ts`:
  - `CustomerQuery { q?: string (max 100) }`;
  - `CustomerInput { name 2–100, phone, email?: email | '' (empty means null), kind, note? max 500 }`;
  - `CustomerPatchInput` (partial, without phone);
  - `CustomerDto { id, name, phone, email, kind, note, isLinked, noShowCount, blockedOnline }`;
  - `CustomerDetailDto` = CustomerDto + `recentReservations [{ id, number, date, status, totalHalers }]` (last 10 by date desc);
  - `LinkRequestDto { id, status, createdAt, user { id, email, displayName }, customer { id, name, phone } }`.
- `apps/api/src/customers/`: `customers.module.ts`, `customers.service.ts`, `customers.controller.ts`, `link-requests.controller.ts`.
- `apps/api/src/mail/`:
  - `mail.module.ts` (`@Global()`);
  - `mail.service.ts`: B8.6, with a public `suppressed` boolean;
  - `templates.ts`: all templates of B8.6. Add the "Odeslaný e-mail" footer only for the outbox transport;
  - `smtp.ts`: a nodemailer transport created lazily from the config.
- `apps/api/test/customers.spec.ts`, `apps/api/test/mail.spec.ts`.

**Instructions:**
1. `noShowCount` = NO_SHOW reservations of the customer with `date ≥ today − noShowWindowDays`. `blockedOnline = noShowCount ≥ noShowBlockThreshold`. `isLinked` = an active user with this `customer_id` exists.
2. **Creating a customer** normalizes the phone (invalid → 400 "Zadejte platné české telefonní číslo."). A duplicate phone → 409 `PHONE_TAKEN`. `created_by_user_id` = the actor.
3. **Search** follows B8.4.
4. **Approving a link request:**
   - It must be PENDING (else 409 `INVALID_TRANSITION`).
   - If the customer is already linked to another active user → 409 `CUSTOMER_ALREADY_LINKED` "Zákazník už má propojený účet."
   - Otherwise: set `users.customer_id`, fill an empty `customers.email`, set the status APPROVED and the decision fields, and send `linkApproved` to the user's e-mail.
5. **Rejecting** sets the status REJECTED.
6. **`mail.spec.ts`:**
   - `send` stores an outbox row with `transport = 'outbox'` and `delivered_at` null;
   - with `suppressed = true` no row is stored;
   - `reservationConfirmed` contains the number, the items, the total and "Platí se při výdeji.";
   - `orderToSupplier` lists the lines.
7. **`customers.spec.ts`:**
   - create and search by name without diacritics (`kucerova` finds "Kučerová");
   - search by a part of the phone (`731 1`);
   - duplicate phone → 409;
   - customer detail;
   - the link request flow: register with an existing phone (E11), then approve → the user's `/auth/me` shows the customer;
   - approve twice → 409;
   - BAKER → 403.

**Acceptance:**
- `pnpm typecheck` → exit 0.
- `pnpm test:api` → all pass.

**Out of scope:** reservations (E18).

---

### E17 – API: planning core services

**Goal:** loading the plan context, demand and forecast; order cycles (close, due check); availability and plan preview. Services only, no HTTP endpoints.

**Depends on:** E08, E09, E16.

**Files** (under `apps/api/src/planning/`):
- `planning.module.ts`: exports every service.
- `plan-context.service.ts`: `load(tenantId, tx?)` returns `{ ctx: PlanContext; book: RecipeBook; slots: SlotDef[]; productsById; intermediatesById; settingsRow }`. Only active products with their `waveIds` are included.
- `demand.service.ts`:
  - `observations(tenantId, productIds, beforeDate, weekday, tx?)` (B5.1, up to 6 per product);
  - `forecast(tenantId, date, product, ctx)` (B5.2 including overrides);
  - `dayDemand(tenantId, date, ctx, tx?): DayDemand` (B6.1: product-days whose owning cycle is closed are frozen lines from `plan_items`; open ones from reservations and forecast);
  - `currentReserved(tenantId, date, tx?)`.
- `cycles.service.ts`:
  - `isClosed(tenantId, deliveryDate, tx?)`;
  - `productDayClosed(tenantId, product, date, tx?)`;
  - `closeCycle(tenantId, deliveryDate, userId | null)` (B6.3 steps 1–5 and 7);
  - `ensureDueCyclesClosed(tenantId)` (B6.4).
- `availability.service.ts`:
  - `input(tenantId, date, tx?)` builds the domain `AvailabilityInput` (loads `X−1`, `X`, `X+1`, the relevant closed delivery dates, closed items, current reserved, walk-in released);
  - `compute(tenantId, date, tx?)` returns `{ input, free, reasons }`.
- `plan-preview.service.ts`: `preview(tenantId, date, tx?)` returns the `DayPlan`.
  - When the normal cycle is closed, build it from the plan items with `capWalkin = false` and `applyFillUp = false`, so it only reflects stored quantities.
  - Otherwise run `buildDayPlan` with `capWalkin = true` and `applyFillUp = false` over the mixed demand.
  - It also returns `nextDayPrepItems` (prep products of `X+1`: frozen if their cycle is closed, else open values).
- `apps/api/test/planning-core.spec.ts`.

**Instructions:**
1. Reads within a transaction use the provided `tx`.
2. `closeCycle` acquires `lockDays(tenantId, [D, D+1])` first, then re-checks the existence of `order_cycles(D)`.
3. **`planning-core.spec.ts`** uses `createSeededTenant` with the clock at `2026-12-01T09:30:00+01:00`:
   - (a) `forecast` of ROHLIK for `2026-12-08` (Tuesday, no observations) equals the Tuesday defaults;
   - (b) `ensureDueCyclesClosed` at 09:30 closes the cycle `2026-12-01` (due since 11-30 16:00) but not `2026-12-02`;
   - (c) at `2026-12-01T16:00` local it closes `2026-12-02`;
   - (d) `closeCycle('2026-12-02')` creates plan items for normal products of 12-02 and prep products (CHLEB_KOSILE, CROISSANT) of 12-03, all with `cycle_delivery_date = '2026-12-02'`; calling it again changes nothing;
   - (e) availability for `2026-12-07` (Monday): CROISSANT reason `PREP_NOT_POSSIBLE`; ROHLIK free > 0 in all its waves;
   - (f) after closing `2026-12-02`, ROHLIK availability on 12-02 equals `planned − reserved − walkin` from its plan items;
   - (g) the preview for an open day has no `OVER_CAPACITY` warning, and its oven usage ≤ available for every wave.

**Acceptance:**
- `pnpm typecheck` → exit 0.
- `pnpm test:api` → all pass.

**Out of scope:** reservation endpoints, purchase orders (E21).

---

### E18 – API: reservation creation and availability endpoints

**Goal:** availability for the public and for staff; reservation creation by staff (PHONE) and customers (ONLINE); lists and detail.

**Depends on:** E17.

**Files:**
- `packages/contracts/src/reservations.ts`:
  - `AvailabilityQuery { date }`, `AvailabilityDto` (B15);
  - `ReservationLineInput { productId, quantity: int 1–2000 }`;
  - `MyReservationInput { date, slotId, lines (1–30), note? max 300 }`;
  - `StaffReservationInput` = MyReservationInput + `customerId`;
  - `ReservationListQuery { date?, from?, to?, slotId?, status?, q? }`;
  - `ReservationDto`, `ReservationDetailDto` (+ `events [{ at, type, userDisplayName, payload }]`), `CreateReservationResultDto` = ReservationDto + `warnings: string[]`.
- `apps/api/src/reservations/`:
  - `reservations.module.ts`;
  - `reservations.service.ts`: `create(tenantId, input, channel, actor)` (B8.2), `list`, `get`, `toDto`;
  - `availability.controller.ts`: `GET /availability` (OWNER, STAFF; PHONE rules);
  - `public-availability.controller.ts`: `GET /public/availability` (ONLINE rules; only online-reservable products);
  - `my-reservations.controller.ts`: `GET` and `POST /my/reservations` (CUSTOMER);
  - `staff-reservations.controller.ts`: `GET /reservations`, `GET /reservations/:id`, `POST /reservations`.
- `apps/api/test/reservations-create.spec.ts`.

**Instructions:**
1. `create` follows B8.2 exactly.
   - **ONLINE:** the customer is `user.customer_id`. Without it the request fails with `NOT_LINKED`.
   - **PHONE:** the customer must belong to the tenant (404 otherwise).
   - **Emails:** if the customer has an e-mail, `reservationConfirmed` is sent inside the transaction.
2. The **availability response** lists every product produced or not, with its reason. Slot availability follows B7.4 with the channel.
3. The **list** filter `q` matches the customer name (`search_text`) or the reservation number. Results are ordered by date, slot start and number.
4. **`reservations-create.spec.ts`** uses a seeded tenant with the clock at `2026-12-01T09:30+01:00`:
   - (a) staff creates for `2026-12-02` slot 7:00 (ROHLIK 10, CHLEB_KONZUMNI 1) for customer "Eva Svobodová" → 201; lines have a `waveId` (RANNI); total = 10 × 590 + 6200; a `CREATED` event; one outbox e-mail;
   - (b) `zakaznik@` creates online → 201;
   - (c) an online request with 31 pieces → 422 `LINE_LIMIT`;
   - (d) online for today slot 11:00 at 10:30 (clock override) → 422 `SLOT_TOO_SOON`, while PHONE at the same time → 201;
   - (e) a closed day (`2026-12-06`) → 422 `DAY_CLOSED`;
   - (f) ROHLIK 2000 → 409 `NOT_AVAILABLE` with `maxAvailable < 2000`;
   - (g) **concurrency:** read `available` for a product and slot, then send two parallel staff requests each with `ceil(available × 0.6)` → exactly one 201 and one 409;
   - (h) a user registered with an existing phone (pending link) → 422 `NOT_LINKED`;
   - (i) isolation: staff of tenant A requesting a reservation id of tenant B → 404;
   - (j) `/public/availability` without a cookie returns only online-reservable products and 0 for slots before `now + 60` minutes today.

**Acceptance:**
- `pnpm typecheck` → exit 0.
- `pnpm test:api` → all pass.

**Out of scope:** editing, status changes, cancellation, no-shows (E19).

---

### E19 – API: reservation lifecycle

**Goal:** editing lines, status transitions, customer cancellation, `canCancel`, and the no-show marking function.

**Depends on:** E18.

**Files:**
- `packages/contracts/src/reservations.ts`: add `ReservationLinesInput { lines, note? }` and `ReservationStatusInput { status: 'READY' | 'PICKED_UP' | 'CANCELLED' }`.
- `apps/api/src/reservations/reservations.service.ts`: add `updateLines`, `changeStatus`, `cancelByCustomer`, `markNoShows(tenantId)` (B8.3), and `canCancel` in `toDto` for the customer view (B7.5).
- `apps/api/src/reservations/staff-reservations.controller.ts`: `PUT /reservations/:id/lines` and `POST /reservations/:id/status`.
- `apps/api/src/reservations/my-reservations.controller.ts`: `POST /my/reservations/:id/cancel`.
- `apps/api/test/reservations-lifecycle.spec.ts`.

**Instructions:**
1. All transitions follow B8.1.
2. `NO_SHOW → PICKED_UP` is allowed only when the reservation date equals today.
3. Cancelling sends `reservationCancelled`; editing sends `reservationChanged` (if the customer has an e-mail).
4. `markNoShows` returns the number of updated reservations.
5. **`reservations-lifecycle.spec.ts`:**
   - CONFIRMED → READY → PICKED_UP with events and `picked_up_at`;
   - PICKED_UP → CANCELLED → 409 `INVALID_TRANSITION`;
   - a customer cancels their own reservation for an open day → CANCELLED;
   - another customer → 404;
   - after closing the cycle of the date → 422 `CANCEL_TOO_LATE`, while staff can still cancel;
   - editing lines (increase within availability) → 200 and an `UPDATED` event; editing beyond availability → 409;
   - `markNoShows` with the clock at 9:31 on the date of a 7:00–9:00 reservation → it becomes NO_SHOW; at 9:29 it stays;
   - NO_SHOW → PICKED_UP the same day → 200; the next day → 409.

**Acceptance:**
- `pnpm typecheck` → exit 0.
- `pnpm test:api` → all pass.

**Out of scope:** job wiring (E24).

---

### E20 – API: standing orders

**Goal:** standing orders CRUD, materialization (B8.5) and conflicts.

**Depends on:** E19.

**Files:**
- `packages/contracts/src/standing-orders.ts`:
  - `StandingOrderInput { customerId, slotId, weekdays: int 1–6[] (min 1, unique), validFrom, validTo: LocalDate | null, note?, isActive?: boolean, lines (min 1) }`;
  - `StandingOrderDto` (with customer name and product names);
  - `ConflictDto { id, standingOrderId, customerName, date, reason, message, resolved, createdAt }`.
- `apps/api/src/standing-orders/`:
  - `standing-orders.module.ts`, `standing-orders.controller.ts`, `standing-orders.service.ts`;
  - `materializer.service.ts`: `materializeAll(tenantId)` and `materializeOne(tenantId, standingOrderId)`;
  - `conflicts.controller.ts`.
- `apps/api/test/standing-orders.spec.ts`.

**Instructions:**
1. Creating or updating a standing order calls `materializeOne` right after the commit, so staff immediately sees the reservations and conflicts.
2. **Materialization** creates reservations through `ReservationsService.create` with channel STANDING. To create a reservation with only the passing lines:
   1. Check each line separately with `checkReservationRequest` and an availability check.
   2. Create the reservation with the passing lines.
   3. Record the conflict per B8.5.
3. An update does not change reservations that already exist.
4. **`standing-orders.spec.ts`** (seeded tenant, clock `2026-12-01T09:30+01:00`):
   - the seeded "Penzion Lípa" order (croissant on Mon–Fri): `materializeAll` creates reservations for every open weekday in `2026-12-02 … 2026-12-15`;
   - for Monday `2026-12-07` the reservation has no CROISSANT line and a `PARTIAL` conflict with the croissant message exists;
   - running `materializeAll` again creates nothing new;
   - a new standing order for Saturdays creates reservations on 12-05 and 12-12;
   - deactivating it stops future materialization;
   - resolving a conflict sets `resolved`;
   - BAKER → 403.

**Acceptance:**
- `pnpm typecheck` → exit 0.
- `pnpm test:api` → all pass.

**Out of scope:** daily job wiring (E24).

---

### E21 – API: inventory and purchasing

**Goal:** stock levels and movements, inventory counts and write-offs, purchase order proposal on cycle close, send/receive/CSV, consumption posting and order reminders.

**Depends on:** E10, E17.

**Files:**
- `packages/contracts/src/inventory.ts`:
  - `StockLevelDto { ingredientId, code, name, unit, stock, safetyStock, belowSafety, isPurchased }`;
  - `MovementQuery`, `MovementDto`, `AdjustmentInput`, `WriteOffInput`;
  - `PurchaseOrderSummaryDto { id, deliveryDate, status, totalHalers, lineCount, sentAt, receivedAt }`;
  - `PurchaseOrderDto` = summary + `lines [{ id, ingredientId, code, name, unit, needQty, projectedStock, safetyStock, packs, packSize, quantity, packPriceHalers, lineTotalHalers, receivedQty, explanation }]`, `emailText`, `supplierName`, `supplierEmail`;
  - `OrderLinesInput`, `ReceiveInput`.
- `apps/api/src/inventory/`:
  - `inventory.module.ts`, `stock.service.ts`, `stock.controller.ts`;
  - `purchase-orders.service.ts`: `createProposal(tx, tenantId, deliveryDate)` (B9.2), `updateLines`, `send`, `receive`, `csv`, `toDto`;
  - `purchase-orders.controller.ts`;
  - `consumption.service.ts`: `postConsumption(tenantId, deliveryDate)` (B6.5) and `postDue(tenantId)`;
  - `reminders.service.ts`: `sendDue(tenantId)` (B9.3).
- `apps/api/src/planning/cycles.service.ts`: in `closeCycle`, call `purchaseOrdersService.createProposal(tx, tenantId, D)` after inserting the cycle (B6.3 step 6). `PlanningModule` imports `InventoryModule`; `InventoryModule` must not import `PlanningModule` (it reads `plan_items` directly and uses `RecipeBookService`).
- `apps/api/test/inventory.spec.ts`.

**Instructions:**
1. The proposal is built with domain `proposeOrder`. `stockNow` is computed inside the transaction.
2. **Ordering of lines and moves:**
   - receiving inserts movements with `at = now`;
   - the e-mail text equals the `orderToSupplier` body;
   - the CSV response sets `Content-Type: text/csv; charset=utf-8` and `Content-Disposition: attachment; filename="objednavka-<date>.csv"`.
3. Editing packs (DRAFT only, otherwise 409 `INVALID_TRANSITION`) recomputes `quantity`, `line_total_halers` and the order total. Packs 0 keeps the line with 0.
4. **`inventory.spec.ts`** (seeded tenant, clock `2026-12-01T16:00+01:00`):
   - stock equals 3 × safety stock for every purchased ingredient;
   - an inventory count of MOUKA_T530 to 12 000 → stock 12 000 with an ADJUSTMENT;
   - a write-off of 500 → 11 500;
   - `ensureDueCyclesClosed` creates a DRAFT order for `2026-12-02`, with lines whose explanation starts with "Potřeba" and a total equal to the sum of the lines;
   - editing packs works;
   - send → SENT and an outbox e-mail to `objednavky@zrnko.example`;
   - receive with default quantities → RECEIVED and one RECEIPT movement per line;
   - CSV starts with the BOM and the header;
   - `postConsumption('2026-12-01')` at clock `2026-12-01T15:00+01:00` inserts CONSUMPTION movements once (a second call inserts nothing);
   - the reminder at `2026-12-02T17:00+01:00` for a DRAFT order of 12-03 → an outbox e-mail to the owner and `reminder_sent_at` set; a second call sends nothing.

**Acceptance:**
- `pnpm typecheck` → exit 0.
- `pnpm test:api` → all pass (including `planning-core.spec.ts`, which now also creates orders).

**Out of scope:** web, jobs.

---

### E22 – API: plan view, plan actions and day closure

**Goal:** the endpoints for the production plan (view, close, release walk-in, overrides, task check-off) and the day closure.

**Depends on:** E21.

**Files:**
- `packages/contracts/src/planning.ts`:
  - `PlanViewDto`:
    - `date`, `day: DayInfoDto`;
    - `normalCycle { deliveryDate, closedAt }`, `prepCycle { deliveryDate, closedAt }`, `walkinReleased`;
    - `items [{ productId, productCode, productName, waveId, waveName, state, reserved, walkin, safety, fillup, planned, hasOverride }]`;
    - `ovenUsage [{ waveId, resourceId, resourceName, usedMinutes, availableMinutes }]`, `labor { usedMinutes, availableMinutes }`;
    - `tasks [TimelineTask & { checked: boolean }]`, `warnings [{ code, message }]`;
    - `canClose`, `orderId: string | null`.
  - `WalkinOverridesInput`, `TaskCheckInput`, `ClosureDto`, `ClosureInput`.
- `apps/api/src/planning/plan-view.service.ts`: composes the `PlanViewDto` from `PlanPreviewService`, `buildTimeline`, the task checks and the order id.
- `apps/api/src/planning/plans.controller.ts`.
- `apps/api/src/planning/closures.service.ts`, `apps/api/src/planning/closures.controller.ts`.
- `apps/api/test/plans.spec.ts`.

**Instructions:**
1. Every plan endpoint calls `ensureDueCyclesClosed` first.
2. **`canClose`** = the user is OWNER, the day is open, `date ≥ today` and the normal cycle is not closed.
3. **POST close** calls `closeCycle(date, userId)`.
4. **Overrides** (B6.6) upsert or delete rows in `walkin_overrides`.
5. **Release walk-in:** `date = today` and the normal cycle is closed, else 422 `RULE_VIOLATION` with "Ochranu pultu lze uvolnit jen pro dnešní uzavřený plán."
6. **Task check:** `checked = true` upserts the row, false deletes it. An unknown task key (not in the current timeline) → 400.
7. **Closure** follows B10. `soldOutMinute` must be within the opening hours. Dates after today → 422 `DATE_IN_FUTURE` "Uzávěrku nelze zadat dopředu."
8. **`plans.spec.ts`** (seeded tenant, clock `2026-12-01T09:30+01:00`):
   - GET `/plans/2026-12-01` → normal cycle closed, items with `planned > 0`, BAKE tasks starting at `ovenStartMinute`, oven usage ≤ available;
   - GET `/plans/2026-12-03` → open, `canClose` true for OWNER and false for STAFF;
   - override ROHLIK POLEDNI on 12-03 to 50 → item walkin 50 and `hasOverride`; clearing it restores the forecast;
   - POST close 12-03 → closed, `orderId` set; closing again → 422 `PLAN_CLOSED`;
   - an override on a closed day → 422;
   - release-walkin on 12-01 → 200, and the availability endpoint free quantity grows by walkin; on 12-03 → 422;
   - task check toggles;
   - PUT `/closures/2026-12-01` with ROHLIK leftover 12 and soldOut null → GET returns it and `production_days.closure_submitted_at` is set; a future date → 422;
   - BAKER can GET plans and check tasks but gets 403 on close and on closures.

**Acceptance:**
- `pnpm typecheck` → exit 0.
- `pnpm test:api` → all pass.

**Out of scope:** web.

---

### E23 – API: costing, dashboard and e-mail list

**Goal:** overheads, pricing (B11), price simulation, applying a price, the dashboard (B12) and the outbox list.

**Depends on:** E22.

**Files:**
- `packages/contracts/src/costing.ts`: `OverheadMonthDto`, `OverheadInput`, `PricingDto`, `PricingRowDto`, `PricingSimulationInput`, `PricingSimulationDto`, `ApplyPriceInput`.
- `packages/contracts/src/dashboard.ts`: `DashboardDto` (B12 blocks with explicit field names: `today`, `tomorrow`, `order`, `lowStock`, `pricing`, `alerts`, `channels`).
- `packages/contracts/src/emails.ts`: `EmailDto { id, to, subject, body, kind, transport, createdAt, deliveredAt }`.
- `apps/api/src/costing/`:
  - `costing.module.ts`;
  - `overheads.service.ts`, `overheads.controller.ts`;
  - `pricing.service.ts`: rate month selection (B11.2), rows (B11.3–B11.4), simulation (B11.5), `applyPrice` (B11.6);
  - `pricing.controller.ts`: includes `POST /products/:id/apply-price`.
- `apps/api/src/dashboard/dashboard.module.ts`, `dashboard.service.ts`, `dashboard.controller.ts`.
- `apps/api/src/mail/emails.controller.ts`: `GET /emails`.
- `apps/api/test/costing.spec.ts`, `apps/api/test/dashboard.spec.ts`.

**Instructions:**
1. Overheads: a PUT for month `'YYYY-MM'` upserts all six categories (missing categories are 0).
2. Pricing rows are sorted by `marginPermille` ascending. `costHalers` is rounded with `roundHalfUp`. The pricing and dashboard endpoints call `ensureDueCyclesClosed` first.
3. **`costing.spec.ts`** (seeded tenant, clock `2026-12-01T16:30+01:00`):
   - before any plan item exists in November the rate month falls back to December (the cycles of 12-01 and 12-02 are closed by `ensureDueCyclesClosed`) and `ratesAvailable` is true;
   - every row has `costHalers > 0`, and `recommendedPriceHalers` follows `roundRetailPrice`;
   - a simulation with MASLO +20 % → CROISSANT simulated material > current material, and nothing is stored;
   - applying a price to LOUPAK → `products.price_halers` updated and a history row exists;
   - deleting all overheads of the rate months (direct DB) → `ratesAvailable` false with the message.
4. **`dashboard.spec.ts`:**
   - the structure contains all blocks;
   - `today.slots` has 4 entries;
   - `order` for 12-02 exists after the 16:00 close, with `minutesToDeadline = 90` at 16:30;
   - after a write-off making MAK below safety → `lowStock` contains MAK;
   - `channels` has 12 weeks;
   - STAFF → 403.

**Acceptance:**
- `pnpm typecheck` → exit 0.
- `pnpm test:api` → all pass.

**Out of scope:** web.

---

### E24 – API: scheduled jobs

**Goal:** the every-minute job tick (B6.8 items 1–5).

**Depends on:** E23.

**Files:**
- `apps/api/src/jobs/jobs.module.ts`: imports `ScheduleModule.forRoot()` only when `loadConfig().JOBS_ENABLED` is true (evaluate at module definition: `imports: [...(loadConfig().JOBS_ENABLED ? [ScheduleModule.forRoot()] : [])]`).
- `apps/api/src/jobs/job-runs.service.ts`: `once(tenantId, key, fn)`. It inserts a `job_runs` row with `ON CONFLICT DO NOTHING` and runs `fn` only if the row was inserted.
- `apps/api/src/jobs/jobs.service.ts`:
  - `@Cron('0 * * * * *') async handleCron()` calls `runTick()` unless a tick is still running (boolean guard);
  - `runTick(): Promise<Record<string, number>>` runs the B6.8 items 1–5 for every tenant and returns counters.
- `apps/api/src/app.module.ts`: import `JobsModule`.
- `apps/api/test/jobs.spec.ts`.

**Instructions:**
1. Each task runs in its own `try/catch` and logs errors with `Logger.error` without stopping the others.
2. `materializeStandingOrders` runs through `once(tenantId, 'standing:' + today)`.
3. **`jobs.spec.ts`** (seeded tenant). It calls `runTick()` directly with clock overrides, in chronological order; `JOBS_ENABLED=false` in tests, so cron does not run.
   1. `2026-12-01T09:30+01:00`: standing orders are materialized. A second tick at the same time creates no new reservations.
   2. Still at 09:30, a staff reservation for 12-01 slot 9:00–11:00 is created. A tick at `11:31` → that reservation is NO_SHOW (slot end 11:00 + 30 min).
   3. `15:00`: consumption of cycle 12-01 is posted (CONSUMPTION movements with reference `cycle:2026-12-01` exist).
   4. `16:00`: cycle 12-02 is closed and its DRAFT order exists.
   5. `17:00`, two ticks: exactly one reminder e-mail for the 12-02 order exists in the outbox.

**Acceptance:**
- `pnpm typecheck` → exit 0.
- `pnpm test:api` → all pass.
- Manual run (a shell check, not a test): `JOBS_ENABLED=true pnpm --filter @bakery/api start` against the seeded dev DB for 70 s → the log contains a job tick line and no error.

**Out of scope:** demo reset job (E33).

---
### E25 – Web: foundation, authentication pages and Playwright

**Goal:** the UI kit, providers, API client, public and admin layouts with role-based navigation, login and registration, a read-only public product list, and the Playwright setup.

**Depends on:** E03, E13, E15.

**Files** (under `apps/web/`):
- `package.json`:
  - add devDependency `@playwright/test`;
  - scripts `"test:e2e": "pnpm --filter @bakery/api run prepare:e2e && playwright test"` and `"e2e:install": "playwright install chromium"`.
- `playwright.config.ts`:

```ts
import { defineConfig, devices } from '@playwright/test';
const FIXED_NOW = '2026-12-01T09:30:00+01:00';
const baseEnv = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== undefined)) as Record<string, string>;
export default defineConfig({
  testDir: './e2e',
  workers: 1,
  fullyParallel: false,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  grepInvert: process.env.SCREENSHOTS === '1' ? undefined : /@screenshots/,
  use: { baseURL: 'http://localhost:3100', locale: 'cs-CZ', timezoneId: 'Europe/Prague', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node --env-file-if-exists=../../.env dist/main.js',
      cwd: '../api',
      url: 'http://localhost:4100/api/health',
      timeout: 60_000,
      reuseExistingServer: false,
      env: {
        ...baseEnv,
        API_PORT: '4100',
        DATABASE_URL: process.env.DATABASE_URL_E2E ?? 'postgres://bakery:bakery@localhost:54329/bakery_e2e',
        CLOCK_FIXED_NOW: FIXED_NOW,
        JOBS_ENABLED: 'false',
        RATE_LIMIT_ENABLED: 'false',
        DEMO_MODE: process.env.SCREENSHOTS === '1' ? 'true' : 'false',
        MAIL_TRANSPORT: 'outbox',
      },
    },
    {
      command: 'pnpm exec next dev --port 3100',
      url: 'http://localhost:3100/kosile/prihlaseni',
      timeout: 180_000,
      reuseExistingServer: false,
      env: { ...baseEnv, API_PROXY_TARGET: 'http://localhost:4100' },
    },
  ],
});
```

- `src/app/providers.tsx`: TanStack `QueryClientProvider` with `queries: { retry: 1, staleTime: 30_000, refetchOnWindowFocus: false }`.
- `src/app/layout.tsx`: wraps the children in `Providers`.
- `src/app/page.tsx`: replace the content with `redirect('/kosile')` from `next/navigation`.
- `src/lib/api.ts`: A8.
- `src/lib/queries/meta.ts` (`useMeta`), `src/lib/queries/auth.ts` (`useMe`, `useLogin`, `useLogout`, `useRegister`), `src/lib/queries/catalog.ts` (`usePublicCatalog`).
- `src/components/ui/*`: the full kit of A8, one file per component, plus `index.ts`.
- `src/components/layout/nav.ts`: `export const ADMIN_NAV: { href: string; label: string; roles: Role[] }[]` with the single entry `{ href: 'sprava', label: 'Přehled', roles: ['OWNER','STAFF','BAKER'] }`. Every later web stage appends its entries here.
- `src/components/layout/PublicLayout.tsx`:
  - header with the tenant name from `useMeta`;
  - links "Nabídka" (`/[slug]`), "Přihlásit" (`/[slug]/prihlaseni`) or, when logged in, the user name and "Odhlásit";
  - footer with address and phone.
- `src/components/layout/AdminLayout.tsx`: a sidebar on screens ≥ 1024 px and a top bar with a menu button below that. Items are filtered by `me.role`. It shows the user name, the role in Czech (Majitel, Prodavačka, Pekař) and "Odhlásit".
- `src/components/auth/RequireRole.tsx` (A8 behaviour: redirect to the login with `next`, or Alert "K této stránce nemáte přístup.").
- `src/app/[slug]/(public)/layout.tsx`: `PublicLayout`.
- `src/app/[slug]/(public)/page.tsx`: "Nabídka": a read-only list of `usePublicCatalog` grouped by category (Chléb a bagety, Běžné pečivo, Sladké pečivo, Sezónní). Each card shows name, weight, `formatCzk(price)`, allergen codes and the description. E27 extends this page.
- `src/app/[slug]/(public)/prihlaseni/page.tsx`: B16 (support `?next=`).
- `src/app/[slug]/(public)/registrace/page.tsx`: B16.
- `src/app/[slug]/sprava/layout.tsx`: `RequireRole roles={['OWNER','STAFF','BAKER']}` plus `AdminLayout`.
- `src/app/[slug]/sprava/page.tsx`: the heading "Vítejte, <displayName>" and a sentence describing the role. E26, E28 and E32 replace parts of it.
- `e2e/helpers.ts`:
  - `login(page, email, password = 'Kosile2026!')`: goes to `/kosile/prihlaseni`, fills the form, submits and waits for navigation;
  - `logout(page)`;
  - `apiAs(page)`: returns `page.request` (it shares the cookies).
- `e2e/auth.spec.ts`.

**Instructions:**
1. Run `pnpm --filter @bakery/web run e2e:install` once.
2. The login form uses labels "E-mail" and "Heslo" and the button "Přihlásit se". Errors are shown in an `Alert` with tone `bad`, using the API message.
3. The registration form has labels "Jméno a příjmení", "E-mail", "Telefon", "Heslo", the checkbox "Souhlasím se zpracováním osobních údajů" and the button "Zaregistrovat se".
4. **`auth.spec.ts`:**
   1. `/kosile/sprava` without login → redirected to `/kosile/prihlaseni`.
   2. Owner login → URL `/kosile/sprava` and the text "Karel Košťál".
   3. A wrong password → "Nesprávný e-mail nebo heslo."
   4. Registration of "Lenka Testová" with phone `777 123 001` → redirected to `/kosile` and "Odhlásit" is visible.
   5. Registration with phone `601 100 104` (an existing B2B customer) → the text "čeká na potvrzení".
   6. `/kosile` without login lists "Rohlík tukový" with "5,90 Kč".
   7. Logout → "Přihlásit" is visible.

**Acceptance:**
- `pnpm --filter @bakery/web typecheck` and `pnpm --filter @bakery/web build` → exit 0.
- `pnpm test:e2e` → `auth.spec.ts` passes.
- *(visual)* the layouts look clean on 1366 px and 390 px widths.

**Out of scope:** reservation UI, admin pages other than the welcome page.

---

### E26 – Web: staff reservations, pickup and customers

**Goal:** the phone reservation screen, the pickup screen (with print), the reservation list and detail, customers and link requests.

**Depends on:** E19, E25.

**Files** (under `apps/web/src/`):
- `lib/queries/customers.ts`, `lib/queries/reservations.ts`, `lib/queries/availability.ts`, `lib/queries/calendar.ts`.
- `lib/labels.ts`: Czech labels for:
  - statuses: Potvrzeno, Připraveno, Vydáno, Nevyzvednuto, Zrušeno;
  - channels: Telefon, Online, Stálá;
  - categories: Chléb a bagety, Běžné pečivo, Sladké pečivo, Sezónní;
  - closed reasons: Neděle / zavřeno, Svátek, Výjimka.
- `components/reservations/`: `CustomerPicker.tsx`, `DayPicker.tsx` (today … today + horizon from `/calendar`; labels as in B16, e.g. "Zítra – st 2. 12."; closed days disabled with the reason in `title`), `SlotPicker.tsx`, `StaffProductGrid.tsx`, `StatusBadge.tsx`, `ReservationCard.tsx`, `ReservationDetailDialog.tsx`, `EditLinesDialog.tsx`.
- `app/[slug]/sprava/rezervace/nova/page.tsx`.
- `app/[slug]/sprava/vydej/page.tsx`, `app/[slug]/sprava/vydej/tisk/page.tsx`.
- `app/[slug]/sprava/rezervace/page.tsx`.
- `app/[slug]/sprava/zakaznici/page.tsx`.
- `components/layout/nav.ts`: add "Nová rezervace", "Výdej", "Rezervace" and "Zákazníci" (OWNER, STAFF).
- `app/[slug]/sprava/page.tsx`: STAFF → `router.replace('/<slug>/sprava/vydej')`.
- `e2e/staff-reservations.spec.ts`.

**Instructions:**
1. **Phone reservation page** (heading "Nová rezervace"). Three sections on one page:
   - **Section 1 "Zákazník":**
     - the input "Telefon nebo jméno" (autofocus) with debounced (250 ms) search;
     - results as buttons with name, formatted phone and the badge "Nevyzvednuto: n" when `noShowCount > 0`; Enter selects the first result;
     - the button "Nový zákazník" opens an inline form ("Jméno a příjmení", "Telefon" prefilled if the input contains digits, "E-mail (nepovinné)") with "Uložit zákazníka".
   - **Section 2 "Den a výdejní okno":** `DayPicker` and `SlotPicker`, defaults today and the first slot that is not over.
   - **Section 3 "Položky":** `StaffProductGrid` grouped by category. Each row has the product name, "k dispozici N" or the reason text, and a `QuantityStepper` with max = available; rows with available 0 are disabled. Availability comes from `GET /availability?date=` for the selected slot.
   - **Footer:** sum of pieces and price, "Poznámka" and the button "Uložit rezervaci" (also Ctrl+Enter).
   - **Results:**
     - success: Alert ok "Rezervace č. <number> uložena." plus the warning "Zákazník má nevyzvednuté rezervace." when present, and the button "Nová rezervace", which resets the form;
     - 409 `NOT_AVAILABLE`: list "<name>: k dispozici jen <maxAvailable> ks" and refetch availability;
     - 422: show the messages.
2. **Pickup page** (heading "Výdej"):
   - day buttons Včera / Dnes / Zítra and a date input;
   - slot tabs "7:00–9:00 (n)" with counts of non-cancelled reservations, and a search input (name or number);
   - a `ReservationCard` per reservation: number, name, phone, lines "10× Rohlík tukový", total, status badge and note;
   - actions by status: CONFIRMED → "Připraveno", "Vydáno", "Zrušit"; READY → "Vydáno", "Zrušit"; NO_SHOW and date = today → "Přesto vydáno". "Zrušit" asks in a `Dialog`;
   - the button "Tisk" links to `vydej/tisk?date=`.
3. **Print page:** heading "Výdej rezervací – <formatDateCs>", one table per slot with columns Č., Zákazník, Telefon, Položky, Cena, ✓.
4. **Reservations page:**
   - filters Od, Do (default today and today + 7), Stav and Hledat; a table of the results;
   - a row click opens `ReservationDetailDialog` with lines and an events timeline (time, type label, user);
   - for CONFIRMED and READY, the button "Upravit položky" opens `EditLinesDialog`: steppers for the existing lines, "Přidat výrobek" with a select, and "Uložit".
5. **Customers page:**
   - search, a table (Jméno, Telefon, E-mail, Účet: Ano/Ne, Nevyzvednuto) and a detail dialog (edit name, e-mail and note; recent reservations);
   - the tab "Žádosti o spárování" lists pending requests (user e-mail, display name, matched customer name and phone) with "Spárovat" and "Zamítnout".
6. **`staff-reservations.spec.ts`:**
   1. `prodavacka@` login → URL ends with `/sprava/vydej`.
   2. New reservation: type `Svobodová`, select "Eva Svobodová", day "st 2. 12.", slot "7:00–9:00", Rohlík tukový 10, save → "Rezervace č." is visible.
   3. New customer: type `777 888 999`, click "Nový zákazník", name "Test Zákazník", save, today, slot "11:00–13:00", Houska 4, save → success.
   4. Pickup today, tab "11:00–13:00" → card "Test Zákazník" → "Vydáno" → badge "Vydáno".
   5. In a new browser context register "Bistro Test" with phone `601 100 103`; as `prodavacka@` → Zákazníci → "Žádosti o spárování" → "Spárovat" → the request disappears.
   6. The print page for today contains "Výdej rezervací".

**Acceptance:**
- `pnpm --filter @bakery/web typecheck` and `build` → exit 0.
- `pnpm test:e2e` → full e2e suite passes.
- *(visual)* a phone reservation can be completed with the keyboard only.

**Out of scope:** standing orders UI (E31).

---

### E27 – Web: customer portal

**Goal:** online reservation for customers: catalog with availability, basket, submission, my reservations, rules and privacy.

**Depends on:** E26.

**Files** (under `apps/web/src/`):
- `lib/basket.ts`: `useBasket(slug)` stores `{ date, slotId, lines: { productId, quantity }[] }` in `localStorage` under `basket:<slug>`. It exposes `setDateSlot` (which asks before clearing a non-empty basket), `setQuantity`, `clear` and `count`.
- `lib/queries/public.ts` (`usePublicDays`, `usePublicAvailability`), `lib/queries/my.ts` (`useMyReservations`, `useCreateMyReservation`, `useCancelMyReservation`).
- `components/portal/`: `PortalDayPicker.tsx`, `PortalSlotPicker.tsx`, `ProductCard.tsx`, `AvailabilityBadge.tsx`, `AllergenList.tsx`.
- `app/[slug]/(public)/page.tsx`: extend it to the catalog of B16.
- `app/[slug]/(public)/kosik/page.tsx`, `app/[slug]/(public)/moje-rezervace/page.tsx`, `app/[slug]/(public)/pravidla/page.tsx`, `app/[slug]/(public)/ochrana-udaju/page.tsx`.
- `components/layout/PublicLayout.tsx`: add "Moje rezervace" (CUSTOMER only), "Pravidla" and the basket link "Košík (n)".
- `e2e/customer-portal.spec.ts`.

**Instructions:**
1. **Availability badge:**
   - `available > 5` → "K dispozici";
   - `1–5` → `lastPiecesCs(n)` ("Poslední kus", "Poslední 3 kusy", "Posledních 5 kusů"; tone warn);
   - `0` with a reason → the reason text: `PREP_NOT_POSSIBLE` uses the B4.4 text, `OUT_OF_SEASON` "Mimo sezónu", `DAY_CLOSED` "V tento den máme zavřeno";
   - `0` with `BEYOND_HORIZON` → "Tak daleko dopředu zatím nerezervujeme";
   - `0` without a reason → "Vyprodáno".
2. The **QuantityStepper max** = `min(available, onlineMaxLineQty)`. The basket total cannot exceed `onlineMaxTotalQty`; show a hint at the limit.
3. The **basket page** re-reads availability before submit and shows lines whose quantity now exceeds availability with a warning. The submit button is "Odeslat rezervaci".
4. **Success** shows "Rezervace č. <n> byla přijata. Potvrzení jsme poslali na e-mail." (the e-mail part only when the customer has an e-mail) and clears the basket.
5. **"Moje rezervace"** lists "Nadcházející" and "Proběhlé" with status badges and "Zrušit" when `canCancel` (confirm dialog).
6. **"Pravidla"** renders, using the settings from `/meta`:
   - "Rezervace na další den, které navýší výrobu, přijímáme do <planCutoff> předchozího dne.";
   - "Po uzávěrce můžete rezervovat jen to, co máme naplánováno navíc.";
   - "Na dnešek lze online rezervovat nejpozději <sameDayLeadMinutes> minut před začátkem výdejního okna.";
   - "Rezervace přijímáme nejvýše <horizonDays> dní dopředu (sezónní výrobky <seasonalHorizonDays> dní).";
   - "Online lze objednat nejvýše <onlineMaxLineQty> ks jednoho výrobku a <onlineMaxTotalQty> ks celkem.";
   - "Platí se při výdeji.";
   - "Nevyzvednutou rezervaci uvolníme do prodeje <noShowGraceMinutes> minut po konci výdejního okna. Po <noShowBlockThreshold> nevyzvednutých rezervacích za <noShowWindowDays> dní pozastavíme online rezervace."
7. **`customer-portal.spec.ts`:**
   1. `zakaznik@` login → catalog → "st 2. 12." → slot "9:00–11:00" → Koláč tvarohový 3 and Chléb konzumní kmínový 1 → Košík → Odeslat → "byla přijata" → Moje rezervace shows it as "Potvrzeno" → Zrušit → "Zrušeno".
   2. Day "po 7. 12.": the Croissant máslový card shows "připravujeme den předem".
   3. Anonymous: add Rohlík tukový 5 for "st 2. 12." slot "7:00–9:00" → Košík → Odeslat → redirected to the login → log in as `zakaznik2@` → back on Košík → Odeslat → success.
   4. The stepper for Rohlík tukový does not go above 30.
   5. "Pravidla" contains "16:00".

**Acceptance:**
- web typecheck and build → exit 0.
- `pnpm test:e2e` → full suite passes.
- *(visual)* the catalog is usable on a 390 px phone.

**Out of scope:** payments, SMS.

---

### E28 – Web: production plan and day closure

**Goal:** the production plan page for bakers and the owner (tasks, timeline, items, usage, actions, print) and the day closure page.

**Depends on:** E27, E22.

**Files** (under `apps/web/src/`):
- `lib/queries/plans.ts`, `lib/queries/closures.ts`.
- `components/production/`: `UsageBars.tsx`, `TaskList.tsx`, `Timeline.tsx`, `PlanItemsTable.tsx`, `WalkinOverrideDialog.tsx`.
- `app/[slug]/sprava/vyroba/page.tsx`, `app/[slug]/sprava/vyroba/tisk/page.tsx`, `app/[slug]/sprava/uzaverka/page.tsx`.
- `components/layout/nav.ts`: add "Výroba" (OWNER, STAFF, BAKER) and "Uzávěrka dne" (OWNER, STAFF).
- `app/[slug]/sprava/page.tsx`: BAKER → redirect to `vyroba`.
- `e2e/production.spec.ts`.

**Instructions:**
1. **Production page** (heading "Výroba"):
   - Day buttons Dnes / Zítra / Pozítří and a date input.
   - **State line:**
     - closed: "Plán uzavřen <formatDateShortCs(closedAt date)> v <time>";
     - open: "Plán je otevřený – uzávěrka <formatDateShortCs(D−1)> v <planCutoff>".
   - Warnings as Alerts.
   - **`UsageBars`:** per wave, one bar per oven or fryer with used and available minutes and %; plus labor "Práce pekařů". Colors: < 80 % ok, 80–100 % warn, > 100 % bad.
   - **Tabs:**
     - "Úkoly" (default for BAKER): `TaskList` grouped by wave; rows `text-lg min-h-14` with a checkbox, time (`formatMinute`), title and detail; prep tasks in the group "Příprava na zítřek"; toggling calls the check endpoint optimistically.
     - "Časová osa": `Timeline` with one row per mixer, oven and fryer resource, x axis 3:00–15:30, 2 px per minute, horizontal scroll, blocks positioned absolutely, `title` = title and detail.
     - "Položky": `PlanItemsTable` with columns Vlna, Výrobek, Rezervace, Pult, Pojistka, Doplnění, Celkem, and an "upraveno" badge when `hasOverride`. The OWNER sees "Upravit pult" for open products, which opens `WalkinOverrideDialog` (number per wave and "Zrušit úpravu").
   - **Actions:**
     - "Uzavřít plán a připravit objednávku" when `canClose` (confirm dialog). On success show "Plán uzavřen. Objednávka surovin byla vytvořena.";
     - "Uvolnit ochranu pultu" (OWNER, STAFF; `date = today` and closed) with confirm;
     - "Tisk".
2. **Print page:** heading "Plán výroby – <formatDateCs>", the items table and the task list (no checkboxes).
3. **Closure page** (heading "Uzávěrka dne"):
   - date input (max today, default today);
   - a table with Výrobek, Upečeno, Vydané rezervace, Nevyzvednuté, K prodeji, then inputs "Zbylo (ks)" and "Vyprodáno v" (`type="time"`, optional);
   - "Uložit uzávěrku" → "Uzávěrka uložena."
4. **`production.spec.ts`:**
   1. `pekar@` login → URL ends with `/sprava/vyroba`; the tasks list contains "Bílé pečivo – sázka 1" and "4:15" (the first deck and fryer loads; the roll load waits for its dough). Check the roll task, reload, it is still checked.
   2. `majitel@` → Výroba → date `2026-12-03` → Položky → "Upravit pult" for Rohlík tukový → Polední 50 → save → the row shows 50 and "upraveno". Then "Uzavřít plán a připravit objednávku" → confirm → "Objednávka surovin byla vytvořena".
   3. `prodavacka@` → Uzávěrka dne → Rohlík tukový "Zbylo" 12 → save → reload shows 12.
   4. `majitel@` → Výroba → Dnes → "Uvolnit ochranu pultu" → confirm → success message.

**Acceptance:**
- web typecheck and build → exit 0.
- `pnpm test:e2e` → full suite passes.
- *(visual)* the task list is easy to use on a 1024 × 768 tablet.

**Out of scope:** the purchase order pages (E29).

---

### E29 – Web: stock and purchase orders

**Goal:** stock overview with inventory count and write-off, movements, purchase order list and detail with edit, send, receive, CSV and print.

**Depends on:** E28.

**Files** (under `apps/web/src/`):
- `lib/queries/stock.ts`, `lib/queries/orders.ts`.
- `app/[slug]/sprava/sklad/page.tsx`.
- `app/[slug]/sprava/objednavky/page.tsx`, `app/[slug]/sprava/objednavky/[id]/page.tsx`, `app/[slug]/sprava/objednavky/[id]/tisk/page.tsx`.
- `components/layout/nav.ts`: add "Sklad" and "Objednávky" (OWNER, BAKER).
- `app/[slug]/sprava/vyroba/page.tsx`: after closing, show the link "Zobrazit objednávku" to `objednavky/<orderId>`; also show it whenever `orderId` is set.
- `e2e/stock-orders.spec.ts`.

**Instructions:**
1. **Stock page** (heading "Sklad"):
   - **Tab "Stav":** table with Surovina, Stav (`formatQuantity`), Pojistná zásoba, the badge "Pod pojistnou zásobou" (tone bad) and the actions:
     - "Inventura": dialog "Napočítaný stav (<unit>)" and "Poznámka";
     - "Odpis": "Množství", "Důvod" (required).

     Non-purchased ingredients are hidden.
   - **Tab "Pohyby":** filters Surovina, Od, Do; table Čas, Surovina, Typ (Příjem, Spotřeba, Inventura, Odpis), Množství (signed, `formatQuantity`), Poznámka / reference.
2. **Orders list** (heading "Objednávky surovin"): table Závoz, Stav (Návrh, Odesláno, Přijato), Položek, Celkem, link "Detail".
3. **Order detail:**
   - heading "Objednávka na závoz <formatDateCs> ve 3:00"; status; for DRAFT, "Odeslat do <formatDateShortCs(D−1)> <orderDeadline>";
   - a table with Surovina (and the explanation under the name in small text), Potřeba, Očekávaný stav, Pojistná zásoba, Balení, Počet balení (stepper for OWNER in DRAFT), Množství, Cena; then the total;
   - **actions:**
     - DRAFT (OWNER): "Uložit změny"; "Odeslat dodavateli" opens a dialog with `emailText` in a `<pre>` and "Odeslat";
     - SENT (OWNER, BAKER): "Příjem závozu" switches to inputs "Přijato" prefilled with the ordered quantities, then "Potvrdit příjem";
     - "CSV" (an `<a href>` to the CSV endpoint) and "Tisk".
4. **`stock-orders.spec.ts`:**
   1. `majitel@` → Výroba `2026-12-04` → close → "Zobrazit objednávku" → status "Návrh". Increase "Počet balení" of the first line by 1 → "Uložit změny" → the total changes. "Odeslat dodavateli" → "Odeslat" → status "Odesláno".
   2. `pekar@` → Objednávky → open the `2026-12-04` order → "Příjem závozu" → "Potvrdit příjem" → status "Přijato". Sklad → Pohyby contains "Příjem".
   3. `pekar@` → Sklad → Inventura on "Mák modrý mletý" = 1000 → the row shows "1 kg" and "Pod pojistnou zásobou".
   4. As `majitel@`, `page.request.get('/api/t/kosile/purchase-orders/<id>/csv')` → 200 and a `text/csv` content type.

**Acceptance:**
- web typecheck and build → exit 0.
- `pnpm test:e2e` → full suite passes.

**Out of scope:** supplier integration.

---

### E30 – Web: catalog administration

**Goal:** owner pages for ingredients, intermediates and products.

**Depends on:** E29.

**Files** (under `apps/web/src/`):
- `lib/queries/admin-catalog.ts`.
- `components/catalog/`: `IngredientForm.tsx`, `PriceChangeDialog.tsx`, `RecipeLinesEditor.tsx`, `ProductForm.tsx`, `DefaultsGrid.tsx`.
- `app/[slug]/sprava/katalog/page.tsx`: redirect to `suroviny`.
- `app/[slug]/sprava/katalog/suroviny/page.tsx`.
- `app/[slug]/sprava/katalog/polotovary/page.tsx`, `app/[slug]/sprava/katalog/polotovary/[id]/page.tsx` (`id = 'novy'` creates).
- `app/[slug]/sprava/katalog/vyrobky/page.tsx`, `app/[slug]/sprava/katalog/vyrobky/[id]/page.tsx` (`'novy'` creates).
- `app/[slug]/sprava/katalog/layout.tsx`: `RequireRole roles={['OWNER']}` and tabs Suroviny / Polotovary / Výrobky.
- `components/layout/nav.ts`: add "Katalog" (OWNER).
- `e2e/catalog.spec.ts`.

**Instructions:**
1. **Money inputs** are text inputs in Kč with a comma ("287,50"), converted with `parseCzk`. An invalid value shows "Zadejte částku ve tvaru 12,50.".
2. **Ingredients table:** Kód, Název, Jednotka, Balení, Cena balení, Cena za jednotku (per kg, l or ks), Pojistná zásoba, Alergeny, Nakupuje se, Aktivní.
   - "Nová surovina" and the row "Upravit" open `IngredientForm` in a Dialog: allergens as 14 checkboxes with names; the unit is disabled when editing.
   - "Změnit cenu" opens `PriceChangeDialog` ("Nová cena balení", "Platí od", default today) and shows the history.
3. **Intermediate editor:** Kód, Název, Druh (Těsto, Náplň, Posyp, Kvas), Výtěžnost (g), Hnětač (select of MIXER resources from `/operations` or "Bez hnětače"), Aktivní, plus `RecipeLinesEditor`.
   - `RecipeLinesEditor` rows: Typ (Surovina / Polotovar), Složka (select filtered by type), Množství (number with the unit: g, ml or ks), remove; and "Přidat řádek".
   - Validation errors from the API are listed.
4. **Product editor:**
   - sections "Základní údaje", "Výroba", "Prodej", "Receptura" and "Výchozí plán pro pult", with all B3.3 fields in Czech;
   - DPH select 0 %, 12 % and 21 %;
   - `DefaultsGrid`: rows Po–So and the columns of the selected waves;
   - read-only "Alergeny" and "Materiálové náklady na kus" from the saved DTO.
5. **`catalog.spec.ts`:**
   1. `majitel@` → Katalog → Suroviny → "Máslo 82 %" → "Změnit cenu" → 1150,00 → save → the row shows "1 150,00 Kč".
   2. "Nová surovina": code `TEST_MOUKA`, name "Testovací mouka", unit g, pack 25000, price 300,00, allergen 1 → save → the row exists.
   3. Výrobky → "Loupák" → change the description to "Test popisu" → save → "Uloženo"; "Alergeny" shows "1, 3, 7".
   4. Polotovary → "Těsto bílé (rohlíkové)" → the lines contain "Mouka pšeničná hladká světlá T530".

**Acceptance:**
- web typecheck and build → exit 0.
- `pnpm test:e2e` → full suite passes.

**Out of scope:** CSV import UI.

---

### E31 – Web: operations settings and standing orders

**Goal:** the owner operations page (settings, calendar, shifts, waves and slots, machines) and the standing orders page for staff.

**Depends on:** E30, E20, E14.

**Files** (under `apps/web/src/`):
- `lib/queries/operations.ts`, `lib/queries/standing-orders.ts`.
- `components/operations/`: `SettingsForm.tsx`, `CalendarTab.tsx`, `ShiftsTab.tsx`, `WavesSlotsTab.tsx`, `MachinesTab.tsx`.
- `components/standing/`: `StandingOrderForm.tsx`, `ConflictsPanel.tsx`.
- `app/[slug]/sprava/provoz/page.tsx` (`RequireRole OWNER`), `app/[slug]/sprava/stale-objednavky/page.tsx`.
- `components/layout/nav.ts`: add "Stálé objednávky" (OWNER, STAFF) and "Provoz" (OWNER).
- `e2e/operations.spec.ts`.

**Instructions:**
1. **Times** are `<input type="time">` values converted with `parseMinute` / `formatMinute`. **Permille** values are shown as percentages with 1 decimal.
2. **"Nastavení"** groups:
   - Otevírací doba;
   - Uzávěrky (Uzávěrka plánu, Připomínka objednávky, Termín objednávky);
   - Příprava den předem (okno);
   - Rezervace (horizonty, limity, lhůta na dnešek, nevyzvednutí);
   - Plánování (pojistka pultu %, efektivita práce %, cílová marže %);
   - Dodavatel a kontakt.

   Saving calls `PUT /settings`.
3. **"Kalendář":**
   - "Zavřené dny v příštích 60 dnech" from `/calendar`, with labels "Neděle", "Svátek – <name>" and "Výjimka – <note>";
   - the form "Přidat výjimku" (Datum, Otevřeno / Zavřeno, Poznámka);
   - the exceptions list with "Odebrat".
4. **"Směny":** an editable table (Den, Od, Do, Počet pekařů), "Přidat směnu", "Uložit směny".
5. **"Vlny a okna":** waves (Název, Začátek přípravy těsta, Start pece, Hotovo) with a save per row; slots (Od, Do) with one save.
6. **"Stroje":** resources of kind MIXER, OVEN, FRYER and LABOR (Název, Kapacita, Cyklus, Efektivita %) and bake programs (Název, Pec, Cyklus).
7. **Standing orders page** (heading "Stálé objednávky"):
   - a table with Zákazník, Okno, Dny ("Po, Út, St"), Platnost, Položky, Aktivní;
   - "Nová stálá objednávka" and "Upravit" open `StandingOrderForm` in a Dialog: CustomerPicker from E26, Výdejní okno, weekday checkboxes Po–So, Platí od / do, lines, Poznámka, Aktivní;
   - after saving, refetch the conflicts;
   - `ConflictsPanel` shows unresolved conflicts (date, customer, message) with "Vyřešeno".
8. **`operations.spec.ts`:**
   1. `majitel@` → Provoz → Kalendář → add a closed exception `2026-12-10` "Sanitární den" → the list shows "Výjimka – Sanitární den". The public catalog (`/kosile`) has no "čt 10. 12." button. Remove the exception.
   2. Provoz → Nastavení → Uzávěrka plánu 15:30 → save → `/kosile/pravidla` contains "15:30" → set it back to 16:00.
   3. `prodavacka@` → Stálé objednávky → new: "Martin Dvořák", 7:00–9:00, Po and St, Croissant máslový 2 → save → the conflicts panel shows "po 7. 12." with "Croissant máslový" → "Vyřešeno" → it disappears.

**Acceptance:**
- web typecheck and build → exit 0.
- `pnpm test:e2e` → full suite passes.

**Out of scope:** user management (accounts come from the seed).

---

### E32 – Web: owner dashboard, costing and e-mail outbox

**Goal:** the dashboard (B12), the costs and prices page and the outbox page.

**Depends on:** E31, E23.

**Files** (under `apps/web/src/`):
- `lib/queries/dashboard.ts`, `lib/queries/costing.ts`, `lib/queries/emails.ts`.
- `components/dashboard/`: `TodayCard.tsx`, `TomorrowCard.tsx`, `OrderCard.tsx`, `LowStockCard.tsx`, `PricingCard.tsx`, `AlertsCard.tsx`, `ChannelsChart.tsx`.
- `app/[slug]/sprava/page.tsx`: the OWNER sees the dashboard; the STAFF and BAKER redirects stay.
- `app/[slug]/sprava/naklady/page.tsx` (`RequireRole OWNER`), `app/[slug]/sprava/emaily/page.tsx` (OWNER, STAFF).
- `components/layout/nav.ts`: add "Náklady a ceny" (OWNER) and "E-maily" (OWNER, STAFF).
- `e2e/owner.spec.ts`.

**Instructions:**
1. **Dashboard** (heading "Přehled") cards:
   - **"Dnes"**: per slot n rezervací, vydáno m, ks; link "Výdej".
   - **"Zítra – <date>"**: plan state, usage bars from E28 and the warning count; link "Výroba".
   - **"Objednávka surovin"**: status, total, "Do termínu zbývá <h> h <m> min" or "Odesláno"; link to the detail.
   - **"Sklad pod pojistnou zásobou"**: list; link "Sklad".
   - **"Ceny pod cílovou marží"**: count and top 5 with margin % and the recommended price; link "Náklady a ceny".
   - **"Upozornění"**: conflicts, pending link requests and late orders, each with a link.
   - **"Rezervace podle kanálu"**: `ChannelsChart`, 12 vertical stacked CSS bars (Online, Telefon, Stálá) with a legend and week labels "<d. m.>".
2. **Costs page** (heading "Náklady a ceny"). Tabs:
   - **"Režie":** a month select (current month and the 5 previous ones) and 6 Kč inputs (Mzdy včetně odvodů, Kalkulační mzda majitele, Energie, Leasing, Nájem, Ostatní), then "Uložit".
   - **"Kalkulace":**
     - a rates card: "Sazby z měsíce <month>: práce <x> Kč/min, provoz <y> Kč/min", or the `message` when unavailable;
     - a table with Výrobek, Cena, Materiál, Práce, Provoz, Neprodáno, Náklad/ks, Marže (badge "Pod cílem" tone bad), Doporučená cena and the action "Použít" (confirm "Změnit cenu z X na Y?").
   - **"Simulace":** Surovina select, "Nová cena balení" (Kč), "Spočítat"; then a table of the products whose material changed: Výrobek, Marže nyní → po změně, Doporučená cena nyní → po změně.
3. **E-mails page** (heading "Odeslané e-maily"): a table Čas, Komu, Předmět, Druh, Stav ("Zachyceno (demo)" for outbox, "Odesláno" for SMTP); a row click opens the body in a `<pre>`.
4. **`owner.spec.ts`:**
   1. `majitel@` → Přehled shows "Dnes", "Objednávka surovin" and "Sklad pod pojistnou zásobou".
   2. Náklady a ceny → Kalkulace → the table has "Rohlík tukový" and at least one "Pod cílem".
   3. Simulace: "Máslo 82 %" → 1300,00 → Spočítat → the row "Croissant máslový" is visible.
   4. Create a phone reservation for "Eva Svobodová" through `page.request.post('/api/t/kosile/reservations', …)` (find the ids through the API first). Then E-maily shows a subject starting with "Potvrzení rezervace".

**Acceptance:**
- web typecheck and build → exit 0.
- `pnpm test:e2e` → full suite passes.

**Out of scope:** charts libraries, export of reports.

---

### E33 – Demo simulation and demo mode

**Goal:** the 90-day history simulation (B17.3), the plausibility checks (B17.4), determinism (B17.5), the demo reset (endpoint, nightly job, CLI) and the demo banner with the reset button.

**Depends on:** E32.

**Files:**
- `apps/api/src/seed/simulation/`:
  - `prng.ts`: `mulberry32(seed)` returns `() => number` in [0, 1); `pick`, `weightedPick`, `intBetween`, `normal` (Box–Muller).
  - `params.ts`: zod schema for `simulation.json` and `loadSimulationParams()`.
  - `retail-customers.ts`, `events.ts`.
  - `simulate-demo.ts`: `simulateDemo(app: Pick<INestApplicationContext, 'get'>, now: Date, opts?: { historyDays?: number; futureDays?: number; checks?: boolean }): Promise<{ fingerprint; checks }>`. `DemoService` passes its `ModuleRef`. The last step of every successful run inserts a `demo_resets` row with `finished_at = now`, so the nightly job does not reset a freshly seeded demo again.
  - `stories.ts`, `plausibility.ts`, `fingerprint.ts`.
- `apps/api/src/seed/cli.ts`: add the following commands. They create the context with `NestFactory.createApplicationContext(AppModule)` after setting `process.env.JOBS_ENABLED = 'false'`; import `AppModule` dynamically after setting the env.
  - `demo`: `DATABASE_URL`, then runs migrations and `simulateDemo(now)` with checks.
  - `demo-e2e`: `DATABASE_URL_E2E`, `resetDatabase`, then `simulateDemo` with checks.
  - `demo-if-empty`: runs `demo` only when the `tenants` table is empty.
- `apps/api/package.json` scripts:
  - `"seed:demo": "pnpm build && node --env-file-if-exists=../../.env dist/seed/cli.js demo"`;
  - `"seed:demo:e2e": "pnpm build && CLOCK_FIXED_NOW=2026-12-01T09:30:00+01:00 node --env-file-if-exists=../../.env dist/seed/cli.js demo-e2e"`.
- `apps/api/src/demo/`:
  - `demo.module.ts`;
  - `demo.service.ts`: an in-memory status `{ running, lastFinishedAt, lastError }`; `startReset()` runs `simulateDemo(moduleRef, clock.now())` in the background, one at a time;
  - `demo.controller.ts`: `POST /t/:slug/demo/reset` (OWNER, 404 when `DEMO_MODE` is false) and `GET /t/:slug/demo/reset-status`.
- `apps/api/src/jobs/jobs.service.ts`: add B6.8 item 6. It runs when `DEMO_MODE`, `nowMinute ≥ 120` and no `demo_resets` row has a `finished_at` on today's business date.
- `apps/api/test/simulation.spec.ts`.
- `apps/web/src/components/layout/DemoBanner.tsx`:
  - shown in both layouts when `meta.demoMode`;
  - text "Demo – fiktivní data. Data se každou noc ve 2:00 obnovují.";
  - in the admin layout for OWNER, the button "Obnovit demo" (confirm: "Všechna data se přegenerují a všichni budou odhlášeni. Trvá to několik minut.");
  - while running it shows "Demo se obnovuje…" and polls `/demo/reset-status` every 5 s; when finished it redirects to `/<slug>/prihlaseni`.

**Instructions:**
1. **Event order and execution** follow B17.3 exactly. Use only service methods for business actions. For example, cancelling uses `ReservationsService.cancelByCustomer` or `changeStatus`; picking up uses `changeStatus` with the STAFF user id.
2. **PRNG usage:** use one generator instance for the whole run, consumed in a fixed order. First generate all customers, then the day events and requests in ascending date, each in a fixed order, including the pre-generated walk-in demand. Event execution never consumes the generator; per-reservation decisions use `mulberry32(randomSeed ^ number)` (B17.3).
3. **Performance:** load the plan context once per simulated day where possible (pass caches through optional parameters), but never change business rules. A full 90-day run must finish within 20 minutes on this machine.
4. **`simulation.spec.ts`** (Jest timeout 15 min for this file):
   - (a) `simulateDemo(app, new Date('2026-12-01T09:30:00+01:00'), { historyDays: 21, futureDays: 7, checks: false })` twice → identical fingerprints;
   - (b) after a run: reservations exist for 12-02, `plan_items` exist for past dates, purchase orders for past dates are RECEIVED, and closures are submitted for past open dates;
   - (c) the stories: MAK stock < safety, the customer `zakaznik2@` has exactly 2 NO_SHOW, and one PENDING link request.

   The test truncates the test database. That is acceptable because the files run in band and each creates its own tenants.

**Acceptance:**
- `pnpm typecheck` → exit 0.
- `pnpm test:api` → all pass.
- `pnpm seed:demo` → exit 0 and prints the plausibility table with every check P1–P7 `PASS`. If a check fails, adjust only the `tunable` keys (B17.4) and re-run.
- With the API running on the demo DB and `DEMO_MODE=true`: log in as the owner via curl, `POST /api/t/kosile/demo/reset` → 202, and `GET /demo/reset-status` → `running: true`, later `running: false` with `lastError: null`.
- `pnpm test:e2e` → full suite passes (DEMO_MODE false in e2e, no banner).

**Out of scope:** deployment.

---

### E34 – Deployment preparation (Roští.cz stack)

**Goal:** production images, the Roští compose file and a local production smoke test. The actual deployment happens after the run, outside the autopilot.

**Depends on:** E33.

**Files:**
- `.dockerignore`: `**/node_modules`, `**/dist`, `**/.next`, `.git`, `.autopilot`, `agent-memory`, `docs/screenshots`, `projekt`, `apps/web/test-results`, `apps/web/playwright-report`, `pgsql-data`, `.env`.
- `apps/api/src/db-migrate.ts`: runs `runMigrations(process.env.DATABASE_URL!)` and exits.
- `apps/api/docker-entrypoint.sh`:

```sh
#!/bin/sh
set -e
node dist/db-migrate.js
if [ "$DEMO_MODE" = "true" ]; then node dist/seed/cli.js demo-if-empty; fi
exec node --enable-source-maps dist/main.js
```

- `apps/api/Dockerfile`:
  - stage `build` from `node:24-alpine`: `corepack enable && corepack prepare pnpm@10.33.0 --activate`;
  - copy `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `tsconfig.base.json` and every workspace `package.json`;
  - `pnpm install --frozen-lockfile`;
  - copy `packages` and `apps/api`;
  - `pnpm --filter "@bakery/api..." run build`;
  - `pnpm --filter @bakery/api deploy --legacy --prod /out`;
  - final stage from `node:24-alpine`: `WORKDIR /app`, `ENV NODE_ENV=production`, `COPY --from=build /out ./`, `EXPOSE 4000`, `CMD ["sh", "docker-entrypoint.sh"]`.
- `apps/web/Dockerfile`:
  - same build preparation;
  - `ARG API_PROXY_TARGET=http://api:4000`, `ENV API_PROXY_TARGET=$API_PROXY_TARGET NEXT_TELEMETRY_DISABLED=1`;
  - copy `packages` and `apps/web`;
  - `pnpm --filter "@bakery/web^..." run build && pnpm --filter @bakery/web run build`;
  - final stage: `ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0`; copy `apps/web/.next/standalone` to `./`, `apps/web/.next/static` to `./apps/web/.next/static` and `apps/web/public` to `./apps/web/public`; `EXPOSE 3000`; `CMD ["node", "apps/web/server.js"]`.
- `docker-compose.rosti.yml`:
  - **postgres:** `postgres:17-alpine`, `restart: unless-stopped`, env user `bakery`, password `${POSTGRES_PASSWORD}`, db `bakery`, volume `./pgsql-data:/var/lib/postgresql/data`, healthcheck.
  - **api:** `image: bakery-api:latest`, `restart: unless-stopped`, `depends_on` postgres healthy, and env:
    - `DATABASE_URL=postgres://bakery:${POSTGRES_PASSWORD}@postgres:5432/bakery`;
    - `API_PORT=4000`, `SESSION_COOKIE_SECURE=${SESSION_COOKIE_SECURE:-true}`, `MAIL_TRANSPORT=outbox`;
    - `JOBS_ENABLED=true`, `DEMO_MODE=true`, `RATE_LIMIT_ENABLED=true`.
  - **web:** `image: bakery-web:latest`, `restart: unless-stopped`, `depends_on: [api]`, `ports: ["${HOST_PORT:-80}:3000"]`.
- `infra/rosti/docker-compose.smoke.yml`: overrides the postgres volume with the named volume `smoke-pgdata` (`smoke-pgdata:/var/lib/postgresql/data`).
- `infra/rosti/smoke.env`: `POSTGRES_PASSWORD=smoke`, `SESSION_COOKIE_SECURE=false`, `HOST_PORT=8088`.
- `infra/rosti/.env.example`: `POSTGRES_PASSWORD=<generate a strong password>` and `SESSION_COOKIE_SECURE=true`.
- `scripts/build-images.sh`: `docker build -f apps/api/Dockerfile -t bakery-api:latest . && docker build -f apps/web/Dockerfile -t bakery-web:latest .`
- `scripts/smoke-prod.sh` (bash, `set -euo pipefail`):
  1. Run `docker compose -p bakery-smoke -f docker-compose.rosti.yml -f infra/rosti/docker-compose.smoke.yml --env-file infra/rosti/smoke.env up -d`.
  2. Wait (up to 25 min, polling every 10 s) until `curl -sf localhost:8088/api/t/kosile/meta` succeeds.
  3. Check `/api/health`.
  4. Log in through `localhost:8088/api/t/kosile/auth/login` as the owner, with a cookie jar.
  5. Check that `/api/t/kosile/dashboard` returns 200.
  6. Check that the public catalog has 28 items (`jq length` or `node -e`).
  7. Always (trap) run `docker compose -p bakery-smoke … down -v`.
- `docs/deployment.md` (English): the manual deployment to a Roští stack.
  1. Create a classic (non-sleepy) stack in the admin UI.
  2. Build the images with `scripts/build-images.sh`.
  3. Transfer them: `docker save bakery-api:latest bakery-web:latest | ssh -p <port> root@<stack-host> docker load`, or via `rosticli stacks push` if it supports the monorepo build context.
  4. Paste `docker-compose.rosti.yml` into the Compose tab and create `/srv/stack/.env` from `infra/rosti/.env.example`.
  5. "Aktualizovat a spustit".
  6. The first start seeds the demo (several minutes).
  7. Check `https://<stack>.rostiapp.cz/api/health`.

  Also note: secrets only in `/srv/stack/.env`; nightly reset at 02:00; daily snapshots by Roští.

**Instructions:**
1. `apps/api/package.json` `files` must contain `dist`, `seed-data` and `docker-entrypoint.sh` (E15). The deployed `/out` must contain `seed-data/` and `node_modules/@bakery/db/drizzle/`.
2. Do not push images anywhere. Do not contact Roští.

**Acceptance:**
- `bash scripts/build-images.sh` → exit 0.
- `bash scripts/smoke-prod.sh` → exit 0 (all checks pass, containers removed).
- `docker run --rm bakery-api:latest ls seed-data node_modules/@bakery/db/drizzle` → lists the files.

**Out of scope:** the actual Roští deployment (done with the user after the code review).

---

### E35 – Handover documentation and screenshots

**Goal:** README, the demo walkthrough, the raw material for the application text, and screenshots for the review.

**Depends on:** E34.

**Files:**
- `README.md` (English):
  - what the app is and the problem it solves;
  - feature overview by role;
  - architecture (packages, apps, key decisions with one-line reasons, linking this plan);
  - local setup (0.2) and commands (A5);
  - demo accounts table (`tenant.json` users and roles, password `Kosile2026!`), noting that the data is fictional;
  - deployment (link `docs/deployment.md`);
  - the business case (link `projekt/index.md`).
- `docs/demo-guide.cs.md` (Czech; user-facing presentation material, like UI text): a 12-step walkthrough. For each step: kdo (role a účet), co ukázat (stránka, akce) a proč (který problém z `projekt/02-analyza.md` to řeší). The steps cover:
  1. telefonická rezervace;
  2. online rezervace a pravidla;
  3. výdej;
  4. plán výroby a úkoly pro pekaře;
  5. uzávěrka plánu a objednávka;
  6. příjem závozu;
  7. sklad pod pojistnou zásobou;
  8. kalkulace a doporučené ceny (zdražení másla);
  9. stálé objednávky a konflikt v pondělí;
  10. uzávěrka dne a odhad prodeje;
  11. přehled majitele;
  12. obnovení dema.
- `docs/pitch-notes.cs.md` (Czech): bullet points to help the applicant write their own "pár vět". Mark clearly at the top: "Podklady – finální text napište vlastními slovy."
- `apps/web/e2e/screenshots.spec.ts`: tagged `@screenshots`. It saves PNGs to `../../docs/screenshots/`:
  - `01-katalog-mobil.png` (390 × 844, `/kosile`);
  - `02-nova-rezervace.png`;
  - `03-vydej.png`;
  - `04-vyroba-ukoly-tablet.png` (1024 × 768);
  - `05-vyroba-casova-osa.png`;
  - `06-objednavka.png`;
  - `07-sklad.png`;
  - `08-kalkulace.png`;
  - `09-prehled.png`;
  - `10-stale-objednavky.png`.

  The other screenshots use 1366 × 900.
- `apps/web/package.json`: script `"screenshots": "pnpm --filter @bakery/api run seed:demo:e2e && SCREENSHOTS=1 playwright test --grep @screenshots"`.

**Acceptance:**
- `pnpm --filter @bakery/web run screenshots` → exit 0 and the 10 files exist in `docs/screenshots/`.
- `pnpm typecheck`, `pnpm test:unit`, `pnpm test:api` and `pnpm test:e2e` → all pass (final regression).
- Every relative link in `README.md` and `docs/*.md` points to an existing file (check with a small node script, `scripts/check-links.mjs`, added in this stage).

**Out of scope:** the application text itself (written by the user), the deployment.

---

## Part D – Consistency check of this plan

**D1 Order and dependencies.** Every stage depends only on earlier stages:

| Stage | Depends on | Provides |
|---|---|---|
| E01 | – | workspace, domain and contracts skeletons, dev Postgres |
| E02 | E01 | API skeleton, errors, Jest |
| E03 | E01 (E02 for check) | web skeleton, rewrite |
| E04 | E02 | db package, schema 1, DbModule |
| E05 | E04 | schema 2 |
| E06–E10 | E01 / previous domain stage | pure domain logic |
| E11 | E04, E06 | tenancy, auth, meta, clock business time |
| E12 | E07, E11 | recipe book loader, ingredients, intermediates |
| E13 | E12 | products, public catalog |
| E14 | E11, E06 | operations, calendar, public days |
| E15 | E13, E14 | import, seed CLI, seeded test tenant |
| E16 | E15 | customers, link requests, mail |
| E17 | E08, E09, E16 | planning core services |
| E18 | E17 | availability endpoints, reservation creation |
| E19 | E18 | reservation lifecycle, no-show function |
| E20 | E19 | standing orders |
| E21 | E10, E17 | inventory, purchase orders (hooked into closeCycle) |
| E22 | E21 | plan and closure endpoints |
| E23 | E22 | costing, dashboard, e-mail list |
| E24 | E23 | jobs |
| E25 | E03, E13, E15 | web foundation, auth pages, Playwright |
| E26 | E19, E25 | staff reservations UI |
| E27 | E26 | customer portal |
| E28 | E27, E22 | production UI |
| E29 | E28 | stock and orders UI |
| E30 | E29 | catalog UI |
| E31 | E30, E20, E14 | operations and standing orders UI |
| E32 | E31, E23 | dashboard, costing and e-mails UI |
| E33 | E32 | simulation, demo mode |
| E34 | E33 | images, compose, smoke test |
| E35 | E34 | docs, screenshots |

**D2 No forward references.**
- `closeCycle` (E17) is extended by the order proposal only in E21.
- The jobs (E24) only wire functions that exist by E23; the demo job is added in E33.
- Navigation entries are appended by the stage that creates the page.
- The `/sprava` page is extended in E26, E28 and E32.
- No endpoint is used by a web stage before the API stage that implements it.

**D3 Data that was checked before writing this plan.**
- The seed volumes and capacities (B17.1). A prototype of B4 and B6 showed that weekday plans fit, with the reserved share at 42–48 %.
- The economics with the seed overheads: material ≈ 17 % of revenue, net margin ≈ 16 %, several basic products below the target margin.
- The toolchain combinations named in A1.

**D4 Known simplifications (intentional, documented for reviewers):**
- Mixers, proofer, divider, sheeter and retarder are not capacity constraints.
- Labor is checked per day, not per hour.
- The rye starter is consumed on the production day.
- There are no lots or expiry dates.
- Reservations are paid at pickup.
- E-mails in the demo are captured in the outbox.
