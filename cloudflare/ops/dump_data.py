#!/usr/bin/env python3
"""Dump a D1 database's data as SQL, table by table.

    python3 ops/dump_data.py --remote --out backup/cashloop-2026-12-19.data.sql

Why this exists: `wrangler d1 export` refuses any database that has a virtual table, and this one has
`products_fts` (FTS5). The documented export therefore cannot run at all:

    D1 Export error: cannot export databases with virtual tables (like FTS5)

So the dump is built from `SELECT *` per table through `wrangler d1 execute --json`. The schema is not
included on purpose: the schema is `migrations/`, and the FTS index is rebuilt from `products` by
`0008_products_fts.sql`. What is irreplaceable is the rows, and that is what this writes.

Each table becomes `DELETE FROM t;` followed by INSERT statements in one transaction, so the file restores
into a database whose schema is already migrated. FTS shadow tables (`*_fts*`) are skipped and reported.
"""
import argparse
import json
import os
import subprocess
import sys

WRANGLER = ['npx', '-y', 'wrangler@3.114.0']


def run_sql(db, sql, remote):
    cmd = WRANGLER + ['d1', 'execute', db, '--remote' if remote else '--local', '--json', '--command', sql]
    p = subprocess.run(cmd, capture_output=True, text=True, timeout=900)
    if p.returncode != 0:
        raise SystemExit('wrangler failed on: %s\n%s' % (sql[:120], (p.stderr or p.stdout)[-800:]))
    out = p.stdout
    start = out.find('[')
    if start < 0:
        return []
    data = json.loads(out[start:])
    return (data[0].get('results') if data else []) or []


def q(v):
    if v is None:
        return 'NULL'
    if isinstance(v, bool):
        return '1' if v else '0'
    if isinstance(v, (int, float)):
        return str(v)
    if isinstance(v, bytes):
        return "X'%s'" % v.hex()
    return "'" + str(v).replace("'", "''") + "'"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--db', default='cashloop')
    ap.add_argument('--remote', action='store_true')
    ap.add_argument('--out', required=True)
    ap.add_argument('--tables', default='')
    ap.add_argument('--append', action='store_true')
    args = ap.parse_args()

    tables = run_sql(args.db,
                     "SELECT name, sql FROM sqlite_master WHERE type='table' "
                     "AND name NOT LIKE 'sqlite_%' ORDER BY name",
                     args.remote)
    # A virtual table (FTS5 here) and every shadow table it creates are rebuildable from `products`, and they
    # are what made `wrangler d1 export` refuse in the first place. Skip the whole family.
    virtual = [r['name'] for r in tables if r.get('sql') and 'VIRTUAL TABLE' in r['sql'].upper()]
    names = [r['name'] for r in tables
             if not any(r['name'] == v or r['name'].startswith(v + '_') for v in virtual)]
    if virtual:
        print('virtual tables skipped with their shadows: %s' % ', '.join(virtual), flush=True)
    print('tables: %d (%s)' % (len(names), ', '.join(names)), flush=True)

    skipped, total = [], 0
    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    if args.tables:
        names = [n for n in names if n in args.tables.split(',')]
    with open(args.out, 'a' if args.append else 'w', encoding='utf-8') as f:
        f.write('-- data-only dump of D1 %s (%s)\n' % (args.db, 'remote' if args.remote else 'local'))
        f.write('-- schema is migrations/; FTS shadow tables are skipped and rebuild from products\n')
        if not args.append:
            f.write('BEGIN;\n')
        for name in names:
            try:
                rows = run_sql(args.db, 'SELECT * FROM "%s"' % name, args.remote)
            except SystemExit as e:
                skipped.append(name)
                print('  skip %s: %s' % (name, str(e)[:120]), flush=True)
                continue
            if not rows:
                print('  %-22s 0 rows' % name, flush=True)
                continue
            cols = list(rows[0].keys())
            f.write('\n-- %s: %d rows\nDELETE FROM "%s";\n' % (name, len(rows), name))
            for r in rows:
                f.write('INSERT INTO "%s" (%s) VALUES (%s);\n' % (
                    name, ','.join('"%s"' % c for c in cols), ','.join(q(r[c]) for c in cols)))
            total += len(rows)
            print('  %-22s %d rows' % (name, len(rows)), flush=True)
        if not args.tables:
            f.write('\nCOMMIT;\n')

    size = os.path.getsize(args.out)
    print('\nwrote %s: %d rows in %d tables, %.1f MB' % (args.out, total, len(names) - len(skipped), size / 1e6))
    if skipped:
        print('skipped (virtual/shadow): %s' % ', '.join(skipped))


if __name__ == '__main__':
    main()
