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
- [x] Account page: view/edit name. Remove `permLevel` from `PATCH /api/profile` (**D-06**). Name editing later removed from the UI (**D-45**)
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
- [x] Account page redesign: read-only profile header + Personal details / Account details cards; no editing (**D-45**, 2026-12-21). Not yet checked in the browser

## Phase 3 — Dashboard

Spec: `DASHBOARD_REQUIREMENTS.md` (decisions D-20 to D-28).

- [~] Dashboard layout. Mock chart and stat cards replaced by the Help Desk header + ticket table (2026-12-13). `DashMvp` page, route and sidebar link deleted 2026-12-06 (**D-25**)
- [~] Ticket table view with real data (TanStack Table), for agents/admins only (**D-23**). Done (2026-12-13): list query with requester, SLA policy durations and latest comment; every column, read-only; live SLA countdown (`sla.ts`, `useNow`). Still to do: grouping by SLA bucket, then the remaining build-order steps in `DASHBOARD_REQUIREMENTS.md` §9. Not yet tested against the real DB
- [~] Filtering (status, priority, assignee) and sorting. Done (2026-12-13): status tabs, search, Priority and Assignee filters, Awaiting reply, faceted counts (`ticketFilters.ts`, tested). Rows are sorted by time left on the SLA. Still to do: clickable column sorting if wanted. No SLA bucket filter (**D-37**)
- [~] SLA health bar and stat cards from real data: Overdue, Due soon, On schedule; display only (**D-26**, **D-37**). Built 2026-12-14 (`SlaHealth.tsx`, `countBySlaState` tested). Not yet checked in the browser
- [ ] **Later:** Resolved bar segment + Resolved this week card. Needs a backend count; open questions in **D-37**
- [x] Sidebar nav items: placeholder links (Documents, Preferences, Support Center, Search Tickets) and the Billing/Notifications menu items removed; the remaining links work, and Log out signs out, clears the query cache and goes to `/signin` (2026-12-15)
- [x] Sidebar in two labelled sections: **Work** (Dashboard `/`, My Tickets `/tickets`) and **Account** (Profile, Security). Replaces the single flat list in `app-sidebar.tsx`. Built 2026-12-21; type check, lint and unit tests pass. Not yet checked in the browser
  - [x] Split `navMain` into two groups, each with a `SidebarGroupLabel` (shadcn `ui/sidebar` already has it)
  - [x] Move the profile page from `/account` to `/account/profile` (**D-46**). Redirect `/account` to `/account/profile` so old links still work, and update the other links to it (e.g. the user menu in `nav-user.tsx`)
  - [x] Security page at `/account/security` (**D-46**)
    - [x] Email/password users, including those with Google linked too: new password + confirm form, calls `supabase.auth.updateUser({ password })`. Show the rules next to the field and tick each one off as the user types: at least 6 characters, at least one letter, at least one digit. Disable submit until all pass and the two fields match
    - [x] Guests and Google-only users: no form. Show a short notice instead (guests: "Guest accounts don't have a password"; Google-only: "You sign in with Google, so there's no password to change here")
    - [x] Put the rule check in a small pure function (e.g. `checkPasswordRules`) with an `it.each` test. Same for "can this user change their password": `app_metadata.providers` includes `email` and not `is_anonymous`
    - [x] Check with the linked test account (email/password + Google) that `app_metadata.providers` lists both `email` and `google`. The rule above depends on it. Checked by hand (2026-12-27): the linked account gets the form
    - [x] Handle Supabase's **Secure password change**: if the session is older than 24 hours, `updateUser` needs a `nonce`. Call `supabase.auth.reauthenticate()` (emails a 6-digit code, valid for 200 seconds), ask for the code, then call `updateUser({ password, nonce })`. Tested by hand with a session over 24 hours old: works (2026-12-27)
    - [x] Supabase password rules match the UI: minimum length 6, "Letters and digits" (checked 2026-12-21)
    - [x] Supabase's **Require current password** turned on (2026-12-21): the form has a Current password field above the new-password fields and sends it as `current_password`. Tested in a headless browser with the `user` test account (2026-12-21): field order, submit disabled without a current password, wrong current password → Supabase `current_password_invalid` (HTTP 400) shown as "Your current password is wrong.", correct one changes it and the new password signs in; password changed back afterwards
  - [x] Update `CONTEXT.md` (routes) and `FILE_STRUCTURE.md` for the new pages
