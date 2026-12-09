-- =====================================================================
-- 17_salary_benchmarks.sql
-- Sourced salary figures for the negotiation page.
--
-- Run once in the Supabase SQL editor, after 01 to 16. Safe to re-run:
-- it creates things only if missing and replaces the view.
-- Needs public.career_tracks and public.is_admin() from files 01 and 02.
--
-- Access: any signed-in student reads LIVE rows; only an admin writes
-- from the browser; n8n (service key) bypasses RLS and does the refresh.
-- Retired rows are hidden, never deleted.
-- =====================================================================

create table if not exists public.salary_benchmarks (
  id                  bigint generated always as identity primary key,
  benchmark_key       text not null unique,
  role                text not null,
  track_key           text references public.career_tracks (key),
  city                text not null,
  level               text not null,
  monthly_low_pkr     integer,
  monthly_median_pkr  integer,
  monthly_high_pkr    integer,
  source_name         text not null,
  source_url          text not null,
  date_collected      date not null,
  data_as_of          date,          -- when the SOURCE last updated the figure, if it says (drives is_old)
  sample_size         integer,
  single_listing      boolean not null default false,
  exact_quote         text,
  notes               text,
  status              text not null default 'live',
  refreshed_at        timestamptz not null default now(),

  constraint sb_key_format    check (benchmark_key ~ '^SB-[0-9]{3,}$'),
  constraint sb_role_len      check (char_length(role) between 2 and 120),
  constraint sb_city_values   check (city in ('Karachi', 'Lahore', 'Islamabad', 'Pakistan')),
  -- 'unspecified' = the source covers all levels or doesn't say. Kept for
  -- completeness, hidden from the student view (it can overstate entry pay).
  constraint sb_level_values  check (level in ('entry', 'junior', 'mid', 'senior', 'lead', 'unspecified')),
  constraint sb_status_values check (status in ('live', 'retired')),
  constraint sb_one_figure    check (monthly_low_pkr is not null
                                  or monthly_median_pkr is not null
                                  or monthly_high_pkr is not null),
  constraint sb_positive      check (coalesce(monthly_low_pkr, 1) > 0
                                 and coalesce(monthly_median_pkr, 1) > 0
                                 and coalesce(monthly_high_pkr, 1) > 0),
  constraint sb_low_le_median check (monthly_low_pkr is null or monthly_median_pkr is null
                                     or monthly_low_pkr <= monthly_median_pkr),
  constraint sb_median_le_high check (monthly_median_pkr is null or monthly_high_pkr is null
                                      or monthly_median_pkr <= monthly_high_pkr),
  constraint sb_low_le_high   check (monthly_low_pkr is null or monthly_high_pkr is null
                                     or monthly_low_pkr <= monthly_high_pkr),
  constraint sb_url_http      check (source_url ~* '^https?://'),
  constraint sb_name_nonempty check (char_length(btrim(source_name)) > 0),
  constraint sb_sample_pos    check (sample_size is null or sample_size > 0)
);

create index if not exists salary_benchmarks_lookup_idx
  on public.salary_benchmarks (status, level, track_key, city);

alter table public.salary_benchmarks enable row level security;

drop policy if exists salary_benchmarks_read_live on public.salary_benchmarks;
create policy salary_benchmarks_read_live on public.salary_benchmarks
  for select to authenticated
  using (status = 'live' or public.is_admin());

drop policy if exists salary_benchmarks_admin_write on public.salary_benchmarks;
create policy salary_benchmarks_admin_write on public.salary_benchmarks
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select on public.salary_benchmarks to authenticated;
grant insert, update, delete on public.salary_benchmarks to authenticated; -- RLS limits these to admins

-- The negotiation page reads this view: live entry and junior rows only.
-- is_old = the figure is more than 24 months old, by data_as_of when the
-- source gives one, otherwise by date_collected (the page labels it).
create or replace view public.salary_benchmarks_entry
with (security_invoker = true) as
select
  benchmark_key, role, track_key, city, level,
  monthly_low_pkr, monthly_median_pkr, monthly_high_pkr,
  source_name, source_url, date_collected, data_as_of,
  sample_size, single_listing, exact_quote, notes,
  (coalesce(data_as_of, date_collected) < (current_date - interval '24 months')::date) as is_old
from public.salary_benchmarks
where status = 'live'
  and level in ('entry', 'junior');

grant select on public.salary_benchmarks_entry to authenticated;
