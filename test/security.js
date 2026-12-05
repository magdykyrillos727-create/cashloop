// Who may read a consultation, and who may act on one.
//
// This runs against a throwaway copy of the database on its own port: it creates fake customers, two
// fake doctors, a merchant token and a driver token, then tries every way in it can think of to reach
// a case that is not theirs. Nothing here touches the real database or a running server.
//
//   node test/security.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DB_SRC = path.join(ROOT, 'data', 'cashloop.db');
const DB = path.join(os.tmpdir(), 'cashloop-security-' + process.pid + '.db');
const PORT = 4000 + (process.pid % 500);
const BASE = 'http://localhost:' + PORT;

fs.copyFileSync(DB_SRC, DB);
const db = require(path.join(ROOT, 'node_modules', 'better-sqlite3'))(DB);

// fake people, fake tokens: the real rows are untouched
db.prepare("INSERT OR REPLACE INTO customers(id,name,phone,token) VALUES(9001,'عميل تجريبي أ','01090000001','custA'),(9002,'عميل تجريبي ب','01090000002','custB')").run();
db.prepare("INSERT OR REPLACE INTO users(id,role,name,phone,customer_id,token,active) VALUES(9001,'customer','عميل تجريبي أ','01090000001',9001,'custA',1),(9002,'customer','عميل تجريبي ب','01090000002',9002,'custB',1)").run();
db.prepare("UPDATE users SET token='merchtok' WHERE username='merchant1'").run();
db.prepare("UPDATE users SET token='drivertok' WHERE role='driver' LIMIT 1").run();

const call = async (method, p, { token, staff, body } = {}) => {
  const h = { 'content-type': 'application/json' };
  if (token) h['x-token'] = token;
  if (staff) h['x-staff-token'] = staff;
  const r = await fetch(BASE + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  let j = null; try { j = await r.json(); } catch (e) {}
  return { status: r.status, j, text: JSON.stringify(j) };
};

const out = [];
const check = (name, ok, detail) => out.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);

