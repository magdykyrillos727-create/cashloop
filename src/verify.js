// Phone verification, behind one interface and switched off.
//
// Two calls only: ask for a code to be sent, and check the code the customer typed. While nothing is configured
// (sms_verify is 'off') nothing is sent, nothing is checked, and sign-up behaves exactly as it does today. At
// launch the owner sets sms_provider and sms_key and turns sms_verify on; no other code changes, and no provider
// SDK is needed - the provider is called over its own HTTP endpoint with the key he configures.
const C = require('./core');

const conf = db => ({
  on: C.tsetting(db, 'sms_verify') === 'on',
  provider: C.tsetting(db, 'sms_provider'),
  key: C.tsetting(db, 'sms_key'),
});

// Is a code needed for this sign-up right now?
function required(db) { return conf(db).on; }

// Ask for a code. Returns { sent, enabled, reason }. With the switch off it does nothing and says so.
async function sendCode(db, phone) {
  const c = conf(db);
  if (!c.on) return { sent: false, enabled: false, reason: 'التحقق بالرسايل مقفول' };
  if (!c.provider || !c.key) throw new Error('التحقق بالرسايل متشغّل من غير مزود، ظبط المزود والمفتاح الأول');
  // the real provider call goes here at launch: one POST to the provider endpoint with the key and the phone.
  // Until then this is the stub, and it sends nothing.
  return { sent: false, enabled: true, reason: 'المزود متظبطش بعد' };
}

// Check a code. With the switch off there is nothing to check, so it passes: that is what keeps sign-in unchanged.
function checkCode(db, phone, code) {
  const c = conf(db);
  if (!c.on) return { ok: true, enabled: false };
  if (!c.provider || !c.key) throw new Error('التحقق بالرسايل متشغّل من غير مزود');
  return { ok: false, enabled: true, reason: 'المزود متظبطش بعد' };
}

module.exports = { required, sendCode, checkCode, conf };
