-- =====================================================================
-- Career Coach: consulting case interview presets
-- Run AFTER 14. Safe to re-run. Nothing is deleted.
-- Where: Supabase dashboard -> SQL Editor -> New query -> paste all -> Run
--
-- Eliza's decisions (9 Dec): McKinsey, BCG, Bain, Deloitte, PwC, EY, KPMG;
-- every case runs INTERVIEWER-LED by voice (one case, 5 parts, asked in
-- order); graded with a new case rubric: structure, maths, business sense,
-- synthesis (1 to 5 each).
--
-- What it adds:
--   1. interview_presets.rubric: 'standard' (today's rubric) or 'case'.
--   2. interview_preset_questions.case_key: which case a part belongs to.
--      interview_preset_questions.exhibit: background or figures the
--      voice agent reads out before the part's question.
--   3. interview_preset_question_notes: what a good answer covers, with
--      the correct numbers. Admin and n8n only: students cannot read it.
--   4. 7 draft case presets with one original starter case each.
--   5. Checks. If a check fails, NOTHING is saved.
--
-- How the workflows use it (for Mustafa):
--   interview-questions: when the preset's rubric is 'case', pick ONE
--   case_key from its bank and ask that case's parts in position order,
--   reading the exhibit first. question_count is the number of parts.
--   interview-grading: when the rubric is 'case', score structure, maths,
--   business_sense and synthesis (1 to 5, total out of 20 = score out of
--   10 as today), and give the grader the part's notes.
--
-- The cases are written by the team. Figures in them are case figures,
-- not market data. All presets stay 'draft' until set live.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. SCHEMA
-- ---------------------------------------------------------------------
alter table public.interview_presets
  add column if not exists rubric text not null default 'standard';
do $$ begin
  alter table public.interview_presets
    add constraint interview_presets_rubric_check check (rubric in ('standard','case'));
exception when duplicate_object then null; end $$;

alter table public.interview_preset_questions
  add column if not exists case_key text,     -- e.g. 'solar_packages'; null for normal questions
  add column if not exists exhibit  text;     -- read aloud before the question
do $$ begin
  alter table public.interview_preset_questions
    add constraint interview_preset_questions_exhibit_len check (exhibit is null or length(exhibit) between 10 and 1200);
exception when duplicate_object then null; end $$;

create table if not exists public.interview_preset_question_notes (
  question_id uuid primary key references public.interview_preset_questions(id) on delete cascade,
  notes       text not null check (length(notes) between 10 and 2000),
  updated_at  timestamptz not null default now()
);
alter table public.interview_preset_question_notes enable row level security;
drop policy if exists "interview_preset_question_notes: admin all" on public.interview_preset_question_notes;
create policy "interview_preset_question_notes: admin all" on public.interview_preset_question_notes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- No student policy on purpose: the notes hold the answers. n8n reads them with the service key.

-- ---------------------------------------------------------------------
-- 2. THE 7 CASE PRESETS (drafts)
-- ---------------------------------------------------------------------
insert into public.interview_presets
  (company, programme, round, round_label, question_count, seconds_per_answer, follow_ups,
   rubric, framework, interviewer_brief, sources, notes, checked_on)
select v.company, v.programme, 'case_discussion', 'Case interview', 5, 240, 1,
       'case',
       '[{"key":"structure","name":"Structure","meaning":"Breaks the problem into clear, complete parts and explains the approach before diving in."},
         {"key":"maths","name":"Maths","meaning":"Sets up the calculation out loud, gets the numbers right and says what they mean."},
         {"key":"business_sense","name":"Business sense","meaning":"Reads data and ideas through the client''s eyes, with practical, specific points."},
         {"key":"synthesis","name":"Synthesis","meaning":"Pulls the findings into a clear answer first, with the reasons and next steps."}]'::jsonb,
       v.brief, v.sources, v.notes, '2026-12-09'
