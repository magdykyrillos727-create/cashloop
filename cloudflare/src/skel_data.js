// The name index the Worker imports. The file next to this one is generated at deploy time
// (scripts/build_index_module.mjs) from the live catalogue, and it is not in the repository: it is 12 MB of bytes
// that are a build artifact, not source.
//
// A fresh clone has no generated file, so this wrapper imports it when it is there and reports nothing when it is
// not. With nothing there the Worker builds the same index from D1 on first use - the path every test already takes
// with SKEL_FROM_DB - so `git clone && npm i && node run_tests.mjs` works before anything is built.
let _loaded = null;
export const INDEX_B64 = '';
export async function loadIndexB64() {
  if (_loaded !== null) return _loaded;
  try {
    const mod = await import('./skel_data.generated.js');
    _loaded = (mod && mod.INDEX_B64) || '';
  } catch {
    _loaded = '';
  }
  return _loaded;
}
