# V1 Plan

What's in scope, in rough order. Claude should only build work in the **current phase** unless asked; later phases are "don't build yet".

Status key: `[x]` done · `[~]` partly done · `[ ]` not started
Phase order is a suggestion — reorder freely.

**Current phase: 1**

---

## Phase 0 — Setup ✅
- [x] Vite + React + TS frontend, Express + TS backend
- [x] Remove boilerplate extras (TanStack Router, translation lib, Docker)
- [x] Storybook installed
- [x] Supabase project + CLI migrations
- [x] Backend unit tests set up (Vitest): `getActionTypeForChange`, `canCLoseTicket`
- [ ] Backend integration tests for services/SQL. Needs a separate test DB (local Supabase requires Docker Desktop), so revisit once the services settle.
- [ ] Shared types: root `shared/` folder with generated Supabase types plus app types; replace the duplicated FE/BE types (**D-08**)
- [ ] Remove remaining boilerplate leftovers (items marked "unused" / "empty" in `FILE_STRUCTURE.md`)

## Phase 1 — Core ticket loop (current)
- [x] Sign up / sign in / sign out (email + password)
- [x] Create ticket (title, description, priority) with SLA due dates
- [x] View your tickets list
- [~] Ticket detail page: edit title, description, priority, status
- [x] Comments on a ticket
- [~] Ticket history / audit trail
  - [x] Move history writes to the backend, in one transaction with the change (**D-02**)
  - [x] One entry per changed field with specific action types (**D-04**)
  - [ ] Decide the `changed_fields` shape (**D-19**)
  - [ ] Make `changed_fields` NOT NULL via migration (**D-05**)
  - [ ] Log a `created` entry when a ticket is created
  - [ ] Show the `changed_fields` details in the history UI (e.g. "Status: open → pending")
- [~] Account page: view/edit name. Remove `permLevel` from `PATCH /api/profile` (**D-06**)
- [ ] Recalculate SLA deadlines from `NOW()` when priority changes; skip `response_due_at` if already responded (**D-15**)
- [ ] Close ticket (controller exists, not routed) (**D-01**, **D-17**)
- [ ] Show comment author name (comments currently show only message + timestamp)
- [ ] Human-readable dates in comments/history

## Phase 2 — Roles & agent workflow
- [ ] Role-based ticket visibility and edit rules (**D-03**)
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

## Later / maybe
- [ ] Guest login
- [ ] Google sign-in (button exists in `auth.tsx`, not wired)
- [ ] Forgot password
- [ ] Per-user action history on the Account page (idea from a comment in `types.ts`)

---

## Scratch notes
Free-form thinking that hasn't become a task yet goes here.