from (values
  ('McKinsey', 'Business Analyst',
   'Interviewer-led case, as McKinsey runs it: you lead the candidate through the parts in a set order, read each figure clearly, and ask for the "so what" after every answer. Polite, brisk, keeps time.',
   array['https://www.mckinsey.com/careers/interviewing'],
   'Format: McKinsey case interviews are interviewer-led (official interviewing page: a discussion of a client scenario). 5 parts and 240 seconds per part are our defaults. The case is written by the team.'),
  ('BCG', 'Associate',
   'Friendly but challenging. Real BCG cases are usually candidate-led; here you lead the parts for voice practice. Push for a hypothesis early and for creative ideas in the brainstorm.',
   array['https://careers.bcg.com/case-interview-preparation', 'https://careers.bcg.com/us/en/interview-process'],
   'Format: real BCG cases are usually candidate-led; we run them interviewer-led so they work by voice. BCG says its interviewers look for integrity, intellectual curiosity, creative thinking, a collaborative mindset and drive. Timing is our default. The case is written by the team.'),
  ('Bain', 'Associate Consultant',
   'Warm and conversational. Real Bain cases are usually candidate-led; here you lead the parts. Care about practical answers and results for the client, not textbook frameworks.',
   array['https://www.bain.com/careers/hiring-process/case-interview/', 'https://www.bain.com/careers/interview-prep/case-interview'],
   'Format: real Bain cases are usually candidate-led; we run them interviewer-led for voice. Bain says it wants to see how candidates think and structure problems, not one right answer. Timing is our default. The case is written by the team.'),
  ('Deloitte', 'Consulting Analyst',
   'Professional and calm. You read the case and each figure out loud, as Deloitte interviewers often do. Look for clear thinking, practical judgement and a clear recommendation.',
   array['https://www.deloitte.com/us/en/careers/join-deloitte-careers-case-interview-tips.html', 'https://caseinterviewprep.deloitte.com/'],
   'Format: Deloitte says its cases look for clear thinking, practical judgement and a professional manner, and its five-step approach ends with recommendations and impact. Real cases can be candidate-led; we run them interviewer-led for voice. Timing is our default. The case is written by the team.'),
  ('PwC', 'Consulting Associate (incl. Strategy&)',
   'Rigorous and commercial. Real PwC and Strategy& cases are usually candidate-led; here you lead the parts. Expect mental maths without a calculator and a crisp final answer.',
   array['https://www.pwc.com/us/en/careers/entry-level/advisory-case-study-prep.html', 'https://strategyand.pwc.com/m1/en/careers/apply.html'],
   'Format: PwC and Strategy& publish case prep pages; prep guides report the cases are usually candidate-led. We run them interviewer-led for voice. Timing is our default. The case is written by the team.'),
  ('EY', 'Consulting / EY-Parthenon Analyst',
   'Structured and data-focused. Real EY-Parthenon cases are usually candidate-led; here you lead the parts. Push the candidate to draw a conclusion from the figures.',
   array['https://www.hackingthecaseinterview.com/pages/ey-parthenon-case-interview'],
   'Format: no official EY case prep page found; a prep guide reports EY-Parthenon cases are candidate-led. We run them interviewer-led for voice. Check an official EY source before going live. Timing is our default. The case is written by the team.'),
  ('KPMG', 'Advisory Associate',
   'Practical and friendly. Real KPMG cases are usually candidate-led and often one big question with sub-questions; here you lead the parts. Value common sense and a clear plan.',
   array['https://www.hackingthecaseinterview.com/pages/kpmg-case-interviews'],
   'Format: no official KPMG case prep page found; prep guides and candidate reports describe one case with several sub-questions. We run it interviewer-led for voice. Check an official KPMG source before going live. Timing is our default. The case is written by the team.')
) as v (company, programme, brief, sources, notes)
on conflict (company, round, function_key) do update set
  programme          = excluded.programme,
  round_label        = excluded.round_label,
  question_count     = excluded.question_count,
  seconds_per_answer = excluded.seconds_per_answer,
  follow_ups         = excluded.follow_ups,
  rubric             = excluded.rubric,
  framework          = excluded.framework,
  interviewer_brief  = excluded.interviewer_brief,
  sources            = excluded.sources,
  notes              = excluded.notes,
  checked_on         = excluded.checked_on;

-- ---------------------------------------------------------------------
-- 3. THE 7 STARTER CASES (5 parts each)
-- ---------------------------------------------------------------------
create temporary table case_parts (
  company text, case_key text, position int, framework_key text,
  exhibit text, text text, notes text
) on commit drop;

