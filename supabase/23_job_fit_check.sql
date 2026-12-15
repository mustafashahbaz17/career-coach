-- 23_job_fit_check.sql: "Check my fit" (n8n workflow job-fit-check).
--
-- RECONSTRUCTED on 15 Dec 2026 from the live Supabase database (project career-coach), because the original
-- file was not in the repo. The table, policies, plan limits and both functions below are what is live now.
-- Differences from a plain dump: the statements are written to be safe to re-run, and the grants are written
-- as "only what the feature needs" (live also still has Supabase's default TRUNCATE / REFERENCES / TRIGGER
-- grants for the authenticated role; they do nothing through the API).
-- If Muntaha's original file turns up, prefer it.
--
-- Needs: 03_opportunity_scout.sql (scout_norm_url, scout_title_similarity, scout_add_candidate,
--        opportunities, opportunity_candidates), the profiles table (cgpa, cgpa_scale, grad_year,
--        birth_year, gender, nationality), ai_runs and plan_limits.

-- 1. Plan limits (checks per month): Free 3, Pro 15, Premium 15.
insert into public.plan_limits (plan, feature, monthly_limit) values
  ('free',    'job-fit-check', 3),
  ('pro',     'job-fit-check', 15),
  ('premium', 'job-fit-check', 15)
on conflict (plan, feature) do update set monthly_limit = excluded.monthly_limit;

-- 2. One row per finished check. Students can read and delete their own; only the service key writes.
create table if not exists public.job_fit_checks (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  input_kind   text not null check (input_kind in ('link', 'text')),
  source_url   text,
  title        text,
  organisation text,
  verdict      text not null check (verdict in ('good_fit', 'possible_fit', 'not_eligible', 'not_a_job')),
  fit_score    integer check (fit_score >= 0 and fit_score <= 100),
  result       jsonb not null,
  ai_run_id    uuid references public.ai_runs(id) on delete set null,
  created_at   timestamptz not null default now()
);

create index if not exists job_fit_checks_user on public.job_fit_checks (user_id, created_at desc);

alter table public.job_fit_checks enable row level security;

drop policy if exists "job_fit_checks: read own" on public.job_fit_checks;
create policy "job_fit_checks: read own" on public.job_fit_checks
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "job_fit_checks: delete own" on public.job_fit_checks;
create policy "job_fit_checks: delete own" on public.job_fit_checks
  for delete to authenticated using (user_id = auth.uid());

revoke all on public.job_fit_checks from anon, authenticated;
grant select, delete on public.job_fit_checks to authenticated;
grant select, insert, update, delete on public.job_fit_checks to service_role;

