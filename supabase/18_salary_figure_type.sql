-- =====================================================================
-- 18_salary_figure_type.sql
-- Marks each salary figure as an average, a median, or unknown, so the
-- negotiation page can label it correctly. (Many sources, e.g. Indeed
-- salary pages, publish averages; the column monthly_median_pkr holds
-- whatever single central figure the source gave.)
--
-- Run once after 17_salary_benchmarks.sql. Safe to re-run.
-- The backfill reads the row's notes; rows whose notes say nothing stay
-- 'unknown' and can be set by hand later.
-- =====================================================================

alter table public.salary_benchmarks
  add column if not exists figure_type text not null default 'unknown';

alter table public.salary_benchmarks
  drop constraint if exists sb_figure_type_values;
alter table public.salary_benchmarks
  add constraint sb_figure_type_values check (figure_type in ('average', 'median', 'unknown'));

update public.salary_benchmarks
set figure_type = case
      when notes ~* 'not a median|average' then 'average'
      when notes ~* 'median'               then 'median'
      else 'unknown'
    end
where figure_type = 'unknown';

-- Same view as file 17, with figure_type added at the end.
create or replace view public.salary_benchmarks_entry
with (security_invoker = true) as
select
  benchmark_key, role, track_key, city, level,
  monthly_low_pkr, monthly_median_pkr, monthly_high_pkr,
  source_name, source_url, date_collected, data_as_of,
  sample_size, single_listing, exact_quote, notes,
  (coalesce(data_as_of, date_collected) < (current_date - interval '24 months')::date) as is_old,
  figure_type
from public.salary_benchmarks
where status = 'live'
  and level in ('entry', 'junior');

grant select on public.salary_benchmarks_entry to authenticated;