insert into case_parts values
-- McKinsey: home solar packages ------------------------------------------
('McKinsey','solar_packages',1,'structure',
 'Our client, SunPak, is a Lahore company that installs solar panels for businesses. It is thinking about launching a home solar-plus-battery package for middle-income households in Lahore, Karachi and Islamabad.',
 'What would you want to look at to decide whether SunPak should launch this package?',
 'Good answers set out 3 or 4 clear areas, for example: the market (how many households, demand, ability to pay), the customer (why they would buy: load-shedding, bills), competitors and prices, SunPak''s ability to deliver (installation, service, supply of panels and batteries), and the economics (price, margin, fixed costs, financing). Strong answers say which area matters most and why.'),
('McKinsey','solar_packages',2,'business_sense',
 'SunPak surveyed 1,000 middle-income households. 40 percent said they are interested in the package. Of those interested, 25 percent could pay the full price of 900,000 rupees upfront. 60 percent of those interested would buy if they could pay in monthly instalments.',
 'What does this survey tell you?',
 'Interested and able to pay upfront: 25% of 40% = 10% of households. With instalments: 60% of 40% = 24% of households, so instalments more than double the addressable demand. Strong answers say SunPak needs a financing partner (bank or leasing) and flag that survey interest usually overstates real buying.'),
('McKinsey','solar_packages',3,'maths',
 'SunPak targets 2 million middle-income households across the three cities. It expects to sell to 1 percent of them in year one. Each package sells for 900,000 rupees at a 20 percent gross margin. Launch fixed costs in year one are 2.5 billion rupees.',
 'Will SunPak make a profit in year one, and how much?',
 '1% of 2,000,000 = 20,000 packages. Revenue = 20,000 x 900,000 = Rs 18 billion. Gross profit = 20% = Rs 3.6 billion. Minus fixed costs of Rs 2.5 billion = Rs 1.1 billion profit. Strong answers note the break-even volume: 2.5bn / 180,000 per package = about 13,900 packages, or 0.7% of target households.'),
('McKinsey','solar_packages',4,'business_sense',
 'Households in the survey say they want the package.',
 'What could stop households from actually buying, even if they want it?',
 'Good ideas, grouped: money (upfront cost, interest on instalments, fear of falling rupee raising battery prices), trust (installation quality, warranty, after-sales service, fake products), practical (roof space, renting not owning, theft of panels), policy (changes to net-metering or tariffs). Strong answers group ideas and suggest how SunPak could remove the top barriers.'),
('McKinsey','solar_packages',5,'synthesis',
 'The SunPak CEO joins the meeting.',
 'Give the CEO your recommendation in about 30 seconds.',
 'Answer first: launch, with an instalment plan. Reasons: instalments raise demand from 10% to 24% of households; 1% uptake gives about Rs 1.1 billion profit in year one and break-even is about 0.7%. Risks: real uptake below survey interest, financing partner, service quality. Next steps: sign a financing partner, pilot in one city, track conversion.'),

-- BCG: biscuit maker profits ----------------------------------------------
('BCG','biscuit_profits',1,'structure',
 'Our client is a Karachi biscuit maker. Over the last two years its revenue grew by 12 percent, but its operating profit fell by 30 percent.',
 'How would you work out why profit fell while revenue grew?',
 'Good answers split profit into revenue (price x volume, by product and channel) and costs (ingredients, packaging, labour, distribution, overheads), then compare the two years. Strong answers give an early hypothesis, for example that ingredient costs rose faster than prices.'),
('BCG','biscuit_profits',2,'business_sense',
 'Cost per carton two years ago: ingredients 600 rupees, packaging 150, labour 100, distribution 150. Total 1,000 rupees. Price 1,250. Cost per carton now: ingredients 780, packaging 165, labour 105, distribution 175. Total 1,225 rupees. Price 1,400.',
 'What stands out in these figures?',
 'Cost per carton up 225 (22.5%); price up 150 (12%), so margin per carton fell from 250 to 175 (down 30%). Ingredients are the main driver: up 180 of the 225 (80% of the increase, +30%). Distribution up 25 (+17%) is second. Strong answers ask what drove ingredient costs (wheat, sugar, oil prices, rupee).'),
('BCG','biscuit_profits',3,'maths',
 'Volume stayed at 8 million cartons a year in both years.',
 'What was operating profit two years ago and now? And what price per carton would bring profit back to the old level?',
 'Then: 8m x 250 = Rs 2.0 billion. Now: 8m x 175 = Rs 1.4 billion (down 30%). To get back to Rs 2.0 billion, margin must be 250, so price = 1,225 + 250 = Rs 1,475, a 75 rupee (about 5.4%) rise, assuming volume holds. Strong answers say volume may fall if price rises.'),
