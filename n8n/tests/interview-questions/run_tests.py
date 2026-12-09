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
rec("3", "Free plan", "limit_reached, limit 0, logged limit_reached", j.get("code") == "limit_reached" and j.get("limit") == 0 and len(lr) == 1 and lr[0]["workflow"] == "interview-voice" and not state()["interview_sessions"],
    f"{j}; ai_runs limit_reached rows: {len(lr)}; sessions: {len(state()['interview_sessions'])}")
setm(monthly_usage=[{"user_id": PREM, "feature": "interview-voice", "runs": 5}])
c, j = start(GOOD)
rec("4", "Premium, 5 of 5 voice interviews used (limit read from plan_limits, interview-voice)", "limit_reached, used 5, limit 5, no session created", j.get("code") == "limit_reached" and j.get("used") == 5 and j.get("limit") == 5 and not state()["interview_sessions"], f"{j}; sessions {len(state()['interview_sessions'])}")
setm(monthly_usage=[{"user_id": PREM, "feature": "interview-voice", "runs": 4}, {"user_id": PREM, "feature": "interview-session", "runs": 30}])
c, j = start(GOOD)
rec("4b", "Premium, 4 of 5 voice used (and 30 old typed sessions)", "allowed: only interview-voice counts", j.get("ok") is True, f"{c} ok={j.get('ok')}")
setm(plan_limits=[{"plan": "premium", "feature": "interview-voice", "monthly_limit": 10}], monthly_usage=[{"user_id": PREM, "feature": "interview-voice", "runs": 9}])
c, j = start(GOOD)
c2, j2 = (setm(monthly_usage=[{"user_id": PREM, "feature": "interview-voice", "runs": 10}]), start(GOOD))[1]
rec("4c", "plan_limits changed to 10 for Premium: 9 used, then 10 used", "allowed, then limit_reached with limit 10 (follows the table)", j.get("ok") is True and j2.get("code") == "limit_reached" and j2.get("limit") == 10, f"{j.get('ok')}; {j2}")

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
rec("6", "Allowance row", "one ai_runs success, workflow interview-voice, 0 tokens", len(succ) == 1 and succ[0]["workflow"] == "interview-voice" and succ[0]["input_tokens"] == 0 and succ[0].get("user_id") == PREM,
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

# ---- P1-P6: company presets (9 Dec)
RECKITT, UNILEVER, NESTLE = "bbbbbbbb-0000-4000-8000-000000000001", "bbbbbbbb-0000-4000-8000-000000000002", "bbbbbbbb-0000-4000-8000-000000000003"
FIXED = ["Why Reckitt, and why this function?", "Walk me through one Reckitt brand you would like to work on."]
reset()
c, j = start({"role_title": "", "preset_id": RECKITT, "fluency_feedback": False, "question_count": None, "seconds_per_answer": None})
qs = j.get("questions") or []
sess = (state()["interview_sessions"] or [{}])[-1]
rec("P1", "Reckitt video interview (live preset, 4 questions)", "ok; the 2 fixed questions first in position order, then 2 of the preset's other questions; session has preset_id, the preset's 4 x 120 s, fluency off, role from the preset",
    j.get("ok") is True and qs[:2] == FIXED and len(qs) == 4 and all(not BANK.get(q) for q in qs) and j.get("seconds_per_answer") == 120
    and sess.get("preset_id") == RECKITT and sess.get("question_count") == 4 and sess.get("seconds_per_answer") == 120 and sess.get("fluency_feedback") is False
    and sess.get("role_title") == "Management Trainee (RMT) at Reckitt" and sess.get("track_key") is None,
    f"questions {qs}; session preset {sess.get('preset_id')}, {sess.get('question_count')} x {sess.get('seconds_per_answer')}s, fluency {sess.get('fluency_feedback')}")
c, j = start({"role_title": "", "preset_id": NESTLE})
qs = j.get("questions") or []
from_bank = [q for q in qs if BANK.get(q)]
rec("P2", "Nestlé final (needs 6, the preset has only 2)", "the 2 preset questions first, then 4 general questions from the bank (no model), no repeats",
    j.get("ok") is True and qs[0] == "Why Nestlé, and why the LEAD programme?" and len(qs) == 6 and len(set(qs)) == 6 and len(from_bank) == 4 and all(BANK[q][1] == "general" for q in from_bank),
    f"{len(qs)} questions; from the bank: {[BANK[q][0] for q in from_bank]}")
setm(interview_answers=[{"id": "x1", "session_id": "s-old", "user_id": PREM, "question_index": 0, "question": "Tell me about a time you spotted an opportunity that others had missed.", "created_at": "2026-12-01T10:00:00"}])
picked = [((start({"preset_id": RECKITT})[1].get("questions")) or []) for _ in range(4)]
rec("P3", "Reckitt again after answering one of its questions", "4 starts: the seen question never comes back while unseen ones remain", all("Tell me about a time you spotted an opportunity that others had missed." not in p for p in picked), f"{[p[2:] for p in picked]}")
before = len(runs())
c, j = start({"preset_id": UNILEVER})
new = runs()[before:]
rec("P4", "Draft preset (Unilever), student is not an admin", "bad_input, logged refused, no session", j.get("code") == "bad_input" and [r["status"] for r in new] == ["refused"] and "draft" in (new[0].get("error_message") or ""), f"{j}; {[(r['status'], r.get('error_message')) for r in new]}")
c, j = start({"preset_id": UNILEVER}, token="tok-premium2")
rec("P5", "Draft preset, admin account", "ok (admins test drafts), Unilever's fixed question first, 150 s", j.get("ok") is True and (j.get("questions") or [""])[0].startswith("Why do you want to join the Unilever") and j.get("seconds_per_answer") == 150, f"{j.get('ok')} {(j.get('questions') or [''])[0]} {j.get('seconds_per_answer')}")
c, j = start({"preset_id": "bbbbbbbb-0000-4000-8000-00000000dead"})
c2, j2 = start({"preset_id": "not-a-uuid"})
rec("P6", "Unknown preset id / preset_id not a uuid", "bad_input both times, no session", j.get("code") == "bad_input" and j2.get("code") == "bad_input", f"{j}; {j2}")
# ---- C1-C2: consulting case presets (15_consulting_case_presets.sql)
MCK = "bbbbbbbb-0000-4000-8000-000000000004"
reset()
c, j = start({"preset_id": MCK})
qs = j.get("questions") or []
sess = state()["interview_sessions"][-1] if state()["interview_sessions"] else {}
case = "SunPak solar" if qs and qs[0].startswith("SunPak") else "Metro bus"
want = [f"{case} case, part {i}: the facts and figures for this part.\n\n{case} question for part {i}?" for i in range(1, 6)]
rec("C1", "McKinsey case interview (rubric case, 2 cases in the bank)", "ok; ONE case's 5 parts in position order, each with its exhibit read first; session 5 x 240 s", j.get("ok") is True and qs == want and j.get("seconds_per_answer") == 240 and sess.get("question_count") == 5,
    f"case {case}: {[q.split(chr(10))[-1] for q in qs]}; {sess.get('question_count')} parts x {j.get('seconds_per_answer')} s")
setm(interview_answers=[{"id": f"y{i}", "session_id": "s-old", "user_id": PREM, "question_index": i - 1, "question": want[i - 1], "created_at": "2026-12-01T10:00:00"} for i in range(1, 6)])
outs = [start({"preset_id": MCK})[1] for _ in range(3)]
other = [(o.get("questions") or [""])[0] for o in outs]
rec("C2", f"Same preset after doing the {case} case", "the other case comes next (3 starts)", all(o and not o.startswith(case) for o in other), f"{[o.split(',')[0] for o in other]}")
reset()
c, j = start({**GOOD, "question_count": 3})
sess = state()["interview_sessions"][-1]
rec("P7", "Any role (no preset_id), fluency not sent", "works as before: bank questions, preset_id null, fluency_feedback true by default", j.get("ok") is True and all(BANK.get(q) for q in j.get("questions") or []) and sess.get("preset_id") is None and sess.get("fluency_feedback") is True and j.get("seconds_per_answer") == 120, f"preset {sess.get('preset_id')}, fluency {sess.get('fluency_feedback')}")
c, j = start({**GOOD, "fluency_feedback": "yes"})
rec("P8", "fluency_feedback not true/false", "bad_input", j.get("code") == "bad_input", f"{j}")

# ---- D1-D7: departments (19_interview_departments.sql, function_key)
reset()
c, j = start({"preset_id": RECKITT, "function_key": "marketing"})
qs = j.get("questions") or []; sess = state()["interview_sessions"][-1] if state()["interview_sessions"] else {}
rec("D1", "Reckitt (4 questions, 2 fixed) + Marketing (live), student's major Accounting and Finance",
    "'this function' becomes Marketing; 1 department question after the fixed ones (the course one, since the preset already asks why this function), {major} filled; session function_key marketing",
    j.get("ok") is True and qs[:2] == ["Why Reckitt, and why Marketing?", FIXED[1]] and qs[2] == "How has studying Accounting and Finance prepared you for Marketing?"
    and len(qs) == 4 and not any("{" in q for q in qs) and sess.get("function_key") == "marketing", f"{qs}; session function_key {sess.get('function_key')!r}")
c, j = start({"preset_id": RECKITT, "function_key": "finance"}, token="tok-premium2")
qs = j.get("questions") or []; sess = state()["interview_sessions"][-1]
rec("D2", "Draft department (Finance), admin with no major", "used (admins test drafts); the {major} question is skipped; the knowledge question comes instead",
    j.get("ok") is True and qs[0] == "Why Reckitt, and why Finance?" and qs[2] == "What decisions does the Finance team at Reckitt support?" and not any("{" in q or "major" in q.lower() for q in qs) and sess.get("function_key") == "finance", f"{qs}; {sess.get('function_key')!r}")
c, j = start({"preset_id": RECKITT, "function_key": "finance"})
qs = j.get("questions") or []; sess = state()["interview_sessions"][-1]
rec("D3", "Draft department (Finance), not an admin", "ignored: questions as without a department, function_key null",
    j.get("ok") is True and qs[0] == FIXED[0] and not any("Finance" in q for q in qs) and sess.get("function_key") is None, f"{qs}; {sess.get('function_key')!r}")
c, j = start({"preset_id": NESTLE, "function_key": "marketing"})
qs = j.get("questions") or []
want = ["Why do you want to work in Marketing at Nestlé?", "How has studying Accounting and Finance prepared you for Marketing?", "What do you think the Marketing team at Nestlé does day to day?"]
rec("D4", "Nestlé (6 questions, 1 fixed) + Marketing", "3 department questions after the fixed one (5 free slots, half rounded up), in order why / degree / knowledge, then the rest; 6 different",
    j.get("ok") is True and qs[0] == "Why Nestlé, and why the LEAD programme?" and qs[1:4] == want and len(set(qs)) == 6, f"{qs}")
c, j = start({"preset_id": MCK, "function_key": "marketing"})
qs = j.get("questions") or []; sess = state()["interview_sessions"][-1]
rec("D5", "McKinsey case preset + Marketing", "case parts only (departments are ignored for cases), function_key null",
    j.get("ok") is True and len(qs) == 5 and all("question for part" in q for q in qs) and sess.get("function_key") is None, f"{[q.split(chr(10))[-1] for q in qs]}; {sess.get('function_key')!r}")
c, j = start({"preset_id": RECKITT, "function_key": "Bad-Key!"})
c2, j2 = start({"preset_id": RECKITT, "function_key": "astronaut"})
rec("D6", "function_key not valid / unknown department", "bad_input / ignored (ok, no department questions)",
    j.get("code") == "bad_input" and j2.get("ok") is True and (j2.get("questions") or [""])[0] == FIXED[0], f"{j}; {(j2.get('questions') or [''])[0]}")
c, j = start({**GOOD, "question_count": 3, "function_key": "marketing"})
sess = state()["interview_sessions"][-1]
rec("D7", "Any role + function_key", "ignored (departments are for company rounds): bank questions, function_key null",
    j.get("ok") is True and all(BANK.get(q) for q in j.get("questions") or []) and sess.get("function_key") is None, f"{sess.get('function_key')!r}")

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
with open(os.path.join(HERE, "results.md"), "w", encoding="utf-8") as f:
    f.write("# interview-questions: test results\n\nCode nodes for the checks and the picking. Run in a real local n8n (2.49.9) with `cc-auth-and-limits` and `interview-grading` imported, against a fake Supabase "
            "(`fake_supabase.py`). Questions checked against `docs/content/interview_question_bank.psv` (Wasit's 100-question bank) and, for company rounds, sample presets in the shape of `supabase/13_interview_presets.sql`. "
            f"Run on {time.strftime('%Y-%m-%d %H:%M')} PKT.\n\n**{passed} of {len(results)} passed.**\n\n")
    f.write("| # | Case | Expected | Result | What we saw |\n|---|---|---|---|---|\n")
    for r in results: f.write("| " + " | ".join(str(x).replace("|", "/").replace("\n", " ") for x in r) + " |\n")
print(f"{passed}/{len(results)} passed")
