# AuraFit Build Guide for Claude Code

Dec 9, 2026 · @utsho

## How to use this guide

Give Claude Code one phase at a time. Check that the phase works, save it with git, and only then start the next phase. Do not paste the whole project in one message. Long, all-at-once prompts are where AI coding tools cut corners and leave broken features behind.

**One-time setup**

1. Install Node.js (LTS version), Git, Docker Desktop, and Claude Code.
2. Create an empty folder called `aurafit` and open it in Claude Code.
3. Export this doc as Markdown, rename it `SPEC.md`, and put it in `aurafit/docs/SPEC.md`. Claude Code reads it when a prompt says "see docs/SPEC.md".
4. Paste the **Phase 0** prompt from the "Phase prompts" section. Phase 0 creates the `CLAUDE.md` file from the section of that name. Claude Code reads `CLAUDE.md` automatically at the start of every session, so the rules in it always apply.

**The loop for every phase**

1. Start a fresh conversation in Claude Code (type `/clear`). A clean context gives better results than one very long chat.
2. Paste the phase prompt. For big phases, ask it to **plan first** and show you the plan before writing code.
3. Let it work. It will run commands; allow them when they look reasonable (installing packages, running tests, running the app).
4. Check the **Done when** list at the end of the prompt yourself. Open the app, click around, try the feature.
5. If something is wrong, describe what you saw in plain words, plus any error text. Use the "Fix prompt" in the Troubleshooting section.
6. When it works, ask Claude Code: *"Commit this phase to git with a clear message."* Git commits are your save points; if a later phase breaks everything, you can go back.

**Expect** about 13 phases. Phases 5 and 9 (workout logging) are the heart of the app, so spend the most testing time there.

## What AuraFit is

AuraFit is a public workout tracker. Anyone can sign up, build their own routines, log every set in the gym from their phone, and get clear progressive-overload suggestions for the next session.

**The core loop a user repeats every gym day:**

1. Open the app and start today's routine (for example "Push Day").
2. For each exercise, see what they did last time and what the app suggests today (for example "Last: 60 kg × 10, 10, 9 → Today: 60 kg, aim for 10, 10, 10").
3. Log each set with two taps, with a rest timer running between sets.
4. Finish the workout and see a summary: total volume, new personal records, and time spent.
5. Over weeks, watch strength charts go up.

If this loop is fast and pleasant on a phone, the app succeeds. Everything else is secondary.

**Who it is for:** people who lift weights in a gym or at home, from beginners following a template to experienced lifters writing their own programs.

**Changes from the original spec**

The original document described software for gym owners: receptionists, payments, receipts, memberships and check-ins. That is a different product, sold to businesses. AuraFit is now a tracker for individuals, so those parts are removed. The engineering rules from the original spec stay, because they were good: separate Express API, Prisma and PostgreSQL, Zod validation, central error handling, secure cookies, pagination, transactions, tests, and Docker.

| Original spec part | Decision | Why |
| --- | --- | --- |
| Members, staff, receptionist, super admin roles | Replaced by USER and ADMIN | Users manage their own data; an admin only manages the shared exercise library and abusive accounts. |
| Memberships, plans, renewals, payments, receipts | Removed | A personal tracker does not sell gym memberships. A paid "Pro" plan can come much later. |
| Attendance and check-in | Replaced by workout history and streaks | A completed workout is the user's attendance. |
| Trainers assigning plans to members | Moved to "Later" (Coach mode) | Useful, but only after the solo experience is excellent. |
| Workout plans made by trainers | Replaced by routines users build themselves | This is what you described wanting. |
| Exercise library | Kept and expanded | Shared library plus each user's own custom exercises. |
| Admin dashboard, revenue reports | Replaced by the user's own progress dashboard | The person who needs charts is the lifter. |
| Audit log | Reduced to a security log | Record logins, password changes, and account deletion; not every workout edit. |
| Soft delete for everything | Kept for routines and exercises; account deletion is real deletion | Public users have a right to delete their personal data. |
| Missing: progressive overload | Added as a core feature | It is the main reason people pick a tracker. |
| Missing: mobile-first logging | Added | Lifters log on their phone between sets. |
| Missing: email verification, privacy policy, data export | Added | Required for any public sign-up website. |

## Features

Version 1 (the MVP, or "minimum viable product") is what gets built in phases 0–12. Launch it, use it yourself for a few weeks, and then pick from "Later". Building everything at once is the most common reason hobby projects never finish.

**Version 1 (build now)**

