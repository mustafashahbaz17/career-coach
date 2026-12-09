-- =====================================================================
-- Career Coach: question bank expansion
-- Run AFTER 15. Safe to re-run. Nothing is deleted.
-- Don't re-run 14 or 15 after this: 15 would put EY's old source note back.
-- Where: Supabase dashboard -> SQL Editor -> New query -> paste all -> Run
--
-- What it does:
--   1. Adds 30 questions: 3 more for each of the 10 FMCG presets, so a
--      session no longer asks the same questions every time.
--   2. Tags 12 Unilever and Nestle starter questions with the behaviour
--      they test (motivation questions stay untagged, as elsewhere).
--   3. Adds a second 5-part case to each of the 7 consulting presets,
--      with grader notes.
--   4. Adds EY's official interview tips page as a source.
--   5. Checks the result. If a check fails, NOTHING is saved.
-- All presets stay 'draft'. Written by the team; case figures are not
-- market data.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. EXTRA FMCG QUESTIONS
-- ---------------------------------------------------------------------
with x (company, round, type, framework_key, text) as (values
  ('Unilever', 'video_interview', 'competency', 'digital', 'Tell me about a time you used a digital tool or AI to do a piece of work faster or better. What changed?'),
  ('Unilever', 'video_interview', 'competency', 'agility', 'Tell me about something you had to learn quickly for a project. How did you go about it?'),
  ('Unilever', 'video_interview', 'competency', 'influence', 'Tell me about a time you used numbers or evidence to change someone''s mind.'),
  ('Unilever', 'ac_interview', 'competency', 'analytical', 'Tell me about a decision you made using data. What did the data show, and what did you decide?'),
  ('Unilever', 'ac_interview', 'competency', 'integrity', 'Tell me about a time you owned up to a mistake. What happened next?'),
  ('Unilever', 'ac_interview', 'company', 'digital', 'Which digital or AI trend do you think will change how Unilever sells to consumers in Pakistan, and why?'),
  ('Reckitt', 'video_interview', 'competency', 'own', 'Tell me about a time you took responsibility for a problem that was not strictly yours.'),
  ('Reckitt', 'video_interview', 'competency', 'create', 'Tell me about a time you improved something step by step after the first version did not work.'),
  ('Reckitt', 'video_interview', 'competency', 'care', 'Tell me about a time you listened to someone and it changed what you did.'),
  ('Reckitt', 'final_panel', 'competency', 'deliver', 'Tell me about a time you worked with another team to achieve something neither team could have done alone.'),
  ('Reckitt', 'final_panel', 'competency', 'own', 'Tell me about a decision you made quickly that you would make again. Why was it right?'),
  ('Reckitt', 'final_panel', 'competency', 'care', 'Tell me about a time you helped someone in your team grow.'),
  ('P&G', 'first_interview', 'competency', 'best', 'Tell me about a time you got the best out of a team that was not working well together.'),
  ('P&G', 'first_interview', 'competency', 'courage', 'Tell me about a time you gave bad news to someone senior. How did you handle it?'),
  ('P&G', 'first_interview', 'competency', 'productivity', 'Tell me about a time you stopped doing something so you could focus on what mattered more.'),
  ('P&G', 'final_panel', 'competency', 'productivity', 'Tell me about a process you made simpler. How much time or money did it save?'),
  ('P&G', 'final_panel', 'situational', 'excellence', 'You find an error in a report the day after it went to your manager. What do you do?'),
  ('P&G', 'final_panel', 'company', 'growth', 'Pick a P&G brand sold in Pakistan. What is one way it could grow faster?'),
  ('Nestlé', 'first_interview', 'competency', 'talent', 'Tell me about feedback you received that was hard to hear. What did you do with it?'),
  ('Nestlé', 'first_interview', 'competency', 'results', 'Tell me about a time you had to stay calm and deliver under pressure.'),
  ('Nestlé', 'first_interview', 'competency', 'lead', 'Tell me about a time you looked at a problem from a different angle and found a better answer.'),
  ('Nestlé', 'final_panel', 'company', 'external', 'What is one change in how Pakistani families shop for food that Nestlé should respond to?'),
  ('Nestlé', 'final_panel', 'competency', 'results', 'Tell me about a time a plan changed at the last minute. How did you handle it?'),
  ('Nestlé', 'final_panel', 'competency', 'talent', 'Tell me about a time you shared what you knew to help a group succeed.'),
  ('BAT', 'first_interview', 'competency', 'consumer', 'Tell me about a time you tried something new, it failed, and you learned from it quickly.'),
  ('BAT', 'first_interview', 'competency', 'inclusive', 'Tell me about a time you disagreed with your group. How did you say so, and what happened?'),
  ('BAT', 'first_interview', 'situational', 'win', 'You have three tasks due tomorrow and time for only two. How do you choose?'),
  ('BAT', 'final_panel', 'competency', 'together', 'Tell me about a time you helped a colleague succeed, even though it did not help your own work.'),
  ('BAT', 'final_panel', 'competency', 'win', 'Tell me about a time you went the extra mile. How did you make sure you did it the right way?'),
  ('BAT', 'final_panel', 'competency', 'inclusive', 'Tell me about a time you changed your mind after hearing a different view.')
)
insert into public.interview_preset_questions (preset_id, position, fixed, type, framework_key, text, source)
select p.id, 100, false, x.type, x.framework_key, x.text, 'written by the team from the framework'
from x join public.interview_presets p on p.company = x.company and p.round = x.round and p.function_key = 'all'
on conflict (preset_id, text) do nothing;

