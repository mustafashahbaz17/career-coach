# opportunity-scout

Finds new openings on its own, so the opportunity list keeps growing without someone searching by hand.
It never publishes anything: every find is a **pending candidate** until an admin approves it on the admin page.

## What it does, in order

1. **Mon and Thu 10:00 (Pakistan time)** the schedule fires.
2. **Get sources:** the 20 active rows of `opportunity_sources`, the ones checked longest ago first.
3. For each source, one at a time:
   1. **Fetch page:** a plain web request (no database key is ever sent to these sites). A failed request marks the source `failed` with the reason.
   2. **Clean page:** turns the HTML into text, keeping each link as `link text [address]`.
   3. **Has text?:** pages built with JavaScript come back almost empty. Those are marked `failed` ("page had almost no readable text") so you can see which sources need another approach.
   4. **AI extract:** the course model lists the suitable openings on the page, each with an **exact quote** from the page.
   5. **Check results (no AI):** keeps an opening only if its quote really is on the page, its kind is one we show students, and its fields are valid. Competitions and "other" are kept only when the page says they lead to a hiring programme (`leads_to_hiring`). Eligibility rules (CGPA, graduation year, age, gender, nationality) are kept only if the page states them; degrees are never guessed.
   6. **Add candidate:** `scout_add_candidate()` answers `added`, `duplicate` (already a candidate or already in `opportunities`) or `expired`.
   7. The source gets `last_scouted_at` and `last_status`: `ok` (something new was added), `nothing_new`, or `failed` (with `last_error`).
4. Every AI call is logged in `ai_runs` (`workflow = 'opportunity-scout'`, no user). Tokens and cost are not logged yet, same gap as the other workflows.

## Safety

- **No invented openings:** the quote check is done by n8n, not by the AI.
- **Text on a web page cannot give the AI orders:** the prompt says page text is information only. An admin still reads the quote and opens the link before approving (`approve_opportunity_candidate` needs the "I opened the link" tick).
- **No page text is shown to students.** Only an approved row, with the fields the scout cleaned, ever reaches `opportunities`.
- Pages are fetched like a normal browser visit, twice a week, one at a time, with a clear `User-Agent`.

## Needs

- `supabase/03_opportunity_scout.sql` (tables and functions) and `supabase/12_scout_leads_to_hiring.sql` run on live. 12 also needs `11_split_matches.sql` first.
- Credentials: `CC Supabase service` on **Get sources**, **Add candidate**, **Log AI run** and the three **Mark source** nodes; `CC Model` on **Course model**.
- Settings -> Error workflow -> `cc-error-handler`.

## First test (do this before switching it on)

1. In **Settings** set `max_sources_per_run` to **2**, then press *Execute workflow*.
2. Open **Clean page**: is the text readable and do the links look right?
3. Open **AI extract** and **Check results**: `found` is what the AI listed, `kept` is what survived, `dropped` says why the rest did not (for example `quote_not_on_page`).
4. Open **Add candidate** / **Count results**: `added`, `duplicate` or `expired`.
5. Check the admin page: the candidates appear with their quote and a "Leads to hiring" chip where it applies.
6. In Supabase, `opportunity_sources.last_status` for those two sources should have changed.
7. Set `max_sources_per_run` back to **20**, then activate the workflow.

## Known limits

- **JavaScript-built pages:** n8n reads the page as a plain download. Sources whose listings load afterwards show as `failed` with a clear reason. Those need an RSS/API address in `opportunity_sources.url` instead, or a different source.
- **Long pages:** only the first 14,000 characters are read (`max_page_chars` in Settings).
- **Admin time:** someone approves candidates a couple of times a week. Candidates whose deadline has passed drop out of the pending list on their own.

## Changes on 9 Dec (deployed, workflow still inactive)
- **AI extract** is now the OpenAI *Message a model* node (Simplify Output off). Every AI call logs input/output tokens, cost_usd and cost_pkr in `ai_runs`.
- **Clean page** decodes all HTML entities, including numeric ones like `&#039;` and `&#8217;`.
- **Check results** normalises the page and the quote the same way: entities, case, curly/straight quotes and dashes, whitespace. A quote containing "..." passes only if every piece is on the page, in order. The check itself stays, and it is what keeps unverified items off the admin page.
- Quotes that still fail are written to `ai_runs.error_message` with the page text around the opening's title.
- Prompt: evidence must be 8 to 25 words copied exactly from one place on the page, naming the opening, with no "..." and no rewording.
- First runs: Bank AL Habib gave 1 pending candidate (IT Trainee Officer Program). For SBP the vacancies are in the fetched HTML, but every listing says the recruitment drive is completed, so nothing new. About $0.0008 to $0.0011 per page.
- The live copy in n8n is set to `max_sources_per_run` 2 until Eliza says to switch it on. This file keeps 20.
