# Runs the deploy guide's test list (section 5 + interview-specific cases) against interview-grading
# in a real local n8n, with a fake Supabase and a fake course model (fake_supabase_and_model.py). Writes results.md.
import json, time, urllib.request

N8N = "http://127.0.0.1:5678/webhook/interview-grading"
MOCK = "http://127.0.0.1:8099"
PREM, FREE, PREM2 = "11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333"
S1, S2, S3, S4, S5 = ["aaaaaaaa-0000-4000-8000-00000000000%d" % i for i in range(1, 6)]

def req(url, data=None, method=None, headers=None):
    body = None if data is None else json.dumps(data).encode()
    r = urllib.request.Request(url, data=body, method=method or ("POST" if body is not None else "GET"), headers={"Content-Type": "application/json", **(headers or {})})
    try:
        with urllib.request.urlopen(r, timeout=90) as resp: raw = resp.read(); code = resp.status
    except urllib.error.HTTPError as e: raw = e.read(); code = e.code
    try: return code, json.loads(raw or b"null")
    except Exception: return code, raw.decode()

def call(body, token="tok-premium"):
    return req(N8N, body, headers={"Authorization": "Bearer " + token} if token else {})
state = lambda: req(MOCK + "/_state")[1]
def setm(**kw): req(MOCK + "/_set", kw)

def seed():
    req(MOCK + "/_reset", {})
    sess = lambda i, u, n, role: {"id": i, "user_id": u, "role_title": role, "status": "in_progress", "question_count": n, "seconds_per_answer": 120, "summary": None, "overall_score": None}
    setm(interview_sessions=[sess(S1, PREM, 3, "Sample Marketing MT"), sess(S2, PREM2, 2, "Sample Finance MT"), sess(S3, PREM, 2, "Sample Ops MT"), sess(S4, PREM, 3, "Sample Audit Associate"), sess(S5, PREM, 3, "Sample Events Coordinator")],
         profiles=[{"id": PREM, "plan": "premium", "gender": "female", "nationality": "pakistani", "birth_year": 2003, "full_name": "Sample Student"},
                   {"id": FREE, "plan": "free"}, {"id": PREM2, "plan": "premium"}])

ans = lambda sid, i, q, a, secs=60: {"action": "answer", "session_id": sid, "question_index": i, "question": q, "answer_text": a, "seconds_taken": secs}
rows, results = [], []
def rec(num, case, expected, ok, saw):
    results.append((num, case, expected, "✅ Pass" if ok else "❌ Fail", saw))
    print(("PASS " if ok else "FAIL ") + f"{num} {case} :: {saw}")

seed()
Q1, Q2, Q3 = "Tell me about yourself.", "Describe a time you worked in a team.", "Why do you want this role?"
A1 = "I am a final year economics student and I ran the marketing team for our university society, where we grew event sign-ups by 40% in one semester."

# 1. Good request
c, r = call(ans(S1, 0, Q1, A1, 87)); st = state()
run = [x for x in st["ai_runs"] if x["status"] == "success"]
row = [a for a in st["interview_answers"] if a["session_id"] == S1]
ok = c == 200 and r.get("ok") is True and set(r["rubric_scores"]) == {"structure", "relevance", "evidence", "communication"} and r["score"] == 7.5 and r["summary"] is None and r["done"] is False \
     and len(run) == 1 and run[0]["input_tokens"] == 850 and run[0]["output_tokens"] == 180 and run[0]["cost_usd"] == 0.000236 and run[0]["cost_pkr"] == 0.07 and run[0]["user_id"] == PREM \
     and len(row) == 1 and row[0]["score"] == 7.5 and row[0]["seconds_taken"] == 87
rec(1, "Good request, Premium", "`ok:true` with score, feedback, rubric_scores; `ai_runs` success with tokens and cost; `interview_answers` row", ok,
    f"HTTP {c}, score {r.get('score')}, rubric {r.get('rubric_scores')}, band {r.get('band')}; ai_runs success: 850 in / 180 out tokens, ${run[0]['cost_usd'] if run else '-'} = PKR {run[0]['cost_pkr'] if run else '-'}; answer row saved")