-- ---------------------------------------------------------------------
-- 2. BEHAVIOUR TAGS FOR STARTER QUESTIONS
-- ---------------------------------------------------------------------
with t (company, round, text, framework_key) as (values
  ('Unilever', 'video_interview', 'Tell me about a time you led a group through a setback. What did you do, and what was the result?', 'integrity'),
  ('Unilever', 'video_interview', 'Pick one Unilever brand you use. What is it doing well, and what would you change?', 'commercial'),
  ('Unilever', 'video_interview', 'A Unilever shampoo is losing share to a cheaper local brand in smaller cities. What would you look at first, and what would you recommend?', 'analytical'),
  ('Unilever', 'ac_interview', 'What kind of work gives you energy, even when it is hard?', 'agility'),
  ('Unilever', 'ac_interview', 'What do you do better than most people you work with? Give an example.', 'influence'),
  ('Unilever', 'ac_interview', 'Tell me about a time you had to win over someone who disagreed with you.', 'influence'),
  ('Unilever', 'ac_interview', 'Which Unilever sustainability commitment matters most to you, and why?', 'integrity'),
  ('Nestlé', 'first_interview', 'What is your biggest achievement so far, and what did you personally do to make it happen?', 'lead'),
  ('Nestlé', 'first_interview', 'Tell me about a difficulty you faced in a project and how you dealt with it.', 'results'),
  ('Nestlé', 'first_interview', 'What are your main strengths, and what is one thing you are working to improve?', 'talent'),
  ('Nestlé', 'final_panel', 'With prices rising in Pakistan, how should a food company like Nestlé keep its customers? Give one recommendation.', 'external'),
  ('Nestlé', 'final_panel', 'Tell me about a time you had to work with someone very different from you to get something done.', 'talent')
)
update public.interview_preset_questions qq set framework_key = t.framework_key
from t join public.interview_presets p on p.company = t.company and p.round = t.round and p.function_key = 'all'
where qq.preset_id = p.id and qq.text = t.text;

-- ---------------------------------------------------------------------
-- 3. SECOND CONSULTING CASES
-- ---------------------------------------------------------------------
create temporary table case_parts2 (
  company text, case_key text, position int, framework_key text,
  exhibit text, text text, notes text
) on commit drop;

