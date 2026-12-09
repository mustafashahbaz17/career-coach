# interview-questions (Premium, voice): package for publishing

## Department questions (9 Dec; re-import this file, then run `supabase/19_interview_departments.sql`)

The student can now pick the **department** they are applying to (Marketing, Finance, Supply chain...). The page sends
`function_key`; the questions follow:

- **1 to 3 department questions** go after the preset's fixed ones: *why this department*, *how your degree helps there*,
  *what you know about the department*. Half the free slots, rounded up (so 4 questions with 1 fixed gives 2), and the
  preset's own questions still fill the rest.
- "this function" inside a preset's own question becomes the department's name ("Why Reckitt, and why Marketing?").
- `{company}`, `{function}` and `{major}` are filled in. **`{major}` is the student's major from their profile.** If they
  have none, those questions are skipped. This is the one profile field the workflow now reads; gender, nationality,
  birth year and university still never come into it.
- Used only when the department is `live` (or the student is an admin testing a draft). Consulting case presets ignore it.
- New nodes **Get function** and **Get function questions** (run once per request, like the other preset nodes). **Get admin** also
  reads `major`. **Create session** saves `function_key`. No model; every question is the team's wording.
- Tests: `node n8n/tests/interview-questions/department_unit_test.cjs` (15 checks on the two changed Code nodes, no n8n needed).
  **Not yet run in a real n8n**: run the full `run_tests.py` list after importing (the fake Supabase has no `interview_functions` rows, so
  the department path needs a few sample rows added to `fake_supabase.py`).

## What changed on 9 Dec (re-import this file): Eliza's brief "Voice interview changes"

**Consulting case presets** (`15_consulting_case_presets.sql`, McKinsey, BCG, Bain, Deloitte, PwC, EY, KPMG):
when the preset's `rubric` is `case`, the workflow picks **one** `case_key` from the preset's bank, preferring a
case the student hasn't had, and returns that case's parts in `position` order. Each part comes back as
`"<exhibit>\n\n<question>"`. Bara reads all of it, so the facts and figures come first, and the page shows the
exhibit as a paragraph above the question. `question_count` is the number of parts and the time per part is the
preset's (240 s). Tests C1 and C2.

Also fixed (found while testing cases): when a student had several recent answers, the preset steps ran once per
answer and the questions came back repeated. They now run once per request.

Started from the published version: native nodes only, and the guessed track is saved. Then:
1. **Limit check first, on `interview-voice`** (plan_limits: Free 0, Pro 0, Premium 5). The check runs in
   cc-auth-and-limits before anything else. At the limit, the reply is `limit_reached` and no session is created.
   The success row is logged as `workflow = interview-voice`, which is what counts.
2. **Company rounds.**
   - When `preset_id` is sent, the workflow reads the row from `interview_presets` and its questions from
     `interview_preset_questions`.
   - Drafts are refused (`bad_input`) unless the student is an admin, so we can test drafts on live.
3. **Fixed questions first,** in `position` order. Then the preset's other questions, unseen first and
   shuffled. Then, only if still short, the bank's general questions. **Not from the model:** every question
   asked is one the team wrote. *This differs from the brief, which said to fill from the model; tell me if you
   want the model instead.*
4. **"Any role" unchanged:** with no `preset_id`, the workflow works exactly as before.
5. **Saved on the session:**
   - `preset_id`;
   - the preset's `question_count` and `seconds_per_answer` (returned to the page as `seconds_per_answer` for
     the timer);
   - **`fluency_feedback`** (sent by the page, default true). The brief didn't say who saves it; n8n writes
     sessions, so it's here.

Built by Mustafa, taking over from Wasit. Workflow file: `n8n/interview-questions.json`. Contract: `docs/proposed_contracts.md` §4a.
It pairs with `interview-grading` (§4b), which grades the answers. Questions come from Wasit's sheet
**Interview question bank**: 100 questions, 20 general plus 8 per track, 2 of each type. The sheet is copied word for word
into `docs/content/interview_question_bank.psv` (checked against the sheet with a hash on 8 Dec).

## What it does

It starts a practice interview. It picks `question_count` questions from the bank, creates the `interview_sessions` row
and returns the questions. **No AI model is called:** the questions are the bank's own wording, picked by
fixed rules. It still logs one `ai_runs` row with `workflow` set to `interview-session`, because that row counts against the
monthly allowance. The allowance is read from `plan_limits` by `cc-auth-and-limits` on every call; nothing in this workflow fixes a number (live on 8 Dec: Free 0, Pro 0, Premium 30).

```
Webhook → Settings → Auth check (cc-auth-and-limits, feature interview-session) → Allowed?
  no  → Not signed in? → 401  |  Log limit → limit_reached
  yes → Check inputs → Get application (only this student's) → Recent questions (this student's last 40)
      → Prepare → Question bank → Split Out → Tag → track pool + general pool (Filter, Sort, Remove Duplicates,
        Merge, Limit, Aggregate) → Both pools → Combine → Create session → Log success → {ok, session_id, questions}
  bad input / not their application → Log bad_input (refused) → bad_input
  database failure → Failure details → Log failure (with user_id) → ai_unavailable
```

## Request

`POST /webhook/interview-questions`, header `Authorization: Bearer <Supabase access token>`.

