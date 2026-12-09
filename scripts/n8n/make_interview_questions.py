# Builds n8n/interview-questions.json in the team's house style. Code nodes are allowed again (9 Dec):
# three small Code nodes (Check inputs, Preset session, Any-role session) replace the 25-node Set / Sort /
# Merge chain, with the same rules. Starts a practice interview (voice only since 9 Dec): picks questions
# (no AI), creates the interview_sessions row and logs one ai_runs row with workflow 'interview-voice'
# (that row is what counts against the monthly allowance; the limit itself comes from plan_limits via
# cc-auth-and-limits, which runs first, so at the limit no session is created).
#
# Two ways to pick (9 Dec brief):
#   - preset_id sent (a company round): read interview_presets + interview_preset_questions. Fixed questions
#     first in position order, then the preset's other questions (unseen first, shuffled), then, only if
#     still short, the bank's general questions. Case presets: one case, all its parts in order.
#     Drafts are refused unless the student is an admin.
#   - no preset_id ("Any role"): the question bank. Track = track_key or guessed from the role title;
#     about half from the track, the rest general; per pool unseen first, one of each type first;
#     ordered motivational -> behavioural -> technical_light -> curveball.
import json, os, uuid

U = lambda: str(uuid.uuid4())
SUPA = {"supabaseApi": {"id": "do2E3vphY4yosOMR", "name": "CC Supabase service"}}
ORIGINS = "https://careercoach-pk.vercel.app,https://career-coach-pink.vercel.app"
LIVE_URL = "https://hlslkrjuaciplpeplpay.supabase.co"
NAME = "interview-questions"
FEATURE = "interview-voice"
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

AUTH = "$('Auth check').first(0)"
UID = AUTH + ".json.user_id"
LOG = lambda status, extra: "={{ JSON.stringify({ user_id: " + AUTH + "?.json?.user_id ?? null, workflow: '" + FEATURE + "', " + extra + "status: '" + status + "' }) }}"
NOAPP = "00000000-0000-0000-0000-000000000000"
B = "$('Webhook').first().json.body"
CI = "$('Check inputs').first().json"
SR = "$('Session ready').first().json"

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

# ---------- Code nodes (allowed again, 9 Dec): the same rules and picking as the old node chain, in plain JavaScript
JS_CHECK_INPUTS = r"""// Cleans the fields. problem = every rule the request breaks (empty = fine).
const raw = $('Webhook').first().json.body;
const b = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TRACKS = __TRACKS__;
const FK = /^[a-z_]{2,30}$/;
const given = v => v !== undefined && v !== null && v !== '';
const num = v => given(v) && Number.isFinite(Number(v)) ? Number(v) : null;
const qc = num(b.question_count), spa = num(b.seconds_per_answer);
const role = typeof b.role_title === 'string' ? b.role_title.replace(/\s+/g, ' ').trim() : '';
const problem = [
  String(b.role_title ?? '').trim().length > 200 ? 'role_title over 200 characters' : '',
  b.track_key && !TRACKS.includes(b.track_key) ? 'track_key is not one of the 10 tracks' : '',
  b.application_id && !UUID.test(String(b.application_id)) ? 'application_id is not a uuid' : '',
  b.preset_id && !UUID.test(String(b.preset_id)) ? 'preset_id is not a uuid' : '',
  b.function_key && !(typeof b.function_key === 'string' && FK.test(b.function_key)) ? 'function_key is not valid' : '',
  given(b.fluency_feedback) && typeof b.fluency_feedback !== 'boolean' ? 'fluency_feedback must be true or false' : '',
  // With a preset, the count and time come from the preset row, so only "Any role" checks them
  !b.preset_id && !(Number.isInteger(qc) && qc >= 3 && qc <= 10) ? 'question_count must be a whole number from 3 to 10' : '',
  !b.preset_id && !(Number.isInteger(spa) && spa >= 60 && spa <= 300) ? 'seconds_per_answer must be a whole number from 60 to 300' : '',
  !role && !b.application_id && !b.preset_id ? 'role_title or application_id is needed' : '',
].filter(Boolean).join('; ');
return [{ json: {
  role_title: role, track_key: b.track_key || null, application_id: b.application_id || null,
  question_count: qc, seconds_per_answer: spa, preset_id: b.preset_id || null, function_key: b.function_key || null, fluency_feedback: b.fluency_feedback !== false, problem,
} }];"""

