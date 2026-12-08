# Builds n8n/interview-questions.json in the team's house style, with n8n's own nodes only (no Code nodes).
# Starts a practice interview: picks questions from Wasit's question bank (no AI), creates the
# interview_sessions row and logs one ai_runs row with workflow 'interview-session' (that row is what
# counts against the monthly allowance; the limit itself comes from plan_limits via cc-auth-and-limits).
#
# How the picking works, node by node (see the "How questions are picked" sticky note):
#   Question bank (Set: the 100 questions as data) -> Split Out (one item per question)
#   -> Tag (Set: pool = track / general / other, seen before?, type order)
#   -> per pool: Filter -> Sort random -> Sort by "seen" (unseen first, random within)
#      -> [Remove Duplicates by type = one of each type] + [all] -> Merge (append) -> Remove Duplicates by id
#      -> Limit -> Aggregate
#   -> Merge the two pools -> Combine (Set: take n from each, order by type) -> Picked ok? (IF)
import json, os, uuid

U = lambda: str(uuid.uuid4())
SUPA = {"supabaseApi": {"id": "do2E3vphY4yosOMR", "name": "CC Supabase service"}}
ORIGINS = "https://careercoach-pk.vercel.app,https://career-coach-pink.vercel.app"
LIVE_URL = "https://hlslkrjuaciplpeplpay.supabase.co"
NAME = "interview-questions"
FEATURE = "interview-session"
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
ORDER = ["motivational", "behavioural", "technical_light", "curveball"]

# ---------- helpers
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

def set_node(name, pos, fields, include_other=False, **extra):
    p = {"assignments": {"assignments": [{"id": U(), "name": k, "value": v, "type": t} for k, v, t in fields]}, "options": {}}
    if include_other: p["includeOtherFields"] = True
    return node(name, "n8n-nodes-base.set", 3.4, pos, p, **extra)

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

def sort_random(name, pos): return node(name, "n8n-nodes-base.sort", 1, pos, {"type": "random"})
def sort_by(name, pos, field): return node(name, "n8n-nodes-base.sort", 1, pos, {"sortFieldsUi": {"sortField": [{"fieldName": field, "order": "ascending"}]}, "options": {}})
def dedupe(name, pos, field): return node(name, "n8n-nodes-base.removeDuplicates", 2, pos,
    {"operation": "removeDuplicateInputItems", "compare": "selectedFields", "fieldsToCompare": field, "options": {}})
def merge_append(name, pos): return node(name, "n8n-nodes-base.merge", 3.2, pos, {})
def limit(name, pos, expr): return node(name, "n8n-nodes-base.limit", 1, pos, {"maxItems": expr})
def aggregate(name, pos, dest): return node(name, "n8n-nodes-base.aggregate", 1, pos, {"aggregate": "aggregateAllItemData", "destinationFieldName": dest, "options": {}})
def filt(name, pos, left, right):
    return node(name, "n8n-nodes-base.filter", 2.2, pos, {"conditions": {"options": {"caseSensitive": True, "leftValue": "", "typeValidation": "strict", "version": 2},
        "conditions": [{"id": U(), "leftValue": left, "rightValue": right, "operator": {"type": "string", "operation": "equals"}}], "combinator": "and"}, "options": {}})

AUTH = "$('Auth check').first(0)"
UID = AUTH + ".json.user_id"
LOG = lambda status, extra: "={{ JSON.stringify({ user_id: " + AUTH + "?.json?.user_id ?? null, workflow: '" + FEATURE + "', " + extra + "status: '" + status + "' }) }}"
NOAPP = "00000000-0000-0000-0000-000000000000"
B = "$('Webhook').first().json.body"
CI = "$('Check inputs').first().json"
PR = "$('Prepare').first().json"
CB = "$('Combine').first().json"

