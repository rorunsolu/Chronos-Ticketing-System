# Decisions

One entry per design decision: what was decided and why. Settled decisions shouldn't be reopened without a new reason. When one changes, mark the old entry `Superseded` and add a new one; don't delete history.

Status key:

- `Decided`: you confirmed it.
- `Inferred`: read from the code; confirm or correct.
- `Open`: needs a decision.

---

## Open

### D-43 · Profanity and tickets created in bad faith

**Status:** Open (raised 2026-12-20)
Anyone can get in as a guest (D-41), so tickets, titles and comments with profanity, spam or abuse can be created by people the app owner doesn't know. Nothing checks for this today.

**To decide:**
- Scope: only profanity, or bad-intent content in general (spam, abuse, junk tickets)?
- Approach: block on create (reject with an error), mask the words, flag for an agent/admin to review, or let admins hide/delete after the fact.
- Which text: ticket title and description only, or comments too?
- Who it applies to: everyone, or only guests.
- How: a word list in a pure function in a service (testable, no new dependency), a library (new dependency), or an external moderation API (sends user text to a third party).

---

## Decided

### D-01 · `resolved` vs `closed`

**Status:** Decided
Both statuses exist in the `ticket_status` enum, but nothing defined the difference.

**Decision:** Go with the common pattern, adjusted by D-09:

- `resolved` means an agent says the ticket is fixed.
- `closed` is final for the reporter. It may be set automatically after N days in `resolved`.
- Only agents and admins can reopen a ticket from either status (D-09).

**Why:** It's how I've seen it handled in other systems.

### D-02 · Who writes ticket history: frontend or backend?

**Status:** Decided (not yet implemented)
Until now the frontend POSTs to `/history` after each successful mutation (`pages/Ticket.tsx`). That has two problems:

- Any user can write fake entries.
- If the history call fails, the change isn't recorded.

**Decision:** The backend writes history in the same transaction as the update or comment. Remove `POST /history`. _(Implemented 2026-12-01: `withTransaction` in `db.ts`.)_

**Why:** It keeps the data consistent and prevents unauthorised history entries.

### D-03 · Ticket visibility per permission level

**Status:** Decided (editing rules implemented 2026-12-02 in `getEditDecision`; visibility implemented 2026-12-06 in `canViewTicket`, applied to the list, detail, edit, close, comments and history endpoints. See D-29 for the status codes.)

**Decision:**

- **Visibility:** agents and admins can see all tickets. A `user` can only see tickets they created.
- **Editing:** agents and admins can edit any ticket. A `user` can only edit the fields they set when creating the ticket (title, description, priority), only on their own tickets, and in **any status except `closed`**. The one status change a `user` can make is to **close their own ticket** (D-17).

**Why:** Users can only modify their own tickets, in a controlled way. Agents and admins get the flexibility to manage every ticket.

### D-04 · Specific history action types vs generic `updated`

**Status:** Decided (not yet implemented)
The `ticket_action_history` enum has `status_changed`, `priority_changed`, `assigned`, and so on, but the app only ever logs `updated` and `commented`.

**Decision:** Log **one history entry per changed field**. Each entry uses the most specific action type available:

| Field changed                             | `action_type`                                                                |
| ----------------------------------------- | ---------------------------------------------------------------------------- |
| `status`                                  | `status_changed`; `closed` when moving into `closed`; `reopened` when moving out of `resolved`/`closed` (D-09) |
| `priority`                                | `priority_changed`                                                           |
| `assigned_to`                             | `assigned` / `unassigned`                                                    |
| `title`, `description` (no specific type) | `updated`                                                                    |

A single save that changes, say, status and priority writes two entries, both in the same transaction (D-02).

**Why:** It gives clearer, more detailed history, and each entry describes exactly one change.

**Consequence for D-05:** every `changed_fields` object holds exactly one field. A suggested shape is `{ "<field>": { "from": <old>, "to": <new> } }`, to be confirmed when implementing.

### D-05 · Make `ticket_history.changed_fields` NOT NULL

**Status:** Decided (implemented 2026-12-02, migration `20261202002639_make_history_changed_fields_not_null`)
Existing NULL rows were backfilled with `{}`, and the column now defaults to `{}`.

