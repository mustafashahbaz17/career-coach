"""Turn Wasit's clean_for_import CSV export into an import SQL file.

Usage: python3 make_salary_import.py clean_for_import.csv out_dir

Writes out_dir/17b_salary_import.sql (upsert by benchmark_key; rows not in the
CSV are retired) and out_dir/clean_for_import_with_ids.csv (the sheet with the
new id column, so ids stay the same on later refreshes). Rows that break a
rule are skipped and listed in out_dir/skipped.txt.
"""
import csv, re, sys, os
from datetime import date

TRACKS = {"consulting", "marketing", "finance", "tech", "data", "operations",
          "people", "policy", "founder", "creative"}
CITIES = {"karachi": "Karachi", "lahore": "Lahore", "islamabad": "Islamabad", "pakistan": "Pakistan",
          "pakistan (all cities)": "Pakistan"}

def level_of(raw):
    s = (raw or "").strip().lower()
    if s.startswith(("entry", "trainee", "intern")) or s in {"0-1 year", "about 1 year", "early-career"}:
        return "entry"
    if s.startswith("junior") or s == "1-3 years": return "junior"
    if s.startswith("mid"): return "mid"
    if s.startswith("senior"): return "senior"
    if s.startswith("lead"): return "lead"
    if s.startswith("all levels") or s == "not stated": return "unspecified"
    return None

MON = {m: i + 1 for i, m in enumerate("jan feb mar apr may jun jul aug sep oct nov dec".split())}

def as_of(notes):
    m = re.search(r"last updated:?\s+(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})", notes or "", re.I)
    if not m: return None
    try: return date(int(m.group(3)), MON[m.group(2).lower()], int(m.group(1))).isoformat()
    except Exception: return None

def num(v):
    v = re.sub(r"[,\s]", "", (v or ""))
    return int(float(v)) if v else None

def q(v):
    return "null" if v is None or v == "" else "'" + str(v).replace("'", "''") + "'"

def main(src, out):
    os.makedirs(out, exist_ok=True)
    rows = list(csv.DictReader(open(src, encoding="utf-8-sig", newline="")))
    fields = list(rows[0].keys())
    has_id = "id" in fields
    used = {r["id"].strip() for r in rows if has_id and (r.get("id") or "").strip()}
    n = 0
    for r in rows:                      # give every row a stable id
        if not (r.get("id") or "").strip():
            n += 1
            while f"SB-{n:03d}" in used: n += 1
            r["id"] = f"SB-{n:03d}"; used.add(r["id"])
    ok, skipped = [], []
    for r in rows:
        k = r["id"].strip()
        try:
            lvl = level_of(r.get("level"))
            tk = (r.get("track_key") or "").strip().lower()
            tk = None if tk in {"", "general", "none", "null"} else tk
            city = CITIES.get((r.get("city") or "").strip().lower())
            lo, md, hi = (num(r.get(c)) for c in ("monthly_low_pkr", "monthly_median_pkr", "monthly_high_pkr"))
            vals = [v for v in (lo, md, hi) if v is not None]
            url = (r.get("source_url") or "").strip()
            dc = date.fromisoformat((r.get("date_collected") or "").strip())
            why = None
            if not lvl: why = "unknown level"
            elif tk and tk not in TRACKS: why = "unknown track"
            elif not city: why = "unknown city"
            elif not vals: why = "no salary figure"
            elif vals != sorted(vals) or min(vals) <= 0: why = "figures not in order or not positive"
            elif not re.match(r"(?i)https?://", url): why = "missing or bad link"
            elif not (r.get("source_name") or "").strip(): why = "missing source name"
            elif not (r.get("role") or "").strip(): why = "missing role"
            if why: skipped.append(f"{k}: {why}"); continue
            notes = (r.get("notes") or "").strip()
            single = bool(re.search(r"single (job )?(listing|ad|posting)", notes, re.I))
            ss = num(r.get("sample_size_if_known") or r.get("sample_size"))
            ok.append("(" + ", ".join([q(k), q(r["role"].strip()), q(tk), q(city), q(lvl),
                q(lo), q(md), q(hi), q(r["source_name"].strip()), q(url), q(dc.isoformat()), q(as_of(notes)),
                q(ss), "true" if single else "false", q((r.get("exact_quote") or "").strip() or None),
                q(notes or None), "'live'", "now()"]) + ")")
        except Exception as e:
            skipped.append(f"{k}: {e}")
    keys = [re.match(r"\('([^']+)'", s).group(1) for s in ok]
    sql = ["-- Generated salary import. Upsert by benchmark_key; retire rows not in the sheet.",
           "begin;",
           "insert into public.salary_benchmarks (benchmark_key, role, track_key, city, level,",
           "  monthly_low_pkr, monthly_median_pkr, monthly_high_pkr, source_name, source_url,",
           "  date_collected, data_as_of, sample_size, single_listing, exact_quote, notes, status, refreshed_at) values",
           ",\n".join(ok),
           "on conflict (benchmark_key) do update set role=excluded.role, track_key=excluded.track_key,",
           "  city=excluded.city, level=excluded.level, monthly_low_pkr=excluded.monthly_low_pkr,",
           "  monthly_median_pkr=excluded.monthly_median_pkr, monthly_high_pkr=excluded.monthly_high_pkr,",
           "  source_name=excluded.source_name, source_url=excluded.source_url,",
           "  date_collected=excluded.date_collected, data_as_of=excluded.data_as_of, sample_size=excluded.sample_size,",
           "  single_listing=excluded.single_listing, exact_quote=excluded.exact_quote,",
           "  notes=excluded.notes, status='live', refreshed_at=now();",
           "update public.salary_benchmarks set status='retired' where status='live' and benchmark_key not in (" +
           ", ".join(q(k) for k in keys) + ");",
           "commit;", ""]
    open(os.path.join(out, "17b_salary_import.sql"), "w").write("\n".join(sql))
    out_fields = ["id"] + [f for f in fields if f != "id"]
    with open(os.path.join(out, "clean_for_import_with_ids.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, out_fields, extrasaction="ignore"); w.writeheader(); w.writerows(rows)
    open(os.path.join(out, "skipped.txt"), "w").write("\n".join(skipped) + ("\n" if skipped else ""))
    print(f"rows {len(rows)} | importable {len(ok)} | skipped {len(skipped)}")

main(sys.argv[1], sys.argv[2])