JS_ANY_ROLE = r"""// "Any role": picks question_count questions from the team bank (no AI). See the "How questions are picked" note.
const ci = $('Check inputs').first().json;
const app = $('Get application').all().map(i => i.json).find(r => r && r.id) || null;
const recent = $('Recent questions').all().map(i => i.json?.question).filter(Boolean);
const BANK = __BANK__;   // Wasit's 100 questions (docs/content/interview_question_bank.psv)
const ORDER = __ORDER__;
const GUESS = __GUESS__;
const shuffle = xs => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const unseenFirst = xs => [...xs].sort((a, b) => a.seen - b.seen);   // stable: random order kept within seen / unseen

// 1. The track: track_key, or guessed from the role title (first keyword list that matches; none -> general only)
const title = ci.role_title || app?.title || '';
const track = ci.track_key || (GUESS.find(([k, re]) => re.test(title)) || [null])[0];
const n = ci.question_count;
const nTrack = track ? Math.ceil(n / 2) : 0;
// 2. Tag each question: seen in their last 40 answers?, type order
const tagged = BANK.map(q => ({ ...q, seen: recent.includes(q.q) ? 1 : 0, order: ORDER.indexOf(q.type) }));
// 3. Per pool: shuffle, unseen first, one of each type in front, then the rest; take k
const pick = (pool, k) => {
  const ordered = unseenFirst(shuffle(pool));
  const types = new Set(), firsts = [];
  for (const q of ordered) if (!types.has(q.type)) { types.add(q.type); firsts.push(q); }
  const spread = [...new Map([...firsts, ...ordered].map(q => [q.id, q])).values()];
  return unseenFirst(spread).slice(0, Math.max(0, k));
};
// 4. Both pools, ordered motivational -> behavioural -> technical_light -> curveball
const chosen = [
  ...pick(tagged.filter(q => q.track === (track || 'general')), nTrack),
  ...pick(tagged.filter(q => q.track === 'general'), n - nTrack),
].sort((a, b) => a.order - b.order);
return [{ json: {
  role_title: (ci.role_title || (app ? app.title + ' at ' + app.organisation : '')).slice(0, 200) || null,
  track_key: track || null, question_count: n, seconds_per_answer: ci.seconds_per_answer, preset_id: null,
  questions: chosen.map(q => q.q),
} }];"""

