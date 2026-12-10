// The cart screen: no microphone, no assistant call, and it opens on the tap instead of waiting for the server.
// These are the rules the phone showed: the drawer asked for the microphone and hung before it drew anything.
import { readFileSync } from 'node:fs';
let fail = 0;
const ok = (cond, msg) => { if (!cond) { fail++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); };

const html = readFileSync(new URL('./site/index.html', import.meta.url), 'utf8');
const start = html.indexOf('window.openCart=async()=>');
const end = html.indexOf('window.closeCart=', start);
ok(start > 0 && end > start, 'openCart is in the page');
const openCart = html.slice(start, end);

// 1. Nothing in the cart may start a microphone or speak.
ok(!/armVoice\s*\(/.test(openCart), 'the cart does not arm the microphone');
ok(!/SpeechRecognition|speechSynthesis|getUserMedia/.test(openCart), 'the cart touches no speech or camera API');
ok(!/voicestat/.test(html), 'no voice status line in the drawer');

// 2. The drawer is drawn from what the page holds, before any server call.
const drawAt = openCart.indexOf('drawerLocal()');
const quoteAt = openCart.indexOf("api('/quote'");
ok(drawAt > 0, 'openCart draws the drawer from the page data');
ok(drawAt > 0 && quoteAt > drawAt, 'the drawer is drawn before the quote is requested');

// 3. The cart never talks to the assistant.
ok(!/\/api\/assistant|assistantRespond/.test(openCart), 'the cart makes no assistant call');

// 4. A failed quote is shown, not swallowed: the drawer says so and offers a retry.
ok(/catch\(e\)/.test(openCart), 'the quote failure is caught');
ok(/cartRetry/.test(html), 'the drawer offers a retry');

// 5. The confirm button still goes through the server quote: a cart is never charged from browser numbers.
ok(/onclick="place\(\)"/.test(html), 'the confirm button places the order');
ok(/let qt=null;[\s\S]*QT=qt;/.test(openCart), 'the numbers on the drawer come from the quote');

// 6. The first render says, in words, that it is an estimate, and it never offers a live confirm.
const local = html.slice(html.indexOf('function drawerLocal('), html.indexOf('window.cartRetry='));
ok(/تقدير/.test(local), 'the first render labels its total an estimate');
ok(/disabled/.test(local), 'the failure state shows the confirm button switched off');
ok(/estimate/.test(local), 'and says it in English too');
ok(/_local/.test(html), 'the full invoice marks numbers that came from the page catalogue as an estimate');
const api = readFileSync(new URL('./site/static-api.js', import.meta.url), 'utf8');
ok(/q\._local\s*=\s*true/.test(api), 'a quote answered from the page catalogue says so');

// 7. The assistant keeps the microphone: this change must not have removed it from there.
const voice = readFileSync(new URL('./site/voice2.js', import.meta.url), 'utf8');
ok(/getUserMedia|SpeechRecognition/.test(voice), 'the assistant still has the microphone');

console.log(fail ? `\n${fail} FAILED` : '\nALL PASS');
process.exit(fail ? 1 : 0);
