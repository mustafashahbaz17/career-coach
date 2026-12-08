# interview-grading (Premium): package for publishing

Builder: Mustafa. Workflow file: `n8n/interview-grading.json`. Contract: `docs/proposed_contracts.md` §4b.
Pairs with Wasit's `interview-questions` (§4a), which starts the session and returns its questions.

## What changed on 8 Dec (re-import this file)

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

**23 / 23 passed.**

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