JS_PRESET = r"""// A company round. Case presets: one case (unseen first), all its parts in order, exhibit read first.
// Otherwise: fixed questions in position order, then (if a department was picked) 1 to 3 of its questions,
// then the preset's others (unseen first), then general bank questions.
const ci = $('Check inputs').first().json;
const gp = $('Get preset').all().map(i => i.json).find(r => r && r.id);
const recent = $('Recent questions').all().map(i => i.json?.question).filter(Boolean);
const pq = $('Get preset questions').all().map(i => i.json).filter(q => q && q.text);
// Department (optional): used when the department is live, or the student is an admin testing a draft.
// Questions are the team's own wording with {company}, {function} and {major} filled in. No model.
const fk = ci.function_key || null;
const fn = $('Get function').all().map(i => i.json).find(r => r && r.key);
const fqs = $('Get function questions').all().map(i => i.json).filter(q => q && q.text);
const prof = $('Get admin').all().map(i => i.json).find(r => r && 'is_admin' in r) || {};
const major = typeof prof.major === 'string' ? prof.major.trim() : '';
const useFn = !!fk && gp.rubric !== 'case' && !!fn && fn.key === fk && (fn.status === 'live' || prof.is_admin === true);
const fill = t => t.replace(/\{company\}/g, gp.company).replace(/\{function\}/g, useFn ? fn.name : '').replace(/\{major\}/g, major);
const askedFn = pq.some(q => q.fixed && /\bthis function\b/i.test(q.text));   // the preset's own question already asks "why this function"
const sub = t => useFn ? t.replace(/\bthis function\b/gi, fn.name) : t;
const GENERAL = __GENERAL__;
const shuffle = xs => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const unseenFirst = xs => shuffle(xs).sort((a, b) => (recent.includes(a) ? 1 : 0) - (recent.includes(b) ? 1 : 0));
const isCase = gp.rubric === 'case';
const slots = gp.question_count - pq.filter(q => q.fixed).length;
const nFn = useFn && slots > 0 ? Math.ceil(slots / 2) : 0;
const RANK = { motivation: 0, course: 1, knowledge: 2 };
const fnQs = !nFn ? [] : shuffle(fqs
    .filter(q => major || !q.text.includes('{major}'))
    .filter(q => q.type !== 'motivation' || !askedFn)
    .map(q => ({ type: q.type, text: fill(q.text) })))
  .sort((a, b) => ((recent.includes(a.text) ? 10 : 0) + (RANK[a.type] ?? 3)) - ((recent.includes(b.text) ? 10 : 0) + (RANK[b.type] ?? 3)))
  .slice(0, nFn).map(q => q.text);
let caseKey = null;
if (isCase) {
  const had = k => pq.some(q => q.case_key === k && recent.some(r => r.includes(q.text)));
  caseKey = shuffle([...new Set(pq.filter(q => q.case_key).map(q => q.case_key))]).sort((a, b) => (had(a) ? 1 : 0) - (had(b) ? 1 : 0))[0] || null;
}
const parts = pq.filter(q => q.case_key && q.case_key === caseKey).sort((a, b) => a.position - b.position);
const questions = isCase
  ? parts.map(q => q.exhibit ? q.exhibit + '\n\n' + q.text : q.text)   // what Bara reads and the page shows
  : [...new Set([
      ...pq.filter(q => q.fixed).sort((a, b) => a.position - b.position).map(q => sub(q.text)),
      ...fnQs,
      ...unseenFirst(pq.filter(q => !q.fixed).map(q => q.text)),
      ...unseenFirst(GENERAL),
    ])].slice(0, gp.question_count);
return [{ json: {
  role_title: (ci.role_title || (gp.programme + ' at ' + gp.company)).slice(0, 200),
  track_key: null, question_count: isCase ? parts.length : gp.question_count, seconds_per_answer: gp.seconds_per_answer,
  preset_id: gp.id, case_key: caseKey, function_key: useFn ? fk : null, questions,
  from_bank: Math.max(0, gp.question_count - new Set(pq.map(q => q.text)).size),
} }];"""

GENERAL_BANK = json.dumps([b["q"] for b in BANK if b["track"] == "general"], ensure_ascii=False)
JS_CHECK_INPUTS = JS_CHECK_INPUTS.replace("__TRACKS__", json.dumps(TRACKS))
JS_ANY_ROLE = JS_ANY_ROLE.replace("__BANK__", json.dumps(BANK, ensure_ascii=False)) \
    .replace("__ORDER__", json.dumps(ORDER)).replace("__GUESS__", GUESS_JS)
JS_PRESET = JS_PRESET.replace("__GENERAL__", GENERAL_BANK)

def code(name, pos, js):
    return node(name, "n8n-nodes-base.code", 2, pos, {"mode": "runOnceForAllItems", "jsCode": js}, onError="continueErrorOutput")

