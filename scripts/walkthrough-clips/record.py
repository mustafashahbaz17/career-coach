# Records the walkthrough clips by driving the real Career Coach build in a browser.
# The backend (Supabase + n8n) is faked in memory with ONE sample student and clearly fictional
# sample organisations (shown with the app's own "Sample" labels). AI replies are written examples.
# Output: raw .webm per clip in ./raw + timings.json (where each clip really starts).
import asyncio, base64, copy, json, os, re, sys, time, uuid
HERE = os.path.dirname(os.path.abspath(__file__))
from urllib.parse import urlparse, parse_qs
from playwright.async_api import async_playwright

SITE = "http://localhost:4175"
SUPA = "https://abcdefghijklmnop.supabase.co"
UID = "11111111-1111-4111-8111-111111111111"
EMAIL = "ayesha.sample@example.com"
CORS = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*"}
def b64(d): return base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip("=")
EXP = int(time.time()) + 86400
JWT = b64({"alg": "HS256", "typ": "JWT"}) + "." + b64({"sub": UID, "exp": EXP, "role": "authenticated", "email": EMAIL}) + ".sig"
USER = {"id": UID, "aud": "authenticated", "role": "authenticated", "email": EMAIL, "user_metadata": {"full_name": "Ayesha Khan"}, "app_metadata": {}, "created_at": "2026-11-20T00:00:00Z"}
SESSION = {"access_token": JWT, "token_type": "bearer", "expires_in": 86400, "expires_at": EXP, "refresh_token": "r", "user": USER}

def d(n):  # date n days from today (Pakistan)
    import datetime
    return (datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=5))).date() + datetime.timedelta(days=n)).isoformat()

PROFILE_DONE = {"id": UID, "email": EMAIL, "full_name": "Ayesha Khan", "onboarding_step": "done", "plan": "free", "is_admin": False, "email_reminders": True,
    "city": "Lahore", "university": "Lahore University of Management Sciences (LUMS)", "degree": "Bachelor of Science", "major": "Economics",
    "study_year": "final", "grad_year": 2027, "cgpa": 3.42, "cgpa_scale": 4.0, "skills": ["Excel", "Canva", "Public speaking"], "languages": ["English", "Urdu"],
    "experience": [{"title": "Marketing lead", "org": "University business society", "start": "Sep 2025", "end": "Present", "description": "Ran campaigns for society events"}],
    "education": [], "linkedin_url": None, "headline": None, "gender": None, "nationality": None, "birth_year": None}
TRACKS = [{"key": k, "name": n, "description": x} for k, n, x in [("marketing", "Marketing and brand (FMCG)", "Brands, campaigns and consumers"),
    ("consulting", "Consulting and strategy", "Solving business problems"), ("data", "Data and analytics", "Finding patterns in data"),
    ("finance", "Finance and banking", "Banking, audit and investment"), ("operations", "Operations and supply chain", "Making things run"),
    ("people", "HR and people", "Hiring and growing people")]]
QUESTIONS = [
    {"id": "q1", "active": True, "position": 1, "kind": "multi", "prompt": "Which of these would you happily spend a Saturday on?", "help": "Pick up to 3", "max_choices": 3, "required": True},
    {"id": "q2", "active": True, "position": 2, "kind": "single", "prompt": "In a group project, you usually end up…", "help": None, "max_choices": None, "required": True},
    {"id": "q3", "active": True, "position": 3, "kind": "text", "prompt": "Tell us about something you did that you're proud of.", "help": "2 or 3 lines is enough", "max_choices": None, "required": True}]
OPTIONS = [("q1", "a", "Cracking a business case or a tricky puzzle", 1), ("q1", "b", "Building an app or automating something boring", 2),
    ("q1", "c", "Planning a campaign or event for a society", 3), ("q1", "d", "Digging through a spreadsheet to find a pattern", 4),
    ("q2", "a", "Leading and splitting up the work", 1), ("q2", "b", "Doing the research and analysis", 2), ("q2", "c", "Making the slides great and presenting", 3)]

def opp(i, title, org, kind, city, days, fit, why, miss, verified=True):
    return {"opportunity_id": f"opp-{i}", "rank": i, "fit_score": fit, "why_you_qualify": why, "what_you_are_missing": miss, "rule_reasons": [],
            "title": title, "organisation": org, "kind": kind, "city": city, "remote": False, "deadline": d(days),
            "apply_url": "https://example.com/apply", "verified": verified, "is_sample": True, "ranked_at": "2026-11-30T09:00:00Z"}
