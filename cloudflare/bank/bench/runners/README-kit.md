# Cashloop search test kit

Run the real bundle against the real catalogue data, offline.

## Layout
```
kit/
  harness.mjs          # loads a bundle and answers /api/search from files on disk
  vrun6.mjs            # full catalogue run: node vrun6.mjs <from> <to> <out.json> <bundle.js>
  hrun.mjs             # 761 hard set:   node hrun.mjs <bundle.js>
  run400.mjs           # 400 hardest:    node run400.mjs <bundle.js>
  ten23.mjs            # Kyrillos's ten cases (edit the bundle name inside)
  brandslip.mjs        # 12 brand+shape cases
  eval40.mjs           # 40 generated brand+shape cases (edit the bundle name inside)
  rank_check.js        # rank under OR+IDF only: node rank_check.js <bundle.js> <pk.json> <test.json> [out.csv]
  voice_full.json      # 34,677 sentences {q, exp_id, section, name, how}
  hard_test.json       # 761 hard sentences
  failing_voice_400.json
  brand_slip_40.csv, brand_slip_12.csv
```

## Data
The harness reads JSON from `$CL_ROOT/data/...` (manifest.json, p/, idx/, forms/, pk.json).
Copy the live data folder there, or point CL_ROOT at the repo's data folder:

```
export CL_ROOT=/path/to/folder-containing-data
cp my-bundle.js $CL_ROOT/
node vrun6.mjs 0 6000 /tmp/out.json my-bundle.js
```

`pk.json` is not served by the site (it returns the SPA HTML). It is in the repo, or rebuild it with the repo's mkpk script.

## Reading the numbers
Each vrun6 shard prints `{n, top1, top5, zero, silent, near, nearWrong, per}`:
- `top1` — expected product first.
- `zero` — no rows at all.
- `silent` — wrong first row with **no** `near` label on the response. This is the number that must not rise.
- `near` — response carried a near/labelled answer; `nearWrong` counts the wrong ones inside it.

Full catalogue = six shards: 0-6000, 6000-12000, 12000-18000, 18000-24000, 24000-30000, 30000-34677.
Baseline to beat (v41 local, and acd46ce3 live): top1 87.0-87.2%, zero 0.3%, silent 0.66-1.39%.