nodes = [
    node("About", "n8n-nodes-base.stickyNote", 1, [0, 0], {"content":
        "## interview-questions (Premium, voice)\nStarts a voice practice interview. With `preset_id` (a company round) it uses that preset's questions, count and time per answer. Otherwise (\"Any role\") it picks `question_count` questions from the team **question bank** (Wasit's sheet `Interview question bank`, 100 questions, also in `docs/content/interview_question_bank.psv`), creates the `interview_sessions` row and returns `{ok, session_id, questions}`.\n\n"
        "**No AI model**: the questions are the bank's own words, picked in two small Code nodes (**Any-role session**, **Preset session**). It still logs one `ai_runs` row with `workflow` = `interview-voice`, because that row is what counts against the monthly allowance. The allowance itself is read from `plan_limits` by **cc-auth-and-limits**.\n\n"
        "Answers are graded by **interview-grading**.\n\n"
        "**After import (Muntaha):**\n1. **Auth check** → `cc-auth-and-limits`.\n2. Every HTTP node → `CC Supabase service`.\n3. **Settings → supabase_url** is the live project already.\n4. Settings → Error workflow → `cc-error-handler`.\n5. If Wasit edits the bank: update `docs/content/interview_question_bank.psv` and re-run `python3 scripts/n8n/make_interview_questions.py` (the bank is written into the **Any-role session** Code node).",
        "height": 520, "width": 720, "color": 4}),
    node("Rules", "n8n-nodes-base.stickyNote", 1, [2000, -40], {"content":
        "### How questions are picked (Any-role session)\n1. The track: `track_key`, or guessed from the role title by keywords (none → general only). About half the questions come from the track, the rest from the 20 general ones.\n"
        "2. Each question is marked with whether this student answered it in their last 40 answers, and its type order.\n"
        "3. For each pool (track, general): shuffle, then unseen first (still random within). The first question of each type goes in front of the rest, then unseen first once more (a stable sort): unseen questions first, with one of each type first among them.\n"
        "4. Take the first n from each pool, join them and order them motivational → behavioural → technical_light → curveball.\n"
        "Only the bank's own wording is ever returned.\n\n### Company rounds (preset_id)\nFixed questions first (position order), then the preset's other questions (unseen first), then the bank's general questions only if still short. No model: every question is one the team wrote. Drafts only for admins.\n\n### Department (function_key)\nIf the request has `function_key` and that department is live (or the student is an admin), the session also gets 1 to 3 of the department's questions after the fixed ones: why this department, how the student's degree helps (only if their profile has a major), what they know about it. `{company}`, `{function}` and `{major}` are filled in; \"this function\" in a preset question becomes the department's name. Case presets ignore it. Still no model.\n\n### Plan\nPremium only (`plan_limits`: interview-voice 0 on Free and Pro, 5 on Premium, from 13_interview_presets.sql). Checked first, in `cc-auth-and-limits`, so at the limit no session is created.",
        "height": 470, "width": 720, "color": 6}),
    node("Webhook", "n8n-nodes-base.webhook", 2, [48, 720], {"httpMethod": "POST", "path": NAME, "responseMode": "responseNode", "options": {"allowedOrigins": ORIGINS}},
         webhookId=U(), notes="POST /webhook/interview-questions", notesInFlow=True),
    set_node("Settings", [272, 720], [("model_name", "question-bank", "string"), ("supabase_url", LIVE_URL, "string")]),
    set_node("Auth inputs", [496, 720], [("token", "={{ $('Webhook').first().json.headers.authorization || '' }}", "string"),
             ("feature", FEATURE, "string"), ("started_ms", "={{ $now.toMillis() }}", "number")]),
    node("Auth check", "n8n-nodes-base.executeWorkflow", 1.2, [720, 720], {"workflowId": {"__rl": True, "value": "wk8gX9iGBF7gFdoM", "mode": "list",
        "cachedResultUrl": "/workflow/wk8gX9iGBF7gFdoM", "cachedResultName": "cc-auth-and-limits"},
        "workflowInputs": {"mappingMode": "defineBelow", "value": {}, "matchingColumns": [], "schema": [], "attemptToConvertTypes": False, "convertFieldsToString": True}, "options": {}},
        onError="continueErrorOutput", notes="Who is this, plan, allowance from plan_limits (feature interview-voice)", notesInFlow=True),
    if_node("Allowed?", "={{ $json.ok }}", "true", [944, 720]),
    if_node("Not signed in?", "={{ $json.code }}", "equals", [1168, 960], "not_signed_in"),
    reply("Reply 401", "{\n  \"ok\": false,\n  \"code\": \"not_signed_in\"\n}", [1392, 900], 401),
    http("Log limit", [1392, 1100], "POST", "ai_runs", body=LOG("limit_reached", "error_code: 'limit_reached', "), on_error="continueRegularOutput", note="Not Premium, or used up"),
    reply("Reply limit_reached", "={{ { ok: false, code: 'limit_reached', retryable: false, used: " + AUTH + ".json.used ?? 0, limit: " + AUTH + ".json.limit ?? 0 } }}", [1616, 1100]),
    code("Check inputs", [1168, 720], JS_CHECK_INPUTS),
    if_node("Inputs ok?", "={{ $json.problem === '' }}", "true", [1392, 720]),
    http("Log bad_input", [2064, 1300], "POST", "ai_runs", body=LOG("refused", "error_code: 'bad_input', error_message: String($json.problem || ($('Has preset?').isExecuted && " + CI + ".preset_id ? 'preset not found, or a draft and not an admin' : 'application not found for this student')).slice(0, 500), "), on_error="continueRegularOutput", note="Refused: doesn't count"),
    reply("Reply bad_input", "{\n  \"ok\": false,\n  \"code\": \"bad_input\",\n  \"retryable\": false\n}", [2288, 1300]),
    http("Get application", [1616, 720], "GET", "applications", query=[("id", "=eq.{{ " + CI + ".application_id || '" + NOAPP + "' }}"),
         ("user_id", "=eq.{{ " + UID + " }}"), ("select", "id,title,organisation")], always=True, note="Only this student's application (none if not given)"),
    if_node("Application ok?", "={{ !" + CI + ".application_id || !!" + APP + " }}", "true", [1840, 720]),
    http("Recent questions", [2064, 720], "GET", "interview_answers", query=[("user_id", "=eq.{{ " + UID + " }}"), ("select", "question"),
         ("order", "created_at.desc"), ("limit", "40")], always=True, note="Their last 40 questions, to avoid repeats"),
]
# Preset branch (a company round)
# Preset branch (a company round)
GP = "$('Get preset').all().map(i => i.json).find(r => r && r.id)"
nodes += [
    if_node("Has preset?", "={{ !!" + CI + ".preset_id }}", "true", [2176, 420]),
    http("Get preset", [2400, 300], "GET", "interview_presets", query=[("id", "=eq.{{ " + CI + ".preset_id }}"),
         ("select", "id,company,programme,round_label,question_count,seconds_per_answer,status,rubric")], always=True, note="The company round (service key: drafts too)"),
    http("Get preset questions", [2624, 300], "GET", "interview_preset_questions", query=[("preset_id", "=eq.{{ " + CI + ".preset_id }}"),
         ("select", "text,position,fixed,type,case_key,exhibit"), ("order", "position.asc")], always=True, note="Its questions (case parts have case_key and exhibit)"),
    http("Get function", [2736, 100], "GET", "interview_functions", query=[("key", "=eq.{{ " + CI + ".function_key || '-' }}"),
         ("select", "key,name,status")], always=True, note="The department the student picked (its name goes into the questions)"),
    http("Get function questions", [2960, 100], "GET", "interview_function_questions", query=[("function_key", "=eq.{{ " + CI + ".function_key || '-' }}"),
         ("select", "text,type")], always=True, note="Team-written questions for that department"),
    http("Get admin", [2848, 300], "GET", "profiles", query=[("id", "=eq.{{ " + UID + " }}"), ("select", "is_admin,major")], always=True, note="Drafts are for admins only. Also their major, for department questions"),
    if_node("Preset ok?", "={{ !!" + GP + " && (" + GP + ".status === 'live' || $('Get admin').all().some(i => i.json?.is_admin === true)) }}", "true", [3072, 300]),
    code("Preset session", [3296, 300], JS_PRESET),
    code("Any-role session", [2400, 720], JS_ANY_ROLE),
    node("Session ready", "n8n-nodes-base.noOp", 1, [5424, 560], {}),
    if_node("Picked ok?", "={{ $json.questions.length > 0 && $json.questions.length === $json.question_count && new Set($json.questions).size === $json.questions.length }}", "true", [5536, 720]),
    http("Create session", [5648, 720], "POST", "interview_sessions", prefer="return=representation",
         body="={{ JSON.stringify({ user_id: " + UID + ", role_title: " + SR + ".role_title || null, track_key: " + SR + ".track_key || null, application_id: " + SR + ".preset_id ? null : " + CI + ".application_id, question_count: " + SR + ".question_count, seconds_per_answer: " + SR + ".seconds_per_answer, preset_id: " + SR + ".preset_id || null, function_key: " + SR + ".function_key || null, fluency_feedback: " + CI + ".fluency_feedback, status: 'in_progress' }) }}",
         note="One session row, in_progress (preset_id, function_key, fluency_feedback)"),
    http("Log success", [5872, 720], "POST", "ai_runs", body="={{ JSON.stringify({ user_id: " + UID + ", workflow: '" + FEATURE + "', model: $('Settings').first().json.model_name, input_tokens: 0, output_tokens: 0, cost_usd: 0, cost_pkr: 0, latency_ms: $now.toMillis() - $('Auth inputs').first().json.started_ms, status: 'success' }) }}",
         on_error="continueRegularOutput", note="success: counts as one session"),
    reply("Reply ok", "={{ { ok: true, session_id: $('Create session').first().json.id, questions: " + SR + ".questions, seconds_per_answer: " + SR + ".seconds_per_answer } }}", [6096, 720]),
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
    "Check inputs": C("Inputs ok?", "Failure details"), "Inputs ok?": C("Get application", "Log bad_input"), "Log bad_input": C("Reply bad_input"),
    "Get application": C("Application ok?", "Failure details"), "Application ok?": C("Recent questions", "Log bad_input"),
    "Recent questions": C("Has preset?", "Failure details"),
    "Has preset?": C("Get preset", "Any-role session"),
    "Get preset": C("Get preset questions", "Failure details"), "Get preset questions": C("Get function", "Failure details"), "Get function": C("Get function questions", "Failure details"), "Get function questions": C("Get admin", "Failure details"),
    "Get admin": C("Preset ok?", "Failure details"), "Preset ok?": C("Preset session", "Log bad_input"),
    "Preset session": C("Session ready", "Failure details"), "Any-role session": C("Session ready", "Failure details"), "Session ready": C("Picked ok?"), "Picked ok?": C("Create session", "Failure details"),
    "Create session": C("Log success", "Failure details"), "Log success": C("Reply ok"),
    "Failure details": C("Log failure"), "Log failure": C("Reply ai_unavailable"),
}

