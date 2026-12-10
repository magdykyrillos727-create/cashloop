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

  const S = { shop: null, products: [], categories: [], rules: [], total: 0, q: '', offset: 0, limit: 30, loading: false, msg: null, adding: false, edits: [],
    tab: 'menu', role: null, orders: [], shops: [], ofilter: 'all', oshop: 0, oid: null, odetail: null, obusy: false,
    sale: { lines: [], q: '', results: [], busy: false, done: null, msg: null } };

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
  .staff input.cb{width:84px;padding:9px 6px;border:1px solid #e2d3d3;background:#fdf7f7;border-radius:10px;font-size:13px;text-align:center;color:#7b0d17;font-variant-numeric:tabular-nums}
  .staff .cbrow{display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid #f1ece9}
  .staff .cbrow:last-child{border-bottom:0}
  .staff .cbrow span{flex:1;min-width:0;font-size:13px;line-height:1.3}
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
  .staff .tabs{display:flex;gap:8px;margin:4px 0 10px}
  .staff .tabs button{flex:1;border:1px solid #e0d8d3;background:#fff;border-radius:12px;padding:10px;font-size:14px;color:#6b625d}
  .staff .tabs button.on{background:#7b0d17;color:#fff;border-color:#7b0d17}
  .staff .chips{display:flex;gap:6px;overflow-x:auto;padding:2px 0 8px}
  .staff .chips button{border:1px solid #e0d8d3;background:#fff;border-radius:999px;padding:7px 11px;font-size:12px;white-space:nowrap;color:#6b625d}
  .staff .chips button.on{background:#f5e7e9;border-color:#d8a8ae;color:#7b0d17}
  .staff .ord{border:1px solid #e7e2df;border-radius:14px;padding:11px;margin-bottom:8px;background:#fff}
  .staff .ord .top{display:flex;justify-content:space-between;align-items:center;gap:8px}
  .staff .ord .id{font-weight:700;font-size:14px}
  .staff .ord .sub2{color:#8a817c;font-size:12px;margin-top:4px}
  .staff .ord .amt{font-weight:700;font-size:15px;margin-top:6px}
  .staff .chip{font-size:11px;border-radius:999px;padding:4px 9px;background:#f1eeec;color:#6b625d}
  .staff .chip.new{background:#fff3e0;color:#a05a00}
  .staff .chip.ok{background:#eaf6ee;color:#1d7a3a}
  .staff .chip.done{background:#eef3fb;color:#1f4f8f}
  .staff .chip.bad{background:#fdecec;color:#a52121}
  .staff .drow{display:flex;justify-content:space-between;gap:8px;padding:7px 0;border-bottom:1px solid #f1eeec;font-size:13px}
  .staff .drow:last-child{border-bottom:0}
  .staff .acts{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
  .staff .acts button{flex:1;min-width:110px;border:0;border-radius:12px;padding:12px;font-size:14px;color:#fff;background:#7b0d17}
  .staff .acts button.ok{background:#1d7a3a}
  .staff .acts button.bad{background:#a52121}
  .staff .acts button[disabled]{opacity:.5}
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

  // The cashback as the screen shows it: a rate as "3%", a fixed amount as "5 ج", and an empty box when
  // the product simply follows the shop's rate.
  function cbText(p) {
    if (p.cashback_kind === 'percent') return (Number(p.cashback_value || 0) / 100) + '%';
    if (p.cashback_kind === 'amount') return (Number(p.cashback_value || 0) / 100) + ' ج';
    return '';
  }
  function cbHint() {
    const bp = (S.shop && S.shop.cashback_bp) || 0;
    return bp ? 'حسب المحل ' + (bp / 100) + '%' : 'كاش باك';
  }
  // The shop's rate and one row per category, each with what is set on it now.
  function cbRows() {
    const shopBp = (S.shop && S.shop.cashback_bp) || 0;
    const one = (cat, label, txt, hint) => `<div class="cbrow">
        <span>${esc(label)}</span>
        <input class="cb" value="${esc(txt)}" placeholder="${esc(hint)}">
        <button class="save" data-cat="${esc(cat)}" onclick="staffCbSave(this)">حفظ</button>
      </div>`;
    const out = [one('', 'كل المحل', shopBp ? (shopBp / 100) + '%' : '', '3%')];
    for (const c of S.categories) {
      const cat = c.category || '';
      if (!cat) continue;
      const r = (S.rules || []).find((x) => x.category === cat);
      const txt = r ? (r.kind === 'percent' ? (r.value / 100) + '%' : (r.value / 100) + ' ج') : '';
      out.push(one(cat, `${cat} (${c.n})`, txt, 'حسب المحل'));
    }
    return out.join('');
  }

  window.staffCbSave = async function (btn) {
    const cat = btn.getAttribute('data-cat') || '';
    const inp = btn.parentNode.querySelector('input.cb');
    const raw = (inp && inp.value || '').trim().replace(/\s+/g, '');
    const req = { category: cat };
    if (raw === '') { req.cashback_kind = ''; req.cashback_value = null; }
    else {
      const isPct = raw.includes('%');
      const n = Number(raw.replace(/[^\d.]/g, ''));
      if (!isFinite(n) || n < 0 || (!isPct && !/^[\d.]+\s*(ج|جنيه)?$/.test(raw))) {
        S.msg = 'الكاش باك مش مفهوم — اكتب 3% أو 5 ج'; paint(body()); return;
      }
      if (isPct && n > 100) { S.msg = 'النسبة أكبر من 100%'; paint(body()); return; }
      if (!isPct && !cat) { S.msg = 'نسبة المحل نسبة مئوية بس، اكتب زي 3%'; paint(body()); return; }
      req.cashback_kind = isPct ? 'percent' : 'amount';
      req.cashback_value = Math.round(n * 100);
    }
    btn.disabled = true; btn.textContent = '...';
    try {
      await sapi('/staff/cashback', { method: 'POST', body: req });
      S.msg = null;
      await load();
      paint(body());
    } catch (e) {
      S.msg = e.message; btn.disabled = false; btn.textContent = 'حفظ'; paint(body());
    }
  };

  function rowsHtml() {
    if (!S.products.length) return `<div class="card sub">مفيش منتجات بالاسم ده.</div>`;
    return S.products.map((p) => `
      <div class="srow" data-id="${p.id}">
        <div class="nm"><b>${esc(p.name_ar)}</b><i>${esc(p.sku || '')}${p.category ? ' · ' + esc(p.category) : ''}</i></div>
        <div class="pbox">
          <input class="p" id="pr-${p.id}" inputmode="decimal" value="${p.price_on_request ? '' : money(p.price_cents)}" placeholder="عند الطلب">
          <input class="cb" id="cb-${p.id}" inputmode="decimal" value="${cbText(p)}" placeholder="${cbHint()}">
          <button class="save" id="sv-${p.id}" onclick="staffSave(${p.id})">حفظ</button>
        </div>
        <button class="tog ${p.in_stock ? 'on' : 'off'}" id="st-${p.id}" onclick="staffStock(${p.id})">${p.in_stock ? 'متوفر' : 'خلص'}</button>
      </div>`).join('');
  }

  function body() {
    const m = S.shop || {};
    // An admin code has no shop of its own, so it has no menu to show: the board is the whole screen.
    const isAdmin = S.role === 'admin';
    const tabs = isAdmin
      ? `<div class="tabs"><button class="on">الطلبات</button></div>`
      : `<div class="tabs">
        <button class="${S.tab === 'menu' ? 'on' : ''}" onclick="staffTab('menu')">المنيو</button>
        <button class="${S.tab === 'sale' ? 'on' : ''}" onclick="staffTab('sale')">الكاشير</button>
        <button class="${S.tab === 'orders' ? 'on' : ''}" onclick="staffTab('orders')">الطلبات</button>
      </div>`;
    return `${css}<div class="staff">
      <h2>${esc(m.name || (isAdmin ? 'لوحة الطلبات' : 'ورقة المحل'))}</h2>
      ${tabs}
      ${S.tab === 'orders' ? ordersBody() : S.tab === 'sale' ? saleBody() : menuBody()}
    </div>`;
  }

  // ---- the counter ------------------------------------------------------------------------
  // The cashier rings up what the customer is holding and takes the cash. Every price comes from the shop's
  // own shelf, never typed at the counter, and the sale becomes a real order the moment it is paid: stock
  // comes off the shelf and the shop's order board shows it. No delivery, no cashback - it is cash over
  // the counter, and the customer walks out with it.
  function saleBody() {
    const s = S.sale;
    if (s.done) {
      const d = s.done;
      return `<div class="card" style="text-align:center;padding:20px">
        <div style="font-size:40px">✅</div>
        <h3 style="margin:6px 0">اتحصلت ${money(d.total_cents)} ج</h3>
        <div class="sub">أوردر ${esc(d.public_id || '')}</div>
        <button class="bigbtn" style="margin-top:14px" onclick="staffSaleClear()">بيعة جديدة</button></div>`;
    }
    const lines = s.lines || [];
    const total = lines.reduce((a, l) => a + l.price_cents * l.qty, 0);
    const results = (s.results || []).map((p) => `<div class="srow">
        <div style="flex:1"><b>${esc(p.name_ar || p.name_en || '')}</b>
          <div class="sub">${p.price_cents ? money(p.price_cents) + ' ج' + (p.unit ? ' · ' + esc(p.unit) : '') : 'من غير سعر'}</div></div>
        <button class="save" onclick="staffSaleAdd(${p.id})">+</button></div>`).join('');
    const basket = lines.length ? lines.map((l, i) => `<div class="srow">
        <div style="flex:1"><b>${esc(l.name)}</b><div class="sub">${money(l.price_cents)} ج × ${l.qty} = ${money(l.price_cents * l.qty)} ج</div></div>
        <button class="tog" onclick="staffSaleQty(${i}, -1)">−</button>
        <b style="min-width:20px;text-align:center">${l.qty}</b>
        <button class="tog" onclick="staffSaleQty(${i}, 1)">+</button></div>`).join('')
      : '<div class="sub">دوّر على الصنف فوق واضغط + عشان يتحط في البيعة.</div>';
    return `<div class="card"><input id="saleq" placeholder="دوّر بالاسم أو الباركود" value="${esc(s.q || '')}"
        oninput="staffSaleSearch(this.value)" style="width:100%;padding:11px;border:1px solid #d9d2cd;border-radius:11px;font-size:15px">
      ${results}</div>
      <div class="card"><b>البيعة</b>${basket}
        <div class="drow" style="margin-top:10px"><span>الإجمالي</span><b>${money(total)} ج</b></div>
        ${lines.length ? `<button class="bigbtn" style="margin-top:10px" onclick="staffSalePay()"${s.busy ? ' disabled' : ''}>تحصيل ${money(total)} ج</button>` : ''}
        ${s.msg ? `<div class="err" style="margin-top:8px">${esc(s.msg)}</div>` : ''}</div>`;
  }

  let saleTimer = null;
  window.staffSaleSearch = function (q) {
    S.sale.q = q;
    S.sale.msg = null;
    clearTimeout(saleTimer);
    saleTimer = setTimeout(async () => {
      try {
        const r = await sapi('/staff/shelf?q=' + encodeURIComponent(q) + '&limit=20');
        S.sale.results = (r.products || []).filter((p) => p.price_cents && !p.price_on_request);
      } catch (e) { S.sale.results = []; }
      paint(body());
    }, 250);
  };
  window.staffSaleAdd = function (pid) {
    const p = (S.sale.results || []).find((x) => Number(x.id) === Number(pid));
    if (!p || !p.price_cents) return;
    const have = (S.sale.lines || []).find((l) => Number(l.product_id) === Number(pid));
    if (have) have.qty = Math.min(99, have.qty + 1);
    else S.sale.lines.push({ product_id: p.id, name: p.name_ar || p.name_en || '', price_cents: Number(p.price_cents), qty: 1 });
    S.sale.msg = null;
    paint(body());
  };
  window.staffSaleQty = function (i, d) {
    const l = (S.sale.lines || [])[i];
    if (!l) return;
    l.qty += d;
    if (l.qty < 1) S.sale.lines.splice(i, 1);
    else l.qty = Math.min(99, l.qty);
    paint(body());
  };
  window.staffSaleClear = function () {
    S.sale = { lines: [], q: '', results: [], busy: false, done: null, msg: null };
    paint(body());
  };
  window.staffSalePay = async function () {
    if (S.sale.busy) return;
    if (!(S.sale.lines || []).length) return;
    S.sale.busy = true; S.sale.msg = null; paint(body());
    try {
      const r = await sapi('/staff/sale', { method: 'POST', body: { items: S.sale.lines.map((l) => ({ product_id: l.product_id, qty: l.qty })) } });
      S.sale.done = r.sale || { total_cents: 0, public_id: '' };
      S.sale.lines = []; S.sale.results = []; S.sale.q = '';
    } catch (e) {
      S.sale.msg = e.message || 'مش قادر أسجل البيعة';
    }
    S.sale.busy = false;
    paint(body());
  };

  // ---- the order board ------------------------------------------------------------------
  const ST = { placed: ['جديد', 'new'], confirmed: ['مؤكد', 'ok'], packed: ['بيتجهز', 'ok'],
    out_for_delivery: ['في الطريق', 'ok'], delivered: ['تم التسليم', 'done'], cancelled: ['ملغي', 'bad'], returned: ['مرتجع', 'bad'] };
  const stChip = (s) => { const x = ST[s] || [s, '']; return `<span class="chip ${x[1]}">${esc(x[0])}</span>`; };
  const when = (t) => {
    if (!t) return '';
    // D1 stores UTC without a zone; the shop reads Cairo time.
    const d = new Date(String(t).replace(' ', 'T') + 'Z');
    if (isNaN(d)) return String(t);
    return d.toLocaleString('ar-EG', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  };

  function ordersBody() {
    if (S.oid && S.odetail) return orderDetail();
    const filters = [['all', 'الكل'], ['placed', 'جديد'], ['confirmed', 'مؤكد'], ['delivered', 'تم التسليم'], ['cancelled', 'ملغي']];
    const chips = filters.map(([k, lbl]) => `<button class="${S.ofilter === k ? 'on' : ''}" onclick="staffOrders('${k}')">${lbl}</button>`).join('');
    const shopSel = S.role === 'admin' && S.shops.length
      ? `<select id="oshop" onchange="staffShop(this.value)" style="width:100%;padding:10px;border:1px solid #d9d2cd;border-radius:11px;margin-bottom:8px">
           <option value="0">كل المحلات</option>
           ${S.shops.map((x) => `<option value="${x.id}" ${Number(S.oshop) === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}
         </select>` : '';
    const rows = S.orders.map((o) => `
      <div class="ord" onclick="staffOpenOrder(${o.id})">
        <div class="top"><span class="id">${esc(o.public_id || ('#' + o.id))}</span>${stChip(o.status)}</div>
        <div class="sub2">${when(o.placed_at)}${o.merchant_name ? ' · ' + esc(o.merchant_name) : ''}${o.customer_name ? ' · ' + esc(o.customer_name) : ''}</div>
        <div class="amt">${money(o.total_cents)} ج <span class="sub2" style="font-weight:400">· ${o.items_count || 0} سطر${o.cashback_cents ? ' · كاش باك ' + money(o.cashback_cents) + ' ج' : ''}</span></div>
      </div>`).join('');
    return `${shopSel}
      <div class="chips">${chips}</div>
      ${S.msg ? `<div class="err">${esc(S.msg)}</div>` : ''}
      ${rows || `<div class="card sub">مفيش طلبات ${S.ofilter === 'all' ? 'لسه' : 'بالحالة دي'}.</div>`}
      <button class="ghost" style="margin-top:10px" onclick="staffOrders('${S.ofilter}')">تحديث</button>`;
  }

  function orderDetail() {
    const o = S.odetail.order || {};
    const items = S.odetail.items || [];
    const events = S.odetail.events || [];
    const canCancel = S.odetail.role === 'admin' && ['placed', 'confirmed'].includes(o.status);
    const canConfirm = o.status === 'placed';
    const canDeliver = ['placed', 'confirmed', 'packed', 'out_for_delivery'].includes(o.status);
    const acts = [
      canConfirm ? `<button class="ok" onclick="staffOrderAct(${o.id},'confirm')">تأكيد الطلب</button>` : '',
      canDeliver ? `<button onclick="staffOrderAct(${o.id},'deliver')">تم التسليم</button>` : '',
      canCancel ? `<button class="bad" onclick="staffOrderAct(${o.id},'cancel')">إلغاء</button>` : '',
    ].join('');
    return `<div class="card">
        <div class="top" style="display:flex;justify-content:space-between;align-items:center">
          <b>${esc(o.public_id || ('#' + o.id))}</b>${stChip(o.status)}
        </div>
        <div class="sub2" style="color:#8a817c;font-size:12px;margin-top:4px">${when(o.placed_at)}${o.merchant_name ? ' · ' + esc(o.merchant_name) : ''}</div>
        ${acts ? `<div class="acts">${acts}</div>` : ''}
        ${S.msg ? `<div class="err" style="margin-top:8px">${esc(S.msg)}</div>` : ''}
      </div>
      <div class="card">
        <b>الطلب</b>
        ${items.map((i) => `<div class="drow"><span>${esc(i.name_snapshot)} × ${i.qty}</span><b>${money(i.line_total_cents)} ج</b></div>`).join('') || '<div class="sub">مفيش سطور</div>'}
        <div class="drow"><span>التوصيل</span><b>${money(o.delivery_fee_cents || 0)} ج</b></div>
        <div class="drow"><span>الإجمالي</span><b>${money(o.total_cents)} ج</b></div>
        <div class="drow"><span>الكاش باك</span><b>${money(o.cashback_cents || 0)} ج</b></div>
      </div>
      <div class="card">
        <b>العميل</b>
        <div class="drow"><span>${esc(o.customer_name || 'بدون اسم')}</span><b dir="ltr">${esc(o.customer_phone || '')}</b></div>
        <div class="sub" style="margin-top:6px">${esc(o.address_text || 'مفيش عنوان')}</div>
      </div>
      <div class="card">
        <b>اللي حصل</b>
        ${events.map((e) => `<div class="drow"><span>${esc((ST[e.to_status] || [e.to_status])[0])}${e.note ? ' · ' + esc(e.note) : ''}</span><span class="sub2">${when(e.created_at)}</span></div>`).join('') || '<div class="sub">لسه مفيش تغييرات</div>'}
      </div>
      <button class="ghost" style="margin-top:8px" onclick="staffBack()">رجوع للطلبات</button>`;
  }

  window.staffTab = function (t) {
    S.tab = t; S.oid = null; S.odetail = null; S.msg = null;
    paint(body());
    if (t === 'orders' && !S.orders.length) staffOrders(S.ofilter);
  };
  window.staffOrders = async function (status) {
    if (status !== undefined) S.ofilter = status;
    try {
      const j = await sapi('/staff/orders?limit=100' + (S.ofilter !== 'all' ? '&status=' + S.ofilter : '') + (S.oshop ? '&shop=' + S.oshop : ''));
      S.orders = j.orders || []; S.role = j.role || S.role; S.shops = j.shops || S.shops; S.msg = null;
    } catch (e) { S.msg = e.message; }
    paint(body());
  };
  window.staffShop = function (v) { S.oshop = Number(v) || 0; staffOrders(S.ofilter); };
  window.staffOpenOrder = async function (id) {
    try { S.odetail = await sapi('/staff/orders/' + id); S.oid = id; S.msg = null; }
    catch (e) { S.msg = e.message; }
    paint(body());
  };
  window.staffBack = function () { S.oid = null; S.odetail = null; S.msg = null; paint(body()); };
  window.staffOrderAct = async function (id, act) {
    const ask = act === 'cancel' ? 'تلغي الطلب ده؟ المبلغ بيرجع للعميل.' : act === 'deliver' ? 'تم التسليم فعلاً؟ الكاش باك بيتحسب للعميل في اللحظة دي.' : 'تأكد الطلب؟';
    if (!confirm(ask)) return;
    try {
      await sapi('/staff/orders/' + id + '/' + act, { method: 'POST', body: {} });
      S.odetail = await sapi('/staff/orders/' + id);
      S.msg = null;
      staffOrders(S.ofilter);
    } catch (e) { S.msg = e.message; paint(body()); }
  };

  function menuBody() {
    const m = S.shop || {};
    return `<div>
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
        <b>كاش باك الأقسام</b>
        <div class="muted" style="margin:6px 0">اكتب نسبة زي 3% أو مبلغ زي 5 ج للقسم كله. سيب الخانة فاضية يرجع لنسبة المحل. المنتج اللي عليه إعداد بنفسه بيفضل عليه.</div>
        ${cbRows()}
      </div>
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
    // The first call tells us whose code this is. An admin code belongs to no shop, so asking for a
    // shelf would answer "محتاج merchant" and the board would never open.
    if (!S.role) {
      const first = await sapi('/staff/orders?limit=1');
      S.role = first.role || 'merchant';
      S.shops = first.shops || [];
      if (S.role === 'admin') { S.tab = 'orders'; await staffOrders(S.ofilter); return; }
    }
    const j = await sapi('/staff/shelf?limit=' + S.limit + '&offset=' + S.offset + (S.q ? '&q=' + encodeURIComponent(S.q) : ''));
    S.shop = j.merchant;
    S.total = j.total;
    S.categories = j.categories || [];
    S.rules = j.rules || [];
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
    // The cashback box: "3%" is a rate, "5" or "5 ج" is five pounds off each unit, and an empty box
    // hands the product back to the shop's own rate.
    const cbInp = document.getElementById('cb-' + id);
    const cbRaw = ((cbInp && cbInp.value) || '').trim().replace(/\s+/g, '');
    if (cbRaw === '') {
      bodyReq.cashback_kind = '';
      bodyReq.cashback_value = null;
    } else {
      const isPct = cbRaw.includes('%');
      const n = Number(cbRaw.replace(/[^\d.]/g, ''));
      if (!isFinite(n) || n < 0 || (!isPct && !/^[\d.]+\s*(ج|جنيه)?$/.test(cbRaw))) {
        S.msg = 'الكاش باك مش مفهوم — اكتب 3% أو 5 ج';
        paint(body());
        return;
      }
      if (isPct && n > 100) { S.msg = 'النسبة أكبر من 100%'; paint(body()); return; }
      bodyReq.cashback_kind = isPct ? 'percent' : 'amount';
      bodyReq.cashback_value = Math.round(n * 100);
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
