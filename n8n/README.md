# n8n workflows

Exported n8n workflows go here: one JSON file per workflow, re-exported after every change.

| Workflow | Trigger | What it does | Tables it writes |
|---|---|---|---|
| `linkedin-import` | Webhook `POST /webhook/linkedin-import` | Checks login and limit, reads the public LinkedIn profile through Apify (`harvestapi~linkedin-profile-scraper`, no cookies), copies roles, dates, education, skills and languages exactly, lets the course model pick the city, university entry and degree name and write one-line role descriptions, and replies with `mapped` (form pre-fill) and `extra` (other CV sections) | `linkedin_imports` (attempt, `raw`, `mapped`), `ai_runs` (every run, USD 0.004 per Apify call) |

| `opportunity-matches` | Webhook `POST /webhook/opportunity-matches` | Checks login and limit, reads the saved profile, gets the student's eligible opportunities from `matches_for_user` (no AI), asks the course model to rank the best 5 (Free) or 8 (paid) with "why you qualify" and "what you are missing", checks the answer (one retry), saves the list and replies. Gender, nationality and birth year never reach the model | `opportunity_matches` (replaced each refresh), `ai_runs` (success, failed and limit_reached; tokens and cost not logged yet) |
| `coach-message` | Webhook `POST /webhook/coach-message`, body `{message}` | Built by Eliza, published on the engine. Checks login and limit (Free 10 / Pro 100 / Premium 300 a month), then an AI agent answers using the saved profile, career tracks and the last 10 turns, with 3 read-only tools for the signed-in student: `my_tracker`, `eligible_opportunities`, `my_ranked_matches`. Replies `{ok, reply, suggestions}`. Tokens are estimates (characters ÷ 4) | `coach_messages` (both turns), `ai_runs` (success, failed, limit_reached, bad_input) |
| `negotiation-draft` | Webhook `POST /webhook/negotiation-draft` | Built by Eliza, published on the engine. Premium only, 20 a month; Free and Pro get `limit_reached`. Checks the form first, drafts the email with the course model, and a guardrail rejects any 4+ digit number the student didn't give. Logs real tokens and cost | `ai_runs` (success, failed, limit_reached, bad_input) |
| `outfit-check` | Webhook `POST /webhook/outfit-check`, body `{mode, image, source, consent, target}` | Pro and Premium only (Free limit 0). Checks login and limit, then the course model looks at one photo (interview outfit or LinkedIn profile photo) and fills in a fixed checklist. Code works out the score, top fixes and attached sources; wording about looks, body, age or religion is rejected. The photo is never saved (execution saving is off). Details in `outfit-check.md` | `ai_runs` (success, refused, failed, limit_reached; real tokens and cost), `outfit_checks` (score and statuses only) |
| `job-fit-check` | Webhook `POST /webhook/job-fit-check` | "Check my fit": a student pastes a job link or post and gets fit score, rule checks, why they fit, what is missing and a tip. Owner: Eliza; deployed by Muntaha. | `ai_runs`, `job_fit_checks` |

## `cc-error-handler` status

- **cc-error-handler:** Live and tested. An Error Trigger logs a failed `ai_runs` row and emails the owner. It is set as the Error workflow on onboard-tracks, linkedin-import, opportunity-matches, daily-reminders and weekly-digest. It is not set on cc-auth-and-limits, because a failure there already surfaces in its calling workflow.
- **Limitation:** failure rows written by the handler have no `user_id`, because the Error Trigger doesn't carry the student.
- **Limitation:** a failure that a node catches itself (On Error → Continue using error output) doesn't trigger the handler. Those go to the workflow's own Log failed node.
- **Execution link** in the alert email reaches n8n. It was not opened on a live failure, because the test workflow was deleted afterwards.

## `linkedin-import` reply

Success: `{"ok": true, "mapped": {...}, "extra": {...}}`.

`mapped` is exactly as in the Shared contracts. Notes on its values:
- `experience[].start` / `end` are written like `Aug 2025`. `end` is `"Present"` for a current role and `null` when LinkedIn gives no end date.
- `education[].start` / `end` use the same format.
- Anything the profile doesn't show is `null` or `[]`; nothing is guessed.

`extra` holds the other CV-useful sections, copied straight from the scraper by Set-node expressions (no AI). It has
no links or images and is **not saved** to Supabase yet. Every key is always present; a section the profile doesn't
show is `[]`, and a missing value inside an item is `null`. All values are strings.

| Key | Each item |
|---|---|
| `honours_awards` | `title`, `issuer`, `date` (e.g. `Jun 2026`), `description`, `associated_with` (school or employer name) |
| `courses` | `title`, `number` (course code, e.g. `FINN 372`), `associated_with` |
| `certifications` | `title`, `issuer`, `date` (e.g. `Sep 2023`) |
| `projects` | `title`, `start`, `end`, `description`, `associated_with` |
| `publications` | `title`, `publisher` (e.g. journal name), `date` (as LinkedIn writes it, e.g. `Sep 5, 2023`) |
| `volunteering` | `role`, `org`, `start`, `end`, `cause` (e.g. `Social Services`), `description` |

Volunteering roles also appear in `mapped.experience` (title, org, dates), as before; `extra.volunteering` adds the
cause and full description.

Example (shortened):

```json
"extra": {
  "honours_awards": [{"title": "Dean's Honour List", "issuer": null, "date": "Jun 2026", "description": "Placed on the Dean's Honour List ...", "associated_with": "Lahore University of Management Sciences"}],
  "courses": [{"title": "Business Communication", "number": "MGMT212", "associated_with": "Lahore University of Management Sciences"}],
  "certifications": [],
  "projects": [{"title": "Organizational Behavior Project: Leadership, Motivation, and Teams", "start": null, "end": null, "description": "Researched how ...", "associated_with": "Lahore University of Management Sciences"}],
  "publications": [],
  "volunteering": [{"role": "Project Head - Wajood e Zan", "org": "PakSarZameen", "start": "Sep 2021", "end": "Jul 2023", "cause": "Social Services", "description": "Led Wajood-e-Zan ..."}]
}
```