| Area | Feature | What it means |
| --- | --- | --- |
| Account | Sign up, email verification, log in, log out | Standard secure accounts with email and password. |
| Account | Forgot / reset / change password | Reset link sent by email, expires after 1 hour. |
| Account | Settings | Units (kg or lb), default weight increment, default rest time, theme (light or dark). |
| Account | Export my data, delete my account | Download all workouts as CSV/JSON; deleting removes everything. |
| Exercises | Shared exercise library | About 80 common exercises, each with primary and secondary muscles, equipment, and type. |
| Exercises | Custom exercises | Users add their own; only they can see them. |
| Exercises | Search and filter | By name, muscle group, equipment. |
| Routines | Routine builder | Name a routine, add exercises, set sets × rep range, rest time, weight increment, notes. Reorder by drag or up/down buttons. |
| Routines | Starter templates | Ready-made Full Body, Upper/Lower, and Push/Pull/Legs routines the user can copy and edit. |
| Workouts | Start workout | From a routine, or an empty workout where exercises are added on the fly. |
| Workouts | Set logging | Weight, reps, set type (warm-up, working, drop set), optional RPE (effort 1–10). Saved to the server after every set, so nothing is lost if the phone dies. |
| Workouts | "Last time" and suggestion | Shown on every exercise card, from the progressive-overload engine. |
| Workouts | Rest timer | Starts automatically after a set; vibrates or beeps when done. |
| Workouts | Finish summary | Duration, total volume, sets done, new personal records. |
| Progress | Workout history | List and calendar view of past workouts; open, edit, or delete one. |
| Progress | Exercise progress page | Charts of estimated 1-rep max, best weight, and volume over time; all PRs for that exercise. |
| Progress | Dashboard | Workouts this week, current streak, weekly sets per muscle group, recent PRs. |
| Progress | Body weight log | Enter body weight; see a trend chart. |
| Public site | Landing page, privacy policy, terms | Honest marketing page with no fake numbers or fake reviews. |
| Admin | Admin panel | Manage the shared exercise library; suspend abusive accounts. |

**Later (after launch)**

- Installable app on the phone home screen (PWA) and offline logging that syncs later.
- Share a routine by public link; other users copy it into their account.
- Ready-made multi-week programs (for example a 12-week beginner program) with automatic weekly changes.
- Plate calculator (which plates to put on the bar) and warm-up set calculator.
- Supersets and circuits.
- Body measurements (waist, arms) and progress photos.
- Sign in with Google.
- Coach mode: a coach invites clients, assigns routines, and sees their logs.
- Paid Pro plan, only if people actually use the free version.

**Not doing**

- Gym membership, payment, and receptionist features. That is a separate business product.
- Calorie and food tracking. It is a huge separate problem, and good apps already exist.
- Social feed, likes, and comments. Moderation is hard and slows the build.
- AI-generated workout plans in version 1. The rule-based suggestions are predictable and safe; AI can come later.

## Progressive overload rules

AuraFit uses **double progression**: first add reps inside a rep range, then add weight and drop back to the bottom of the range. The method is simple, safe for beginners, and easy to explain on screen. The suggestion is always a suggestion; the user can type any number.

**Inputs per routine exercise:** target sets (e.g. 3), rep range (e.g. 8–12), weight increment (default 2.5 kg for barbell lifts, 2 kg for dumbbells, 1.25 kg for small isolation lifts; user-editable), and rest time.

**Rules for weight-and-reps exercises** (only *working* sets count; warm-ups are ignored):

1. **No history:** suggest the bottom of the rep range and no weight; the user picks a starting weight.
2. **Every working set reached the top of the range** at the same weight: suggest weight + increment, reps at the bottom of the range. Label: "Increase weight."
3. **Every working set reached at least the bottom of the range,** but not all hit the top: keep the weight, aim for 1 more rep on the sets that were below the top. Label: "Add a rep."
4. **Any working set fell below the bottom of the range:** keep the weight. Label: "Repeat."
5. **Rule 4 happened in each of the last 2 sessions** for this exercise: suggest weight × 0.9, rounded to the nearest increment. Label: "Deload 10%."
6. **If the user logged RPE 10 on the last set** in rule 2, still suggest the increase, with the note "Last set was max effort."

**Other exercise types**

- **Bodyweight (push-ups, pull-ups):** progress reps; after the top of the range is hit on all sets, suggest adding weight (a belt or vest) or moving to a harder variation.
- **Timed (plank):** add 5 seconds per set when all sets reach the target time.
- **Cardio (distance and time):** no suggestion in version 1; show last time only.

**Estimated 1-rep max (e1RM).** A single number for strength, so sets with different reps can be compared on one chart. AuraFit uses the Epley formula, only for sets of 1–12 reps (it gets unreliable above that):

```latex
e1RM = w \times \left(1 + \frac{r}{30}\right)
```