# Check inputs (Set node): the cleaned fields, and `problem` = every rule the request breaks, joined (empty = fine)
UUID_RE = r"/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i"
CHECKS = [
    ("role_title", "={{ (typeof " + B + "?.role_title === 'string' ? " + B + ".role_title : '').replace(/\\s+/g, ' ').trim() }}", "string"),
    ("track_key", "={{ " + B + "?.track_key || null }}", "string"),
    ("application_id", "={{ " + B + "?.application_id || null }}", "string"),
    ("question_count", "={{ Number(" + B + "?.question_count) }}", "number"),
    ("seconds_per_answer", "={{ Number(" + B + "?.seconds_per_answer) }}", "number"),
    ("problem", "={{ [\n"
     "  String(" + B + "?.role_title ?? '').trim().length > 200 ? 'role_title over 200 characters' : '',\n"
     "  " + B + "?.track_key && !" + json.dumps(TRACKS) + ".includes(" + B + ".track_key) ? 'track_key is not one of the 10 tracks' : '',\n"
     "  " + B + "?.application_id && !" + UUID_RE + ".test(String(" + B + ".application_id)) ? 'application_id is not a uuid' : '',\n"
     "  !Number.isInteger(Number(" + B + "?.question_count)) || Number(" + B + "?.question_count) < 3 || Number(" + B + "?.question_count) > 10 ? 'question_count must be a whole number from 3 to 10' : '',\n"
     "  !Number.isInteger(Number(" + B + "?.seconds_per_answer)) || Number(" + B + "?.seconds_per_answer) < 60 || Number(" + B + "?.seconds_per_answer) > 300 ? 'seconds_per_answer must be a whole number from 60 to 300' : '',\n"
     "  !String(" + B + "?.role_title ?? '').trim() && !" + B + "?.application_id ? 'role_title or application_id is needed' : ''\n"
     "].filter(Boolean).join('; ') }}", "string"),
]

# Guessing a track from the role title (only when no track_key is given): first keyword list that matches wins
GUESS = [
    ("data", r"\b(data|analytics?|analyst|business intelligence|bi)\b"),
    ("consulting", r"\b(consult\w*|strategy|advisory)\b"),
    ("finance", r"\b(financ\w*|bank\w*|audit\w*|account\w*|invest\w*|tax|treasury|credit)\b"),
    ("marketing", r"\b(marketing|brand\w*|sales|advertis\w*|growth)\b"),
    ("tech", r"\b(software|developers?|programmers?|programming|web|devops|cloud|cyber\w*|qa|information technology|frontend|backend|full.?stack|machine learning|ai|ml)\b"),
    ("people", r"\b(hr|human resources?|people|talent|recruit\w*)\b"),
    ("operations", r"\b(operations?|supply chain|logistics?|procurement|production)\b"),
    ("policy", r"\b(policy|ngo|development sector|government|public sector|civil service|research)\b"),
    ("founder", r"\b(founder|start.?up|entrepreneur\w*)\b"),
    ("creative", r"\b(design\w*|content|media|creative|copywrit\w*|video|journalis\w*)\b"),
]
GUESS_JS = "[" + ", ".join("['%s', /%s/i]" % (k, re) for k, re in GUESS) + "]"
APP = "$('Get application').all().map(i => i.json).find(r => r && r.id)"

