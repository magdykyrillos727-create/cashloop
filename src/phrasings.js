// Phrasings the assistant must survive, grouped by what the customer is trying to do.
// His rule: a phrasing nobody wrote down is not an excuse to guess. If the assistant does not understand,
// it asks, and the cart does not move. kind:
//   ask      the assistant must end up asking something (a pending question or a question in the reply)
//   no-cart  it may answer, but nothing lands in the cart
//   cart     it must put the named thing in the cart
module.exports = [
  // ---- adding, with and without a quantity ----
  { say: 'عايز أرز', kind: 'ask' }, { say: 'هاتلي لبن', kind: 'ask' },
  { say: 'محتاج سكر كيلو', kind: 'ask' },   // a weight product: it asks how many kilos rather than assuming one
  { say: 'ضيف زيت', kind: 'ask' }, { say: 'زود طماطم', kind: 'ask' },
  { say: 'عاوز نص كيلو أرز', kind: 'cart', has: 'أرز' },
  { say: 'عايز ٣ لبن', kind: 'cart', has: 'لبن' },
  { say: 'هات حاجة للفطار', kind: 'no-cart' },
  { say: 'عايز أكل', kind: 'no-cart' },
  // ---- taking things out ----
  { say: 'شيل الأرز', kind: 'no-cart' }, { say: 'امسح آخر حاجة', kind: 'no-cart' },
  { say: 'الغي الطلب', kind: 'no-cart' }, { say: 'بلاش اللبن', kind: 'no-cart' },
  // ---- asking about price and stock ----
  { say: 'بكام الأرز', kind: 'no-cart' }, { say: 'عندكم شاي', kind: 'no-cart' },
  { say: 'فين الصيدلية', kind: 'no-cart' }, { say: 'عندكم حاجة بـ ٢٠ جنيه', kind: 'no-cart' },
  // ---- the invoice and the order ----
  { say: 'قولي الفاتورة', kind: 'no-cart' }, { say: 'الطلب وصل فين', kind: 'no-cart' },
  { say: 'عايز أرجّع طلب', kind: 'no-cart' }, { say: 'طلبي اتأخر', kind: 'no-cart' },
  // ---- paying and delivering ----
  { say: 'أدفع إزاي', kind: 'no-cart' }, { say: 'ينفع إنستاباي', kind: 'no-cart' },
  { say: 'التوصيل بكام', kind: 'no-cart' }, { say: 'عايز باقة التوصيل', kind: 'no-cart' },
  { say: 'العنوان شارع الجمهورية', kind: 'no-cart' }, { say: 'رقمي ٠١٠١٢٣٤٥٦٧٨', kind: 'no-cart' },
  // ---- offers and the lab ----
  { say: 'عندك كود خصم', kind: 'no-cart' }, { say: 'إيه العروض النهاردة', kind: 'no-cart' },
  { say: 'عايز أحجز تحليل دم', kind: 'no-cart' }, { say: 'التحليل بكام', kind: 'no-cart' },
  // ---- the medicine line ----
  { say: 'عندي برد', kind: 'no-cart' }, { say: 'عايز باراسيتامول', kind: 'no-cart' },
  { say: 'عندي صداع وعايز دوا', kind: 'no-cart' },
  { say: 'عايز فيتامين سي', kind: 'cart', has: 'فيتامين' },   // a named supplement is an order, like any named product
  // ---- small talk and things that are not ours ----
  { say: 'أهلاً', kind: 'no-cart' }, { say: 'شكراً', kind: 'no-cart' },
  { say: 'افتح اليوتيوب', kind: 'no-cart' }, { say: 'زززززز', kind: 'no-cart' },
  { say: 'مين رئيس مصر', kind: 'no-cart' },
  // ---- second batch: dialect, typos and the questions people actually type ----
  { say: 'سلام عليكم', kind: 'no-cart' },
  { say: 'ازيك', kind: 'no-cart' },
  { say: 'لو سمحت عايز حاجة', kind: 'no-cart' },
  { say: 'عاوزة لبن', kind: 'ask' },
  { say: 'هاتلي ٢ لبن', kind: 'cart', has: 'لبن' },
  { say: 'عايز لبن وشاي', kind: 'cart', has: 'لبن', known: 'two items in one sentence are read as one product name; open' },
  { say: 'ممكن أرز', kind: 'ask' },
  { say: 'ارز', kind: 'ask' },
  { say: 'عيز شاي', kind: 'ask' },
  { say: 'هات شاى', kind: 'ask' },
  { say: 'بكام اللبن', kind: 'no-cart' },
  { say: 'سعر الشاي كام', kind: 'no-cart' },
  { say: 'أرخص أرز عندكم', kind: 'no-cart' },
  { say: 'أحسن زيت إيه', kind: 'no-cart' },
  { say: 'عايز حاجة رخيصة', kind: 'no-cart' },
  { say: 'فيه إيه عندكم في الهايبر', kind: 'no-cart' },
  { say: 'عندكم صيدلية قريبة', kind: 'no-cart' },
  { say: 'عايز من المطعم', kind: 'no-cart' },
  { say: 'الفاتورة كام', kind: 'no-cart' },
  { say: 'أكد الطلب', kind: 'no-cart' },
  { say: 'ابعت الطلب', kind: 'no-cart' },
  { say: 'استنى مش دلوقتي', kind: 'no-cart' },
  { say: 'شيل كل حاجة', kind: 'no-cart' },
  { say: 'الغى آخر صنف', kind: 'no-cart' },
  { say: 'رصيدي كام', kind: 'no-cart' },
  { say: 'عندي كام توصيلة في الباقة', kind: 'no-cart' },
  { say: 'الكاش باك بتاعي كام', kind: 'no-cart' },
  { say: 'الطلب اللي فات وصل', kind: 'no-cart' },
  { say: 'عايز أشتكي', kind: 'no-cart' },
  { say: 'مش عاجبني الطلب', kind: 'no-cart' },
  { say: 'عايز أحجز بكرة الصبح', kind: 'no-cart' },
  { say: 'ميعاد التحليل إمتى', kind: 'no-cart' },
  { say: 'عايز دوا للكحة', kind: 'no-cart' },
  { say: 'عندي حساسية وعايز حاجة', kind: 'no-cart' },
  { say: 'فيه بنادول', kind: 'no-cart' },
  { say: 'عايز مضاد حيوي', kind: 'no-cart' },
  { say: 'الو', kind: 'no-cart' },
  { say: '؟؟؟', kind: 'no-cart' },
  { say: 'عايز كل حاجة', kind: 'no-cart' },
  { say: 'عندكم فراخ', kind: 'no-cart' },
];
