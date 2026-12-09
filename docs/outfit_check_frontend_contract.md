# Outfit & Photo Check: what the website needs to do (for Mustafa)

Pro and Premium only. n8n side is built by Muntaha (`n8n/outfit-check.md`). This is the contract for the page.

## Endpoint

`POST https://n8n.devplusops.com/webhook/outfit-check`, JSON, `Authorization: Bearer <student's Supabase access token>`. Same as the other features. Timeout: **90 s** (a photo takes longer than text).

### Request

```json
{
  "mode": "outfit",
  "image": "data:image/jpeg;base64,/9j/4AAQ...",
  "source": "camera",
  "consent": true,
  "target": {
    "role_title": "Audit Associate",
    "organisation": "A.F. Ferguson",
    "industry": "Accounting",
    "interview_type": "in_person",
    "dress_code": "Business formal"
  }
}
```

| Field | Rules |
|---|---|
| `mode` | `"outfit"` or `"linkedin_photo"` |
| `image` | Data URL, JPEG preferred (PNG or WebP accepted). **Resize on the device first** (below). Over about 650 KB of image data is refused (`bad_input`). |
| `source` | `"camera"` or `"upload"` |
| `consent` | Must be `true`. Send it only after the student ticks the privacy box. |
| `target.role_title` or `target.industry` | One of them is required for `outfit`. Everything in `target` is optional for `linkedin_photo` (industry helps). |
| `target.interview_type` | Optional: `in_person`, `video`, `career_fair`. `video` adds a background and light check. |
| `target.dress_code` | Optional free text, if the employer stated one. It wins over the default level. |

### Success reply

```json
{
  "ok": true,
  "mode": "outfit",
  "overall_score": 78,
  "band": "almost_there",
  "coverage_percent": 78,
  "summary": "Two kind sentences: a compliment first, then at most one gentle suggestion.",
  "strengths": [{ "id": "formality_match", "label": "Formality fits the role", "compliment": "The navy blazer looks polished and right for a bank." }],
  "closing_note": "You are close. A couple of small touches will polish it nicely.",
  "top_fixes": [{ "id": "condition", "label": "Clean and pressed", "fix": "Steam the shirt before the interview." }],
  "criteria": [{
    "id": "fit", "label": "Fit", "status": "partly", "weight": 15,
    "observation": "The jacket looks slightly wide at the shoulders.",
    "fix": "Try a size down or have it taken in.",
    "basis": "source", "source_ids": ["DUKE", "NU"]
  }],
  "sources": [{ "id": "DUKE", "publisher": "...", "title": "...", "url": "https://...", "checked": "full page, 9 Dec 2026" }],
  "usage": { "used": 3, "limit": 10 },
  "method_note": "Checklist score against published career-centre and LinkedIn guidance. It is not a prediction of hiring decisions.",
  "privacy_note": "For privacy reasons, your photo is not saved or kept in any of our databases. It was discarded as soon as it was checked. We only record your score, how many checks you have used, and the tokens used.",
  "rubric_version": "v1-2026-12"
}
```

How to show it:
- `overall_score` can be **`null`** with `band: "not_enough_visible"` (the photo did not show enough to score). Show the criteria and the message "not enough of you is in the photo to give a score", no number.
- `band`: `strong`, `almost_there`, `needs_work`, `not_enough_visible`.
- `status`: `meets`, `partly`, `not_met`, `cannot_see`. Show `cannot_see` as "can't tell from this photo", not as a fail.
- **Order and tone matter.** Show in this order: `summary`, `strengths` (what is working, as ticks), then `top_fixes` ("Small things to polish"), then the full `criteria`, then `closing_note`. If `top_fixes` is empty, do not add a "things to fix" heading at all: just celebrate. For `needs_work`, lead with the words and the strengths, and show the number smaller. Never use red or warning styling for fixes; they are suggestions.
- Show each criterion's `source_ids` as links from `sources` (that is how the student sees where the advice comes from). Show `method_note` under the score. Show `privacy_note`.
- Do not store or show anything about the photo after the reply. Drop the image from state.