('BCG','biscuit_profits',4,'business_sense',
 'The client does not want to lose customers by raising prices too much.',
 'What could the client do to protect its margin?',
 'Ideas: buy ingredients forward or in bulk, find cheaper suppliers, change recipes carefully, smaller pack sizes at the same price, push higher-margin products, cut distribution cost (route planning, fewer, larger drops), price rises in small steps or only on less price-sensitive products. Strong answers say which ideas are fastest and biggest.'),
('BCG','biscuit_profits',5,'synthesis',
 'The client''s CEO asks for your view.',
 'What do you tell the CEO?',
 'Answer first: profit fell because costs, mostly ingredients, rose almost twice as fast as prices. Margin per carton fell from 250 to 175 rupees, so profit fell from Rs 2.0 to 1.4 billion. A price of about 1,475 would restore it if volume holds. Recommend a mix: small price steps, ingredient buying and pack changes. Next: test price sensitivity, review supplier contracts.'),

-- Bain: telecom prepaid churn ---------------------------------------------
('Bain','prepaid_churn',1,'structure',
 'Our client is a Pakistani mobile operator with 10 million prepaid customers. Too many customers leave each month, and the CEO wants to reduce this.',
 'How would you approach this problem?',
 'Good answers ask which customers leave and when, why they leave (price, network coverage, data speed, offers from rivals, SIM used once), what it costs the client, and what could keep them. Strong answers propose segmenting customers by how long they have been with the operator.'),
('Bain','prepaid_churn',2,'business_sense',
 'Monthly share of customers who leave, by how long they have been a customer. Under 3 months: 12 percent leave each month, and they are 15 percent of all customers. 3 to 12 months: 5 percent leave, 35 percent of customers. Over 12 months: 2 percent leave, 50 percent of customers.',
 'What stands out?',
 'New customers leave six times as often as loyal ones. Overall monthly churn = 0.15 x 12 + 0.35 x 5 + 0.5 x 2 = 1.8 + 1.75 + 1.0 = 4.55%. New customers are 15% of the base but about 40% of the leavers (1.8 of 4.55). Focus on the first three months.'),
('Bain','prepaid_churn',3,'maths',
 'Each customer brings in 600 rupees a month on average. A welcome bundle for new customers would halve their monthly churn, from 12 to 6 percent. It costs 30 rupees per new customer per month.',
 'Is the welcome bundle worth it?',
 'New customers = 15% of 10m = 1.5 million. Halving churn keeps 6% of 1.5m = 90,000 customers a month. Revenue kept = 90,000 x 600 = Rs 54 million a month. Cost = 1.5m x 30 = Rs 45 million a month. Net about Rs 9 million a month in the first month, and more over time because kept customers keep paying. Yes, worth it, but test it.'),
('Bain','prepaid_churn',4,'business_sense',
 'The client has not asked new customers why they leave.',
 'Why might new customers leave so quickly?',
 'Ideas: bought the SIM only for a cheap offer, poor coverage where they live, data slower than promised, confusing packages, problems topping up, a rival''s better offer, SIM bought for a short stay or one-off use. Strong answers suggest how to find out (exit survey, usage data) and separate reasons the client can fix from those it cannot.'),
('Bain','prepaid_churn',5,'synthesis',
 'The CEO asks what to do first.',
 'What do you recommend?',
 'Answer first: start with new customers. They leave six times as often and are about 40% of leavers. A welcome bundle that halves their churn keeps 90,000 customers a month and pays for itself (Rs 54m kept vs Rs 45m cost). Next: pilot in two regions, survey leavers, and fix coverage or top-up issues found.'),

-- Deloitte: bank moving customers to its app ------------------------------
('Deloitte','bank_app',1,'structure',
 'Our client is a Pakistani bank. Its branches are expensive to run, and it wants more customers to use its mobile app instead.',
 'How would you structure this problem?',
 'Good answers cover: how transactions are split today (branch, app, ATM) and by which customers; the cost of each channel; why customers still use branches; what would move them; the investment needed and the savings; risks (older customers, fraud, staff). Strong answers set a clear goal, such as the share of transactions to move.'),
