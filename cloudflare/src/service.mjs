// سؤال عن المحل مش عن الرف: التوصيل، المحفظة، الطلب، الفاتورة، الفرع، الخصم.
//
// الفرق المهم: ده مش «كلام» ولا بحث. الكلام بيرد جملة محادثة، والبحث بيدوّر في الرف. سؤال زي
// «التوصيل بكام» لو راح بحث أعمى، بيرجع صفوف ملهاش علاقة؛ ولو راح كلام، العميل مبياخدش جوابه.
//
// القاعدة اللي بيمشي عليها: **مفيش رقم بيتخترع**. كل رقم هنا بيتقرا من مكانه (settings / users / orders)،
// واللي مش عندنا بنقول مش عندنا وبنقول إيه اللي نقدر نساعد فيه. وكل رد فيه كلمة الموضوع نفسها عشان
// العميل يعرف إن سؤاله هو اللي اترد عليه.
const TOPICS = [
  ['delivery', /توصيل|شحن|بيك|استلام|مندوب|مناطق|وقت/],
  ['wallet', /محفظه|محفظتك|رصيد|كاش\s*باك|كاشباك|فلوسي/],
  ['order', /طلبي|طلباتي|اوردر|الأوردر|الطلب|اتلغي|الغاء|تعديل|وصل|اتاخر/],
  ['invoice', /فاتوره|فاتورتي|حساب|الحساب/],
  ['branch', /فرع|مواعيد|عنوان|موقع|واتس|تليفون|رقم|تطبيق|باسورد|بتفتحوا|تفتحوا|فاتحين|قافلين/],
  ['discount', /خصم|كوبون|كود|عرض|اوفر|أوفر/],
  ['package', /باقه|الباقه|اشتراك|الاشتراك/],
  ['pay', /فيزا|فودافون|انستا|تحويل|دفع|الدفع|كاش/],
  ['refund', /ارجاع|استرجاع|ارجع|ترجع|رجوع|شكوى|شكو|اشتكي/],
];
const AR = (n) => String(n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
const egp = (cents) => {
  const p = Number(cents || 0);
  const whole = Math.floor(p / 100), frac = p % 100;
  return frac ? `${AR(whole)}٫${AR(String(frac).padStart(2, '0'))} جنيه` : `${AR(whole)} جنيه`;
};
const THE_TOPICS = 'التوصيل، المحفظة، طلباتك، والخصومات';

async function setting(env, key) {
  try { const r = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first(); return r ? r.value : null; } catch (e) { return null; }
}

// السؤال بيتقري مطوي: «الفاتورة» و«فاتوره» و«فاتورتي» موضوع واحد.
const foldQ = (x) => String(x || '')
  .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىئ]/g, 'ي').replace(/ؤ/g, 'و');
export function serviceTopic(q) {
  const s = foldQ(q);
  for (const [topic, re] of TOPICS) if (re.test(s)) return topic;
  return null;
}

export async function serviceAnswer(env, caller, q) {
  const topic = serviceTopic(q);
  if (!topic) return null;
  const uid = caller && caller.userId;
  const noInfo = (what) => `«${what}» مش عندي تفاصيلها هنا. أقدر أساعدك في ${THE_TOPICS}.`;
  try {
    if (topic === 'delivery') {
      const fee = await setting(env, 'delivery_fee_cents');
      if (fee == null) return { topic, say: `التوصيل بيتحسب في السلة قبل ما تأكد الطلب. أقدر أساعدك في ${THE_TOPICS}.` };
      return { topic, say: `التوصيل ${egp(fee)} على الطلب، والرقم بيظهر في السلة قبل التأكيد. التوصيل لحد باب البيت.` };
    }
    if (topic === 'wallet') {
      const w = uid ? await env.DB.prepare('SELECT wallet_cents FROM users WHERE id = ?').bind(uid).first() : null;
      const bp = await setting(env, 'cashback_bp');
      const rate = bp == null ? null : Number(bp) / 100;
      const bal = w && w.wallet_cents != null ? egp(w.wallet_cents) : null;
      if (bal && rate != null) return { topic, say: `رصيد المحفظة ${bal}، والكاش باك ${AR(rate)}٪ على الطلبات المدفوعة كاش.` };
      if (bal) return { topic, say: `رصيد المحفظة ${bal}.` };
      return { topic, say: `المحفظة والكاش باك بيتحسبوا على الطلبات المدفوعة كاش، والرصيد بيظهر في حسابك. أقدر أساعدك في ${THE_TOPICS}.` };
    }
    if (topic === 'order' || topic === 'invoice') {
      const o = uid ? await env.DB.prepare('SELECT id, public_id, status, total_cents, created_at FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 1').bind(uid).first() : null;
      if (!o) return { topic, say: `مفيش ${topic === 'invoice' ? 'فاتورة' : 'طلب'} عندك لسه. أول ما تعمل طلب هتلاقيه هنا.` };
      const num = o.public_id || o.id;
      if (topic === 'invoice') return { topic, say: `فاتورة آخر طلب ${AR(num)}: ${egp(o.total_cents)}، وحالتها ${o.status || 'مسجل'}.` };
      return { topic, say: `آخر طلب ${AR(num)} حالته ${o.status || 'مسجل'}، والإجمالي ${egp(o.total_cents)}.` };
    }
    if (topic === 'discount') return { topic, say: `الخصم والكوبون بيتطبقوا في السلة قبل التأكيد، والكود بيتكتب في خانته هناك. مفيش كود من عندي.` };
    if (topic === 'package') return { topic, say: noInfo('الباقة والاشتراك') };
    if (topic === 'pay') return { topic, say: `الدفع كاش عند الاستلام أو من المحفظة. أي طريقة تانية مش عندي معلومة مؤكدة عنها.` };
    if (topic === 'refund') return { topic, say: `الارجاع والشكوى: ابعتلي رقم الطلب وأنا أسجّل الشكوى للصيدلي، وهو اللي بيرد عليك.` };
    return { topic, say: noInfo('الفرع والمواعيد') };
  } catch (e) {
    return { topic, say: `مش قادر أقرا البيانات دلوقتي. أقدر أساعدك في ${THE_TOPICS}.` };
  }
}
