# V1 Plan

What's in scope, in rough order. Claude should only build work in the **current phase** unless asked; later phases are "don't build yet".

Status key: `[x]` done · `[~]` partly done · `[ ]` not started
Phase order is a suggestion — reorder freely.

**Current phase: 2 — Roles & agent workflow** (started 2026-12-06). Built in slices: visibility (done) → assign (done) → reopen → first response → admin permission endpoint. The dashboard layout (Phase 3) is already merged into `Backend-Core`.

_Last updated: 2026-12-17_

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

## Phase 1 — Core ticket loop (done)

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

- [x] Role-based ticket visibility and edit rules (**D-03**)
  - [x] Let agents/admins see all tickets in `GET /api/tickets` and `GET /api/tickets/:id`; comments and history check visibility too
  - [x] Ticket page: only show the status options the current user can set (a `user` sees their current status + "Closed")
  - [x] `404` instead of `403` for tickets the caller can't see, on every ticket endpoint (**D-29**)
- [x] Assign / unassign tickets (Assigned to): agents/admins only, assignee must be agent/admin (**D-31**, **D-35**). Tested against the real DB while signed in (2026-12-13)
- [ ] Reopen tickets: `POST /api/tickets/:id/reopen`, agents/admins only, from `resolved`/`closed`, goes to `in_progress`, SLA recalculated from the time of reopening; `PATCH` refuses status changes out of `resolved`/`closed` (**D-09**, **D-32**)
- [ ] Track `first_responded_at`: first comment by an agent/admin who isn't the creator (**D-33**)
- [ ] Admin-only endpoint + UI to change a user's permission level; admins can't change their own (**D-06**, **D-34**)

## Phase 3 — Dashboard

Spec: `DASHBOARD_REQUIREMENTS.md` (decisions D-20 to D-28).