(async () => {
  const srv = spawn(process.execPath, [path.join(ROOT, 'src', 'server.js')], {
    env: { ...process.env, PORT: String(PORT), DB_FILE: DB, GEMINI_API_KEY: '' },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  const stop = () => { try { srv.kill(); } catch (e) {} };
  process.on('exit', stop);
  for (let i = 0; i < 100; i++) {
    try { const r = await fetch(BASE + '/api/settings'); if (r.ok) break; } catch (e) {}
    await new Promise(r => setTimeout(r, 100));
  }
  try {
    const admin = (await call('POST', '/api/staff/login', { body: { username: 'admin', password: 'admin123' } })).j.token;
    const d1 = (await call('POST', '/api/admin/doctors', { staff: admin, body: { name: 'د. تجريبي أ', username: 'docfake1', password: 'pass1234' } })).j.id;
    const d2 = (await call('POST', '/api/admin/doctors', { staff: admin, body: { name: 'د. تجريبي ب', username: 'docfake2', password: 'pass1234' } })).j.id;
    const t1 = (await call('POST', '/api/staff/login', { body: { username: 'docfake1', password: 'pass1234' } })).j.token;
    const t2 = (await call('POST', '/api/staff/login', { body: { username: 'docfake2', password: 'pass1234' } })).j.token;
    const sp = db.prepare('SELECT id FROM consult_specialties WHERE active=1 LIMIT 1').get();
    const MARK = 'ZZCASE' + Math.random().toString(36).slice(2, 7);

    const made = await call('POST', '/api/consult', { token: 'custA', body: { specialty_id: sp.id, complaint: `${MARK} عندي صداع مستمر من اسبوع وضغطي متكرر`, method: 'cash' } });
    const cid = made.j.id;
    check('a customer can open a case', made.status === 200 && !!cid, 'status ' + made.status);

    // 1. the queue does not carry the case text before it is assigned
    const board = await call('GET', '/api/doctor/board', { staff: t1 });
    check('1 the queue hides the case text before assignment', !board.text.includes(MARK), board.text.includes(MARK) ? 'the complaint text is in the queue payload' : 'queue has no complaint text');
    check('1b the queue carries no phone number', !/01\d{9}/.test(board.text), 'payload length ' + board.text.length);

    // 2. who can read it
    const mList = await call('GET', '/api/staff/consults', { staff: 'merchtok' });
    check('2a a merchant cannot list consultations', mList.status === 401 || mList.status === 403, 'status ' + mList.status + (mList.text.includes(MARK) ? ', and the case text came back' : ''));
    const mThread = await call('GET', '/api/staff/consults/' + cid, { staff: 'merchtok' });
    check('2b a merchant cannot read the thread', [401, 403, 404].includes(mThread.status), 'status ' + mThread.status + (mThread.text.includes(MARK) ? ', and the case text came back' : ''));
    const other = await call('GET', '/api/consult/' + cid, { token: 'custB' });
    check('2c another customer cannot read it', [403, 404].includes(other.status), 'status ' + other.status + (other.text.includes(MARK) ? ', and the case text came back' : ''));
    const d2read = await call('GET', '/api/doctor/consults/' + cid, { staff: t2 });
    check('2d another doctor cannot read it before it is theirs', [403, 404].includes(d2read.status), 'status ' + d2read.status);
    const own = await call('GET', '/api/consult/' + cid, { token: 'custA' });
    check('2e the customer still reads his own case', own.status === 200 && own.text.includes(MARK), 'status ' + own.status);

    // 3. acting on a case that is not theirs
    const mReply = await call('POST', '/api/staff/consults/' + cid + '/reply', { staff: 'merchtok', body: { text: 'رد من تاجر' } });
    check('3a a merchant cannot reply on a case', mReply.status === 401 || mReply.status === 403, 'status ' + mReply.status);
    const mAccept = await call('POST', '/api/staff/consults/' + cid + '/accept', { staff: 'merchtok', body: { doctor: 'تاجر' } });
    check('3b a merchant cannot accept a case', mAccept.status === 401 || mAccept.status === 403, 'status ' + mAccept.status);
    const custCancel = await call('POST', '/api/consult/' + cid + '/cancel', { token: 'custB' });
    check('3c another customer cannot cancel it', [403, 404].includes(custCancel.status), 'status ' + custCancel.status);
    const custMsg = await call('POST', '/api/consult/' + cid + '/message', { token: 'custB', body: { text: 'رسالة من عميل تاني' } });
    check('3d another customer cannot write in it', [403, 404].includes(custMsg.status), 'status ' + custMsg.status);
    const driverBoard = await call('GET', '/api/staff/consults', { staff: 'drivertok' });
    check('3e a driver cannot open the consultation desk', driverBoard.status === 401, 'status ' + driverBoard.status);

    // 4. assignment holds: only one doctor ends up with the case
    const take1 = await call('POST', '/api/doctor/consults/' + cid + '/take', { staff: t1 });
    check('4a the first doctor can take it', take1.status === 200, 'status ' + take1.status);
    const take2 = await call('POST', '/api/doctor/consults/' + cid + '/take', { staff: t2 });
    check('4b a second doctor cannot take it away', take2.status >= 400, 'status ' + take2.status);
    const d2read2 = await call('GET', '/api/doctor/consults/' + cid, { staff: t2 });
    check('4c another doctor still cannot read it after assignment', [403, 404].includes(d2read2.status), 'status ' + d2read2.status);

    // 5. admin access is explicit and leaves a line behind
    const adminRead = await call('GET', '/api/doctor/consults/' + cid + '?doctor_id=' + d1, { staff: admin });
    check('5a an admin can open a case', adminRead.status === 200, 'status ' + adminRead.status);
    let auditRows = 0;
    try { auditRows = db.prepare("SELECT COUNT(*) n FROM audit_log WHERE target='consultation' AND target_id=?").get(cid).n; } catch (e) { auditRows = -1; }
    check('5b that admin read is audited', auditRows > 0, auditRows < 0 ? 'no audit_log table' : 'audit rows for this case: ' + auditRows);
    await call('POST', '/api/staff/consults/' + cid + '/close', { staff: admin });
    const actions = db.prepare("SELECT action FROM audit_log WHERE target='consultation' AND target_id=? ORDER BY id").all(cid).map(r => r.action);
    check('5c an admin close is audited', actions.includes('consult.close'), actions.join(',') || 'no rows');
    check('5d an admin read is audited by name', actions.filter(a => a === 'consult.read').length > 0, actions.join(','));
    const list = await call('GET', '/api/staff/consults', { staff: admin });
    check('5e the admin desk still works', list.status === 200 && Array.isArray(list.j.open), 'status ' + list.status);

    // 6. opening a case never calls the model
    const budgetBefore = (await call('GET', '/api/ai/budget', { staff: admin })).j;
    await call('POST', '/api/consult', { token: 'custA', body: { specialty_id: sp.id, complaint: `${MARK}B تفاصيل حالة تانية للاختبار`, method: 'cash' } });
    const budgetAfter = (await call('GET', '/api/ai/budget', { staff: admin })).j;
    const used = b => b.models.reduce((a, m) => a + (m.limit - m.left), 0);
    check('6 creating a case makes no model call', used(budgetBefore) === used(budgetAfter), `model calls before ${used(budgetBefore)}, after ${used(budgetAfter)}`);
  } catch (e) {
    out.push('FAIL  the suite itself stopped: ' + e.message);
  }
  stop();
  try { fs.unlinkSync(DB); } catch (e) {}
  console.log(out.join('\n'));
  const failed = out.filter(l => l.startsWith('FAIL')).length;
  console.log(failed ? `\n${failed} failed` : `\n${out.length} passed`);
  process.exit(failed ? 1 : 0);
})();
