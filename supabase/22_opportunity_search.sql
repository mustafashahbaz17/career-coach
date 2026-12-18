-- 22_opportunity_search.sql
-- Web search for openings (n8n workflow opportunity-search).
--
-- REBUILT FROM THE LIVE DATABASE on 18 Dec 2026. The original file 22 from the
-- 12 Dec pack was never added to the repo, and no copy was found. Everything
-- below was read from live Supabase (catalog + pg_get_functiondef), so the five
-- function bodies are the live text, character for character.
-- If the original file turns up, compare it with this one and keep whichever
-- matches live.
--
-- What it adds:
--   opportunity_search_queries  search phrases n8n runs, least recently used first
--   opportunity_search_state    one row: auto-publish switch, confidence bar, run lock
--   opportunity_url_log         every page the search found, so it is not read twice in 7 days
--   search_pick_queries, search_claim_run, search_queue_urls, search_mark_url,
--   search_add_candidate        called by n8n with the service key only
--
-- Needs, from earlier files that are on live but NOT in the repo (probably 21):
--   public.scout_norm_url(text), public.scout_title_similarity(text, text),
--   opportunity_candidates.leads_to_hiring, opportunities.leads_to_hiring,
--   and 'auto_published' allowed in opportunity_candidates.status.
--
-- NOTE on auto-publish: with the live settings (auto_publish = true, bar 0.60),
-- a found opening with AI confidence >= 0.60 goes straight into opportunities
-- (verified = false) and can reach students before anyone reviews it.
-- Turn it off with:  update public.opportunity_search_state set auto_publish = false where id;
--
-- Safe to run more than once. Already run on live: do not re-run there.

-- 1. Tables -------------------------------------------------------------------

create table if not exists public.opportunity_search_queries (
  id               bigint generated always as identity primary key,
  query            text not null unique
                   check (length(trim(both from query)) >= 3 and length(trim(both from query)) <= 300),
  active           boolean not null default true,
  last_searched_at timestamptz,
  created_at       timestamptz not null default now()
);

create table if not exists public.opportunity_search_state (
  id                          boolean not null default true primary key check (id),
  auto_publish                boolean not null default true,
  auto_publish_min_confidence numeric not null default 0.60
                              check (auto_publish_min_confidence >= 0 and auto_publish_min_confidence <= 1),
  last_started_at             timestamptz
);

create table if not exists public.opportunity_url_log (
  url           text not null primary key,
  query_id      bigint references public.opportunity_search_queries(id) on delete set null,
  status        text not null default 'queued'
                check (status in ('queued','ok','nothing_new','failed')),
  found         integer not null default 0,
  first_seen_at timestamptz not null default now(),
  last_read_at  timestamptz
);

-- 2. Row level security: admins only; n8n uses the service key ---------------

alter table public.opportunity_search_queries enable row level security;
alter table public.opportunity_search_state   enable row level security;
alter table public.opportunity_url_log        enable row level security;

drop policy if exists "search_queries: admin all" on public.opportunity_search_queries;
create policy "search_queries: admin all" on public.opportunity_search_queries
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "search_state: admin all" on public.opportunity_search_state;
create policy "search_state: admin all" on public.opportunity_search_state
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "url_log: admin reads" on public.opportunity_url_log;
create policy "url_log: admin reads" on public.opportunity_url_log
  for select to authenticated using (public.is_admin());

-- Same table grants as live: none for anon; RLS limits authenticated to admins.
revoke all on public.opportunity_search_queries, public.opportunity_search_state, public.opportunity_url_log from anon;
grant all on public.opportunity_search_queries, public.opportunity_search_state, public.opportunity_url_log to authenticated, service_role;

-- 3. Functions (live text) ------------------------------------------------------