Here w is the weight and r is the reps. Example: 100 kg × 5 reps gives 100 × (1 + 5 ÷ 30) ≈ 116.7 kg.

**Personal records (PRs)** checked after every completed working set:

- Heaviest weight lifted for the exercise.
- Best e1RM.
- Most reps at a given weight.
- Best single-set volume (weight × reps).

**Weekly volume per muscle.** Count *hard working sets* per muscle group per week. A set counts 1 for each primary muscle and 0.5 for each secondary muscle. Many lifters aim for roughly 10–20 sets per muscle per week; show the number without telling the user they are doing it wrong.

**Storage rule.** Store every weight in kilograms as a decimal in the database. Convert to pounds only for display and input. This prevents rounding errors when a user switches units.

## Tech stack and key decisions

The stack from the original spec stays. Six decisions were added to make it safer and simpler for a public app built by one person with Claude Code.

| Layer | Choice | Reason |
| --- | --- | --- |
| Repository | One repo with npm workspaces: `apps/web`, `apps/api`, `packages/shared` | One place for everything; frontend and backend share the same Zod schemas and types. |
| Frontend | Next.js (App Router), React, TypeScript, Tailwind CSS | As in the original spec. |
| UI components | shadcn/ui (built on Radix) + Lucide icons | Accessible buttons, dialogs, and menus out of the box; the code lives in your repo, so it can be restyled freely. |
| Forms and data | React Hook Form + Zod; TanStack Query | Typed forms; caching and instant updates while logging sets. |
| Charts | Recharts | Simple, enough for line and bar charts. |
| Backend | Node.js, Express 5, TypeScript (strict, ESM) | As in the original spec. Express 5 catches async errors by itself. |
| Database | PostgreSQL + Prisma ORM with migrations | As in the original spec. |
| Authentication | Better Auth library, email + password, sessions in HTTP-only cookies | Writing login security from scratch is where beginners get hacked. A maintained library handles hashing, sessions, email verification, password reset, and rate limits. |
| Same-origin API | Next.js forwards `/api/*` requests to Express (rewrites) | The browser talks to one domain, so cookies work without cross-site problems and CORS stays strict. |
| Email | Resend (or any SMTP provider) | Sends verification and password-reset emails. In development, emails print to the console. |
| Testing | Vitest + Supertest (API); Playwright (a few end-to-end flows) | Covers the progression engine, permissions, and the workout flow. |
| Logging | pino | Structured logs that never include passwords or tokens. |
| Local setup | Docker Compose for PostgreSQL | One command to start a database. |

**Decisions worth knowing**

- **Mobile-first.** Design every screen for a phone held in one hand first, then widen for desktop. The workout screen has large buttons (at least 44 px tall) and works with sweaty thumbs.
- **Save every set immediately.** The workout in progress lives on the server, not only in the browser. A refresh or a dead battery never loses a workout.
- **History never changes when routines change.** Each logged exercise stores a copy of the targets it was done with. Editing or deleting a routine later does not rewrite past workouts.
- **Every query is scoped to the logged-in user.** User A can never read or change User B's routines or workouts, even by guessing an ID. This is the most important security rule in the app.
- **IDs are random (cuid/UUID),** not 1, 2, 3, so URLs do not reveal how many users exist.

## Data model

The database has four groups of tables: accounts, the exercise library, routines (the plan), and workouts (what actually happened). Claude Code writes the exact Prisma schema in Phase 1; this table is the design it must follow.

