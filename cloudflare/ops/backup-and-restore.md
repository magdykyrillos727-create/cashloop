# Backup and restore

## The rule

Source, schema, migrations and the database files all live in this repository. The owner's
decision of 16 Dec 2026 is that every database file, old and new, is tracked: `real.db` at the
root, the dumps under `backups/`, and any snapshot a later step writes. There is no `.gitignore`
exception for a database file and none is to be added.

That reverses what this file said before - that raw data never enters git. The reversal is
written down here instead of left as a difference to rediscover: he wants the shelf he can
restore from to sit next to the code that reads it, in a private repository, and he accepted
that this puts product rows, order rows and wallet entries in git. Do not re-add an exception
on the old reasoning; the old reasoning was overruled, not forgotten.

## What a backup is

Two independent layers, both needed:

1. **D1 Time Travel.** Every Cloudflare D1 database keeps a continuous history with a
   bookmark per write. The free plan keeps 7 days. Restoring is a single command with a
   timestamp or bookmark, and it restores the database in place:

       npx wrangler d1 time-travel info cashloop
       npx wrangler d1 time-travel restore cashloop --timestamp "2026-12-07T08:56:00Z"

2. **A private dump.** A full SQL export, kept somewhere private as well as in the repo, for the
   case where the Cloudflare account itself is lost:

       npx wrangler d1 export cashloop --remote --output=cashloop.sql
       gzip -9 cashloop.sql

   Keep it somewhere private that he controls, with its checksum recorded next to it. A copy
   also lives in the agent's private file area for now, which is temporary by nature: it is
   not the copy of record.

Alongside the dump, the live app's own catalogue is worth keeping, because it is the only
copy of the prices as the old app has them:

       curl -s https://cashloop.apexweaveapp.com/api/merchants > merchants.json
       curl -s https://cashloop.apexweaveapp.com/api/settings  > settings.json
       # products: /api/merchants/<id>?limit=1000&offset=N, paged until has_more is false

## How a backup is verified

Never trust a dump that has not been restored. Restore it into an isolated SQLite file and
compare row counts against the source:

    python3 - <<'PY'
    import sqlite3, gzip, os
    sql = gzip.open('d1-cashloop.sql.gz', 'rt', encoding='utf-8').read()
    p = '/tmp/restore-check.db'
    if os.path.exists(p): os.remove(p)
    con = sqlite3.connect(p); con.executescript(sql); con.commit()
    for t in ('products','merchants','product_variants','orders','order_items','wallet_entries','carts'):
        print(t, con.execute('SELECT COUNT(*) FROM ' + t).fetchone()[0])
    print('integrity', con.execute('PRAGMA integrity_check').fetchone()[0])
    PY

`wrangler d1 execute --local` is not a reliable restore check for a large dump: it crashes
workerd with a hash table inconsistency on a 7 MB file. SQLite directly is the check.

## The backup taken before this migration

Taken 2026-12-07 at 08:55 UTC (catalogue) and 08:56 UTC (database dump).

- `d1-cashloop.sql.gz`: schema, indexes and every row, 22,018 INSERT statements.
- `catalogue.json.gz`: 5 merchants, 15,523 products as the live API answered.
- `merchants.json`, `settings.json`, `SHA256SUMS`.

Verified by restoring the dump into an isolated SQLite file: products 15,523, merchants 5,
product_variants 6,348, orders 22, order_items 23, wallet_entries 7, carts 23, integrity ok.

## Restoring onto a new database

    gunzip -c d1-cashloop.sql.gz > /tmp/cashloop.sql
    npx wrangler d1 create cashloop            # only if the database is gone
    # put the new database_id into wrangler.toml
    npx wrangler d1 execute cashloop --remote --file=/tmp/cashloop.sql
    npx wrangler deploy                        # the Worker binding follows wrangler.toml

Or rebuild the catalogue from the live snapshot instead of the dump, which is the path a move
to another host uses:

    gunzip -c catalogue.json.gz > /tmp/catalogue.json
    python3 make_seed.py /tmp/catalogue.json > /tmp/seed.sql
    npx wrangler d1 execute cashloop --remote --file=/tmp/seed.sql
