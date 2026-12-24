#!/usr/bin/env python3
"""Build a SQLite database from the repository alone: the migrations, then seed.sql.

    python3 scripts/build_bench_db.py /tmp/bench.db

The bench tests read a local database (CL_DB, default /tmp/bench.db). On a developer's machine that file was
built by hand and never committed, so a clean checkout - a CI runner, a handover, a new laptop - could not run
them at all: five test files died with "unable to open database file" and the suite has been red on every push
since the workflow was written. This makes the database reproducible from what the repository already carries.

A migration that needs D1-only syntax is skipped with a printed reason, the same way
scripts/export_catalogue_sqlite.py builds its snapshot database: the tables the tests read still exist, and a
skip is printed, never swallowed.
"""
import glob
import os
import sqlite3
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/bench.db'
# --seed PATH: a seed.sql made from the live catalogue (make_seed.py catalogue.json), for a bench database that
# holds the real shelf instead of the snapshot the repository carries.
SEED = None
if '--seed' in sys.argv:
    SEED = sys.argv[sys.argv.index('--seed') + 1]


def main():
    if os.path.exists(OUT):
        os.remove(OUT)
    con = sqlite3.connect(OUT)
    applied = skipped = 0
    for f in sorted(glob.glob(os.path.join(ROOT, 'migrations', '*.sql'))):
        try:
            con.executescript(open(f, encoding='utf-8').read())
            applied += 1
        except Exception as exc:  # noqa: BLE001 - a D1-only statement, reported not hidden
            skipped += 1
            print('skip %s: %s' % (os.path.basename(f), exc))
    con.executescript(open(SEED or os.path.join(ROOT, 'seed.sql'), encoding='utf-8').read())
    con.commit()
    n = con.execute('SELECT count(*) FROM products').fetchone()[0]
    m = con.execute('SELECT count(*) FROM merchants').fetchone()[0]
    con.close()
    print('built %s: %d migrations applied, %d skipped, %d products, %d merchants' % (OUT, applied, skipped, n, m))
    if n == 0:
        sys.exit('STOP: the database has no products - seed.sql did not load')


if __name__ == '__main__':
    main()
