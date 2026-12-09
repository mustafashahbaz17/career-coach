# interview-grading (Premium, voice): package for publishing

Builder: Mustafa. Workflow file: `n8n/interview-grading.json`. Contract: `docs/proposed_contracts.md` §4b.
Pairs with Wasit's `interview-questions` (§4a), which starts the session and returns its questions.

## What changed on 9 Dec (re-import this file): Eliza's brief "Voice interview changes"

Started from the 8 Dec version (no Code nodes, feedback quotes the student). Still native nodes only.

1. **3 raters.** The grading prompt goes to the model 3 times, one item per rater ("You are rater 1 of 3").
   Each reply gets the same checks as before. **At least 2 must pass**; otherwise one more round of 3, told
   why, then `ai_unavailable`. All three are saved in `interview_answers.rater_scores`.
2. **Combined.**
   - The answer's score is the **median** of the valid raters (with only 2, their average). Each rubric
     criterion is a median too.
   - A behaviour counts as shown when **2 of the raters** say so: strong if 2 say strong, some if 2 say strong
     or some, otherwise not shown. Three different ratings give some.
   - **Disagreement** is flagged (in `delivery.disagreement`) when the highest and lowest scores are 2 or more
     apart out of 10.
   - Feedback and the tip come from the rater whose score is **closest to the average**.
3. **Company framework.**
   - With a preset session, the framework from `interview_presets.framework` is listed in the prompt.
   - Each rater rates every behaviour strong, some or not_shown.
   - The combined result goes to `interview_answers.framework_scores` (null for "Any role").
4. **Delivery** (no AI), saved in `interview_answers.delivery`:
   - `words`, `seconds_used`, `wpm` = words ÷ (seconds_taken ÷ 60) (null when no time was sent, never Infinity);
   - `within_time` against the session's `seconds_per_answer`;
   - `fillers` and `fillers_per_100_words`;
   - `disagreement` and `raters`.
5. **Fluency.**
   - Fillers counted: um, uh, er, hmm only. "like" isn't counted, because it is an ordinary word.
   - The count is kept for our records and never shown.
   - When the session's `fluency_feedback` is on and fillers are frequent (3 or more, and at least 3 per 100
     words), one reminder is added to the feedback: "Try pausing for a second instead of saying “umm”…".
   - The raters are told never to comment on fillers, pauses, pace or accent. So with the switch off, nothing
     about fillers appears.
6. **Report on the last answer:** `interview_sessions.report` (shape below). The website shows it and builds the
   PDF from it.
7. **Tokens:** one `ai_runs` row **per rater call** (3, or up to 6 with the retry round), each with its own tokens
   and cost. A rejected rater's row is `failed` with the reason.

The reply to the page is unchanged: `{ok, score, feedback, rubric_scores, band, summary, done}`. The page reads
the report from `interview_sessions.report` after the last answer.

### Consulting case parts (`15_consulting_case_presets.sql`)

When the session's preset has `rubric = case`:
- **Scoring:** answers are scored on the **case rubric**: structure, maths, business_sense and synthesis, 1 to 5
  each. The total out of 20 becomes the score out of 10, as today. `rubric_scores` uses those four keys.
- **Grader notes:**
  - The workflow finds the part being answered: the preset question whose text, and exhibit, are in the question
    sent.
  - It reads that part's notes from `interview_preset_question_notes` with the service key (students can't read
    them) and gives them to the raters.
  - The raters judge against the notes and are told never to quote or reveal them. Only that part's notes are
    sent.
- **Behaviours for the report** come from the rubric itself, not a separate rating. A combined score of 4 to 5 is
  strong, 3 is some, and 1 to 2 is not shown. They are saved in `framework_scores` with the preset's names
  (Structure, Maths, Business sense, Synthesis).
- **In the report,** each answer's question is shown without its exhibit.
- Tests K1 to K4.

### The report (`interview_sessions.report`, version 1)

