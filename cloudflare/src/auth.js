// Accounts and sessions on D1.
//
// One rule shapes this file: a session is a row, not a cookie the edge remembers. D1 is durable, so
// a customer who signs in keeps that session across a Worker restart, a redeploy and a cold start -
// the thing the old host could not do. Nothing here writes money or order state.

// Cloudflare's WebCrypto refuses any PBKDF2 count above 100,000 - "iteration counts above 100000 are
// not supported" - and throws instead of hashing, which reaches the customer as a 1101 error with no
// explanation. 100,000 is the strongest count the platform will run, so that is the count, and the
// stored string keeps recording it so a hash made elsewhere still verifies.
const ITERATIONS = 100000;
const MAX_ITERATIONS = 100000;
const SALT_BYTES = 16;
const KEY_BITS = 256;
const PHONE_RE = /^01\d{9}$/;

const enc = new TextEncoder();
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// PBKDF2-SHA256 through WebCrypto. The stored string records the iteration count so a later change
// can verify an old hash and rehash it, rather than asking every customer to reset a password.
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const key = await crypto.subtle.importKey('raw', enc.encode(String(password)), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' }, key, KEY_BITS);
  return `pbkdf2$${ITERATIONS}$${b64(salt)}$${b64(bits)}`;
}

async function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = Number(parts[1]) || 0;
  if (iterations < 10000) return false;
  // A hash made with a count the platform will not run cannot be verified here; refusing is honest,
  // and no account in this database has one.
  if (iterations > MAX_ITERATIONS) return false;
  const salt = unb64(parts[2]);
  const want = unb64(parts[3]);
  const key = await crypto.subtle.importKey('raw', enc.encode(String(password)), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, key, KEY_BITS));
  if (bits.length !== want.length) return false;
  // constant time: a password check that returns early leaks how much of it was right
  let diff = 0;
  for (let i = 0; i < bits.length; i++) diff |= bits[i] ^ want[i];
  return diff === 0;
}

const newToken = () => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
const digits = (s) => String(s || '').replace(/\D/g, '');

const publicUser = (u) => ({ id: u.id, phone: u.phone, name: u.name, role: u.role || 'customer', created_at: u.created_at });

async function registerUser(env, { phone, name, password }) {
  const ph = digits(phone);
  const nm = String(name || '').trim();
  const pw = String(password || '');
  if (!PHONE_RE.test(ph)) return { error: 'رقم الموبايل لازم يكون ١١ رقم ويبدأ بـ 01', code: 400 };
  if (nm.length < 2) return { error: 'اكتب اسمك', code: 400 };
  if (pw.length < 6) return { error: 'الباسورد ٦ حروف أو أرقام على الأقل', code: 400 };

  const existing = await env.DB.prepare('SELECT * FROM users WHERE phone=?').bind(ph).first();
  if (existing && existing.pass_hash) return { error: 'الرقم ده متسجل بالفعل، سجّل دخول', code: 409 };

  const pass_hash = await hashPassword(pw);
  const token = newToken();
  const now = new Date().toISOString();
  let user;
  if (existing) {
    // A row without a password is a customer the owner added, or one carried over from the old host:
    // the first sign-up on that number claims it instead of creating a second account for the same phone.
    await env.DB.prepare('UPDATE users SET name=?, pass_hash=?, token=?, token_issued_at=?, active=1 WHERE id=?')
      .bind(nm, pass_hash, token, now, existing.id).run();
    user = { ...existing, name: nm, pass_hash, token, active: 1 };
  } else {
    const id = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO users (id,phone,name,pass_hash,token,token_issued_at,active,role) VALUES (?,?,?,?,?,?,1,'customer')")
      .bind(id, ph, nm, pass_hash, token, now).run();
    user = { id, phone: ph, name: nm, pass_hash, token, active: 1, role: 'customer' };
  }
  return { token, user: publicUser(user) };
}

async function loginUser(env, { identifier, password }) {
  const id = String(identifier || '').trim();
  if (!id) return { error: 'اكتب رقمك أو اسم المستخدم', code: 400 };
  // a phone is matched with its digits only, so "0101 234 5678" and "+201012345678" both land
  const user = await env.DB.prepare('SELECT * FROM users WHERE phone=? OR id=?')
    .bind(digits(id), id).first();
  if (!user || !user.pass_hash) return { error: 'بيانات الدخول غير صحيحة', code: 400 };
  if (!(await verifyPassword(password, user.pass_hash))) return { error: 'بيانات الدخول غير صحيحة', code: 400 };
  if (user.active === 0) return { error: 'الحساب موقوف، كلّم الإدارة', code: 403 };
  const token = newToken();
  await env.DB.prepare('UPDATE users SET token=?, token_issued_at=? WHERE id=?').bind(token, new Date().toISOString(), user.id).run();
  return { token, user: publicUser(user) };
}

// The token arrives either as a bearer token or as x-token, the header the storefront already uses.
function tokenFrom(req) {
  const auth = req.headers.get('authorization') || '';
  const bearer = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
  return bearer || req.headers.get('x-token') || '';
}

async function userForToken(env, token) {
  if (!token) return null;
  const user = await env.DB.prepare('SELECT * FROM users WHERE token=?').bind(String(token)).first();
  if (!user || user.active === 0) return null;
  return user;
}

async function logoutUser(env, token) {
  if (!token) return { ok: true };
  await env.DB.prepare('UPDATE users SET token=NULL, token_issued_at=NULL WHERE token=?').bind(String(token)).run();
  return { ok: true };
}

export { registerUser, loginUser, userForToken, logoutUser, tokenFrom, verifyPassword, hashPassword, publicUser };