| Table | Key fields | Relationships and rules |
| --- | --- | --- |
| User | id, name, email (unique), emailVerified, role (USER / ADMIN), status (ACTIVE / SUSPENDED), createdAt | Auth tables (Session, Account, Verification) come from Better Auth. Deleting a user deletes all their data (cascade). |
| UserSettings | userId (unique), unit (KG / LB), defaultIncrementKg, defaultRestSeconds, theme | One per user. |
| MuscleGroup | id, name (unique), e.g. Chest, Back, Quads | Fixed list, seeded. |
| Exercise | id, name, type (WEIGHT\_REPS / BODYWEIGHT\_REPS / DURATION / DISTANCE\_TIME), equipment, instructions, ownerId (null = shared), archivedAt | Shared exercises have no owner; custom ones belong to a user. Unique on (ownerId, name). Archived, not deleted, once used in a workout. |
| ExerciseMuscle | exerciseId, muscleGroupId, role (PRIMARY / SECONDARY) | Join table; one exercise works many muscles. |
| Routine | id, userId, name, notes, position, archivedAt, createdAt, updatedAt | Belongs to one user. Index on userId. |
| RoutineExercise | id, routineId, exerciseId, position, targetSets, repMin, repMax, incrementKg, restSeconds, notes | Ordered list inside a routine. Rule: repMin ≤ repMax. |
| Workout | id, userId, routineId (nullable), name, status (IN\_PROGRESS / COMPLETED / DISCARDED), startedAt, finishedAt, notes | At most one IN\_PROGRESS workout per user. Index on (userId, startedAt). Routine link set to null if the routine is removed. |
| WorkoutExercise | id, workoutId, exerciseId, position, targetSnapshot (sets, rep range, increment, rest), notes | The snapshot keeps history correct after routine edits. |
| SetLog | id, workoutExerciseId, position, setType (WARMUP / WORKING / DROP), weightKg (decimal), reps, durationSeconds, distanceMeters, rpe, completedAt | Values checked by Zod: reps 0–999, weightKg 0–1000, rpe 1–10. |
| PersonalRecord | id, userId, exerciseId, type (MAX\_WEIGHT / E1RM / MAX\_REPS\_AT\_WEIGHT / SET\_VOLUME), value, setLogId, achievedAt | Recalculated when a set is edited or deleted. Index on (userId, exerciseId). |
| BodyWeightEntry | id, userId, date, weightKg | Unique on (userId, date). |
| SecurityEvent | id, userId, type (LOGIN, LOGIN\_FAILED, PASSWORD\_CHANGED, ACCOUNT\_DELETED, ROLE\_CHANGED), ip, createdAt | Never stores passwords or tokens. |

The chain to remember: **Routine → RoutineExercise** is the plan; **Workout → WorkoutExercise → SetLog** is what happened; both point to **Exercise**.

## CLAUDE.md file

This file goes in the root of the project. Claude Code reads it automatically every session, so these rules apply to every phase. Phase 0 asks Claude Code to create it with this exact content.

```markdown
# AuraFit — project rules for Claude Code

AuraFit is a public, mobile-first workout tracker: users build routines, log sets,
and get progressive-overload suggestions. Full product spec: docs/SPEC.md.

## Stack
- npm workspaces monorepo: apps/web (Next.js App Router), apps/api (Express 5),
  packages/shared (Zod schemas + shared TypeScript types)
- TypeScript strict everywhere, ESM. PostgreSQL + Prisma (apps/api/prisma).
- Auth: Better Auth with Prisma adapter, HTTP-only cookie sessions.
- UI: Tailwind + shadcn/ui + Lucide. Data: TanStack Query. Forms: React Hook Form + Zod.
- Next.js rewrites /api/* to the Express API (same origin for cookies).

## Architecture rules
- API flow: route -> middleware (auth, validate) -> controller (thin) -> service (logic) -> Prisma.
- All API routes under /api/v1. Response shape: { success, message?, data?, meta? }.
- Validate every request body, query and params with Zod from packages/shared.
- One AppError class + one global error handler. Prisma errors mapped to safe messages
  (P2002 -> 409, P2025 -> 404, P2003 -> 409). No stack traces in production.
- Every query on user data filters by the logged-in user's id. Never trust a userId
  sent by the client. Return 404 (not 403) for another user's resources.
- Never spread req.body into Prisma. Pick allowed fields explicitly.
- Multi-write operations (finish workout + PRs, reorder, delete account) use transactions.
- Store weights in kg (Decimal). Convert to lb only in the UI.
- Lists are paginated: ?page&limit (max 100), return meta { page, limit, total, totalPages }.
- Frontend: all API calls go through apps/web/lib/api/*. No fetch() scattered in components.
- Every data screen handles loading (skeleton), empty, error, and success states.
- Mobile-first layouts; tap targets >= 44px; keyboard accessible; labels on all inputs.

## Never
- Commit .env files, secrets, or real credentials.
- Log passwords, tokens, cookies, or full request bodies of auth routes.
- Use `any` unless unavoidable (and comment why).
- Create buttons or charts that are not wired to real data.
- Add a dependency without a clear reason. Prefer what the stack already has.
- Claim something works without running it. Say exactly what was and was not tested.

## Workflow
- Work only on the current phase. If something outside it is broken, report it.
- After changes run: npm run typecheck, npm run lint, npm test. Fix failures before finishing.
- End each phase with a short report: what was built, how to try it, what is not done.

## Commands
- docker compose up -d db | npm run dev | npm run typecheck | npm run lint | npm test
- npm run db:migrate | npm run db:seed | npm run db:studio
```

## Phase prompts

Copy each prompt into Claude Code exactly as written, one phase per fresh session. Phases 0–6 build the backend; phases 7–12 build the app people see, then secure and launch it.

### Phase 0 — Project setup

