# Runs the deploy guide's test list plus interview-questions cases against the workflow in a real local
# n8n, with a fake Supabase (fake_supabase.py, port 8099). The last case runs a whole interview through
# interview-questions and then interview-grading. Writes results.md next to this file.
import json, os, time, urllib.request

N8N = "http://127.0.0.1:5678/webhook/"
MOCK = "http://127.0.0.1:8099"
PREM, FREE, PREM2 = "11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333"
HERE = os.path.dirname(os.path.abspath(__file__))
BANK = {}
for line in open(os.path.join(HERE, "../../../docs/content/interview_question_bank.psv"), encoding="utf-8"):
    if line.strip():
        i, t, ty, q = line.rstrip("\n").split("|", 3); BANK[q] = (i, t, ty)
ORDER = ["motivational", "behavioural", "technical_light", "curveball"]

def req(url, data=None, method=None, headers=None):
    body = None if data is None else json.dumps(data).encode()
    r = urllib.request.Request(url, data=body, method=method or ("POST" if body is not None else "GET"), headers={"Content-Type": "application/json", **(headers or {})})
    try:
        with urllib.request.urlopen(r, timeout=90) as resp: raw = resp.read(); code = resp.status; hdrs = dict(resp.headers)
    except urllib.error.HTTPError as e: raw = e.read(); code = e.code; hdrs = dict(e.headers)
    try: return code, json.loads(raw or b"null"), hdrs
    except Exception: return code, raw.decode(), hdrs

def start(body, token="tok-premium"):
    c, j, _ = req(N8N + "interview-questions", body, headers={"Authorization": "Bearer " + token} if token else {})
    return c, j
state = lambda: req(MOCK + "/_state")[1]
setm = lambda **kw: req(MOCK + "/_set", kw)
def reset():
    req(MOCK + "/_reset", {})
    setm(applications=[{"id": "aaaaaaaa-1111-4111-8111-000000000001", "user_id": PREM, "title": "Sample Brand Management Trainee", "organisation": "Sample Foods"},
                       {"id": "aaaaaaaa-1111-4111-8111-000000000002", "user_id": PREM2, "title": "Sample Audit Associate", "organisation": "Sample Firm"}])

GOOD = {"role_title": "Sample Marketing MT", "track_key": "marketing", "application_id": None, "question_count": 5, "seconds_per_answer": 120}
results = []
def rec(num, case, expected, ok, saw):
    results.append((num, case, expected, "✅ Pass" if ok else "❌ Fail", saw))
    print(("PASS " if ok else "FAIL ") + f"{num} {case} :: {saw}")
runs = lambda: state()["ai_runs"]

# ---- 1-4: sign-in and plan
reset()
c, j = start(GOOD, token=None)
rec("1", "Signed out (no token)", "401 not_signed_in", c == 401 and j.get("code") == "not_signed_in", f"{c} {j}")
c, j = start(GOOD, token="nope")
rec("2", "Bad token", "401 not_signed_in", c == 401 and j.get("code") == "not_signed_in", f"{c} {j}")
c, j = start(GOOD, token="tok-free")
lr = [r for r in runs() if r["status"] == "limit_reached"]
rec("3", "Free plan", "limit_reached, limit 0, logged limit_reached", j.get("code") == "limit_reached" and j.get("limit") == 0 and len(lr) == 1 and lr[0]["workflow"] == "interview-session" and not state()["interview_sessions"],
    f"{j}; ai_runs limit_reached rows: {len(lr)}; sessions: {len(state()['interview_sessions'])}")
setm(monthly_usage=[{"user_id": PREM, "feature": "interview-session", "runs": 30}])
c, j = start(GOOD)
rec("4", "Premium, 30 of 30 sessions used (limit read from plan_limits)", "limit_reached, used 30, limit 30", j.get("code") == "limit_reached" and j.get("used") == 30 and j.get("limit") == 30, f"{j}")
setm(monthly_usage=[{"user_id": PREM, "feature": "interview-session", "runs": 29}])
c, j = start(GOOD)
rec("4b", "Premium, 29 of 30 used", "allowed (ok), so no fixed limit of 10", j.get("ok") is True, f"{c} ok={j.get('ok')}")
setm(plan_limits=[{"plan": "premium", "feature": "interview-session", "monthly_limit": 5}], monthly_usage=[{"user_id": PREM, "feature": "interview-session", "runs": 5}])
c, j = start(GOOD)
rec("4c", "plan_limits changed to 5 for Premium, 5 used", "limit_reached, limit 5 (follows the table)", j.get("code") == "limit_reached" and j.get("limit") == 5, f"{j}")