insert into case_parts2 values
('McKinsey', 'pharmacy_expansion', 1, 'structure',
 'Our client, MediPlus, runs 40 pharmacies in Lahore. It is thinking about opening 30 more stores in Faisalabad and Multan over the next two years.',
 'How would you decide whether MediPlus should open these 30 stores?',
 'Good answers cover: demand in the new cities (population, health spending, competition from local pharmacies and chains), the economics of one new store (revenue, margin, running costs, opening cost, payback), MediPlus''s ability to run stores far from Lahore (supply, staff, licensed pharmacists) and the risks. Strong answers say the decision rests on whether a new-city store makes enough profit to pay back its opening cost quickly.'),
('McKinsey', 'pharmacy_expansion', 2, 'business_sense',
 'A Lahore store makes 60 million rupees of sales a year at a 22 percent gross margin, and costs 9 million rupees a year to run. In Faisalabad and Multan, MediPlus expects a store to make 70 percent of a Lahore store''s sales, and to cost 7 million rupees a year to run.',
 'What do these store figures tell you?',
 'Lahore store profit = 22% of 60m = 13.2m, minus 9m = 4.2m a year. New-city store: sales 42m, gross profit 22% = 9.24m, minus 7m = about 2.2m a year, roughly half a Lahore store. Lower running costs do not make up for lower sales. Strong answers ask how reliable the 70% estimate is.'),
('McKinsey', 'pharmacy_expansion', 3, 'maths',
 'Opening a new store costs 15 million rupees.',
 'How long would it take the 30 new stores to pay back their opening cost?',
 'Total opening cost = 30 x 15m = Rs 450 million. Yearly profit = 30 x 2.24m = Rs 67.2 million. Payback = 450 / 67.2 = about 6.7 years. Strong answers say this is slow for retail and compare it with a Lahore store (15 / 4.2 = about 3.6 years).'),
('McKinsey', 'pharmacy_expansion', 4, 'business_sense',
 'The CEO still wants to grow outside Lahore.',
 'How could MediPlus make new-city stores more profitable?',
 'Ideas: smaller stores with lower rent and fit-out, more high-margin products (own-brand vitamins, personal care), home delivery and online orders, tie-ups with clinics and labs nearby, shared warehouse for the new cities, open in the busiest areas first, lease equipment instead of buying. Strong answers say which ideas raise sales and which cut costs, and which are quickest.'),
('McKinsey', 'pharmacy_expansion', 5, 'synthesis',
 'The CEO asks for your recommendation.',
 'Should MediPlus open the 30 stores? Give your recommendation.',
 'Answer first: do not open all 30 now. A new-city store makes about Rs 2.2 million a year, so the 30 stores take about 6.7 years to pay back Rs 450 million, versus about 3.6 years in Lahore. Pilot 5 smaller stores in the best locations, test whether sales reach the 70% estimate and whether delivery lifts them, then decide on the rest.'),
('BCG', 'online_tutoring', 1, 'structure',
 'Our client is a start-up that wants to launch live online tutoring for O level and A level students in Pakistan.',
 'How would you assess whether this is a good business opportunity?',
 'Good answers cover: market size (students, how many pay for tutoring, how much), customer needs (why students and parents choose a tutor), competition (academies, home tutors, other apps), the start-up''s economics (price, teacher pay, marketing, fixed costs) and risks (internet, trust, quality). Strong answers start with a hypothesis, for example that online can win on convenience and price.'),
('BCG', 'online_tutoring', 2, 'maths',
 'For this case, assume 300,000 students take O level or A level exams in Pakistan each year. 40 percent of them pay for tutoring. They spend 8,000 rupees a month on average, for 10 months of the year.',
 'How big is the paid tutoring market for these students, in rupees per year?',
 'Paying students = 40% of 300,000 = 120,000. Spend per student = 8,000 x 10 = Rs 80,000 a year. Market = 120,000 x 80,000 = Rs 9.6 billion a year. Strong answers state the steps out loud and sense-check the result.'),
