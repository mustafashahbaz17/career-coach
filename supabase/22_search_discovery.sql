-- =====================================================================
-- Career Coach: opportunity SEARCH (finds openings by searching the web, every day)
-- Run AFTER 03_opportunity_scout.sql (needs its tables and scout_add_candidate()).
-- Where: Supabase dashboard -> SQL Editor -> New query -> paste all -> Run
-- Safe to re-run. Does NOT touch matches_for_user() or any existing function.
--
-- How it works (n8n workflow 'opportunity-search'):
--   1. Once a day (and, optionally, when a student refreshes matches) n8n calls
--      search_claim_run(): it says yes only if no search ran in the last few hours.
--   2. n8n asks search_pick_queries() for the next few search phrases, runs each one
--      on a web search API and collects the result addresses.
--   3. search_queue_urls() removes pages read in the last 7 days and remembers the rest.
--   4. For each page n8n does what the scout does: AI extracts openings with an exact
--      quote, n8n checks the quote is on the page, then calls search_add_candidate().
--   5. search_add_candidate() skips duplicates (also by apply link). If auto_publish is
--      on and the AI was confident enough, the opening goes straight into
--      opportunities with verified = false, so students see it with the
--      "Not yet verified" label. Otherwise it waits as a pending candidate.
--   An admin can still tick "I opened the link" on the Opportunities tab to verify it.
--
-- Switch auto-publish off any time:
--   update public.opportunity_search_state set auto_publish = false;
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. SEARCH PHRASES (admin can add, edit or switch off rows)
-- ---------------------------------------------------------------------
create table if not exists public.opportunity_search_queries (
  id           uuid primary key default gen_random_uuid(),
  query        text not null unique check (length(trim(query)) between 5 and 200),
  active       boolean not null default true,
  last_run_at  timestamptz,
  notes        text,
  created_at   timestamptz not null default now()
);
alter table public.opportunity_search_queries enable row level security;
drop policy if exists "search queries: admin all" on public.opportunity_search_queries;
create policy "search queries: admin all" on public.opportunity_search_queries
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

insert into public.opportunity_search_queries (query, notes) values
  ('management trainee officer program Pakistan fresh graduates apply', 'MT programmes'),
  ('graduate trainee program Pakistan 2027 apply now', 'MT programmes'),
  ('bank management trainee officer MTO Pakistan apply online', 'banks'),
  ('FMCG management trainee Pakistan fresh graduates', 'FMCG'),
  ('audit consulting graduate trainee Pakistan apply', 'professional services'),
  ('internship program Pakistan university students apply last date', 'internships'),
  ('summer internship 2027 Pakistan apply', 'internships'),
  ('UN agency internship Islamabad Pakistan apply', 'international organisations'),
  ('fresh graduate jobs Karachi business finance entry level', 'jobs by city'),
  ('fresh graduate jobs Lahore marketing data analyst trainee', 'jobs by city'),
  ('fresh graduate jobs Islamabad policy development internship', 'jobs by city'),
  ('tech startup graduate internship Pakistan data analyst', 'tech and data'),
  ('fully funded masters scholarship Pakistani students 2027 deadline', 'Master''s'),
  ('fellowship for Pakistani graduates 2027 apply', 'Master''s')
on conflict (query) do nothing;

-- ---------------------------------------------------------------------
-- 2. ONE-ROW SETTINGS AND THE "ALREADY RAN" CLOCK
-- ---------------------------------------------------------------------
create table if not exists public.opportunity_search_state (
  id                          boolean primary key default true check (id),
  last_started_at             timestamptz,
  auto_publish                boolean not null default true,
  auto_publish_min_confidence numeric(3,2) not null default 0.60
                              check (auto_publish_min_confidence between 0 and 1)
);
insert into public.opportunity_search_state (id) values (true) on conflict do nothing;
alter table public.opportunity_search_state enable row level security;
drop policy if exists "search state: admin all" on public.opportunity_search_state;
create policy "search state: admin all" on public.opportunity_search_state
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- 3. PAGES ALREADY READ (so the same page is not paid for twice in a week)
-- ---------------------------------------------------------------------
create table if not exists public.opportunity_url_log (
  url              text primary key check (url like 'https://%'),
  first_seen       timestamptz not null default now(),
  last_fetched_at  timestamptz,
  last_status      text check (last_status in ('queued','ok','nothing_new','failed')),
  found            int not null default 0,
  query_id         uuid references public.opportunity_search_queries(id) on delete set null
);
alter table public.opportunity_url_log enable row level security;
drop policy if exists "url log: admin reads" on public.opportunity_url_log;
create policy "url log: admin reads" on public.opportunity_url_log
  for select to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- 4. FUNCTIONS (service key only; n8n calls them)
-- ---------------------------------------------------------------------

-- Yes (true) only if no search started within p_cooldown_hours. Atomic, so two
-- students refreshing at the same moment start only one search.
create or replace function public.search_claim_run(p_cooldown_hours numeric default 6)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  insert into public.opportunity_search_state (id) values (true) on conflict do nothing;
  update public.opportunity_search_state
     set last_started_at = now()
   where last_started_at is null
      or last_started_at < now() - make_interval(secs => greatest(p_cooldown_hours, 0) * 3600);
  return found;
end; $$;

