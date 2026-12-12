#!/usr/bin/env python3
"""Mint a staff token and store only its hash.

    make_staff_token.py --role merchant --merchant 3 --label "pharmacy counter"
    make_staff_token.py --role admin --label "admin"

The token is printed once and never stored: the database keeps the sha256, so a copy of the
database does not hand anyone a login. Revoke by setting revoked_at.
"""
import argparse, hashlib, secrets, subprocess, sys
import sys
from _prodguard import require_prod

WRANGLER = ['npx', '-y', 'wrangler@3.114.0']


def run(sql):
    p = subprocess.run(WRANGLER + ['d1', 'execute', 'cashloop', '--remote', '--json', '--command', sql],
                       capture_output=True, text=True, timeout=300)
    if p.returncode != 0:
        raise SystemExit((p.stderr or p.stdout)[-800:])
    return p.stdout


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--role', choices=['merchant', 'admin'], required=True)
    ap.add_argument('--merchant', type=int, default=None)
    ap.add_argument('--label', default='')
    a = ap.parse_args()
    if a.role == 'merchant' and not a.merchant:
        sys.exit('a merchant token needs --merchant')

    token = secrets.token_urlsafe(24)
    h = hashlib.sha256(token.encode()).hexdigest()
    mid = 'NULL' if a.role == 'admin' else str(a.merchant)
    label = a.label.replace("'", "''")
    run("INSERT INTO staff_tokens (token_hash, merchant_id, role, label) VALUES ('%s', %s, '%s', '%s');"
        % (h, mid, a.role, label))
    print('token (shown once):', token)
    print('role:', a.role, 'merchant:', mid, 'label:', a.label or '-')


if __name__ == '__main__':
    require_prod(sys.argv, 'make_staff_token.py')
    main()
