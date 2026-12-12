"""The production database is never touched by a maintenance script unless it is asked for by name.

Every script in this folder that talks to the live D1 (`wrangler d1 execute --remote`) can rewrite the catalogue,
the settings or a staff token. The one thing that must never happen is a script pointed at production by
accident: a copy-pasted command, a loop over environments, a test that forgot its own flag. So each of them calls
`require_prod(argv, name)` before it does anything, and that exits - before any network call - unless `--prod` is
on the command line.

    python3 scripts/make_seed_live.py seed.sql            # refused, exit 3
    python3 scripts/make_seed_live.py seed.sql --prod     # runs against the live D1

`strip_flags` gives a script its own positional arguments with this module's flags taken out, so `--prod` can
never be mistaken for an output path.
"""
import sys

PROD_FLAG = '--prod'


def require_prod(argv, script):
    """Stop unless the caller said --prod. Returns True when it may go ahead."""
    if PROD_FLAG in list(argv):
        return True
    sys.stderr.write(
        f"{script}: refusing to touch the production database without {PROD_FLAG}.\n"
        f"  This script reads or writes the live D1 (wrangler d1 execute --remote).\n"
        f"  Run it again with {PROD_FLAG} if that is what you mean:\n"
        f"      python3 scripts/{script} <args> {PROD_FLAG}\n")
    sys.exit(3)


def strip_flags(argv):
    """The arguments this module owns, removed, so the script's positional arguments stay positional."""
    return [a for a in list(argv) if a != PROD_FLAG]
