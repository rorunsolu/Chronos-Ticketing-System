# Dashboard Ticket Table: Requirements

Requirements for the agent dashboard ticket table: an SLA-grouped list of tickets built with shadcn/ui and TanStack Table. It's for agents and admins only; users keep the existing tickets list (**D-23**). Based on the "Help Desk" reference design, adjusted to fit the current schema, `DECISIONS.md` and `PLAN.md`.

_Last updated: 2026-12-06_

---

## 1. Scope and phase fit

The table is **Phase 3** work. Parts of it depend on Phase 2 work or overlap with Phase 4 items.

| Part of the screen | Phase | Depends on / notes |
|---|---|---|
| Table with real data, filters, sorting | 3 | **Phase 2 visibility** (agents/admins see all tickets, **D-03**). Without it the table only shows your own tickets. |
| Assignee column, "N unassigned", Assign picker | 2 (assign/unassign) | Read-only until assigning is built |
| Last activity ("Customer / Agent Xm ago"), Awaiting reply | 2 (`first_responded_at`) helps | Can be derived from `ticket_comments` without it |
| SLA column, SLA buckets, health bar, stat cards | 3 stat cards, plus 4 "SLA display" | Put the SLA util in one place so the ticket page reuses it. Stat cards: **D-26** |
| Human-readable ticket ID (`HD-2056`) | 4 (Incident ID) | Show a short UUID until then, or move it earlier |
| On hold status + SLA pause | Not in V1 | **D-21**. `pending` keeps its SLA clock running |

**Prerequisite:** finish the Phase 2 visibility work (`GET /api/tickets` returns all tickets for agents/admins) before building this table.

**Out of scope for V1:**

- Channel icons (phone/email/chat). There's no channel field; tickets are only created through the web app.
- Requester company. There's no company field.
- Avatar images. Use the `Avatar` initials fallback; no `avatar_url` migration.
- Pagination. Not needed at the current scale.
- Export (**D-24**).

---

## 2. Screen layout

| Region | Behaviour | Components |
|---|---|---|
| **Header** | Title; subtitle "N open tickets, sorted by time left on the SLA" where "open" means not `resolved`/`closed` (**D-28**); **New ticket** button | `Button`, lucide `Plus` |
| **SLA health bar** | One coloured segment per SLA bucket, width proportional to count. Display only, no click-to-filter. Resolved segment deferred (**D-37**). | Flex row of `div`s with `flex-grow: count` |
| **SLA stat cards** | Overdue / Due soon / On schedule / Resolved this week, with counts (**D-26**). Display only. Resolved this week deferred (**D-37**). Card text follows **D-22** (e.g. Due soon = "Under 25% of SLA time left"), not a fixed number of hours. | `Card` ×4 |
| **Status tabs** | All plus one tab per status, each with a count | `Tabs` (underline style) |
| **Toolbar** | Search, Priority and Assignee facet filters, Awaiting reply toggle with a count badge | `Input`, `DropdownMenu` with checkbox items (facet filters), `Toggle`, `Badge` |
| **Table** | Grouped by SLA bucket, collapsible groups, row selection | `Table`, `Checkbox` |
| **Footer** | "Showing X of Y tickets" | Text |

New ticket opens the `NewTicketDialog` (`Dialog`) to create a ticket without leaving the dashboard (**D-36**).

**Components:** everything above is already in `components/ui/`. The reference design's faceted filter uses `Popover` + `Command`, and its Awaiting reply control is a `Switch`. None of the three is installed, and `Command` adds the `cmdk` dependency. Use `DropdownMenu` and `Toggle` unless we agree to add them.

---

## 3. Columns

