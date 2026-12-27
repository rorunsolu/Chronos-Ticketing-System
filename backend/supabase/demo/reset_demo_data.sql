-- Demo data reset (D-44)
--
-- Deletes EVERY ticket (with its comments and history) and inserts a fixed demo
-- dataset, so guests (D-41) land in an app that looks in use. Re-runnable: each
-- run restores the same baseline.
--
-- Not a migration and not supabase/seed.sql: it changes data, not the schema,
-- and must never run automatically on `supabase db reset`.
--
-- Run it in the Supabase SQL editor, or with psql. Everything is one
-- transaction: if any check fails, nothing is changed.
--
-- Needs the 5 demo accounts (chronos.demo+<name>@example.com) to exist. They
-- were created through the normal sign-up endpoint on 2026-12-20; public.users
-- rows come from the on_auth_user_created trigger.
--
-- All times are relative to now(), which is fixed for the whole transaction.
-- SLA windows are short (urgent: 4h to resolve), so the SLA mix on the dashboard
-- drifts towards "overdue" as time passes after a reset.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Demo accounts
-- ---------------------------------------------------------------------------
-- `key` is a short name used in the data below instead of UUIDs.

CREATE TEMP TABLE demo_users ON COMMIT DROP AS
SELECT d.key, u.id, d.perm_level::public.perm_level AS perm_level
FROM (
  VALUES
    ('priya',  'chronos.demo+priya.shah@example.com',   'agent'),
    ('marcus', 'chronos.demo+marcus.reid@example.com',  'agent'),
    ('elena',  'chronos.demo+elena.novak@example.com',  'user'),
    ('tom',    'chronos.demo+tom.becker@example.com',   'user'),
    ('aisha',  'chronos.demo+aisha.okafor@example.com', 'user')
) AS d(key, email, perm_level)
JOIN public.users u ON u.email = d.email;

DO $$
DECLARE found_count int := (SELECT count(*) FROM demo_users);
BEGIN
  IF found_count <> 5 THEN
    RAISE EXCEPTION 'Expected 5 demo accounts in public.users, found %', found_count;
  END IF;
END $$;

-- Sign-up always gives 'user'; Priya and Marcus are the demo agents
UPDATE public.users u
SET perm_level = d.perm_level, updated_at = now()
FROM demo_users d
WHERE u.id = d.id
  AND u.perm_level IS DISTINCT FROM d.perm_level;

-- ---------------------------------------------------------------------------
-- 2. Delete every ticket
-- ---------------------------------------------------------------------------
-- ticket_history.ticket_id has no ON DELETE CASCADE, so history goes first.
-- Comments would cascade with their ticket; deleted explicitly for clarity.

DELETE FROM public.ticket_history;
DELETE FROM public.ticket_comments;
DELETE FROM public.tickets;

-- ---------------------------------------------------------------------------
-- 3. Demo tickets
-- ---------------------------------------------------------------------------
-- created_ago: how long before now() the ticket was raised.
-- *_after: when that happened, counted from the ticket's creation (NULL = never).
--   assigned_after  Priya (triage) assigns it to the assignee
--   started_after   status -> in_progress (by the assignee)
--   pending_after   status -> pending, waiting on the customer
--   resolved_after  status -> resolved
--   closed_after    status -> closed (by closed_by: the assignee or the creator)
-- The status column must match the last step; a check below enforces that.

CREATE TEMP TABLE seed_tickets ON COMMIT DROP AS
SELECT
  gen_random_uuid() AS id,
  v.ref, v.priority, v.status, v.creator, v.assignee,
  now() - v.created_ago::interval AS created_at,
  v.assigned_after::interval AS assigned_after,
  v.started_after::interval  AS started_after,
  v.pending_after::interval  AS pending_after,
  v.resolved_after::interval AS resolved_after,
  v.closed_after::interval   AS closed_after,
  v.closed_by, v.title, v.description
