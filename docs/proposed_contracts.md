# Proposed webhook contracts (website side already built)

**Status: proposals.** The website pages for these are built and live; each one shows the polite
"Our AI is having a moment…" message until its n8n workflow exists. Once the three of us agree, move
each one into the "Endpoints" list in the Shared contracts (brief 3), so nobody builds against a guess.

Everything follows the existing rules in the Shared contracts:

- `POST https://n8n.devplusops.com/webhook/<path>`, JSON body, `Authorization: Bearer <Supabase access token>`.
- Success: HTTP 200 `{"ok": true, ...}`. Failure: HTTP 200 `{"ok": false, "code": "...", "retryable": true|false}`.
  Not signed in: HTTP 401 `{"ok": false, "code": "not_signed_in"}`.
- `limit_reached` also sends `used` and `limit` (limit 0 = "This is part of the Premium plan.").
- 60-second website timeout. Every run writes one `ai_runs` row (success or failure).
- Allowed origins (CORS): `https://careercoach-pk.vercel.app` and `https://career-coach-pink.vercel.app`.

Owner suggestions: **n8n owner** builds the workflows; **data lead** adds any new feature names to
`plan_limits` and checks the tables. Website pages and files are listed under each one.

---

## 1. `cv-import`: fill onboarding from a CV (PDF)

Page: onboarding step 1, "Upload your CV" (`src/pages/onboarding/AboutYou.tsx`).

- **Body:** `{"cv_text": "..."}` (50 to 30,000 characters; the website reads the PDF in the browser).
- **Success:** exactly the `linkedin-import` shape: `{"ok": true, "mapped": {"full_name", "headline", "city",
  "university", "degree", "major", "grad_year", "skills": [], "languages": [], "experience": [...], "education": [...]}}`.
- **Codes:** `not_signed_in`, `bad_input` (text unreadable or too short), `import_failed`, `limit_reached`.
- **Writes:** `ai_runs` only (the website saves the text to `cv_versions` as "Base CV").
- **Build tip:** copy `linkedin-import`, replace the Apify step with `cv_text`, keep the Information Extractor.
- **Data lead:** add `cv-import` to `plan_limits` (suggest free 2, pro 5, premium 20).

## 2. `vent-message`: Vent space chat

Page: `/vent` (`src/pages/app/Vent.tsx`).

- **Body:** `{"message": "..."}` (1 to 2,000 characters). n8n reads the recent history from `vent_messages` itself.
- **Success:** `{"ok": true, "reply": "...", "safety_label": "ok" | "distress" | "crisis", "show_helplines": true|false}`.
- **Writes:** both messages to `vent_messages` (user row with its `safety_label`; assistant row with
  `showed_helplines`), and `ai_runs`.
- **Codes:** `not_signed_in`, `bad_input`, `limit_reached`, `ai_unavailable`.
- The website always shows Rescue 1122, and a helpline card when `show_helplines` is true or the label is `crisis`.

## 3. `cv-review`: CV studio suggestions

Page: `/cv` (`src/pages/app/CvStudio.tsx`).

- **Body:**
  ```json
  {"cv_version_id": "<uuid of the student's CV>",
   "application_id": "<uuid from the tracker, or null>",
   "target": {"role_title": "Marketing MT", "organisation": "Sample Co or null", "job_text": "pasted job ad, or null"}}
  ```
- n8n reads the CV text from `cv_versions` (and checks it belongs to the caller), plus the application if given.
- **Writes:** one `cv_suggestions` row per suggestion (`status` pending, `position` 0, 1, 2…, `original_text` =
  the exact line from the CV, or null to add a new line; `suggested_text`; `reason` in one line tied to the role;
  `ai_run_id`), and `ai_runs`.
- **Success:** `{"ok": true, "summary": "one line on the overall fit", "suggestions": [{"id", "position",
  "original_text", "suggested_text", "reason"}]}` (3 to 10 suggestions).
- **Codes:** `not_signed_in`, `bad_input` (CV missing, too short, or not theirs), `limit_reached`, `ai_unavailable`.
- **Rule for the AI:** `original_text` must be copied exactly from the CV, so the website can swap it; never
  invent experience, grades or numbers the CV doesn't have.
- The website then lets the student accept, edit or reject each one (it may update `status`, `final_text`,
  `decided_at`), and saves a new `cv_versions` row (`label` "<role> version", `parent_id`, `application_id`).

## 4. Interview practice (Premium): `interview-questions` + `interview-grading`

Page: `/interview` (`src/pages/app/Interview.tsx`). Tables: `interview_sessions`, `interview_answers` (n8n writes
both; students read their own). Split between two workflows, as agreed in `docs/deploy_guide.md` §8.

### 4a. `interview-questions` (built by Mustafa, from Wasit's question bank): start a session

- **Body:** `{"role_title": "Marketing MT at Sample Co", "track_key": "<career_tracks.key or null>",
  "application_id": "<uuid or null>", "question_count": 3-10, "seconds_per_answer": 60-300}`
