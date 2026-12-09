# Outfit & Photo Check: design ideas (for Mustafa)

Written after reading the live code: `Vent.tsx`, `VentDock.tsx`, `PremiumGate.tsx`, `tokens.css`, `App.tsx`. Ideas only; you decide. The aim is for it to feel like it was always part of Career Coach, not bolted on.

## 1. Where it lives

- **A launcher card on the Dashboard** (and a link in the nav) called "Outfit & Photo Check" with a **Pro** label. Clicking it opens a **full-height pop-up panel** in the same spirit as the Vent pop-up (`VentDock`): focus moves in, Escape or the close button closes it, focus returns to the card.
- **The same thing as a real page** at a private route (for example `/look-check`, wrapped in `RequireAuth`) so there is a link to share and a place for "Past checks". The pop-up and the page should use the same component, as Vent does with `useVentChat`.
- Open on a page of its own on mobile; a pop-up is fiddly with a camera.

## 2. The Pro label

- Small pill next to the title and on the launcher card: **Pro**. Use the seaweed colour (`--green` fill, `--on-green` text) with a tiny orange dot, so it reads clearly. The old `chip gold` is now a grey alias in `tokens.css`, so it will not stand out.
- Free students still see the feature: a preview and an upgrade card, built as `ProGate` (a copy of `PremiumGate`). Show a **blurred sample result** behind the card ("here is what a check looks like") with Bara and a button "Upgrade to Pro". Pro and Premium students go straight in. Premium sees a quiet line: "Premium: 30 checks a month".
- Show the allowance, for example "7 of 10 checks left this month", using the existing `useAllowance` hook.

## 3. Look and feel (use what is already there)

- Ivory Mist page, white `.card` panels, seaweed headings in the serif (Gambetta), Plus Jakarta Sans for the rest, Gulf orange only for the primary button (`.btn pri`) and the focus underline. Do not use orange for text on ivory (it fails contrast, as `tokens.css` explains). Use Cider Pear for ticks and the score ring, never for text.
- **Bara** carries the personality: reuse an existing pose from `BaraPose` for the header, and a "thinking" pose while the check runs. If you want one new pose, "Bara holding up a mirror" suits the feature. Keep the bubble-and-avatar rhythm from Vent.
- No stock icons or generic gradients. Flat panels, thin borders, the existing shadow tokens.

## 4. The flow (four calm steps, one screen each on mobile)

1. **Pick** one of two large cards: "Interview outfit" and "LinkedIn photo", each with a one-line promise ("Dressed one level above the role" / "A photo that looks like you at your best").
2. **About the interview** (outfit only): role, company, interview type (in person, video, career fair), optional dress code. Short, friendly labels.
3. **The photo.** Two tabs: **Upload** and **Take a photo**.
   - Camera: a live view with a **soft guide overlay**. For LinkedIn, an oval and shoulders outline that matches the "face fills about 60 percent of the frame" tip. For outfit, a full-length frame. A round shutter button, a 3-2-1 countdown option so they can step back, and "Retake" / "Use this photo".
   - Lighting hint that reacts: "A window in front of you works best."
   - The **privacy line is permanently visible here** (wording in the contract), with a lock icon, and the tick box beside the Check button.
4. **Result** (below).

## 5. Showing the result kindly

Follow the order the reply is built for: warm summary, **What's working** (green-pear ticks, one line each), **Small things to polish** (at most three, as gentle cards on `--paper-2`, not red, not warning icons), then "See all the details" (an accordion like the Tracker or Interview report) with each criterion, what we saw, and source chips that link out. End with the `closing_note`.

- Score: a quiet ring or bar in Cider Pear, with the **band in words first** ("Almost there") and the number smaller. If `overall_score` is `null`, show no number, only the kind explanation and "Try again with a photo that shows a bit more".
- Treat `cannot_see` as "can't tell from this photo", with a neutral dash, not a fail.
- Under the score, a small honest line: the `method_note`. People trust a tool that says what it is.
- Buttons: "Check another photo" and "Save this tip list" (print or copy the fixes as text; no photo involved).
- Loading: Bara animation with rotating plain lines ("Looking at the fit…", "Checking the light…"). No fake progress bar; it takes 10 to 30 seconds.

## 6. Small touches that make it catchy

- A **before and after** habit: after the first result, a prompt "Made a change? Check again" that keeps the last two scores side by side (scores only, there is no stored photo).
- A "Past checks" strip from `outfit_checks` (score, band, role, date), with a delete button, as Vent has "Delete my history".
- Pre-fill the role and company from a tracker entry (there is already a tracker) with a "Use a tracked application" picker, the way CV Studio does.
- Short tip cards while the camera is open (suit, shalwar kameez, video-call background), written in the site's voice.

## 7. Must-haves (not optional)

- Privacy wording always visible; photo kept only in component state; revoke object URLs and **stop the camera tracks** after capture and on close.
- Ask for the camera only when the student taps the button; handle "permission denied" with a friendly message and the Upload tab.
- Keyboard and screen reader support: labelled buttons, `aria-live` on the result, alt text on the preview ("Your photo, shown only to you"), `prefers-reduced-motion` respected.
- Handle every reply code from the contract, including the new `bad_image`.
- Test on a real phone (front camera, portrait, rotated photos) before calling it done.