('BCG', 'online_tutoring', 3, 'business_sense',
 'Students who use tutoring were asked what they dislike most about it. Travel time to the academy: 35 percent. Cost: 30 percent. Teacher quality: 25 percent. Other: 10 percent. The start-up plans to charge 5,000 rupees a month.',
 'What does this tell you about the opportunity?',
 'Travel time and cost together are 65% of complaints, and online tutoring at Rs 5,000 (about 40% cheaper than 8,000) answers both. Teacher quality (25%) is the risk: the start-up must prove its teachers are good. Strong answers suggest free trial classes, results data or well-known teachers to build trust.'),
('BCG', 'online_tutoring', 4, 'maths',
 'The start-up aims to win 5 percent of the students who pay for tutoring by its second year. Teachers are paid 60 percent of what students pay. Fixed costs are 50 million rupees a year.',
 'What profit would the start-up make in year two?',
 'Students = 5% of 120,000 = 6,000. Revenue = 6,000 x 5,000 x 10 = Rs 300 million. Teacher pay = 60% = Rs 180 million. What is left = Rs 120 million, minus fixed costs of Rs 50 million = Rs 70 million profit. Strong answers note that marketing to win 6,000 students may cost more than planned.'),
('BCG', 'online_tutoring', 5, 'synthesis',
 'The founders are meeting investors tomorrow.',
 'What should they tell the investors?',
 'Answer first: it is an attractive opportunity. The paid tutoring market is about Rs 9.6 billion a year, and 65% of complaints (travel and cost) are what online tutoring fixes. At 5% share in year two the start-up makes about Rs 70 million profit. Main risk: proving teacher quality. Next steps: free trial classes, publish results, start with the biggest cities.'),
('Bain', 'burger_delivery', 1, 'structure',
 'Our client runs 25 burger restaurants in Karachi. Delivery orders through food apps have grown to 40 percent of sales, but profit has fallen. The CEO wonders whether to keep selling through the apps.',
 'How would you approach this question?',
 'Good answers compare the profit of a dine-in order and an app order (commission, packaging, food cost), look at whether app orders are new customers or the same customers switching, check the option of the chain''s own delivery, and consider the brand and reach the apps give. Strong answers say the key is profit per order, not sales.'),
('Bain', 'burger_delivery', 2, 'business_sense',
 'The average order is 2,000 rupees. For a dine-in order, food costs 35 percent of the price and other variable costs 10 percent. For an app order, food costs 35 percent, packaging 5 percent, and the app''s commission 25 percent.',
 'What do these order figures tell you?',
 'Dine-in keeps 55% = Rs 1,100 per order. App order keeps 35% = Rs 700 per order. So each customer who moves from dine-in to the app costs the chain Rs 400 an order. Growing app sales can grow revenue while profit falls. Strong answers ask whether app customers are new or would have come anyway.'),
('Bain', 'burger_delivery', 3, 'maths',
 'The chain sells 1.5 million orders a year, and 40 percent come through the apps. Running its own delivery (riders and a website) would cost 12 percent of order value plus 60 million rupees a year in fixed costs. The chain thinks half of its app customers would switch to its own delivery.',
 'How much would the chain save each year?',
 'App orders = 40% of 1.5m = 600,000. Half switch = 300,000 orders. Saving per order = 25% commission - 12% own cost = 13% of 2,000 = Rs 260. Total = 300,000 x 260 = Rs 78 million, minus Rs 60 million fixed = Rs 18 million a year. Strong answers say the gain is small and depends on half really switching.'),
('Bain', 'burger_delivery', 4, 'business_sense',
 'The chain''s own app has few users so far.',
 'Why might customers not switch to the chain''s own delivery, and what could the chain do about it?',
 'Reasons: habit, apps show many restaurants in one place, app discounts and loyalty points, trust in app delivery times and refunds, one more app to download. Ideas: a lower price or free drink when ordering direct, loyalty points, a simple WhatsApp ordering line, cards in every app order inviting customers to order direct, reliable delivery times. Strong answers also suggest negotiating a lower commission with the apps.'),
