# AuraFit

A free, mobile-first workout tracker. Build routines, log every set in a couple of taps, and
get clear progressive-overload suggestions for your next session.

- **Live site:** not deployed yet. See [docs/DEPLOY.md](docs/DEPLOY.md).
- **API reference:** [docs/API.md](docs/API.md)
- **Product spec and build phases:** [docs/SPEC.md](docs/SPEC.md)

## Features

- **Accounts:** sign up with email verification, log in and out, forgot, reset and change
  password. Settings for units (kg or lb), weight increment, rest time and theme. Export all
  your data, or delete your account.
- **Exercises:** a shared library of about 80 exercises (muscles, equipment, type), your own
  custom exercises, search and filters.
- **Routines:** a routine builder (sets × rep range, rest, increment, notes, reorder), and
  starter templates (Full Body, Upper/Lower, Push/Pull/Legs) to copy.
- **Live workout:** start from a routine or empty; log weight, reps, set type and RPE. Every
  set is saved to the server straight away. You see "last time" and a suggestion for each
  exercise, a rest timer, and a finish summary with new personal records.
- **Progress:** dashboard (this week, streak, sets per muscle, recent PRs), history as a list
  or calendar, per-exercise charts (estimated 1RM, best weight, volume), body-weight trend.
- **Admin:** an activity dashboard (who trains regularly, who is most active), user
  management with suspend, a read-only view of any user's progress (every view is recorded in
  that user's security log), and the shared exercise library.
- **Public pages:** landing page, privacy policy and terms.

## Tech stack

| Area     | Choice                                                                                |
| -------- | ------------------------------------------------------------------------------------- |
| Monorepo | npm workspaces, TypeScript (strict, ESM) everywhere                                   |
| Web      | Next.js (App Router), React, Tailwind CSS, shadcn/ui, TanStack Query, React Hook Form |
| API      | Express 5, Zod validation, Better Auth (HTTP-only cookie sessions), pino logs         |
| Database | PostgreSQL with Prisma                                                                |
| Shared   | `packages/shared`: Zod schemas and TypeScript types used by both apps                 |
| Email    | Printed to the console in development; Resend in production                           |
| Tests    | Vitest + Supertest (API, against a real test database), Playwright (end to end)       |

The web app forwards `/api/*` to the API (a Next.js rewrite), so the browser sees one origin
and the session cookie just works.

## Folder structure

```text
aurafit/
├── apps/
│   ├── api/                    Express API
│   │   ├── prisma/             schema.prisma, migrations/, seed.ts, seed-data/
│   │   ├── src/
│   │   │   ├── routes/         URL → middleware → controller
│   │   │   ├── middleware/     auth, validation, errors, request logging
│   │   │   ├── controllers/    thin: read the request, call a service, send the response
│   │   │   ├── services/       business logic and database queries
│   │   │   ├── lib/            Better Auth, Prisma client, email, logger
│   │   │   ├── config/env.ts   environment variables, validated at startup
│   │   │   └── scripts/        set-role.ts (make an account an admin)
│   │   ├── tests/              API tests
│   │   └── Dockerfile
│   └── web/                    Next.js app
│       ├── app/                pages: (marketing), (auth), (app) incl. admin
│       ├── components/         UI pieces (ui/ is shadcn/ui)
│       ├── hooks/              TanStack Query hooks
│       ├── lib/api/            every API call lives here
│       ├── e2e/                Playwright tests
│       └── Dockerfile
├── packages/shared/            Zod schemas + types shared by web and API
├── docs/                       SPEC.md, API.md, DEPLOY.md
├── docker-compose.yml          PostgreSQL for local development
└── docker-compose.prod.yml     the whole app in production mode
```

## Local setup (step by step)

You need:

