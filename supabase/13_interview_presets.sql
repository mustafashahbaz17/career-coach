-- =====================================================================
-- Career Coach: interview presets (company-style practice) + voice report
-- Run AFTER 12. Safe to re-run (nothing dropped, no data deleted).
-- Where: Supabase dashboard -> SQL Editor -> New query -> paste all -> Run
--
-- Spec: "Interview practice: company presets and voice agent (spec)".
--   - interview_presets: one row per company + round + function. Holds the
--     round's fixed format (question count, time per answer, follow-ups),
--     the company's published framework, the voice agent's brief, sources.
--   - interview_preset_questions: the question bank for each preset.
--   - Students read only LIVE presets checked in the last 12 months.
--     Only the admin writes presets. n8n reads them with the service key.
--   - interview_sessions / interview_answers get the columns the voice
--     sessions and the feedback report need. The spoken answer's
--     transcript goes in the existing interview_answers.answer_text.
--   - New plan limit: interview-voice (Premium 5 a month, agreed 8 Dec).
--
-- The five presets below are DRAFTS: nobody sees them until the admin
-- sets status = 'live' after checking the sources (see notes column).
-- Numbers marked "our default" are ours, not the company's.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. PRESETS
-- ---------------------------------------------------------------------
create table if not exists public.interview_presets (
  id                 uuid primary key default gen_random_uuid(),
  company            text not null,                    -- 'Reckitt'
  programme          text not null,                    -- 'Management Trainee (RMT)'
  round              text not null check (round in
                       ('video_interview','first_interview','ac_interview','case_discussion','final_panel')),
  round_label        text not null,                    -- what the student sees: 'Video interview'
  function_key       text not null default 'all',      -- 'marketing', 'finance'... or 'all'
  question_count     int  not null check (question_count between 1 and 15),
  seconds_per_answer int  not null check (seconds_per_answer between 30 and 600),
  follow_ups         int  not null default 0 check (follow_ups between 0 and 2),
  framework          jsonb not null default '[]'::jsonb
                       check (jsonb_typeof(framework) = 'array'),
                       -- [{"key":"own","name":"Own","meaning":"Know our business cold. Make decisions."}, ...]
  interviewer_brief  text not null,                    -- tone and setting for the voice agent
  sources            text[] not null check (cardinality(sources) >= 1),
  notes              text,                             -- what still needs checking before going live
  checked_on         date not null,                    -- last time someone checked the sources
  status             text not null default 'draft' check (status in ('draft','live')),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (company, round, function_key)
);

drop trigger if exists interview_presets_touch on public.interview_presets;
create trigger interview_presets_touch before update on public.interview_presets
  for each row execute function public.touch_updated_at();

alter table public.interview_presets enable row level security;
drop policy if exists "interview_presets: read live" on public.interview_presets;
create policy "interview_presets: read live" on public.interview_presets
  for select to authenticated
  using (status = 'live' and checked_on >= (current_date - interval '12 months'));
drop policy if exists "interview_presets: admin all" on public.interview_presets;
create policy "interview_presets: admin all" on public.interview_presets
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- 2. QUESTION BANK
-- ---------------------------------------------------------------------
create table if not exists public.interview_preset_questions (
  id             uuid primary key default gen_random_uuid(),
  preset_id      uuid not null references public.interview_presets(id) on delete cascade,
  position       int  not null default 100,           -- fixed questions are asked in this order
  text           text not null check (length(text) between 10 and 400),
  type           text not null check (type in
                   ('motivation','competency','strengths','company','situational','case')),
  framework_key  text,                                -- which behaviour it probes (null = none)
  fixed          boolean not null default false,      -- true = always asked, in position order
  source         text not null,                       -- URL, or 'written by the team from the framework'
  created_at     timestamptz not null default now(),
  unique (preset_id, text)
);
create index if not exists interview_preset_questions_preset
  on public.interview_preset_questions (preset_id, fixed desc, position);

