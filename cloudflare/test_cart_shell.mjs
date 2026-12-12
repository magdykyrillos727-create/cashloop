// The cart screen: no microphone, no assistant call, and it opens on the tap instead of waiting for the server.
// These are the rules the phone showed: the drawer asked for the microphone and hung before it drew anything.
import { readFileSync } from 'node:fs';
let fail = 0;
const ok = (cond, msg) => { if (!cond) { fail++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); };

const html = readFileSync(new URL('./site/index.html', import.meta.url), 'utf8');
const start = html.indexOf('window.openCart=async(force=false)=>');
const end = html.indexOf('window.closeCart=', start);
ok(start > 0 && end > start, 'openCart is in the page');
const openCart = html.slice(start, end);

// 1. Nothing in the cart may start a microphone or speak.
ok(!/armVoice\s*\(/.test(openCart), 'the cart does not arm the microphone');
ok(!/SpeechRecognition|speechSynthesis|getUserMedia/.test(openCart), 'the cart touches no speech or camera API');
ok(!/voicestat/.test(html), 'no voice status line in the drawer');

// 2. The drawer is drawn from what the page holds, before any server call.
const drawAt = openCart.indexOf('drawerLocal()');
const quoteAt = openCart.indexOf("await Q.get(");
ok(drawAt > 0, 'openCart draws the drawer from the page data');
ok(drawAt > 0 && quoteAt > drawAt, 'the drawer is drawn before the quote is requested');

// 3. The cart never talks to the assistant.
ok(!/\/api\/assistant|assistantRespond/.test(openCart), 'the cart makes no assistant call');

// 4. A failed quote is shown, not swallowed: the drawer says so and offers a retry.
ok(/catch\(e\)/.test(openCart), 'the quote failure is caught');
ok(/cartRetry/.test(html), 'the drawer offers a retry');

// 5. The confirm button still goes through the server quote: a cart is never charged from browser numbers.
ok(/onclick="place\(\)"/.test(html), 'the confirm button places the order');
ok(/await Q.get[\s\S]*QT=qt;/.test(openCart), 'the numbers on the drawer come from the quote');

// 6. The first render never guesses a total or offers live confirmation.
const local = html.slice(html.indexOf('function drawerLocal('), html.indexOf('window.cartRetry='));
ok(!/تقدير|estimate/.test(local), 'no estimate label or total');
ok(/disabled/.test(local), 'confirm is disabled until the server responds');
ok(/warmDrawer/.test(html) && /Q.peek/.test(openCart), 'cart saves warm the quote and the drawer reuses the matching one');
ok(!/await loadMe/.test(openCart), 'authentication display does not block the quote');

// 7. The assistant keeps the microphone: this change must not have removed it from there.
const voice = readFileSync(new URL('./site/voice2.js', import.meta.url), 'utf8');
ok(/getUserMedia|SpeechRecognition/.test(voice), 'the assistant still has the microphone');

console.log(fail ? `\n${fail} FAILED` : '\nALL PASS');
process.exit(fail ? 1 : 0);