```json
{"role_title": "Marketing MT at Sample Co", "track_key": "marketing or null",
 "application_id": "<uuid or null>", "question_count": 5, "seconds_per_answer": 120,
 "preset_id": "<uuid or null>", "function_key": "marketing or null", "fluency_feedback": true}
```

- With `preset_id`, the count and time come from the preset. `question_count`, `seconds_per_answer`,
  `track_key` and `application_id` are ignored, and `role_title` defaults to "<programme> at <company>".
- `function_key` is optional, 2 to 30 lowercase letters or underscores. It only matters with a company round.
- `fluency_feedback` must be true or false; it defaults to true.
- Reply: `{ok, session_id, questions, seconds_per_answer}`.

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

- `interview_sessions`: one row with `status` in_progress, plus `role_title`, `track_key`, `application_id`, `question_count` and `seconds_per_answer`. `track_key` is the track actually used: the one sent, or the one guessed from the role title (null when nothing matched). Fixed 8 Dec: before, a guessed track wasn't saved (tests 14, 15, 16).
- `ai_runs`, with `workflow` set to `interview-session`:
  - Success: `success`, with `model` set to `question-bank`, 0 tokens and cost 0.
  - Bad input: `refused`, with the reason.
  - Not allowed on the plan: `limit_reached`.
  - Database failure: `failed`, with the user id.

## How questions are picked (n8n's own nodes, no Code nodes)

1. **Prepare** works out the track: `track_key`, or a guess from the role title using keywords. For example, "Data Analyst" gives data, "Brand Manager" gives marketing and "Software Engineer" gives tech. "Graduate Programme" matches nothing, so it gets general questions only. About half the questions come from the track (5 questions gives 3 from the track and 2 general).
2. **Question bank** (a Set node) holds Wasit's 100 questions, and **Split Out** makes one item per question.
3. **Tag** marks each question with its pool (track, general or other), whether this student saw it in their last 40 answers, and its type order.
4. For each pool:
   - **Sort random**, then **Sort by seen**, so unseen questions come first and stay random among themselves.
   - **One of each type** (Remove Duplicates by type) goes in front of the rest (**Merge**), then **Drop repeats** (by id) and **Unseen first** (a second, stable sort by seen).
   - **Take n** (Limit) and **Picked** (Aggregate).
5. **Both pools** (Merge) and **Combine** (Set) take n from each pool and order them motivational, behavioural, technical_light, curveball.

The result: unseen questions first, with one of each type among them, and only the bank's own wording.

## Guardrails

- Only the bank's own wording is ever returned. No AI writes or changes questions, so nothing can be invented.
- Only one profile field is read, and only on company rounds with a department: the student's **major**, to fill `{major}` in a question. Gender, nationality, birth year and university never come into it.
- The application is looked up with this student's `user_id`, so one student can't attach another's application.
- Questions a student has seen before are looked up with their own `user_id` only.

## Native nodes only (deploy guide §4)

There are no Code nodes. Input checks are a Set node (**Check inputs**, whose `problem` field lists any rule the request breaks) plus an IF node. Picking uses Split Out, Filter, Sort, Remove Duplicates, Merge, Limit and Aggregate. No new table is needed: the bank is data in the **Question bank** Set node. If Wasit edits the sheet, update `docs/content/interview_question_bank.psv` and re-run `python3 scripts/n8n/make_interview_questions.py`.

## Points to change on the engine (Muntaha)

1. **Auth check**: point it at `cc-auth-and-limits` (id `wk8gX9iGBF7gFdoM`). It is already set to that id.
2. **Every HTTP node** (Get application, Recent questions, Create session and the four Log nodes): set the credential to `CC Supabase service`.
3. **No model credential needed.** There is no model node.
4. **Settings → supabase_url** is already the live project.
5. **Settings → Error workflow**: set it to `cc-error-handler`.

The webhook allows both site addresses, as usual.

## Test results

Run in a real local n8n (2.49.8), with the repo's `cc-auth-and-limits` and `interview-grading` imported, against a fake
Supabase. Full table: `n8n/tests/interview-questions/results.md` (**24 of 24 passed**, and again on 3 more runs because picking is random; re-run 24 of 24 on 8 Dec after the track_key fix; **32 of 32 on 9 Dec** with the voice limit and company rounds, cases 4 to 4c and P1 to P8; **34 of 34** with consulting cases C1 and C2).

Deploy guide §5 list:

| § 5 case | Result |
|---|---|
| 1. Good request, correct plan | ✅ ok, session row, `success` row in `ai_runs`. Tokens and cost are 0 because no model is called. |
| 2. No token | ✅ 401 `not_signed_in` (also a bad token) |
| 3. Bad or empty input | ✅ `bad_input`, logged `refused` (7 cases) |
| 4. Free plan, and Premium over the limit | ✅ `limit_reached` with `used` and `limit`: 0/0 on Free and 30/30 on Premium. With 29 of 30 used it's allowed. With `plan_limits` changed to 5 it stops at 5/5, so the limit comes from the table |
| 5. AI fails | Not applicable, since there is no AI. Tested a database failure instead: ✅ `ai_unavailable`, a `failed` row with the user id |
| 6. AI invents something | Not applicable. ✅ Every question returned is checked word for word against the bank in every case |
| 7. Two different users | ✅ Another student's application gives `bad_input`. Repeat-avoidance reads only the student's own answers |
| 8. Guardrails | ✅ No model is called. Only the student's major is read, and only to fill a department question |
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