MATCHES = [
    opp(1, "Brand Management Trainee", "Indus Foods (sample)", "management_trainee", "Lahore", 12, 0.88,
        "Your economics degree, 3.42 CGPA (above their 3.0) and a year running your society's campaigns fit their brand track.", None),
    opp(2, "Summer Marketing Internship", "Margalla Telecom (sample)", "internship", "Islamabad", 5, 0.79,
        "Final-year students in business or economics can apply, and your Canva and event work match the role.", "They ask for a short portfolio; add two of your campaign posts.", verified=False),
    opp(3, "Graduate Analyst Programme", "Ravi Bank (sample)", "graduate_job", "Karachi", 21, 0.71,
        "Your Excel skills and economics major meet the analyst requirements.", "A finance internship or a numbers-heavy project would strengthen it."),
]

# Sample presets (the real ones are in supabase/13_interview_presets.sql; RLS decides which a student sees)
PRESETS = [
    {"id": "p-reckitt-video", "company": "Reckitt", "programme": "Management Trainee (RMT)", "round_label": "Video interview", "question_count": 3, "seconds_per_answer": 120, "status": "live"},
    {"id": "p-reckitt-final", "company": "Reckitt", "programme": "Management Trainee (RMT)", "round_label": "Final interview", "question_count": 5, "seconds_per_answer": 180, "status": "live"},
    {"id": "p-unilever-video", "company": "Unilever", "programme": "Future Leaders Programme (UFLP)", "round_label": "Digital interview", "question_count": 4, "seconds_per_answer": 120, "status": "draft"},
    {"id": "p-mckinsey-case", "company": "McKinsey", "programme": "Business Analyst", "round_label": "Case interview", "question_count": 5, "seconds_per_answer": 240, "status": "live", "rubric": "case"},
]
SAMPLE_REPORT = {
    "version": 1, "band": "Nearly there", "overall_score": 7.5,
    "headline": "Clear, honest answers with real examples. Finishing each story with its result would lift you to Ready.",
    "role_title": "Management Trainee (RMT) at Reckitt", "company": "Reckitt", "programme": "Management Trainee (RMT)", "round_label": "Video interview",
    "behaviours": [{"key": "own", "name": "Own", "rating": "strong"}, {"key": "create", "name": "Create", "rating": "some"},
                   {"key": "care", "name": "Care", "rating": "some"}, {"key": "deliver", "name": "Deliver", "rating": "not_shown"}],
    "delivery": {"avg_wpm": 138, "on_time": 3, "answers": 3, "note": "A steady, easy-to-follow pace, and every answer finished in time."},
    "fluency_tip": "Try pausing for a second instead of saying “umm” while you think. A short pause sounds more confident.",
    "strengths": ["Real examples from your society work", "Answers that stay on the question"],
    "improve": ["End each story with a number or a result", "Show how you delivered under pressure (Reckitt's Deliver)"],
    "next_steps": ["Write two STAR stories that end with a result", "Practise the final round next"],
    "answers": [{"question_index": 0, "question": "Tell me about a campaign or event you organised.", "score": 7.5, "tip": "Say how many people came."},
                {"question_index": 1, "question": "Why do you want to work in brand management?", "score": 8.0, "tip": "Name one Reckitt brand."},
                {"question_index": 2, "question": "Describe a time you had to meet a tight deadline.", "score": 7.0, "tip": "Say what you dropped to make the deadline."}],
}
def fresh_db():
    return {
        "profiles": [copy.deepcopy(PROFILE_DONE)],
        "plan_limits": [{"plan": p, "feature": f, "monthly_limit": n} for p, f, n in [
            ("free", "cv-review", 2), ("free", "coach-message", 10), ("free", "opportunity-matches", 4), ("free", "interview-session", 0), ("free", "interview-voice", 0), ("free", "negotiation-draft", 0),
            ("premium", "cv-review", 30), ("premium", "coach-message", 200), ("premium", "interview-session", 10), ("premium", "interview-voice", 5), ("premium", "negotiation-draft", 10),
            ("pro", "cv-review", 15), ("free", "onboard-tracks", 3), ("free", "cv-import", 2), ("free", "vent-message", 30)]],
        "monthly_usage": [],
        "career_tracks": TRACKS, "quiz_questions": QUESTIONS,
        "quiz_options": [{"question_id": a, "key": b, "label": c, "position": p} for a, b, c, p in OPTIONS],
        "quiz_responses": [], "quiz_track_scores": [{"user_id": UID, "track_key": "marketing", "score": 0.82}, {"user_id": UID, "track_key": "consulting", "score": 0.66}, {"user_id": UID, "track_key": "data", "score": 0.51}],
        "interest_results": [], "linkedin_imports": [],
        "my_ranked_matches": copy.deepcopy(MATCHES),
        "applications": [
            {"id": "a1", "user_id": UID, "opportunity_id": None, "title": "Management Trainee", "organisation": "Chenab Textiles (sample)", "apply_url": None, "deadline": d(2), "status": "saved", "applied_on": None, "remind": True, "created_at": "2026-11-21T00:00:00Z", "updated_at": "2026-11-21T00:00:00Z"},
            {"id": "a2", "user_id": UID, "opportunity_id": None, "title": "Audit Internship", "organisation": "Sample & Co Chartered Accountants", "apply_url": None, "deadline": d(9), "status": "applied", "applied_on": d(-4), "remind": True, "created_at": "2026-11-22T00:00:00Z", "updated_at": "2026-11-22T00:00:00Z"},
            {"id": "a3", "user_id": UID, "opportunity_id": None, "title": "Graduate Programme", "organisation": "Kohinoor Pharma (sample)", "apply_url": None, "deadline": d(14), "status": "interview", "applied_on": d(-10), "remind": True, "created_at": "2026-11-23T00:00:00Z", "updated_at": "2026-11-23T00:00:00Z"},
        ],
        "cv_versions": [{"id": "cv1", "user_id": UID, "label": "Base CV", "application_id": None, "parent_id": None, "created_at": "2026-11-25T00:00:00Z", "content_text":
            "AYESHA KHAN\nLahore · ayesha.sample@example.com\n\nEDUCATION\nBSc Economics, LUMS (2023–2027) · CGPA 3.42\n\nEXPERIENCE\nMarketing lead, University business society (2025–present)\n• Helped with social media for society events\n• Made posters for the annual business conference\n\nSKILLS\nExcel, Canva, public speaking"}],
        "cv_suggestions": [], "interview_sessions": [], "interview_answers": [], "interview_presets": copy.deepcopy(PRESETS), "vent_messages": [], "coach_messages": [],
    }