# ---- 5: happy path
reset()
t0 = time.time(); c, j = start(GOOD); secs = time.time() - t0
s = state(); qs = j.get("questions") or []
meta = [BANK.get(q) for q in qs]
sess = s["interview_sessions"][0] if s["interview_sessions"] else {}
ok = (c == 200 and j.get("ok") is True and len(qs) == 5 and all(meta) and len(set(qs)) == 5
      and sum(1 for m in meta if m[1] == "marketing") == 3 and sum(1 for m in meta if m[1] == "general") == 2
      and [ORDER.index(m[2]) for m in meta] == sorted(ORDER.index(m[2]) for m in meta)
      and sess.get("id") == j.get("session_id") and sess.get("status") == "in_progress" and sess.get("user_id") == PREM
      and sess.get("role_title") == "Sample Marketing MT" and sess.get("track_key") == "marketing" and sess.get("question_count") == 5 and sess.get("seconds_per_answer") == 120)
rec("5", "Premium, marketing, 5 questions", "ok, session_id, 5 bank questions (3 marketing + 2 general), types in order; session row in_progress", ok,
    f"{c}; ids {[m[0] for m in meta if m]}; session {sess.get('status')}, track {sess.get('track_key')}; {secs:.1f}s")
succ = [r for r in s["ai_runs"] if r["status"] == "success"]
rec("6", "Allowance row", "one ai_runs success, workflow interview-session, 0 tokens", len(succ) == 1 and succ[0]["workflow"] == "interview-session" and succ[0]["input_tokens"] == 0 and succ[0].get("user_id") == PREM,
    f"{[(r['workflow'], r['status'], r.get('model'), r.get('input_tokens')) for r in s['ai_runs']]}")

# ---- 7-13: bad input
reset()
bad = [("7", "question_count 2", {**GOOD, "question_count": 2}), ("8", "question_count 11", {**GOOD, "question_count": 11}),
       ("9", "seconds_per_answer 30", {**GOOD, "seconds_per_answer": 30}), ("10", "Unknown track_key", {**GOOD, "track_key": "astronaut"}),
       ("11", "No role and no application", {**GOOD, "role_title": "  "}), ("12", "application_id not a uuid", {**GOOD, "application_id": "abc"}),
       ("13", "Another student's application", {**GOOD, "application_id": "aaaaaaaa-1111-4111-8111-000000000002"})]
for num, name, body in bad:
    before = len(runs())
    c, j = start(body)
    new = runs()[before:]
    rec(num, name, "bad_input, logged refused, no session", j == {"ok": False, "code": "bad_input", "retryable": False} and [r["status"] for r in new] == ["refused"] and not state()["interview_sessions"],
        f"{j}; new ai_runs: {[r['status'] + ':' + (r.get('error_message') or '')[:60] for r in new]}")

# ---- 14: own application, no role title
reset()
c, j = start({**GOOD, "role_title": "", "track_key": None, "application_id": "aaaaaaaa-1111-4111-8111-000000000001", "question_count": 3})
sess = (state()["interview_sessions"] or [{}])[0]
meta = [BANK.get(q) for q in j.get("questions") or []]
rec("14", "Own application, no role title, no track", "ok; role from the application; track guessed from it (marketing: 'Brand') and saved on the session",
    j.get("ok") is True and sess.get("role_title") == "Sample Brand Management Trainee at Sample Foods" and sess.get("application_id") == "aaaaaaaa-1111-4111-8111-000000000001"
    and sess.get("track_key") == "marketing" and sum(1 for m in meta if m and m[1] == "marketing") == 2,
    f"role '{sess.get('role_title')}', session track_key {sess.get('track_key')!r}, tracks {[m[1] for m in meta if m]}")

# ---- 15-16: track guessed from the role / none
reset()
c, j = start({**GOOD, "role_title": "Junior Data Analyst at Sample Bank", "track_key": None, "question_count": 4})
meta = [BANK.get(q) for q in j.get("questions") or []]
sess = state()["interview_sessions"][-1]
rec("15", "No track, role 'Junior Data Analyst at Sample Bank'", "2 data + 2 general (data wins over bank); session track_key saved as 'data'", [m[1] for m in meta].count("data") == 2 and [m[1] for m in meta].count("general") == 2 and sess.get("track_key") == "data", f"{[m[0] + ':' + m[1] for m in meta]}; session track_key {sess.get('track_key')!r}")
c, j = start({**GOOD, "role_title": "Sample Graduate Programme", "track_key": None, "question_count": 3})
meta = [BANK.get(q) for q in j.get("questions") or []]
sess = state()["interview_sessions"][-1]
rec("16", "No track, role 'Sample Graduate Programme' (no track words)", "all general; session track_key null (not '' or 'null')", len(meta) == 3 and all(m and m[1] == "general" for m in meta) and sess.get("track_key") is None, f"{[m[0] for m in meta if m]}; session track_key {sess.get('track_key')!r}")
c, j = start({**GOOD, "role_title": "Software Engineer Trainee", "track_key": None, "question_count": 3})
meta = [BANK.get(q) for q in j.get("questions") or []]
rec("16b", "No track, role 'Software Engineer Trainee'", "2 tech + 1 general", [m[1] for m in meta].count("tech") == 2, f"{[m[0] + ':' + m[1] for m in meta if m]}")

