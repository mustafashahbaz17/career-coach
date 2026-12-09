-- =====================================================================
-- Career Coach: interview presets, go-live content
-- Run AFTER 13. Safe to re-run. Nothing is deleted.
-- Do not re-run 13 after this: 13 would put its old (empty) frameworks back.
-- Where: Supabase dashboard -> SQL Editor -> New query -> paste all -> Run
--
-- What it does:
--   1. Fills the framework (key, name, meaning) for all 10 presets.
--      Each preset's notes say where its wording comes from.
--   2. Adds the 8 missing questions (P&G final 2, Nestlé first 1,
--      Nestlé final 3, BAT panel 2).
--   3. Checks the result. If a check fails, NOTHING is saved.
--
-- It does NOT set any preset live. Do that separately, after review:
--   update public.interview_presets set status = 'live' where function_key = 'all';
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. FRAMEWORKS
-- ---------------------------------------------------------------------

-- Unilever: the UFLP "What do we look for?" traits (official careers page).
-- No public Standards of Leadership list was found.
update public.interview_presets set
  framework = '[{"key":"analytical","name":"Analytical thinking","meaning":"Comfortable with data and uses it to solve problems."},
                {"key":"commercial","name":"Commercial curiosity","meaning":"Wants to understand what drives consumers, customers and growth."},
                {"key":"influence","name":"Influence and communication","meaning":"Turns analysis into clear recommendations that others act on."},
                {"key":"agility","name":"Learning agility","meaning":"Learns fast, asks good questions and improves how things work."},
                {"key":"integrity","name":"Integrity and ownership","meaning":"Takes accountability and does the right thing."},
                {"key":"digital","name":"Digital and AI mindset","meaning":"Uses technology and AI to work smarter."}]'::jsonb,
  sources = case when 'https://careers.unilever.com/en/job/united-kingdom/unilever-future-leadership-programme-finance-uk/34155/101254605296' = any(sources)
                 then sources
                 else array_append(sources, 'https://careers.unilever.com/en/job/united-kingdom/unilever-future-leadership-programme-finance-uk/34155/101254605296') end,
  notes = 'Framework: the UFLP "What do we look for?" traits from the official careers.unilever.com UFLP job page (UK, 2026). Not the internal Standards of Leadership, which are not public. Meanings are our short paraphrase. '
          || case round when 'video_interview'
                        then 'Format (3 questions + 1 business case) is from the official UK page. 120 seconds per answer is our default.'
                        else 'Question count and timing are our defaults.' end,
  checked_on = '2026-12-09'
where company = 'Unilever' and function_key = 'all';

-- Reckitt: official leadership behaviours (unchanged). Only re-checked.
update public.interview_presets set checked_on = '2026-12-09'
where company = 'Reckitt' and function_key = 'all';

-- P&G: the 5 PEAK Performance Factors. pg.com names them but gives no
-- meanings, so the meanings are our own wording.
update public.interview_presets set
  framework = '[{"key":"courage","name":"Lead with Courage","meaning":"Speaks up, makes tough calls and takes ownership of the outcome."},
                {"key":"growth","name":"Innovate for Growth","meaning":"Finds new ideas and better ways of working that grow the business."},
                {"key":"productivity","name":"Champion Productivity","meaning":"Gets more done with less by simplifying and prioritising."},
                {"key":"excellence","name":"Execute with Excellence","meaning":"Delivers high-quality work on time, with care for the details."},
                {"key":"best","name":"Bring Out Our Best","meaning":"Helps others do their best work through collaboration and trust."}]'::jsonb,
  notes = 'Framework: the 5 PEAK Performance Factor names (P&G). P&G publishes no one-line meanings, so the meanings are our wording. Question count and timing are our defaults.',
  checked_on = '2026-12-09'
where company = 'P&G' and function_key = 'all';

