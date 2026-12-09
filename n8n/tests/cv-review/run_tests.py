"""Tests for the cv-review "Check answer" step: does a quoted CV line still match when the CV came from a PDF?

Usage:  python3 n8n/tests/cv-review/run_tests.py [path/to/cv-review.json]
Runs the real jsCode of the "Check answer" and "Check answer (retry)" nodes under node with stubbed n8n helpers.
A PDF made in Word keeps the hard line breaks and a private bullet symbol (U+F0B7) that the model cannot copy,
so before the fix every suggestion for such a CV was dropped ("line not in the CV") and the student saw
"Our AI is having a moment".
"""
import json, subprocess, sys, pathlib, tempfile

HERE = pathlib.Path(__file__).resolve()
WF = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else HERE.parents[2] / "cv-review.json"
BUL = ""
CV = "\n".join([
    "A. Student", "EDUCATION", "Lahore University of Management Sciences – BSc Management Sciences", "2023 – 2027",
    "- Grades: 1A*, 2A’s",
    "PROFESSIONAL WORK EXPERIENCE", "Toyota Indus Motors – Sales Intern",
    BUL + " Analysed auto finance penetration across dealerships and",
    "recommended three changes to the financing script",
    BUL + " Prepared weekly sales reports for the regional manager",
    BUL + " Helped run a campus event for 200 students and handled",
    "sponsor emails",
    "SKILLS", "Excel, PowerPoint, Python",
])
RAW = {  # what a model would quote, and what it would write
    "wrapped, no bullet": ("Analysed auto finance penetration across dealerships and recommended three changes to the financing script",
                           "Analysed auto finance penetration across dealerships and recommended three changes to the financing script for [number] dealers"),
    "bullet as dot":      ("• Prepared weekly sales reports for the regional manager", "• Compiled weekly sales reports for the regional manager"),
    "wrapped + dot":      ("• Helped run a campus event for 200 students and handled sponsor emails", "• Helped run a campus event for 200 students, handling sponsor emails"),
    "straight apostrophe": ("- Grades: 1A*, 2A's", "- Grades: 1A*, 2A’s (top of the class)"),
    "exact with hyphen":  ("- Grades: 1A*, 2A’s", "- Grades: 1A*, 2A’s"),   # no change -> dropped
    "made up line":       ("Led a team of ten interns at Engro", "Led a team of ten interns at Engro for a year"),
}
HARNESS = r"""
const [code, cv, answer, retry] = JSON.parse(require('fs').readFileSync(process.argv[2], 'utf8'));
const node = (j) => ({ first: () => ({ json: j }), all: () => [{ json: j }] });
const nodes = { 'Check CV': node({ cv_text: cv }), 'Check request': node({ job_text: 'Marketing trainee. Excel needed.' }),
  'AI settings': node({ usd_per_m_input: 0.15, usd_per_m_output: 0.6, pkr_per_usd: 280 }), 'Check answer': node({ input_tokens: 0, output_tokens: 0 }) };
const $ = (n) => nodes[n];
const $input = { first: () => ({ json: { output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(answer) }] }], usage: { input_tokens: 1000, output_tokens: 300 } } }) };
const f = new Function('$', '$input', code);
console.log(JSON.stringify(f($, $input)[0].json));
"""

def run(node_name, cv, suggestions):
    wf = json.load(open(WF))
    code = [n for n in wf["nodes"] if n["name"] == node_name][0]["parameters"]["jsCode"]
    ans = {"summary": "Your sales internship shows initiative; the advert also asks for Excel at a higher level.",
           "suggestions": [{"original_text": o, "suggested_text": s, "reason": "Clearer for the role."} for o, s in suggestions]}
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as t:
        json.dump([code, cv, ans, False], t); path = t.name
    h = tempfile.NamedTemporaryFile("w", suffix=".js", delete=False); h.write(HARNESS); h.close()
    out = subprocess.run(["node", h.name, path], capture_output=True, text=True)
    if out.returncode: raise SystemExit(out.stderr)
    return json.loads(out.stdout)

fails = []
def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + (("  " + detail) if (detail and not ok) else ""))
    if not ok: fails.append(name)

for node_name in ("Check answer", "Check answer (retry)"):
    print("==", node_name, "|", WF.name)
    r = run(node_name, CV, list(RAW.values()))
    kept = {s["original_text"]: s for s in r["suggestions"]}
    check("answer is accepted (3+ usable suggestions)", r["valid"], r.get("problem", ""))
    check("kept 4 real lines", len(r["suggestions"]) == 4, f"kept {len(r['suggestions'])}, dropped {r['dropped']}")
    check("made-up line is still dropped", "line not in the CV" in r["dropped"] and not any("Engro" in (s["original_text"] or "") for s in r["suggestions"]))
    check("'no change' is still dropped", "no change" in r["dropped"], str(r["dropped"]))
    # every kept original must be an exact piece of the CV, so the website can replace it
    check("each original is an exact substring of the CV", all(s["original_text"] in CV for s in r["suggestions"]))
    # applying the swap the way the website does keeps the bullet symbol and doesn't double it
    swapped = CV
    for s in r["suggestions"]: swapped = swapped.replace(s["original_text"], s["suggested_text"], 1)
    check("bullet symbols survive the swap, none doubled", swapped.count(BUL) == CV.count(BUL) and "•" not in swapped and (BUL + " " + BUL) not in swapped, repr(swapped[:300]))
    check("wrapped bullet becomes one line after the swap", "dealerships and recommended three changes" in swapped and "dealerships and\nrecommended" not in swapped)
    check("hyphen bullet kept on a quoted-with-bullet line", "- Grades: 1A*, 2A’s (top of the class)" in swapped, repr([l for l in swapped.split(chr(10)) if "Grades" in l]))
    # unchanged safeguards
    bad = run(node_name, CV, [("Prepared weekly sales reports for the regional manager", "Prepared weekly sales reports for 45 regional managers")] * 1 + list(RAW.values())[:1] * 0)
    check("invented numbers are still dropped", any(x.startswith("new numbers") for x in bad["dropped"]), str(bad["dropped"]))
print("\nALL PASSED" if not fails else f"\n{len(fails)} FAILED: {fails}")
sys.exit(1 if fails else 0)