# ---- 17: 10 questions
c, j = start({**GOOD, "track_key": "finance", "question_count": 10})
meta = [BANK.get(q) for q in j.get("questions") or []]
types = {t: [m[2] for m in meta].count(t) for t in ORDER}
rec("17", "Finance, 10 questions (the most)", "10 different: 5 finance + 5 general, every type used", len(set(j.get("questions") or [])) == 10 and [m[1] for m in meta].count("finance") == 5 and all(types.values()), f"types {types}")

# ---- 18: avoids repeats
reset()
mk = [q for q, m in BANK.items() if m[1] == "marketing"]
setm(interview_answers=[{"id": "x%d" % i, "session_id": "s-old", "user_id": PREM, "question_index": i, "question": q, "created_at": "2026-12-01T10:00:0%d" % i} for i, q in enumerate(mk[:5])])
repeats = 0
for _ in range(5):
    c, j = start(GOOD)
    repeats += sum(1 for q in j.get("questions") or [] if q in mk[:5])
rec("18", "Student already saw 5 of the 8 marketing questions", "5 starts, 3 marketing each, never a seen one", repeats == 0, f"seen questions picked again: {repeats}")

# ---- 19: database down
reset(); setm(_fail_insert=True)
c, j = start(GOOD)
s = state()
rec("19", "Database refuses the session insert", "ai_unavailable (retryable), logged failed, nothing counted", j == {"ok": False, "code": "ai_unavailable", "retryable": True}
    and [r["status"] for r in s["ai_runs"]] == ["failed"] and s["ai_runs"][0].get("user_id") == PREM, f"{j}; {[(r['status'], (r.get('error_message') or '')[:50]) for r in s['ai_runs']]}")

# ---- 20: CORS
c, _, h = req(N8N + "interview-questions", method="OPTIONS", headers={"Origin": "https://careercoach-pk.vercel.app", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization,content-type"})
c2, _, h2 = req(N8N + "interview-questions", method="OPTIONS", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"})
a1 = {k.lower(): v for k, v in h.items()}.get("access-control-allow-origin"); a2 = {k.lower(): v for k, v in h2.items()}.get("access-control-allow-origin")
rec("20", "Browser from the live site / from another site", "allowed / not allowed", a1 == "https://careercoach-pk.vercel.app" and a2 != "https://evil.example" and a2 != "*", f"live: {a1}; other: {a2}")

# ---- 21: a whole interview, start to summary, with interview-grading
reset()
c, j = start({**GOOD, "question_count": 3})
sid, qs = j.get("session_id"), j.get("questions") or []
grades = []
for i, q in enumerate(qs):
    _, g, _ = req(N8N + "interview-grading", {"action": "answer", "session_id": sid, "question_index": i, "question": q,
        "answer_text": "In my second year I led a team of four to run a charity bake sale and we raised PKR 60,000, which was double our target.", "seconds_taken": 70},
        headers={"Authorization": "Bearer tok-premium"})
    grades.append(g)
sess = state()["interview_sessions"][0]
rec("21", "Full run: start 3 questions, answer all 3 with interview-grading", "each graded; last one done with a summary; session completed",
    all(g.get("ok") for g in grades) and grades[-1].get("done") is True and grades[-1].get("summary") and sess["status"] == "completed",
    f"scores {[g.get('score') for g in grades]}, done {[g.get('done') for g in grades]}, session {sess['status']} {sess.get('overall_score')}")

passed = sum(1 for r in results if r[3].startswith("✅"))
with open(os.path.join(HERE, "results.md"), "w") as f:
    f.write("# interview-questions: test results\n\nNative n8n nodes only (no Code nodes). Run in a real local n8n (2.49.8) with `cc-auth-and-limits` and `interview-grading` imported, against a fake Supabase "
            "(`fake_supabase.py`). Questions checked against `docs/content/interview_question_bank.psv` (Wasit's 100-question bank). "
            f"Run on {time.strftime('%Y-%m-%d %H:%M')} PKT.\n\n**{passed} of {len(results)} passed.**\n\n")
    f.write("| # | Case | Expected | Result | What we saw |\n|---|---|---|---|---|\n")
    for r in results: f.write("| " + " | ".join(str(x).replace("|", "/").replace("\n", " ") for x in r) + " |\n")
print(f"{passed}/{len(results)} passed")
