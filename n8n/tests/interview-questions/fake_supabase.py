# Fake Supabase (auth + PostgREST subset) for testing interview-questions in a real local n8n
# (adapted from ../interview-grading/fake_supabase_and_model.py; the model endpoint is unused here). Everything is in memory; GET /_state dumps it for the tests.
import json, os, re, sys, threading, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

PREM, FREE, PREM2 = "11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333"
TOKENS = {"Bearer tok-premium": PREM, "Bearer tok-free": FREE, "Bearer tok-premium2": PREM2}
LOCK = threading.Lock()

def fresh():
    return {
        "profiles": [{"id": PREM, "plan": "premium", "is_admin": False, "major": "Accounting and Finance"}, {"id": FREE, "plan": "free", "is_admin": False}, {"id": PREM2, "plan": "premium", "is_admin": True, "major": None}],
        # Departments (19_interview_departments.sql): one live, one draft
        "interview_functions": [{"key": "marketing", "label": "Marketing / Brand", "name": "Marketing", "status": "live"},
                                {"key": "finance", "label": "Finance", "name": "Finance", "status": "draft"}],
        "interview_function_questions": [
            {"function_key": "marketing", "type": "motivation", "text": "Why do you want to work in {function} at {company}?"},
            {"function_key": "marketing", "type": "course", "text": "How has studying {major} prepared you for {function}?"},
            {"function_key": "marketing", "type": "knowledge", "text": "What do you think the {function} team at {company} does day to day?"},
            {"function_key": "finance", "type": "motivation", "text": "Why {function}, and why at {company}?"},
            {"function_key": "finance", "type": "course", "text": "Which part of your {major} degree will help you most in {function}?"},
            {"function_key": "finance", "type": "knowledge", "text": "What decisions does the {function} team at {company} support?"}],
        "plan_limits": [{"plan": "free", "feature": "interview-voice", "monthly_limit": 0}, {"plan": "pro", "feature": "interview-voice", "monthly_limit": 0},
                        {"plan": "premium", "feature": "interview-voice", "monthly_limit": 5},
                        {"plan": "premium", "feature": "interview-session", "monthly_limit": 30}],
        # Two sample presets in the shape of supabase/13_interview_presets.sql: one live, one draft
        "interview_presets": [
            {"id": "bbbbbbbb-0000-4000-8000-000000000001", "company": "Reckitt", "programme": "Management Trainee (RMT)", "round_label": "Video interview", "question_count": 4, "seconds_per_answer": 120, "status": "live"},
            {"id": "bbbbbbbb-0000-4000-8000-000000000002", "company": "Unilever", "programme": "Future Leaders Programme (UFLP)", "round_label": "Digital interview", "question_count": 4, "seconds_per_answer": 150, "status": "draft"},
            {"id": "bbbbbbbb-0000-4000-8000-000000000003", "company": "Nestlé", "programme": "Nestlé LEAD Management Trainee", "round_label": "Final interview", "question_count": 6, "seconds_per_answer": 180, "status": "live"},
            # A consulting case preset (15_consulting_case_presets.sql): rubric case, 5 parts per case, two cases in its bank
            {"id": "bbbbbbbb-0000-4000-8000-000000000004", "company": "McKinsey", "programme": "Business Analyst", "round_label": "Case interview", "question_count": 5, "seconds_per_answer": 240, "status": "live", "rubric": "case"}],
        "interview_preset_questions": [
            {"preset_id": "bbbbbbbb-0000-4000-8000-000000000001", "position": 1, "fixed": True, "text": "Why Reckitt, and why this function?"},
            {"preset_id": "bbbbbbbb-0000-4000-8000-000000000001", "position": 100, "fixed": False, "text": "Tell me about a time you made a decision without all the information you wanted."},
            {"preset_id": "bbbbbbbb-0000-4000-8000-000000000001", "position": 100, "fixed": False, "text": "Tell me about a time you spotted an opportunity that others had missed."},
            {"preset_id": "bbbbbbbb-0000-4000-8000-000000000001", "position": 100, "fixed": False, "text": "Tell me about a time you gave someone direct feedback they did not want to hear."},
            {"preset_id": "bbbbbbbb-0000-4000-8000-000000000001", "position": 100, "fixed": False, "text": "Tell me about a time you delivered something important under a tight deadline."},
            {"preset_id": "bbbbbbbb-0000-4000-8000-000000000001", "position": 2, "fixed": True, "text": "Walk me through one Reckitt brand you would like to work on."},
            {"preset_id": "bbbbbbbb-0000-4000-8000-000000000002", "position": 1, "fixed": True, "text": "Why do you want to join the Unilever Future Leaders Programme?"},
            {"preset_id": "bbbbbbbb-0000-4000-8000-000000000003", "position": 1, "fixed": True, "text": "Why Nestlé, and why the LEAD programme?"},
            {"preset_id": "bbbbbbbb-0000-4000-8000-000000000003", "position": 100, "fixed": False, "text": "Tell me about a time you worked with people very different from you."},
            {"preset_id": "bbbbbbbb-0000-4000-8000-000000000004", "position": 3, "fixed": True, "case_key": "solar_packages", "exhibit": "SunPak solar case, part 3: the facts and figures for this part.", "text": "SunPak solar question for part 3?"},
            {"preset_id": "bbbbbbbb-0000-4000-8000-000000000004", "position": 1, "fixed": True, "case_key": "solar_packages", "exhibit": "SunPak solar case, part 1: the facts and figures for this part.", "text": "SunPak solar question for part 1?"},
            {"preset_id": "bbbbbbbb-0000-4000-8000-000000000004", "position": 5, "fixed": True, "case_key": "solar_packages", "exhibit": "SunPak solar case, part 5: the facts and figures for this part.", "text": "SunPak solar question for part 5?"},
            {"preset_id": "bbbbbbbb-0000-4000-8000-000000000004", "position": 2, "fixed": True, "case_key": "solar_packages", "exhibit": "SunPak solar case, part 2: the facts and figures for this part.", "text": "SunPak solar question for part 2?"},
            {"preset_id": "bbbbbbbb-0000-4000-8000-000000000004", "position": 4, "fixed": True, "case_key": "solar_packages", "exhibit": "SunPak solar case, part 4: the facts and figures for this part.", "text": "SunPak solar question for part 4?"},
            {"preset_id": "bbbbbbbb-0000-4000-8000-000000000004", "position": 3, "fixed": True, "case_key": "bus_routes", "exhibit": "Metro bus case, part 3: the facts and figures for this part.", "text": "Metro bus question for part 3?"},
            {"preset_id": "bbbbbbbb-0000-4000-8000-000000000004", "position": 1, "fixed": True, "case_key": "bus_routes", "exhibit": "Metro bus case, part 1: the facts and figures for this part.", "text": "Metro bus question for part 1?"},
            {"preset_id": "bbbbbbbb-0000-4000-8000-000000000004", "position": 5, "fixed": True, "case_key": "bus_routes", "exhibit": "Metro bus case, part 5: the facts and figures for this part.", "text": "Metro bus question for part 5?"},
            {"preset_id": "bbbbbbbb-0000-4000-8000-000000000004", "position": 2, "fixed": True, "case_key": "bus_routes", "exhibit": "Metro bus case, part 2: the facts and figures for this part.", "text": "Metro bus question for part 2?"},
            {"preset_id": "bbbbbbbb-0000-4000-8000-000000000004", "position": 4, "fixed": True, "case_key": "bus_routes", "exhibit": "Metro bus case, part 4: the facts and figures for this part.", "text": "Metro bus question for part 4?"}],
        "monthly_usage": [],
        "interview_sessions": [], "interview_answers": [], "ai_runs": [], "applications": [],
        "_prompts": [], "_model_mode": "ok", "_attempts": {},
    }
