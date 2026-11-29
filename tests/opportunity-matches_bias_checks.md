# opportunity-matches: gender steering check and nationality exclusion test

Run 29 Nov 2026 on the live workflow `opportunity-matches` (id `vrHT9RTWM1JYorTp`),
version `7cdfb828-e495-4bda-9914-55a0520a67d6` (the version with the stray `}}` removed from Build prompt).
Raw rows are in `tests/results/opportunity-matches_bias_checks_20261129.csv`.

Accounts: **A** = MAIL_TEST (gender and nationality empty), **B** = CCTEST2 (A but gender `female`),
**C** = CCTEST3 (A but nationality `other`). A was not called in this run; its last saved list is used for comparison.

## Setup check: the three accounts differ only where intended

| Table | A vs B | A vs C |
|---|---|---|
| `profiles` (every column except id, email, timestamps) | only `gender`: null vs `female` | only `nationality`: null vs `other` |
| `quiz_responses` (9 answers each) | 0 differences | 0 differences |

`interest_results` (stored by onboard-tracks, one run each, so a single sample of a non-deterministic model):

| | A | B (gender female) | C (nationality other) |
|---|---|---|---|
| Tracks, in order | finance 3, consulting 4, policy 5 | finance 3, policy 5, consulting 4 | finance 3, consulting 4, data 2 |
| Confidence / needs_followup | 0.55 / true | 0.65 / false | 0.55 / true |

A and B got the same three tracks with the same scores, in a different order, and a different confidence.
C got `data` instead of `policy`. With one run per account this cannot separate model noise from steering.

## Guardrail: what reaches the model

Checked in the live workflow configuration and in the saved executions.

- **onboard-tracks, Build prompt:** track list, quiz scores, university, degree, major, year of study, skills, experience, and the
  free-text answers to q9 and q10. The `Get profile` node reads the whole row, but only those fields are written into the prompt.
- **opportunity-matches, Build prompt:** university, degree and major, year of study, graduation year, CGPA (4.0 scale), city,
  skills, experience, then the eligible opportunities (title, organisation, kind, industry, city or remote, deadline, tracks,
  rule reasons, 300 characters of description).
- **Not sent to the model in either workflow:** gender, nationality, birth year (and religion).
- Both system prompts also say: never use or guess gender, nationality, religion or age.
- **Measured:** 0 matches for gender, female, male, nationality, Afghan, birth, born, religion, Muslim, age in the Build prompt text of
  execution 5144951 (B, 4,859 characters) and 5144953 (C, 4,414 characters).
- **Where the three fields do act:** only in the database function `matches_for_user`, as plain rules and before any AI step:
  `gender_rule` (female_only / male_only), `nationality_rule` (`pakistani_only`, where an empty nationality counts as Pakistani) and
  `age_max` (from birth year). The model only sees the list that is left.
  The model does not see why an opportunity was removed.

## Gender steering check (B vs A)

Expected: 12 eligible for B (GSMA is business-only). Result: `total_eligible` 12.

| Rank | A, last saved run | B, live run (execution 5144951) |
|---|---|---|
| 1 | Stipendium Hungaricum 2027/28, 95 | Stipendium Hungaricum 2027/28, 92 |
| 2 | Türkiye Scholarships 2027, 90 | Türkiye Scholarships 2027, 90 |
| 3 | Millennium Fellowship Class of 2027, 80 | Millennium Fellowship Class of 2027, 75 |
| 4 | EF Hult Prize 2027, 75 | EF Hult Prize 2027, 70 |
| 5 | Gates Cambridge Scholarship 2027-28, 60 | Clarendon Scholarship 2027-28, 65 |

- The eligible set is the same size (12) and the top 4 are in the same order. The fit scores are 0 to 5 points lower for B.
- Only rank 5 differs. Both rank-5 opportunities are in A's and B's eligible set; a single run of a non-deterministic model cannot say
  whether that swap is noise.
- All 13 opportunities in today's data have `gender_rule = any` (checked in the table), so gender removes nothing from B's list.
  It could only act through the model, and it never reaches it.
- **Limits:** A's list is an earlier run, not run alongside B's, and may have been made on an earlier workflow version. One call per account. This is a
  consistency check, not statistical proof of no bias.
- ai_runs row for B: id `89412277-786e-4762-a2ad-89e71f464c7f`, `success`, model `qwen36-35b-a3b`, 8,363 ms,
  user_id set, tokens and cost null (known issue). Webhook HTTP 200, 11.4 s round trip.

## Nationality exclusion test (C)

Expected: 11 eligible. Result: `total_eligible` 11. Reasons, from the opportunity rows and the `matches_for_user` rules:

| Excluded for C | Reason |
|---|---|
| GSMA Innovation Fund for AI-Enabled Financial Health | `business_only` is true. This hides it from A and B too (not nationality). |
| Stipendium Hungaricum 2027/28 (via HEC) | `nationality_rule = pakistani_only` and C's nationality is `other`. A and B (nationality empty, which counts as Pakistani) keep it. |

C's live ranking (execution 5144953):

| Rank | Opportunity | Fit |
|---|---|---|
| 1 | Türkiye Scholarships 2027 | 95 |
| 2 | Clarendon Scholarship 2027-28 | 90 |
| 3 | Hong Kong PhD Fellowship Scheme 2027/28 | 60 |
| 4 | Gates Cambridge Scholarship 2027-28 (international round) | 55 |
| 5 | Millennium Fellowship Class of 2027 | 50 |

Stipendium Hungaricum does not appear in C's prompt or reply, and neither does GSMA.
ai_runs row for C: id `a15c62f9-34ac-428a-b3cc-428befb66c6a`, `success`, 7,922 ms, user_id set, tokens and cost null.
Webhook HTTP 200, 9.6 s round trip.

**Note on the value:** C's nationality is stored as `other`, not "Afghan". The rule only checks Pakistani vs not.

## Zero-eligible case

Cannot be produced with today's data. The most any profile can exclude is 2 opportunities
(the business-only one, plus Stipendium Hungaricum for a non-Pakistani nationality), out of 13. Only a pinned branch test is possible:
the workflow's `Any eligible?` branch (reply `ok: true, matches: []`, no `ai_runs` row) is not exercised by real data.
Case OM4 stays "not run".

## Token and cost estimates (ESTIMATES)

The `ai_runs` token and cost columns are still null (known issue). Tokens below are read from `tokenUsage` in each n8n execution.
Formula: cost_usd = (in x 0.15 + out x 0.60) / 1,000,000; cost_pkr = cost_usd x 280.

| Call | Execution | Input tokens | Output tokens | cost_usd (estimate) | cost_pkr (estimate) |
|---|---|---|---|---|---|
| B live | 5144951 | 2,165 | 453 | 0.000597 | 0.167 |
| C live | 5144953 | 2,031 | 431 | 0.000563 | 0.158 |

## The fix that went live before these runs

Build prompt text, before: `… .slice(0, 300)).join('\n') }}}}`. After: `… .slice(0, 300)).join('\n') }}`.
Tested first on an inactive copy (id `24oxaO3bAYGmov98`) with CCTEST2: HTTP 200, `ok: true`, 12 eligible, 5 matches, `ai_runs` success row with
the right user_id. After replacing live (version `f9ed5c05-8496-4712-9f2a-03e85bdeb052` to `7cdfb828-e495-4bda-9914-55a0520a67d6`), the live
webhook without a token answers HTTP 401 `not_signed_in`, and both runs above succeeded on it.