alter table public.interview_preset_questions enable row level security;
drop policy if exists "interview_preset_questions: read live" on public.interview_preset_questions;
create policy "interview_preset_questions: read live" on public.interview_preset_questions
  for select to authenticated
  using (exists (select 1 from public.interview_presets p
                 where p.id = preset_id
                   and p.status = 'live'
                   and p.checked_on >= (current_date - interval '12 months')));
drop policy if exists "interview_preset_questions: admin all" on public.interview_preset_questions;
create policy "interview_preset_questions: admin all" on public.interview_preset_questions
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- 3. SESSIONS AND ANSWERS: columns for voice sessions and the report
--    (no new student write policies: n8n still writes both tables)
-- ---------------------------------------------------------------------
alter table public.interview_sessions
  add column if not exists preset_id        uuid references public.interview_presets(id) on delete set null,
  add column if not exists fluency_feedback boolean not null default true,   -- "Skip fluency feedback" switch
  add column if not exists report           jsonb;   -- headline, behaviours, next steps; written once at the end

alter table public.interview_answers
  add column if not exists framework_scores jsonb,   -- {"own":"strong","care":"not_shown",...} (2 of 3 raters agree)
  add column if not exists rater_scores     jsonb,   -- each AI rater's own scores, for the panel and calibration
  add column if not exists delivery         jsonb;   -- {"wpm":142,"seconds_used":96,"longest_pause_s":4,...}

comment on column public.interview_answers.answer_text is
  'Typed answer (old sessions) or the transcript of the spoken answer (voice sessions).';

create index if not exists interview_sessions_preset on public.interview_sessions (preset_id);

-- ---------------------------------------------------------------------
-- 4. PLAN LIMIT: voice interviews (Premium only, 5 a month)
-- ---------------------------------------------------------------------
insert into public.plan_limits (plan, feature, monthly_limit) values
  ('free','interview-voice',0), ('pro','interview-voice',0), ('premium','interview-voice',5)
on conflict (plan, feature) do update set monthly_limit = excluded.monthly_limit;

-- ---------------------------------------------------------------------
-- 5. THE FIRST FIVE PRESETS (drafts)
--    Re-running updates the format, framework and sources but never
--    changes status, so a preset the admin set live stays live.
-- ---------------------------------------------------------------------
insert into public.interview_presets
  (company, programme, round, round_label, question_count, seconds_per_answer, follow_ups,
   framework, interviewer_brief, sources, notes, checked_on)
values
-- Unilever ------------------------------------------------------------
('Unilever', 'Future Leaders Programme (UFLP)', 'video_interview', 'Digital interview',
 4, 120, 0,
 '[]'::jsonb,
 'One-way recorded interview: read each question once, no follow-ups, no hints, no small talk. Three short questions, then one business case set in a consumer goods scenario.',
 array['https://careers.unilever.com/en/uk-and-ireland-unilever-future-leaders-programme-2026',
       'https://careers.unilever.com/job/pakistan/unilever-future-leaders-programme-2025-mt-finance/34155/78189848768',
       'https://www.glassdoor.com.hk/Interview/Unilever-Interview-E3513-RVW94332784.htm'],
 'Format (3 questions + 1 business case) is from the official UK page. 120 seconds per answer is our default. Framework left empty: find the official wording of the Unilever Standards of Leadership before going live.',
 '2026-12-08'),
('Unilever', 'Future Leaders Programme (UFLP)', 'ac_interview', 'Discovery Centre interview',
 5, 180, 1,
 '[]'::jsonb,
 'Friendly but probing one-to-one assessor at an assessment day. Motivation, strengths and what the candidate learned. Up to one follow-up per question.',
 array['https://careers.unilever.com/en/uk-and-ireland-unilever-future-leaders-programme-2026',
       'https://www.glassdoor.com.hk/Interview/Unilever-Interview-E3513-RVW94332784.htm'],
 'Question count and timing are our defaults. Framework left empty until the official Standards of Leadership wording is found.',
 '2026-12-08'),
