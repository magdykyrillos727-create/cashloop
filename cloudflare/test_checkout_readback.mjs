import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const source = readFileSync(new URL('./site/voice2.js', import.meta.url), 'utf8');
const tap = source.match(/window\.ai2ConfirmIntent = async \(btn\) => \{[\s\S]*?\n\};/)[0];
async function simulate(api) {
  const lines = { '3:42': 1 };
  const g = { window: {}, cart: { m: 3, i: lines }, AI2: { intent: { id: 'test' }, log: [] }, api, ai2CartPayload: () => ({items: [{ product_id: 42, qty: 1 }]}),
    t: (ar) => ar, saveCart() { g.writes++; }, ai2Render() {}, ai2Speak(s) { g.spoken.push(s); }, spoken: [], writes: 0 };
  runInNewContext(tap, g);
  const btn = { disabled: false, textContent: 'أكد الطلب' };
  await g.window.ai2ConfirmIntent(btn);
  return { ...g, btn, lines };
}
const row = { id: 42, public_id: 'CL-TEST-42', status: 'placed' };
for (const reply of [
  async () => { throw Object.assign(new Error('المنتج مش متوفر'), { rule: 'stock' }); },
  async () => null,
  async () => ({ ok: true, public_id: 'phantom-without-row' }),
  async () => ({ order: { ...row, public_id: '  ' } }),
  async () => ({ order: { ...row, status: 'cancelled' } }),
  async () => ({ order: { ...row, id: 'wrong-shape' } }),
  async () => ({ ok: false, error: 'مش متوفر', order: row }),
]) {
  const g = await simulate(reply);
  assert.equal(g.spoken.length, 0);
  assert.equal(g.AI2.log.length, 0);
  assert.equal(g.cart.i, g.lines);
  assert.equal(g.writes, 0);
  assert.equal(g.btn.disabled, false);
  assert.ok(g.AI2.intentNote);
}
for (const already of [false, true]) {
  const g = await simulate(async () => ({ order: row, already }));
  assert.match(g.spoken[0], /CL-TEST-42/);
  assert.match(g.AI2.log[0].t, /CL-TEST-42/);
  assert.equal(Object.keys(g.cart.i).length, 0);
  assert.equal(g.writes, 1);
}
console.log('9/9 checkout readback cases passed');
