# AI evidence, 9 Dec (afternoon): matches, scout, CV review, interview departments

## opportunity-matches (Eliza's 7/10 version, pool 25, plus token logging)
Worst case timed on the live site: Premium test account, 31 eligible openings, 25 sent to the model, 10 picks.

| Run | Time on the website | n8n latency | Tokens in / out | Cost |
|---|---|---|---|---|
| 1 | 14.9 s | 12.2 s | 3,557 / 850 | $0.001044 |
| 2 | 11.5 s | 8.9 s | 3,557 / 791 | $0.001008 |

Both runs returned 10 matches, well under the site's 60 s limit and Eliza's 45 s threshold. Test account reset afterwards.

## opportunity-scout (new, inactive)
| Source | Result | Tokens in / out | Cost |
|---|---|---|---|
| Bank AL Habib training programs (first run) | 2 found, both dropped (quote_not_on_page) | 4,803 / 561 | $0.001057 |
| State Bank of Pakistan vacancies (first run) | 0 found (all listings closed) | 5,306 / 11 | $0.000803 |
| Bank AL Habib (after the quote fix) | 1 candidate added, pending admin review | 4,861 / 496 | $0.001027 |
| SBP (after the quote fix) | nothing new | 5,367 / 11 | $0.000812 |

## Also deployed on 9 Dec
- cv-review: PDF bullet fix (hidden bullet characters and bullets split over lines). It still drops invented lines, invented numbers and tools taken from the job ad.
- interview-questions: departments (PR #4). 41/41 local tests, including 7 department cases.
