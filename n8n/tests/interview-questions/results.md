# interview-questions: test results

Native n8n nodes only (no Code nodes). Run in a real local n8n (2.49.8) with `cc-auth-and-limits` and `interview-grading` imported, against a fake Supabase (`fake_supabase.py`). Questions checked against `docs/content/interview_question_bank.psv` (Wasit's 100-question bank). Run on 2026-12-08 22:04 PKT.

**24 of 24 passed.**

| # | Case | Expected | Result | What we saw |
|---|---|---|---|---|
| 1 | Signed out (no token) | 401 not_signed_in | ✅ Pass | 401 {'ok': False, 'code': 'not_signed_in'} |
| 2 | Bad token | 401 not_signed_in | ✅ Pass | 401 {'ok': False, 'code': 'not_signed_in'} |
| 3 | Free plan | limit_reached, limit 0, logged limit_reached | ✅ Pass | {'ok': False, 'code': 'limit_reached', 'retryable': False, 'used': 0, 'limit': 0}; ai_runs limit_reached rows: 1; sessions: 0 |
| 4 | Premium, 30 of 30 sessions used (limit read from plan_limits) | limit_reached, used 30, limit 30 | ✅ Pass | {'ok': False, 'code': 'limit_reached', 'retryable': False, 'used': 30, 'limit': 30} |
| 4b | Premium, 29 of 30 used | allowed (ok), so no fixed limit of 10 | ✅ Pass | 200 ok=True |
| 4c | plan_limits changed to 5 for Premium, 5 used | limit_reached, limit 5 (follows the table) | ✅ Pass | {'ok': False, 'code': 'limit_reached', 'retryable': False, 'used': 5, 'limit': 5} |
| 5 | Premium, marketing, 5 questions | ok, session_id, 5 bank questions (3 marketing + 2 general), types in order; session row in_progress | ✅ Pass | 200; ids ['IQ-032', 'IQ-030', 'IQ-003', 'IQ-036', 'IQ-020']; session in_progress, track marketing; 0.4s |
| 6 | Allowance row | one ai_runs success, workflow interview-session, 0 tokens | ✅ Pass | [('interview-session', 'success', 'question-bank', 0)] |
| 7 | question_count 2 | bad_input, logged refused, no session | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; new ai_runs: ['refused:question_count must be a whole number from 3 to 10'] |
| 8 | question_count 11 | bad_input, logged refused, no session | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; new ai_runs: ['refused:question_count must be a whole number from 3 to 10'] |
| 9 | seconds_per_answer 30 | bad_input, logged refused, no session | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; new ai_runs: ['refused:seconds_per_answer must be a whole number from 60 to 300'] |
| 10 | Unknown track_key | bad_input, logged refused, no session | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; new ai_runs: ['refused:track_key is not one of the 10 tracks'] |
| 11 | No role and no application | bad_input, logged refused, no session | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; new ai_runs: ['refused:role_title or application_id is needed'] |
| 12 | application_id not a uuid | bad_input, logged refused, no session | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; new ai_runs: ['refused:application_id is not a uuid'] |
| 13 | Another student's application | bad_input, logged refused, no session | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; new ai_runs: ['refused:application not found for this student'] |
| 14 | Own application, no role title, no track | ok; role from the application; track guessed from it (marketing: 'Brand') and saved on the session | ✅ Pass | role 'Sample Brand Management Trainee at Sample Foods', session track_key 'marketing', tracks ['marketing', 'marketing', 'general'] |
| 15 | No track, role 'Junior Data Analyst at Sample Bank' | 2 data + 2 general (data wins over bank); session track_key saved as 'data' | ✅ Pass | ['IQ-056:data', 'IQ-003:general', 'IQ-058:data', 'IQ-014:general']; session track_key 'data' |
| 16 | No track, role 'Sample Graduate Programme' (no track words) | all general; session track_key null (not '' or 'null') | ✅ Pass | ['IQ-007', 'IQ-012', 'IQ-018']; session track_key None |
| 16b | No track, role 'Software Engineer Trainee' | 2 tech + 1 general | ✅ Pass | ['IQ-047:tech', 'IQ-049:tech', 'IQ-019:general'] |
| 17 | Finance, 10 questions (the most) | 10 different: 5 finance + 5 general, every type used | ✅ Pass | types {'motivational': 3, 'behavioural': 3, 'technical_light': 2, 'curveball': 2} |
| 18 | Student already saw 5 of the 8 marketing questions | 5 starts, 3 marketing each, never a seen one | ✅ Pass | seen questions picked again: 0 |
| 19 | Database refuses the session insert | ai_unavailable (retryable), logged failed, nothing counted | ✅ Pass | {'ok': False, 'code': 'ai_unavailable', 'retryable': True}; [('failed', 'Create session: Service unavailable - try again la')] |
| 20 | Browser from the live site / from another site | allowed / not allowed | ✅ Pass | live: https://careercoach-pk.vercel.app; other: https://careercoach-pk.vercel.app |
| 21 | Full run: start 3 questions, answer all 3 with interview-grading | each graded; last one done with a summary; session completed | ✅ Pass | scores [7.5, 7.5, 7.5], done [False, False, True], session completed 7.5 |