FROM (
  VALUES
  -- ref    priority  status         creator  assignee  created_ago            assigned    started      pending      resolved     closed     closed_by
  -- Open, not yet answered
  ('T01', 'urgent', 'open',        'aisha', NULL,     '10 minutes',           NULL,       NULL,        NULL,        NULL,        NULL,      NULL,
   'Checkout page returns a 500 error',
   'Every customer who clicks "Pay now" gets a 500 error page. Started about 15 minutes ago, no deploys on our side. This is blocking all sales.'),
  ('T02', 'high',   'open',        'tom',   NULL,     '25 minutes',           NULL,       NULL,        NULL,        NULL,        NULL,      NULL,
   'Password reset emails not arriving',
   'Three people on my team requested a password reset this morning and none of them got the email.'),
  ('T03', 'medium', 'open',        'elena', NULL,     '2 hours',              NULL,       NULL,        NULL,        NULL,        NULL,      NULL,
   'CSV export leaves out the last row',
   'When I export the orders table to CSV, the last order in the list is missing from the file. Happens with every filter I''ve tried.'),
  ('T04', 'low',    'open',        'aisha', NULL,     '5 hours',              NULL,       NULL,        NULL,        NULL,        NULL,      NULL,
   'Typo on the billing settings page',
   'The billing settings page says "Recieve invoices by email". Should be "Receive".'),
  ('T05', 'medium', 'open',        'tom',   'marcus', '7 hours 10 minutes',   '20 minutes', NULL,      NULL,        NULL,        NULL,      NULL,
   'Can''t upload a profile picture over 1 MB',
   'Uploading a 2.4 MB JPG fails with "Something went wrong". Smaller images work. The help page says the limit is 5 MB.'),
  ('T06', 'high',   'open',        'elena', NULL,     '3 hours',              NULL,       NULL,        NULL,        NULL,        NULL,      NULL,
   'Two-factor codes rejected after changing phones',
   'I moved my authenticator app to a new phone and now every code is rejected. I''m locked out of my account.'),
  ('T07', 'low',    'open',        'tom',   NULL,     '2 days',               NULL,       NULL,        NULL,        NULL,        NULL,      NULL,
   'Dark mode for notification emails',
   'Feature request: notification emails are bright white and hard to read at night. Could they follow the system dark mode setting?'),
  ('T18', 'low',    'open',        'elena', 'priya',  '30 minutes',           '10 minutes', NULL,      NULL,        NULL,        NULL,      NULL,
   'How do I add a second admin?',
   'Our office manager needs admin access too. I can''t find where to change someone''s role.'),
  ('T20', 'medium', 'open',        'aisha', NULL,     '1 hour',               NULL,       NULL,        NULL,        NULL,        NULL,      NULL,
   'Notification emails sent twice',
   'Since yesterday every notification email arrives twice, a few seconds apart.'),

  -- In progress
  ('T08', 'medium', 'in_progress', 'aisha', 'priya',  '5 hours',              '30 minutes', '45 minutes', NULL,     NULL,        NULL,      NULL,
   'Invoice shows the wrong VAT rate',
   'Our December invoice charges 19% VAT, but we''re registered in Ireland (23%). Can you correct it and reissue the invoice?'),
  ('T09', 'high',   'in_progress', 'elena', 'marcus', '6 hours 20 minutes',   '15 minutes', '20 minutes', NULL,     NULL,        NULL,      NULL,
   'Dashboard charts don''t load in Safari',
   'The charts on the dashboard stay as grey boxes in Safari 18 on macOS. Chrome and Firefox are fine.'),
  ('T10', 'urgent', 'in_progress', 'tom',   'priya',  '3 hours 10 minutes',   '5 minutes', '8 minutes',  NULL,      NULL,        NULL,      NULL,
   'Mobile app crashes on launch after update',
   'Since this morning''s app update (v4.2.0) the Android app closes immediately on launch. Reinstalling didn''t help. Our field team can''t work.'),
  ('T11', 'low',    'in_progress', 'aisha', 'marcus', '1 day',                '2 hours',  '3 hours',   NULL,        NULL,        NULL,      NULL,
   'Add a "Copy link" button to shared reports',
   'Right now I have to copy the URL from the address bar to share a report. A copy button next to Share would save time.'),
  ('T12', 'medium', 'in_progress', 'elena', 'priya',  '1 day 6 hours',        '1 hour',   '2 hours',   NULL,        NULL,        NULL,      NULL,
   'Calendar sync duplicates recurring events',
   'Every recurring meeting from Google Calendar shows up twice in the schedule view.'),
  ('T13', 'high',   'in_progress', 'tom',   'marcus', '1 hour',               '5 minutes', '10 minutes', NULL,      NULL,        NULL,      NULL,
   'Rate limit errors on the reporting API',
   'Our nightly sync started getting 429 Too Many Requests from /reports after about 50 calls. We''re well under the documented 1,000/hour.'),
  ('T19', 'medium', 'in_progress', 'tom',   'marcus', '40 minutes',           '5 minutes', '10 minutes', NULL,      NULL,        NULL,      NULL,
   'Search ignores the date filter',
   'Searching orders with a date range set still returns results from outside that range.'),

  -- Pending: waiting on the customer
  ('T14', 'medium', 'pending',     'aisha', 'priya',  '10 hours',             '40 minutes', '1 hour',  '1 hour 6 minutes', NULL,  NULL,      NULL,
   'Discount code not applying at checkout',
   'Customers say the code SPRING25 shows "invalid" at checkout, but it''s active in our promotions list.'),
  ('T15', 'low',    'pending',     'tom',   'marcus', '2 days',               '3 hours',  '4 hours',   '4 hours 5 minutes', NULL, NULL,      NULL,
   'Reports show times in UTC',
   'All the times in my weekly report are in UTC instead of London time.'),
  ('T16', 'medium', 'pending',     'elena', 'priya',  '20 hours',             '1 hour',   '1 hour 30 minutes', '1 hour 36 minutes', NULL, NULL, NULL,
   'Team invite link has expired',
   'I sent an invite to a new colleague yesterday and the link already says it has expired.'),
  ('T17', 'high',   'pending',     'aisha', 'marcus', '9 hours',              '10 minutes', '15 minutes', '2 hours', NULL,       NULL,      NULL,
   'Webhook deliveries failing with timeouts',
   'All our order.created webhooks have failed since 6am with "timeout after 10s". Our endpoint responds in under a second when we test it.'),

  -- Resolved
  ('T21', 'medium', 'resolved',    'elena', 'priya',  '2 days',               '1 hour',   '1 hour 10 minutes', NULL, '6 hours',   NULL,      NULL,
   'Scheduled reports arrive as blank PDFs',
   'The Monday scheduled report arrived as a PDF with three blank pages.'),
  ('T22', 'high',   'resolved',    'tom',   'marcus', '3 days',               '20 minutes', '30 minutes', NULL,     '5 hours',   NULL,      NULL,
   'SSO login loops back to the sign-in page',
   'Signing in with our company SSO sends us back to the sign-in page every time. Password sign-in still works.'),
  ('T23', 'low',    'resolved',    'aisha', 'priya',  '5 days',               '1 day',    '1 day 2 hours', NULL,    '2 days',    NULL,      NULL,
   'Broken help link in the footer',
   'The "Help centre" link in the footer goes to a 404 page.'),
  ('T24', 'urgent', 'resolved',    'elena', 'marcus', '4 days',               '5 minutes', '7 minutes', NULL,       '2 hours 30 minutes', NULL, NULL,
   'Payments failing for all Visa cards',
   'Every Visa payment is being declined with "card not supported". Mastercard works.'),
  ('T25', 'medium', 'resolved',    'aisha', 'marcus', '22 hours',             '2 hours',  '3 hours',   '4 hours',   '10 hours',  NULL,      NULL,
   'Can''t remove a former employee from the team',
   'The remove button next to a former employee''s name does nothing.'),

  -- Closed
  ('T26', 'medium', 'closed',      'tom',   'priya',  '7 days',               '1 hour',   '2 hours',   NULL,        '8 hours',   '3 days',  'assignee',
   'Can''t change the account language',
   'I set my language to German but the app is still in English after signing out and in again.'),
  ('T27', 'low',    'closed',      'elena', 'marcus', '10 days',              '1 day',    '1 day 1 hour', NULL,     '3 days',    '6 days',  'assignee',
   'Keyboard shortcut for creating a ticket',
   'Feature request: a keyboard shortcut (like N) to open the new ticket form.'),
  ('T28', 'high',   'closed',      'aisha', 'priya',  '6 days',               '15 minutes', '20 minutes', NULL,     '4 hours',   '2 days',  'assignee',
   'Data import stuck at 99%',
   'Our customer import has shown 99% for over an hour. The file is 12,000 rows.'),
  ('T29', 'medium', 'closed',      'tom',   NULL,     '8 days',               NULL,       NULL,        NULL,        NULL,        '2 hours', 'creator',
   'Dashboard is blank after login',
   'After signing in, the dashboard is completely blank. No error message.'),
  ('T30', 'urgent', 'closed',      'elena', 'marcus', '12 days',              '3 minutes', '5 minutes', NULL,       '1 hour 30 minutes', '2 days', 'assignee',
   'Site down: 502 Bad Gateway',
   'The whole site is returning 502 Bad Gateway for us and our customers.')
) AS v(ref, priority, status, creator, assignee, created_ago,
       assigned_after, started_after, pending_after, resolved_after, closed_after,
       closed_by, title, description);