DB = fresh()

def match(row, q):
    for k, vals in q.items():
        if k in ("select", "order", "limit"): continue
        v = vals[0]
        if k == "and":  # PostgREST and=(col.eq.val,col.eq.val), as the n8n Supabase node sends it
            for part in v.strip("()").split(","):
                col, op, val = part.split(".", 2)
                if op == "eq" and str(row.get(col)) != val: return False
            continue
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
    ans = re.search(r"-----\n(.*?)\n-----", text, re.S)
    answer = ans.group(1).strip() if ans else ""
    empty = answer == "(no answer was given)"
    words = answer.split()
    quote = "" if empty else " ".join(words[:5])
    retry = "previous reply was rejected" in text
    if "INVENT" in answer and not retry:  # first attempt makes something up; the check must catch it
        quote = "I managed a team of fifty engineers at Google"
    last = "This is the LAST question" in text
    out = {"structure": 1 if empty else 4, "relevance": 1 if empty else (1 if "OFFTOPIC" in answer else 4), "evidence": 1 if empty else 3,
           "communication": 1 if empty else 4, "quote": quote,
           "feedback": ("No answer was given. Next time start with one sentence about the situation." if empty else
                        f"You were clear when you said \"{quote}\". Next time add a specific result with a number."),
           "summary": {"strengths": ["Clear and polite answers"], "improve": ["Add measurable results"], "next_steps": ["Practise two STAR stories"]} if last else None}
    if mode == "garbage": return "I'm sorry, I can't grade this."
    if mode == "noquote":  # like the live model on 8 Dec: a quote is returned, but the feedback doesn't use it
        out["feedback"] = "You gave a clear answer with a specific result. Next time explain the actions you took in more detail."
    return json.dumps(out)

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): sys.stderr.write(self.command + " " + self.path + "\n") if os.environ.get("MOCK_LOG") else None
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
                if "order" in q and q["order"][0] == "created_at.desc": rows.sort(key=lambda r: r.get("created_at", ""), reverse=True)
                if "order" in q and q["order"][0] == "position.asc": rows.sort(key=lambda r: r.get("position", 0))
                if "limit" in q: rows = rows[:int(q["limit"][0])]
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
                    if t == "interview_sessions" and DB.get("_fail_insert"): return self.send(503, {"message": "db down"})
                    if t == "ai_runs" and r.get("status") not in ("success", "failed", "refused", "limit_reached"):
                        return self.send(400, {"code": "23514", "message": "bad status"})
                    if t == "interview_sessions":
                        for k, ok in (("question_count", lambda v: isinstance(v, int) and 1 <= v <= 15), ("seconds_per_answer", lambda v: isinstance(v, int) and 30 <= v <= 600)):
                            if not ok(r.get(k)): return self.send(400, {"code": "23514", "message": "check failed " + k})
                    r = {"id": str(uuid.uuid4()), "status": "in_progress", **r} if t == "interview_sessions" else {"id": str(uuid.uuid4()), **r}
                    r.setdefault("created_at", __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat())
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
