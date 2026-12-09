/* The merchant sheet: one shop, its products and its prices, on a phone.
   This is the write path for a shop that has no old server behind it any more. It talks to the Worker's
   /staff endpoints with the shop's staff token, which lives on this phone and nowhere else.
   No customer account is created and no customer sign-in screen is invented: the code is the shop's. */
(function () {
  const QP = new URLSearchParams(location.search);
  // ?api= is for testing against a local Worker; on the site the shell already knows its API base.
  const BASE = QP.get('api') || window.__API_BASE || '';
  const KEY = 'cl_staff';
  const getTok = () => { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } };
  const setTok = (v) => { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch (e) {} };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (c) => (c % 100 === 0 ? String(c / 100) : (c / 100).toFixed(2));

  const S = { shop: null, products: [], categories: [], total: 0, q: '', offset: 0, limit: 30, loading: false, msg: null, adding: false, edits: [] };

  async function sapi(path, opts) {
    const o = opts || {};
    const r = await fetch(BASE + path, {
      method: o.method || 'GET',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + getTok() },
      body: o.body ? JSON.stringify(o.body) : undefined,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || 'مش قادر أوصل للسيرفر'), { status: r.status });
    return j;
  }

  const css = `<style>
  .staff{padding:12px 14px 90px}
  .staff h2{margin:6px 0 10px}
  .staff .srow{display:flex;align-items:center;gap:8px;border:1px solid #e7e2df;border-radius:14px;padding:10px;margin-bottom:8px;background:#fff}
  .staff .srow .nm{flex:1;min-width:0}
  .staff .srow .nm b{display:block;font-size:14px;line-height:1.3}
  .staff .srow .nm i{font-style:normal;color:#8a817c;font-size:12px}
  .staff .pbox{display:flex;align-items:center;gap:6px}
  .staff input.p{width:74px;padding:9px 8px;border:1px solid #d9d2cd;border-radius:10px;font-size:15px;text-align:center;font-variant-numeric:tabular-nums}
  .staff .save{border:0;border-radius:10px;background:#7b0d17;color:#fff;padding:9px 12px;font-size:13px}
  .staff .save[disabled]{opacity:.45}
  .staff .ok{color:#1d7a3a;font-size:12px}
  .staff .tog{border:1px solid #d9d2cd;background:#fff;border-radius:999px;padding:6px 9px;font-size:12px}
  .staff .tog.on{background:#eaf6ee;border-color:#bfe3c9;color:#1d7a3a}
  .staff .tog.off{background:#fdecec;border-color:#f3c9c9;color:#a52121}
  .staff .bar{position:sticky;top:0;background:#fbf8f6;padding:8px 0;z-index:3}
  .staff .muted{color:#8a817c;font-size:12px}
  .staff .addform{display:grid;gap:8px}
  .staff .addform input,.staff .addform select{padding:11px;border:1px solid #d9d2cd;border-radius:11px;font-size:15px}
  .staff .bigbtn{width:100%;border:0;border-radius:12px;background:#7b0d17;color:#fff;padding:13px;font-size:15px}
  .staff .ghost{width:100%;border:1px solid #d9d2cd;background:#fff;border-radius:12px;padding:12px;font-size:14px}
  .staff .err{background:#fdecec;border:1px solid #f3c9c9;color:#a52121;border-radius:12px;padding:10px;font-size:13px}
  </style>`;

  function gate(msg) {
    return `${css}<div class="staff"><h2>ورقة المحل</h2>
      <div class="card sub">اكتب كود المحل اللي اتدّاك. الكود بيفضل على الموبايل ده ومش بيتطلب تاني.</div>
      ${msg ? `<div class="err">${esc(msg)}</div>` : ''}
      <div class="addform" style="margin-top:10px">
        <input id="staffcode" placeholder="كود المحل" autocomplete="off" spellcheck="false">
        <button class="bigbtn" onclick="staffEnter()">دخول</button>
      </div></div>`;
  }

  function rowsHtml() {
    if (!S.products.length) return `<div class="card sub">مفيش منتجات بالاسم ده.</div>`;
    return S.products.map((p) => `
      <div class="srow" data-id="${p.id}">
        <div class="nm"><b>${esc(p.name_ar)}</b><i>${esc(p.sku || '')}${p.category ? ' · ' + esc(p.category) : ''}</i></div>
        <div class="pbox">
          <input class="p" id="pr-${p.id}" inputmode="decimal" value="${p.price_on_request ? '' : money(p.price_cents)}" placeholder="عند الطلب">
          <button class="save" id="sv-${p.id}" onclick="staffSave(${p.id})">حفظ</button>
        </div>
        <button class="tog ${p.in_stock ? 'on' : 'off'}" id="st-${p.id}" onclick="staffStock(${p.id})">${p.in_stock ? 'متوفر' : 'خلص'}</button>
      </div>`).join('');
  }

  function body() {
    const m = S.shop || {};
    return `${css}<div class="staff">
      <h2>${esc(m.name || 'ورقة المحل')}</h2>
      <div class="bar">
        <input class="search" id="sq2" value="${esc(S.q)}" placeholder="ابحث بالاسم أو الـ sku" oninput="staffSearch(this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();staffSearch(this.value,true)}">
        <div class="muted" style="margin:6px 0 0">${S.total} منتج${S.q ? ' بالبحث ده' : ''}</div>
      </div>
      ${S.msg ? `<div class="err">${esc(S.msg)}</div>` : ''}
      <div id="staffrows">${rowsHtml()}</div>
      <button class="ghost" style="margin:8px 0 16px" onclick="staffMore()">${S.products.length < S.total ? 'شوف كمان' : 'مفيش أكتر'}</button>
      <button class="ghost" style="margin-bottom:16px" onclick="staffAddOpen()">+ ضيف منتج</button>
      <div id="staffadd"></div>
      <div class="card" style="margin-bottom:12px">
        <b>الأقسام</b>
        <div class="muted" style="margin:6px 0">${S.categories.map((c) => `${esc(c.category || 'بدون قسم')} (${c.n})`).join(' · ') || 'مفيش'}</div>
        <div class="addform">
          <input id="catfrom" placeholder="اسم القسم الحالي">
          <input id="catto" placeholder="الاسم الجديد">
          <button class="ghost" onclick="staffCat()">غيّر اسم القسم</button>
        </div>
      </div>
      <div class="card">
        <b>آخر التغييرات</b>
        <div class="muted" style="margin-top:6px">${S.edits.map((e) => `${esc(e.name_ar || e.note || '')} — ${esc(e.field || e.action)} ${e.old_value !== null ? esc(e.old_value) + ' ← ' : ''}${esc(e.new_value || '')}`).join('<br>') || 'مفيش تغييرات لسه'}</div>
      </div>
      <button class="ghost" style="margin-top:12px" onclick="staffOut()">خروج من ورقة المحل</button>
    </div>`;
  }

  function paint(html) {
    const app = document.getElementById('app');
    if (app) app.innerHTML = html;
  }

  async function load() {
    const j = await sapi('/staff/shelf?limit=' + S.limit + '&offset=' + S.offset + (S.q ? '&q=' + encodeURIComponent(S.q) : ''));
    S.shop = j.merchant;
    S.total = j.total;
    S.categories = j.categories || [];
    S.products = S.offset ? S.products.concat(j.products || []) : j.products || [];
    try { const e = await sapi('/staff/edits?limit=8'); S.edits = e.edits || []; } catch (_) { S.edits = []; }
  }

  window.staffEnter = async function () {
    const el = document.getElementById('staffcode');
    const v = (el && el.value || '').trim();
    if (!v) return;
    setTok(v);
    S.msg = null;
    try {
      await load();
      paint(body());
    } catch (e) {
      setTok('');
      paint(gate(e.status === 401 ? 'الكود مش صح' : e.message));
    }
  };

  window.staffSearch = function (v, now) {
    S.q = String(v || '');
    clearTimeout(window.__sqT);
    window.__sqT = setTimeout(async () => {
      S.offset = 0; S.products = [];
      try { await load(); const box = document.getElementById('staffrows'); if (box) box.innerHTML = rowsHtml(); const cnt = document.querySelector('.staff .muted'); if (cnt) cnt.textContent = S.total + ' منتج' + (S.q ? ' بالبحث ده' : ''); }
      catch (e) { S.msg = e.message; }
    }, now ? 0 : 300);
  };

  window.staffMore = async function () {
    S.offset = S.products.length;
    try { await load(); paint(body()); } catch (e) { S.msg = e.message; paint(body()); }
  };

  window.staffSave = async function (id) {
    const inp = document.getElementById('pr-' + id);
    const btn = document.getElementById('sv-' + id);
    const raw = (inp && inp.value || '').trim();
    const bodyReq = { id };
    if (raw === '') bodyReq.price_on_request = 1;
    else {
      const n = Number(raw.replace(/[^\d.]/g, ''));
      if (!isFinite(n) || n < 0) { inp.value = ''; S.msg = 'السعر مش رقم'; paint(body()); return; }
      bodyReq.price = n;
      bodyReq.price_on_request = 0;
    }
    if (btn) { btn.disabled = true; btn.textContent = '...'; }
    try {
      const j = await sapi('/staff/product', { method: 'POST', body: bodyReq });
      const p = S.products.find((x) => x.id === id);
      if (p && j.product) Object.assign(p, j.product);
      S.msg = null;
      paint(body());
    } catch (e) {
      S.msg = e.message;
      paint(body());
    }
  };

  window.staffStock = async function (id) {
    const p = S.products.find((x) => x.id === id);
    if (!p) return;
    try {
      const j = await sapi('/staff/product', { method: 'POST', body: { id, in_stock: p.in_stock ? 0 : 1 } });
      if (j.product) Object.assign(p, j.product);
      paint(body());
    } catch (e) { S.msg = e.message; paint(body()); }
  };

  window.staffAddOpen = function () {
    const box = document.getElementById('staffadd');
    if (!box) return;
    box.innerHTML = `<div class="card"><b>منتج جديد</b><div class="addform" style="margin-top:8px">
      <input id="np-name" placeholder="الاسم بالعربي">
      <input id="np-en" placeholder="الاسم بالإنجليزي (اختياري)">
      <input id="np-price" inputmode="decimal" placeholder="السعر بالجنيه">
      <input id="np-cat" placeholder="القسم" value="${esc((S.categories[0] || {}).category || '')}">
      <input id="np-unit" placeholder="الحجم أو الوحدة (اختياري)">
      <button class="bigbtn" onclick="staffAddSave()">أضف المنتج</button>
    </div></div>`;
  };

  window.staffAddSave = async function () {
    const val = (id) => { const e = document.getElementById(id); return e ? e.value.trim() : ''; };
    const b = { name_ar: val('np-name'), name_en: val('np-en') || undefined, category: val('np-cat') || undefined, unit: val('np-unit') || undefined, in_stock: 1 };
    const raw = val('np-price');
    if (raw === '') b.price_on_request = 1; else b.price = Number(raw.replace(/[^\d.]/g, ''));
    if (!b.name_ar) { S.msg = 'الاسم مطلوب'; paint(body()); return; }
    try {
      await sapi('/staff/product/new', { method: 'POST', body: b });
      S.msg = null; S.q = ''; S.offset = 0; S.products = [];
      await load(); paint(body());
    } catch (e) { S.msg = e.message; paint(body()); }
  };

  window.staffCat = async function () {
    const from = (document.getElementById('catfrom') || {}).value || '';
    const to = (document.getElementById('catto') || {}).value || '';
    try {
      const j = await sapi('/staff/category', { method: 'POST', body: { from: from.trim(), to: to.trim() } });
      S.msg = null; S.offset = 0; S.products = [];
      await load(); paint(body());
      S.msg = 'اتغيّر اسم القسم في ' + j.moved + ' منتج'; paint(body());
    } catch (e) { S.msg = e.message; paint(body()); }
  };

  window.staffOut = function () { setTok(''); paint(gate(null)); };

  window.staffScreen = async function () {
    if (!getTok()) return gate(null);
    try { await load(); return body(); }
    catch (e) {
      if (e.status === 401) { setTok(''); return gate('الكود مش صح أو اتلغى'); }
      return `${css}<div class="staff"><div class="err">${esc(e.message)}</div></div>`;
    }
  };
})();