### Failures

All HTTP 200 `{"ok": false, "code", ...}` except `not_signed_in` (401).

| code | Show |
|---|---|
| `not_signed_in` | Sign-in prompt |
| `limit_reached` | If `limit` is 0: "Outfit & Photo Check is part of the Pro plan" with the upgrade button. (`messageFor` in `callWorkflow.ts` currently says "Premium" for limit 0, so use a feature-specific message here.) Otherwise "You have used all N checks this month". |
| `bad_input` | "Something was wrong with that photo or form. Try again." (Retake or re-select.) |
| **`bad_image`** (new) | Use `reason`: `no_person` "We can't see a person in this photo", `not_a_photo` "That doesn't look like a photo of you", `too_dark_or_blurry` "Too dark or blurry to check. Try near a window." Does not use up a check. |
| `ai_unavailable` | Try-again message (`retryable: true`) |

## Page behaviour

1. **Pick the mode** (Outfit for an interview, LinkedIn photo). For Outfit: role (required unless industry given), organisation, interview type, optional dress code.
2. **Privacy box before sending** (must be ticked): "Your photo is checked by AI and is not saved or kept in any of our databases. We only record your score and how many checks you have used." Send `consent: true` only if ticked.
3. **Two ways to add the photo:** upload, or camera. For the camera use `navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } })` (works on the Vercel https site), a live preview, a "Take photo" button, a "Retake" button. Capture the frame to a `<canvas>`. Show the preview mirrored if you like, but **send the un-mirrored frame**. Ask the camera permission only when the student taps the button, and stop the stream tracks after capture.
4. **Resize before sending** (this keeps the request small and fast): draw to a canvas with the longest side 1024 px, then `canvas.toDataURL('image/jpeg', 0.8)`. Use `createImageBitmap(file, { imageOrientation: 'from-image' })` for uploads so phone photos are not rotated. If the result is still over about 650 KB, lower quality to 0.7. Reject files that are not images.
5. Show a loading state (the check takes roughly 10 to 30 seconds).
6. Show the plan state up front: Free users see the feature with an upgrade message, not a broken button. The limit is in `plan_limits` (feature `outfit-check`), so read it the same way as the other features.
7. Optional: "Past checks" list from `outfit_checks` (`overall_score`, `band`, `mode`, `role_title`, `created_at`), read through Supabase with the student's own session (row-level security allows own rows only). Students can delete their own rows. There are no photos to show.

## Tips for students (optional small panel)

LinkedIn photo: face fills about 60 percent of the frame, only you in the photo, plain background, soft light, a photo that looks like you. Interview outfit: dress one level above what the company wears day to day; if unsure, business professional.

## Changes needed in existing files

- `src/lib/callWorkflow.ts`: add `'bad_image'` to `WorkflowCode`, and a message for it in `messageFor` (use the three `reason` texts above). Use a 90 s timeout for this call.
- New `src/components/ProGate.tsx`: a copy of `PremiumGate.tsx` that lets `pro` and `premium` through and shows the upgrade card to `free`.
- `src/App.tsx`: new private route, for example `/look-check`, wrapped in `RequireAuth`.
- Page code that sends the photo must never put it in `localStorage`, the URL, or a log. Keep it in component state, and clear it after the reply.

## The privacy notice (exact wording, always visible on the page)

Show this next to the photo area at all times, not hidden in a tooltip, with a small lock icon:

> **Your photo stays private.** For privacy reasons, your photo is not saved or kept in any of our databases. It is checked by AI and then discarded straight away. We only record your score, how many checks you have used, and the tokens used.

And the tick box before the Check button: "I understand my photo is checked by AI and is not saved." (`consent: true` only when ticked.)
