# Local test of voice interview practice (voice only, company presets, report + PDF) on the built site,
# with a fake backend (scripts/walkthrough-clips/record.py) and a stand-in voice SDK (fake_sdk.js).
# Build first with VITE_VOICE_EMBED_TOKEN=ek_test_local (plus the test values in scripts/walkthrough-clips),
# serve on :4175, then run this.
import asyncio, json, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "../walkthrough-clips"))
import record as R
from playwright.async_api import async_playwright
OUT = os.path.join(HERE, "out"); os.makedirs(OUT, exist_ok=True)
FAKE = open(os.path.join(HERE, "fake_sdk.js")).read()
DENY_MIC = "navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));"
graded = []
results = []
def check(name, ok, saw=""):
    results.append((name, ok)); print(("PASS " if ok else "FAIL ") + name + (" :: " + str(saw)[:300] if saw else ""))

async def n8n(route, req):
    if req.method == "POST" and "interview-grading" in req.url: graded.append(json.loads(req.post_data or "{}"))
    return await R.n8n(route, req)

async def sdk(route, req):
    await route.fulfill(status=200, headers={"content-type": "application/javascript"}, body=FAKE)

async def page_for(b, mode="ok", reduced=False, mobile=False, clock=False, plan="premium", extra_init=""):
    R.DB.clear(); R.DB.update(R.fresh_db()); R.DB["profiles"][0]["plan"] = plan; R.STARTS.clear()
    ctx = await b.new_context(viewport={"width": 390, "height": 844} if mobile else {"width": 1280, "height": 900},
                              reduced_motion="reduce" if reduced else "no-preference", accept_downloads=True, permissions=["microphone"])
    await ctx.add_init_script("sessionStorage.setItem('cc-splash-seen','1'); window.__voiceMode = %s;" % json.dumps(mode) + extra_init)
    await ctx.add_init_script(f"localStorage.setItem('sb-abcdefghijklmnop-auth-token', {json.dumps(json.dumps(R.SESSION))})")
    await ctx.route(R.SUPA + "/**", R.supa)
    await ctx.route("https://n8n.test/webhook/**", n8n)
    await ctx.route("https://embed.zopyop.ai/**", sdk)
    p = await ctx.new_page()
    if clock: await p.clock.install()
    errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
    await p.goto(R.SITE + "/interview")
    await p.wait_for_selector("text=Set up your interview" if plan == "premium" else "h1:has-text('Interview practice')")
    return ctx, p, errs

async def pick_preset(p, company="Reckitt", preset="p-reckitt-video"):
    await p.locator("label:has-text('Company') select").select_option(company)
    await p.locator("label:has-text('Round') select").select_option(preset)

async def pdf_text(p, button="button:has-text('Download report (PDF)')", name="report"):
    async with p.expect_download() as dl:
        await p.click(button)
    path = os.path.join(OUT, f"{name}.pdf"); await (await dl.value).save_as(path)
    return subprocess.run(["pdftotext", "-layout", path, "-"], capture_output=True, text=True).stdout

async def answer_question(p, expect="60,000"):
    await p.wait_for_selector(f".iv-heard:has-text('{expect}')", timeout=6000)
    await p.click("button:has-text('Done answering')")
    await p.click("button:has-text('Submit answer')")