('Bain', 'burger_delivery', 5, 'synthesis',
 'The CEO asks what to do.',
 'What should the chain do about the delivery apps?',
 'Answer first: keep the apps for reach, but stop relying on them. An app order makes Rs 700 against Rs 1,100 for dine-in. Own delivery saves only about Rs 18 million a year if half of app customers switch, so first negotiate a lower commission and reward customers who order direct. Next steps: test direct-order offers in a few branches, track how many switch.'),
('Deloitte', 'hospital_waits', 1, 'structure',
 'Our client is a private hospital in Lahore. Patients in its outpatient clinic wait 90 minutes on average, and complaints are rising.',
 'How would you work out why patients wait so long?',
 'Good answers map the patient journey (arrival, registration, waiting, consultation, tests, pharmacy), find where time is lost, compare demand (patients per hour) with capacity (doctors, rooms, staff), and look at scheduling and arrival patterns. Strong answers set a goal, such as an average wait under 30 minutes.'),
('Deloitte', 'hospital_waits', 2, 'business_sense',
 'Average minutes spent at each step: registration 20, waiting to see the doctor 50, consultation 10, pharmacy 10.',
 'What stands out in the patient journey?',
 'Waiting to see the doctor is 50 of the 90 minutes (more than half), while the consultation itself is only 10. Registration (20 minutes) is also slow and easy to fix. Strong answers say the doctor wait points to too few doctors or bunched arrivals, and ask how patients are booked.'),
('Deloitte', 'hospital_waits', 3, 'maths',
 'The clinic sees 600 patients a day. It has 12 doctors, each working 8 hours a day. A consultation takes 10 minutes.',
 'Do the doctors have enough time to see everyone? How many doctors would the clinic need to have 10 percent spare capacity?',
 'Capacity = 12 doctors x 480 minutes / 10 = 576 consultations a day, fewer than 600, so queues build all day. Needed with 10% spare = 600 x 10 x 1.1 / 480 = 13.75, so 14 doctors. Strong answers note that better scheduling may close part of the gap without hiring.'),
('Deloitte', 'hospital_waits', 4, 'business_sense',
 'The hospital can hire at most one more doctor this year.',
 'What else could the hospital do to cut waiting times?',
 'Ideas: appointment slots instead of walk-ins, online or phone registration before arrival, a triage nurse to send simple cases elsewhere, longer hours or a second shift, nurses handling routine follow-ups, SMS to call patients when the doctor is ready, sending medicines home. Strong answers group ideas into cutting demand, raising capacity and smoothing arrivals.'),
('Deloitte', 'hospital_waits', 5, 'synthesis',
 'The hospital''s management board asks for your plan.',
 'What should the hospital do?',
 'Answer first: the clinic is over capacity (576 consultation slots for 600 patients), so waits will grow until that changes. Hire the one extra doctor (13 doctors = 624 slots), move to appointment slots, and register patients online to cut the 20-minute registration step. Next steps: track waits weekly and plan for a 14th doctor if demand grows.'),
('PwC', 'private_label', 1, 'structure',
 'Our client is a Pakistani supermarket chain with 50 stores. It is thinking about launching its own brand for basic groceries such as cooking oil, rice and flour.',
 'How would you decide whether to launch the own brand?',
 'Good answers cover: shoppers (will they trust and buy an own brand, how price-sensitive are they), the economics (price, margin, volume, supplier costs), suppliers (who makes it, quality control), reaction from big brands (promotions, supply terms) and the brand''s effect on the chain''s image. Strong answers say the decision rests on profit per pack and how many shoppers switch.'),
