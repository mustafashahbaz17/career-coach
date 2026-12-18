-- 26_delete_my_account.sql  (Career Coach, G08, 18 Dec 2026)
-- Makes Settings -> Delete account work. The site calls supabase.rpc('delete_my_account').
-- A signed-in student deletes their own sign-in (auth.users row). Everything that belongs to
-- them is removed by the existing ON DELETE CASCADE links (profile, quiz answers, tracker,
-- CVs, interviews, coach and vent messages, outfit and fit checks). ai_runs keeps the row
-- with user_id set to null, so usage and cost totals stay right without naming anyone.
-- Any other link to the user that would block the delete is cleared first (set to null
-- where the column allows it, otherwise that user's row is removed).
-- Admin accounts cannot delete themselves here, so the owner and admin test accounts are safe.
-- Files the student uploaded to Storage are not removed by this function.
-- Safe to run more than once.

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  uid uuid := auth.uid();
  fk record;
  col text;
  nullable boolean;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;

  if exists (select 1 from public.profiles p where p.id = uid and p.is_admin) then
    raise exception 'admin accounts cannot be deleted from the site' using errcode = '42501';
  end if;

  -- Clear links that do not cascade or set null on their own (one-column keys
  -- pointing at auth.users.id or public.profiles.id).
  for fk in
    select c.conrelid::regclass as tbl, c.conkey[1] as attnum
    from pg_constraint c
    where c.contype = 'f'
      and c.confdeltype in ('a', 'r')
      and array_length(c.conkey, 1) = 1
      and c.confrelid in ('auth.users'::regclass, 'public.profiles'::regclass)
      and c.conrelid not in ('auth.users'::regclass, 'public.profiles'::regclass)
  loop
    select a.attname, not a.attnotnull into col, nullable
    from pg_attribute a where a.attrelid = fk.tbl and a.attnum = fk.attnum;
    if nullable then
      execute format('update %s set %I = null where %I = $1', fk.tbl, col, col) using uid;
    else
      execute format('delete from %s where %I = $1', fk.tbl, col) using uid;
    end if;
  end loop;

  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