nodes = [
    node("About", "n8n-nodes-base.stickyNote", 1, [0, 0], {"content":
        "## interview-questions (Premium)\nStarts a practice interview. Picks `question_count` questions from the team **question bank** (Wasit's sheet `Interview question bank`, 100 questions, also in `docs/content/interview_question_bank.psv`), creates the `interview_sessions` row and returns `{ok, session_id, questions}`.\n\n"
        "**No AI model and no Code nodes**: the questions are the bank's own words, picked with n8n's own nodes (Split Out, Filter, Sort, Remove Duplicates, Merge, Limit, Aggregate). It still logs one `ai_runs` row with `workflow` = `interview-session`, because that row is what counts against the monthly allowance. The allowance itself is read from `plan_limits` by **cc-auth-and-limits**.\n\n"
        "Answers are graded by **interview-grading**.\n\n"
        "**After import (Muntaha):**\n1. **Auth check** → `cc-auth-and-limits`.\n2. Every HTTP node → `CC Supabase service`.\n3. **Settings → supabase_url** is the live project already.\n4. Settings → Error workflow → `cc-error-handler`.\n5. If Wasit edits the bank: update `docs/content/interview_question_bank.psv` and re-run `python3 scripts/n8n/make_interview_questions.py` (it rewrites the **Question bank** node).",
        "height": 520, "width": 720, "color": 4}),
    node("Rules", "n8n-nodes-base.stickyNote", 1, [2000, -40], {"content":
        "### How questions are picked\n1. **Prepare** works out the track: `track_key`, or guessed from the role title by keywords (none → general only). About half the questions come from the track, the rest from the 20 general ones.\n"
        "2. **Tag** marks each question with its pool (track / general / other), whether this student answered it in their last 40 answers, and its type order.\n"
        "3. For each pool: **Sort random**, then **Sort by seen** (unseen first, still random within). **One of each type** keeps the first question of every type; merged in front of the rest, de-duplicated by id and sorted by seen once more (a stable sort), that gives unseen questions first, with one of each type first among them.\n"
        "4. **Limit** + **Aggregate** take the first n. **Combine** joins both pools and orders them motivational → behavioural → technical_light → curveball.\n"
        "Only the bank's own wording is ever returned.\n\n### Plan\nPremium only (`plan_limits`: interview-session 0 on Free and Pro, 30 on Premium, live 8 Dec). Checked in `cc-auth-and-limits`.",
        "height": 470, "width": 720, "color": 6}),
    node("Webhook", "n8n-nodes-base.webhook", 2, [48, 720], {"httpMethod": "POST", "path": NAME, "responseMode": "responseNode", "options": {"allowedOrigins": ORIGINS}},
         webhookId=U(), notes="POST /webhook/interview-questions", notesInFlow=True),
    set_node("Settings", [272, 720], [("model_name", "question-bank", "string"), ("supabase_url", LIVE_URL, "string")]),
    set_node("Auth inputs", [496, 720], [("token", "={{ $('Webhook').first().json.headers.authorization || '' }}", "string"),
             ("feature", FEATURE, "string"), ("started_ms", "={{ $now.toMillis() }}", "number")]),
    node("Auth check", "n8n-nodes-base.executeWorkflow", 1.2, [720, 720], {"workflowId": {"__rl": True, "value": "wk8gX9iGBF7gFdoM", "mode": "list",
        "cachedResultUrl": "/workflow/wk8gX9iGBF7gFdoM", "cachedResultName": "cc-auth-and-limits"},
        "workflowInputs": {"mappingMode": "defineBelow", "value": {}, "matchingColumns": [], "schema": [], "attemptToConvertTypes": False, "convertFieldsToString": True}, "options": {}},
        onError="continueErrorOutput", notes="Who is this, plan, allowance from plan_limits (feature interview-session)", notesInFlow=True),
    if_node("Allowed?", "={{ $json.ok }}", "true", [944, 720]),
    if_node("Not signed in?", "={{ $json.code }}", "equals", [1168, 960], "not_signed_in"),
    reply("Reply 401", "{\n  \"ok\": false,\n  \"code\": \"not_signed_in\"\n}", [1392, 900], 401),
    http("Log limit", [1392, 1100], "POST", "ai_runs", body=LOG("limit_reached", "error_code: 'limit_reached', "), on_error="continueRegularOutput", note="Not Premium, or used up"),
    reply("Reply limit_reached", "={{ { ok: false, code: 'limit_reached', retryable: false, used: " + AUTH + ".json.used ?? 0, limit: " + AUTH + ".json.limit ?? 0 } }}", [1616, 1100]),
    set_node("Check inputs", [1168, 720], CHECKS),
    if_node("Inputs ok?", "={{ $json.problem === '' }}", "true", [1392, 720]),
    http("Log bad_input", [2064, 1300], "POST", "ai_runs", body=LOG("refused", "error_code: 'bad_input', error_message: String($json.problem || 'application not found for this student').slice(0, 500), "), on_error="continueRegularOutput", note="Refused: doesn't count"),
    reply("Reply bad_input", "{\n  \"ok\": false,\n  \"code\": \"bad_input\",\n  \"retryable\": false\n}", [2288, 1300]),
    http("Get application", [1616, 720], "GET", "applications", query=[("id", "=eq.{{ " + CI + ".application_id || '" + NOAPP + "' }}"),
         ("user_id", "=eq.{{ " + UID + " }}"), ("select", "id,title,organisation")], always=True, note="Only this student's application (none if not given)"),
    if_node("Application ok?", "={{ !" + CI + ".application_id || !!" + APP + " }}", "true", [1840, 720]),
    http("Recent questions", [2064, 720], "GET", "interview_answers", query=[("user_id", "=eq.{{ " + UID + " }}"), ("select", "question"),
         ("order", "created_at.desc"), ("limit", "40")], always=True, note="Their last 40 questions, to avoid repeats"),
    set_node("Prepare", [2288, 720], [
        ("role_title", "={{ (" + CI + ".role_title || (" + APP + " ? " + APP + ".title + ' at ' + " + APP + ".organisation : '')).slice(0, 200) }}", "string"),
        ("track_used", "={{ " + CI + ".track_key || (" + GUESS_JS + ".find(([k, re]) => re.test(" + CI + ".role_title || (" + APP + "?.title ?? ''))) || [null])[0] }}", "string"),
        ("question_count", "={{ " + CI + ".question_count }}", "number"),
        ("n_track", "={{ (" + CI + ".track_key || " + GUESS_JS + ".some(([k, re]) => re.test(" + CI + ".role_title || (" + APP + "?.title ?? '')))) ? Math.ceil(" + CI + ".question_count / 2) : 0 }}", "number"),
        ("recent", "={{ $('Recent questions').all().map(i => i.json.question).filter(Boolean) }}", "array"),
    ], executeOnce=True),
    set_node("Question bank", [2512, 720], [("bank", json.dumps(BANK, ensure_ascii=False), "array")], notes="Wasit's 100 questions (from docs/content/interview_question_bank.psv)", notesInFlow=True),
    node("Split Out", "n8n-nodes-base.splitOut", 1, [2736, 720], {"fieldToSplitOut": "bank", "options": {}}),
    set_node("Tag", [2960, 720], [
        ("pool", "={{ $json.track === 'general' ? 'general' : ($json.track === " + PR + ".track_used ? 'track' : 'other') }}", "string"),
        ("track_pool", "={{ $json.track === (" + PR + ".track_used || 'general') ? 'yes' : 'no' }}", "string"),
        ("seen", "={{ " + PR + ".recent.includes($json.q) ? 1 : 0 }}", "number"),
        ("order", "={{ " + json.dumps(ORDER) + ".indexOf($json.type) }}", "number"),
    ], include_other=True),
]
# Two identical pool chains
for k, (pool, y) in enumerate([("track", 520), ("general", 920)]):
    P = pool.capitalize()
    nodes += [
        filt(f"{P} pool", [3184, y], "={{ $json.track_pool }}" if pool == "track" else "={{ $json.pool }}", "yes" if pool == "track" else pool),
        sort_random(f"Sort random ({pool})", [3408, y]),
        sort_by(f"Sort by seen ({pool})", [3632, y], "seen"),
        dedupe(f"One of each type ({pool})", [3856, y - 100], "type"),
        merge_append(f"Spread first ({pool})", [4080, y]),
        dedupe(f"Drop repeats ({pool})", [4304, y], "id"),
        sort_by(f"Unseen first ({pool})", [4416, y + 120], "seen"),
        limit(f"Take n ({pool})", [4528, y], "={{ Math.max(1, " + (PR + ".n_track" if pool == "track" else PR + ".question_count - " + PR + ".n_track") + ") }}"),
        aggregate(f"Picked ({pool})", [4752, y], f"{pool}_picked"),
    ]
