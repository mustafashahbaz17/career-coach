# interview-questions: test results

Run in a real local n8n (2.49.8) with `cc-auth-and-limits` and `interview-grading` imported, against a fake Supabase (`fake_supabase.py`). Questions checked against `docs/content/interview_question_bank.psv` (Wasit's 100-question bank). Run on 2026-12-08 12:07 PKT.

**22 of 22 passed.**

| # | Case | Expected | Result | What we saw |
|---|---|---|---|---|
| 1 | Signed out (no token) | 401 not_signed_in | ✅ Pass | 401 {'ok': False, 'code': 'not_signed_in'} |
| 2 | Bad token | 401 not_signed_in | ✅ Pass | 401 {'ok': False, 'code': 'not_signed_in'} |
| 3 | Free plan | limit_reached, limit 0, logged limit_reached | ✅ Pass | {'ok': False, 'code': 'limit_reached', 'retryable': False, 'used': 0, 'limit': 0}; ai_runs limit_reached rows: 1; sessions: 0 |
| 4 | Premium, 10 of 10 sessions used this month | limit_reached, used 10, limit 10 | ✅ Pass | {'ok': False, 'code': 'limit_reached', 'retryable': False, 'used': 10, 'limit': 10} |
| 5 | Premium, marketing, 5 questions | ok, session_id, 5 bank questions (3 marketing + 2 general), types in order; session row in_progress | ✅ Pass | 200; ids ['IQ-008', 'IQ-030', 'IQ-003', 'IQ-033', 'IQ-036']; session in_progress, track marketing; 0.2s |
| 6 | Allowance row | one ai_runs success, workflow interview-session, 0 tokens | ✅ Pass | [('interview-session', 'success', 'question-bank', 0)] |
| 7 | question_count 2 | bad_input, logged refused, no session | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; new ai_runs: ['refused:question_count must be a whole number from 3 to 10'] |
| 8 | question_count 11 | bad_input, logged refused, no session | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; new ai_runs: ['refused:question_count must be a whole number from 3 to 10'] |
| 9 | seconds_per_answer 30 | bad_input, logged refused, no session | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; new ai_runs: ['refused:seconds_per_answer must be a whole number from 60 to 300'] |
| 10 | Unknown track_key | bad_input, logged refused, no session | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; new ai_runs: ['refused:track_key is not one of the 10 tracks'] |
| 11 | No role and no application | bad_input, logged refused, no session | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; new ai_runs: ['refused:role_title or application_id is needed'] |
| 12 | application_id not a uuid | bad_input, logged refused, no session | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; new ai_runs: ['refused:application_id is not a uuid'] |
| 13 | Another student's application | bad_input, logged refused, no session | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; new ai_runs: ['refused:application not found for this student'] |
| 14 | Own application, no role title, no track | ok; role from the application; track guessed from it (marketing: 'Brand') | ✅ Pass | role 'Sample Brand Management Trainee at Sample Foods', tracks ['marketing', 'marketing', 'general'] |
| 15 | No track, role 'Junior Data Analyst at Sample Bank' | 2 data + 2 general (data wins over bank) | ✅ Pass | ['IQ-054:data', 'IQ-058:data', 'IQ-011:general', 'IQ-018:general'] |
| 16 | No track, role 'Sample Graduate Programme' (no track words) | all general | ✅ Pass | ['IQ-001', 'IQ-015', 'IQ-018'] |
| 16b | No track, role 'Software Engineer Trainee' | 2 tech + 1 general | ✅ Pass | ['IQ-006:general', 'IQ-049:tech', 'IQ-052:tech'] |
| 17 | Finance, 10 questions (the most) | 10 different: 5 finance + 5 general, every type used | ✅ Pass | types {'motivational': 2, 'behavioural': 3, 'technical_light': 3, 'curveball': 2} |
| 18 | Student already saw 5 of the 8 marketing questions | 5 starts, 3 marketing each, never a seen one | ✅ Pass | seen questions picked again: 0 |
| 19 | Database refuses the session insert | ai_unavailable (retryable), logged failed, nothing counted | ✅ Pass | {'ok': False, 'code': 'ai_unavailable', 'retryable': True}; [('failed', 'Create session: Service unavailable - try again la')] |
| 20 | Browser from the live site / from another site | allowed / not allowed | ✅ Pass | live: https://careercoach-pk.vercel.app; other: https://careercoach-pk.vercel.app |
| 21 | Full run: start 3 questions, answer all 3 with interview-grading | each graded; last one done with a summary; session completed | ✅ Pass | scores [7.5, 7.5, 7.5], done [False, False, True], session completed 7.5 |
