# plan-upgrade: live acceptance test

Run by Mustafa on 8 Dec 2026, about 11:00 PKT, against the published workflow
(`https://n8n.devplusops.com/webhook/plan-upgrade`). Test account: mu57afashahbaz@gmail.com. Its plan **before the test was premium**.

| # | Case | How | Expected | Result | What we saw |
|---|---|---|---|---|---|
| 1 | Upgrade to Pro | Pricing → Upgrade page, **Switch to Pro** button on careercoach-pk.vercel.app | ok, plan pro | ✅ Pass | Page: "You're on Pro now". `profiles.plan` read back = `pro` |
| 2 | Downgrade to Free | Same page, **Switch to Free** | ok, plan free | ✅ Pass | Page: "You're on Free now". On reload Free was marked Current |
| 3 | Upgrade to Premium | Same page, **Switch to Premium** | ok, plan premium | ✅ Pass | Page: "You're on Premium now". `profiles.plan` read back = `premium` |
| 4 | Signed out (no token) | Browser console fetch, no Authorization header | 401 not_signed_in | ✅ Pass | `401 {"ok":false,"code":"not_signed_in"}` |
| 5 | Bad token | Browser console fetch, `Bearer nope` | 401 not_signed_in | ✅ Pass | `401 {"ok":false,"code":"not_signed_in"}` |
| 6 | Bad plan | Signed in, `{"plan":"gold"}` | bad_input | ✅ Pass | `200 {"ok":false,"code":"bad_input","retryable":false}`, and the plan stayed `premium` |
| 7 | No plan | Signed in, `{}` | bad_input | ✅ Pass | `200 {"ok":false,"code":"bad_input","retryable":false}` |
| 8 | Old site address | From career-coach-pink.vercel.app, no token | Allowed by CORS, 401 | ✅ Pass | `401 {"ok":false,"code":"not_signed_in"}` (the browser was allowed to read it) |

**Account restored:** back on `premium` (its original plan), read back from `profiles` after the last test.