('PwC', 'private_label', 2, 'business_sense',
 'A 5-litre pack of branded cooking oil sells for 3,000 rupees, and the supermarket keeps a 10 percent margin. The own-brand pack would sell for 15 percent less, and the supermarket would keep a 25 percent margin.',
 'What stands out in the price and margin figures?',
 'Branded pack profit = 10% of 3,000 = Rs 300. Own-brand price = 2,550, profit = 25% of 2,550 = about Rs 638. So the own brand makes more than twice the profit per pack while being cheaper for shoppers. Strong answers ask whether the quality will be good enough for shoppers to switch.'),
('PwC', 'private_label', 3, 'maths',
 'The chain sells 2 million packs of cooking oil a year. It expects 30 percent of these sales to move to the own brand.',
 'How much extra profit would the own brand bring each year?',
 'Packs switching = 30% of 2m = 600,000. Extra profit per pack = 637.5 - 300 = Rs 337.5. Total = 600,000 x 337.5 = about Rs 202 million a year. Strong answers note this is before launch and marketing costs, and that some shoppers might leave if they dislike the change.'),
('PwC', 'private_label', 4, 'business_sense',
 'Some of the chain''s managers are worried.',
 'What could go wrong, and how would you manage it?',
 'Risks: quality problems that hurt the chain''s name, big brands cutting promotions or supply terms, shoppers seeing the own brand as cheap, a supplier failing to deliver, too much stock. Ways to manage: strict quality testing, start with a few products, keep popular brands on the shelf, choose two suppliers, clear packaging and pricing. Strong answers rank the risks.'),
('PwC', 'private_label', 5, 'synthesis',
 'The chain''s CEO asks for your recommendation.',
 'Should the chain launch its own brand?',
 'Answer first: yes, starting with cooking oil. Each own-brand pack makes about Rs 638 against Rs 300 for a branded pack, and if 30% of sales switch the chain gains about Rs 202 million a year. Main risks: quality and brand reaction. Next steps: choose and test a supplier, launch in a few stores, then add rice and flour.'),
('EY', 'cold_storage', 1, 'structure',
 'Our client is an investment firm. It is thinking about buying a company that runs cold storage warehouses for fruit and vegetables in Punjab.',
 'What would you want to check before the client buys the company?',
 'Good answers cover: the market (demand for cold storage, growth in fruit and vegetable production and exports, competition), the company (capacity, how full it is through the year, prices, customers, condition of equipment, power costs), the financials (revenue, profit, debt) and the price. Strong answers say how full the warehouses are is the key driver of value.'),
('EY', 'cold_storage', 2, 'business_sense',
 'The company can store 40,000 tonnes. Average share of space used: January to April 85 percent, May to August 45 percent, September to December 70 percent.',
 'What stands out in how full the warehouses are?',
 'Strong seasonality: the warehouses are nearly full after the winter harvest but less than half full in summer. Average use over the year = (85 + 45 + 70) / 3 = about 67%. The summer gap is the big opportunity. Strong answers ask what other products could fill summer space.'),
('EY', 'cold_storage', 3, 'maths',
 'The company charges 1,500 rupees per tonne per month.',
 'What is its yearly revenue now? How much would revenue rise if summer use went from 45 to 65 percent?',
 'Revenue = 40,000 x 1,500 x 4 months x (0.85 + 0.45 + 0.70) = 40,000 x 1,500 x 4 x 2.0 = Rs 480 million a year. Raising summer use by 20 points adds 40,000 x 0.20 x 1,500 x 4 = Rs 48 million, a 10% rise. Strong answers say how the extra space would be sold.'),
('EY', 'cold_storage', 4, 'business_sense',
 'The company has always stored only potatoes, fruit and vegetables.',
 'How could the company fill its warehouses in summer?',
 'Ideas: store other products (dairy, frozen foods, ice cream, medicines that need cold storage), offer lower summer prices, sign year-round contracts with exporters and supermarkets, add services such as fruit ripening, sorting and packing, rent space to food delivery companies. Strong answers say which ideas need new equipment or licences.'),