DB = fresh_db()
AI_DELAY = 1.6

def single_wanted(req): return "vnd.pgrst.object" in (req.headers.get("accept") or "")
def flt(rows, q):
    out = []
    for r in rows:
        ok = True
        for k, vals in q.items():
            if k in ("select", "order", "limit", "offset", "on_conflict", "columns"): continue
            v = vals[0]
            if v.startswith("eq."):
                rv = r.get(k); ok = (str(rv).lower() if isinstance(rv, bool) else str(rv)) == v[3:]
            elif v.startswith("neq."): ok = str(r.get(k)) != v[4:]
            elif v.startswith("in.("): ok = str(r.get(k)) in v[4:-1].split(",")
            elif v == "is.null": ok = r.get(k) is None
            elif v == "not.is.null": ok = r.get(k) is not None
            if not ok: break
        if ok: out.append(r)
    if "order" in q:
        for part in reversed(q["order"][0].split(",")):
            col, *rest = part.split(".")
            out.sort(key=lambda r: (r.get(col) is None, r.get(col) if r.get(col) is not None else ""), reverse="desc" in rest)
    if "limit" in q: out = out[: int(q["limit"][0])]
    return out

STARTS = []  # bodies sent to interview-questions, for tests

async def supa(route, req):
    if req.method == "OPTIONS": return await route.fulfill(status=204, headers=CORS)
    u = urlparse(req.url); q = parse_qs(u.query)
    async def J(status, data, extra=None):
        await route.fulfill(status=status, headers={**CORS, "content-type": "application/json", **(extra or {})}, body=json.dumps(data))
    if u.path.startswith("/auth/v1/"):
        if u.path.endswith("/signup") or u.path.endswith("/token"): return await J(200, {**SESSION, "user": USER})
        if u.path.endswith("/user"): return await J(200, USER)
        if u.path.endswith("/logout"): return await route.fulfill(status=204, headers=CORS)
        return await J(200, {})
    t = u.path.split("/rest/v1/")[1]
    rows = DB.setdefault(t, [])
    if req.method in ("GET", "HEAD"):
        res = flt(rows, q)
        if req.method == "HEAD" or "count=" in (req.headers.get("prefer") or ""):
            return await route.fulfill(status=200, headers={**CORS, "content-range": f"0-{max(len(res)-1,0)}/{len(res)}", "content-type": "application/json"}, body="" if req.method == "HEAD" else json.dumps(res))
        if single_wanted(req): return await (J(200, res[0]) if res else J(406, {"code": "PGRST116", "message": "0 rows"}))
        return await J(200, res)
    body = json.loads(req.post_data or "null")
    if req.method == "POST":
        new = []
        for r in (body if isinstance(body, list) else [body]):
            r = {"id": str(uuid.uuid4()), "user_id": UID, "created_at": time.strftime("%Y-%m-%dT%H:%M:%SZ"), "updated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ"), **r}
            if t == "applications": r.setdefault("remind", True); r.setdefault("applied_on", None)
            rows.append(r); new.append(r)
        if single_wanted(req): return await J(201, new[0])
        return await J(201, new)
    if req.method == "PATCH":
        hit = flt(rows, q)
        for r in hit: r.update(body)
        if t == "profiles" and "plan" in body: pass
        return await (J(200, hit[0] if single_wanted(req) else hit) if "return=representation" in (req.headers.get("prefer") or "") else route.fulfill(status=204, headers=CORS))
    if req.method == "DELETE":
        gone = flt(rows, q); DB[t] = [r for r in rows if r not in gone]
        return await route.fulfill(status=204, headers=CORS)
    await route.fulfill(status=404, headers=CORS, body="{}")

