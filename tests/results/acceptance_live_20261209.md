# Live acceptance tests, 9 Dec 2026

Run on the live site (careercoach-pk.vercel.app) on Eliza's own Premium account, through the website as a student would use it, by Claude working in Eliza's browser at her request. Not run by the builders. Times are Pakistan time. Each run was checked in `ai_runs` afterwards.

Tests were chosen so they add results without changing the account's real data. Where a test had to change something (Base CV, onboarding step), it was put back and checked (see "What was changed and restored").

| Workflow | What was done | Expected | What happened | `ai_runs` | Result |
|---|---|---|---|---|---|
| opportunity-matches | Matches → Refresh my matches | A ranked list, each with why the student qualifies and what they're missing | "Showing 8 of 37 opportunities you're eligible for". All 8 cards have a fit score, "Why you qualify" and "What you're missing". The top match changed from the previous list | success, 11.7 s (09:47) | **Pass** |
| linkedin-import (bad link) | Edit details → `https://example.com/in/not-linkedin` → Import | Rejected with a clear message, no paid call | "That doesn't look like a LinkedIn profile link." No `ai_runs` row (stopped in the browser before n8n) | none | **Pass** |
| linkedin-import | Edit details → own consenting profile (`/in/eliza-fatima-161j161b`) → Import, not saved | Fills only empty fields; existing details untouched | "We filled in 2 fields from LinkedIn. Check them below." Added an experience (Marketing Intern, LUMSx, Sep 2026). Name, city, university, degree, major, year, CGPA unchanged | success, 7.7 s (09:48) | **Pass** |
| cv-review | CV studio → Something else → role "Marketing Management Trainee", org "Sample FMCG Co", a short made-up job ad → Review my CV | Line-by-line suggestions that only reword the CV, run counted | 4 suggestions plus a summary. Each quotes the CV line, gives a rewording and a reason. Counter went from 40 to 39 of 40. Suggestions left undecided, so the CV is unchanged | success, 10.4 s (09:49) | **Pass**, with one observation (below) |
| cv-import | Edit details → upload a fictional one-page test CV (`acceptance_test_cv_fictional.pdf`, "Ayesha Rahman") | Fills empty fields from the CV and nothing invented | "We filled in 3 fields from your CV." Both experiences (Brand Intern, Sample Foods Ltd, Jun–Aug 2025; Events Lead, IBA Marketing Society, Sep 2024–May 2025) with the right descriptions, all 5 skills and both languages (English, Urdu), exactly as in the PDF. Existing details untouched | success, 5.7 s (09:51) | **Pass** |
| onboard-tracks | Onboarding step set back to the quiz, quiz finished without changing any answer → See my tracks | Exactly 3 tracks with reasons from the student's own answers and details | 3 tracks (Marketing, Data, Finance), confidence 50%. Each reason cites the real quiz scores (9 and 6) and the student's own fundraiser answer; the third cites the Management Sciences background correctly | success, 8.5 s (09:54) | **Pass**, with one wording note (below) |

## Observations

1. **cv-review, mild reframing.** The CV line "research how its course content is created" was suggested as "conducted consumer research to inform marketing strategies". It adds no new job, number or skill, but "consumer research" goes a little beyond the original line. Worth a look at the prompt's "only reword" rule.
2. **onboard-tracks, wording.** The new reasons talk about the student in the third person ("Their pride in organizing…") instead of "you". The page around them says "you".
3. **Older saved track report, wrong major.** The track report saved before this test (shown on the dashboard until now) said "Your major in Accounting and Finance" for a Management Sciences student. The new report gets it right. The old wording may come from an earlier profile edit, so it isn't counted as a failure, but it's worth checking that reasons only use current profile fields.
4. **LinkedIn link saved even when the import isn't.** Pressing Import saves the link to `profiles.linkedin_url` straight away (by design, per `AboutYou.tsx`), even if the student never presses Save. Here it was the account owner's own link.

## What was changed and restored

- **Base CV.** Uploading a CV replaces the Base CV at once. The original (4,405 characters) was copied in the browser first, the fictional CV was uploaded, and then the original was pasted back and saved. After a reload its SHA-256 matched the original exactly. The browser copies were deleted.
- **Onboarding step.** Set from `done` to `quiz` with one SQL update so the quiz could be finished again. Finishing it set it back to `done`. The saved quiz answers were compared before and after (question, option and an MD5 of the text answer) and are identical.
- **Left behind:** one new `interest_results` row (the new track report), one `cv_suggestions` set (4 undecided suggestions), the refreshed matches, the LinkedIn link on the profile, and 5 `ai_runs` rows. Usage: 1 each of CV reviews, CV imports, LinkedIn imports, career track reports and match refreshes on a Premium account.