NOTES = {"Settings": "Supabase URL; model name for ai_runs", "Auth inputs": "Token + feature for the auth check",
         "Allowed?": "Signed in, Premium, allowance left?", "Not signed in?": "Bad or missing token",
         "Check inputs": "Cleans the fields; 'problem' lists any rule the request breaks", "Inputs ok?": "No problems?",
         "Application ok?": "No application given, or it's theirs", "Picked ok?": "Exactly question_count, no repeats?", "Has preset?": "A company round, or Any role?",
         "Preset ok?": "Found, and live (or the student is an admin)?", "Preset session": "Case: one case (unseen first), its parts in order. Otherwise fixed first, then the preset's others, then general bank",
         "Any-role session": "Track (given or guessed), then the bank picks: unseen first, one of each type, ordered by type", "Session ready": "Either way: what the session gets", "Failure details": "What went wrong, with the user id",
         "Reply 401": "not_signed_in", "Reply limit_reached": "Not Premium or used up", "Reply bad_input": "Bad request or not their application",
         "Reply ok": "session_id + questions", "Reply ai_unavailable": "Try again later"}
for n in nodes:
    if n["type"] != "n8n-nodes-base.stickyNote" and "notes" not in n:
        n["notes"] = NOTES.get(n["name"], ""); n["notesInFlow"] = True