CREATE OR REPLACE FUNCTION public.search_add_candidate(p jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_today    date := (now() at time zone 'Asia/Karachi')::date;
  v_deadline date;
  v_org      text := trim(coalesce(p->>'organisation',''));
  v_title    text := trim(coalesce(p->>'title',''));
  v_url      text := trim(coalesce(p->>'apply_url',''));
  v_kind     text := coalesce(nullif(p->>'kind',''), 'other');
  v_conf     numeric := nullif(p->>'ai_confidence','')::numeric;
  v_state    public.opportunity_search_state;
  v_publish  boolean;
  c          public.opportunity_candidates;
  v_opp      uuid;
begin
  begin
    v_deadline := nullif(p->>'deadline','')::date;
  exception when others then
    v_deadline := null;
  end;
  if v_title = '' or v_org = '' or v_url !~ '^https://' or coalesce(p->>'source_url','') !~ '^https://'
     or coalesce(p->>'evidence','') = '' then
    raise exception 'bad_input';
  end if;
  if v_kind not in ('internship','management_trainee','graduate_job','scholarship','fellowship','competition','other') then
    v_kind := 'other';
  end if;
  if v_deadline is not null and v_deadline < v_today then
    return 'expired';
  end if;

  -- Same organisation + title + deadline, the same organisation with a near-identical
  -- title, or the same apply link with a similar title (one link can list many roles).
  if exists (
       select 1 from public.opportunities o
       where (lower(o.organisation) = lower(v_org)
              and ((lower(o.title) = lower(v_title) and o.deadline is not distinct from v_deadline)
                   or (public.scout_title_similarity(o.title, v_title) >= 0.8
                       and (o.deadline is null or v_deadline is null or o.deadline = v_deadline))))
          or (public.scout_norm_url(o.apply_url) = public.scout_norm_url(v_url)
              and public.scout_title_similarity(o.title, v_title) >= 0.25))
     or exists (
       select 1 from public.opportunity_candidates x
       where (lower(x.organisation) = lower(v_org)
              and ((lower(x.title) = lower(v_title) and x.deadline is not distinct from v_deadline)
                   or (public.scout_title_similarity(x.title, v_title) >= 0.8
                       and (x.deadline is null or v_deadline is null or x.deadline = v_deadline))))
          or (public.scout_norm_url(x.apply_url) = public.scout_norm_url(v_url)
              and public.scout_title_similarity(x.title, v_title) >= 0.25)) then
    return 'duplicate';
  end if;

  select * into v_state from public.opportunity_search_state where id;
  v_publish := coalesce(v_state.auto_publish and v_conf >= v_state.auto_publish_min_confidence, false);

  insert into public.opportunity_candidates (
    source_id, title, organisation, kind, industry, track_keys, city, remote, description,
    apply_url, deadline, min_cgpa, grad_years, age_max, nationality_rule, gender_rule,
    source_url, evidence, ai_confidence, leads_to_hiring, status, review_note)
  values (
    nullif(p->>'source_id','')::uuid, v_title, v_org, v_kind, nullif(p->>'industry',''),
    case when jsonb_typeof(p->'track_keys') = 'array'
         then array(select jsonb_array_elements_text(p->'track_keys')) else '{}'::text[] end,
    nullif(p->>'city',''), coalesce((p->>'remote')::boolean, false), left(nullif(p->>'description',''), 400),
    v_url, v_deadline, nullif(p->>'min_cgpa','')::numeric,
    case when jsonb_typeof(p->'grad_years') = 'array'
         then array(select jsonb_array_elements_text(p->'grad_years'))::int[] else '{}'::int[] end,
    nullif(p->>'age_max','')::int, nullif(p->>'nationality_rule',''),
    coalesce(nullif(p->>'gender_rule',''), 'any'),
    p->>'source_url', left(p->>'evidence', 500), v_conf,
    coalesce((p->>'leads_to_hiring')::boolean, false),
    case when v_publish then 'auto_published' else 'pending' end,
    case when v_publish then 'Published by web search; not yet checked by a person'
         else 'Found by web search; waiting for review' end)
  on conflict do nothing
  returning * into c;

  if c.id is null then return 'duplicate'; end if;
  if not v_publish then return 'added'; end if;

  insert into public.opportunities (
    title, organisation, kind, industry, track_keys, city, remote, description, apply_url,
    deadline, min_cgpa, degrees, grad_years, age_max, nationality_rule, gender_rule,
    source_url, verified, last_checked, is_sample, leads_to_hiring)
  values (
    c.title, c.organisation, c.kind, c.industry, c.track_keys, c.city, c.remote, c.description,
    c.apply_url, c.deadline, c.min_cgpa, c.degrees, c.grad_years, c.age_max, c.nationality_rule,
    c.gender_rule, c.source_url, false, v_today, false, c.leads_to_hiring)
  returning id into v_opp;
  update public.opportunity_candidates set opportunity_id = v_opp where id = c.id;
  return 'published';
end; $function$;

CREATE OR REPLACE FUNCTION public.search_claim_run(p_cooldown_hours numeric)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  update public.opportunity_search_state
     set last_started_at = now()
   where id
     and (last_started_at is null
          or last_started_at <= now() - make_interval(secs => greatest(coalesce(p_cooldown_hours, 4), 0) * 3600));
  return found;
end; $function$;

CREATE OR REPLACE FUNCTION public.search_mark_url(p_url text, p_status text, p_found integer DEFAULT 0)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if coalesce(p_url, '') = '' or p_status not in ('ok','nothing_new','failed') then
    raise exception 'bad_input';
  end if;
  insert into public.opportunity_url_log (url, status, found, last_read_at)
  values (p_url, p_status, coalesce(p_found, 0), now())
  on conflict (url) do update
    set status = excluded.status, found = excluded.found, last_read_at = excluded.last_read_at;
  return p_status;
end; $function$;

CREATE OR REPLACE FUNCTION public.search_pick_queries(p_limit integer)
 RETURNS TABLE(id bigint, query text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with picked as (
    select q.id from public.opportunity_search_queries q
    where q.active
    order by q.last_searched_at nulls first, q.id
    limit greatest(coalesce(p_limit, 6), 0)
    for update skip locked
  )
  update public.opportunity_search_queries q
     set last_searched_at = now()
    from picked
   where q.id = picked.id
  returning q.id, q.query;
$function$;

CREATE OR REPLACE FUNCTION public.search_queue_urls(p_urls text[], p_query bigint DEFAULT NULL::bigint, p_days integer DEFAULT 7)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_url text;
  v_out jsonb := '[]'::jsonb;
begin
  foreach v_url in array coalesce(p_urls, '{}'::text[]) loop
    if v_url is null or v_url !~ '^https://' or v_out ? v_url then continue; end if;
    if exists (select 1 from public.opportunities o
               where public.scout_norm_url(o.apply_url) = public.scout_norm_url(v_url)) then continue; end if;
    if exists (select 1 from public.opportunity_url_log l
               where l.url = v_url and l.last_read_at > now() - make_interval(days => coalesce(p_days, 7))) then continue; end if;
    insert into public.opportunity_url_log (url, query_id) values (v_url, p_query)
    on conflict (url) do nothing;
    v_out := v_out || to_jsonb(v_url);
  end loop;
  return v_out;
end; $function$;

revoke all on function public.search_add_candidate(jsonb) from public, anon, authenticated;
grant execute on function public.search_add_candidate(jsonb) to service_role;
revoke all on function public.search_claim_run(numeric) from public, anon, authenticated;
grant execute on function public.search_claim_run(numeric) to service_role;
revoke all on function public.search_mark_url(text, text, integer) from public, anon, authenticated;
grant execute on function public.search_mark_url(text, text, integer) to service_role;
revoke all on function public.search_pick_queries(integer) from public, anon, authenticated;
grant execute on function public.search_pick_queries(integer) to service_role;
revoke all on function public.search_queue_urls(text[], bigint, integer) from public, anon, authenticated;
grant execute on function public.search_queue_urls(text[], bigint, integer) to service_role;

-- 4. Starting data -------------------------------------------------------------

insert into public.opportunity_search_state (id) values (true)
on conflict (id) do nothing;

insert into public.opportunity_search_queries (query) values
  ('management trainee program 2027 Pakistan apply'),
  ('graduate trainee officer 2027 Pakistan fresh graduates apply'),
  ('summer internship 2027 Pakistan university students apply'),
  ('internship Lahore students apply 2027'),
  ('internship Karachi students apply 2027'),
  ('internship Islamabad students apply 2027'),
  ('bank management trainee officer 2027 Pakistan careers'),
  ('FMCG graduate programme Pakistan 2027'),
  ('software engineer fresh graduate program Pakistan 2027'),
  ('data analyst internship Pakistan students 2027'),
  ('marketing internship Pakistan students 2027'),
  ('finance internship Pakistan students 2027'),
  ('consulting analyst fresh graduate Pakistan 2027'),
  ('fully funded masters scholarship Pakistani students 2027 deadline'),
  ('fully funded fellowship Pakistani graduates 2027 apply'),
  ('policy research fellowship Pakistan young graduates 2027'),
  ('development sector internship Pakistan students 2027'),
  ('hiring competition university students Pakistan 2027 job offers')
on conflict (query) do nothing;
