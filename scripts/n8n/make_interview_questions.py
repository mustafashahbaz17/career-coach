# Builds n8n/interview-questions.json in the team's house style (same as interview-grading).
# Starts a practice interview: picks questions from Wasit's question bank (no AI), creates the
# interview_sessions row and logs one ai_runs row with workflow 'interview-session' (that row is what
# counts against the monthly allowance).
import json, uuid

U = lambda: str(uuid.uuid4())
SUPA = {"supabaseApi": {"id": "do2E3vphY4yosOMR", "name": "CC Supabase service"}}
ORIGINS = "https://careercoach-pk.vercel.app,https://career-coach-pink.vercel.app"
LIVE_URL = "https://hlslkrjuaciplpeplpay.supabase.co"
NAME = "interview-questions"
FEATURE = "interview-session"
import os
REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))

BANK = []
for line in open(REPO + "/docs/content/interview_question_bank.psv", encoding="utf-8"):
    line = line.rstrip("\n")
    if not line: continue
    i, t, ty, q = line.split("|", 3)
    BANK.append({"id": i, "track": t, "type": ty, "q": q})
assert len(BANK) == 100, len(BANK)
TRACKS = ["consulting", "marketing", "finance", "tech", "data", "operations", "people", "policy", "founder", "creative"]
assert {b["track"] for b in BANK} == set(TRACKS + ["general"])

CHECK_INPUTS = r"""// Checks the request. Body: role_title, track_key (or null), application_id (or null), question_count, seconds_per_answer.
const b = $('Webhook').first().json.body || {};
const TRACKS = """ + json.dumps(TRACKS) + r""";
const uuid = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const problems = [];
const role_title = typeof b.role_title === 'string' ? b.role_title.replace(/\s+/g, ' ').trim() : '';
if (role_title.length > 200) problems.push('role_title over 200 characters');
const track_key = b.track_key === null || b.track_key === undefined || b.track_key === '' ? null : b.track_key;
if (track_key !== null && !TRACKS.includes(track_key)) problems.push('track_key is not one of the 10 tracks');
const application_id = b.application_id === null || b.application_id === undefined || b.application_id === '' ? null : b.application_id;
if (application_id !== null && !uuid(application_id)) problems.push('application_id is not a uuid');
const question_count = Number(b.question_count);
if (!Number.isInteger(question_count) || question_count < 3 || question_count > 10) problems.push('question_count must be a whole number from 3 to 10');
const seconds_per_answer = Number(b.seconds_per_answer);
if (!Number.isInteger(seconds_per_answer) || seconds_per_answer < 60 || seconds_per_answer > 300) problems.push('seconds_per_answer must be a whole number from 60 to 300');
if (!role_title && !application_id) problems.push('role_title or application_id is needed');
return [{ json: { valid: problems.length === 0, problem: problems.join('; '), role_title, track_key, application_id, question_count, seconds_per_answer } }];"""