-- Nestlé: the internal framework is not public. Use the public
-- Nestlé Management and Leadership Principles (2011).
update public.interview_presets set
  framework = '[{"key":"talent","name":"Grow talent and teams","meaning":"Builds commitment in others, shares knowledge, and gives and takes honest feedback."},
                {"key":"external","name":"Compete and connect externally","meaning":"Curious about consumers and other cultures, and looks outward for new ways to win."},
                {"key":"lead","name":"Lead to win","meaning":"Earns credibility by delivering, thinks differently, takes risks and learns from mistakes."},
                {"key":"results","name":"Manage for results","meaning":"Commits and executes with courage, stays calm under pressure, works across teams and embraces change."}]'::jsonb,
  sources = case when 'https://www.nestle.com/sites/default/files/asset-library/documents/library/documents/people/management-leadership-principles-en.pdf' = any(sources)
                 then sources
                 else array_append(sources, 'https://www.nestle.com/sites/default/files/asset-library/documents/library/documents/people/management-leadership-principles-en.pdf') end,
  notes = 'Framework: the public Nestlé Management and Leadership Principles (2011), not the internal framework. Meanings are our short paraphrase. '
          || case round when 'first_interview'
                        then 'Stages and the ~20 minute length are from one Lahore candidate report (2022).'
                        else 'Stages and the ~30 minute length are from one Lahore candidate report (2022).' end,
  checked_on = '2026-12-09'
where company = 'Nestlé' and function_key = 'all';

-- BAT: official values and their behaviours (bat.com/guidingprinciples).
update public.interview_presets set
  framework = '[{"key":"right_thing","name":"Do the right thing","meaning":"Acts with integrity, cares about the impact on society and the planet, and decides thoughtfully."},
                {"key":"consumer","name":"Love our consumer","meaning":"Understands consumers deeply, innovates, tests, fails fast and learns."},
                {"key":"win","name":"Passion to win","meaning":"Values how as much as what, prioritises well and acts like an owner."},
                {"key":"trust","name":"Empowered through trust","meaning":"Starts from trust, makes decisions at the right level and owns the accountability."},
                {"key":"together","name":"Stronger together","meaning":"Works as one team across functions and borders, and helps others succeed."},
                {"key":"inclusive","name":"Truly inclusive","meaning":"Embraces diversity, speaks up, debates constructively and moves forward together."}]'::jsonb,
  sources = case when 'https://www.bat.com/guidingprinciples' = any(sources)
                 then sources
                 else array_append(sources, 'https://www.bat.com/guidingprinciples') end,
  notes = 'Framework: the official BAT values; meanings are our short paraphrase of bat.com/guidingprinciples. Timing is our default.',
  checked_on = '2026-12-09'
where company = 'BAT' and function_key = 'all';

-- ---------------------------------------------------------------------
-- 2. THE 8 MISSING QUESTIONS
-- ---------------------------------------------------------------------
with q (company, round, position, fixed, type, framework_key, text) as (values
  -- P&G final interview (2)
  ('P&G',    'final_panel',     100, false, 'competency',  'best',        'Tell me about a time you helped a teammate or group do better work than they would have done alone. What did you do?'),
  ('P&G',    'final_panel',     100, false, 'competency',  'growth',      'Tell me about an idea of yours that changed how a team or business worked. How did you get people to adopt it?'),
  -- Nestlé behavioural interview (1)
  ('Nestlé', 'first_interview', 100, false, 'competency',  'external',    'Tell me about a time something you learned from a customer, a user or another culture changed what you did.'),
  -- Nestlé final interview (3)
  ('Nestlé', 'final_panel',     100, false, 'competency',  'talent',      'Tell me about a time you helped someone else get better at something. How did you know it had worked?'),
  ('Nestlé', 'final_panel',     100, false, 'competency',  'lead',        'Tell me about a time you tried something new that did not work. What did you learn, and what did you do next?'),
  ('Nestlé', 'final_panel',     100, false, 'situational', 'results',     'A product launch you own is behind plan two weeks before launch day. Who do you speak to first, and what do you do?'),
  -- BAT panel interview (2)
  ('BAT',    'final_panel',     100, false, 'competency',  'trust',       'Tell me about a time you had to make a call without checking with your manager first. How did you decide, and how did you stay accountable?'),
  ('BAT',    'final_panel',     100, false, 'situational', 'right_thing', 'In your first month, you notice a colleague skipping a compliance step to hit a deadline. What do you do?')
)
insert into public.interview_preset_questions (preset_id, position, fixed, type, framework_key, text, source)
select p.id, q.position, q.fixed, q.type, q.framework_key, q.text, 'written by the team from the framework'
from q
join public.interview_presets p on p.company = q.company and p.round = q.round and p.function_key = 'all'
on conflict (preset_id, text) do nothing;

