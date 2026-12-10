// Store audit: every product in one store, checked against the data and against what the shelf card and the
// product page would actually draw. Written for the clothing review of 2026-12-10 but store-agnostic:
//
//   node audit_store.mjs 4            (uses the built catalogue in site/out/data)
//
// It reads the built catalogue, so it audits exactly what is deployed, not a copy.
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const MID = Number(process.argv[2] || 4);
const ROOT = new URL('.', import.meta.url).pathname;
const DATA = join(ROOT, 'site/out/data');
const IMGROOT = join(ROOT, 'public/img');

const html = readFileSync(join(ROOT, 'site/index.html'), 'utf8');
const from = html.indexOf('function coloursOf(vs){');
const startIdx = html.indexOf('function prodRow(p,sub){', from);
let i = html.indexOf('{', startIdx), depth = 0, end = -1;
for (; i < html.length; i++) { const c = html[i]; if (c === '{') depth++; else if (c === '}') { depth--; if (!depth) { end = i + 1; break; } } }
const src = html.slice(from, end);
const SB = {
  t: (ar) => ar, esc: (s) => String(s == null ? '' : s), fmt: (n) => (Number(n || 0) / 100).toFixed(2),
  thumb: () => '<img>', nameHtml: (a, b) => String(b || a || ''), mfrHtml: () => '', pHref: () => '#',
  keyOf: () => '1:1', qtyOf: () => 0, qtyCtl: () => '<qty>', priceTxt: () => 'price', pc: () => '',
  sortSizes: (a) => a, splitSize: () => ({}), splitName: (a) => ({ ar: a }), isW: () => false,
  num: String, AR: String, sv: () => '', cart: { i: {} }, SC: {}, SU: {}, SV: {}, MS: [],
  sizeLabel: (x) => String(x || ''), colourAr: (v) => String((v && v.colour) || ''),
  pickColour: () => '', pickSize: () => '', pickUnit: () => '',
};
const prodRow = new Function('SB', `with(SB){ ${src}; return prodRow; }`)(SB);

// the size helpers are the page's own, so the audit sees what the page would show
const common = readFileSync(join(ROOT, 'site/common.js'), 'utf8');
function pick(name, src) {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) throw new Error('missing ' + name);
  let j = src.indexOf('{', i), d = 0;
  for (; j < src.length; j++) { const c = src[j]; if (c === '{') d++; else if (c === '}') { d--; if (!d) return src.slice(i, j + 1); } }
}
// a const object may span lines; take it to the '};' that closes it
function constBlock(name, src) {
  const i = src.indexOf('const ' + name);
  if (i < 0) throw new Error('missing const ' + name);
  const a = src.indexOf('};', i), b = src.indexOf(';\n', i);
  const j = (a < 0 || (b >= 0 && b < a)) ? b : a + 1;
  return src.slice(i, j < 0 ? src.indexOf('\n', i) : j + 1);
}
// the whole size block, because normSize leans on its own consts (SIZE_ONE, SIZE_WORD, sizeNum)
const sizeSrc = common.slice(common.indexOf('const SIZE_ONE='), common.indexOf('function colourAr'));
const helpers = [
  constBlock('COLOUR_EN_AR', common), sizeSrc, pick('isSizeLabel', common), pick('colourAr', common),
].join('\n');
const H = new Function(helpers + '; return {normSize, sizeLabel, sizeRank, sortSizes, isSizeLabel, sizeYearsCtx, sizeInSet, nameColour, colourAr};')();
Object.assign(SB, H);

const products = [];
for (const f of readdirSync(join(DATA, 'm', String(MID)))) {
  const arr = JSON.parse(readFileSync(join(DATA, 'm', String(MID), f), 'utf8'));
  for (const p of arr) products.push(p);
}
const bindings = JSON.parse(readFileSync(join(IMGROOT, 'bindings.json'), 'utf8'));
const imgUsers = new Map();
for (const [pid, path] of Object.entries(bindings)) {
  if (!/^\d+$/.test(pid)) continue;
  if (!imgUsers.has(path)) imgUsers.set(path, []);
  imgUsers.get(path).push(Number(pid));
}

const SIZE_RE = { test: (x) => H.isSizeLabel(x) };
const SIZE_TOKEN_RE = /(^|\s)(XXS|XS|S|M|L|XL|XXL|XXXL|[2-7]XL|X{0,3}-?Large)(\s|$)/i;
const COLOURS = ['أحمر','احمر','أزرق','ازرق','أسود','اسود','أبيض','ابيض','بيج','أصفر','اصفر','أخضر','اخضر','رمادي','جراي','بني','كحلي','وردي','بنفسجي','برتقالي','ذهبي','فضي','لبني','زيتي','كريمي','موف','تركواز','سيمون','فستقي','نبيتي','مستردة'];
const NOT_CLOTHING = ['عطر','برفان','ساعة يد','ساعات','نظارة شمس','نظارات','خاتم','سلسلة','ميدالية','مظلة','مظله','شاحن','سماعة','كابل','موبايل','هاتف','لابتوب','طعام','مشروب'];

