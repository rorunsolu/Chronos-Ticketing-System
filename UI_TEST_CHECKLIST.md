# UI Test Checklist: Tickets

Manual checks that the ticket screens work end to end. Run both dev servers first (`cd backend; npm run dev` and `cd frontend; npm run dev`).

Tick each box as it passes. If one fails, note what happened under **Notes** at the bottom.

**Tested on:** \_**\_ · **Branch / commit:** \_\_** · **Signed in as:** \_\_\_\_ (`user` / `agent` / `admin`)

---

## 1. Sign up & sign in

- [Y] Sign up asks for a name. A blank or spaces-only name is refused
- [Y] After signing up, `public.users.name` holds the name you entered (check in Supabase)
- [Y] Sign in works and lands on the dashboard (fixed: see Notes)
- [Y] Sign out works and protected pages redirect to `/landing`

## 2. Create a ticket (`/tickets`)

_The inline form on `/tickets` was replaced by the New ticket dialog (D-38). These checks passed with the old form; recheck them through the dialog in 2a._

- [ Y] Create a ticket with a title, description and priority. It appears in the list
- [Y ] Create one without choosing a priority. It defaults to **Medium**
- [ Y] The new ticket has `response_due_at` and `resolution_due_at` set (Supabase)
- [Y ] Its history shows a **created the ticket** entry

### 2a. New ticket dialog (`/dashboard`, D-36)

- [ ] **New Ticket** opens the dialog; the X, **Cancel** and Esc close it and clear the fields
- [ ] **Create ticket** stays disabled until Title and Description are filled (spaces only don't count)
- [ ] Creating a ticket closes the dialog and it appears in `/tickets`
- [ ] As a `user`: no Assignee field
- [ ] As an `agent`/`admin`: Assignee lists agents and admins. Picking one creates the ticket assigned to them, and its history shows **created** then **assigned**
- [ ] Stop the backend and submit: an error shows in the dialog and it stays open

### 2b. My Tickets (`/tickets`, D-38)

- [ ] The sidebar link reads **My Tickets** and opens `/tickets`
- [ ] As a `user`: every ticket you created is listed, and nothing else
- [ ] As an `agent`/`admin`: only tickets you created are listed, not the whole queue (the dashboard still shows all)
- [ ] No row checkboxes, no Requester column, no Assignee filter, no Awaiting reply toggle or orange highlight
- [ ] Status tabs, search and the Priority filter work, with counts
- [ ] The SLA countdown ticks, and clicking a title opens the ticket
- [ ] **New ticket** on this page creates a ticket that appears here and on the dashboard without a reload
- [ ] With no tickets: "You haven't raised any tickets yet."
- [ ] The dashboard table looks and works as before (checkboxes, Requester, Assignee filter, Awaiting reply)

## 3. View a ticket (`/ticket/:id`)

- [Y ] Clicking a ticket in the list opens its detail page
- [ Y] The title, description, priority and status shown match the ticket
- [Y ] **Go back** returns to the previous page
- [ Y] Opening a ticket URL directly, then pressing **Go back**, goes to `/tickets`

## 4. Edit a ticket

- [Y ] **Update** is disabled until something changes
- [ Y] Changing the title saves. History shows `Title: "old" → "new"`
- [ Y] Changing the description saves. History shows a Description line
- [ Y] Changing the priority saves. History shows `Priority: Low → High` (or similar)
- [ Y] After a priority change, the SLA deadlines move to _now + the new priority's targets_ (Supabase)
- [y ] Changing two fields at once gives **two** history entries, one per field
- [ y] Refreshing the page shows the saved values

## 5. Status rules (as a `user`)

- [Y] Changing status to anything except **Closed** is refused, with the message "You can only change the status to closed"
- [Y] Setting status to **Closed** with the dropdown and saving works. History shows **closed the ticket**

## 6. Close a ticket

- [y ] **Close ticket** closes it. The status shows Closed and history shows `Status: … → Closed`
- [ y] **Close ticket** is disabled once the ticket is closed
- [y ] Editing a closed ticket is refused, with the message "Closed tickets can't be edited"

## 7. Comments

- [ Y] Posting a comment adds it to the list, and the text box clears
- [Y ] The comment shows your name and a readable date (e.g. "2 Dec 2026, 14:05")
- [Y ] History shows **commented**, with the comment text in quotes
- [Y ] Newest comments appear first

## 8. History list

- [ Y] Each entry shows who did it, a readable action ("changed the status") and a readable date
- [Y ] Newest entries appear first
- [ ] Old entries from before the history rework still display (no crash, just no detail line)

## 9. Agent / admin (optional)

Needs a second account with `perm_level` set to `agent` or `admin` in Supabase.

- [ ] An agent can set any status on their own ticket
- [ ] An agent can reopen a closed ticket by changing its status (history shows **reopened the ticket**)
- [ ] Known gap: agents can't yet _see_ other people's tickets in the UI (Phase 2, D-03)

## 10. Errors

- [ Y] With the backend stopped, the ticket page shows an error instead of a blank screen
- [Y] A failed save shows the error message under the buttons

---

## Notes

<!-- What failed, the steps to reproduce it, and anything odd. -->

### Sign in issues

- signing in with an existing account directs u to landing page. Clicking on the dasgboard button/link on that page doesnt let you go to the dash, it send su back to landing page
- clicking on ticket button via landing page drects to emtpy page with "/ticket" path
- clicking manaage accoutn button does nothing, stays on landing page
- sign out button via landing works

**Root cause (reproduced with Playwright, 6 Dec 2026):** the React Compiler doesn't treat `UserAuth()` as a hook because its name doesn't start with `use`. In the compiled `App`, it caches the first `UserAuth()` result and never calls it again. `App` first renders before sign-in (`session = null`), so every protected route keeps `<Navigate to="/landing" />` until a full page reload. Landing mounts later, so it sees the real session, which is why it shows the signed-in links. The same bug causes the console error "React has detected a change in the order of Hooks called by Landing". After a page refresh, everything works, which is why sections 2–8 passed.

- **Fixed:** renamed `UserAuth` → `useAuth`. Rechecked: sign-in and sign-up now land on `/dashboard`, and Landing's Dashboard, Manage Account and Ticket links work without a reload. Signing out from Landing and then opening `/tickets` or `/dashboard` goes to `/landing`. The Hooks-order error is gone
- **Fixed:** Landing's **Ticket** link now goes to `/tickets` (it went to `/ticket`, which has no route)
- **Fixed (not yet rechecked in the browser):** the sidebar user menu's **Log out** item now signs out and goes to `/signin`

### Other observations

- The status dropdown shows the raw value (`closed`, `in_progress`) instead of the label once a value is set
- React Query Devtools open by default (`initialIsOpen={true}`) and cover the sign-in/sign-up submit buttons on smaller windows
- Not tested: 8 (old history entries; these need pre-rework data) and 9 (needs an `agent`/`admin` account)
- Test accounts created in Supabase: `chronos.uitest+<timestamp>@example.com` (5 accounts, one with a closed "Status rule test" ticket). Safe to delete
