# الداتابيز — الجداول ومعانيها

المصدر: `cloudflare/migrations/` (العدد الحالي: `ls cloudflare/migrations/*.sql | wc -l`). أي تغيير في الـschema لازم يكون migration جديد، مش تعديل على القديم. الترقيم فيه فجوات وأرقام متكررة (مفيش `0020`، وتلات ملفات `0011_*`) — الترتيب بيتحدد بالسكربت `migrate.py`، مش بالاسم.

## المتاجر والمنتجات

| الجدول | الغرض | أهم الأعمدة |
|---|---|---|
| `merchants` | المتجر | `id`, `name`, `sector`, `sector_ar`, `cashback_bp`, `show_cashback`, `open`, `pickup` |
| `products` | الصنف | `id`, `merchant_id`, `sku`, `barcode`, `name_ar`, `name_en`, `category`, `unit`, `price_cents`, `in_stock`, `hidden`, `rx`, `price_on_request`, `image_url` |
| `product_variants` | الوحدة القابلة للبيع (شريط/علبة/مقاس/لون) | `id`, `product_id`, `kind`, `unit_label`, `colour`, `size`, `price_cents`, `stock` |
| `product_aliases` | أسماء بديلة للبحث | `product_id`, `alias` |
| `store_sections` | أقسام المتجر وترتيبها | `merchant_id`, `category`, `label`, `position`, `hidden` |
| `cashback_rules` | استثناءات الكاش باك | `merchant_id`, `category`, `kind`, `value` |
| `products_fts` | فهرس البحث | (FTS على الاسم والمرادفات) |

## السلة والطلب

| الجدول | الغرض | أهم الأعمدة |
|---|---|---|
| `carts` | سلة (لمستخدم أو لجهاز) | `id`, `user_id`, `device_id`, `merchant_id`, `status` |
| `cart_items` | سطر في السلة | `cart_id`, `product_id`, `variant_id`, `qty`, `unit_price_cents` |
| `orders` | الطلب | `id`, `public_id`, `user_id`, `merchant_id`, `merchant_count`, `address_text`, `subtotal_cents`, `delivery_fee_cents`, `cashback_cents`, `total_cents`, `status`, `placed_at` |
| `order_items` | سطر في الطلب (لقطة وقت الطلب) | `order_id`, `product_id`, `variant_id`, `name_snapshot`, `unit_price_cents`, `qty`, `line_total_cents` |
| `order_events` | سجل حالات الطلب | `order_id`, `status`, `at`, `by` |
| `addresses` | عناوين العميل | `user_id`, `line1`, `area`, `phone`, `is_default` |

## الحساب والفلوس

| الجدول | الغرض | أهم الأعمدة |
|---|---|---|
| `users` | العميل | `id`, `phone`, `name` |
| `wallet_entries` | قيود المحفظة | `user_id`, `order_id`, `type`, `amount_cents`, `idem_key` |
| `delivery_passes` | باقة التوصيل | `user_id`, `deliveries_total`, `deliveries_left`, `price_cents`, `paid_via`, `activated_by` |
| `settings` | أرقام التشغيل | `key`, `value`, `note` — منها `delivery_fee_cents=2000`، `cashback_bp=300`، `model_daily_limit_order=20` |
| `model_usage` | صرف الموديل اليومي | `day`, `model`, `calls` |

## الموظفين والاستيراد

| الجدول | الغرض | أهم الأعمدة |
|---|---|---|
| `staff_tokens` | توكنات الموظفين (sha256 بس) | `token_hash`, `merchant_id`, `role`, `revoked_at` |
| `staff_edits` | سجل تعديلات الموظفين | `product_id`, `action`, `field`, `old_value`, `new_value`, `actor` |
| `login_attempts` | محاولات الدخول | `key`, `at` |
| `import_runs` / `import_rows` / `import_skus` | استيراد المنتجات بالجملة | `run_id`, `sku`, `action`, `error` |

## قواعد لازم تفضل صحيحة

1. `wallet_entries` قيود مزدوجة، ومفيش رصيد سالب: الخصم بيتنفّذ كـstatement مش قراءة ثم كتابة.
2. `order_items` لقطة: الاسم والسعر وقت الطلب ما بيتغيروش لو المنتج اتعدّل بعدها.
3. `product_variants` هي مصدر السعر لأي وحدة؛ `products.price_cents` سعر عام مش بديل عن الوحدة.
4. `staff_tokens` بيخزن الـhash بس — نسخة الداتابيز مش بتدّي حد تسجيل دخول.
5. `settings` هي مصدر أرقام التشغيل (توصيل/كاش باك/حد الموديل) — مش أرقام مكتوبة في الواجهة.