```text
Read docs/SPEC.md fully. We are building AuraFit, phase 0 of 12: project setup only.

1. Create CLAUDE.md in the repo root with exactly the content in the "CLAUDE.md file"
   section of docs/SPEC.md.
2. Set up an npm workspaces monorepo: apps/web (Next.js App Router + TypeScript +
   Tailwind), apps/api (Express 5 + TypeScript strict, ESM/NodeNext), packages/shared.
   Use current stable versions; check official docs if unsure of setup steps.
3. docker-compose.yml with PostgreSQL only (env vars, named volume, healthcheck).
4. .env.example files for api and web; .gitignore that excludes .env files.
5. ESLint + Prettier, and root scripts: dev (runs web + api together), build,
   typecheck, lint, test.
6. API: GET /api/v1/health returns { success: true, message: "AuraFit API is healthy" }.
   Web: Next.js rewrite /api/* -> API. Home page shows the API health result.
7. git init and first commit.

First show me your plan and folder structure, then build it.
Done when: docker compose up -d db works, npm run dev starts both apps,
http://localhost:3000 shows "healthy", and typecheck + lint pass.
```

### Phase 1 — Database schema and seed

```text
Phase 1: database. Follow the "Data model" section of docs/SPEC.md.

1. Install Prisma in apps/api. Write prisma/schema.prisma with all tables, enums,
   relations, unique constraints, indexes, and onDelete rules described there.
   Leave the auth tables to be generated by Better Auth in phase 3, but create
   the User model now with the fields listed so other tables can relate to it.
2. One shared PrismaClient in src/lib/prisma.ts (no duplicate clients in dev).
3. Create and run the first migration.
4. prisma/seed.ts (idempotent, safe to run twice):
   - all muscle groups
   - about 80 common exercises with correct primary/secondary muscles, equipment,
     type and short instructions (barbell, dumbbell, cable, machine, bodyweight, cardio)
   - starter template routines: Full Body A/B, Upper/Lower, Push/Pull/Legs
     (mark them as templates, owned by no user)
   - one demo user (demo@aurafit.local) with 6 weeks of realistic workouts that
     show progress, clearly marked as DEMO data. Password comes from an env var.
5. Scripts: db:migrate, db:seed, db:studio, db:reset.

Before writing the schema, explain any change you would make to the data model
and why. Done when: migrate + seed run cleanly and Prisma Studio shows the data.
```

### Phase 2 — API foundation

```text
Phase 2: API foundation in apps/api. No business features yet.

- src/app.ts (express app) and src/server.ts (start, graceful shutdown on
  SIGTERM/SIGINT, disconnect Prisma).
- src/config/env.ts: validate env vars with Zod at startup; crash with a clear
  message if one is missing.
- Middleware: helmet, strict CORS (FRONTEND_URL only, credentials true), JSON body
  limit 100kb, request id, pino-http logging (redact cookies/authorization),
  validate(schema) middleware for body/query/params.
- utils/AppError.ts, middleware/globalErrorHandler.ts, 404 handler for unknown
  routes, Prisma error mapping, Zod errors -> 422 with field messages.
- utils/response helpers for the standard response shape, and a pagination helper.
- Health endpoint also checks the database with a short timeout.
- Vitest + Supertest set up with a separate test database. Tests: health, 404,
  validation error shape, error handler hides stack in production.

Done when: tests pass and the response shapes match CLAUDE.md.
```

### Phase 3 — Authentication

```text
Phase 3: authentication with Better Auth (email + password) in apps/api, using the
Prisma adapter and the existing User model. Read the current Better Auth docs for
Express before starting.

- Sign up (name, email, password min 10 chars), email verification required
  before first login, log in, log out, get current user (GET /api/v1/me).
- Forgot password and reset password (link expires in 1 hour). Change password
  (requires current password; logs out other sessions).
- Email sending behind one interface: console output in development, Resend in
  production (RESEND_API_KEY env var).
- Rate limits on sign-in, sign-up, forgot and reset password.
- Middleware: requireAuth (adds req.user), requireRole("ADMIN"). Suspended users
  are rejected. The role is always read from the database, never from the client.
- Create UserSettings with defaults on sign-up. Write SecurityEvent rows for
  login, failed login, password change.
- DELETE /api/v1/me: requires password, deletes the account and all data in a
  transaction.
- Tests: sign up, cannot log in before verifying, login, wrong password, me
  without cookie = 401, normal user on an admin route = 403, a user cannot set
  their own role, password hash never appears in any response.

Done when: all tests pass and I can sign up and log in using curl or the
REST client file you create in apps/api/requests.http.
```

### Phase 4 — Exercises and routines API

