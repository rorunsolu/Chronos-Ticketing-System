-- Baseline: the tables, function and trigger that existed before migrations did.
-- Copied from the old src/schema.sql (now deleted) so a new database can be built from migrations alone.
--
-- The live database already has all of this. Mark this file as applied there
-- instead of running it:
--   npx supabase migration repair --status applied 20260828000000
--
-- Deliberately no "if not exists" / "or replace": if this is ever run on a
-- database that already has these tables, it must fail at the first statement
-- rather than put back the old handle_new_user (which would break guest sign-in).
--
-- Names and types are the original ones (role, user_id, text status). Later
-- migrations rename and change them, so don't update them here.

create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  name text,
  email text,
  role text default 'user',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  title text not null,
  description text not null,
  status text not null default 'open' check (
    status in ('open', 'in_progress', 'resolved', 'closed')
  ),
  priority text not null default 'medium' check (
    priority in ('low', 'medium', 'high', 'urgent')
  ),
  assigned_to uuid references public.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ticket_comments (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now()
);

-- Adds the public.users row when someone signs up. Replaced by
-- 20261219194342_guest_users_are_agents.sql; the trigger stays as it is here.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
as $$
begin
  insert into public.users (id, email, name)
  values (new.id, new.email, new.raw_user_meta_data->>'name');
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();
