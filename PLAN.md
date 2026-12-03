# V1 Plan

What's in scope, in rough order. Claude should only build work in the **current phase** unless asked; later phases are "don't build yet".

Status key: `[x]` done · `[~]` partly done · `[ ]` not started
Phase order is a suggestion — reorder freely.

**Current phase: 1.** Dashboard UI work (Phase 3) is also in progress on the `dashboard-ui` branch.

_Last updated: 2026-12-01_

---

## Phase 0 — Setup & foundations
- [x] Vite + React + TS frontend, Express + TS backend
- [x] Remove boilerplate extras (TanStack Router, translation lib, Docker)
- [x] Storybook installed
- [x] Supabase project + CLI migrations
- [x] Backend unit tests set up (Vitest): `getActionTypeForChange`, `getCloseDecision`, `getEditDecision`, `getSlaDeadlines`
- [ ] Backend integration tests for services/SQL. Needs a separate test DB (local Supabase requires Docker Desktop), so revisit once the services settle.
- [ ] Shared types: root `shared/` folder with generated Supabase types plus app types; replace the duplicated FE/BE types (**D-08**)
- [ ] Remove remaining boilerplate leftovers (items marked "unused" / "empty" in `FILE_STRUCTURE.md`)

## Phase 1 — Core ticket loop (current)
- [x] Sign up / sign in / sign out (email + password)
- [x] Collect a name at sign up. Without it, `users.name` stays NULL and history shows "Unknown" (the `handle_new_user` trigger reads `raw_user_meta_data->>'name'`)
- [x] Create ticket (title, description, priority) with SLA due dates
- [x] View your tickets list
- [x] Ticket detail page: edit title, description, priority, status
  - [x] Fix type errors: `<Select onValueChange>` passes `string | null` to `setPriority` / `setStatus`
  - [x] Wire up the "Go back" button
- [x] Comments on a ticket
- [x] Ticket history / audit trail
  - [x] Move history writes to the backend, in one transaction with the change (**D-02**)
  - [x] One entry per changed field with specific action types (**D-04**)
  - [x] Decide the `changed_fields` shape (**D-19**)
  - [x] Make `changed_fields` NOT NULL via migration (**D-05**)
  - [x] Log a `created` entry when a ticket is created
  - [x] Show the `changed_fields` details in the history UI (e.g. "Status: open → pending")
- [x] Account page: view/edit name. Remove `permLevel` from `PATCH /api/profile` (**D-06**)
- [x] Recalculate SLA deadlines from `NOW()` when priority changes; skip `response_due_at` if already responded (**D-15**)
- [x] Close ticket: `POST /api/tickets/:id/close` + "Close ticket" button (**D-01**, **D-17**)
- [x] Show comment author name (comments currently show only message + timestamp)
- [x] Human-readable dates in comments/history (`formatDateTime` in `common/utilities.ts`)

## Phase 2 — Roles & agent workflow
- [~] Role-based ticket visibility and edit rules (**D-03**). Edit rules done (`PATCH`); visibility (list/detail, comments, history) still owner-only
  - [ ] Let agents/admins see all tickets in `GET /api/tickets` and `GET /api/tickets/:id`. Until then they can edit/close other people's tickets via the API but can't open them in the UI.
  - [ ] Ticket page: only show the status options the current user can set (a `user` can only pick "Closed"; the backend already refuses the rest). Needs the page to know the user's permission level.
  - [ ] Decide whether users should get `404` instead of `403` when editing/closing someone else's ticket. `GET` returns 404, so the 403 confirms the ticket exists (low risk with UUIDs).
- [ ] Assign / unassign tickets (Assigned to)
- [ ] Reopen tickets: agents/admins only, from `resolved`/`closed`, goes to `in_progress`, SLA recalculated from the time of reopening (**D-09**)
- [ ] Track `first_responded_at` (first agent reply)
- [ ] Admin-only endpoint + UI to change a user's permission level (**D-06**)

## Phase 3 — Dashboard
- [~] Dashboard layout (currently mock data; `Dashboard` / `DashMvp` duplicated)
- [ ] Ticket table view with real data (TanStack Table)
- [ ] Filtering (status, priority, assignee) and sorting
- [ ] Stat cards from real data (open, unassigned, due today, SLA at risk)
- [ ] Wire up sidebar nav items (currently `#` placeholders)

## Phase 4 — Extended ticket fields
From the original ticket page wishlist:
- [ ] SLA display on ticket (due dates, at-risk / breached)
- [ ] Last updated at / Created at / Submitted by on ticket page
- [ ] Incident type
- [ ] Team assigned to
- [ ] Incident ID (human-readable, separate from UUID)
- [ ] Update timeline (visual history)
- [ ] Attachments section

## Fixes & deploy readiness
Not tied to a phase. Fix these before relying on the deployed (Vercel) app. Details are in `CONTEXT.md` → Known issues / Unverified assumptions.
- [x] Fix the import case mismatch: renamed `context/authContext.tsx` to `AuthContext.tsx` to match the imports
- [x] Route `/api` in production: `frontend/vercel.json` rewrites `/api/*` to `https://ticket-manager-be.vercel.app`
- [x] Backend on Vercel: export the Express `app`; `app.listen` only runs locally
- [ ] Use Supabase's connection pooler for `pg` in serverless (port 6543). **You:** set the backend's `SUPABASE_POSTGRESS_CONNECTION_STRING` in Vercel to the Transaction pooler string (explained in `db.ts`)
- [x] Patch dependency vulnerabilities with `npm audit fix --legacy-peer-deps`: backend 5 → 0, frontend 71 → 2 (dev-only `glob`/`minimatch` via Storybook; need a Storybook upgrade)
- [x] Point the git remote at the renamed GitHub repo (`Chronos-Ticketing-System`)
- [x] Fix ESM imports for Vercel: production crashed with `ERR_MODULE_NOT_FOUND` on extensionless imports. Added `.js` to relative imports and set `"module": "NodeNext"` so `tsc` enforces it
- [ ] **You:** add `SUPABASE_POSTGRESS_CONNECTION_STRING` to the backend's Vercel env vars (the project only has the integration's `POSTGRES_*` vars)
- [ ] **You:** add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` to the frontend's Vercel env vars; remove the server secrets the Supabase integration added there

## Later / maybe
- [ ] Guest login
- [ ] Google sign-in (button exists in `auth.tsx`, not wired)
- [ ] Forgot password
- [ ] Per-user action history on the Account page (idea from a comment in `types.ts`)

---

## Scratch notes
Free-form thinking that hasn't become a task yet goes here.
