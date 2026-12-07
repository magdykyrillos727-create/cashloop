# Deploying Cashloop

Everything here was learned on the live box, not from documentation. If something below disagrees with
what you see on the host, the host is right and this file is stale: fix the file in the same commit.

## Where it runs

- Host: ApexWeave App Deploy. Dashboard: https://apexweave.com/dashboard/services/380 (service id 380).
- The live URL is https://cashloop.apexweaveapp.com/.
- The container has **no persistent disk**. Every deploy and every restart starts a fresh container:
  SQLite is rebuilt from the committed data and anything written at runtime (orders, customers, wallet
  rows, barcode edits) is gone. This is the single most important fact about this host.
- The plan caps the process at about 128 MB RSS. At the cap the box does not crash cleanly, it slows
  down and starts failing requests, so anything that grows with traffic has to be bounded.
- A second, static copy exists behind Cloudflare (a Worker with no `/api`). It is owned by another
  agent. Do not deploy it from here and do not assume it behaves like the live box.

## How a deploy happens

1. Commit on `main` in the app repo: `ssh://git@git.apexweaveapp.com:2222/apex/cashloop.git`.
2. Push the same commit to the GitHub mirror's deploy branch, which is what the box pulls:
   `git push git@github.com:magdykyrillos727-create/cashloop.git main:deploy-img`.
3. The pull is triggered by that push. If it does not start on its own, press **Deploy** on the
   dashboard page for service 380 (a `button` whose text is exactly `Deploy`; there is also a
   `Restart` with the same pattern).
4. The build takes **4 to 7 minutes**. Measured today: 11:34 start to 11:41 live, 11:46 to 11:50,
   11:55 to 11:59. Watch the `DEPLOYMENT HISTORY` panel; the newest entry carries the commit hash and
   flips from `In Progress` to a finished state.

The GitHub mirror is the deploy branch. Pushing only to the apexweave remote does not deploy anything.

## Verifying the deploy reached the alias

A stale alias has already fooled us: the commit was pushed, the page looked right, and the live box was
still serving the previous build. Verify with something that exists **only** in the new commit:

1. Pick a string that the commit introduced (a new field name, a new CSS class, a new message) and fetch
   it from the live alias:
   `curl -s https://cashloop.apexweaveapp.com/index.html | grep -c '<that string>'`
   A count of 0 means the alias is still the old build, whatever the dashboard says.
2. For API changes, fetch the route and look for the new field:
   `curl -s https://cashloop.apexweaveapp.com/api/health` — `uptime_s` small (under a few minutes)
   plus the new field present is the pair that proves a fresh container is serving.
3. Do not trust: a successful push, the Deploy button click, a 200 from any page, or a cached page that
   looks updated. Only the new string from the new commit proves it.

A deploy that "did not land" is usually a push that went to the wrong remote, or a build still running.

## Credentials

- The SSH key that can push to the app repo is a private key file in the agent workspace, outside the
  repository (`$HOME/.apexweave/id_ed25519`). It is used like this:
  `GIT_SSH_COMMAND="ssh -i $HOME/.apexweave/id_ed25519 -o StrictHostKeyChecking=no -o BatchMode=yes" git push <url> <ref>`
- The GitHub mirror is reached with its own SSH key in the same place.
- The dashboard is a signed-in browser session in the cloud browser profile, not a token in a file.
- Merchant, admin and customer logins for the app itself live in the vault, never in the repo, never in
  a message. There are no secrets in this repository and none belong here.
- If you need a credential you do not have, ask; do not copy one into the repo, a commit message, or a
  shell history.

## Running it locally against a copy of the shelf

```bash
cp data/cashloop.db /tmp/local.db            # never run the server against the committed file
DB_FILE=/tmp/local.db PORT=3999 CASHLOOP_SEED=0 node src/server.js
curl -s localhost:3999/api/health
```

The boot does real work before it listens: it seeds an empty database from `data/seed`, classifies
uncategorised rows, applies `data/additions`, the ATC map, price-on-request, replacements, the delist
list and the image manifest. Expect a few seconds and a page of log lines.

**A from-repo rebuild is not the live database.** `boot.sh` pulls the tarball with
`--exclude='data/cashloop.db*'`, so the live box is built by the importers and the delist steps, while
the committed `data/cashloop.db` is an older snapshot. Measured: a rebuild gives pharmacy 10,008 and
hypermarket 5,121 rows against live 9,940 and 5,113 — exactly the 68 delisted and 8 retired sample rows.
If you need the live rows exactly, export them from the running box; do not assume the file in git.

## The search timing check

```bash
for q in ميرندا شيبسي كوكاكولا; do
  curl -s -o /dev/null -w "$q %{time_total}\n" --get --data-urlencode "q=$q" \
    https://cashloop.apexweaveapp.com/api/search
done
curl -s https://cashloop.apexweaveapp.com/api/health
```

`last_search` in `/api/health` is the server's own breakdown of the last search: `ms` total, `rows`
(time to build or fetch the cached catalogue rows), `rank` (scoring), `map` (building the response),
`stores` (shop-name matching), `candidates`, `shown`, and `memo` when the answer came from the result
cache. Warm target is under 400 ms end to end; on this box warm is about 0.24 s from outside and
`rank` is 30-100 ms, so a large `ms` with a small `rank` means the box is starved, not the code.

`search_cache` and `gzip_cache_kb` in the same response say how much the process is holding.

## Day one: what breaks the box if you do not know it

- **Do not ship a data fix that only edits `data/cashloop.db`.** The box rebuilds from `data/seed`,
  `data/additions` and the importer steps. A row changed only in the committed database never reaches
  the live shelf.
- **Schema changes must be idempotent.** The database is rebuilt on every deploy, so add columns behind
  a guard (`try { db.exec('ALTER TABLE ...') } catch {}`) or with `PRAGMA table_info` checks.
- **The response cache is keyed by caller and never caches an error.** A URL-keyed gzip cache once
  served a 596 KB merchant price sheet under a 401 to the next caller of that URL. If you touch the
  `res.json` wrapper, keep: the identity in the key, no cached body for a status >= 400, and no caching
  of the staff and admin surfaces.
- **The FTS index's rowids are positions in the catalogue array.** `search_fts` is built from the rows
  returned by `searchRows()`. Handing those rowids to any other array (a store's shelf, a category
  page) silently produces wrong or empty results — that is exactly why every store search answered 0
  until it was fixed. Narrow with `ftsProductIds()` and filter your own array by product id.
- **Bound every cache by bytes, not by entry count.** 24 entries of the pharmacy shelf is tens of
  megabytes on a 128 MB box. The gzip cache holds an 8 MB budget.
- **The catalogue rows and the FTS table are built once at boot**, and the row cache is refreshed at
  most every ten minutes; a catalogue write should bump `dataVersion` so cached search answers and
  gzipped bodies are not served stale.
- **Deploying while the owner is testing is its own risk**: every deploy wipes his session and any row
  he created. When he is in the app, ship only what he asked for and tell him it restarts the box.
- The app has its own checks; run the ones that cover what you touched before you push, for example
  `node src/test-merchant-sheet.js`. A test that passes against a stale copy of the shelf proves
  nothing: check the row count it prints.
