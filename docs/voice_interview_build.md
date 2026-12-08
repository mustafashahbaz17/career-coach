# Interview practice by voice: what was built (8 Dec)

Built from Muntaha's `voice_interview_spec.md`. Website only: **no workflow changes**. Questions still come from
`interview-questions` and every answer still goes to `interview-grading` in the same shape as a typed answer.

## How it works

1. On **/interview**, the setup has **Answer by: Typing / Speaking** (Typing is the default). The choice holds for
   the whole session.
2. Speaking, for each question:
   - The site loads the voice SDK (only now, never on other pages) and starts **one call** for that question with
     `variableValues: { question, question_number, total_questions, role_title }`.
   - The question is also on screen, and the usual timer runs.
   - The student's words appear as they speak (`message` events with `role: 'user'`; unfinished words shown in grey).
   - **Done answering** stops the call. The text goes into an editable box ("Fix any names or numbers"), then
     **Submit answer** sends it to `interview-grading` with `seconds_taken` measured at **Done answering**.
   - If the time runs out mid-answer, the call stops and what was heard is sent (like a typed answer when time's up).
   - Nothing said → `answer_text: null`.
3. Mic blocked or any SDK error → "We couldn't use your microphone. You can type your answer instead." That
   question carries on by typing (timer unchanged); the next question tries voice again.
4. Leaving the page or ending the session stops any call (`pagehide` and unmount), including a call that is
   still connecting (tested). Note: the spec mentions "the existing abandon call" when leaving the page, but the
   page has never abandoned on leave (only **End session** does). So leaving stops the voice call and the session
   stays `in_progress`, exactly as it does for typed answers today.

**Bara the interviewer** (`src/components/mascot/BaraInterviewer.tsx`): our own capybara in a charcoal suit and an
orange tie at a desk with his clipboard. Pure SVG + CSS.
- Speaking (between `speech-start` and `speech-end`): the mouth opens with `agent.getAudioBands().level`
  (read every animation frame) and his head bobs.
- Listening: a slow nod and a blink every few seconds.
- Idle: still, clipboard up.

`getAudioBands()` measures the agent's audio, not the microphone, and the mouth only moves while the agent is
speaking, so the student's voice never moves it. With reduced motion there's no bob or nod.

## What the SDK sends (read from `voice-agent-sdk.js` itself, 8 Dec)

- **Events:** `call-start`, `call-end {durationSec, reason}`, `speech-start` / `speech-end` (from the agent's
  `lk.agent.state`), `message {type: 'transcript', role, text, final}`, `error {code, message}`, `mic-change`.
- **Roles:** `role` is `'user'` when the speaker is the embed participant (`embed_user_…`), otherwise
  `'assistant'`. So the student's speech does come back as `message` events, **if the agent's speech-to-text sends
  them**. That part is the one we still need to see live (below).
- **Other:** the SDK runs on LiveKit (WebRTC). The `call-start` event exists, but the site doesn't wait for it,
  as the spec asked.

## Tests

- **Local** (`scripts/voice-test/`): the built site, a fake backend and a stand-in SDK with the same events.
  **17 / 17 passed:**
  - full 3-question interview by voice;
  - edited text is what gets graded;
  - silence sends null;
  - one call per question;
  - mouth moves only while speaking;
  - mic denied falls back to typing;
  - time running out sends what was heard;
  - reduced motion;
  - ending the session while a call is still connecting hangs it up (Bara never speaks);
  - plain Typing unchanged (submit, and time running out);
  - no page errors;
  - phone width.
- **Grading changes** (same day): `interview-grading` 23 / 23, `interview-questions` 24 / 24 (see their guides). The live 8 Dec run on Mustafa's Premium account graded all 3 answers and showed the summary..
- **Not tested live yet: real speech coming back as text.** Our test machine can't reach `embed.zopyop.ai`, and no
  one has spoken into a live call yet. To check (2 minutes), on the live site with a Premium account:
  1. Choose Speaking, then start a 3-question interview.
  2. Answer out loud.
  3. Your words should appear under Bara while you talk.
  4. Click Done answering, then Submit answer.

## Needed before it shows on the live site

- **Vercel → Settings → Environment Variables:** add `VITE_VOICE_EMBED_TOKEN` (the embed token from Muntaha's
  spec; it's public by design), then redeploy. Without it, the Speaking option stays hidden, so the site is safe
  to deploy before this.
- The **Privacy page** has a new short section, "Practising interviews by voice"
  (`docs/content/privacy_page.md`). Wasit: please check the wording.
- **Open question for Muntaha:** does the voice platform keep call recordings or transcripts, and for how long?
  The privacy text only says what Career Coach saves (the text, never a recording). If the platform keeps
  anything, we should say so there.
