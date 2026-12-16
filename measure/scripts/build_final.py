import json, csv
Q = json.load(open('/tmp/cl/questions.json'))
C = {r['q']: r for r in json.load(open('/tmp/cl/results.json'))}
B = {b['q']: b for b in json.load(open('/tmp/cl/browser.json'))}
RAW = {r['q']: r for r in json.load(open('/tmp/cl/pilot/f_raw.json'))}
ENR = {r['q']: r for r in json.load(open('/tmp/cl/pilot/f_enr.json'))}
def cell(ok, card, cart, ms):
    f = lambda v: '—' if v is None else ('نعم' if v else 'لا')
    return f'صح: {f(ok)} · كارت: {f(card)} · سلة: {f(cart)} · زمن: {ms/1000:.1f}s'
rows, stats = [], {'cur': [], 'raw': [], 'enr': []}
for i, q in enumerate(Q, 1):
    k = q['q']; c = C[k]; r = RAW[k]; e = ENR[k]
    tgt = bool(q.get('exp_id'))
    cur_ok = bool(c['exp_rank']); cur_p1 = bool(c['exp_rank'] and c['exp_rank'] <= 20)
    raw_ok = bool(r['rank']); raw_p1 = bool(r['rank'] and r['rank'] <= 20)
    enr_ok = bool(e['rank']); enr_p1 = bool(e['rank'] and e['rank'] <= 20)
    cur_ms = B.get(k, {}).get('ms', c['ms'])
    rows.append([i, k, q.get('exp_name') or q.get('exp') or '',
        cell(cur_ok if tgt else None, c['n_products'] > 0, cur_p1 if tgt else None, cur_ms),
        cell(raw_ok if tgt else None, r['n'] > 0, raw_p1 if tgt else None, r['ms']),
        cell(enr_ok if tgt else None, e['n'] > 0, enr_p1 if tgt else None, e['ms']),
        (f"الحالي رتبة {c['exp_rank']}؛ " if c['exp_rank'] else '') +
        (f"خام رتبة {r['rank']}؛ " if r['rank'] else '') + (f"منضّف رتبة {e['rank']}" if e['rank'] else '')])
    if tgt:
        stats['cur'].append((cur_ok, cur_p1, cur_ms)); stats['raw'].append((raw_ok, raw_p1, r['ms'])); stats['enr'].append((enr_ok, enr_p1, e['ms']))
n = len(stats['cur'])
def line(s):
    return sum(1 for x in s if x[0]), sum(1 for x in s if x[1]), sum(x[2] for x in s)/len(s)
cur, raw, enr = line(stats['cur']), line(stats['raw']), line(stats['enr'])
def cards(D):
    t = 0
    for q in Q:
        d = D[q['q']]
        v = d.get('n', d.get('n_products'))
        if v: t += 1
    return t
summary = [
 [],
 ['ملخص (على 91 سؤال ليهم منتج متوقع)', 'النظام الحالي', 'Typesense خام', 'Typesense بعد التنضيف', '', ''],
 ['المنتج المتوقع ظهر في النتايج', f'{cur[0]} ({round(100*cur[0]/n)}%)', f'{raw[0]} ({round(100*raw[0]/n)}%)', f'{enr[0]} ({round(100*enr[0]/n)}%)', '', ''],
 ['منتج في أول صفحة (أول 20)', f'{cur[1]} ({round(100*cur[1]/n)}%)', f'{raw[1]} ({round(100*raw[1]/n)}%)', f'{enr[1]} ({round(100*enr[1]/n)}%)', '', ''],
 ['المنتج الأول نفسه هو الصح', str(sum(1 for q in Q if C[q['q']]['status']=='correct_top')), str(sum(1 for q in Q if RAW[q['q']]['rank']==1)), str(sum(1 for q in Q if ENR[q['q']]['rank']==1)), '', ''],
 ['كارت ظهر من أي نوع', str(cards(C)), str(cards(RAW)), str(cards(ENR)), '', ''],
 ['متوسط الزمن (مش مقارنة مباشرة)', f'{cur[2]/1000:.1f}s', f'{raw[2]:.0f}ms', f'{enr[2]:.0f}ms', '', ''],
]
method = [
 [],
 ['طريقة القياس', '', '', '', '', ''],
 ['الكورس', 'التلاتة اتقاسوا على الكتالوج كامل (18,067 منتج)، مش على الـ500، عشان المقارنة تبقى بنفس الحاجة.', '', '', '', ''],
 ['عمود 1', 'التطبيق الحالي على cashloop.pages.dev: الـ100 سؤال اتكتبوا في خانة البحث الحقيقية في متصفح، والزمن من الكتابة لحد أول كارت.', '', '', '', ''],
 ['عمود 2', 'Typesense 30.2 مفتوح المصدر شغال محليًا، 18,067 صف مستوردين زي ما هم، بحث على اسم المنتج عربي/إنجليزي بإعدادات Typesense الافتراضية (num_typos=2).', '', '', '', ''],
 ['عمود 3', 'نفس الـ18,067 بعد التنضيف: مرادفات السوق، البراند، المادة الفعالة، كلمات الفئة، تطبيع الحروف (چ→ج)، و52 مجموعة مرادفات جوه Typesense.', '', '', '', ''],
 ['الزمن', 'زمن عمود 1 من المتصفح على النت، وزمن 2 و3 من سيرفر Typesense محلي (مللي ثانية). مش نفس المسار، فمتقارنهمش كزمن — المقارنة في صح/كارت/سلة.', '', '', '', ''],
 ['حكم «صح»', 'المنتج المتوقع بالحرف ظاهر في النتايج. المكافئات وكارت «تقصد ده؟» اتحسبوا في ملف البيسلاين بس، مش هنا، عشان التلات أعمدة تتحسب بنفس القاعدة.', '', '', '', ''],
 ['فجوات الكتالوج', '5 أسئلة منتجها مش موجود في الكتالوج (كمامات، لبن جهينة نص لتر، زيت عافية 2 لتر، شامبو هيد اند شولدرز، وميراندا اللي اسمها في الكتالوج «ميرندا») — مالهاش «صح» في أي عمود.', '', '', '', ''],
 ['بوابة الـ500', 'اتعملت كمان: خام جاب المنتج في أول 20 في 85 من 91، والمنضّف 86 من 91 — رقم أعلى بكتير من الـ18 ألف، وده بيوري إن العينة الصغيرة بتجمّل النتيجتين.', '', '', '', ''],
 ['المتجهات', 'مفيش متجهات في القياس ده: bge-m3 على Workers AI محتاج حساب كلاودفلير بتاعك، ومحليًا مفيش موديل. العمودين دول بحث كلمات + مرادفات بس.', '', '', '', ''],
]
header = ['#', 'السؤال', 'المنتج المتوقع', 'النظام الحالي', 'Typesense خام', 'Typesense بعد التنضيف', 'ملاحظة']
out = '/downloads/CASHLOOP_SEARCH_PILOT_3COLUMNS_2026-12-16.csv'
with open(out, 'w', newline='', encoding='utf-8-sig') as f:
    w = csv.writer(f); w.writerow(header); w.writerows(rows)
    for s in summary: w.writerow(s)
    for m in method: w.writerow(m)
print('written', out); print('current', cur, 'raw', raw, 'enriched', enr, 'n', n); print('cards', cards(C), cards(RAW), cards(ENR))