async def n8n(route, req):
    if req.method == "OPTIONS": return await route.fulfill(status=204, headers=CORS)
    path = req.url.split("/webhook/")[1]; b = json.loads(req.post_data or "{}")
    await asyncio.sleep(AI_DELAY)
    async def ok(d): await route.fulfill(status=200, headers={**CORS, "content-type": "application/json"}, body=json.dumps({"ok": True, **d}))
    if path == "cv-import":
        return await ok({"mapped": {"full_name": "Ayesha Khan", "city": "Lahore", "university": "Lahore University of Management Sciences (LUMS)", "degree": "Bachelor of Science",
            "major": "Economics", "grad_year": 2027, "skills": ["Excel", "Canva", "Public speaking"], "languages": ["English", "Urdu"],
            "experience": [{"title": "Marketing lead", "org": "University business society", "start": "Sep 2025", "end": "Present", "description": "Ran campaigns for society events"}], "education": []}})
    if path == "onboard-tracks":
        return await ok({"tracks": [
            {"track_key": "marketing", "name": "Marketing and brand (FMCG)", "score": 0.84, "reason": "You chose campaign planning and presenting, and you already run marketing for your society."},
            {"track_key": "consulting", "name": "Consulting and strategy", "score": 0.69, "reason": "You enjoy cracking business cases and leading group work."},
            {"track_key": "data", "name": "Data and analytics", "score": 0.52, "reason": "You like finding patterns, though it came up less than the others."}],
            "confidence": 0.74, "needs_followup": False, "followup_questions": []})
    if path == "opportunity-matches":
        DB["my_ranked_matches"] = copy.deepcopy(MATCHES)
        return await ok({"matches": copy.deepcopy(MATCHES), "total_eligible": 3, "more_on_paid_plan": False})
    if path == "cv-review":
        base = next(v for v in DB["cv_versions"] if v["id"] == b["cv_version_id"])
        sug = [("• Helped with social media for society events", "• Ran Instagram for 6 society events, growing followers by 35% in one term", "Brand roles look for ownership and a result."),
               ("• Made posters for the annual business conference", "• Designed the visual identity for a 400-person business conference in Canva", "Shows scale and names the tool they ask for."),
               (None, "Interests: consumer research, debating", "Their ad asks for curiosity about consumers.")]
        DB["cv_suggestions"] = [{"id": f"s{i}", "cv_version_id": base["id"], "position": i, "original_text": o, "suggested_text": s, "reason": r, "status": "pending", "final_text": None, "created_at": "2026-11-30T09:00:00Z"} for i, (o, s, r) in enumerate(sug)]
        return await ok({"summary": "A good base for brand roles. The changes add results and scale to what you already did.", "suggestions": [{k: x[k] for k in ("id", "position", "original_text", "suggested_text", "reason")} for x in DB["cv_suggestions"]]})
    if path == "coach-message":
        reply = ("For brand management trainee roles, spend this week on three things: shortlist the 3 programmes on your tracker closing first, "
                 "tailor your CV to each in CV studio, and practise the 'Tell me about a campaign you ran' question using your society work.")
        DB["coach_messages"] += [{"role": "user", "content": b["message"], "suggestions": [], "created_at": "2026-11-30T09:00:00Z"},
                                 {"role": "assistant", "content": reply, "suggestions": ["How do I prepare for an assessment centre?", "What salary should I expect?"], "created_at": "2026-11-30T09:00:01Z"}]
        return await ok({"reply": reply, "suggestions": ["How do I prepare for an assessment centre?", "What salary should I expect?"]})
    if path == "interview-questions":
        STARTS.append(b)
        DB["interview_sessions"] = [x for x in DB.setdefault("interview_sessions", []) if x.get("id") != "sess-demo"] + [{
            "id": "sess-demo", "user_id": UID, "role_title": b.get("role_title"), "status": "in_progress", "question_count": 3, "overall_score": None,
            "summary": None, "report": None, "preset_id": b.get("preset_id"), "fluency_feedback": b.get("fluency_feedback", True), "started_at": "2026-12-09T09:00:00Z"}]
        if b.get("preset_id") == "p-mckinsey-case":  # a case: each part is "<exhibit>\n\n<question>"
            return await ok({"seconds_per_answer": 240, "session_id": "sess-demo", "questions": [
                "Our client, SunPak, is a Lahore company that installs solar panels for businesses. It is thinking about a home solar package.\n\nWhat would you want to look at to decide whether SunPak should launch this package?",
                "SunPak surveyed 1,000 households. 40 percent are interested.\n\nWhat does this survey tell you?",
                "SunPak targets 2 million households and expects to sell to 1 percent of them.\n\nWill SunPak make a profit in year one?"]})
        return await ok({"seconds_per_answer": b.get("seconds_per_answer"), "session_id": "sess-demo", "questions": ["Tell me about a campaign or event you organised.", "Why do you want to work in brand management?", "Describe a time you had to meet a tight deadline."]})
    if path == "interview-grading":
        if b.get("action") == "abandon": return await ok({})
        i = b["question_index"]; last = i == 2
        if last:
            for x in DB.get("interview_sessions", []):
                if x.get("id") == "sess-demo":
                    rep = copy.deepcopy(SAMPLE_REPORT)
                    if not x.get("fluency_feedback", True): rep["fluency_tip"] = None
                    x.update({"status": "completed", "overall_score": 7.5, "report": rep})
        return await ok({"score": [7.5, 8.0, 7.0][i], "feedback": "You gave a clear example when you said you \"ran the society's spring campaign\". Next time finish with the result: how many people came, or what changed because of it.",
            "rubric_scores": {"structure": 4, "relevance": 4, "evidence": 3, "communication": 4}, "band": "average", "done": last,
            "summary": {"overall_score": 7.5, "strengths": ["Clear, polite answers", "Good real examples"], "improve": ["End with a measurable result"], "next_steps": ["Write two STAR stories with numbers"]} if last else None})
    if path == "negotiation-draft":
        return await ok({"subject": "Brand Management Trainee offer: thank you and one question",
            "email": "Dear Ms Ahmed,\n\nThank you for offering me the Brand Management Trainee role. I'm excited to join Indus Foods and grateful for the time the team spent with me.\n\nBefore I confirm, I wanted to ask whether there is flexibility on the starting salary. Based on my research and my year leading marketing for our business society, I was hoping for PKR 170,000 a month. I'd be glad to discuss what's possible.\n\nThank you again, and I look forward to hearing from you.\n\nKind regards,\nAyesha Khan",
            "talking_points": ["Thank them for the offer first", "Ask once, with one clear number", "Mention your campaign experience as the reason"],
            "cautions": ["Don't mention another offer unless it's real"]})
    if path == "vent-message":
        reply = ("That sounds really tiring, and it makes sense to feel low after a rejection you'd been hoping for. One 'no' says more about one shortlist than about you. "
                 "Do you want to talk about what happened, or about what's next on your list?")
        DB["vent_messages"] += [{"id": str(uuid.uuid4()), "role": "user", "content": b["message"], "showed_helplines": False, "created_at": "2026-11-30T09:00:00Z"},
                                {"id": str(uuid.uuid4()), "role": "assistant", "content": reply, "showed_helplines": False, "created_at": "2026-11-30T09:00:01Z"}]
        return await ok({"reply": reply, "safety_label": "distress", "show_helplines": False})
    if path == "plan-upgrade":
        for p in DB["profiles"]: p["plan"] = b["plan"]
        return await ok({"plan": b["plan"]})
    await route.fulfill(status=200, headers={**CORS, "content-type": "application/json"}, body=json.dumps({"ok": False, "code": "ai_unavailable", "retryable": True}))

