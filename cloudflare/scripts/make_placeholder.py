#!/usr/bin/env python3
"""Draw the tile a product with no photo gets.

36,290 cards point at a placeholder. The old file was a white square with a thin red line: on a phone the store read
as empty boxes, and the hyper - 19,782 products with no photo in the catalogue at all - read as a broken page. This
is a real picture instead: a warm card, a soft mark, and nothing that pretends to be the product.
"""
from PIL import Image, ImageDraw

W = H = 240
BG = (247, 243, 238)
INK = (139, 26, 43)
SOFT = (231, 220, 210)

img = Image.new('RGB', (W, H), BG)
d = ImageDraw.Draw(img)
# a rounded frame, so a grid of them reads as cards rather than blanks
d.rounded_rectangle([16, 16, W - 16, H - 16], radius=26, outline=SOFT, width=3)
# a bag: body, handle, and a quiet dot for the fold
cx, cy = W // 2, H // 2 + 6
d.rounded_rectangle([cx - 46, cy - 18, cx + 46, cy + 46], radius=12, outline=INK, width=5)
d.arc([cx - 26, cy - 48, cx + 26, cy + 4], start=180, end=360, fill=INK, width=5)
d.line([cx - 18, cy + 6, cx + 18, cy + 6], fill=SOFT, width=4)

img.save('/tmp/cl/cloudflare/public/img/placeholder.webp', 'WEBP', quality=82, method=6)
print('written')