nodes += [
    node("Both pools", "n8n-nodes-base.merge", 3.2, [4976, 720], {"mode": "combine", "combineBy": "combineByPosition", "options": {}}),
    set_node("Combine", [5200, 720], [
        ("chosen", "={{ [...($json.track_picked || []).slice(0, " + PR + ".n_track), ...($json.general_picked || []).slice(0, " + PR + ".question_count - " + PR + ".n_track)].sort((a, b) => a.order - b.order) }}", "array"),
    ]),
    if_node("Picked ok?", "={{ $json.chosen.length === " + PR + ".question_count && new Set($json.chosen.map(c => c.id)).size === $json.chosen.length }}", "true", [5424, 720]),
    http("Create session", [5648, 720], "POST", "interview_sessions", prefer="return=representation",
         body="={{ JSON.stringify({ user_id: " + UID + ", role_title: " + PR + ".role_title || null, track_key: " + PR + ".track_used || null, application_id: " + CI + ".application_id, question_count: " + PR + ".question_count, seconds_per_answer: " + CI + ".seconds_per_answer, status: 'in_progress' }) }}",
         note="One session row, in_progress"),
    http("Log success", [5872, 720], "POST", "ai_runs", body="={{ JSON.stringify({ user_id: " + UID + ", workflow: '" + FEATURE + "', model: $('Settings').first().json.model_name, input_tokens: 0, output_tokens: 0, cost_usd: 0, cost_pkr: 0, latency_ms: $now.toMillis() - $('Auth inputs').first().json.started_ms, status: 'success' }) }}",
         on_error="continueRegularOutput", note="success: counts as one session"),
    reply("Reply ok", "={{ { ok: true, session_id: $('Create session').first().json.id, questions: " + CB + ".chosen.map(c => c.q) } }}", [6096, 720]),
    set_node("Failure details", [5872, 1500], [("user_id", "={{ " + AUTH + "?.json?.user_id ?? null }}", "string"), ("model", "={{ $('Settings').first().json.model_name }}", "string"),
             ("latency_ms", "={{ $now.toMillis() - $('Auth inputs').first().json.started_ms }}", "number"),
             ("error_message", "={{ ($prevNode.name + ': ' + ($json.error?.message || $json.error || 'could not pick the questions')).slice(0, 500) }}", "string")]),
    http("Log failure", [6096, 1500], "POST", "ai_runs", body="={{ JSON.stringify({ user_id: $json.user_id || null, workflow: '" + FEATURE + "', model: $json.model, latency_ms: $json.latency_ms, status: 'failed', error_code: 'ai_unavailable', error_message: $json.error_message }) }}",
         on_error="continueRegularOutput", note="failed, with the user id"),
    reply("Reply ai_unavailable", "{\n  \"ok\": false,\n  \"code\": \"ai_unavailable\",\n  \"retryable\": true\n}", [6320, 1500]),
]