- **Node.js 22.12 or newer** (`node -v` to check; install from [nodejs.org](https://nodejs.org)).
- **Docker Desktop** (for the database), running.
- **Git.**

1. Get the code and install everything:

   ```bash
   git clone <this repository's URL> aurafit
   cd aurafit
   npm install
   ```

2. Start the database (PostgreSQL in Docker):

   ```bash
   docker compose up -d db
   ```

   Port 5432 already in use? Copy `.env.example` to `.env` and change `POSTGRES_PORT`
   (and the port in `DATABASE_URL` in the next step).

3. Create the API's settings file:

   ```bash
   cp apps/api/.env.example apps/api/.env
   ```

   Open `apps/api/.env` and fill in:
   - `BETTER_AUTH_SECRET`: paste the output of `openssl rand -base64 32`.
   - `DEMO_USER_PASSWORD` (optional): a password (10+ characters) to log in as the demo user.
   - `DEMO_ADMIN_PASSWORD` (optional): the same, for the demo admin.

   The web app works without a settings file. To change where it finds the API, copy
   `apps/web/.env.example` to `apps/web/.env.local`.

4. Create the tables and add the starting data:

   ```bash
   npm run db:migrate
   npm run db:seed
   ```

   The seed adds the exercise library, starter routines, and DEMO accounts with six weeks
   of made-up workouts: `demo@aurafit.local`, `admin@aurafit.local` (an admin), and a few
   more that only fill the admin dashboard.

5. Start everything:

   ```bash
   npm run dev
   ```

   Open <http://localhost:3000>. The API runs on <http://localhost:4000>
   (health check: <http://localhost:4000/api/v1/health>).

6. Sign up with any email. In development no email is sent: the verification link is
   printed in the terminal running `npm run dev`. Click it (or paste it into the browser).

**Make yourself an admin:** `npm run user:role -- you@example.com ADMIN`
(the account must exist and be verified). `USER` turns it back.

## Environment variables

### API (`apps/api/.env`)

| Variable              | Required      | Default                            | What it is                                                               |
| --------------------- | ------------- | ---------------------------------- | ------------------------------------------------------------------------ |
| `DATABASE_URL`        | yes           |                                    | PostgreSQL connection URL                                                |
| `BETTER_AUTH_SECRET`  | yes           |                                    | 32+ random characters; signs sessions and tokens                         |
| `FRONTEND_URL`        | yes           |                                    | The web app's address; the only origin CORS allows, used in email links  |
| `NODE_ENV`            | no            | `development`                      | `development`, `test` or `production`                                    |
| `PORT`                | no            | `4000`                             | API port                                                                 |
| `LOG_LEVEL`           | no            | `info`                             | `fatal` … `trace`, or `silent`                                           |
| `TRUST_PROXY`         | no            | `loopback`                         | Which proxies may set the client IP: `loopback`, a hop count like `2`, … |
| `RESEND_API_KEY`      | in production |                                    | Resend key for sending email                                             |
| `EMAIL_FROM`          | no            | `AuraFit <no-reply@aurafit.local>` | Sender; must be on your Resend-verified domain in production             |
| `EMAIL_TRANSPORT`     | no            | automatic                          | `console` prints emails instead of sending (local production runs only)  |
| `TEST_DATABASE_URL`   | no            | `DATABASE_URL` + `_test`           | Database for `npm test` (must end in `_test`)                            |
| `DEMO_USER_PASSWORD`  | no            |                                    | Seed only, development only: password for `demo@aurafit.local`           |
| `DEMO_ADMIN_PASSWORD` | no            |                                    | Seed only, development only: password for `admin@aurafit.local`          |

The API checks these when it starts and stops with one clear list of everything that is
missing or wrong.

### Web (`apps/web/.env.local`)

| Variable               | Default                 | What it is                                                             |
| ---------------------- | ----------------------- | ---------------------------------------------------------------------- |
| `API_URL`              | `http://localhost:4000` | Where `/api/*` is forwarded. Server-side only. Fixed at build time.    |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` | The public address, for metadata and the sitemap. Fixed at build time. |

### Docker database (`.env`, optional)

`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT` for
`docker-compose.yml`. The defaults match `apps/api/.env.example`. Local values only.

## Database commands

| Command                                      | What it does                                                             |
| -------------------------------------------- | ------------------------------------------------------------------------ |
| `npm run db:migrate`                         | Apply migrations; after editing `schema.prisma`, creates a new one       |
| `npm run db:seed`                            | Add the library, templates and DEMO data (safe to run again)             |
| `npm run db:studio`                          | Browse the data in Prisma Studio                                         |
| `npm run db:reset`                           | **Deletes all local data**, re-applies migrations and seeds              |
| `npm run db:generate`                        | Regenerate the Prisma client                                             |
| `npm run db:release`                         | Production release step: `migrate deploy` + library seed (needs a build) |
| `npm run user:role -- <email> <ADMIN\|USER>` | Change an account's role                                                 |

## Tests and checks

```bash
npm run typecheck     # TypeScript, all packages
npm run lint          # ESLint
npm run format:check  # Prettier (npm run format fixes it)
npm test              # API tests; needs the database running (uses a separate *_test database)
npm run test:e2e      # Playwright, against the real app
```

The end-to-end tests need the database running and seeded, and use your installed Google
Chrome (set `PW_CHANNEL=chromium` after `npx playwright install chromium` to use Playwright's
own). They start `npm run dev` if it is not already running.

## Production build

Without Docker:

```bash
npm run build                      # shared, API, web
npm run db:release                 # with production values in apps/api/.env
npm start                          # API on :4000 and web on :3000
```

With Docker (the whole app in production mode, as it would run on a server):

```bash
cp .env.prod.example .env.prod     # fill in POSTGRES_PASSWORD (twice), BETTER_AUTH_SECRET
docker compose -f docker-compose.prod.yml up --build
```

Then open <http://localhost:3000>. The containers are: `db` (PostgreSQL), `migrate` (runs
`prisma migrate deploy` and the library seed, then exits), `api` and `web`. Only `web` has a
port open. With `EMAIL_TRANSPORT=console` (the example's default) emails are printed in
`docker compose -f docker-compose.prod.yml logs -f api` instead of sent. Production cookies
are marked `Secure`: Chrome and Firefox accept them on `http://localhost`; Safari may not, so
use one of those to try it.

Stop it with `docker compose -f docker-compose.prod.yml down` (add `-v` to also delete its
database).

## Deployment

Step by step in [docs/DEPLOY.md](docs/DEPLOY.md): web on Vercel, API on Railway or Render,
PostgreSQL on Neon, email with Resend, a custom domain, and the production checklist to finish
before anyone else signs up.