('Deloitte','bank_app',2,'business_sense',
 'The bank handles 60 million transactions a year. Share done in a branch, by customer age: 18 to 30 year olds, 36 percent in branch, and they make 25 percent of all transactions. 31 to 50, 70 percent in branch, 45 percent of transactions. Over 50, 98 percent in branch, 30 percent of transactions.',
 'What do these figures tell you?',
 'Overall branch share is about 70% (0.25 x 36 + 0.45 x 70 + 0.30 x 98 = 9 + 31.5 + 29.4). The biggest opportunity is the 31 to 50 group: 45% of transactions and 70% still in branch. Over 50s are hardest to move. Even young customers use branches for a third of transactions, so find out which transactions.'),
('Deloitte','bank_app',3,'maths',
 'A branch transaction costs the bank 250 rupees. An app transaction costs 15 rupees. The bank wants to cut the branch share from 70 to 40 percent in three years. The app upgrade and campaign cost 6 billion rupees.',
 'How much would the bank save each year, and how long would it take to pay back?',
 'Transactions moved = 30% of 60m = 18 million. Saving per transaction = 250 - 15 = 235. Yearly saving = 18m x 235 = Rs 4.23 billion. Payback = 6 / 4.23 = about 1.4 years once the full shift is reached. Strong answers note the shift happens over three years, so real payback is later.'),
('Deloitte','bank_app',4,'business_sense',
 'Branch staff are worried about the change.',
 'What risks should the bank manage, and how?',
 'Ideas: older customers left behind (keep assisted service, simple app), fraud and trust (security, education), poor connectivity, app crashes at launch, staff resistance or job fears (retrain staff as app helpers, sales advisers), regulator rules. Strong answers rank the risks and give one action for each.'),
('Deloitte','bank_app',5,'synthesis',
 'The bank''s board wants a short answer.',
 'What is your recommendation to the board?',
 'Answer first: go ahead, focused on 31 to 50 year olds. Moving the branch share from 70 to 40% saves about Rs 4.2 billion a year against Rs 6 billion of cost, paying back in under two years after the shift. Keep assisted service for over 50s. Next steps: find which transactions keep people in branches, pilot in one city, retrain staff.'),

-- PwC: juice brand acquisition --------------------------------------------
('PwC','juice_acquisition',1,'structure',
 'Our client is a large Pakistani food company with its own juice brand. It is thinking about buying a regional juice brand that is popular in Punjab.',
 'What would you look at to decide whether to buy it?',
 'Good answers cover: the market (size, growth, competition), the target (sales, growth, profit, brand strength, factories), the fit and synergies (shared distribution, buying, factories), the price and returns, and the risks (integration, brand overlap, debt). Strong answers say what would make it a clear yes or no.'),
('PwC','juice_acquisition',2,'business_sense',
 'The target has sales of 8 billion rupees a year, growing 15 percent a year. Its profit before interest, tax and depreciation is 10 percent of sales. The owners are asking 12 billion rupees. The client''s own juice brand makes 18 percent.',
 'What stands out?',
 'Target profit = 10% of 8bn = Rs 0.8 billion, so the price is 15 times that profit, which is high. But the target grows fast and its margin is well below the client''s 18%, so there may be room to raise it through shared buying and distribution. The question is whether the client can close that gap.'),
('PwC','juice_acquisition',3,'maths',
 'The client believes it can raise the target''s profit margin to 15 percent within two years, while sales keep growing at 15 percent a year.',
 'What would the target''s profit be in two years, and what would the price then be as a multiple of that profit?',
 'Sales in two years = 8 x 1.15 x 1.15 = about Rs 10.6 billion. Profit at 15% = about Rs 1.6 billion. Price multiple = 12 / 1.6 = about 7.5 times, half of today''s 15 times. Accept rounding. Strong answers say this depends on hitting both the growth and the margin.'),
('PwC','juice_acquisition',4,'business_sense',
 'The client''s board is cautious about the deal.',
 'What could go wrong after buying the brand?',
 'Ideas: the two brands compete with each other (cannibalisation), key staff or distributors leave, margin gains are slower than planned, factory quality or hygiene problems, debt to fund the deal, rising sugar or fruit costs, a competitor cuts prices. Strong answers suggest checks before signing (due diligence on factories, contracts, customers).'),
