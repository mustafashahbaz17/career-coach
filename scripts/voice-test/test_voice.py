# Local test of "Practise by voice" on the built site with a fake backend and a stand-in voice SDK.
# Build first with VITE_VOICE_EMBED_TOKEN=ek_test_local (plus the test values in scripts/walkthrough-clips), serve on :4175, then run this.
import asyncio, json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../walkthrough-clips"))
import record as R
from playwright.async_api import async_playwright
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out"); os.makedirs(OUT, exist_ok=True)
FAKE = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "fake_sdk.js")).read()
graded = []
results = []
def check(name, ok, saw=""):
    results.append((name, ok)); print(("PASS " if ok else "FAIL ") + name + (" :: " + str(saw) if saw else ""))

async def n8n(route, req):
    if req.method == "POST" and "interview-grading" in req.url: graded.append(json.loads(req.post_data or "{}"))
    return await R.n8n(route, req)

async def sdk(route, req):
    await route.fulfill(status=200, headers={"content-type": "application/javascript"}, body=FAKE)

async def page_for(b, mode="ok", reduced=False, mobile=False, clock=False):
    R.DB.clear(); R.DB.update(R.fresh_db()); R.DB["profiles"][0]["plan"] = "premium"
    ctx = await b.new_context(viewport={"width": 390, "height": 844} if mobile else {"width": 1280, "height": 860}, reduced_motion="reduce" if reduced else "no-preference")
    await ctx.add_init_script("sessionStorage.setItem('cc-splash-seen','1'); window.__voiceMode = %s;" % json.dumps(mode))
    await ctx.add_init_script(f"localStorage.setItem('sb-abcdefghijklmnop-auth-token', {json.dumps(json.dumps(R.SESSION))})")
    await ctx.route(R.SUPA + "/**", R.supa)
    await ctx.route("https://n8n.test/webhook/**", n8n)
    await ctx.route("https://embed.zopyop.ai/**", sdk)
    p = await ctx.new_page()
    if clock: await p.clock.install()
    errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
    await p.goto(R.SITE + "/interview"); await p.wait_for_selector("text=Set up your interview")
    return ctx, p, errs

async def start_speaking(p):
    await p.fill("input[placeholder='e.g. Finance Management Trainee']", "Sample Brand Management Trainee")
    await p.click(".seg button:has-text('3')")
    await p.click("button:has-text('Speaking')")
    await p.click("button:has-text('Start interview')")