| Column | Content | Source |
|---|---|---|
| Select | Row checkbox; header checkbox selects all; group checkbox selects the group | TanStack row selection |
| Ticket | Title (truncated), ticket ID, last activity ("Customer 46m ago" in orange, "Agent 34m ago" in grey) | `tickets.title`, `tickets.id` (short) or a future ticket number, latest comment |
| Requester | Avatar (initials) and name | `tickets.created_by` → `users.name` |
| Priority | Coloured dot + label, edited inline from a dropdown | `tickets.priority` (enum `low / medium / high / urgent`) |
| SLA | Countdown ("41m 09s left") or "2h 48m overdue" with an alarm icon; progress bar showing % of the SLA used | `response_due_at` / `resolution_due_at` (**D-20**) |
| Status | Coloured pill, edited inline from a dropdown | `tickets.status` (enum) |
| Assignee | Avatar + name, or an "Assign" placeholder | `tickets.assigned_to` → `users.name` |
| Actions | `⋯` menu (open ticket; more later) | `DropdownMenu` |

Status tabs follow the enum (`open`, `in_progress`, `pending`, `resolved`, `closed`), not the reference design's labels.

---

## 4. Grouping, sorting and filtering (TanStack Table)

- **Row models:** core, filtered, sorted, grouped, expanded, row selection.
- **Derived column `slaState`:** `overdue | due_soon | on_schedule | resolved`, calculated from the SLA timestamps and status:
  - `resolved` or `closed` → `resolved` (**D-27**).
  - Otherwise: deadline passed → `overdue`; under 25% of the SLA window left → `due_soon`; else `on_schedule` (**D-22**).
  - `pending` is treated like any other active status; its clock keeps running (**D-21**).
- **Group order is fixed:** Overdue → Due soon → On schedule → Resolved. Use a custom sort on `slaState`, not alphabetical.
- **Group header row** shows the bucket badge, ticket count, "N unassigned" warning (if any), an avatar stack of assignees, and a collapse chevron. Resolved (which holds `resolved` and `closed` tickets) starts collapsed.
- **Within a group,** rows sort by time left on the SLA, least first.
- **Filters combine with AND:** status tab, search (title, ticket ID, requester name), priority facet, assignee facet (including "Unassigned"), Awaiting reply. Keep them in one filter state.
- **Faceted counts:** each count (tabs, Awaiting reply badge, buckets) respects every other active filter but not its own.
- **"Awaiting reply"** means the latest comment's author has `perm_level = 'user'`. This reads the author's *current* level, not their level when they commented. A ticket with no comments also counts as awaiting a reply (**D-28**).
- **Filtering stays in the browser.** Fetch all visible tickets with React Query and let TanStack do the rest. Move it to the API only if ticket volume reaches the thousands.

---

## 5. SLA display

- **Deadlines are calculated in the backend only** (`getSlaDeadlines`, **D-15**, **D-09**). The frontend never invents a deadline.
- **The frontend works out the rest** from the timestamps the API returns: which deadline applies (**D-20**), time left or overdue, % used, and `slaState`. Put this in one util, shared with the ticket page's SLA display (Phase 4).
- **% used** = time elapsed since the start of the SLA window ÷ window length, capped at 100%. The window length is the policy duration for that deadline (`sla_policies.first_response_minutes` or `resolution_minutes`). The window start doesn't need storing: every deadline is set as "now + policy duration" (create, priority change or reopen), so **start = deadline − duration**. The list query only needs to return the two durations.
- **Live clock:** one shared `useNow()` hook, not a `setInterval` per cell.
  - The SLA cell re-renders every second.
  - Regrouping (`slaState`) runs on a coarser tick (30–60 s), so a ticket moves from "Due soon" to "Overdue" without re-running the row model every second.
- **Timestamps:** the frontend always receives ISO strings, because JSON serialises `Date` to a string. So the SLA util takes strings and parses them. The `Date` vs `string` mismatch (**D-08** note 2) only affects the backend types and doesn't block this work.

---

## 6. Inline edits

All edits go through the existing endpoints and rules. The backend writes the history entries in the same transaction (**D-02**, **D-04**), so the table writes no history itself.

