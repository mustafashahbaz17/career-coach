-- =====================================================================
-- Career Coach: department-aware interview questions
-- Run AFTER 18. Safe to re-run. Nothing is deleted or overwritten.
-- Where: Supabase dashboard -> SQL Editor -> New query -> paste all -> Run
--
-- Why: a company's recruiters ask a Marketing applicant different things
-- from a Finance applicant: why this department, what the department
-- does, how the student's degree helps there. The student now picks a
-- department on the Interview page, and the questions follow.
--
-- What it adds:
--   1. interview_functions: the departments students can pick
--      (key, label for the dropdown, name used inside questions).
--   2. interview_function_questions: team-written questions per
--      department. Placeholders: {company}, {function}, {major}.
--      {major} is the student's major from their profile; a question
--      that uses it is skipped if the student has none.
--   3. interview_sessions.function_key: which department the session used.
--   4. 7 departments and 42 starter questions. ALL ARE DRAFTS: students
--      see no department until an admin sets it live (see the end).
--
-- How it works (for Mustafa and Muntaha):
--   interview-questions (start) receives function_key, reads the department
--   and its questions, fills the placeholders, and puts 1 to 3 of them after
--   the preset's fixed questions. "this function" in a preset's own question
--   becomes the department's name. Case (consulting) presets ignore it.
--   No AI model is used: every question is one the team wrote.
--
-- Written by Claude for the team to review. The questions make no claims
-- about any company; they ask the student what they know.
-- Checks run at the end. If one fails, NOTHING is saved.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. DEPARTMENTS
-- ---------------------------------------------------------------------
create table if not exists public.interview_functions (
  key        text primary key check (key ~ '^[a-z_]{2,30}$'),
  label      text not null check (length(label) between 2 and 60),   -- dropdown: 'Marketing / Brand'
  name       text not null check (length(name) between 2 and 40),    -- inside questions: 'Marketing'
  sort_order int  not null default 100,
  status     text not null default 'draft' check (status in ('draft','live')),
  created_at timestamptz not null default now()
);

alter table public.interview_functions enable row level security;
drop policy if exists "interview_functions: read live" on public.interview_functions;
create policy "interview_functions: read live" on public.interview_functions
  for select to authenticated using (status = 'live' or public.is_admin());
drop policy if exists "interview_functions: admin all" on public.interview_functions;
create policy "interview_functions: admin all" on public.interview_functions
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- 2. QUESTIONS PER DEPARTMENT (students cannot read these; n8n and admins can)
-- ---------------------------------------------------------------------
create table if not exists public.interview_function_questions (
  id           uuid primary key default gen_random_uuid(),
  function_key text not null references public.interview_functions(key) on delete cascade,
  type         text not null check (type in ('motivation','knowledge','course','situational','competency')),
  text         text not null check (length(text) between 10 and 400),
  source       text not null,
  created_at   timestamptz not null default now(),
  unique (function_key, text)
);
create index if not exists interview_function_questions_fn
  on public.interview_function_questions (function_key);

alter table public.interview_function_questions enable row level security;
drop policy if exists "interview_function_questions: admin all" on public.interview_function_questions;
create policy "interview_function_questions: admin all" on public.interview_function_questions
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- 3. SESSIONS: which department was practised
-- ---------------------------------------------------------------------
alter table public.interview_sessions
  add column if not exists function_key text references public.interview_functions(key) on delete set null;

-- ---------------------------------------------------------------------
-- 4. STARTER CONTENT (drafts)
-- ---------------------------------------------------------------------
insert into public.interview_functions (key, label, name, sort_order) values
  ('marketing',    'Marketing / Brand',            'Marketing',    10),
  ('sales',        'Sales / Customer Development', 'Sales',        20),
  ('finance',      'Finance',                      'Finance',      30),
  ('supply_chain', 'Supply chain',                 'Supply Chain', 40),
  ('hr',           'HR',                           'HR',           50),
  ('tech',         'Technology / Digital',         'Technology',   60),
  ('rnd',          'R&D / Technical',              'R&D',          70)
on conflict (key) do nothing;