-- ---------------------------------------------------------------------
-- 3. CHECKS: any failure stops the script and nothing above is saved
-- ---------------------------------------------------------------------
do $$
declare
  n int;
begin
  -- all 10 FMCG presets are there
  select count(*) into n from public.interview_presets
  where function_key = 'all' and company in ('Unilever','Reckitt','P&G','Nestlé','BAT');
  if n <> 10 then raise exception 'Expected 10 FMCG presets, found %', n; end if;

  -- every preset has a framework, and every behaviour has a name and a meaning
  select count(*) into n from public.interview_presets p
  where p.function_key = 'all'
    and (jsonb_array_length(p.framework) = 0
         or exists (select 1 from jsonb_array_elements(p.framework) f
                    where coalesce(f->>'key','') = '' or coalesce(f->>'name','') = '' or coalesce(f->>'meaning','') = ''));
  if n > 0 then raise exception '% preset(s) have an empty framework or a behaviour with no meaning', n; end if;

  -- every question that names a behaviour names one its preset has
  select count(*) into n
  from public.interview_preset_questions q join public.interview_presets p on p.id = q.preset_id
  where q.framework_key is not null
    and not exists (select 1 from jsonb_array_elements(p.framework) f where f->>'key' = q.framework_key);
  if n > 0 then raise exception '% question(s) name a behaviour their preset does not have', n; end if;

  -- every preset has at least as many questions as it asks
  select count(*) into n from (
    select p.id from public.interview_presets p
    left join public.interview_preset_questions q on q.preset_id = p.id
    where p.function_key = 'all'
    group by p.id, p.question_count
    having count(q.id) < p.question_count) short;
  if n > 0 then raise exception '% preset(s) still have fewer questions than they ask', n; end if;

  -- the 8 new questions all landed
  select count(*) into n from public.interview_preset_questions q
  join public.interview_presets p on p.id = q.preset_id and p.function_key = 'all'
  where (p.company, p.round, q.text) in (
    ('P&G',    'final_panel',     'Tell me about a time you helped a teammate or group do better work than they would have done alone. What did you do?'),
    ('P&G',    'final_panel',     'Tell me about an idea of yours that changed how a team or business worked. How did you get people to adopt it?'),
    ('Nestlé', 'first_interview', 'Tell me about a time something you learned from a customer, a user or another culture changed what you did.'),
    ('Nestlé', 'final_panel',     'Tell me about a time you helped someone else get better at something. How did you know it had worked?'),
    ('Nestlé', 'final_panel',     'Tell me about a time you tried something new that did not work. What did you learn, and what did you do next?'),
    ('Nestlé', 'final_panel',     'A product launch you own is behind plan two weeks before launch day. Who do you speak to first, and what do you do?'),
    ('BAT',    'final_panel',     'Tell me about a time you had to make a call without checking with your manager first. How did you decide, and how did you stay accountable?'),
    ('BAT',    'final_panel',     'In your first month, you notice a colleague skipping a compliance step to hit a deadline. What do you do?'));
  if n <> 8 then raise exception 'Expected the 8 new questions, found %', n; end if;
end $$;

commit;

-- ---------------------------------------------------------------------
-- 4. LOOK AT THE RESULT (optional, read-only)
-- ---------------------------------------------------------------------
-- select company, round, status, question_count,
--        (select count(*) from public.interview_preset_questions q where q.preset_id = p.id) as in_bank,
--        jsonb_array_length(framework) as behaviours, checked_on
-- from public.interview_presets p order by company, round;
