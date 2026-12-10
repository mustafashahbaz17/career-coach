# Takes the still screenshots used on the landing page (public/media/shots/*.webp) by driving the real
# build against the same in-memory sample backend as record.py: one sample student, sample organisations,
# example AI replies. A small "Sample student" badge stays in the corner of every shot.
#   python3 scripts/walkthrough-clips/shoot.py            (site served on :4175, see README.md)
import asyncio, io, json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import record as R
from playwright.async_api import async_playwright
from PIL import Image

OUT = os.path.join(HERE, "../../public/media/shots")
HIDE_CURSOR = "#demo-cur{display:none!important}"

async def shot_tracker(r):
    await r.p.goto(R.SITE + "/tracker"); await r.wait(1600)
    await r.p.mouse.move(5, 5); await r.p.mouse.wheel(0, 250); await r.wait(700)  # start at the board, under the sticky top bar

async def shot_matches(r):
    R.DB["my_ranked_matches"] = []
    await r.p.goto(R.SITE + "/matches"); await r.wait(1200)
    await r.click("button:has-text('Find my matches')", 2600)
    await r.p.mouse.move(5, 5); await r.wait(400)

async def shot_cv(r):
    await R.clip_cv(r)
    await r.wait(800)
    await r.p.locator(".sug").first.scroll_into_view_if_needed()
    await r.p.mouse.wheel(0, -140); await r.wait(500)

SHOTS = [("tracker", shot_tracker), ("matches", shot_matches), ("cv", shot_cv)]
CROP = {"tracker": 700}  # css px of height to keep (the hero shot stops under the board)

async def main(only=None):
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for name, fn in SHOTS:
            if only and name not in only: continue
            R.DB = R.fresh_db()
            ctx = await b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
            await ctx.add_init_script("window.__demoBadge='Sample student';" + R.OVERLAY)
            await ctx.add_init_script(f"localStorage.setItem('sb-abcdefghijklmnop-auth-token', {json.dumps(json.dumps(R.SESSION))})")
            await ctx.route(R.SUPA + "/**", R.supa)
            await ctx.route("https://n8n.test/webhook/**", R.n8n)
            pg = await ctx.new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            await fn(R.Rec(pg))
            await pg.add_style_tag(content=HIDE_CURSOR); await pg.wait_for_timeout(200)
            h = CROP.get(name, 900)
            png = await pg.screenshot(clip={"x": 0, "y": 0, "width": 1440, "height": h})
            img = Image.open(io.BytesIO(png)).convert("RGB").resize((1440, h), Image.LANCZOS)
            img.save(os.path.join(OUT, name + ".webp"), "WEBP", quality=86, method=6)
            print(name, "ok", errs[:2])
            await ctx.close()
        await b.close()

if __name__ == "__main__":
    asyncio.run(main(sys.argv[1:] or None))