def C(*branches):
    return {"main": [[{"node": t, "type": "main", "index": 0} for t in (b if isinstance(b, list) else [b])] if b else [] for b in branches]}

connections = {
    "Webhook": C("Settings"), "Settings": C("Auth inputs"), "Auth inputs": C("Auth check"),
    "Auth check": C("Allowed?", "Failure details"),
    "Allowed?": C("Check inputs", "Not signed in?"),
    "Not signed in?": C("Reply 401", "Log limit"), "Log limit": C("Reply limit_reached"),
    "Check inputs": C("Inputs ok?"), "Inputs ok?": C("Get application", "Log bad_input"), "Log bad_input": C("Reply bad_input"),
    "Get application": C("Application ok?", "Failure details"), "Application ok?": C("Recent questions", "Log bad_input"),
    "Recent questions": C("Prepare", "Failure details"), "Prepare": C("Question bank"), "Question bank": C("Split Out"),
    "Split Out": C("Tag"), "Tag": C(["Track pool", "General pool"]),
    "Combine": C("Picked ok?"), "Picked ok?": C("Create session", "Failure details"),
    "Create session": C("Log success", "Failure details"), "Log success": C("Reply ok"),
    "Failure details": C("Log failure"), "Log failure": C("Reply ai_unavailable"),
}
for idx, pool in enumerate(["track", "general"]):
    P = pool.capitalize()
    connections[f"{P} pool"] = C(f"Sort random ({pool})")
    connections[f"Sort random ({pool})"] = C(f"Sort by seen ({pool})")
    connections[f"Sort by seen ({pool})"] = {"main": [[{"node": f"One of each type ({pool})", "type": "main", "index": 0}, {"node": f"Spread first ({pool})", "type": "main", "index": 1}]]}
    connections[f"One of each type ({pool})"] = {"main": [[{"node": f"Spread first ({pool})", "type": "main", "index": 0}]]}
    connections[f"Spread first ({pool})"] = C(f"Drop repeats ({pool})")
    connections[f"Drop repeats ({pool})"] = C(f"Unseen first ({pool})")
    connections[f"Unseen first ({pool})"] = C(f"Take n ({pool})")
    connections[f"Take n ({pool})"] = C(f"Picked ({pool})")
    connections[f"Picked ({pool})"] = {"main": [[{"node": "Both pools", "type": "main", "index": idx}]]}