```text
Phase 4: exercise library and routines API. Shared Zod schemas go in
packages/shared.

Exercises (/api/v1/exercises):
- GET list: shared + the user's own custom ones; search by name, filter by
  muscle group, equipment, type; paginated.
- GET one, POST custom, PATCH/DELETE own custom only. DELETE archives the
  exercise if any workout uses it, otherwise deletes it.
- Admin only: create/edit/archive shared exercises.

Routines (/api/v1/routines):
- CRUD on the user's own routines, including the ordered exercise list with
  targets (sets, repMin, repMax, incrementKg, restSeconds, notes).
- PUT /routines/:id/exercises replaces the full ordered list in one transaction.
- POST /routines/:id/duplicate. GET /routines/templates and
  POST /routines/templates/:id/copy to copy a starter template.
- Archive instead of delete.

Tests: user A cannot see, edit, or copy user B's routine or custom exercise
(expect 404); repMin > repMax is rejected; reordering works.
```

### Phase 5 — Workout logging and progression engine

```text
Phase 5: the core of AuraFit. Read "Progressive overload rules" in docs/SPEC.md
carefully.

1. src/services/progression.service.ts: pure functions (no database access) that
   take recent history + targets and return { suggestedWeightKg, suggestedReps[],
   label, note }. Implement every rule exactly, including deload and the
   bodyweight and timed types. Also e1RM (Epley, reps 1-12 only) and PR detection.
   Write thorough unit tests for every rule and edge case BEFORE wiring it to the API.
2. Workouts API (/api/v1/workouts):
   - POST start (from routineId or empty). Only one IN_PROGRESS workout per user;
     return the existing one if already started.
   - GET /workouts/active: the active workout with, for each exercise, the
     last-time sets and the suggestion.
   - Add/remove/reorder exercises in an active workout; add/update/delete sets.
     Each set is saved immediately.
   - POST finish: in one transaction mark COMPLETED, compute PRs, return a summary
     (duration, volume, sets, new PRs). POST discard.
   - GET list (paginated, date filters), GET one, PATCH/DELETE a completed
     workout (recompute PRs for affected exercises).
3. Store a targetSnapshot on each WorkoutExercise when the workout starts.

Tests: start twice returns the same workout; user B cannot add a set to user A's
workout; finish creates correct PRs; editing a routine does not change past
workouts; deleting a workout recomputes PRs.
```

### Phase 6 — Progress and stats API

```text
Phase 6: progress endpoints. All aggregation happens in the database or the
service, never by sending raw rows to the browser.

- GET /api/v1/stats/overview?range=week|month|3m|year|custom&from&to:
  workouts count, total volume, total time, current and longest streak
  (a streak counts weeks with at least 1 workout), recent PRs.
- GET /api/v1/stats/muscle-volume?weekStart=: hard working sets per muscle group
  (primary = 1, secondary = 0.5).
- GET /api/v1/stats/exercises/:id: time series of best e1RM, top weight, and
  volume per workout; all PRs; last 10 sessions.
- GET /api/v1/stats/calendar?month=: dates with workouts.
- Body weight: CRUD on /api/v1/body-weight, plus a trend series.
- GET /api/v1/me/export: all of the user's data as JSON; CSV of sets as well.
- Use the user's timezone (store it in UserSettings) for weeks and days.

Tests: numbers match a small hand-made dataset; ranges filter correctly.
```

### Phase 7 — Frontend foundation, landing page, auth screens

```text
Phase 7: frontend foundation in apps/web. Make deliberate design choices:
clean, modern, fitness-appropriate, not a generic AI template. No heavy gradients,
no glassmorphism, minimal animation.

1. Design system: pick one accent color, neutral grays, one sans font; light and
   dark themes; install shadcn/ui and build Button, Input, Card, Badge, Dialog,
   Sheet, Tabs, Skeleton, EmptyState, ErrorState, Toast. Show me the palette and
   typography before building pages.
2. lib/api/client.ts (typed fetch wrapper, credentials included, error mapping)
   plus one file per area (auth, exercises, routines, workouts, stats). TanStack
   Query provider.
3. App shell: bottom tab bar on mobile (Home, Workout, Routines, Progress,
   Profile); sidebar on desktop. Admin link only for admins.
4. Route protection: logged-out users are sent to /login; non-admins on /admin
   see a 403 page. (The API still enforces everything.)
5. Pages: landing page (hero, features, how it works, call to action, footer;
   no fake user counts or reviews; proper metadata and Open Graph tags), /login
   (show/hide password), /signup, /verify-email, /forgot-password,
   /reset-password, /privacy and /terms (clear placeholder text marked TODO).

Done when: I can sign up, see the verification link in the API console, verify,
log in, see the empty app shell, and log out. Check it at 375px and 1280px wide.
```

### Phase 8 — Exercises and routine builder screens

