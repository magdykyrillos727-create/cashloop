#!/usr/bin/env python3
"""Write seed.sql from the live database: the catalogue, and nothing about a customer.

    python3 scripts/make_seed_live.py [out.sql]

The repository carries seed.sql so a fresh D1 rebuilds the catalogue that is live. The old generator
(make_seed.py) reads a catalogue.json written for the site build, which carries what a card needs and not what
the database has: it lost the hidden rows, the variants' kind and unit label, the store sections' order, the
aliases and the cashback rules. That is how the committed seed came to describe 15,523 products while the shelf
had 18,067.

This reads the catalogue tables themselves, page by page, and writes INSERT OR REPLACE statements with explicit
column names. Only catalogue tables: no users, carts, orders, wallet entries, staff tokens or model usage.
Settings are copied except the derived caches and the runtime counters, which are rebuilt on their own.
"""
import json, os, subprocess, sys
from _prodguard import require_prod, strip_flags

DB = 'cashloop'
WRANGLER = ['npx', '-y', 'wrangler@3.114.0']
ARGS = strip_flags(sys.argv)
OUT = ARGS[1] if len(ARGS) > 1 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'seed.sql')
PAGE = 500

# Order matters: merchants and products before the rows that point at them.
TABLES = ['merchants', 'store_sections', 'products', 'product_variants', 'product_aliases', 'cashback_rules']
SETTINGS_SKIP_PREFIX = ('model_cool_', 'model_daily_limit_', 'pharmacy_hints_', 'publish_last_at')


def query(sql):
    p = subprocess.run(WRANGLER + ['d1', 'execute', DB, '--remote', '--json', '--command', sql],
                       capture_output=True, text=True, timeout=300)
    if p.returncode != 0:
        raise SystemExit('d1 query failed: ' + (p.stderr or p.stdout)[-600:])
    d = json.loads(p.stdout)
    return d[0]['results']


def literal(v):
    if v is None:
        return 'NULL'
    if isinstance(v, bool):
        return '1' if v else '0'
    if isinstance(v, (int, float)):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"


def columns_of(table):
    rows = query("SELECT name FROM pragma_table_info('%s')" % table)
    return [r['name'] for r in rows]


def rows_of(table, cols, where=''):
    out, offset = [], 0
    order = 'id' if 'id' in cols else cols[0]
    while True:
        rows = query('SELECT %s FROM %s %s ORDER BY %s LIMIT %d OFFSET %d'
                     % (', '.join('"%s"' % c for c in cols), table, where, order, PAGE, offset))
        out.extend(rows)
        if len(rows) < PAGE:
            return out
        offset += PAGE


def main():
    parts = ['-- generated from the live database by scripts/make_seed_live.py; catalogue only\n',
             'PRAGMA foreign_keys=OFF;\n']
    counts = {}
    for table in TABLES:
        cols = columns_of(table)
        rows = rows_of(table, cols)
        counts[table] = len(rows)
        head = 'INSERT OR REPLACE INTO %s (%s) VALUES\n' % (table, ','.join('"%s"' % c for c in cols))
        for i in range(0, len(rows), 100):
            chunk = rows[i:i + 100]
            parts.append(head + ',\n'.join('(' + ','.join(literal(r.get(c)) for c in cols) + ')' for r in chunk) + ';\n')

    scol = columns_of('settings')
    srows = [r for r in query('SELECT %s FROM settings ORDER BY key' % ', '.join('"%s"' % c for c in scol))
             if not str(r.get('key', '')).startswith(SETTINGS_SKIP_PREFIX)]
    counts['settings'] = len(srows)
    if srows:
        parts.append('INSERT OR REPLACE INTO settings (%s) VALUES\n' % ','.join('"%s"' % c for c in scol)
                     + ',\n'.join('(' + ','.join(literal(r.get(c)) for c in scol) + ')' for r in srows) + ';\n')

    text = ''.join(parts)
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(text)
    print('%s: %d bytes' % (OUT, len(text)))
    print(json.dumps(counts, ensure_ascii=False))


if __name__ == '__main__':
    require_prod(sys.argv, 'make_seed_live.py')
    main()