('PwC','juice_acquisition',5,'synthesis',
 'The client''s CEO asks for your recommendation.',
 'Should the client buy the brand, and at this price?',
 'Answer first: yes, if due diligence confirms the margin can reach about 15%. Today the price is 15 times profit, but with 15% growth and a 15% margin it falls to about 7.5 times in two years. Main risks: cannibalisation and slower margin gains. Next steps: diligence on costs and distribution, and negotiate the price or tie part of it to results.'),

-- EY: electric motorcycles ------------------------------------------------
('EY','electric_bikes',1,'structure',
 'Our client makes electric motorcycles in the UAE. It is thinking about selling them in Pakistan.',
 'How would you assess whether Pakistan is an attractive market for the client?',
 'Good answers cover: market size and growth (motorcycle sales, cities), customer economics (running cost savings vs higher price), competition (petrol bikes, local e-bike makers), infrastructure (charging, electricity, batteries), rules and duties, and the client''s ability to sell and service. Strong answers say which factor could make or break it.'),
('EY','electric_bikes',2,'business_sense',
 'A petrol motorcycle costs 160,000 rupees and about 10,000 rupees a month to run: 9,000 for petrol and 1,000 for maintenance. The client''s electric bike costs 250,000 rupees and about 3,500 a month to run: 3,000 for charging and 500 for maintenance.',
 'What do these figures tell you?',
 'Monthly saving = 10,000 - 3,500 = Rs 6,500. Extra price = Rs 90,000. Payback = 90,000 / 6,500 = about 14 months. That is attractive for riders who use the bike a lot, such as delivery riders. But many buyers cannot pay 90,000 more upfront, so financing matters.'),
('EY','electric_bikes',3,'maths',
 'For this case, assume 1.6 million new motorcycles are sold in Pakistan each year, 70 percent of them in cities. The client aims for 5 percent of city sales by year three.',
 'How many bikes would the client sell in year three, and what revenue would that bring?',
 'City sales = 70% of 1.6m = 1.12 million. 5% = 56,000 bikes. Revenue = 56,000 x 250,000 = Rs 14 billion. Strong answers say whether 5% is realistic and what it would need (charging points, dealers, financing).'),
('EY','electric_bikes',4,'business_sense',
 'Some riders are interested but have not switched.',
 'What could stop riders from switching to electric?',
 'Ideas: higher upfront price, charging access at home or work, load-shedding, battery life and replacement cost, resale value unknown, range for long trips, spare parts and mechanics, doubts about quality. Strong answers group the ideas and suggest fixes: battery leasing, swap stations, financing, warranties.'),
('EY','electric_bikes',5,'synthesis',
 'The client''s board meets next week.',
 'Should the client enter Pakistan? Give your recommendation.',
 'Answer first: yes, starting with heavy users such as delivery riders in big cities. The bike pays back its extra cost in about 14 months, and 5% of city sales would be about 56,000 bikes and Rs 14 billion by year three. Risks: charging and upfront cost. Next steps: partner with a delivery platform, offer financing or battery leasing, test in one city.'),

-- KPMG: textile exporter losing orders ------------------------------------
('KPMG','textile_orders',1,'structure',
 'Our client is a textile exporter in Faisalabad. It sells home textiles to European buyers, and over the last year it lost 15 percent of its orders.',
 'How would you find out why the client is losing orders?',
 'Good answers look at the buyers'' side (price, quality, delivery time, compliance and sustainability rules), the client''s side (costs, capacity, planning, quality control) and competitors (Bangladesh, India, Turkey). Strong answers propose asking the buyers who left and comparing delivery and price data with rivals.'),
('KPMG','textile_orders',2,'business_sense',
 'Buyers who moved orders away were asked for their main reason. Late delivery: 45 percent. Price: 25 percent. Missing sustainability or compliance certificates: 20 percent. Quality: 10 percent.',
 'What does this tell you?',
 'Late delivery is the biggest reason, nearly half, and it is mostly within the client''s control. Price is second but harder to fix. Certificates (20%) are a clear, fixable gap that European rules make more important. Quality is a small issue. Strong answers say to start with delivery and certificates.'),
('KPMG','textile_orders',3,'maths',
 'The client''s revenue is 60 million US dollars a year. The lost orders were worth 15 percent of that. A new production-planning system costing 500,000 dollars would win back two thirds of the orders lost because of late delivery. The client''s profit margin is 12 percent.',
 'How much extra profit would the system bring each year, and how quickly would it pay back?',
 'Lost orders = 15% of $60m = $9m. Lost due to late delivery = 45% of $9m = $4.05m. Two thirds = $2.7m of revenue won back. Profit at 12% = about $324,000 a year. Payback = 500,000 / 324,000 = about 1.5 years. Strong answers add that on-time delivery may also protect other orders.'),
