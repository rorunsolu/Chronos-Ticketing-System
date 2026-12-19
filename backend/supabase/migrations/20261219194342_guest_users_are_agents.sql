-- D-41: guests (Supabase anonymous sign-in) get perm_level 'agent' and the name 'Guest'.
--
-- This is the first time handle_new_user is in the migrations; before this it
-- only existed in the remote DB (and the outdated src/schema.sql). The body
-- below is the live definition (checked 2026-12-19) plus the guest handling.
-- The on_auth_user_created trigger already calls this function, so it is not
-- recreated here.
--
-- Only affects users created from now on: existing public.users rows keep
-- their current perm_level.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
-- Pin the search path so a security definer function can't be tricked into
-- resolving names in another schema; every name below is schema-qualified.
set search_path = ''
as $function$
begin
  insert into public.users (id, email, name, perm_level)
  values (
    new.id,
    new.email,
    coalesce(
      new.raw_user_meta_data->>'name',
      case when new.is_anonymous then 'Guest' end
    ),
    case
      when new.is_anonymous then 'agent'
      else 'user'
    end::public.perm_level
  );
  return new;
end;
$function$;