connections["Both pools"] = C("Combine")

NOTES = {"Settings": "Supabase URL; model name for ai_runs", "Auth inputs": "Token + feature for the auth check",
         "Allowed?": "Signed in, Premium, allowance left?", "Not signed in?": "Bad or missing token",
         "Check inputs": "Cleans the fields; 'problem' lists any rule the request breaks", "Inputs ok?": "No problems?",
         "Application ok?": "No application given, or it's theirs", "Prepare": "Role title, track, how many from the track, recent questions",
         "Split Out": "One item per question", "Tag": "Pool, seen before?, type order",
         "Track pool": "The student's track (general when there's no track; Combine then takes 0)", "General pool": "The 20 general questions",
         "Both pools": "Track picks + general picks side by side", "Combine": "n from each pool, ordered by type",
         "Picked ok?": "Exactly question_count, no repeats?", "Failure details": "What went wrong, with the user id",
         "Reply 401": "not_signed_in", "Reply limit_reached": "Not Premium or used up", "Reply bad_input": "Bad request or not their application",
         "Reply ok": "session_id + questions", "Reply ai_unavailable": "Try again later"}
for pool in ["track", "general"]:
    NOTES.update({f"Sort random ({pool})": "Shuffle", f"Sort by seen ({pool})": "Unseen first (random within)",
                  f"One of each type ({pool})": "First question of each type", f"Spread first ({pool})": "Those four first, then the rest",
                  f"Drop repeats ({pool})": "Each question once",
                  f"Unseen first ({pool})": "Unseen ones stay ahead of seen ones (stable sort)", f"Take n ({pool})": "How many this pool gives",
                  f"Picked ({pool})": "Into one list"})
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
assert not [n for n in nodes if n["type"] == "n8n-nodes-base.code"], "no Code nodes"
assert "}}}}" not in json.dumps(wf)
json.dump(wf, open(REPO + "/n8n/interview-questions.json", "w"), indent=2, ensure_ascii=False)
print("written", len(nodes), "nodes, Code nodes: 0")
