# Search tests (Cashloop Worker)

They run the Worker's **real** `src/assistant.js` and `src/siteindex.js` against the catalogue corpus, with the
real migrations applied to an in-memory SQLite (`node:sqlite`, FTS5 + trigram) behind a small D1 shim, and the
static index served from the corpus folder. Nothing touches production.

Needs Node >= 22.5. Unzip `cashloop-test-corpus-*.zip` into `cloudflare/tests/search/corpus/` (or set `CORPUS`).

    cd cloudflare
    MODE=nobudget TAG=after node --no-warnings tests/search/t2_forms.mjs      # one file
    for f in tests/search/t[1-9]_*.mjs; do MODE=nobudget TAG=after node --no-warnings $f; done
    node tests/search/report.mjs                                              # before/after table (needs TAG=orig runs too)

`MODE`: `nobudget` = every whole-catalogue scan refused (what production does once its 60/day budget is spent, and the
honest test of the index path); `unlimited` = scans allowed (slow, logic ceiling); `prod` = the shipped caps.
`TAG` names the result files in `out/`. `WORKER_SRC` points at another `src/` (to compare two versions).

| file | what it checks |
|---|---|
| t1_index_unit | the static-index lookup: article handling, «لل», pharmacy not starved, digits, ranking, cap |
| t2_forms | N products asked 5 ways (exact name, voice, lazy spelling, Arabic digits, English name) |
| t3_dose_guard | strength parsing and the guard: 7.5 vs 5, 0.5% vs 5%, Arabic digits, several strengths in one name |
| t4_dose_identity | through the real search: absent dose never answered with another dose |
| t5_negative | not-on-shelf, mistyped drugs, precision (some checks are advisory = owner policy) |
| t6_voice | ~60 everyday words x 10 spoken phrasings |
| t7_visibility | hidden / out-of-stock never offered, price-on-request never quoted |
| t8_multi_item | «A و B و C» sentences, grocery + medicine |
| t9_cost | index bucket fetches per search on a cold isolate |

Advisory checks never fail the run; they are questions for the owner (see REPORT.md).
