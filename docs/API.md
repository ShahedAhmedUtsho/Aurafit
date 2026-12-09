# AuraFit REST API reference

This document describes the HTTP API served by `apps/api` (Express 5). It is written from the
code: routes in `apps/api/src/routes`, request schemas and response types in
`packages/shared/src`, behaviour in `apps/api/src/services`, and status codes confirmed by
`apps/api/tests`. When this document and the code disagree, the code wins. Please fix this file.

## Contents

1. [Overview](#1-overview)
2. [Auth (Better Auth)](#2-auth-better-auth)
3. [Health](#3-health)
4. [Me](#4-me)
5. [Muscle groups](#5-muscle-groups)
6. [Exercises](#6-exercises)
7. [Routines](#7-routines)
8. [Workouts](#8-workouts)
9. [Stats](#9-stats)
10. [Body weight](#10-body-weight)
11. [Admin](#11-admin)
12. [Shared types](#12-shared-types)

---

## 1. Overview

### Base URL

All routes live under **`/api/v1`**.

- In the browser, always call the API **same-origin** through the web app:
  `https://<web-origin>/api/v1/...`. Next.js rewrites `/api/*` to the Express API
  (`API_URL`, default `http://localhost:4000`). Same origin means the session cookie just works
  and no CORS is involved.
- In development the web app is `http://localhost:3000` and the API is `http://localhost:4000`.
- CORS: only the exact `FRONTEND_URL` origin gets CORS headers (with credentials). Any other
  origin gets none, so browsers block it.
- Every response carries an `X-Request-Id` header. A well-formed incoming `X-Request-Id`
  (`[\w-]{1,64}`) is reused; otherwise one is generated.
- `helmet` security headers are set and `X-Powered-By` is removed.

### Requests

- JSON only. Send `Content-Type: application/json` with a body.
- JSON bodies are limited to **100 kB** on `/api/v1` routes (413 above that). Better Auth routes
  (`/api/v1/auth/*`) parse their own bodies and are not covered by this limit.
- Every body, query string and route param of the AuraFit routes is validated with a Zod schema
  from `packages/shared`. Unknown body fields are **stripped**, not rejected (so you cannot set
  e.g. `ownerId` or `userId`). Query strings are coerced (`?page=2` becomes the number 2) and
  defaults are applied.
- Ids are database cuids. Params are validated as strings of 1 to 64 characters.

### Response envelope

Every AuraFit route (everything except `/api/v1/auth/*` and the file download
`GET /me/export`) answers with:

```json
{ "success": true, "message": "optional text", "data": {}, "meta": {} }
```

- `message`, `data` and `meta` are only present when set.
- `data` can be `null` (e.g. `GET /workouts/active` when nothing is in progress).
- Errors: `{ "success": false, "message": "..." }`, plus `errors` on 422 (see below).

### Pagination

Paginated lists accept `?page&limit`:

| Param   | Type    | Default | Constraints |
| ------- | ------- | ------- | ----------- |
| `page`  | integer | 1       | >= 1        |
| `limit` | integer | 20      | 1 to 100    |

They return the items in `data` and:

```json
"meta": { "page": 1, "limit": 20, "total": 57, "totalPages": 3 }
```

`totalPages` is `ceil(total / limit)` and is `0` for an empty list. A `limit` above 100 is a
422, not silently capped.

### Units, dates and times

- **Weights are always kilograms** (numbers with at most 2 decimals; stored as `Decimal`). The
  user's `unit` setting (`KG` / `LB`) is only a display preference for the UI. Never send pounds.
- Durations are seconds, distances are metres.
- Timestamps are ISO 8601 strings in UTC, e.g. `"2026-12-09T18:30:00.000Z"`.
- Calendar dates (`date`, `from`, `to`, `weekStart`) are `YYYY-MM-DD`. For stats, calendar and
  body weight these are dates **in the user's timezone** (`settings.timezone`, default `UTC`);
  weeks start on Monday. `GET /workouts` `from`/`to` are the exception: a plain date there
  means that whole day in UTC.

### Authentication

Authentication is an **HTTP-only session cookie** set by Better Auth:

- Name: `aurafit.session_token` in development, `__Secure-aurafit.session_token` in production
  (secure cookies are enabled only when `NODE_ENV=production`).
- `HttpOnly`, `SameSite=Lax`, path `/`. Sessions last **30 days**; the expiry is refreshed at
  most once a day while the user is active. A refreshed cookie may come back on any
  authenticated AuraFit request (`requireAuth` forwards it).
- The session token is never returned in JSON. It is stripped from every auth response
  (sign-in, get-session, ...).

How to get a session:

1. `POST /api/v1/auth/sign-up/email` creates an **unverified** user and emails a verification
   link. No session is created (`autoSignIn` is off).
2. The user opens the link (`GET /api/v1/auth/verify-email?token=...`). The email is marked
   verified and a session cookie is set (auto sign-in after verification).
3. Later: `POST /api/v1/auth/sign-in/email`. Unverified users get `403 EMAIL_NOT_VERIFIED`.

`requireAuth` (all AuraFit routes except health) reads the user's `role` and `status` **from
the database on every request**, so a role change or suspension applies at once.

Better Auth routes check CSRF by `Origin`: a `POST` that carries a cookie must send an `Origin`
(or `Referer`) equal to `FRONTEND_URL`, otherwise `403` (`MISSING_OR_NULL_ORIGIN` or
`INVALID_ORIGIN`). Browsers do this automatically. Redirect targets (`callbackURL`,
`redirectTo`) must be relative paths or on `FRONTEND_URL` (else `403 INVALID_CALLBACK_URL` /
`INVALID_REDIRECT_URL`).

### Roles and account status

| Field    | Values                  | Effect                                                     |
| -------- | ----------------------- | ---------------------------------------------------------- |
| `role`   | `USER` (default)        | Normal access to own data.                                 |
|          | `ADMIN`                 | Also `/api/v1/admin/*`. Set only by a server script.       |
| `status` | `ACTIVE` (default)      |                                                            |
|          | `SUSPENDED`             | Cannot sign in (403). Any request with an old session: 403 |

`role` and `status` are server-owned. Sign-up and `update-user` cannot set them.

Suspending through `POST /admin/users/:id/suspend` also deletes all the user's sessions, so in
practice the user then gets `401`. `403 "Your account is suspended"` appears when a session
still exists (e.g. the status was changed directly in the database) and on sign-in.

### Ownership

Every query on user data filters by the logged-in user's id. A `userId` from the client is never
used. **Another user's resource returns `404`**, exactly like a resource that does not exist
(never `403`). The only `403` on a resource is a user trying to change a **shared** library
exercise, which they can see but not edit.

### Errors

AuraFit routes:

```json
{ "success": false, "message": "Workout not found" }
```

Validation errors (422) list one entry per problem. `field` is `params.`, `query.` or `body.`
followed by the path:

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    { "field": "body.exercises.0.repMax", "message": "repMax must be greater than or equal to repMin" },
    { "field": "query.limit", "message": "<Zod message>" }
  ]
}
```

Some 422s are raised by services after the schema passed (e.g. "Log at least one set before
finishing") and may have no `errors` array.

Prisma errors are mapped to safe messages: `P2002` -> 409 "A record with these details already
exists", `P2025` -> 404 "Not found", `P2003` -> 409 "This action conflicts with related data".
Any other error is a 500 with `"Something went wrong"` in production (no stack trace); in
development the real message and `stack` are included.

Better Auth routes (`/api/v1/auth/*`) use **Better Auth's own error shape**, not the envelope:

```json
{ "code": "EMAIL_NOT_VERIFIED", "message": "Email not verified" }
```

Its rate limiter answers `429` with `{ "message": "Too many requests. Please try again later." }`
and an `X-Retry-After` header (seconds).

### Status codes used

| Code | When                                                                                       |
| ---- | ------------------------------------------------------------------------------------------ |
| 200  | Success (reads, updates, deletes, actions).                                                |
| 201  | Created (POST that creates a resource; `POST /workouts/start` when it starts a new one).   |
| 302  | Better Auth link endpoints (`verify-email`, `reset-password/:token`) redirect.             |
| 400  | Malformed JSON; Better Auth input errors; suspending yourself; no password to confirm.     |
| 401  | No session, invalid/expired session; wrong email or password on sign-in.                   |
| 403  | Not an admin; account suspended; email not verified; shared exercise edit; wrong password on account deletion; suspending an admin; bad Origin. |
| 404  | Unknown route, unknown id, or another user's resource.                                     |
| 409  | Duplicate (exercise name, body weight date), workout already finished, discard a finished workout. |
| 413  | JSON body over 100 kB.                                                                     |
| 422  | Validation failed (schema or service rule).                                                |
| 429  | Rate limit (auth endpoints, account deletion).                                             |
| 500  | Unexpected error.                                                                          |
| 503  | `GET /health` when the database does not answer.                                           |

---

## 2. Auth (Better Auth)

Better Auth is mounted at **`/api/v1/auth/*`** (before the JSON parser). Only the endpoints the
web app and its emails use are listed; Better Auth exposes others with default behaviour.
Responses are Better Auth's JSON (no envelope), with session tokens stripped.

Rate limits are per client IP, stored in the database (shared across instances, survive
restarts) and active in development too. Default for any auth endpoint: **100 requests per
minute**. Specific rules:

| Endpoint                       | Limit           |
| ------------------------------ | --------------- |
| `POST /sign-in/email`          | 5 per 1 minute  |
| `POST /sign-up/email`          | 5 per 10 min    |
| `POST /request-password-reset` | 3 per 10 min    |
| `POST /reset-password`         | 5 per 10 min    |
| `GET /reset-password/:token`   | 5 per 10 min    |
| `POST /send-verification-email`| 3 per 10 min    |
| `POST /change-password`        | 5 per 10 min    |

The client IP is `req.ip` (honouring `TRUST_PROXY`); a client-sent `x-client-ip` header is
ignored.

Security events written to the `SecurityEvent` table: `LOGIN`, `LOGIN_FAILED` (with the user id
if the email exists), `PASSWORD_CHANGED` (change and reset).

### POST /api/v1/auth/sign-up/email

Auth: none.

| Body field    | Type   | Required | Constraints                                  |
| ------------- | ------ | -------- | -------------------------------------------- |
| `name`        | string | yes      | 1 to 100 chars (web form validation)         |
| `email`       | string | yes      | valid email; stored lower-case               |
| `password`    | string | yes      | 10 to 128 chars                              |
| `callbackURL` | string | no       | where the verification link redirects; the web app sends `/verify-email?verified=1` |

- `200 { "user": { id, name, email, emailVerified: false, image, role: "USER", status, createdAt, updatedAt } }`.
  No cookie is set. Default settings are created for the user. A verification email (valid
  **24 hours**) is sent.
- An email that already exists also gets `200` with a look-alike user (no account
  enumeration). No account is created or changed and no email is sent.
- Errors: `400 PASSWORD_TOO_SHORT` / `PASSWORD_TOO_LONG` / `INVALID_EMAIL`, `429`.

### POST /api/v1/auth/sign-in/email

Auth: none.

| Body field   | Type    | Required | Notes                                                  |
| ------------ | ------- | -------- | ------------------------------------------------------ |
| `email`      | string  | yes      |                                                        |
| `password`   | string  | yes      |                                                        |
| `rememberMe` | boolean | no       | `false` = the cookie ends with the browser session     |

- `200 { "redirect": false, "user": { ... } }` and the session cookie.
- `401 INVALID_EMAIL_OR_PASSWORD`, `403 EMAIL_NOT_VERIFIED` (no cookie),
  `403 "Your account is suspended"`, `429` (6th attempt within a minute from one IP).

### POST /api/v1/auth/sign-out

Auth: session. Body: `{}`. Deletes the session and clears the cookie. `200 { "success": true }`.

### GET /api/v1/auth/get-session

Auth: optional. `200 { "session": { id, userId, expiresAt, ... }, "user": { ... } }` (no
`token`), or `200 null` without a valid session. The web app uses `GET /api/v1/me` instead.

### POST /api/v1/auth/send-verification-email

Auth: none. Body: `{ "email": string, "callbackURL"?: string }`. Sends a new verification link.
`200 { "status": true }` (also for unknown emails). `429` after 3 per 10 minutes.

### GET /api/v1/auth/verify-email

Auth: none. The link in the verification email. Query: `token` (required),
`callbackURL` (optional).

- Valid token: marks the email verified, signs the user in (sets the session cookie) and
  `302` redirects to `callbackURL` (or `200 { "status": true, ... }` without one).
- Invalid or expired token: with `callbackURL`, `302` to `callbackURL?error=INVALID_TOKEN`
  (or `TOKEN_EXPIRED`); without, `401` with that code.

### POST /api/v1/auth/request-password-reset

Auth: none. Body: `{ "email": string, "redirectTo"?: string }` (web app: `/reset-password`).
Always `200 { "status": true, ... }`, whether or not the email exists. If it does, a reset
email is sent; the token is valid **1 hour**. `429` after 3 per 10 minutes.

### GET /api/v1/auth/reset-password/:token

Auth: none. The link in the reset email (`?callbackURL=<redirectTo>`). `302` to
`callbackURL?token=<token>` when valid, or `callbackURL?error=INVALID_TOKEN`.

### POST /api/v1/auth/reset-password

Auth: none. Body: `{ "token": string, "newPassword": string (10 to 128) }`.
`200 { "status": true }`. **All sessions of the user are revoked**; a `PASSWORD_CHANGED` event
is written. `400 INVALID_TOKEN` for an unknown, used or expired token; `429`.

### POST /api/v1/auth/change-password

Auth: session.

| Body field            | Type    | Required | Notes                                       |
| --------------------- | ------- | -------- | ------------------------------------------- |
| `currentPassword`     | string  | yes      |                                             |
| `newPassword`         | string  | yes      | 10 to 128 chars                             |
| `revokeOtherSessions` | boolean | no       | `true` logs out every other device          |

`200 { "user": { ... } }` (no token). Writes `PASSWORD_CHANGED`. `400` for a wrong current
password (`INVALID_PASSWORD`), `401` without a session, `429`.

### POST /api/v1/auth/update-user

Auth: session. Body: `{ "name": string }` (the web app only changes the name). `role` and
`status` in the body never change anything. `200 { "status": true }`.

### Account deletion

Not a Better Auth endpoint: see [`DELETE /api/v1/me`](#delete-apiv1me).

---

## 3. Health

### GET /api/v1/health

Auth: none. Pings the database (2 second timeout).

- `200 { "success": true, "message": "AuraFit API is healthy", "data": { "database": "up" } }`
- `503 { "success": false, "message": "AuraFit API is unhealthy: database unreachable", "data": { "database": "down" } }`

---

## 4. Me

All routes: auth **user**.

### GET /api/v1/me

The logged-in user and their settings (created on the fly if missing).

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "cm...", "name": "Test Lifter", "email": "lifter@example.com",
      "emailVerified": true, "image": null, "role": "USER", "status": "ACTIVE",
      "createdAt": "2026-12-01T10:00:00.000Z"
    },
    "settings": {
      "unit": "KG", "defaultIncrementKg": 2.5, "defaultRestSeconds": 120,
      "theme": "LIGHT", "timezone": "UTC"
    }
  }
}
```

Errors: `401`, `403` (suspended).

### PATCH /api/v1/me/settings

Body: any non-empty subset of:

| Field                | Type    | Constraints                                                 |
| -------------------- | ------- | ----------------------------------------------------------- |
| `unit`               | enum    | `KG`, `LB` (display only)                                   |
| `defaultIncrementKg` | number  | 0.25 to 50, at most 2 decimals                              |
| `defaultRestSeconds` | integer | 0 to 3600                                                   |
| `theme`              | enum    | `LIGHT`, `DARK`                                             |
| `timezone`           | string  | IANA name known to Node **and** PostgreSQL; stored canonical (`utc` -> `UTC`) |

`200` with the full `UserSettingsData`. Errors: `422` (empty body, out of range,
`body.timezone: "Unknown timezone"`).

The timezone decides which local day and week every workout counts in for stats.

### GET /api/v1/me/export

Query: `format` = `json` (default) or `csv`. **A file download, not the envelope.**
`Cache-Control: no-store`, `Content-Disposition: attachment; filename="aurafit-export-YYYY-MM-DD.<ext>"`
(date in the user's timezone).

- `json`: `{ app: "AuraFit", version: 1, exportedAt, weightUnit: "kg", user, settings,
  customExercises, routines, workouts, personalRecords, bodyWeight, securityEvents }`. Discarded
  workouts are excluded. No password hashes, sessions or tokens.
- `csv`: one row per completed set of finished workouts, oldest first, CRLF line endings.
  Columns: `date, workout, workout_id, started_at, exercise, exercise_type, set_number,
  set_type, weight_kg, reps, duration_seconds, distance_meters, rpe, completed_at`. Text starting
  with `= + - @` (or tab/CR) is prefixed with `'` so spreadsheets do not run it as a formula.

Errors: `401`, `422` (`format=xml`).

### DELETE /api/v1/me

Permanently deletes the account and all its data.

| Body field | Type   | Required | Constraints   |
| ---------- | ------ | -------- | ------------- |
| `password` | string | yes      | 1 to 128 chars, the current password |

- `200 { "success": true, "message": "Your account and all your data have been deleted" }`.
  Clears the auth cookies. In one transaction: an anonymous `ACCOUNT_DELETED` security event is
  kept (no user id) and the user is deleted, cascading to settings, sessions, routines,
  workouts, sets, records, body weight and custom exercises.
- Errors: `422` (missing password), `403 "Incorrect password"`, `400 "This account has no
  password to confirm with"`, `429` after **5 attempts per 10 minutes** per user (counted
  before the password check, so the 6th is 429 even with the right password).

---

## 5. Muscle groups

### GET /api/v1/muscle-groups

Auth: user. All muscle groups, sorted by name. **Not paginated.**

`200 { "data": [ { "id": "cm...", "name": "Chest" }, ... ] }`

---

## 6. Exercises

Auth: **user** for all routes. A user sees the **shared library** (`ownerId = null`) plus their
**own custom** exercises. Another user's custom exercise is `404`.

Exercise enums:

- `type`: `WEIGHT_REPS`, `BODYWEIGHT_REPS`, `DURATION`, `DISTANCE_TIME`
- `equipment`: `BARBELL`, `DUMBBELL`, `CABLE`, `MACHINE`, `SMITH_MACHINE`, `KETTLEBELL`,
  `BAND`, `BODYWEIGHT`, `CARDIO_MACHINE`, `OTHER`
- muscle `role`: `PRIMARY`, `SECONDARY`

Response item (`ExerciseDto`):

```json
{
  "id": "cm...", "name": "Barbell Bench Press", "type": "WEIGHT_REPS", "equipment": "BARBELL",
  "instructions": null, "isCustom": false, "archivedAt": null,
  "muscles": [{ "id": "cm...", "name": "Chest", "role": "PRIMARY" }]
}
```

### GET /api/v1/exercises

Paginated. Archived exercises are never listed. Sorted by name.

| Query           | Type   | Default | Notes                                                 |
| --------------- | ------ | ------- | ----------------------------------------------------- |
| `page`, `limit` |        | 1, 20   | see Pagination                                        |
| `search`        | string |         | max 100; case-insensitive name contains               |
| `muscleGroupId` | string |         | exercises where that muscle is **PRIMARY**            |
| `equipment`     | enum   |         |                                                       |
| `type`          | enum   |         |                                                       |
| `scope`         | enum   | `all`   | `all`, `shared` (library), `custom` (mine)            |

Errors: `401`, `422`.

### POST /api/v1/exercises

Creates a **custom** exercise owned by the caller.

| Body field     | Type          | Required | Constraints                                         |
| -------------- | ------------- | -------- | --------------------------------------------------- |
| `name`         | string        | yes      | trimmed, 1 to 100; unique per owner                 |
| `type`         | enum          | yes      |                                                     |
| `equipment`    | enum          | yes      |                                                     |
| `instructions` | string\|null  | no       | max 2000                                            |
| `muscles`      | array         | no       | default `[]`; max 10 of `{ muscleGroupId, role }`; each group once |

`201` with the `ExerciseDto` (`isCustom: true`). Errors: `409 "An exercise with this name already
exists"`, `422` (schema; `body.muscles.N.muscleGroupId: "Unknown muscle group"`).

### GET /api/v1/exercises/:id

A shared or own exercise, **archived ones included** (history still shows them). `200` with
`ExerciseDto`. Errors: `404` (unknown or another user's custom).

### PATCH /api/v1/exercises/:id

Own custom exercise only. Body: any non-empty subset of the create fields. `muscles`, when sent,
**replaces** the whole list. `200` with `ExerciseDto`.

Errors: `403 "Shared library exercises can only be changed by an admin"`, `404`, `409`
(name taken), `422` (empty body, unknown muscle group).

### DELETE /api/v1/exercises/:id

Own custom exercise only.

- Never used in a workout: deleted (also removed from the user's routines).
  `200 { "data": { "archived": false }, "message": "Exercise deleted" }`
- Used in any workout: **archived** instead, so history stays intact.
  `200 { "data": { "archived": true }, "message": "Exercise archived: it is used in your workout history" }`

Errors: `403` (shared exercise), `404`.

---

## 7. Routines

Auth: **user** for all routes. Starter templates are routines with `isTemplate: true` and no
owner; they are read-only and only reachable through `/routines/templates`. A template id on
any other routine route is `404`.

Routine exercise input (`RoutineExerciseInput`):

| Field         | Type         | Required | Constraints                         |
| ------------- | ------------ | -------- | ----------------------------------- |
| `exerciseId`  | string       | yes      | visible to the user (shared or own) |
| `targetSets`  | integer      | yes      | 1 to 20                             |
| `repMin`      | integer      | yes      | 1 to 999                            |
| `repMax`      | integer      | yes      | 1 to 999, >= `repMin`               |
| `incrementKg` | number       | yes      | > 0, <= 100, at most 2 decimals     |
| `restSeconds` | integer      | yes      | 0 to 3600                           |
| `notes`       | string\|null | no       | max 500                             |

A list holds at most **50** exercises; array order becomes `position` 0, 1, 2, ... An unknown
or another user's exercise is `422` (`body.exercises.N.exerciseId: "Exercise not found"`). An
archived exercise cannot be added (`422 "This exercise is archived"`) but may stay in a routine
that already has it.

Response (`RoutineDto`):

```json
{
  "id": "cm...", "name": "Push A", "notes": null, "position": 0, "isTemplate": false,
  "archivedAt": null, "createdAt": "...", "updatedAt": "...",
  "exercises": [
    {
      "id": "cm...", "position": 0,
      "exercise": { "id": "cm...", "name": "Barbell Bench Press", "type": "WEIGHT_REPS", "equipment": "BARBELL", "archivedAt": null },
      "targetSets": 3, "repMin": 6, "repMax": 10, "incrementKg": 2.5, "restSeconds": 150, "notes": null
    }
  ]
}
```

### GET /api/v1/routines/templates

Paginated (`page`, `limit`). Active starter templates, by position then name. `200` with
`RoutineDto[]`.

### POST /api/v1/routines/templates/:id/copy

Copies a template into the caller's routines (same name, notes and exercises, placed at the end
of the list). `201` with the new `RoutineDto`. Errors: `404 "Template not found"`.

### GET /api/v1/routines

Paginated, by `position` then creation time.

| Query             | Type            | Default |
| ----------------- | --------------- | ------- |
| `page`, `limit`   |                 | 1, 20   |
| `includeArchived` | `true`\|`false` | `false` |

### POST /api/v1/routines

| Body field  | Type         | Required | Constraints                 |
| ----------- | ------------ | -------- | --------------------------- |
| `name`      | string       | yes      | trimmed, 1 to 100           |
| `notes`     | string\|null | no       | max 1000                    |
| `exercises` | array        | no       | default `[]`; see above     |

`201` with `RoutineDto` (placed at the end of the list). Errors: `422`.

### GET /api/v1/routines/:id

`200` with `RoutineDto` (archived ones too). Errors: `404`.

### PATCH /api/v1/routines/:id

Body: non-empty subset of `name` (1 to 100), `notes` (string\|null, max 1000), `position`
(integer 0 to 10000). The exercise list is changed with `PUT .../exercises`. `200` with
`RoutineDto`. Errors: `404`, `422` (empty body).

### PUT /api/v1/routines/:id/exercises

Body: `{ "exercises": RoutineExerciseInput[] }` (0 to 50). Replaces the whole ordered list in
one transaction; this is also how reordering works. An empty array empties the routine. An
invalid list leaves the existing one untouched. `200` with `RoutineDto`. Errors: `404`, `422`.

Workouts already started from the routine never change: they keep a snapshot of the targets.

### POST /api/v1/routines/:id/duplicate

Copies the routine as `"<name> (copy)"` (cut to 100 chars) at the end of the list. `201` with
the new `RoutineDto`. Errors: `404`.

### DELETE /api/v1/routines/:id

**Archives** the routine (past workouts keep their link). Hidden from `GET /routines` unless
`includeArchived=true`. Repeating it changes nothing.
`200 { "data": RoutineDto, "message": "Routine archived" }`. Errors: `404`.

### POST /api/v1/routines/:id/restore

Un-archives. `200` with `RoutineDto`. Errors: `404`.

---

## 8. Workouts

Auth: **user** for all routes. A user has **at most one workout `IN_PROGRESS`** (enforced by a
partial unique index). Statuses: `IN_PROGRESS`, `COMPLETED`, `DISCARDED`. Discarded workouts are
gone as far as the API is concerned (404 everywhere except `DELETE /workouts/:id`).

### Shapes

`WorkoutDto`:

```json
{
  "id": "cm...", "name": "Push A", "notes": null, "status": "IN_PROGRESS", "routineId": "cm...",
  "startedAt": "2026-12-09T17:00:00.000Z", "finishedAt": null,
  "exercises": [WorkoutExerciseDto]
}
```

`WorkoutExerciseDto`:

```json
{
  "id": "cm...", "position": 0, "notes": null,
  "exercise": { "id": "cm...", "name": "Barbell Bench Press", "type": "WEIGHT_REPS", "equipment": "BARBELL" },
  "target": {
    "sets": 3, "repMin": 6, "repMax": 10, "incrementKg": 2.5, "restSeconds": 150, "notes": null,
    "source": "routine",
    "suggestion": {
      "kind": "INCREASE_WEIGHT", "label": "Increase weight.", "suggestedWeightKg": 62.5,
      "suggestedReps": [6, 6, 6], "suggestedDurationSeconds": [], "note": null, "reason": "..."
    }
  },
  "sets": [SetDto]
}
```

- `target` is a snapshot taken when the exercise was added (from the routine; else from the
  user's routine that has the exercise; else from the last time it was logged; else defaults:
  3 x 8-12, or 30-60 s for timed exercises). `source` is `routine`, `history` or `default`.
  Editing the routine later never changes it.
- `suggestion.kind`: `FIRST_TIME`, `INCREASE_WEIGHT`, `ADD_REP`, `REPEAT`, `DELOAD`,
  `ADD_LOAD_OR_VARIATION`, `INCREASE_TIME`, `LAST_TIME_ONLY`.
- In the active workout each exercise also has `lastTime`:
  `{ workoutId, date, sets: SetDto[] }` or `null`.

`SetDto`:

```json
{
  "id": "cm...", "position": 0, "setType": "WORKING", "weightKg": 60, "reps": 8,
  "durationSeconds": null, "distanceMeters": null, "rpe": 8, "completedAt": "2026-12-09T17:05:00.000Z",
  "personalRecords": ["MAX_WEIGHT", "E1RM"]
}
```

`completedAt: null` = a planned set not done yet. `personalRecords` lists the records this set
broke (first-time baselines are not included). Set types: `WARMUP`, `WORKING`, `DROP`.

`WorkoutSummaryDto`: `{ durationSeconds (null until finished), exerciseCount, setCount
(completed working + drop), warmupSetCount, totalVolumeKg (weight x reps of completed working +
drop sets), personalRecordCount }`.

`NewPersonalRecordDto`: `{ exerciseId, exerciseName, type, value, weightKg (for
MAX_REPS_AT_WEIGHT), previousValue, setLogId }`.

### Personal records

Record types: `MAX_WEIGHT`, `E1RM` (Epley estimate), `MAX_REPS_AT_WEIGHT` (per weight),
`SET_VOLUME` (weight x reps). `WEIGHT_REPS` exercises track all four; `BODYWEIGHT_REPS` track
`MAX_WEIGHT` (added load) and `MAX_REPS_AT_WEIGHT`; timed and cardio exercises track none. Only
completed `WORKING` sets with at least 1 rep count. The first value for an exercise is a
baseline (`previousValue: null`), not a reported record.

Records are **rebuilt from history** for the affected exercises, inside the same transaction,
when a workout is finished, when a set or exercise of a finished workout is edited or removed,
when a finished workout's `startedAt` changes, and when a finished workout is deleted. During a
workout in progress, sets are checked live against the stored records.

### POST /api/v1/workouts/start

| Body field  | Type   | Required | Notes                                   |
| ----------- | ------ | -------- | --------------------------------------- |
| `routineId` | string | no       | own, non-archived routine               |
| `name`      | string | no       | 1 to 100; default routine name or "Workout" |

- New workout: `201 { "data": ActiveWorkoutDto, "message": "Workout started" }`. Exercises and
  targets are copied from the routine with a suggestion for each.
- One already in progress: `200 { "data": ActiveWorkoutDto, "message": "A workout is already in
  progress" }` (the existing one; the body is ignored). Two starts at the same moment still give
  one workout.

Errors: `404 "Routine not found"` (unknown, another user's, or archived), `422`.

### GET /api/v1/workouts/active

`200` with `ActiveWorkoutDto` (exercises carry `lastTime`), or `data: null` when nothing is in
progress.

### GET /api/v1/workouts

Paginated history of **completed** workouts only, newest first.

| Query           | Type                 | Notes                                                  |
| --------------- | -------------------- | ------------------------------------------------------ |
| `page`, `limit` |                      | 1, 20                                                  |
| `from`          | date or date-time    | inclusive, on `startedAt`                              |
| `to`            | date or date-time    | inclusive; a plain date means that whole day (UTC); must be >= `from` |

Item (`WorkoutListItemDto`): `{ id, name, status, routineId, startedAt, finishedAt, summary }`.

### GET /api/v1/workouts/:id

An in-progress or completed workout: `200` with `WorkoutDto` plus `summary`. Errors: `404`.

### PATCH /api/v1/workouts/:id

Body: non-empty subset of:

| Field        | Type         | Constraints                                                     |
| ------------ | ------------ | --------------------------------------------------------------- |
| `name`       | string       | 1 to 100                                                        |
| `notes`      | string\|null | max 2000                                                        |
| `startedAt`  | date-time    | ISO with offset; not more than 5 minutes in the future          |
| `finishedAt` | date-time    | ISO with offset; only for a completed workout; >= `startedAt`   |

`200` with `WorkoutDto` plus `summary`. Changing `startedAt` of a completed workout rebuilds its
records (their order depends on it). Errors: `404`, `422`.

### DELETE /api/v1/workouts/:id

Deletes the workout for good (any status), with its exercises and sets; rebuilds records if it
was completed. `200 { "message": "Workout deleted" }`. Errors: `404`.

### POST /api/v1/workouts/:id/finish

One transaction: marks it `COMPLETED` with `finishedAt = now`, deletes planned (incomplete) sets
and exercises left without sets, renumbers, rebuilds records of every exercise in it.

```json
{
  "success": true,
  "message": "Workout finished",
  "data": {
    "workout": WorkoutDto,
    "summary": WorkoutSummaryDto,
    "newPersonalRecords": [NewPersonalRecordDto]
  }
}
```

Errors: `404` (unknown, another user's, discarded), `409 "This workout is already finished"`,
`422 "Log at least one set before finishing, or discard the workout."` (nothing is changed).

### POST /api/v1/workouts/:id/discard

Throws away the workout in progress (status `DISCARDED`). `200 { "message": "Workout
discarded" }`. Errors: `404`, `409 "Only a workout in progress can be discarded. Delete it
instead."`.

### POST /api/v1/workouts/:id/exercises

Adds an exercise at the end. Works on in-progress and completed workouts.

| Body field   | Type         | Required | Constraints                         |
| ------------ | ------------ | -------- | ----------------------------------- |
| `exerciseId` | string       | yes      | visible to the user, not archived   |
| `notes`      | string\|null | no       | max 500                             |

`201` with `ActiveWorkoutExerciseDto` (with `target` and `lastTime`). Errors: `404 "Workout not
found"`, `404 "Exercise not found"`, `422` (archived exercise; already 50 exercises).

### PUT /api/v1/workouts/:id/exercises/order

Body: `{ "workoutExerciseIds": string[] }` (1 to 50), naming **every** exercise of the workout
exactly once, in the new order. `200` with `WorkoutDto`. Errors: `404`, `422` ("List every
exercise of this workout exactly once").

### PATCH /api/v1/workouts/:id/exercises/:workoutExerciseId

Body: `{ "notes": string | null }` (required key, max 500). `200` with `WorkoutExerciseDto`.
Errors: `404 "Exercise not found in this workout"`, `422`.

### DELETE /api/v1/workouts/:id/exercises/:workoutExerciseId

Removes the exercise with its sets and closes the position gap; rebuilds records if the workout
is completed. `200 { "message": "Exercise removed" }`. Errors: `404`.

### POST /api/v1/workouts/:id/exercises/:workoutExerciseId/sets

Logs one set (saved immediately) at the end of the exercise.

| Body field        | Type          | Default   | Constraints                       |
| ----------------- | ------------- | --------- | --------------------------------- |
| `setType`         | enum          | `WORKING` | `WARMUP`, `WORKING`, `DROP`       |
| `weightKg`        | number\|null  |           | 0 to 1000, at most 2 decimals     |
| `reps`            | integer\|null |           | 0 to 999                          |
| `durationSeconds` | integer\|null |           | 0 to 86400                        |
| `distanceMeters`  | integer\|null |           | 0 to 1000000                      |
| `rpe`             | number\|null  |           | 1 to 10 in steps of 0.5           |
| `completed`       | boolean       | `true`    | `false` = planned set             |

Fields allowed and required depend on the exercise type (checked by the service; any other
field set is `422 "Not used for ... exercises"`):

| Type              | Allowed                              | Required when completed          |
| ----------------- | ------------------------------------ | -------------------------------- |
| `WEIGHT_REPS`     | `weightKg`, `reps`, `rpe`            | `weightKg`, `reps`               |
| `BODYWEIGHT_REPS` | `weightKg` (added load), `reps`, `rpe` | `reps`                         |
| `DURATION`        | `durationSeconds`, `weightKg`, `rpe` | `durationSeconds`                |
| `DISTANCE_TIME`   | `distanceMeters`, `durationSeconds`, `rpe` | `distanceMeters` or `durationSeconds` |

In a completed workout, sets must be completed.

`201 { "data": { "set": SetDto, "newPersonalRecords": NewPersonalRecordDto[] } }`. Errors:
`404`, `422` (field rules; already 50 sets).

### PATCH /api/v1/workouts/:id/exercises/:workoutExerciseId/sets/:setId

Body: non-empty subset of the set fields (no defaults). The merged result is checked with the
rules above. Completing a planned set stamps `completedAt`; editing a done set keeps its
original time. `200 { "data": { "set", "newPersonalRecords" } }`. Errors: `404 "Set not
found"`, `422` (e.g. `completed: false` in a finished workout).

### DELETE /api/v1/workouts/:id/exercises/:workoutExerciseId/sets/:setId

Deletes the set and closes the gap; rebuilds records if the workout is completed.
`200 { "message": "Set deleted" }`. Errors: `404`.

---

## 9. Stats

Auth: **user**. Only **completed** workouts count. Dates are in the user's timezone; weeks start
on Monday.

Range query (`StatsRangeQuery`):

| Query   | Type | Default | Notes                                                       |
| ------- | ---- | ------- | ----------------------------------------------------------- |
| `range` | enum | `week`  | `week`, `month`, `3m` (this month and the 2 before), `year`, `custom` |
| `from`  | date |         | required with `custom`, not allowed otherwise               |
| `to`    | date |         | required with `custom`; >= `from`; range at most 5 years    |

### GET /api/v1/stats/overview

Query: range (default `week`). `200` with `StatsOverviewDto`:

```json
{
  "range": { "from": "2026-12-07", "to": "2026-12-13" },
  "timezone": "Asia/Dhaka",
  "workoutCount": 3, "totalVolumeKg": 12450, "totalDurationSeconds": 10800, "setCount": 54,
  "currentStreakWeeks": 4, "longestStreakWeeks": 9,
  "recentPersonalRecords": [
    { "id": "cm...", "exerciseId": "cm...", "exerciseName": "Barbell Squat", "type": "E1RM",
      "value": 120.5, "weightKg": null, "previousValue": 117, "achievedAt": "...", "workoutId": "cm..." }
  ]
}
```

Volume and set counts use working and drop sets (warm-ups excluded). The current streak counts
back from this week, or from last week if this week has no workout yet. Errors: `422`.

### GET /api/v1/stats/muscle-volume

Query: `weekStart` (date, optional; any date in the week, moved back to Monday; default this
week). `200` with:

```json
{
  "weekStart": "2026-12-07", "weekEnd": "2026-12-13", "timezone": "UTC",
  "muscles": [{ "muscleGroupId": "cm...", "name": "Chest", "sets": 7.5, "primarySets": 6, "secondarySets": 3 }]
}
```

`sets = primary x 1 + secondary x 0.5`. Every muscle group is listed (zeros included), most sets
first.

### GET /api/v1/stats/exercises

Paginated list of exercises the user has logged (at least one completed set in a completed
workout), most recently trained first. Query: `page`, `limit`, `search` (max 100,
case-insensitive; `%` and `_` are literal). Item: `{ exerciseId, name, type, sessionCount,
lastPerformedAt }`.

### GET /api/v1/stats/exercises/:id

Query: optional range; **all time** when `range` is omitted (`from`/`to` need `range=custom`).
`200` with `ExerciseStatsDto`:

- `exercise`: `{ id, name, type, muscles: [{ name, role }] }`
- `range`: `{ from, to }` or `null` (all time); `timezone`
- `series`: one point per workout, oldest first: `{ workoutId, date, startedAt, bestE1rmKg,
  topWeightKg, volumeKg, workingSets, bestReps, totalReps, bestDurationSeconds,
  totalDurationSeconds, totalDistanceMeters }`
- `bests`: current best per record type (one per weight for `MAX_REPS_AT_WEIGHT`)
- `personalRecords`: every record row, newest first, baselines included (`previousValue: null`)
- `lastSessions`: up to 10, newest first: `{ workoutId, workoutName, date, startedAt, sets }`

Errors: `404 "Exercise not found"` (unknown or another user's custom), `422`.

### GET /api/v1/stats/calendar

Query: `month` (`YYYY-MM`, default this month). `200`:

```json
{
  "month": "2026-11", "timezone": "UTC",
  "days": [{ "date": "2026-11-03", "workouts": [{ "id": "cm...", "name": "Push A", "startedAt": "..." }] }]
}
```

Only days with workouts are listed. Errors: `422` (`2026-13`).

---

## 10. Body weight

Auth: **user**. One entry per day. Weight in kg: **20 to 500**, at most 2 decimals. Entry:
`{ "id": "cm...", "date": "2026-12-09", "weightKg": 81.4 }`.

### GET /api/v1/body-weight

Paginated, newest date first. Query: `page`, `limit`, `from`, `to` (dates, inclusive,
`to >= from`).

### GET /api/v1/body-weight/trend

Query: range as in Stats, but default **`3m`**. `200`:

```json
{
  "range": { "from": "2026-10-01", "to": "2026-12-31" },
  "points": [{ "date": "2026-12-09", "weightKg": 81.4, "trendKg": 81.62 }],
  "changeKg": -1.2
}
```

`trendKg` is the average of entries in the 7 days up to and including that date (entries before
`from` feed the first points). `changeKg` = last trend - first trend, `null` with fewer than 2
points.

### POST /api/v1/body-weight

Body: `{ "date": "YYYY-MM-DD", "weightKg": number }` (both required). `201` with the entry.
Errors: `409 "You already logged your body weight for this date. Edit that entry instead."`,
`422` (out of range, bad date format, date in the future in the user's timezone).

### GET /api/v1/body-weight/:id

`200` with the entry. Errors: `404 "Body weight entry not found"`.

### PATCH /api/v1/body-weight/:id

Body: non-empty subset of `date`, `weightKg`. `200` with the entry. Errors: `404`, `409` (date
taken), `422`. The body is validated before ownership, so an invalid body is `422` even for
someone else's id.

### DELETE /api/v1/body-weight/:id

`200 { "message": "Entry deleted" }`. Errors: `404`.

---

## 11. Admin

Auth: **admin** for every route. No session: `401`. A non-admin (role `USER`): **`403 "You do
not have permission to do this"`** (not 404). The role is read from the database on each request,
so a promotion or demotion applies at once. Admins are made with a server-side script
(`apps/api/src/scripts/set-role.ts`), not through the API.

### Shared exercise library

#### GET /api/v1/admin/exercises

Paginated list of **shared** exercises only (never users' custom ones), sorted by name.

| Query           | Type   | Default  | Notes                            |
| --------------- | ------ | -------- | -------------------------------- |
| `page`, `limit` |        | 1, 20    |                                  |
| `search`        | string |          | max 100, name contains           |
| `archived`      | enum   | `active` | `active`, `archived`, `all`      |
| `equipment`     | enum   |          |                                  |
| `type`          | enum   |          |                                  |

#### POST /api/v1/admin/exercises

Same body as `POST /exercises`. Creates a shared exercise everyone sees. `201` with
`ExerciseDto` (`isCustom: false`). Errors: `409` (shared name taken), `422`.

#### PATCH /api/v1/admin/exercises/:id

Same body as `PATCH /exercises/:id`. `200` with `ExerciseDto`. Errors: `404` (unknown or a
user's custom exercise), `409`, `422`.

#### POST /api/v1/admin/exercises/:id/archive

Shared exercises are archived, never deleted (history refers to them). Hidden from users'
lists, still readable by id. `200` with `ExerciseDto`. Errors: `404`.

#### POST /api/v1/admin/exercises/:id/restore

Un-archives. `200` with `ExerciseDto`. Errors: `404`.

### Monitoring

#### GET /api/v1/admin/overview

Query: `range` = `7d`, `30d` (default) or `90d`. Everything is over **UTC** days. `200` with
`AdminOverviewDto`:

```json
{
  "range": "30d", "from": "2026-11-11", "to": "2026-12-10",
  "users": { "total": 120, "newInRange": 14, "verified": 110, "suspended": 2 },
  "activity": { "activeUsers": 41, "workouts": 380, "sets": 6400, "volumeKg": 512000 },
  "segments": { "REGULAR": 20, "ACTIVE": 15, "LAPSED": 30, "NEVER": 55 },
  "daily": [{ "date": "2026-11-11", "workouts": 12, "activeUsers": 9, "signups": 1 }],
  "topUsers": [AdminTopUserDto]
}
```

`topUsers`: the 10 users with the most finished workouts in the range: `{ id, name, email,
workouts, sets, volumeKg, activeDays, lastWorkoutAt, segment }`.

Activity segments (from finished workouts, UTC weeks): `REGULAR` = trained in at least 3 of the
last 4 weeks; `ACTIVE` = not regular but trained in the last 14 days; `LAPSED` = trained before,
not in the last 14 days; `NEVER` = no finished workout. Errors: `422` (`range=1y`).

### Users

`AdminUserDto`: `{ id, name, email, role, status, emailVerified, createdAt, workoutCount,
workoutsLast30Days, lastWorkoutAt, lastLoginAt, segment }`.

#### GET /api/v1/admin/users

Paginated.

| Query           | Type   | Default  | Notes                                       |
| --------------- | ------ | -------- | ------------------------------------------- |
| `page`, `limit` |        | 1, 20    |                                             |
| `search`        | string |          | max 100; name or email, case-insensitive    |
| `status`        | enum   | `all`    | `all`, `ACTIVE`, `SUSPENDED`                |
| `segment`       | enum   |          | `REGULAR`, `ACTIVE`, `LAPSED`, `NEVER`      |
| `sort`          | enum   | `newest` | `newest`, `last-active`, `most-active`      |

#### GET /api/v1/admin/users/:id

`200` with `AdminUserDetailDto`:

```json
{
  "user": AdminUserDto,
  "settings": { "unit": "KG", "timezone": "Asia/Dhaka" },
  "counts": { "routines": 3, "customExercises": 2, "personalRecords": 17, "bodyWeightEntries": 40 },
  "activity": { "firstWorkoutAt": "...", "activeWeeksLast4": 3 },
  "recentEvents": [{ "type": "LOGIN", "createdAt": "...", "ip": "203.0.113.5", "actorName": null }]
}
```

`recentEvents`: the user's last 15 security events (logins, failed logins, password changes,
suspensions, admin views), newest first; `actorName` is the admin for admin actions.

**Opening a user detail writes an `ADMIN_VIEWED_USER` security event** (admin as actor, with IP
and user agent), at most once per admin and user per **10 minutes**. Viewing your own account
writes nothing. Errors: `404 "User not found"`.

#### POST /api/v1/admin/users/:id/suspend

One transaction: status `SUSPENDED`, **all the user's sessions deleted** (logged out at once),
`ACCOUNT_SUSPENDED` event with the admin as actor. Repeating it changes nothing.
`200 { "data": AdminUserDto, "message": "Account suspended" }`.

Errors: `400 "You can't suspend your own account"`, `403 "Admin accounts can't be suspended
here"`, `404 "User not found"`.

#### POST /api/v1/admin/users/:id/unsuspend

Status back to `ACTIVE`, `ACCOUNT_UNSUSPENDED` event. `200 { "data": AdminUserDto, "message":
"Account reactivated" }`. Same errors as suspend.

### Read-only views of one user's data

GET only. They call the same services as the user's own screens, with the viewed user's id from
the URL, so responses have **exactly the shapes of the user's own endpoints** and use the viewed
user's timezone. Nothing here writes, and these routes do **not** write an `ADMIN_VIEWED_USER`
event (only `GET /admin/users/:id` does). An unknown `:id` is `404 "User not found"`, checked
before the query is validated. A sub-resource that belongs to another user is `404`.

| Method + URL                                            | Query                     | Same as                       |
| ------------------------------------------------------- | ------------------------- | ----------------------------- |
| `GET /api/v1/admin/users/:id/stats/overview`            | range (default `week`)    | `GET /stats/overview`         |
| `GET /api/v1/admin/users/:id/stats/muscle-volume`       | `weekStart`               | `GET /stats/muscle-volume`    |
| `GET /api/v1/admin/users/:id/stats/exercises`           | `page`, `limit`, `search` | `GET /stats/exercises`        |
| `GET /api/v1/admin/users/:id/stats/exercises/:exerciseId` | optional range          | `GET /stats/exercises/:id`    |
| `GET /api/v1/admin/users/:id/stats/calendar`            | `month`                   | `GET /stats/calendar`         |
| `GET /api/v1/admin/users/:id/workouts`                  | `page`, `limit`, `from`, `to` | `GET /workouts`           |
| `GET /api/v1/admin/users/:id/workouts/:workoutId`       |                           | `GET /workouts/:id`           |
| `GET /api/v1/admin/users/:id/routines`                  | `page`, `limit`, `includeArchived` | `GET /routines`      |
| `GET /api/v1/admin/users/:id/body-weight`               | `page`, `limit`, `from`, `to` | `GET /body-weight`        |
| `GET /api/v1/admin/users/:id/body-weight/trend`         | range (default `3m`)      | `GET /body-weight/trend`      |

`PATCH`/`DELETE` on these paths do not exist (`404 "Route not found"`).

---

## 12. Shared types

All request schemas and response DTOs live in `packages/shared/src` and are exported from
`@aurafit/shared`:

| File           | Contents                                                                  |
| -------------- | ------------------------------------------------------------------------- |
| `api.ts`       | `ApiResponse`, `PaginationMeta`, `FieldError`, `HealthResponse`           |
| `pagination.ts`| `paginationQuerySchema` (default 20, max 100)                             |
| `auth.ts`      | password rules, roles, statuses, `MeData`, `settingsUpdateSchema`, `deleteAccountSchema` |
| `exercises.ts` | exercise enums, schemas, `ExerciseDto`, `MuscleGroupDto`                  |
| `routines.ts`  | routine schemas, `RoutineDto`                                             |
| `workouts.ts`  | workout and set schemas, `WorkoutDto`, `SetDto`, `FinishWorkoutDto`, suggestions |
| `stats.ts`     | stats, calendar, body weight and export schemas and DTOs                  |
| `admin.ts`     | admin queries, segments, `AdminUserDto`, `AdminOverviewDto`, `AdminUserDetailDto` |

Manual example requests: `apps/api/requests.http`.