- [~] Dashboard layout. Mock chart and stat cards replaced by the Help Desk header + ticket table (2026-12-13). `DashMvp` page, route and sidebar link deleted 2026-12-06 (**D-25**)
- [~] Ticket table view with real data (TanStack Table), for agents/admins only (**D-23**). Done (2026-12-13): list query with requester, SLA policy durations and latest comment; every column, read-only; live SLA countdown (`sla.ts`, `useNow`). Still to do: grouping by SLA bucket, then the remaining build-order steps in `DASHBOARD_REQUIREMENTS.md` §9. Not yet tested against the real DB
- [~] Filtering (status, priority, assignee) and sorting. Done (2026-12-13): status tabs, search, Priority and Assignee filters, Awaiting reply, faceted counts (`ticketFilters.ts`, tested). Rows are sorted by time left on the SLA. Still to do: clickable column sorting if wanted. No SLA bucket filter (**D-37**)
- [~] SLA health bar and stat cards from real data: Overdue, Due soon, On schedule; display only (**D-26**, **D-37**). Built 2026-12-14 (`SlaHealth.tsx`, `countBySlaState` tested). Not yet checked in the browser
- [ ] **Later:** Resolved bar segment + Resolved this week card. Needs a backend count; open questions in **D-37**
- [x] Sidebar nav items: placeholder links (Documents, Preferences, Support Center, Search Tickets) and the Billing/Notifications menu items removed; the remaining links work, and Log out signs out, clears the query cache and goes to `/signin` (2026-12-15)
- [x] My Tickets page (`/tickets`): tickets you created, for every permission level, in the dashboard table's `"mine"` variant; shared `SiteHeader` (**D-38**, 2026-12-15). Not yet checked in the browser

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
- [x] Fix ESM imports for Vercel: production crashed with `ERR_MODULE_NOT_FOUND` on extensionless imports. Added `.js` to relative imports and set `"module": "NodeNext"` so `tsc` enforces it
- [x] Patch dependency vulnerabilities with `npm audit fix --legacy-peer-deps`: backend 5 → 0, frontend 71 → 2 (dev-only `glob`/`minimatch` via Storybook; need a Storybook upgrade)
- [x] Point the git remote at the renamed GitHub repo (`Chronos-Ticketing-System`)
- [ ] **You:** add `SUPABASE_POSTGRESS_CONNECTION_STRING` to the backend's Vercel env vars, using Supabase's Transaction pooler string (port 6543; see `db.ts`). The project only has the integration's `POSTGRES_*` vars (checked 2026-12-06)
- [ ] **You:** add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` to the frontend's Vercel env vars, and remove the server secrets the Supabase integration added there (still missing / present on 2026-12-06)
- [x] Merge PR #4 (`Backend-Core` → `main`) so Vercel deploys the fixes. Merged 2026-12-07 (`a3e08fd`); both production deploys succeeded, and `GET /api/tickets` without a token now returns 401 instead of 500
- [x] Fix the frontend Vercel build: every deploy failed because a plain `npm install` hit ERESOLVE (`@vitest/coverage-v8` 4.1.10 pinned `@vitest/browser` 4.1.10 while the other Vitest packages were on 4.1.12). Bumped coverage-v8 to 4.1.12 (`f033a83`)
- [ ] After deploying: check the backend logs and test the live endpoints while signed in (needs the env vars above; the unauthenticated 401 doesn't touch the DB)

## Later / maybe

- [~] Welcome page at `/landing` for signed-out visitors (D-39): pitch, four feature cards, Continue as guest / Sign in buttons (was Get started / Sign in / Try the demo; changed 2026-12-19). Signed-in users who open `/landing` go to `/dashboard` (2026-12-15)
  - [x] Replace the "Dashboard screenshot" placeholder with a real screenshot of the dashboard (`src/assets/LandingDashHero.png`)
  - [~] Feature cards are a bento grid (wide/narrow cards, image on top, Learn more below). **You:** take a screenshot for each of the four cards; then set `image` on its entry in `features` in `Landing.tsx` (they show a placeholder until then)
  - [ ] The bento cards' **Learn more** buttons are cosmetic (no click handler). Decide where they go (a section further down the page, or a features page)
  - [x] **Make "Continue as guest" actually work (guest login into the full app).** Done 2026-12-19 (D-41): Supabase anonymous sign-in, guests are `agent` named "Guest" (migration `20261219194342`). Tested end to end: guest lands on `/dashboard`, sees all tickets, can assign and comment
  - [ ] **Reset guest data.** Decide how guest users and the tickets/comments they create get cleaned up (e.g. scheduled cleanup on `is_anonymous`, or a seeded demo dataset). Also hide guests from the assignee picker (`/api/users/assignable`). Note that guests who added an email are no longer `is_anonymous` (`CONTEXT.md` → Known issues)
  - [ ] **CAPTCHA on auth (Cloudflare Turnstile recommended over hCaptcha:** usually no puzzle, free with no request limit). Supabase's CAPTCHA setting covers email sign-up, email/password sign-in, anonymous sign-in and password reset, so **don't enable it in Supabase until the frontend sends `captchaToken`**, or all of those break. Steps: create the Turnstile widget (hostnames `localhost` + Vercel domain) → add the widget to `Landing.tsx` (guest) and `auth.tsx` (sign in/up), passing the token in `options.captchaToken`; site key in a new `VITE_TURNSTILE_SITE_KEY` → put the secret key in Supabase → Authentication → Attack Protection and enable it → test all three flows. Decide first: `@marsidev/react-turnstile` (new dependency) or a small hand-written wrapper that loads Cloudflare's script
- [x] Google sign-in and sign-up (D-40), done 2026-12-17: the button in `auth.tsx` calls `signInWithGoogle` (`AuthProvider.tsx`); sign-in/sign-up errors now show under the form
  - [x] Google Cloud OAuth client (own project, External, testing mode) + Google provider enabled in Supabase + redirect URLs (steps in `CONTEXT.md` → Google sign-in)
  - [x] Tested: Google sign-in and sign-up work (2026-12-17). An existing email/password user who signs in with Google keeps the same account (confirmed). Name fill-in and the cancelled-sign-in case are still listed in `CONTEXT.md` → Unverified assumptions
  - [ ] **You:** before sharing the app, publish the Google app (Google Auth Platform → Audience → Publish app); in testing mode only listed test users can sign in
- [ ] Forgot password
- [ ] Per-user action history on the Account page (idea from a comment in `types.ts`)

---

## Scratch notes

Free-form thinking that hasn't become a task yet goes here.

- Login and sign up buttons still appear when logged in
- Need to change the UI for the sidebar, probably a whole new different one. Look for a new already made component
- Sidebar takes 500 years to load on prod
- Sidebar fails to fetch profile on prod
- Need to check if the backend vercel project has the corret env vars