-- Reckitt -------------------------------------------------------------
('Reckitt', 'Management Trainee (RMT)', 'video_interview', 'Video interview',
 4, 120, 0,
 '[{"key":"own","name":"Own","meaning":"Live our purpose, fight and compass. Know our business cold. Make decisions."},
   {"key":"create","name":"Create","meaning":"Spot opportunities. Innovate, iterate and scale. Relentlessly build better."},
   {"key":"care","name":"Care","meaning":"Actively listen, learn and include. Speak direct with respect. Act to unleash potential."},
   {"key":"deliver","name":"Deliver","meaning":"Focus on what matters. Move boldly and at pace. Join forces to win bigger."}]'::jsonb,
 'One-way video interview: read each question once, no follow-ups, no hints. Brisk and neutral.',
 array['https://reckitt.com/us/about-us/our-leadership',
       'https://www.glassdoor.com/Interview/Reckitt-Interview-E3600-RVW88108956.htm',
       'https://www.glassdoor.co.uk/Interview/Reckitt-Interview-E3600-RVW5012277.htm'],
 'Framework is official (leadership behaviours page). Question count and timing are our defaults: confirm with this season''s invites.',
 '2026-12-08'),
('Reckitt', 'Management Trainee (RMT)', 'final_panel', 'Final interview',
 5, 180, 1,
 '[{"key":"own","name":"Own","meaning":"Live our purpose, fight and compass. Know our business cold. Make decisions."},
   {"key":"create","name":"Create","meaning":"Spot opportunities. Innovate, iterate and scale. Relentlessly build better."},
   {"key":"care","name":"Care","meaning":"Actively listen, learn and include. Speak direct with respect. Act to unleash potential."},
   {"key":"deliver","name":"Deliver","meaning":"Focus on what matters. Move boldly and at pace. Join forces to win bigger."}]'::jsonb,
 'Panel of HR and a senior function head. Polite, direct, asks why and what the result was. Up to one follow-up per question.',
 array['https://reckitt.com/us/about-us/our-leadership',
       'https://www.glassdoor.com/Interview/Reckitt-Interview-E3600-RVW88108956.htm'],
 'Framework is official. Question count and timing are our defaults.',
 '2026-12-08'),
-- P&G -----------------------------------------------------------------
('P&G', 'Entry-level roles (e.g. Assistant Brand Manager)', 'first_interview', 'First interview',
 5, 180, 1,
 '[{"key":"courage","name":"Lead with Courage","meaning":""},
   {"key":"growth","name":"Innovate for Growth","meaning":""},
   {"key":"productivity","name":"Champion Productivity","meaning":""},
   {"key":"excellence","name":"Execute with Excellence","meaning":""}]'::jsonb,
 'Structured behavioural interview: every question asks for one real example; follow up on what the candidate personally did and the result.',
 array['https://pgcareers.com/hiring-process',
       'https://us.pg.com/ethics-and-corporate-responsibility/employees/',
       'https://clear.glassdoor.nl/Interview/Procter-and-Gamble-Interview-Questions-E544_P123.htm'],
 'PEAK factor names are from pg.com; the list on that page may continue past these four, and it gives no one-line meanings. Check the full list and wording before going live.',
 '2026-12-08'),
('P&G', 'Entry-level roles (e.g. Assistant Brand Manager)', 'final_panel', 'Final interview',
 5, 180, 1,
 '[{"key":"courage","name":"Lead with Courage","meaning":""},
   {"key":"growth","name":"Innovate for Growth","meaning":""},
   {"key":"productivity","name":"Champion Productivity","meaning":""},
   {"key":"excellence","name":"Execute with Excellence","meaning":""}]'::jsonb,
 'Hiring manager or panel. Behavioural, probing for depth on one or two examples. Up to one follow-up per question.',
 array['https://pgcareers.com/hiring-process',
       'https://us.pg.com/ethics-and-corporate-responsibility/employees/'],
 'Same framework check as the first interview.',
 '2026-12-08'),
