-- =====================================================================
-- 19_salary_entry_floor.sql
-- Nothing below PKR 40,000 a month is shown as the main figure for entry
-- and junior roles. A lower figure is not a realistic full-time benchmark
-- (usually a part-time or unpaid-intern advert, or an old figure).
--
-- Rule: the main figure must be at least 40,000. The main figure is the
-- median/average if the row has one, otherwise the top of the range, otherwise
-- the only figure given. A range may START below 40,000 (e.g. 35,000 to
-- 60,000 is fine); a row whose main figure is below 40,000 is hidden.
-- The rows stay in salary_benchmarks (admins still see them); only the
-- student view hides them.
--
-- To change the floor later, change the number 40000 below (and in
-- src/components/SalaryBenchmarks.tsx) and re-run.
-- Run once after 17 and 18. Safe to re-run.
-- =====================================================================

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
  and level in ('entry', 'junior')
  and coalesce(monthly_median_pkr, monthly_high_pkr, monthly_low_pkr) >= 40000;  -- main figure; a range's low end may be lower

grant select on public.salary_benchmarks_entry to authenticated;