-- 3. The hard rules, checked here and never by the AI: CGPA, graduation year, age, gender, nationality.
--    p is the rules the AI read from the post (min_cgpa, grad_years, age_max, gender_rule, nationality_rule,
--    and quotes). Each rule comes back meets / does_not_meet / unknown (the profile lacks that detail).
create or replace function public.job_fit_rules(p_user uuid, p jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  me public.profiles;
  v_rules jsonb := '[]'::jsonb;
  v_status text;
  v_note text;
  v_min numeric := nullif(p->>'min_cgpa','')::numeric;
  v_cgpa numeric;
  v_years int[] := case when jsonb_typeof(p->'grad_years') = 'array'
                        then array(select jsonb_array_elements_text(p->'grad_years'))::int[]
                        else '{}'::int[] end;
  v_max int := nullif(p->>'age_max','')::int;
  v_age int;
  v_gender text := nullif(p->>'gender_rule','');
  v_nation text := nullif(p->>'nationality_rule','');
begin
  select * into me from public.profiles where id = p_user;

  if v_min > 0 then
    v_cgpa := round(me.cgpa / nullif(me.cgpa_scale, 0) * 4.0, 2);
    if v_cgpa is null then
      v_status := 'unknown';
      v_note := 'Your profile has no CGPA; the post asks for at least ' || to_char(v_min, 'FM0.00') || '.';
    elsif v_cgpa >= v_min then
      v_status := 'meets';
      v_note := 'Your CGPA (' || to_char(v_cgpa, 'FM0.00') || ' on a 4.0 scale) meets the ' || to_char(v_min, 'FM0.00') || ' minimum.';
    else
      v_status := 'does_not_meet';
      v_note := 'Your CGPA (' || to_char(v_cgpa, 'FM0.00') || ' on a 4.0 scale) is below the ' || to_char(v_min, 'FM0.00') || ' minimum.';
    end if;
    v_rules := v_rules || jsonb_build_object('rule','cgpa','status',v_status,'note',v_note,'quote',p->'quotes'->>'min_cgpa');
  end if;

  if cardinality(v_years) > 0 then
    if me.grad_year is null then
      v_status := 'unknown';
      v_note := 'Your profile has no graduation year; the post is for ' || array_to_string(v_years, ', ') || ' graduates.';
    else
      v_status := case when me.grad_year = any(v_years) then 'meets' else 'does_not_meet' end;
      v_note := 'You graduate in ' || me.grad_year || '; the post is for ' || array_to_string(v_years, ', ') || ' graduates.';
    end if;
    v_rules := v_rules || jsonb_build_object('rule','grad_year','status',v_status,'note',v_note,'quote',p->'quotes'->>'grad_years');
  end if;

  if v_max > 0 then
    v_age := extract(year from now() at time zone 'Asia/Karachi')::int - me.birth_year;
    if v_age is null then
      v_status := 'unknown';
      v_note := 'Your profile has no birth year; the age limit is ' || v_max || '.';
    elsif v_age <= v_max then
      v_status := 'meets';
      v_note := 'You are within the age limit of ' || v_max || '.';
    else
      v_status := 'does_not_meet';
      v_note := 'You are over the age limit of ' || v_max || '.';
    end if;
    v_rules := v_rules || jsonb_build_object('rule','age','status',v_status,'note',v_note,'quote',p->'quotes'->>'age_max');
  end if;

  if v_gender in ('female_only','male_only') then
    v_note := 'This opening is for ' || case v_gender when 'female_only' then 'women' else 'men' end || ' only.';
    v_status := case
      when me.gender is null or me.gender = 'prefer_not_to_say' then 'unknown'
      when (v_gender = 'female_only' and me.gender = 'female') or (v_gender = 'male_only' and me.gender = 'male') then 'meets'
      else 'does_not_meet' end;
    v_rules := v_rules || jsonb_build_object('rule','gender','status',v_status,'note',v_note,'quote',p->'quotes'->>'gender_rule');
  end if;

  if v_nation = 'pakistani_only' then
    v_status := case
      when coalesce(trim(me.nationality), '') = '' then 'unknown'
      when me.nationality ilike 'pakistan%' then 'meets'
      else 'does_not_meet' end;
    v_rules := v_rules || jsonb_build_object('rule','nationality','status',v_status,
                 'note','This opening is for Pakistani nationals only.','quote',p->'quotes'->>'nationality_rule');
  end if;

  return jsonb_build_object(
    'eligible', not exists (select 1 from jsonb_array_elements(v_rules) r where r->>'status' = 'does_not_meet'),
    'rules', v_rules);
end;
$function$;

-- 4. Saves a finished check. A real job read from a link is also offered to the opportunity list as a
--    pending candidate (admin approves). Pasted text is never added.
create or replace function public.save_job_fit_check(p_user uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_id uuid;
  v_lead jsonb := p->'lead';
begin
  if p_user is null or coalesce(p->>'verdict','') = '' then
    raise exception 'bad_input';
  end if;

  insert into public.job_fit_checks (
    user_id, input_kind, source_url, title, organisation, verdict, fit_score, result, ai_run_id)
  values (
    p_user, p->>'input_kind', p->>'source_url', p->'job'->>'title', p->'job'->>'organisation',
    p->>'verdict', nullif(p->>'fit_score','')::int, p - 'lead' - 'ai_run_id',
    nullif(p->>'ai_run_id','')::uuid)
  returning id into v_id;

  -- Only a link can become a candidate (never pasted text), and it waits for an admin.
  if p->>'input_kind' = 'link' and jsonb_typeof(v_lead) = 'object' then
    begin
      if not exists (
           select 1 from public.opportunities o
           where public.scout_norm_url(o.apply_url) = public.scout_norm_url(v_lead->>'apply_url')
             and public.scout_title_similarity(o.title, v_lead->>'title') >= 0.25)
         and not exists (
           select 1 from public.opportunity_candidates c
           where public.scout_norm_url(c.apply_url) = public.scout_norm_url(v_lead->>'apply_url')
             and public.scout_title_similarity(c.title, v_lead->>'title') >= 0.25) then
        perform public.scout_add_candidate(v_lead);
      end if;
    exception when others then
      raise warning 'job-fit lead not stored: %', sqlerrm;
    end;
  end if;

  return v_id;
end;
$function$;

-- 5. Only the n8n service key may call these (they read and write other students' rows by id).
revoke all on function public.job_fit_rules(uuid, jsonb)      from public, anon, authenticated;
revoke all on function public.save_job_fit_check(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.job_fit_rules(uuid, jsonb)      to service_role;
grant execute on function public.save_job_fit_check(uuid, jsonb) to service_role;