# Visible cursor + click ripple + a small "demo" badge, added to every page in the recording
OVERLAY = r"""
sessionStorage.setItem('cc-splash-seen','1');
addEventListener('DOMContentLoaded', () => {
  const st = document.createElement('style');
  st.textContent = `#demo-cur{position:fixed;z-index:2147483647;left:0;top:0;width:22px;height:22px;pointer-events:none;transform:translate(-3px,-2px);transition:transform .05s}
  #demo-cur svg{filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))}
  .demo-ripple{position:fixed;z-index:2147483646;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:3px solid #0071e3;pointer-events:none;animation:demo-r .5s ease-out forwards}
  @keyframes demo-r{from{transform:scale(.3);opacity:1}to{transform:scale(1.4);opacity:0}}
  #demo-badge{position:fixed;z-index:2147483645;right:14px;bottom:12px;padding:5px 10px;border-radius:8px;background:rgba(29,29,31,.78);color:#f5f5f7;font:500 12px/1.2 -apple-system,system-ui,sans-serif;-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);border-radius:980px;pointer-events:none}`;
  document.head.appendChild(st);
  const c = document.createElement('div'); c.id = 'demo-cur';
  c.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M3 2l7.5 19 2.6-7.4L20.5 11z" fill="#fff" stroke="#1d1d1f" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  document.body.appendChild(c);
  const b = document.createElement('div'); b.id = 'demo-badge'; b.textContent = window.__demoBadge || 'Demo · sample student'; document.body.appendChild(b);
  addEventListener('mousemove', e => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px' }, true);
  addEventListener('mousedown', e => { const r = document.createElement('div'); r.className = 'demo-ripple'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; document.body.appendChild(r); setTimeout(() => r.remove(), 600) }, true);
});
"""