('KPMG','textile_orders',4,'business_sense',
 'The client''s managers say delays are caused by many things.',
 'What could be causing the late deliveries?',
 'Ideas: poor production planning, late yarn or fabric from suppliers, power or gas cuts, machine breakdowns, too many small orders, slow quality checks and rework, port and shipping delays, staff shortages at peak times. Strong answers group causes into planning, supply, factory and shipping, and say how to find the biggest one.'),
('KPMG','textile_orders',5,'synthesis',
 'The client''s owner wants a clear plan.',
 'What do you recommend?',
 'Answer first: fix delivery first, then certificates. Late delivery explains 45% of lost orders; a $500,000 planning system could win back about $2.7m of orders and $324,000 of profit a year, paying back in about 1.5 years. Get the missing certificates to win back up to a fifth more. Next steps: map causes of delay, choose the system, start certification.');

insert into public.interview_preset_questions
  (preset_id, position, fixed, type, framework_key, case_key, exhibit, text, source)
select p.id, c.position, true, 'case', c.framework_key, c.case_key, c.exhibit, c.text,
       'written by the team (case figures are not market data)'
from case_parts c
join public.interview_presets p on p.company = c.company and p.round = 'case_discussion' and p.function_key = 'all'
on conflict (preset_id, text) do update set
  position      = excluded.position,
  framework_key = excluded.framework_key,
  case_key      = excluded.case_key,
  exhibit       = excluded.exhibit;

insert into public.interview_preset_question_notes (question_id, notes)
select q.id, c.notes
from case_parts c
join public.interview_presets p on p.company = c.company and p.round = 'case_discussion' and p.function_key = 'all'
join public.interview_preset_questions q on q.preset_id = p.id and q.text = c.text
on conflict (question_id) do update set notes = excluded.notes, updated_at = now();

-- ---------------------------------------------------------------------
-- 4. CHECKS: any failure stops the script and nothing above is saved
-- ---------------------------------------------------------------------
do $$
declare
  n int;
begin
  select count(*) into n from public.interview_presets
  where rubric = 'case' and round = 'case_discussion' and function_key = 'all'
    and company in ('McKinsey','BCG','Bain','Deloitte','PwC','EY','KPMG');
  if n <> 7 then raise exception 'Expected 7 case presets, found %', n; end if;

  -- every case has parts 1 to 5, each with an exhibit and grader notes
  select count(*) into n from (
    select q.preset_id, q.case_key
    from public.interview_preset_questions q
    join public.interview_presets p on p.id = q.preset_id and p.rubric = 'case'
    left join public.interview_preset_question_notes nt on nt.question_id = q.id
    group by q.preset_id, q.case_key
    having count(*) <> 5
        or array_agg(q.position order by q.position) <> array[1,2,3,4,5]
        or count(q.exhibit) <> 5
        or count(nt.question_id) <> 5) bad;
  if n > 0 then raise exception '% case(s) are missing a part, an exhibit or grader notes', n; end if;

  -- every part names a behaviour its preset has
  select count(*) into n
  from public.interview_preset_questions q join public.interview_presets p on p.id = q.preset_id
  where q.framework_key is not null
    and not exists (select 1 from jsonb_array_elements(p.framework) f where f->>'key' = q.framework_key);
  if n > 0 then raise exception '% question(s) name a behaviour their preset does not have', n; end if;

  -- a case question belongs to a case preset, and the other way round
  select count(*) into n
  from public.interview_preset_questions q join public.interview_presets p on p.id = q.preset_id
  where (p.rubric = 'case') <> (q.case_key is not null);
  if n > 0 then raise exception '% question(s) are case parts outside a case preset, or the reverse', n; end if;
end $$;

commit;

-- ---------------------------------------------------------------------
-- 5. LOOK AT THE RESULT (optional, read-only)
-- ---------------------------------------------------------------------
-- select p.company, q.case_key, q.position, q.framework_key, q.text
-- from public.interview_preset_questions q join public.interview_presets p on p.id = q.preset_id
-- where p.rubric = 'case' order by p.company, q.position;