PICK = r"""// Picks the questions from the team question bank (Wasit's sheet, 100 questions). No AI is used.
// Rules: about half from the student's track (from track_key, or guessed from the role title), the rest
// general; a spread of types; questions this student was asked recently are avoided while others remain;
// order is motivational, behavioural, technical_light, curveball.
const BANK = """ + json.dumps(BANK, ensure_ascii=False) + r""";
const c = $('Check inputs').first().json;
const app = $('Get application').all().map(i => i.json).find(r => r && r.id) || null;
if (c.application_id && !app) return [{ json: { valid: false, problem: 'application not found for this student' } }];
const role_title = (c.role_title || (app ? `${app.title} at ${app.organisation}` : '')).slice(0, 200);
const GUESS = [
  ['data', /\b(data|analytics?|analyst|business intelligence|bi)\b/i],
  ['consulting', /\b(consult\w*|strategy|advisory)\b/i],
  ['finance', /\b(financ\w*|bank\w*|audit\w*|account\w*|invest\w*|tax|treasury|credit)\b/i],
  ['marketing', /\b(marketing|brand\w*|sales|advertis\w*|growth)\b/i],
  ['tech', /\b(software|developers?|programmers?|programming|web|devops|cloud|cyber\w*|qa|information technology|frontend|backend|full.?stack|machine learning|ai|ml)\b/i],
  ['people', /\b(hr|human resources?|people|talent|recruit\w*)\b/i],
  ['operations', /\b(operations?|supply chain|logistics?|procurement|production)\b/i],
  ['policy', /\b(policy|ngo|development sector|government|public sector|civil service|research)\b/i],
  ['founder', /\b(founder|start.?up|entrepreneur\w*)\b/i],
  ['creative', /\b(design\w*|content|media|creative|copywrit\w*|video|journalis\w*)\b/i],
];
const track = c.track_key || (GUESS.find(([, re]) => re.test(role_title)) || [null])[0];
const recent = new Set($('Recent questions').all().map(i => i.json && i.json.question).filter(Boolean));
const ORDER = ['motivational', 'behavioural', 'technical_light', 'curveball'];
const shuffle = a => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
function pick(pool, k) {
  // Fresh questions first; within that, take types in turn so one session gets a spread.
  const fresh = shuffle(pool.filter(b => !recent.has(b.q))), seen = shuffle(pool.filter(b => recent.has(b.q)));
  const out = [];
  for (const list of [fresh, seen]) {
    const byType = ORDER.map(t => list.filter(b => b.type === t));
    let start = Math.floor(Math.random() * ORDER.length);
    while (out.length < k && byType.some(l => l.length)) {
      for (let n = 0; n < ORDER.length && out.length < k; n++) {
        const l = byType[(start + n) % ORDER.length];
        if (l.length) out.push(l.shift());
      }
    }
  }
  return out.slice(0, k);
}
const n = c.question_count;
const trackPool = track ? BANK.filter(b => b.track === track) : [];
const nTrack = Math.min(trackPool.length, track ? Math.ceil(n / 2) : 0);
const chosen = [...pick(trackPool, nTrack), ...pick(BANK.filter(b => b.track === 'general'), n - nTrack)];
chosen.sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));
const ok = chosen.length === n && new Set(chosen.map(b => b.id)).size === n;
return [{ json: { valid: ok, problem: ok ? '' : 'could not pick ' + n + ' questions', role_title, track_used: track,
  track_key: c.track_key, application_id: app ? app.id : null, question_count: n, seconds_per_answer: c.seconds_per_answer,
  question_ids: chosen.map(b => b.id), questions: chosen.map(b => b.q) } }];"""

# ---------- helpers (same as make_interview_grading.py)
def node(name, typ, ver, pos, params, **extra):
    n = {"parameters": params, "id": U(), "name": name, "type": typ, "typeVersion": ver, "position": pos}
    n.update(extra)
    return n

def reply(name, body, pos, code=None):
    return node(name, "n8n-nodes-base.respondToWebhook", 1.1, pos,
                {"respondWith": "json", "responseBody": body, "options": ({"responseCode": code} if code else {})})

def if_node(name, left, op, pos, right=""):
    oper = {"type": "boolean", "operation": "true", "singleValue": True} if op == "true" else {"type": "string", "operation": "equals"}
    return node(name, "n8n-nodes-base.if", 2, pos, {"conditions": {"options": {"caseSensitive": True, "leftValue": "", "typeValidation": "strict", "version": 1},
        "conditions": [{"id": U(), "leftValue": left, "rightValue": right, "operator": oper}], "combinator": "and"}, "options": {}})

def set_node(name, pos, fields):
    return node(name, "n8n-nodes-base.set", 3.4, pos, {"assignments": {"assignments": [
        {"id": U(), "name": k, "value": v, "type": t} for k, v, t in fields]}, "options": {}})

