-- ============================================================================
-- Career Coach: the Free plan's 10-card tracker limit, enforced in the database
-- ----------------------------------------------------------------------------
-- Until now only the website counted cards before adding one, so a direct API insert of an 11th card
-- was accepted (test plan T32, 17 Dec). This trigger stops a Free student's 11th card wherever it comes from.
--   - Pro and Premium: no limit.
--   - Cards already on a board are never touched (a student who drops to Free keeps theirs, but can't add more).
--   - The error message contains "tracker_full"; src/lib/tracker.ts turns it into the usual friendly message.
-- Safe to run more than once.
-- ============================================================================

create or replace function public.enforce_free_tracker_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan text;
  v_count int;
begin
  select plan into v_plan from public.profiles where id = new.user_id;
  if coalesce(v_plan, 'free') = 'free' then
    select count(*) into v_count from public.applications where user_id = new.user_id;
    if v_count >= 10 then
      raise exception 'tracker_full: the Free plan tracks up to 10 applications' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_free_tracker_limit() from public, anon, authenticated;

drop trigger if exists applications_free_limit on public.applications;
create trigger applications_free_limit
  before insert on public.applications
  for each row execute function public.enforce_free_tracker_limit();