('EY', 'cold_storage', 5, 'synthesis',
 'The investment committee meets tomorrow.',
 'Should the client buy the company? Give your recommendation.',
 'Answer first: yes, if the price reflects today''s revenue of about Rs 480 million, with summer as the upside. Use is about 67% over the year, and lifting summer use from 45% to 65% would add about Rs 48 million (10%). Main risks: power costs, equipment condition, finding summer customers. Next steps: check equipment and contracts, test demand from dairy and frozen food firms.'),
('KPMG', 'university_dropouts', 1, 'structure',
 'Our client is a private university in Islamabad. 18 percent of its first-year students leave before their second year.',
 'How would you find out why students are leaving, and what to do about it?',
 'Good answers look at who leaves (by programme, background, grades, how they pay fees), when they leave, why (money, academic difficulty, transfers, personal reasons), what it costs the university, and what support exists now. Strong answers propose an exit survey and a comparison of students who stay and leave.'),
('KPMG', 'university_dropouts', 2, 'business_sense',
 'Students who left were asked for their main reason. Fees and money: 40 percent. Found the course too hard: 25 percent. Moved to another university: 20 percent. Personal reasons: 15 percent.',
 'What do the survey results tell you?',
 'Money is the biggest reason (40%) and is partly fixable through instalments, scholarships or part-time campus jobs. Academic difficulty (25%) points to more support in the first year. Transfers (20%) need a closer look: why do students prefer other universities? Personal reasons (15%) are hardest to influence.'),
('KPMG', 'university_dropouts', 3, 'maths',
 'The university takes in 2,000 first-year students a year. The fee is 600,000 rupees a year, and a student who stays pays for three more years. A support programme (fee instalments plus tutoring) would cost 40 million rupees a year and halve the number of students who leave.',
 'Is the support programme worth it?',
 'Students leaving = 18% of 2,000 = 360. Halving keeps 180 students. Each pays 3 x 600,000 = Rs 1.8 million more. Value = 180 x 1.8m = Rs 324 million of future fees from each year''s intake, against Rs 40 million a year. Clearly worth it. Strong answers note that tutoring also helps students who would have stayed.'),
('KPMG', 'university_dropouts', 4, 'business_sense',
 'The university has never tracked students at risk of leaving.',
 'How could the university spot students who might leave, and help them earlier?',
 'Ideas: watch attendance and early test results, flag students who fall behind on fees, assign each first-year a mentor or senior student buddy, run a proper orientation, offer study skills and tutoring sessions, hold a check-in meeting mid-semester. Strong answers explain how each sign would trigger a specific kind of help.'),
('KPMG', 'university_dropouts', 5, 'synthesis',
 'The vice-chancellor wants your recommendation.',
 'What should the university do?',
 'Answer first: launch the support programme now. Money and academic difficulty explain 65% of leavers. Halving dropouts keeps 180 students a year, worth about Rs 324 million in future fees, against Rs 40 million a year. Next steps: offer fee instalments and first-year tutoring, set up early warnings on attendance and fees, and study why 20% move to other universities.');

insert into public.interview_preset_questions
  (preset_id, position, fixed, type, framework_key, case_key, exhibit, text, source)
select p.id, c.position, true, 'case', c.framework_key, c.case_key, c.exhibit, c.text,
       'written by the team (case figures are not market data)'
from case_parts2 c
join public.interview_presets p on p.company = c.company and p.round = 'case_discussion' and p.function_key = 'all'
on conflict (preset_id, text) do update set
  position = excluded.position, framework_key = excluded.framework_key,
  case_key = excluded.case_key, exhibit = excluded.exhibit;

insert into public.interview_preset_question_notes (question_id, notes)
select qq.id, c.notes
from case_parts2 c
join public.interview_presets p on p.company = c.company and p.round = 'case_discussion' and p.function_key = 'all'
join public.interview_preset_questions qq on qq.preset_id = p.id and qq.text = c.text
on conflict (question_id) do update set notes = excluded.notes, updated_at = now();

