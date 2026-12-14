# CLAUDE.md — Chronos Ticket Manager

## Project
Ticket management app. Users raise tickets; tickets can be assigned, commented on, prioritised and moved through statuses. Every change is recorded in a ticket history.
<!-- TODO: one line on who uses it (internal support team? customers?) -->

Developed on **Windows**. Prefer cross-platform commands; use PowerShell syntax when giving shell commands.

**Reference docs** (read when relevant, don't duplicate here):
- `PLAN.md` — phased v1 scope. **Only build work in the current phase** unless I ask.
- `DECISIONS.md` — design decisions and open questions. Check it before proposing a design; don't reopen a `Decided` entry without a new reason.
- `CONTEXT.md` — API endpoints, frontend routes, full DB schema, env var names, known issues, unverified assumptions
- `FILE_STRUCTURE.md` — annotated map of every file and folder
- `CV_NOTES.md` — raw material for CV bullets about this project (local only, gitignored)

## Repo layout
Two separate npm projects, each with its own `package.json`, plus a root `package.json` that only holds the Supabase CLI.
- `frontend/` — React SPA. Path alias `@/` → `frontend/src/`
- `backend/` — Express API (`src/routes` → `src/controllers` → `src/services`). It's native ESM on Vercel, so relative imports need a `.js` extension (`"../db.js"`); `tsc` (`"module": "NodeNext"`) enforces this.
- `backend/supabase/migrations/` — **the source of truth for the DB schema**. `backend/src/schema.sql` is outdated; don't trust it.

## Stack
React 19 + TypeScript + Vite · shadcn/ui (Base UI) + Tailwind v4 · TanStack Query v5 · TanStack Table v9 · react-router-dom v7 · Express 5 + `pg` (raw SQL, no ORM) · Supabase (Auth + PostgreSQL)

Raw SQL is deliberate: I'm using it to get better at SQL. Don't suggest an ORM or query builder. When writing non-trivial SQL, briefly explain how it works.

## Commands
| Task | Command |
|---|---|
| Frontend dev | `cd frontend; npm run dev` (proxies `/api` → `localhost:8000`) |
| Backend dev | `cd backend; npm run dev` (tsx watch, port 8000) |
| Frontend type check | `cd frontend; npx tsc -b` |
| Frontend lint | `cd frontend; npm run lint` |
| Backend type check | `cd backend; npx tsc --noEmit` |
| Storybook | `cd frontend; npm run storybook` |
| Storybook tests | `cd frontend; npx vitest run --project storybook` (headless Chromium via Playwright; one-time setup: `npx playwright install chromium`) |
| Backend tests | `cd backend; npm test` (Vitest, single run) · `npm run test:watch` (reruns on save) |
| Frontend tests | `cd frontend; npm test` (Vitest `unit` project, jsdom, `src/**/*.test.{ts,tsx}`) · `npm run test:watch` |
| New migration | `cd backend; npx supabase migration new <name>` |

## Architecture
Target request flow:
React component → hook (React Query) → API client → Express route → controller → service → Supabase/PostgreSQL

**Current reality:** there are no custom hooks or API client yet. Pages define `fetch` functions inline and call `useQuery`/`useMutation` directly (e.g. `pages/Ticket.tsx`). Don't introduce the hooks/API-client layer as a side effect of another task; propose it separately.

Rules:
- **Business logic lives in services.** Controllers handle HTTP only (parse request, call service, shape response, status codes).
- New frontend data access should move toward the target flow (hooks → API client) when we agree to build that layer.
- After mutations, invalidate the relevant React Query keys rather than manually patching state, unless there's a reason.
- Use existing shadcn/ui components (`frontend/src/components/ui/`) before creating new UI primitives. Don't hand-edit generated `ui/` files without reason.
- Styling (D-07): shadcn + Tailwind is primary. SCSS only for minor style changes. Mantine is installed but **don't use it** unless I say so or you ask first.
- DB columns are `snake_case` and returned as-is to the frontend. Request bodies use `camelCase`.
- **Testing:** put business rules (permissions, status transitions, SLA maths, history action types) in small pure functions that take inputs and return a decision, so they can be unit-tested without the database. Tests go next to the file they test as `*.test.ts`, and use `it.each` tables for rule cases. Don't write tests that hit the real Supabase DB.
- Types are currently duplicated in `frontend/src/common/types.ts` and the backend services. Keep both in sync when changing one.

## Authentication
- Supabase Auth handles sign-in (`frontend/src/context/AuthContext.tsx`, used via `useAuth()`). The frontend sends `session.access_token` as a Bearer token.
- The backend's `requireAuth` (`backend/src/middleware/authMw.ts`) verifies the JWT against Supabase's JWKS and sets `req.user.sub` (user ID) and `req.user.appRole` (`perm_level` from `public.users`).
- Use **the authenticated user's ID from the token**. Never trust a user ID, role or permission level sent in the request body or params for ownership/permission checks.
- `public.users` rows are created automatically by the `on_auth_user_created` trigger (`handle_new_user`). Don't insert users manually.

## Database & migrations
- Schema changes go through **Supabase CLI migrations** only, as version-controlled files. Never suggest editing the remote/production DB directly.
- Before writing a migration, inspect the existing migration history.
- Never edit a migration that's already been applied. Create a new one.
- Show me the migration SQL for review before applying it.
- When proposing a change, explain the effect on existing data, foreign keys, indexes, constraints and application code.
- Note: RLS policies on `users` previously caused migration errors and are commented out. Flag it if a change depends on RLS.

## Terms (UI ↔ database)
Use these names consistently in code, UI copy and conversation.

| Term | Database | Meaning |
|---|---|---|
| Ticket | `tickets` | A support request |
| Title | `tickets.title` | Short summary of a ticket (older schema called this `subject`; use `title`) |
| Creator / reporter | `tickets.created_by` | User who raised the ticket (was `user_id`) |
| Assignee | `tickets.assigned_to` | User responsible for working the ticket (nullable = unassigned) |
| Comment | `ticket_comments` | A message on a ticket (`message`, `created_by`) |
| Status | `tickets.status` (enum `ticket_status`) | `open`, `in_progress`, `pending`, `resolved`, `closed` |
| Priority | `tickets.priority` (enum `ticket_priority`) | `low`, `medium`, `high`, `urgent` |
| Permission level | `users.perm_level` (enum `perm_level`) | `user` (default), `agent`, `admin`. Was `users.role`. |
| SLA policy | `sla_policies` | Response/resolution targets per priority; sets `tickets.response_due_at` / `resolution_due_at` on create |
| History entry | `ticket_history` | Audit record of an action on a ticket (`action_type` enum `ticket_action_history`, `changed_fields` jsonb) |

<!-- `resolved` vs `closed`: see DECISIONS.md D-01 -->

All IDs are UUIDs. `public.users.id` = `auth.users.id`.

## How to work with me
- Inspect the relevant code before suggesting changes; reuse existing hooks, services, components and utilities.
- For anything touching more than one layer or file, **propose a plan first and wait for my OK**.
- Keep changes focused on the task. Mention unrelated issues briefly; don't fix them.
- Prefer simple, conventional solutions. No new dependencies without asking.
- Explain important decisions and trade-offs; skip explanations of obvious syntax.
- Ask before guessing on anything involving security, data integrity or architecture.
- Clearly separate what you know from the code, what you're assuming, and what you recommend.
- When you change routes, endpoints, schema or folder layout, update `CONTEXT.md` / `FILE_STRUCTURE.md` to match.
- When a task depends on an `Open` decision in `DECISIONS.md`, stop and ask me rather than picking one. When I make a decision, record it there (decision + why).
- When a `PLAN.md` item is finished, tick it off.
- When we finish something CV-worthy (a `PLAN.md` item, a tricky bug, a security fix, a design decision, a new technique), append an entry to the Log in `CV_NOTES.md`: what, how (tech/technique), why it was hard or the decision behind it, and evidence (numbers, commit, file, `D-xx`). Facts, not polished bullets. Mention in your reply that you added it.

## Lessons learned
<!-- Add a line here each time Claude repeats a mistake. -->