with q (function_key, type, text) as (values
  -- Marketing
  ('marketing','motivation','Why {function} and not another department at {company}? What draws you to it?'),
  ('marketing','knowledge','In your own words, what does the {function} team at {company} do, and how does its work reach the consumer?'),
  ('marketing','knowledge','Pick one {company} brand you know. Who buys it, and how would you tell whether its marketing is working?'),
  ('marketing','course','Your degree is in {major}. Which parts of it would help you most in {function}, and where would you need to learn the most?'),
  ('marketing','situational','A competitor launches a cheaper product in your brand''s category. What numbers would you look at first, and what would you recommend?'),
  ('marketing','competency','Tell me about a time you persuaded a group to back your idea. What did you do, and what happened?'),
  -- Sales
  ('sales','motivation','Why {function} and not another department at {company}? What draws you to it?'),
  ('sales','knowledge','How do you think {company}''s products get from the factory to the shelf, and where does {function} fit in?'),
  ('sales','knowledge','What makes a good relationship with a distributor or retailer, and what could go wrong with one?'),
  ('sales','course','Your degree is in {major}. Which parts of it would help you most in {function}, and where would you need to learn the most?'),
  ('sales','situational','A key retailer asks for a bigger discount and says it will drop the product otherwise. How would you respond?'),
  ('sales','competency','Tell me about a time you had to meet a target that felt out of reach. What did you do?'),
  -- Finance
  ('finance','motivation','Why {function} and not another department at {company}? What draws you to it?'),
  ('finance','knowledge','What do you think the {function} team at {company} does beyond reporting numbers, and how does it help the business decide things?'),
  ('finance','knowledge','If a product''s sales grow but its profit falls, what could explain it? Where would you look first?'),
  ('finance','course','Your degree is in {major}. Which parts of it would help you most in {function}, and where would you need to learn the most?'),
  ('finance','situational','A manager asks you to explain a 15% overspend against budget in a meeting tomorrow. How would you prepare?'),
  ('finance','competency','Tell me about a time you found a mistake in your own work or someone else''s. What did you do?'),
  -- Supply chain
  ('supply_chain','motivation','Why {function} and not another department at {company}? What draws you to it?'),
  ('supply_chain','knowledge','What do you understand by supply chain at a company like {company}, from raw material to the customer?'),
  ('supply_chain','knowledge','What are the trade-offs between holding more stock and holding less?'),
  ('supply_chain','course','Your degree is in {major}. Which parts of it would help you most in {function}, and where would you need to learn the most?'),
  ('supply_chain','situational','A key supplier tells you a delivery will be a week late. What do you do first, and who do you tell?'),
  ('supply_chain','competency','Tell me about a time you improved how something was done and measured the result.'),
  -- HR
  ('hr','motivation','Why {function} and not another department at {company}? What draws you to it?'),
  ('hr','knowledge','What do you think the {function} team at {company} is responsible for, beyond hiring?'),
  ('hr','knowledge','Why might new employees leave within their first year, and what could a company do about it?'),
  ('hr','course','Your degree is in {major}. Which parts of it would help you most in {function}, and where would you need to learn the most?'),
  ('hr','situational','Two people in a team are in open conflict and it is affecting the team. How would you handle it?'),
  ('hr','competency','Tell me about a time you handled sensitive or confidential information. What did you do?'),
  -- Technology
  ('tech','motivation','Why {function} and not another department at {company}? What draws you to it?'),
  ('tech','knowledge','What do you think the {function} team at {company} works on, and how can technology help a company like {company} run better?'),
  ('tech','knowledge','Explain a technical idea you know well to someone who is not technical.'),
  ('tech','course','Your degree is in {major}. Which parts of it would help you most in {function}, and where would you need to learn the most?'),
  ('tech','situational','A system the sales team relies on stops working during their busiest hour. What do you do in the first 30 minutes?'),
  ('tech','competency','Tell me about something you built or fixed that other people used. How did you know it worked?'),
  -- R&D
  ('rnd','motivation','Why {function} and not another department at {company}? What draws you to it?'),
  ('rnd','knowledge','What do you understand about the work of {function} at {company}, from an idea to a product on the shelf?'),
  ('rnd','knowledge','How would you test that a new product is safe and that consumers actually prefer it?'),
  ('rnd','course','Your degree is in {major}. Which parts of it would help you most in {function}, and where would you need to learn the most?'),
  ('rnd','situational','A new formula passes every lab test but consumers say it feels different. What do you do next?'),
  ('rnd','competency','Tell me about a time an experiment or project did not work as expected. What did you learn?')
)
insert into public.interview_function_questions (function_key, type, text, source)
select function_key, type, text, 'Draft written by Claude for the team to review (asks what the student knows; makes no company claims)'
from q
on conflict (function_key, text) do nothing;

-- ---------------------------------------------------------------------
-- 5. CHECKS (if one fails, nothing above is saved)
-- ---------------------------------------------------------------------
do $$
declare bad int;
begin
  if (select count(*) from public.interview_functions) < 7 then
    raise exception 'check failed: expected at least 7 departments';
  end if;
  if (select count(*) from public.interview_function_questions) < 42 then
    raise exception 'check failed: expected at least 42 department questions';
  end if;
  -- only {company}, {function} and {major} are allowed as placeholders
  select count(*) into bad from public.interview_function_questions q
   where regexp_replace(q.text, '\{(company|function|major)\}', '', 'g') ~ '[{}]';
  if bad > 0 then raise exception 'check failed: % questions have an unknown placeholder', bad; end if;
  -- every department needs a question that does not need the student''s major
  select count(*) into bad from public.interview_functions f
   where not exists (select 1 from public.interview_function_questions q
                     where q.function_key = f.key and q.text not like '%{major}%');
  if bad > 0 then raise exception 'check failed: % departments only have major-based questions', bad; end if;
  -- the table must not be readable by students
  if exists (select 1 from pg_policies where tablename = 'interview_function_questions'
             and 'authenticated' = any(roles) and policyname not like '%admin%') then
    raise exception 'check failed: students can read department questions';
  end if;
end $$;

commit;

-- ---------------------------------------------------------------------
-- TO PUT A DEPARTMENT LIVE (after the team has read its questions):
--   update public.interview_functions set status = 'live' where key = 'marketing';
-- To put all seven live:
--   update public.interview_functions set status = 'live';
-- Admins see drafts on the Interview page, so test before this.
-- ---------------------------------------------------------------------
