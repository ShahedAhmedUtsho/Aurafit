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