-- Nestlé --------------------------------------------------------------
('Nestlé', 'Nestlé LEAD Management Trainee', 'first_interview', 'Behavioural interview',
 5, 180, 1,
 '[]'::jsonb,
 'Short behavioural interview (about 20 minutes in the real round): motivation and examples. Up to one follow-up per question.',
 array['https://www.nestle.pk/jobs/nestle-lead-program',
       'https://www.glassdoor.com.br/Entrevista/Nestl%C3%A9-Entrevista-E3492-RVW77986697.htm'],
 'Stages and the ~20 minute length are from one Lahore candidate report (2022). Framework left empty: find Nestlé''s official leadership competency wording before going live.',
 '2026-12-08'),
('Nestlé', 'Nestlé LEAD Management Trainee', 'final_panel', 'Final interview',
 6, 180, 1,
 '[]'::jsonb,
 'Final interview (about 30 minutes in the real round): motivation, a business question about Nestlé, and examples. Up to one follow-up per question.',
 array['https://www.nestle.pk/jobs/nestle-lead-program',
       'https://www.glassdoor.com.br/Entrevista/Nestl%C3%A9-Entrevista-E3492-RVW77986697.htm'],
 'Same as the behavioural interview.',
 '2026-12-08'),
-- BAT / Pakistan Tobacco Company --------------------------------------
('BAT', 'Global Graduate Programme (Pakistan Tobacco Company)', 'first_interview', 'First interview',
 5, 120, 1,
 '[{"key":"right_thing","name":"Do the right thing","meaning":""},
   {"key":"consumer","name":"Love our consumer","meaning":"We understand the consumer better than anyone."},
   {"key":"win","name":"Passion to win","meaning":""},
   {"key":"trust","name":"Empowered through trust","meaning":""},
   {"key":"together","name":"Stronger together","meaning":""},
   {"key":"inclusive","name":"Truly inclusive","meaning":"We embrace diversity and celebrate our differences."}]'::jsonb,
 'Phone or video first interview: motivation, why BAT, and competency examples. Up to one follow-up per question.',
 array['https://careers.bat.com/job/islamabad/global-graduate-finance/27325/18925594368',
       'https://www.bat.com/aboutus',
       'https://www.bat.com/guidingprinciples',
       'https://www.glassdoor.com/Interview/BAT-Interview-E8378-RVW69373323.htm'],
 'Value names are official (bat.com). Fill in the one-line meanings from bat.com/guidingprinciples. Timing is our default.',
 '2026-12-08'),
('BAT', 'Global Graduate Programme (Pakistan Tobacco Company)', 'final_panel', 'Panel interview',
 5, 180, 1,
 '[{"key":"right_thing","name":"Do the right thing","meaning":""},
   {"key":"consumer","name":"Love our consumer","meaning":"We understand the consumer better than anyone."},
   {"key":"win","name":"Passion to win","meaning":""},
   {"key":"trust","name":"Empowered through trust","meaning":""},
   {"key":"together","name":"Stronger together","meaning":""},
   {"key":"inclusive","name":"Truly inclusive","meaning":"We embrace diversity and celebrate our differences."}]'::jsonb,
 'Group panel after an assessment day: questions on the candidate''s presentation and examples. Up to one follow-up per question.',
 array['https://careers.bat.com/ggpstoriespecs',
       'https://www.bat.com/aboutus',
       'https://www.glassdoor.com/Interview/BAT-Interview-E8378-RVW69373323.htm'],
 'Same as the first interview.',
 '2026-12-08')
on conflict (company, round, function_key) do update set
  programme          = excluded.programme,
  round_label        = excluded.round_label,
  question_count     = excluded.question_count,
  seconds_per_answer = excluded.seconds_per_answer,
  follow_ups         = excluded.follow_ups,
  framework          = excluded.framework,
  interviewer_brief  = excluded.interviewer_brief,
  sources            = excluded.sources,
  notes              = excluded.notes,
  checked_on         = excluded.checked_on;