-- The next search phrases: active ones, the ones searched longest ago first.
create or replace function public.search_pick_queries(p_limit int default 6)
returns table (id uuid, query text) language plpgsql security definer set search_path = public as $$
begin
  return query
  with picked as (
    select q.id from public.opportunity_search_queries q
    where q.active
    order by q.last_run_at asc nulls first, q.created_at
    limit greatest(p_limit, 0)
    for update skip locked)
  update public.opportunity_search_queries u
     set last_run_at = now()
    from picked
   where u.id = picked.id
  returning u.id, u.query;
end; $$;

-- From the addresses a search returned, keep only those not read in the last p_days
-- days and not already an opportunity's apply link; remember them as queued.
create or replace function public.search_queue_urls(p_urls text[], p_query uuid default null, p_days int default 7)
returns text[] language plpgsql security definer set search_path = public as $$
declare v text[];
begin
  with ins as (
    insert into public.opportunity_url_log (url, last_fetched_at, last_status, query_id)
    select distinct u, now(), 'queued', p_query
      from unnest(coalesce(p_urls, '{}')) as u
     where u like 'https://%' and length(u) <= 2000
       and not exists (select 1 from public.opportunities o where o.apply_url = u)
    on conflict (url) do update
      set last_fetched_at = now(), last_status = 'queued', query_id = excluded.query_id
      where opportunity_url_log.last_fetched_at is null
         or opportunity_url_log.last_fetched_at < now() - make_interval(days => p_days)
    returning url)
  select array_agg(url) into v from ins;
  return coalesce(v, '{}');
end; $$;

create or replace function public.search_mark_url(p_url text, p_status text, p_found int default 0)
returns void language sql security definer set search_path = public as $$
  update public.opportunity_url_log
     set last_status = p_status, found = coalesce(p_found, 0), last_fetched_at = now()
   where url = p_url and p_status in ('ok','nothing_new','failed');
$$;

-- Adds one opening. Returns 'added' (waiting for an admin), 'published' (live, not yet
-- verified), 'duplicate' or 'expired'.
create or replace function public.search_add_candidate(p jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_apply text := lower(regexp_replace(trim(coalesce(p->>'apply_url','')), '/+$', ''));
  v_src   text := lower(regexp_replace(trim(coalesce(p->>'source_url','')), '/+$', ''));
  v_res   text;
  v_deadline date := nullif(p->>'deadline','')::date;
  v_conf  numeric := nullif(p->>'ai_confidence','')::numeric;
  st      public.opportunity_search_state;
  c       public.opportunity_candidates;
  v_opp   uuid;
begin
  -- Same apply link = same opening. Skipped when the apply link is just the page's own
  -- address (many openings can share one page); the title/deadline check covers those.
  if v_apply <> '' and v_apply <> v_src then
    if exists (select 1 from public.opportunities o
                where lower(regexp_replace(o.apply_url, '/+$', '')) = v_apply)
       or exists (select 1 from public.opportunity_candidates k
                   where lower(regexp_replace(k.apply_url, '/+$', '')) = v_apply
                     and k.status in ('pending','approved')) then
      return 'duplicate';
    end if;
  end if;

  v_res := public.scout_add_candidate(p);
  if v_res <> 'added' then return v_res; end if;

  select * into st from public.opportunity_search_state where id;
  if not coalesce(st.auto_publish, false) or v_conf is null or v_conf < st.auto_publish_min_confidence then
    return 'added';
  end if;

  select * into c from public.opportunity_candidates k
   where lower(k.organisation) = lower(trim(p->>'organisation'))
     and lower(k.title) = lower(trim(p->>'title'))
     and k.deadline is not distinct from v_deadline
     and k.status = 'pending'
   order by k.found_at desc limit 1;
  if not found then return 'added'; end if;

  insert into public.opportunities (
    title, organisation, kind, industry, track_keys, city, remote, description, apply_url,
    deadline, min_cgpa, degrees, grad_years, age_max, nationality_rule, gender_rule,
    source_url, verified, last_checked, is_sample)
  values (
    c.title, c.organisation, c.kind, c.industry, c.track_keys, c.city, c.remote, c.description,
    c.apply_url, c.deadline, c.min_cgpa, c.degrees, c.grad_years, c.age_max, c.nationality_rule,
    c.gender_rule, c.source_url, false, (now() at time zone 'Asia/Karachi')::date, false)
  returning id into v_opp;

  update public.opportunity_candidates
     set status = 'approved', opportunity_id = v_opp, reviewed_at = now(),
         review_note = 'auto-published, not yet verified by a person'
   where id = c.id;
  return 'published';
end; $$;

revoke all on function public.search_claim_run(numeric) from public, anon, authenticated;
revoke all on function public.search_pick_queries(int) from public, anon, authenticated;
revoke all on function public.search_queue_urls(text[], uuid, int) from public, anon, authenticated;
revoke all on function public.search_mark_url(text, text, int) from public, anon, authenticated;
revoke all on function public.search_add_candidate(jsonb) from public, anon, authenticated;
grant execute on function public.search_claim_run(numeric) to service_role;
grant execute on function public.search_pick_queries(int) to service_role;
grant execute on function public.search_queue_urls(text[], uuid, int) to service_role;
grant execute on function public.search_mark_url(text, text, int) to service_role;
grant execute on function public.search_add_candidate(jsonb) to service_role;