async def main():
    R.AI_DELAY = 0.2
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        # 1. Full 3-question interview by voice
        ctx, p, errs = await page_for(b)
        await p.screenshot(path=f"{OUT}/0-setup.png")
        loaded_before = await p.evaluate("!!window.VoiceAgentSDK")
        check("SDK not loaded until Speak is used", not loaded_before)
        await start_speaking(p)
        await p.wait_for_selector(".bi-speaking", timeout=4000)
        await p.wait_for_timeout(250)
        ry1 = await p.get_attribute(".bi-mouth", "ry"); await p.wait_for_timeout(130); ry2 = await p.get_attribute(".bi-mouth", "ry")
        await p.screenshot(path=f"{OUT}/1-speaking.png")
        check("Mouth moves while Bara speaks", float(ry1) > 0.5 or float(ry2) > 0.5, f"ry {ry1}, {ry2}")
        await p.wait_for_selector(".bi-listening", timeout=4000)
        await p.wait_for_timeout(300)
        check("Mouth closed while listening", float(await p.get_attribute(".bi-mouth", "ry")) == 0)
        await p.wait_for_selector(".iv-heard:has-text('60,000 rupees')", timeout=5000)
        await p.screenshot(path=f"{OUT}/2-listening.png")
        calls = await p.evaluate("window.__voice.calls")
        check("Call started with the agent and the 4 variables", calls[0]["agentId"] == "0b6ec39a-1a3a-40a4-b572-654ffec92c5e" and calls[0]["vars"] == {"question": "Tell me about a campaign or event you organised.", "question_number": "1", "total_questions": "3", "role_title": "Sample Brand Management Trainee"} and calls[0]["token"] == "ek_test_local", calls[0])
        await p.click("button:has-text('Done answering')")
        await p.wait_for_selector("textarea#iv-answer")
        val = await p.input_value("#iv-answer")
        check("What was heard is put in an editable box", val == "I organised our society fundraiser and we raised 60,000 rupees.", val)
        check("Call stopped on Done", (await p.evaluate("window.__voice.stops")) >= 1)
        await p.fill("#iv-answer", val.replace("60,000", "65,000"))
        await p.screenshot(path=f"{OUT}/3-review.png")
        await p.click("button:has-text('Submit answer')")
        await p.wait_for_selector("text=Next question")
        g = graded[-1]
        check("Edited text sent to interview-grading like a typed answer", g["answer_text"] == "I organised our society fundraiser and we raised 65,000 rupees." and g["question_index"] == 0 and isinstance(g["seconds_taken"], int) and g["action"] == "answer", g)
        await p.screenshot(path=f"{OUT}/4-feedback.png")
        # Q2: silent student -> null
        await p.evaluate("window.__voiceMode = 'silent'")
        await p.click("button:has-text('Next question')")
        await p.wait_for_selector(".bi-listening", timeout=5000)
        await p.click("button:has-text('Done answering')")
        await p.click("button:has-text('Submit answer')")
        await p.wait_for_selector("text=Next question")
        check("Saying nothing sends answer_text null", graded[-1]["answer_text"] is None and graded[-1]["question_index"] == 1, graded[-1])
        # Q3: normal
        await p.evaluate("window.__voiceMode = 'ok'")
        await p.click("button:has-text('Next question')")
        await p.wait_for_selector(".iv-heard:has-text('60,000')", timeout=6000)
        await p.click("button:has-text('Done answering')")
        await p.click("button:has-text('Submit answer')")
        await p.wait_for_selector("text=Session complete")
        await p.screenshot(path=f"{OUT}/5-summary.png", full_page=True)
        calls = await p.evaluate("window.__voice.calls")
        check("One call per question (3 calls) and the summary shows", len(calls) == 3 and [c["vars"]["question_number"] for c in calls] == ["1", "2", "3"])
        check("No page errors", not errs, errs)
        await ctx.close()

        # 2. Microphone denied -> typing for that question, session goes on
        ctx, p, errs = await page_for(b, mode="deny")
        await start_speaking(p)
        await p.wait_for_selector("text=We couldn’t use your microphone. You can type your answer instead.", timeout=5000)
        await p.screenshot(path=f"{OUT}/6-mic-denied.png")
        await p.fill("#iv-answer", "I typed this because my microphone was blocked.")
        await p.click("button:has-text('Submit answer')")
        await p.wait_for_selector("text=Next question")
        check("Mic denied: falls back to typing and the answer is graded", graded[-1]["answer_text"] == "I typed this because my microphone was blocked.")
        await p.evaluate("window.__voiceMode = 'ok'")
        await p.click("button:has-text('Next question')")
        await p.wait_for_selector(".bi", timeout=5000)
        check("Next question tries voice again", await p.is_visible("button:has-text('Done answering')"))
        await ctx.close()

        # 3. Time runs out while speaking -> what was heard is sent
        ctx, p, errs = await page_for(b, clock=True)
        await p.fill("input[placeholder='e.g. Finance Management Trainee']", "Sample Analyst")
        await p.click("button:has-text('Speaking')"); await p.click("button:has-text('Start interview')")
        for _ in range(12): await p.clock.run_for(500)
        await p.wait_for_selector(".iv-heard:has-text('60,000')", timeout=6000)
        n = len(graded)
        await p.clock.run_for(121000)
        await p.wait_for_selector("text=Next question", timeout=8000)
        g = graded[-1] if len(graded) > n else {}
        check("Time runs out mid-answer: the call stops and what was heard is graded", g.get("answer_text") == "I organised our society fundraiser and we raised 60,000 rupees." and g.get("seconds_taken") == 120, g)
        await ctx.close()

        # 4. End session while the call is still connecting: no call is left running
        ctx, p, errs = await page_for(b)
        await p.evaluate("window.__voiceStartDelay = 900")
        await start_speaking(p)
        await p.wait_for_selector("text=Connecting…", timeout=4000)
        await p.click("button:has-text('End session')")
        await p.click(".iv-end button.cor:has-text('End session')")
        await p.wait_for_selector("text=Set up your interview")
        await p.wait_for_timeout(2500)
        v = await p.evaluate("window.__voice")
        check("End session while connecting: call hung up, Bara never speaks", v.get("speechStarts", 0) == 0 and v["stops"] >= len(v["calls"]), v)
        await ctx.close()

        # 5. Plain typing still works: type and submit, then let the time run out on the next question
        ctx, p, errs = await page_for(b, clock=True)
        await p.fill("input[placeholder='e.g. Finance Management Trainee']", "Sample Analyst")
        await p.click(".seg button:has-text('3')"); await p.click("button:has-text('Start interview')")
        await p.wait_for_selector("#iv-answer")
        check("Typing: no voice call, no Bara", not await p.is_visible(".bi") and not await p.evaluate("!!window.__voice"))
        await p.fill("#iv-answer", "I typed my answer about a campaign.")
        await p.click("button:has-text('Submit answer')")
        for _ in range(10): await p.clock.run_for(300)
        await p.wait_for_selector("text=Next question", timeout=8000)
        ok1 = graded[-1]["answer_text"] == "I typed my answer about a campaign."
        await p.click("button:has-text('Next question')")
        await p.fill("#iv-answer", "Half an answer")
        n = len(graded)
        await p.clock.run_for(121000)
        for _ in range(10): await p.clock.run_for(300)
        await p.wait_for_selector("text=Next question", timeout=8000)
        g = graded[-1] if len(graded) > n else {}
        check("Typing: submit works, and time running out sends what was typed", ok1 and g.get("answer_text") == "Half an answer" and g.get("question_index") == 1 and g.get("seconds_taken") == 120, g)
        await ctx.close()

        # 4. Reduced motion: no bob/nod animations
        ctx, p, errs = await page_for(b, reduced=True)
        await start_speaking(p)
        await p.wait_for_selector(".bi-speaking", timeout=4000)
        anim = await p.evaluate("getComputedStyle(document.querySelector('.bi-head')).animationName")
        check("Reduced motion: head doesn't bob", anim == "none", anim)
        await ctx.close()

        # 6. Phone width
        ctx, p, errs = await page_for(b, mobile=True)
        await start_speaking(p)
        await p.wait_for_selector(".iv-heard:has-text('60,000')", timeout=6000)
        await p.screenshot(path=f"{OUT}/7-phone.png", full_page=True)
        await ctx.close()
        await b.close()
    print(f"{sum(ok for _, ok in results)} / {len(results)}")

asyncio.run(main())
