# Decisions

One entry per design decision: what was decided and why. Settled decisions shouldn't be reopened without a new reason. When one changes, mark the old entry `Superseded` and add a new one; don't delete history.

Status key:

- `Decided`: you confirmed it.
- `Inferred`: read from the code; confirm or correct.
- `Open`: needs a decision.

---

## Open

_None right now._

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

**Status:** Decided (editing rules implemented 2026-12-02 in `getEditDecision`, used by `PATCH /api/tickets/:id`; visibility not yet implemented)
The list and detail queries still return only tickets the current user created (see the FIXMEs in `ticketService.ts`).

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