-- ---------------------------------------------------------------------
-- 6. STARTER QUESTIONS (Wasit expands these into the full banks)
--    Written by the team from each company's public framework and
--    reported question types. Nothing copied from prep sites.
-- ---------------------------------------------------------------------
with q (company, round, position, fixed, type, framework_key, text) as (values
  -- Unilever digital interview: 3 questions + 1 case
  ('Unilever','video_interview', 1, true,  'motivation', null, 'Why do you want to join the Unilever Future Leaders Programme, and why this function?'),
  ('Unilever','video_interview', 2, true,  'competency', null, 'Tell me about a time you led a group through a setback. What did you do, and what was the result?'),
  ('Unilever','video_interview', 3, true,  'company',    null, 'Pick one Unilever brand you use. What is it doing well, and what would you change?'),
  ('Unilever','video_interview', 4, true,  'case',       null, 'A Unilever shampoo is losing share to a cheaper local brand in smaller cities. What would you look at first, and what would you recommend?'),
  -- Unilever Discovery Centre interview
  ('Unilever','ac_interview',    1, true,  'motivation', null, 'What made you apply to Unilever, and what do you hope to learn in your first year?'),
  ('Unilever','ac_interview',  100, false, 'strengths',  null, 'What kind of work gives you energy, even when it is hard?'),
  ('Unilever','ac_interview',  100, false, 'strengths',  null, 'What do you do better than most people you work with? Give an example.'),
  ('Unilever','ac_interview',  100, false, 'competency', null, 'Tell me about a time you had to win over someone who disagreed with you.'),
  ('Unilever','ac_interview',  100, false, 'company',    null, 'Which Unilever sustainability commitment matters most to you, and why?'),
  -- Reckitt video interview
  ('Reckitt','video_interview',  1, true,  'motivation', null,      'Why Reckitt, and why this function?'),
  ('Reckitt','video_interview',100, false, 'competency', 'own',     'Tell me about a time you made a decision without all the information you wanted. What did you decide, and what happened?'),
  ('Reckitt','video_interview',100, false, 'competency', 'create',  'Tell me about a time you spotted an opportunity that others had missed and acted on it.'),
  ('Reckitt','video_interview',100, false, 'competency', 'care',    'Tell me about a time you gave someone direct feedback they did not want to hear. How did you handle it?'),
  ('Reckitt','video_interview',100, false, 'competency', 'deliver', 'Tell me about a time you had to deliver something important under a tight deadline. What did you focus on, and what did you drop?'),
  -- Reckitt final interview
  ('Reckitt','final_panel',      1, true,  'motivation', null,      'Walk us through why you applied to Reckitt and what you would bring in your first six months.'),
  ('Reckitt','final_panel',    100, false, 'company',    'own',     'Which Reckitt brand would you most like to work on, and what is one thing you would change about it?'),
  ('Reckitt','final_panel',    100, false, 'competency', 'create',  'Tell me about something you built or improved that is still being used after you left.'),
  ('Reckitt','final_panel',    100, false, 'competency', 'care',    'Tell me about a time you made sure a quieter team member was heard.'),
  ('Reckitt','final_panel',    100, false, 'situational','deliver', 'A key distributor misses a delivery the week before a big promotion. What do you do in the first 24 hours?'),
  -- P&G first interview
  ('P&G','first_interview',      1, true,  'motivation', null,           'Why P&G, and why this role?'),
  ('P&G','first_interview',    100, false, 'competency', 'courage',      'Tell me about a time you stood up for an idea when most people disagreed.'),
  ('P&G','first_interview',    100, false, 'competency', 'growth',       'Tell me about a time you found a new way to do something that made a real difference.'),
  ('P&G','first_interview',    100, false, 'competency', 'productivity', 'Tell me about a time you got a better result with less time, money or people than expected.'),
  ('P&G','first_interview',    100, false, 'competency', 'excellence',   'Tell me about a project where the details mattered. How did you make sure nothing was missed?'),
  -- P&G final interview
  ('P&G','final_panel',          1, true,  'motivation', null,           'What would success look like for you after one year at P&G?'),
  ('P&G','final_panel',        100, false, 'competency', 'courage',      'Tell me about the hardest decision you have made in a team. What did it cost you?'),
  ('P&G','final_panel',        100, false, 'competency', 'excellence',   'Tell me about a time you set a goal higher than anyone asked and met it.'),
  -- Nestlé behavioural interview
  ('Nestlé','first_interview',   1, true,  'motivation', null, 'Why do you want to join the Nestlé LEAD programme?'),
  ('Nestlé','first_interview', 100, false, 'competency', null, 'What is your biggest achievement so far, and what did you personally do to make it happen?'),
  ('Nestlé','first_interview', 100, false, 'competency', null, 'Tell me about a difficulty you faced in a project and how you dealt with it.'),
  ('Nestlé','first_interview', 100, false, 'strengths',  null, 'What are your main strengths, and what is one thing you are working to improve?'),
  -- Nestlé final interview
  ('Nestlé','final_panel',       1, true,  'motivation', null, 'Why Nestlé, and why this business stream?'),
  ('Nestlé','final_panel',     100, false, 'company',    null, 'With prices rising in Pakistan, how should a food company like Nestlé keep its customers? Give one recommendation.'),
  ('Nestlé','final_panel',     100, false, 'competency', null, 'Tell me about a time you had to work with someone very different from you to get something done.'),
  -- BAT first interview
  ('BAT','first_interview',      1, true,  'motivation', null,         'Why the BAT Global Graduate Programme, and why this function?'),
  ('BAT','first_interview',    100, false, 'competency', 'win',        'Tell me about a time you set yourself a stretching target. Did you meet it?'),
  ('BAT','first_interview',    100, false, 'competency', 'right_thing','Tell me about a time you did the right thing even though it was the harder option.'),
  ('BAT','first_interview',    100, false, 'competency', 'together',   'Tell me about a team you were part of that achieved more together than any one person could.'),
  ('BAT','first_interview',    100, false, 'competency', 'trust',      'Tell me about a time someone trusted you with a decision. What did you do with it?'),
  -- BAT panel interview
  ('BAT','final_panel',          1, true,  'motivation', null,         'What would you like to have achieved by the end of the 18-month programme?'),
  ('BAT','final_panel',        100, false, 'competency', 'inclusive',  'Tell me about a time you made a group more welcoming for someone who felt left out.'),
  ('BAT','final_panel',        100, false, 'competency', 'consumer',   'Tell me about a time you changed your plan after finding out what the people you were serving actually wanted.')
)
insert into public.interview_preset_questions (preset_id, position, fixed, type, framework_key, text, source)
select p.id, q.position, q.fixed, q.type, q.framework_key, q.text, 'written by the team from the framework'
from q
join public.interview_presets p on p.company = q.company and p.round = q.round and p.function_key = 'all'
on conflict (preset_id, text) do nothing;

-- ---------------------------------------------------------------------
-- 7. CHECKS (run these after: each should return 0 rows)
-- ---------------------------------------------------------------------
-- A question that names a behaviour its preset's framework doesn't have:
--   select p.company, p.round, q.framework_key, q.text
--   from public.interview_preset_questions q join public.interview_presets p on p.id = q.preset_id
--   where q.framework_key is not null
--     and not exists (select 1 from jsonb_array_elements(p.framework) f where f->>'key' = q.framework_key);
-- A preset with fewer questions in its bank than it asks:
--   select p.company, p.round, p.question_count, count(q.id)
--   from public.interview_presets p left join public.interview_preset_questions q on q.preset_id = p.id
--   group by p.id having count(q.id) < p.question_count;
--   (Expected for now: several, until Wasit fills the banks. Don't set those live.)