```text
Phase 8: exercises and routines UI.

- /exercises: search box with debounce, filter chips for muscle group and
  equipment, paginated list; exercise detail sheet; create custom exercise form.
- /routines: list of my routines + "Start" button on each; "Browse templates"
  with a copy button.
- /routines/new and /routines/[id]/edit: routine builder. Add exercises through a
  searchable picker. Each exercise row: sets, rep range (min-max), increment,
  rest seconds, notes. Reorder with drag handle AND up/down buttons (keyboard and
  screen-reader friendly). Remove with undo toast. Unsaved-changes warning.
- Confirmation dialog before archiving a routine.

Done when: I can create a Push Day routine with 5 exercises on my phone without
frustration, reorder it, edit it, and copy a template.
```

### Phase 9 — Live workout screen (most important screen)

```text
Phase 9: the live workout screen at /workout. This is the most important screen
in the app. Design it for a phone, one hand, between heavy sets.

- Start from a routine or empty. If a workout is in progress, the app always
  offers "Resume workout" (banner on every page).
- Header: workout name, running timer, Finish button.
- One card per exercise: name, "Last time" sets, suggestion label (Increase
  weight / Add a rep / Repeat / Deload) with the reason on tap.
- Set rows prefilled with the suggested weight and reps. Large +/- steppers
  (weight by the exercise increment, reps by 1), numeric keyboard on tap, and a
  big check button to complete the set. Set type selector. Optional RPE.
- Completing a set saves to the API immediately (optimistic update, rollback and
  toast on failure) and starts the rest timer: floating bar with countdown, +15s,
  skip; vibrate/beep at zero.
- Add set, delete set (swipe or menu), add exercise, reorder, exercise notes.
- PR badge appears instantly when a set beats a record.
- Finish -> confirm -> summary screen (duration, volume, sets, PRs). Discard
  with confirmation.
- Units: show kg or lb from settings; send kg to the API.

Add a Playwright test: log in, start a routine, log 3 sets, reload the page
(nothing lost), finish, see the summary.
Done when: I can complete a real workout in the gym on my phone.
```

### Phase 10 — Progress, history, profile, admin

```text
Phase 10: the remaining screens.

- Home dashboard: start next routine, this week's workouts, streak, weekly sets
  per muscle (horizontal bars), recent PRs. Range selector where useful.
- /history: list + month calendar; workout detail page; edit or delete a past
  workout with confirmation.
- /progress/exercises/[id]: e1RM and top-weight line charts, volume bars, PR list,
  last sessions. Charts use real API data only, with empty states for new users.
- Body weight page with entry form and trend chart.
- /profile and settings: name, units, default increment, default rest, timezone,
  theme, change password, export data, delete account (type DELETE + password).
- /admin: manage shared exercises; list users with search; suspend/unsuspend
  (with confirmation; writes a SecurityEvent).

Done when: the demo user's 6 weeks of seed data show sensible charts, and a
brand-new user sees helpful empty states everywhere instead of blank areas.
```

### Phase 11 — Security, quality, and accessibility review

```text
Phase 11: review the whole project. Do not add features.

1. Security: list every API route with its auth and ownership check in a table;
   fix any route missing a check. Look for mass assignment, missing validation,
   leaked fields (password, tokens), unsafe logs, CORS, cookie flags (httpOnly,
   secure in production, sameSite), rate limits, dependency vulnerabilities
   (npm audit).
2. Tests: fill gaps so auth, ownership, progression rules, workout flow, and
   stats are covered. Run everything and report real results.
3. Accessibility: keyboard-only pass through sign-up, routine builder, and live
   workout; labels, focus rings, contrast, aria for icon buttons.
4. Performance: check for N+1 queries, add missing indexes, select only needed
   fields.
5. Remove dead code, unused components, and console.logs. typecheck, lint, test
   and production build must all pass.

Give me a report: what you found, what you fixed, and anything you could not fix.
```

### Phase 12 — Docker, deployment, README

```text
Phase 12: prepare for launch.

- Production Dockerfiles for apps/api and apps/web (multi-stage, non-root user,
  no secrets inside). docker-compose.prod.yml example.
- API runs prisma migrate deploy on release, not migrate dev.
- README.md: what AuraFit is, features, stack, folder structure, local setup step
  by step for a beginner, env vars table, database commands, tests, production
  build, deployment guide.
- docs/API.md: every endpoint with method, URL, auth, body, response, errors.
- docs/DEPLOY.md: step-by-step deploy of web to Vercel, API to Railway or Render,
  PostgreSQL on Neon (or the same host), Resend email domain setup, env vars for
  each, custom domain so web and API share one domain via the /api rewrite.
- A production checklist: secrets set, email works, backups enabled, error
  monitoring, privacy policy and terms filled in.

Done when: docker compose -f docker-compose.prod.yml up runs the whole app
locally in production mode.
```