def http(name, pos, method, path, query=None, body=None, prefer=None, always=False, on_error="continueErrorOutput", note=""):
    p = {"url": "={{ $('Settings').first().json.supabase_url }}/rest/v1/" + path,
         "authentication": "predefinedCredentialType", "nodeCredentialType": "supabaseApi", "options": {"timeout": 15000}}
    if method != "GET": p["method"] = method
    if query:
        p["sendQuery"] = True
        p["queryParameters"] = {"parameters": [{"name": k, "value": v} for k, v in query]}
    if prefer:
        p["sendHeaders"] = True
        p["headerParameters"] = {"parameters": [{"name": "Prefer", "value": prefer}]}
    if body:
        p["sendBody"] = True; p["specifyBody"] = "json"; p["jsonBody"] = body
    extra = {"credentials": SUPA, "onError": on_error}
    if always: extra["alwaysOutputData"] = True
    if note: extra["notes"] = note; extra["notesInFlow"] = True
    return node(name, "n8n-nodes-base.httpRequest", 4.2, pos, p, **extra)

def code(name, pos, js, note):
    return node(name, "n8n-nodes-base.code", 2, pos, {"jsCode": js}, notes=note, notesInFlow=True)

AUTH = "$('Auth check').first(0)"
UID = AUTH + ".json.user_id"
LOG = lambda status, extra: "={{ JSON.stringify({ user_id: " + AUTH + "?.json?.user_id ?? null, workflow: '" + FEATURE + "', " + extra + "status: '" + status + "' }) }}"
NOAPP = "00000000-0000-0000-0000-000000000000"
P = "$('Pick questions').first().json"

