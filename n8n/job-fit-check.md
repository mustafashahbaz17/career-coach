# job-fit-check ("Check my fit")

A student pastes a job **link** or the job **text** and gets a fit check: what the job asks for, whether they meet the hard rules, why they fit, what is missing, and one tip.

## What it does, in order

1. **Webhook** `POST /webhook/job-fit-check` with `{ "url": "..." }` or `{ "text": "..." }` and the student's Supabase token (same contract as the other features).
2. **Auth check** (`cc-auth-and-limits`, feature `job-fit-check`): signed in, and under this month's limit.
3. **Read input** (no AI):
   - Pasted text of 150 characters or more is used as it is (it wins over a link).
   - A link must be a public web page. LinkedIn, Facebook, Instagram, X, TikTok, YouTube, WhatsApp and Telegram links get `bad_url` with `hint: "paste_text"`: they are never fetched. Private addresses (10.x, 192.168.x, localhost...) get `bad_url`.
   - Nothing usable gets `bad_input` (`hint`: `text_too_short` or `nothing_sent`). None of these count against the limit.
4. **Get profile**; unfinished onboarding gets `profile_empty`.
5. Link: **Fetch page**, **Clean page**, **Has text?**. A page that will not load or is almost empty (built with JavaScript, or behind a sign-in) gets `import_failed` with `hint: "paste_text"`. Not counted.
6. **Ask the model**: job text plus the **non-sensitive** profile (degree, major, year, CGPA, city, skills, languages, experience). Gender, nationality and birth year are never sent.
7. **Read reply** (no AI): every hard rule and every requirement needs a quote that is really in the text; anything else is dropped. An apply link is kept only if it appears in the text. One retry if the reply is not valid JSON.
8. **Check rules** (`job_fit_rules`, in the database): CGPA, graduation year, age, gender and nationality against the profile. Each rule comes back `meets`, `does_not_meet` or `unknown` (profile missing that detail).
9. **Shape result**: `not_a_job` if it is not a job post; `not_eligible` if any hard rule fails; `good_fit` at fit score 70+; otherwise `possible_fit`.
10. **Log success** (tokens and cost), **Save check** (`save_job_fit_check`), **Reply ok**.
    A real job read from a **link** is also offered to the opportunity list as a **pending** candidate (admin page). Pasted text is never added.

## Reply

```json
{ "ok": true, "check_id": "uuid", "input_kind": "link", "source_url": "https://...",
  "job": { "title": "...", "organisation": "...", "kind": "graduate_job", "city": "Karachi", "deadline": "2027-01-20", "apply_url": "https://..." },
  "verdict": "good_fit", "fit_score": 82,
  "rules": [ { "rule": "cgpa", "status": "meets", "note": "Your CGPA (3.67 on a 4.0 scale) meets the 3.00 minimum.", "quote": "Minimum CGPA of 3.0 out of 4.0" } ],
  "requirements": [ { "type": "skill", "text": "SQL", "quote": "Working knowledge of SQL is a plus", "student_has": "no" } ],
  "why_you_fit": "...", "what_you_are_missing": "...", "tip": "..." }
```

Errors: `not_signed_in` (401), `bad_input`, `bad_url`, `import_failed`, `profile_empty`, `limit_reached` (with `used`, `limit`), `ai_unavailable` (retryable). `hint` says what to show.

## Needs

- `supabase/23_job_fit_check.sql` on live (plan limits Free 3, Pro 15, Premium 15; table `job_fit_checks`; functions `job_fit_rules`, `save_job_fit_check`). Needs `03_opportunity_scout.sql` (already live).
- Credentials already in n8n: `CC Supabase service`, `CC Model`. Sub-workflow `cc-auth-and-limits`. Error workflow `cc-error-handler` (set in the file).

## Cost

One model call per check (two if the first reply is broken): about 1,500 to 3,000 tokens in and 300 to 600 out, roughly USD 0.0005 (PKR 0.15) at the course model's prices.

## Tested

12 Dec, local n8n 2.49 with a stand-in database and a fake model: 16 cases, all pass (see `test_report_20261212.md`). The real course model's answers still need one look on the live n8n.

## Changes on 15 Dec (v2, live)

Two lines added to the system prompt in **AI settings** (asked by Eliza after the first live tests):
- The AI no longer judges age, gender, nationality or religion requirements. It leaves them out of `requirements` or marks them unclear, never lowers the score or verdict because of them, and never names them in `what_you_are_missing`. The database rules (step 8) still check them.
- The AI describes an industry only if the post states it, and does not guess the industry of a company in the student's profile (it had called Indus Motor "FMCG").

Live re-test, Bank AL Habib MTO page, Premium test account: before 40/100 "possible fit" with a wrong age gap; after 85/100 "good fit", the age rule shown only once (from the database, met), no invented gap.