class Rec:
    def __init__(self, page): self.p = page; self.x = 640; self.y = 400
    async def move_to(self, sel, pos=None):
        loc = self.p.locator(sel).first
        await loc.scroll_into_view_if_needed()
        await self.p.wait_for_timeout(250)
        box = await loc.bounding_box()
        tx = box["x"] + (pos[0] if pos else box["width"] / 2); ty = box["y"] + (pos[1] if pos else box["height"] / 2)
        steps = 22
        for i in range(1, steps + 1):
            t = i / steps; e = t * t * (3 - 2 * t)
            await self.p.mouse.move(self.x + (tx - self.x) * e, self.y + (ty - self.y) * e)
            await self.p.wait_for_timeout(14)
        self.x, self.y = tx, ty
    async def click(self, sel, pause=350, pos=None):
        await self.move_to(sel, pos); await self.p.wait_for_timeout(180)
        await self.p.mouse.down(); await self.p.mouse.up()
        await self.p.wait_for_timeout(pause)
    async def type(self, sel, text, delay=28):
        await self.click(sel, 150)
        await self.p.keyboard.type(text, delay=delay)
        await self.p.wait_for_timeout(250)
    async def scroll(self, dy, steps=12):
        for _ in range(steps):
            await self.p.mouse.wheel(0, dy / steps); await self.p.wait_for_timeout(30)
        await self.p.wait_for_timeout(300)
    async def wait(self, ms): await self.p.wait_for_timeout(ms)

# ---------- clips
async def clip_signup(r):
    await r.p.goto(SITE + "/signup"); await r.wait(900)
    await r.type("input[autocomplete=name]", "Ayesha Khan")
    await r.type("input[type=email]", EMAIL)
    await r.type("input[type=password]", "samplepass123", delay=20)
    await r.click("button.btn.pri.full", 2200)

