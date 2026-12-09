# Voice interview practice: what was built

**Updated 9 Dec** for Eliza's brief "Voice interview changes" (voice only, company rounds, 3 raters, report and PDF).
The first version (8 Dec: Typing or Speaking, one call per question) is replaced by this.

Branch: `interview-presets-web` (pushed, **not merged**). The two workflows are in `n8n/interview-questions.json`
and `n8n/interview-grading.json`, with their guides.

## What the student sees (website)

1. **Interview practice is Premium only and voice only.**
   - Free and Pro see the Premium gate with the Upgrade button.
   - Premium sees "x of 5 voice interviews left this month". The number is read from `plan_limits`
     (`interview-voice`), the same source the workflow checks.
2. **Setup.**
   - **Company:** "Any role", or each company that has presets. The list comes from `interview_presets`. The
     database decides what each student sees: students get live presets, and admins also get drafts, marked
     "(draft, admins only)".
   - **Round:** with a preset, the question count and time per answer are the preset's ("4 questions, 2 minutes
     per answer, as in this round"), so the 3/5/8 and minute buttons are hidden.
   - **"Any role"** works as before: role or tracker application, optional track, 3/5/8 questions, 1/2/3 minutes.
   - **Consulting case interviews** (McKinsey, BCG, Bain, Deloitte, PwC, EY, KPMG) have their own group in the
     company list, and the round is "Case interview".
     - The setup explains: one business case in 5 parts, up to 4 minutes each, facts read first, pen and paper
       ready, and take a moment to plan on the first part.
     - In the interview, each part shows its facts and figures as a paragraph above the question, labelled
       "Part 1 of 5".
     - *"More room on the first part":* I read this as the 240 s per part plus the advice to plan first, not
       extra seconds only on part 1, so every part keeps the same timing for words-per-minute and "within time".
       Say if you want extra time on part 1.
   - **Fluency reminders** switch, on by default.
3. **Before anything is created,** the site checks the microphone and loads the voice service. If either fails,
   the student sees the exact reason with **Try again**, and no session is created or counted. The reasons:
   - microphone blocked (with how to allow it);
   - no microphone;
   - microphone in use by another app;
   - voice service didn't load;
   - call couldn't start;
   - browser not supported.
4. **Each question is one voice call.**
   - Bara reads the question; it's also on screen.
   - **The timer and `seconds_taken` start when Bara finishes reading** (his first `speech-end`), so long
     questions don't eat into the answer time. If he never starts speaking, the clock starts 8 s after the call
     goes live. If he starts but no `speech-end` arrives, it starts 45 s later at most.
   - The student's words appear as they speak. They click **Done answering**, check and correct the text, then
     click **Submit answer**.
   - If time runs out, what was heard is sent. Saying nothing sends `answer_text: null`.
   - If the call fails mid-question, the reason is shown with **Try again**, which re-asks the same question.
     There is no typing fallback (Eliza's decision).
5. **At the end,** the report is shown: band, score, headline, each company behaviour, delivery, the fluency tip
   (only if the switch was on), what went well, what to work on and next steps.
   - **Download report (PDF)** builds the PDF in the browser from `interview_sessions.report`.
   - Past sessions with a report also have the download button.
6. **Copy updated** on the landing page, pricing (row "Voice interview practice", reading `interview-voice`),
   dashboard, walkthrough and privacy page. The Typing line is gone from privacy, so Wasit should check it.

## Tests

- **Website** (`scripts/voice-test/test_voice.py`, built site + fake backend + stand-in voice SDK): **35 / 35**.
  - a full Reckitt round by voice;
  - consulting cases: their own picker group, case wording, facts shown above the question and sent to Bara;
  - the picker, with drafts marked;
  - preset format hides the controls;
  - start sends `preset_id` and `fluency_feedback`;
  - the timer waits while Bara reads, including a 10 s question;
  - `seconds_taken` excludes reading;
  - edited text is graded, silence sends null;
  - report on the page and in the PDF (checked with pdftotext);
  - fluency off: no tip on the page or in the PDF;
  - mic blocked: reason shown, no session created;
  - call failure: Try again works;
  - time-up;
  - ending while connecting leaves no call running;
  - Any role;
  - Free plan sees the gate;
  - reduced motion;
  - phone width.
- **interview-questions** in a real local n8n: **34 / 34** (see its guide), including consulting cases.
- **interview-grading** in a real local n8n: **34 / 34** (see its guide), including R3b: the report has exactly the
  keys the website's PDF reads, and K1 to K4 for consulting cases (case rubric, grader notes never shown).
- **Not tested live yet:**
  - **Real speech coming back as text.** In Mustafa's live try (9 Dec), the call connected and reached
    "Listening" in his Chrome. His own attempt hit the microphone error, most likely the site's microphone
    permission. Nobody has spoken an answer on live yet.
  - **The preview deployment can't test voice:** the token is Production-only, and preview addresses aren't
    allowed by the voice platform. So voice is tested after the merge, or on `localhost:5173`.

## Release order (nothing goes live until all of these are done)

1. **Muntaha:** re-import both workflows over the published ones (same paths and error handler) and publish.
   Until then the live engine still counts the old `interview-session` limit (30).
2. **Eliza:** set the presets to live once the framework wording is final. Until then students see only
   "Any role", while the landing page and the Premium gate name the five companies. So don't merge before this.
3. **Mustafa:** re-record the walkthrough clip for interview practice. `record.py` has the new voice steps; it
   needs the fake SDK route and fake-microphone flags from `test_voice.py`.
4. **Then:** merge `interview-presets-web` into main. Mustafa does one full company-round interview by voice on
   live with a Premium account and downloads the PDF (the brief's "done when").

## Open points

- **Limit:** the brief says both 10 and 5. `plan_limits` has `interview-voice` = Premium 5, and everything reads
  that table, so changing the number there is enough.
- **Band thresholds:** Ready ≥ 7.5, Nearly there ≥ 5.5, else Needs practice. This is a proposal; please confirm.
- **Extra questions when a preset is short:** they come from our question bank's general questions, not the
  model, so every question asked is one the team wrote. Say if you want the model instead.
- **Fluency reminders may never fire on live** if the voice platform's speech-to-text removes "um" and "uh" from
  transcripts, as many do by default. Check one real transcript first.
- **Privacy:** the voice provider records calls and keeps transcripts (Muntaha, 9 Dec). The privacy page says so.

## Shared contracts: draft wording for Eliza (not edited by me)

- **interview-questions request:** adds optional `preset_id` (uuid) and `fluency_feedback` (boolean, default
  true). With `preset_id`, the count and time come from the preset.
- **interview-questions reply:** adds `seconds_per_answer` (the session's time per answer, for the timer).
- **interview-grading request and reply:** unchanged. After the last answer, the report is in
  `interview_sessions.report` (shape in `n8n/interview-grading.md`).