```json
{"version": 1, "band": "Ready | Nearly there | Needs practice", "overall_score": 7.5,
 "headline": "one sentence", "role_title": "...", "company": "Reckitt or null", "programme": "... or null", "round_label": "... or null",
 "behaviours": [{"key": "own", "name": "Own", "rating": "strong | some | not_shown"}],
 "delivery": {"avg_wpm": 138, "on_time": 3, "answers": 3, "note": "A steady, easy-to-follow pace. Every answer finished in time."},
 "fluency_tip": "string or null (null when the switch is off)",
 "strengths": ["..."], "improve": ["..."], "next_steps": ["..."],
 "answers": [{"question_index": 0, "question": "...", "score": 7.5, "tip": "that answer's feedback"}]}
```

- **Band:** Ready if overall ≥ 7.5, Nearly there if ≥ 5.5, otherwise Needs practice. *These thresholds are my
  proposal; please confirm or change them.*
- **Each behaviour:** the best rating it got across the interview's answers.
- **Pace note:** under 100 words a minute is "slow side", over 175 is "quite fast", otherwise "steady".
- The website's type is in `src/lib/interviewReport.ts`. Test R3b checks that the workflow writes exactly those keys.

### Needs on the engine
- **Same workflow:** re-import over the published one, so the path and error handler stay.
- **Read access:** Supabase already has the new columns (13_interview_presets.sql), and the service key reads
  `interview_presets`.
- **Cost:** the model is called 3 times per answer (6 if a retry round is needed). That's about 3 × 850 in /
  180 out tokens, roughly USD 0.0007 (PKR 0.2) per answer at the current rates.

## What changed on 8 Dec

1. **No Code nodes.** The four Code nodes (Check inputs, Check session, Check answer, Check answer retry) are now
   n8n's own nodes: **Set** nodes with one rule per field, an **Aggregate** node, and **If** nodes. Each check
   node has a `problem` field listing every rule that failed; the If nodes pass only when `problem` is exactly
   empty. The model's reply is read with `.parseJson()` in **Read grade**; anything that isn't JSON goes out of
   that node's error output to the retry.
2. **Feedback quotes the student's own words.** On the live run (8 Dec) the model returned a correct `quote`
   but didn't use it in the feedback, so the student never saw it. The prompt now asks for the quote in double
   quotation marks inside the feedback, and if the model still leaves it out, **Grade rubric** puts
   `You said "<quote>".` in front. The reply shape is unchanged (no contract change). Test 11b.

## What it does

Grades **one** interview answer with the team rubric (`docs/content/interview_rubric.md`): structure,
relevance, evidence and communication, 1 to 5 each (total out of 20). The page shows it as a score out of 10.
It saves the answer, and on the session's last question it also writes the summary and completes the session.
`action: abandon` ends a session early.

```
Webhook → AI settings → Auth check (cc-auth-and-limits, feature interview-session) → Premium? → Check inputs
  → Get session + Get answers (only this student's) → All answers → Session facts → Check session
      abandon        → Mark abandoned → {ok:true}
      already graded → the saved grade (no AI run)
      grade          → Ask the model → Read grade → Grade rubric → Check answer → (one retry) → Save answer
                       → last question? Complete session → Log success → reply
  any failure → Failure details → Log failure (with user_id) → ai_unavailable
```

## Request

`POST /webhook/interview-grading`, header `Authorization: Bearer <Supabase access token>`.

```json
{"action": "answer", "session_id": "<uuid>", "question_index": 0,
 "question": "Tell me about yourself.", "answer_text": "... or null if time ran out", "seconds_taken": 87}
```
```json
{"action": "abandon", "session_id": "<uuid>"}
```

## Replies