async def clip_profile(r):
    DB["profiles"][0].update({"onboarding_step": "basic_info", "city": None, "university": None, "degree": None, "major": None, "grad_year": None, "study_year": None, "cgpa": None, "skills": [], "languages": [], "experience": []})
    await r.p.goto(SITE + "/onboarding"); await r.wait(1200)
    await r.move_to(".cv-drop")
    await r.wait(400)
    await r.p.locator("input[type=file]").first.set_input_files(os.path.join(HERE, "sample_cv.pdf"))
    await r.wait(3600)
    await r.scroll(420); await r.wait(900); await r.scroll(380); await r.wait(1000)

async def clip_quiz(r):
    DB["profiles"][0].update(copy.deepcopy(PROFILE_DONE)); DB["profiles"][0]["onboarding_step"] = "quiz"; DB["quiz_responses"] = []
    await r.p.goto(SITE + "/onboarding"); await r.wait(1200)
    await r.click("text=Planning a campaign or event for a society", 300)
    await r.click("text=Cracking a business case or a tricky puzzle", 300)
    await r.click("button:has-text('Next')", 900)
    await r.click("text=Making the slides great and presenting", 300)
    await r.click("button:has-text('Next')", 900)
    await r.type("textarea", "I ran our society's spring campaign and doubled sign-ups for the business conference.", delay=18)
    await r.click("button:has-text('See my tracks')", 3600)
    await r.scroll(300); await r.wait(1500)

async def clip_matches(r):
    DB["my_ranked_matches"] = []
    await r.p.goto(SITE + "/matches"); await r.wait(1200)
    await r.click("button:has-text('Find my matches')", 2600)
    await r.wait(900)
    await r.click(".match-card >> nth=0 >> button:has-text('Save to tracker')", 1200)
    await r.scroll(420); await r.wait(1400)

async def clip_tracker(r):
    await r.p.goto(SITE + "/tracker"); await r.wait(1400)
    await r.click("button:has-text('+ Add an application')", 600)
    await r.type("input[placeholder='e.g. Summer Internship']", "Brand Management Trainee")
    await r.type("input[placeholder='e.g. Engro']", "Indus Foods (sample)")
    await r.p.locator("input[type=date]").fill(DB["applications"][0]["deadline"]); await r.wait(300)
    await r.click("button:has-text('Add to tracker')", 1400)
    sel = ".tcard:has-text('Management Trainee'):has-text('Chenab') select"
    await r.click(sel, 400)
    await r.p.locator(sel).select_option("applied"); await r.wait(1400)
    await r.click(".tcard:has-text('Brand Management Trainee') button[role=switch]", 1400)

async def clip_cv(r):
    DB["cv_suggestions"] = []
    await r.p.goto(SITE + "/cv"); await r.wait(1400)
    await r.scroll(520)
    await r.click("select:near(:text('An application on your tracker'))", 300)
    await r.p.locator("select:near(:text('An application on your tracker'))").first.select_option(index=1); await r.wait(500)
    await r.click("button:has-text('Review my CV')", 2600)
    await r.scroll(420)
    await r.click(".sug >> nth=0 >> button:has-text('Accept')", 700)
    await r.click(".sug >> nth=1 >> button:has-text('Accept')", 700)
    await r.click(".sug >> nth=2 >> button:has-text('Reject')", 900)
    await r.scroll(520); await r.wait(600)
    await r.click("button:has-text('Save tailored version')", 1600)

async def clip_coach(r):
    DB["coach_messages"] = []
    await r.p.goto(SITE + "/coach"); await r.wait(1200)
    await r.type("#coach-box", "I want a brand management role. What should I focus on this week?", delay=22)
    await r.click("button[type=submit]:has-text('Send')", 3200)
    await r.wait(1200)

async def clip_interview(r):
    DB["profiles"][0]["plan"] = "premium"
    await r.p.goto(SITE + "/interview"); await r.wait(1200)
    # Voice: needs the stand-in voice SDK (scripts/voice-test/fake_sdk.js) routed in and a fake microphone
    await r.p.select_option("select:near(:text('Company'))", "Reckitt"); await r.wait(400)
    await r.p.select_option("select:near(:text('Round'))", "p-reckitt-video"); await r.wait(600)
    await r.click("button:has-text('Start interview')", 4200)
    await r.click("button:has-text('Done answering')", 1400)
    await r.click("button:has-text('Submit answer')", 3000)
    await r.scroll(260); await r.wait(1600)

