# interview-questions (Premium): package for publishing

Built by Mustafa, taking over from Wasit. Workflow file: `n8n/interview-questions.json`. Contract: `docs/proposed_contracts.md` §4a.
It pairs with `interview-grading` (§4b), which grades the answers. Questions come from Wasit's sheet
**Interview question bank**: 100 questions, 20 general plus 8 per track, 2 of each type. The sheet is copied word for word
into `docs/content/interview_question_bank.psv` (checked against the sheet with a hash on 8 Dec).

## What it does

It starts a practice interview. It picks `question_count` questions from the bank, creates the `interview_sessions` row
and returns the questions. **No AI model is called:** the questions are the bank's own wording, picked by
fixed rules. It still logs one `ai_runs` row with `workflow` set to `interview-session`, because that row counts against the
monthly allowance (live `plan_limits` on 8 Dec: Free 0, Pro 0, Premium 30 sessions a month).

```
Webhook → Settings → Auth check (cc-auth-and-limits, feature interview-session) → Allowed?
  no  → Not signed in? → 401  |  Log limit → limit_reached
  yes → Check inputs → Get application (only this student's) → Recent questions (this student's last 40)
      → Pick questions → Create session → Log success → {ok, session_id, questions}
  bad input / not their application → Log bad_input (refused) → bad_input
  database failure → Failure details → Log failure (with user_id) → ai_unavailable
```

## Request

`POST /webhook/interview-questions`, header `Authorization: Bearer <Supabase access token>`.

```json
{"role_title": "Marketing MT at Sample Co", "track_key": "marketing or null",
 "application_id": "<uuid or null>", "question_count": 5, "seconds_per_answer": 120}
```

- `question_count` is a whole number from 3 to 10. The page offers 3, 5 and 8.
- `seconds_per_answer` is a whole number from 60 to 300. The page offers 60, 120 and 180.
- `track_key` is one of the 10 tracks, or null.
- `role_title` can be empty only if `application_id` is given. The title is then "<title> at <organisation>" from the application.
- `application_id` must be one of this student's own applications.

## Replies

| Case | Reply |
|---|---|
| Success | `{"ok": true, "session_id": "<uuid>", "questions": ["...", "..."]}` (exactly `question_count` strings) |
| No or bad token | HTTP 401 `{"ok": false, "code": "not_signed_in"}` |
| Free or Pro, or the month's Premium sessions used up | `{"ok": false, "code": "limit_reached", "retryable": false, "used": n, "limit": n}` |
| Bad field, or someone else's application | `{"ok": false, "code": "bad_input", "retryable": false}` |
| Database error | `{"ok": false, "code": "ai_unavailable", "retryable": true}` |

## What it writes

- `interview_sessions`: one row with `status` in_progress, plus `role_title`, `track_key`, `application_id`, `question_count` and `seconds_per_answer`.
- `ai_runs`, with `workflow` set to `interview-session`:
  - Success: `success`, with `model` set to `question-bank`, 0 tokens and cost 0.
  - Bad input: `refused`, with the reason.
  - Not allowed on the plan: `limit_reached`.
  - Database failure: `failed`, with the user id.

## How questions are picked (the Pick questions node)

1. **Track.** Use `track_key`. If there isn't one, guess from the role title using keywords. For example, "Data Analyst" gives data, "Brand Manager" gives marketing and "Software Engineer" gives tech. "Graduate Programme" matches nothing, so it gets general questions only.
2. **Mix.** About half the questions come from the track (5 questions gives 3 from the track and 2 general). The rest are general.
3. **Spread.** Types are taken in turn, so a session gets motivational, behavioural, technical_light and curveball questions.
4. **No repeats.** Questions in this student's last 40 answers are skipped while unseen ones remain.
5. **Order.** Motivational, then behavioural, technical_light and curveball.

## Guardrails

- Only the bank's own wording is ever returned. No AI writes or changes questions, so nothing can be invented.
- No profile fields are read. Gender, nationality, birth year and university never come into it.
- The application is looked up with this student's `user_id`, so one student can't attach another's application.
- Questions a student has seen before are looked up with their own `user_id` only.

## A note on the Code nodes (deploy guide §4)

The guide asks for n8n's own nodes, with at most a tiny Code node. This workflow has two:
- **Check inputs** is the same kind of check as Check answer in negotiation-draft.
- **Pick questions** holds the 100-question bank and the rules above.

The plain-node alternative is a `question_bank` table plus a small SQL function that picks the questions. That is a schema change, which only Eliza makes. If the team prefers it, Eliza adds the table and I'll swap the node. Until then the bank lives inside the node. If Wasit edits the sheet, update `docs/content/interview_question_bank.psv` and re-run `python3 scripts/n8n/make_interview_questions.py`.

## Points to change on the engine (Muntaha)

1. **Auth check**: point it at `cc-auth-and-limits` (id `wk8gX9iGBF7gFdoM`). It is already set to that id.
2. **Every HTTP node** (Get application, Recent questions, Create session and the four Log nodes): set the credential to `CC Supabase service`.
3. **No model credential needed.** There is no model node.
4. **Settings → supabase_url** is already the live project.
5. **Settings → Error workflow**: set it to `cc-error-handler`.

The webhook allows both site addresses, as usual.

## Test results

Run in a real local n8n (2.49.8), with the repo's `cc-auth-and-limits` and `interview-grading` imported, against a fake
Supabase. Full table: `n8n/tests/interview-questions/results.md` (**22 of 22 passed**).

Deploy guide §5 list:

| § 5 case | Result |
|---|---|
| 1. Good request, correct plan | ✅ ok, session row, `success` row in `ai_runs`. Tokens and cost are 0 because no model is called. |
| 2. No token | ✅ 401 `not_signed_in` (also a bad token) |
| 3. Bad or empty input | ✅ `bad_input`, logged `refused` (7 cases) |
| 4. Free plan, and Premium over the limit | ✅ `limit_reached` with `used` and `limit` (0/0 on Free; 10/10 on Premium with the test's limit set to 10) |
| 5. AI fails | Not applicable, since there is no AI. Tested a database failure instead: ✅ `ai_unavailable`, a `failed` row with the user id |
| 6. AI invents something | Not applicable. ✅ Every question returned is checked word for word against the bank in every case |
| 7. Two different users | ✅ Another student's application gives `bad_input`. Repeat-avoidance reads only the student's own answers |
| 8. Guardrails | ✅ No profile fields are read and no model is called |
| Specific: questions limited to the bank | ✅ |
| Specific: each plan's limit | ✅ |
| Full interview with interview-grading | ✅ Started 3 questions, answered all 3. The last reply was `done` with a summary and the session `completed` |

To run the tests again: start `n8n/tests/interview-questions/fake_supabase.py 8099` and a local n8n with
`cc-auth-and-limits`, `interview-grading` and this workflow imported (supabase_url pointed at the fake). Then run
`python3 n8n/tests/interview-questions/run_tests.py`.

## Live acceptance test (after publishing, deploy guide §6b)

On careercoach-pk.vercel.app, signed in on a Premium test account, go to **More → Interview practice**, start a
3-question session and answer all 3. Then check `bad_input` (question_count 2) and 401 from the browser console. A Free
account should see the Premium lock, and a direct call returns `limit_reached`. Mustafa runs this after publishing and
sends the test rows' ids for cleanup.