**Decision:** Make the column NOT NULL, and use an empty JSON object `{}` for actions with no field changes (e.g. `created`, `closed`).

**Why:** The column is always populated, which simplifies queries and avoids null checks, while still allowing actions that don't change fields.

### D-06 · Who can change `perm_level`

**Status:** Decided (partly implemented 2026-12-02: `PATCH /api/profile` no longer accepts `permLevel`. The admin-only endpoint is still to do, in Phase 2.)
The Account UI says "only changed by system admin", but `PATCH /api/profile` used to accept it from anyone.

**Decision:** Remove `permLevel` from the profile endpoint and add an admin-only endpoint for changing permission levels.

**Why:** Permission levels are managed securely and only by authorised people, which prevents users from giving themselves higher permissions.

### D-07 · Styling approach

**Status:** Decided
Three approaches were in use: shadcn + Tailwind for most pages, SCSS/BEM in `Dashboard.scss`, and Mantine in `Navbar.tsx`.

**Decision:**

- shadcn + Tailwind is the primary styling approach.
- SCSS can be used for minor style changes.
- Keep the Mantine packages installed, but don't use them unless I say so, or you ask me first.

**Why:** It keeps the look and feel consistent across the app while leaving some flexibility in styling.

### D-08 · Sharing types between frontend and backend

