#!/usr/bin/env python3
"""Apply the migrations in migrations/ to a D1 database, in order, recording what ran.

    migrate.py [--local] [--db cashloop] [--dir migrations] [--dry-run]

Every file is applied once. The applied set lives in a `schema_migrations` table with each
file's sha256, so a migration that was already applied and then edited is refused rather than
silently skipped: the database and the repository would otherwise disagree forever.

Rebuilding a database from the repository alone is:

    migrate.py --remote          # schema, indexes and the view
    python3 make_seed.py catalogue.json > /tmp/seed.sql
    npx wrangler d1 execute cashloop --remote --file=/tmp/seed.sql

The seed is not in the repository on purpose: it is product data.
"""
import hashlib, json, os, subprocess, sys

DB = 'cashloop'
WRANGLER = ['npx', '-y', 'wrangler@3.114.0']


def run_sql(sql_file=None, command=None, local=False):
    cmd = WRANGLER + ['d1', 'execute', DB, '--local' if local else '--remote', '--json']
    cmd += ['--file=' + sql_file] if sql_file else ['--command', command]
    p = subprocess.run(cmd, capture_output=True, text=True, timeout=600)
    if p.returncode != 0:
        raise SystemExit('wrangler failed on %s\n%s' % (sql_file or command, (p.stderr or p.stdout)[-1200:]))
    return p.stdout


def query(sql, local):
    out = run_sql(command=sql, local=local)
    start = out.find('[')
    data = json.loads(out[start:]) if start >= 0 else []
    return (data[0].get('results') if data else []) or []


def main():
    args = sys.argv[1:]
    local = '--local' in args
    dry = '--dry-run' in args
    mdir = 'migrations'
    if '--dir' in args:
        mdir = args[args.index('--dir') + 1]

    run_sql(command="CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, checksum TEXT NOT NULL, applied_at TEXT NOT NULL DEFAULT (datetime('now')));", local=local)
    applied = {r['version']: r['checksum'] for r in query('SELECT version, checksum FROM schema_migrations;', local)}

    files = sorted(f for f in os.listdir(mdir) if f.endswith('.sql'))
    pending, problems = [], []
    for f in files:
        body = open(os.path.join(mdir, f), 'rb').read()
        sum_ = hashlib.sha256(body).hexdigest()
        if f in applied:
            if applied[f] != sum_:
                problems.append('%s was applied with a different checksum; the file changed after it ran' % f)
            continue
        pending.append((f, sum_))

    if problems:
        for p in problems:
            print('REFUSED: ' + p, file=sys.stderr)
        return 1
    if not pending:
        print('nothing to apply, %d migrations already in the database' % len(applied))
        return 0

    for f, sum_ in pending:
        print('applying %s' % f, flush=True)
        if dry:
            continue
        run_sql(sql_file=os.path.join(mdir, f), local=local)
        run_sql(command="INSERT INTO schema_migrations (version, checksum) VALUES ('%s','%s');" % (f, sum_), local=local)
    print('applied %d migration(s)' % len(pending))
    return 0


if __name__ == '__main__':
    sys.exit(main())