| Edit | Endpoint | Rules / notes |
|---|---|---|
| Priority | `PATCH /api/tickets/:id` | Resets the SLA deadlines from `NOW()` (**D-15**). Update the label optimistically, but take the new SLA fields from the response, not an optimistic guess. |
| Status | `PATCH /api/tickets/:id` | Allowed by `getEditDecision`. From `resolved`/`closed` only agents/admins can reopen, and only to `in_progress` (**D-09**). |
| Status → Closed | `POST /api/tickets/:id/close` | **D-17** |
| Assignee | Phase 2 assign endpoint | Read-only until it exists |

- **The status dropdown shows only allowed options.** They depend on the user's `perm_level` and the current status. This is the same work as the Phase 2 item "only show the status options the current user can set": build it once and use it on both the ticket page and the table. The backend still enforces the rules.
- **Mutations use React Query** with optimistic updates where safe and a rollback on error.

---

## 7. API and data

### `GET /api/tickets` (list)

One SQL query (raw `pg`, **D-10**) returning, per ticket:

- `id`, `title`, `status`, `priority`, `created_at`, `updated_at`
- `created_by` + requester `name`
- `assigned_to` + assignee `name` (nullable)
- `response_due_at`, `resolution_due_at`, `first_responded_at`
- Policy durations `first_response_minutes`, `resolution_minutes` via a `LEFT JOIN sla_policies ON sla_policies.id = tickets.sla_policy_id` (for % used, §5)
- Latest comment: `created_at` and author `perm_level`, via a `LATERAL` subquery on `ticket_comments` (nullable)

Visibility follows **D-03**: agents/admins get all tickets, `user` gets their own.

### "Resolved this week"

No new column. Count `ticket_history` rows with `action_type = 'status_changed'` and `changed_fields->'status'->>'to' = 'resolved'` this week (**D-19** shape). Old flat-shape rows are ignored.

Rules (**D-28**):

- Count each ticket once with `COUNT(DISTINCT ticket_id)`, so a ticket resolved twice in a week counts once.
- Only count tickets that are still `resolved` or `closed` now (join `tickets` and check `status`), so reopened tickets drop out.
- The week starts on Monday, in UTC: `created_at >= date_trunc('week', NOW())`. Postgres weeks start on Monday, and Supabase sessions run in UTC.

### Types

D-08 isn't done yet: there's no `shared/` folder and no generated `database.types.ts`. Either do D-08 first (generate the types, put the list row shape in `shared/types.ts`), or keep the row type next to the existing duplicated types (`frontend/src/common/types.ts` and `ticketService.ts`) and move it later.

### Schema changes

None needed for V1, unless:

- On hold is added after V1 (**D-21** left it out): enum value, pause-tracking columns, `getSlaDeadlines` changes.
- The ticket number moves earlier from Phase 4: one identity column, backfilled automatically.

All schema changes go through Supabase CLI migrations (**D-12**). Once D-08 has added `database.types.ts`, regenerate it after each one.

---

## 8. Existing code to reuse

- `pages/Dashboard.tsx` (currently mock data): build the table into it. `DashMvp` has been deleted (**D-25**).
- shadcn + Tailwind for styling; no Mantine (**D-07**).
- `formatDateTime` in `common/utilities.ts` for absolute dates. Relative times ("46m ago") need a small helper if none exists.
- `components/NewTicketDialog.tsx` for **New ticket** (**D-36**).

---

## 9. Build order

1. Phase 2 visibility: agents/admins see all tickets in list and detail.
2. List query with the joined fields above, plus the shared row type.
3. Static table with every column, no grouping.
4. SLA util + `useNow()` clock + SLA cell.
5. Grouping by `slaState`, fixed group order, sort within groups.
6. Filters, tabs, search and faceted counts.
7. Health bar and stat cards (display only; Resolved deferred, **D-37**).
8. Inline priority and status edits, with permission-aware status options.
9. Assignee picker (after Phase 2 assign/unassign).

---

## 10. Decisions

This screen's decisions are **D-20 to D-28** in `DECISIONS.md` (all decided 2026-12-06).