async def main():
    R.AI_DELAY = 0.2
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"])

        # 1. A full Reckitt preset interview by voice, report and PDF
        ctx, p, errs = await page_for(b)
        check("No Typing option anywhere", await p.locator("text=Typing").count() == 0)
        check("SDK not loaded before Start", not await p.evaluate("!!window.VoiceAgentSDK"))
        opts = await p.locator("label:has-text('Company') select option").all_inner_texts()
        check("Company picker: Any role first, then each company once", opts[0].startswith("Any role") and opts[1:] == ["Reckitt", "Unilever", "McKinsey"], opts)
        await p.locator("label:has-text('Company') select").select_option("Unilever")
        rounds = await p.locator("label:has-text('Round') select option").all_inner_texts()
        check("Draft presets are marked for admins", any("draft" in r for r in rounds), rounds)
        await pick_preset(p)
        check("With a preset, the 3/5/8 and minutes controls are hidden", await p.locator("legend:has-text('Questions')").count() == 0 and await p.locator("text=3 questions, 2 minutes per answer").count() == 1)
        check("Fluency reminders switch is on by default", await p.get_attribute("button[role=switch]", "aria-checked") == "true")
        check("Allowance reads interview-voice (5 a month)", await p.locator("text=5 of 5 voice interviews left this month").count() == 1)
        await p.screenshot(path=f"{OUT}/0-setup.png", full_page=True)
        await p.click("button:has-text('Start interview')")
        await p.wait_for_selector(".bi-speaking", timeout=5000)
        st = R.STARTS[-1] if R.STARTS else {}
        check("Start sends preset_id, fluency_feedback and the preset's format", st.get("preset_id") == "p-reckitt-video" and st.get("fluency_feedback") is True and st.get("question_count") == 3 and st.get("seconds_per_answer") == 120 and st.get("role_title") == "Management Trainee (RMT) at Reckitt", st)
        await p.wait_for_timeout(250)
        ry1 = await p.get_attribute(".bi-mouth", "ry"); await p.wait_for_timeout(130); ry2 = await p.get_attribute(".bi-mouth", "ry")
        t_reading = await p.inner_text(".iv-timer")
        await p.screenshot(path=f"{OUT}/1-speaking.png")
        check("Mouth moves while Bara speaks", float(ry1) > 0.5 or float(ry2) > 0.5, f"ry {ry1}, {ry2}")
        check("Timer waits while Bara reads the question", t_reading == "2:00", t_reading)
        await p.wait_for_selector(".bi-listening", timeout=4000)
        await p.wait_for_timeout(300)
        check("Mouth closed while listening", float(await p.get_attribute(".bi-mouth", "ry")) == 0)
        await p.wait_for_selector(".iv-heard:has-text('60,000 rupees')", timeout=5000)
        await p.screenshot(path=f"{OUT}/2-listening.png")
        calls = await p.evaluate("window.__voice.calls")
        check("Call started with the agent and the 4 variables", calls[0]["agentId"] == "0b6ec39a-1a3a-40a4-b572-654ffec92c5e" and calls[0]["vars"]["question_number"] == "1" and calls[0]["vars"]["total_questions"] == "3" and calls[0]["vars"]["role_title"] == "Management Trainee (RMT) at Reckitt", calls[0])
        await p.click("button:has-text('Done answering')")
        await p.wait_for_selector("textarea#iv-answer")
        val = await p.input_value("#iv-answer")
        check("What was heard is put in an editable box", val == "I organised our society fundraiser and we raised 60,000 rupees.", val)
        await p.fill("#iv-answer", val.replace("60,000", "65,000"))
        await p.screenshot(path=f"{OUT}/3-review.png")
        await p.click("button:has-text('Submit answer')")
        await p.wait_for_selector("text=Next question")
        g = graded[-1]
        check("Edited text sent to interview-grading", g["answer_text"] == "I organised our society fundraiser and we raised 65,000 rupees." and g["question_index"] == 0 and g["action"] == "answer", g)
        check("seconds_taken counts from when Bara finished reading (not the reading itself)", isinstance(g["seconds_taken"], int) and 0 <= g["seconds_taken"] <= 2, g["seconds_taken"])
        await p.screenshot(path=f"{OUT}/4-feedback.png")
        await p.evaluate("window.__voiceMode = 'silent'")
        await p.click("button:has-text('Next question')")
        await p.wait_for_selector(".bi-listening", timeout=5000)
        await p.click("button:has-text('Done answering')")
        await p.click("button:has-text('Submit answer')")
        await p.wait_for_selector("text=Next question")
        check("Saying nothing sends answer_text null", graded[-1]["answer_text"] is None and graded[-1]["question_index"] == 1, graded[-1])
        await p.evaluate("window.__voiceMode = 'ok'")
        await p.click("button:has-text('Next question')")
        await answer_question(p)
        await p.wait_for_selector("text=Download report (PDF)", timeout=6000)
        await p.screenshot(path=f"{OUT}/5-report.png", full_page=True)
        page_txt = await p.inner_text(".iv-report")
        check("Report shows the band, each behaviour, delivery and the fluency tip", await p.locator("h3:has-text('Nearly there')").count() == 1 and all(x in page_txt for x in ["Own", "Create", "Care", "Deliver", "Not shown", "138 words a minute", "3 of 3 answers", "Try pausing"]), page_txt[:300])
        txt = await pdf_text(p, name="report-fluency-on")
        check("PDF has the band, score, every behaviour, delivery, tips and each question", all(x in txt for x in ["Interview practice report", "Nearly there", "7.5 / 10", "Reckitt", "Own", "Create", "Care", "Deliver", "Not shown", "138 words a minute", "Try pausing", "End each story", "Q3."]), txt[:400])
        calls = await p.evaluate("window.__voice.calls")
        check("One call per question (3 calls)", len(calls) == 3 and [c["vars"]["question_number"] for c in calls] == ["1", "2", "3"])
        await p.click("button:has-text('Practise again')")
        await p.wait_for_selector("text=Past sessions")
        check("Past sessions offer the report download", await p.locator(".cv-versions button:has-text('Download report (PDF)')").count() == 1)
        check("No page errors", not errs, errs)
        await ctx.close()

        # 1b. Consulting case interview: its own group in the picker, case wording, the facts shown above the question
        ctx, p, errs = await page_for(b)
        groups = await p.locator("label:has-text('Company') select optgroup").evaluate_all("gs => gs.map(g => g.label + ': ' + [...g.children].map(o => o.textContent).join(', '))")
        check("Picker: company rounds and consulting cases in separate groups", groups == ["Company interviews: Reckitt, Unilever", "Consulting: case interviews: McKinsey"], groups)
        await pick_preset(p, "McKinsey", "p-mckinsey-case")
        info = await p.inner_text("text=One business case")
        check("Case preset: explains the parts, 4 minutes each, facts read first, plan on part 1", "5 parts" in info and "4 minutes each" in info and "take a moment to plan" in info, info)
        await p.click("button:has-text('Start interview')")
        await p.wait_for_selector(".iv-exhibit", timeout=5000)
        ex, qh = await p.inner_text(".iv-exhibit"), await p.inner_text("h3.iv-q")
        calls = await p.evaluate("window.__voice.calls")
        await p.screenshot(path=f"{OUT}/1b-case.png")
        check("Case part: facts shown as a paragraph, the question as the heading; Bara gets both to read", ex.startswith("Our client, SunPak") and qh.startswith("What would you want to look at") and calls[0]["vars"]["question"].startswith("Our client, SunPak") and calls[0]["vars"]["question"].endswith("launch this package?"), f"{ex[:40]} | {qh[:40]}")
        await ctx.close()

        # 2. Fluency switched off: sent as false; no fluency tip on the page or in the PDF
        ctx, p, errs = await page_for(b)
        await pick_preset(p)
        await p.click("button[role=switch]")
        await p.click("button:has-text('Start interview')")
        check("Fluency off is sent as fluency_feedback false", (await p.wait_for_selector(".bi", timeout=5000)) and R.STARTS[-1].get("fluency_feedback") is False, R.STARTS[-1] if R.STARTS else None)
        for i in range(3):
            await answer_question(p)
            if i < 2: await p.click("button:has-text('Next question')")
        await p.wait_for_selector("text=Download report (PDF)", timeout=6000)
        txt = await pdf_text(p, name="report-fluency-off")
        check("Fluency off: no filler tip on the page or in the PDF", "pausing" not in (await p.inner_text(".iv-report")).lower() and "pausing" not in txt.lower() and "Nearly there" in txt)
        await ctx.close()

        # 3. Microphone blocked before starting: the reason is shown and no session is created (or counted)
        ctx, p, errs = await page_for(b, extra_init=DENY_MIC)
        await pick_preset(p)
        await p.click("button:has-text('Start interview')")
        await p.wait_for_selector("text=Your browser is blocking the microphone for this site", timeout=5000)
        await p.screenshot(path=f"{OUT}/6-mic-blocked.png")
        check("Mic blocked: exact reason shown, no interview-questions call", len(R.STARTS) == 0 and await p.locator("button:has-text('Try again')").count() == 1, R.STARTS)
        await ctx.close()

        # 4. The call fails mid-question: reason + Try again, then the question works
        ctx, p, errs = await page_for(b, mode="deny")
        await pick_preset(p)
        await p.click("button:has-text('Start interview')")
        await p.wait_for_selector(".iv-mic-problem", timeout=5000)
        msg = await p.inner_text(".iv-mic-problem")
        await p.screenshot(path=f"{OUT}/7-call-failed.png")
        check("Call error mid-question: a specific reason (not a typing fallback)", "blocking the microphone" in msg and await p.locator("#iv-answer").count() == 0, msg)
        await p.evaluate("window.__voiceMode = 'ok'")
        await p.click("button:has-text('Try again')")
        await answer_question(p)
        await p.wait_for_selector("text=Next question")
        check("Try again re-asks the same question and it is graded", graded[-1]["question_index"] == 0 and "60,000" in (graded[-1]["answer_text"] or ""))
        await ctx.close()

        # 5. Time runs out while speaking: the call stops and what was heard is sent, after the full time
        ctx, p, errs = await page_for(b, clock=True)
        await pick_preset(p)
        await p.click("button:has-text('Start interview')")
        for _ in range(12): await p.clock.run_for(500)
        await p.wait_for_selector(".iv-heard:has-text('60,000')", timeout=6000)
        n = len(graded)
        await p.clock.run_for(121000)
        for _ in range(6): await p.clock.run_for(300)
        await p.wait_for_selector("text=Next question", timeout=8000)
        g = graded[-1] if len(graded) > n else {}
        check("Time runs out: what was heard is graded, seconds_taken = the preset's 120", g.get("answer_text") == "I organised our society fundraiser and we raised 60,000 rupees." and g.get("seconds_taken") == 120, g)
        await ctx.close()

        # 5b. A long question: Bara reads for 10 s. The clock must not start before he finishes
        ctx, p, errs = await page_for(b, clock=True)
        await p.evaluate("window.__voiceReadMs = 10000")
        await pick_preset(p)
        await p.click("button:has-text('Start interview')")
        for _ in range(40):                               # let the call start (the speech-start timer needs the fake clock)
            await p.clock.run_for(50)
            if await p.locator(".bi-speaking").count(): break
            await p.wait_for_timeout(50)
        for _ in range(18): await p.clock.run_for(500)   # 9 s in: still reading
        t9 = await p.inner_text(".iv-timer")
        for _ in range(8): await p.clock.run_for(500)    # 13 s in: finished at 10 s, answer heard
        await p.wait_for_selector(".iv-heard:has-text('60,000')", timeout=6000)
        for _ in range(4): await p.clock.run_for(500)    # ~15 s in, 5 s after reading ended
        await p.click("button:has-text('Done answering')")
        await p.click("button:has-text('Submit answer')")
        for _ in range(6): await p.clock.run_for(300)
        await p.wait_for_selector("text=Next question", timeout=8000)
        check("Long question: timer waits the full 10 s of reading; seconds_taken excludes it", t9 == "2:00" and 3 <= graded[-1]["seconds_taken"] <= 7, f"timer at 9 s: {t9}; seconds_taken {graded[-1]['seconds_taken']}")
        await ctx.close()

        # 6. End session while the call is still connecting: no call is left running
        ctx, p, errs = await page_for(b)
        await p.evaluate("window.__voiceStartDelay = 900")
        await pick_preset(p)
        await p.click("button:has-text('Start interview')")
        await p.wait_for_selector("text=Connecting…", timeout=5000)
        await p.click("button:has-text('End session')")
        await p.click(".iv-end button.cor:has-text('End session')")
        await p.wait_for_selector("text=Set up your interview")
        await p.wait_for_timeout(2500)
        v = await p.evaluate("window.__voice")
        check("End session while connecting: call hung up, Bara never speaks", v.get("speechStarts", 0) == 0 and v["stops"] >= len(v["calls"]), v)
        await ctx.close()

        # 7. "Any role" still works as before (role, count, time), with no preset
        ctx, p, errs = await page_for(b)
        await p.fill("input[placeholder='e.g. Finance Management Trainee']", "Sample Analyst")
        await p.click(".seg button:has-text('3')"); await p.click(".seg button:has-text('1 minute')")
        await p.click("button:has-text('Start interview')")
        await p.wait_for_selector(".bi", timeout=5000)
        st = R.STARTS[-1]
        check("Any role: role, count and time sent, preset_id null", st.get("preset_id") is None and st.get("role_title") == "Sample Analyst" and st.get("question_count") == 3 and st.get("seconds_per_answer") == 60, st)
        await ctx.close()

        # 8. Free plan: the Premium gate with the upgrade button, no setup
        ctx, p, errs = await page_for(b, plan="free")
        check("Free plan: Premium gate, no interview setup", await p.locator("text=Set up your interview").count() == 0 and await p.locator("a:has-text('Upgrade'), button:has-text('Upgrade')").count() >= 1)
        await ctx.close()

        # 9. Reduced motion: no bob/nod animations
        ctx, p, errs = await page_for(b, reduced=True)
        await pick_preset(p)
        await p.click("button:has-text('Start interview')")
        await p.wait_for_selector(".bi-speaking", timeout=5000)
        anim = await p.evaluate("getComputedStyle(document.querySelector('.bi-head')).animationName")
        check("Reduced motion: head doesn't bob", anim == "none", anim)
        await ctx.close()

        # 10. Phone width
        ctx, p, errs = await page_for(b, mobile=True)
        await p.screenshot(path=f"{OUT}/8-phone-setup.png", full_page=True)
        await pick_preset(p)
        await p.click("button:has-text('Start interview')")
        await p.wait_for_selector(".iv-heard:has-text('60,000')", timeout=6000)
        await p.screenshot(path=f"{OUT}/9-phone.png", full_page=True)
        await ctx.close()
        await b.close()
    print(f"{sum(ok for _, ok in results)} / {len(results)}")

asyncio.run(main())
