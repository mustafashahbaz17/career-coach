# Fake Supabase (auth + PostgREST subset) and fake course model (OpenAI Responses API) for testing
# interview-grading in a real local n8n. Everything is in memory; GET /_state dumps it for the tests.
import json, re, sys, threading, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

PREM, FREE, PREM2 = "11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333"
TOKENS = {"Bearer tok-premium": PREM, "Bearer tok-free": FREE, "Bearer tok-premium2": PREM2}
LOCK = threading.Lock()

def fresh():
    return {
        "profiles": [{"id": PREM, "plan": "premium"}, {"id": FREE, "plan": "free"}, {"id": PREM2, "plan": "premium"}],
        "plan_limits": [{"plan": "free", "feature": "interview-session", "monthly_limit": 0}, {"plan": "pro", "feature": "interview-session", "monthly_limit": 0},
                        {"plan": "premium", "feature": "interview-session", "monthly_limit": 10}],
        "monthly_usage": [],
        "interview_sessions": [], "interview_answers": [], "ai_runs": [],
        # A company round in the shape of supabase/13_interview_presets.sql (framework of 3 behaviours)
        # A consulting case part (15_consulting_case_presets.sql) and its grader notes
        "interview_preset_questions": [
            {"id": "cccccccc-0000-4000-8000-000000000001", "preset_id": "bbbbbbbb-0000-4000-8000-000000000004", "case_key": "solar_packages", "position": 3,
             "exhibit": "SunPak targets 2 million households and expects to sell to 1 percent of them in year one.", "text": "Will SunPak make a profit in year one, and how much?"},
            {"id": "cccccccc-0000-4000-8000-000000000002", "preset_id": "bbbbbbbb-0000-4000-8000-000000000004", "case_key": "solar_packages", "position": 1,
             "exhibit": "Our client, SunPak, installs solar panels for businesses in Lahore.", "text": "What would you want to look at?"}],
        "interview_preset_question_notes": [
            {"question_id": "cccccccc-0000-4000-8000-000000000001", "notes": "SECRET-NOTES: 20,000 packages, revenue Rs 18 billion, profit Rs 1.1 billion."},
            {"question_id": "cccccccc-0000-4000-8000-000000000002", "notes": "OTHER-PART-NOTES: market, customer, competitors."}],
        "interview_presets": [{"id": "bbbbbbbb-0000-4000-8000-000000000004", "company": "McKinsey", "programme": "Business Analyst", "round_label": "Case interview", "rubric": "case",
                               "framework": [{"key": "structure", "name": "Structure", "meaning": "Breaks the problem into parts."}, {"key": "maths", "name": "Maths", "meaning": "Gets the numbers right."},
                                             {"key": "business_sense", "name": "Business sense", "meaning": "Practical points."}, {"key": "synthesis", "name": "Synthesis", "meaning": "Answer first."}]},
                              {"id": "bbbbbbbb-0000-4000-8000-000000000001", "company": "Reckitt", "programme": "Management Trainee (RMT)", "round_label": "Video interview",
                               "framework": [{"key": "own", "name": "Own", "meaning": "Make decisions."}, {"key": "care", "name": "Care", "meaning": "Listen and include."},
                                             {"key": "deliver", "name": "Deliver", "meaning": "Move at pace."}]}],
        "_prompts": [], "_model_mode": "ok", "_attempts": {},
    }
DB = fresh()

def match(row, q):
    for k, vals in q.items():
        if k in ("select", "order", "limit"): continue
        v = vals[0]
        if v.startswith("eq."):
            if str(row.get(k)) != v[3:]: return False
    return True