**Status:** Decided (not yet implemented)
Ticket, comment and history types are duplicated in both apps (there's a TODO in `ticketService.ts`). The options were:

- (a) Keep them duplicated and sync by hand.
- (b) Create a shared `types/` package or folder that both import.
- (c) Generate the types from the DB with `supabase gen types`.

**Decision:** Use (b) and (c) together. A root `shared/` folder holds:

- `database.types.ts`: generated with `npx supabase gen types typescript --linked` and never edited by hand. Regenerate it after every migration.
- `types.ts`: hand-written app and API types built from the generated ones, e.g. `Tables["tickets"]["Row"]`, enums, joined response shapes and request bodies.

Both apps import these with `import type` only.

**Why:** Most past type drift came from schema changes (`role` became `perm_level`, `user_id` became `created_by`, `pending` was added). Generating the types catches that at compile time. The shared folder covers shapes the DB can't describe, and keeps one copy instead of two.

**Setup notes (deal with when implementing):**

1. The backend uses raw `pg`, so nothing checks the generated types against the SQL. Services still have to assert their return types.
2. `pg` returns `timestamptz` as a JS `Date` by default, but the generated types say `string`. One option is to make `pg` return timestamps as strings in `db.ts` (`types.setTypeParser`).
3. Backend `tsconfig.json` has `rootDir: "src"`, which rejects imports from `../shared`. The frontend needs a path alias and a tsconfig `include` for `shared/`.

### D-09 · Reopening tickets

**Status:** Decided (not yet implemented)
`reopened` exists as a history action. Who can reopen a ticket, from which statuses, and does reopening reset the SLA deadlines?

**Decision:** Only admins or agents can reopen a ticket. They can only reopen tickets in `resolved` or `closed` status. Reopening **does** reset the SLA deadlines.

**Why:**

**Details:**

- A reopened ticket goes to **`in_progress`**.
- The SLA deadlines (`response_due_at`, `resolution_due_at`) are recalculated **from the moment it's reopened**, using the ticket's current priority.
- Reporters (`user`) can't reopen, even from `resolved`. D-01 has been updated to match.

### D-10 · Raw SQL with `pg` on the backend, not the Supabase JS client or an ORM

**Status:** Decided
The backend talks to Postgres directly through `supabasePool` and parameterised SQL in the services.

**Why:** I want to get better at writing SQL. Don't suggest switching to an ORM or query builder.

### D-11 · Supabase Auth, with JWTs verified on the backend via JWKS

**Status:** Decided
The frontend signs in through Supabase. The backend verifies the token with `jose` against Supabase's JWKS and loads `perm_level` from `public.users` on every request.

**Why:**

### D-12 · Schema changes only through Supabase CLI migrations

**Status:** Decided

**Why:** Version-controlled history of every schema change; no manual drift in the remote DB.

### D-13 · Permission levels are a Postgres enum: `user | agent | admin`

**Status:** Decided
This replaced the old free-text `role` column (migrations 2026-09-01).

**Why:** The DB enforces the valid values.

### D-14 · Status and priority are Postgres enums

**Status:** Decided
These replaced the old text columns with CHECK constraints (migrations 2026-08-29 and 2026-08-30).

**Why:** The DB enforces the valid values.

### D-15 · SLA deadlines follow the ticket's priority

**Status:** Decided (priority change implemented 2026-12-02 in `updateTicket`, maths in `getSlaDeadlines`; reopen is part of D-09)
`createTicket` looks up the `sla_policies` row for the ticket's priority and stores `response_due_at` and `resolution_due_at`.

**Decision:**

- On create, the SLA deadlines are set from the priority's policy, as today.
- On a **priority change**, `sla_policy_id`, `response_due_at` and `resolution_due_at` are recalculated from the new priority's policy, **counting from the moment of the change** (`NOW()`), not from `created_at`. For example, an 8-hour-old ticket bumped to `urgent` gets a fresh 4 hours.
- If `first_responded_at` is already set, a priority change recalculates **only `resolution_due_at`**. The response target has already been met, so `response_due_at` stays as it was.
- On **reopen**, they're recalculated from the time of reopening (D-09).

**Why:**

### D-16 · History stores a snapshot of the actor

**Status:** Decided
`actor_name` and `actor_perm_level` are copied into each history row instead of being joined from `users` when read.

**Why:** The history shows who the person was at the time, even if their name or role changes later.

### D-17 · Closing permissions

**Status:** Decided (implemented 2026-12-02: `POST /api/tickets/:id/close`, rule in `getCloseDecision`)
Agents and admins can close any ticket. A `user` can close tickets they created. 

**Why:** _(confirm)_

### D-18 · react-router-dom instead of TanStack Router; no i18n, no Docker

**Status:** Decided

**Why:** From `thoughts.md`: these were unnecessary complexity from the boilerplate.

### D-19 · Shape of `ticket_history.changed_fields`

**Status:** Decided (2026-12-02)

**Decision:** If an action changes a ticket field, store `{ "<field>": { "from": <old>, "to": <new> } }`. Other events store their own small set of details.

| `action_type` | `changed_fields` |
|---|---|
| `updated` | `{ "title" \| "description": { "from", "to" } }` |
| `status_changed`, `closed`, `reopened` | `{ "status": { "from", "to" } }` |
| `priority_changed` | `{ "priority": { "from", "to" } }` |
| `assigned`, `unassigned` | `{ "assigned_to": { "from", "to" } }`, where each side is `{ "id", "name" }` or `null` |
| `commented` | `{ "comment_id": "...", "message": "..." }` |
| `created` | `{}` (D-05) |

Old rows written by the frontend before D-02 use a flat shape. They are left as they are; the UI shows a generic line for anything that isn't `{ from, to }`.

Types: `ChangedFields` in `ticketHistoryService.ts` and `frontend/src/common/types.ts`.

**Why:**

- **from/to for field edits:** one generic renderer ("Field: from → to") covers every field change. It's also what the backend already wrote.
- **`{ id, name }` for assignees:** same reason as D-16. History shows who was assigned at the time, and the UI doesn't need a users lookup.
- **ID plus text for comments:** the ID links to the comment, and the text keeps the history readable if comments become editable or deletable.
- **`{}` for `created`:** the starting values can be worked out from later edits' `from`.
- **Old rows left alone:** they're dev data, and rewriting them isn't worth a migration.

### D-20 · Which deadline the SLA column shows

**Status:** Decided 2026-12-06 (not yet implemented)
Tickets have `response_due_at` and `resolution_due_at`; the dashboard table (`DASHBOARD_REQUIREMENTS.md`) shows one countdown.

**Decision:** show `response_due_at` until `first_responded_at` is set, then `resolution_due_at`. Label which one it is ("Response" / "Resolution").

**Why:** the response deadline is the one at risk first. Once it's met, only the resolution deadline matters. The label makes clear which one is counting down.

### D-21 · "On hold" status and pausing the SLA

**Status:** Decided 2026-12-06
The reference design has an On hold status that pauses SLA timers. Neither exists. The existing `pending` status raised the same question: if `pending` means "waiting on the customer", should its SLA clock keep running?

**Decision:** no On hold status and no SLA pausing in V1. `pending` is treated like any other active status: its SLA clock keeps running.

**Why:** pausing needs an enum value or a rule for `pending`, pause-tracking columns and changes to `getSlaDeadlines`. That's too much for V1.

### D-22 · SLA bucket thresholds

**Status:** Decided 2026-12-06 (not yet implemented)
What counts as "Due soon": a fixed time (e.g. under 4 h left) or a share of the policy?

**Decision:** a share of the policy. A ticket is "Due soon" when **under 25%** of its SLA window is left, "Overdue" once the deadline has passed, and "On schedule" otherwise.

**Why:** with a fixed 4 h threshold, any ticket on a policy of 4 h or less would start in "Due soon". A share works the same for every priority.

### D-23 · Who uses the dashboard table

**Status:** Decided 2026-12-06 (not yet implemented)
For a `user`, the table would just be "my tickets", with no assigning or bulk actions.

**Decision:** the dashboard table is for agents and admins only. Users keep the existing tickets list (now the My Tickets page, D-38).

**Why:** the table is built around agent work (SLA buckets, assigning, awaiting reply), none of which helps a `user`.

### D-24 · What Export covers

**Status:** Decided 2026-12-06
Options were: (a) CSV of the currently filtered rows, (b) CSV of all visible tickets, (c) leave Export out of V1.

**Decision:** (c) leave Export out of V1.

**Why:** it isn't needed yet. It can be added later without changing anything else.

### D-25 · `Dashboard` vs `DashMvp`

**Status:** Decided 2026-12-06 (implemented 2026-12-06: `DashMvp` page, route and sidebar link deleted)
Both were dashboard layouts on mock data.

**Decision:** keep `pages/Dashboard.tsx` and build the table into it. Delete `pages/DashMvp.tsx` and its route.

**Why:** `Dashboard` already uses shadcn + Tailwind and sits inside the sidebar layout. `DashMvp` uses inline styles throughout, against D-07.

### D-26 · Which stat cards

**Status:** Decided 2026-12-06 (implemented 2026-12-14 without Resolved this week: `SlaHealth.tsx`; click-to-filter dropped and Resolved this week deferred by **D-37**)
`PLAN.md` Phase 3 listed "open, unassigned, due today, SLA at risk". `DASHBOARD_REQUIREMENTS.md` used SLA-bucket cards.

**Decision:** Overdue / Due soon / On schedule / Resolved this week. `PLAN.md` updated to match.

**Why:** they match the SLA groups, so clicking a card can filter the table. "Unassigned" is already shown on each group header.

### D-27 · Which bucket `closed` tickets go in

**Status:** Decided 2026-12-06 (not yet implemented)
The buckets are Overdue / Due soon / On schedule / Resolved; `closed` had no bucket of its own.

**Decision:** `resolved` and `closed` tickets both go in the Resolved group, which starts collapsed.

**Why:** their SLA no longer runs, so they shouldn't appear as overdue.

### D-28 · Dashboard counting details

**Status:** Decided 2026-12-06 (not yet implemented)
Smaller questions about what the dashboard counts.

**Decision:**

- **"N open tickets" in the header** counts every ticket that isn't `resolved` or `closed`, not just `status = 'open'`.
- **Awaiting reply:** a ticket with no comments counts as awaiting a reply.
- **Resolved this week:** each ticket counts once (`COUNT(DISTINCT ticket_id)`), and only if it's still `resolved` or `closed` now. The week starts on Monday, in UTC, for V1.

**Why:**

- "Open" in the header means "still needs work", not the single status.
- Nobody has replied to a ticket with no comments yet.
- Counting each ticket once, and dropping reopened ones, keeps the number honest. UTC is the database default and is good enough for V1.

### D-29 · 404, not 403, for tickets you can't see

**Status:** Decided 2026-12-06 (implemented 2026-12-06: `canViewTicket` in `ticketAccess.ts`)
A `user` got `404` from `GET /api/tickets/:id` on someone else's ticket, but `403` from `PATCH` and `close`, which confirmed the ticket exists.

**Decision:** if the caller can't see a ticket (D-03), every ticket endpoint returns **`404`**: detail, `PATCH`, `close`, and comments and history (read and write). `403` is only for tickets the caller *can* see but can't change in that way (e.g. a user setting their own ticket to `in_progress`).

**Why:** one rule ("can't see it → it doesn't exist for you") everywhere, and it doesn't leak which ticket IDs exist.

### D-30 · Comments on closed tickets

**Status:** Decided 2026-12-06
**Decision:** anyone who can see a ticket can comment on it, in any status, including `closed`. That includes the reporter.

**Why:** a reporter may need to add information after closing, and blocking it isn't worth the extra rule in V1.

### D-31 · Who can assign, and to whom

**Status:** Decided 2026-12-06, implemented 2026-12-13 (`getAssignDecision`, see D-35)
**Decision:** only agents and admins can assign or unassign a ticket, and the assignee must be an agent or admin.

**Why:** assigning is agent work, and a `user` can't work a ticket, so assigning one to them makes no sense.

### D-32 · Reopening goes through its own endpoint

**Status:** Decided 2026-12-06 (not yet implemented)
Today a staff `PATCH` from `resolved`/`closed` to another status logs `reopened` but doesn't reset the SLA, which skips D-09.

**Decision:** add `POST /api/tickets/:id/reopen` (agents/admins only, from `resolved`/`closed`, goes to `in_progress`, SLA reset per D-09). `PATCH` refuses a status change out of `resolved`/`closed`.

**Why:** one path for reopening means the D-09 SLA reset can't be skipped, and it mirrors `close`.

### D-33 · What counts as the first response

**Status:** Decided 2026-12-06 (not yet implemented)
**Decision:** `first_responded_at` is set by the first comment from an agent or admin who isn't the ticket's creator. It's set once and never changed.

**Why:** the response SLA measures how long the reporter waits for staff to reply. A status change alone isn't a reply, and an agent commenting on their own ticket isn't responding to anyone.

### D-34 · Admins can't change their own permission level

**Status:** Decided 2026-12-06 (not yet implemented)
**Decision:** the admin-only permission endpoint (D-06) refuses changes to the caller's own `perm_level`.

**Why:** stops the last admin from demoting themselves and leaving nobody who can manage permissions.

### D-35 · How assigning works

**Status:** Decided 2026-12-13
**Decision:**
- Assigning uses its own endpoint, `POST /api/tickets/:id/assign` with `{ assigneeId: string | null }`, not a field on `PATCH`.
- The "Assigned to" picker on the ticket page saves as soon as you pick, like "Close ticket". It isn't part of the Update button.
- Staff can assign and unassign in any status, including `closed`.

**Why:**
- Endpoint: it matches `close` and `reopen` (D-32), and keeps `PATCH` and its `user` edit rules (D-03) unchanged. An assignee also needs its own DB lookup to validate.
- Saving on pick: putting it under Update would send two requests that aren't atomic.
- Any status: staff can already edit any field on any ticket (D-03).

### D-36 · New ticket opens a dialog; assigning on create uses two calls

**Status:** Decided 2026-12-13
**Decision:**
- **New ticket** on the dashboard opens a dialog (`components/NewTicketDialog.tsx`) instead of linking to a create-ticket page.
- Fields: Title, Description, Priority, and Assignee (agents/admins only). Requester is always the signed-in user. Company and Channel are left out (no such columns, see `DASHBOARD_REQUIREMENTS.md` §1).
- An assignee picked in the dialog is set with two requests: `POST /api/tickets`, then `POST /api/tickets/:id/assign`. `POST /api/tickets` is unchanged.

**Why:**
- Two calls reuse the assign endpoint's permission checks and its `assigned` history entry (D-35) without changing the create endpoint.
- Trade-off: it isn't atomic. If the assign call fails, the ticket exists unassigned. The dialog stays open, says so, and offers **Open ticket** instead of a retry, so a retry can't create a duplicate.

### D-37 · Health bar and stat cards: no click-to-filter; "Resolved this week" deferred

**Status:** Decided 2026-12-14
**Decision:**
- The SLA health bar and stat cards only display counts. Clicking a segment or card does nothing, and there's no SLA bucket filter. This replaces "click to filter" in D-26 and `DASHBOARD_REQUIREMENTS.md`. No plans to add it.
- The **Resolved** bar segment and the **Resolved this week** card are left out for now. **Come back to them later.** The bar and cards start with Overdue / Due soon / On schedule.

**Why:**
- Click-to-filter: not wanted.
- Resolved this week: the backend count (`DASHBOARD_REQUIREMENTS.md`, "Resolved this week") isn't built, and how to return it (new endpoint or a field on `GET /api/tickets`) isn't decided.

**Open questions for when Resolved comes back:**
- Tickets closed through `POST /api/tickets/:id/close` log `closed` with `to: "closed"`, not a `status_changed` to `resolved`. The spec'd query wouldn't count a ticket closed directly from an active status, even though D-27 puts it in the Resolved group.
- The Resolved bar segment sized from the ticket list would count *every* resolved/closed ticket, while the card counts only this week's. Pick which number the bar uses.

### D-38 · My Tickets page

**Status:** Decided 2026-12-15
`/tickets` was a plain list with its own create form, in a different style from the dashboard. Agents and admins got every ticket there, which duplicated the dashboard table. Deleting it was considered, but users (D-23) would then have no list at all.

**Decision:**
- `/tickets` becomes **My Tickets** (the sidebar link is renamed too). It shows the tickets **you created**, for every permission level. For agents and admins the page filters the `GET /api/tickets` result by `created_by`; for users the API already returns only their own tickets.
- It reuses the dashboard table as a `"mine"` variant (`TicketTable variant="mine"`). Kept: Ticket, Priority, SLA, Status and Assignee columns, status tabs, search and the Priority filter. Dropped: row checkboxes, the Requester column (always you), the Assignee filter, and the "Awaiting reply" toggle and highlight.
- Tickets are created through the New ticket dialog (D-36), as on the dashboard. The old inline form is gone.
- Both pages share one header component (`components/site-header.tsx`).

**Why:**
- "My Tickets" means the same thing for everyone, and agents/admins keep using the dashboard for the full queue.
- The dropped parts are agent tools: bulk actions, filtering by agent, and "an agent still needs to reply". On a user's own list they'd be noise, or would mark the user's own tickets as needing attention.
- Filtering on the frontend is enough: it's display only, and the backend already decides what each caller may see (D-03).

### D-39 · `/landing` becomes a welcome page for signed-out visitors

**Status:** Decided 2026-12-15
`/landing` was a placeholder with text links. Removing it (sending `/` straight to `/signin`) was considered.

**Decision:**
- Keep `/landing` as a public welcome page: a one-line pitch, Get started (→ `/signup`) and Sign in buttons, a dashboard screenshot, and four feature cards (tickets, assigning, SLAs, history). Built with the existing shadcn `Button` and `Card`.
- Only signed-out visitors see it. `App.tsx` redirects signed-in users from `/landing` to `/dashboard` (`/` since D-42), so the page has no signed-in links or sign-out button of its own.
- Logging out still goes to `/signin`, not `/landing`.
- The **Try the demo** button is cosmetic for now. Making it work is a separate `PLAN.md` item that needs its own decision (how guests get in, what they can change, resetting demo data).
- **Updated 2026-12-19:** the hero now has two buttons, **Continue as guest** (primary) and **Sign in** (outline). Get started was removed and Try the demo was renamed. Guest access signs visitors into the full app, not a separate demo. Continue as guest is still cosmetic until guest login is built.

**Why:**
- The app is a portfolio piece: people without an account (e.g. recruiters) need to see what it does before signing up.
- Signed-in users already have the sidebar, so signed-in links on the landing page were duplicates.
- (2026-12-19) Guest access is meant to be the main way in, so it gets the one primary button. Three buttons split attention. Sign-up stays reachable from the sign-in page ("No account? Sign up") and Google sign-in, which also signs new users up (D-40). "Continue as guest" replaced "Try the demo" because guests get the real app, and "demo" sounded like a cut-down version.

### D-40 · Google sign-in: one call for sign in and sign up, default (implicit) flow

**Status:** Decided 2026-12-16
The sign in / sign up pages had a Google button with nothing wired to it. Supabase's OAuth sign-in can return the session in two ways: the default implicit flow (session in the URL `#fragment`), or PKCE (a one-time code the client exchanges for the session).

**Decision:**
- One function, `signInWithGoogle` (`AuthProvider.tsx`), backs the button on both pages. Supabase creates the account the first time a Google user signs in, so sign up and sign in are the same call.
- Keep supabase-js's default implicit flow. Don't switch `supabaseClient` to PKCE.
- `redirectTo` is `${window.location.origin}/dashboard`, so the same code works locally and on Vercel. Both origins must be in Supabase's Redirect URLs list. Changed to `${window.location.origin}/` in D-42.
- No migration: `handle_new_user` already reads `raw_user_meta_data->>'name'`, which Google sign-ins fill.
- A Google sign-in with the email of an existing account relies on Supabase's automatic identity linking (one account, no second `public.users` row). Confirmed 2026-12-17.

**Why:**
- The implicit flow needs no callback route and no client config change. The session arrives in the URL fragment, which browsers don't send to servers.
- PKCE is what Supabase now recommends, but setting `flowType: "pkce"` also changes email confirmation and password-reset links, which would then only work in the browser they were requested from. Revisit if we add server-side rendering or want the stricter flow.

### D-41 · Guest access: Supabase anonymous sign-in, guests are agents

**Status:** Decided 2026-12-19 (guest data reset: D-44)
The landing page's primary button, **Continue as guest** (D-39), has no click handler. Guests are meant to get into the full app, not a cut-down demo.

**Decision:**
- Guests sign in with Supabase **anonymous sign-in** (`supabase.auth.signInAnonymously()`). Each guest is a separate temporary `auth.users` row (`is_anonymous = true`) with a normal JWT, so `requireAuth` works unchanged. Not a shared guest account.
- A guest's permission level is **`agent`**: they see every ticket and can assign, change status and comment, so visitors see the staff side.
- **Resetting guest data: decide later.** Guest users and the tickets/comments they make stay until a cleanup is designed.

**Why:**
- Anonymous sign-in has no shared password in the JS bundle, so one guest can't change it and lock the others out, and each guest's own tickets are theirs.
- `user` would give a guest an empty app (D-03: a user only sees their own tickets). `admin` would let a guest change other users' permission levels, including demoting the real admin.
- Reset is deferred because the app is only shown to a few people for now.

**Known costs (accepted):** guests see real users' tickets and names. Every visit adds an `auth.users` + `public.users` row. A guest who signs out can't get back into the same guest account.

### D-42 · The dashboard lives at `/`; `/dashboard` is removed

**Status:** Decided 2026-12-20
`/` was a redirect-only route (to `/dashboard` or `/landing`). The dashboard should be the app's root.

**Decision:**
- `/` renders `Dashboard` for signed-in users and redirects to `/landing` otherwise. Sidebar, sign-in/sign-up and `/landing` (when signed in) all go to `/`.
- `/dashboard` no longer exists (no redirect; old links hit no route).
- Google sign-in's `redirectTo` (D-40) is now `${window.location.origin}/`.

**Why:**
- Keeping `/dashboard` as a redirect only for Google sign-in was considered. Not needed: Supabase's Redirect URLs list (checked 2026-12-20) already has exact `<origin>/` entries for both the frontend and `http://localhost:5173/`. The old `/dashboard` return address only matched in production (via `/**`); locally it didn't match, so Supabase would have fallen back to the Site URL.

### D-44 · Guest data is reset by re-seeding a demo dataset

**Status:** Decided 2026-12-20 (how the reset is triggered, and cleanup of guest users, are still open)
D-41 left open how guest data gets reset. The production DB is also the only DB, and its existing tickets were test data.

**Decision:**
- A SQL script deletes **every** ticket (history first, because `ticket_history` has no cascade; comments cascade) and inserts a fixed demo dataset: realistic tickets with mixed statuses, priorities, assignees, comments and matching history entries, created by a few named demo accounts.
- The script is re-runnable: running it again restores the same baseline.
- First run: replace all existing tickets (chosen 2026-12-20).

**Why:**
- Guests land in an app that already looks in use, instead of an empty one or whatever earlier guests left behind.
- A known baseline undoes junk or abusive guest content (see D-43) without moderating it item by item.

**Known costs (accepted):** a reset also deletes tickets created by real signed-up accounts. Fine while the app is a portfolio demo; revisit if it gets real users.

**Still open:** whether the reset is run by hand or scheduled (e.g. `pg_cron`), and whether it also deletes guest users and hides them from the assignee picker (PLAN.md → Reset guest data).

### D-45 · The Account page is read-only for now

**Status:** Decided 2026-12-21
The Account page was a form for editing your name, with placeholder copy. It was redesigned from UI inspiration (profile header + label/value detail cards).

**Decision:**
- `/account` shows the profile and has no editing. Header: avatar (Google photo, otherwise a user icon), name, permission-level badge (`Guest` for anonymous users), email. Cards: **Personal details** (name, email) and **Account details** (permission level, sign-in method, email verified, account created, signed in).
- Data comes from `GET /api/profile` plus Supabase's `session.user` (`is_anonymous`, `app_metadata.providers`, `user_metadata.avatar_url`, `email_confirmed_at`, `last_sign_in_at`). No backend changes.
- `PATCH /api/profile` stays in the backend, unused by the frontend, for when editing comes back.
- Left out of the inspo: personal fields the app doesn't need (date of birth, address, phone…), security settings it doesn't have (2FA, devices), notification preferences, and recent activity (PLAN.md → Later / maybe).

**Why:**
- Avoid extra work: a read-only page is enough for now.

### D-46 · Account pages at `/account/profile` and `/account/security`; Security changes your password

**Status:** Decided 2026-12-21
The sidebar is being split into **Work** (Dashboard, My Tickets) and **Account** (Profile, Security) sections. Security had no page.

**Decision:**
- The profile page (D-45) moves from `/account` to `/account/profile`. `/account/security` is the new Security page.
- Security shows a change-password form to **email/password users only**. It lists the rules next to the field, matching the Supabase Email provider settings (checked 2026-12-21): at least 6 characters, at least one letter and at least one digit.
- **Guests and Google-only users** don't get the form. The page tells them they can't change a password here instead (guests have no password; Google-only users sign in through Google).
- **Users with both email/password and Google linked** get the form: they have a password, so they need a way to rotate it. The check is "`app_metadata.providers` includes `email` and the user isn't anonymous". Checked 2026-12-27: a linked account lists both `email` and `google` in `providers` (it gets the form).
- Supabase settings this depends on: **Secure password change** is on (sessions older than 24 hours must reauthenticate with an emailed 6-digit code that expires after 200 seconds); **Require current password** is on (turned on 2026-12-21), so the form asks for the current password above the new-password fields and sends it as `current_password`.

**Why:**
- A Security link needs a page behind it, and changing your password is the one security action the app can offer without new backend work (Supabase Auth handles it).
- Both account pages under `/account/...` keep the URLs consistent with the sidebar's Account section.
- Showing the rules up front avoids a failed submit; Supabase enforces the same rules, so the UI isn't the only check.

**Update 2026-12-27:** the form is disabled for now, with a message under the fields. Supabase's built-in mailer only sends to project team members, so public users would never get the emailed code. Re-enable it (`PASSWORD_CHANGE_ENABLED` in `Security.tsx`) once custom SMTP is set up.

### D-47 · RLS on for every table, with no policies

**Status:** Decided 2026-12-27 (migration applied the same day)
Supabase's Security Advisor flagged RLS as disabled on `tickets`, `ticket_comments`, `ticket_history` and `sla_policies`. Supabase serves `public` over its Data API, and the publishable key is in the frontend bundle, so those tables could be reached without going through Express and its permission checks.

**Decision:**
- RLS is enabled on every `public` table with **no policies**, which denies the Data API roles (`anon`, `authenticated`). Table privileges are also revoked from both roles.
- The two `users` policies ("Users can update own profile", "Users can view own profile") are dropped. They were created outside the migrations.
- Every migration that creates a table must also enable RLS on it and revoke access from `anon` and `authenticated`.
- Migration: `20261227203450_enable_rls_on_all_tables.sql`.

**Why:**
- The frontend only uses Supabase for auth. All data goes through the backend, which connects as `postgres` and bypasses RLS, so permission rules stay in the services instead of being repeated in SQL policies.
- RLS limits rows, not columns: an "update own profile" policy may let users set their own `perm_level`. Not confirmed, because the policy's conditions and the table's grants weren't checked.

**Trade-off:** reading data straight from the frontend with supabase-js (including realtime table changes) won't work unless grants and policies are added for it.
