# The corpus, running continuously

The assistant is judged by how rarely it errs in front of a customer. A corpus that only runs when someone
remembers to run it does not catch a regression that shipped on a Tuesday, so the corpus runs on its own.

## What runs, and when

`.github/workflows/corpus.yml`:

- **Every push to main.** A regression is caught by the commit that caused it, not by a customer.
- **Every day at 02:17 UTC (04:17 Cairo).** A fresh instance, the database seeded from scratch, the whole
  generated corpus. The run is independent of any machine anyone was using.
- **On demand.** `workflow_dispatch`, with an optional sentence count and an optional app URL.

`npm test` (CI on every push) keeps a fast sample: the unit, schema, HTTP, money and assistant suites plus
4,000 corpus sentences, so a push is checked in a couple of minutes. The Corpus workflow is the full pass.

## What a run leaves behind

A dated report, kept for 90 days as the `corpus-report` artifact:

- `reports/corpus-YYYY-MM-DD.md` - the numbers a person reads: sentences run, passed, failed, known open
  defects, then cases / pass / fail per capability and per sector, then the failures grouped by rule with a
  sample sentence each. The same text is written to the run's summary page.
- `reports/corpus-YYYY-MM-DD.json` - the same numbers plus every failing sentence, for comparing days.

## What a failing day looks like

1. The Corpus job goes red in Actions, and the run summary opens with
   `**This run is red.** N sentences failed`.
2. The report names each rule that broke, how many sentences it broke, and one or two example sentences,
   so the next step is "fix this rule", not "read ten thousand lines".
3. The artifact is kept even when the job is red, so the evidence outlives the run.
4. The failing sentences are added to `known-open.json` with a reason only if the fix is genuinely deferred.
   Otherwise they stay red until fixed: the list is a record of debt, not a place to hide failures.

`known-open.json` is the baseline. A sentence in it is counted as a known open defect and does not fail the
run. Everything else must pass, so a new failure is always red and an old one is always visible as a number.

## At deploy time

The same job points at the live app: set the repository variable `CORPUS_BASE_URL` to the deployed URL (or
pass `base_url` to a manual run). The cases, the expectations and the report are identical; only the thing
being tested changes, from the local instance to the deployment.

Live mode is not wired yet. The runner refuses to start when `CORPUS_BASE_URL` is set and exits with a clear
message, because a run that quietly tested the local copy while reporting on the deployment would be worse
than no run at all. Wiring it means sending each sentence to the live assistant endpoint instead of calling
`handle()` in-process, and that work is deliberately left until there is a deployment to point at.

## Growing the corpus

`src/phrasing-sets.js` generates the sentences from the shop's own catalogue, so the corpus grows when the
catalogue does. New axes are added there, not as hand-written lists: more phrasings per sector, dialect
variants, typo classes, quantity and multi-item sentences, and multi-turn conversations.
