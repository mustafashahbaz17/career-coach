| # | Case | Expected | Result | What we saw |
|---|---|---|---|---|
| 1 | Good request, Premium | `ok:true` with score, feedback, rubric_scores; `ai_runs` success with tokens and cost; `interview_answers` row | ✅ Pass | HTTP 200, score 7.5, rubric {'structure': 4, 'relevance': 4, 'evidence': 3, 'communication': 4}, band average; ai_runs success: 850 in / 180 out tokens, $0.000236 = PKR 0.07; answer row saved |
| 2 | No token | HTTP 401 `not_signed_in` | ✅ Pass | HTTP 401 {'ok': False, 'code': 'not_signed_in'} |
| 2b | Wrong / expired token | HTTP 401 `not_signed_in` | ✅ Pass | HTTP 401 {'ok': False, 'code': 'not_signed_in'} |
| 3 | Bad or empty input | `bad_input`, logged as `refused` | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; ai_runs: refused (session_id missing or not a uuid; question_index must be 0 to 14; question missing or too long) |
| 4 | Free plan on a Premium feature | `limit_reached` with `used` and `limit` (limit 0) | ✅ Pass | {'ok': False, 'code': 'limit_reached', 'retryable': False, 'used': 0, 'limit': 0}; ai_runs: limit_reached |
| 4b | Premium at the monthly limit, mid-session | Still graded: grading doesn't use up the allowance (starting a session does) | ✅ Pass | HTTP 200, ok True, score 7.5 |
| 5 | AI fails (model down) | `ai_unavailable`; a `failed` `ai_runs` row with the user id | ✅ Pass | {'ok': False, 'code': 'ai_unavailable', 'retryable': True}; failed row user_id 11111111-1111-4111-8111-111111111111, message: Ask the model (retry): The service was not able to process your reques; nothing saved |
| 5b | AI answers with nonsense twice | One retry, then `ai_unavailable` and a `failed` row | ✅ Pass | {'ok': False, 'code': 'ai_unavailable', 'retryable': True}; failed row: ['Read grade (retry): Parsing failed'] |
| 5c | AI fails on the first try only | The retry rescues it: `ok:true`, one `success` row | ✅ Pass | ok True, score 7.5; ai_runs: ['success'] |
| 6 | AI invents something | Check answer rejects the invented quote; the retry works | ✅ Pass | 1st reply quoted 'I managed a team of fifty engineers at Google' (not in the answer) → rejected; retry told why → ok, score 7.5; tokens of both tries logged (1700 in) |
| 7 | Two different users | Neither can see or change the other's session | ✅ Pass | Student B answering A's session → bad_input; B abandoning A's session → bad_input; A's session still in_progress with 2 answers; no AI call made |
| 8 | Guardrails: what reaches the model | Gender, nationality and birth year never reach the model | ✅ Pass | Only the role title, question number, question, time used and the answer (plus earlier questions/scores on the last question). The profile isn't read at all; gender 'female', nationality and birth year 2003 seeded on the profile appear in none of the 10 prompts |
| 9 | Empty answer (time ran out) | Every criterion 1 → 4/20 = 2.0, weak; still saved | ✅ Pass | score 2, band weak, rubric {'structure': 1, 'relevance': 1, 'evidence': 1, 'communication': 1}, feedback: No answer was given. Next time start with one sentence about |
| 10 | Off-topic answer | Low relevance, feedback still cites the answer | ✅ Pass | relevance 1, feedback quotes the answer |
| 11 | Grade cites the answer | Feedback quotes the student's own words | ✅ Pass | Case 1 feedback quotes 'I am a final year' from the answer; Check answer refuses any quote not in the answer (case 6) |
| 11b | Model leaves the quote out of its feedback (seen live on 8 Dec) | The quote is put in front of the feedback, in the reply and the saved row | ✅ Pass | feedback: You said "In our society I split". You gave a clear answer with a specific result. Next ti |
| 12 | Same answer sent twice (page retried) | Returns the saved grade; no second AI run, no duplicate row | ✅ Pass | returned saved score 7.5; AI calls +0; answer rows +0 |
| 13 | Last question | Summary returned; session completed with overall score and summary saved as JSON | ✅ Pass | done True, summary {'strengths': ['Clear and polite answers'], 'improve': ['Add measurable results'], 'next_steps': ['Practise two STAR stories'], 'overall_score': 7.5}; session completed, overall_score 7.5 (average of the 3 answers), summary stored as an object |
| 13b | Repeat of the last answer after completion | Returns the saved grade and summary | ✅ Pass | ok True, done True |
| 14 | Answer after the session is completed | `bad_input` | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False} |
| 15 | End session early (abandon), twice | `{ok:true}`; session abandoned; second call harmless | ✅ Pass | {'ok': True}, status abandoned, second call {'ok': True} |
| 16 | Answer after abandoning | `bad_input` | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False} |
| 17 | Answer over 4,000 characters | `bad_input` | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False} |
