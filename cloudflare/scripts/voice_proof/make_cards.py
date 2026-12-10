#!/usr/bin/env python3
"""Turn results.json into one card page per clip: the phone screen plus exactly what the server said.

The card is only a layout. Every number on it is read from results.json, which is the server's own answer.
"""
import base64, html, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
results = json.load(open(os.path.join(HERE, 'results.json'), encoding='utf-8'))
shot_path = sys.argv[1] if len(sys.argv) > 1 else ''
shot = ''
if shot_path and os.path.exists(shot_path):
    shot = 'data:image/png;base64,' + base64.b64encode(open(shot_path, 'rb').read()).decode()

TITLES = {
    1: 'جملة واحدة فيها تلات أصناف',
    2: 'شيل صنف من السلة',
    3: 'شوف السلة وراجع الفاتورة',
    4: 'صنف مش موجود في المحل',
    5: 'دوا مش موجود — من غير بديل',
    6: 'معلومات المحل والصنف',
}


def esc(x):
    return html.escape(str(x if x is not None else ''))


def card(r):
    calls = r.get('tool_calls') or []
    call_lines = '\n'.join(
        f"{c.get('name')}({json.dumps(c.get('args') or {}, ensure_ascii=False)})" for c in calls) or 'مفيش نداء أدوات'
    toks = r.get('tokens') or {}
    tok = f"in {toks.get('prompt') or toks.get('promptTokenCount') or '—'} / out {toks.get('output') or toks.get('candidatesTokenCount') or '—'}"
    items = r.get('items') or []
    item_lines = '\n'.join(f"{i.get('name')} × {i.get('qty')} = {i.get('line_total') or i.get('line_total_egp')}" for i in items)
    money = ''
    if r.get('total') is not None:
        money = f"الإجمالي من الكود: {r.get('total')} — اللي هيتدفع: {r.get('cash_to_pay')}"
    return f"""<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8">
<style>
 body{{margin:0;background:#0b1220;color:#eaf0ff;font-family:"Noto Naskh Arabic","Noto Sans Arabic",system-ui,sans-serif;
       width:720px;height:1280px;display:flex;flex-direction:column;box-sizing:border-box;padding:18px 22px}}
 .top{{display:flex;justify-content:space-between;align-items:center;font-size:19px;color:#8ea3c8}}
 .title{{font-size:31px;font-weight:700;margin:8px 0 12px}}
 .shot{{height:520px;display:flex;justify-content:center;margin-bottom:10px}}
 .shot img{{height:520px;border-radius:22px;border:3px solid #1d2b47}}
 .row{{font-size:20px;line-height:1.45;margin:6px 0}}
 .k{{color:#7fd1a6;font-weight:700}}
 .said{{color:#ffd479}}
 pre{{direction:ltr;text-align:left;background:#111c31;border:1px solid #1d2b47;border-radius:12px;padding:10px;
      font-size:17px;line-height:1.35;margin:6px 0;white-space:pre-wrap;font-family:ui-monospace,Menlo,monospace}}
 .foot{{margin-top:auto;font-size:16px;color:#8ea3c8;border-top:1px solid #1d2b47;padding-top:8px}}
</style></head><body>
<div class="top"><span>كاش لوب · إنتاج</span><span>مقطع {r['n']} من 6 · {esc(r['secs'])} ثانية</span></div>
<div class="title">{esc(TITLES.get(r['n'], ''))}</div>
<div class="shot">{'<img src="' + shot + '">' if shot else ''}</div>
<div class="row"><span class="k">اللي اتقال:</span> <span class="said">{esc(r['said'])}</span></div>
<div class="row"><span class="k">اللي سمعه:</span> {esc(r['transcript'])}</div>
<div class="row"><span class="k">الرد:</span> {esc(r['answer'])}</div>
{('<div class="row"><span class="k">السلة:</span></div><pre>' + esc(item_lines) + '</pre>') if item_lines else ''}
{('<div class="row">' + esc(money) + '</div>') if money else ''}
<div class="row"><span class="k">الأدوات اللي الموديل طلبها:</span></div><pre>{esc(call_lines)}</pre>
<div class="foot">طلب حقيقي على /api/assistant/voice · {esc(r.get('model') or '')} · توكنز {esc(tok)} · {esc(r['secs'])} ثانية · الشاشة صورة من الموقع</div>
</body></html>"""


for r in results:
    p = os.path.join(HERE, f"card{r['n']}.html")
    open(p, 'w', encoding='utf-8').write(card(r))
    print(p)
