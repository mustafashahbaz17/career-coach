# Walkthrough clips

The silent recordings on the landing page and `/walkthrough` (`public/media/*.mp4` + `.jpg` posters) are made by
driving the real site in a browser. Nothing is recorded by hand.

- **Sample data only.** `record.py` fakes Supabase and n8n in memory with one sample student ("Ayesha Khan",
  `ayesha.sample@example.com`) and clearly fictional organisations ("Indus Foods (sample)" and so on), which the app
  also shows with its own **Sample** labels. AI replies are written examples. Every caption on the site says so.
- A small "Demo · sample student" badge and a visible cursor are added to the page during recording.

## Re-recording (after a screen changes)

```
# 1. build the site against the fake backend and serve it on port 4175
VITE_SUPABASE_URL=https://abcdefghijklmnop.supabase.co VITE_SUPABASE_ANON_KEY=test-anon \
VITE_N8N_BASE_URL=https://n8n.test/webhook VITE_VOICE_EMBED_TOKEN=ek_test_local npx vite build --outDir /tmp/dist-test
npx vite preview --outDir /tmp/dist-test --port 4175
# 2. record all clips, or just some: python3 record.py matches tracker
pip install playwright && playwright install chromium
python3 scripts/walkthrough-clips/record.py
# 3. convert to public/media (needs ffmpeg)
python3 scripts/walkthrough-clips/convert.py
```