-- ---------------------------------------------------------------------
-- 4. EY: official source found
-- ---------------------------------------------------------------------
update public.interview_presets set
  sources = case when 'https://www.ey.com/content/dam/ey-unified-site/ey-com/en-us/careers/documents/ey-interview-tips.pdf' = any(sources)
                 then sources
                 else array_append(sources, 'https://www.ey.com/content/dam/ey-unified-site/ey-com/en-us/careers/documents/ey-interview-tips.pdf') end,
  notes = 'Format: EY''s official interview tips (US) say interviews are behavioural, a case study, or both, by video, 30 to 45 minutes, with the case a sample business scenario discussed with the interviewer. Prep guides report EY-Parthenon cases are candidate-led; we run them interviewer-led for voice. Timing is our default. The cases are written by the team.',
  checked_on = '2026-12-09'
where company = 'EY' and round = 'case_discussion' and function_key = 'all';

-- ---------------------------------------------------------------------
-- 5. CHECKS: any failure stops the script and nothing above is saved
-- ---------------------------------------------------------------------
do $$
declare
  n int;
begin
  -- every FMCG preset now has at least 3 more questions than it asks
  select count(*) into n from (
    select p.id from public.interview_presets p
    left join public.interview_preset_questions qq on qq.preset_id = p.id
    where p.function_key = 'all' and p.rubric = 'standard'
    group by p.id, p.question_count
    having count(qq.id) < p.question_count + 3) short;
  if n > 0 then raise exception '% FMCG preset(s) have fewer than 3 spare questions', n; end if;

  -- every consulting preset has at least 2 complete cases
  select count(*) into n from (
    select p.id from public.interview_presets p
    where p.rubric = 'case' and p.function_key = 'all'
      and (select count(distinct case_key) from public.interview_preset_questions qq where qq.preset_id = p.id) < 2) few;
  if n > 0 then raise exception '% case preset(s) have fewer than 2 cases', n; end if;

  -- every case has parts 1 to 5, each with an exhibit and grader notes
  select count(*) into n from (
    select qq.preset_id, qq.case_key
    from public.interview_preset_questions qq
    join public.interview_presets p on p.id = qq.preset_id and p.rubric = 'case'
    left join public.interview_preset_question_notes nt on nt.question_id = qq.id
    group by qq.preset_id, qq.case_key
    having count(*) <> 5
        or array_agg(qq.position order by qq.position) <> array[1,2,3,4,5]
        or count(qq.exhibit) <> 5
        or count(nt.question_id) <> 5) bad;
  if n > 0 then raise exception '% case(s) are missing a part, an exhibit or grader notes', n; end if;

  -- every question that names a behaviour names one its preset has
  select count(*) into n
  from public.interview_preset_questions qq join public.interview_presets p on p.id = qq.preset_id
  where qq.framework_key is not null
    and not exists (select 1 from jsonb_array_elements(p.framework) f where f->>'key' = qq.framework_key);
  if n > 0 then raise exception '% question(s) name a behaviour their preset does not have', n; end if;

  -- all 12 tags landed
  select count(*) into n from public.interview_preset_questions qq
  join public.interview_presets p on p.id = qq.preset_id
  where p.company in ('Unilever','Nestlé') and qq.type <> 'motivation' and qq.framework_key is null;
  if n > 0 then raise exception '% Unilever or Nestle question(s) still have no behaviour', n; end if;
end $$;

commit;

-- ---------------------------------------------------------------------
-- 6. LOOK AT THE RESULT (optional, read-only)
-- ---------------------------------------------------------------------
-- select company, round, rubric, question_count as asks,
--   (select count(*) from public.interview_preset_questions qq where qq.preset_id = p.id) as in_bank,
--   (select count(distinct case_key) from public.interview_preset_questions qq where qq.preset_id = p.id) as cases
-- from public.interview_presets p order by rubric desc, company, round;