-- One row per status change, built from the *_after columns.
-- CROSS JOIN LATERAL turns each ticket's four step columns into up to four rows
-- (LATERAL lets the VALUES list read the current ticket's columns). The WHERE
-- drops steps that never happened, and then lag() reads the previous remaining
-- step's status in the same ticket (window functions run after WHERE), with
-- 'open' as the starting status.
CREATE TEMP TABLE seed_status_steps ON COMMIT DROP AS
SELECT
  t.id AS ticket_id,
  t.ref,
  s.ord,
  s.status,
  lag(s.status, 1, 'open') OVER (PARTITION BY t.id ORDER BY s.ord) AS from_status,
  t.created_at + s.after AS changed_at,
  CASE WHEN s.status = 'closed' AND t.closed_by = 'creator' THEN t.creator
       ELSE t.assignee END AS actor
FROM seed_tickets t
CROSS JOIN LATERAL (
  VALUES
    (1, 'in_progress', t.started_after),
    (2, 'pending',     t.pending_after),
    (3, 'resolved',    t.resolved_after),
    (4, 'closed',      t.closed_after)
) AS s(ord, status, after)
WHERE s.after IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 4. Demo comments
-- ---------------------------------------------------------------------------
-- after: when it was posted, counted from the ticket's creation.
-- The first comment by an agent who isn't the creator sets first_responded_at
-- (D-33), which switches the ticket's SLA countdown from Response to Resolution.

CREATE TEMP TABLE seed_comments ON COMMIT DROP AS
SELECT gen_random_uuid() AS id, t.id AS ticket_id, c.ref, c.author,
       t.created_at + c.after::interval AS created_at, c.message
FROM (
  VALUES
  ('T02', 'tom',    '15 minutes',
   'Checked spam folders too, nothing there.'),
  ('T06', 'elena',  '2 hours',
   'Is there any update? I still can''t get in.'),

  ('T08', 'priya',  '50 minutes',
   'Thanks Aisha. I can see the rate was set from the billing address instead of your VAT number. I''m correcting it now and will reissue the invoice.'),
  ('T09', 'marcus', '25 minutes',
   'Reproduced in Safari 18.2. The chart library is using an API Safari doesn''t support yet. Working on a fix.'),
  ('T09', 'elena',  '1 hour',
   'Thanks! Is there a workaround in the meantime?'),
  ('T09', 'marcus', '1 hour 30 minutes',
   'Chrome or Firefox will work until the fix is out. I''ll update you here.'),
  ('T10', 'priya',  '12 minutes',
   'We''ve reproduced the crash on Android 13 and 14. The team is preparing a hotfix (v4.2.1). I''ll post here as soon as it''s in the Play Store.'),
  ('T10', 'tom',    '1 hour',
   'Any ETA? Half the team is still blocked.'),
  ('T10', 'priya',  '1 hour 20 minutes',
   'The hotfix is in review with Google now. Usually that takes 1–2 hours.'),
  ('T11', 'marcus', '3 hours',
   'Good idea. I''ve passed it to the product team and I''m checking whether it can go in the next release.'),
  ('T12', 'priya',  '2 hours 10 minutes',
   'I can see the duplicates on your account. Could you tell me roughly when they started?'),
  ('T12', 'elena',  '5 hours',
   'Around the 10th, I think. That''s when I reconnected my Google account.'),
  ('T12', 'priya',  '1 day',
   'Thanks, that matches. Reconnecting created a second sync. I''m removing the old one and cleaning up the duplicates now.'),
  ('T13', 'marcus', '12 minutes',
   'Looking into it. It seems your API key was moved onto the free-tier limit by mistake.'),
  ('T19', 'marcus', '15 minutes',
   'Reproduced: the date filter is dropped when a search term is set. Working on it.'),

  ('T14', 'priya',  '1 hour 5 minutes',
   'Could you send me an order number where the code was rejected? Then I can check which rule blocked it.'),
  ('T15', 'marcus', '4 hours',
   'Reports use the timezone on your profile, not the browser. Could you check Settings → Profile → Time zone and let me know what it says?'),
  ('T16', 'priya',  '1 hour 35 minutes',
   'Invite links last 24 hours. I''ve sent a new one. Can you confirm whether your colleague received it?'),
  ('T17', 'marcus', '20 minutes',
   'We''re seeing timeouts only for your endpoint. Could you check whether your firewall blocks our new IP range (published on the status page)?'),

  ('T21', 'priya',  '1 hour 15 minutes',
   'Thanks for reporting this. The PDF renderer failed on one chart type. A fix is going out today.'),
  ('T21', 'elena',  '3 hours',
   'Great, thank you.'),
  ('T21', 'priya',  '6 hours',
   'The fix is live and I''ve re-sent Monday''s report. Marking this as resolved.'),
  ('T22', 'marcus', '30 minutes',
   'Your identity provider''s signing certificate changed yesterday. Could your IT team send us the new one?'),
  ('T22', 'tom',    '3 hours',
   'Sent it to support by email just now.'),
  ('T22', 'marcus', '5 hours',
   'Uploaded the new certificate. SSO works again on our side. Can you confirm?'),
  ('T23', 'priya',  '1 day 2 hours',
   'Thanks, the link pointed to the old help centre. Fixed.'),
  ('T24', 'marcus', '10 minutes',
   'Confirmed. Our payment provider is having an outage for Visa. We''re in contact with them.'),
  ('T24', 'marcus', '2 hours 30 minutes',
   'The provider has fixed it and Visa payments are going through again.'),
  ('T25', 'marcus', '3 hours',
   'Is that person the owner of any projects? Owners can''t be removed until projects are moved to someone else.'),
  ('T25', 'aisha',  '8 hours',
   'Yes, they owned two projects. I moved them and the remove button works now.'),
  ('T25', 'marcus', '10 hours',
   'Great. I''ll add a clearer error message for that case. Marking this resolved.'),
  ('T26', 'priya',  '2 hours',
   'The language setting was saved but not applied after sign-in. Fixed in today''s release.'),
  ('T27', 'marcus', '1 day 1 hour',
   'Thanks! Added to the roadmap. Shortcuts are planned for next quarter.'),
  ('T28', 'priya',  '20 minutes',
   'The import hit a row with an invalid date and stopped. I''ve skipped that row and the rest has finished importing.'),
  ('T29', 'tom',    '2 hours',
   'Never mind, it was my ad blocker. Closing this.'),
  ('T30', 'marcus', '5 minutes',
   'We''re aware. One of our servers failed and we''re moving traffic to a backup now.'),
  ('T30', 'marcus', '1 hour 30 minutes',
   'Everything is back up. We''ll publish a full report on the status page.')
) AS c(ref, author, after, message)
JOIN seed_tickets t ON t.ref = c.ref;

-- ---------------------------------------------------------------------------
-- 5. Sanity checks on the data above (any failure rolls everything back)
-- ---------------------------------------------------------------------------

DO $$
DECLARE bad text;
BEGIN
  -- Every comment's ref matched a ticket (the JOIN above would drop typos silently)
  IF (SELECT count(*) FROM seed_comments) <> 37 THEN
    RAISE EXCEPTION 'Expected 37 comments, built %', (SELECT count(*) FROM seed_comments);
  END IF;

  -- Status column matches the last status step
  SELECT string_agg(t.ref, ', ') INTO bad
  FROM seed_tickets t
  WHERE t.status <> COALESCE(
    (SELECT s.status FROM seed_status_steps s WHERE s.ticket_id = t.id ORDER BY s.ord DESC LIMIT 1),
    'open');
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'Status doesn''t match the last step: %', bad; END IF;

  -- Status steps happen in order
  SELECT string_agg(DISTINCT ref, ', ') INTO bad
  FROM (
    SELECT ref, changed_at,
           lag(changed_at) OVER (PARTITION BY ticket_id ORDER BY ord) AS prev_at
    FROM seed_status_steps
  ) x
  WHERE changed_at <= prev_at;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'Status steps out of order: %', bad; END IF;

  -- Nobody starts work before the ticket is assigned (except creator-closed T29)
  SELECT string_agg(ref, ', ') INTO bad
  FROM seed_tickets
  WHERE started_after IS NOT NULL
    AND (assignee IS NULL OR assigned_after IS NULL OR started_after < assigned_after);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'Work started before assignment: %', bad; END IF;

  -- Nothing happens in the future
  SELECT string_agg(DISTINCT ref, ', ') INTO bad
  FROM (
    SELECT ref, created_at + assigned_after AS at FROM seed_tickets
    UNION ALL SELECT ref, changed_at FROM seed_status_steps
    UNION ALL SELECT ref, created_at FROM seed_comments
  ) x
  WHERE at > now();
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'Events in the future: %', bad; END IF;

  -- D-31: assignees must be agents or admins
  SELECT string_agg(t.ref, ', ') INTO bad
  FROM seed_tickets t JOIN demo_users d ON d.key = t.assignee
  WHERE d.perm_level NOT IN ('agent', 'admin');
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'Assignee isn''t staff: %', bad; END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 6. Insert tickets, comments and history
-- ---------------------------------------------------------------------------

-- SLA deadlines are created_at + the priority's policy, like createTicket does
-- with NOW(). updated_at is the latest assignment or status change (GREATEST
-- skips NULLs). Comments don't touch updated_at in the app, so not here either.
INSERT INTO public.tickets (
  id, created_by, assigned_to, title, description, status, priority,
  sla_policy_id, created_at, updated_at,
  response_due_at, resolution_due_at, first_responded_at
)
SELECT
  t.id,
  creator.id,
  assignee.id,
  t.title,
  t.description,
  t.status::public.ticket_status,
  t.priority,
  sla.id,
  t.created_at,
  GREATEST(
    t.created_at,
    t.created_at + t.assigned_after,
    (SELECT max(s.changed_at) FROM seed_status_steps s WHERE s.ticket_id = t.id)
  ),
  t.created_at + sla.first_response_minutes * INTERVAL '1 minute',
  t.created_at + sla.resolution_minutes * INTERVAL '1 minute',
  -- D-33: first comment by an agent/admin who isn't the ticket's creator
  (
    SELECT min(c.created_at)
    FROM seed_comments c
    JOIN demo_users author ON author.key = c.author
    WHERE c.ticket_id = t.id
      AND author.perm_level IN ('agent', 'admin')
      AND c.author <> t.creator
  )
FROM seed_tickets t
JOIN demo_users creator ON creator.key = t.creator
LEFT JOIN demo_users assignee ON assignee.key = t.assignee
-- tickets.priority is text (with a CHECK), sla_policies.priority is the enum
JOIN public.sla_policies sla ON sla.priority::text = t.priority;

INSERT INTO public.ticket_comments (id, ticket_id, created_by, message, created_at)
SELECT c.id, c.ticket_id, d.id, c.message, c.created_at
FROM seed_comments c
JOIN demo_users d ON d.key = c.author;

-- History: every event as one row (UNION ALL), then each row joined to the
-- actor's users row for the name/perm level snapshot (D-16).
-- changed_fields follows D-19, like the services write it.
INSERT INTO public.ticket_history (
  ticket_id, actor_id, actor_name, actor_perm_level,
  action_type, changed_fields, created_at
)
SELECT
  e.ticket_id,
  u.id,
  COALESCE(u.name, 'Unknown'),
  u.perm_level,
  e.action_type::public.ticket_action_history,
  e.changed_fields,
  e.created_at
FROM (
  -- created: {}
  SELECT t.id, t.creator, 'created', '{}'::jsonb, t.created_at
  FROM seed_tickets t

  UNION ALL

  -- assigned: Priya triages, so she makes every assignment (to Marcus or herself)
  SELECT t.id, 'priya', 'assigned',
         jsonb_build_object('assigned_to', jsonb_build_object(
           'from', NULL,
           'to', jsonb_build_object('id', au.id, 'name', au.name))),
         t.created_at + t.assigned_after
  FROM seed_tickets t
  JOIN demo_users d ON d.key = t.assignee
  JOIN public.users au ON au.id = d.id

  UNION ALL

  -- status_changed, or closed when the new status is closed
  SELECT s.ticket_id, s.actor,
         CASE WHEN s.status = 'closed' THEN 'closed' ELSE 'status_changed' END,
         jsonb_build_object('status', jsonb_build_object('from', s.from_status, 'to', s.status)),
         s.changed_at
  FROM seed_status_steps s

  UNION ALL

  -- commented: comment ID + text
  SELECT c.ticket_id, c.author, 'commented',
         jsonb_build_object('comment_id', c.id, 'message', c.message),
         c.created_at
  FROM seed_comments c
) AS e(ticket_id, actor_key, action_type, changed_fields, created_at)
JOIN demo_users d ON d.key = e.actor_key
JOIN public.users u ON u.id = d.id;

-- ---------------------------------------------------------------------------
-- 7. Report
-- ---------------------------------------------------------------------------

-- Row counts
SELECT
  (SELECT count(*) FROM public.tickets)         AS tickets,
  (SELECT count(*) FROM public.ticket_comments) AS comments,
  (SELECT count(*) FROM public.ticket_history)  AS history_entries;

-- SLA state right now, using the dashboard's rules (frontend/src/common/sla.ts):
-- the response deadline until first_responded_at is set, then resolution;
-- "due soon" when under 25% of the window is left (D-22).
SELECT state, count(*) AS tickets
FROM (
  SELECT CASE
    WHEN t.status IN ('resolved', 'closed') THEN 'resolved'
    WHEN x.due_at <= now() THEN 'overdue'
    WHEN x.due_at - now() < x.window_length * 0.25 THEN 'due_soon'
    ELSE 'on_schedule'
  END AS state
  FROM public.tickets t
  JOIN public.sla_policies sla ON sla.id = t.sla_policy_id
  CROSS JOIN LATERAL (
    SELECT
      CASE WHEN t.first_responded_at IS NULL THEN t.response_due_at
           ELSE t.resolution_due_at END AS due_at,
      CASE WHEN t.first_responded_at IS NULL THEN sla.first_response_minutes
           ELSE sla.resolution_minutes END * INTERVAL '1 minute' AS window_length
  ) x
) states
GROUP BY state
ORDER BY state;

COMMIT;
