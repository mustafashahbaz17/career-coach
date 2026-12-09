# outfit-check (Outfit & Photo Check)

Pro and Premium feature. A student uploads a photo or takes one with the camera and gets a checklist review of either:

- **`outfit`**: an interview outfit, judged against the role, the field and the interview type
- **`linkedin_photo`**: a LinkedIn profile photo

Webhook: `POST /webhook/outfit-check`. Feature name: `outfit-check`. Workflow file: `n8n/outfit-check.json`, built by `scripts/n8n/make_outfit_check.py`.

## What is stored (privacy)

| Thing | Kept? |
|---|---|
| The photo | **No.** It is held in memory for the run only. This workflow has execution saving switched OFF (Settings), so n8n's own execution history does not keep it either. |
| Tokens, cost, time, success or failure | Yes, in `ai_runs` (as for every workflow) |
| Score, band, one status word per criterion, the role the student typed, upload or camera | Yes, in `outfit_checks` (`supabase/20_outfit_check.sql`) |
| The model's comments about the photo | Not saved. The student sees them once in the reply. |

Trade-off of "do not save executions": if a run fails, the n8n execution page has nothing to open. Use the `ai_runs` row (`error_message`) instead. `cc-error-handler` emails will still arrive, but their execution link will be empty.

## How the scoring avoids guesswork

1. **The checklist is fixed and lives in the workflow** (node `Rubric and prompt`), not in the model's head. Every criterion is something visible in a photo, and carries its source ids.
2. **The model only fills in a status** per criterion: `meets`, `partly`, `not_met` or `cannot_see`, plus one factual sentence and one fix. It does not give a score.
3. **The score is worked out in code** (node `Check answer`): meets = 1, partly = 0.5, not_met = 0, weighted. `cannot_see` is left out, so a head-and-shoulders photo is not marked down for shoes. If less than half the weight could be judged, there is no score (`band: not_enough_visible`).
4. **Face share and people count are measured, not opined.** For LinkedIn photos the model reports a band (`under_40`, `40_to_59`, `60_plus`) and a head-count; code turns those into statuses.
5. **Sources are attached by code** from the rubric. The model cannot invent or change a source.
6. **Wording guard.** Comments about looks, body, skin, age, religion or identity, suggestions to change a head covering or beard, and invented measurements are rejected, and the model gets one retry.
7. **Polite, balanced tone.** The model is told to compliment what works first, give a gentle suggestion only where a criterion falls short, and never invent problems. Harsh words (bad, sloppy, messy, unprofessional and similar) are rejected and retried. The reply has `strengths` (what is working), `top_fixes` (at most three, only where needed) and a kind `closing_note` chosen by code.
8. **Honest labels.** Replies carry `method_note`: this is a checklist score against published guidance, not a prediction of hiring decisions. The bands (80+ strong, 60 to 79 almost there, below 60 needs work) are Career Coach's own cut-offs, not from a source.

## Rubric v1 (`v1-2026-12`)

Outfit (weights; video setup only if `interview_type = video`):

| Criterion | Weight | Sources |
|---|---|---|
| Formality fits the role (field's daily level, one level up for interviews) | 25 | DUKE, DAWN, NU, MARQ, TRIB |
| Fit | 15 | DUKE, NU |
| Clean and pressed | 10 | NU, USF |
| Colours and patterns | 10 | DUKE, NU |
| Footwear | 10 | UNC, DUKE, USF |
| Neat and minimal finish | 10 | DUKE, UNC, NU |
| Necklines and hemlines | 10 | DUKE, TRIB |
| Video-call setup | 10 | UCIN, LI1 |

LinkedIn photo:

| Criterion | Weight | Sources |
|---|---|---|
| Face fills the frame (60 percent or more) | 20 | LI1 |
| Only you in the photo | 15 | LI1 |
| Simple background | 15 | LI1 |
| Light and sharpness | 20 | LI1 |
| Work-appropriate clothing | 15 | LI1, DUKE |
| Face visible and approachable | 10 | LI1 |
| Natural, not over-edited | 5 | LI1 |

Sources (all opened on 9 Dec 2026):

| Id | Source | How it was checked |
|---|---|---|
| LI1 | LinkedIn Talent Solutions, "10 Tips for Taking a Professional LinkedIn Profile Photo" | Full page |
| DUKE | Duke University Career Hub, "Attire Guide" (also the religious-dress note) | Full page |
| DAWN | Parvez Rahim (HR consultant), "Interview rites", Dawn, 5 May 2025: dress a little more formally than daily work-wear | Full page |
| NU | Northwestern University Career Advancement, "Attire" | Search excerpt only |
| UNC | UNC Chapel Hill Career Center, "Interview and Career Fair Attire" | Search excerpt only |
| MARQ | Marquette University Career Center, "Interview Attire" | Search excerpt only |
| UCIN | University of Cincinnati, "How to Dress for an Interview" (video interviews) | Search excerpt only |
| USF | University of San Francisco, "Dress For Success" | Search excerpt only |
| TRIB | The Express Tribune, article quoting Pakistani HR managers (the page shows no date) | Search excerpt only |

Open the "search excerpt only" ones once before the presentation and confirm they say what the rubric uses them for. The one Career Coach adaptation: a clean, pressed formal shalwar kameez counts as equal to a suit (waistcoat or blazer lifts it one level). TRIB supports shalwar kameez and slacks for women; the men's waistcoat point is our own reading, so do not present it as sourced.

## Reply codes

Success: HTTP 200 `{"ok": true, "mode", "overall_score" (0 to 100 or null), "band", "coverage_percent", "summary", "strengths", "top_fixes", "closing_note", "criteria", "sources", "usage", "method_note", "privacy_note", "rubric_version"}`.

Failures (HTTP 200 unless noted): `not_signed_in` (401), `limit_reached` (`used` and `limit`; Free has limit 0), `bad_input`, **`bad_image`** (new: `reason` is `no_person`, `not_a_photo` or `too_dark_or_blurry`; not counted toward the limit), `ai_unavailable`.

Only `status = 'success'` runs count toward the limit. A `bad_image` run is logged as `refused`.

## Deploy (new workflow, so nothing live is touched)

1. Run `supabase/20_outfit_check.sql` in the Supabase SQL editor. This adds the plan limits (Free 0, Pro 10, Premium 30) and the results table. Without it the workflow still replies, but the `Save result` step fails quietly and Free users are not blocked.
2. In n8n: new workflow, paste the contents of `n8n/outfit-check.json`, name it `outfit-check`. Check the two credentials show (`CC Supabase service`, `CC Model`), and that Settings shows the error workflow `cc-error-handler` and execution saving off.
3. **Vision check before anything else:** open `Ask the model` and confirm the second message shows as an Image (image URL). Then pin a small test photo (see below) and run just that node. If the model rejects images, the whole feature needs a vision-capable model; stop and tell the team.
4. Publish with a version name. Test with the test account (Free: expect `limit_reached` with limit 0; after setting the test account to Pro: expect a result).

## Tests

- `node n8n/tests/outfit_check/run_tests.js n8n/outfit-check.json` runs 40 offline checks on the three Code nodes (request validation, rubric choice, scoring, banned wording, sources, bad photos). No network needed.
- Live tests to run after publishing (each logs an `ai_runs` row): a good outfit photo, a sports-kit photo for a bank role, a head-and-shoulders photo (shoes `cannot_see`), a LinkedIn selfie with two people, a photo of a wall (expect `bad_image`), a very large image (expect `bad_input`), a request with `consent` false (expect `bad_input`).
