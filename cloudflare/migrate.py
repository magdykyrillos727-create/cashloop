#!/usr/bin/env python3
"""Apply the migrations in migrations/ to a D1 database, in order, recording what ran.

    migrate.py [--local] [--db cashloop] [--dir migrations] [--dry-run | --check]
    migrate.py --reconcile [--local]     report (and record) what the two trackers disagree on

Every file is applied once. The applied set lives in a `schema_migrations` table with each
file's sha256, so a migration that was already applied and then edited is refused rather than
silently skipped: the database and the repository would otherwise disagree forever.

Every applied file is ALSO recorded in `d1_migrations`, the table `wrangler d1 migrations`
reads. Two trackers, one truth: without this, a database built by this script looked to
wrangler like it had nothing applied, and `wrangler d1 migrations apply` would re-run every
file and die on the first duplicate column (which is exactly what happened on 19 Dec 2026).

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
    dry = '--dry-run' in args or '--check' in args   # --check is the same thing: say what would run, write nothing
    mdir = 'migrations'
    if '--dir' in args:
        mdir = args[args.index('--dir') + 1]

    run_sql(command="CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, checksum TEXT NOT NULL, applied_at TEXT NOT NULL DEFAULT (datetime('now')));", local=local)
    run_sql(command="CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL);", local=local)
    applied = {r['version']: r['checksum'] for r in query('SELECT version, checksum FROM schema_migrations;', local)}
    in_wrangler = {r['name'] for r in query('SELECT name FROM d1_migrations;', local)}

    # One path, and it refuses to guess. If a file is recorded in wrangler's table but not in this script's
    # table, the two trackers disagree (a database built by hand, or a half-finished migration). Applying
    # anyway would re-run those files and die on the first duplicate column - the failure this script exists
    # to prevent - so say what to run instead of trying.
    if '--reconcile' not in args:
        drift = sorted(f for f in in_wrangler if f not in applied)
        if drift:
            print('REFUSED: the two migration trackers disagree on %d file(s): %s' % (len(drift), ', '.join(drift)), file=sys.stderr)
            print('Run this once, then repeat the same command:', file=sys.stderr)
            print('    python3 migrate.py --reconcile%s' % (' --local' if local else ' --remote'), file=sys.stderr)
            return 1

    # --reconcile: the two trackers must name the same files. Anything this script applied but wrangler does
    # not know about is recorded here, so `wrangler d1 migrations apply` only ever runs what is really new.
    if '--reconcile' in args:
        # Both directions. A database built by this script has schema_migrations rows wrangler has never seen;
        # a database where the files were applied by hand (the live one, 19 Dec 2026) has the opposite. One run
        # makes the two trackers name the same set, so neither runner re-applies a file that is already in.
        to_wrangler = sorted(v for v in applied if v not in in_wrangler)
        to_script = []
        for f in sorted(f for f in os.listdir(mdir) if f.endswith('.sql')):
            if f in in_wrangler and f not in applied:
                to_script.append((f, hashlib.sha256(open(os.path.join(mdir, f), 'rb').read()).hexdigest()))
        if not to_wrangler and not to_script:
            print('trackers agree: %d migrations in both' % len(applied))
            return 0
        for v in to_wrangler:
            print('d1_migrations <- %s' % v, flush=True)
            if not dry:
                run_sql(command="INSERT OR IGNORE INTO d1_migrations (name) VALUES ('%s');" % v, local=local)
        for f, sum_ in to_script:
            print('schema_migrations <- %s' % f, flush=True)
            if not dry:
                run_sql(command="INSERT OR IGNORE INTO schema_migrations (version, checksum) VALUES ('%s','%s');" % (f, sum_), local=local)
        print('reconciled: %d into d1_migrations, %d into schema_migrations' % (len(to_wrangler), len(to_script)))
        return 0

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
        # The same file in wrangler's table, so the two trackers can never drift apart again.
        run_sql(command="INSERT OR IGNORE INTO d1_migrations (name) VALUES ('%s');" % f, local=local)
    print('applied %d migration(s)' % len(pending))
    return 0


if __name__ == '__main__':
    sys.exit(main())