| Case | Reply |
|---|---|
| Graded | `{"ok": true, "score": 7.5, "feedback": "...", "rubric_scores": {"structure": 4, "relevance": 4, "evidence": 3, "communication": 4}, "band": "average", "done": false, "summary": null}` |
| Last question | same, with `"done": true` and `"summary": {"overall_score": 7.1, "strengths": [...], "improve": [...], "next_steps": [...]}` |
| Same answer sent again | the saved grade (no second AI run) |
| Abandon | `{"ok": true}` |
| No / bad token | HTTP 401 `{"ok": false, "code": "not_signed_in"}` |
| Not Premium | `{"ok": false, "code": "limit_reached", "retryable": false, "used": 0, "limit": 0}` |
| Bad fields, not their session, session finished | `{"ok": false, "code": "bad_input", "retryable": false}` |
| AI down or invalid twice | `{"ok": false, "code": "ai_unavailable", "retryable": true}` |

## What it writes

| Table | When |
|---|---|
| `interview_answers` | One row per graded answer (`score`, `feedback`, `rubric_scores`, `seconds_taken`) |
| `interview_sessions` | Last answer: `status` completed, `overall_score` (average), `summary`, `completed_at`. Abandon: `status` abandoned (only if still in progress) |
| `ai_runs` (`workflow` = `interview-grading`) | `success` with tokens and cost · `refused` for bad input · `limit_reached` · `failed` with the user id |

Grading does **not** use up the monthly allowance: the allowance is counted when a session starts
(`interview-questions` logs `workflow` = `interview-session`). So a Premium student who starts their last
session of the month can still finish it.

## Guardrails

- **Only the role title, question and answer reach the model** (plus earlier questions and scores on the last
  question, for the summary). The workflow never reads the profile, so name, gender, nationality, birth year,
  university and city can't reach the model. The prompt also tells it not to judge on background.
- **No invented grades:** Grade rubric rejects the reply unless every score is a whole number 1 to 5 and the
  `quote` is copied word for word from the student's answer. The quote always appears in the feedback the
  student sees. Then one retry, then `ai_unavailable`.
- An empty answer always scores 1 on every criterion.
- Only the student's own session: both lookups filter on `user_id` from the Auth check.
- System prompt has no curly braces; no `}}}}`; failure logging uses `$('Auth check').first(0)?.json?.user_id ?? null`.

## Points to change on the engine (Muntaha)

**Re-importing (8 Dec):** the new file uses the same webhook path, and only one published copy per path can
exist. So unpublish (or replace) the old `interview-grading` first, then set the new copy's Settings → Error
workflow to `cc-error-handler` again. The same goes for `interview-questions`.