def model_reply(body):
    text = body.get("input")
    if isinstance(text, list):
        text = " ".join(c.get("text", "") if isinstance(c, dict) else str(c) for m in text for c in (m.get("content") if isinstance(m.get("content"), list) else [{"text": m.get("content", "")}]))
    text = str(text or "")
    DB["_prompts"].append({"instructions": body.get("instructions", ""), "input": text})
    mode = DB["_model_mode"]
    if mode == "down": return None
    if mode == "down_once":
        DB["_model_mode"] = "ok"; return None
    rm = re.search(r"You are rater (\d) of 3", text)
    rater = int(rm.group(1)) if rm else 1
    r3 = (rater - 1) % 3  # raters 4-6 (the retry round) behave like 1-3
    ans = re.search(r"-----\n(.*?)\n-----", text, re.S)
    answer = ans.group(1).strip() if ans else ""
    empty = answer == "(no answer was given)"
    words = answer.split()
    quote = "" if empty else " ".join(words[:5])
    retry = "previous reply was rejected" in text
    if "INVENT" in answer and not retry:  # first attempt makes something up; the check must catch it
        quote = "I managed a team of fifty engineers at Google"
    last = "This is the LAST question" in text
    # Raters differ on purpose: 7.5 / 8.0 / 7.0 out of 10 for a normal answer (median 7.5)
    st, ev = [(4, 3), (4, 4), (3, 3)][r3]
    if "DISAGREE" in answer and r3 == 2: st, ev = 1, 1
    one = empty or ("DISAGREE" in answer and r3 == 2)
    keys = re.findall(r"^- (\w+) \(", text, re.M)
    votes = [["strong", "some", "strong"], ["strong", "not_shown", "some"], ["some", "not_shown", "not_shown"]][r3]
    out = {"structure": 1 if one else st, "relevance": 1 if one else (1 if "OFFTOPIC" in answer else 4), "evidence": 1 if one else ev,
           "communication": 1 if one else 4, "quote": quote,
           "tip": "End with a number that shows the result.",
           "framework": {k: ("not_shown" if empty else votes[i % 3]) for i, k in enumerate(keys)},
           "feedback": ("No answer was given. Next time start with one sentence about the situation." if empty else
                        f"You were clear when you said \"{quote}\". Next time add a specific result with a number."),
           "summary": {"headline": "Clear answers with real examples; add results to reach Ready.", "strengths": ["Clear and polite answers"], "improve": ["Add measurable results"], "next_steps": ["Practise two STAR stories"]} if last else None}
    if "This is a CASE INTERVIEW part" in text:  # the case rubric: structure, maths, business_sense, synthesis
        for k in ("relevance", "evidence", "communication"): out.pop(k)
        sc = [(4, 4, 3, 2), (4, 3, 3, 2), (5, 2, 4, 3)][r3]
        out.update({k: (1 if empty else v) for k, v in zip(("structure", "maths", "business_sense", "synthesis"), sc)})
        out["framework"] = {}
        DB.setdefault("_case_prompts", []).append(text)
    if mode == "garbage": return "I'm sorry, I can't grade this."
    if mode == "noquote":  # like the live model on 8 Dec: a quote is returned, but the feedback doesn't use it
        out["feedback"] = "You gave a clear answer with a specific result. Next time explain the actions you took in more detail."
    return json.dumps(out)

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, code, obj=None, headers=None):
        b = b"" if obj is None else json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("content-type", "application/json")
        for k, v in (headers or {}).items(): self.send_header(k, v)
        self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def body(self):
        n = int(self.headers.get("content-length") or 0)
        return json.loads(self.rfile.read(n) or b"null") if n else None
    def do_GET(self):
        u = urlparse(self.path); q = parse_qs(u.query)
        with LOCK:
            if u.path == "/_state": return self.send(200, DB)
            if u.path == "/auth/v1/user":
                uid = TOKENS.get(self.headers.get("authorization", ""))
                return self.send(200, {"id": uid, "aud": "authenticated"}) if uid else self.send(401, {"msg": "invalid JWT"})
            if u.path == "/v1/models": return self.send(200, {"data": [{"id": "qwen36-35b-a3b", "object": "model"}]})
            m = re.match(r"/rest/v1/(\w+)$", u.path)
            if m:
                rows = [r for r in DB.get(m.group(1), []) if match(r, q)]
                if "order" in q and q["order"][0].startswith("question_index"): rows.sort(key=lambda r: r["question_index"])
                if "select" in q and q["select"][0] != "*":
                    cols = q["select"][0].split(","); rows = [{c: r.get(c) for c in cols} for r in rows]
                return self.send(200, rows)
        self.send(404, {"error": "not mocked " + u.path})
    def do_POST(self):
        u = urlparse(self.path); b = self.body()
        with LOCK:
            if u.path == "/_reset":
                DB.clear(); DB.update(fresh()); return self.send(200, {"ok": True})
            if u.path == "/_set":
                for k, v in (b or {}).items():
                    DB[k] = v
                return self.send(200, {"ok": True})
            if u.path == "/v1/responses":
                text = model_reply(b or {})
                if text is None: return self.send(500, {"error": {"message": "model down"}})
                return self.send(200, {"id": "resp_" + uuid.uuid4().hex[:8], "object": "response", "status": "completed", "model": "qwen36-35b-a3b",
                    "output": [{"type": "message", "id": "msg_1", "role": "assistant", "status": "completed", "content": [{"type": "output_text", "text": text, "annotations": []}]}],
                    "usage": {"input_tokens": 850, "output_tokens": 180, "total_tokens": 1030}})
            m = re.match(r"/rest/v1/(\w+)$", u.path)
            if m:
                t = m.group(1); rows = b if isinstance(b, list) else [b]; created = []
                for r in rows:
                    if t == "interview_answers" and any(a["session_id"] == r["session_id"] and a["question_index"] == r["question_index"] for a in DB[t]):
                        return self.send(409, {"code": "23505", "message": "duplicate key value violates unique constraint"})
                    if t == "ai_runs" and r.get("status") not in ("success", "failed", "refused", "limit_reached"):
                        return self.send(400, {"code": "23514", "message": "bad status"})
                    r = {"id": str(uuid.uuid4()), "status": "in_progress", **r} if t == "interview_sessions" else {"id": str(uuid.uuid4()), **r}
                    DB.setdefault(t, []).append(r); created.append(r)
                return self.send(201, created if "return=representation" in (self.headers.get("prefer") or "") else None)
        self.send(404, {"error": "not mocked " + u.path})
    def do_PATCH(self):
        u = urlparse(self.path); q = parse_qs(u.query); b = self.body()
        with LOCK:
            m = re.match(r"/rest/v1/(\w+)$", u.path)
            if m:
                hit = [r for r in DB.get(m.group(1), []) if match(r, q)]
                for r in hit: r.update(b)
                return self.send(204)
        self.send(404, {"error": "not mocked"})

def do_DELETE(self):
    u = urlparse(self.path); q = parse_qs(u.query)
    with LOCK:
        m = re.match(r"/rest/v1/(\w+)$", u.path)
        if m:
            t = m.group(1); DB[t] = [r for r in DB.get(t, []) if not match(r, q)]
            if t == "interview_sessions":
                ids = {r["id"] for r in DB[t]}; DB["interview_answers"] = [a for a in DB["interview_answers"] if a["session_id"] in ids]
            return self.send(204)
    self.send(404, {"error": "not mocked"})
H.do_DELETE = do_DELETE

if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 8099), H).serve_forever()