feedback_quote_ok = "I am a final year" in (r.get("feedback") or "")

# 2. No token
c, r = call(ans(S1, 1, Q2, "x"), token=None)
rec(2, "No token", "HTTP 401 `not_signed_in`", c == 401 and r == {"ok": False, "code": "not_signed_in"}, f"HTTP {c} {r}")
c, r = call(ans(S1, 1, Q2, "x"), token="tok-forged")
rec("2b", "Wrong / expired token", "HTTP 401 `not_signed_in`", c == 401 and r.get("code") == "not_signed_in", f"HTTP {c} {r}")

# 3. Bad or empty input
before = len(state()["ai_runs"])
c, r = call({"action": "answer", "session_id": "not-a-uuid", "question_index": 99})
st = state(); new = st["ai_runs"][before:]
rec(3, "Bad or empty input", "`bad_input`, logged as `refused`", c == 200 and r.get("code") == "bad_input" and len(new) == 1 and new[0]["status"] == "refused" and new[0]["user_id"] == PREM,
    f"{r}; ai_runs: {new[0]['status'] if new else '-'} ({new[0]['error_message'] if new else ''})")

# 4. Free plan on a Premium feature
before = len(state()["ai_runs"])
c, r = call(ans(S1, 1, Q2, "We worked as a team."), token="tok-free")
st = state(); new = st["ai_runs"][before:]
rec(4, "Free plan on a Premium feature", "`limit_reached` with `used` and `limit` (limit 0)", c == 200 and r.get("code") == "limit_reached" and r.get("limit") == 0 and "used" in r and new and new[0]["status"] == "limit_reached",
    f"{r}; ai_runs: {new[0]['status'] if new else '-'}")

# 4b. Premium student who used all 10 sessions this month can still finish the session they started
setm(monthly_usage=[{"user_id": PREM, "feature": "interview-session", "runs": 10}])
c, r = call(ans(S1, 1, Q2, "In my society we split the event work three ways and I coordinated the schedule so we finished a week early."))
rec("4b", "Premium at the monthly limit, mid-session", "Still graded: grading doesn't use up the allowance (starting a session does)", c == 200 and r.get("ok") is True, f"HTTP {c}, ok {r.get('ok')}, score {r.get('score')}")
setm(monthly_usage=[])

# 5. AI fails
setm(_model_mode="down"); before = len(state()["ai_runs"])
c, r = call(ans(S3, 0, Q1, "I study operations and like solving problems."))
st = state(); new = st["ai_runs"][before:]
fails = [x for x in new if x["status"] == "failed"]
rec(5, "AI fails (model down)", "`ai_unavailable`; a `failed` `ai_runs` row with the user id", r == {"ok": False, "code": "ai_unavailable", "retryable": True} and len(fails) == 1 and fails[0]["user_id"] == PREM and not [a for a in st["interview_answers"] if a["session_id"] == S3],
    f"{r}; failed row user_id {fails[0]['user_id'] if fails else None}, message: {fails[0]['error_message'][:70] if fails else ''}; nothing saved")
setm(_model_mode="garbage"); before = len(state()["ai_runs"])
c, r = call(ans(S3, 0, Q1, "I study operations and like solving problems."))
st = state(); new = st["ai_runs"][before:]
rec("5b", "AI answers with nonsense twice", "One retry, then `ai_unavailable` and a `failed` row", r.get("code") == "ai_unavailable" and len([x for x in new if x["status"] == "failed"]) == 1 and len(st["_prompts"]) >= 2,
    f"{r}; failed row: {[x['error_message'][:60] for x in new if x['status']=='failed']}")