1. **Auth check** → pick `cc-auth-and-limits` (it's already set to id `wk8gX9iGBF7gFdoM`).
2. **Ask the model** and **Ask the model (retry)** → credential `CC Model`.
3. Every **HTTP** node (Get session, Get answers, Mark abandoned, Save answer, Complete session, the 4 Log nodes)
   → credential `CC Supabase service`.
4. **AI settings → supabase_url** is already the live project (`https://hlslkrjuaciplpeplpay.supabase.co`). Nothing to change.
5. **Settings → Error workflow** → `cc-error-handler`.

No new tables or SQL needed: `interview_sessions` and `interview_answers` are in `supabase/04_core_features.sql`.

## Test results

Run on a **real n8n (2.49.8)** with the workflow imported as-is, against a fake Supabase and a fake course model
(`n8n/tests/interview-grading/`: `fake_supabase_and_model.py` + `run_tests.py`). The only change in the test
copy is `supabase_url` and the two credentials pointing at the fakes; `cc-auth-and-limits` was the repo copy
with its Check token URL pointed at the fake. Re-run on 8 Dec after the Code nodes were replaced.

**34 / 34 passed** (9 Dec, with the 3-rater version and consulting cases).

| # | Case | Expected | Result | What we saw |
|---|---|---|---|---|
| 1 | Good request, Premium (3 raters) | `ok:true`; score = median of the 3 raters (7.0, 7.5, 8.0 → 7.5); one `ai_runs` success row per rater with its own tokens and cost; answer row with rater_scores and delivery | ✅ Pass | HTTP 200, score 7.5, rubric {'structure': 4, 'relevance': 4, 'evidence': 3, 'communication': 4}; rater scores [7.5, 8, 7]; ai_runs: 3 success rows, each 850 in / 180 out, $0.000236 = PKR 0.07; delivery {'words': 27, 'seconds_used': 87, 'wpm': 19, 'within_time': True, 'seconds_per_answer': 120, 'fillers': 0, 'fillers_per_100_words': 0, 'disagreement': False, 'raters': 3} |
| 2 | No token | HTTP 401 `not_signed_in` | ✅ Pass | HTTP 401 {'ok': False, 'code': 'not_signed_in'} |
| 2b | Wrong / expired token | HTTP 401 `not_signed_in` | ✅ Pass | HTTP 401 {'ok': False, 'code': 'not_signed_in'} |
| 3 | Bad or empty input | `bad_input`, logged as `refused` | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False}; ai_runs: refused (session_id missing or not a uuid; question_index must be 0 to 14; question missing or too long) |
| 4 | Free plan on a Premium feature | `limit_reached` with `used` and `limit` (limit 0) | ✅ Pass | {'ok': False, 'code': 'limit_reached', 'retryable': False, 'used': 0, 'limit': 0}; ai_runs: limit_reached |
| 4b | Premium at the monthly limit, mid-session | Still graded: grading doesn't use up the allowance (starting a session does) | ✅ Pass | HTTP 200, ok True, score 7.5 |
| 5 | AI fails (model down) | `ai_unavailable`; a `failed` `ai_runs` row with the user id | ✅ Pass | {'ok': False, 'code': 'ai_unavailable', 'retryable': True}; failed row user_id 11111111-1111-4111-8111-111111111111, message: Enough on retry?: fewer than 2 valid raters after 2 rounds: structure ; nothing saved |
| 5b | AI answers with nonsense twice | One retry, then `ai_unavailable` and a `failed` row | ✅ Pass | {'ok': False, 'code': 'ai_unavailable', 'retryable': True}; failed row: ['Enough on retry?: fewer than 2 valid raters after 2 rounds: '] |
| 5c | One rater's call fails (the other two work) | Graded by 2 raters, no retry round: `ok:true`; rows: 1 failed + 2 success; score = average of the two (8.0, 7.0 → 7.5) | ✅ Pass | ok True, score 7.5; ai_runs: ['failed', 'success', 'success']; model calls 3 |
| 6 | AI invents something (all 3 raters) | All 3 rejected (quote not in the answer); a second round of 3, told why, works; every call's tokens logged | ✅ Pass | round 1: 3 raters quoted 'I managed a team of fifty engineers at Google' → rejected; round 2 told why → ok, score 7.5; ai_runs: 3 failed + 3 success, each with its own tokens |
| 7 | Two different users | Neither can see or change the other's session | ✅ Pass | Student B answering A's session → bad_input; B abandoning A's session → bad_input; A's session still in_progress with 2 answers; no AI call made |
| 8 | Guardrails: what reaches the model | Gender, nationality and birth year never reach the model | ✅ Pass | Only the role title, question number, question, time used and the answer (plus earlier questions/scores on the last question). The profile isn't read at all; gender 'female', nationality and birth year 2003 seeded on the profile appear in none of the 27 prompts |
| 9 | Empty answer (time ran out) | Every criterion 1 → 4/20 = 2.0, weak; still saved | ✅ Pass | score 2, band weak, rubric {'structure': 1, 'relevance': 1, 'evidence': 1, 'communication': 1}, feedback: No answer was given. Next time start with one sentence about |
| 10 | Off-topic answer | Low relevance, feedback still cites the answer | ✅ Pass | relevance 1, feedback quotes the answer |
| 11 | Grade cites the answer | Feedback quotes the student's own words | ✅ Pass | Case 1 feedback quotes 'I am a final year' from the answer; Check answer refuses any quote not in the answer (case 6) |
| 11b | Model leaves the quote out of its feedback (seen live on 8 Dec) | The quote is put in front of the feedback, in the reply and the saved row | ✅ Pass | feedback: You said "In our society I split". You gave a clear answer with a specific result. Next ti |
| 12 | Same answer sent twice (page retried) | Returns the saved grade; no second AI run, no duplicate row | ✅ Pass | returned saved score 7.5; AI calls +0; answer rows +0 |
| 13 | Last question | Summary returned; session completed with overall score and summary saved as JSON | ✅ Pass | done True, summary {'headline': 'Clear answers with real examples; add results to reach Ready.', 'strengths': ['Clear and polite answers'], 'improve': ['Add measurable results'], 'next_steps': ['Practise two STAR stories'], 'overall_score': 7.5}; session completed, overall_score 7.5 (average of the 3 answers); report: band Ready, 3 answers, delivery {'avg_wpm': 20, 'on_time': 3, 'answers': 3, 'note': 'Your pace was on the slow side: aim for about 120 to 160 words a minute. Every answer finished in time.'} |
| 13b | Repeat of the last answer after completion | Returns the saved grade and summary | ✅ Pass | ok True, done True |
| 14 | Answer after the session is completed | `bad_input` | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False} |
| 15 | End session early (abandon), twice | `{ok:true}`; session abandoned; second call harmless | ✅ Pass | {'ok': True}, status abandoned, second call {'ok': True} |
| 16 | Answer after abandoning | `bad_input` | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False} |
| 17 | Answer over 4,000 characters | `bad_input` | ✅ Pass | {'ok': False, 'code': 'bad_input', 'retryable': False} |
| R1 | Raters disagree (8.0, 7.5 and 2.0) | Score = median 7.5; disagreement flag set (8.0 - 2.0 ≥ 2) | ✅ Pass | score 7.5; rater scores [2, 7.5, 8]; disagreement True |
| R2 | Company round (Reckitt framework: Own, Care, Deliver) | Each behaviour rated by 2 of 3: Own strong (strong, strong, some), Care not shown (some, not, not), Deliver some (strong, some, not: three different ratings); framework listed in the prompt | ✅ Pass | framework_scores {'own': 'strong', 'care': 'not_shown', 'deliver': 'some'}; prompt lists the framework |
| R3 | Report after the last answer of a company round | report has company, round, each behaviour (best across answers), delivery (one answer over the 120 s), band from the overall score, tips per question | ✅ Pass | band Ready (7.5); behaviours [('own', 'strong'), ('care', 'not_shown'), ('deliver', 'some')]; delivery {'avg_wpm': 13, 'on_time': 1, 'answers': 2, 'note': 'Your pace was on the slow side: aim for about 120 to 160 words a minute. Some answers ran over the time.'} |
| R3b | Report shape = what the website's PDF reads | Same keys as InterviewReport; delivery has avg_wpm, on_time, answers, note; each answer has question_index, question, score, tip | ✅ Pass | keys ['answers', 'band', 'behaviours', 'company', 'delivery', 'fluency_tip', 'headline', 'improve', 'next_steps', 'overall_score', 'programme', 'role_title', 'round_label', 'strengths', 'version'] |
| R4 | Many fillers (um, uh): fluency off vs on | Off: no reminder anywhere, fillers only recorded in delivery. On: one constructive reminder added to the feedback (never a count) | ✅ Pass | off: ' think, uh,". Next time add a specific result with a number.'; on: '...number. Try pausing for a second instead of saying “umm” while you think. A short pause sounds more confident.'; fillers recorded 6 |
| R5 | Raters are told not to judge fillers or pace | System prompt says never comment on filler words, pauses, pace or accent | ✅ Pass | rule 10 of the system prompt |
| R6 | No seconds_taken sent | Graded; words per minute and within time are null (not Infinity) | ✅ Pass | delivery {'words': 18, 'seconds_used': None, 'wpm': None, 'within_time': None, 'seconds_per_answer': 120, 'fillers': 0, 'fillers_per_100_words': 0, 'disagreement': False, 'raters': 3} |
| K1 | Case part (McKinsey, rubric case) | Scored on structure, maths, business_sense, synthesis (median per key, score out of 10 = median of raters 6.5, 6.0, 7.0); the part's grader notes (only this part's) are in the prompt | ✅ Pass | rubric {'structure': 4, 'maths': 3, 'business_sense': 3, 'synthesis': 2}, score 6.5; notes for this part only: True |
| K2 | Case behaviours come from the rubric (no separate rating) | framework_scores: structure strong (median 4), maths some (3), business_sense some (3), synthesis not shown (2) | ✅ Pass | {'structure': 'strong', 'maths': 'some', 'business_sense': 'some', 'synthesis': 'not_shown'} |
| K3 | Grader notes never reach the student | The feedback sent back doesn't contain the notes | ✅ Pass | You were clear when you said "One percent of two million". Next time add a specific result with a number. |
| K4 | Report after the last case part | Behaviours are the 4 case criteria with their names; each answer's question is shown without the exhibit | ✅ Pass | behaviours [('Structure', 'strong'), ('Maths', 'some'), ('Business sense', 'some'), ('Synthesis', 'not_shown')]; Q1 shown as 'Will SunPak make a profit in year one, and how much?' |