- [x] My Tickets page (`/tickets`): tickets you created, for every permission level, in the dashboard table's `"mine"` variant; shared `SiteHeader` (**D-38**, 2026-12-15). Not yet checked in the browser

## Phase 4 — Extended ticket fields

From the original ticket page wishlist:

- [ ] SLA display on ticket (due dates, at-risk / breached)
- [x] Last updated at / Created at / Submitted by on ticket page. Built 2026-12-27, ahead of the phase order. Comments don't count as an update. Not yet checked in the browser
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
- [x] **You:** add `SUPABASE_POSTGRESS_CONNECTION_STRING` to the backend's Vercel env vars, using Supabase's Transaction pooler string (port 6543; see `db.ts`). Done 2026-12-20: it had been added as `VITE_SUPABASE_POSTGRESS_CONNECTION_STRING`, so every signed-in request in production returned 401. Renamed, stored as a Secret, redeployed
- [ ] **You:** add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` to the frontend's Vercel env vars, and remove the server secrets the Supabase integration added there (still missing / present on 2026-12-06)
- [x] Merge PR #4 (`Backend-Core` → `main`) so Vercel deploys the fixes. Merged 2026-12-07 (`a3e08fd`); both production deploys succeeded, and `GET /api/tickets` without a token now returns 401 instead of 500
- [x] Fix the frontend Vercel build: every deploy failed because a plain `npm install` hit ERESOLVE (`@vitest/coverage-v8` 4.1.10 pinned `@vitest/browser` 4.1.10 while the other Vitest packages were on 4.1.12). Bumped coverage-v8 to 4.1.12 (`f033a83`)
- [x] After deploying: check the backend logs and test the live endpoints while signed in (needs the env vars above; the unauthenticated 401 doesn't touch the DB). Done 2026-12-20: guest sign-in works in production
- [ ] Address all the Supabase security warnings (Dashboard → Advisors → Security Advisor). List each warning here first, then fix through migrations or settings. Some may involve RLS, which is partly commented out on `users` after earlier migration errors, so check those before changing anything
  - [x] **RLS Disabled in Public** (critical) on `tickets`, `ticket_comments`, `ticket_history`, `sla_policies`. Migration `20261227203450_enable_rls_on_all_tables.sql` applied 2026-12-27 (D-47). Checked: RLS on for all five tables, and the Data API refuses the publishable key on each
  - [x] **`users` policies** (found on the Policies page, not an advisor warning): "Users can update own profile" may let users change their own `perm_level`. Dropped by the same migration (checked: no policies left in `public`)
  - [ ] **You:** check that Vercel's `SUPABASE_POSTGRESS_CONNECTION_STRING` logs in as `postgres` (or `postgres.<project-ref>`)
  - [x] Check `public.users` for unfamiliar admins/agents. Done 2026-12-27: all recognised
  - [x] Rerun the Security Advisor. Done 2026-12-27: no errors
  - [ ] Test on Vercel: sign-up, guest sign-in, and creating and commenting on a ticket
  - [ ] List any remaining lower-severity advisor warnings here (only the critical ones have been looked at)

## Later / maybe

- [~] Welcome page at `/landing` for signed-out visitors (D-39): pitch, four feature cards, Continue as guest / Sign in buttons (was Get started / Sign in / Try the demo; changed 2026-12-19). Signed-in users who open `/landing` go to `/dashboard` (2026-12-15)
  - [x] Replace the "Dashboard screenshot" placeholder with a real screenshot of the dashboard (`src/assets/LandingDashHero*.png`: desktop/mobile, light/dark)
  - [x] Feature cards are a bento grid (wide/narrow cards, image on top), each with a screenshot (`src/assets/LandingFeature*.png`, made-up data). Done 2026-12-27
  - [x] Remove the bento cards' **Learn more** buttons, which did nothing (2026-12-27)
  - [x] **Make "Continue as guest" actually work (guest login into the full app).** Done 2026-12-19 (D-41): Supabase anonymous sign-in, guests are `agent` named "Guest" (migration `20261219194342`). Tested end to end: guest lands on `/dashboard`, sees all tickets, can assign and comment
  - [ ] **Reset guest data.** Decide how guest users and the tickets/comments they create get cleaned up (e.g. scheduled cleanup on `is_anonymous`, or a seeded demo dataset). Also hide guests from the assignee picker (`/api/users/assignable`). Note that guests who added an email are no longer `is_anonymous` (`CONTEXT.md` → Known issues)
    - [x] Decide the approach: re-seed a demo dataset (**D-44**)
    - [x] 5 demo accounts + `backend/supabase/demo/reset_demo_data.sql` (dry run 2026-12-20: 30 tickets, 37 comments, 128 history entries)
    - [x] **You:** review the script, then run it on production. Done 2026-12-21: 30 tickets, 37 comments, 128 history entries; old tickets deleted
    - [ ] Decide how the reset is triggered (by hand or scheduled, e.g. `pg_cron`) and whether it also deletes guest users
  - [ ] **CAPTCHA on auth (Cloudflare Turnstile recommended over hCaptcha:** usually no puzzle, free with no request limit). Supabase's CAPTCHA setting covers email sign-up, email/password sign-in, anonymous sign-in and password reset, so **don't enable it in Supabase until the frontend sends `captchaToken`**, or all of those break. Steps: create the Turnstile widget (hostnames `localhost` + Vercel domain) → add the widget to `Landing.tsx` (guest) and `auth.tsx` (sign in/up), passing the token in `options.captchaToken`; site key in a new `VITE_TURNSTILE_SITE_KEY` → put the secret key in Supabase → Authentication → Attack Protection and enable it → test all three flows. Decide first: `@marsidev/react-turnstile` (new dependency) or a small hand-written wrapper that loads Cloudflare's script
- [x] Google sign-in and sign-up (D-40), done 2026-12-17: the button in `auth.tsx` calls `signInWithGoogle` (`AuthProvider.tsx`); sign-in/sign-up errors now show under the form
  - [x] Google Cloud OAuth client (own project, External, testing mode) + Google provider enabled in Supabase + redirect URLs (steps in `CONTEXT.md` → Google sign-in)
  - [x] Tested: Google sign-in and sign-up work (2026-12-17). An existing email/password user who signs in with Google keeps the same account (confirmed). Name fill-in and the cancelled-sign-in case are still listed in `CONTEXT.md` → Unverified assumptions
  - [ ] **You:** before sharing the app, publish the Google app (Google Auth Platform → Audience → Publish app); in testing mode only listed test users can sign in
- [ ] Re-enable changing your password on the Security page. Disabled 2026-12-27 with a message under the fields, because the emailed code for sessions over 24 hours can't reach public users. Set up custom SMTP in Supabase, then set `PASSWORD_CHANGE_ENABLED` to `true` in `Security.tsx`
- [ ] Forgot password. The dead link was removed from the sign-in and sign-up forms (2026-12-27); add it back on sign-in once the reset flow exists. Needs custom SMTP in Supabase first: the built-in mailer only sends to project team members
- [x] 404 page for unknown URLs (`NotFound.tsx`), done 2026-12-27
- [ ] Handle profanity or tickets created in bad faith. Decide the approach first (**D-43**, open)
- [ ] Per-user action history on the Account page (idea from a comment in `types.ts`)

---

## Scratch notes

Free-form thinking that hasn't become a task yet goes here.

- Login and sign up buttons still appear when logged in
- Need to change the UI for the sidebar, probably a whole new different one. Look for a new already made component
- Sidebar takes 500 years to load on prod
- Sidebar fails to fetch profile on prod
- Need to check if the backend vercel project has the corret env vars