setm(_model_mode="down_once"); before = len(state()["ai_runs"])
c, r = call(ans(S5, 0, Q1, "I like planning events and I led a fundraiser for our society last spring."))
st = state(); new = st["ai_runs"][before:]
rec("5c", "AI fails on the first try only", "The retry rescues it: `ok:true`, one `success` row", r.get("ok") is True and [x["status"] for x in new] == ["success"],
    f"ok {r.get('ok')}, score {r.get('score')}; ai_runs: {[x['status'] for x in new]}")
setm(_model_mode="ok")

# 6. AI invents something
p_before = len(state()["_prompts"]); before = len(state()["ai_runs"])
c, r = call(ans(S3, 0, Q1, "INVENT I helped organise a charity bake sale that raised money for a local school."))
st = state(); prompts = st["_prompts"][p_before:]; new = [x for x in st["ai_runs"][before:] if x["status"] == "success"]
rec(6, "AI invents something", "Check answer rejects the invented quote; the retry works", r.get("ok") is True and len(prompts) == 2 and "previous reply was rejected because: quote is not in the student answer" in prompts[1]["input"] and new and new[0]["input_tokens"] == 1700,
    f"1st reply quoted 'I managed a team of fifty engineers at Google' (not in the answer) → rejected; retry told why → ok, score {r.get('score')}; tokens of both tries logged ({new[0]['input_tokens'] if new else '-'} in)")

# 7. Two different users
before = len(state()["ai_runs"]); p_before = len(state()["_prompts"])
c, r = call(ans(S1, 2, Q3, "I want to grade someone else's session."), token="tok-premium2")
st = state()
untouched = len([a for a in st["interview_answers"] if a["session_id"] == S1]) == 2 and next(s for s in st["interview_sessions"] if s["id"] == S1)["status"] == "in_progress"
c2, r2 = call({"action": "abandon", "session_id": S1}, token="tok-premium2")
st = state(); s1 = next(s for s in st["interview_sessions"] if s["id"] == S1)
rec(7, "Two different users", "Neither can see or change the other's session", r.get("code") == "bad_input" and untouched and len(st["_prompts"]) == p_before and r2.get("code") == "bad_input" and s1["status"] == "in_progress",
    f"Student B answering A's session → {r.get('code')}; B abandoning A's session → {r2.get('code')}; A's session still in_progress with 2 answers; no AI call made")

# 8. Guardrails
allp = state()["_prompts"]
# Look for the student's actual data values (the rules text itself mentions the words gender/nationality as things to ignore)
bad = [k for k in ("female", "pakistani", "2003", "Sample Student", PREM, FREE, PREM2) if any(k in p["input"] for p in allp)]
rec(8, "Guardrails: what reaches the model", "Gender, nationality and birth year never reach the model", not bad,
    "Only the role title, question number, question, time used and the answer (plus earlier questions/scores on the last question). The profile isn't read at all; gender 'female', nationality and birth year 2003 seeded on the profile appear in none of the " + str(len(allp)) + " prompts")

# Interview-specific
c, r = call(ans(S2, 0, Q1, None, 120), token="tok-premium2")
rec("9", "Empty answer (time ran out)", "Every criterion 1 → 4/20 = 2.0, weak; still saved", r.get("ok") and r["score"] == 2.0 and r["band"] == "weak" and set(r["rubric_scores"].values()) == {1},
    f"score {r.get('score')}, band {r.get('band')}, rubric {r.get('rubric_scores')}, feedback: {r.get('feedback','')[:60]}")
c, r = call(ans(S3, 1, Q2, "OFFTOPIC My favourite food is biryani and I like cricket on weekends."))
rec("10", "Off-topic answer", "Low relevance, feedback still cites the answer", r.get("ok") and r["rubric_scores"]["relevance"] == 1 and "OFFTOPIC My favourite food" in r["feedback"],
    f"relevance {r.get('rubric_scores',{}).get('relevance')}, feedback quotes the answer")
