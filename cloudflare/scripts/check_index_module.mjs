// The index the Worker ships is built at deploy time and is not in the repository. This compares the build in hand
// with the checksum the repository records, so the release that runs is the one that was measured - a rebuild from a
// catalogue that moved by one row used to be invisible.
//
//   node scripts/check_index_module.mjs [path-to-generated-file]
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const file = process.argv[2] || join(here, '..', 'src', 'skel_data.generated.js');
const want = readFileSync(join(here, '..', 'src', 'skel_data.sha256'), 'utf8').trim();
const got = createHash('sha256').update(readFileSync(file)).digest('hex');
if (got !== want) {
  console.error(`index mismatch\n  measured: ${want}\n  in hand : ${got}`);
  process.exit(1);
}
console.log('index matches the measured build', got.slice(0, 16));