async def clip_negotiate(r):
    DB["profiles"][0]["plan"] = "premium"
    await r.p.goto(SITE + "/negotiate"); await r.wait(1200)
    await r.type("input[placeholder='e.g. Management Trainee']", "Brand Management Trainee")
    await r.type("input[placeholder='e.g. Sample Co']", "Indus Foods (sample)")
    await r.type("input[placeholder='e.g. 150000']", "150000")
    await r.type("input[placeholder='e.g. 170000']", "170000")
    await r.click("button:has-text('Draft my email')", 2800)
    await r.scroll(700); await r.wait(2200)

async def clip_vent(r):
    DB["vent_messages"] = []
    await r.p.goto(SITE + "/vent"); await r.wait(1200)
    await r.type("#vent-box", "I didn't get shortlisted for the programme I really wanted and I feel stuck.", delay=22)
    await r.click("button:has-text('Send')", 3200)
    await r.wait(1400)

async def clip_plans(r):
    DB["profiles"][0]["plan"] = "free"
    await r.p.goto(SITE + "/pricing"); await r.wait(1400)
    await r.scroll(360)
    await r.click("a:has-text('Upgrade to Premium')", 1200)
    await r.click("button:has-text('Switch to Premium')", 2800)

async def clip_hero(r):
    await r.p.goto(SITE + "/dashboard"); await r.wait(1500)
    await r.click("header a[href='/matches']", 1200)
    await r.click(".match-card >> nth=1 >> button:has-text('Save to tracker')", 900)
    await r.click("header a[href='/tracker']", 1600)
    await r.click("header a[href='/cv']", 1300)
    await r.scroll(500); await r.wait(900)

CLIPS = [  # name, function, signed in?, viewport
    ("signup", clip_signup, False), ("profile", clip_profile, True), ("quiz", clip_quiz, True), ("matches", clip_matches, True),
    ("tracker", clip_tracker, True), ("cv", clip_cv, True), ("coach", clip_coach, True), ("interview", clip_interview, True),
    ("negotiate", clip_negotiate, True), ("vent", clip_vent, True), ("plans", clip_plans, True), ("hero", clip_hero, True),
]

async def main(only=None):
    global DB
    timings = {}
    async with async_playwright() as p:
        # fake microphone, so the voice interview clip can start (the real voice SDK is swapped for scripts/voice-test/fake_sdk.js)
        b = await p.chromium.launch(args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"])
        FAKE_SDK = open(os.path.join(HERE, "..", "voice-test", "fake_sdk.js")).read()
        async def sdk(route, req):
            await route.fulfill(status=200, headers={"content-type": "application/javascript"}, body=FAKE_SDK)
        for name, fn, signed_in in CLIPS:
            if only and name not in only: continue
            DB = fresh_db()
            if name == "hero": DB["applications"] = DB["applications"][:3]
            ctx = await b.new_context(viewport={"width": 1280, "height": 800}, permissions=["microphone"], record_video_dir=os.path.join(HERE, "raw", name), record_video_size={"width": 1280, "height": 800})
            await ctx.add_init_script(OVERLAY)
            if signed_in:
                await ctx.add_init_script(f"localStorage.setItem('sb-abcdefghijklmnop-auth-token', {json.dumps(json.dumps(SESSION))})")
            await ctx.route(SUPA + "/**", supa)
            await ctx.route("https://n8n.test/webhook/**", n8n)
            await ctx.route("https://embed.zopyop.ai/**", sdk)
            t0 = time.monotonic()
            pg = await ctx.new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            r = Rec(pg)
            await pg.goto(SITE + "/"); await pg.wait_for_timeout(200)  # warm the build
            start = None
            async def mark():
                nonlocal start
                start = time.monotonic() - t0
            orig_goto = pg.goto
            first = True
            async def goto(url, **kw):
                nonlocal first
                res = await orig_goto(url, **kw)
                if first:
                    await pg.wait_for_timeout(700); await mark(); first = False
                return res
            pg.goto = goto
            try:
                await fn(r)
                await pg.wait_for_timeout(600)
            except Exception as e:
                print("ERROR in", name, e); errs.append(str(e))
            end = time.monotonic() - t0
            await ctx.close()
            timings[name] = {"start": round(start or 0, 2), "end": round(end, 2), "errors": errs[:3]}
            print(name, timings[name])
        await b.close()
    old = {}
    try: old = json.load(open(os.path.join(HERE, "timings.json")))
    except Exception: pass
    old.update(timings)
    json.dump(old, open(os.path.join(HERE, "timings.json"), "w"), indent=1)

if __name__ == "__main__":
    asyncio.run(main(sys.argv[1:] or None))