nodes = [
    node("About", "n8n-nodes-base.stickyNote", 1, [0, 0], {"content":
        "## interview-questions (Premium)\nStarts a practice interview. Picks `question_count` questions from the team **question bank** (Wasit's sheet `Interview question bank`, 100 questions, also in `docs/content/interview_question_bank.psv`), creates the `interview_sessions` row and returns `{ok, session_id, questions}`.\n\n"
        "**No AI model is called**: the questions are the bank's own words, picked by fixed rules (see **Pick questions**). It still logs one `ai_runs` row with `workflow` = `interview-session`, because that row is what counts against the monthly allowance.\n\n"
        "Answers are graded by **interview-grading**.\n\n"
        "**After import (Muntaha):**\n1. **Auth check** → `cc-auth-and-limits`.\n2. Every HTTP node → `CC Supabase service`.\n3. **Settings → supabase_url** is the live project already. (Builders: change it to your test project while testing.)\n4. Settings → Error workflow → `cc-error-handler`.\n5. If Wasit edits the bank: update `docs/content/interview_question_bank.psv` and re-run `scripts/make_interview_questions.py`.",
        "height": 500, "width": 720, "color": 4}),
    node("Rules", "n8n-nodes-base.stickyNote", 1, [1900, 0], {"content":
        "### How questions are picked\n- About half from the student's track (`track_key`, or guessed from the role title; none → all general), the rest from the 20 general questions.\n- Types taken in turn, so a session gets a spread of motivational, behavioural, technical_light and curveball.\n- Questions this student saw in their last 40 answers are avoided while fresh ones remain.\n- Order: motivational → behavioural → technical_light → curveball.\n- Only the bank's own wording is ever returned.\n\n### Plan\nPremium only (`plan_limits`: interview-session is 0 on Free and Pro, 30 on Premium (live, 8 Dec)). The allowance check is in `cc-auth-and-limits`.",
        "height": 380, "width": 620, "color": 6}),
    node("Webhook", "n8n-nodes-base.webhook", 2, [48, 720], {"httpMethod": "POST", "path": NAME, "responseMode": "responseNode", "options": {"allowedOrigins": ORIGINS}},
         webhookId=U(), notes="POST /webhook/interview-questions", notesInFlow=True),
    set_node("Settings", [272, 720], [("model_name", "question-bank", "string"), ("supabase_url", LIVE_URL, "string")]),
    set_node("Auth inputs", [496, 720], [("token", "={{ $('Webhook').first().json.headers.authorization || '' }}", "string"),
             ("feature", FEATURE, "string"), ("started_ms", "={{ $now.toMillis() }}", "number")]),
    node("Auth check", "n8n-nodes-base.executeWorkflow", 1.2, [720, 720], {"workflowId": {"__rl": True, "value": "wk8gX9iGBF7gFdoM", "mode": "list",
        "cachedResultUrl": "/workflow/wk8gX9iGBF7gFdoM", "cachedResultName": "cc-auth-and-limits"},
        "workflowInputs": {"mappingMode": "defineBelow", "value": {}, "matchingColumns": [], "schema": [], "attemptToConvertTypes": False, "convertFieldsToString": True}, "options": {}},
        onError="continueErrorOutput", notes="Who is this, plan, allowance (feature interview-session)", notesInFlow=True),
    if_node("Allowed?", "={{ $json.ok }}", "true", [944, 720]),
    if_node("Not signed in?", "={{ $json.code }}", "equals", [1168, 960], "not_signed_in"),
    reply("Reply 401", "{\n  \"ok\": false,\n  \"code\": \"not_signed_in\"\n}", [1392, 900], 401),
    http("Log limit", [1392, 1100], "POST", "ai_runs", body=LOG("limit_reached", "error_code: 'limit_reached', "), on_error="continueRegularOutput", note="Not Premium, or used up"),
    reply("Reply limit_reached", "={{ { ok: false, code: 'limit_reached', retryable: false, used: " + AUTH + ".json.used ?? 0, limit: " + AUTH + ".json.limit ?? 0 } }}", [1616, 1100]),
    code("Check inputs", [1168, 720], CHECK_INPUTS, "Checks the request fields"),
    if_node("Inputs ok?", "={{ $json.valid }}", "true", [1392, 720]),
    http("Log bad_input", [2064, 1300], "POST", "ai_runs", body=LOG("refused", "error_code: 'bad_input', error_message: String($json.problem || '').slice(0, 500), "), on_error="continueRegularOutput", note="Refused: doesn't count"),
    reply("Reply bad_input", "{\n  \"ok\": false,\n  \"code\": \"bad_input\",\n  \"retryable\": false\n}", [2288, 1300]),
    http("Get application", [1616, 720], "GET", "applications", query=[("id", "=eq.{{ $('Check inputs').first().json.application_id || '" + NOAPP + "' }}"),
         ("user_id", "=eq.{{ " + UID + " }}"), ("select", "id,title,organisation")], always=True, note="Only this student's application (none if not given)"),
    http("Recent questions", [1840, 720], "GET", "interview_answers", query=[("user_id", "=eq.{{ " + UID + " }}"), ("select", "question"),
         ("order", "created_at.desc"), ("limit", "40")], always=True, note="Avoid repeating questions"),
    code("Pick questions", [2064, 720], PICK, "Picks from the question bank (no AI)"),
    if_node("Picked ok?", "={{ $json.valid }}", "true", [2288, 720]),
    http("Create session", [2512, 720], "POST", "interview_sessions", prefer="return=representation",
         body="={{ JSON.stringify({ user_id: " + UID + ", role_title: " + P + ".role_title || null, track_key: " + P + ".track_key, application_id: " + P + ".application_id, question_count: " + P + ".question_count, seconds_per_answer: " + P + ".seconds_per_answer, status: 'in_progress' }) }}",
         note="One session row, in_progress"),
    http("Log success", [2736, 720], "POST", "ai_runs", body="={{ JSON.stringify({ user_id: " + UID + ", workflow: '" + FEATURE + "', model: $('Settings').first().json.model_name, input_tokens: 0, output_tokens: 0, cost_usd: 0, cost_pkr: 0, latency_ms: $now.toMillis() - $('Auth inputs').first().json.started_ms, status: 'success' }) }}",
         on_error="continueRegularOutput", note="success: counts as one session"),
    reply("Reply ok", "={{ { ok: true, session_id: $('Create session').first().json.id, questions: " + P + ".questions } }}", [2960, 720]),
    set_node("Failure details", [2736, 1500], [("user_id", "={{ " + AUTH + "?.json?.user_id ?? null }}", "string"), ("model", "={{ $('Settings').first().json.model_name }}", "string"),
             ("latency_ms", "={{ $now.toMillis() - $('Auth inputs').first().json.started_ms }}", "number"),
             ("error_message", "={{ ($prevNode.name + ': ' + ($json.error?.message || $json.error || $json.problem || 'unknown error')).slice(0, 500) }}", "string")]),
    http("Log failure", [2960, 1500], "POST", "ai_runs", body="={{ JSON.stringify({ user_id: $json.user_id || null, workflow: '" + FEATURE + "', model: $json.model, latency_ms: $json.latency_ms, status: 'failed', error_code: 'ai_unavailable', error_message: $json.error_message }) }}",
         on_error="continueRegularOutput", note="failed, with the user id"),
    reply("Reply ai_unavailable", "{\n  \"ok\": false,\n  \"code\": \"ai_unavailable\",\n  \"retryable\": true\n}", [3184, 1500]),
]