## Going public

A public website with sign-ups needs five things beyond working code: legal pages, privacy controls, security basics, backups, and a way to see errors. Phases 3, 10, 11 and 12 build most of them; this list is what you must do yourself.

**Before launch**

- [ ] Fill in the privacy policy and terms. Say what data you collect (email, workouts, body weight), why, where it is hosted, and how to delete it. Free generators exist; for a serious launch, have someone qualified read them.
- [ ] Add a health disclaimer: AuraFit gives training suggestions, not medical advice; users should consult a professional before starting a new exercise program.
- [ ] Set a minimum age in the terms (commonly 13, or 16 for users in the EU).
- [ ] Buy a domain and verify it with your email provider, so verification emails do not land in spam.
- [ ] Turn on automatic daily database backups at your database host, and test restoring one once.
- [ ] Add error monitoring (for example Sentry, which has a free tier) to web and API.
- [ ] Create your own admin account and change every demo password. Do not seed demo data in production.
- [ ] Use the app yourself for 2–3 weeks of real gym sessions before inviting others.

**Hosting (recommended for a first launch)**

| Part | Service | Notes |
| --- | --- | --- |
| Web (Next.js) | Vercel | Made by the Next.js team; deploys on every git push. |
| API (Express) | Railway or Render | Runs the Docker image or Node app; set env vars in their dashboard. |
| Database | Neon (serverless PostgreSQL) or Railway Postgres | Check that backups are included in the plan you choose. |
| Email | Resend | Needs your domain's DNS records. |

All four have free or low-cost starting plans, but limits and prices change often, so check each pricing page before you choose. Expect to pay something once real users arrive, mainly for the database and the always-on API.

**After launch**

- Watch error monitoring daily for the first week.
- Add a simple feedback link (an email address is enough) and ask early users what is annoying.
- Pick the next feature from the "Later" list based on what users ask for, not on what seems cool.

## Troubleshooting and glossary

When something breaks, give Claude Code the facts, not a guess: what you did, what you expected, what happened, and the exact error text.

**Fix prompt (copy and fill in)**

```text
Something is broken. Do not change unrelated code.
What I did: [e.g. clicked Finish on the workout screen]
What I expected: [summary screen]
What happened: [spinner forever / error toast / blank page]
Error text: [paste from the browser console (F12) or the terminal]
First find the root cause and explain it in 2-3 sentences, then fix it,
add a test that would have caught it, and run all tests.
```

**Other useful prompts**

- *"Explain what you just built in simple words, and how I can test it myself."*
- *"Before continuing, list anything in this phase that is unfinished, faked, or untested."*
- *"Run typecheck, lint, and tests, and show me the real output."*
- *"This change went wrong. Show me the git log and help me go back to the last working commit."*

**Common problems**

| Symptom | Usual cause | What to ask |
| --- | --- | --- |
| "Cannot connect to database" | Docker is not running | Start Docker Desktop, then `docker compose up -d db`. |
| Logged in, but every request says 401 | Cookie not sent between web and API | "Check the /api rewrite and cookie settings; requests must be same-origin." |
| Claude Code keeps rewriting the same file in circles | Context too long or the task too vague | Type `/clear`, then give a smaller, specific request. |
| A phase "works" but a button does nothing | Unwired UI | Use the "unfinished, faked, or untested" prompt above. |
| Migration error after changing the schema | Database out of sync | "Create a new migration for this change; do not reset production data." |

**Glossary**

| Term | Meaning |
| --- | --- |
| API | The backend server the website talks to, to read and save data. |
| Endpoint | One API address, such as `POST /api/v1/workouts`. |
| Migration | A saved, numbered change to the database structure. |
| Seed | A script that fills the database with starting or demo data. |
| ORM (Prisma) | A library that lets code talk to the database without writing SQL. |
| Zod | A library that checks data has the right shape (e.g. reps is a number from 0–999). |
| HTTP-only cookie | A login cookie that page JavaScript cannot read, so attackers cannot steal it easily. |
| CORS | Browser rule that controls which websites may call your API. |
| Rate limit | A cap on attempts per minute, which stops password guessing. |
| Transaction | Several database writes that all succeed or all fail together. |
| Monorepo | One git repository containing several apps. |
| RPE | Rate of Perceived Exertion, effort from 1–10; 10 means no more reps possible. |
| e1RM | Estimated one-rep max: the most weight you could likely lift once. |
| Deload | A planned lighter session or week to recover. |
| PWA | A website that can be installed on a phone home screen like an app. |