- Picks `question_count` questions **from the question bank** (Wasit's sheet), suited to the role and track.
- **Writes:** one `interview_sessions` row (`status` in_progress, `role_title`, `track_key`, `application_id`,
  `question_count`, `seconds_per_answer`) and `ai_runs`.
- **Success:** `{"ok": true, "session_id": "<uuid>", "questions": ["...", "...", "..."]}` (exactly `question_count` strings).
- **Counts against the monthly allowance:** call `cc-auth-and-limits` with feature **`interview-session`** and log
  `ai_runs` with `workflow` = **`interview-session`** (that's the `plan_limits` feature name), so one session = one run.
- **Codes:** `not_signed_in` (401), `bad_input`, `limit_reached` (limit 0 on Free/Pro), `ai_unavailable`.
- Limits: `question_count` 3 to 10, `seconds_per_answer` 60 to 300; `role_title` may be empty only when `application_id` (the student's own) is given.
  No AI model is used: questions are picked from the bank by fixed rules, so `ai_runs` gets 0 tokens.
- Built and tested: `n8n/interview-questions.json`, guide `n8n/interview-questions.md`.

### 4b. `interview-grading` (Mustafa): grade one answer, or end early

- **Answer:** `{"action": "answer", "session_id": "<uuid>", "question_index": 0, "question": "the question text shown",
  "answer_text": "... or null if time ran out", "seconds_taken": 87}`
  - Grades with `docs/content/interview_rubric.md`: structure, relevance, evidence, communication, 1 to 5 each
    (total out of 20); `score` = total ÷ 2, out of 10.
  - **Writes:** one `interview_answers` row, and `ai_runs` (`workflow` `interview-grading`, with tokens and cost).
    On the last question (when the session has `question_count` answers) it also sets the session to `completed`
    with `overall_score` (average) and `summary`.
  - **Success:** `{"ok": true, "score": 7.5, "feedback": "...", "rubric_scores": {"structure": 4, "relevance": 4,
    "evidence": 3, "communication": 4}, "band": "strong" | "average" | "weak", "done": false, "summary": null}`.
    On the last answer `done` is true and `summary` is `{"overall_score", "strengths": [], "improve": [], "next_steps": []}`.
  - Sending the same `question_index` again returns the saved grade (no second AI run).
- **Abandon:** `{"action": "abandon", "session_id": "<uuid>"}` → `{"ok": true}` (sets `abandoned` if still in progress).
- **Plan:** Premium only (others get `limit_reached`, limit 0). Grading does **not** use up the allowance, so a
  student who starts their last session of the month can still finish it.
- **Codes:** `not_signed_in` (401), `bad_input` (bad fields, not their session, session finished), `limit_reached`, `ai_unavailable`.
- Built and tested: `n8n/interview-grading.json`, guide `n8n/interview-grading.md`.

## 5. `negotiation-draft`: offer negotiation email (Premium, built by the data lead)

Page: `/negotiate` (`src/pages/app/Negotiate.tsx`).

- **Body:**
  ```json
  {"role_title": "Management Trainee", "organisation": "Sample Co",
   "offer": {"monthly_salary_pkr": 150000, "benefits": "text or null", "joining_date": "YYYY-MM-DD or null"},
   "ask": {"monthly_salary_pkr": 170000, "other": "e.g. later joining date, or null"},
   "competing_offer": "text or null", "context": "anything else, or null", "tone": "warm" | "direct"}
  ```
- **Success:** `{"ok": true, "subject": "...", "email": "...", "talking_points": ["3 to 5"], "cautions": ["0 to 3"]}`.
- **Writes:** `ai_runs` only (nothing about the offer is stored).
- **Codes:** `not_signed_in`, `bad_input`, `limit_reached` (limit 0 on Free/Pro), `ai_unavailable`.
- **Rule for the AI:** don't invent competing offers or market numbers; the student sends the email themselves.

## 6. `coach-message`: career coach chat (built by the data lead)

Page: `/coach` (`src/pages/app/Coach.tsx`). Table: `coach_messages` (`supabase/09_coach_messages.sql`).

- **Body:** `{"message": "... (1 to 1,500 characters)"}`. n8n reads the recent chat from `coach_messages` itself.
- n8n adds context itself: the student's profile, `interest_results` and `applications`.
- **Success:** `{"ok": true, "reply": "...", "suggestions": ["up to 3 short follow-up questions"]}`.
- **Writes:** `ai_runs` and `coach_messages` (both turns, after a successful reply: the student's message,
  then the coach's answer with its `suggestions`).
- The website loads the history from `coach_messages` (read own) and **Clear chat** deletes the student's rows
  (delete own). Students can't insert or edit rows.
- **Codes:** `not_signed_in`, `bad_input`, `limit_reached`, `ai_unavailable`.
- Not for crises: the Vent space handles distress; the coach should point there if a message sounds distressed.

## 7. `plan-upgrade`: the Upgrade button (demo, no payment)

Page: `/pricing/upgrade` (`src/pages/app/Upgrade.tsx`).

- **Body:** `{"plan": "free" | "pro" | "premium"}`.
- n8n checks the caller, then sets `profiles.plan` with the service key (students can't change their own plan).
- **Success:** `{"ok": true, "plan": "premium"}`.
- **Codes:** `not_signed_in`, `bad_input`.
- **Demo only:** no payment is taken; the page says so. Not an AI feature, so no `plan_limits` row; log it in
  `ai_runs` only if we want to count upgrades (status success, model null).
