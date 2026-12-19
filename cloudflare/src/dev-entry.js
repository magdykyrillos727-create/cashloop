// Local development entry.
//
// The Worker module exports a few named constants (LIVE_SYSTEM and friends) next to its default handler.
// The deployed bundle tree-shakes them away, but `wrangler dev` loads the module as-is and treats every
// named export as a handler, so it refuses to start: "Incorrect type for map entry 'LIVE_SYSTEM'".
// This file re-exports only the default handler, which is all the runtime needs.
//
// Run the Worker locally with:
//   npx -y wrangler@3.114.0 dev -c wrangler.dev.toml
import worker from './index.js';
export default worker;
