-- =====================================================================
-- 20_outfit_check.sql
-- Outfit & Photo Check (n8n workflow `outfit-check`).
--   1. Plan limits: Pro and Premium only (Free = 0, so Free gets limit_reached).
--   2. outfit_checks: one row per finished check, so students can see past scores.
--
-- PRIVACY: photos are NEVER stored. This table holds only the score, the band
-- and one status word per criterion (for example "fit=partly"). No photo, no
-- AI comments about the person, nothing from the image itself.
--
-- Run once in the Supabase SQL editor. Safe to re-run.
-- To change the limits later, change the numbers below and re-run.
-- =====================================================================

insert into public.plan_limits (plan, feature, monthly_limit) values
  ('free',    'outfit-check', 0),
  ('pro',     'outfit-check', 10),
  ('premium', 'outfit-check', 30)
on conflict (plan, feature) do update set monthly_limit = excluded.monthly_limit;

create table if not exists public.outfit_checks (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  ai_run_id       uuid references public.ai_runs(id) on delete set null,
  mode            text not null check (mode in ('outfit','linkedin_photo')),
  source          text check (source in ('upload','camera')),
  role_title      text,               -- what the student typed as the target, not from the photo
  organisation    text,
  overall_score   int check (overall_score between 0 and 100),   -- null = not enough visible to score
  band            text,               -- strong | almost_there | needs_work | not_enough_visible
  criteria        text not null,      -- e.g. 'fit=partly;footwear=cannot_see'
  rubric_version  text not null,
  created_at      timestamptz not null default now()
);

create index if not exists outfit_checks_user_created on public.outfit_checks (user_id, created_at desc);

alter table public.outfit_checks enable row level security;
drop policy if exists "outfit_checks: read own or admin" on public.outfit_checks;
create policy "outfit_checks: read own or admin" on public.outfit_checks
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists "outfit_checks: delete own" on public.outfit_checks;
create policy "outfit_checks: delete own" on public.outfit_checks
  for delete to authenticated using (user_id = auth.uid());
-- No insert or update policy for students: only n8n (service key) writes here.
