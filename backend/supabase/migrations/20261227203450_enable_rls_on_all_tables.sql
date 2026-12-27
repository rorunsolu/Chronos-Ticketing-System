-- Lock the public tables so only the backend can reach them (D-47).
--
-- Supabase serves the public schema over its Data API, and the publishable key
-- that opens it ships in the frontend bundle. The app never uses that API for
-- data: it goes through Express, which connects as postgres and bypasses RLS.
--
-- RLS on with no policies = no rows for anon/authenticated. That's deliberate.
-- Don't use FORCE ROW LEVEL SECURITY: it applies RLS to the table owner too.

alter table public.sla_policies    enable row level security;
alter table public.ticket_comments enable row level security;
alter table public.ticket_history  enable row level security;
alter table public.tickets         enable row level security;
-- Already on in the live DB (set outside the migrations). Repeating it is harmless.
alter table public.users           enable row level security;

-- Created outside the migrations and unused by the app. RLS limits rows, not
-- columns, so the UPDATE policy may let users change their own perm_level.
drop policy if exists "Users can update own profile" on public.users;
drop policy if exists "Users can view own profile" on public.users;

-- Second layer: without table privileges, a policy added by mistake later
-- still wouldn't expose these tables. Doesn't cover tables created later.
revoke all on all tables in schema public from anon, authenticated;
