# interview-questions: test results

Native n8n nodes only (no Code nodes). Run in a real local n8n (2.49.8) with `cc-auth-and-limits` and `interview-grading` imported, against a fake Supabase (`fake_supabase.py`). Questions checked against `docs/content/interview_question_bank.psv` (Wasit's 100-question bank) and, for company rounds, sample presets in the shape of `supabase/13_interview_presets.sql`. Run on 2026-12-09 12:24 PKT.

**34 of 34 passed.**

| # | Case | Expected | Result | What we saw |
|---|---|---|---|---|
| 1 | Signed out (no token) | 401 not_signed_in | ✅ Pass | 401 {'ok': False, 'code': 'not_signed_in'} |
| 2 | Bad token | 401 not_signed_in | ✅ Pass | 401 {'ok': False, 'code': 'not_signed_in'} |
| 3 | Free plan | limit_reached, limit 0, logged limit_reached | ✅ Pass | {'ok': False, 'code': 'limit_reached', 'retryable': False, 'used': 0, 'limit': 0}; ai_runs limit_reached rows: 1; sessions: 0 |
| 4 | Premium, 5 of 5 voice interviews used (limit read from plan_limits, interview-voice) | limit_reached, used 5, limit 5, no session created | ✅ Pass | {'ok': False, 'code': 'limit_reached', 'retryable': False, 'used': 5, 'limit': 5}; sessions 0 |
| 4b | Premium, 4 of 5 voice used (and 30 old typed sessions) | allowed: only interview-voice counts | ✅ Pass | 200 ok=True |
| 4c | plan_limits changed to 10 for Premium: 9 used, then 10 used | allowed, then limit_reached with limit 10 (follows the table) | ✅ Pass | True; {'ok': False, 'code': 'limit_reached', 'retryable': False, 'used': 10, 'limit': 10} |
| 5 | Premium, marketing, 5 questions | ok, session_id, 5 bank questions (3 marketing + 2 general), types in order; session row in_progress | ✅ Pass | 200; ids ['IQ-031', 'IQ-006', 'IQ-030', 'IQ-012', 'IQ-035']; session in_progress, track marketing; 0.3s |
| 6 | Allowance row | one ai_runs success, workflow interview-voice, 0 tokens | ✅ Pass | [('interview-voice', 'success', 'question-bank', 0)] |
| 7 | question_count 2 | bad_input, logged refused, no session | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; new ai_runs: ['refused:question_count must be a whole number from 3 to 10'] |
| 8 | question_count 11 | bad_input, logged refused, no session | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; new ai_runs: ['refused:question_count must be a whole number from 3 to 10'] |
| 9 | seconds_per_answer 30 | bad_input, logged refused, no session | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; new ai_runs: ['refused:seconds_per_answer must be a whole number from 60 to 300'] |
| 10 | Unknown track_key | bad_input, logged refused, no session | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; new ai_runs: ['refused:track_key is not one of the 10 tracks'] |
| 11 | No role and no application | bad_input, logged refused, no session | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; new ai_runs: ['refused:role_title or application_id is needed'] |
| 12 | application_id not a uuid | bad_input, logged refused, no session | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; new ai_runs: ['refused:application_id is not a uuid'] |
| 13 | Another student's application | bad_input, logged refused, no session | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; new ai_runs: ['refused:application not found for this student'] |
| 14 | Own application, no role title, no track | ok; role from the application; track guessed from it (marketing: 'Brand') and saved on the session | ✅ Pass | role 'Sample Brand Management Trainee at Sample Foods', session track_key 'marketing', tracks ['general', 'marketing', 'marketing'] |
| 15 | No track, role 'Junior Data Analyst at Sample Bank' | 2 data + 2 general (data wins over bank); session track_key saved as 'data' | ✅ Pass | ['IQ-007:general', 'IQ-054:data', 'IQ-057:data', 'IQ-018:general']; session track_key 'data' |
| 16 | No track, role 'Sample Graduate Programme' (no track words) | all general; session track_key null (not '' or 'null') | ✅ Pass | ['IQ-006', 'IQ-004', 'IQ-015']; session track_key None |
| 16b | No track, role 'Software Engineer Trainee' | 2 tech + 1 general | ✅ Pass | ['IQ-048:tech', 'IQ-051:tech', 'IQ-017:general'] |
| 17 | Finance, 10 questions (the most) | 10 different: 5 finance + 5 general, every type used | ✅ Pass | types {'motivational': 2, 'behavioural': 4, 'technical_light': 2, 'curveball': 2} |
| 18 | Student already saw 5 of the 8 marketing questions | 5 starts, 3 marketing each, never a seen one | ✅ Pass | seen questions picked again: 0 |
| 19 | Database refuses the session insert | ai_unavailable (retryable), logged failed, nothing counted | ✅ Pass | {'ok': False, 'code': 'ai_unavailable', 'retryable': True}; [('failed', 'Create session: Service unavailable - try again la')] |
| P1 | Reckitt video interview (live preset, 4 questions) | ok; the 2 fixed questions first in position order, then 2 of the preset's other questions; session has preset_id, the preset's 4 x 120 s, fluency off, role from the preset | ✅ Pass | questions ['Why Reckitt, and why this function?', 'Walk me through one Reckitt brand you would like to work on.', 'Tell me about a time you delivered something important under a tight deadline.', 'Tell me about a time you made a decision without all the information you wanted.']; session preset bbbbbbbb-0000-4000-8000-000000000001, 4 x 120s, fluency False |
| P2 | Nestlé final (needs 6, the preset has only 2) | the 2 preset questions first, then 4 general questions from the bank (no model), no repeats | ✅ Pass | 6 questions; from the bank: ['IQ-010', 'IQ-014', 'IQ-018', 'IQ-019'] |
| P3 | Reckitt again after answering one of its questions | 4 starts: the seen question never comes back while unseen ones remain | ✅ Pass | [['Tell me about a time you delivered something important under a tight deadline.', 'Tell me about a time you made a decision without all the information you wanted.'], ['Tell me about a time you made a decision without all the information you wanted.', 'Tell me about a time you gave someone direct feedback they did not want to hear.'], ['Tell me about a time you delivered something important under a tight deadline.', 'Tell me about a time you gave someone direct feedback they did not want to hear.'], ['Tell me about a time you delivered something important under a tight deadline.', 'Tell me about a time you gave someone direct feedback they did not want to hear.']] |
| P4 | Draft preset (Unilever), student is not an admin | bad_input, logged refused, no session | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; [('refused', 'preset not found, or a draft and not an admin')] |
| P5 | Draft preset, admin account | ok (admins test drafts), Unilever's fixed question first, 150 s | ✅ Pass | True Why do you want to join the Unilever Future Leaders Programme? 150 |
| P6 | Unknown preset id / preset_id not a uuid | bad_input both times, no session | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; {'ok': False, 'code': 'bad_input', 'retryable': False} |
| C1 | McKinsey case interview (rubric case, 2 cases in the bank) | ok; ONE case's 5 parts in position order, each with its exhibit read first; session 5 x 240 s | ✅ Pass | case SunPak solar: ['SunPak solar question for part 1?', 'SunPak solar question for part 2?', 'SunPak solar question for part 3?', 'SunPak solar question for part 4?', 'SunPak solar question for part 5?']; 5 parts x 240 s |
| C2 | Same preset after doing the SunPak solar case | the other case comes next (3 starts) | ✅ Pass | ['Metro bus case', 'Metro bus case', 'Metro bus case'] |
| P7 | Any role (no preset_id), fluency not sent | works as before: bank questions, preset_id null, fluency_feedback true by default | ✅ Pass | preset None, fluency True |
| P8 | fluency_feedback not true/false | bad_input | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False} |
| 20 | Browser from the live site / from another site | allowed / not allowed | ✅ Pass | live: https://careercoach-pk.vercel.app; other: https://careercoach-pk.vercel.app |
| 21 | Full run: start 3 questions, answer all 3 with interview-grading | each graded; last one done with a summary; session completed | ✅ Pass | scores [7.5, 7.5, 7.5], done [False, False, True], session completed 7.5 |
