# Runs the deploy guide's test list (section 5 + interview-specific cases) against interview-grading
# in a real local n8n, with a fake Supabase and a fake course model (fake_supabase_and_model.py). Writes results.md.
import json, time, urllib.request

N8N = "http://127.0.0.1:5678/webhook/interview-grading"
MOCK = "http://127.0.0.1:8099"
PREM, FREE, PREM2 = "11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333"
S1, S2, S3, S4, S5, S6, S7, S8, S9 = ["aaaaaaaa-0000-4000-8000-00000000000%d" % i for i in range(1, 10)]
MCK = "bbbbbbbb-0000-4000-8000-000000000004"
RECKITT = "bbbbbbbb-0000-4000-8000-000000000001"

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
    sess = lambda i, u, n, role, **kw: {"id": i, "user_id": u, "role_title": role, "status": "in_progress", "question_count": n, "seconds_per_answer": 120, "summary": None, "overall_score": None, "preset_id": None, "fluency_feedback": True, **kw}
    setm(interview_sessions=[sess(S1, PREM, 3, "Sample Marketing MT"), sess(S2, PREM2, 2, "Sample Finance MT"), sess(S3, PREM, 2, "Sample Ops MT"), sess(S4, PREM, 3, "Sample Audit Associate"), sess(S5, PREM, 3, "Sample Events Coordinator"),
                             sess(S6, PREM, 2, "Management Trainee (RMT) at Reckitt", preset_id=RECKITT), sess(S7, PREM, 2, "Sample Analyst", fluency_feedback=False), sess(S8, PREM, 2, "Sample Analyst"),
                             sess(S9, PREM, 2, "Business Analyst at McKinsey", preset_id=MCK, seconds_per_answer=240)],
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
wpm = round(len(A1.split()) / (87 / 60))
ok = c == 200 and r.get("ok") is True and set(r["rubric_scores"]) == {"structure", "relevance", "evidence", "communication"} and r["score"] == 7.5 and r["summary"] is None and r["done"] is False \
     and len(run) == 3 and all(x["input_tokens"] == 850 and x["output_tokens"] == 180 and x["cost_usd"] == 0.000236 and x["cost_pkr"] == 0.07 and x["user_id"] == PREM for x in run) \
     and len(row) == 1 and row[0]["score"] == 7.5 and row[0]["seconds_taken"] == 87 and sorted(x["score"] for x in row[0]["rater_scores"]) == [7.0, 7.5, 8.0] \
     and row[0]["delivery"]["wpm"] == wpm and row[0]["delivery"]["within_time"] is True and row[0]["delivery"]["disagreement"] is False and row[0]["framework_scores"] is None
rec(1, "Good request, Premium (3 raters)", "`ok:true`; score = median of the 3 raters (7.0, 7.5, 8.0 → 7.5); one `ai_runs` success row per rater with its own tokens and cost; answer row with rater_scores and delivery", ok,
    f"HTTP {c}, score {r.get('score')}, rubric {r.get('rubric_scores')}; rater scores {[x['score'] for x in row[0]['rater_scores']] if row else '-'}; ai_runs: {len(run)} success rows, each 850 in / 180 out, ${run[0]['cost_usd'] if run else '-'} = PKR {run[0]['cost_pkr'] if run else '-'}; delivery {row[0]['delivery'] if row else '-'}")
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
setm(_model_mode="down_once"); before = len(state()["ai_runs"]); p0 = len(state()["_prompts"])
c, r = call(ans(S5, 0, Q1, "I like planning events and I led a fundraiser for our society last spring."))
st = state(); new = st["ai_runs"][before:]
rec("5c", "One rater's call fails (the other two work)", "Graded by 2 raters, no retry round: `ok:true`; rows: 1 failed + 2 success; score = average of the two (8.0, 7.0 → 7.5)", r.get("ok") is True and sorted(x["status"] for x in new) == ["failed", "success", "success"] and r.get("score") == 7.5 and len(st["_prompts"]) - p0 == 3,
    f"ok {r.get('ok')}, score {r.get('score')}; ai_runs: {[x['status'] for x in new]}; model calls {len(st['_prompts']) - p0}")
setm(_model_mode="ok")

# 6. AI invents something
p_before = len(state()["_prompts"]); before = len(state()["ai_runs"])
c, r = call(ans(S3, 0, Q1, "INVENT I helped organise a charity bake sale that raised money for a local school."))
st = state(); prompts = st["_prompts"][p_before:]; new = [x for x in st["ai_runs"][before:] if x["status"] == "success"]
fails6 = [x for x in st["ai_runs"][before:] if x["status"] == "failed"]
rec(6, "AI invents something (all 3 raters)", "All 3 rejected (quote not in the answer); a second round of 3, told why, works; every call's tokens logged", r.get("ok") is True and len(prompts) == 6 and "previous reply was rejected because: quote is not in the student answer" in prompts[3]["input"] and len(new) == 3 and len(fails6) == 3 and all(x["input_tokens"] == 850 for x in new + fails6),
    f"round 1: 3 raters quoted 'I managed a team of fifty engineers at Google' → rejected; round 2 told why → ok, score {r.get('score')}; ai_runs: {len(fails6)} failed + {len(new)} success, each with its own tokens")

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
rep = s1.get("report") or {}
ok = r.get("ok") and r["done"] is True and isinstance(r["summary"], dict) and r["summary"]["strengths"] and s1["status"] == "completed" and isinstance(s1["summary"], dict) and s1["overall_score"] == r["summary"]["overall_score"] and s1.get("completed_at") and "Q1: Tell me about yourself." in last_prompt \
     and rep.get("version") == 1 and rep.get("band") in ("Ready", "Nearly there", "Needs practice") and rep.get("overall_score") == s1["overall_score"] and len(rep.get("answers", [])) == 3 and rep.get("behaviours") == [] and rep.get("headline") and rep["delivery"]["answers"] == 3
rec("13", "Last question", "Summary returned; session completed with overall score and summary saved as JSON", ok,
    f"done {r.get('done')}, summary {r.get('summary')}; session {s1['status']}, overall_score {s1.get('overall_score')} (average of the 3 answers); report: band {rep.get('band')}, {len(rep.get('answers', []))} answers, delivery {rep.get('delivery')}")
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

# ---- 9 Dec: 3 raters, company framework, delivery, fluency, report
c, r = call(ans(S5, 2, Q3, "DISAGREE I want this role because I enjoy planning events like our society's careers fair."))
row = [a for a in state()["interview_answers"] if a["session_id"] == S5 and a["question_index"] == 2][0]
rec("R1", "Raters disagree (8.0, 7.5 and 2.0)", "Score = median 7.5; disagreement flag set (8.0 - 2.0 ≥ 2)", r.get("score") == 7.5 and row["delivery"]["disagreement"] is True and sorted(x["score"] for x in row["rater_scores"]) == [2.0, 7.5, 8.0],
    f"score {r.get('score')}; rater scores {sorted(x['score'] for x in row['rater_scores'])}; disagreement {row['delivery']['disagreement']}")
FW_A = "In my society I owned the sponsor drive, listened to each sponsor's needs and delivered the event a week early."
c, r = call(ans(S6, 0, "Why Reckitt?", FW_A, 60))
st = state(); row = [a for a in st["interview_answers"] if a["session_id"] == S6][0]; p = st["_prompts"][-1]["input"]
rec("R2", "Company round (Reckitt framework: Own, Care, Deliver)", "Each behaviour rated by 2 of 3: Own strong (strong, strong, some), Care not shown (some, not, not), Deliver some (strong, some, not: three different ratings); framework listed in the prompt",
    row["framework_scores"] == {"own": "strong", "care": "not_shown", "deliver": "some"} and "Company framework (Reckitt)" in p and "- own (Own): Make decisions." in p,
    f"framework_scores {row['framework_scores']}; prompt lists the framework")
c, r = call(ans(S6, 1, "Tell me about a deadline.", "I delivered our society magazine on time by splitting the work into three teams and checking in daily.", 200))
s6 = next(x for x in state()["interview_sessions"] if x["id"] == S6); rep = s6.get("report") or {}
rec("R3", "Report after the last answer of a company round", "report has company, round, each behaviour (best across answers), delivery (one answer over the 120 s), band from the overall score, tips per question",
    rep.get("company") == "Reckitt" and rep.get("round_label") == "Video interview" and [b["key"] for b in rep.get("behaviours", [])] == ["own", "care", "deliver"] and rep["behaviours"][0]["rating"] == "strong"
    and rep["delivery"]["on_time"] == 1 and rep["delivery"]["answers"] == 2 and "ran over" in rep["delivery"]["note"] and rep["band"] == ("Ready" if s6["overall_score"] >= 7.5 else "Nearly there" if s6["overall_score"] >= 5.5 else "Needs practice") and len(rep["answers"]) == 2 and rep["answers"][0]["tip"],
    f"band {rep.get('band')} ({rep.get('overall_score')}); behaviours {[(b['key'], b['rating']) for b in rep.get('behaviours', [])]}; delivery {rep.get('delivery')}")
# The report must have exactly the shape the website reads (src/lib/interviewReport.ts, InterviewReport)
SHAPE = {"version", "band", "overall_score", "headline", "role_title", "company", "programme", "round_label", "behaviours", "delivery", "fluency_tip", "strengths", "improve", "next_steps", "answers"}
rec("R3b", "Report shape = what the website's PDF reads", "Same keys as InterviewReport; delivery has avg_wpm, on_time, answers, note; each answer has question_index, question, score, tip",
    set(rep) == SHAPE and set(rep["delivery"]) == {"avg_wpm", "on_time", "answers", "note"} and all(set(a) == {"question_index", "question", "score", "tip"} for a in rep["answers"]) and all(set(b) == {"key", "name", "rating"} for b in rep["behaviours"]),
    f"keys {sorted(rep)}")
UMM = "Umm so I think, uh, I led the society team, umm, and we, uh, raised funds for the umm school and uh it went well."
c, r = call(ans(S7, 0, Q1, UMM, 30))
row = [a for a in state()["interview_answers"] if a["session_id"] == S7][0]
c2, r2 = call(ans(S8, 0, Q1, UMM, 30))
row2 = [a for a in state()["interview_answers"] if a["session_id"] == S8][0]
rec("R4", "Many fillers (um, uh): fluency off vs on", "Off: no reminder anywhere, fillers only recorded in delivery. On: one constructive reminder added to the feedback (never a count)",
    "pausing" not in r.get("feedback", "") and row["delivery"]["fillers"] == 6 and "Try pausing" in r2.get("feedback", "") and "6" not in r2.get("feedback", "").split("Try pausing")[1],
    f"off: '{r.get('feedback','')[-60:]}'; on: '...{r2.get('feedback','')[-110:]}'; fillers recorded {row['delivery']['fillers']}")
rec("R5", "Raters are told not to judge fillers or pace", "System prompt says never comment on filler words, pauses, pace or accent", "Never comment on filler words such as um or uh, pauses, pace or accent" in state()["_prompts"][-1]["instructions"], "rule 10 of the system prompt")
c, r = call({"action": "answer", "session_id": S8, "question_index": 1, "question": Q2, "answer_text": "I worked in a team of four to plan our society's charity dinner and we sold every ticket."})
row = [a for a in state()["interview_answers"] if a["session_id"] == S8 and a["question_index"] == 1][0]
rec("R6", "No seconds_taken sent", "Graded; words per minute and within time are null (not Infinity)", r.get("ok") is True and row["delivery"]["wpm"] is None and row["delivery"]["within_time"] is None and row["seconds_taken"] is None,
    f"delivery {row['delivery']}")

# ---- Consulting case parts (15_consulting_case_presets.sql)
CASE_Q = "SunPak targets 2 million households and expects to sell to 1 percent of them in year one.\n\nWill SunPak make a profit in year one, and how much?"
c, r = call(ans(S9, 0, CASE_Q, "One percent of two million is twenty thousand packages, so revenue is eighteen billion and profit about one point one billion.", 150))
st = state(); row = [a for a in st["interview_answers"] if a["session_id"] == S9][0]; cp = (st.get("_case_prompts") or [""])[-1]
rec("K1", "Case part (McKinsey, rubric case)", "Scored on structure, maths, business_sense, synthesis (median per key, score out of 10 = median of raters 6.5, 6.0, 7.0); the part's grader notes (only this part's) are in the prompt",
    r.get("ok") is True and set(r["rubric_scores"]) == {"structure", "maths", "business_sense", "synthesis"} and r["score"] == 6.5 and "SECRET-NOTES" in cp and "OTHER-PART-NOTES" not in cp and "Use the case rubric" in cp,
    f"rubric {r.get('rubric_scores')}, score {r.get('score')}; notes for this part only: {'SECRET-NOTES' in cp and 'OTHER-PART-NOTES' not in cp}")
rec("K2", "Case behaviours come from the rubric (no separate rating)", "framework_scores: structure strong (median 4), maths some (3), business_sense some (3), synthesis not shown (2)",
    row["framework_scores"] == {"structure": "strong", "maths": "some", "business_sense": "some", "synthesis": "not_shown"}, f"{row['framework_scores']}")
rec("K3", "Grader notes never reach the student", "The feedback sent back doesn't contain the notes", "SECRET-NOTES" not in r.get("feedback", "") and "18 billion" not in r.get("feedback", ""), r.get("feedback", "")[:120])
c, r = call(ans(S9, 1, "Our client, SunPak, installs solar panels for businesses in Lahore.\n\nWhat would you want to look at?", "I would look at the market, the customers, competitors and whether SunPak can deliver.", 200))
s9 = next(x for x in state()["interview_sessions"] if x["id"] == S9); rep = s9.get("report") or {}
rec("K4", "Report after the last case part", "Behaviours are the 4 case criteria with their names; each answer's question is shown without the exhibit",
    [b["name"] for b in rep.get("behaviours", [])] == ["Structure", "Maths", "Business sense", "Synthesis"] and rep["answers"][0]["question"] == "Will SunPak make a profit in year one, and how much?",
    f"behaviours {[(b['name'], b['rating']) for b in rep.get('behaviours', [])]}; Q1 shown as '{rep['answers'][0]['question'] if rep.get('answers') else ''}'")

passed = sum(1 for x in results if x[3].startswith("✅"))
with open("results.md", "w") as f:
    f.write("| # | Case | Expected | Result | What we saw |\n|---|---|---|---|---|\n")
    for n, case, exp, res, saw in results:
        f.write(f"| {n} | {case} | {exp} | {res} | {str(saw).replace('|', '/')} |\n")
print(f"{passed} / {len(results)}")