def C(*branches):
    return {"main": [[{"node": t, "type": "main", "index": 0} for t in (b if isinstance(b, list) else [b])] if b else [] for b in branches]}

connections = {
    "Webhook": C("Settings"), "Settings": C("Auth inputs"), "Auth inputs": C("Auth check"),
    "Auth check": C("Allowed?", "Failure details"),
    "Allowed?": C("Check inputs", "Not signed in?"),
    "Not signed in?": C("Reply 401", "Log limit"), "Log limit": C("Reply limit_reached"),
    "Check inputs": C("Inputs ok?"), "Inputs ok?": C("Get application", "Log bad_input"), "Log bad_input": C("Reply bad_input"),
    "Get application": C("Recent questions", "Failure details"), "Recent questions": C("Pick questions", "Failure details"),
    "Pick questions": C("Picked ok?"), "Picked ok?": C("Create session", "Log bad_input"),
    "Create session": C("Log success", "Failure details"), "Log success": C("Reply ok"),
    "Failure details": C("Log failure"), "Log failure": C("Reply ai_unavailable"),
}

NOTES = {"Settings": "Supabase URL; model name for ai_runs", "Auth inputs": "Token + feature for the auth check",
         "Allowed?": "Signed in, Premium, allowance left?", "Not signed in?": "Bad or missing token", "Inputs ok?": "Valid request?",
         "Picked ok?": "Their application? Enough questions?", "Failure details": "What went wrong, with the user id",
         "Reply 401": "not_signed_in", "Reply limit_reached": "Not Premium or used up", "Reply bad_input": "Bad request or not their application",
         "Reply ok": "session_id + questions", "Reply ai_unavailable": "Try again later"}
for n in nodes:
    if n["type"] != "n8n-nodes-base.stickyNote" and "notes" not in n:
        n["notes"] = NOTES.get(n["name"], ""); n["notesInFlow"] = True

wf = {"name": NAME, "nodes": nodes, "pinData": {}, "connections": connections, "active": False,
      "settings": {"executionOrder": "v1", "binaryMode": "separate", "timezone": "Asia/Karachi", "callerPolicy": "workflowsFromSameOwner"},
      "meta": {"templateCredsSetupCompleted": True}, "tags": []}

names = {n["name"] for n in nodes}
for src, v in connections.items():
    assert src in names, src
    for br in v["main"]:
        for t in br: assert t["node"] in names, t["node"]
assert "}}}}" not in json.dumps(wf)
json.dump(wf, open(REPO + "/n8n/interview-questions.json", "w"), indent=2, ensure_ascii=False)
print("written", len(nodes), "nodes")
