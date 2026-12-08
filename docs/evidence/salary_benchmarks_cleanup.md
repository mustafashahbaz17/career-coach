# Salary benchmarks: cleanup before import (8 Dec 2026)

Sheet: **Salary benchmarks** in the "Career Coach evidence" Drive folder. Wasit's original tab `Sheet1` is **unchanged**.
The cleaned copy is the new tab **`clean_for_import`**, which is the one to import.

## What the original had (8 Dec)

- **75 data rows.** Muntaha's earlier count was 39 rows with two blank divider rows. The Drive sheet exported on 8 Dec has 75 rows and no blank ones, so that count was probably made on a different copy (for example a downloaded CSV). Import from `clean_for_import`, not another copy.
- **Two header rows.** Row 1 is the brief's 12 columns. Row 2 repeats them and adds `exact_quote`.
- **No blank rows** in the export.
- **One true duplicate.** Rows 53 and 54 are both Management Trainee, Pakistan, from the same Indeed ASK Development page with the same PKR 21,696 figure.
  - The Full-Stack, Lahore, Mid-Level duplicate Muntaha mentioned is not in this sheet: it has only one such row.
  - Other repeats of role, city and level come from **different sources or different self-reported submissions**, so they are not duplicates and were kept. Examples: 3 Xavor and 5 Daraz Glassdoor entries, each a separate submission.
- **track_key values outside our 10 tracks:** swe_fullstack, swe_backend, swe_frontend, swe_mobile, ai_ml, devops_cloud, cybersecurity, qa_automation, data_science, data_analytics, design_uiux, marketing_digital and general.

## What `clean_for_import` changes

- **One header row**, the brief's 12 columns plus `exact_quote`, plus two audit columns: `original_track_key` and `cleanup_note`.
- **Row 53 removed** (the duplicate). Row 54 was kept because it records the figure as a single average, which is what the page says.
- **track_key mapped** to the 10 tracks:
  - swe_*, ai_ml, devops_cloud, cybersecurity and qa_automation → `tech`
  - data_science and data_analytics → `data`
  - marketing_digital → `marketing`
  - design_uiux → `creative`
- **`general` left blank** (14 rows: Management Trainee, Manager Trainee, Trainee Engineer and Business Development Executive). These roles don't belong to one track. Eliza decides whether `track_key` can be null for them.
- **22 rows flagged** in `cleanup_note` as "not entry level" (Mid-Level 2-4 yrs, Senior, Lead). They were kept, but the entry-level view should leave them out.
- **No figure, source, date or note was changed.**

Result: **74 rows**. tech 23, consulting 15, blank 14, data 10, marketing 6, finance 4, creative 2. Every `track_key` is either one of the 10 tracks or blank. The clean tab was exported again and compared cell by cell with what was pasted: 0 differences.

## Before importing

- The tab has 15 columns. Supabase's CSV import matches columns by name, so **delete `original_track_key` and `cleanup_note` before importing**, and also `exact_quote` unless the table gets that column.
- `clean_for_import` is a copy made on 8 Dec. If Wasit edits `Sheet1`, the copy won't change.

## Open points for Eliza and Wasit

1. Can `track_key` be null in the salary table? That is needed for the 14 general-role rows.
2. Should Mid, Senior and Lead rows be imported at all? The product is entry-level, and those are 22 of the 74 rows.
3. Many rows are single self-reported Glassdoor entries or old Indeed pages (2020 to 2022). The negotiation page should show each figure as an estimate with its source and date, as the brief says.