Bugs found and fixed during testing:
- If the first AI call failed outright, the retry's prompt referred to a step that hadn't run, so the retry
  crashed. The retry now checks `$('Check answer').isExecuted` (case 5c).
- In a Set node, an expression that fails gives `null` instead of stopping. So the If nodes test
  `problem === ''` (a failed check can never count as passing), and the retry reads the first try's tokens with
  `$('Ask the model').first(0)` (without the `0`, n8n looked on the wrong output and the tokens came back empty).

**From the live run on 8 Dec (real model, Mustafa's Premium account):** the whole flow worked (3 questions
graded, summary shown, session in Past sessions). Two short answers each got 5 / 5 on every criterion (10 / 10),
so the grader may be generous. The A10 run below is still worth doing.

**Not run yet (honestly):**
- **With the real course model.** The fake model always returns valid JSON in the right shape, so grading
  quality and how often the real model needs the retry aren't measured yet. To do on Mustafa's own n8n with
  `CC Model`: Wasit's 20-answer A10 set (sheet "A10 test sets", tab `interview-grading`; copied to
  `n8n/tests/interview-grading/a10_cases.json`). Run `python3 n8n/tests/interview-grading/run_a10.py`: it creates
  a practice session per case in the builder's **test** Supabase, sends each answer to the builder's n8n, applies
  the sheet's pass rule (band matches and each criterion within 1 point) and writes
  `a10_interview_grading_results.csv` to paste into the sheet's "actual" columns. The runner itself was checked
  end to end against the local n8n (20 calls, results file written, test sessions deleted afterwards).
- **On the engine's n8n version.** Tested on n8n 2.49.8; node versions match the team's other workflows
  (Webhook 2, Execute Workflow 1.2, OpenAI 2.1, HTTP Request 4.2, Set 3.4, Aggregate 1, If 2).

## Live acceptance test (section 6b, after publishing)

Signed in on https://careercoach-pk.vercel.app with a test account (Email reminders off), in the browser console:

```js
const k = Object.keys(localStorage).find(k => k.endsWith('-auth-token'));
const t = JSON.parse(localStorage.getItem(k)).access_token;
const call = (body, auth = true) => fetch('https://n8n.devplusops.com/webhook/interview-grading', { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + t } : {}) }, body: JSON.stringify(body) })
  .then(async r => [r.status, await r.json()]);
await call({ action: 'answer' }, false);   // 2: [401, {code: 'not_signed_in'}]
await call({});                            // 3: bad_input (Premium account) or limit_reached (Free account)
// 4 (Free account): any valid-looking body → limit_reached, limit 0
// 1 (Premium account): start a session on /interview (needs interview-questions live), answer one question,
//    and check the score and feedback appear.
```
Then check `ai_runs` for an `interview-grading` `success` row with tokens and cost, and a `refused` row for case 3.