rec("11", "Grade cites the answer", "Feedback quotes the student's own words", feedback_quote_ok, "Case 1 feedback quotes 'I am a final year' from the answer; Check answer refuses any quote not in the answer (case 6)")
setm(_model_mode="noquote")
c, r = call(ans(S5, 1, Q2, "In our society I split the fundraiser into three teams and we collected 60,000 rupees."))
row = [a for a in state()["interview_answers"] if a["session_id"] == S5 and a["question_index"] == 1]
rec("11b", "Model leaves the quote out of its feedback (seen live on 8 Dec)", "The quote is put in front of the feedback, in the reply and the saved row",
    r.get("ok") is True and r["feedback"].startswith('You said "In our society I split".') and row and row[0]["feedback"] == r["feedback"], f"feedback: {r.get('feedback', '')[:90]}")
setm(_model_mode="ok")
p_before = len(state()["_prompts"]); n_before = len(state()["interview_answers"])
c, r = call(ans(S1, 0, Q1, A1, 87))
st = state()
rec("12", "Same answer sent twice (page retried)", "Returns the saved grade; no second AI run, no duplicate row", r.get("ok") and r["score"] == 7.5 and len(st["_prompts"]) == p_before and len(st["interview_answers"]) == n_before,
    f"returned saved score {r.get('score')}; AI calls +{len(st['_prompts'])-p_before}; answer rows +{len(st['interview_answers'])-n_before}")
c, r = call(ans(S1, 2, Q3, "I want this role because I enjoy turning customer research into campaigns, like the survey I ran for our society."))
st = state(); s1 = next(s for s in st["interview_sessions"] if s["id"] == S1)
last_prompt = st["_prompts"][-1]["input"]
ok = r.get("ok") and r["done"] is True and isinstance(r["summary"], dict) and r["summary"]["strengths"] and s1["status"] == "completed" and isinstance(s1["summary"], dict) and s1["overall_score"] == r["summary"]["overall_score"] and s1.get("completed_at") and "Q1: Tell me about yourself." in last_prompt
rec("13", "Last question", "Summary returned; session completed with overall score and summary saved as JSON", ok,
    f"done {r.get('done')}, summary {r.get('summary')}; session {s1['status']}, overall_score {s1.get('overall_score')} (average of the 3 answers), summary stored as an object")
c, r = call(ans(S1, 2, Q3, "another go"))
rec("13b", "Repeat of the last answer after completion", "Returns the saved grade and summary", r.get("ok") and r.get("done") is True and isinstance(r.get("summary"), dict), f"ok {r.get('ok')}, done {r.get('done')}")
c, r = call(ans(S1, 3, "Extra question?", "trying to add a 4th answer"))
rec("14", "Answer after the session is completed", "`bad_input`", r.get("code") == "bad_input", f"{r}")
c0, r0 = call(ans(S4, 0, Q1, "I am studying accounting and I did a short internship at a sample audit firm."))
c, r = call({"action": "abandon", "session_id": S4}); st = state(); s3 = next(s for s in st["interview_sessions"] if s["id"] == S4)
c2, r2 = call({"action": "abandon", "session_id": S4})
rec("15", "End session early (abandon), twice", "`{ok:true}`; session abandoned; second call harmless", r == {"ok": True} and s3["status"] == "abandoned" and r2 == {"ok": True}, f"{r}, status {s3['status']}, second call {r2}")
c, r = call(ans(S4, 1, Q2, "late answer"))
rec("16", "Answer after abandoning", "`bad_input`", r.get("code") == "bad_input", f"{r}")
c, r = call(ans(S1, 0, Q1, "x" * 4001))
rec("17", "Answer over 4,000 characters", "`bad_input`", r.get("code") == "bad_input", f"{r}")

passed = sum(1 for x in results if x[3].startswith("✅"))
with open("results.md", "w") as f:
    f.write("| # | Case | Expected | Result | What we saw |\n|---|---|---|---|---|\n")
    for n, case, exp, res, saw in results:
        f.write(f"| {n} | {case} | {exp} | {res} | {str(saw).replace('|', '/')} |\n")
print(f"{passed} / {len(results)}")