# The preset branch runs once per request, however many recent answers came back from Recent questions
for n in nodes:
    if n["name"] in ("Has preset?", "Get preset", "Get preset questions", "Get function", "Get function questions", "Get admin", "Preset ok?"):
        n["executeOnce"] = True

wf = {"name": NAME, "nodes": nodes, "pinData": {}, "connections": connections, "active": False,
      "settings": {"executionOrder": "v1", "binaryMode": "separate", "timezone": "Asia/Karachi", "callerPolicy": "workflowsFromSameOwner"},
      "meta": {"templateCredsSetupCompleted": True}, "tags": []}

names = {n["name"] for n in nodes}
for src, v in connections.items():
    assert src in names, src
    for br in v["main"]:
        for t in br: assert t["node"] in names, t["node"]
# Code nodes send any error to Failure details, so the student always gets a reply
for n in nodes:
    if n["type"] == "n8n-nodes-base.code":
        assert len(connections[n["name"]]["main"]) == 2, n["name"]
assert "}}}}" not in json.dumps(wf)
json.dump(wf, open(REPO + "/n8n/interview-questions.json", "w", encoding="utf-8"), indent=2, ensure_ascii=False)
print("written", len(nodes), "nodes, Code nodes:", sum(n["type"] == "n8n-nodes-base.code" for n in nodes))