const rows = [];
const add = (p, code, problem, detail = '') => rows.push({ id: p.id, code, name: p.name_ar || p.name || '', problem, detail });

const seenVariantIds = new Map();
const seenNames = new Map();

for (const p of products) {
  const vs = p.variants || [];
  const name = String(p.name_ar || p.name || '');
  const cat = String(p.category || '');
  const sub = String(p.subcategory || '');
  if (seenNames.has(name)) add(p, 'DUP_NAME', 'نفس الاسم على أكتر من منتج', `مشارك مع ${seenNames.get(name)}`);
  else seenNames.set(name, p.id);

  const img = String(p.image_url || '').trim();
  if (!img) add(p, 'NO_IMAGE', 'مفيش صورة (placeholder)');
  else if (/^https?:\/\//i.test(img)) add(p, 'EXT_IMAGE', 'الصورة على سيرفر بره المشروع', img);
  else {
    const disk = join(ROOT, 'public', img.replace(/^\//, ''));
    if (!existsSync(disk)) add(p, 'MISSING_FILE', 'ملف الصورة مش موجود', img);
    const users = imgUsers.get(img) || [];
    if (users.length > 1) add(p, 'SHARED_IMAGE', 'نفس الصورة مستخدمة على أكتر من منتج', `${users.length} منتجات: ${users.slice(0, 6).join(', ')}`);
  }

  const hay = `${name} ${p.name_en || ''} ${cat} ${sub}`;
  const off = NOT_CLOTHING.find((w) => hay.includes(w));
  if (off) add(p, 'NOT_CLOTHING', 'منتج مش ملابس داخل القسم', `«${off}» · ${cat}/${sub}`);

  let sizes = [];
  if (!vs.length) add(p, 'NO_VARIANTS', 'منتج من غير أي مقاس/وحدة');
  else {
    const keys = new Map();
    const colours = new Set();
    sizes = [];
    for (const v of vs) {
      if (seenVariantIds.has(v.id)) add(p, 'DUP_VARIANT_ID', 'نفس id الوحدة على أكتر من منتج', `id ${v.id} · كمان على ${seenVariantIds.get(v.id)}`);
      else seenVariantIds.set(v.id, p.id);
      const col = String(v.colour || '').trim();
      const lab = String(v.unit_label || v.size || '').trim();
      if (col) colours.add(col);
      if (lab) sizes.push(lab);
      const k = `${col}|${lab}`;
      if (keys.has(k)) add(p, 'DUP_VARIANT', 'نفس اللون والمقاس مكرر', `«${col} ${lab}» ×2 (id ${keys.get(k)} و${v.id})`);
      else keys.set(k, v.id);
      if (!(v.price > 0)) add(p, 'ZERO_PRICE', 'وحدة من غير سعر', `id ${v.id} «${col} ${lab}»`);
      if (!(v.stock > 0)) add(p, 'NO_STOCK', 'وحدة مخزونها صفر', `id ${v.id} «${col} ${lab}»`);
      if (!lab) add(p, 'NO_LABEL', 'وحدة من غير اسم/مقاس', `id ${v.id}`);
    }
    const prices = [...new Set(vs.filter((v) => v.price > 0).map((v) => v.price))];
    if (prices.length > 1) add(p, 'MULTI_PRICE', 'أكتر من سعر بين المقاسات', prices.map((x) => (x / 100).toFixed(2)).join(' / '));
    const kinds = [...new Set(vs.map((v) => v.kind || '?'))];
    if (kinds.length > 1) add(p, 'MIXED_KIND', 'أنواع وحدات مختلطة', kinds.join(' + '));
    const yearsCtx = H.sizeYearsCtx(sizes) || /أطفال|اطفال/.test(`${cat} ${sub}`);
    const lab = (x) => H.sizeInSet(x, yearsCtx);
    const normed = sizes.map(lab);
    const sizeLike = normed.filter((s) => SIZE_RE.test(s));
    if (normed.length && sizeLike.length && sizeLike.length < normed.length)
      add(p, 'MIXED_LABELS', 'مقاسات وأسماء وحدات مختلطة', normed.join(' · ').slice(0, 80));
    const m = name.match(SIZE_TOKEN_RE);
    if (m && sizes.length && !sizes.some((s) => s.toLowerCase() === m[2].toLowerCase()))
      add(p, 'NAME_SIZE_MISMATCH', 'الاسم فيه مقاس مش موجود في المتغيرات', `الاسم «${m[2]}» · المتغيرات ${[...new Set(sizes)].join('/')}`);
    const nameCols = COLOURS.filter((c) => name.includes(c));
    if (nameCols.length && colours.size && !nameCols.some((c) => [...colours].some((v) => v.includes(c) || c.includes(v))))
      add(p, 'NAME_COLOUR_MISMATCH', 'الاسم فيه لون مش موجود في المتغيرات', `الاسم «${nameCols.join('/')}» · المتغيرات ${[...colours].join('/')}`);
    // every colour stays on the card, so a row with more than one colour and one photo is what the
    // customer sees; whether the name names one of them is what tells a duplicated row from a real one
    if (colours.size > 1) {
      const named = H.nameColour(name, [...colours]);
      add(p, 'ONE_PHOTO_MULTI_COLOUR', 'أكتر من لون وصورة واحدة للمنتج',
        `${colours.size} ألوان · ${named ? `الاسم بيقول «${named}»` : 'الاسم مش بيسمّي لون'} · ${img || 'بدون صورة'}`);
    }
  }

  let out = '';
  try { out = prodRow(p, sub || cat); } catch (e) { add(p, 'CARD_THROW', 'الكارت بيرمي خطأ', e.message); }
  const unitRow = /الوحدة/.test(out);
  const sizeRow = /المقاس/.test(out);
  const colourRow = /اللون/.test(out);
  const allLabs = (vs || []).map((v) => String(v.unit_label || v.size || '').trim());
  const yctx2 = H.sizeYearsCtx(allLabs) || /أطفال|اطفال/.test(`${cat} ${sub}`);
  const sizeLike2 = allLabs.map((x) => H.sizeInSet(x, yctx2)).filter((s) => SIZE_RE.test(s));
  if (sizeLike2.length && unitRow) add(p, 'SAYS_UNIT', 'الكارت بيقول «الوحدة» على مقاسات', sizeLike2.slice(0, 6).join('/'));
  const distinctSizes = new Set(sizeLike2.map((x) => H.normSize(x)));
  if (vs.length && !unitRow && !sizeRow && !colourRow && distinctSizes.size > 1)
    add(p, 'NO_CHIPS', 'منتج مقاساته متعددة ومفيش أي شرايط على الكارت', [...distinctSizes].join('/'));
  // the card draws one colour's sizes, so "how many sizes" means how many in one colour
  const byColour = new Map();
  for (const v of vs) { const c = String(v.colour || '').trim() || '—'; if (!byColour.has(c)) byColour.set(c, []); byColour.get(c).push(v); }
  const firstCol = [...byColour.values()][0] || [];
  const firstSizes = new Set(firstCol.map((v) => H.sizeInSet(String(v.unit_label || v.size || '').trim(), yctx2)).filter((x) => SIZE_RE.test(x)));
  if (firstSizes.size > 1 && !sizeRow && !unitRow) add(p, 'NO_SIZE_ROW', 'منتج مقاساته متعددة ومفيش شرايط مقاس', [...firstSizes].join('/'));
  // two chips for the same size at the same price: the customer sees M and M again, and one of them is
  // a label the supplier wrote twice ("M" and "M (Pack of 2)")
  for (const [c, list] of byColour) {
    const seen = new Map();
    for (const v of list) {
      const lab1 = H.sizeInSet(String(v.unit_label || v.size || '').trim(), yctx2);
      if (!lab1) continue;
      const k = lab1.replace(/\s*×\d+$/, '') + '|' + (v.price || 0);
      if (seen.has(k)) { add(p, 'DUP_CHIP', 'نفس المقاس مرتين بنفس السعر', `«${c}» ${seen.get(k)} و${lab1}`); break; }
      seen.set(k, lab1);
    }
  }
  const fam = new Set(sizeLike2.map((x) => (/^\d+(\s*[-–]\s*\d+)?$/.test(x) ? 'num' : 'let')));
  if (fam.size > 1) add(p, 'MIXED_SIZE_FAMILY', 'مقاسات حروف وأرقام على نفس المنتج', [...new Set(sizeLike2)].join('/'));
}

const byCode = new Map();
for (const r of rows) { if (!byCode.has(r.code)) byCode.set(r.code, []); byCode.get(r.code).push(r); }
const order = ['CARD_THROW','NO_IMAGE','EXT_IMAGE','MISSING_FILE','SHARED_IMAGE','NOT_CLOTHING','NO_VARIANTS','DUP_VARIANT','DUP_VARIANT_ID','ZERO_PRICE','NO_STOCK','NO_LABEL','MULTI_PRICE','MIXED_KIND','MIXED_LABELS','NAME_SIZE_MISMATCH','NAME_COLOUR_MISMATCH','SAYS_UNIT','NO_CHIPS','NO_SIZE_ROW','DUP_CHIP','MIXED_SIZE_FAMILY','ONE_PHOTO_MULTI_COLOUR','DUP_NAME'];
console.log(`store ${MID}: ${products.length} products, ${rows.length} findings\n`);
for (const code of order) {
  const list = byCode.get(code);
  if (!list) continue;
  const uniq = new Set(list.map((r) => r.id)).size;
  console.log(`${code}  (${uniq} products, ${list.length} findings) - ${list[0].problem}`);
  for (const r of list.slice(0, 6)) console.log(`   ${r.id}  ${String(r.name).slice(0, 44)}  ${r.detail}`);
  if (list.length > 6) console.log(`   ... +${list.length - 6}`);
  console.log('');
}
const csv = ['product_id,name,code,problem,detail', ...rows.map((r) => [r.id, `"${String(r.name).replace(/"/g, "'")}"`, r.code, r.problem, `"${String(r.detail).replace(/"/g, "'")}"`].join(','))].join('\n');
writeFileSync(`/tmp/audit-store-${MID}.csv`, csv);
console.log(`csv: /tmp/audit-store-${MID}.csv`);
