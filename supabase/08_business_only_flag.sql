-- =====================================================================
-- Career Coach: business-only flag on opportunities
-- Run AFTER 07. Safe to re-run (adds one column, nothing dropped).
-- Where: Supabase dashboard -> SQL Editor -> New query -> paste all -> Run
--
-- Why: some opportunities are only open to companies or organisations
-- (e.g. the GSMA Innovation Fund), not to individual students. The AI was
-- ranking them for students. Flagged rows are now removed in the database
-- eligibility step, before the AI sees anything, so this can't depend on
-- the model reading the description correctly.
-- =====================================================================

alter table public.opportunities add column if not exists business_only boolean not null default false;
comment on column public.opportunities.business_only is
  'true = only organisations/companies can apply, not individual students; never shown as a student match';

-- Flag the one known case (its own text says it is not open to individual students).
update public.opportunities set business_only = true
where organisation = 'GSMA' and title like 'GSMA Innovation Fund%' and not business_only;

-- Same eligibility rules as before, plus: never return business-only opportunities.
create or replace function public.matches_for_user(p_user uuid)
returns table (
  id uuid, title text, organisation text, kind text, industry text, track_keys text[],
  city text, remote boolean, description text, apply_url text, deadline date,
  verified boolean, is_sample boolean, created_at timestamptz,
  track_overlap int, in_tracker boolean, reasons text[])
language sql stable security definer set search_path = public as $$
with me as (
  select p.*,
         case when p.cgpa is null then null else round(p.cgpa / p.cgpa_scale * 4.0, 2) end as cgpa_4,
         case when p.birth_year is null then null
              else extract(year from now() at time zone 'Asia/Karachi')::int - p.birth_year end as age
  from public.profiles p where p.id = p_user
),
my_tracks as (  -- latest AI tracks; falls back to the top 3 quiz scores
  select coalesce(
    (select array_agg(t->>'track_key') from (
        select ir.tracks from public.interest_results ir
        where ir.user_id = p_user order by ir.created_at desc limit 1) r,
        jsonb_array_elements(r.tracks) t),
    (select array_agg(q.track_key order by q.score desc) from (
        select s.track_key, s.score from public.quiz_track_scores s
        where s.user_id = p_user order by s.score desc limit 3) q),
    '{}'::text[]) as keys
)
select o.id, o.title, o.organisation, o.kind, o.industry, o.track_keys, o.city, o.remote,
       o.description, o.apply_url, o.deadline, o.verified, o.is_sample, o.created_at,
       cardinality(array(select unnest(o.track_keys) intersect select unnest(t.keys)))::int as track_overlap,
       exists (select 1 from public.applications a where a.user_id = p_user and a.opportunity_id = o.id) as in_tracker,
       array_remove(array[
         case when cardinality(array(select unnest(o.track_keys) intersect select unnest(t.keys))) > 0
              then 'Fits your tracks: ' || array_to_string(array(select unnest(o.track_keys) intersect select unnest(t.keys)), ', ') end,
         case when o.min_cgpa is not null then 'CGPA ' || me.cgpa_4 || ' meets the ' || o.min_cgpa || ' minimum (4.0 scale)' end,
         case when cardinality(o.degrees) > 0 then 'Your degree (' || me.degree || ') is accepted' end,
         case when cardinality(o.grad_years) > 0 then 'Open to ' || me.grad_year || ' graduates' end,
         case when o.age_max is not null then 'Within the age limit of ' || o.age_max end,
         case when o.deadline is not null then 'Deadline ' || to_char(o.deadline, 'DD Mon YYYY') end
       ], null) as reasons
from public.opportunities o
cross join me
cross join my_tracks t
where (o.deadline is null or o.deadline >= (now() at time zone 'Asia/Karachi')::date)
  and not o.business_only
  and (o.min_cgpa is null or (me.cgpa_4 is not null and me.cgpa_4 >= o.min_cgpa))
  and (cardinality(o.degrees) = 0 or me.degree = any(o.degrees))
  and (cardinality(o.grad_years) = 0 or me.grad_year = any(o.grad_years))
  and (o.age_max is null or me.age is null or me.age <= o.age_max)
  and (o.gender_rule = 'any'
       or (o.gender_rule = 'female_only' and me.gender = 'female')
       or (o.gender_rule = 'male_only' and me.gender = 'male'))
  and (o.nationality_rule is null
       or (o.nationality_rule = 'pakistani_only' and (me.nationality is null or me.nationality ilike 'pakistan%')))
order by track_overlap desc, o.verified desc, o.deadline nulls last, o.created_at desc;
$$;

revoke all on function public.matches_for_user(uuid) from public, anon, authenticated;
grant execute on function public.matches_for_user(uuid) to service_role;
