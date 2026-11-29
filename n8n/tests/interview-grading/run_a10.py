"""Runs Wasit's 20-case interview-grading test set (sheet "A10 test sets", tab interview-grading)
through YOUR OWN n8n with the REAL course model, and writes a CSV to paste into the sheet.

Only the Python standard library is needed. Run it on your own computer:

    python3 run_a10.py

It asks for (or reads from environment variables, so nothing is saved anywhere):
    N8N_WEBHOOK        your own n8n's URL, e.g. http://localhost:5678/webhook/interview-grading
                       (use the Test URL ".../webhook-test/..." if the workflow isn't published on your n8n)
    SUPABASE_URL       your TEST Supabase project, e.g. https://abcd1234.supabase.co  (never the real project)
    SUPABASE_ANON_KEY  that test project's anon key
    SUPABASE_SERVICE_KEY  that test project's service_role key (used only to create the practice sessions)
    TEST_EMAIL / TEST_PASSWORD  a test user in that test project (the script sets its plan to premium)

Pass rule (from the sheet's notes row): pass = band matches AND each criterion within 1 point of expected.
Output: a10_interview_grading_results.csv with the columns of the sheet (id, actual, pass (yes/no), run date,
model, prompt version), plus the feedback for your own checking. Test data is synthetic (written by Wasit).
"""
import csv, datetime, getpass, json, os, sys, time, urllib.error, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL = "qwen36-35b-a3b"
PROMPT_VERSION = "interview-grading v1 (29 Nov 2026)"
KEYS = ["structure", "relevance", "evidence", "communication"]

def ask(name, secret=False, default=None):
    v = os.environ.get(name)
    if v: return v
    prompt = f"{name}{f' [{default}]' if default else ''}: "
    v = getpass.getpass(prompt) if secret else input(prompt)
    return v.strip() or default

def http(method, url, body=None, headers=None, timeout=120):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(url, data=data, method=method, headers={"Content-Type": "application/json", **(headers or {})})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw = r.read(); return r.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read()
        try: return e.code, json.loads(raw)
        except Exception: return e.code, raw.decode(errors="replace")

def main():
    webhook = ask("N8N_WEBHOOK", default="http://localhost:5678/webhook/interview-grading")
    supa = ask("SUPABASE_URL").rstrip("/")
    if "hlslkrjuaciplpeplpay" in supa:
        sys.exit("That's the REAL project. Use your own test Supabase project (deploy guide section 3).")
    anon = ask("SUPABASE_ANON_KEY", secret=True)
    service = ask("SUPABASE_SERVICE_KEY", secret=True)
    token = os.environ.get("TEST_TOKEN")  # optional: skip sign-in if you already have an access token
    if not token:
        email = ask("TEST_EMAIL"); password = ask("TEST_PASSWORD", secret=True)
        code, res = http("POST", f"{supa}/auth/v1/token?grant_type=password", {"email": email, "password": password}, {"apikey": anon})
        if code != 200: sys.exit(f"Sign-in failed ({code}): {res}")
        token = res["access_token"]
    code, user = http("GET", f"{supa}/auth/v1/user", headers={"apikey": anon, "Authorization": "Bearer " + token})
    if code != 200: sys.exit(f"Token not accepted ({code}): {user}")
    uid = user["id"]
    svc = {"apikey": service, "Authorization": "Bearer " + service}
    http("PATCH", f"{supa}/rest/v1/profiles?id=eq.{uid}", {"plan": "premium"}, svc)

    cases = json.load(open(os.path.join(HERE, "a10_cases.json")))
    out, made, passed = [], [], 0
    for c in cases:
        # One fresh 5-question session per case, so every answer is question 1 (no summary needed)
        code, s = http("POST", f"{supa}/rest/v1/interview_sessions", {"user_id": uid, "role_title": "Graduate trainee (A10 test, synthetic)",
                       "question_count": 5, "seconds_per_answer": 120}, {**svc, "Prefer": "return=representation"})
        if code not in (200, 201): sys.exit(f"Couldn't create a test session ({code}): {s}")
        sid = s[0]["id"]; made.append(sid)
        t0 = time.time()
        code, r = http("POST", webhook, {"action": "answer", "session_id": sid, "question_index": 0, "question": c["question"],
                       "answer_text": c["answer"], "seconds_taken": 90}, {"Authorization": "Bearer " + token})
        secs = round(time.time() - t0, 1)
        e = c["expected"]
        if code == 200 and isinstance(r, dict) and r.get("ok"):
            rs = r["rubric_scores"]; total = sum(rs[k] for k in KEYS)
            band = r.get("band") or ("strong" if total >= 17 else "average" if total >= 11 else "weak")
            ok = band == e["band"] and all(abs(rs[k] - e[k]) <= 1 for k in KEYS)
            actual = f"band: {band} | " + " | ".join(f"{k}: {rs[k]}" for k in KEYS) + f" | total: {total}"
            why = "" if ok else "; ".join(([f"band {band} not {e['band']}"] if band != e["band"] else []) +
                                          [f"{k} {rs[k]} vs {e[k]}" for k in KEYS if abs(rs[k] - e[k]) > 1])
            feedback = r.get("feedback", "")
        else:
            ok, actual, why, feedback = False, f"ERROR {code}: {json.dumps(r)[:150]}", "workflow error", ""
        passed += ok
        out.append({"id": c["id"], "actual": actual, "pass (yes/no)": "yes" if ok else "no",
                    "run date": datetime.date.today().isoformat(), "model": MODEL, "prompt version": PROMPT_VERSION,
                    "why it failed": why, "seconds": secs, "feedback (for checking)": feedback})
        print(f"{c['id']}: {'PASS' if ok else 'FAIL'}  {actual}  {why}  ({secs}s)")

    path = os.path.join(HERE, "a10_interview_grading_results.csv")
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(out[0].keys())); w.writeheader(); w.writerows(out)
    print(f"\n{passed} / {len(cases)} passed ({round(100 * passed / len(cases))}%). Results: {path}")
    print("Paste the 'actual' to 'prompt version' columns into the sheet. Don't edit 'expected'.")

    if os.environ.get("KEEP_SESSIONS") != "1":  # tidy up the test project (answers go with their session)
        for sid in made: http("DELETE", f"{supa}/rest/v1/interview_sessions?id=eq.{sid}", headers=svc)

if __name__ == "__main__":
    main()
