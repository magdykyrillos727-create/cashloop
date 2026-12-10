-- chefaa 2026-12-08 additions: 1650 medicines, prepared 2026-12-10, NOT APPLIED.
-- Idempotent: a row is inserted only when no product already carries its chefaa sku.
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63396','لاصقة فاست هيت لتخفيف آلام العضلات | 4 لصقات','Fast Heat Relief Pain Over Clothes | 4 Patches','أدوية','4 لصقات',36000,'https://cdn.chefaa.com/public/uploads/products/fast-heat-relief-pain-over-clothes-4-pcs-up40-01768132331.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63396');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63397','لاصقة فاست هيت لتخفيف آلام العضلات | 4 لصقات','Fast Heat Relief Pain | 4 Patches','أدوية','4 لصقات',36000,'https://cdn.chefaa.com/public/uploads/products/fast-heat-relief-pain-4-pcs-7wju-01768132558.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63397');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63395','فاست هيت بيريود باتش | 3 لصقات','Fast Heat Oudourless Heat Relief Priod Pain | 3 Patches','أدوية','3 لصقات',36000,'https://cdn.chefaa.com/public/uploads/products/fast-heat-oudourless-heat-relief-priod-pain-3-pcs-afrl-01768131589.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63395');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:133','بانادول اكسترا اوبتيزورب لتخفيف إضافي مسكن فعال للألم والحمي | 24 قرص','Panadol | Extra Optizorb Tablets for Extra Effective Relief for Pain and Fever | 24 Tabs','أدوية','24 قرص',5800,'https://cdn.chefaa.com/public/uploads/products/panadol-extra-tab-01762260859.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:133');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:60721','دوليبران 1000 مجم باراسيتامول مسكن للصداع والآلام | 20 قرص','Doliprane Pain & Fever 1000mg | 20 Tabs','أدوية','20 قرص',6000,'https://cdn.chefaa.com/public/uploads/products/novaldol-analgesic-and-pain-killer-1000-mg-15-tablets-duypvp2r-duzdvqep-01754833691.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:60721');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2104','اقراص دوليبران 1000 باراسيتامول doliprane | ١٥ قرص','Doliprane Pain & Fever 1000mg | 15 Tabs','أدوية','',4800,'https://cdn.chefaa.com/public/uploads/products/novaldol-analgesic-and-pain-killer-1000-mg-15-tablets-01754834008.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2104');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5048','بانادول كولد اند فلو علاج فعال لأعراض البرد و الإنفلونزا | 24 قرص','Panadol Cold & Flu Non-Drowsy for Effective Relief from Cold & Flu Symptoms | 24 Tabs','أدوية','24 قرص',7600,'https://cdn.chefaa.com/public/uploads/products/panadol-cold-and-flu-day-01757586304.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5048');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:576','ايريوس أقراص لحساسية الانف والارتيكاريا 5 مجم |20 قرص','Aerius Anti- Allergy & Urticaria 5mg | 20 Tabs','أدوية','20 قرص',11800,'https://cdn.chefaa.com/public/uploads/products/aerius-5mg-30-tab-01744709703.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:576');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:55952','نازونيكس 0.05% بخاخ للانف موميتازون فيورات مونوهيدرات 120 بخة | 18جم','Nasonex 0.05% Mometasone Furoate Monohydrate Nasal Spray 120 Puffs | 18gm','أدوية','',15700,'https://cdn.chefaa.com/public/uploads/products/nasonex-005-mometasone-furoate-monohydrate-aqueous-nasal-spray-scent-free-18-grw0tq-01744709642.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:55952');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2103','تلفاست مضاده للحساسية ولا تسبب النعاس 120مجم | 20 قرص','Telfast Allergy Non Sedating 120 mg For Allergic Rhinitis | 20 Tablets','أدوية','20 قرص',11600,'https://cdn.chefaa.com/public/uploads/products/telfast-antihistamine-allergy-tablets-120-mg-20-tablets-01742218104.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2103');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2112','بخاخ نازاكورت للانف للحساسية واحتقان الانف 55 ميكجم | 120جرعه','Nasacort AQ Allergy Nasal spray suspension 55 micrograms/dose 24 Hours Relief | 120Dose','أدوية','',15100,'https://cdn.chefaa.com/public/uploads/products/nasacort-aq-allergy-nasal-spray-suspension-55-microgramsdose-24-hours-relief-of-nasal-congestion-sneezing-runny-nose-itchy-nose-01742217532.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2112');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:11995','انتروجرمينا امبول بروبيوتيك للقولون للاطفال والكبار 2 مليار/5 مل enterogermina | ١٠ امبولات','Enterogermina Probiotics 2 Billion/5ml Oral Suspension Restore normal gut flora balance |10 Vials','أدوية','',22000,'https://cdn.chefaa.com/public/uploads/products/enterogermina-oral-suspension-2-billion-5ml-20-vials-fvga-01742215810.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:11995');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2105','دواء برونشيكم شراب للكبار وللاطفال للكحة bronchicum syrup | ١٠٠ مل','Bronchicum Anti cough Elixir herbal medicine used in case of Productive cough & acute bronchitis | 100ml','أدوية','',9900,'https://cdn.chefaa.com/public/uploads/products/bronchicum-s-elixir-anti-cough-elixir-100-ml-01742214935.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2105');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28539','لينكس للبالغين | 14 كبسولة','Linex Adults | 14 Caps','أدوية','14 كبسولة',26000,'https://cdn.chefaa.com/public/uploads/products/linex-adults-14-capsules-zkse-01724148665.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28539');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2109','مالوكس اكياس maalox دواء للحموضه والحرقان - ليمون | 20 كيس','Maalox | Antacid Oral Suspensions Lemon Flavoring | 20 Sachets | 5ml','أدوية','20 كيس',12000,'https://cdn.chefaa.com/public/uploads/products/maalox-antacid-oral-suspensions-in-sachets-lemon-flavoring-20-sachets-each-5ml-stomach-pain-heartburn-gastroesophageal-reflux-01742216957.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2109');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24537','انتوبرال ٢٠ مجم حبوب المعدة لعلاج الحموضة والحرقان | 14 قرص','Antopral 20mg Heartburn | 14 Tabs','أدوية','14 قرص',8800,'https://cdn.chefaa.com/public/uploads/products/antopral-20-mg-14-tab-djij-01732106352.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24537');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2102','تلفاست اقراص لحساسية الانف والارتيكاريا 180مجم | 20 قرص','Telfast Allergy Non-Sedating 180 mg | 20 Tablets','أدوية','20 قرص',16000,'https://cdn.chefaa.com/public/uploads/products/telfast-antihistamine-allergy-tablets-180-mg-20-tablets-01742218244.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2102');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:60417','روتادايجست | 30 كبسولة','Rotadigest | 30 Caps','أدوية','30 كبسولة',25000,'https://cdn.chefaa.com/public/uploads/products/rotadigest-30-caps-2pg9-01744115078.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:60417');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:60806','روتاهيلكس اكسترا اقراص استحلاب بنكهة العسل والليمون | 24 قرص','Rotahelex Extra with Lemon & Honey Flavor | 24 Lozenges','أدوية','24 قرص',15000,'https://cdn.chefaa.com/public/uploads/products/rotahelex-extra-with-lemon-honey-flavor-24-lozenges-9kxt-01744121556.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:60806');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:569','كلاريتين اقراص claritine للجيوب الأنفية والحساسية | 20 قرص','Claritine Allergies and Congestion 10mg | 20 Tabs','أدوية','20 قرص',11000,'https://cdn.chefaa.com/public/uploads/products/claritine-10-mg-20-tab-01675243510.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:569');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:173','كلاريتين شراب | للحساسية والجيوب الأنفية والزكام | 100 مل','Claritine 1mg/ml Syrup | 100ml','أدوية','',6200,'https://cdn.chefaa.com/public/uploads/products/1622622310claritine-1mgml-syrup-100ml-chefaapng','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:173');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:181','بانادول لعلاج نزلات البرد الحادة (كومتركس أقراص comtrex ) | ٢٠ قرص','Panadol Acute Head Cold | 20 Tabs','أدوية','',6200,'https://cdn.chefaa.com/public/uploads/products/comtrex-tabs-01749548675.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:181');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:299','قطرة أوتريفين للكبار نقط للانف Otrivin للاحتقان والانسداد | 15 مل','Otrivin | Adult 0.1% Nasal Drops Unblocks Your Nose within Minutes & Relief Congestion up to 12 Hours | 15ml','أدوية','',2400,'https://cdn.chefaa.com/public/uploads/products/otrivin-nasal-drops-adult-15-ml-01757586554.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:299');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:175','اقراص كونجستال للبرد congestal tab | ٢٠ قرص','Congestal To Treat Cold and Flu | 20 Tabs','أدوية','',5000,'https://cdn.chefaa.com/public/uploads/products/congestal-tab-01668935220.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:175');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5421','شامبو نيزابكس للقشرة والفطريات nizapex shampoo | ٨٠ مل','Nizapex | Shampoo | 80ml','أدوية','',6800,'https://cdn.chefaa.com/public/uploads/products/nizapex-shampoo-80-ml-01719728731.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5421');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4900','برشام فياجرا 100 للرجال للانتصاب (سيلدينافيل 100 مجم) | 4 قرص','Viagra | Sexual Problems 100mg | 4 Tabs','أدوية','4 قرص',14400,'https://cdn.chefaa.com/public/uploads/products/viagra-100-mg-01721401458.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4900');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5440','بانادول مايجرين اقراص مسكن للصداع النصفي | 30 قرص','Panadol Migraine | 30 Tabs','أدوية','30 قرص',5100,'https://cdn.chefaa.com/public/uploads/products/panadol-migraine-01757600065.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5440');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5027','أوبلكس-ن شراب | للكحه وطارد للبلغم | 125 مل','Oplex-N Syrup | Cough and expectorant | 125 ml','أدوية','',3100,'https://cdn.chefaa.com/public/uploads/products/oplex-n-syup-01736859156.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5027');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5036','اقراص ديكانست اس ار للبرد وللصداع وللجيوب الانفية decancit sr | ٢٠ قرص','Decancit Sr for Colds | 20 Tabs','أدوية','',4200,'https://cdn.chefaa.com/public/uploads/products/decancit-sr-tablet-01720439937.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5036');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24534','دواء ميثايلتكنو للنساء والرجال Methyltechno بديل حقن فيتامين ب12 | 30 فيلم','Methyltechno 1000mcg | 30 Orodissolvable Films','أدوية','',13500,'https://cdn.chefaa.com/public/uploads/products/methyltechno-1000-mcg-30-orodissolvable-films-2hmo-01672675372.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24534');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24288','بيكتول استحلاب للزور بالليمون والعسل | 1 شريط','Pectol Fresh (Lemon + Honey) | 1 Tab','أدوية','1 شريط',2500,'https://cdn.chefaa.com/public/uploads/products/pectol-fresh-lemonvitc-8tab-5njg-01669126134.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24288');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7320','اميجراويست 2.5 amigrawest tab برشام للصداع النصفي | 4 اقراص','Amigrawest for migraine 2.5mg | 4 Tabs','أدوية','4 اقراص',5600,'https://cdn.chefaa.com/public/uploads/products/amigrawest-25mg-4tabs-qfxf-1641156776.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7320');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2137','بانادول ادفانس 500 مجم باراسيتامول مسكن للألم بفاعلية | 48 قرص','Panadol | Advance Tablets for Fast Pain and Fever Treatment | 48 Tabs','أدوية','48 قرص',9200,'https://cdn.chefaa.com/public/uploads/products/panadol-advance-24-tablet-01757585228.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2137');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31722','مانوفيبركين بلس سبراي مخدر موضعي | 15 مل','Manovipercaine Plus | 10% Spray | 15 ml','أدوية','',5600,'https://cdn.chefaa.com/public/uploads/products/manovipercaine-10-spray-15-ml-4l49-01699276439.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31722');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1895','كريم كارباميد للوجه والمنطقه الحساسة والقدم للجفاف والتفتيح | 30 جم','Carbamide Urea 10% Humectant and Soothing Agent Topical Cream | 30gm (Memphis)','أدوية','',4500,'https://cdn.chefaa.com/public/uploads/products/carbamide-cream-50-gm-01792065665.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1895');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5443','كيناكومب كريم للتسلخات وعلاج الالتهابات | 15جم','Kenacomb Cream | 15gm','أدوية','',3600,'https://cdn.chefaa.com/public/uploads/products/1628594870kenacomb-cream-15gm-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5443');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1906','كريم بانثينول للوجه والشعر مرطب فعال panthenol cream | ٥٠ جم','Panthenol Cream 2% | 50gm','أدوية','',9500,'https://cdn.chefaa.com/public/uploads/products/1594655177panthenol-cream-50gmjpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1906');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:6114','إكتوميثرين 5 (بيرميثرين 5٪) للبالغين | 50مل','Ectomethrin 5% Lotion for Adults | 50ml','أدوية','',5500,'https://cdn.chefaa.com/public/uploads/products/1628512021اكتوميثرين-5-بيرميثرين-5-للبالغين-50ملpng','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:6114');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4902','حبوب فياجرا ٥٠ سيلدينافيل للرجال لضعف الانتصاب | 4 أقراص','Viagra | Sexual Problems 50mg | 4 Tabs','أدوية','4 أقراص',11200,'https://cdn.chefaa.com/public/uploads/products/viagra-50-mg-01686657145.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4902');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7980','زيثرون مضاد حيوي 500مج | 5 اقراص','Xithrone Antibiotic 500mg | 5 Tabs','أدوية','5 اقراص',8600,'https://cdn.chefaa.com/public/uploads/products/xithrone-antibiotic-500mg-5tab-2rdg-1641396051.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7980');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24146','ليدوكايين سبراي بنج موضعي بخاخ لازالة الشعر وتأخير القذف | 15 مل','Lidocaine | Spray 10% | 15ml','أدوية','',3800,'https://cdn.chefaa.com/public/uploads/products/lidocaine-spray10-15ml-urwb-01690293358.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24146');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:30002','بريدوكايين كريم | 30جم','Pridocaine Cream | 30gm','أدوية','',5500,'https://cdn.chefaa.com/public/uploads/products/pridocaine-cream-30-gm-7wg0-01720229894.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:30002');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1904','مرهم ميبو للحروق والجروح mebo | ١٥ جم','Mebo | Ointment For Superficial Burns And Abrasions| 15gm','أدوية','',10900,'https://cdn.chefaa.com/public/uploads/products/1628668245mebo-15gmjpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1904');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24796','بانثينول كريم 2% | 20جم','Panthenol Cream 2% | 20gm','أدوية','',4500,'https://cdn.chefaa.com/public/uploads/products/panthenol-cream-2-20gm-dfsk-01765723500.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24796');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5032','برشام فلاجيل 500 للالتهابات ومطهر معوي flagyl tablet | ٢٠ قرص','Flagyl Intestinal Antiseptic 500mg | 20 Tabs','أدوية','',3400,'https://cdn.chefaa.com/public/uploads/products/flagyl-500-tablet-01721656290.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5032');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24688','اقراص ماغنسيوم بلس للنوم وللتخسيس magnesium plus | ٣٠ قرص','Magnesium Plus | 30 Tabs','أدوية','',4500,'https://cdn.chefaa.com/public/uploads/products/ماغنيسوم-بلس-30-قرص-0m2k-01676200884.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24688');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25795','لاميفين كريم 1٪ | 15 جم','Lamifen 1% | Cream | 15gm','أدوية','',1800,'https://cdn.chefaa.com/public/uploads/products/lamifen-1-cream-15gm-tg5h-01668922631.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25795');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10969','الفينترن مضاد للالتهابات | 30 قرص','Alphintern Anti Inflammatory | 30 Tabs','أدوية','30 قرص',8700,'https://cdn.chefaa.com/public/uploads/products/alphintern-anti-inflammatory-30tab-bpuf-01673270729.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10969');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28019','اقراص سيالونج 20 مجم cialong لضعف الانتصاب | 4 أقراص','Cialong 20mg | 4 Tabs','أدوية','4 أقراص',6000,'https://cdn.chefaa.com/public/uploads/products/cialong-20mg-4tabs-6wd9-01722460680.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28019');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7887','تلفاست مزيل للاحتقان والحساسية telfast decongestant | ١٠ اقراص','Telfast Decongestant Antihistamine Allergy for Allergic Rhinitis with Nasal Congestion 60mg | 10 Tabs','أدوية','',6300,'https://cdn.chefaa.com/public/uploads/products/telfast-decongestant-10tabs-b75k-01742218384.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7887');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27886','أقراص تادالونج 20 مجم للانتصاب tadalong tab | ٤ أقراص','Tadalong Tadalafil 20mg | 4 Tabs','أدوية','',8400,'https://cdn.chefaa.com/public/uploads/products/tadalong-20-mg-4-tab-7bzl-01724676907.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27886');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24543','ميباكو برشام فوليك اسيد ٥٠٠ للحامل وصحة الشعر | 20 قرص','Folic Acid 500mcg | 20 Tabs (MEPACO)','أدوية','20 قرص',4000,'https://cdn.chefaa.com/public/uploads/products/folic-acid-mepaco-500-mcg-20-tabs-52ks-01736413470.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24543');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:572','تلفاست شراب للاطفال لأعراض البرد والحساسية بطعم التوت | 100مل','Telfast Allergy Non-Sedating | 100 ml Oral Suspension Raspberry Flavor For Allergic Rhinitis /Urticaria 12 Hours Relief','أدوية','',6300,'https://cdn.chefaa.com/public/uploads/products/telfast-30mg-5ml-susp-100ml--01742218560.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:572');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4939','دواء لاري برو استحلاب للزور والحلق للاحتقان والالتهاب | 20 قرص','Larypro to Treat Sore Throat | 20 Lozenges','أدوية','20 قرص',4400,'https://cdn.chefaa.com/public/uploads/products/lary-pro-20-lozenges-01686654584.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4939');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2437','اولفنت شراب للاطفال والكبار للكحة allvent syrup | ١٢٥ مل','All-Vent Syrup for Cough | 125ml','أدوية','',3400,'https://cdn.chefaa.com/public/uploads/products/1630931095all-vent-syrup-to-cough-125-mljpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2437');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1907','ماكرو بانثينول كريم للبشرة الدهنية والجافة macro panthenol | ٥٠ جم','Macro Panthenol | Cream | 50gm','أدوية','',7000,'https://cdn.chefaa.com/public/uploads/products/macro-panthenol-cream-50-gm-01680176758.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1907');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5029','فوار استيل سستايين 600 مذيب وطارد للبلغم | 10 أكياس','Acetylcistein | To Treat Bronchitis Effervescent Bags 600ml | 10 Sachets','أدوية','10 أكياس',7000,'https://cdn.chefaa.com/public/uploads/products/1630999764acetylcistein-to-treat-bronchitis-effervescent-bags-600mljpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5029');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2798','مرهم فاكتو للبواسير والناسور والشرخ faktu ointment | ٣٠ جم','Faktu Ointment For Internal and External Hemorrhoids | 30gm','أدوية','',7600,'https://cdn.chefaa.com/public/uploads/products/faktu-ointment-30g-for-internal-and-external-haemorrhoids-01721634592.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2798');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24991','أكريتين 0.025٪ كريم | 30جم','Acretin 0.025% Cream | 30gm','أدوية','',3800,'https://cdn.chefaa.com/public/uploads/products/acretin-0025-cream-30-gm-jjad-01670783383.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24991');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29383','برشام ميلجا ادفانس للرجال والنساء للأعصاب milga advance | ٣٠ قرص','Milga Advance | 30 Tabs','أدوية','',15000,'https://cdn.chefaa.com/public/uploads/products/milga-advance-30tab-wqzn-11690285660.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29383');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24286','بيكتول استحلاب نعناع لالتهاب الحلق pectol fresh | شريط واحد','Pectol fresh Eucalyptus +Vitamin C | 8 Tabs','أدوية','',2500,'https://cdn.chefaa.com/public/uploads/products/pectol-fresh-eucalyptusvitc-8tab-oem1-01669126179.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24286');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:45515','لونا | مستنشق يزيل احتقان الأنف','Luna | Canister Inhaler','أدوية','',2000,'https://cdn.chefaa.com/public/uploads/products/luna-canister-inhaler-24pcs-ms3q-01699976531.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:45515');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:45532','لونا | مستنشق علبه | 1 قطعه','Luna | Canister Inhaler | 1 Pcs','أدوية','1 قطع',1600,'https://cdn.chefaa.com/public/uploads/products/luna-canister-inhaler-24pcs-iayq-01653507548.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:45532');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:664','هيرو بيبي | اتش ايه لبن اطفال | 400جم','Hero Baby | HA Milk | 400gm','أدوية','',45900,'https://cdn.chefaa.com/public/uploads/products/hero-baby-ha-milk-400-gm-01724071888.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:664');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:665','لبن هيرو بيبي نيوتراديفنس 1 لتقوية المناعة | 400 جم','Hero Baby | Nutradefense 1 Milk | 400gm','أدوية','',38400,'https://cdn.chefaa.com/public/uploads/products/hero-baby-nutradefense-1-milk-400-gm-01724072245.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:665');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:666','لبن هيرو بيبي نيوتراديفنس 2 لنمو صحى وتقوية المناعة | 400 جم','Hero Baby | Nutradefense 2 Milk | 400gm','أدوية','',40200,'https://cdn.chefaa.com/public/uploads/products/hero-baby-nutradefense-2-milk-400-gm-01713270740.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:666');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:659','لبن هيرو بيبي 1 للرضع حتي 6 اشهر | 400جم','Hero Baby 1 Milk | 400gm','أدوية','',29500,'https://cdn.chefaa.com/public/uploads/products/hero-baby-1-milk-400-gm-01724071518.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:659');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:660','لبن هيرو بيبي 2 للرضع من 6 الي 12 شهر | 400 جم','Hero Baby 2 Milk | 400gm','أدوية','',28100,'https://cdn.chefaa.com/public/uploads/products/hero-baby-2-milk-400-gm-01724071653.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:660');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:663','لبن هيرو بيبي دايجست للمغص والامساك hero baby digest | ٤٠٠ جم','Hero Baby Digest Milk | 400gm','أدوية','',43400,'https://cdn.chefaa.com/public/uploads/products/hero-baby-digest-milk-400-gm-01724071778.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:663');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:661','لبن هيرو بيبي ال اف للحساسية تجاه سكر اللاكتوز | 400 جم','Hero Baby LF Milk | 400gm','أدوية','',40400,'https://cdn.chefaa.com/public/uploads/products/hero-baby-lf-milk-400-gm-01724071976.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:661');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5038','وان تو ثرى اقراص 123 للكبار للبرد والانفلونزا | 20 قرص','1 2 3 | Cold And Flu | 20 Tabs','أدوية','20 قرص',4000,'https://cdn.chefaa.com/public/uploads/products/16309226631-2-3-cold-and-flu-20-tabsjpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5038');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9576','ابيليفاي مضاد للذهان 15مج | 10 اقراص','Abilify Antipsychotic 15mg | 10 Tabs','أدوية','10 اقراص',33050,'https://cdn.chefaa.com/public/uploads/products/abilify-antipsychotic-15mg-10tab-d6qn-01665935688.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9576');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9570','ابيليفاي مضاد للذهان 5مج | 10 اقراص','Abilify Antipsychotic 5mg | 10 Tabs','أدوية','10 اقراص',13450,'https://cdn.chefaa.com/public/uploads/products/abilify-antipsychotic-5mg-10tab-ogv8-01670340054.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9570');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27439','أبيمول 300 ملجم | 5 أقماع','abimol 300mg | 5 supps','أدوية','5 أقماع',1500,'https://cdn.chefaa.com/public/uploads/products/abimol-infant-300mg-5-suppositories-nynm-01672577662.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27439');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4629','أبيمول مسكن وخافض للحرارة 500مج | 20 قرص','Abimol Analgesic & Antipyretic 500mg | 20 Tabs','أدوية','20 قرص',2400,'https://cdn.chefaa.com/public/uploads/products/1621861754abimol-analgesic-antipyretic-500mg-20-tab-chefaapng','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4629');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4625','أبيمول أكسترا | مسكن وخافض للحرارة 500/30مج | 20 قرص','Abimol Extra | Analgesic & Antipyretic 500/30mg | 20 Tabs','أدوية','20 قرص',2800,'https://cdn.chefaa.com/public/uploads/products/abimol-extra-01675347350.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4625');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:50298','أسيكزيما | كريم موضعي | 15جم','Aceczema | Topical Cream | 15gm','أدوية','',4900,'https://cdn.chefaa.com/public/uploads/products/aceczema-cream-15-gmb0nm-01735045932.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:50298');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9417','استيل سستايين طارد للبلغم 200مج | 10 اكياس فوارة','Acetylcistein Expectorant 200mg | 10 Sach','أدوية','10 اكياس',5500,'https://cdn.chefaa.com/public/uploads/products/acetylcysteine-expectorant-200mg-10sach-btnd-01721225978.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9417');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:50306','أكتى كولا أدفانس | 30 كيس','Acti-Colla Advance | 30 Sachet','أدوية','30 كيس',99000,'https://cdn.chefaa.com/public/uploads/products/acticolla-advance-30-sachetstc3l-01747663968.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:50306');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:11017','اكتى كولا سي لعلاج التهاب وخشونة المفاصل | 10 أكياس','Acti-Colla C | 10 Sachets','أدوية','10 أكياس',29500,'https://cdn.chefaa.com/public/uploads/products/acti-colla-c-10-sachets-viws-01686656088.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:11017');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:11018','أكياس اكتى كولا سي لعلاج التهاب وخشونة المفاصل | 30 كيس','Acti-Colla C | 30 Sachets','أدوية','30 كيس',76500,'https://cdn.chefaa.com/public/uploads/products/acti-colla-c-30-sachets-skkt-1643207790.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:11018');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9201','اسيكلوفير مضاد للفيروسات 400مج | 35 قرص','Acyclovir Antivirus 400mg | 35 Tabs','أدوية','35 قرص',21000,'https://cdn.chefaa.com/public/uploads/products/acyclovir-antivirus-400mg-35tab-d5sj-01736339928.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9201');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27454','ادابالين جل مقشر للتفتيح وعلاج الحبوب والبقع الداكنة | 30 جم','Adapalene 0.1% Gel | 30gm','أدوية','',3400,'https://cdn.chefaa.com/public/uploads/products/adapalene-gel-30-gm-6pio-01674981732.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27454');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25251','ادول | 500مج | 24 كبسولة','Adol | 500mg | 24 Caplets','أدوية','24 كبسولة',3200,'https://cdn.chefaa.com/public/uploads/products/adol-sinus-24-caplets-4zti-01678612271.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25251');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27456','ادولور 30 ملجم | 3 أمبولات','Adolor 30mg | 3 Ampules','أدوية','3 أمبول',3600,'https://cdn.chefaa.com/public/uploads/products/adolor-30-mg-2-ml-3-amp-dzdl-01672583768.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27456');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27463','ادويفلام اي ار | مضاد للالتهاب ومسكن للالام 50مج | 20 كبسولة','Adwiflam ER | Anti-Inflammatory & Analgesic 50mg | 20 Caps','أدوية','20 كبسولة',4200,'https://cdn.chefaa.com/public/uploads/products/adwiflam-50mg-20-capsules-m23c-01675351294.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27463');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27458','ادويتين | 30 مجم | 30 كبسولات','Adwitine | 30 mg | 30 caps','أدوية','30 كبسولات',24300,'https://cdn.chefaa.com/public/uploads/products/adwitine-30-mg-30-caps-hdhs-01672584270.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27458');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24212','أجيرا | كريم لحب الشباب | 50جم','Agera | Acne Cream | 50GM','أدوية','',19900,'https://cdn.chefaa.com/public/uploads/products/agera-acne-cream-50gm-xwfu-01721294925.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24212');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10630','اجركس | للوقاية من التجلط 75مج | 60 قرص','Aggrex | To Prevent Thrombosis 75mg | 60 Tabs','أدوية','60 قرص',2700,'https://cdn.chefaa.com/public/uploads/products/aggrex-to-prevent-thrombosis-75mg-60tab-l730-01666103385.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10630');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5054','أجيولاكس حبيبات ملين طبيعي | 12 كيس','Agiolax Natural Laxative Granules | 12 Sachets','أدوية','12 كيس',15000,'https://cdn.chefaa.com/public/uploads/products/agiolax-sachets-01675954686.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5054');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27737','ايرونيل | 2.5 ملجم | 20 قرص','Aironyl | 2.5mg | 20 Tablet','أدوية','20 قرص',2200,'https://cdn.chefaa.com/public/uploads/products/aironyl-20tab-yvcm-01673176522.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27737');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25273','ايرونيل شراب | 120مل','Aironyl Syrup | 120ml','أدوية','',2900,'https://cdn.chefaa.com/public/uploads/products/aironyl-1-5-mg-5-ml-syrup-120-ml-bnp7-01668014347.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25273');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27546','البندازول 400 ملجم | 6 أقراص','Albendazole 400mg | 6 Tabs','أدوية','6 أقراص',4600,'https://cdn.chefaa.com/public/uploads/products/albendazol-400mg-6tab-8gb7-01672659848.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27546');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10820','الدوميت لتخفيض ضغط الدم 250مج | 30 قرص','Aldomet To Lower Blood Pressure 250mg | 30 Tabs','أدوية','30 قرص',11100,'https://cdn.chefaa.com/public/uploads/products/aldomet-to-lower-blood-pressure-250mg-30tab-ogs9-01665391800.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10820');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9476','اليريد مضاد للحساسية 10مج | 30 قرص','Alerid Anti-allergic 10mg | 30 Tabs','أدوية','30 قرص',9300,'https://cdn.chefaa.com/public/uploads/products/alerid-anti-allergic-10mg-20tab-qtvf-01665594307.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9476');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28722','اليرتام | 180مجم | 10قرص','Alertam | 180Mg | 10Tab','أدوية','10 قرص',5400,'https://cdn.chefaa.com/public/uploads/products/alertam-180mg-10tab-dzxi-01680654011.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28722');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10367','الجازون | كريم لعلاج الآلام الروماتيزمية | 40جم','Algason | Cream Rheumatic Pain | 40gm','أدوية','',4600,'https://cdn.chefaa.com/public/uploads/products/algason-rheumatic-pain-40gm-cream-fsst-01721563686.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10367');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:50375','ألكا مصر 5جم | 12 كيس','Alka-Misr 5gm | 12 Sachets','أدوية','12 كيس',4000,'https://cdn.chefaa.com/public/uploads/products/alka-misr-new-pricetwxd-01736082317.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:50375');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10817','الكابرس لعلاج ارتفاع ضغط الدم 5مج | 20 قرص','Alkapress High Blood Pressure 5mg | 20 Tabs','أدوية','20 قرص',5800,'https://cdn.chefaa.com/public/uploads/products/alkapress-high-blood-pressure-5mg-20tab-bx0c-01665392744.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10817');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:44676','الكابريس تريو لعلاج ارتفاع ضغط الدم 5/160/12.5ملجم | 14 قرص','Alkapress Trio Treating High Blood Pressure 5/160/12.5mg | 14 Tabs','أدوية','14 قرص',9700,'https://cdn.chefaa.com/public/uploads/products/alkapress-trio-treating-high-blood-pressure-5160125-mg-14tab-jv5m-01721562474.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:44676');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:44679','الكابريس تريو لعلاج ارتفاع ضغط الدم 5/160/25ملجم | 14 قرص','Alkapress Trio Treating High Blood Pressure 5/160/25mg | 14 Tabs','أدوية','14 قرص',11000,'https://cdn.chefaa.com/public/uploads/products/alkapress-trio-treating-high-blood-pressure-5160125-mg-14tab-7uy1-du5kiiiu-01721562989.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:44679');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24324','دواء الكابرايد 50 لعسر الهضم alkapride | ٣٠ قرص','Alkapride 50mg | 30 Tabs','أدوية','',9000,'https://cdn.chefaa.com/public/uploads/products/alkapride-50-mg-30-tab-7sg6-01666623958.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24324');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9475','ألليربان لعلاج الحساسية 1مج/5مل | 100مل شراب','Allerban Allergies 1mg/5ml | 100ml Susp','أدوية','',3300,'https://cdn.chefaa.com/public/uploads/products/allerban-allergies-1mg5ml-100ml-susp-megz-01665594259.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9475');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25170','الليربان اس ار 2مجم | 20 قرص','Allerban Sr 2mg | 20 Tabs','أدوية','20 قرص',3800,'https://cdn.chefaa.com/public/uploads/products/allerban-s-r-2-mg-20-tab-6kde-01667862570.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25170');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9490','اليرفين 180مجم أقراص لعلاج أعراض الحساسية | 20 قرص','Allerfen Cough and Allergies 180mg | 20 Tabs','أدوية','20 قرص',8400,'https://cdn.chefaa.com/public/uploads/products/allerfen-cough-and-allergies-180mg-20tab-qc10-01692087701.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9490');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9480','الليرجكس كافيين | مضاد للحساسية | 20 قرص','Allergex Caffeine | Anti-allergic | 20 Tab','أدوية','20 قرص',475,'https://cdn.chefaa.com/public/uploads/products/allergex-caffeine-anti-allergic-20tab-fftg-01665594549.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9480');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:30352','اليرجيكازون 125/50مكجم بخاخ للانف | 140جرعة 23مج','Allergicasone 125\50mcg Nasal Spray | 140 Actuations 23gm','أدوية','',6200,'https://cdn.chefaa.com/public/uploads/products/allergicasone-12550-mcg-nasal-spray-140-actuations-x1ho-01721216832.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:30352');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:30579','اليرزون كريم للحساسية والالتهابات allerzone cream | ٢٥ جم','Allerzone | Cream | 25gm','أدوية','',4000,'https://cdn.chefaa.com/public/uploads/products/allerzone-cream-25gm-zvjw-01686622306.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:30579');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25194','أليفو 5مجم | 20 قرص','Allevo 5mg | 20 Tabs','أدوية','20 قرص',5200,'https://cdn.chefaa.com/public/uploads/products/allevo-5-mg-20-tab-hz7r-01667917240.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25194');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24440','شامبو الوكيتا الأزرق بالكافيين لتقليل تساقط الشعر | 200مل','Aloekita Hair shampoo | 200ml','أدوية','',21900,'https://cdn.chefaa.com/public/uploads/products/aloekita-hair-shampoo-200ml-gp3a-01666758909.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24440');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27551','ألفانوفا نقط للعين 0.15٪ | 5مل','Alphanova Eye Drops 0.15% | 5ml','أدوية','',5700,'https://cdn.chefaa.com/public/uploads/products/alphanova-015-5-ml-drop-nybo-01672671852.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27551');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9339','الفيولين مهدئ للسعال | 100مل شراب','Alveolin Cough Reliever | 100ml Susp','أدوية','',900,'https://cdn.chefaa.com/public/uploads/products/alveolin-cough-reliever-100ml-susp-bvc6-01665487434.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9339');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25217','ألفيولين ب شراب | 100مل','Alveolin P Syrup | 100ml','أدوية','',5000,'https://cdn.chefaa.com/public/uploads/products/alveolin-p-syrup-100-ml-nb1s-01667922507.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25217');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31285','الفيرينسبازم مضاد للتقلصات ومضاد الانتفاخ | 24 كبسولة','Alverinspasm Antispasmodic & Antiflatulence | 24 Caps','أدوية','24 كبسولة',7400,'https://cdn.chefaa.com/public/uploads/products/alverinspasm-24-caps-st29-01721566586.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31285');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7266','الزنتال اقراص دواء لعلاج الديدان عند الكبار | 6 اقراص','Alzental | worms infections | 200mg | 6 Tabs','أدوية','6 اقراص',3300,'https://cdn.chefaa.com/public/uploads/products/alzental-200mg-6-tabs-qsfw-01663775633.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7266');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9531','الزميندا | لعلاج الزهايمر | 10 مج | 20 مل نقط','Alzmenda | Alzheimer | 10 mg | 20 ml Drops','أدوية','',5400,'https://cdn.chefaa.com/public/uploads/products/alzmenda-alzheimer-10mg-20ml-drops-rhti-01665676854.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9531');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9522','الزميندا لعلاج الزهايمر 20مج | 21 قرص','Alzmenda Alzheimer 20mg | 21 Tabs','أدوية','21 قرص',9300,'https://cdn.chefaa.com/public/uploads/products/alzmenda-alzheimer-20mg-21tab-dqmn-01665675585.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9522');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9528','الزميندا لعلاج الزهايمر 5مج | 14 قرص','Alzmenda Alzheimer 5mg | 14 Tabs','أدوية','14 قرص',4400,'https://cdn.chefaa.com/public/uploads/products/alzmenda-alzheimer-5mg-14tab-e7gd-01721302169.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9528');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10052','اماجلاست | تنظيم مستوي السكر | 30 مج/4 مج | 30 قرص','Amaglust | Regulating Sugar Level | 30 mg/4 mg | 30 Tab','أدوية','30 قرص',10200,'https://cdn.chefaa.com/public/uploads/products/amaglust-regulating-sugar-level-30mg4mg-30tab-v2wx-01666710781.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10052');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25776','أماريل - م 2مجم/500مجم | 30قرص','Amaryl – M 2Mg/500Mg | 30 Tabs','أدوية','30 قرص',10200,'https://cdn.chefaa.com/public/uploads/products/amaryl-m-2mg500mg-30-tab-eihq-01668861238.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25776');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10092','اماريل لخفض نسبة السكر 2 مج | 30 قرص','Amaryl Lower Blood Sugar 2 mg | 30 Tab','أدوية','30 قرص',7800,'https://cdn.chefaa.com/public/uploads/products/amaryl-lower-blood-sugar-2mg-30tab-ecvk-01666712752.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10092');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10056','اماريل لخفض نسبة السكر 3 مج | 30 قرص','Amaryl Lower Blood Sugar 3 mg | 30 Tab','أدوية','30 قرص',8700,'https://cdn.chefaa.com/public/uploads/products/amaryl-lower-blood-sugar-3mg-30tab-rszm-01668611597.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10056');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10055','اماريل لخفض نسبة السكر4 مج | 30 قرص','Amaryl Lower Blood Sugar 4 mg | 30 Tab','أدوية','30 قرص',10800,'https://cdn.chefaa.com/public/uploads/products/amaryl-lower-blood-sugar-4mg-30tab-7r7j-01666711170.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10055');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10970','اقراص امبيزيم ج لعلاج التورم والالتهاب | 30 قرص','Ambezim G | Swellings and Blood Pools | 30 Tabs','أدوية','30 قرص',10200,'https://cdn.chefaa.com/public/uploads/products/ambezim-g-swellings-and-blood-pools-30tab-3dvj-01673270447.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10970');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9420','امبروكسول نقط لعلاج أمراض الجهاز التنفسي 7.5مج/مل | 15مل','Ambroxol Drops Respiratory Diseases 7.5mg/ml | 15ml','أدوية','',1600,'https://cdn.chefaa.com/public/uploads/products/ambroxol-respiratory-diseases-75mg-drops-gv5m-01670495973.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9420');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5792','اميبازول اقراص للاسهال والاميبا والتهابات المهبل amebazole | ٢ قرص','Amebazole | To Treat Acute Amebiasis | 1gm | 2 Tabs','أدوية','',1350,'https://cdn.chefaa.com/public/uploads/products/1631531221amebazole-to-treat-acute-amebiasis-1gm-2-tabsjpg','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5792');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28750','اميجران ادكو | 30 قرص','Amigraine Adco | 30 Tabs','أدوية','30 قرص',9300,'https://cdn.chefaa.com/public/uploads/products/amigraine-30tab-n1h9-01680709229.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28750');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24893','أميكاسين بخاخ مضاد حيوي للجروح والحروق | 100 مل','Amikacin | Spray | 100ml','أدوية','',5300,'https://cdn.chefaa.com/public/uploads/products/amikacin-spray-100-ml-ux7d-01670770821.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24893');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10751','اميلو لعلاج الذبحة الصدرية وضغط الدم المرتفع 5مج | 30 قرص','Amilo Angina Pectoris and High Blood Pressure 5mg | 30 Tabs','أدوية','30 قرص',5400,'https://cdn.chefaa.com/public/uploads/products/amilo-angina-pectoris-and-high-blood-pressure-5mg-30tab-movy-01665497865.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10751');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28658','اميتربتين 50مج | 30 قرص','Amitriptine 50mg | 30 Tabs','أدوية','30 قرص',2550,'https://cdn.chefaa.com/public/uploads/products/amitriptine-50-mg-30-tab-kpri-01680700891.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28658');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28752','املوديبين | 5مجم | 30قرص','Amlodipine | 5mg | 30Tabs','أدوية','30 قرص',6000,'https://cdn.chefaa.com/public/uploads/products/amlodipine-5mg-30tab-hhbr-01721567337.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28752');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29487','أملوديبين 10مج | 20 قرص','Amlodipine 10mg | 20 Tabs','أدوية','20 قرص',4400,'https://cdn.chefaa.com/public/uploads/products/amlodipine-10mg-20tab-ior3-01683381628.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29487');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:11001','اموسريبرال بلس الدوار والدوخة 20مج/40مج | 30 قرص','Amocerebral Plus Vertigo and Dizziness 20mg/40mg | 30 Tabs','أدوية','30 قرص',3600,'https://cdn.chefaa.com/public/uploads/products/amocerebral-plus-vertigo-and-dizziness-20mg40mg-30tab-zn3t-01673134364.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:11001');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10907','اموسار فورت | لعلاج ارتفاع ضغط الدم 100/25مج | 30 قرص','Amosar Fort | High Blood Pressure 100/25mg | 30 Tabs','أدوية','30 قرص',11700,'https://cdn.chefaa.com/public/uploads/products/amosar-fort-high-blood-pressure-100-25mg-30tab-oekq-01673522690.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10907');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27606','امرى - ك 10 مجم/ 1 مل | 5 أمبولة','Amri-k 10mg/1ml | 5 Ampoule','أدوية','5 أمبول',2750,'https://cdn.chefaa.com/public/uploads/products/amri-k-10-mg-1-ml-5-amp-anhu-01721229158.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27606');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7300','امريزول مضاد حيوي 250جم | 20 قرص','Amrizole Antibiotic 250mg | 20 Tabs','أدوية','20 قرص',2000,'https://cdn.chefaa.com/public/uploads/products/amrizole-250mg-20tabs-thqp-1641153739.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7300');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4898','أمريزول إن | لبوس مهبلي | 5 أقماع','Amrizole N | 5 Vag. Supp','أدوية','5 أقماع',3000,'https://cdn.chefaa.com/public/uploads/products/vaginal-amrizol-n-5-vag-supp-1642597706.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4898');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5791','أمريزول لعلاج العدوى البكتيرية 500جم | 20 قرص','Amrizole To Treat Bacterial Infection 500mg | 20 Tabs','أدوية','20 قرص',2500,'https://cdn.chefaa.com/public/uploads/products/1631527984amrizole-to-treat-bacterial-infection-500mg-20tabsjpg','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5791');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25385','أنافرونيل 25مجم | 30 قرص','Anafronil 25mg | 30 Tabs','أدوية','30 قرص',6600,'https://cdn.chefaa.com/public/uploads/products/anafronil-25-mg-30-tab-b7u9-01668347742.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25385');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25391','أنافرونيل إس آر 75مج | 20 قرص','Anafronil SR 75mg | 20 Tabs','أدوية','20 قرص',10600,'https://cdn.chefaa.com/public/uploads/products/anafronil-sr-75-mg-20-tab-lasf-01718729563.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25391');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9435','اناللرج للحساسية 4 مجم | 60 قرص','Anallerge Shortness of Breath 4mg | 60 Tabs','أدوية','60 قرص',3000,'https://cdn.chefaa.com/public/uploads/products/anallerge-shortness-of-breath-4mg-60tab-xolz-01670424770.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9435');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26087','اناستروزول ساندوز 1مج | 30 قرص','Anastrozole Sandoz 1mg | 30 Tabs','أدوية','30 قرص',49500,'https://cdn.chefaa.com/public/uploads/products/anastrozol-sandoz-1-mg-30-tab-5p7h-01669290867.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26087');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25581','مرطب اندوديرما جيل للبشرة الدهنية andoderma gel | ٥٠ مل','Andoderma Extra Emollient Gel | 50ml','أدوية','',14900,'https://cdn.chefaa.com/public/uploads/products/andoderma-extra-emollient-gel-50ml-vwjr-01732722736.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25581');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28757','اندوبينتين 300مجم | 20 قرص','Andopentene 300mg | 20 Tabs XXXXX','أدوية','20 قرص',9000,'https://cdn.chefaa.com/public/uploads/products/andopentene-300mg-20tab-2csm-01750679081.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28757');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:40486','اقراص اندوبوكسيتين 60 مجم لسرعة القذف | 6 اقراص','Andopoxetine 60mg | 6 Tabs','أدوية','6 اقراص',11600,'https://cdn.chefaa.com/public/uploads/products/andopoxetine-60mg-6-tabs-fwaw-01718264996.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:40486');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9687','دواء اندوفيمبامايد 50 مجم أقراص لعلاج الصرع | 30 قرص','Andovimpamide Anticonvulsant 50mg | 30 Tabs','أدوية','30 قرص',15150,'https://cdn.chefaa.com/public/uploads/products/andovimpamide-anticonvulsant-50mg-20tab-cadc-01692176014.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9687');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:44711','اندوفيت- نيورو | مكمل غذائي بفيتامين ب (1-6-12) لدعم صحة الاعصاب | 20 قرص','Andovit-Neuro | Dietary Supplement with Vitamin B (1-6-12) to Support Nerves Function | 20Tabs','أدوية','20 قرص',11000,'https://cdn.chefaa.com/public/uploads/products/andovit-neuro-dietary-supplement-with-vitamin-b-1-6-12-to-support-nerves-function-20tabs-u7rj-01721632478.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:44711');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:30584','انسيلاكوكس 120مجم | 10 أقراص','Anselacox 120mg | 10 Tabs','أدوية','10 أقراص',12000,'https://cdn.chefaa.com/public/uploads/products/anselacox-120mg-10-tablet3-xuf9-01736098490.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:30584');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27616','انتيكوكس مسكن ومضاد للالتهابات 15 ملغ / 3 مل | 6 امبولات','Anticox 15mg/3ml | 6 Ampoule','أدوية','6 امبول',7800,'https://cdn.chefaa.com/public/uploads/products/anti-cox-ii-15-mg-3-ml-6-amp-ef0g-01672741884.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27616');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27615','انتي فلو كبسول للبرد | 20 كبسولة','Antiflu | 20 Capsule','أدوية','20 كبسولة',3800,'https://cdn.chefaa.com/public/uploads/products/antiflu-20-capsule-lqmc-01672741656.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27615');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4967','انتينال لعلاج الاسهال | 60مل شراب','Antinal To Treat Diarrhea | 60ml','أدوية','',2400,'https://cdn.chefaa.com/public/uploads/products/1622553378antinal-syrup-220mg-5ml-susp-60ml-chefaapng','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4967');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4947','انتينال لعلاج الاسهال 200مج | 24 كبسولة','Antinal To Treat Diarrhea 200mg | 24 Caps','أدوية','24 كبسولة',5200,'https://cdn.chefaa.com/public/uploads/products/antinal-tablet-01668934670.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4947');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24495','أنتودين 40مجم | 30 قرص','Antodine 40mg | 30 Tabs','أدوية','30 قرص',9300,'https://cdn.chefaa.com/public/uploads/products/antodine-40-mg-30-tab-vogz-01666792420.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24495');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7435','انتودين لعلاج حموضة و حرقة المعدة 20مج | 30 قرص','Antodine for the Treatment of Acidity and Heartburn 20mg | 30 Tabs','أدوية','30 قرص',6000,'https://cdn.chefaa.com/public/uploads/products/antodine-for-the-treatment-of-acidity-and-heartburn-20mg-30tabs-kxlp-1641233774.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7435');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7416','انتوبرال 40 مجم لعلاج القرح و الحموضه | 14 قرص','Antopral Antacid 40gm | 14 Tabs','أدوية','14 قرص',12600,'https://cdn.chefaa.com/public/uploads/products/antopral-40g-14tablets-txaz-01753453178.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7416');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10438','مسكن انوفا اقراص للألم anuva 50mg tab | ١٠ أقراص قابلة للذوبان','Anuva Arthritis 50mg | 10 Tabs','أدوية','',2700,'https://cdn.chefaa.com/public/uploads/products/anuva-arthritis-50g-10tab-qhit-01666274804.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10438');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9609','ابيكسيدون | لعلاج الأضطرابات النفسية | 3 مج | 30 قرص','Apexidone | Mental Disorders | 3 mg | 30 Tab','أدوية','30 قرص',12600,'https://cdn.chefaa.com/public/uploads/products/apexidone-mental-disorders-3mg-30tab-ug9s-01666015319.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9609');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9633','ابيكسيدون | شراب لعلاج الأضطرابات النفسية 1مج | 100مل','Apexidone | Susp Mental Disorders 1mg | 100ml','أدوية','',6000,'https://cdn.chefaa.com/public/uploads/products/apexidone-mental-disorders-1mg-100ml-susp-8nzh-01670336428.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9633');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9610','ابيكسيدون لعلاج الأضطرابات النفسية 1مج | 20 قرص','Apexidone Mental Disorders 1mg | 20 Tabs','أدوية','20 قرص',5400,'https://cdn.chefaa.com/public/uploads/products/apexidone-mental-disorders-1mg-20tab-7vgj-01666015420.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9610');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9630','ابيكسيدون لعلاج الأضطرابات النفسية 4مج | 30 قرص','Apexidone Mental Disorders 4mg | 30 Tabs','أدوية','30 قرص',12600,'https://cdn.chefaa.com/public/uploads/products/apexidone-mental-disorders-4mg-30tab-ypms-01666017955.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9630');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9889','ابيدون شراب مضاد للحساسية والالتهابات | 125مل','Apidone Susp Antihistamine & Anti-Inflammatory | 125ml','أدوية','',3500,'https://cdn.chefaa.com/public/uploads/products/apidone-anti-allergic-125ml-susp-eolb-01675345257.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9889');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26041','قلم انسولين ابيدرا سولوستار apidra solostar 100 ui/ml | ٥ أقلام','Apidra Solostar 100U.l/Ml 5Pens | 3Ml','أدوية','',95200,'https://cdn.chefaa.com/public/uploads/products/apidra-solostar-100ulml-5pens-3ml-yyvl-01669234119.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26041');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27452','أبل لايت 500مج | 30 قرص','Apple Lite 500mg | 30 Tabs','أدوية','30 قرص',4500,'https://cdn.chefaa.com/public/uploads/products/apple-lite-500-mg-30tab-ahbu-01736412566.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27452');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7373','شراب اكوا بلس للرضع للمغص aqua plus syrup | ١٠٠ مل','Aqua Plus | 100ml Syrup','أدوية','',4500,'https://cdn.chefaa.com/public/uploads/products/aqua-plus-100ml-syrup-e11l-1641226617.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7373');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9526','اريسيبت | لعلاج الزهايمر | 5 مج | 14 قرص','Aricept | Alzheimer | 5 mg | 14 Tab','أدوية','14 قرص',39200,'https://cdn.chefaa.com/public/uploads/products/aricept-alzheimer-5mg-14tab-cmbl-01665676047.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9526');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26088','أريميديكس 1 ملجم | 28 قرص','Arimidex 1mg | 28 Tablets','أدوية','28 قرص',70600,'https://cdn.chefaa.com/public/uploads/products/arimidex-1-mg-28-tab-q2mz-01669291149.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26088');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27518','أريبيبرازول 5مل | 30 أقراص','Aripiprazole 5mg | 30 Tabs','أدوية','30 أقراص',9600,'https://cdn.chefaa.com/public/uploads/products/aripiprazole-5-10-tablet-jkw3-01695800144.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27518');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:56995','اروملوك 2.5مج | 30 قرص مغلف','Aromalock 2.5mg | 30 Film Coated Tabs','أدوية','30 قرص',62100,'https://cdn.chefaa.com/public/uploads/products/aromalock-25-mg-30-tabs-aq3e-01737639485.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:56995');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25550','ارث فري 20مج | 30 قرص','Arthfree 20mg | 30 Tabs','أدوية','30 قرص',26100,'https://cdn.chefaa.com/public/uploads/products/arth-free-leflunomide-20-mg-30-tab-jpoc-01675349972.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25550');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10425','ارثينور لعلاج التهاب العظام | 10 كبسولات','Arthineur Osteoarthritis | 10 Caps','أدوية','10 كبسولات',2300,'https://cdn.chefaa.com/public/uploads/products/arthineur-osteoarthritis-10cap-xv9p-01666284506.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10425');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10419','ارثروفاست | لعلاج التهاب المفاصل 150مج | 14 قرص','Arthrofast | Arthritis 150mg | 14 Tabs','أدوية','14 قرص',12000,'https://cdn.chefaa.com/public/uploads/products/arthrofast-arthritis-150mg-14tab-xwrw-01666609044.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10419');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:50514','ارتيسوي مكمل غذائي | 30 قرص مغلف','Artisoy Dietary Supplement | 30 Film Coated Tablets','أدوية','30 قرص',24000,'https://cdn.chefaa.com/public/uploads/products/artisoy-30-tab-3-stripsnet7-01732096131.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:50514');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:50516','ازماكاست | 5مجم | 30قرص','Asmakast | 5mg | 30tab','أدوية','30 قرص',12000,'https://cdn.chefaa.com/public/uploads/products/asmakast-5mg-montelukast-chewable-tablets9ivz-01734989076.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:50516');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24333','اسبرين بروتكت 100 لحماية القلب (aspirin protect 100 mg) | ٣٠ قرص','Aspirin Protect 100mg | 30 Tabs','أدوية','',7800,'https://cdn.chefaa.com/public/uploads/products/aspirin-protect-100mg-30-tab-d4lv-01668675854.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24333');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25957','أسبوسيد 75ملجم | 30قرص قابل للمضغ','Aspocid INF 75mg | 30 Chew Tabs','أدوية','30 قرص',3500,'https://cdn.chefaa.com/public/uploads/products/aspocid-inf-75mg-30chew-tab-o2jr-01669132612.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25957');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10658','اسبريكارلو لمنع الجلطات والسكتات الدماغية | 30 قرص','Aspricarlo To Prevent Clots and Strokes | 30 Tabs','أدوية','30 قرص',4500,'https://cdn.chefaa.com/public/uploads/products/aspricarlo-to-prevent-clots-and-strokes-30tab-nr28-01665669882.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10658');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10902','اتاكاند لعلاج ضغط الدم 16مج | 14 قرص','Atacand Blood Pressure 16mg | 14 Tabs','أدوية','14 قرص',11600,'https://cdn.chefaa.com/public/uploads/products/atacand-blood-pressure-16mg-14tab-tta4-01673523836.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10902');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10718','اتاكاند لعلاج ضغط الدم 4مج | 14 قرص','Atacand Blood Pressure 4mg | 14 Tabs','أدوية','14 قرص',3975,'https://cdn.chefaa.com/public/uploads/products/atacand-blood-pressure-4mg-14tab-yqx1-01665581336.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10718');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10776','اتاكاند لعلاج ضغط الدم 8مج | 14 قرص','Atacand Blood Pressure 8mg | 14 Tabs','أدوية','14 قرص',8300,'https://cdn.chefaa.com/public/uploads/products/atacand-blood-pressure-8mg-14tab-lcwe-01665407673.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10776');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10898','اتاكاند بلاس لعلاج ضغط الدم 16/ 12.5مج | 14 قرص','Atacand Plus Blood Pressure 16/12.5mg | 14 Tabs','أدوية','14 قرص',11600,'https://cdn.chefaa.com/public/uploads/products/atacand-plus-blood-pressure-16-12-5mg-14tab-asvo-01667916982.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10898');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10933','اتينو | لعلاج ارتفاع ضغط الدم 100مج | 20 قرص','Ateno | High Blood Pressure 100mg | 20 Tabs','أدوية','20 قرص',2600,'https://cdn.chefaa.com/public/uploads/products/ateno-high-blood-pressure-100g-20tab-h5ax-01673351966.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10933');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25964','أتوموريلاكس شراب 20مل/5مل | 100مل','Atomorelax Syrup 20ml/5ml | 100 ml','أدوية','',12800,'https://cdn.chefaa.com/public/uploads/products/atomorelax-20ml5ml-syrup-100ml-aeac-01670873633.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25964');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9521','اتوموكس ايبكس لعلاج فرط الحركة 10مج | 30 كبسولة','Atomox Apex Hypermobility 10mg | 30 Caps','أدوية','30 كبسولة',12900,'https://cdn.chefaa.com/public/uploads/products/atomox-apex-hypermobility-10mg-30cap-aznx-01674053636.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9521');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9518','اتوموكس ايبكس لعلاج فرط الحركة 25مج | 30 كبسولة','Atomox Apex Hypermobility 25mg | 30 Caps','أدوية','30 كبسولة',25200,'https://cdn.chefaa.com/public/uploads/products/atomox-apex-hypermobility-25mg-30cap-msmw-01670409328.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9518');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9512','اتوموكس ايبكس | لعلاج فرط الحركة 40مج | 30 كبسولة','Atomox Apex Hypermobility 40mg | 30 Caps','أدوية','30 كبسولة',33300,'https://cdn.chefaa.com/public/uploads/products/atomox-apex-hypermobility-40mg-30cap-eecw-01674054684.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9512');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9514','اتوموكس ايبكس لعلاج فرط الحركة 60مج | 30 كبسولة','Atomox Apex Hypermobility 60mg | 30 Caps','أدوية','30 كبسولة',41400,'https://cdn.chefaa.com/public/uploads/products/atomox-apex-hypermobility-60mg-30cap-zktq-01674054062.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9514');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26230','أتور | 20مج | 10قرص','Ator | 20mg | 10Tab','أدوية','10 قرص',7900,'https://cdn.chefaa.com/public/uploads/products/ator-20mg-10tab-pfck-01669543384.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26230');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26218','أتور 10مجم | 7 أقراص','Ator 10mg | 7 Tabs','أدوية','7 أقراص',4500,'https://cdn.chefaa.com/public/uploads/products/ator-10mg-7tab-kuot-01669538954.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26218');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26228','أتور 40ملجم | 10قرص','Ator 40mg | 10 Tabs','أدوية','10 قرص',10600,'https://cdn.chefaa.com/public/uploads/products/ator-40mg-10tab-tewr-01669543084.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26228');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26227','أتوريزا 10/10مج | 28 قرص','Atoreza 10/10mg | 28 Tabs','أدوية','28 قرص',16600,'https://cdn.chefaa.com/public/uploads/products/atoreza-10mg-10mg-28tab-d1dn-01669542793.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26227');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26224','أتوريزا 10مج / 20مج | 21قرص','Atoreza 10mg / 20mg | 21 Tabs','أدوية','21 قرص',14100,'https://cdn.chefaa.com/public/uploads/products/atoreza-10mg-20mg-21tab-cpfn-01669542189.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26224');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24972','أتوريزا 10مجم/40مجم | 28 قرص','Atoreza 10mg/40mg | 28 Tabs','أدوية','28 قرص',21000,'https://cdn.chefaa.com/public/uploads/products/atoreza-4010mg-28-fc-tab-thhj-01670781691.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24972');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:50524','اتوريزا 10/80 مجم | 28 اقراص','Atoreza 10mg\80mg | 28 Tabs','أدوية','28 اقراص',21000,'https://cdn.chefaa.com/public/uploads/products/atoreza-10mg-ezetimibe-80mg-atorvastatineuod-01732100231.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:50524');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26260','أتورستات 10ملجم | 14قرص','Atorstat 10mg | 14 Tabs','أدوية','14 قرص',5600,'https://cdn.chefaa.com/public/uploads/products/atorstat-10mg-14tab-btsq-01669691693.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26260');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24556','اتورستات 20مجم | 14 قرص','Atorstat 20mg | 14 Tabs','أدوية','14 قرص',6400,'https://cdn.chefaa.com/public/uploads/products/اتورستات-20-مج-14-قرص-5lav-01670684003.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24556');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26247','أتورستات مخفض لنسبة الكوليستيرول والدهون في الدم 40مج | 14 قرص','Atorstat Hypocholesterolemic & Hypolipidemic 40mg | 14 Tabs','أدوية','14 قرص',7600,'https://cdn.chefaa.com/public/uploads/products/atorstat-40mg-14tab-ujxm-01675348392.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26247');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26266','أتوزيت | 10/10مج | 30 قرص','Atozet 10/10mg | 30 Tabs','أدوية','30 قرص',66600,'https://cdn.chefaa.com/public/uploads/products/atozet-10mg-10mg-30tab-wy2z-01669693365.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26266');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:30520','اتروفنت 500مكجم 2مل | 20 فيال','Atrovent 500mcg 2ml | 20 Vials','أدوية','20 فيال',28600,'https://cdn.chefaa.com/public/uploads/products/atrovent-500-mcg2ml-20-unit-dose-vial-7c2l-01725019455.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:30520');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26502','أتروزيمب 20/10مجم | 30 قرص','Atrozemb 20/10mg | 30 Tabs','أدوية','30 قرص',22800,'https://cdn.chefaa.com/public/uploads/products/atrozemb-2010mg-30tab-itzy-01677420392.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26502');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:32537','اتروزيمب اقراص 10/40 حبوب الكولسترول والدهون | 30 قرص','Atrozemb 40/10mg | 30 Tabs','أدوية','30 قرص',24300,'https://cdn.chefaa.com/public/uploads/products/atrozemb-1010mg-30tablet-paj6-01737236036.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:32537');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:50531','أوجمنتين | 156 مجم/5 مل | مسحوق لعمل شراب معلق فموي | 80مل','Augmentin | 156mg/5ml powder for oral suspension | 80ml','أدوية','',9900,'https://cdn.chefaa.com/public/uploads/products/augmentin-156-80mlrjbk-01733951290.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:50531');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7986','اوجمنتين مضاد حيوي 1جم | 14 قرص','Augmentin Antibiotic 1gm | 14 Tabs','أدوية','14 قرص',21000,'https://cdn.chefaa.com/public/uploads/products/augmentin-antibiotic-1g-14tab-aoh8-1641396704.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7986');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7990','افيروزوليد مضاد حيوي 600مج | 10 اقراص','Averozolid Antibiotic 600mg | 10 Tabs','أدوية','10 اقراص',23100,'https://cdn.chefaa.com/public/uploads/products/averozolid-antibiotic-600mg-10tab-dmuh-01721292383.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7990');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2114','افيل حقن للحساسية للحقن العضلي 45.5 مج/ 2مل | 6 امبولات','Avil Antiallergic 45.5mg / 2ml IM Solution | 6 Ampoules XXXX','أدوية','6 امبول',6900,'https://cdn.chefaa.com/public/uploads/products/avil-antiallergic-allergy-ampoules-amp-455-mg-2-ml-6-ampoules-allergic-conditions-antihistaminic-and-anti-allergic-01742214161.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2114');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10773','افيفافاسك لعلاج ارتفاع ضغط الدم 5/160مج | 28 قرص','Avivavasc High Blood Pressure 5/160mg | 28 Tabs','أدوية','28 قرص',12400,'https://cdn.chefaa.com/public/uploads/products/avivavasc-high-blood-pressure-5-160mg-28tab-nktg-01665486297.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10773');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:44674','ازيثروماش | مضاد حيوي لعلاج الالتهابات البكتيرية | 500مجم | 3 اقراص','Azithromash | Antibiotic to Treat Bacterial Infections | 500mg | 3Tabs','أدوية','3 اقراص',4800,'https://cdn.chefaa.com/public/uploads/products/azithromash-antibiotic-to-treat-bacterial-infections-500mg-3tabs-wgig-01721561989.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:44674');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:38187','أزيثروميسين | 500 ملغ | 6 أقراص مغلفة','Azithromycin | 500MG | 6 F.C tab','أدوية','6 أقراص',12600,'https://cdn.chefaa.com/public/uploads/products/azithromycin-aug-2-strips-kxnm-01729587331.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:38187');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25249','أزروليد 500مجم | 3 قرص','Azrolid 500mg | 3 Tabs','أدوية','3 قرص',6300,'https://cdn.chefaa.com/public/uploads/products/azrolid-500mg-3tab-7ehl-01668006638.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25249');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8632','ازروليد 200مجم/5مل مضاد حيوي 1200مجم/30مل | 30مل','Azrolid 200mg/5ml Antibiotic 1200mg/30ml | 30ml','أدوية','',6200,'https://cdn.chefaa.com/public/uploads/products/azrolid-antibiotic-200mg5ml-30ml-boyg-01671108293.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8632');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:44822','بيبتون طعم الجوافة | 120مل','Babetone Syrup Guava Flavor | 120ml','أدوية','',3500,'https://cdn.chefaa.com/public/uploads/products/babetone-syrup-guava-flavor-120-ml-6w54-01722247801.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:44822');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5008','دواء بيبتون شراب جوافة للكحة للرضع والحامل خالى من السكر | 120مل','Babetone Syrup Sugar Free For Coush | 120ml','أدوية','',3500,'https://cdn.chefaa.com/public/uploads/products/babetone-syrup-sugar-free-01673120824.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5008');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2587','بيبى ناديف سبراي الانف ماء البحر للجيوب الانفية للاطفال | 50مل','Baby Nadif Children Nasal Spray | 50ml','أدوية','',39000,'https://cdn.chefaa.com/public/uploads/products/baby-nadif-nasal-spray-50-ml-21744196348.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2587');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8962','باكتيكلور | مضاد حيوي | 250 مج | 60 مل شراب','Bacticlor | Antibiotic | 250 mg | 60 ml Susp','أدوية','',13600,'https://cdn.chefaa.com/public/uploads/products/bacticlor-antibiotic-250mg-60ml-susp-em7j-01665335580.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8962');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5446','بلسم شراب علاج الكحة عند الاطفال والكبار | 120مل','Balsam Syrup Cough Reliever | 120ml','أدوية','',7500,'https://cdn.chefaa.com/public/uploads/products/1631456349balsam-supplmentjpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5446');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:612','بلسم شراب علاج الكحة للأطفال | 120مل','Balsam Syrup Treating Cough for Children | 120ml','أدوية','',4200,'https://cdn.chefaa.com/public/uploads/products/1622556414balsam-syrup-treating-cough-for-children-120ml-chefaapng','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:612');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:30086','بامبينو ماء غريب شراب طارد للغازات | 120مل','Bambino Gripe Water Syrup as Craminative | 120ml','أدوية','',7500,'https://cdn.chefaa.com/public/uploads/products/bambino-maa-gharib-syrup-120-ml-z93n-11721744921.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:30086');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28882','بيتا كاروتين فورت | لعلاج نفص فيتامين A | 15مجم | 25000 وحدة | 20 كبسولة','Beta Carotene Forte | Treat Vitamin A Deficiency | 15mg | 25000 Units | 20Capsules','أدوية','20 كبسولة',2900,'https://cdn.chefaa.com/public/uploads/products/beta-carotene-forte-20cap-pgmi-01681076563.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28882');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25026','بيتاديرم كريم 0.1٪ | 30جم','Betaderm Cream 0.1% | 30gm','أدوية','',2300,'https://cdn.chefaa.com/public/uploads/products/betaderm-cream-01-30gm-r6kp-01667716940.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25026');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25022','بيتاديرم كريم 0.1٪ | 15جم','Betaderm Cream0.1% | 15gm','أدوية','',1800,'https://cdn.chefaa.com/public/uploads/products/betaderm-cream01-15gm-0amo-01667715596.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25022');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1853','بيتادين | محلول مطهر للجروح والحروق الطفيفة | 60مل','Betadine | Antisepic Solution | 60ml','أدوية','',6000,'https://cdn.chefaa.com/public/uploads/products/betadine-antisepic-solution-60-ml-01674814080.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1853');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9820','بيتافوس مضاد للالتهابات 2مل | 1 امبول','Betafos Anti-inflammatory | 2ml | 1 Amp','أدوية','1 امبول',3100,'https://cdn.chefaa.com/public/uploads/products/betafos-anti-inflammatory-2ml-1amp-bgqv-01666533661.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9820');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10995','بيتاسيرك لعلاج الدوخة واضطرابات الدورة الدموية 24مج | 40 قرص','Betaserc Dizziness and Circulatory Disorders 24mg | 40 Tabs','أدوية','40 قرص',21800,'https://cdn.chefaa.com/public/uploads/products/betaserc-dizziness-and-circulatory-disorders-24mg-40tab-7noe-01700483182.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10995');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28889','بيتولفكس | 2 سرنجة معدة للحقن 1مل','Betolvex | 2 Pre Filled Syringes 1ml','أدوية','2 سرنجة',11000,'https://cdn.chefaa.com/public/uploads/products/betolvex-2-pre-filled-syringes-1ml-xuoi-01694040500.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28889');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27865','بيتولفكس 1مجم | 2 أمبولة','Betolvex 1mg | 2 Ampoule','أدوية','2 أمبول',6400,'https://cdn.chefaa.com/public/uploads/products/betolvex-1-mg-1-ml-2-ampoule-vvpz-01673416673.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27865');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24871','بي - فريش | غسول الفم (أخضر نعناع) | 250مل','B-Fresh | Mouth wash Mint flavour | 250Ml','أدوية','',2700,'https://cdn.chefaa.com/public/uploads/products/b-fresh-mouth-wash-250ml-ujgm-01722846563.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24871');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28894','قطرة بيماتوسويكس لعلاج ارتفاع ضغط العين | 3 مل','Bimatoswix | Eye Drops | 3ml','أدوية','',7500,'https://cdn.chefaa.com/public/uploads/products/bimatoswix-eye-drops-3ml-4noa-01681168611.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28894');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5553','بيوفريز جل مسكن الألم بتقنية التبريد | 59مل','Biofreeze Cold Therapy Pain Relief Gel | 59ml','أدوية','',26500,'https://cdn.chefaa.com/public/uploads/products/1628505290biofreeze-cold-therapy-pain-relief-gel-59ml-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5553');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5552','بيوفريز رول اون مسكن الألم بتقنية التبريد | 59مل','Biofreeze Cold Therapy Pain Relief Roll on | 59ml','أدوية','',23500,'https://cdn.chefaa.com/public/uploads/products/1628506491biofreeze-cold-therapy-pain-relief-roll-on-59ml-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5552');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:57045','بيوتين بلس 4 10000 مكجم مكمل غذائي | 30 قرص','Biotin Plus 4 10000 Mcg Dietary Supplement | 30 Caps','أدوية','30 قرص',27500,'https://cdn.chefaa.com/public/uploads/products/biotin-plus-4-10000-mcg-dietary-supplement-30-caps-cuqf-01734956278.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:57045');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27883','بيوفيت 12 | 2 أمبولة','Biovit 12 | 2 Ampoule','أدوية','2 أمبول',2800,'https://cdn.chefaa.com/public/uploads/products/biovit-12-ampoule-xobp-01720286798.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27883');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9544','بيبريدين لعلاج الباركينسونية 2مج | 30 قرص','Biperiden Parkinsonism 2mg | 30 Tabs','أدوية','30 قرص',5100,'https://cdn.chefaa.com/public/uploads/products/biperiden-parkinsonism-2mg-30tab-swdy-01722179212.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9544');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27756','باى-بروفينيد كيتوبروفين 150مجم | 20 قرص','Bi-Profenid Ketoprofen 150mg | 20 Tabs','أدوية','20 قرص',5400,'https://cdn.chefaa.com/public/uploads/products/biprofenid-20-tablets-ca9f-01675169201.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27756');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31243','بزموت أوكسيد | 56قرص','Bismuth Oxide | 56Tab','أدوية','56 قرص',19600,'https://cdn.chefaa.com/public/uploads/products/bismuth-oxide-120-mg-56-tabs-9q49-01730065382.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31243');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10894','بيزوكارد لعلاج ضغط الدم المرتفع 5مج | 30 قرص','Bisocard High Blood Pressure 5mg | 30 Tabs','أدوية','30 قرص',6300,'https://cdn.chefaa.com/public/uploads/products/bisocard-high-blood-pressure-5mg-30tab-pzfa-01720361795.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10894');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4998','دواء بيسلفون شراب للاطفال للكحة والسعال ٤مجم/5مل | 115مل','Bisolvon Cough Sedative 4mg Syrup Sugar Free Colorant Free Flavoring (Cherry & Chocolate) Dissolves Mucus | 115ml','أدوية','',3500,'https://cdn.chefaa.com/public/uploads/products/bisolvon-syrup-01742214324.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4998');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:11994','دواء بيسلفون اقراص مذيبة للبلغم للكحة والسعال 8 مجم | 20 قرص','Bisolvon Cough Sedative 8mg| 20 Tablets Dissolves Mucus','أدوية','20 قرص',2500,'https://cdn.chefaa.com/public/uploads/products/bisolvon-cough-sedative-8mg-10-tabs-syi3-01742214438.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:11994');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5106','بيفاتراسين بخاخ للحروق للجروح bivatracin | ١٥٠ مل','Bivatracin | Spray for Skin Injuries | 150ml','أدوية','',8300,'https://cdn.chefaa.com/public/uploads/products/bivatracin-spary-150-ml-01720447471.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5106');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31303','بلفاريتو لاصقات كونتور للعين | 24قطعة','Blefaritto Eye Contour Pads | 24Pcs','أدوية','24 قطعة',26500,'https://cdn.chefaa.com/public/uploads/products/blefaritto-eye-contour-pads-24-pcs-fsaa-01726166638.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31303');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:595','بلينك blink قطرة غسول للعين للجفاف | 10 مل','Blink Intensive Tears Eye Drops | 10ml','أدوية','',32000,'https://cdn.chefaa.com/public/uploads/products/blink-intensive-tears-eye-drops-10ml-01720625021.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:595');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10861','بلوكاتنس لمعالجة إرتفاع ضغط الدم 5/160مج | 28 قرص','Blokatens High Blood Pressure 5/160mg | 28 Tabs','أدوية','28 قرص',15000,'https://cdn.chefaa.com/public/uploads/products/blokatens-high-blood-pressure-5-160mg-28tab-l3rk-01720627579.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10861');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:50844','بلوندي | بودرة تشقير | 10جم','Blondy | Bleaching powder | 10gm','أدوية','',1000,'https://cdn.chefaa.com/public/uploads/products/blondy-bleaching-powder-10-gmg7ka-01732728637.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:50844');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26412','بون وان 0.25 ميكروغرام | 30 قرص','Bon One 0.25mcg | 30 Tabs','أدوية','30 قرص',9000,'https://cdn.chefaa.com/public/uploads/products/bon-one-024-mcg-30-tab-dj6q-01670846524.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26412');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10251','بونابكس علاج هشاشة العظام 70مج | 4 اقراص','Bonapex Osteoporosis 70mg | 4 Tabs','أدوية','4 اقراص',8000,'https://cdn.chefaa.com/public/uploads/products/bonapex-osteoporosis-70mg-4tab-djun-01721160326.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10251');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:50888','بوندايفيتون | 50000 وحدة دولية/2.5 مل | 4فيالات','Bonediviton | 50000 i.u./2.5ml | 4Vial','أدوية','4 فيال',8000,'https://cdn.chefaa.com/public/uploads/products/bonediviton-50000-iu25ml-4-sd-amp-bottlesnsxk-01734456341.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:50888');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25021','بورجازون | 0.1٪ لوشن | 20مل','Borgasone | 0.1% Lotion | 20Ml','أدوية','',3300,'https://cdn.chefaa.com/public/uploads/products/borgasone-01-lotion-20ml-sxzu-01667715164.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25021');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25025','بورجازون | كريم لعلاج التهابات الصدفية والتأتب | 0.1% | 20جم','Borgasone | Cream to Treat the Inflammatory of Psoriasis & Atopic | 0.1% | 20gm','أدوية','',3500,'https://cdn.chefaa.com/public/uploads/products/borgasone-cream-01-20gm-eqxg-01667716674.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25025');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26213','براديبيكت bradipect 7.5 لعلاج الذبحة وامراض القلب | 28 قرص','Bradipect | 7.5mg | 28Tab','أدوية','28 قرص',17600,'https://cdn.chefaa.com/public/uploads/products/bradipect-75mg-28tab-qhtk-01669536732.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26213');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10960','برين-اوكس لعلاج اضطرابات الذاكرة | 20 كبسولة','Brain-Ox Memory Disorders | 20 Caps','أدوية','20 كبسولة',10800,'https://cdn.chefaa.com/public/uploads/products/brain-ox-memory-disorders-20cap-1rgy-01721161786.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10960');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28986','بران كبسول للتخسيس وإنقاص الوزن ميباكو ميدى فود | 60 كبسولة','Bran | Slimming and Weight Loss Capsules 400mg | 60 Caps','أدوية','60 كبسولة',4800,'https://cdn.chefaa.com/public/uploads/products/bran-400mg-60cap-31qt-01681393684.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28986');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10661','بريليك | للوقاية من الجلطات 60مج | 56 قرص','Brilique | To Prevent Clots 60mg | 56 Tabs','أدوية','56 قرص',88800,'https://cdn.chefaa.com/public/uploads/products/brilique-to-prevent-clots-60mg-56tab-1lcm-01721163489.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10661');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10629','بريليك 90 مجم brilique 90 mg للوقاية من الجلطات | ٥٦ قرص','Brilique To Prevent Clots 90mg | 56 Tabs','أدوية','',106400,'https://cdn.chefaa.com/public/uploads/products/brilique-to-prevent-clots-90mg-56tab-nlwj-01721163703.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10629');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:54823','برومهيكسين | 8مل | 20قرص','Bromhexin | 8ml | 20Tab','أدوية','20 قرص',900,'https://cdn.chefaa.com/public/uploads/products/bromhexine-8mg-20-tab-amirya-6kb06-01734287697.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:54823');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25228','برونكير شراب | 120مل','Broncare Syrup | 120ml','أدوية','',3500,'https://cdn.chefaa.com/public/uploads/products/broncare-syrup-120-ml-2jcp-01670501164.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25228');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:33905','برونشيكم ايفي شراب للاطفال للكحة bronchicum ivy بطعم الكرز | ١٠٠ مل','Bronchicum IVY | Syrup Herbal IVY LEAF EXTRACT Supports Respiratory System’s health for Kids cherry Flavor | 100ml','أدوية','',9800,'https://cdn.chefaa.com/public/uploads/products/bronchicum-ivy-syrup-for-kids-supports-respiratory-systems-health-100ml-j3kc-01742214724.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:33905');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24856','برونكو فاكسوم دواء لتعزيز المناعة | للاطفال | 10 أكياس','Broncho Vaxom | Children | 10Sachets','أدوية','10 أكياس',7150,'https://cdn.chefaa.com/public/uploads/products/broncho-vaxom-children-10sachets-o7vd-01667400074.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24856');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28991','برونكوفين | شراب | 125مل','Bronchophane | Syrup | 125Ml','أدوية','',2400,'https://cdn.chefaa.com/public/uploads/products/bronchophane-syrup-125ml-hsjo-01721232607.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28991');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27813','برونكوبرو | شراب | 100 مل','Bronchopro | Syrup | 100ml','أدوية','',2350,'https://cdn.chefaa.com/public/uploads/products/bronchopro-syrup-100-ml-ejfq-01721232784.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27813');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28992','برونكو برو نقط للفم 7.5مج/مل | 30مل','Bronchopro Oral Drops 7.5mg/ml | 30ml','أدوية','',2900,'https://cdn.chefaa.com/public/uploads/products/bronchopro-oral-drops-75mgml-30ml-pdyj-01721232918.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28992');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26607','برونكو برو ريتارد 75مجم | 10كبسوله','Bronchopro Retard 75Mg | 10 Caps','أدوية','',1400,'https://cdn.chefaa.com/public/uploads/products/bronchopro-retard-75mg-10-caps-yvpe-01670954802.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26607');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:50930','برونكوبيونير بلس 50مكجم | 30 كبسولة + جهاز استنشاق','Bronchopyonair Plus 50mcg | 30 Caps + Inhaler','أدوية','30 كبسولة',40600,'https://cdn.chefaa.com/public/uploads/products/bronchopyonair-50-mcg-30-caps-for-inhinhalervgsm-01760536946.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:50930');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9139','برونكو فاكسوم لتقوية المناعة | 10 كبسولات للكبار','Broncho-Vaxom Immunity Booster | 10 Caps - Adults','أدوية','10 كبسولات',21700,'https://cdn.chefaa.com/public/uploads/products/broncho-vaxom-immunity-booster-10caps-adults-gvta-01665416623.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9139');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9144','برونكو فاكسوم لتقوية المناعة | 10 كبسولات للأطفال','Broncho-Vaxom Immunity Booster | 10 Caps - Children','أدوية','10 كبسولات',15800,'https://cdn.chefaa.com/public/uploads/products/broncho-vaxom-immunity-booster-10caps-children-5cjv-01665417883.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9144');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27805','بروفين | 200 مجم | 30 قرص','Brufen | 200 mg | 30 Tablet','أدوية','30 قرص',5400,'https://cdn.chefaa.com/public/uploads/products/brufen-200-mg-30-tablet-w7lw-01723982787.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27805');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27806','بروفين 400 ملجم مسكن ومضاد للالتهاب قوي | 30 قرص','Brufen | 400mg | 30 Tablet','أدوية','30 قرص',7800,'https://cdn.chefaa.com/public/uploads/products/brufen-400mg-30-tablets-x0m6-01721234522.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27806');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27808','بروفين 600 ملجم مسكن قوي | 20 كيس','Brufen | 600mg | 20 Sachets','أدوية','20 كيس',8000,'https://cdn.chefaa.com/public/uploads/products/brufen-600-mg-20-effer-granules-in-sachets-ykcs-01721233609.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27808');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26138','بروفين مسكن للالم 600 مجم | 30قرص','Brufen | 600Mg | 30Tab','أدوية','30 قرص',9900,'https://cdn.chefaa.com/public/uploads/products/brufen-600-mg-30-tabs-qycp-01670874549.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26138');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27807','بروفين | شراب 100 مجم | 150 مل','Brufen | Syrup 100mg | 150 Ml','أدوية','',4400,'https://cdn.chefaa.com/public/uploads/products/brufen-100-mg-5-ml-syrup-igrk-01721234428.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27807');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:36081','بروفين 600ملجم | 10 اكياس','Brufen 600mg | 10 Sachets','أدوية','10 اكياس',6000,'https://cdn.chefaa.com/public/uploads/products/brufen-600-mg-10-eff-gr-in-sachets-khls-01721754920.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:36081');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29532','بروفين كولد | 20 أقراص','Brufen Cold | 20 Tabs','أدوية','20 أقراص',14600,'https://cdn.chefaa.com/public/uploads/products/brufen-cold-20tab-nh1a-01721234613.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29532');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:579','بروفين فلو اقراص للبرد والرشح واحتقان الانف | 10 أقراص','Brufen Flu For Cold | 10 Tabs','أدوية','10 أقراص',1300,'https://cdn.chefaa.com/public/uploads/products/1630919497brufen-flu-for-cold-10-tabsjpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:579');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5026','بروفين فلو شراب | 60مل','Brufen Flu Syrup | 60ml','أدوية','',3400,'https://cdn.chefaa.com/public/uploads/products/brufen-flu-syrp-01668935743.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5026');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24633','برناسورس مرهم burnasores بعد الليزر وللحروق والجروح | 15 جم','Burnasores | Oint 0.25% | 15gm','أدوية','',11000,'https://cdn.chefaa.com/public/uploads/products/burnasores-oint-025-15gm-pmcc-01667202719.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24633');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7361','بسكوبان حقن مضاد للتقلصات ومسكن للألم | 20 مجم | 6 امبولات','Buscopan | Antispasmodic |6 Ampoules (IM,IV,SC)|For Abdominal, Cramps and Pain.','أدوية','6 امبول',6600,'https://cdn.chefaa.com/public/uploads/products/buscopan-6-ampoules-1mg-fmsv-01742215231.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7361');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:604','دواء بسكوبان للمغص والقولون والدورة 10 مجم | 20 قرص','Buscopan Antispasmodic 10mg for abdominal Pain discomfort & cramps | 20 Tabs','أدوية','20 قرص',5600,'https://cdn.chefaa.com/public/uploads/products/buscopan-10mg-20-tab-01742215095.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:604');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9510','بوسبار لعلاج القلق والتوتر 10مج | 20 قرص','Buspar Anxiety and Stress 10mg | 20 Tabs','أدوية','20 قرص',8100,'https://cdn.chefaa.com/public/uploads/products/buspar-anxiety-and-stress-10mg-20tab-hdtj-01722178646.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9510');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25637','كالاميل لوشن مرطب للاطفال والكبار للمناطق الحساسة | 100 مل','Calamyl Lotion | 100Ml','أدوية','',4900,'https://cdn.chefaa.com/public/uploads/products/calamyl-lotion-100ml-bybs-01668573830.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25637');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27905','كالسيمات 500مجم | 12 كبسولة','Calcimate 500mg | 12 Caps','أدوية','12 كبسولة',2000,'https://cdn.chefaa.com/public/uploads/products/calcimate-500-mg-12-capsules-bnze-01722223684.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27905');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24989','كالسيترون | 30 كبسوله','Calcitron | 30 Caps','أدوية','',17400,'https://cdn.chefaa.com/public/uploads/products/calcitron-30-caps-nkgw-01690292776.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24989');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24746','كالسيوم د3ف حبوب الكالسيوم وفيتامين د للعظام والهشاشة | 30 قرص','Calcium D3F | 30Tab','أدوية','30 قرص',9000,'https://cdn.chefaa.com/public/uploads/products/calcium-d3f-30-tab-eisd-01670768284.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24746');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29059','شراب كالدين زنك للاطفال caldin zinc | ١٢٠ مل','Caldin Zinc Susp | 120ml','أدوية','',5500,'https://cdn.chefaa.com/public/uploads/products/caldin-zinc-susp-120ml-cyix-01722224126.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29059');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10676','كال هيبارين لزيادة سيولة الدم 5000 وحدة دولية | 3حقن','CalHeparine To Increase Blood Fluidity 5000 IU | 3Amp','أدوية','',19800,'https://cdn.chefaa.com/public/uploads/products/cal-heparine-to-increase-blood-fluidity-5000-iu-3amp-4cma-01665661772.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10676');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29065','كالتونكس أقراص للوقاية من الهشاشة وتقوية العظام والأسنان | 30 قرص','Caltonex | 30 Tabs','أدوية','30 قرص',8400,'https://cdn.chefaa.com/public/uploads/products/caltonex-30tab-qaty-01744550524.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29065');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10865','كاندلكان لعلاج ارتفاع ضغط الدم 16مج | 14 قرص','Candalkan High Blood Pressure 16mg | 14 Tabs','أدوية','14 قرص',6000,'https://cdn.chefaa.com/public/uploads/products/candalkan-high-blood-pressure-16mg-14tab-vn4l-01722264733.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10865');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10864','كاندلكان لعلاج ارتفاع ضغط الدم 8مج | 14 قرص','Candalkan High Blood Pressure 8mg | 14 Tabs','أدوية','14 قرص',4800,'https://cdn.chefaa.com/public/uploads/products/candalkan-high-blood-pressure-8mg-14tab-0z9i-01722264231.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10864');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10858','كاندلكان بلس لعلاج إرتفاع ضغط الدم 16/12.5مج | 14 قرص','Candalkan Plus High Blood Pressure 16/12.5mg | 14 Tabs','أدوية','14 قرص',7400,'https://cdn.chefaa.com/public/uploads/products/candalkan-plus-high-blood-pressure-16-12-5mg-14tab-r0yp-01722264944.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10858');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25794','كانديكيور 1٪ كريم | 30جم','Candicure 1% Cream | 30gm','أدوية','',3600,'https://cdn.chefaa.com/public/uploads/products/candicure-1-cream-30gm-3kig-01668922334.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25794');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:54179','كانيفرون اونو | 30 قرص','Canephron Uno | 30 Tabs','أدوية','30 قرص',28000,'https://cdn.chefaa.com/public/uploads/products/canephron-uno-30-tabs-4ffv-01731232153.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:54179');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10914','كابوتن لعلاج ارتفاع ضغط الدم 50مج | 10 اقراص','Capoten High Blood Pressure 50mg | 10 Tabs','أدوية','10 اقراص',2400,'https://cdn.chefaa.com/public/uploads/products/capoten-high-blood-pressure-50mg-10tab-dpoe-01724028637.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10914');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10917','كابوتريل لعلاج ارتفاع ضغط الدم 25مج | 20 قرص','Capotril High Blood Pressure 25mg | 20 Tabs','أدوية','20 قرص',2000,'https://cdn.chefaa.com/public/uploads/products/capotril-high-blood-pressure-25mg-20tab-tdic-01724028559.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10917');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9780','كاربيمازول مشاكل الغدة الدرقية 5 مج | 50 قرص','Carbimazole Thyroid Problems 5 mg | 50 Tabs','أدوية','50 قرص',6000,'https://cdn.chefaa.com/public/uploads/products/carbimazole-thyroid-problems-5mg-50tab-qxio-01724026129.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9780');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10803','كارديوتيمايد | لعلاج احتباس السوائل 20مج | 20 قرص','Cardiotimide | Fluid Retention 20mg | 20 Tabs','أدوية','20 قرص',4500,'https://cdn.chefaa.com/public/uploads/products/cardiotimide-fluid-retention-20mg-20tab-8qhe-01724025954.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10803');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24354','كارديكسين | 0.25مجم | 40قرص','Cardixin | 0.25mg | 40tab','أدوية','40 قرص',3600,'https://cdn.chefaa.com/public/uploads/products/cardixin-025mg-40-tab-xfft-01670667907.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24354');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9735','كاردورا علاج تضخم البروستاتا 1مج | 21 قرص','Cardura BPH 1mg | 21 Tabs','أدوية','21 قرص',7800,'https://cdn.chefaa.com/public/uploads/products/cardura-bph-1mg-21tab-smlk-01724025343.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9735');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9736','كاردورا علاج تضخم البروستاتا 4مج | 14 قرص','Cardura BPH 4mg | 14 Tabs','أدوية','14 قرص',8000,'https://cdn.chefaa.com/public/uploads/products/cardura-bph-4mg-14tab-r7bm-01724024534.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9736');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4928','كارديورا اكس ال للضغط والبروستاتا 4جم | 28 قرص','Cardura XL for Pressure & Prostate 4mg | 28 Tabs','أدوية','28 قرص',25500,'https://cdn.chefaa.com/public/uploads/products/cardura-xl-4-mg-28-tab-01724024462.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4928');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25895','كارنيفيتا فورت | 30قرص','Carnivita Forte | 30Tab','أدوية','30 قرص',17700,'https://cdn.chefaa.com/public/uploads/products/carnivita-forte-30tab-faa1-01669036401.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25895');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10822','كارفيد لعلاج ارتفاع ضغط الدم 25مج | 20 قرص','Carvid High Blood Pressure 25mg | 20 Tabs','أدوية','20 قرص',5400,'https://cdn.chefaa.com/public/uploads/products/carvid-high-blood-pressure-25mg-20tab-gi9m-01723557016.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10822');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2412','كتافلام مسكن وخافض للحرارة 25جم | 20 قرص','Cataflam Analgesic and Antipyretic 25mg | 20 Tabs','أدوية','20 قرص',3400,'https://cdn.chefaa.com/public/uploads/products/cataflam-tablet-25mg-01723553014.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2412');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:51132','سيفاكسون | 1جم | 1فيال','Cefaxone | 1gm | vial','أدوية','1 فيال',6900,'https://cdn.chefaa.com/public/uploads/products/cefaxone-1g-ceftriaxone-broad-spectrum-antibiotic-powder-vial-lidocaine-hydrochloride-ampoule-for-intramuscular-injectionugxh-01736166197.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:51132');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8617','سيفوتاكس | مضاد حيوي | 2 جم | 1 فيال','Cefotax | Antibiotic | 2 g | 1 Vial','أدوية','1 فيال',6200,'https://cdn.chefaa.com/public/uploads/products/cefotax-antibiotic-2g-1vial-tzjf-01667836608.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8617');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8072','سيفوتاكس مضاد حيوي 1جم | 1 فيال','Cefotax Antibiotic 1g | 1 Vial','أدوية','1 فيال',4300,'https://cdn.chefaa.com/public/uploads/products/cefotax-antibiotic-1-g-1-vial-boja-01723550792.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8072');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:51145','سيفترياكسون | 1جم للحقن الوريدى | فيال','Ceftriaxone | 1gm I.V | Vial','أدوية','',9500,'https://cdn.chefaa.com/public/uploads/products/ceftriaxonesandoz-1-gm-iv-viall577-01734977511.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:51145');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:51144','سيفترياكسون | 500مجم للحقن العضلى | فيال','Ceftriaxone | 500mg I.M | Vial','أدوية','',6200,'https://cdn.chefaa.com/public/uploads/products/ceftriaxone-500-mg-1-vial-imywjn-01734978032.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:51144');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8001','سيفترياكسون مضاد حيوي للحقن العضلي 1جم | 1 فيال','Ceftriaxone Antibiotic IM 1gm | 1 Vial Sandoz','أدوية','1 فيال',9500,'https://cdn.chefaa.com/public/uploads/products/ceftriaxone-antibiotic-1gm-1vial-sandoz-8kk7-1641677724.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8001');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28037','سليبريكس | 200مجم | 10قرص','Celebrex | 200Mg | 10Cap','أدوية','10 قرص',13200,'https://cdn.chefaa.com/public/uploads/products/celebrex-200mg-30cap-tzl4-01723391490.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28037');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10388','سيليبريكس مسكن للالم 100مج | 10 كبسولات','Celebrex Pain Reliever 100mg | 10 Caps','أدوية','10 كبسولات',9200,'https://cdn.chefaa.com/public/uploads/products/celebrex-pain-reliever-100mg-10cap-mjts-01723390743.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10388');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26154','سيلسبت 500 مجم مثبط للمناعة | 50 قرص','Cellcept 500Mg | 50 Tabs','أدوية','50 قرص',146000,'https://cdn.chefaa.com/public/uploads/products/cellcept-500mg-50tab-bwwo-01669470702.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26154');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:51151','سينترافيتا جينكو | 20 كبسولة جيلاتينية صلبة','Centravita Ginko | 20 Hard Gelatin Cap','أدوية','20 كبسولة',25000,'https://cdn.chefaa.com/public/uploads/products/centravita-ginko-20-cap-2-stripsot8y-01731597319.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:51151');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8004','كيبوركس مضاد حيوي 1جم | 8 اقراص','Ceporex Antibiotic 1mg | 8 Tabs','أدوية','8 اقراص',7800,'https://cdn.chefaa.com/public/uploads/products/ceporex-antibiotic-1g-8tab-amx6-01723387877.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8004');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10967','سيربروفورت 800 منشط لخلايا المخ cerebroforte tab | ٣٠ قرص','Cerebroforte | To Brain Stimulant | 800mg | 30 Tabs','أدوية','',6600,'https://cdn.chefaa.com/public/uploads/products/cerebroforte-to-strengthen-the-nerves-800mg-30tab-k6dq-01673272519.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10967');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10650','سيريبروليسين علاج السكتات الدماغية 5مل | 5 حقن','Cerebrolysin Stroke Treatment 5ml | 5 Vials','أدوية','',89000,'https://cdn.chefaa.com/public/uploads/products/cerebrolysin-stroke-sreatment-5ml-5vial-6fua-01723049312.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10650');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10987','سريبروماب | لعلاج اضطرابات الاوعية الدماغية 200مج | 30 كبسولة','Cerebromap | Cerebrovascular Disorders 200mg | 30 Caps','أدوية','30 كبسولة',22500,'https://cdn.chefaa.com/public/uploads/products/cerebromap-cerebrovascular-disorders-200mg-30cap-dzsr-01723049152.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10987');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:33176','سيرفيتولكا | ادفانس | 20 كبسولة','Cervetolka | Advance | 20 Caps','أدوية','20 كبسولة',30000,'https://cdn.chefaa.com/public/uploads/products/cervetolka-advance-20-caps-eqf8-01727871748.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:33176');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10962','سيرفيتام لتحسين أعراض الدوخة | 20 كبسولة','Cervitam To Improve the Symptoms of Dizziness | 20 Caps','أدوية','20 كبسولة',11800,'https://cdn.chefaa.com/public/uploads/products/cervitam-to-improve-the-symptoms-of-dizziness-20cap-5lq3-01723047225.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10962');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28473','سيتال | 120مجم | 5 اقماع للأطفال','Cetal | 120 mg | 5 Infantile Suppository','أدوية','5 اقماع',1300,'https://cdn.chefaa.com/public/uploads/products/cetal-120-mg-5-infantile-suppository-yckx-01682821007.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28473');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:240','سيتال | نقط للرضع | 100مج | 15 مل','Cetal | Baby Drops | 100mg | 15 ml','أدوية','',2300,'https://cdn.chefaa.com/public/uploads/products/cetal-drops-15-ml-01728306904.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:240');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:578','سيتال كولد اند فلو خافض للحرارة | 20 قرص','Cetal cold & flu Antiviral | 20 Caps','أدوية','20 قرص',3600,'https://cdn.chefaa.com/public/uploads/products/1630838857cetal-cold-flu-20-capsjpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:578');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4571','سيتال مسكن للآلام 500مج | 20 قرص','Cetal Pain Reliever 500mg | 20 Tabs','أدوية','20 قرص',2400,'https://cdn.chefaa.com/public/uploads/products/cetal-tablets-500gm-01673528150.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4571');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:567','سيتراك برشام حساسية 10مجم | 20 قرص','Cetrak For Allergies 10mg | 20 Tabs','أدوية','20 قرص',6800,'https://cdn.chefaa.com/public/uploads/products/1631088458cetrak-for-allergies-10-mg-20-tabsjpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:567');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25239','سيفامول فوار للبرد مسكن للألم وخافض للحرارة | 12 قرص','Cevamol | 12 effervescent tablets','أدوية','12 قرص',5900,'https://cdn.chefaa.com/public/uploads/products/cevamol-eff-12-tab-sybk-01668001402.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25239');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27982','سيفيتيل 1جم | 12 قرص فوار','Cevitil 1gm | 12 Tabs','أدوية','12 قرص',2700,'https://cdn.chefaa.com/public/uploads/products/cevitil-1gm-12tab-u1an-01723046694.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27982');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28021','سى اتش الفا لسلامة المفاصل خالي من السكر مع فيتامين سي | 10 اكياس','CH Alpha for Healthy Joints Suger Free with Vitamin C | 10 Sachets','أدوية','10 اكياس',38000,'https://cdn.chefaa.com/public/uploads/products/ch-alpha-10sachets-lgb6-01723046610.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28021');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25816','سى إتش - ألفا بلس | 10 كيس','CH Alpha Plus | 10 sachets','أدوية','10 كيس',39500,'https://cdn.chefaa.com/public/uploads/products/ch-alpha-plus-10-sachets-sth1-01668937018.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25816');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26226','كوليروز 10مج | 21قرص','Cholerose 10mg | 21 Tabs','أدوية','21 قرص',10200,'https://cdn.chefaa.com/public/uploads/products/cholerose-10mg-21tab-naxo-01722791204.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26226');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26220','كوليروز 20مج | 21قرص','Cholerose 20mg | 21 Tabs','أدوية','21 قرص',13200,'https://cdn.chefaa.com/public/uploads/products/cholerose-20mg-21tab-uylb-01722462425.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26220');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26491','كوليروز 5ملج | 14قرص','Cholerose 5mg | 14 Tabs','أدوية','14 قرص',5800,'https://cdn.chefaa.com/public/uploads/products/cholerose-5mg-14tab-qfcd-01670124934.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26491');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29543','كوليروز بلس 10/20مجم | 28 قرص','Cholerose Plus 20/10mg | 28 Tabs','أدوية','28 قرص',27600,'https://cdn.chefaa.com/public/uploads/products/cholerose-plus-2010-28tab-3g9m-01758884800.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29543');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26512','كوليتمب 10ملجم | 14قرص','Choletimb 10mg | 14 Tabs','أدوية','14 قرص',6500,'https://cdn.chefaa.com/public/uploads/products/choletimb-10mg-14tab-pyml-01670141314.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26512');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28638','أقراص سيالونج 10 مجم لعلاج ضعف الانتصاب | 4 أقراص','Cialong 10 mg | 4 Tabs','أدوية','4 أقراص',3600,'https://cdn.chefaa.com/public/uploads/products/cialong-10-mg-4-tabs-tm3e-01695797807.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28638');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9907','سيدولت ديبوت مثبت للحمل 250 مج | 1 حقنة','Cidolut Depot M. Pregnancy Stabilizer 250 mg | 1 Vial','أدوية','',3500,'https://cdn.chefaa.com/public/uploads/products/cidolut-depot-impregnancy-stabilizer-250mg-1vial-yyqf-01666625588.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9907');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31244','سيدوفاج | 500 مجم | 10 أقراص','Cidophage | 500 mg | 10 Tabs','أدوية','10 أقراص',1100,'https://cdn.chefaa.com/public/uploads/products/cidophage-500-mg-10-tabs-lfel-01693735386.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31244');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10104','سيدوفاج | لعلاج السكر | 1000 مج | 20 قرص','Cidophage | Diabetes | 1000 mg | 20 Tab','أدوية','20 قرص',3750,'https://cdn.chefaa.com/public/uploads/products/cidophage-diabetes-1000mg-20tab-unps-01666714177.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10104');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:32223','سيدوفاج لعلاج السكر 1000مجم | 30 قرص','Cidophage Diabetes 1000mg | 30 Tabs','أدوية','30 قرص',5100,'https://cdn.chefaa.com/public/uploads/products/cidophage-diabetes-1000-mg-30tab-now-814-kktx-01713564576.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:32223');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10167','سيدوفاج ريتارد | لعلاج السكر 850مج | 30 قرص','Cidophage Retard | Diabetes 850mg | 30 Tabs','أدوية','30 قرص',1500,'https://cdn.chefaa.com/public/uploads/products/cidophage-retard-diabetes-850mg-30tab-olrj-01669736791.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10167');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10045','سيدوفاج ريتارد لعلاج السكر 850 مج | 60 قرص','Cidophage Retard Diabetes 850 mg | 60 Tab','أدوية','60 قرص',9600,'https://cdn.chefaa.com/public/uploads/products/cidophage-retard-diabetes-850mg-60tab-uou2-01666710231.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10045');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9900','سيدوتستون | لعلاج انخفاض الهرمون الذكري | 250 مج | 1 مل حقنة','Cidoteston | To treat Low Male Hormone | 250 mg | 1 ml Vial','أدوية','',4200,'https://cdn.chefaa.com/public/uploads/products/cidoteston-to-treat-low-male-hormone-250mg-1ml-vial-bqov-01666536621.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9900');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:32554','اقراص سيناكالسيت 30مج لعلاج فرط نشاط الغدة الجار درقية | 10 اقراص','Cinacalcet 30mg | 10 Tabs','أدوية','10 اقراص',27700,'https://cdn.chefaa.com/public/uploads/products/cinacalcet-30mg-10-tablet-gyt0-01702140635.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:32554');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:11008','سيناريزين | لعلاج قصور الدورة الدموية 25مج | 20 قرص','Cinnarizine | Circulatory Insufficiency 25mg | 20 Tabs','أدوية','20 قرص',2400,'https://cdn.chefaa.com/public/uploads/products/cinnarizine-circulatory-insufficiency-25mg-20cap-xvs2-01670756842.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:11008');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:51201','سيبرالكس 10مجم | 28 قرص','Cipralex 10mg | 28 Tabs','أدوية','28 قرص',39200,'https://cdn.chefaa.com/public/uploads/products/cipralex-10-mg-28-fctabsgrri-01735293796.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:51201');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29548','سبرابرو 10مج | 30 قرص','Ciprapro 10mg | 30 Tabs','أدوية','30 قرص',23700,'https://cdn.chefaa.com/public/uploads/products/ciprapro-10mg-20tab-jamm-01683491347.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29548');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8058','سيبرو لقتل الجراثيم والبكتريا 500مج | 10 اقراص','Cipro germs and Bacteria 500mg | 10 Tabs','أدوية','10 اقراص',5300,'https://cdn.chefaa.com/public/uploads/products/cipro-germs-and-bacteria-500mg-10tab-ooht-1641679899.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8058');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25050','سيبروسين | 0.3٪ قطرة للعين / الأذن | 5 مل','Ciprocin | 0.3% eye/ear drops | 5ml','أدوية','',2100,'https://cdn.chefaa.com/public/uploads/products/ciprocin-0-3-eye-drops-5-ml-b1vc-01667746449.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25050');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24192','سيبروديازول | 20 قرص','Ciprodiazole | 20 Tabs','أدوية','20 قرص',14800,'https://cdn.chefaa.com/public/uploads/products/ciprodiazole-20-tab-5fpn-01666193862.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24192');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8265','سيبروفار مضاد حيوي 500مج | 10 اقراص','Ciprofar Antibiotic 500mg | 10 Tabs','أدوية','10 اقراص',6900,'https://cdn.chefaa.com/public/uploads/products/ciprofar-antibiotic-500mg-10tab-w592-1641686415.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8265');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8303','سيبروفلوكساسين | مضاد حيوي 500مج | 10 اقراص','Ciprofloxacin | Antibiotic 500mg | 10 Tabs','أدوية','10 اقراص',6300,'https://cdn.chefaa.com/public/uploads/products/ciprofloxacin-antibiotic-500mg-10tab-qe4k-01671118012.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8303');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25061','سيبروفلوكساسين 500مجم | 10 قرص','Ciprofloxacin 500mg | 10 Tabs','أدوية','10 قرص',6300,'https://cdn.chefaa.com/public/uploads/products/ciprofloxacin-500mg-10tab-yafm-01667752838.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25061');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8261','سيبروفلوكساسين مضاد حيوي 250مج | 10 اقراص','Ciprofloxacin Antibiotic 250mg | 10 Tabs','أدوية','10 اقراص',2800,'https://cdn.chefaa.com/public/uploads/products/ciprofloxacin-antibiotic-250mg-10tab-5064-01672576678.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8261');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8286','سيبروفلوكساسين مضاد حيوي 750مج | 10 اقراص','Ciprofloxacin Antibiotic 750mg | 10 Tabs','أدوية','10 اقراص',8900,'https://cdn.chefaa.com/public/uploads/products/ciprofloxacin-antibiotic-750mg-10tab-didg-1644192897.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8286');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8611','سيبروميجا إكس إل مضاد حيوي 1جم | 14 قرص','Cipromega XL Antibiotic 1gm | 14 Tabs','أدوية','14 قرص',12800,'https://cdn.chefaa.com/public/uploads/products/cipromega-xl-antibiotic-1g-14tab-idez-01671113734.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8611');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25412','سيتالو | 20 ملغ | 14 قرص','Citalo | 20 Mg | 14 Tablet','أدوية','14 قرص',8100,'https://cdn.chefaa.com/public/uploads/products/citalo-20-mg-14-tab-djtf-01668357476.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25412');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28013','سيتالو 10مجم/5مل شراب | 120مل','Citalo 10mg/5ml Syrup | 120ml','أدوية','',3800,'https://cdn.chefaa.com/public/uploads/products/citalo-10mg5ml-syrup-120ml-afob-01673799914.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28013');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25409','سيترونكس 10 ملغ | 14 قرص','Citapronex 10mg | 14 tabs','أدوية','14 قرص',7000,'https://cdn.chefaa.com/public/uploads/products/citapronex-10-mg-14-tab-c52b-01668357149.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25409');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25407','سيتابرونكس 5 ملغ | 14 قرص','Citapronex 5 Mg | 14 Tabs','أدوية','14 قرص',6200,'https://cdn.chefaa.com/public/uploads/products/citapronex-5-mg-14-tab-kom6-01668356933.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25407');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10309','سيترا فورت حبيبات لعلاج حصوات الكلى 2.4جم | 280 جم','Citra Forte Kidney Stones 2.4gm Granules | 280mg','أدوية','',20800,'https://cdn.chefaa.com/public/uploads/products/citra-forte-kidney-stones-24g280g-granules-ki2b-01669302419.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10309');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:30980','سيتروبانتين كريم مرطب للجلد | 30جم‎','Citropanthen Cream | 30gm','أدوية','',7000,'https://cdn.chefaa.com/public/uploads/products/citropanthen-cream-30mg-7t8f-01723104447.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:30980');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8630','كلافوران مضاد حيوي 0.5جم | 1 حقنة','Claforan Antibiotic 0.5gm | 1 Vial','أدوية','',2700,'https://cdn.chefaa.com/public/uploads/products/claforan-antibiotic-05g-1vial-skzy-01671108726.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8630');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8332','كلاريكان اس ار مضاد حيوي 500مج | 14 قرص','Clarikan SR Antibiotic 500mg | 14 Tabs','أدوية','14 قرص',10800,'https://cdn.chefaa.com/public/uploads/products/clarikan-sr-antibiotic-500mg-14tab-e5qn-01671117156.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8332');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8348','كلافيموكس | مضاد حيوي | 1 جم | 16 اقراص','Clavimox | Antibiotic | 1 g | 16 Tab','أدوية','16 اقراص',8800,'https://cdn.chefaa.com/public/uploads/products/clavimox-antibiotic-1g-16tab-n6kr-1644280466.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8348');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29558','كلير اير 4مج | 7 اكياس','Clear Air 4mg | 7 Sachets','أدوية','7 اكياس',3700,'https://cdn.chefaa.com/public/uploads/products/clear-air-4mg-7sach-hj9z-01683496145.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29558');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5035','كليرست كبسولات لأعراض الحساسيه والرشح والبرد | 14 كبسول','Clearest Capsule To Treat Allergies | 14 Caps','أدوية','',4400,'https://cdn.chefaa.com/public/uploads/products/1631093796clearest-capsule-to-treat-allergies-14-capsulesjpg','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5035');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10682','كليكسان | لعلاج الجلطات 60مج/0.6مل | 2 حقنة','Clexane | Clots 60mg/0.6ml | 2 Vials','أدوية','',36700,'https://cdn.chefaa.com/public/uploads/products/clexane-clots-60mg06ml-2vial-fjuu-01665660612.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10682');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:51233','كليكزان 4000 وحدة دولية/0.4 محاقن معبأة مسبقا','Clexane 4000 IU/0.4ml Pre-Filled Syringe','أدوية','',31100,'https://cdn.chefaa.com/public/uploads/products/clexane-4000-iu-enoxaparin-sodium-solution-with-04ml-water-syringesr9ie-01732617834.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:51233');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24200','كلينداجرام | جل | 30 جم','Clindagram | Gel | 30GM','أدوية','',1100,'https://cdn.chefaa.com/public/uploads/products/clindagram-gel-30gm-5cfd-01666236552.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24200');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:30005','Clindasol | 0.3 gm/ 30 ml Topical Solution','Clindasol | 0.3 gm/ 30 ml Topical Solution','أدوية','',3400,'https://cdn.chefaa.com/public/uploads/products/clindasol-03-gm-30-ml-topical-solution-iuvh-01693810324.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:30005');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27900','كلينداسول | 1% جيل موضعي | 20جم','Clindasol | 1% Topical Gel | 20gm','أدوية','',2600,'https://cdn.chefaa.com/public/uploads/products/clindasol-1-topical-gel-20-gm-qdza-01675347732.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27900');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:49114','كلوباترا 0.05% كريم | 25جم','Clobutra 0.05% Cream | 25gm','أدوية','',2600,'https://cdn.chefaa.com/public/uploads/products/clobutra-005-cream-25gm-z6us-01729450269.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:49114');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10673','كلوبكس اجريل لمنع تجلط الدم 75مج | 30 قرص','Clopex Agrel To Prevent Blood Clots 75mg | 30 Tabs','أدوية','30 قرص',15000,'https://cdn.chefaa.com/public/uploads/products/clopex-agrel-to-prevent-blood-clots-75mg-30tab-fu6v-01665662767.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10673');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25787','كلوسول بخاخ للفطريات لعلاج التينيا closol spray | ٥٠ مل','Closol 1% Spray | 50Ml','أدوية','',5400,'https://cdn.chefaa.com/public/uploads/products/closol-1-spray-50ml-vz1u-01668915010.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25787');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9604','كلوزابكس | لعلاج الأرق والإرهاق | 100مج | 50قرص','Clozapex | Insomnia and Fatigue | 100 mg | 50 Tab XXXX','أدوية','50 قرص',13500,'https://cdn.chefaa.com/public/uploads/products/clozapex-insomnia-and-fatigue-100mg-50tab-azhu-01665942490.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9604');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9637','كلوزابكس لعلاج الأرق والإرهاق 25مج | 50 قرص','Clozapex Insomnia and Fatigue 25mg | 50 Tabs XXXX','أدوية','50 قرص',5000,'https://cdn.chefaa.com/public/uploads/products/clozapex-insomnia-and-fatigue-25mg-50tab-51ck-01666018990.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9637');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24968','كوتارج 160/12.5مجم | 28 قرص','Co Tareg 160/12.5mg | 28 Tabs','أدوية','28 قرص',30000,'https://cdn.chefaa.com/public/uploads/products/co-tareg-160125mg-28-fctabs-diya-01731410012.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24968');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24400','كوتارج 80/ 12.5مجم | 14 قرص','Co Tareg 80/12.5mg | 14 Tabs','أدوية','14 قرص',13200,'https://cdn.chefaa.com/public/uploads/products/co-tareg-80125mg-14-fctab-h5y6-01670675316.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24400');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25143','كوديلار شراب | 120 مل','Codilar Syrup | 120Ml','أدوية','',2700,'https://cdn.chefaa.com/public/uploads/products/codilar-syrup-120-ml-kv5t-01736862577.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25143');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10851','كو-ديلاترول لعلاج ضغط الدم المرتفع 25/12.5مج | 30 قرص','Co-Dilatrol High Blood Pressure 25/12.5mg | 30 Tabs','أدوية','30 قرص',7500,'https://cdn.chefaa.com/public/uploads/products/co-dilatrol-high-blood-pressure-25-12-5mg-30tab-eydm-01670761621.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10851');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10862','كو-ديوفان لعلاج ارتفاع ضغط الدم 160/25مج | 15 قرص','Co-Diovan High Blood Pressure 160/25mg | 15 Tabs','أدوية','15 قرص',10500,'https://cdn.chefaa.com/public/uploads/products/co-diovan-high-blood-pressure-160-25-15cap-bpht-01664725504.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10862');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10320','كولشيسين | لعلاج النقرس 500ميكروجم | 100 قرص','Colchicine | Gout 500mcg | 100 Tabs','أدوية','100 قرص',19000,'https://cdn.chefaa.com/public/uploads/products/colchicine-gout-500mcg-100tab-jfwp-01669300601.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10320');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:38031','كولد كونترول لعلاج البرد والانفلونزا | 20 قرص','Cold Control For Cold & Flu | 20 Tabs','أدوية','20 قرص',3200,'https://cdn.chefaa.com/public/uploads/products/coldcontrol-20-tablets-p8rm-01725101755.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:38031');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31473','كولد فري | 20 قرص','Cold Free | 20 Tabs','أدوية','20 قرص',5000,'https://cdn.chefaa.com/public/uploads/products/cold-free-20-tabs-tix2-01693820439.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31473');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5002','كولى يورينال | فوار | 60 جم','Coli-urinal | Effervescent | 60gm','أدوية','',4000,'https://cdn.chefaa.com/public/uploads/products/1632131659coli-urinal-effervescent-60gmjpg','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5002');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10231','كولاكوجين | مكمل غذائي كولاجين و فيتامين سي بنكهة البرتقال | 30 كيس','Collacogen | Collagen & Vit C Supplement Orange Flavor | 30 Sachets','أدوية','30 كيس',48000,'https://cdn.chefaa.com/public/uploads/products/collacogen-supplement-30sach-etgx-01669734621.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10231');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25489','كولوماك محلول | 10مل','Collomak Sol | 10ML','أدوية','',2800,'https://cdn.chefaa.com/public/uploads/products/collomak-sol-10ml-vsek-01668398033.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25489');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7333','كولونا 25مجم+100مجم | 30 قرص مضغوط','Colona 25mg+100mg | 30 Film Coated Tabs','أدوية','30 قرص',6900,'https://cdn.chefaa.com/public/uploads/products/colona-25mg100mg30film-coated-tabs-fmsr-1641155765.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7333');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7436','دواء كولوسالازين 500 لالتهاب القولون التقرحي | 20 قرص','Colosalazine EC | for the Treatment of Colitis and Rheumatoid Arthritis | 20 Tabs','أدوية','20 قرص',6700,'https://cdn.chefaa.com/public/uploads/products/colosalazine-ec-for-the-treatment-of-colitis-and-rheumatoid-arthritis-20tabs-hzvs-1641233861.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7436');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7368','كلوسبازمين فورت 20 قرص | لعلاج تقلصات القولون العصبي','Colospasmin Forte 135mg | 20 Tabs','أدوية','20 قرص',5100,'https://cdn.chefaa.com/public/uploads/products/colospasmin-forte-135mg-20tabs-3apt-1641225669.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7368');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26379','كولوفاتيل | 30 قرص','Colovatil | 30 Tabs','أدوية','30 قرص',6300,'https://cdn.chefaa.com/public/uploads/products/colovatil-30-fc-tabs-svw8-01693821576.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26379');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7339','كولوفيرين أ | 30 قرص','Coloverin A | 30 Tabs XXXXX','أدوية','30 قرص',9900,'https://cdn.chefaa.com/public/uploads/products/coloverin-a-30tabs-7cqg-1641156635.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7339');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5651','اقراص كولوفيرين د coloverin d للقولون والانتفاخ | 30 قرص','Coloverin D for Bloating and Stomach | 30 Tabs','أدوية','30 قرص',10500,'https://cdn.chefaa.com/public/uploads/products/coloverin-d-tablet-01673101154.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5651');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7372','كولوفيرين اس ار 200جم | 30 كبسولة','Coloverin SR 200mg | 30 Caps','أدوية','30 كبسولة',6300,'https://cdn.chefaa.com/public/uploads/products/coloverin-sr-200mg-30caps-oqhx-1641226439.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7372');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10716','كونكور كور لعلاج ارتفاع ضغط الدم 2.5مج | 30 قرص','Concor - Cor High Blood Pressure 2.5mg | 30 Tabs','أدوية','30 قرص',6000,'https://cdn.chefaa.com/public/uploads/products/concor-cor-high-blood-pressure-25mg-30tab-ysjl-01665581908.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10716');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10687','كونكور | لعلاج ارتفاع ضغط الدم 10مج | 30 قرص','Concor | High Blood Pressure 10mg | 30 Tabs','أدوية','30 قرص',9900,'https://cdn.chefaa.com/public/uploads/products/concor-high-blood-pressure-10mg-30tab-5s4g-01665659068.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10687');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31004','كونكور 5 بلس | 30 قرص','Concor 5 Plus | 30 Tabs','أدوية','30 قرص',7200,'https://cdn.chefaa.com/public/uploads/products/concor5plus-30tab-dzpz-01687406124.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31004');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10704','كونكور لعلاج ارتفاع ضغط الدم 5مج | 30 قرص','Concor High Blood Pressure 5mg | 30 Tabs','أدوية','30 قرص',7200,'https://cdn.chefaa.com/public/uploads/products/concor-high-blood-pressure-5mg-30tab-o8cx-01665586256.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10704');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27666','كونكور بلس 10مجم | 30قرص','Concor Plus 10Mg | 30 Tabs','أدوية','30 قرص',10800,'https://cdn.chefaa.com/public/uploads/products/concor-plus-10mg-30tab-wfwh-01672778109.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27666');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25255','كونجيستال شراب | 120 مل','Congestal Syrup | 120ml','أدوية','',4400,'https://cdn.chefaa.com/public/uploads/products/congestal-syrup-120-ml-n38p-01736770180.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25255');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:307','كونجي كلير 0.1% محلول معقم للعين | 5مل','Conjyclear Eye Drops | 5ml','أدوية','',2200,'https://cdn.chefaa.com/public/uploads/products/1626262181conjyclear-eye-drops-5ml-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:307');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24937','كونجي كلير فورت 0.2% محلول معقم للعين | 5مل','Conjyclear Forte 0.2 % Eye Drop | 5ml','أدوية','',4000,'https://cdn.chefaa.com/public/uploads/products/conjyclear-forte-0-2-eye-drops-5-ml-o9pc-01667480238.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24937');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7325','كونستيبرايد ملين 2جم | 28 قرص مغلف','Constipride Laxative 2mg | 28 Film Coated Tabs','أدوية','28 قرص',18575,'https://cdn.chefaa.com/public/uploads/products/constipride-2mg-28film-coated-tabs-zeac-01666612926.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7325');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27671','كونتافيفر إن معلق للتناول بالفم | 120مل','Contafever N oral Susp | 120ml','أدوية','',3300,'https://cdn.chefaa.com/public/uploads/products/contafever-n-oral-susp-120ml-hlys-01672779765.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27671');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1946','كونتراكتبس جل لإزالة الحفر وآثار حب الشباب | 20جم','Contractubex Wound Treatment Gel | 20gm','أدوية','',6600,'https://cdn.chefaa.com/public/uploads/products/1628508057contractubex-wound-treatment-gel-20gm-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1946');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7408','كنترولوك | 40مجم | لعلاج قرحة المعدة | 14 قرص','Controloc | 40mg | To treat stomach ulcers | 14 Tabs','أدوية','14 قرص',18800,'https://cdn.chefaa.com/public/uploads/products/controllook-40g-to-treat-stomach-ulcers-miun-1641232297.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7408');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:54970','كونفارزيوتام | 100مجم | 20قرص','Convarsiotam | 100Mg | 20Tab','أدوية','20 قرص',20000,'https://cdn.chefaa.com/public/uploads/products/convarsiotam-100mg-brivaracetam-20-tabletsug8d-01734879771.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:54970');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25519','كونفنتين 400مج | 30 كبسوله','Conventin 400mg | 30 Caps XXXX','أدوية','',15000,'https://cdn.chefaa.com/public/uploads/products/conventin-400-mg-30-caps-ggwe-01736426468.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25519');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:36043','كونفينتين 600 اكس ار | 30 قرص','Conventin 600 XR | 30 Tabs XXXX','أدوية','30 قرص',19800,'https://cdn.chefaa.com/public/uploads/products/conventin-600-xr-zngs-01730194180.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:36043');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:49575','كونفنتين 800مجم | 30قرص','Conventin 800mg | 30 Tab XXXX','أدوية','30 قرص',17100,'https://cdn.chefaa.com/public/uploads/products/conventin-800mg-30tab-k9ig-01730059036.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:49575');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:51288','كونفينتين | ممتدة المفعول 300مجم | 30كبسولة','Conventin Xr | 300mg | 30Cap XXXX','أدوية','30 كبسولة',13500,'https://cdn.chefaa.com/public/uploads/products/conventin-xr-300-mg-30-tablets-3-strip81h8-01733850160.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:51288');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31090','كونفيبان 25مجم | 30 كبسولة','Conviban 25mg | 30 Caps','أدوية','30 كبسولة',3900,'https://cdn.chefaa.com/public/uploads/products/conviban-25mg-30cap-fylt-01687663501.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31090');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10614','كوراسور | لعلاج ضغط الدم المنخفض 150مج | 15مل نقط','Corasore | Low Blood Pressure 150mg | 15ml Drops','أدوية','',4000,'https://cdn.chefaa.com/public/uploads/products/corasore-low-blood-pressure-150mg-15ml-drops-wz36-01719481410.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10614');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10615','كوراسور | لعلاج ضغط الدم المنخفض 150مج | 20 قرص','Corasore | Low Blood Pressure 150mg | 20 Tabs','أدوية','20 قرص',4600,'https://cdn.chefaa.com/public/uploads/products/corasore-low-blood-pressure-150mg-20tab-unsi-01719480600.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10615');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24736','قطرة كورنيتيرز جل للعين لعلاج الجفاف cornetears | ١٠ جرام','Cornetears Eye Gel | 10gm','أدوية','',4100,'https://cdn.chefaa.com/public/uploads/products/cornetears-eye-gel-10-gm-wfag-01667234939.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24736');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:241','لبوس كافسيد باراسيتامول للرضع للبرد والكحة والبلغم | 12 قمع','Coughsed Paracetamol | Coughing and Expectorant for Infants | 12 Supp','أدوية','',4200,'https://cdn.chefaa.com/public/uploads/products/1622623907coughsed-paracetamol-coughing-and-expectorant-for-infants-12-supp-chefaapng','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:241');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10722','كوفيرام لعلاج إرتفاع ضغط الدم 10/10مج | 15 قرص','Coveram High Blood Pressure 10/10mg | 15 Tabs','أدوية','15 قرص',18800,'https://cdn.chefaa.com/public/uploads/products/coveram-high-blood-pressure-1010mg-15tab-mn3o-01719480428.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10722');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10874','كوفيرام لعلاج إرتفاع ضغط الدم 5/5مج | 15 قرص','Coveram High Blood Pressure 5/5mg | 15 Tabs','أدوية','15 قرص',12500,'https://cdn.chefaa.com/public/uploads/products/coveram-high-blood-pressure-5-5mg-15tab-2q3n-01719480164.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10874');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10846','كوفرسيل بلس لعلاج ارتفاع ضغط الدم 5/1.25مج | 15 قرص','Coversyl Plus High Blood Pressure 5/1.25mg | 15 Tabs','أدوية','15 قرص',4700,'https://cdn.chefaa.com/public/uploads/products/coversyl-high-blood-pressure-5-12-5mg-15tab-cdvh-01719482483.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10846');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31478','كرانبي 500مج مكمل مستخلص من التوت البري | 20 كبسولة','Cranby 500mg Cranberry Extract Supplement | 20 Caps','أدوية','20 كبسولة',13000,'https://cdn.chefaa.com/public/uploads/products/cranby-20-cap-nt1f-01725370050.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31478');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26507','دواء كريستوليب 20 مجم لارتفاع الكولسترول crestolip | ٣٠ قرص','Crestolip 20mg | 30 Tabs','أدوية','',14100,'https://cdn.chefaa.com/public/uploads/products/crestolip-20mg-30tab-nvcb-01719487323.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26507');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26216','كريستور | 20ملج | 14قرص','Crestor | 20mg | 14Tab','أدوية','14 قرص',17500,'https://cdn.chefaa.com/public/uploads/products/crestor-20mg-14tab-al3q-01669537974.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26216');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24381','كريستور | 5مجم | 7قرص','Crestor | 5mg | 7tab','أدوية','7 قرص',6600,'https://cdn.chefaa.com/public/uploads/products/crestor-5mg-7-tab-vqkm-01670668495.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24381');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26217','دواء كريستور 10 مجم للكولسترول والدهون الثلاثية | 28 قرص','Crestor 10mg | 28 Tabs','أدوية','28 قرص',36800,'https://cdn.chefaa.com/public/uploads/products/crestor-10mg-28tab-cynn-01706540425.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26217');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:32653','كريستور 5 مجم | 28 قرص','crestor 5 mg | 28 tab','أدوية','28 قرص',26400,'https://cdn.chefaa.com/public/uploads/products/crestor-5-mg-28-tab-bi8r-01721202509.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:32653');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8042','كيورام | مضاد حيوي | 1 جم | 12 قرص','Curam | Antibiotic | 1 g | 12 Tab','أدوية','12 قرص',18000,'https://cdn.chefaa.com/public/uploads/products/curam-antibiotic-1g-12tab-igy0-1641679344.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8042');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8624','كيورام شراب مضاد حيوي 457مج/5مل | 70مل','Curam Susp Antibiotic 457mg/5ml | 70ml','أدوية','',9700,'https://cdn.chefaa.com/public/uploads/products/curam-antibiotic-457mg-70ml-susp-3c4h-01719488205.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8624');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:45657','كيور إيد بلاستر شفاف لتغطية حبوب الشباب | 24 قطعة','Cure Aid Hydrocolloid Anti Acne Spots | 24 Pcs','أدوية','24 قطعة',5000,'https://cdn.chefaa.com/public/uploads/products/cure-aid-hydrocolloid-anti-acne-spots-24-pieces-ds1z-01724761092.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:45657');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9901','سيكلوجست | لتثبيت الحمل | 400 مج | 15 قمع','Cyclogest | to Stabilize Pregnancy | 400 mg | 15 Supp','أدوية','',40600,'https://cdn.chefaa.com/public/uploads/products/cyclogest-to-stabilize-pregnancy-400mg-15supp-t8t7-01666625024.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9901');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25381','سيمباتكس 60مجم | 30 كبسولة','Cymbatex 60mg | 30 Caps','أدوية','30 كبسولة',29550,'https://cdn.chefaa.com/public/uploads/products/cymbatex-60-mg-30-cap-tivj-01673526195.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25381');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9755','دواء سيستون اقراص حصوات الكلى والمسالك البولية | 60 قرص','Cystone Kidney Disease | 60 Tabs','أدوية','60 قرص',12300,'https://cdn.chefaa.com/public/uploads/products/cystone-kidney-disease-60tab-ezc4-01719489823.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9755');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27993','سيتيال غسول مهبلي ومطهر للجسم والمنطقة الحساسة Cyteal | ٢٥٠ مل','Cyteal | Antiseptic Foaming Solution Antibacterial Antifungal | 250ml','أدوية','',14000,'https://cdn.chefaa.com/public/uploads/products/cyteal-antiseptique-solution-250ml-ztrc-01719489901.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27993');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:37759','دافلون 1000مج | 30 قرص','Daflon 1000mg | 30 Tabs','أدوية','30 قرص',35400,'https://cdn.chefaa.com/public/uploads/products/daflon-1000-mg-30-tablets-zdnb-01722448538.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:37759');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7303','دافلون لعلاج الدوالي و النزيف 500مج | 30 قرص','Daflon Hemorrhoids and Varicose Veins 500mg | 30 Tabs','أدوية','30 قرص',23600,'https://cdn.chefaa.com/public/uploads/products/daflon-500mg-30tabs-2uih-01722448896.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7303');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25005','داجو | شامبو ضد القشرة وتساقط الشعر | 200مل','Dago | Anti Dandruff & Hair Loss Shampoo | 200Ml','أدوية','',20000,'https://cdn.chefaa.com/public/uploads/products/dago-shampoo-200ml-rdms-01694086104.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25005');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25706','داكتاكورت كريم | 15جم','Daktacort Cream | 15gm','أدوية','',4800,'https://cdn.chefaa.com/public/uploads/products/daktacort-cream-15gm-ceki-01668631775.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25706');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25799','كريم دكتارين 2٪ للفطريات والالتهابات الجلدية | 15 جم','Daktarin 2% | Cream | 15gm','أدوية','',2800,'https://cdn.chefaa.com/public/uploads/products/daktarin-2-cream-15gm-gsdh-01668925608.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25799');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7992','دالاسين سي مضاد حيوى 300مج | 10 كبسولات','Dalacin C Antibiotic 300 mg | 10 Cap','أدوية','10 كبسولات',11400,'https://cdn.chefaa.com/public/uploads/products/dalacin-c-antibiotic-300mg-10cap-7iis-01719492895.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7992');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24341','دانست 4مجم 2مجم | 3 أمبولات','Danset 4mg 2mg | 3 Ampoules','أدوية','3 أمبول',8250,'https://cdn.chefaa.com/public/uploads/products/danset-4-mg-2-ml-3-amp-u2js-01666626262.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24341');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28144','دانتريلاكس 25مج | 30 كبسولة','Dantrelax 25mg | 30 Caps','أدوية','30 كبسولة',14700,'https://cdn.chefaa.com/public/uploads/products/dantrelax-25mg-30cap-qcmf-01746307785.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28144');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10277','دانتريلاكس كومپاوند لعلاج تقلص العضلات 25مجم | 30 كبسولة','Dantrelax Comp Muscle Contracture 25mg | 30 Caps','أدوية','30 كبسولة',15300,'https://cdn.chefaa.com/public/uploads/products/dantrelax-comp-muscle-contracture-25mg300mg-30cap-nozn-11669641753.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10277');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:49073','داباجليفلوزين 10مجم | 30 قرص','Dapagliflozin 10mg | 30 Tabs','أدوية','30 قرص',27150,'https://cdn.chefaa.com/public/uploads/products/dapagliflozin-10mg-30-tabs-bpcw-01729418230.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:49073');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:32536','دابافيلداكتين بلس 5/1000مجم للسكرى والتخسيس | 28 قرص','Dapaveldactin Plus 5/1000mg | 28 Tabs','أدوية','28 قرص',20000,'https://cdn.chefaa.com/public/uploads/products/dapaveldactin-plus-51000mg-28-tablets-uhcj-01719494613.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:32536');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28146','دابوكستارد 60مج | 3 اقـراص','Dapoxtard 60mg | 3 Tabs','أدوية','',5800,'https://cdn.chefaa.com/public/uploads/products/dapoxtard-3tab-3ach-01722441132.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28146');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:37029','اقراص دابوكستارد dapoxtard 60 لعلاج سرعة القذف | 6 اقراص','Dapoxtard to Treat Premature Ejaculation 60mg | 6 Tabs','أدوية','6 اقراص',7800,'https://cdn.chefaa.com/public/uploads/products/dapoxtard-60-mg-6-tablets-tj9o-01724757566.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:37029');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:51346','دابسوكيرل | جيل موضعي 5% | 30جم','Dapsocyrl | 5 % Topical Gel | 30gm','أدوية','',11900,'https://cdn.chefaa.com/public/uploads/products/dapsocyrl-5-30-gm-gel8vso-01732475592.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:51346');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8306','دابسون | لعلاج التهاب الجلد 100مج | 20 قرص','Dapsone | Dermatitis 100mg | 20 Tabs','أدوية','20 قرص',10300,'https://cdn.chefaa.com/public/uploads/products/dapsone-dermatitis-100mg-20tab-o8v4-01719495537.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8306');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:34944','دافاليندي ٥٠٠٠ اقراص فيتامين د (davalindi 5000 iu) | ٣٠ قرص','Davalindi 5000 I.U Vit D3 | 30 Tabs','أدوية','',5500,'https://cdn.chefaa.com/public/uploads/products/davalindi-5000-30-tab-suef-01722446592.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:34944');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:51353','ديكونجيستيل | 6قمع','Decongestyl | 6Supp','أدوية','',5600,'https://cdn.chefaa.com/public/uploads/products/decongestyl-n-6-supp2qnn-01734298547.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:51353');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27964','ديكونجيستيل ان للبروستات والبواسير والشق الشرجي | 12 قمع','Decongestyl N | 12 Supp','أدوية','',5600,'https://cdn.chefaa.com/public/uploads/products/decongestyl-n-supp-gvyt-01748254470.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27964');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28124','ديب فريزر جل | 125جم','Deep Freeze Gel | 125gm','أدوية','',13800,'https://cdn.chefaa.com/public/uploads/products/pharmakon-deep-freeze-gel-125gm-tl7g-01720189691.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28124');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:55029','ديلاركس | 5مجم | 30قرص','Delarex | 5Mg | 30Tab','أدوية','30 قرص',7200,'https://cdn.chefaa.com/public/uploads/products/delarex-5mg-30tab9hqn-01735052454.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:55029');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9497','ديلاركس شراب مضاد للحساسية 0.05مج/100مل | 60مل','Delarex Susp Anti-Allergic 0.05mg/100ml | 60ml','أدوية','',2500,'https://cdn.chefaa.com/public/uploads/products/delarex-anti-allergic-005g100ml-60ml-susp-jven-01720440888.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9497');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:57041','ديليكار مضاد للندبات جيل | 50جم','Delecar Anti-Scar Gel | 50gm','أدوية','',55000,'https://cdn.chefaa.com/public/uploads/products/delecar-anti-scar-gel-50gm-hubz-01734955058.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:57041');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29026','ديلبى 60مجم | 3 اقراص','Delepe 60mg | 3 Tabs','أدوية','3 اقراص',12000,'https://cdn.chefaa.com/public/uploads/products/delepe-60-mg-3-tablet-egct-01681894000.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29026');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26554','دلتارينو بخاخ للأنف | 15مل','Deltarhino Nasal Spray | 15ml','أدوية','',3000,'https://cdn.chefaa.com/public/uploads/products/deltarhino-nasal-spray-15-ml-zx5i-01720441848.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26554');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26856','دلتافيت ب 12 اقراص تحت اللسان 1000مكجم | 30 قرص تحت اللسان','Deltavit B12 1000mcg | 30 Sublingual Tabs','أدوية','12 اقراص',10000,'https://cdn.chefaa.com/public/uploads/products/deltavit-b12-1mg-30-sublingual-tabs-1bd3-01730976756.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26856');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28097','دينستين | 30كبسولة','Densitin | 30Cap','أدوية','30 كبسولة',14400,'https://cdn.chefaa.com/public/uploads/products/densitin-30cap-65ct-01673893356.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28097');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:165','نقط دينتينوكس dentinox لحديثي الولادة والرضع للمغص | 100 مل','Dentinox Infant Colic Drop | 100ml','أدوية','',11300,'https://cdn.chefaa.com/public/uploads/products/dentinox-infant-colic-drop-100-ml-01720444155.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:165');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25047','ديبو-بين 1.2مل | 1 فيال','Depo-pen 1.2M. I. U. | 1 Vial','أدوية','1 فيال',2500,'https://cdn.chefaa.com/public/uploads/products/depopen-12m-i-u-1vial-tf2o-01724059123.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25047');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:44905','ديبوفيت ب12 | فيتامين ب12 ممتد المفعول للحقن العضلي | 1000مكجم/1مل | 3 أمبولات','Depovit B12 | Vitamin B12 Long Acting IM Injection | 1000mcg/ 1 Ml | 3 Amp','أدوية','3 أمبول',5100,'https://cdn.chefaa.com/public/uploads/products/depovit-b12-1000µ1ml-5amp-jsyt-duicrpyi-01722496089.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:44905');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28120','ديبوفيت ب12 1000مكجم/1مل | 5 أمبولات','Depovit B12 1000mcg/1ml | 5 Amp','أدوية','5 أمبول',8500,'https://cdn.chefaa.com/public/uploads/products/depovit-b12-1000µ1ml-5amp-jsyt-01736858866.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28120');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25413','ديبرام 20 مجم | 20 قرص','Depram 20 mg | 20 Tabs','أدوية','20 قرص',10400,'https://cdn.chefaa.com/public/uploads/products/depram-20-mg-20-tab-c3ri-01668357572.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25413');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28121','ديبريبان 20مج | 10 كبسولات','Depreban 20mg | 10 Caps','أدوية','10 كبسولات',2600,'https://cdn.chefaa.com/public/uploads/products/depreban-20mg-10cap-q4wz-01736858381.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28121');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25793','ديرماتين 1٪ | كريم | 14جم','Dermatin 1% | Cream | 14gm','أدوية','',1500,'https://cdn.chefaa.com/public/uploads/products/dermatin-1-cream-14gm-tja0-01668921967.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25793');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25792','ديرموفكس 2٪ | كريم | 15جم','Dermofix 2% | Cream | 15gm','أدوية','',5100,'https://cdn.chefaa.com/public/uploads/products/dermofix-2-cream-15gm-bw74-01668920466.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25792');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25019','كريم ديرموفيت الاخضر للتبييض والصدفية والاكزيما | 25جم','Dermovate Cream 0.05% | 25gm','أدوية','',4400,'https://cdn.chefaa.com/public/uploads/products/dermovate-cream-005-25gm-0t1c-01667714575.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25019');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25020','درموفيت مرهم البني للالتهابات والاكزيما dermovate ointment | ٢٥ جم','Dermovate Oint 0.05% | 25gm','أدوية','',4400,'https://cdn.chefaa.com/public/uploads/products/dermovate-oint-005-25gm-ipir-01667714861.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25020');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25196','ديسا شراب مضاد للهيستامين 2.5مجم \5مل | 100مل','Desa Antihistamine 2.5mg\5ml | 100ml','أدوية','',3100,'https://cdn.chefaa.com/public/uploads/products/desa-2-5-mg-5-ml-syrup-100-ml-9qag-01674571842.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25196');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24858','ديكسافلوكس نقط للعين | 5مل','Dexaflox Eye Drops | 5ml','أدوية','',5300,'https://cdn.chefaa.com/public/uploads/products/dexaflox-eye-drops-5-ml-wy3e-01667400334.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24858');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9890','ديكساميثازون | مضاد للالتهابات | 8 مج/2 مل | 3 امبولات','Dexamethasone | Anti-inflammatory | 8 mg/2 ml | 3 Amp','أدوية','3 امبول',3600,'https://cdn.chefaa.com/public/uploads/products/dexamethasone-anti-inflammatory-8mg2ml-3amp-6g2t-01666535645.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9890');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9894','ديكسافين | شراب لعلاج الحساسية | 120مل','Dexaphen | Susp Allergies | 120ml','أدوية','',2400,'https://cdn.chefaa.com/public/uploads/products/dexaphen-allergies-120ml-susp-mbtw-01720599819.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9894');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24861','ديكساتوبرين قطرة عين | 5مل','Dexatobrin Eye Drop | 5ml','أدوية','',3700,'https://cdn.chefaa.com/public/uploads/products/dexatobrin-eye-drops-5-ml-b0ae-01667400682.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24861');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24899','ديكساترول مرهم العين | 5جم','Dexatrol Eye Oint | 5gm','أدوية','',2700,'https://cdn.chefaa.com/public/uploads/products/dexatrol-5-gm-eye-oint-tptd-01667471512.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24899');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24860','ديكساترول قطرة عين/أذن | 5مل','Dexatrol Eye/Ear Drops | 5ml','أدوية','',2700,'https://cdn.chefaa.com/public/uploads/products/dexatrol-eye-ear-drops-5-ml-cmgx-01667400579.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24860');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24804','دي جي ووش غسول للفم (فلورايد) | 125مل','DG Wash Mouth Wash (Fluoride) | 125ml','أدوية','',3500,'https://cdn.chefaa.com/public/uploads/products/dg-wash-mouth-wash-fluoride-125ml-hws2-01667368491.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24804');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24809','دي جي ووش غسول للفم (نعناع) | 125مل','DG Wash Mouth wash (menthol) | 125ml','أدوية','',4500,'https://cdn.chefaa.com/public/uploads/products/dg-wash-mouth-wash-menthol-125ml-opny-01667370601.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24809');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10098','ديابيتونورم لعلاج السكر من النوع الثاني 45 مج | 15 قرص','Diabetonorm Type 2 Diabetes 45 mg | 15 Tab','أدوية','15 قرص',5000,'https://cdn.chefaa.com/public/uploads/products/diabetonorm-type2-diabetes-45mg-15tab-njyr-01666714037.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10098');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25475','مرهم دياكالديرم diacalderm اسرع مرهم لعلاج الصدفية | 20 جرام','Diacalderm | Oint | 20gm','أدوية','',8800,'https://cdn.chefaa.com/public/uploads/products/diacalderm-oint-20gm-eyt4-01695034549.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25475');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10246','دياسيرين لعلاج خشونة المفاصل 50مج | 30 كبسولة','Diacerein Joint Stiffness 50mg | 30 Caps','أدوية','30 كبسولة',15600,'https://cdn.chefaa.com/public/uploads/products/diacerein-joint-stiffness-50mg-30cap-jp1y-01720713251.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10246');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25781','دياكوريماب 10مجم | 30قرص','Diacurimap 10mg | 30 Tabs','أدوية','30 قرص',20400,'https://cdn.chefaa.com/public/uploads/products/diacurimap-10mg-30tab-vsvl-01722430502.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25781');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25841','دياكوريماب 25مجم | 30قرص','Diacurimap 25Mg | 30 Tabs','أدوية','30 قرص',20400,'https://cdn.chefaa.com/public/uploads/products/diacurimap-25mg-30tab-oklq-01695035744.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25841');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25779','ديافلوزيميت 10/1000مجم | 30قرص','Diaflozimet 10/1000Mg | 30 Tabs','أدوية','30 قرص',25800,'https://cdn.chefaa.com/public/uploads/products/diaflozimet-101000mg-30tab-d6e2-01668864813.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25779');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29111','ديافلوزيميت 10/500مج | 30 قرص','Diaflozimet 10/500mg | 30 Tabs','أدوية','30 قرص',25800,'https://cdn.chefaa.com/public/uploads/products/diaflozimet-30-tablet-pwso-01720713336.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29111');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9990','دياميكرون ام ار | علاج السكر من النوع الثاني | 60 مجم | 30 قرص','Diamicron MR | Type 2 Diabetes | 60 mg | 30 Tab','أدوية','30 قرص',15600,'https://cdn.chefaa.com/public/uploads/products/diamicron-mr-type2-diabetes-60mg-30tab-bp0i-01720713590.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9990');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10163','دياميكرون ام ار علاج السكر من النوع الثاني 30مج | 30 قرص','Diamicron MR Type 2 Diabetes 30mg | 30 Tab','أدوية','30 قرص',8000,'https://cdn.chefaa.com/public/uploads/products/diamicron-mr-type2-diabetes-30mg-30tab-8g5s-01720713505.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10163');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28127','دياسميكت | 10 اكياس','Diasmece | 10 Sachets','أدوية','10 اكياس',2100,'https://cdn.chefaa.com/public/uploads/products/diasmece-10sach-xc4a-01720713736.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28127');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28128','دياستوب شراب | 60مل','Diastop Syrup | 60ml','أدوية','',3000,'https://cdn.chefaa.com/public/uploads/products/diastop-syrup-60ml-xeuk-01736346252.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28128');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10160','ديافانس لعلاج السكر النوع الخامس 5 \500مجم | 30 قرص','Diavance Type 5 Diabetes 5 \500mg | 30 Tabs','أدوية','30 قرص',5100,'https://cdn.chefaa.com/public/uploads/products/diavance-type2-diabetes-5mg-30tab-qzve-01720713948.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10160');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29340','ديبافالي 50مج | 28 قرص','Dibavally 50mg | 28 Tabs','أدوية','28 قرص',15200,'https://cdn.chefaa.com/public/uploads/products/dibavally-50-mg-28-tabs-awis-01695039696.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29340');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5077','ديكلاك | 5% چل | 30جم','Diclac | 5% Gel | 30gm','أدوية','',3600,'https://cdn.chefaa.com/public/uploads/products/diclac-5-gel-30gm-01720714935.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5077');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10396','ديكلاك مسكن عام للآلام 150مج | 20 قرص','Diclac General Pain Reliever 150mg | 20 Tabs','أدوية','20 قرص',13200,'https://cdn.chefaa.com/public/uploads/products/diclac-general-pain-reliever-150mg-20tab-eeaa-01720715778.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10396');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29049','ديكلاك- ان | جل 4% | 50جم','Diclac -N 4% Gel | 50gm','أدوية','',7200,'https://cdn.chefaa.com/public/uploads/products/diclac-n-4-gel-30-gm-rhon-01742063342.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29049');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:35358','ديكلوبرو 150 مسكن ممتد المفعول diclopro 150 | ٢٠ قرص','Diclopro 150mg ID Pain Relief | 20 Tabs','أدوية','',10600,'https://cdn.chefaa.com/public/uploads/products/diclopro-150-mg-20-tabs-rypm-01720349677.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:35358');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31862','ديكلوبرو جل diclopro مسكن لآلام المفاصل والعضلات | 50 جم','Diclopro Gel 1% Pain Relief | 50gm','أدوية','',5200,'https://cdn.chefaa.com/public/uploads/products/diclopro-1gel-50mg-i1yg-01720349154.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31862');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26194','دايسينون 250مجم / 2مل | 3أمبولات','Dicynone 250mg / 2Ml | 3 Amp','أدوية','3 أمبول',4200,'https://cdn.chefaa.com/public/uploads/products/dicynone-250mg-2ml-3amp-eue8-01669514468.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26194');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26192','دايسينون 500 ملجم | 14قرص','Dicynone 500mg | 14 Tabs','أدوية','14 قرص',10200,'https://cdn.chefaa.com/public/uploads/products/dicynone-500mg-14tab-4qay-01669513769.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26192');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:38726','ديفلوكان 150مج | كبسولة','Diflucan 150mg | 1 Cap','أدوية','',11100,'https://cdn.chefaa.com/public/uploads/products/diflucan-150-new-price-beware-ywvp-01730891331.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:38726');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9007','ديفلوكان مضاد للفطريات 50مج | 7 كبسولات','Diflucan Antifungal 50mg | 7 Caps','أدوية','7 كبسولات',17900,'https://cdn.chefaa.com/public/uploads/products/diflucan-antifungal-50mg-7caps-aj6a-01720716367.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9007');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7773','دايجينورم فاتح للشهية | 120مل شراب','Digenorm Appetite Stimulant | 120ml Syrup','أدوية','',5500,'https://cdn.chefaa.com/public/uploads/products/digenorm-appetite-stimulant-120ml-syrup-rhvj-1641334905.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7773');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:37032','دايجستوزيم | 20 قرص','Digestozyme | 20 Tabs','أدوية','20 قرص',7500,'https://cdn.chefaa.com/public/uploads/products/digestozyme-20-digenorm-tablets-cewo-01727774603.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:37032');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25858','ديجليفلوز 10مجم | 30قرص','Diglifloz 10Mg | 30 Tabs','أدوية','30 قرص',31800,'https://cdn.chefaa.com/public/uploads/products/diglifloz-10mg-30tab-qdo1-01731323909.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25858');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29120','ديجليفلوز 5مج | 30 قرص','Diglifloz 5mg | 30 Tabs','أدوية','30 قرص',18300,'https://cdn.chefaa.com/public/uploads/products/diglifloz-5mg-30tablet-yvxj-01682463793.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29120');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:51404','ديجليفلوز بلس | 5/850مجم | 30قرص','Diglifloz Plus | 5/850mg | 30Tab','أدوية','30 قرص',15900,'https://cdn.chefaa.com/public/uploads/products/diglifloz-plus-5850mg-30fctab15hd-01734887173.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:51404');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25563','ديمرا باسط للعضلات 500مج\50مج | 20 قرص','Dimra Muscle Extensor 500mg\50mg | 20 Tabs','أدوية','20 قرص',7000,'https://cdn.chefaa.com/public/uploads/products/dimra-20-tab-qb9a-01668517109.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25563');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28133','ابي داينيترا | 5مجم | 30قرص تحت اللسان','Epi Dinitra | 5mg | 30sublingual tablets','أدوية','30 قرص',1600,'https://cdn.chefaa.com/public/uploads/products/dinitra-5mg-30sublingual-tablets-xaom-01765793251.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28133');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28134','دينيترا 10مج | 60 قرص','Dinitra 10mg | 60 Tabs','أدوية','60 قرص',1200,'https://cdn.chefaa.com/public/uploads/products/dinitra-10mg-60tab-pwsv-01673984203.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28134');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25478','ديبروساليك | لوشن | 30مل','Diprosalic | Lotion | 30ml','أدوية','',4300,'https://cdn.chefaa.com/public/uploads/products/diprosalic-lotion-30ml-qrhy-01687264429.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25478');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25481','ديبروساليك مرهم | 15جم','Diprosalic Oint | 15gm','أدوية','',2800,'https://cdn.chefaa.com/public/uploads/products/diprosalic-oint-15gm-rbdk-01668394595.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25481');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25024','ديبروزون كريم diprosone cream للوجه والمنطقة الحساسة | 10 جم','Diprosone | Cream0.05% | 10gm','أدوية','',2600,'https://cdn.chefaa.com/public/uploads/products/diprosone-cream-005-10gm-ffcx-01667716399.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25024');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26323','ديسبركام 20 مج | 10 أقراص','Dispercam 20mg | 10 Tabs','أدوية','10 أقراص',1800,'https://cdn.chefaa.com/public/uploads/products/dispercam-20mg-10-dispersible-tab-yfy5-01695108499.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26323');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24965','ديفاكوت ٥٠٠ للصرع والاضطراب الثنائى divakote | ٢٠ قرص','Divakote 500Mg | 20 Tab','أدوية','',10600,'https://cdn.chefaa.com/public/uploads/products/divakote-500mg-20-er-tab-jtsg-01670780694.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24965');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10403','ديفيدو مسكن للالم 75جم | 30 كبسولة','Divido Pain Reliever 75gm | 30 Caps','أدوية','30 كبسولة',14100,'https://cdn.chefaa.com/public/uploads/products/divido-pain-reliever-75g-30cap-xwjl-01720792365.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10403');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28509','ديفيتون - د 200 وحدة دولية / مل نقط بالفم | 10مل','Diviton - D 200 IU / ml Oral Drops | 10ml','أدوية','',6000,'https://cdn.chefaa.com/public/uploads/products/diviton-d-200-iu-ml-cholecalciferol-vitamin-d3-oral-drops-10-ml-ardo-01678018884.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28509');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25522','دوغماتيل فورت 200 ملجم | 10 أقراص','Dogmatil Forte 200 Mg | 10 Tabs','أدوية','10 أقراص',5100,'https://cdn.chefaa.com/public/uploads/products/dogmatil-fort-200-mg-10-tab-tmgy-01668432603.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25522');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9569','دوجماتيل لعلاج القاولون العصبي 50مج | 30 كبسولة','Dogmatil Irritable Bowel Syndrome 50mg | 30 Caps','أدوية','30 كبسولة',8100,'https://cdn.chefaa.com/public/uploads/products/dogmatil-irritable-bowel-syndrome-50mg-30cap-fpes-01720793831.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9569');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10059','دولسيل لعلاج ارتفاع السكر 2 مجم | 30 قرص','Dolcyl High Blood Sugar 2 mg | 30 Tab','أدوية','30 قرص',4800,'https://cdn.chefaa.com/public/uploads/products/dolcyl-high-blood-sugar-2mg-30tab-c5yb-01720794149.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10059');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10054','دولسيل لعلاج ارتفاع السكر 4مجم | 30 قرص','Dolcyl High Blood Sugar 4 mg | 30 Tab','أدوية','30 قرص',6900,'https://cdn.chefaa.com/public/uploads/products/dolcyl-high-blood-sugar-4mg-30tab-ftmc-01666711043.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10054');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:11997','مسكن دوليبران للحامل 1000 مجم فوار للصداع والألم والحمى | 8 أكياس','Doliprane Sachets Pain & Fever 1000mg Paracetamol | 8 Sachets','أدوية','8 أكياس',3600,'https://cdn.chefaa.com/public/uploads/products/doliprane-analgesic-and-pain-killer-paracetamol-orange-flavor-1000mg-8-sachets-5hun-11709033295.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:11997');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:51411','دولو دى شراب معلق | 60مل','Dolo – D Susp | 60ml','أدوية','',2500,'https://cdn.chefaa.com/public/uploads/products/dolod-60suspupyy-01734997143.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:51411');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:49059','دولو-دى بلس شراب احسن دواء للبرد والانفلونزا للاطفال بطعم الكريز | 115مل','Dolo-D Plus Oral Susp Cherry Flavour | 115ml','أدوية','',4100,'https://cdn.chefaa.com/public/uploads/products/dolo-d-oral-susp-115ml-dujeca9y-duoxc2oc-dumyutcv-01759349990.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:49059');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:580','دولو دى شراب احسن دواء للبرد والانفلونزا للاطفال | 115مل','Dolo-D Oral Susp | 115ml','أدوية','',3700,'https://cdn.chefaa.com/public/uploads/products/1622624328dolo-d-oral-susp-115ml-chefaapng','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:580');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5039','دولو-دى لاعراض الرشح ونزلات البرد | 20 قرص','Dolo-D To Treat Colds and Flu | 20 Tabs','أدوية','20 قرص',2500,'https://cdn.chefaa.com/public/uploads/products/dolo-d-tablet-01720794496.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5039');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:47969','دونازيبين 14 / 10مجم | 20 كبسولة','Donazepine 14mg/10mg | 20 Caps','أدوية','20 كبسولة',22000,'https://cdn.chefaa.com/public/uploads/products/donazepine-14-mg10-mg-20-capsules-w3vf-01727003564.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:47969');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28343','دونازيل 5مج | 30 قرص','Donazil 5mg | 30 Tabs','أدوية','30 قرص',14400,'https://cdn.chefaa.com/public/uploads/products/donazil-5-mg-30-tablets-73h2-01678137092.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28343');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25344','دونهيمر 5مجم | 30 قرص','Donhimer 5mg | 30 Tabs','أدوية','30 قرص',19500,'https://cdn.chefaa.com/public/uploads/products/donhimer-5-mg-30-tab-wzjk-01668181648.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25344');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25360','دورميفال | 20 كبسولة','Dormival | 20 Caps','أدوية','20 كبسولة',3000,'https://cdn.chefaa.com/public/uploads/products/dormival-20-cap-zlxu-01668184641.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25360');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10240','دوروفين لعلاج التهاب وخشونة المفاصل | 30 كبسولة','Dorofen Inflammation and Roughness of The Joints | 30 Caps','أدوية','30 كبسولة',15300,'https://cdn.chefaa.com/public/uploads/products/dorofen-inflammation-and-roughness-of-the-joints-30cap-slsr-01720796523.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10240');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9738','دوزين | لعلاج تضخم البروستاتا 1مج | 20 قرص','Dosin | BPH 1mg | 20 Tabs','أدوية','20 قرص',2200,'https://cdn.chefaa.com/public/uploads/products/dozin-bph-1mg-20tab-avup-01720796930.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9738');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:51467','داونوبرازول | 40مجم | 14كبسولة','Downoprazol | 40mg | 14Cap','أدوية','14 كبسولة',9600,'https://cdn.chefaa.com/public/uploads/products/downoprazol-401100mg-14-capsi9ce-01732643889.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:51467');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24674','داونوبرازول 20مجم | 14 كبسولة','Downoprazol 20mg | 14 Caps','أدوية','14 كبسولة',7400,'https://cdn.chefaa.com/public/uploads/products/downoprazol-20-mg-1100-mg-14-cap-pibk-01667214448.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24674');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29134','داونوبرازول 40/1680جم | 7 أكياس','Downoprazol 40/1680mg | 7 Sachets','أدوية','7 أكياس',4200,'https://cdn.chefaa.com/public/uploads/products/downoprazol-powder-401680mg-7sachet-uhdu-01682468033.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29134');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:37765','داونوبرازول 20مج | 7 اكياس','Downoprazole 20mg | 7 Sachets','أدوية','7 اكياس',3500,'https://cdn.chefaa.com/public/uploads/products/downoprazole-20-mg-7-sachets-mgw4-01722431466.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:37765');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26277','داونستيرولين 10/20مج | 28قرص','Downsterolin 10/20mg | 28Tabs','أدوية','28 قرص',12200,'https://cdn.chefaa.com/public/uploads/products/downsterolin-10-20mg-28tab-shrt-01720889644.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26277');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25085','دوكسيبروكت مرهم | 30جم','Doxiproct Oint | 30gm','أدوية','',2650,'https://cdn.chefaa.com/public/uploads/products/doxiproct-oint-30gm-bez0-01667802854.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25085');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29135','دوكسيبروكت بلس مرهم للبواسير | 30جم','Doxiproct Plus Ointment for Hemorrhoidal | 30gm','أدوية','',4000,'https://cdn.chefaa.com/public/uploads/products/doxiproct-plus-ointment-30-gm-xsvn-01682468177.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29135');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24493','دوكسيرازول | 30مج | 14 كبسولة','Doxirazol | 30mg | 14 Caps','أدوية','14 كبسولة',6500,'https://cdn.chefaa.com/public/uploads/products/doxirazol-30-mg-14-cap-8o3q-01674465690.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24493');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10979','برشام دكسيوم 500 doxium للبواسير والدوالى | 30 كبسولة','Doxium Hemorrhoids and Blood Flow Problems 500gm | 30 Caps','أدوية','30 كبسولة',36500,'https://cdn.chefaa.com/public/uploads/products/doxium-hemorrhoids-and-blood-flow-problems-500g-30cap-budq-01720889695.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10979');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:32500','دوكسيكوست | 50 ملغ | 30 قرص','Doxycost | 50 mg | 30 Tablet','أدوية','30 قرص',5100,'https://cdn.chefaa.com/public/uploads/products/doxycost-50mg-30cap-whqa-01697473181.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:32500');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8002','دوكسى كوست لعلاج حب الشباب 200مج | 10 اقراص','Doxycost Acne 200mg | 10 Tabs','أدوية','10 اقراص',4300,'https://cdn.chefaa.com/public/uploads/products/doxycost-acne-200mg-10tab-hhl1-01720889773.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8002');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28132','دوكسيدوكس | 100مجم | 10كبسولات','Doxydox | 100mg | 10Cap','أدوية','10 كبسولات',1500,'https://cdn.chefaa.com/public/uploads/products/doxydox-100mg-10cap-poqe-01720889842.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28132');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24278','درامينكس 50 مجم | 20 قرص','Dramenex 50 mg | 20 tablets','أدوية','20 قرص',2800,'https://cdn.chefaa.com/public/uploads/products/dramenex-50-mg-20-tab-k8wv-01666557604.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24278');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:32630','حبوب دروسباديول | 21 قرص','Drospadiol | 0.03/3mg | 21 tabs','أدوية','21 قرص',6650,'https://cdn.chefaa.com/public/uploads/products/drospadiol-0033ml-21-tabs-iwct-01698238148.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:32630');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:33754','دروسبينيتا drospinetta حبوب منع الحمل 4 مجم | 28 قرص','Drospinetta 4mg | 28 Tabs','أدوية','28 قرص',11200,'https://cdn.chefaa.com/public/uploads/products/drospinetta-4-mg-28-tabs-i3ct-01722442874.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:33754');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25394','دولوكسبرين 30مجم | 28 كبسولة','Duloxeprin 30mg | 28 Caps','أدوية','28 كبسولة',18000,'https://cdn.chefaa.com/public/uploads/products/duloxeprin-30-mg-28-cap-e4yf-01722439356.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25394');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:55160','ديوتراف محلول للعين | 2.5مل','Duotrav Opthalmic Solution | 2.5ml','أدوية','',12000,'https://cdn.chefaa.com/public/uploads/products/duotrav-opthalmic-solution-25mldoub-01735298617.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:55160');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5050','ملين دوفلاك شراب للامساك duphalac syrup | ٢٠٠ مل','Duphalac Syrup Laxative | 200ml','أدوية','',14300,'https://cdn.chefaa.com/public/uploads/products/duphalac-syrup-01720893370.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5050');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9904','دوفاستون لتثبيت الحمل 10مج | 60 قرص','Duphaston Stabilize Pregnancy 10mg | 60 Tabs','أدوية','60 قرص',46200,'https://cdn.chefaa.com/public/uploads/products/duphaston-stabilize-pregnancy-10mg-60tab-irb6-01720893490.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9904');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27705','ديورازاك اسبوعيا 90مج | 4 كبسولات','Durazac Weekly 90mg | 4 Caps','أدوية','4 كبسولات',4800,'https://cdn.chefaa.com/public/uploads/products/durazac-weekly-90-mg-4-delayed-release-capsules-poqb-01722441698.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27705');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24157','دوسباتالين ريتارد | 200مجم | 30 كبسولة','Duspatalin Retard | 200mg | 30 Caps','أدوية','30 كبسولة',13800,'https://cdn.chefaa.com/public/uploads/products/duspatalin-retard-200-mg-30-cap-85pe-01710925991.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24157');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2767','اكتونكس | بخاخ لانسداد الأنف والزكام | للكبار','Ectonex | Adult | Nasal Spray','أدوية','',37000,'https://cdn.chefaa.com/public/uploads/products/1631182868ectonex-adult-nasal-sprayjpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2767');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2768','اكتونكس بخاخ لانسداد الأنف والزكام للأطفال | 20مل','Ectonex for Kids Nasal Spray | 20ml','أدوية','',37000,'https://cdn.chefaa.com/public/uploads/products/1631182661ectonex-kids-nasal-sprayjpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2768');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24843','افيميو قطرات للعين | 10مل','Efemyo Eye Drops | 10ml','أدوية','',4400,'https://cdn.chefaa.com/public/uploads/products/efemyo-eye-drops-10-ml-ijvs-01667393153.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24843');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31507','دواء ايفيجاد 75 مضاد للاكتئاب سريع المفعول | 14 كبسولة','Effegad | 75mg | 14 Caps','أدوية','14 كبسولة',7600,'https://cdn.chefaa.com/public/uploads/products/effegad-er-75-mg-dean-01708607876.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31507');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:36235','ايجيكيوسات بلس | 30 قرص','Egycusate Plus | 30 Tabs','أدوية','30 قرص',4800,'https://cdn.chefaa.com/public/uploads/products/egycusate-plus-tablets-vbar-01727695830.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:36235');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:55193','إلباليرج | شراب معلق | 100مل','Elballerge | Oral Suspension Syrup | 100ml','أدوية','',3300,'https://cdn.chefaa.com/public/uploads/products/elballerge-30mg5ml-susp-100mlv3av-01734911886.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:55193');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25716','إليكا - إم كريم جمجوم فارما | 30جم','Elica M Cream (Jamjoom Pharma) | 30gm','أدوية','',5200,'https://cdn.chefaa.com/public/uploads/products/elica-m-cream-30gm-r7kl-01761145385.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25716');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:51571','اليكا-ام كريم 2% | 30جم','Elica-M Cream 2% | 30gm','أدوية','',5200,'https://cdn.chefaa.com/public/uploads/products/elicam-cream-with-mometasone-furoate-miconazole-nitratebrs3-01746755809.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:51571');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:48058','اليديل | كريم | 1% | 15 جم','Elidel | Cream | 1% | 15gm','أدوية','',30500,'https://cdn.chefaa.com/public/uploads/products/elidel-1-cream-15mg-espv-01724751282.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:48058');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10620','ايليكويس | مضاد لتجلط الدم 5مج | 20 قرص','Eliquis | Anticoagulant 5mg | 20 Tabs','أدوية','20 قرص',53200,'https://cdn.chefaa.com/public/uploads/products/eliquis-anticoagulant-5mg-20tab-rh8o-01720949218.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10620');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31513','اليكسوزوليد | 600 ملجم | 10 قرص','Elixozolid | 600Mg | 10 Tablet','أدوية','10 قرص',16600,'https://cdn.chefaa.com/public/uploads/products/elixozolid-600mg-10-fc-tablets-3fil-01693406482.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31513');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25950','الوندا أقراص لتنشيف اللبن والفطام elonda | ٢ قرص','Elonda 0.5mg | 2 Tabs','أدوية','',12500,'https://cdn.chefaa.com/public/uploads/products/elonda-05mg-2tab-hpfu-01721554376.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25950');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26047','التروكسين | 50مكجم | 100 قرص','Eltroxin | 50mcg | 100 Tabs','أدوية','100 قرص',81000,'https://cdn.chefaa.com/public/uploads/products/eltroxin-50mcg-100tab-0oqc-01672673851.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26047');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24363','اميتركس اقراص للغثيان والقيء emetrex | ٢٠ قرص','Emetrex | 20 Tabs','أدوية','',4400,'https://cdn.chefaa.com/public/uploads/products/emetrex-20-tab-nxgz-01666694853.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24363');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31514','ايمو سوفت كريم مرطب للبشرة الجافة | 15جم','Emo Soft Moisturizing Cream for Dry Skin | 15gm','أدوية','',4000,'https://cdn.chefaa.com/public/uploads/products/emo-soft-15-gm-cream-t1u5-01720951793.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31514');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1900','ايمو سوفت كريم مرطب للبشرة الجافة | 30جم','Emo Soft Moisturizing Cream for Dry Skin | 30gm','أدوية','',6000,'https://cdn.chefaa.com/public/uploads/products/emo-soft-cream-30-gm-01720951958.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1900');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8410','ايموكس مضاد حيوي 500مج | 16 كبسولة','E-Mox Antibiotic 500mg | 16 Caps','أدوية','16 كبسولة',4000,'https://cdn.chefaa.com/public/uploads/products/e-mox-antibiotic-500mg-16caps-jgjf-11670848352.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8410');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25777','إيمباكوزا 10مجم | 30قرص','Empacoza 10Mg | 30 Tabs','أدوية','30 قرص',24000,'https://cdn.chefaa.com/public/uploads/products/empacoza-10mg-30tab-h4fn-01668862534.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25777');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25683','ايمباكوزا 25مج | 30 قرص','Empacoza 25mg | 30 Tabs','أدوية','30 قرص',24000,'https://cdn.chefaa.com/public/uploads/products/empacoza-25mg-30tab-sxhc-11695281393.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25683');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24644','انريتش نقط 50مجم/مل | 30مل','Enrich Drops 50mg/ml | 30ml','أدوية','',4000,'https://cdn.chefaa.com/public/uploads/products/انريتش-شراب-30-مل-m0ub-01670767184.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24644');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31517','إنريتش شراب | 100مل','Enrich Syp | 100ml','أدوية','',3400,'https://cdn.chefaa.com/public/uploads/products/enrich-10-mg-ml-syrup-100-ml-mwpo-01720957245.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31517');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:30383','امبولات انتروجرمينا للكبار والاطفال بروبيوتيك للقولون 4 مليار/5 مل enterogermina susp | ١٠ امبول','Enterogermina Probiotics 4 Billion/5ml Oral Suspension Restore Normal Gut Flora balance | 10 Vials','أدوية','',26000,'https://cdn.chefaa.com/public/uploads/products/enterogermina-oral-suspension-4-billion-5-ml-oral-10-vials-f9yk-11742216138.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:30383');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7287','ابيكوجيل مضاد للحموضه والانتفاخ | 180مل شراب','Epicogel Antacid and Anti Bloating | 180ml Susp','أدوية','',4800,'https://cdn.chefaa.com/public/uploads/products/epicogel-180ml-susp-tbbz-1641151977.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7287');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:49126','ابيكومب | كريم | 15جم','Epicomb | Topical cream | 15gm','أدوية','',1400,'https://cdn.chefaa.com/public/uploads/products/epicomb-topical-cream-15gm-z6zc-01729465446.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:49126');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25305','ابيكوفيللين اسيفيللين بيبرازين شراب موسع للشعب الهوائية | 125مل','Epicophylline Acefylline Piperazine Bronchodilator Susp | 125ml','أدوية','',2200,'https://cdn.chefaa.com/public/uploads/products/epicophylline-125-mg-5-ml-syrup-125-ml-ug0c-01720959780.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25305');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31519','ايكوبريد 20مجم | 20 قرص','Epicopred 20mg | 20 Tabs','أدوية','20 قرص',10400,'https://cdn.chefaa.com/public/uploads/products/epicopred-20-mg-20t-rles-01708242508.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31519');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24973','إيبيكوبريد 5مجم | 30 قرص','Epicopred 5mg | 30 Tabs','أدوية','30 قرص',6900,'https://cdn.chefaa.com/public/uploads/products/epicopred-5-mg-30-orodispersible-tabs-ic5a-01670781890.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24973');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27428','ابيكروم 4٪ قطرة للعين | 10 مل','Epicrom 4% Eye Drops | 10 Ml','أدوية','',1450,'https://cdn.chefaa.com/public/uploads/products/epicrom-4-e-drops-10-ml-5kna-01720960214.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27428');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26324','ايبيديرم كريم مهدئ | 50 جرام','Epiderm Soothing Cream | 50 Gm','أدوية','',7000,'https://cdn.chefaa.com/public/uploads/products/epiderm-soothing-cream-50-gm-dyxk-01720960263.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26324');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25565','ابيفاسى | 5000 وحدة دولية (1 + 1) امبول','Epifasi | 5000 I.U. ( 1 + 1 ) AMP','أدوية','',50000,'https://cdn.chefaa.com/public/uploads/products/epifasi-5000-iu-1-1-amp-mvkt-01668517303.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25565');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:305','ابيفيناك قطرة للعين للالتهابات | 5مل','Epifenac Anti-Inflammatory Eye Drops 1mg/ml | 5ml','أدوية','',2000,'https://cdn.chefaa.com/public/uploads/products/epifenac-eye-drops-5-ml-01720960972.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:305');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5003','ابيماج | مسحوق فوار | 12 كيس','Epimag Effervescent Powder | 12 Sachets','أدوية','12 كيس',2600,'https://cdn.chefaa.com/public/uploads/products/epimag-12-sachet-01720965001.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5003');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31521','ابيميرافلو | 75 ملغ | 10 كبسولات','Epimiraflu | 75 mg | 10 Capsules','أدوية','10 كبسولات',14000,'https://cdn.chefaa.com/public/uploads/products/epimiraflu-75mg-10capsule-61gl-01693410532.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31521');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26219','إبيروفاستين 10مج | 7أقراص','Epirovastin 10mg | 7 Tabs','أدوية','7 أقراص',5600,'https://cdn.chefaa.com/public/uploads/products/epirovastin-10mg-7tab-2hck-01720966269.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26219');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26413','إيبويتين 4000 وحدة دولية / مل لعلاج فقر الدم | 1 فيال','Epoetin 4000 I.U/ml | 1vial','أدوية','1 فيال',19600,'https://cdn.chefaa.com/public/uploads/products/epoetin-4000-iuml-vial-rkeh-01670848099.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26413');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10717','ايرالونير علاج الضغط المرتفع 25مج | 20 قرص','Eraloner High Pressure 25mg | 20 Tabs','أدوية','20 قرص',13600,'https://cdn.chefaa.com/public/uploads/products/eraloner-high-pressure-25mg-20tab-4q2q-01721127648.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10717');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10735','ايراستابكس كو لعلاج ارتفاع ضغط الدم 20/5مج | 30 قرص','Erastapex CO High Blood Pressure 20/5mg | 30 Tabs','أدوية','30 قرص',11400,'https://cdn.chefaa.com/public/uploads/products/erastapex-co-high-blood-pressure-20mg5mg-30tab-f4yh-01721127860.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10735');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10736','ايراستابكس كو لعلاج ارتفاع ضغط الدم 40/10مج | 30 قرص','Erastapex CO High Blood Pressure 40/10mg | 30 Tabs','أدوية','30 قرص',16500,'https://cdn.chefaa.com/public/uploads/products/erastapex-co-high-blood-pressure-40mg10mg-30tab-ltc2-01721129468.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10736');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10715','ايراستابكس كو لعلاج ارتفاع ضغط الدم 40/5مج | 30 قرص','Erastapex CO High Blood Pressure 40/5mg | 30 Tabs','أدوية','30 قرص',14400,'https://cdn.chefaa.com/public/uploads/products/erastapex-co-high-blood-pressure-40mg5mg-30tab-7jqc-01721128248.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10715');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10811','ايراستابكس علاج سريع لإرتفاع ضغط الدم 20مج | 30 قرص','Erastapex High Blood Pressure 20mg | 30 Tabs','أدوية','30 قرص',7500,'https://cdn.chefaa.com/public/uploads/products/erastapex-high-blood-pressure-20g-30tab-or5g-01721130154.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10811');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10818','ايراستابكس علاج سريع لإرتفاع ضغط الدم 40مج | 30 قرص','Erastapex High Blood Pressure 40mg | 30 Tabs','أدوية','30 قرص',9600,'https://cdn.chefaa.com/public/uploads/products/erastapex-high-blood-pressure-40g-30tab-1phh-01721130678.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10818');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10882','ايراستابكس بلس | لعلاج ضغط الدم 40/12.5مج | 30 قرص','Erastapex Plus | Blood Pressure 40/12.5mg | 30 Tabs','أدوية','30 قرص',9600,'https://cdn.chefaa.com/public/uploads/products/erastapex-plus-blood-pressure-40-125g-30tab-vnxr-01721131078.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10882');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31523','إيراستابكس بلس 20/12.5مجم | 30 قرص','Erastapex Plus 20/12.5mg | 30 Tabs','أدوية','30 قرص',7800,'https://cdn.chefaa.com/public/uploads/products/erastapex-plus-20-mg-12-5-mg-30-tab-gxbs-01693412452.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31523');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31524','إيراستابيكس تريو 40/5/12.5مجم | 30 قرص','Erastapex Trio 40/5/12.5mg | 30 Tabs','أدوية','30 قرص',14400,'https://cdn.chefaa.com/public/uploads/products/erastapex-trio-405125mg-30-fpjo-01721131542.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31524');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10688','اراستابكس تريو لعلاج ارتفاع ضغط الدم 20/5/12.5مج | 30 قرص','Erastapex Trio High Blood Pressure 20/5/12.5mg | 30 Tabs','أدوية','30 قرص',11400,'https://cdn.chefaa.com/public/uploads/products/erastapex-trio-high-blood-pressure-20mg-5mg12-5mg-30tab-6wd9-01721132083.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10688');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10707','ايراستابكس تريو لعلاج ارتفاع ضغط الدم 40/10/25مج | 30 قرص','Erastapex Trio High Blood Pressure 40/10/25mg | 30 Tabs','أدوية','30 قرص',16200,'https://cdn.chefaa.com/public/uploads/products/erastapex-trio-high-blood-pressure-40mg10mg-25mg-30tab-qd2a-01721133127.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10707');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4908','اريك 100 مجم حبوب لتقوية الانتصاب | 12 قرص','Erec | Sexual Problems | 100mg | 12 Tabs','أدوية','12 قرص',14400,'https://cdn.chefaa.com/public/uploads/products/erec-100-mg-12-tabs-01721404178.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4908');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9682','إيزليزيبين مضاد للاختلاج 400مج | 20 قرص','Eslizepine Anticonvulsant 400mg | 20 Tabs','أدوية','20 قرص',34200,'https://cdn.chefaa.com/public/uploads/products/eslizepine-anticonvulsant-400mg-20tab-h7sv-01666102065.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9682');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9696','إسليزيبين مضاد للاختلاج 800مج | 20 قرص','Eslizepine Anticonvulsant 800mg | 20 Tabs','أدوية','20 قرص',58800,'https://cdn.chefaa.com/public/uploads/products/eslizepine-anticonvulsant-800mg-20tab-05bb-01721404679.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9696');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24500','ازموراب 40 esmorap دواء للحموضة والحرقان | ١٤ كبسولة','Esmorap 40mg | 14 Caps','أدوية','',7200,'https://cdn.chefaa.com/public/uploads/products/esmorap-40-mg-14-cap-ymq4-01666793992.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24500');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31529','إيزوميبرازول 40مجم | 20 قرص','Esomeprazole 40mg | 20 Tabs','أدوية','20 قرص',11600,'https://cdn.chefaa.com/public/uploads/products/esomeprazole-eva-pharma-40mg-20tab-ijnv-01693474329.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31529');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26494','إستيروماب 10ملجم | 30 قرص','Estero-map 10mg | 30 Tabs','أدوية','30 قرص',13200,'https://cdn.chefaa.com/public/uploads/products/estero-map-10mg-20tab-9gto-01721404984.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26494');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25414','إستكان 20مجم | 14 قرص','Estikan 20mg | 14 Tabs','أدوية','14 قرص',10600,'https://cdn.chefaa.com/public/uploads/products/estikan-20-mg-14-tab-6oez-01740907643.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25414');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:140','اقراص اوكاربون بالفحم للقولون العصبي eucarbon tab | ٣٠ قرص','Eucarbon For Colon | 30 Tabs','أدوية','',13500,'https://cdn.chefaa.com/public/uploads/products/eucarbon-30-tab-01721405589.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:140');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25069','إيموفيت كريم 0.05٪ | 15جم','Eumovate Cream 0.05% | 15gm','أدوية','',1275,'https://cdn.chefaa.com/public/uploads/products/eumovate-cream-005-15gm-ddxi-01667791276.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25069');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:33696','ايفانيوتريم 8/90مج | 120 قرص','Evaneotrim 8/90mg | 120 Tabs','أدوية','120 قرص',159800,'https://cdn.chefaa.com/public/uploads/products/evaneotrim-120-ext-fc-tabs-j4pj-01721290419.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:33696');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:571','ايفاستين شراب للاطفال للحساسية evastine syrup | ١٠٠ مل','Evastine 5mg/5ml Syrup | 100ml','أدوية','',2800,'https://cdn.chefaa.com/public/uploads/products/evastine-5mg-5ml-syrup-100ml-01721494672.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:571');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9436','ايفاستين مضاد للحساسية للاطفال 10مج | 20 قرص','Evastine Anti-Allergic Children 10mg | 20 Tabs','أدوية','20 قرص',5400,'https://cdn.chefaa.com/public/uploads/products/evastine-antihistamines-children-10mg-20tab-0cfn-01721494755.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9436');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26058','إكساميد 10مج | 30قرص','Examide 10mg | 30 Tabs','أدوية','30 قرص',11700,'https://cdn.chefaa.com/public/uploads/products/examide-10mg-30tab-w2wn-01669258339.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26058');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10686','اكسامايد لعلاج ارتفاع ضغط الدم 20مج | 20 قرص','Examide High Blood Pressure 20mg | 20 Tabs','أدوية','20 قرص',10600,'https://cdn.chefaa.com/public/uploads/products/examide-high-blood-pressure-20mg-20tab-w5oq-01721497085.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10686');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10750','اكسفورج | لعلاج إرتفاع ضغط الدم 5\160مج | 14 قرص','Exforge | High Blood Pressure 5/160mg | 14 Tabs','أدوية','14 قرص',21800,'https://cdn.chefaa.com/public/uploads/products/exforge-high-blood-pressure-5-160g-14tab-9aot-01721497541.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10750');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10738','اكسفورج لعلاج إرتفاع ضغط الدم 10\160مج | 14 قرص','Exforge High Blood Pressure 10/160mg | 14 Tabs','أدوية','14 قرص',21800,'https://cdn.chefaa.com/public/uploads/products/exforge-high-blood-pressure-10160g-14tab-7hmu-01721497684.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10738');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28298','اكسوزيريليك | 500مج | 20 قرص','Exosirylic | 500mg | 20 Tabs','أدوية','20 قرص',19400,'https://cdn.chefaa.com/public/uploads/products/exosirylic-500-mg-20-tabs-jkj2-01728154137.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28298');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5100','اكستروما كريم دي إن إيه للكدمات والتورمات | 25جم','Extrauma DNA Cream | 25mg','أدوية','',2800,'https://cdn.chefaa.com/public/uploads/products/extrauma-forte-dna280-i-ucream-25mg-01721497782.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5100');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5102','اكستروما فورت جيل للكدمات والتورم والتجلطات | 25جم','Extrauma Forte DNA 420 I.U. Gel | 25mg','أدوية','',4100,'https://cdn.chefaa.com/public/uploads/products/1628513777extrauma-forte-dna-420-iu-gel-25mg-chefaajpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5102');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5101','اكستروما فورت جيل للكدمات والتورم extrauma gel | ٤٠ جم','Extrauma Forte DNA 420 I.U. Gel | 40mg','أدوية','',5800,'https://cdn.chefaa.com/public/uploads/products/1628514322extrauma-forte-dna-420-iu-gel-40mg-chefaajpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5101');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10664','ايزاكارد مضاد للتجلط 75مج | 30 قرص','Ezacard Anticoagulant 75mg | 30 Tabs','أدوية','30 قرص',5100,'https://cdn.chefaa.com/public/uploads/products/ezacard-anticoagulant-75mg-30tab-h21g-01721498017.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10664');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10951','ايزابريل | لعلاج حالات ارتفاع ضغط الدم 10مج | 20 قرص','Ezapril | High Blood Pressure 10mg | 20 Tabs','أدوية','20 قرص',2500,'https://cdn.chefaa.com/public/uploads/products/ezapril-high-blood-pressure-10mg-20tab-0uld-01721498122.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10951');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:44694','ايزابريل لعلاج حالات ارتفاع ضغط الدم 20مج | 30 قرص','Ezapril High Blood Pressure 20mg | 30 Tabs','أدوية','30 قرص',6900,'https://cdn.chefaa.com/public/uploads/products/ezapril-high-blood-pressure-20mg-20tab-ncfn-du5szpe9-durymzyg-01721566720.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:44694');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24502','ايزوجاست 40مجم | 14 كبسولة','Ezogast 40mg | 14 Caps','أدوية','14 كبسولة',16000,'https://cdn.chefaa.com/public/uploads/products/ezogast-40-mg-14-cap-zxpg-01737681436.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24502');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25077','فاكتو | 8لبوس','Faktu | 8Supp','أدوية','8 لبوس',7200,'https://cdn.chefaa.com/public/uploads/products/faktu-8supp-khgl-01667798054.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25077');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27943','فاموتاك 20مجم | 20 قرص','Famotak 20mg | 20 Tabs','أدوية','20 قرص',2800,'https://cdn.chefaa.com/public/uploads/products/famotak-20mg-20tab-7chn-01721634774.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27943');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24720','فاموتاك 40 ملجم | 20 قرص','Famotak 40 Mg | 20Tabs','أدوية','20 قرص',4200,'https://cdn.chefaa.com/public/uploads/products/famotak-40-mg-20-tab-vbty-01667230274.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24720');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29622','فاموتين | 40مجم | 20قرص','Famotin | 40Mg | 20Tab','أدوية','20 قرص',4100,'https://cdn.chefaa.com/public/uploads/products/famotin-40mg-20tab-dn1c-01683577709.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29622');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25878','فاركوسين كريم مضاد حيوي | 20 جم','Farcocin 0.1% | Cream | 20gm','أدوية','',2300,'https://cdn.chefaa.com/public/uploads/products/farcocin-01-cream-20gm-dgqr-01668998339.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25878');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25275','فاركولين 0.121جم | 20مل','Farcolin 0.121gm | 20ml','أدوية','',3700,'https://cdn.chefaa.com/public/uploads/products/farcolin-resp-solution-20-ml-zjnn-01668014581.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25275');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25811','فارماكتيف سيلفر سبراي مزيل الالم | 125مل','Farmactive Silver Pain Releif Spray | 125ml','أدوية','',84900,'https://cdn.chefaa.com/public/uploads/products/farmactive-silver-spray-125ml-q76c-01675254880.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25811');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:47437','فاست فريز | بخاخ بالمغنيسيوم | 150 مل','Fast Freeze | Magnesium Spray | 150 ml','أدوية','',25000,'https://cdn.chefaa.com/public/uploads/products/fast-freeze-massage-spray-150ml-7hxj-du8ofrqb-01726401519.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:47437');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31554','فاست فريز | بخاخ | 150 مل','Fast Freeze | Spray | 150 ml','أدوية','',25000,'https://cdn.chefaa.com/public/uploads/products/fast-freeze-massage-spray-150ml-7hxj-01721636408.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31554');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24677','فاست كيور 20مجم كبسولات لحموضة وقرح المعدة | 14 كبسولة','Fastcure 20mg | 14 Caps','أدوية','14 كبسولة',5600,'https://cdn.chefaa.com/public/uploads/products/fastcure-20-mg-14-cap-3mwq-01667215072.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24677');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24511','فاست كيور 40 fastcure للمعده للحموضة والحرقان | 14 كبسولة','Fastcure 40mg | 14 Caps','أدوية','14 كبسولة',8400,'https://cdn.chefaa.com/public/uploads/products/fastcure-40-mg-14-cap-vn4n-01690200715.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24511');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29617','فاستل 180 اقراص للحساسية fastel 180 mg | ٢٠ قرص','Fastel 180mg | 20 Tabs','أدوية','180 اقراص',8400,'https://cdn.chefaa.com/public/uploads/products/fastel-180mg-20tab-gvw1-01752574345.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29617');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9504','فاستيل لعلاج الحساسية 30مجم/5مل | 110مل شراب','Fastel Allergies 30mg/5ml | 110ml Susp','أدوية','',2200,'https://cdn.chefaa.com/public/uploads/products/fastel-allergies-30mg5ml-110ml-susp-dp4i-01736862120.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9504');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10393','فاستر جيل لعلاج آلام العظام | 80جم','Faster Gel Bone Pain | 80gm','أدوية','',5900,'https://cdn.chefaa.com/public/uploads/products/faster-bone-pain-80g-gel-7ysw-01721636618.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10393');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:37988','فافرين 50مج | 60 قرص','Faverin 50mg | 60 Tabs','أدوية','60 قرص',26200,'https://cdn.chefaa.com/public/uploads/products/faverin-50-mg-60-tablets-hzc1-01730184601.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:37988');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7286','فوار فروت للحامل للحموضة والقولون والانتفاخ fawar fruit | ٦ أكياس','Fawar Fruit | 6 Effervescent Sachets','أدوية','',2400,'https://cdn.chefaa.com/public/uploads/products/fawar-fruit-6effervescent-sachets-o1kw-01721637019.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7286');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:55375','فبيوريك | 80مجم | 30قرص','Feburic | 80mg | 30tab','أدوية','30 قرص',13950,'https://cdn.chefaa.com/public/uploads/products/feburic-80mg-febuxostat-30-tablets5uj8-01735584227.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:55375');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:51778','فلدين | 20مجم | 10كبسولات','Feldene | 20mg | 10cap','أدوية','10 كبسولات',4150,'https://cdn.chefaa.com/public/uploads/products/feldene-20mg-capbwil-01734903040.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:51778');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:22230','فلدين 20مجم أقراص قابلة للذوبان | 10قرص','Feldene 20mg Dispersable Tablet | 10Tab','أدوية','10 قرص',4250,'https://cdn.chefaa.com/public/uploads/products/feldene-20mg-dispersable-tablet-10pcs-agzw-01721637305.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:22230');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10445','فلدين لعلاج آلام العضلات 20مج/1مل | 6 امبولات','Feldene Muscle Pain 20mg/1ml | 6 Amp','أدوية','6 امبول',9000,'https://cdn.chefaa.com/public/uploads/products/feldene-muscle-pain-20mg1ml-6amp-on1x-01721637365.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10445');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27702','فيمابنت 2.5مج | 14 قرص','Femapent 2.5mg | 14 Tabs','أدوية','14 قرص',22800,'https://cdn.chefaa.com/public/uploads/products/femapent-25-mg-14-caps-byr4-01721637507.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27702');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9748','فيموجيسال لمنع الحمل | 21 قرص','Femogesal Contraceptive | 21 Tabs','أدوية','21 قرص',7600,'https://cdn.chefaa.com/public/uploads/products/femogesal-contraceptive-21tab-kvkb-01666259109.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9748');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26593','فينيستيل | نقط بالفم | 15مل','Fenistil | oral drops | 15ml','أدوية','',3400,'https://cdn.chefaa.com/public/uploads/products/fenistil-oral-drops-9jqv-01723109986.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26593');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:51788','فاين ديرم | كريم شرجي | 50جم','Fine Derm | 0.2% Cream | 50gm','أدوية','',10500,'https://cdn.chefaa.com/public/uploads/products/fine-derm-02-glyceryl-trinitrate-creamrkci-01735739155.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:51788');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:51798','فيتمارت | كريم للقدم | 50جم','Fitamart | Foot Cream | 50gm','أدوية','',9000,'https://cdn.chefaa.com/public/uploads/products/fitamart-foot-cream-50-gms3v0-01735822753.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:51798');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24632','فيتو كريم للحروق والجروح وبعد الليزر | 32 جرام','Fito | Cream for burns | 32gm','أدوية','',19900,'https://cdn.chefaa.com/public/uploads/products/fito-cream-for-burns-32gm-fevd-01667202458.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24632');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24250','فلادازول 500 مجم | 4 أقراص','Fladazole 500 Mg | 4 tablet','أدوية','4 أقراص',2600,'https://cdn.chefaa.com/public/uploads/products/fladazole-500-mg-4-tab-9by8-01666520439.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24250');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7296','فلاجيلات فورت مضاد حيوي | 100مل شراب','Flagellat Forte Antibiotic | 100ml Susp','أدوية','',3200,'https://cdn.chefaa.com/public/uploads/products/flagellat-forte-100m-susp-vtrk-01721656227.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7296');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5131','فلاجيل شراب للاطفال مطهر معوي 125جم | 100مل','Flagyl Syrup Intestinal Disinfectant 125mg | 100ml','أدوية','',2600,'https://cdn.chefaa.com/public/uploads/products/flagyl-syrup-125-mg-01721720357.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5131');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10368','فلاش أكت خافض للحرارة 50مل | 9 اكياس','Flash Act Antipyretic 50ml | 9 Sachets','أدوية','9 اكياس',3000,'https://cdn.chefaa.com/public/uploads/products/flash-act-antipyretic-50ml-9sach-dxb1-01736862085.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10368');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7284','فلاتيديل أقراص للقولون والغازات | 30 قرص للمضغ','Flatidyl for Bloating | 30 Chewable Tabs','أدوية','30 قرص',5400,'https://cdn.chefaa.com/public/uploads/products/flatidyl-40mg-30chewable-tabs-mmhq-1641152602.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7284');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9803','فلازاكور لعلاج الإلتهابات 6مج | 10 اقراص','Flazacor To Treat Infections 6mg | 10 Tabs','أدوية','10 اقراص',3800,'https://cdn.chefaa.com/public/uploads/products/flazacor-to-treat-infections-6mg-10tab-ykdf-01721720771.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9803');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5471','فليبوتون للبواسير 3مل | 3 أمبول','Fleboton for Hemorrhoids 3ml | 3 Amp','أدوية','3 أمبول',5100,'https://cdn.chefaa.com/public/uploads/products/fleboton-3-amp-3-ml-01721720853.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5471');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10447','فليكتور جيل مسكن ومضاد التهابات لآلام المفاصل والعظام | 25 جم','Flector Arthritis Gel | 25gm','أدوية','',1500,'https://cdn.chefaa.com/public/uploads/products/flector-arthritis-25g-gel-sgun-01721720918.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10447');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10421','فليكتور مسكن للألم 50مج | 30 كبسولة','Flector Pain Reliever 50mg | 30 Caps','أدوية','30 كبسولة',8700,'https://cdn.chefaa.com/public/uploads/products/flector-pain-reliever-50mg-30cap-3pc9-01721721006.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10421');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10265','فليكسيلاكس | باسط للعضلات 50/500مج | 30 قرص','Flexilax | Muscle Stretcher 50/500mg | 30 Tabs','أدوية','30 قرص',8400,'https://cdn.chefaa.com/public/uploads/products/flexilax-muscle-stretcher-50mg500mg-30tab-mfop-01721721148.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10265');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10278','فلكسوفان باسط للعضلات قوى | 20 كبسولة','Flexofan Muscle Pain Reliever | 20 Caps','أدوية','20 كبسولة',5600,'https://cdn.chefaa.com/public/uploads/products/flexofan-muscle-pain-reliever-20cap-22b1-01669641239.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10278');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2599','بخاخ فليكس للانف للحساسية flix nasal spray | ٥٠ مكجم/جرعة','flix nasal spray 50 mcg/metered dose | 16 gm','أدوية','',7600,'https://cdn.chefaa.com/public/uploads/products/flix-nasal-spray-01721721345.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2599');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2598','بخاخ فليكسونيز بخاخ للجيوب الأنفية وحساسية الأنف 50 مكجم | 120 جرعة','Flixonase Nasal Spray 50mcg | 120 Dose','أدوية','',13300,'https://cdn.chefaa.com/public/uploads/products/flixonase-nasal-spray-01721721398.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2598');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29338','فليكسوتيد إيفوهيلر 50مكجم | 120جرعة','Flixotide Evohaler 50mcg | 120Doses','أدوية','',11100,'https://cdn.chefaa.com/public/uploads/products/flixotide-50-mcg-accuhaler-k3vf-01728923972.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29338');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:51804','فلوبادكس | 8مجم | 30كبسولة','Flopadex | 8mg | 30Cap','أدوية','30 كبسولة',17700,'https://cdn.chefaa.com/public/uploads/products/flopadex-8-mg-30-capsules6gmo-01734388130.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:51804');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8087','فلوكسامو floxamo 1gm مضاد حيوي للالتهابات | 16 قرص','Floxamo Antibiotic 1g | 16 Tabs','أدوية','16 قرص',11000,'https://cdn.chefaa.com/public/uploads/products/floxamo-antibiotic-1g-16tab-udwg-1641684275.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8087');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27116','فلوجينيل جل مهبلي | 30مل','Flugenil Vaginal Gel | 30ml','أدوية','',56900,'https://cdn.chefaa.com/public/uploads/products/flugenil-vaginal-ge-vjqw-01727073641.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27116');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8288','فلوموكس لعلاج العدوى البكتيرية 1000مجم | 15 كبسولة','Flumox Bacterial Infection 1000mg | 15 Caps','أدوية','15 كبسولة',9200,'https://cdn.chefaa.com/public/uploads/products/flumox-bacterial-infection-1000mg-15caps-xoq9-1644193171.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8288');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8089','فلوموكس لعلاج العدوى البكتيرية 500مج | 16 كبسولة','Flumox Bacterial Infection 500mg | 16 Caps','أدوية','16 كبسولة',7100,'https://cdn.chefaa.com/public/uploads/products/flumox-bacterial-infection-500mg-16caps-tnfu-01722762804.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8089');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25241','فلورست ن | 20 قرص','Flurest N | 20 Tabs','أدوية','20 قرص',3200,'https://cdn.chefaa.com/public/uploads/products/flurest-n-20-tab-mmhb-01668001796.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25241');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27913','فلوروكينوموكس | 0.5% قطرة عين | 5مل','Fluroquinomox | 0.5% ophthalmic Solution | 5Ml','أدوية','',4500,'https://cdn.chefaa.com/public/uploads/products/fluroquinomox-05-ophthalmic-solution-5ml-io9o-01722763396.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27913');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24335','فلوكسوبرايد 5مجم | 30 قرص','Fluxopride 5mg | 30 Tabs','أدوية','30 قرص',7500,'https://cdn.chefaa.com/public/uploads/products/fluxopride-5-mg-30-tab-dxbf-01666625229.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24335');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25737','فولديكس | كريم | 50جم','Foldex | Cream | 50gm','أدوية','',19000,'https://cdn.chefaa.com/public/uploads/products/foldex-cream-50gm-uhej-01668745715.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25737');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27861','فوليكاب 2.5مجم | 24 كبسولة','Folicap 2.5mg | 24 Caps','أدوية','24 كبسولة',2200,'https://cdn.chefaa.com/public/uploads/products/folicap-25mg-24cap-maxs-01722766594.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27861');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25300','فوراديل موسع الشعب الهوائية 12 مكجم | 30 كبسولة','Foradil 12mcg | 30 Caps','أدوية','30 كبسولة',56000,'https://cdn.chefaa.com/public/uploads/products/foradil-12-mcg-30-cap-inhaler-unv8-01668168294.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25300');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:56988','فوراديل 12مكجم | 60 كبسولة مع جهاز للاستنشاق','Foradil 12mcg | 60 Caps + Inhaler','أدوية','60 كبسولة',56000,'https://cdn.chefaa.com/public/uploads/products/foradil-12mcg-60-caps-inhaler-pnsb-01734699354.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:56988');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29499','دواء فورفلوزين 10 مج forflozin للسكر والتخيسس | 30 قرص','Forflozin 10mg | 30 Tabs','أدوية','30 قرص',30600,'https://cdn.chefaa.com/public/uploads/products/forflozin-10-mg-30-tabs-4n8t-01722767141.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29499');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:30576','فورتيفيروم الحديد الليبوزومي 1.5جم/كيس بنكهة الفراولة | 14 كيس','Fortiferrum Liposomal Iron 1.5gm/Sachet with Strawberry Flavor | 14 Sachets','أدوية','14 كيس',28500,'https://cdn.chefaa.com/public/uploads/products/fortiferrum-14-sachets-g40g-01793185671.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:30576');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8003','فورتم مضاد حيوي 1جم | 1 حقنة','Fortum Antibiotic 1gm | 1 Injection','أدوية','',10600,'https://cdn.chefaa.com/public/uploads/products/fortum-antibiotic-1g-1injection-etak-1641677961.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8003');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27888','فورتيموكس بلس قطرة عين | 5مل','Fortymox Plus Ophthalmic Solution | 5ml','أدوية','',3900,'https://cdn.chefaa.com/public/uploads/products/fortymox-plus-ophthalmic-solution-10ml-xaj8-01673425420.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27888');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10908','فورتزار | لعلاج الضغط المرتفع 100/25مج | 8 اقراص','Fortzaar | High Pressure 100/25mg | 8 Tabs','أدوية','8 اقراص',5100,'https://cdn.chefaa.com/public/uploads/products/fortzaar-high-pressure-100-25mg-8tab-oi76-01722767746.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10908');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9967','فورسيجا لعلاج مرض السكري من النوع الثاني 10جم | 28 قرص','Forxiga for the Treatment of Type 2 Diabetes 10gm | 28 Tabs','أدوية','28 قرص',60200,'https://cdn.chefaa.com/public/uploads/products/forxiga-for-the-treatment-of-type-2diabetes-10g-28tab-u9ri-01666626590.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9967');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8852','فوكسيم مضاد حيوى 1جم للحقن العضلي | 1 حقنة','Foxime Antibiotic 1gm IM | 1 Vial','أدوية','',2650,'https://cdn.chefaa.com/public/uploads/products/foxime-antibiotic-1g-1vial-pzxi-01750088948.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8852');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:23432','فروست سبراي للكدمات والعضلات والمفاصل frost spray | ١٠٠ مل','Frost | Anti Inflammatory Spray | 100ml','أدوية','',16500,'https://cdn.chefaa.com/public/uploads/products/frost-anti-inflammatory-spray-100ml-209q-01722772094.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:23432');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10351','فروست جيل الازرق مساج ومسكن للألم | 100جم','Frost Gel Deep and Penetrating Pain Relief | 100gm','أدوية','',12500,'https://cdn.chefaa.com/public/uploads/products/frost-deep-and-penetrating-pain-relief-100g-negw-01722772146.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10351');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25471','فيوسي - توب - سي | كريم | 15جم','Fuci - Top - C | Cream | 15gm','أدوية','',3300,'https://cdn.chefaa.com/public/uploads/products/fuci-top-c-cream-15gm-nose-01668388258.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25471');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5066','كريم فيوسيكورت مضاد حيوي للدمامل والالتهابات | 15 جم','Fucicort | Antimicrobial Cream | 15gm','أدوية','',6000,'https://cdn.chefaa.com/public/uploads/products/fucicort-15gm-01722772435.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5066');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5065','كريم فيوسيكورت مضاد حيوي للدمامل والالتهابات | 20 جم','Fucicort | Antimicrobial Cream | 20gm','أدوية','',7000,'https://cdn.chefaa.com/public/uploads/products/1628518208fucicort-antimicrobial-cream-20gm-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5065');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5064','كريم فيوسيكورت مضاد حيوي للدمامل والالتهابات | 30 جم','Fucicort | Antimicrobial Cream | 30gm','أدوية','',10000,'https://cdn.chefaa.com/public/uploads/products/fucicort-30gm-01722772503.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5064');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25867','فوسيدين 2٪ | كريم | 15جم','Fucidin 2% | Cream | 15gm','أدوية','',5600,'https://cdn.chefaa.com/public/uploads/products/fucidin-2-cream-15gm-hyfz-01668993913.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25867');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9005','فنجيكان | مضاد للفطريات | 150 مج | 2 كبسولة','Fungican | Antifungal | 150 mg | 2 Caps','أدوية','2 كبسولة',4700,'https://cdn.chefaa.com/public/uploads/products/fungican-antifungal-150mg-2caps-3ovs-01665336517.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9005');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7288','فيورازول |علاج عدوي الامعاء | 20 قرص','Furazol | Antiparasitic | 20Tabs','أدوية','20 قرص',4000,'https://cdn.chefaa.com/public/uploads/products/furazol-20tabs-8ygn-01722772786.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7288');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25881','فيوسي2٪ | كريم | 15جم','Fusi 2% | Cream | 15gm','أدوية','',4400,'https://cdn.chefaa.com/public/uploads/products/fusi-2-cream-15gm-w2v6-01668999381.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25881');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25870','فيوسيدرم 2٪ | كريم | 15جم','Fusiderm 2% | Cream | 15gm','أدوية','',4400,'https://cdn.chefaa.com/public/uploads/products/fusiderm-2-cream-15gm-hcwa-01668994694.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25870');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31571','جي سي مول | لتخفيف الكحة والحرارة والصداع واعراض البرد | 6 أكياس','G C Mol | Relief Cough & Fever & headache & Cold Symptoms | 6 Sachets','أدوية','6 أكياس',2500,'https://cdn.chefaa.com/public/uploads/products/g-c-mol-6-sachets-lnyc-01722501743.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31571');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28012','جابيماش 300مجم | 30 قرص','Gabimash 300mg | 30 Tabs XXXX','أدوية','30 قرص',11400,'https://cdn.chefaa.com/public/uploads/products/gabimash-300-mg-30-tab-hwkp-01722445790.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28012');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7714','جاناتون | لعلاج اضطرابات المعدة | 50مجم | 30 قرص','Ganaton | Promotility Agent | 50mg | 30 tab','أدوية','30 قرص',9000,'https://cdn.chefaa.com/public/uploads/products/1633442713ganaton-50mgjpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7714');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9651','جابتين | لعلاج الصرع | 100مجم | 30 كبسولة','Gaptin | Antiepileptic | 100mg | 30 Caps XXXX','أدوية','30 كبسولة',8100,'https://cdn.chefaa.com/public/uploads/products/gaptin-antiepileptic-100mg-30cap-8pik-01722773415.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9651');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25511','جابتين 300مج | 30 كبسولة','Gaptin 300mg | 30 Caps XXXX','أدوية','30 كبسولة',12600,'https://cdn.chefaa.com/public/uploads/products/gaptin-300-mg-30-cap-f030-01674399574.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25511');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28004','أقراص جابتين 400 مجم للقلق والتوتر والتهاب الاعصاب | 30 كبسولة','Gaptin 400mg | 30 Caps XXXX','أدوية','30 كبسولة',15600,'https://cdn.chefaa.com/public/uploads/products/gaptin-400-mg-30-capsule-1oh2-01673781562.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28004');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28005','جاراميسين 0.1٪ مرهم | 15جم','Garamycin 0.1% Ointment | 15gm','أدوية','',2200,'https://cdn.chefaa.com/public/uploads/products/garamycin-01-15-gm-fuke-01722773469.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28005');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8310','جاراميسين مضاد حيوي 80مج/2مل | 3 امبولات','Garamycin Antibiotic 80mg/2ml | 3 Amp','أدوية','3 امبول',6000,'https://cdn.chefaa.com/public/uploads/products/garamycin-antibiotic-80mg2ml-3amp-cyxw-01722773610.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8310');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24361','جاروبريد 50مج | 30 قرص','Garopride 50mg | 30 Tabs','أدوية','30 قرص',6300,'https://cdn.chefaa.com/public/uploads/products/garopride-50-mg-30-tab-qczm-01666694427.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24361');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:137','ديسفلاتيل اقراص 40 مجم للقولون للانتفاخ Disflatyl | 30 قرص','Disflatyl | For Colon 40mg | 30 Tabs','أدوية','30 قرص',5400,'https://cdn.chefaa.com/public/uploads/products/1631434183disflatyl-for-colon-30-tabsjpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:137');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7379','جاست ريج | شراب 125 مل','Gast Reg | 125ml Susp','أدوية','',3300,'https://cdn.chefaa.com/public/uploads/products/gast-reg-125ml-susp-ofmw-01722782827.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7379');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7337','جاست ريج | 200جم | 30 قرص','Gast Reg | 200mg | 30 Tabs','أدوية','30 قرص',8400,'https://cdn.chefaa.com/public/uploads/products/gast-regv-200mg-30tabs-wlmx-1641156365.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7337');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:51937','جاستروبيكسي | 20مجم | 28قرص','Gastropexy | 20mg | 28Tab','أدوية','28 قرص',19400,'https://cdn.chefaa.com/public/uploads/products/gastropexy-20-mg-28-tabyeq0-01734910155.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:51937');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28007','جاستروتيدين | 20 مجم / 2 مل | 3 أمبولة','Gastrotidine | 20mg/2ml | 3 ampoule','أدوية','3 أمبول',5400,'https://cdn.chefaa.com/public/uploads/products/gastrotidine-20mg2ml-3-ampoule-hncq-01673783292.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28007');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28372','جاتيستار 0.5% قطرة مضاد حيوى للعين | 5مل','Gatistar 0.5% Eye Drops | 5ml','أدوية','',6200,'https://cdn.chefaa.com/public/uploads/products/gatistar-05-eye-drops-dzas-01677172557.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28372');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5777','جافيسكون أكياس لعلاج الحموضة والحرقان | 24 كيس | 10 مل','Gaviscon | Liquid Sachets Mint | 24 Sachets | 10ml','أدوية','24 كيس',14400,'https://cdn.chefaa.com/public/uploads/products/gaviscon-peppermint-24-liquid-sachets-10ml-ldzp-11648820436.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5777');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:44880','جافيسكون مضاعف القوة شراب للحموضة | 150مل','Gaviscon Double Action | 150ml','أدوية','',14400,'https://cdn.chefaa.com/public/uploads/products/gaviscon-advance-150-ml-duhci47e-duocqghx-01722426454.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:44880');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:56991','جافيسكون مزدوج المفعول | 24 كيس','Gaviscon Double Action | 24 Sachets','أدوية','24 كيس',28800,'https://cdn.chefaa.com/public/uploads/products/gaviscon-double-action-24-sachets-iqld-01734700802.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:56991');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24411','جينجيجيل جل فموي للبالغين 0.2٪ | 20مل','Gengigel Adult 0.2% Oral Gel | 20ml','أدوية','',38000,'https://cdn.chefaa.com/public/uploads/products/gengigel-adult-02-oral-gel-20ml-onxz-01726663042.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24411');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:47725','جينجيجيل غسول الفم | 150مل','Gengigel Mouthrinse Mouth Wash | 150ml','أدوية','',35000,'https://cdn.chefaa.com/public/uploads/products/gengigel-adult-02-oral-gel-20ml-onxz-duejabto-01726663285.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:47725');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31264','جينجيجيل جيل التسنين | 20مل','Gengigel teething gel | 20ml','أدوية','',38000,'https://cdn.chefaa.com/public/uploads/products/gengigel-teething-gel-20-ml-z32m-01722506188.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31264');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:51941','جينوفيل الأصلي | 50 قرص','Genuphil Original | 50 Tabs','أدوية','50 قرص',31000,'https://cdn.chefaa.com/public/uploads/products/genuphil-original-50-fc-tabsqtif-01734389263.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:51941');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27714','جينوفيل ادفانس | 30 كيس','Genuphil Advance | 30 sachets','أدوية','30 كيس',78500,'https://cdn.chefaa.com/public/uploads/products/genuphil-advance-30-sachets-b7by-01677181926.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27714');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:49520','جينوفيل للنساء 7 في 1 | 10 أكياس','Genuphil Women 7 in 1 | 10 Sachets','أدوية','10 أكياس',29500,'https://cdn.chefaa.com/public/uploads/products/genuphil-women-7-in-1-10-sachets-qqiy-01730022463.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:49520');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29164','جيسترانيل اقراص منع الحمل gestranil | ٢١ قرص','Gestranil | 0.03mg/0.075mg | 21 Tabs','أدوية','',5400,'https://cdn.chefaa.com/public/uploads/products/gestranil-003mg0075mg-21tab-j04z-01722784008.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29164');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24272','جينجر 400مج | 30 قرص','Ginger 400mg | 30 Tabs','أدوية','30 قرص',4500,'https://cdn.chefaa.com/public/uploads/products/ginger-400-mg-30-tab-mbjj-01736413245.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24272');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25819','جينيبين سوبر كولاجين | 10 أكياس','Ginipin Super Collagen | 10 Sachets','أدوية','10 أكياس',30000,'https://cdn.chefaa.com/public/uploads/products/ginipin-orange-10-sachets-nsff-01703074620.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25819');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25859','جلاريل 3مج | 30 قرص','Glaryl 3mg | 30 Tabs','أدوية','30 قرص',4200,'https://cdn.chefaa.com/public/uploads/products/glaryl-3mg-30tab-z7b9-01736336588.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25859');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9975','جليبتس لعلاج مرضى السكر 50مج | 30 قرص','Gliptus Diabetics 50mg | 30 Tabs','أدوية','30 قرص',15150,'https://cdn.chefaa.com/public/uploads/products/gliptus-diabetics-50mg-30tab-xdiz-01730276401.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9975');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25691','جليبتوس بلس | 50مجم/ 850مجم | 30قرص','Gliptus Plus | 50Mg/850Mg | 30Tab','أدوية','30 قرص',19200,'https://cdn.chefaa.com/public/uploads/products/gliptus-plus-50mg850mg-30tab-lfyv-01722428349.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25691');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29176','جلوميثازون | 8مجم/2مل | 3امبولات','Glomethasone | 8mg/2ml im/iv | 3Amp','أدوية','3 امبول',4500,'https://cdn.chefaa.com/public/uploads/products/glomethasone-8mg2ml-imiv-3amp-eowu-01723105754.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29176');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25601','جلوكوفاج 1000مجم | 30قرص','Glucophage 1000Mg | 30 Tabs','أدوية','30 قرص',5400,'https://cdn.chefaa.com/public/uploads/products/glucophage-1000mg-30tab-juye-01668530683.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25601');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10161','جلوكوفاج لعلاج زيادة السكر 500مج | 50 قرص','Glucophage To Treat Excess Sugar 500mg | 50 Tab','أدوية','50 قرص',6000,'https://cdn.chefaa.com/public/uploads/products/glucophage-xr-to-treat-excess-sugar-500mg-50tab-gg9s-01723105921.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10161');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:55489','جلوكوفاج اكس ار 1000مجم | 30 قرص','Glucophage XR 1000mg | 30 Tabs','أدوية','30 قرص',15000,'https://cdn.chefaa.com/public/uploads/products/glucophage-xr-1000mg-30tab-mina-pharm3ywwy-01735330824.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:55489');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:52003','جلوكوز 5% | 500مل','Glucose 5% | 500ml','أدوية','',2700,'https://cdn.chefaa.com/public/uploads/products/glucose-5-500-mlbe7v-01740324246.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:52003');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10154','جلوكوفانس | لعلاج السكر | 5\500 مل | 30 قرص','Glucovance | For the Treatment of Diabetes | 5/500 ml | 30 Tab','أدوية','30 قرص',7400,'https://cdn.chefaa.com/public/uploads/products/glucovance-for-the-treatment-of-diabetes-5500ml-30tab-ra2h-01723106466.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10154');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10099','جلوكوفانس لعلاج السكر 2.5\500 مل | 30 قرص','Glucovance For the Treatment of Diabetes 2.5/500 ml | 30 Tab','أدوية','30 قرص',5000,'https://cdn.chefaa.com/public/uploads/products/glucovance-for-the-treatment-of-diabetes-25500ml-30tab-ks2d-01723106304.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10099');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:39293','جليسرين لبوس اطفال 735.9مج جلاكسو | 10 اقماع','Glycerin Glaxo 735.9mg | 10 Infants Supps','أدوية','10 اقماع',1900,'https://cdn.chefaa.com/public/uploads/products/glycerin-glaxo-baby-suppositories-c0wm-01722450370.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:39293');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5056','لبوس جلسرين للكبار ملين للامساك glycerin supp | ١٠ أقماع','Glycerin Laxative Adult | 10 Supps','أدوية','',2200,'https://cdn.chefaa.com/public/uploads/products/1631441260glycerin-laxative-adult-10-suppsjpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5056');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:52006','جلسرين مانيزيا | 100مل','Glycerin Magnesia | 100ml','أدوية','',2500,'https://cdn.chefaa.com/public/uploads/products/glycerin-manezialnv8-01744031537.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:52006');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31113','جليسرين فاركو 0.7 لبوس للاطفال لعلاج حالات الامساك | 5 اقماع شرجية','Glycerin Pharco 0.7gm for Infants for Treatment of Constipation | 5 Rectal Suppositories','أدوية','7 لبوس',1200,'https://cdn.chefaa.com/public/uploads/products/glycerin-inf-pharco-5supp-rfn9-01722454921.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31113');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31856','لبوس جلسرين للامساك للكبار فاركو 1.4 جم | 5 اقماع شرجية','Glycerin Pharco 1.4gm for Adults | 5 Rectal Suppositories','أدوية','5 اقماع',1200,'https://cdn.chefaa.com/public/uploads/products/glycerin-adult-pharco-5-supp-jaw1-01722450883.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31856');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:6112','جليكودال أقراص مضغ لحرقان المعدة والانتفاخ | 30 قرص','Glycodal Antacid | 30 Tabs','أدوية','30 قرص',5700,'https://cdn.chefaa.com/public/uploads/products/1631527413glycodal-antacid-30-tabjpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:6112');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25560','جونابيور 150 وحدة دولية | 1 فيال','Gonapure 150 I.U. | 1 Vial','أدوية','1 فيال',57200,'https://cdn.chefaa.com/public/uploads/products/gonapure-150-iu-1vial-radl-01686744729.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25560');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:55495','جوناتيستون | 250مجم للحقن العضلي | 1أمبول','Gonateston | 250mg I.M | 1Amp','أدوية','1 أمبول',2600,'https://cdn.chefaa.com/public/uploads/products/gonateston-250mg-solution-ampoule-for-intramuscular-injection-1-mlpkj9-01734888997.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:55495');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9652','جراليبنتين اكس ار علاج الصرع 300مج | 30 قرص','Gralipentin XR Antiepileptic 300mg | 30 Tabs XXXX','أدوية','30 قرص',13500,'https://cdn.chefaa.com/public/uploads/products/gralipentin-xr-antiepileptic-300mg-30tab-vyfh-01722443922.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9652');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9650','جراليبنتين اكس ار علاج الصرع 600مج | 30 قرص','Gralipentin XR Antiepileptic 600mg | 30 Tabs XXXX','أدوية','30 قرص',19800,'https://cdn.chefaa.com/public/uploads/products/gralipentin-xr-antiepileptic-600mg-30tab-b4st-01666021439.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9650');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9365','جوافليكس ان مكمل غذائي شراب لعلاج السعال | 120مل','Guaflex N Dietary Supplement to Treat Cough | 120ml','أدوية','',5500,'https://cdn.chefaa.com/public/uploads/products/guaflex-treat-cough-120ml-susp-6sml-01722425308.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9365');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:52040','جواياديسكا | شراب | 120مل','Guaiadesca | Syrup | 120Ml','أدوية','',2100,'https://cdn.chefaa.com/public/uploads/products/guaiadesca-100mg5ml-guaifenesin-10mg5ml-dextromethorphan-hydrobromide-syrup-alcohol-freesbg5-01734549066.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:52040');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4997','جوافة شراب مهدئ للسعال | 120مل','Guava Syrup Cough Suppressant | 120ml','أدوية','',5500,'https://cdn.chefaa.com/public/uploads/products/guava-syrup-01723111097.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4997');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:47500','جيبيناش 600مج | 30 كبسولة جيلاتينية صلبة','Gybenash 600mg | 30 Hard Gelatin Caps','أدوية','30 كبسولة',21000,'https://cdn.chefaa.com/public/uploads/products/gybenash-600-mg-30-cap-0jip-01731579131.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:47500');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:52044','جينيرا حبوب منع الحمل 75مكجم | 21 قرص','Gynera Contraceptive Pills 75mcg | 21 Tabs','أدوية','21 قرص',12400,'https://cdn.chefaa.com/public/uploads/products/gynera-21tab-rjms-01734516962.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:52044');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5012','چينوكونازول | 0.8% كريم مهبلي | 30جم','Gynoconazol | 0.8% Cream | 30gm','أدوية','',4600,'https://cdn.chefaa.com/public/uploads/products/gynoconazol-8-30gm-cream-01723111628.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5012');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5016','كريم جينوكونازول للالتهابات المهبلية gynoconazol 0.4% | ٣٠ جم','Gynoconazol 0.4% Vag Cream | 30gm','أدوية','',3600,'https://cdn.chefaa.com/public/uploads/products/gynoconazol-4-30-gm-vag-cream-01723111516.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5016');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31613','جينوكونازول 80مج | 3 لبوس مهبلي','Gynoconazol 80mg | 3 Vaginal Suppository','أدوية','3 لبوس',5300,'https://cdn.chefaa.com/public/uploads/products/gynoconazol-80mg-3-vaginal-suppository-mbhm-01722448127.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31613');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31119','جينودكتارين 2٪ كريم مهبلي | 40جم','Gyno-Daktarin 2% Vag Cream | 40gm','أدوية','',5900,'https://cdn.chefaa.com/public/uploads/products/gynodaktarin-2-vag-cream-40gm-raal-01723111896.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31119');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:36394','أقراص جينوبروجيست بروجسترون gynoprogest tab | ٢٨ قرص','Gynoprogest Contraceptive 2mg | 28 Tabs','أدوية','',26600,'https://cdn.chefaa.com/public/uploads/products/genoprogest-2-mg-28tablet-is-a-substitute-for-visanne-tdlq-01722499636.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:36394');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4909','چينوزول | 3 لبوس مهبلي | 400جم','Gynozol | 3 Vag.Cap | 400mg','أدوية','3 لبوس',3000,'https://cdn.chefaa.com/public/uploads/products/vaginal-gynozol-400mg-3-vag-cap-1642599759.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4909');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4906','چينوزول 2% كريم مهبلي | 40جم','Gynozol 2% Vaginal Cream | 40gm','أدوية','',5800,'https://cdn.chefaa.com/public/uploads/products/1628174704gynozol-2-vaginal-cream-40gm-chefaapng','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4906');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5068','هير باك | بلس 2% لوشن | 100مل','Hair Back | Plus 2% Scalp Lotion | 100ml','أدوية','',16400,'https://cdn.chefaa.com/public/uploads/products/hair-black-pius-2-sclap-lotion-100ml-01723112309.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5068');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:34752','هير بلس باك فوم 5% | 100مل','Hair Plus Back Foam 5% | 100ml','أدوية','',23700,'https://cdn.chefaa.com/public/uploads/products/hair-plus-back-5-foam-100-ml-iugc-01725030636.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:34752');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24427','هيرباك بلس 5٪ لوشن لفروة الرأس | 100مل','Hairback Plus 5% Scalp Lotion | 100ml','أدوية','',23700,'https://cdn.chefaa.com/public/uploads/products/hairback-plus-5-scalp-lotion-100ml-hd86-01666750813.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24427');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9577','هالوبيريدول | لعلاج الفصام | 5 مج/1 مل | 5 حقن','Haloperidol | Schizophrenia | 5 mg/1 ml | 5 Vial','أدوية','',6500,'https://cdn.chefaa.com/public/uploads/products/haloperidol-schizophrenia-5mg1ml-5vial-ahey-01665935948.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9577');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9578','هالوبيريدول ريتارد لعلاج الفصام 50مج/1 مل | 1 أمبول','Haloperidol Retard Schizophrenia 50mg/1ml | 1 Amp','أدوية','1 أمبول',2800,'https://cdn.chefaa.com/public/uploads/products/haloperidol-retard-schizophrenia-50mg1ml-1amp-rxai-01724055083.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9578');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:47237','هالورنج | شراب | 120 مل','Halorange | Syrup | 120 ml','أدوية','',7500,'https://cdn.chefaa.com/public/uploads/products/halorange-syrup-120-ml-gp4q-01726130119.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:47237');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5105','هيلوسول سبراى لتحسين التئام وتعافي الجروح | 150 مل','Healosol | Spray | 150ml','أدوية','',8700,'https://cdn.chefaa.com/public/uploads/products/healosol-spray-150ml-01724065029.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5105');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7456','هيلسك لعلاج الحموضة وقرحة المعدة 40مج | 14 كبسولة','Healsec Antacid 40mg | 14 Caps','أدوية','14 كبسولة',7300,'https://cdn.chefaa.com/public/uploads/products/healsec-for-the-treatment-of-acidity-and-stomach-ulcers-40mg-14cap-geuv-01724065258.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7456');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:35987','هيلاريوم | كريم | 15جم','Helarium | Cream | 15gm','أدوية','',5000,'https://cdn.chefaa.com/public/uploads/products/helarium-cream-30-gm-05qn-01727084142.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:35987');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7434','هيليكيور | 20مجم/500مجم/250مجم لعلاج جرثومة المعدة | 14 قرص','Heli-Cure | 20mg/500mg/250mg To Treat Stomach Germs | 14 Tabs','أدوية','14 قرص',16400,'https://cdn.chefaa.com/public/uploads/products/helly-cure-to-treat-stomach-germs-14tabs-jo4j-01724065782.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7434');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:135','هيموكلار كريم للكدمات والتورم وآلام العضلات (hemoclar) | ٤٠ جم','Hemoclar | Cream 0.5 | 40gm','أدوية','',4600,'https://cdn.chefaa.com/public/uploads/products/hemoclar-cream-05-40-gm-01724065872.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:135');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7929','هيباتيكم شراب لعلاج امراض الكبد 50مج\5مل | 120مل','Hepaticum Susp Liver Disease 50mg\5ml | 120ml','أدوية','',5000,'https://cdn.chefaa.com/public/uploads/products/hepaticum-liver-disease-5mg-120ml-susp-p5sp-01724066037.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7929');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31619','هيرمبرو | 10 مج | 20 قرص','Hermpro | 10 mg | 20 Tablet','أدوية','20 قرص',12200,'https://cdn.chefaa.com/public/uploads/products/hermpro-10-mg-20-tab-ae1s-01724069710.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31619');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2674','هاى بيوتك مضاد حيوي 1 جرام | 16 قرص','Hibiotic Antibiotic 1 gm | 16 Tabs','أدوية','16 قرص',17300,'https://cdn.chefaa.com/public/uploads/products/hibiotic-1-gm-16-tablets-01724143267.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2674');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31621','هايبيوتيك ن | 457 جم | 60 مل معلق','Hibiotic N | 457gm | 60 Ml Susp','أدوية','',8000,'https://cdn.chefaa.com/public/uploads/products/hibiotic-n-457-mg-5-ml-60-ml-suspension-epwb-01724145788.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31621');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8646','هاى بيوتك ان شراب مضاد حيوي 228.5مج/5مل | 60مل','Hibiotic N Susp Antibiotic 228.5mg/5ml | 60ml','أدوية','',5300,'https://cdn.chefaa.com/public/uploads/products/hibiotic-n-antibiotic-2285mg5ml-60ml-susp-n0sk-01724145959.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8646');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1940','هاي ديرم لوشن للالتهابات والتسلخات والحكة | 100 مل','Hiderm Topical Solution | 100ml','أدوية','',6000,'https://cdn.chefaa.com/public/uploads/products/1588062168hiderm-topical-solution-100-ml.jpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1940');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1910','هاي بانتين بلاس كريم لترطيب للبشرة وعلاج الجفاف | 30 جم','Hipanthen Plus Cream | 30gm','أدوية','',6000,'https://cdn.chefaa.com/public/uploads/products/1628581838hipanthen-plus-cream-30gm-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1910');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31624','هيستازين -1 | 20 قرص','Histazine-1 | 20 Tabs','أدوية','20 قرص',6800,'https://cdn.chefaa.com/public/uploads/products/histazine-1-10mg-20-tablets-na0h-01736859381.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31624');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24785','كريم هيالو 4 كنترول للحروق والجروح | 100 جم','Hyalo - 4 Control | Cream | 100gm','أدوية','',97700,'https://cdn.chefaa.com/public/uploads/products/hyalo-4control-cream-100gm-a6hk-01674897115.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24785');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24777','كريم هيالو 4 كنترول hyalo 4 control للحروق والجروح | 25جم','Hyalo 4 Control Cream | 25gm','أدوية','',37700,'https://cdn.chefaa.com/public/uploads/products/hyalo-4control-cream-25gm-ool1-01675345650.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24777');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24776','جل هيالو 4 للبشرة hyalo 4 skin للحروق والجروح | 30جم','Hyalo 4 Skin Gel | 30gm','أدوية','',40000,'https://cdn.chefaa.com/public/uploads/products/hyalo-4skin-gel-30gm-smra-01674658217.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24776');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28621','مرهم هيالو 4 ستارت لاثار الحروق والجروح hyalo 4 start | ٣٠ جم','Hyalo 4 Start Ointment | 30gm','أدوية','',49900,'https://cdn.chefaa.com/public/uploads/products/hyalo-4-start-ointment-30-gm-3qw6-01680784417.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28621');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24558','هيدروفرين نقط فموية 50مجم/مل | 30مل','Hydroferrin Oral Drops 50mg/ml | 30ml','أدوية','',4400,'https://cdn.chefaa.com/public/uploads/products/hydroferrin-50mgml-oral-drops-30-ml-jki5-01670684195.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24558');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:598','قطرة هاي فريش للعين hyfresh مرطبة لعلاج الجفاف | 10 مل','Hyfresh 0.2% Eye Drops | 10ml','أدوية','',7500,'https://cdn.chefaa.com/public/uploads/products/hyfresh-02-eye-drops-10ml-01724152128.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:598');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:46785','هايبر اويل نقط | 50مل','Hyperoil Dropping Bottle | 50ml','أدوية','',120000,'https://cdn.chefaa.com/public/uploads/products/hyperoil-dropping-bottle-50ml-rmgq-01731233803.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:46785');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:40180','هايبر اويل جيل لعلاج الجروح | 30مل','Hyperoil Gel Wound Healing Treatment | 30ml','أدوية','',85000,'https://cdn.chefaa.com/public/uploads/products/hyper-oil-30-ml-gel-xm98-01731232441.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:40180');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8290','ابياموكس | مضاد حيوي | 500 مج | 12 كبسولة','Ibiamox | Antibiotic | 500 mg | 12 Caps','أدوية','12 كبسولة',4500,'https://cdn.chefaa.com/public/uploads/products/ibiamox-antibiotic-500mg-12caps-dowq-01724152915.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8290');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:52147','ايبومينتول جل موضعي | 100جم','Ibumentol Topical Gel | 100gm','أدوية','',4875,'https://cdn.chefaa.com/public/uploads/products/ibumentol-topical-gel-100gmqf0b-01736672094.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:52147');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:30152','ايكوزاليب 1جم | 20 كبسولة','Icosalip 1gm | 20 Caps','أدوية','20 كبسولة',27600,'https://cdn.chefaa.com/public/uploads/products/icosalip-1-gm-20-capsules-apwz-01725100490.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:30152');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:22206','ايميجران 50مجم | 2قرص','Imigran 50mg | 2Tab','أدوية','2 قرص',3500,'https://cdn.chefaa.com/public/uploads/products/imigran-50mg-tablet-2pcs-twkr-01659491010.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:22206');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28656','إميونيفار | 30 قرص مغلف‎','Immuniphar | 30 Tab','أدوية','30 قرص',7600,'https://cdn.chefaa.com/public/uploads/products/immuniphar-30-tab-q6uh-01680838536.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28656');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10737','اندرال لعلاج ضغط الدم 10مج | 50 قرص','Inderal Blood Pressure 10mg | 50 Tabs','أدوية','50 قرص',7500,'https://cdn.chefaa.com/public/uploads/products/inderal-blood-pressure-10g-50tab-z261-01724155922.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10737');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10755','اندرال لعلاج ضغط الدم 40مج | 50 قرص','Inderal Blood Pressure 40mg | 50 Tabs','أدوية','50 قرص',10000,'https://cdn.chefaa.com/public/uploads/products/inderal-blood-pressure-40g-50tab-ec3y-01724155993.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10755');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27624','ايندوميثازين 100مجم | 10 أقماع','Indometacin 100mg | 10 Supps','أدوية','10 أقماع',3800,'https://cdn.chefaa.com/public/uploads/products/indomethacin-100-mg-10-supp-qst3-01724156171.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27624');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29214','انهالكس | 30 كبسولة استنشاق','Inhalex | 30 Hard Caps For Inhalation','أدوية','30 كبسولة',41500,'https://cdn.chefaa.com/public/uploads/products/inhalex-30-hard-capsules-for-inhalation-rcld-01724158329.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29214');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:47260','إنجكتمول 1 جم/10 مجم للحقن الوريدي | 100مل','Injectmol 1gm/10mg vial for I.V infusion | 100ml','أدوية','',6700,'https://cdn.chefaa.com/public/uploads/products/injectmol-1gm10mg-vial-for-iv-infusion-100ml-uxas-01726139479.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:47260');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:30684','إينوفولك | 30 كبسولة','Inofolic | 30 Caps','أدوية','30 كبسولة',21000,'https://cdn.chefaa.com/public/uploads/products/inofolic-30-caps-brzw-01725101598.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:30684');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:57026','حقنة أنسولين 1 مل 100 وحدة دولية محلية | 1 قطعة','Insulin Syringe 1ml 100 Iu Local | 1 Pcs','أدوية','1 قطعة',500,'https://cdn.chefaa.com/public/uploads/products/insulin-syringe-1ml-100-iu-local-1-pcs-lehq-01734857901.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:57026');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26042','أنسوليناجيبت 70/30 | 100وحدة دولية/مل | 1 فيال | 10مل','Insulinagypt 70/30 100 IU/Ml | 1 Vial | 10ml','أدوية','1 فيال',12200,'https://cdn.chefaa.com/public/uploads/products/insulinagypt-7030-100-iuml-1vial-10ml-e3pg-01696343019.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26042');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:46726','انسوميد | سرنجات الإنسولين 1 مل | 30 حقنة','Insumed | Insulin Syringes 1 ml | 30 Syringes','أدوية','',30000,'https://cdn.chefaa.com/public/uploads/products/insumed-insulin-syringes-1-ml-pic-gtkr-01725715840.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:46726');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24914','أيوبروست 0.005٪ قطرة للعين | 3مل','Ioprost 0.005 % Eye Drop | 3ml','أدوية','',8100,'https://cdn.chefaa.com/public/uploads/products/ioprost-0-005-eye-drops-3-ml-xy9g-01667476078.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24914');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28353','ايرولامين | 30 كبسولة','Irolamin | 30 Cap','أدوية','30 كبسولة',13800,'https://cdn.chefaa.com/public/uploads/products/irolamin-30-capsules-tafe-01680925392.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28353');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5092','ايروكسول مرهم للحروق | 15جم','Iruxol | Ointment for Burns | 15gm','أدوية','',10900,'https://cdn.chefaa.com/public/uploads/products/iruxol-15-gm-oint-01724227165.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5092');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:21190','إيزيس | ينسون | 12 باكت','Isis | Anise | 12 Packs','أدوية','',1850,'https://cdn.chefaa.com/public/uploads/products/isis-anise-12bags-owwi-01722345398.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:21190');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2432','إيزيس | ينسون | 20 باكت','Isis | Anise | 20 Packs','أدوية','',3000,'https://cdn.chefaa.com/public/uploads/products/isis-anise-20-bags-01724227801.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2432');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:21189','إيزيس | كراوية | 12 باكت','Isis | Caraway | 12 Packs','أدوية','',1700,'https://cdn.chefaa.com/public/uploads/products/isis-caraway-12bags-fzvx-01656337977.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:21189');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2431','إيزيس | قرفه و جنزبيل | 12 باكت','Isis | Ginger with Cinnamon | 12 Packs','أدوية','',1850,'https://cdn.chefaa.com/public/uploads/products/1632044490isis-ginger-with-cinnamon-12bagsjpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2431');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:20864','إيزيس | ليمون و زنجبيل | 12 باكت','Isis | Lemon and Ginger | 12 Packs','أدوية','',1700,'https://cdn.chefaa.com/public/uploads/products/isis-lemon-and-ginger-12packs-ajry-01721300922.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:20864');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:559','إيزيس | تيليو اعشاب | 12 باكت','Isis | Telio Herbs | 12 Packs','أدوية','',1800,'https://cdn.chefaa.com/public/uploads/products/1632122202isis-telio-12bagsjpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:559');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:21442','إيزيس | تيليو | 20 باكت','Isis | Tilia | 20 Packs','أدوية','',3100,'https://cdn.chefaa.com/public/uploads/products/isis-tilia-20bags-byuu-01724231092.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:21442');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26206','أيسوبتن 80مج | 30قرص','Isoptin 80mg | 30 Tabs','أدوية','30 قرص',5000,'https://cdn.chefaa.com/public/uploads/products/isoptin-80mg-30tab-0u4s-01722413912.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26206');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26205','أيسوبتن إس آر ريتارد 240مج | 30قرص','Isoptin SR Retard 240mg | 30 Tabs','أدوية','30 قرص',17000,'https://cdn.chefaa.com/public/uploads/products/isoptin-sr-retard-240mg-30tab-2yvr-01669520121.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26205');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29228','أيزوبتو ماكسيترول | قطرة لعلاج إلتهابات العين | 5مل','Isopto Maxitrol | Eye Drops | 5Ml','أدوية','',1800,'https://cdn.chefaa.com/public/uploads/products/isopto-maxitrol-eye-drops-5ml-68l5-01722413982.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29228');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26985','ايسوروميديرم جل موضعي | 30جم','Isoromyderm topical Gel | 30 gm','أدوية','',7100,'https://cdn.chefaa.com/public/uploads/products/isoromyderm-topical-gel-30gm-f01d-01672793482.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26985');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27739','ايزوتريتينوين 20مجم | 30 كبسولة','Isotretinoin 20mg | 30 Caps','أدوية','30 كبسولة',37200,'https://cdn.chefaa.com/public/uploads/products/isotretinoin-20mg-10cap-lg98-01749652479.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27739');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:52215','ايزوتريتينوين 10مجم | 30 كبسولة','Isotretinoin 10mg | 30 Caps','أدوية','30 كبسولة',19200,'https://cdn.chefaa.com/public/uploads/products/isotretinoin-10mg-30-soft-gelatin-caps4xmw-01736333999.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:52215');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25011','آيتم - إن شامبو للشعر | 60مل','Item - N Hair shampoo | 60ml','أدوية','',6000,'https://cdn.chefaa.com/public/uploads/products/item-n-hair-shampoo-60ml-ecte-01667709384.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25011');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7762','ايتوبريد منظم لحركة الجهاز الهضمى 50مج | 30 قرص','Itopride Promotility Agent 50mg | 30 tabs','أدوية','30 قرص',5400,'https://cdn.chefaa.com/public/uploads/products/itopride-promotility-agent-50mg-30tab-dooa-01724233165.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7762');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9063','ايتراكون مضاد للفطريات 100مج | 14 كبسولة','Itracon Antifungal 100mg | 14 Caps','أدوية','14 كبسولة',13000,'https://cdn.chefaa.com/public/uploads/products/itracon-antifungal-100mg-14cap-j9xe-01724233269.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9063');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9010','اترابكس مضاد للفطريات 100مج | 15 كبسولة','Itrapex Antifungal 100mg | 15 Caps','أدوية','15 كبسولة',14100,'https://cdn.chefaa.com/public/uploads/products/itrapex-antifungal-100g-15caps-xpuy-01724233623.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9010');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:49400','ايفرزين | 1% كريم | 30جم','Iverzine | 1% Cream | 30gm','أدوية','',4200,'https://cdn.chefaa.com/public/uploads/products/iverzine-1-cream-30gm-cofv-01729680954.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:49400');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25012','ايفرزين 6مجم | 24 قرص','Iverzine 6mg | 24 Tabs','أدوية','24 قرص',8400,'https://cdn.chefaa.com/public/uploads/products/iverzine-24tab-6mg-d6bx-01667709781.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25012');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25213','ايفيبرونت 35مجم/5مل شراب | 100مل','Ivypront 35mg/5ml Syrup | 100ml','أدوية','',5700,'https://cdn.chefaa.com/public/uploads/products/ivypront-35-mg-5-ml-syrup-120-ml-zq6x-01667922088.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25213');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4971','دواء ايفيروسبان للاطفال شراب كحة ivyrospan syrup | ١٠٠ مل','Ivyrospan Syrup for Cough | 100ml','أدوية','',8000,'https://cdn.chefaa.com/public/uploads/products/ivyrospan-syrup-01724234011.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4971');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31672','جي.بي.سي كريم ترطيب البشرة | 50جم','J.B.C Skin Moist Cream | 50gm','أدوية','',7000,'https://cdn.chefaa.com/public/uploads/products/j-b-c-cream-50gm-kpqu-01724317447.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31672');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10090','جانوميت | لعلاج السكر من النوع الثانى 50/1000مج | 56 قرص','Janumet | Type 2 Diabetes 50/1000mg | 56 Tabs','أدوية','56 قرص',67400,'https://cdn.chefaa.com/public/uploads/products/janumet-diabetics-501000mg-56tab-xep8-01724317026.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10090');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29236','جوينت بلس | 60قرص','Joint Plus | 60Tab','أدوية','60 قرص',50000,'https://cdn.chefaa.com/public/uploads/products/joint-plus-60tab-rpgy-01682633312.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29236');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31673','جوينتنال | يدعم حركة ومرونة المفاصل | 30 قرص','Jointinal | Supports Joint Mobility & Flexibility | 30 Tablet','أدوية','30 قرص',55000,'https://cdn.chefaa.com/public/uploads/products/jointinal-30tab-7iz6-01694308581.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31673');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28462','جوينتونكس مكمل غذائي للعظام والمفاصل jointonex | ٣٠ قرص','Jointonex Supports Health of Bones | 30 Tabs','أدوية','',30000,'https://cdn.chefaa.com/public/uploads/products/jointonex-30-tablets-cftq-11691600360.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28462');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10622','جوسبرين لتسكين آلام الجسم 81مج | 60 قرص','Jusprin Body Pain Reliever 81mg | 60 Tabs','أدوية','60 قرص',8100,'https://cdn.chefaa.com/public/uploads/products/jusprin-body-pain-knife-81mg-60tab-0w2u-01666107597.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10622');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:32397','جستيكول 10مجم | 28 قرص','Justechol 10mg | 28 Tabs','أدوية','28 قرص',8200,'https://cdn.chefaa.com/public/uploads/products/justechol-10mg-28tab-now-2211-hqwz-01722451635.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:32397');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26258','جستيكول لتقليل نسبة الكوليسترول الضار 20مجم | 14قرص','Justechol to Lower Bad Cholesterol Levels 20mg | 14 Tabs','أدوية','14 قرص',10600,'https://cdn.chefaa.com/public/uploads/products/justechol-20mg-14tab-o6id-01669691374.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26258');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:35337','كاليمابكس 1620 مجم | 30 قرص','Kalemapex 1620mg | 30 Tabs','أدوية','30 قرص',24300,'https://cdn.chefaa.com/public/uploads/products/kalemapex-15-meq-1620-mg-30-xr-tabs-vzns-01730040876.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:35337');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:52262','كالوبين | نقط بالفم | 20مل','Kalobin | Oral Drops | 20ml','أدوية','',7000,'https://cdn.chefaa.com/public/uploads/products/kalobin-20-ml-oral-dropmfn3-01734890935.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:52262');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10810','كانزارتان بلاس لعلاج ارتفاع ضغط الدم 300/12.5مج | 30 قرص','Kansartan Plus High Blood Pressure 300/12.5mg | 30 Tabs','أدوية','30 قرص',11550,'https://cdn.chefaa.com/public/uploads/products/kansartan-plus-high-blood-pressure-300125mg-30tab-wg6q-01665394767.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10810');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26183','كابرون | (سيكلوكابرون) 500مجم | 20قرص','Kapron | (Cyklokapron) 500mg | 20Tab','أدوية','20 قرص',11000,'https://cdn.chefaa.com/public/uploads/products/kapron-cyklokapron-500mg-20tab-ihro-01669506860.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26183');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29245','كابرون | 100مجم/مل | 6امبول | 5مل','Kapron | 100Mg/Ml | 6Amp | 5Ml','أدوية','6 امبول',9000,'https://cdn.chefaa.com/public/uploads/products/kapron-100mgml-6amp-5ml-zof1-01682638048.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29245');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27792','كاست 10مجم | 10 اقراص','Kast 10mg | 10 Tabs','أدوية','10 اقراص',5200,'https://cdn.chefaa.com/public/uploads/products/kast-10mg-10tab-3oeh-01757927052.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27792');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:552','كيفن تك لصقة الظهر | لتسكين الالم | 30 جم | 7 ورقة','Kefentech Plaster | 30mg | 7 sheet','أدوية','',8500,'https://cdn.chefaa.com/public/uploads/products/1621868151kefentech-plaster-30mg-7-sheet-chefaapng','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:552');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8565','كيفليكس | مضاد حيوي | 500 مج | 12 قرص','Keflex | Antibiotic | 500 gm | 12 Tab','أدوية','12 قرص',3500,'https://cdn.chefaa.com/public/uploads/products/keflex-antibiotic-500gm-12tab-anon-1644283436.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8565');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5009','كلاجون لحصوات الكلى | 10 أكياس فواره','Kellagon Eff For Kidney Stones | 10 Sachets','أدوية','10 أكياس',5000,'https://cdn.chefaa.com/public/uploads/products/kellagon-eff-10-sachet-01736414527.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5009');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5007','كلاجون كبسول لحصوات الكلى ولمغص الكلوى | 20 كبسول','Kellagon for Kidney Stones | 20 Caps','أدوية','',5000,'https://cdn.chefaa.com/public/uploads/products/1632055720kellagon-for-kidney-stones-20capsjpg','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5007');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25734','كيماجيل سيليكون جل | 15جم','Kemagel silicone Gel | 15gm','أدوية','',75000,'https://cdn.chefaa.com/public/uploads/products/kemagel-silicone-gel-15gm-zgdu-01676829404.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25734');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27653','حبوب كيماجرا ١٠٠ مجم لضعف الانتصاب | 4 اقراص','Kemagra 100mg | 4 Tabs','أدوية','4 اقراص',1800,'https://cdn.chefaa.com/public/uploads/products/kemagra-100mg-4tab-e5ap-01672772951.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27653');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25484','مرهم كيريللا للشعر والبشرة للالتهابات والحكة والصدفية | 15 جم','Kerella | Oint | 15gm','أدوية','',2300,'https://cdn.chefaa.com/public/uploads/products/kerella-oint-15gm-8gfl-01668396419.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25484');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:130','برشام كيتوفان 50 للاسنان وللصداع ولآلام الدورة | 20 كبسول','Ketofan | Analgesic and Antipyretic | 50mg | 20 capsule','أدوية','',4500,'https://cdn.chefaa.com/public/uploads/products/1621868220ketofan-analgesic-and-antipyretic-50mg-20-capsule-chefaapng','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:130');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:35955','كيتوفان 150 مجم | 30قرص','Ketofan 150 mg | 30Tabs','أدوية','30 قرص',3900,'https://cdn.chefaa.com/public/uploads/products/ketofan-150-mg-30-tabs-rjlw-01725024353.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:35955');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27659','كيتولاك 10مجم | 20قرص','Ketolac 10mg | 20 Tabs','أدوية','20 قرص',3800,'https://cdn.chefaa.com/public/uploads/products/ketolac-10mg-20tab-ck4k-01736858105.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27659');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27658','كيتولاك 30مجم/2مل | 5امبولات','Ketolac 30mg/2ml | 5Amp','أدوية','5 امبول',6000,'https://cdn.chefaa.com/public/uploads/products/ketolac-30mg2ml-5amp-6ch6-01672773953.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27658');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31687','كيتولجين 50مجم | 30 قرص','Ketolgin 50mg | 30 Tabs','أدوية','30 قرص',3600,'https://cdn.chefaa.com/public/uploads/products/ketolgin-50mg-30tab-fmhc-01694349833.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31687');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27657','كيتولجين اس آر 200مجم | 10كبسولات','Ketolgin SR 200mg | 10 Caps','أدوية','10 كبسولات',2600,'https://cdn.chefaa.com/public/uploads/products/ketolgin-sr-200mg-10cap-bcf8-01672773791.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27657');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27664','كيتوبريك 75مجم | 20كبسولة','Ketoprek 75mg | 20Caps','أدوية','20 كبسولة',3600,'https://cdn.chefaa.com/public/uploads/products/ketoprek-75mg-20cap-b3sw-01672775599.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27664');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8282','كلاسيد مضاد حيوي 250مج | 14 قرص','Klacid Antibiotic 250mg | 14 Tabs','أدوية','14 قرص',14600,'https://cdn.chefaa.com/public/uploads/products/klacid-antibiotic-250mg-14tab-ceho-01671357635.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8282');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8086','كلاسيد مضاد حيوي 500مج | 14 قرص','Klacid Antibiotic 500mg | 14 Tabs','أدوية','14 قرص',25700,'https://cdn.chefaa.com/public/uploads/products/klacid-antibiotic-500mg-14tab-agxo-01736772442.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8086');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27778','كلاسيد إكس إل 500مجم | 14 قرص','Klacid XL 500mg | 14 Tabs','أدوية','14 قرص',29900,'https://cdn.chefaa.com/public/uploads/products/klacid-xl-500mg-14tab-lvzo-01673288648.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27778');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29255','كليمادينون أقراص klimadynon tab لعلاج أعراض انقطاع الطمث 20 مجم | 30 قرص','Klimadynon for Menopausal Symptoms 20mg | 30 Tabs','أدوية','30 قرص',31500,'https://cdn.chefaa.com/public/uploads/products/klimadynon-20mg-30tab-wfj7-01743951937.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29255');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2141','كي ال واي جل لتسهيل العلاقة الزوجية | ٤٢ جم','Kly Lubricating Jelly | 42gm','أدوية','',29500,'https://cdn.chefaa.com/public/uploads/products/1628243484kly-lubricating-jelly-42gm-chefaapng','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2141');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27390','كوكاست 10مج | 10 اقراص','Kokast 10mg | 10 Tabs','أدوية','10 اقراص',3600,'https://cdn.chefaa.com/public/uploads/products/kokast-10-mg-10-tab-9len-01690710031.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27390');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29256','كوكاست 4مج | 7 أقراص مضغ','Kokast 4mg | 7 Chewable Tabs','أدوية','7 أقراص',3700,'https://cdn.chefaa.com/public/uploads/products/kokast-4mg-7-chewable-tablet-vhdw-01682643438.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29256');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:33461','اقراص ال ارجنين ١٠٠٠ مكمل للرجال l arginine 1000 mg | ٦٠ قرص','L - Arginine | Dietary Supplement for Blood Flow & Immune System | 1000mg | 60Tabs','أدوية','',45000,'https://cdn.chefaa.com/public/uploads/products/l-arginine-mepaco-60-tabs-ydhs-01721302927.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:33461');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25893','إل - كارنيتين بلس | 20 قرص','L - Carnitine Plus | 20 Tabs','أدوية','20 قرص',11600,'https://cdn.chefaa.com/public/uploads/products/l-carnitine-plus-20tab-so9o-01736412372.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25893');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9689','لاكوفيمب مضاد للصرع 100مج | 30 قرص','Lacovimp Antiepileptic 100mg | 30 Tabs','أدوية','30 قرص',38700,'https://cdn.chefaa.com/public/uploads/products/lacovimp-antiepileptic-100mg-30tab-e4mo-01666103097.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9689');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7864','لاكتيول فورت لعلاج الاسهال | 12 كبسول','Lacteol Fort Antidiarrheal | 12 Caps','أدوية','',20000,'https://cdn.chefaa.com/public/uploads/products/lacteol-fort-antidiarrheal-12cap-bzzm-1641335888.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7864');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7865','لاكتيول فورت لعلاج الاسهال | 6 اكياس','Lacteol Fort Antidiarrheal | 6 Sachets','أدوية','6 اكياس',12000,'https://cdn.chefaa.com/public/uploads/products/16344004782975-jpg','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7865');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9746','لاكتيفينور حبوب منع الحمل lactevenor | ٣٥ قرص','Lactevenor | Contraception 0.03g | 35 Tabs','أدوية','',2500,'https://cdn.chefaa.com/public/uploads/products/lactevenor-contraception-003g-35tab-b42t-01666258813.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9746');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9654','دواء لاميكتال 100 لعلاج الصرع | 30 قرص','Lamictal Antiepileptic 100mg | 30 Tabs','أدوية','30 قرص',22400,'https://cdn.chefaa.com/public/uploads/products/lamictal-antiepileptic-100mg-30tab-c8jm-01666021921.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9654');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9204','لاميدين | لعلاج التهاب الكبد الوبائي | 150 مج | 10 اقراص','Lamidine | Hepatitis C | 150 mg | 10 Tab','أدوية','10 اقراص',6500,'https://cdn.chefaa.com/public/uploads/products/lamidine-hepatitis-c-150mg-10tab-o5fj-01665418492.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9204');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9209','لاميدين لعلاج التهاب الكبد الوبائي 100مج | 30 قرص','Lamidine Hepatitis C 100mg | 30 Tabs','أدوية','30 قرص',12300,'https://cdn.chefaa.com/public/uploads/products/lamidine-hepatitis-c-100mg-30tab-zoea-01736759343.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9209');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29272','لاميفين 125مج | 14 قرص','Lamifen 125mg | 14 Tabs','أدوية','14 قرص',7800,'https://cdn.chefaa.com/public/uploads/products/lamifen-125mg-14tab-mom5-01682697347.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29272');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9064','لاميفين مضاد للفطريات 250مج | 14 قرص','Lamifen Antifungal 250mg | 14 Tabs','أدوية','14 قرص',11200,'https://cdn.chefaa.com/public/uploads/products/lamifen-antifungal-250mg-14tab-kgza-01670515026.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9064');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:52376','لاميزيل | 1% كريم لعلاج الإلتهابات الفطرية | 15جم','Lamisil | 1% Cream For Fungal Infection | 15gm','أدوية','',1560,'https://cdn.chefaa.com/public/uploads/products/lamisil-1-15-gm-creamm4bq-01734978530.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:52376');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24382','دواء لانتوبيب 60 مجم للارتجاع وقرحة المعدة lantopep | ١٤ قرص','Lantopep 60mg | 14 Tabs','أدوية','',14000,'https://cdn.chefaa.com/public/uploads/products/lantopep-60mg-14-tab-sdjm-01731418194.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24382');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26112','لانتوس 100 وحدة دولية/مل خراطيش | 5*3مل','Lantus 100I.U/Ml Carts | 5*3ml','أدوية','',110700,'https://cdn.chefaa.com/public/uploads/products/lantus-100iuml-5cart-3ml-6uim-01746951792.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26112');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26033','لانتوس سولوستار | 100وحدة دولية/مل | 5قلم معبأ | 3مل','Lantus Solostar | 100 I.U/Ml | 5Prefilled Pen | 3Ml','أدوية','',124400,'https://cdn.chefaa.com/public/uploads/products/lantus-solostar-100-iuml-5prefilled-pen-3ml-u5fo-01669228891.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26033');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8955','لاريفيكس مضاد حيوى 500مج | 5 اقراص','Larivex Antibiotic 500mg | 5 Tabs','أدوية','5 اقراص',4600,'https://cdn.chefaa.com/public/uploads/products/larivex-antibiotic-500mg-5tab-bulo-01736859513.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8955');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10809','لازيلاكتون | خافض لضغط الدم 100/20مج | 30 قرص','Lasilactone | Antihypertensive 100/20mg | 30 Tabs','أدوية','30 قرص',18600,'https://cdn.chefaa.com/public/uploads/products/lasilactone-antihypertensive-100mg20mg-30tab-mxih-01665395042.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10809');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10850','لازيلاكتون 50/20 مجم خافض لضغط الدم | 30 قرص','Lasilactone Antihypertensive 50/20mg | 30 Tabs','أدوية','30 قرص',12600,'https://cdn.chefaa.com/public/uploads/products/lasilactone-antihypertensive-50mg20mg-30tab-s384-01664796042.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10850');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10753','لاسيكس لعلاج الضغط المرتفع 20مج/2مل | 3 امبولات','Lasix High Pressure 20mg/2ml | 3 Amp','أدوية','3 امبول',3600,'https://cdn.chefaa.com/public/uploads/products/lasix-high-pressure-20mg-3amp-xlcp-01665497237.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10753');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10726','لاسيكس لعلاج الضغط المرتفع 40مج | 24 قرص','Lasix High Pressure 40mg | 24 Tabs','أدوية','24 قرص',3000,'https://cdn.chefaa.com/public/uploads/products/lasix-high-pressure-40mg-24tab-iv9d-01665578422.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10726');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29279','لاكسيول بي | 5مجم | 250قرص','Laxeol Pi | 5Mg | 250Tab','أدوية','250 قرص',30000,'https://cdn.chefaa.com/public/uploads/products/laxeol-pi-5mg-250tab-edkb-01743214055.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29279');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25901','ال-كارنيتين شراب 300مج/مل | 30مل','L-Carnitine Syrup 300mg/ml | 30ml','أدوية','',7000,'https://cdn.chefaa.com/public/uploads/products/l-carnitine-300mgml-syrup-30ml-vnh7-01721294012.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25901');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25317','ليبل 4مجم | 14 حبيبات فموية','Lelipel 4mg | 14 Oral granules','أدوية','',9300,'https://cdn.chefaa.com/public/uploads/products/lelipel-4-mg-14-sachets-zx3v-01668172180.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25317');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29281','لينترا 150مجم | 14 كيس','Lentra 150mg | 14 Sachets','أدوية','14 كيس',22500,'https://cdn.chefaa.com/public/uploads/products/lentra-150mg-10sachets-tqqr-01785841967.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29281');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25164','ليرجيكير | 5 مجم | 30 قرص','Lergicare | 5mg | 30 tablet','أدوية','30 قرص',4200,'https://cdn.chefaa.com/public/uploads/products/lergicare-5-mg-30-tab-zt2g-01667857281.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25164');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25373','ليفانيك levanic 500 مضاد حيوي للالتهابات | 7 اقراص','Levanic 500mg | 7 Tabs','أدوية','7 اقراص',9200,'https://cdn.chefaa.com/public/uploads/products/levanic-500mg-7tab-qjek-01668263511.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25373');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25115','ليفانيك levanic 750 مضاد حيوي للالتهابات | 5 قرص','Levanic 750mg | 5 Tabs','أدوية','5 قرص',6600,'https://cdn.chefaa.com/public/uploads/products/levanic-750mg-5tab-5rec-01667837291.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25115');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24114','ليفانوكس ان مكمل غذائي | 20 كبسولة','Levanox-N Dietary Supplement | 20 Caps','أدوية','20 كبسولة',19500,'https://cdn.chefaa.com/public/uploads/products/levanox-20-cap-vkmx-01748381455.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24114');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25178','ليفسيت 5مجم | 20 قرص','Levcet 5mg | 20 Tabs','أدوية','20 قرص',8500,'https://cdn.chefaa.com/public/uploads/products/levcet-5-mg-20-tab-6g7o-01667914984.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25178');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:52402','ليفوفلوكساسين 500مجم (ايفا فارما) | 10 أقراص','Levofloxacin 500mg (Eva Pharma) | 10 Tabs','أدوية','10 أقراص',9600,'https://cdn.chefaa.com/public/uploads/products/levofloxacin-eva-500-mg-10-tab-2-stripskxco-01733849578.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:52402');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8267','ليفوفلوكساسين مضاد حيوي 750مج | 5 أقراص','Levofloxacin Antibiotic 750mg | 5 Tabs','أدوية','5 أقراص',6700,'https://cdn.chefaa.com/public/uploads/products/levofloxacin-antibiotic-750mg-5tabs-neyo-01672574519.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8267');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9484','دواء ليفوهستام نقط للاطفال الرضع للبرد والحساسية | 20 مل','Levohistam | Drops Anti-Allergic 5mg | 20ml','أدوية','',4600,'https://cdn.chefaa.com/public/uploads/products/levohistam-anti-allergic-5mg-20ml-drops-2tkz-01670422480.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9484');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9466','ليفوهيستام معلق مضاد للحساسية 5مجم/10مل | 120مل','Levohistam Susp Anti-Allergic 5mg/10ml | 120ml','أدوية','',3900,'https://cdn.chefaa.com/public/uploads/products/levohistam-anti-allergic-5mg10ml-120ml-susp-j5qv-01670423791.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9466');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25224','ليفوتافين 500مجم | 7 قرص','Levotavin 500mg | 7 Tabs','أدوية','7 قرص',9200,'https://cdn.chefaa.com/public/uploads/products/levotavin-500mg-7tab-zfd6-01667925677.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25224');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7334','ليبراكس | 30 قرص مغلف بالسكر','Librax | 30 Tabs XXXXX','أدوية','30 قرص',4800,'https://cdn.chefaa.com/public/uploads/products/librax-30tab-ev3d-01782734861.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7334');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24148','ليجنوكايين | سبراي 10% | 15مل','Lignocaine | Spray 10% | 15ml','أدوية','',3500,'https://cdn.chefaa.com/public/uploads/products/lignocaine-spray10-15ml-fmeq-01675167882.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24148');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24147','ليجنوكايين كريم5% | 20جم','Lignocaine Cream 5% | 20GM','أدوية','',2400,'https://cdn.chefaa.com/public/uploads/products/lignocaine-cream-5-20gm-7h6f-01737037455.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24147');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:48603','ليمتلس | سليب ايد ديوال للنوم | 30 قرص','Limitless | Sleep Aid Dual | 30 Tab','أدوية','30 قرص',24000,'https://cdn.chefaa.com/public/uploads/products/limitless-sleep-aid-30-tabs-3wqk-01728123190.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:48603');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:54321','لينكس نقط للاطفال بروبيوتيك linex baby drops | ٨ مل','Linex Baby Drops | 8ml','أدوية','',35000,'https://cdn.chefaa.com/public/uploads/products/linex-baby-drops-8ml-tud4-01732105939.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:54321');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28185','لينكس مكمل غذائي | 10 اكياس','Linex Dietary Supplement | 10 Sachets','أدوية','10 اكياس',22500,'https://cdn.chefaa.com/public/uploads/products/linex-10-sachets-kedq-01732105442.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28185');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31701','لينزوليد 600مج | 14 قرص','Linezolid 600mg | 14 Tabs','أدوية','14 قرص',23200,'https://cdn.chefaa.com/public/uploads/products/linezolid-600-mg-7-tab-0pt1-01736340295.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31701');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:44763','لينوروز لتقليل اعراض الدورة الشهريه وحالات انقطاع الطمث | 30 كبسولة','Linorose Reliefs the Pain for Premenstrual Syndrome & Menopausal Women | 30 Caps','أدوية','30 كبسولة',24000,'https://cdn.chefaa.com/public/uploads/products/linorose-reliefs-the-pain-for-premenstrual-syndrome-menopausal-women-30-capsules-bmld-01721910357.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:44763');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24388','ليبانثيل 300مجم | 30 قرص','Lipanthyl 300mg | 30 Tabs','أدوية','30 قرص',12600,'https://cdn.chefaa.com/public/uploads/products/lipanthyl-300mg-30-tabs-faly-01670669046.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24388');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26239','ليبانتيل سوبرا 160ملجم | 30قرص','Lipanthyl supra 160mg | 30 Tabs','أدوية','30 قرص',14100,'https://cdn.chefaa.com/public/uploads/products/lipanthyl-supra-160mg-30tab-kj6h-01669545622.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26239');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29294','ليبيكول | 40مجم | 10قرص','Lipicole | 40mg | 10Tab','أدوية','10 قرص',2520,'https://cdn.chefaa.com/public/uploads/products/lipicole-40mg-10tab-fztu-01682708788.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29294');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26273','دواء ليبيدالون 2 مجم lipidalon للكوليسترول | 30 قرص','Lipidalon | 2mg | 30Tab','أدوية','30 قرص',7800,'https://cdn.chefaa.com/public/uploads/products/lipidalon-2mg-30tab-essd-01669696569.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26273');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26271','ليبينورم | 20ملجم | 7قرص','Lipinorm | 20mg | 7Tab','أدوية','7 قرص',4000,'https://cdn.chefaa.com/public/uploads/products/lipinorm-20mg-7tab-gu8i-01669695427.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26271');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26291','ليبيتور 10مجم | 28قرص','Lipitor 10Mg | 28 Tabs','أدوية','28 قرص',34800,'https://cdn.chefaa.com/public/uploads/products/lipitor-10-mg-28-tabs-ih9q-01670881695.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26291');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26250','دواء ليبيتور ٢٠ مجم لعلاج الكوليسترول lipitor tab | ٢٨ قرص','Lipitor 20mg | 28 Tabs','أدوية','',20400,'https://cdn.chefaa.com/public/uploads/products/lipitor-20mg-28tab-jyg2-01731834601.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26250');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26753','ليبونا 10ملجم | 10أقراص','Lipona 10mg | 10Tabs','أدوية','10 أقراص',3800,'https://cdn.chefaa.com/public/uploads/products/lipona-10mg-10tab-rexj-01670312787.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26753');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25638','ليت-أب منظف ​​رغوي للوجه | 200 مل','Lit-up Facial foaming cleanser | 200Ml','أدوية','',19000,'https://cdn.chefaa.com/public/uploads/products/lit-up-facial-foaming-cleanser-200ml-nlts-01668574384.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25638');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24123','ليفاجوال | 450 ملجم | 20 كبسولة','Livagoal | 450 Mg | 20 Caps','أدوية','20 كبسولة',23800,'https://cdn.chefaa.com/public/uploads/products/livagoal-450-mg-20-cap-hwef-01666035705.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24123');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:52453','ليفيدميا 2مجم | 10 أقراص','Lividemia 2mg | 10 Tabs','أدوية','10 أقراص',15900,'https://cdn.chefaa.com/public/uploads/products/lividemia-2-mg-10-tabvrdm-01736766719.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:52453');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26062','لوجيماكس 5مجم / 50مجم | 30 قرص','Logimax 5mg / 50mg | 30 Tabs','أدوية','30 قرص',10500,'https://cdn.chefaa.com/public/uploads/products/logimax-5mg-50mg-30tab-3lfp-01669265525.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26062');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24122','لولاويست 3جم | 6 أكياس','Lolawest 3Gm | 6Sachets','أدوية','6 أكياس',9600,'https://cdn.chefaa.com/public/uploads/products/lolawest-3-gm-6-sachets-5-gm-bfxk-01666035347.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24122');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9427','لوبريكف شراب لعلاج السعال | 100مل','Loprecough Susp to Treat Cough | 100ml','أدوية','',4500,'https://cdn.chefaa.com/public/uploads/products/loprecough-to-treat-cough-100ml-susp-u8bm-01670492865.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9427');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:574','لورافاست شراب | 100مل','Lorafast Syrup | 100ml','أدوية','',1550,'https://cdn.chefaa.com/public/uploads/products/1622991138lorafast-syrup-100ml-chefaapng','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:574');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27641','لوراز | 50 /12.5مجم | 14قرص','Loraz | 50/12.5Mg | 14Tab','أدوية','14 قرص',3600,'https://cdn.chefaa.com/public/uploads/products/loraz-50125mg-14tab-xvlg-01672767535.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27641');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:47041','قطرة لوبريستيرا مرطب للعين lubristira drops | ١٥ مل','Lubristira Eye Lubricant Drops | 15ml','أدوية','',8300,'https://cdn.chefaa.com/public/uploads/products/lubristira-eye-lubricant-drops-15ml-j75n-01725969137.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:47041');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24741','لوبريفيسك قطرة للعين معقمة ومرطبة لعلاج حالات الجفاف | 10 مل','Lubrivisc | 0.1% Eye Drops | 10 Ml','أدوية','',3200,'https://cdn.chefaa.com/public/uploads/products/lubrivisc-0-1-eye-drops-10-ml-954f-01667237229.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24741');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25375','دواء لوسترال 50 مجم لعلاج الاكتئاب والقلق والرهاب | 20 قرص','Lustral | 50mg | 20 tablet','أدوية','20 قرص',13600,'https://cdn.chefaa.com/public/uploads/products/lustral-50-mg-20-tab-jlu9-01668346512.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25375');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2572','لايس نقط للانف للرضع والاطفال حديثي الولاده | 15 مل','Lyse | Nasal Drops for Children | 15ml','أدوية','',1500,'https://cdn.chefaa.com/public/uploads/products/1631098376lyse-nasal-drops-for-children-15-mljpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2572');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9491','موڤليكس | كريم | 120جم','Movelex | Cream | 120gm','أدوية','',12000,'https://cdn.chefaa.com/public/uploads/products/1638354170movelex-cream-120gm-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9491');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9492','موڤليكس | كريم | 50جم','Movelex | Cream | 50gm','أدوية','',9500,'https://cdn.chefaa.com/public/uploads/products/movelex-cream-50gm-nfqr-01719601743.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9492');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9493','موڤليكس بلس چل | 100جم','Movelex Plus Gel | 100gm','أدوية','',18000,'https://cdn.chefaa.com/public/uploads/products/1638354910movelex-plus-gel-100gm-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9493');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5448','ميوكول كريم مساج مسكن لآلام المفاصل والعضلات | 100جم','Myocool Cream | 100gm','أدوية','',13500,'https://cdn.chefaa.com/public/uploads/products/myocool-100-gm-cream-01719605750.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5448');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29903','نيو مووف أون جيل | 100مل','Neo Move On Freeze Gel | 100ml','أدوية','',29000,'https://cdn.chefaa.com/public/uploads/products/neo-move-on-freeze-gel-100ml-bwiy-01719674518.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29903');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2115','حقن نوفالجين مسكن للالم الشديد وخافض للحرارة | 3 امبولات','Novalgin | Analgesic and Pain Killer Ampoules| 3 ampoules each of 2ml 1g/2ml | acute severe or chronic severe pain and fever.','أدوية','3 امبول',3300,'https://cdn.chefaa.com/public/uploads/products/novalgin-analgesic-and-pain-killer-analgesic-ampoules-3-ampoules-each-of-2ml-acute-severe-or-chronic-severe-pain-and-high-fever-01742217738.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2115');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2116','ابلونج نوفالجين اقراص oblong novalgin للصداع والبرد | 500 مجم | 10 اقراص','Oblong Novalgin | Analgesic and Pain Killer | 10 tablets | 500mg | for severe or resistant pain and fever.','أدوية','10 اقراص',2000,'https://cdn.chefaa.com/public/uploads/products/oblong-novalgin-analgesic-and-pain-killer-10-tablets-500-mg-for-severe-or-resistant-pain-and-fever-01742217907.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2116');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5439','بنادول استنشاق البخار كولد اند فلو للبرد والانفلونزا | 10 أكياس','Panadol Cold & Flu Vapour Release + Decongestant for Effective Relief from Cold & Flu Symptoms | 10 Sachets','أدوية','10 أكياس',13000,'https://cdn.chefaa.com/public/uploads/products/panadol-vapour-release-honeylemon-01757585766.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5439');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2387','باراسيتامول مسكن و خافض حرارة 500مجم | 20 قرص','Paracetamol Antipyretic & Analgesic 500gm | 20 tab','أدوية','20 قرص',3400,'https://cdn.chefaa.com/public/uploads/products/paracetamol-antipyretic-analgesic-01722169603.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2387');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2379','بارامول ﻿مسكن و خافض للحراره 500مج | 20 قرص','Paramol ﻿Analgesic and Antipyretic 500mg | 20 Tab','أدوية','20 قرص',3800,'https://cdn.chefaa.com/public/uploads/products/paramol-500-mg-0-tab-01721735965.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2379');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25254','سينلرج لعلاج اعراض البرد والجيوب الانفية | 20 قرص','Sinlerg Pain & Sinus Relief | 20 Tabs','أدوية','20 قرص',5600,'https://cdn.chefaa.com/public/uploads/products/sinlerg-20-tab-sw6v-01675585732.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25254');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:48451','سولبادين | مسكن للالم | 24 قرص','Solpadeine | Pain Relief | 24 Caps','أدوية','24 قرص',45000,'https://cdn.chefaa.com/public/uploads/products/solpadeine-pain-relief-24-caps-369h-01727265883.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:48451');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1185','سلفاكس سي ام او فورميولا كريم | 60جم','Sulfax CMO Formula Massage Cream | 60gm','أدوية','',9500,'https://cdn.chefaa.com/public/uploads/products/sulfax-cmo-forumla-massage-cream-small-01724339774.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1185');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1187','سالفكس بلس جل تدليك مساج | 60جم','Sulfax Plus Massage Gel | 60gm','أدوية','',10000,'https://cdn.chefaa.com/public/uploads/products/1621864724sulfax-plus-massage-gel-60gm-chefaapng','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1187');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10387','فولتارين ايملجل موضعي لتخفيف الآلام والالتهابات | 25جم','Voltaren | Emulgel for Muscle & Back Pain Relief 1% | 25gm','أدوية','',3900,'https://cdn.chefaa.com/public/uploads/products/voltaren-emulgel-1-cases-of-arthritis-25g-1arc-11664277908.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10387');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:23307','فولتارين ايملجل موضعي لتخفيف الآلام والالتهابات | 50 جم','Voltaren | Emulgel for Muscle & Back Pain Relief 1% | 50gm','أدوية','',6800,'https://cdn.chefaa.com/public/uploads/products/voltaren-emulgel-for-muscle-back-pain-relief-1-50gm-iuj4-01664278107.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:23307');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:131','فولتارين اقراص 50 مجم مسكن للعظام والعضلات | 20 قرص','Voltaren Analgesic for Bones and Arthritis 50mg | 20 Tabs','أدوية','20 قرص',4800,'https://cdn.chefaa.com/public/uploads/products/1623919705voltaren-tabjpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:131');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10382','فولتارين ايملجل موضعي لتخفيف الآلام والالتهابات | 100 جم','Voltaren Emulgel for Muscle & Back Pain Relief 1% | 100gm','أدوية','',10100,'https://cdn.chefaa.com/public/uploads/products/voltaren-emulgel-1-cases-of-arthritis-100g-r7vp-01664279132.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10382');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:53834','يونيسيتامول 100مجم/مل قطرات فموية للأطفال | 15مل','Unicetamol 100mg/ml Oral Drops for Children | 15ml','أدوية','',2300,'https://cdn.chefaa.com/public/uploads/products/unicetamol-100mgml-15mloral-dropqaw3-01736952434.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:53834');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63165','هاى ماكس مساج جل | 30جم','Hi Max Massage Gel | 30gm','أدوية','',5500,'https://cdn.chefaa.com/public/uploads/products/hi-max-massage-cream-30gm-ufcd-01761824656.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63165');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:60177','نيورب | سبراى كريم مساج | 100جم','Neorub | Massage Cream Spray | 100gm','أدوية','',8500,'https://cdn.chefaa.com/public/uploads/products/neorub-100ml-spray-vjuz-01758458749.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:60177');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29902','نيو مووف أون فريز جيل | 50مل','Neo Move On Freeze Gel | 50ml','أدوية','',21000,'https://cdn.chefaa.com/public/uploads/products/neo-move-on-freeze-gel-50ml-gm4b-01719674265.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29902');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:68053','مووف مسكن للالم | 25جم','Moov Pain Reliever | 25gm','أدوية','',16500,'https://cdn.chefaa.com/public/uploads/products/moov-pain-reliever-25gm-ol2k-01777406835.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:68053');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:18182','مووف | بخاخ سريع لتسكين الآلام | 150مل','Moov | Rapid Pain Relief Spray | 150ml','أدوية','',24500,'https://cdn.chefaa.com/public/uploads/products/moov-rapid-pain-relief-spray-150-ml-syxc-01653405319.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:18182');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62618','موفاريو | مساج سبراي | 120مل','Movario | Massage Spray | 120ml','أدوية','',23000,'https://cdn.chefaa.com/public/uploads/products/adidas-best-of-the-best-deo-body-spray-150-ml-zxax-01755678842.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62618');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62581','ماكسويل | مساج جل | 100جم','Maxwell | Massage Gel | 100gm','أدوية','',8000,'https://cdn.chefaa.com/public/uploads/products/maxwell-massage-gel-100-gm-j7pr-01756161044.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62581');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:60300','لوكازاندا سبراي للفم | 60مل','Lokazanda Mouth Spray | 60ml','أدوية','',5500,'https://cdn.chefaa.com/public/uploads/products/lokazanda-mouth-spray-60ml-ni9i-01740053096.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:60300');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62570','لاستي | مساج جل | 75جم','Lusty | Massage Gel | 75gm','أدوية','',5000,'https://cdn.chefaa.com/public/uploads/products/lusty-massage-gel-75-gm-ezkf-01756084256.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62570');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:30363','كيتوفان جيل 2.5مج | 40جم','Ketofan Gel 2.5mg | 40gm','أدوية','',1100,'https://cdn.chefaa.com/public/uploads/products/ketofan-25-mg-gel-40-gm-e7eh-01696415456.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:30363');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:61066','كريوفيرد | كولد ايروسول سبراي | 150مل','Cryoverd | Cold Aresopl Spray | 150ml','أدوية','',28000,'https://cdn.chefaa.com/public/uploads/products/cryoverd-cold-aresopl-spray-150ml-ujwb-01750680410.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:61066');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73886','كامفوبلكس مساج سبراي | 200مل','Camphoplex Massage Spray | 200ml','أدوية','',19900,'https://cdn.chefaa.com/public/uploads/products/camphoplex-massage-spray-200ml-1yxb-01796398543.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73886');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62302','كامفوبلكس اكسترا مساج جل | 150جم','Camphoplex Extra Massage Gel | 150gm','أدوية','',14900,'https://cdn.chefaa.com/public/uploads/products/camphoplex-extra-massage-gel-150-gm-1u7x-01757248872.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62302');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:40284','فلكسون كريم مساج | 50جم','Flexon Massage Cream | 50gm','أدوية','',2800,'https://cdn.chefaa.com/public/uploads/products/flexon-massage-cream-50-gm-vz6m-01758271494.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:40284');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:51876','فروست | لصقة هيدروجيل مسكنة للألم | لصقة واحدة','Frost | Extra Cool Pain Relief Hydrogel Patch | 1 Patch','أدوية','',2500,'https://cdn.chefaa.com/public/uploads/products/frost-extra-cool-pain-relief-hydrogel-patch-for-bones-musclesmgwh-11733077698.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:51876');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:3334','فراكتيليا جيل (50 جرام (','Fractelia gel (50 gram)','أدوية','',3800,'https://cdn.chefaa.com/public/uploads/products/fractalia-gel-50gram-01722768240.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:3334');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:547','فاستم جل | علاج التهاب المفاصل والعضلات | 50 جم','Fastum 2.5% Topical Gel | 50gm','أدوية','',700,'https://cdn.chefaa.com/public/uploads/products/1621862963fastum-25-topical-gel-50gm-chefaapng','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:547');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:68084','فاست موف | مساج حيل | 120جم','Fast Move | Massage Gel | 120 Gm','أدوية','',20000,'https://cdn.chefaa.com/public/uploads/products/fast-move-massage-gel-120-gm-rpvf-01777456080.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:68084');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62770','سيليتاج كريم مساج | 50جم','Seletaj Massage Cream | 50gm','أدوية','',23000,'https://cdn.chefaa.com/public/uploads/products/seletaj-cream-50-gm-1o0x-01756203680.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62770');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:47326','سولفاكس | ماغنيسيوم كريم للعناية بالعضلات | 50جم','Sulfax | Magnesium cream | 50gm','أدوية','',16500,'https://cdn.chefaa.com/public/uploads/products/sulfax-magnesium-cream-50gm-nk1k-01726309657.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:47326');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:67637','سولبادين | مسكن للالم | 20قرص','Solpadeine Effervescent | 20Tabs','أدوية','20 قرص',70000,'https://cdn.chefaa.com/public/uploads/products/solpadeine-soluble-tablet-moey-01776849475.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:67637');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:48453','سولبادين | اقراص فوارة مسكنة للالم | 24 قرص','Solpadeine | Soluble Tablet | 24pcs','أدوية','24 قرص',78000,'https://cdn.chefaa.com/public/uploads/products/solpadeine-soluble-tablet-24pcs-3ags-01727266159.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:48453');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1189','سلفاكس كولد سبراي | مسكن و مضاد للروماتيزم | 200مل','Sulfax Cold Spray | Analgesic and Anti-rheumatic | 200ml','أدوية','',30000,'https://cdn.chefaa.com/public/uploads/products/1621864442sulfax-cold-spray-analgesic-and-anti-rheumatic-200ml-chefaapng','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1189');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73672','سبالاكس مساج كريم | 75جم','Spalax Massage Cream | 75gm','أدوية','',12000,'https://cdn.chefaa.com/public/uploads/products/spalax-massage-cream-75gm-rcb8-01794381119.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73672');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:71712','سالونباس ليدوكايين 4% لاصقة جل | 1 قطعة','Salonpas Lidocaine 4% Pain Relief Gel Patch | 1 Pc','أدوية','1 قطعة',14000,'https://cdn.chefaa.com/public/uploads/products/salonpas-lidocaine-4-pain-relief-gel-patch-1-pc-hrng-01784461991.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:71712');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63300','سالفكس ماغنسيوم رول أون مساج | 100 جم','Sulfax Magnesium Massage Roll On | 100 gm','أدوية','',18000,'https://cdn.chefaa.com/public/uploads/products/sulfax-magnesium-massage-roll-on-100gm-8nqg-01762271879.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63300');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:47178','زاديما جيل | 20جم','Zadema Gel | 20gm','أدوية','',650,'https://cdn.chefaa.com/public/uploads/products/zadema-gel-20-gm-dtxe-01758096603.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:47178');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:71581','ريوموف كريم مساج | 75جم','Riomove Massage Cream | 75gm','أدوية','',9000,'https://cdn.chefaa.com/public/uploads/products/riomove-massage-cream-75gm-3ku5-01783344859.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:71581');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:67712','ريستاج | جل مساج | 100جم','Restage | Massage Gel | 100gm','أدوية','',12000,'https://cdn.chefaa.com/public/uploads/products/restage-massage-gel-100-13vh-01776938397.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:67712');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:549','رابيدوس 50مجم لعلاج الصداع وآلام العظام | 30 قرص','Rapidus 50mg Treat Headache and Bone Pain | 30 Tabs','أدوية','30 قرص',9000,'https://cdn.chefaa.com/public/uploads/products/1621868329rapidus-treat-headache-and-bone-pain-50mg-20-tab-chefaapng','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:549');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:44563','ديكلوبرو كيه مسكن للالام | 10 أكياس','Diclopro K Pain Relief | 10 Sachets','أدوية','10 أكياس',3500,'https://cdn.chefaa.com/public/uploads/products/diclopro-k-pain-relief-10-sachets-chux-01720348292.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:44563');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73935','ديب فريز جل بارد فارماكون | 60مل','Deep Freeze Pharmakon Cold Gel | 60ml','أدوية','',7300,'https://cdn.chefaa.com/public/uploads/products/deep-freeze-pharmakon-cold-gel-125ml-r86w-01775327050.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73935');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:66299','ديب فريز جل بارد فارماكون | 125مل','Deep Freeze Pharmakon Cold Gel | 125ml','أدوية','',17500,'https://cdn.chefaa.com/public/uploads/products/deep-freeze-pharmakon-cold-gel-125ml-r86w-01775327050.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:66299');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29024','ديب فريز | فارماكون سبراي | 125جم','Deep Freeze | Pharmakon Spray | 125gm','أدوية','',13800,'https://cdn.chefaa.com/public/uploads/products/pharmakon-deepfreeze-massage-cold-spray-op4u-01681893246.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29024');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:46839','ديب فريز | جل | 60 جرام','Deepfreeze | Gel | 60gm','أدوية','',6500,'https://cdn.chefaa.com/public/uploads/products/deep-freeze-pain-relief-cold-gel-60g-1s4w-01725802056.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:46839');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25836','جينوفيل شراب | 250مل','Genuphil Syrup | 250ml','أدوية','',12000,'https://cdn.chefaa.com/public/uploads/products/genuphil-syrup-250-ml-i5f5-01673128798.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25836');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:49007','جريس | كماده بارد & ساخن عادية شفافة','Grace | Hot & Cold Transparent Band','أدوية','',6500,'https://cdn.chefaa.com/public/uploads/products/grace-hot-cold-transparent-band-pgnb-01728904871.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:49007');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:57032','جران موف | 20 كيس','Granmove | 20 Sachet','أدوية','20 كيس',49500,'https://cdn.chefaa.com/public/uploads/products/granmove-20-sachet-ruo1-01734950861.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:57032');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:57033','جران موف | 10 كيس','Granmove | 10 Sachet','أدوية','10 كيس',26000,'https://cdn.chefaa.com/public/uploads/products/granmove-10-sachet-kmst-01734952084.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:57033');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73910','توبافليكس برو | مساج جيل | 50جم','Topaflix-Pro | Massage Gel | 50gm','أدوية','',8000,'https://cdn.chefaa.com/public/uploads/products/topaflix-pro-massage-gel-50-gm-phxj-01796563828.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73910');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:71990','بيوفريز كول سبراي لتخفيف الالم | 118مل','Biofreeze Cool the Pain Spray | 118ml','أدوية','',49000,'https://cdn.chefaa.com/public/uploads/products/biofreeze-cool-spray-118ml-ygtp-01785020162.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:71990');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:71991','بيوفريز كول رول اون لتخفيف الالم | 89مل','Biofreeze Cool the Pain Roll On | 89ml','أدوية','',30000,'https://cdn.chefaa.com/public/uploads/products/biofreeze-cool-roll-on-89ml-idnn-01785023787.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:71991');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:71992','بيوفريز كول جل لتخفيف الالم | 118مل','Biofreeze Cool the Pain Gel | 118ml','أدوية','',25000,'https://cdn.chefaa.com/public/uploads/products/biofreeze-cool-the-pain-gel-118ml-st1l-01785024024.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:71992');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:59697','بينموف | مساج سبراي | 200مل','Benmuv | Massage Spray | 200ml','أدوية','',26000,'https://cdn.chefaa.com/public/uploads/products/benmuv-massage-spray-200ml-kevv-01738071701.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:59697');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:59695','بينموف | مساج جل | 60جم','Benmuv | Massage Gel | 60gm','أدوية','',9500,'https://cdn.chefaa.com/public/uploads/products/benmuv-massage-gel-60gm-kbz0-01738071006.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:59695');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:59696','بينموف | مساج جل | 120جم','Benmuv | Massage Gel | 120gm','أدوية','',17000,'https://cdn.chefaa.com/public/uploads/products/benmuv-massage-gel-120gm-q4rl-01738071403.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:59696');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:56081','بين ريليفر | 30كبسولة','Pain Reliefer | 30Cap','أدوية','30 كبسولة',7200,'https://cdn.chefaa.com/public/uploads/products/pain-reliefer-30cap9ulo-01736119337.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:56081');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:66169','بونو فورت 500مجم | 20كبسوله','Pono Forte 500mg | 20 Caps','أدوية','',3000,'https://cdn.chefaa.com/public/uploads/products/pono-forte-500mg-20-caps-j8co-01775056128.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:66169');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:67763','بوميرجا | جل مسكن لألم العضلات | 100جم','Pomirja | Gel | 100gm','أدوية','',18900,'https://cdn.chefaa.com/public/uploads/products/pomirja-gel-100gm-adxh-01777186654.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:67763');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:60732','بولار سبراى فروست كولد | 200مل','Polar Frost Cold Spray | 200ml','أدوية','',12500,'https://cdn.chefaa.com/public/uploads/products/polar-frost-cold-spray-200ml-mfng-01758537857.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:60732');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:68128','بنادول للأطفال و الرضع شراب مسكن وخافض للحرارة | 100مل','Panadol Baby & Infant Analgesic & Antipyretic Suspension | 100ml','أدوية','',27500,'https://cdn.chefaa.com/public/uploads/products/panadol-baby-infant-analgesic-antipyretic-suspension-100ml-3loq-01777484013.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:68128');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:23310','بنادول جوينت للمفاصل مسكن للألم | 24 قرص','Panadol Joint Extended Release Tablets for Joint Pain Relief | 24 Tabs','أدوية','24 قرص',6700,'https://cdn.chefaa.com/public/uploads/products/panadol-joint-extended-release-tablets-for-joint-pain-relief-24-tabs-wyew-01757585673.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:23310');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73584','بليمباب مساج جل | 50جم','Pelembap Massage Gel | 50 gm','أدوية','',4950,'https://cdn.chefaa.com/public/uploads/products/pelembap-massage-gel-50-gm-tt3z-01794079311.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73584');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10449','بريكسين مسكن عام للآلام 20مج | 10 اقراص','Brexin General Pain Reliever 20mg | 10 Tabs','أدوية','10 اقراص',3400,'https://cdn.chefaa.com/public/uploads/products/brexin-general-pain-reliever-20mg-10tab-wxcy-01736862370.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10449');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28989','بريستافلام 1.5% كريم | 30جم','Bristaflam 1.5% Cream | 30gm','أدوية','',2100,'https://cdn.chefaa.com/public/uploads/products/bristaflam-15-cream-30gm-mx4j-01681481318.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28989');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:66693','بريتا وين كولد سبراي | 100مل','Bretta Win Cold Spray | 100ml','أدوية','',14500,'https://cdn.chefaa.com/public/uploads/products/bretta-win-cold-spray-100ml-vyhq-01775668181.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:66693');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:68129','بانادول نايت | 20 قرص','Panadol Night | 20 Tabs','أدوية','20 قرص',34000,'https://cdn.chefaa.com/public/uploads/products/panadol-night-20-tabs-f4zj-01777484331.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:68129');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:61309','باراسيتامول 500مجم | 20 قرص (المهن)','Paracetamol 500mg | 20 Tabs (MUP)','أدوية','20 قرص',1300,'https://cdn.chefaa.com/public/uploads/products/paracetamol-500mg-20tab-mup-new-coca-01752047361.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:61309');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:60301','إليكسولايت محلول بنكهة الفراولة | 360مل','Alexolyte Solution Strawberry Flavor | 360 ml','أدوية','',4900,'https://cdn.chefaa.com/public/uploads/products/alexolyte-solution-strawberry-flavor-360-ml-b7kq-01740138281.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:60301');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:52982','أوراماكس بي | غسول فم للأطفال | 30مل','Oramax P | Children Mouth Wash | 30ml','أدوية','',6950,'https://cdn.chefaa.com/public/uploads/products/oramaxp-child-30mlmwashcfa5-01734861326.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:52982');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2377','أسبوسيد أقراص للوقاية من الجلطات 75 مجم | 20 قرص','Aspocid | To Prevent Thrombosis 75mg | 20 Tabs','أدوية','20 قرص',3300,'https://cdn.chefaa.com/public/uploads/products/aspocid-75-mg-01676207168.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2377');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4626','أدول إكسترا | 24 كبسولة','Adol Extra | 24 Caps','أدوية','24 كبسولة',5200,'https://cdn.chefaa.com/public/uploads/products/1606130728-0002-screenshot-2020-11-22-at-50531-pm-1png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4626');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62755','آر إكس | كريم المساج | 100جم','Rx Massage Cream | 100gm','أدوية','',23000,'https://cdn.chefaa.com/public/uploads/products/rx-massage-cream-100-gm-rx01-01756197040.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62755');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1190','ايبيومنتول جيل موضعي | 50جم','Ibumentol Topical Gel | 50gm','أدوية','',3350,'https://cdn.chefaa.com/public/uploads/products/ibumentol-topical-gel-01724153104.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1190');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:546','اولفين جيل مسكن ومضاد للالتهابات olfen gel | ٥٠ جم','Olfen 1% Topical Gel | 50gm','أدوية','',4200,'https://cdn.chefaa.com/public/uploads/products/olfen-1-topical-gel-50-gm-01729447751.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:546');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63587','اوستيوفورت كريم | 50جم','Osteforte Cream | 50gm','أدوية','',7495,'https://cdn.chefaa.com/public/uploads/products/osteforte-cream-50gm-jpzo-01768335652.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63587');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:52981','اوراماكس | سبراي للعناية بالفم والحلق | 30مل','Oramax | Spray for Oral Cavity Care | 30ml','أدوية','',5950,'https://cdn.chefaa.com/public/uploads/products/oramax-spray-30-mllpog-01734860784.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:52981');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63273','اوبتا ريست مساج كريم | 60جم','Optarest Massage Cream | 60gm','أدوية','',4950,'https://cdn.chefaa.com/public/uploads/products/optarest-massage-cream-60gm-mbyz-01762165375.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63273');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:50451','اكوا ايس | جل مبرد ومنعش بالمنثول | 100مل','Aqua Ice | Refreshing & Cooling Complex Gel with Menthol & Wintergreen Essential Oil | 100ml','أدوية','',28500,'https://cdn.chefaa.com/public/uploads/products/aqua-ice-refreshing-cooling-complex-gel-with-menthol-wintergreen-essential-oiltovk-01731842450.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:50451');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73934','1+1 فاست موف | مساج حيل | 120جم','1+1 Fast Move | Massage Gel | 120gm','أدوية','',23000,'https://cdn.chefaa.com/public/uploads/products/fast-move-massage-gel-120-gm-rpvf-01777456080.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73934');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1905','ميبو | مرهم للحروق السطحية والتسلخات | 30جم','Mebo | Ointment For Superficial Burns And Abrasions| 30gm','أدوية','',19000,'https://cdn.chefaa.com/public/uploads/products/1628668484mebo-exfoliation-ointment-30gm-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1905');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5093','ميكوناز جل للفم للفطريات miconaz oral gel | ٢٠ جم','Miconaz | 2% Oral Gel | 20gm','أدوية','',2300,'https://cdn.chefaa.com/public/uploads/products/1628606577miconaz-2-oral-gel-20gm-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5093');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1914','كريم مويست وان moist 1 مرطب للبشرة الجافة والحساسة | 100 مل','Moist-1 | Moisturizing Cream | 100ml','أدوية','',18000,'https://cdn.chefaa.com/public/uploads/products/moist-1-cream-100-ml-01675683907.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1914');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:6995','كريم موف مساج للعظام والعضلات moov cream | ٤٠ جم','Moov for Muscle Pain | 40gm','أدوية','',2300,'https://cdn.chefaa.com/public/uploads/products/moov-for-muscle-pain-40gm-wlvh-01719600135.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:6995');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1193','كريم نولافير مرطب للوجه والجسم nolaver cream | ٥٠ جم','Nolaver Regenerative Cream For Protected Skin | 50gm','أدوية','',9000,'https://cdn.chefaa.com/public/uploads/products/nolaver-cream-01755414056.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1193');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5096','اوراكيور جيل للفم للاطفال والكبار لعلاج التهابات الفم | 30جم','Oracure For the Treatment of Oral Infections | 30gm','أدوية','',2400,'https://cdn.chefaa.com/public/uploads/products/oracure-30-gm-gel-01720019967.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5096');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1913','اورينت ان كريم لعلاج تشققات الحلمتين والثدى اثناء الرضاعة | 50 مل','Orient - N Nipple Balm Cream | 50ml','أدوية','',7000,'https://cdn.chefaa.com/public/uploads/products/1629035429orient-n-nipple-balm-cream-50ml-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1913');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:33799','بنتابرن مرهم للحروق للأطفال والكبار | 15 جم','Pentaburn Topical Ointment | 15gm','أدوية','',6400,'https://cdn.chefaa.com/public/uploads/products/pentaburn-ointment-15-gm-fjxp-01722182818.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:33799');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5088','بريدوكايين | كريم | 15جم','Pridocaine | Cream | 15gm','أدوية','',3200,'https://cdn.chefaa.com/public/uploads/products/pridocaine-15mg-01720229814.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5088');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5449','ريلاكس مساچ كريم | 50جم','Relax Massage Cream | 50gm','أدوية','',7500,'https://cdn.chefaa.com/public/uploads/products/1629042727relax-massage-cream-50gm-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5449');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:47844','سكار اند جل لإزالة الجلد وجروح الحروق والندبات القديمة | 50جم','Scarend Gel Skin Removal Burn Wounds Old Scars | 50gm','أدوية','',30000,'https://cdn.chefaa.com/public/uploads/products/scarend-gel-skin-removal-burn-wounds-old-scars-50mg-s26x-01726850219.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:47844');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:615','كريم سكارو للجروح القديمة والندبات scaro plus cream | ٥٠ جم','Scaro | Plus Cream | 50gm','أدوية','',33000,'https://cdn.chefaa.com/public/uploads/products/scaro-plus-cream-50-gm-01664052135.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:615');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:613','سنسوديرم كريم مرطب وملطف للجلد | 50جم','Sensoderm Cream | 50gm','أدوية','',6000,'https://cdn.chefaa.com/public/uploads/products/1629106028sensoderm-cream-50gm-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:613');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:616','سيليكار | سيرم للجروح والحروق والندبات | 50جم','Silicar | Skin Serum | 50gm','أدوية','',55000,'https://cdn.chefaa.com/public/uploads/products/silicar-skin-serum-50-gm-01720453862.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:616');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5094','سولفادول بخاخ للكبار solvadol spray لالتهاب للحلق | 30مل','Solvadol Adults Throat Spray | 30ml','أدوية','',34500,'https://cdn.chefaa.com/public/uploads/products/solvadol-adults-throat-spray-30-ml-01721071900.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5094');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25722','تريتوسبوت للوجه للتفتيح وعلاج الكلف والتصغبات | 15جم','Tritospot Cream | 15gm','أدوية','',3800,'https://cdn.chefaa.com/public/uploads/products/tritospot-cream-15gm-iais-01668738984.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25722');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25725','كريم تريتوسبوت للوجه والجسم للتفتيح tritospot cream | ٣٠ جم','Tritospot Cream | 30gm','أدوية','',6600,'https://cdn.chefaa.com/public/uploads/products/tritospot-cream-30gm-0nav-01736757179.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25725');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1945','كريم يوريكير للمنطقه الحساسة وجلد الوزة urecare | ٣٠ جم','Urecare Cream | 30gm','أدوية','',2300,'https://cdn.chefaa.com/public/uploads/products/1629118622urecare-cream-30gm-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1945');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1899','زيرول كريم للجروح والندبات | 40جم','Zerol Cream | 40gm','أدوية','',30000,'https://cdn.chefaa.com/public/uploads/products/1629119403zerol-cream-40gm-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1899');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1908','زنكوديرم لوشن للوجه والجسم لعلاج الجفاف والتشققات | 120 مل','Zincoderm Skin Lotion | 120ml','أدوية','',6500,'https://cdn.chefaa.com/public/uploads/products/1629119850zincoderm-skin-lotion-120ml-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1908');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:68326','يو-كيراتو كريم | 50جم','U-Kerato Cream | 50gm','أدوية','',8850,'https://cdn.chefaa.com/public/uploads/products/u-kerato-cream-50gm-zog5-01777904684.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:68326');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:49401','وينر | كريم لعلاج جفاف الجلد | 60جم','Winner | Body Cream For Skin Dryness | 60gm','أدوية','',3500,'https://cdn.chefaa.com/public/uploads/products/winner-body-cream-for-skin-dryness-60gm-gki2-01729681257.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:49401');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28136','ويلوفنج | 2% كريم | 40جم','Wellofung | 2% Topical Cream | 40gm','أدوية','',4800,'https://cdn.chefaa.com/public/uploads/products/wellofung-2-topical-cream-40-gm-sjxb-01729677099.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28136');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:68369','هيلوزين لوسيون بخاخ | 120مل','Helozin Topical Lotion | 120ml','أدوية','',6000,'https://cdn.chefaa.com/public/uploads/products/helozin-topical-lotion-120ml-hmyt-01777984306.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:68369');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:39488','هيلوزين كريم مرطب للبشرة | 30جم','Helozin Skin Soothing Cream | 30gm','أدوية','',4500,'https://cdn.chefaa.com/public/uploads/products/helosin-cream-30g-ntnj-01759668031.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:39488');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27489','هيلاريوم | كريم | 30جم','Helarium | cream | 30gm','أدوية','',8500,'https://cdn.chefaa.com/public/uploads/products/helarium-cream-30gm-ydai-01672601467.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27489');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:67142','هيكسابيورا جل | 40 جم','Hexapura Gel Acne Treatment | 40 gm','أدوية','',22500,'https://cdn.chefaa.com/public/uploads/products/hexapura-gel-acne-treatment-40-gm-ljb7-01776351563.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:67142');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1911','هيدرو زد كريم الملطف والمرطب | 40جم','Hydro Z Cream Emollient & Moisturizing Cream | 40gm','أدوية','',5100,'https://cdn.chefaa.com/public/uploads/products/hydro-z-cream-25-gm-01783937231.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1911');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:46783','هايبر اويل جيل 5مل | 1 فيال','Hyperoil Gel 5ml | 1 Vial','أدوية','1 فيال',20000,'https://cdn.chefaa.com/public/uploads/products/hyperoil-gel-5ml-1-vial-xwfe-01725789905.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:46783');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:46781','هايبر اويل 5مل | 1 فيال','Hyperoil 5ml | 1 Vial','أدوية','1 فيال',20000,'https://cdn.chefaa.com/public/uploads/products/hyperoil-5ml-1-vial-owdq-01731232822.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:46781');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1903','هاي بانتين بلاس كريم لترطيب للبشرة وعلاج الجفاف | 60 جم','Hipanthen Plus Cream | 60gm','أدوية','',7500,'https://cdn.chefaa.com/public/uploads/products/hipanthen-plus-cream-60-gm-01724147720.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1903');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62650','نيلبيج | كريم تجديد البشرة | 60جم','Nilpig | Skin Rejuvenating Cream | 60gm','أدوية','',23000,'https://cdn.chefaa.com/public/uploads/products/nilpig-cream-60-gm-y8tg-01755690156.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62650');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:57004','نيزوديرم 2% كريم | 15جم','Nizoderm 2% Cream | 15gm','أدوية','',900,'https://cdn.chefaa.com/public/uploads/products/nizoderm-2-cream-15gm-avmo-01734854558.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:57004');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1942','نوراش | كريم علاج حمو النيل والتسلخات والحساسية | 100جم','No Rash | White Cream | 100gm','أدوية','',6000,'https://cdn.chefaa.com/public/uploads/products/1629033696no-rash-white-cream-100gm-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1942');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63206','نوتريبروكس كريم مضاد للفطريات | 15جم','Notriprox Antifungal Cream | 15gm','أدوية','',1200,'https://cdn.chefaa.com/public/uploads/products/notriprox-antifungal-cream-15gm-uevo-01762085571.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63206');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24786','نايس فيل | كريم | 30جم','Nice feel | Cream | 30gm','أدوية','',4000,'https://cdn.chefaa.com/public/uploads/products/nice-feel-cream-30gm-dkez-01729416819.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24786');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5447','ميوكول كريم مساج مسكن لآلام المفاصل والعضلات | 50جم','Myocool Cream | 50gm','أدوية','',8000,'https://cdn.chefaa.com/public/uploads/products/myocool-50gm-cream-01719605799.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5447');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5107','ميوريل سبراى مساج | 60مل','Myorel Message Spray | 60ml','أدوية','',5000,'https://cdn.chefaa.com/public/uploads/products/1628608600myorel-message-spray-60ml-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5107');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27561','ميوريل | كريم المساج | 50جم','Myorel | Massage Cream | 50gm','أدوية','',6000,'https://cdn.chefaa.com/public/uploads/products/myorel-massage-cream-50gm-izll-01672673350.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27561');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:67304','مينوكسيجرو 5% للرجال و النساء محلول رغوي موضعي | 150 جم','Minoxigrow 5% Men & Woman Topical Foam | 150 gm','أدوية','',28000,'https://cdn.chefaa.com/public/uploads/products/minoxigrow-5-men-woman-topical-foam-150-gm-zlz0-01776621220.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:67304');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63252','ميثيترال هيالو | جل مضاد للندبات | 50جم','Methytral Hyalu | Anti Scar Gel | 50gm','أدوية','',47500,'https://cdn.chefaa.com/public/uploads/products/methytral-hyalu-anti-scar-gel-50gm-rxkl-01762160442.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63252');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:39711','ميبروسين ساجا مرهم موضعي 2% | 20جم','Mupirocin Saja 2% Top Ointment | 20gm','أدوية','',8300,'https://cdn.chefaa.com/public/uploads/products/meprocin-cream-fvt7-01760258922.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:39711');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27466','مومسون | 0.1% كريم | 20 جم','Momsone | 0.1% Cream | 20gm','أدوية','',1320,'https://cdn.chefaa.com/public/uploads/products/momsone-01-cream-20-gm-35sp-01727769559.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27466');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73570','مس كاستيلاني ازرق | 15جم','Castellani Paint | 15gm','أدوية','',2500,'https://cdn.chefaa.com/public/uploads/products/castellani-paint-15gm-fo9k-01793713242.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73570');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2376','مرهم نيوهيموران للبواسير والشرخ | 12 جم','Neo Haemorrhan | Rectal Ointment | 12gm','أدوية','',750,'https://cdn.chefaa.com/public/uploads/products/neo-haemorrhan-rectal-ointment-01719673978.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2376');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:70808','مرهم حمض الساليسيليك | 15جم','Salicylic Acid Ointment | 15gm','أدوية','',800,'https://cdn.chefaa.com/public/uploads/products/salicylic-acid-ointment-15gm-s4ld-01781542985.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:70808');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:71207','محلول خلات الرصاص | 100مل','Lead Sub Acetate Solution | 100ml','أدوية','',1200,'https://cdn.chefaa.com/public/uploads/products/lead-sub-acetate-solution-100ml-r8yn-01782068302.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:71207');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:67292','مابوزنك كريم | 75 جم','Mapozinc Cream | 75 gm','أدوية','',8500,'https://cdn.chefaa.com/public/uploads/products/mapozinc-cream-75-gm-fewo-01776607694.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:67292');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:39936','ليكوفيت كريم تفتيح البشرة | 50جم','Liquovit Lightening Cream | 50mg','أدوية','',18000,'https://cdn.chefaa.com/public/uploads/products/lycovit-cream-50-mg-umch-01759227938.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:39936');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:67935','ليدسوفت | كريم لعلاج الحروق | 30جم','Lidsoft | Extra Healing Cream | 30gm','أدوية','',12000,'https://cdn.chefaa.com/public/uploads/products/lidsoft-extra-healing-cream-30gm-p4ua-01777276300.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:67935');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5090','ليجنوكايين | 5% جل | 20جم','Lignocaine | 5% Gel | 20gm','أدوية','',2400,'https://cdn.chefaa.com/public/uploads/products/1628598706lignocaine-5-cream-20gm-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5090');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5110','ليجنوكايين 2% | چل | 20جم','Lignocaine 2% | Gel | 20mg','أدوية','',750,'https://cdn.chefaa.com/public/uploads/products/1628597268lignocaine-2-gel-20mg-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5110');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63793','لاميفيكس جل لحب الشباب | 50جم','Lamivex Acne Gel | 50gm','أدوية','',11000,'https://cdn.chefaa.com/public/uploads/products/lamivex-acne-gel-50gm-lngq-01768772945.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63793');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:144','لاميزيل كريم لعلاج فطريات أصابع القدم | 15 جم','Lamisil 1% | antifungal | 15gm','أدوية','',1560,'https://cdn.chefaa.com/public/uploads/products/1628596380lamisil-1-cream-15gm-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:144');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5444','كيناكومب كريم للتسلخات وعلاج الالتهابات | 30 جم','Kenacomb | Cream | 30gm','أدوية','',3850,'https://cdn.chefaa.com/public/uploads/products/kenacomb-cream-30gm-01675178304.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5444');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27950','كيلو كوت | ادفانسد جل لعلاج الندبات | 6جم','Kelo-Cote | Advanced Formula Scar Gel Treatment | 6gm','أدوية','',35000,'https://cdn.chefaa.com/public/uploads/products/kelo-cote-sacr-gel-350-gm-s8zb-01739883457.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27950');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63765','كولدج كارباميد | كريم مرطب للجلد يوريا 10% | 50جم','Colledge Carbamide | Moisturizing Cream 10% | 50gm','أدوية','',4500,'https://cdn.chefaa.com/public/uploads/products/colledge-carbamide-moisturizing-cream-10-50gm-dtn5-01768752270.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63765');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:47282','كوزموديرم | جل لتقليل حب الشباب | 40 مل','Cosmoderm | Acne Management Gel | 40 ml','أدوية','',4995,'https://cdn.chefaa.com/public/uploads/products/cosmoderm-acne-management-gel-40-ml-qvgk-01726146986.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:47282');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:32656','كلينداسين جل موضعي | 20جم','Clindacine Topical Gel | 20gm','أدوية','',700,'https://cdn.chefaa.com/public/uploads/products/clindacine-topical-gel-20-gm-imyd-01758025956.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:32656');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29263','كريوفيرد | ايملجل كريم مساج | 50جم','Cryoverd | Massage Emulgel | 50gm','أدوية','',8500,'https://cdn.chefaa.com/public/uploads/products/cryoverd-massage-emulgel-50-gm-8qh4-01728819088.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29263');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:67899','كادي ديرم | كريم | 60جم','Kady Derm | Cream | 60gm','أدوية','',7500,'https://cdn.chefaa.com/public/uploads/products/kady-derm-cream-60gm-sezn-01777233189.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:67899');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62305','كابري توب كريم | 40جم','Capry Top Cream | 40gm','أدوية','',23000,'https://cdn.chefaa.com/public/uploads/products/capry-top-cream-40-gm-6ont-01756068839.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62305');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5062','فيوسيدين | مرهم | 20جم','Fucidine 20gm ointment','أدوية','',6900,'https://cdn.chefaa.com/public/uploads/products/fucidine-20gm-cream-01722772643.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5062');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:67457','فيوتشر | كالاماين لوشن | 50مل','Future | Calamine Lotion | 50ml','أدوية','',4200,'https://cdn.chefaa.com/public/uploads/products/future-calamine-lotion-50ml-8y9m-01776710405.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:67457');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:67456','فيوتشر | كارباميد كريم | 50جم','Future | Carbamide Cream | 50gm','أدوية','',4500,'https://cdn.chefaa.com/public/uploads/products/future-carbamide-cream-50gm-yjfp-01776710027.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:67456');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:67723','فيوتشر | فوتاسول كريم | 30جم','Future | Futusterol Cream | 30gm','أدوية','',5500,'https://cdn.chefaa.com/public/uploads/products/future-futusterol-cream-30gm-dar4-01777041480.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:67723');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:68065','فيوتشر | بانثينول كريم لترطيب البشرة | 50جم','Future | Panthenol Moisturizing Cream | 50gm','أدوية','',4400,'https://cdn.chefaa.com/public/uploads/products/future-panthenol-moisturizing-cream-50gm-jzmi-01777410907.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:68065');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:68064','فيوتشر | بانثينول كريم لترطيب البشرة | 30جم','Future | Panthenol Moisturizing Cream | 30gm','أدوية','',3000,'https://cdn.chefaa.com/public/uploads/products/future-panthenol-moisturizing-cream-30gm-8pp0-01777410744.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:68064');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:40187','فيرا سكار | جل لتحسين مظهر الندبات | 30جم','Vera Scar | Gel for Scar Improvement | 30gm','أدوية','',55500,'https://cdn.chefaa.com/public/uploads/products/vera-scar-gel-30-grams-scarro-substitute-wswn-01759141892.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:40187');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:38994','فيدرا كريم | 120جم','Phedra Cream | 120gm','أدوية','',26500,'https://cdn.chefaa.com/public/uploads/products/phaedra-cream-tm6k-01759740978.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:38994');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31588','فيتابلي | كريم لعلاج حب الشباب | 40 جم','Vetaply | Acne Cream | 40gm','أدوية','',10000,'https://cdn.chefaa.com/public/uploads/products/vetaply-acne-cream-60-gm-otjl-01728219310.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31588');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:68749','فيبرودل جل | 50جم','Fibrodel Gel | 50gm','أدوية','',68000,'https://cdn.chefaa.com/public/uploads/products/fibrodel-gel-50gm-0i29-01778608390.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:68749');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:68181','فولجا كريم | 30جم','Vulga Cream | 30gm','أدوية','',6500,'https://cdn.chefaa.com/public/uploads/products/vulga-cream-30gm-wun0-01777555828.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:68181');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:66887','فوستينوكورت كريم | 20 جم','Fostinocort Topical Cream | 20 gm','أدوية','',4300,'https://cdn.chefaa.com/public/uploads/products/fostinocort-topical-cream-20-gm-2mwb-01776167772.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:66887');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62694','فليبوفينال جل | 40جم','Phlepoveinal Gel | 40gm','أدوية','',1900,'https://cdn.chefaa.com/public/uploads/products/phlepoveinal-gel-40-gm-5rgh-01756029586.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62694');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:39658','فريندال لوشن لعلامات الحبوب والبشرة المعرضه للحبوب | 45مل','Friendal Lotion for Acne Scares & Prone Skin | 45ml','أدوية','',5000,'https://cdn.chefaa.com/public/uploads/products/friendal-lotion-45ml-h0k5-01759249211.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:39658');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1898','فاست كير | كريم مرطب للتسلخات وقرح الفراش والالتهابات','Fast Care | Cream | 50gm','أدوية','',3300,'https://cdn.chefaa.com/public/uploads/products/1628514890fast-care-cream-50gm-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1898');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:37197','فاريو كريم | 50جم','Vario Cream | 50gm','أدوية','',7000,'https://cdn.chefaa.com/public/uploads/products/vario-50g-cream-sg-weih-01759832311.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:37197');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:72769','فارماكون | كارباميد كريم | 30جم','Pharmakon | Carbamide Cream | 30gm','أدوية','',5500,'https://cdn.chefaa.com/public/uploads/products/pharmakon-carbamide-cream-30gm-dobc-01786741264.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:72769');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73590','فارسيرت جل | 30جم','Pharsert Gel | 30gm','أدوية','',6400,'https://cdn.chefaa.com/public/uploads/products/pharsert-gel-30gm-wofx-01794127741.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73590');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:37194','فاربيكيور كريم موضعي | 15جم','Farbicure Topical Cream | 15gm','أدوية','',2950,'https://cdn.chefaa.com/public/uploads/products/farpicure-15g-cream-ruoe-01759832777.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:37194');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:47148','غاماتو | جي تي ان كريم ملطف | 30جم','Gamato | GTN Cream | 30gm','أدوية','',2900,'https://cdn.chefaa.com/public/uploads/products/gamato-gtn-cream-30gm-fewc-01726055291.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:47148');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:70941','صفا كريم | 50جم','Safa Cream | 50gm','أدوية','',7000,'https://cdn.chefaa.com/public/uploads/products/safa-cream-50gm-squa-01781674934.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:70941');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5422','شامبو نيزورال للقشرة للفطريات nizoral shampoo | ٦٠ مل','Nizoral Shampoo 60 Ml','أدوية','',6800,'https://cdn.chefaa.com/public/uploads/products/nizoral-shampoo-60-ml-01719728827.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5422');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:61039','سينا | هاي جل | 50مل','Cena | High Gel | 50ml','أدوية','',25000,'https://cdn.chefaa.com/public/uploads/products/cena-high-gel-50ml-kwqp-01750670430.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:61039');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:68288','سيليراز جل لتحسين الندبات | 50جم','Silirase Gel for Scar Improvement | 50gm','أدوية','',69000,'https://cdn.chefaa.com/public/uploads/products/silirase-gel-for-scar-improvement-50gm-hea3-01777877019.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:68288');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:71512','سيكونجيل جل | 50مل','Sicongil Gel | 50ml','أدوية','',28700,'https://cdn.chefaa.com/public/uploads/products/sicongil-gel-50ml-ovzx-01782249620.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:71512');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:66867','سيريديرم جل للبشرة | 15جم','Cerederm Gel for Skin | 15gm','أدوية','',70000,'https://cdn.chefaa.com/public/uploads/products/cerederm-gel-for-skin-15gm-llwq-01776161216.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:66867');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:64138','سلفارجين 1% كريم | 20جم','Sulphargin 1% Cream | 20gm','أدوية','',2600,'https://cdn.chefaa.com/public/uploads/products/sulphargin-1-cream-20gm-qyp0-01769615765.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:64138');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2706','سكاري ميكس | جيل لندبات الوجه والجروح والحروق | 50جم','Pharmix | Scari Mix Gel | 60gm','أدوية','',15000,'https://cdn.chefaa.com/public/uploads/products/pharmix-scari-mix-gel-60-gm-01720189775.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2706');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:47022','سكارمافن | جل لازاله اثار الندبات | 50جم','Scarmaven | Gel for Scar Removal | 50gm','أدوية','',26000,'https://cdn.chefaa.com/public/uploads/products/scarmaven-gel-for-scar-removal-50gm-1avn-01725963492.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:47022');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:33753','سكار اند | جل لإزالة الجلد وجروح الحروق والندبات القديمة | 15 مجم','Scarend | Gel Skin Removal Burn Wounds Old Scars | 15mg','أدوية','',9000,'https://cdn.chefaa.com/public/uploads/products/scarend-50-gm-gel-ajpa-01726918660.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:33753');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:53644','ستراتاديرم جل مرطب مضاد للحكة والندبات للبشرة الحساسة | 50 جرام','Strataderm Softening Anti-Itching Scar Gel for Sensitive Skin | 50Gm','أدوية','',112000,'https://cdn.chefaa.com/public/uploads/products/strataderm-softening-antiitching-scar-gel-for-sensitive-skindopv-01737402719.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:53644');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2837','سبكترا جل لآثار الخياطة والجروح والحروق spectra gel | ٢٨ جم','Spectra | Gel | 28.4gm','أدوية','',87500,'https://cdn.chefaa.com/public/uploads/products/spectra-gel-284gm-01721751551.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2837');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:37896','زنكوبان كريم مرطب | 60جم','Zincopan Moisturizing Cream | 60gm','أدوية','',2200,'https://cdn.chefaa.com/public/uploads/products/zincopan-moisturizing-cream-60-gm-qhrw-01757766193.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:37896');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:61331','زادميسين مرهم موضعي | 20جم','Zadmicin Topical Ointment | 20gm','أدوية','',2600,'https://cdn.chefaa.com/public/uploads/products/zadmicin-oint-20-gm-vgtm-01752064240.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:61331');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:40100','رينوستا | كريم لتحسين مظهر الندبات | 50جم','Renosta | Cream for Scar Improvement | 50gm','أدوية','',18000,'https://cdn.chefaa.com/public/uploads/products/renosta-cream-50-ml-yonv-01759145197.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:40100');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:40883','ريلاكس مساج جل | 50جم','Relax Massage Gel | 50gm','أدوية','',8000,'https://cdn.chefaa.com/public/uploads/products/1623661807images-37jpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:40883');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:64264','ريفوك بانثينول كريم مرطب للبشرة | 30جم','Revoke Panthenol Moisturizing Cream | 30gm','أدوية','',3500,'https://cdn.chefaa.com/public/uploads/products/revoke-panthenol-moisturizing-cream-30gm-clke-01770158990.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:64264');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:37101','ريفان | كريم لعلاج اثار الحروق والجروح | 30جم','Revan | Cream for Skin Burns & Wounds | 30gm','أدوية','',4500,'https://cdn.chefaa.com/public/uploads/products/revan-30-grams-cream-barl-01759836505.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:37101');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:64262','ريتاكون جل للبشرة المعرضة لحب الشباب | 30جم','Retakon Gel for Acne Prone Skin | 30gm','أدوية','',11500,'https://cdn.chefaa.com/public/uploads/products/retakon-gel-for-acne-prone-skin-30gm-qkty-01770158183.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:64262');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:39657','ريبو كريم | 50جم','Repo Cream | 50gm','أدوية','',9000,'https://cdn.chefaa.com/public/uploads/products/repo-cream-50-grams-50u6-01759401860.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:39657');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26932','رومافين اكتي جل 1% لترطيب الجلد | 15جم','Rheumafen Acti Gel 1% Gel | 15gm','أدوية','',500,'https://cdn.chefaa.com/public/uploads/products/rheumafen-acti-gel-1-gel-15-gm-jkh3-01757852026.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26932');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:67483','روماروفا نانوسيلفر جل | 50مل','Romarova Nanosilver Gel | 50ml','أدوية','',59900,'https://cdn.chefaa.com/public/uploads/products/romarova-nanosilver-gel-50ml-4wyb-01776721540.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:67483');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62752','روما روفا نانو سيلفر جل | 50جم','Roma Rova Nano Silver Gel | 50gm','أدوية','',23000,'https://cdn.chefaa.com/public/uploads/products/romarova-nano-silver-gel-50-gm-ylxu-01756195836.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62752');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25886','روبالجين كريم | 20جم','Rubalgine Cream | 20gm','أدوية','',3500,'https://cdn.chefaa.com/public/uploads/products/rubalgine-20-gm-cream-q6ta-01759228789.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25886');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28577','راندابالين | جل 0.1% | 30 جم','Randapalene | Gel 0.1% | 30gm','أدوية','',2550,'https://cdn.chefaa.com/public/uploads/products/randapalene-01-gel-30-gm-qyp5-01728890618.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28577');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:37074','راكوتين كريم ملطف | 50جم‎','Rakuten Emollient Cream | 50gm','أدوية','',8500,'https://cdn.chefaa.com/public/uploads/products/rakutan-cream-6qfe-01737968925.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:37074');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:39499','ديفرين كريم لعلاج حب الشباب | 30جم','Differin Cream for Acne Prone Skin | 30gm','أدوية','',7000,'https://cdn.chefaa.com/public/uploads/products/differin-cream-30-grams-mzv6-01759667291.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:39499');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:65307','ديرموفيرا | لوشن موضعي لحب الشباب | 60مل','Dermovera | Topical Lotion for Acne | 60ml','أدوية','',7500,'https://cdn.chefaa.com/public/uploads/products/dermovera-topical-lotion-for-acne-60ml-5ncd-01773688842.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:65307');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:61335','ديرمازاد كريم | 20جم','Dermazad Cream | 20gm','أدوية','',2900,'https://cdn.chefaa.com/public/uploads/products/dermazad-cream-20-gm-tvrb-01752065950.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:61335');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:47262','دوبل كير جل للجلد | 50جم','Double Care Skin Gel | 50gm','أدوية','',5500,'https://cdn.chefaa.com/public/uploads/products/double-care-skin-gel-50-gm-sls8-01726139866.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:47262');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:70009','دكتور الثيا | 345 كريم لحب الشباب | 50مل','Dr Althea | 345 Relief Cream | 50ml','أدوية','',172000,'https://cdn.chefaa.com/public/uploads/products/dr-althea-345-relief-cream-50ml-6u4h-01780872350.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:70009');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5095','دكتارين | چل للفم واللثة 20مج | 40جم','Daktarin | Oral Gel 20mg | 40gm','أدوية','',3350,'https://cdn.chefaa.com/public/uploads/products/daktarin-2-gm-oral-gel-01720439638.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5095');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62762','حمض الساليسيليك مرهم بتركيز 5% | 20جم','Salicylic Acid 2% Ointment | 20gm','أدوية','',23000,'https://cdn.chefaa.com/public/uploads/products/adidas-best-of-the-best-deo-body-spray-150-ml-zxax-01755678842.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62762');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62759','حمض الساليسيليك مرهم بتركيز 20% | 20جم','Salicylic Acid 20% Ointment | 20gm','أدوية','',23000,'https://cdn.chefaa.com/public/uploads/products/salicycylic-acid-oint2020-gm-0byd-01756198930.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62759');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62761','حمض الساليسيليك مرهم بتركيز 2% | 20جم','Salicylic Acid 2% Ointment | 20gm','أدوية','',23000,'https://cdn.chefaa.com/public/uploads/products/adidas-best-of-the-best-deo-body-spray-150-ml-zxax-01755678842.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62761');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62760','حمض الساليسيليك مرهم بتركيز 10% | 20جم','Salicylic Acid 10% Ointment | 20gm','أدوية','',23000,'https://cdn.chefaa.com/public/uploads/products/salicylic-acid-oint-1020gm-1rp5-01756198882.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62760');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25074','جي تي إن | كريم | 30جم','GTN | Cream | 30gm','أدوية','',7000,'https://cdn.chefaa.com/public/uploads/products/gtn-cream-20gm-snxk-01726043856.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25074');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1944','جى.بى.سى | كريم | 100جم','J.B.C | Cream | 100gm','أدوية','',10000,'https://cdn.chefaa.com/public/uploads/products/jbc-cream-50-gm-01721748099.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1944');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:40468','جلينوساليك | مرهم | 15 جم','Glenosalic | Ointment | 15 gm','أدوية','',1440,'https://cdn.chefaa.com/public/uploads/products/glenosalic-top-oint-15-gm-z4c6-01727083705.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:40468');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:55479','جلينسرت كريم | 20جم','Glensert Cream | 20gm','أدوية','',5200,'https://cdn.chefaa.com/public/uploads/products/glensert-cream-20gm-b10sdvn-01736083358.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:55479');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:64248','جلو اليكسير | كريم لحب الشباب | 50جم','Glow Elixir | Acne Control Gel | 50gm','أدوية','',14800,'https://cdn.chefaa.com/public/uploads/products/glow-elixir-acne-control-gel-50gm-hicv-01770147519.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:64248');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:67742','جرينكس سبوتليس كريم | 40جم','Greenix Spotless Cream | 40gm','أدوية','',4000,'https://cdn.chefaa.com/public/uploads/products/greenix-spotless-cream-40gm-gd35-01777155721.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:67742');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:66261','جاراميسين كريم | 30 جم','Garamycin 0.1% Cream | 30 gm','أدوية','',3700,'https://cdn.chefaa.com/public/uploads/products/garamycin-01-cream-30-gm-tbel-01775129581.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:66261');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73707','جاراميسين بلس | كريم للبشرة | 30جم','Garamycin Plus | Skin cream | 30gm','أدوية','',5400,'https://cdn.chefaa.com/public/uploads/products/garamycin-plus-skin-cream-30gm-gxej-01794517763.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73707');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:47555','تيروماكس | 2% كريم | 50جم','Tyromax | 2% Cream | 50gm','أدوية','',17800,'https://cdn.chefaa.com/public/uploads/products/tyromax-2-cream-50gm-6whk-01726483849.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:47555');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:72897','توبيميثرين 50مجم/مل لوسيون موضعي | 50مل','Topimethrin 50mg/ml Topical Lotion | 50ml','أدوية','',5500,'https://cdn.chefaa.com/public/uploads/products/topimethrin-50mgml-topical-lotion-50ml-r6y6-01786978738.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:72897');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:56540','تراى بيتابرونات كريم | 30جم','Tri Betapronate Cream | 30gm','أدوية','',3600,'https://cdn.chefaa.com/public/uploads/products/tri-betapronate-30gm-cream-b10fvpt-01737637755.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:56540');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:32374','بيينا سوفت | كريم | 30جم','Beena Soft | Cream | 30gm','أدوية','',9800,'https://cdn.chefaa.com/public/uploads/products/beena-soft-cream-30gm-du8u-01728208266.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:32374');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:66998','بيوفورس | كريم | 40جم','Bioforce | Cream | 40gm','أدوية','',11000,'https://cdn.chefaa.com/public/uploads/products/bioforce-cream-40gm-5cwq-01776248716.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:66998');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5555','بيوفريز مسكن الألم بتقنية التبريد سبراي | 59مل','Biofreeze Cold Therapy Pain Relief Spray | 59ml','أدوية','',24500,'https://cdn.chefaa.com/public/uploads/products/1628505839biofreeze-cold-therapy-pain-relief-spray-59ml-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5555');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:49369','بيوسيرتازول | كريم موضعي 2% | 30 جم','Biosertazol | Topical Cream 2% | 30gm','أدوية','',3100,'https://cdn.chefaa.com/public/uploads/products/biosertazol-topical-cream-2-30gm-pwuw-01729670330.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:49369');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63656','بيوتيكا كريم | 50جم','Biotica Cream | 50gm','أدوية','',11700,'https://cdn.chefaa.com/public/uploads/products/biotica-cream-50gm-8t0d-01768509570.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63656');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62262','بيرنابليكس | كريم لعلاج الحروق | 100جم','Bernaplex | Start Cream | 100gm','أدوية','',12000,'https://cdn.chefaa.com/public/uploads/products/bernaplex-cream-100-gm-urbj-01756033100.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62262');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:50735','بيتنوفيت سي كريم للبشرة | 30جم','Betnovate C Skin Cream | 30gm','أدوية','',1450,'https://cdn.chefaa.com/public/uploads/products/betnovatec-01-betamethasone-3-clioquinol-creamaytx-01736853978.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:50735');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:35004','بيتادين مرهم | 60جم','Betadine Ointment | 60gm','أدوية','',1575,'https://cdn.chefaa.com/public/uploads/products/betadine-ointment-60-gm-zfip-01760087970.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:35004');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2120','بيبانثين | مرهم لتسلخات الحفاضات للطفل | 30جم','Bepanthen | Protective Baby Ointment | 30gm','أدوية','',13000,'https://cdn.chefaa.com/public/uploads/products/bepanthen-ointment-01684919148.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2120');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5097','بى.بى.سى | اسبراي بخاخ للفم | 25مل','B.B.C | Oral Spray | 25ml','أدوية','',4900,'https://cdn.chefaa.com/public/uploads/products/1628500122bbc-oral-spray-25ml-chefaajpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5097');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73294','بوم | شاور جل | 200مل','Pom | Shower Gel | 200ml','أدوية','',10000,'https://cdn.chefaa.com/public/uploads/products/pom-shower-gel-200ml-dilv-01788720704.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73294');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62703','بولي مارت جل الموضعي | 25جم','Polymart Topical Gel | 25gm','أدوية','',7500,'https://cdn.chefaa.com/public/uploads/products/polymart-gel-25-gm-wca2-01756034026.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62703');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:61027','بوكسيبو كريم مرطب للبشرة | 15جم','Boxebo Skin Emollient Cream | 15gm','أدوية','',6500,'https://cdn.chefaa.com/public/uploads/products/boxebo-skin-emollient-cream-15gm-si3g-01750594960.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:61027');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:70907','بوريك اسيد | 2٪ غسول | 60مل','Boric Acid | 2% Lotion | 60ml','أدوية','',1000,'https://cdn.chefaa.com/public/uploads/products/boric-acid-2-lotion-60ml-fi2i-01781634628.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:70907');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62257','بايميس | كريم ليلي لعلاج حب الشباب | 40جم','Baimiss | Cream | 40gm','أدوية','',12500,'https://cdn.chefaa.com/public/uploads/products/baimiss-cream-40-gm-xpre-01756029723.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62257');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73208','باور سيبت سبراي مضاد للفطريات | 200مل','Powersept Anti Fungal Spray | 200mL','أدوية','',1200,'https://cdn.chefaa.com/public/uploads/products/powersept-anti-fungal-spray-200ml-hqjw-01788481502.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73208');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62677','بانثينول كريم 5% | 20جم','Panthenol Cream 5% | 20gm','أدوية','',3500,'https://cdn.chefaa.com/public/uploads/products/panthenol-cream-5-20-gm-xizu-01755770711.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62677');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73207','بانثينول كريم 2% | 80جم','Panthenol Cream 2% | 80gm','أدوية','',12000,'https://cdn.chefaa.com/public/uploads/products/panthenol-cream-2-80gm-e5m3-01788481260.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73207');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:36867','بانثوزين لوشن مرطب للجلد | 60مل','Panthozin Emollient Lotion | 60ml','أدوية','',7500,'https://cdn.chefaa.com/public/uploads/products/pantosin-lotion-4nzp-01759909864.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:36867');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:36869','بانتوميكس | لوسيون لعلاج احمرار وحكة الجلد | 120مل','Pantomix | Lotion Treats Skin Inflammation & Itching | 120ml','أدوية','',4500,'https://cdn.chefaa.com/public/uploads/products/pantomix-120ml-lotion-wowt-01722151401.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:36869');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5111','باراسيدوز | لوشن للقمل والحشرات | 110مل','Parasidose | Lice & Nits Lotion | 110ml','أدوية','',18500,'https://cdn.chefaa.com/public/uploads/products/1629036648parasidose-lice-nits-lotion-110ml-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5111');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:1901','باتو | كريم مرطب لعلاج جفاف الجلد | 30جم','Pato | Cream | 30gm','أدوية','',3800,'https://cdn.chefaa.com/public/uploads/products/1629037027pato-cream-30gm-chefaajpeg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:1901');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:47391','إلدوكين | كريم 2% | 30 جرام','Eldoquin | 2% Cream | 30gr','أدوية','',15500,'https://cdn.chefaa.com/public/uploads/products/eldoquin-2-crema-de-30gr-9ge6-01726328088.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:47391');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:49496','أوج ديرما بروكير كريم | 15جم','AUG Derma Brucare Cream | 15gm','أدوية','',6000,'https://cdn.chefaa.com/public/uploads/products/aug-derma-brucare-cream-15gm-sd8h-01759656340.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:49496');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:60999','ايلون | اكنيلون كريم لعلاج حب الشباب | 60مل','Elone | Acnelone Anti Acne Cream | 60ml','أدوية','',15500,'https://cdn.chefaa.com/public/uploads/products/elone-acnelone-anti-acne-cream-60ml-j9x8-01750580480.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:60999');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28463','ايلوكورتين 0.1% كريم | 15جم','Elocortin 0.1% Cream | 15gm','أدوية','',1100,'https://cdn.chefaa.com/public/uploads/products/elocortin-01-cream-15-gm-vuog-01696255608.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28463');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63911','ايكوف كريم | 50جم','Ecoff Cream | 50gm','أدوية','',4950,'https://cdn.chefaa.com/public/uploads/products/ecoff-cream-50gm-lduy-01768860507.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63911');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:39812','اوستيفورت كريم | 60جم','Ostefort Cream | 60gm','أدوية','',7000,'https://cdn.chefaa.com/public/uploads/products/ostefort-60-gm-cream-ck3l-01759240739.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:39812');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73370','انكيندو مرهم | 30جم','Incendo Ointment | 30gm','أدوية','',9400,'https://cdn.chefaa.com/public/uploads/products/incendo-ointment-30gm-mwhf-01788814619.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73370');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:34953','امبيسوم 50مجم | فيال وريدي','Ambisome 50mg | IV Vial','أدوية','',236600,'https://cdn.chefaa.com/public/uploads/products/ambisome-50-mg-iv-vial-1ppu-01759367042.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:34953');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:68846','اكواكير جل مرطب ومهدئ | 15جم','Aquacare Hydrating & Soothing Gel | 15gm','أدوية','',12000,'https://cdn.chefaa.com/public/uploads/products/aquacare-hydrating-soothing-gel-15gm-gvbv-01778712871.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:68846');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:36003','اكنيميسين 2% مرهم لعلاج حب الشباب | 15جم','Aknemycin Ointment 2% for Acne Treatment | 15gm','أدوية','',500,'https://cdn.chefaa.com/public/uploads/products/aknemycin-oint-vaqu-01759925118.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:36003');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73161','اكنابلين 3% جل موضعي | 25جم','Aknapalen 0.3% Gel | 25mg','أدوية','',3400,'https://cdn.chefaa.com/public/uploads/products/aknapalen-03-gel-25mg-eksa-01788300367.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73161');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:67305','اكتي 4 بلس كريم لتفتيح البشرة | 75جم','Acti 4 Plus Whitening Cream | 75gm','أدوية','',13000,'https://cdn.chefaa.com/public/uploads/products/acti-4-plus-whitening-cream-75gm-alm1-01776621536.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:67305');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:61113','اكتامول مرهم لعلاج الحبوب | 30مل','Ichthamol Ointment | 30gm','أدوية','',1500,'https://cdn.chefaa.com/public/uploads/products/ichthamol-ointment-30gm-vugy-01750765809.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:61113');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:46977','افالون | كريم حمايه الحلمة | 30مل','Avalon | nipple care cream | 30ml','أدوية','',19500,'https://cdn.chefaa.com/public/uploads/products/avalon-nipple-care-cream-30ml-xvff-01725925279.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:46977');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:46978','افالون | سترتش مارك كريم | 70مل','Avalon | Stretch Mark Cream | 70ml','أدوية','',30000,'https://cdn.chefaa.com/public/uploads/products/avalon-stretch-mark-cream-70ml-buq9-01725925420.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:46978');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63023','ارجينتوزاد كريم موضعي | 40جم','Argentozad Topical Cream | 40gm','أدوية','',4300,'https://cdn.chefaa.com/public/uploads/products/engentozad-topical-cream-40-gm-3fdj-01761478457.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63023');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:35997','مامي ميلك مكمل غذائي للرضاعة الطبيعية | 20 كبسولة','Mami Milk Breast Feeding Supplement | 20 Caps','أدوية','20 كبسولة',15000,'https://cdn.chefaa.com/public/uploads/products/mami-milk-20-caps-gdtv-01734957099.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:35997');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10656','ماريفان | مضاد لتجلط الدم 1مج | 102 قرص','Marevan | Anticoagulant 1mg | 102 Tabs','أدوية','102 قرص',3900,'https://cdn.chefaa.com/public/uploads/products/marevan-anticoagulant-1mg-100tab-dd1a-01727437888.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10656');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24203','ماربالين كريم 0.1٪ | 30جم','Marpalene Cream 0.1% | 30GM','أدوية','',3400,'https://cdn.chefaa.com/public/uploads/products/marpalene-cream01-30gm-g5c9-01666238306.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24203');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10824','مارفيتينس علاج الضغط المرتفع 40/5/12.5مج | 30 قرص','Marvitense High Pressure 40/5/12.5mg | 30 Tabs','أدوية','30 قرص',10800,'https://cdn.chefaa.com/public/uploads/products/marvitense-high-pressure-405125mg-30tab-wzii-01665390678.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10824');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10611','اميونو ماش فيتامين سي وزنك للمناعة immuno mash | ٢٠ قرص','Mash Premiere Immuno Mash contain 500mg Vitamin C and 23.9Zinc for Immune Support | 20 Tablets','أدوية','',6000,'https://cdn.chefaa.com/public/uploads/products/immuno-mash-vitamin-c-and-zinc-500mgzinc-239mg-k4id-01709457310.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10611');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24878','شامبو كيتورال بلس للقشرة ketoral shampoo | ١٢٥ مل','Mash Premiere Ketoral Plus Shampoo for all dandruff Types | 125ml','أدوية','',9500,'https://cdn.chefaa.com/public/uploads/products/ketoral-plus-shampoo-anti-dandruff-125ml-jrzl-01709459719.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24878');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8610','ماكسدينير مضاد حيوي 250مج/5مل | 60مل شراب','Maxdinir Antibiotic 250mg/5ml | 60ml Susp','أدوية','',9200,'https://cdn.chefaa.com/public/uploads/products/1636630135syrupjpg','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8610');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8757','ماكسدينير شراب مضاد حيوي 125مج/5مل | 60مل','Maxdinir Susp Antibiotic 125mg/5ml | 60ml','أدوية','',7000,'https://cdn.chefaa.com/public/uploads/products/maxdinir-antibiotic-125mg5ml-60ml-susp-7fuu-01671024961.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8757');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10440','ماكسي كير | كريم مساج لإلتهاب وخشونة المفاصل | 75جم','Maxi Care | Joint Stiffness Massage Cream | 75gm','أدوية','',17300,'https://cdn.chefaa.com/public/uploads/products/maxi-care-joint-stiffness-75gm-massage-cream-aeo2-01666273043.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10440');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7380','ميبيفاك أقراص لعلاج أعراض القولون العصبي | 30 قرص','Mebefac sr | 200mg | 30 Scored Film Coated Tabs','أدوية','30 قرص',9900,'https://cdn.chefaa.com/public/uploads/products/mebefac-sr-200mg-30scored-film-coated-tabs-jc9y-1641229570.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7380');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8059','ميجاموكس مضاد حيوي 1جم | 14 قرص','Megamox Antibiotic 1gm | 14 Tabs','أدوية','14 قرص',17800,'https://cdn.chefaa.com/public/uploads/products/megamox-antibiotic-1mg-14tab-mbdb-01672578789.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8059');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8951','ميجاموكس شراب مضاد حيوي 457مج | 70مل','Megamox Susp Antibiotic 457mg | 70ml','أدوية','',10000,'https://cdn.chefaa.com/public/uploads/products/megamox-antibiotic-457mg-70ml-susp-yrdw-01670845762.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8951');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31294','ميلاكريست | 3 مجم | 20 فيلم قابل للذوبان في الفم','Melacryst | 3 mg | 20 Orodispersable Films','أدوية','',10000,'https://cdn.chefaa.com/public/uploads/products/melacryst-15-mg-20-orodispersable-films-rl4d-01730198741.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31294');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:56967','الميلاتونين | تنظيم دورة النوم الطبيعية | 30 كبسولة (شهد فارما)','Melatonin | Regulate Normal Sleep Cycle | 30 Caps (Shahd Pharma)','أدوية','30 كبسولة',9000,'https://cdn.chefaa.com/public/uploads/products/melatonin-regulate-normal-sleep-cycle-30-caps-shahd-pharma-s4xr-01734616817.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:56967');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9999','ميليتوفكس مت علاج السكر من النوع الثاني 12.5مجم/1000مجم | 30 قرص','Mellitofix Met Type 2 Diabetes Treatment 12.5mg/1000mg | 30 Tabs','أدوية','30 قرص',21450,'https://cdn.chefaa.com/public/uploads/products/mellitofix-met-type2-diabetes-treatment-125mg1000mg-30tab-rx56-01666709430.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9999');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9982','ميليتوفكس مت علاج السكر من النوع الثاني 12.5مج/ 500مجم | 30 قرص','Mellitofix Met Type 2 Diabetes Treatment 12.5mg/500mg | 30 Tabs','أدوية','30 قرص',19350,'https://cdn.chefaa.com/public/uploads/products/mellitofix-met-type2-diabetes-treatment-125mg500mg-uxd3-01666628981.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9982');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10165','ميليتوفكس علاج السكر من النوع الثاني 10مجم | 30 قرص','Mellitofix Type 2 Diabetes Treatment 10mg | 30 Tabs','أدوية','30 قرص',20400,'https://cdn.chefaa.com/public/uploads/products/mellitofix-type2-diabetes-treatment-10mg-30tab-yshd-01666798453.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10165');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10410','ميلوكام مسكن ألم قوي ومضاد للالتهاب 7.5 مجم | 20 قرص','Melocam To Reduce Inflammation 7.5mg | 20 Tabs','أدوية','20 قرص',1700,'https://cdn.chefaa.com/public/uploads/products/melocam-to-reduce-inflammation-75mg-20tab-6slt-01666612200.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10410');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29373','ميبافيوران 100مجم | 20 كبسولة','MepaFuran 100mg | 20 Caps','أدوية','20 كبسولة',5400,'https://cdn.chefaa.com/public/uploads/products/mepa-furan-100mg-20cap-daeb-01682789740.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29373');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:45837','ميتفورمين اكس ار 500مج | 30 قرص (ايفا فارما)','Metformin XR 500mg | 30 Tabs (Eva Pharma)','أدوية','30 قرص',6000,'https://cdn.chefaa.com/public/uploads/products/metformin-500-mg-tablet-tvoo-dukruzo5-01751961040.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:45837');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:49702','ميتفورمين اكس ار 1000مجم | 30 قرص','Metformin XR 1000Mg | 30 Tab','أدوية','30 قرص',7050,'https://cdn.chefaa.com/public/uploads/products/metformin-xr-1000mg-30tab-pfrv-01730204023.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:49702');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28337','كبسولات ميثيل فولات للحامل 800 مجم methyl folate | ٣٠ كبسولة','Methyl Folate 800mg | 30 Caps','أدوية','',15000,'https://cdn.chefaa.com/public/uploads/products/methyl-folate-30-capsules-pzz6-01696755864.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28337');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10616','ميدودرين | لعلاج انخفاض ضغط الدم 2.5مج | 20 قرص','Midodrine | Low Blood Pressure 2.5mg | 20 Tabs','أدوية','20 قرص',5000,'https://cdn.chefaa.com/public/uploads/products/midodrine-low-blood-pressure-25mg-20tab-sovj-01719588093.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10616');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31735','دواء ميني جوافة شراب للاطفال نقط | 15 مل','Mini Guava | Drops | 15 ml','أدوية','',4500,'https://cdn.chefaa.com/public/uploads/products/mini-guava-oral-drops-15-ml-ssas-01694363445.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31735');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24428','مينوكسيديل فورت 5٪ جل موضعي | 60جم','Minoxidil forte 5% Topical gel | 60Gm','أدوية','',12700,'https://cdn.chefaa.com/public/uploads/products/minoxidil-forte-5-topical-gel-60gm-izt7-01666751094.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24428');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25387','ميرتيماش 30مجم | 30 قرص','Mirtimash 30mg | 30 Tabs','أدوية','30 قرص',17700,'https://cdn.chefaa.com/public/uploads/products/mirtimash-30-mg-30-tab-er66-01668347918.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25387');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25463','كريم ميكسدرم للالتهابات والتسلخات | 15 جم','Mixderm | Cream | 15gm','أدوية','',2400,'https://cdn.chefaa.com/public/uploads/products/mixderm-cream-15gm-ctem-01668381548.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25463');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10451','موبيك | مضاد التهاب 15مج | 30 اقراص','Mobic | Anti-inflammatory 15mg | 30 Tabs','أدوية','30 اقراص',14200,'https://cdn.chefaa.com/public/uploads/products/mobic-anti-inflammatory-15mg-30tab-tomz-01719587769.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10451');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10955','مودازار لعلاج ضغط الدم المرتفع 100/25مج | 8 اقراص','Modazar High Blood Pressure 100/25mg | 8 Tabs','أدوية','8 اقراص',4100,'https://cdn.chefaa.com/public/uploads/products/modazar-high-blood-pressure-100mg-25mg-8tab-fcsg-01719597568.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10955');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:22012','مودوريتك | 30قرص','Moduretic | Tablet 30pcs','أدوية','30 قرص',4500,'https://cdn.chefaa.com/public/uploads/products/moduretic-tablet-30pcs-tzkp-01658801771.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:22012');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25380','موودابكس 50مجم | 30 قرص','Moodapex 50mg | 30 Tabs','أدوية','30 قرص',11100,'https://cdn.chefaa.com/public/uploads/products/moodapex-50-mg-30-tab-iw68-01668347134.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25380');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24267','موتيليوم | 10 ملغ | 40 قرص عن طريق الفم','‎Motilium | 10 Mg | 40 Oral Tablets','أدوية','40 قرص',10000,'https://cdn.chefaa.com/public/uploads/products/motilium-10-mg-40-tab-9z55-01666530255.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24267');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24271','موتينورم | 5 مجم شراب | 125 مل','Motinorm | 5mg Syrup | 125ml','أدوية','',3100,'https://cdn.chefaa.com/public/uploads/products/motinorm-5-mg-5-ml-susp-125-ml-j8vd-01666556216.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24271');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:34874','موفليكس ادفانس لعلاج الام العظام | 30 كبسولة','Movelex Advance Supports Joint Health | 30 Caps','أدوية','30 كبسولة',37500,'https://cdn.chefaa.com/public/uploads/products/movelex-advance-30-caps-bvym-01727590511.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:34874');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:35721','موفكسير 500/50مج | 20 قرص مغلف','Movxir 500/50mg | 20 Coated Tabs','أدوية','20 قرص',7800,'https://cdn.chefaa.com/public/uploads/products/movxir-50050mg-30-fc-tabs-41su-01726575355.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:35721');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:29402','موكسيفلوكس 0.5% قطرة عين | 5مل','Moxiflox 0.5% Eye Drops | 5ml','أدوية','',3300,'https://cdn.chefaa.com/public/uploads/products/moxiflox-05-eye-drops-5ml-xvpu-01719602034.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:29402');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8065','موكسيفلوكس مضاد حيوي 400مج | 10 اقراص','Moxiflox Antibiotic 400mg | 10 Tabs','أدوية','10 اقراص',18000,'https://cdn.chefaa.com/public/uploads/products/moxiflox-antibiotic-400mg-10tab-okjw-1641681923.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8065');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7412','دواء ميوكوستا 100 جم | لعلاج قرحة المعدة والاثنى عشر | 20 قرص','Mucosta 100gm for the Treatment of Gastric and Duodenal Ulcers | 20 Tabs','أدوية','20 قرص',11400,'https://cdn.chefaa.com/public/uploads/products/mycosta-100g-for-the-treatment-of-gastric-and-duodenal-ulcers-47gi-1641232681.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7412');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24984','ميوبيراكس 2% مرهم موضعي | 10جم','Mupirax 2% Topical Ointment | 10gm','أدوية','',4800,'https://cdn.chefaa.com/public/uploads/products/mupirax-2-oint-10-gm-6m1c-01675169737.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24984');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24421','ميكوستاتين | 100.000 وحدة دولية / مل - نقاط | 30مل','Mycostatin | 100.000 i.u. / ml Susp | 30Ml','أدوية','',850,'https://cdn.chefaa.com/public/uploads/products/mycostatin-100000-iu-ml-susp-30ml-qfro-01666749022.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24421');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10360','ميو فاست | تخفيف لالتهابات | 50جم','Myo Fast | Reducing Inflammation | 50gm','أدوية','',3000,'https://cdn.chefaa.com/public/uploads/products/myo-fast-reducing-inflammation-50g-xmmg-01719605569.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10360');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10635','ميوجريل بلس لمنع النوبات القلبية 75/75مج | 30 قرص','Myogrel Plus To Prevent Heart Attacks 75/75mg | 30 Tabs','أدوية','30 قرص',14700,'https://cdn.chefaa.com/public/uploads/products/myogrel-plus-to-prevent-heart-attacks-75-75mg-30tab-6wsd-01719671935.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10635');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26212','نابيبرادين اقراص napibradine 7.5 mg لتقليل ضربات القلب | 30 قرص','Napibradine 7.5mg | 30 Tabs','أدوية','30 قرص',24300,'https://cdn.chefaa.com/public/uploads/products/napibradine-75mg-30tab-3ksj-01669536348.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26212');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31883','نابى فيت | 100مل | 8 اقراص','Napifit | 100mg | 8 Tabs','أدوية','8 اقراص',9600,'https://cdn.chefaa.com/public/uploads/products/napifit-100mg-8-tabs-bvw7-01695026842.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31883');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24696','نابيزول 20مج | 14 كبسولة','Napizole 20mg | 14 Caps','أدوية','14 كبسولة',6200,'https://cdn.chefaa.com/public/uploads/products/napizole-omeprazole-20-mg-14-cap-4ogl-01736343239.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24696');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25136','نازوستوب نقط للأنف للكبار | 15مل','‎Nasostop Adult Nasal Drops | 15ml','أدوية','',2000,'https://cdn.chefaa.com/public/uploads/products/nasostop-0-1-adult-nasal-drops-15-ml-kkox-01667844147.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25136');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10752','ناتريليكس اس ار لعلاج احتباس السوائل في الجسم 1.5مج | 30 قرص','Natrilix SR Fluid Retention in The Body 1.5mg | 30 Tabs','أدوية','30 قرص',6400,'https://cdn.chefaa.com/public/uploads/products/natrilix-sr-fluid-retention-in-the-body-1-5mg-30tab-tpb3-01719673468.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10752');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10685','ناتريكسام لعلاج أمراض ضغط الدم 1.5/5مج | 28 قرص','Natrixam Blood Pressure Diseases 1.5/5mg | 28 Tabs','أدوية','28 قرص',8800,'https://cdn.chefaa.com/public/uploads/products/natrixam-blood-pressure-diseases-1-5-5mg-28tab-byrp-01719673640.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10685');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24993','نيوزوليد 600مجم | 3 قرص','Neozolid 600mg | 3 Tabs','أدوية','3 قرص',5200,'https://cdn.chefaa.com/public/uploads/products/neozolid-600mg-3tab-ru1u-01667660767.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24993');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:33611','نيركافيكس 40ملجم | 30 فيلم','Nercafix 40mg | 30 Orodispersable Films','أدوية','',10500,'https://cdn.chefaa.com/public/uploads/products/nercafix-40-mg-30-orodispersable-films-v7j3-01726491757.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:33611');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25524','نيورازين 100 ملجم | 20 قرص','Neurazine 100 Mg | 20 Tabs','أدوية','20 قرص',4600,'https://cdn.chefaa.com/public/uploads/products/neurazine-100-mg-20-tab-f1gq-01668432929.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25524');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24836','نيفاناك 0.1٪ قطرة للعين | 5مل','Nevanac 0.1% Eye Drops | 5ml','أدوية','',4500,'https://cdn.chefaa.com/public/uploads/products/nevanac-0-1-eye-drops-5-ml-ckfd-01667390971.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24836');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10873','نيفيلوب علاج ضغط الدم المرتفع 2.5مج | 14 قرص','Nevilob High Blood Pressure 2.5mg | 14 Tabs','أدوية','14 قرص',4600,'https://cdn.chefaa.com/public/uploads/products/nevilob-high-blood-pressure-2-5mg-14tab-rfhu-01719675948.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10873');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10734','نيفيلوب بلاس | لخفض ضغط الدم 5/25مج | 20 قرص','Nevilob Plus | To Lower Blood Pressure 5/25mg | 20 Tabs','أدوية','20 قرص',9200,'https://cdn.chefaa.com/public/uploads/products/nevilob-plus-to-lower-blood-pressure-25-5mg-20tab-oneo-01719676014.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10734');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24838','نيفكسال 0.1٪ قطرة للعين | 5مل','Nevxal 0.1 % Eye Drops | 5ml','أدوية','',2600,'https://cdn.chefaa.com/public/uploads/products/nevxal-0-1-eye-drops-5-ml-nlgr-01671526925.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24838');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25225','نيكلاف اكسترا 642.9مجم/5مل | 50مل','Newclav Extra 642.9mg / 5ml SUSP | 50ml','أدوية','',9000,'https://cdn.chefaa.com/public/uploads/products/newclav-extra-6429-mg-5ml-susp-50ml-aueh-01667927068.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25225');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7433','نيكسيكيور لعلاج حموضة وقرحة المعدة 40مج | 20 قرص مغلف','NexiCure for the Treatment of Acidity and Stomach Ulcers 40mg | 20 Coated Tabs','أدوية','20 قرص',15200,'https://cdn.chefaa.com/public/uploads/products/nexicure-for-the-treatment-of-acidity-and-stomach-ulcers-40mg-20coated-tabs-4esh-01719727627.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7433');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7454','نيكسيوم | لعلاج امراض الجهاز الهضمي 10مج | 28 كيس','Nexium | Antacid 10mg | 28 sachets','أدوية','28 كيس',36400,'https://cdn.chefaa.com/public/uploads/products/nexium-for-the-treatment-of-gastrointestinal-diseases-10mg-syrup-28sac-zvf4-01719727807.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7454');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9508','نايت كالم | علاج الأرق | 1 مج | 20 قرص','Night Calm | Insomnia Cure | 1 mg | 20 Tab XXXX','أدوية','20 قرص',6000,'https://cdn.chefaa.com/public/uploads/products/night-calm-insomnia-cure-1mg-20tab-bvjk-01665674267.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9508');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31265','نو جرافيديا | 12 لبوس مهبلي','No Gravida | 12 Vaginal Suppository','أدوية','12 لبوس',8000,'https://cdn.chefaa.com/public/uploads/products/no-gravida-12-vaginal-suppository-agdu-11726141567.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31265');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26084','نولفاديكس | 10 ملغ | 30 قرص','Nolvadex | 10mg | 30 Tablet','أدوية','30 قرص',16000,'https://cdn.chefaa.com/public/uploads/products/nolvadex-10-mg-30-tab-p8wv-01669284368.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26084');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9749','نوروكارمينا اقراص منع الحمل norocarmena tab | ٢١ قرص','Norocarmena | Contraceptive 3/0.03mg | 21 Tabs','أدوية','',10200,'https://cdn.chefaa.com/public/uploads/products/norocarmena-contraceptive-3mg003mg-21tab-pc3b-01719729556.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9749');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10813','نورفاسك لعلاج ارتفاع ضغط الدم 10مج | 15 قرص','Norvasc High Blood Pressure 10mg | 15 Tabs','أدوية','15 قرص',9600,'https://cdn.chefaa.com/public/uploads/products/norvasc-high-blood-pressure-10mg-15tab-i8aj-01719765179.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10813');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10754','نورفاسك لعلاج ارتفاع ضغط الدم 5مج | 30 قرص','Norvasc High Blood Pressure 5mg | 30 Tabs','أدوية','30 قرص',16200,'https://cdn.chefaa.com/public/uploads/products/norvasc-high-blood-pressure-5mg-30tab-zxng-01719765128.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10754');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25145','نوتوسيل | 20مج شراب | 60مل','Notussil | 20mg Syrup | 60ml','أدوية','',4600,'https://cdn.chefaa.com/public/uploads/products/notussil-susp-60-ml-wjkm-01674570833.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25145');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9338','نوتيوسيل مهدئ للسعال | 120مل شراب','Notussil Cough Reliever | 120ml Susp','أدوية','',7100,'https://cdn.chefaa.com/public/uploads/products/notussil-cough-reliever-60ml-susp-exqa-01700469778.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9338');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25237','اقراص نوفا سي ان nova c n للصداع والبرد | 20 قرص','Nova-C-N | Common Cold - Analgesic - Headache - Antipyretic & Anti-Histaminic | 20 Tabs','أدوية','20 قرص',4300,'https://cdn.chefaa.com/public/uploads/products/nova-c-n-20-tab-zx5n-01676208222.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25237');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24629','كريم نوفكس بانثينول للوجه novex panthenol مرطب | 30 جرام','Novex Panthenol | Cream | 30gm','أدوية','',5000,'https://cdn.chefaa.com/public/uploads/products/novex-panthenol-cream-30gm-knmj-01667201826.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24629');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25320','أوكتوفنت سي آر 4مجم | 20 قرص','Octovent Cr 4mg | 20 Tabs','أدوية','20 قرص',2400,'https://cdn.chefaa.com/public/uploads/products/octovent-cr-4-mg-20-tab-zgve-01737037815.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25320');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:21419','سبراي اوف للناموس للاطفال والكبار | 200 مل','Off | Spray Mosquito Repellent | 200ml','أدوية','',21000,'https://cdn.chefaa.com/public/uploads/products/off-spray-ds1t-01755339238.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:21419');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10392','اوفلام مضاد للإلتهاب 50مج | 20 قرص','Oflam Anti inflammatory 50mg | 20 Tabs','أدوية','20 قرص',4800,'https://cdn.chefaa.com/public/uploads/products/oflam-anti-inflammatory-50mg-20tab-chfm-01719932521.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10392');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25046','اوفوسيدك 1٪ قطرة للعين | 5مل','Ofusidic 1% Eye Drops | 5ml','أدوية','',2800,'https://cdn.chefaa.com/public/uploads/products/ofusidic-1-eye-drops-5-gm-grko-01667746062.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25046');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9594','اولابيكس لعلاج الفصام 10مج | 30 قرص','Olapex Schizophrenia 10mg | 30 Tabs','أدوية','30 قرص',23400,'https://cdn.chefaa.com/public/uploads/products/olapex-schizophrenia-10mg-30tab-sg9u-01665939569.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9594');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10610','اوميجاسيف كبسولات لدعم صحة القلب والوقاية من تصلب الشرايين | 30 كبسولة','Omegaseef Reduces Triglycerides | 30 Caps','أدوية','30 كبسولة',13500,'https://cdn.chefaa.com/public/uploads/products/omegaseef-reduces-triglycerides-30cap-aoim-01666255836.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10610');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24469','أوميباك اوميبرازول 20 مجم كبسولات لعلاج الحموضة وقرح المعدة | 14 كبسولة','Omepak 20 Mg | 14 Caps','أدوية','14 كبسولة',5000,'https://cdn.chefaa.com/public/uploads/products/omepak-40-mg-14-cap-wndm-01666781761.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24469');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7453','أوميباك اوميبرازول 40 مجم كبسولات لعلاج الحموضة وقرح المعدة | 14 كبسولة','Omepak Antacid 40mg | 14 Caps','أدوية','14 كبسولة',6700,'https://cdn.chefaa.com/public/uploads/products/omepak-for-the-treatment-of-acidity-and-stomach-ulcers-40mg-14cap-jge3-1641234600.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7453');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7417','اوميز لعلاج الحموضة وقرحة المعدة 20مج | 14 قرص','Omez for the Treatment of Acidity and Stomach Ulcers 20gm | 14 Caps','أدوية','14 قرص',5600,'https://cdn.chefaa.com/public/uploads/products/omez-20g-for-the-treatment-of-acidity-and-stomach-ulcers-rjpx-01720017944.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7417');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4919','أومنيك أوكاس لتضخم البروستاتا | 30 قرص','Omnic Ocas for Enlarged Prostate | 30 Tabs','أدوية','30 قرص',28200,'https://cdn.chefaa.com/public/uploads/products/omnic-ocas-4-mg-30-tab-01721567059.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4919');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24898','اوبتيدكس تي قطرة عين | 5مل','Optidex T Eye Drop | 5ml','أدوية','',4800,'https://cdn.chefaa.com/public/uploads/products/optidex-t-eye-drops-5-ml-lyor-01667471037.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24898');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24852','أوركاديكسولين قطرة للعين | 5مل','Orchadexoline Eye Drops | 5ml','أدوية','',2700,'https://cdn.chefaa.com/public/uploads/products/orchadexoline-eye-drops-5-ml-pxxx-01667399491.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24852');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24932','اوركينوهيست 0.25% نقط للعين | 3مل','Orchinohist 0.25% Eye Drops | 3ml','أدوية','',5300,'https://cdn.chefaa.com/public/uploads/products/orchinohist-0-25-eye-drops-3-ml-uwv9-01667479679.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24932');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24413','اوركس بخاخ orex spray مطهر للفم والحلق | 60 مل','Orex Spray for Oral Cavity Care Mouth wash | 60ml','أدوية','',7950,'https://cdn.chefaa.com/public/uploads/products/orex-oral-cavity-spray-mouth-wash-60ml-hxrx-01666744378.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24413');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:36193','او ار اس فوار املاح لمعالجة الجفاف | 10 أكياس','ORS Rehydration Salt | 10 Sachets','أدوية','10 أكياس',4000,'https://cdn.chefaa.com/public/uploads/products/ors-solution-sachets-d7va-01721556327.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:36193');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10443','اوست ماب مسكن للالم 60مج | 20 كبسولة','Ost Map Pain Reliever 60mg | 20 Caps','أدوية','20 كبسولة',5400,'https://cdn.chefaa.com/public/uploads/products/ost-map-pain-reliever-60mg-20cap-tvyz-01720061420.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10443');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9713','اوكساليبتال مضاد للصرع 300مج | 30 قرص','Oxaleptal Antiepileptic 300mg | 30 Tabs','أدوية','30 قرص',18000,'https://cdn.chefaa.com/public/uploads/products/oxaleptal-antiepileptic-300mg-30tab-8vmw-01720062159.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9713');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9674','اوكساليبتال مضاد للصرع 600مج | 30 قرص','Oxaleptal Antiepileptic 600mg | 30 Tabs','أدوية','30 قرص',30300,'https://cdn.chefaa.com/public/uploads/products/oxaleptal-antiepileptic-600mg-30tab-hufu-01666101249.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9674');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9747','اوكسيبروجيست حقن منع الحمل ٣ شهور oxyprogest vial | ١ حقنة','Oxyprogest | Contraception 150mg/1ml | 1 Vial','أدوية','',2900,'https://cdn.chefaa.com/public/uploads/products/oxyprogest-contraception-150mg1ml-1vial-6mxs-01666258909.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9747');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7451','بانتازول سوفاليو فارما 40مجم قرحة المعدة والأثني عشر | 14 قرص','Pantazol Sovalue Pharma For Gastric and Duodenal Ulcers 40mg | 14 Tabs','أدوية','14 قرص',10400,'https://cdn.chefaa.com/public/uploads/products/pantazol-for-the-treatment-of-gastric-and-duodenal-ulcers-14tab-anxs-01753187788.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7451');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7410','بانتولوك 20جم لعلاج قرحة المعدة | 14 قرص','Pantoloc 20gm to Treat Stomach Ulcers | 14 Tabs','أدوية','14 قرص',5600,'https://cdn.chefaa.com/public/uploads/products/bantulok-20g-to-treat-stomach-ulcers-ce7v-01720063383.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7410');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24475','بانتولوك 40مجم | 14 قرص','Pantoloc 40mg | 14 Tabs','أدوية','14 قرص',10200,'https://cdn.chefaa.com/public/uploads/products/pantoloc-40-mg-14-tab-6c0m-01672584272.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24475');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7457','باريت ٢٠ pariet اقراص لعلاج الحموضة الشديدة والارتجاع | 14 قرص','Pariet | GIT ulcers | 20 mg | 14 tablets','أدوية','14 قرص',14200,'https://cdn.chefaa.com/public/uploads/products/pariet-for-the-treatment-of-gastric-and-duodenal-ulcers-20mg-14tab-qlmq-01664207302.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7457');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:49397','باروفين 500مجم | 30 قرص','Parofen 500mg | 30 Tabs','أدوية','30 قرص',6900,'https://cdn.chefaa.com/public/uploads/products/parofen-500mg-30-tabs-ks97-01729680172.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:49397');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31111','باروكسديب سي آر | 25 مج | 30 قرص','Paroxedep CR | 25 mg | 30 Tabs','أدوية','30 قرص',9900,'https://cdn.chefaa.com/public/uploads/products/paroxedep-cr-25-mg-30-tabs-flk5-01730189570.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31111');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25402','باروكستين 20 ملغ | 30 قرص','Paroxetine 20 Mg | 30 Tabs','أدوية','30 قرص',9300,'https://cdn.chefaa.com/public/uploads/products/paroxetine-20-mg-30-tab-zyog-01668356314.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25402');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25379','باروكسيتين سى ار | 25 ملجم | 30 قرص','Paroxetine cr | 25mg | 30 tablet','أدوية','30 قرص',10500,'https://cdn.chefaa.com/public/uploads/products/paroxetine-cr-25-mg-30-tab-jxma-01668347030.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25379');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9719','بيبون بلس لعلاج التهاب البروستاتا | 20 كبسولة','Pepon Plus For the Treatment of Prostatitis | 20 Caps','أدوية','20 كبسولة',15000,'https://cdn.chefaa.com/public/uploads/products/pepon-plus-for-the-treatment-of-prostatitis-20cap-xzfk-01736411279.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9719');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4916','بيبون لعلاج البروستاتا | 30 كبسول','Pepon Prostate Treatment | 30 Caps','أدوية','',6000,'https://cdn.chefaa.com/public/uploads/products/1631793735pepon-prostate-treatment-30-capjpg','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4916');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7418','بيبزول | لعلاج الحموضة وقرحة المعدة 40مج | 14 كبسولة','Pepzol | For The Treatment of Acidity and Stomach Ulcers 40mg | 14 Caps','أدوية','14 كبسولة',8100,'https://cdn.chefaa.com/public/uploads/products/pepzol-40g-for-the-treatment-of-acidity-and-stomach-ulcers-ihjf-01720187735.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7418');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24429','بخاخ برفكتوديل 5% للشعر المتساقط perfectodil | ٦٠ مل','Perfectodil Men''s 5% Topical Solution for Hair Loss Treatment | 60ml','أدوية','',9700,'https://cdn.chefaa.com/public/uploads/products/perfectodil-5-sol-60ml-hqvx-01676199135.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24429');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24426','بيرفورما اكسترا | 5٪ محلول موضعي | 60مل','Performa extra | 5% topical solution | 60Ml','أدوية','',15600,'https://cdn.chefaa.com/public/uploads/products/performa-extra-5-topical-solution-60ml-ybtu-01666750557.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24426');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27874','بيرلوك 40مجم | 14 قرص','Perloc 40mg | 14 Tabs','أدوية','14 قرص',7500,'https://cdn.chefaa.com/public/uploads/products/perloc-14-tablet-lgcv-01736859678.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27874');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:35370','بترو مكسن قوي 400مج\600مج\40مج | 30 قرص','Petro Analgesic & Antipyretic 400mg\600mg\40mg | 30 Tabs','أدوية','30 قرص',6900,'https://cdn.chefaa.com/public/uploads/products/petro-20tabs-dxjx-dup258ln-01711662507.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:35370');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25426','فينيتين 50 مجم | 50 كبسولة','Phenytin 50 mg | 50 Caps','أدوية','50 كبسولة',1600,'https://cdn.chefaa.com/public/uploads/products/phenytin-epanutin-50-mg-50-cap-ii39-01736862456.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25426');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10044','اقراص بيومبريد ٣٠/٤ لعلاج السكر ى | 30 قرص','Piompride Diabetes 30/4mg | 30 Tabs','أدوية','30 قرص',5850,'https://cdn.chefaa.com/public/uploads/products/biombride-diabetes-304mg-30tab-l30i-01720190953.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10044');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25331','بى كى ميرز pk merz اقراص مضاد للفيروسات للكبار | 30 قرص','Pk-merz | 100mg | 30 tablet','أدوية','30 قرص',8100,'https://cdn.chefaa.com/public/uploads/products/pk-merz-100-mg-30-tab-dtk2-01668178240.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25331');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10651','بلافيكس علاج الجلطات 75مج | 28 قرص','Plavix Thrombosis Treatment 75mg | 28 Tabs','أدوية','28 قرص',31100,'https://cdn.chefaa.com/public/uploads/products/plavix-thrombosis-treatment-75mg-28tab-jxen-01720192016.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10651');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10815','بلنديل لعلاج ارتفاع ضغط الدم 10ملجم | 30 قرص','Plendil High Blood Pressure 10mg | 30 Tabs','أدوية','30 قرص',11300,'https://cdn.chefaa.com/public/uploads/products/plendil-high-blood-pressure-10mg-30tab-ges1-01720192275.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10815');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25460','بوليدرم | كريم | 20جرام','Polyderm | Cream | 20gm','أدوية','',2100,'https://cdn.chefaa.com/public/uploads/products/polyderm-cream-20gm-bjl3-01687644583.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25460');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24723','بولي فريش 0.2٪ قطرات | 20 × 4مل','Polyfresh 0.2% Drops | 20 × 4ml','أدوية','',9500,'https://cdn.chefaa.com/public/uploads/products/polyfresh-0-2-sdu-eye-drops-20-x-0-4-ml-mvif-01667231526.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24723');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24733','بولي فريش ادفانسد نقط للعين | 10مل','Polyfresh Advanced Eye Drops | 10ml','أدوية','',16000,'https://cdn.chefaa.com/public/uploads/products/polyfresh-advanced-eye-drops-10-ml-ltbn-01667234509.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24733');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10609','برافوتين مكمل غذائي لعلاج الانيميا 100مجم | 30 كيس','Pravotin Dietary Supplement to Treat Anemia 100mg | 30 Sachets','أدوية','30 كيس',36000,'https://cdn.chefaa.com/public/uploads/products/pravotin-to-treat-anemia-100mg-30sach-8r57-01720229518.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10609');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10607','برافوتين لعلاج الانيميا 100مج | 14 كيس','Pravotin Treat Anemia 100mg | 14 Sachets','أدوية','14 كيس',20500,'https://cdn.chefaa.com/public/uploads/products/pravotin-to-treat-anemia-100mg-14sach-9iab-01720229485.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10607');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10267','برينوريلاكس باسط للعضلات 30مج | 10 كبسولات','Prinorelax Muscle Stretcher 30mg | 10 Caps','أدوية','10 كبسولات',4200,'https://cdn.chefaa.com/public/uploads/products/prinorelax-muscle-stretcher-30g-10cap-1rte-01669645314.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10267');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9906','لبوس برونتوجيست 400 مجم لتثبيت الحمل | 30 لبوسة','Prontogest | Stabilize Pregnancy | 400 mg | 30 Supp','أدوية','30 لبوس',37200,'https://cdn.chefaa.com/public/uploads/products/prontogest-stabilize-pregnancy-400mg-30supp-lkmt-01720234332.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9906');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9908','برونتوجيست | لتثبيت الحمل | 100 مج/2 مل | 10 امبولات','Prontogest | to Stabilize Pregnancy | 100 mg/2 ml | 10 Ampoules','أدوية','10 امبول',24000,'https://cdn.chefaa.com/public/uploads/products/prontogest-to-stabilize-pregnancy-100mg2ml-10vial-citp-01720234282.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9908');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25465','كريم بروباميثون للالتهابات propamethone | ٢٠ جم','Propamethone Cream | 20gm','أدوية','',3000,'https://cdn.chefaa.com/public/uploads/products/propamethone-cream-20gm-dy8z-01668382604.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25465');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4929','بروستاكيور كبسولات لتضخم البروستاتا 50مجم | 20 كبسول','Prostacure for Prostate Congestion 50mg | 20 Caps','أدوية','',9400,'https://cdn.chefaa.com/public/uploads/products/prostacure-50-mg-20-cap-01722167754.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4929');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4932','بروستيترول اقراص 10 مجم للبروستاتا prostetrol tab | ٣٠ قرص','Prostetrol for Prostate Problems 10mg | 30 Tabs','أدوية','',6450,'https://cdn.chefaa.com/public/uploads/products/prostetrol-10-mg-30-tab-01736759477.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4932');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5000','بروكسيمول لالتهابات المسالك البوليه | 60جم فوار','Proximol UTI infections Eff. Granules | 60gm','أدوية','',5200,'https://cdn.chefaa.com/public/uploads/products/proximol-compound-eff-granules-60-gm-01720234752.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5000');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24130','بروكاسوفت 2 مجم للامساك | 14 قرص','Prucasoft 2mg | 14 Tabs','أدوية','14 قرص',11800,'https://cdn.chefaa.com/public/uploads/products/prucasoft-2-mg-14-tab-t9de-01673122227.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24130');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24956','بلميكورت | 0.25مج/مل | 20*2مل','Pulmicort | 0.25mg/ml Susp | 20*2ml','أدوية','',56400,'https://cdn.chefaa.com/public/uploads/products/pulmicort-025mgml-20-nebulizer-vial-susp-d7r2-01674658670.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24956');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9585','كويتابكس لعلاج الارهاق والهياج العصبى 100مج | 30 قرص','Quitapex Fatigue and Nervous Agitation 100mg | 30 Tabs','أدوية','30 قرص',18600,'https://cdn.chefaa.com/public/uploads/products/quitapex-fatigue-and-nervous-agitation-100mg-30tab-1wel-01665937567.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9585');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9622','كويتابكس لعلاج الارهاق والهياج العصبى 200مج | 30 قرص','Quitapex Fatigue and Nervous Agitation 200mg | 30 Tabs','أدوية','30 قرص',26100,'https://cdn.chefaa.com/public/uploads/products/quitapex-fatigue-and-nervous-agitation-200mg-30tab-jdxr-01666017075.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9622');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9575','كويتابكس لعلاج الارهاق والهياج العصبى 25مج | 30 قرص','Quitapex Fatigue and Nervous Agitation 25mg | 30 Tabs','أدوية','30 قرص',8700,'https://cdn.chefaa.com/public/uploads/products/quitapex-fatigue-and-nervous-agitation-25mg-30tab-3376-01665935575.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9575');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9607','كويتابكس إكس آر | لعلاج الارهاق والهياج العصبى | 300 مج | 30 قرص','Quitapex XR | Fatigue and Nervous Agitation | 300 mg | 30 Tab','أدوية','30 قرص',33600,'https://cdn.chefaa.com/public/uploads/products/quitapex-xr-fatigue-and-nervous-agitation-300mg-30tab-xuky-01666013938.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9607');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9621','كويتابكس إكس آر لعلاج الارهاق والهياج العصبى 400مج | 30 قرص','Quitapex XR Fatigue and Nervous Agitation 400mg | 30 Tabs','أدوية','30 قرص',38700,'https://cdn.chefaa.com/public/uploads/products/quitapex-xr-fatigue-and-nervous-agitation-400mg-30tab-etrg-01720235964.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9621');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25335','راميكسول 0.25مج | 30 قرص','Ramixole 0.25mg | 30 Tabs','أدوية','30 قرص',4800,'https://cdn.chefaa.com/public/uploads/products/ramixole-0-25-mg-30-tab-wver-01685524475.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25335');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24490','فوار راني ف للحموضة وعسر الهضم والانتفاخ | 6 أكياس','Rani – F | 20 Mg | 6 Sachets','أدوية','6 أكياس',4200,'https://cdn.chefaa.com/public/uploads/products/rani-f-famotidine-20-mg-eff-6-sachets-ibmc-01666789178.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24490');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10356','ريكوكسيبرايت | لعلاج التهاب المفاصل 120مج | 7 اقراص','Recoxibright | Arthritis 120mg | 7 Tabs','أدوية','7 اقراص',8800,'https://cdn.chefaa.com/public/uploads/products/recoxibright-arthritis-120mg-7tab-esxq-01669045543.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10356');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10363','ريكوكسيبرايت لعلاج التهاب المفاصل 60مج | 20 قرص','Recoxibright Arthritis 60mg | 20 Tabs','أدوية','20 قرص',18800,'https://cdn.chefaa.com/public/uploads/products/recoxibright-arthritis-60mg-20tab-oocr-01720236871.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10363');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10341','ريكوكسيبرايت لعلاج التهاب المفاصل 90مج | 30 قرص','Recoxibright Arthritis 90mg | 30 Tabs','أدوية','30 قرص',29700,'https://cdn.chefaa.com/public/uploads/products/recoxibright-arthritis-90mg-30tab-fcbz-01720236922.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10341');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28076','ريجيماكس 120مج | 30 كبسولة','Regimax 120mg | 30 Caps','أدوية','30 كبسولة',24000,'https://cdn.chefaa.com/public/uploads/products/regimax-120mg-30cap-v1bz-01673888837.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28076');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24570','ريجو كريم للشعر | 100جم','Rego Hair Cream | 100gm','أدوية','',17000,'https://cdn.chefaa.com/public/uploads/products/rego-hair-cream-100gm-vgvq-01667089110.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24570');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24573','ريجو شامبو للشعر | 250مل','Rego Hair shampoo | 250ml','أدوية','',19000,'https://cdn.chefaa.com/public/uploads/products/rego-hair-shampoo-250ml-eb8w-01667093925.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24573');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10282','ريلاكسون | باسط للعضلات | 30 كبسولة','Relaxon | Muscle Stretcher | 30 Caps','أدوية','30 كبسولة',6900,'https://cdn.chefaa.com/public/uploads/products/relaxon-muscle-stretcher-30cap-aqf5-01720237170.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10282');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10988','ريباريل لعلاج الدوالى ومضاد للالتهابات 40مج | 40 قرص','Reparil Varicose Veins and Anti Inflammatory 40mg | 40 Tabs','أدوية','40 قرص',5800,'https://cdn.chefaa.com/public/uploads/products/reparil-varicose-veins-and-anti-inflammatory-40mg-40tab-736c-01720237465.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10988');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:30844','ريسبينزو 600مجم | 10قرص','Respenzo 600mg | 10Tab','أدوية','10 قرص',20600,'https://cdn.chefaa.com/public/uploads/products/respenzo-600mg-10tab-v7vt-01687124392.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:30844');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10411','روكسيكام مسكن عام للآلام 8مج | 20 قرص','Rheuxicam General Pain Reliever 8mg | 20 Tabs','أدوية','20 قرص',7200,'https://cdn.chefaa.com/public/uploads/products/rheuxicam-general-pain-reliever-8mg-20tab-zoty-01720365367.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10411');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9603','ريسكيور لعلاج انفصام الشخصية 4مج | 20 قرص','Riscure Schizophrenia 4mg | 20 Tabs','أدوية','20 قرص',12900,'https://cdn.chefaa.com/public/uploads/products/riscure-schizophrenia-4mg-20tab-yooa-01720365817.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9603');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9597','ريسبردال | لعلاج الاكتئاب والخوف | 4 مج | 20 قرص','Risperdal | Depression and Fear | 4 mg | 20 Tab','أدوية','20 قرص',37400,'https://cdn.chefaa.com/public/uploads/products/risperdal-depression-and-fear-4mg-20tab-urw4-01665941388.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9597');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:6992','دواء رواكول كبسول للمرارة والمغص rowachol | ٤٥ كبسولة','Rowachol for Gallstones | 45 Caps','أدوية','',9300,'https://cdn.chefaa.com/public/uploads/products/1624955296rowachol-for-gallstones-45-capsules-chefaapng','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:6992');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4920','رواتينكس rowatinex دواء لحصوات الكلى والمغص الكلوى | 45 كبسول','Rowatinex Renal Colic | 45 Caps','أدوية','',9300,'https://cdn.chefaa.com/public/uploads/products/rowatinex-45-cap-01720367635.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4920');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:21198','رويال | شاى اعشاب الريجيم | 25كيس','Royal | Regime Herbal Tea | 25bags','أدوية','25 كيس',2900,'https://cdn.chefaa.com/public/uploads/products/royal-regime-herbal-tea-25bags-0zkh-01656341478.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:21198');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:21535','شاي رويال رجيم اعشاب للتخسيس والكرش | 50 كيس','Royal | Regime Herbal Tea | 50bags','أدوية','50 كيس',5500,'https://cdn.chefaa.com/public/uploads/products/royal-regime-herbal-tea-50bags-waw4-01656876947.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:21535');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28087','روتاسى 60مج | 20 قرص','Ruta C 60mg | 20 Tabs','أدوية','20 قرص',3200,'https://cdn.chefaa.com/public/uploads/products/ruta-c-60mg-20tab-bnyy-01673891213.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28087');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:11041','سالبوفنت | لعلاج ضيق الشعب الهوائية 2مج | 30 قرص','Salbovent | Bronchoconstriction 2mg | 30 Tabs','أدوية','30 قرص',2400,'https://cdn.chefaa.com/public/uploads/products/salbovent-bronchoconstriction-2mg-30tab-polg-01723018677.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:11041');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25081','سيديبروكت كريم لعلاج البواسير | 20جم','Sediproct Cream for Treatment of Haemorrhoids | 20gm','أدوية','',4200,'https://cdn.chefaa.com/public/uploads/products/sediproct-cream-20gm-vmiz-01707131881.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25081');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2541','سيكم بيبى كالم مكمل غذائي أعشاب لتهدئة المغص والانتفاخ للرضع | 10 أكياس','Sekem | Baby Calm Drink | 10 Filter Bags','أدوية','10 أكياس',4000,'https://cdn.chefaa.com/public/uploads/products/1631793279sekem-baby-calm-drink-10-filter-bagsjpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2541');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:44989','سيكم | اعشاب للشتاء | 10كيس','Sekem | Winter Herbs | 10 Filter','أدوية','10 كيس',1800,'https://cdn.chefaa.com/public/uploads/products/sekem-winter-herbes-15filter-9j2g-duxhukd9-01722855700.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:44989');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10787','سيلوكينزوك لعلاج ارتفاع ضغط الدم | 200مج | 28 قرص','Selokenzoc High Blood Pressure | 200mg | 28 Tabs','أدوية','28 قرص',18000,'https://cdn.chefaa.com/public/uploads/products/selokenzoc-high-blood-pressure-200mg-28tab-wz3y-01665398273.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10787');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10690','سيلوكينزوك لعلاج ارتفاع ضغط الدم 100مج | 28 قرص','Selokenzoc High Blood Pressure 100mg | 28 Tabs','أدوية','28 قرص',6300,'https://cdn.chefaa.com/public/uploads/products/selokenzoc-high-blood-pressure-100mg-28tab-iwvy-01665657286.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10690');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10684','سيلوكينزوك لعلاج ارتفاع ضغط الدم 25مج | 28 قرص','Selokenzoc High Blood Pressure 25mg | 28 Tabs','أدوية','28 قرص',9400,'https://cdn.chefaa.com/public/uploads/products/selokenzoc-high-blood-pressure-25mg-28tab-oxz2-1642022070.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10684');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10829','سيلوكينزوك لعلاج ارتفاع ضغط الدم 50مج | 28 قرص','Selokenzoc High Blood Pressure 50mg | 28 Tabs','أدوية','28 قرص',9400,'https://cdn.chefaa.com/public/uploads/products/selokenzoc-high-blood-pressure-50mg-28tab-8awg-01673784034.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10829');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:45053','سيريتايد | 500\50مكجم | 60جرعه','Seretide | 50\500 Mcg | 60Doses','أدوية','',41100,'https://cdn.chefaa.com/public/uploads/products/seretide-100mcg-60doses-jevm-duqluntj-du3bfjq4-01723022597.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:45053');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9582','سيروكويل | لعلاج الفصام العقلي | 100 مج | 30 اقراص','Seroquel | Schizophrenia | 100 mg | 30 Tab','أدوية','30 اقراص',34950,'https://cdn.chefaa.com/public/uploads/products/seroquel-schizophrenia-100mg-30tab-0vfo-01665937051.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9582');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9632','سيروكويل | لعلاج الفصام العقلي 200مج | 30 قرص','Seroquel | Schizophrenia 200mg | 30 Tabs','أدوية','30 قرص',42900,'https://cdn.chefaa.com/public/uploads/products/seroquel-schizophrenia-200mg-30tab-ujnj-01720378197.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9632');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9571','سيروكويل لعلاج الفصام العقلي 25مج | 10 اقراص','Seroquel Schizophrenia25mg | 10 Tabs','أدوية','10 اقراص',4450,'https://cdn.chefaa.com/public/uploads/products/seroquel-schizophrenia-25mg-10tab-vug9-01665935154.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9571');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28235','سيرباس 50مج | 30 قرص','Serpass 50mg | 30 Tabs','أدوية','30 قرص',10200,'https://cdn.chefaa.com/public/uploads/products/serpass-50-mg-30-tablet-0ewa-01720453157.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28235');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25383','سيسيرين | 50 ملجم | 30 قرص','Seserine | 50mg | 30 tablet','أدوية','30 قرص',7500,'https://cdn.chefaa.com/public/uploads/products/seserine-50-mg-30-tab-pzqm-01668347525.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25383');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31562','سيدرال بيمبي مكمل غذائي | 10 اكياس','Sideral BIMBI | 10 Orodispersable Sticks','أدوية','10 اكياس',12500,'https://cdn.chefaa.com/public/uploads/products/sideral-bimbi-10-orodispersable-sticks-du91-01722941685.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31562');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24631','سيلفربيرن كريم للحروق والجروح silvirburn cream | ٣٠ جم','Silvirburn (Dermazin) Cream 1% | 30gm','أدوية','',3800,'https://cdn.chefaa.com/public/uploads/products/silvirburn-dermazin-cream-1-30gm-lozw-01667202193.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24631');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:11043','سنجيولير لعلاج مرض الربو 5مج | 14 قرص','Singulair Asthma 5mg | 14 Tabs','أدوية','14 قرص',17400,'https://cdn.chefaa.com/public/uploads/products/singulair-asthma-5mg-14tab-aveb-01721067391.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:11043');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10731','سينوبريل | يعالج ارتفاع ضغط الدم 10مج | 30 قرص','Sinopril | High Blood Pressure 10mg | 30 Tabs','أدوية','30 قرص',6900,'https://cdn.chefaa.com/public/uploads/products/sinopril-high-blood-pressure-10mg-30tab-rdb7-01721068028.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10731');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10849','سينوبريل كو لعلاج ارتفاع ضغط الدم 20/12.5مج | 30 قرص','Sinopril Co High Blood Pressure 20/12.5mg | 30 Tabs','أدوية','30 قرص',10500,'https://cdn.chefaa.com/public/uploads/products/sinopril-co-high-blood-pressure-20125mg-30tab-rbcd-01721067866.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10849');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10279','سيردالود باسط للعضلات 4مج | 20 قرص','Sirdalud | Muscle Stretcher 4mg | 20 Tabs','أدوية','20 قرص',10500,'https://cdn.chefaa.com/public/uploads/products/sirdalud-muscle-stretcher-4mg-20tab-dmoi-01721068401.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10279');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10286','سيردالود باسط للعضلات 2مج | 20 قرص','Sirdalud Muscle Stretcher 2mg | 20 Tabs','أدوية','20 قرص',5400,'https://cdn.chefaa.com/public/uploads/products/sirdalud-muscle-stretcher-2mg-20tab-icgm-01721068339.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10286');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5433','سليمر | محلى خالى من الاسبارتام | 100 كيس','Slimmer | Sweetened Aspartame Free | 100 Sachets','أدوية','100 كيس',12000,'https://cdn.chefaa.com/public/uploads/products/slimmer-100-sachet-01694678319.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5433');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5435','سليمر محلى خالى من الاسبارتام بدون سعرات حرارية | 50 كيس','Slimmer Sweetened Zero Calorie | 50 Sachets','أدوية','50 كيس',9500,'https://cdn.chefaa.com/public/uploads/products/slimmer-50-sacht-01668934351.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5435');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9777','سوفيناسين لعلاج حالات فرط المثانة 10مج | 20 قرص','Sofenacin Cases of Overactive Bladder 10mg | 20 Tabs','أدوية','20 قرص',12200,'https://cdn.chefaa.com/public/uploads/products/sofenacin-cases-of-overactive-bladder-10mg-20tab-xlks-01721068843.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9777');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9760','سوفيناسين لعلاج حالات فرط المثانة 5مج | 30 قرص','Sofenacin Cases of Overactive Bladder 5mg | 30 Tabs','أدوية','30 قرص',14100,'https://cdn.chefaa.com/public/uploads/products/sofenacin-cases-of-overactive-bladder-5mg-30tab-5iwg-01721068736.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9760');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9584','سوليان | مضاد للذهان | 400 مج | 30 قرص','Solian | Antipsychotic | 400 mg | 30 Tab','أدوية','30 قرص',28000,'https://cdn.chefaa.com/public/uploads/products/solian-antipsychotic-400mg-30tab-umyp-01722784430.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9584');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:30657','سولبادول 5مج | 6 قرص','Solpadol 5mg | 6 Tabs','أدوية','6 قرص',7650,'https://cdn.chefaa.com/public/uploads/products/solpadol-5mg-6tab-88dc-01721071818.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:30657');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9821','سولوبريد أورو | أمراض الجهاز التنفسي | 20 مج | 20 قرص','Solupred Oro | Respiratory Diseases | 20 mg | 20 Tab','أدوية','20 قرص',9000,'https://cdn.chefaa.com/public/uploads/products/solupred-oro-respiratory-diseases-20mg-20tab-eib9-01666533926.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9821');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10958','سومازينا نقط لتحسين تدفق الدم إلى المخ 100مج | 30مل','Somazina To Improve Blood Flow to The Brain Drops 100mg | 30ml','أدوية','',14000,'https://cdn.chefaa.com/public/uploads/products/somazina-to-improve-blood-flow-to-the-brain-100mg-30ml-drops-s5yx-01721748452.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10958');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10980','سبانيلا ام ار الوقاية من الذبحة الصدرية 35مج | 30 قرص','Spaniela MR Angina Pectoris Prevention 35mg | 30 Tabs','أدوية','30 قرص',3900,'https://cdn.chefaa.com/public/uploads/products/spaniela-mr-angina-pectoris-prevention-35mg-30tab-vrzc-01721748708.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10980');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10928','دواء سبيكتون 25 مجم لعلاج الضغط المرتفع | 20 قرص','Spectone High Pressure 25mg | 20 Tabs','أدوية','20 قرص',3600,'https://cdn.chefaa.com/public/uploads/products/spectone-high-pressure-25mg-20tab-lggk-01721750671.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10928');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:30615','سريلان 5% كريم | 60جم','Srilane 5% Cream | 60gm','أدوية','',7300,'https://cdn.chefaa.com/public/uploads/products/srilane-5-cream-60gm-bbue-01686681432.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:30615');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25541','دواء ستاركوبريكس 5 مجم لعلاج ضعف الانتصاب | 30 قرص','Starkoprex 5mg | 30 Tabs','أدوية','30 قرص',25200,'https://cdn.chefaa.com/public/uploads/products/starkoprex-5-mg-30-tab-dgsw-01668439957.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25541');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31495','ستاركوبريكس لعلاج ضعف الانتصاب 20مجم | 4 اقراص','Starkoprex to Treat Erectile Dysfunction 20mg | 4 Tabs','أدوية','4 اقراص',12400,'https://cdn.chefaa.com/public/uploads/products/starkoprex-20-mg-4-tabs-if8x-01722939259.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31495');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25395','ستاتومين 100 مجم | 30 قرص','Statomain 100 mg | 30 Tabs','أدوية','30 قرص',16500,'https://cdn.chefaa.com/public/uploads/products/statomain-100-mg-30-tab-fdch-01668348961.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25395');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25535','ستيلاسيل 5 ملغ | 30 قرص','Stellasil 5 Mg | 30 Tabs','أدوية','30 قرص',3300,'https://cdn.chefaa.com/public/uploads/products/stellasil-5-mg-30-tab-ltlq-01668437242.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25535');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9913','ستيرونات لعلاج تأخر الطمث 5مج | 20 قرص','Steronate Delayed Menstruation 5mg | 20 Tabs','أدوية','20 قرص',5600,'https://cdn.chefaa.com/public/uploads/products/steronate-delayed-menstruation-5mg-20tab-ih9d-01722855978.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9913');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10964','ستيميولان علاج قصور وظائف المخ 400مج | 30 كبسولة','Stimulan Cerebral Insufficiency 400gm | 30 Caps','أدوية','30 كبسولة',4800,'https://cdn.chefaa.com/public/uploads/products/stimulan-cerebral-insufficiency-400ml-30tab-sntm-01722939416.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10964');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10956','ستيميولان شراب علاج قصور وظائف المخ 1جم/5مل | 120مل','Stimulan Cerebral Insufficiency Susp 1gm/5ml | 120ml','أدوية','',6200,'https://cdn.chefaa.com/public/uploads/products/stimulan-cerebral-insufficiency-200ml-120ml-susp-axvx-01722939521.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10956');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24690','ستوميجاز 40/1100 مجم للقولون والمعدة | 20 كبسولة','Stomigas | 40/1100 mg | 20 Capsules','أدوية','20 كبسولة',7000,'https://cdn.chefaa.com/public/uploads/products/stomigas-40-mg-1100-mg-20-cap-alnl-01667221517.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24690');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:44991','ستربسلز | اقراص بالعسل والليمون لتخفيف الآلام الحلق | 24 قرص (سعر خاص)','Strepsils | Dual Antibacterial Honey and Lemon Sore Throat Pain Relief | 24Lozenges (Special Price)','أدوية','24 قرص',20000,'https://cdn.chefaa.com/public/uploads/products/strepsils-dual-antibacterial-honey-and-lemon-sore-throat-pain-relief-24lozenges-8zo2-dubtw1lg-01751281579.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:44991');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24404','ستربسلز | برتقال مع فيتامين سي 100مج | 24 قرص','Strepsils | Orange with Vit C 100mg | 24 Tabs','أدوية','24 قرص',23000,'https://cdn.chefaa.com/public/uploads/products/strepsils-orange-with-vit-c-100mg-24tab-nbmm-01674029505.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24404');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7460','سترينجازول للحموضة وقرحة المعدة 40مج | 21 قرص','Stringazole Antacid 40mg | 21 Tabs','أدوية','21 قرص',11800,'https://cdn.chefaa.com/public/uploads/products/stringazole-for-acidity-and-stomachulcers-21tab-mpbs-01727002868.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7460');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9972','شوجارلو بلس | أقراص لعلاج السكرى من النوع الثاني | 50/850 مجم | 30 قرص','Sugarlo Plus | For the Treatment of Type 2 Diabetes | 50/850 mg | 30 Tab','أدوية','30 قرص',13200,'https://cdn.chefaa.com/public/uploads/products/sugarlo-plus-for-the-treatment-of-type-2diabetes-50850mg-30tab-beox-01666627446.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9972');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10166','أقراص شوجارلو بلس 1000/50 مجم لعلاج السكرى | 30 قرص','Sugarlo Plus For The Treatment of Type 2 Diabetes 50/1000mg | 30 Tabs','أدوية','30 قرص',13650,'https://cdn.chefaa.com/public/uploads/products/sugarlo-plus-for-the-treatment-of-type-2diabetes-100050mg-30tab-6dip-01722942697.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10166');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10335','سلفاكس سي ام او فورميولا لتخفيف الم خشونة الركبة | 120جم','Sulfax Cmo Formula Massage Cream | 120gm','أدوية','',12000,'https://cdn.chefaa.com/public/uploads/products/sulfax-cmo-formula-relieve-knee-roughness-pain-120g-jsrr-01724339880.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10335');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:36045','سلفاكس اوبتيما جل مساج | 120جم','Sulfax Optima Massage Gel | 120gm','أدوية','',17000,'https://cdn.chefaa.com/public/uploads/products/sulfax-optima-massage-gel-50gm-b8wn-dujxnffc-01715252643.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:36045');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10329','سلفاكس بلس مساج جل | 120جم','Sulfax Plus Massage Gel | 120gm','أدوية','',12500,'https://cdn.chefaa.com/public/uploads/products/sulfax-plus-gel-massage-120g-d1n3-01715241372.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10329');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8038','سوبراكس | مضاد حيوي 400مج | 5 كبسولات','Suprax | Antibiotic 400mg | 5 Caps','أدوية','5 كبسولات',15900,'https://cdn.chefaa.com/public/uploads/products/suprax-antibiotic-400mg-5caps-pzew-01724609793.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8038');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8407','سوبراكس | شراب مضاد حيوى 100مج/5مل | 60مل','Suprax | Susp Antibiotic 100mg/5ml | 60ml','أدوية','',13100,'https://cdn.chefaa.com/public/uploads/products/suprax-antibiotic-100mg5ml-60ml-susp-7twy-01724609953.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8407');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8296','سوبراكس شراب مضاد حيوى 100مج/5مل | 30مل','Suprax Susp Antibiotic 100mg/5ml | 30ml','أدوية','',9500,'https://cdn.chefaa.com/public/uploads/products/suprax-antibiotic-100mg5ml-30ml-susp-zej9-01724609867.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8296');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5431','سكر دايت سويتال للتخسيس ومرضى السكرى sweetal | ١٠٠ كيس','Sweetal Diet Sugar 1gm | 100 Sachets','أدوية','',11000,'https://cdn.chefaa.com/public/uploads/products/1631792886sweetal-1gm-100-sachetsjpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5431');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5427','سويتال سكر دايت 2جم | 50 كيس','Sweetal Diet Sugar 2gm | 50 Sachets','أدوية','50 كيس',9500,'https://cdn.chefaa.com/public/uploads/products/1631792675sweetal-2-gm-50-sachetsjpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5427');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9708','سيكوسيتام مضاد للصرع 500مج | 20 قرص','Sycocetam Antiepileptic 500mg | 20 Tabs','أدوية','20 قرص',12400,'https://cdn.chefaa.com/public/uploads/products/sycocetam-antiepileptic-500mg-20tab-mofp-01666105356.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9708');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25269','سيمبيكورت | 160 / 4.5 مجم / مستنشق | 120 جرعة','Symbicort | 160 / 4.5mg / Inhaler | 120 Doses','أدوية','',43200,'https://cdn.chefaa.com/public/uploads/products/symbicort-160-4-5ug-dose-inhaler-120-doses-ajn3-01668013857.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25269');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25306','سيمبيكورت | جهاز الاستنشاق 80/4.5ug / جرعة | 60 جرعة','Symbicort 80/4.5ug/Dose Inhaler | 60 Doses','أدوية','',17200,'https://cdn.chefaa.com/public/uploads/products/symbicort-80-4-5ug-dose-inhaler-60-doses-gdue-01668169323.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25306');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24728','سيستين قطرات جل سائلة | 10مل','Systane Liquid Gel Drops | 10ml','أدوية','',42000,'https://cdn.chefaa.com/public/uploads/products/systane-eye-gel-drops-10-ml-dhr1-01667233809.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24728');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:30732','اقراص تاداليبتس ٢٠ مجم لعلاج ضعف الانتصاب tadaliptis | ٤ أقراص','Tadaliptis 20mg | 4 Tabs','أدوية','',8000,'https://cdn.chefaa.com/public/uploads/products/tadaliptis-20mg-4tab-myco-01729513080.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:30732');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9721','تادانيرفي 5 مجم لصقة الفم للانتصاب tadanerfi 5 mg | ٢٠ فيلم','tadanerfi 5 mg | 20 orodispersible films','أدوية','',27000,'https://cdn.chefaa.com/public/uploads/products/tadanerfi-impotence-5mg-20films-6i5o-01666255571.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9721');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4949','تامسولين كبسول لتضخم والتهاب البروستاتا tamsulin | ٢٨ كبسول','Tamsulin for Enlarged Prostate | 28 Caps','أدوية','',12400,'https://cdn.chefaa.com/public/uploads/products/1632125256tamsulin-for-enlarged-prostate-28capsjpg','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4949');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24805','تانتم فيردي 0.15٪ غسول للفم | 125مل','Tantum Verde 0.15% Wash | 125ml','أدوية','',3100,'https://cdn.chefaa.com/public/uploads/products/tantum-verde-015-mwash-125ml-2us5-01667368926.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24805');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10934','تارج لعلاج إرتفاع ضغط الدم 160مج | 14 قرص','Tareg High Blood Pressure 160mg | 14 Tabs','أدوية','14 قرص',16000,'https://cdn.chefaa.com/public/uploads/products/tareg-high-blood-pressure-160mg-14tab-cvuq-01724844059.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10934');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10863','تارج لعلاج إرتفاع ضغط الدم 160مج | 28 قرص','Tareg High Blood Pressure 160mg | 28 Tabs','أدوية','28 قرص',32000,'https://cdn.chefaa.com/public/uploads/products/tareg-high-blood-pressure-160mg-28tab-ziqn-01724844195.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10863');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10781','تارج لعلاج إرتفاع ضغط الدم 40مج | 15 قرص','Tareg High Blood Pressure 40mg | 15 Tabs','أدوية','15 قرص',15000,'https://cdn.chefaa.com/public/uploads/products/tareg-high-blood-pressure-40mg-15tab-9v1l-01724843822.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10781');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10767','تارج لعلاج إرتفاع ضغط الدم 80مج | 14 قرص','Tareg High Blood Pressure 80mg | 14 Tabs','أدوية','14 قرص',14800,'https://cdn.chefaa.com/public/uploads/products/tareg-high-blood-pressure-80mg-14tab-loeq-01724843926.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10767');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26241','تارجوفلوكسين مضاد حيوي لعلاج الالتهابات البكتيرية 750مج | 10 اقراص','Targofloxin Antibiotic Treats Bacterial Infections 750mg | 10 Tabs','أدوية','10 اقراص',18800,'https://cdn.chefaa.com/public/uploads/products/targofloxin-750-mg-10-fctabs-sn87-01724844571.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26241');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8101','تاريفيد مضاد للبكتيريا 200مجم | 10 اقراص','Tarivid Antibacterial 200mg | 10 Tabs','أدوية','10 اقراص',8200,'https://cdn.chefaa.com/public/uploads/products/tarivid-antibacterial-200mg-10tab-blok-01724844686.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8101');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25480','تاروليمس 0.03٪ مرهم | 15جم','Tarolimus 0.03% Oint | 15gm','أدوية','',12900,'https://cdn.chefaa.com/public/uploads/products/tarolimus-003-oint-15gm-qomg-01668394302.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25480');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8067','تافاسين مضاد حيوي 500مج | 5 اقراص','Tavacin Antibiotic 500mg | 5 Tabs','أدوية','5 اقراص',9000,'https://cdn.chefaa.com/public/uploads/products/tavacin-antibiotic-500mg-5tab-y4vm-01722183542.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8067');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8060','تافاسين مضاد حيوي 750مج | 5 اقراص','Tavacin Antibiotic 750mg | 5 Tabs','أدوية','5 اقراص',9600,'https://cdn.chefaa.com/public/uploads/products/tavacin-antibiotic-750mg-5tab-axu6-01724844747.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8060');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7984','تافانيك مضاد حيوى 500مج | 5 اقراص','Tavanic Antibiotic 500mg | 5 Tabs','أدوية','5 اقراص',19200,'https://cdn.chefaa.com/public/uploads/products/tavanic-antibiotic-500mg-5tab-tmxu-01724844848.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7984');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31914','تافونيزا | دواء لعلاج المعدة والقولون | 20مجم | 20 قرص','Tavoniza | Treatment of Gastrointestinal Disorder | 20 mg | 20 Tabs','أدوية','20 قرص',19800,'https://cdn.chefaa.com/public/uploads/products/tavoniza-20-mg-20-tabs-k96q-01721747086.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31914');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10993','تيبوفورتين لتحسين الدورة الدموية 40مج | 30 قرص','Tebofortin To Improve Blood Circulation 40mg | 30 Tabs','أدوية','30 قرص',12000,'https://cdn.chefaa.com/public/uploads/products/tebofortin-to-improve-blood-circulation-40mg-30tab-mxcu-01724845233.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10993');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:11002','تيبونينا فورت لتحسين الذاكرة 40مج | 20 قرص','Tebonina Forte To Improve Memory 40mg | 20 Tabs','أدوية','20 قرص',9000,'https://cdn.chefaa.com/public/uploads/products/tebonina-forte-to-improve-memory-40mg-20tab-abuv-01724845286.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:11002');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:39756','تكنوسبيرون اقراص لمنع الحمل technospiron tab | ٢١ قرص','Technospiron 0.03mg/3mg | 21 Tabs','أدوية','',8400,'https://cdn.chefaa.com/public/uploads/products/technospiron-21-tablets-pqhg-01727864794.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:39756');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9666','تجريتول لعلاج الصرع 200مج | 30 قرص','Tegretol Antiepileptic 200mg | 30 Tabs','أدوية','30 قرص',8900,'https://cdn.chefaa.com/public/uploads/products/tegretol-antiepileptic-200mg-30tab-dg6d-01666099375.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9666');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9715','تجريتول سي ار | لعلاج الصرع | 200 مج | 20 قرص','Tegretol CR | Antiepileptic | 200 mg | 20 Tab','أدوية','20 قرص',6100,'https://cdn.chefaa.com/public/uploads/products/tegretol-cr-antiepileptic-200mg-20tab-f27g-01724845394.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9715');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25417','تجريتول سي آر 400 مج | 20 قرص','Tegretol CR 400mg | 20 Tabs','أدوية','20 قرص',10600,'https://cdn.chefaa.com/public/uploads/products/tegretol-c-r-400-mg-20-tab-pxrk-01674553250.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25417');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9210','تينافيرون أقراص مضاد للفيروسات لعلاج فيروس بي 300مجم | 30 قرص','Tenaviron Virus B 300mg | 30 Tabs','أدوية','30 قرص',48900,'https://cdn.chefaa.com/public/uploads/products/tenaviron-virus-b-300mg-3tab-hxua-01736763862.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9210');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25027','كريم تكساكورت للالتهابات والحساسية | 20جم','Texacort Cream 0.1% | 20gm','أدوية','',2200,'https://cdn.chefaa.com/public/uploads/products/texacort-cream-01-20gm-mfrh-01667717285.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25027');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24225','ثرومبكس كريم للكدمات والتورمات دي ان ايه | 40 جم','Thrombexx 1120 i.u. Cream | 40Gm','أدوية','',7700,'https://cdn.chefaa.com/public/uploads/products/thrombexx-1120-iu-cream-40gm-3jdn-01666507565.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24225');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24224','ثرومبكس 1120 وحدة دولية جل للكدمات والتورمات | 40 جم','Thrombexx 1120 i.u. Gel | 40Gm','أدوية','',7700,'https://cdn.chefaa.com/public/uploads/products/thrombexx-1120-iu-gel-40gm-lw0d-01666507292.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24224');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24905','تيمولول 0.5٪ نقط للعين | 5مل','Timolol 0.5% Eye Drops | 5ml','أدوية','',975,'https://cdn.chefaa.com/public/uploads/products/timolol-eipico-0-5-eye-drops-5-ml-8do6-01667473086.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24905');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25505','تيراليبسي لعلاج نوبات الصرع 500مجم | 30 قرص','Tiralepsy Treatment of Epileptic Seizures 500mg | 30Tabs','أدوية','30 قرص',17700,'https://cdn.chefaa.com/public/uploads/products/tiralepsy-500-mg-30-tab-wpiw-11721810059.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25505');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9672','تيراتام | مضاد للصرع | 100 مج | 120 شراب','Tiratam | Antiepileptic | 100 mg | 120 ml Susp','أدوية','',12000,'https://cdn.chefaa.com/public/uploads/products/tiratam-antiepileptic-100mg-120ml-susp-chr6-01666101047.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9672');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25428','تيراتام 1000مج | 30 قرص','Tiratam 1000mg | 30 Tabs','أدوية','30 قرص',28800,'https://cdn.chefaa.com/public/uploads/products/tiratam-1000-mg-20-tab-ncfa-01702555341.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25428');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9710','تيراتام اكس ار مضاد للصرع 500مج | 20 قرص','Tiratam XR Antiepileptic 500mg | 20 Tabs','أدوية','20 قرص',14800,'https://cdn.chefaa.com/public/uploads/products/tiratam-xr-antiepileptic-500mg-20tab-xh20-01666105578.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9710');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24156','توبولانزا | 24 كبسولة','Tobolanza | 24 Caps','أدوية','24 كبسولة',7400,'https://cdn.chefaa.com/public/uploads/products/tobolanza-24-cap-y0zd-01666180435.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24156');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24854','توبراديكس | مرهم للعين | 3.5 جرام','Tobradex | Eye Ointment | 3.5 gm','أدوية','',4250,'https://cdn.chefaa.com/public/uploads/products/tobradex-3-5-gm-eye-oint-u4b9-01667399866.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24854');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24853','توبراديكس قطرات للعين | 5مل','Tobradex Eye Drops | 5ml','أدوية','',7600,'https://cdn.chefaa.com/public/uploads/products/tobradex-eye-drops-5-ml-hkew-01667399599.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24853');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25040','توبرين 0.3٪ نقط للعين | 5مل','Tobrin 0.3% Eye Drops | 5ml','أدوية','',2300,'https://cdn.chefaa.com/public/uploads/products/tobrin-0-3-eye-drops-5-ml-hawq-01667740302.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25040');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9964','تراجينتا علاج مرض السكري 5مج | 30 قرص','Trajenta Diabetes Treatment 5mg | 30 Tabs','أدوية','30 قرص',50100,'https://cdn.chefaa.com/public/uploads/products/trajenta-diabetes-treatment-5mg-30tab-zijz-01666626105.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9964');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24922','ترافاتان | 40 مكجم / مل نقط للعين | 2.5 مل','Travatan | 40 Mcg / Ml Eye Drops | 2.5 Ml','أدوية','',17100,'https://cdn.chefaa.com/public/uploads/products/travatan-40-mcg-ml-eye-drops-2-5-ml-li48-01719592888.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24922');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25479','تريكزيمس مرهم 0.03٪ | 20جرام','Treczimus Oint 0.03% | 20gm','أدوية','',11400,'https://cdn.chefaa.com/public/uploads/products/treczimus-oint-003-20gm-0dog-01668392792.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25479');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9012','تريفلوكان | مضاد للفطريات | 150 مج | 1 كبسولة','Treflucan | Antifungal | 150 mg | 1 Cap','أدوية','1 كبسولة',2800,'https://cdn.chefaa.com/public/uploads/products/treflucan-antifungal-150mg-1cap-ce9r-01725037572.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9012');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24176','ترينسديا | 200 مجم | 30 قرص','Trencedia | 200 Mg | 30 Tabs','أدوية','30 قرص',13050,'https://cdn.chefaa.com/public/uploads/products/trencedia-200-mg-30-tab-taxb-01666188675.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24176');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26131','ترنتال إس آر لتنشيط الدورة الدموية 400مج | 20 قرص','Trental - SR 400mg | 20 Tabs','أدوية','20 قرص',8600,'https://cdn.chefaa.com/public/uploads/products/trental-sr-400mg-20tab-sgxx-01669422629.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26131');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10887','ترياكور اقراص الضغط العالى 5/5مجم | 10 اقراص','Triacor High Blood Pressure 5/5mg | 10 Tabs','أدوية','10 اقراص',5700,'https://cdn.chefaa.com/public/uploads/products/triacor-high-blood-pressure-5mg-10tab-oy56-01725037778.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10887');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9507','ترايكتين | فاتح للشهية | 4 مج | 20 قرص','Triactin | Appetizing | 4 mg | 20 Tab','أدوية','20 قرص',4600,'https://cdn.chefaa.com/public/uploads/products/triactin-appetizing-4mg-20tab-yzlf-01725356941.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9507');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10930','تريتاس لعلاج ارتفاع ضغط الدم 1.25مج | 14 قرص','Tritace High Blood Pressure 1.25mg | 14 Tabs','أدوية','14 قرص',4400,'https://cdn.chefaa.com/public/uploads/products/tritace-high-blood-pressure-1-25mg-14tab-fqks-01725358523.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10930');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10786','تريتاس لعلاج ارتفاع ضغط الدم 2.5مج | 14 قرص','Tritace High Blood Pressure 2.5mg | 14 Tabs','أدوية','14 قرص',5400,'https://cdn.chefaa.com/public/uploads/products/tritace-high-blood-pressure-2-5mg-14tab-chkc-01725358605.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10786');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10733','تريتاس لعلاج ارتفاع ضغط الدم 5مج | 14 قرص','Tritace High Blood Pressure 5mg | 14 Tabs','أدوية','14 قرص',7600,'https://cdn.chefaa.com/public/uploads/products/tritace-high-blood-pressure-5mg-14tab-ljms-01725358648.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10733');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7392','ترايتون لعلاج التهابات القولون 200مج | 30 قرص','Tritone to Treat Colon Infections 200gm | 30 Tabs','أدوية','30 قرص',12300,'https://cdn.chefaa.com/public/uploads/products/tritone-200g-to-treat-colon-infections-gmee-01736337875.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7392');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:11009','تريفاستال ريتارد 50 مجم للشلل الرعاش trivastal | ٣٠ قرص','Trivastal Retard Paralysis and Blood Clots 50mg | 30 Tabs','أدوية','',4750,'https://cdn.chefaa.com/public/uploads/products/trivastal-retard-paralysis-and-blood-clots-50mg-30tab-bpd0-01725359425.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:11009');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9764','تروسبامكسين التبول اللارادي 20مج | 20 قرص','Trospamexin Bedwetting 20mg | 20 Tabs','أدوية','20 قرص',8000,'https://cdn.chefaa.com/public/uploads/products/trospamexin-bedwetting-20mg-20tab-mxdn-01666262002.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9764');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25388','تريبتيزول 25مجم | 30 قرص','Tryptizol 25mg | 30 Tabs','أدوية','30 قرص',3300,'https://cdn.chefaa.com/public/uploads/products/tryptizol-25-mg-30-tab-fnw1-01668348056.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25388');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9340','توسيستوب شراب لعلاج الكحة 30مج/5مل | 100مل','Tussistop Susp Cough Treatment 30mg/5ml | 100ml','أدوية','',4900,'https://cdn.chefaa.com/public/uploads/products/tussistop-cough-treatment-30mg5ml-100ml-susp-cuqx-01725360472.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9340');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8566','يونيكتام | مضاد حيوي 750مج | 12 قرص','Unictam | Antibiotic 750mg | 12 Tabs','أدوية','12 قرص',8000,'https://cdn.chefaa.com/public/uploads/products/unictam-antibiotic-750mg-12tab-ld81-01671113969.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8566');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8413','يونيكتام مضاد حيوي 1500مج | 1 حقنة','Unictam Antibiotic 1500mg | 1 Vial','أدوية','',5600,'https://cdn.chefaa.com/public/uploads/products/unictam-antibiotic-1500mg-1vial-v5jr-1644282805.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8413');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10291','يوراليت-يو | حبوب لعلاج الأملاح الزائدة | 280جم','Uralyt-U | Excess Salt Granules | 280gm','أدوية','',36600,'https://cdn.chefaa.com/public/uploads/products/uralyt-u-excess-salt-280g-granules-yawv-01669304678.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10291');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:33941','ارجينافكت 10مج | 20 قرص','Urginafect 10mg | 20 Tabs','أدوية','20 قرص',9600,'https://cdn.chefaa.com/public/uploads/products/urginafect-10-mg-20-fc-tabs-sfrh-01721308650.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:33941');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10306','يوريكودروب لعلاج مرض النقرس 80مج | 30 قرص','Uricodrop Gout 80mg | 30 Tabs','أدوية','30 قرص',12300,'https://cdn.chefaa.com/public/uploads/products/uricodrop-gout-80mg-30tab-0n7c-01669303075.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10306');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:5001','دواء يورينكس اقراص urinex cap للاملاح وحصوات الكلى | 24 كبسولة','Urinex for Kidney Stones | 24 Caps','أدوية','24 كبسولة',2800,'https://cdn.chefaa.com/public/uploads/products/urinex-24-cap-01671031965.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:5001');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9771','يوريبان اكس أر | التبول اللاإرادي | 10 مج | 30 قرص','Uripan XR | Involuntary Urination | 10 mg | 30 Tab','أدوية','30 قرص',8700,'https://cdn.chefaa.com/public/uploads/products/uripan-xr-involuntary-urination-10mg-30tab-ho1t-01666529075.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9771');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:2345','يوريفين فوار urivin للأملاح والنقرس | 10 اكياس','Urivin | Effervescent Granule | 10 Sach','أدوية','10 اكياس',3100,'https://cdn.chefaa.com/public/uploads/products/1631791290urivin-effervescent-granule-10-sachetsjpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:2345');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10312','يوروسولفين فوار لعلاج النقرس وحصوات الكلى | 12 كيس فوار','Urosolvine Gout | 12 Eff Sach','أدوية','12 كيس',3800,'https://cdn.chefaa.com/public/uploads/products/urosolvine-gout-12eff-sach-ivs6-01669301555.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10312');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31675','حبوب فالجيستريل لتنظيم الدورة الشهرية والحمل valgestril | ٢١ قرص','Valgestril | 21 Coated Tabs','أدوية','',3400,'https://cdn.chefaa.com/public/uploads/products/valgestril-21-fc-tabs-biphasic-nixh-01727944136.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31675');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26243','فابوزول محلول الاستنشاق | 30مل','Vapozol Inhaler | 30ml','أدوية','',3100,'https://cdn.chefaa.com/public/uploads/products/vapozol-sol-for-inh-30-ml-f5px-01736346050.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26243');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10971','فاسكولار | لقصور الدورة الدموية 20مج | 20 قرص','Vascular | for Circulatory Insufficiency 20mg | 20 Tabs','أدوية','20 قرص',1800,'https://cdn.chefaa.com/public/uploads/products/vascular-for-circulatory-insufficiency-20mg-20tab-v7p6-01673270193.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10971');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10358','فاستا فلام مضاد للإلتهابات 50مج | 20 قرص','Vastaflam Anti inflammatory 50mg | 20 Tabs','أدوية','20 قرص',3600,'https://cdn.chefaa.com/public/uploads/products/vastaflam-anti-inflammatory-50mg-20tab-0cf9-01669044444.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10358');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10721','فيكوفارتيك بلس | لخفض ارتفاع ضغط الدم 20/12.5مج | 21 قرص','Vecovartec Plus | High Blood Pressure 20/12.5mg | 21 Tabs','أدوية','21 قرص',5600,'https://cdn.chefaa.com/public/uploads/products/vecovartec-plus-high-blood-pressure-20125mg-21tab-mgsz-01665580473.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10721');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26874','فينلاماش | 75جم | 30 كبسول','Venllamash | 75mg | 30 Caps','أدوية','',15900,'https://cdn.chefaa.com/public/uploads/products/venllamash-75mg-30-caps-dn0k-01727603720.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26874');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25289','فينتال | جهاز الاستنشاق | 200 جرعة','Vental | inhaler | 200 doses','أدوية','',7200,'https://cdn.chefaa.com/public/uploads/products/vental-0-1-mg-dose-200-dose-inhaler-0kve-01668086952.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25289');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7264','فيرميزول | لعدوي الديدان | 200جم | 6 اقراص','Vermizole | worms infections | 200mg | 6 Tabs','أدوية','6 اقراص',3000,'https://cdn.chefaa.com/public/uploads/products/vermizole-200mg-6tabs-qqiy-1641149261.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7264');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:49612','فيتوياغرا | 100مجم | 12 قرص','Vetoyagra | 100mg | 12 Tabs','أدوية','12 قرص',9600,'https://cdn.chefaa.com/public/uploads/products/فيتوياغرا-100مجم-12-قرص-ttow-01730116321.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:49612');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9744','فياترازو 8 % | لعلاج الالتهابات المهبليه | 30 جم | كريم مهبلي','Viatrazo 8% | Vaginal Infections | 30 g | Vaginal Cream','أدوية','',3600,'https://cdn.chefaa.com/public/uploads/products/viatrazo-8-vaginal-infections-30g-vaginal-cream-ijit-01666258373.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9744');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7983','فيبراميسين مضاد حيوى 100مج | 10 كبسولات','Vibramycin Antibiotic 100mg | 10 Caps','أدوية','10 كبسولات',6500,'https://cdn.chefaa.com/public/uploads/products/vibramycin-antibiotic-100mg-10caps-mdu5-1641396367.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7983');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9986','فيلدافورمين علاج السكر من النوع الثاني 50مجم\1000مجم | 30 كبسولة','Vildaformin Type 2 Diabetes 50mg\1000mg | 30 Caps','أدوية','30 كبسولة',17400,'https://cdn.chefaa.com/public/uploads/products/vildaformin-type2-diabetes-50mg1000mg-30cap-g7is-01666629563.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9986');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9966','فيلداجلوز بلس علاج مشاكل السكر 50مج/1000مج | 30 قرص','Vildagluse Plus Diabetes Problems 50mg/1000mg | 30 Tabs','أدوية','30 قرص',14700,'https://cdn.chefaa.com/public/uploads/products/vildagluse-plus-diabetes-problems-50mg1000mg-30tab-seom-01666626250.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9966');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7378','فيسرالجين 5جم\2مل للحقن الوريدي والعضلي | 6 امبولات','Visceralgine 5mg/2ml IM\IV | 6 Amp','أدوية','6 امبول',9000,'https://cdn.chefaa.com/public/uploads/products/visceralgine-5mg2ml-imiv-3amp-z1w4-01730107035.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7378');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24938','قطرة فايزين الخضراء ايه سي لاحمرار وحساسية العين | 15 مل','Visine a.c | eye drops | 15ml','أدوية','',2050,'https://cdn.chefaa.com/public/uploads/products/visine-a-c-eye-drops-15-ml-j55a-01667480370.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24938');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10436','فولتارين | مسكن للآلام 100مج | 10 لبوس','Voltaren | Pain Reliever 100mg | 10 Supp','أدوية','10 لبوس',5400,'https://cdn.chefaa.com/public/uploads/products/voltaren-pain-reliever-100mg-10supp-ubpb-01666278682.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10436');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10394','حقن فولتارين مسكن ومضاد للالتهابات 75 مجم /3 مل | 6 امبولات','Voltaren Anti inflammatory 75mg/3ml | 6 Amps','أدوية','6 امبول',10200,'https://cdn.chefaa.com/public/uploads/products/voltaren-anti-inflammatory-75m3ml-6amp-z1cq-01668173213.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10394');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25062','فوترياكسون 1جم | 1 فيال + امبول','Votriaxone 1gm I.M | 1 Vial+Amp','أدوية','1 فيال',3900,'https://cdn.chefaa.com/public/uploads/products/votriaxone-1gm-im-1vialamp-b6cs-01667753655.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25062');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8638','وينسيف مضاد حيوى 1جم | 1 حقنة','Wincef Antibiotic 1gm | 1 Vial','أدوية','',6550,'https://cdn.chefaa.com/public/uploads/products/wincef-antibiotic-1000mg-1vial-uo2e-01671101049.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8638');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10856','وينديبين لعلاج ارتفاع ضغط الدم 10مج | 30 قرص','Windipine High Blood Pressure 10mg | 30 Tabs','أدوية','30 قرص',3300,'https://cdn.chefaa.com/public/uploads/products/windipine-high-blood-pressure-10mg-30tab-leef-01664793145.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10856');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10857','وينديبين لعلاج ارتفاع ضغط الدم 5مج | 30 قرص','Windipine High Blood Pressure 5mg | 30 Tabs','أدوية','30 قرص',2100,'https://cdn.chefaa.com/public/uploads/products/windipine-high-blood-pressure-5mg-30tab-zt3y-01664792879.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10857');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10302','زانسيستوب لعلاج النقرس 80مج | 30 قرص','Xanthistop Gout 80mg | 30 Tabs','أدوية','30 قرص',14700,'https://cdn.chefaa.com/public/uploads/products/xanthistop-gout-80mg-30tab-m28i-01669304020.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10302');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:22191','زيفو 8مجم | 20قرص','Xefo 8mg | 20Tab','أدوية','20 قرص',8900,'https://cdn.chefaa.com/public/uploads/products/xefo-8mg-tablet-20pcs-43yp-01659487388.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:22191');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25840','زيجدو | لعلاج السكر | 5/1000 مجم | 56 قرص','Xigduo | To Treat Diabetes | 5/1000Mg | 56 Tab','أدوية','56 قرص',49600,'https://cdn.chefaa.com/public/uploads/products/xigduo-51000mg-56tab-2k1q-01668951591.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25840');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24727','زيلويال قطرة لجفاف العين | 10 مل','Xiloial | Eye Drops | 10ml','أدوية','',23500,'https://cdn.chefaa.com/public/uploads/products/xiloial-eye-drops-10-ml-evij-01675598482.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24727');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8289','زيثرون مضاد حيوي 200مج | 15مل شراب','Xithrone Antibiotic 200mg | 15ml Susp','أدوية','',6300,'https://cdn.chefaa.com/public/uploads/products/xithrone-antibiotic-200mg-15ml-susp-bm4a-1644193304.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8289');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8079','زيثرون مضاد حيوي 200مج | 25مل شراب','Xithrone Antibiotic 200mg | 25ml Susp','أدوية','',8900,'https://cdn.chefaa.com/public/uploads/products/xithrone-antibiotic-200mg-25ml-susp-yrsl-1641683258.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8079');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7985','زيثرون مضاد حيوي 500مج | 3 اقراص','Xithrone Antibiotic 500mg | 3 Tabs','أدوية','3 اقراص',6300,'https://cdn.chefaa.com/public/uploads/products/xithrone-antibiotic-500mg-3tab-wtks-1641396592.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7985');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10732','اكستنشن بلس 150/12.5مجم | 28قرص','X-Tension Plus 150/12.5 mg | 28Tab','أدوية','28 قرص',10800,'https://cdn.chefaa.com/public/uploads/products/x-tension-plus-high-blood-pressure-150mg125mg-28tab-x28q-01665576367.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10732');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26596','ياسمين حبوب لمنع الحمل 30مكجم\3مجم | 21 قرص','Yasmin Contraceptive Pills 30mcg\3mg | 21 Tabs','أدوية','21 قرص',20500,'https://cdn.chefaa.com/public/uploads/products/yasmin-21-tab-kllf-01762782668.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26596');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10046','دواء زانوجليد 2/30 zanoglide للسكر والتخسيس | 30 قرص','Zanoglide | Type 2 Diabetes | 30/2 mg | 30 Tab','أدوية','30 قرص',9300,'https://cdn.chefaa.com/public/uploads/products/zanoglide-type2-diabetes-302mg-30tab-xv55-01666710301.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10046');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9987','دواء زانوجليد 4/30 zanoglide للسكر والتخسيس | 30 قرص','Zanoglide | Type 2 Diabetes 30/4mg | 30 Tabs','أدوية','30 قرص',10200,'https://cdn.chefaa.com/public/uploads/products/zanoglide-type2-diabetes-304mg-30tab-ykx6-01670168626.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9987');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10952','زيستريل لعلاج ضغط الدم المرتفع 10مج | 10 اقراص','Zestril High Blood Pressure 10mg | 10 Tabs','أدوية','10 اقراص',4300,'https://cdn.chefaa.com/public/uploads/products/zestril-high-blood-pressure-10mg-10tab-nrpc-01673346317.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10952');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10727','زيستريل لعلاج ضغط الدم المرتفع 20مج | 10 اقراص','Zestril High Blood Pressure 20mg | 10 Tabs','أدوية','10 اقراص',6800,'https://cdn.chefaa.com/public/uploads/products/zestril-high-blood-pressure-20mg-10tab-ngrm-01665578226.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10727');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8336','زيسروسين مضاد حيوي 100مج | 30مل شراب','Zisrocin Antibiotic 100mg | 30ml Susp','أدوية','',4500,'https://cdn.chefaa.com/public/uploads/products/zisrocin-antibiotic-100mg-30ml-susp-7bh8-1644197791.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8336');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8309','زيثروكان مضاد حيوي 100 مج | 15مل شراب','Zithrokan Antibiotic 100mg | 15ml Susp','أدوية','',3300,'https://cdn.chefaa.com/public/uploads/products/zithrokan-antibiotic-100mg-15ml-susp-cnah-01723103584.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8309');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8264','زيثروكان شراب مضاد حيوي 200مج/5مل | 15مل','Zithrokan Susp Antibiotic 200mg/5ml | 15ml','أدوية','',6200,'https://cdn.chefaa.com/public/uploads/products/zithrokan-antibiotic-200mg-15ml-susp-w9a8-01672576366.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8264');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26020','زولاديكس | 3.6 ملغ | 1 حقنة','Zoladex | 3.6mg | 1 syringe','أدوية','',213900,'https://cdn.chefaa.com/public/uploads/products/zoladex-3-6-mg-safe-system-1-syringe-wttk-01669215655.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26020');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24996','زوليدوكيرل أقراص مضاد حيوي لعلاج العدوى الجلدية البكتيرية | 6 قرص','Zolidocyrl 200mg | 6 Tabs','أدوية','6 قرص',20800,'https://cdn.chefaa.com/public/uploads/products/zolidocyrl-200mg-6tab-heen-01667662840.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24996');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9145','زوفيراكس مضاد لفيرس الهيربس 400مج | 10 اقراص','Zovirax Anti-Herpes 400mg | 10 Tabs','أدوية','10 اقراص',4900,'https://cdn.chefaa.com/public/uploads/products/zovirax-anti-herpes-400mg-10tab-iaz6-01665417967.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9145');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7462','زوركال | لعلاج ارتجاع المرئ 40مجم | 14 قرص','Zurcal | for Gastroesophageal Reflux 40mg | 14 Tabs','أدوية','14 قرص',9600,'https://cdn.chefaa.com/public/uploads/products/zurcal-for-the-treatment-of-gastroesophageal-reflux-disease-40mg-14tab-pz2w-01666614043.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7462');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:7432','زوركال لعلاج ارتجاع المرئ 40مج | 28 قرص','Zurcal for The Treatment of Gastroesophageal Reflux Disease 40mg | 28 Tabs','أدوية','28 قرص',19200,'https://cdn.chefaa.com/public/uploads/products/zurcal-for-the-treatment-of-gastroesophageal-reflux-disease-40mg-28-caps-7pp0-01672310293.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:7432');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24787','زيمالج جل للحروق والجروح zymalge gel | ٥٠ جم','Zymalge Gel | 50gm','أدوية','',27500,'https://cdn.chefaa.com/public/uploads/products/zymalge-gel-50gm-twbc-01667357482.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24787');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9572','دواء زيبريكسا 10 مجم zyprexa 10 mg لعلاج القلق والتوتر | 7 اقراص','Zyprexa | Anxiety and Stress | 10 mg | 7 Tab','أدوية','7 اقراص',16000,'https://cdn.chefaa.com/public/uploads/products/zyprexa-anxiety-and-stress-10mg-7tab-wbv5-01665935241.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9572');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25121','بخاخ سينومارين اي ان تي - بخاخ ماء البحر للانف للكبار | 200 مل','Sinomarin | ENT nasal spray | 200ml','أدوية','',34000,'https://cdn.chefaa.com/public/uploads/products/sinomarin-e-n-t-nasal-spray-200-ml-a2iv-01721067738.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25121');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:4911','چينوزول 200مج مضاد للفطريات واسع المفعول | 6 كبسولات مهبلية','Gynozol 200mg Broad Spectrum Antimycotic | 6 Vag.Caps','أدوية','6 كبسولات',3200,'https://cdn.chefaa.com/public/uploads/products/1628176449gynozol-6-vagcap-200mg-chefaajpg','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:4911');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8343','يونيكتام مضاد حيوي 750مج | 1 حقنة','Unictam Antibiotic 750mg | 1 Vial','أدوية','',3900,'https://cdn.chefaa.com/public/uploads/products/unictam-antibiotic-750mg-1vial-lqw8-01667923025.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8343');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8297','يونيكتام مضاد حيوي 375مج | 12 قرص','Unictam Antibiotic 375mg | 12 Tabs','أدوية','12 قرص',5500,'https://cdn.chefaa.com/public/uploads/products/unictam-antibiotic-375mg-12tab-6q7q-01725361583.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8297');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8964','يونيكتام مضاد حيوي 375مج | 1 حقنة','Unictam Antibiotic 375mg | 1 Vial','أدوية','',2050,'https://cdn.chefaa.com/public/uploads/products/unictam-antibiotic-375mg-1vial-iufe-01725361528.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8964');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8344','يونيكتام | شراب مضاد حيوي 250مج | 60مل','Unictam | Susp Antibiotic 250mg | 60ml','أدوية','',4750,'https://cdn.chefaa.com/public/uploads/products/unictam-antibiotic-250mg-60ml-susp-mczu-01671451238.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8344');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:39276','يونيفيرسال مساج كريم | 50جم','Universal Massage Cream | 50gm','أدوية','',7500,'https://cdn.chefaa.com/public/uploads/products/universal-cream-ctp1-01759738424.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:39276');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:49429','يونيفنجي | 150مجم | 2 كبسولة','Unifungi | 150mg | 2 Caps','أدوية','2 كبسولة',5300,'https://cdn.chefaa.com/public/uploads/products/unifungi-150mg-2-caps-77on-01729752790.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:49429');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:64189','يونيفرسال سبراى | 100مل','Universal Spray | 100ml','أدوية','',14500,'https://cdn.chefaa.com/public/uploads/products/universal-spray-100ml-p3mb-01769728955.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:64189');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8098','يونيزيثرين | مضاد حيوى | 500 ملج | 3 كبسولات','Unizithrin | Antibiotic | 500 mg | 3 Caps','أدوية','3 كبسولات',4100,'https://cdn.chefaa.com/public/uploads/products/unizithrin-antibiotic-500mg-3caps-khuf-1641684656.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8098');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:68173','يونيتركسات 500مجم/20مل | 1 فيال','Unitrexate 500mg/20ml | 1 Vial','أدوية','1 فيال',30000,'https://cdn.chefaa.com/public/uploads/products/unitrexate-500mg20ml-1-vial-fxyt-01777547183.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:68173');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8412','يونيبيوتك لعلاج الالتهابات البكتيرية 500مج | 5 كبسولات','Unibiotic Bacterial Infections 500mg | 5 Caps','أدوية','5 كبسولات',6600,'https://cdn.chefaa.com/public/uploads/products/unibiotic-bacterial-infections-500mg-5caps-oiam-01671114832.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8412');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9818','يونيبريدول | شراب للحساسية والربو 5مج/5مل | 100مل','Unipridol | Susp for Allergies and Asthma 5mg/5ml | 100ml','أدوية','',3400,'https://cdn.chefaa.com/public/uploads/products/uniprido-for-allergies-and-asthma-5mg5ml-120ml-susp-2pgr-01667128409.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9818');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:67621','يونترين 10مجم | 30 كبسولة','Unitrin 10mg | 30 Caps','أدوية','30 كبسولة',8700,'https://cdn.chefaa.com/public/uploads/products/unitrin-10mg-30cap-ywug-01776834400.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:67621');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:34575','يونايتد فيت | مكمل غذائي | 30 قرص مغلف','United Vit | Dietary Supplement | 30 Coated Tab','أدوية','30 قرص',12000,'https://cdn.chefaa.com/public/uploads/products/united-vit-30-fc-tabs-i4tt-01725873732.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:34575');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8345','يوناسين | مضاد حيوي | 750 مج | 1 حقنة','Unasyn | Antibiotic | 750 mg | 1 Injection','أدوية','',2800,'https://cdn.chefaa.com/public/uploads/products/unasyn-antibiotic-750mg-1injection-c1sh-1644279757.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8345');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8040','يوناسين | مضاد حيوي | 1500 مج | 1 حقنة','Unasyn | Antibiotic | 1500 mg | 1 Injection','أدوية','',4000,'https://cdn.chefaa.com/public/uploads/products/unasyn-antibiotic-1500mg-1injection-mzk3-01725361473.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8040');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73961','يوكافان مساج سبراى | 120مل','Eucavan Massage Spray | 120ml','أدوية','',13900,'https://cdn.chefaa.com/public/uploads/products/eucavan-massage-spray-120ml-7s9o-01796644270.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73961');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9757','يوفامين ريتارد | لعلاج التهابات المسالك البولية | 100 مج | 20 كبسولة','Uvamin Retard | Urinary Tract Infections | 100 mg | 20 Cap','أدوية','20 كبسولة',3000,'https://cdn.chefaa.com/public/uploads/products/uvamin-retard-urinary-tract-infections-100mg-20cap-tjk0-01666260732.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9757');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:71937','يوريكول بلس ان | 12 كيس','Uricol Plus N | 12 Sachs','أدوية','12 كيس',4800,'https://cdn.chefaa.com/public/uploads/products/uricol-plus-n-12-sachs-tvsu-01784934543.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:71937');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9759','يوريكول | مطهر للمسالك البولية | 6 اكياس فوارة','Uricol | Urinary Tract Antiseptic | 6 Eff Bags','أدوية','6 اكياس',2100,'https://cdn.chefaa.com/public/uploads/products/uricol-urinary-tract-antiseptic-6eff-bags-o9dn-01666261211.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9759');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10310','يوريكودروب | لعلاج مرض النقرس 120مج | 10 قرص','Uricodrop | Gout 120mg | 10 Tabs','أدوية','10 قرص',5300,'https://cdn.chefaa.com/public/uploads/products/uricodrop-gout-120mg-10tab-qace-01669302101.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10310');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:35341','يوريكنترول 2مج | 10 أقراص','Uricontrol 2mg | 10 Tabs','أدوية','10 أقراص',2500,'https://cdn.chefaa.com/public/uploads/products/uricontrol-2mg-10-tabs-ejn2-01725092475.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:35341');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:27476','يوروكوكس 200 مضاد للالتهاب ومسكن eurocox 200 | ١٠ اقراص','Eurocox 200mg | 10 Tabs','أدوية','',4650,'https://cdn.chefaa.com/public/uploads/products/eurocox-200mg-10tab-pfum-01736859447.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:27476');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9141','يوروفاكسوم | لعلاج التهابات المسالك البولية | 60مجم | 10 كبسولات','Uro – Vaxom | Urinary Tract Infections | 60 mg | 10 Caps','أدوية','10 كبسولات',7800,'https://cdn.chefaa.com/public/uploads/products/uro-vaxom-urinary-tract-infections-60mg-10caps-bgqn-01667405061.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9141');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31380','يور ايد ان | 12كيس','UR Aid N EFF | 12Sach','أدوية','12 كيس',3800,'https://cdn.chefaa.com/public/uploads/products/ur-aid-n-eff-12sach-7av8-01691396625.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31380');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:61079','يوثيروكس 75مكجم | 100 قرص','Euthyrox 75mcg | 100 Tabs','أدوية','100 قرص',12100,'https://cdn.chefaa.com/public/uploads/products/euthyrox-75mcg-100-tabs-aitk-01750749578.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:61079');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10613','يوتوزنك | مكمل غذائي 11مج و 90مج | 30 قرص','Utozinc | Supplement 11mg and 90mg | 30 Tabs','أدوية','30 قرص',3600,'https://cdn.chefaa.com/public/uploads/products/utozinc-supplement-11mg90mg-30tab-yr6o-01666193723.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10613');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73257','يوتورال 500مجم/10مل محلول للحقن والتسريب الوريدي | 1 فيال','Utoral 500mg/10ml Solution for IV Injection Or Infusion | 1 Vial','أدوية','1 فيال',9000,'https://cdn.chefaa.com/public/uploads/products/utoral-500mg10ml-solution-for-iv-injection-or-infusion-1-vial-aiyx-01788636559.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73257');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:49165','يوتوبيا كولد | 650 مجم | 6 أكياس | 6 جم','UtopiaCold | 650mg | 6 Sachets | 6gm','أدوية','6 أكياس',2400,'https://cdn.chefaa.com/public/uploads/products/utopiacold-650mg-6-sachets-6gm-4yez-01729514206.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:49165');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:56687','ياز حبوب لمنع الحمل 2مكجم\3مجم | 28 قرص','Yaz Contraceptive Pills 2mcg\3mg | 28 Tabs','أدوية','28 قرص',26800,'https://cdn.chefaa.com/public/uploads/products/yaz-28-tab-bayeracd0l-01762782404.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:56687');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8959','وينسيف مضاد حيوى 0.5جم | 1 حقن','Wincef Antibiotic 0.5gm | 1 Vial','أدوية','',4400,'https://cdn.chefaa.com/public/uploads/products/wincef-antibiotic-05mg-1vial-outp-01670842399.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8959');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8772','وينترياكسون مضاد حيوي 0.5جم | 1 حقنة','Wintriaxone Antibiotic 0.5gm | 1 Vial','أدوية','',2175,'https://cdn.chefaa.com/public/uploads/products/wintriaxone-antibiotic-05g-1vial-5blb-01665235588.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8772');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8263','وينترياكسون | مضاد حيوي | 1 جم | 1 حقنة','Wintriaxone | Antibiotic | 1 g | 1 Vial','أدوية','',2900,'https://cdn.chefaa.com/public/uploads/products/wintriaxone-antibiotic-1g-1vial-r83n-1641686166.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8263');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63128','وينبينيم 0.5جم للحقن الوريدي | 1 فيال','Winpenem 0.5gm I.V Injection | 1 Vial','أدوية','1 فيال',22200,'https://cdn.chefaa.com/public/uploads/products/winpenem-05gm-iv-injection-1-vial-kpfm-01761816298.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63128');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:66877','ويلوكريبتاز بودرة لعمل معلق يؤخذ بالفم | 60 مل','Wellocryptase Powder For Oral Suspension | 60 ml','أدوية','',2700,'https://cdn.chefaa.com/public/uploads/products/wellocryptase-powder-for-oral-suspension-60-ml-6hv2-01776165048.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:66877');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25242','ويل نيس | 20 قرص','Wellness | 20 tablet','أدوية','20 قرص',3300,'https://cdn.chefaa.com/public/uploads/products/wellness-20-tab-q52p-01668001914.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25242');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73974','ويكيرا مساج جل | 70جم','Wikera Massage Gel | 70gm','أدوية','',11500,'https://cdn.chefaa.com/public/uploads/products/wikera-massage-gel-70gm-2tnz-01796671887.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73974');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:68182','ويغوفي 1مجم 3مل | 1 قلم مملوء مسبقًا','Wegovy 1mg 3ml | 1 Prefilled Pen','أدوية','',608000,'https://cdn.chefaa.com/public/uploads/products/wegovy-1mg-3ml-1-prefilled-pen-arw3-01777556137.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:68182');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62891','ويستوكسيتين 30مجم | 3 اقراص','Westoxetin 30mg | 3 Tab','أدوية','3 اقراص',23000,'https://cdn.chefaa.com/public/uploads/products/westoxetin-30mg-3tab-6k0e-01756145298.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62891');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63132','ويستريكتا 10مجم | 4 اقراص قابلة للذوبان في الفم','Westrecta 10mg | 4 Oral Dispersible Tabs','أدوية','4 اقراص',4700,'https://cdn.chefaa.com/public/uploads/products/westrecta-10mg-4-oral-dispersible-tabs-4tdk-01761817137.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63132');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25321','ويستاير 4 مجم | 14 كيس','Westair 4mg | 14 Sachets','أدوية','14 كيس',9800,'https://cdn.chefaa.com/public/uploads/products/westair-4-mg-14-sachets-oarr-01668172637.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25321');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9496','ويستابريث | لعلاج الانسداد الرئوى | 500 ميكروجرام | 20 قرص','Westabreath | Pulmonary Embolism | 500 mcg | 20 Tab','أدوية','20 قرص',16000,'https://cdn.chefaa.com/public/uploads/products/westabreath-pulmonary-embolism-500mcg-20tab-vqz0-01665672986.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9496');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63032','ويديبريكس 100مجم/مل مسحوق معلق بالفم | 30 مل','Wideprex 100mg/5ml Powder For Oral Suspention | 30 Ml','أدوية','',4900,'https://cdn.chefaa.com/public/uploads/products/ويديبريكس-100مجممل-مسحوق-معلق-بالفم-30-مل-mzm7-01761486348.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63032');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:47978','وايدبريكس | 100 ملجم / 5 مل معلق | 60 مل','Wideprex | 100Mg/5Ml Suspension | 60Ml','أدوية','',8300,'https://cdn.chefaa.com/public/uploads/products/wideprex-100mg5ml-suspension-60ml-n6dh-01727006067.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:47978');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24846','وايت بى بى تى مرهم | 20جم','White PPT OINT | 20gm','أدوية','',1890,'https://cdn.chefaa.com/public/uploads/products/white-ppt-oint-20gm-6n39-01750338750.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24846');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:28300','وان تو ثري اكسترا | لتخفيف أعراض البرد | 20 كبسولة','One Two Three Extra | Relive Symptoms of Cold | 20 Capsules','أدوية','20 كبسولة',5000,'https://cdn.chefaa.com/public/uploads/products/one-two-three-20-capsules-x1oa-01729676224.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:28300');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63137','وان الفا فيتامين د نقط | 10مل','One Alpha Oral Drops 2mc/ml | 10ml','أدوية','',22100,'https://cdn.chefaa.com/public/uploads/products/one-alpha-oral-drops-2mcml-10ml-gf1s-01761818419.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63137');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:48916','هيومان البومين محلول بتركيز 20% | 100مل | 1 فيال (تاكيدا)','Human Albumin Solution IP 20% | 100ml | 1 Vial (Takeda)','أدوية','1 فيال',68150,'https://cdn.chefaa.com/public/uploads/products/human-albumin-20-mntx-01759052994.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:48916');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:64327','هيوماكسين رابيد 100 وحدة دولية | 3مل | 5 خرطوشة','Humaxin Rapid 100 IU | 3ml | 5 Cartridge','أدوية','',32200,'https://cdn.chefaa.com/public/uploads/products/humaxin-rapid-100-iu-3ml-5-cartridge-tqrr-01771539399.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:64327');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:47601','هيموكلين | جل للبواسير | 45مل','Hemoclin | Rapid Relief Gel | 45ML','أدوية','',39000,'https://cdn.chefaa.com/public/uploads/products/hemoclin-rapid-relief-gel-45ml-dkir-01726560234.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:47601');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:48257','هيموكلين | جل | 37 جرام','HemoClin | Gel | 37g','أدوية','',30000,'https://cdn.chefaa.com/public/uploads/products/hemoclin-rectal-gel-tube-37gm-u0x4-01727173101.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:48257');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63033','هيموستاتين 500مجم | 30 قرص','Haemostatine 500mg | 30 Tabs','أدوية','30 قرص',3900,'https://cdn.chefaa.com/public/uploads/products/haemostatine-500mg-30-tabs-3wbz-01761486817.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63033');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73875','هيموجيت شراب 50مجم/5مل | 100مل','Haemojet Syrup 50mg/5ml | 100ml','أدوية','',3750,'https://cdn.chefaa.com/public/uploads/products/haemojet-syrup-50mg5ml-100ml-5ocq-01796282628.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73875');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24378','هيليكيور 500مجم/20مجم/500مجم لعلاج جرثومة المعدة | 14 قرص','Heli-Cure 500mg/20mg/500mg To Treat Stomach Germs | 14 Tabs','أدوية','14 قرص',24000,'https://cdn.chefaa.com/public/uploads/products/heli-cure-14-tab-teci-01751194934.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24378');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24710','هيلسيك 20مجم | 14 كبسولة','Healsec 20mg | 14 Caps','أدوية','14 كبسولة',4700,'https://cdn.chefaa.com/public/uploads/products/healsec-omeprazole-20-mg-14-cap-8tyk-01667227457.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24710');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24681','هيلسيك 10مجم | 14 كبسولة','Healsec 10mg | 14 Caps','أدوية','14 كبسولة',2050,'https://cdn.chefaa.com/public/uploads/products/healsec-omeprazole-10-mg-14-cap-xj9j-01667218426.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24681');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:37397','هيلان كريم مساج | 50جم','Hillan | Massage Cream | 50gm','أدوية','',6100,'https://cdn.chefaa.com/public/uploads/products/helan-massage-cream-44br-01759746175.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:37397');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63039','هيل كويك 2% كريم | 15 جم','Heal Quick 2 % Cream | 15 gm','أدوية','',2200,'https://cdn.chefaa.com/public/uploads/products/heal-quick-2-cream-15-gm-ueo7-01761487860.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63039');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25082','هيكوماب مرهم | 15جم','Hykomap Oint | 15gm','أدوية','',1275,'https://cdn.chefaa.com/public/uploads/products/hykomap-oint-15gm-40if-01667801901.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25082');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25076','هيكوماب | 10لبوس','Hykomap | 10Supp','أدوية','10 لبوس',1800,'https://cdn.chefaa.com/public/uploads/products/hykomap-10supp-kckm-01738677102.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25076');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24802','هيكسيتول | غسول الفم | 100مل','Hexitol | Mouth - wash | 100ml','أدوية','',4990,'https://cdn.chefaa.com/public/uploads/products/hexitol-mouth-wash-100ml-k9ix-01667367392.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24802');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:36716','هيستوتك 24مجم | 20 قرص','Histotec 24mg | 20 Tabs','أدوية','20 قرص',2800,'https://cdn.chefaa.com/public/uploads/products/histotec-24-mg-30tablet-m4k5-01729593503.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:36716');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10920','هيسارتان | لعلاج ضغط الدم المرتفع 50/12.5مج | 10 اقراص','Hysartan | High Blood Pressure 50/12.5mg | 10 Tabs','أدوية','10 اقراص',2160,'https://cdn.chefaa.com/public/uploads/products/hysartan-high-blood-pressure-50-12-5mg-10tab-zb7n-01673439922.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10920');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10912','هيزار | لعلاج ارتفاع ضغط الدم 50/12.5مج | 14 قرص','Hyzaar | High Blood Pressure 50/12.5mg | 14 Tabs','أدوية','14 قرص',8300,'https://cdn.chefaa.com/public/uploads/products/hyzaar-high-blood-pressure-125-50-14tab-nand-01724152571.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10912');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:60700','هيريموز (أداليموماب – أداز) حقن 40 ملجم | 2 حقنة معبئة مسبقا','Hyrimoz (Adalimumab-Adaz) Injection 40mg | 2 Syrings','أدوية','',843500,'https://cdn.chefaa.com/public/uploads/products/hyrimoz-adalimumab-adaz-injection-40mg-04ml-2-syrings-rtxo-01740571532.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:60700');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:44593','هيربانا كبسول مدر للبن للرضاعه | 20 كبسولة','Herbana | 20 Caps','أدوية','20 كبسولة',6000,'https://cdn.chefaa.com/public/uploads/products/herbana-30-caps-zzjd-01742726352.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:44593');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63162','هيدوناك 5جم/ 25مل | 1 فيال ‎','Hidonac 5gm/25ml | 1 Vial','أدوية','1 فيال',68800,'https://cdn.chefaa.com/public/uploads/products/hidonac-5gm25ml-1-vial-p4wb-01761824293.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63162');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63146','هيدرين | جل سبراي لعلاج قمل الرأس | 100مل','Hedrin | Once Spray Gel For Head Lice Treatment | 100ml','أدوية','',24000,'https://cdn.chefaa.com/public/uploads/products/hedrin-once-spray-gel-for-head-lice-treatment-100ml-xwr2-01761820829.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63146');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:11048','هيدروكين | لمعالجة آلام العظام 200مج | 20 قرص','Hydroquine | To Treat Bone Pain 200mg | 20 Tabs','أدوية','20 قرص',8200,'https://cdn.chefaa.com/public/uploads/products/hydroquine-to-treat-bone-pain-200mg-20tab-dmjr-01724152038.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:11048');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9798','هيدروكورتيزون | لعلاج الالتهابات 100مج | 1 حقن','Hydrocortisone | To Treat Infections 100mg | 1 Vial','أدوية','',2600,'https://cdn.chefaa.com/public/uploads/products/hydrocortisone-to-treat-infections-100mg-1vial-a06u-01724151873.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9798');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31658','هيدروبليند | 0.5 مل | 30 جرعة أحادية','Hydroblend | 0.5 ml | 30 Mono Doses','أدوية','',4500,'https://cdn.chefaa.com/public/uploads/products/hydroblend-eye-drops-0-5mlx30-monodose-nsng-01724151794.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31658');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31657','هيدرو سيف سالتس | 10 أكياس','Hydro-Safe Salts | 10Sachets','أدوية','10 أكياس',4000,'https://cdn.chefaa.com/public/uploads/products/hydro-safe-sachets-txcg-01694009922.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31657');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63825','هيدراويل محلول ضد الجفاف بنكهة الفراولة | 240مل','Hydrawell Electrolyte Solution with Strawberry Flavor | 240ml','أدوية','',3900,'https://cdn.chefaa.com/public/uploads/products/hydrawell-electrolyte-solution-with-strawberry-flavor-240ml-vgzt-01768786476.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63825');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24178','هيدراسيك | الرضع 10 مجم | 1 جم | 16 كيس','Hidrasec | Infants 10 mg |1g | 16 Sachets','أدوية','16 كيس',5000,'https://cdn.chefaa.com/public/uploads/products/hidrasec-infants-10-mg-16-sachets-b9lg-01666188987.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24178');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73348','هيبوثيرونور 50ميكروجرام | 100قرص','Hypothyronor 50mcg | 100Tabs','أدوية','100 قرص',3900,'https://cdn.chefaa.com/public/uploads/products/hypothyronor-50mcg-100tablets-hs5i-01788801358.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73348');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73349','هيبوثيرونور 25 ميكروجرام | 100قرص','Hypothyronor 25mcg | 100Tabs','أدوية','100 قرص',3200,'https://cdn.chefaa.com/public/uploads/products/hypothyronor-25mcg-100tablets-mn3c-01788801471.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73349');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24109','هيباماكس بلس | 20كبسولات','Hipamax Plus | 20Caps','أدوية','20 كبسولات',11200,'https://cdn.chefaa.com/public/uploads/products/hipamax-plus-20-cap-lzes-01666012262.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24109');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24119','هيبافورت | منشط للكبد | 30 كبسولة','Hepafort | Liver Support | 30 Caps','أدوية','30 كبسولة',3300,'https://cdn.chefaa.com/public/uploads/products/hepafort-30-cap-b7wo-01675695165.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24119');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:30322','هيباجارد | 40 قرص','Hepaguard | 40 Tabs','أدوية','40 قرص',2000,'https://cdn.chefaa.com/public/uploads/products/hepaguard-40-tabs-5u9o-01757936484.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:30322');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73723','هيباتيكوم 140مجم | 30 كبسولة','Hepaticum 140mg | 30 Caps','أدوية','30 كبسولة',16500,'https://cdn.chefaa.com/public/uploads/products/hepaticum-140mg-30-caps-xkk0-01794523604.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73723');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31616','هيباتو فورتي | 30 كبسولة','Hepato-Forte | 30 Caps','أدوية','30 كبسولة',8100,'https://cdn.chefaa.com/public/uploads/products/hepato-forte-30-capsule-wmxu-01724066122.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31616');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:34993','هيبا ميرز | حبيبات للتناول عن طريق الفم 3مجم | 6 اكياس','Hepa Merz | Granulate for Oral Administration 3gm | 6 Sachs','أدوية','6 اكياس',4500,'https://cdn.chefaa.com/public/uploads/products/hepa-merz-3-gm-6-sachets-swdj-01759138578.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:34993');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10244','هيالون | علاج خشونة المفاصل 60مج/4مل | 1 سرنجة','Hyalone | Joint Roughness 60mg/4ml | 1 Vial','أدوية','1 سرنجة',280000,'https://cdn.chefaa.com/public/uploads/products/hyalone-joint-roughness-60mg-4ml-vial-w6ip-01669724136.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10244');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10253','هيالجان | تسكين الآم العظام 20مج/2مل | 1 حقنة','Hyalgan | Bone Pain Relief 20mg/2ml | 1 Vial','أدوية','',53100,'https://cdn.chefaa.com/public/uploads/products/hyalgan-bone-pain-relief-20mg2ml-1vial-hn81-01724149219.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10253');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63150','هوستى ريست مكمل غذائي شراب | 120مل','Hosti Rest Dietary Supplement Syrup | 120ml','أدوية','',5500,'https://cdn.chefaa.com/public/uploads/products/hosti-rest-dietary-supplement-syrup-120ml-ftqk-01761821891.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63150');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9813','هوستاكورتين لعلاج الحساسية 5مجم | 30 قرص','Hostacortin To Treat Allergies 5mg | 30 Tabs','أدوية','30 قرص',1200,'https://cdn.chefaa.com/public/uploads/products/hostacortin-to-treat-allergies-5mg-30tab-lkab-01666532499.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9813');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25184','هستازين-1 | 5/5مجم شراب | 100مل','Histazine-1 | 5/5mg Syrup | 100ml','أدوية','',3400,'https://cdn.chefaa.com/public/uploads/products/histazine-1-5-mg-5-ml-syrup-100-ml-pdkl-01751272577.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25184');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:69190','هايكوكسيا 90مجم | 30 قرص','Hicoxia 90mg | 30 Tabs','أدوية','30 قرص',20700,'https://cdn.chefaa.com/public/uploads/products/hicoxia-90mg-30-tabs-dvij-01779354517.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:69190');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63153','هايكوكسيا 90جم | 30 قرص','Hycoxia 90mg | 30 Tabs','أدوية','30 قرص',20700,'https://cdn.chefaa.com/public/uploads/products/hycoxia-90mg-30-tabs-sqgr-01761823018.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63153');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:69189','هايكوكسيا 60مجم | 30 قرص','Hicoxia 60mg | 30 Tabs','أدوية','30 قرص',19500,'https://cdn.chefaa.com/public/uploads/products/hicoxia-60mg-30-tabs-mtku-01779354581.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:69189');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63155','هايكوكسيا 60جم | 30 قرص','Hycoxia 60mg | 30 Tabs','أدوية','30 قرص',19500,'https://cdn.chefaa.com/public/uploads/products/hycoxia-60mg-30-tabs-9ftz-01761823296.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63155');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63159','هايكوكسيا 120جم | 7 قرص','Hicoxia 120gm | 7 Tabs','أدوية','7 قرص',6100,'https://cdn.chefaa.com/public/uploads/products/hicoxia-120gm-7-tabs-lyqd-01761823844.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63159');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31622','هايبيوتيك ن | 600 جرام | 80 مل معلق','Hibiotic N | 600gm | 80 Ml Susp','أدوية','',9200,'https://cdn.chefaa.com/public/uploads/products/hibiotic-n-600mg-susp-thzd-01724145856.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31622');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31620','هايبيوتيك | 375 ملغ | 20 قرص','Hibiotic | 375mg | 20 Tablet','أدوية','20 قرص',6600,'https://cdn.chefaa.com/public/uploads/products/hibiotic-375mg-tab-rjvd-01724143175.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31620');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:60765','هايبولاكت 0.5مجم | 2 قرص','Hypolact 0.5mg | 2 Tabs','أدوية','2 قرص',10300,'https://cdn.chefaa.com/public/uploads/products/hypolact-05mg-2tabs-pva8-01745744794.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:60765');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:34994','هايا ك 10مجم | 30 قرص للمضغ','Haya k 10mg | 30 Chewable Tabs','أدوية','30 قرص',2400,'https://cdn.chefaa.com/public/uploads/products/haya-k-10-mg-30-chewable-tabs-q0uc-01759929023.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:34994');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:61372','هاي هيت كريم | 45جم','Hi Heat Cream | 45gm','أدوية','',4990,'https://cdn.chefaa.com/public/uploads/products/hi-heat-cream-45gm-dfof-01752662961.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:61372');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:64185','هاي نوكس | 20 كبسولة','High Nox | 20 Caps','أدوية','20 كبسولة',12000,'https://cdn.chefaa.com/public/uploads/products/high-nox-20-caps-1mlm-01769726553.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:64185');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:47267','هاي ستار | مكمل غذائي | 20 كبسولة جيلاتينية','Hi Star | Dietary Supplement | 20 Gelatin Capsule','أدوية','20 كبسولة',3990,'https://cdn.chefaa.com/public/uploads/products/hi-star-dietary-supplement-20-gelatin-capsule-kbtb-01726141283.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:47267');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:38139','هاى ماكس مساج كريم | 60جم','Hi Max Massage Cream | 60gm','أدوية','',8500,'https://cdn.chefaa.com/public/uploads/products/hi-max-massage-cream-60-gm-59r7-01759750027.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:38139');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:39423','هاى بان | شراب | 100مل','Hi Pan | Syrup | 100ml','أدوية','',2250,'https://cdn.chefaa.com/public/uploads/products/hi-pan-syrup-100ml-5vyl-01728814599.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:39423');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25531','هالوناس | 1.5 ملغ | 10 أقراص','Halonace | 1.5 Mg | 10 tablet','أدوية','10 أقراص',1300,'https://cdn.chefaa.com/public/uploads/products/halonace-1-5-mg-10-tab-ma8q-01668433834.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25531');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:67746','هالورانج شراب | 60مل','Halorange Syrup | 60ml','أدوية','',7500,'https://cdn.chefaa.com/public/uploads/products/halorange-syrup-60ml-pira-01777156850.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:67746');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9595','هالدول ديكانوس | مضادات الذهان | 50 مج/ 1مل | 1 امبول','Haldol Decanoas | Antipsychotics | 50 mg / 1 ml | 1 Amp','أدوية','1 امبول',5700,'https://cdn.chefaa.com/public/uploads/products/haldol-decanoas-antipsychotics-50mg1ml-1amp-npa9-01665940844.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9595');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:48070','هابيكروس 35مجم/2.2مل | 1 حقنة مملوءة مسبقًا','Happycross 35mg/2.2ml | 1 Pre-filled Syringe','أدوية','',735000,'https://cdn.chefaa.com/public/uploads/products/happycross-35mg22ml-syringe-xh7z-01758101011.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:48070');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9216','نيوكليوبوفير فيلبا | لعلاج فيروس سي | 400 مج/100 مج | 28 قراص','Nucleobuvir Velpa | Hepatitis C | 400 mg/100 mg | 28 Tab','أدوية','',340000,'https://cdn.chefaa.com/public/uploads/products/nucleobuvir-velpa-hepatitis-c-400mg100mg-28tab-nonw-01665419553.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9216');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25279','نيوكلاف اكسترا 642.9مجم/5مل معلق | 100مل','Newclav Extra 642.9mg/5ml Susp | 100ml','أدوية','',13200,'https://cdn.chefaa.com/public/uploads/products/newclav-extra-6429mg-5ml-susp-100ml-b0hm-01668023714.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25279');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25436','نيوكلاف | 457مجم / 5مل معلق | 80مل','Newclav | 457mg/5ml Susp | 80ml','أدوية','',4950,'https://cdn.chefaa.com/public/uploads/products/newclav-457mg5ml-susp-80ml-7nyq-01668361879.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25436');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9701','نيوروجلوبـينتين مضاد للصرع 400مج | 30 كبسولة','Neuroglopentin Antiepileptic 400mg | 30 Caps','أدوية','30 كبسولة',14700,'https://cdn.chefaa.com/public/uploads/products/neuroglopentin-antiepileptic-400mg-30cap-rpnb-01736343140.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9701');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9649','نيوروجلوبـينتين | مضاد للصرع | 300 مج | 30 كبسولة','Neuroglopentin | Antiepileptic | 300 mg | 30 Cap XXXX','أدوية','30 كبسولة',11100,'https://cdn.chefaa.com/public/uploads/products/neuroglopentin-antiepileptic-300mg-30cap-1q84-01666021365.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9649');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9669','نيوروجلوبـينتين | مضاد للصرع | 100 مج | 30 كبسولة','Neuroglopentin | Antiepileptic | 100 mg | 30 Cap','أدوية','30 كبسولة',5400,'https://cdn.chefaa.com/public/uploads/products/neuroglopentin-antiepileptic-100mg-30cap-qhvd-01666100658.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9669');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:47374','نيوروتوب | 600 مجم | 100 قرص','Neurotop | 600mg | 100Tablet','أدوية','100 قرص',23250,'https://cdn.chefaa.com/public/uploads/products/neurotop-600mg-100tab-wt2u-01726322368.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:47374');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:68057','نيوروبيون فيتامين ب1, ب6, ب12 | 30 قرص','Neurobion Vitamin B1, B6 and B12 | 30 Tabs','أدوية','30 قرص',69000,'https://cdn.chefaa.com/public/uploads/products/neurobion-20-tabs-25mm-duikiytl-01777408719.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:68057');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:68056','نيوروبيون | 10 امبولات','Neurobion | 10 Amps','أدوية','10 امبول',140000,'https://cdn.chefaa.com/public/uploads/products/neurobion-10-amps-p6ny-01777408505.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:68056');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31424','نيوروبيون 3مل | 3 امبولات','Neurobion 3ml | 3 Amps','أدوية','3 امبول',2700,'https://cdn.chefaa.com/public/uploads/products/neurobion-3-amp-for-im-inj-3ml-oclx-01756039121.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31424');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31371','نيوتريترو كال د | شراب | 120 مل','Nutritru Cal D | Syrup | 120ml','أدوية','',3000,'https://cdn.chefaa.com/public/uploads/products/nutritru-cal-d-120-ml-syrup-mfuo-01729600615.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31371');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25594','نيوتري-سوفت | كريم | 30جم','Neutri-soft | Cream | 30gm','أدوية','',7000,'https://cdn.chefaa.com/public/uploads/products/neutri-soft-cream-30gm-puee-01668526397.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25594');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73563','نيوبريشن 1مجم | 20 قرص','Neopression 1mg | 20 Tabs','أدوية','20 قرص',6500,'https://cdn.chefaa.com/public/uploads/products/neopression-1mg-20-tabs-eh1q-01793656496.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73563');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:71527','نيكوريت | لصقات نيكوتين 25مجم | 7 لصقات','Nicorette | Nicotine Patches 25Mg | 7 Patches','أدوية','7 لصقات',42600,'https://cdn.chefaa.com/public/uploads/products/nicorette-invisi-patch-1-25-7patch-dr4x-01782910008.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:71527');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24712','نيكسيوم | 40 ملجم | 10 فيال','Nexium | 40 Mg | 10 Vial','أدوية','10 فيال',70000,'https://cdn.chefaa.com/public/uploads/products/nexium-40-mg-10-vial-9hxg-01667229164.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24712');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24509','نيكسيماش | 40 مجم | 7 أقراص','Neximash | 40 mg | 7 Tablet','أدوية','7 أقراص',7400,'https://cdn.chefaa.com/public/uploads/products/neximash-40-mg-14-cap-mnvu-01666802389.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24509');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63183','نيكسيليكو اكياس لاكتوفيرين للمناعة والانيميا | 7 اكياس','Nixeleco Lactoferrin for Immunity & Anemia | 7 Sachs','أدوية','7 اكياس',6900,'https://cdn.chefaa.com/public/uploads/products/nixeleco-lactoferrin-for-immunity-anemia-7-sachs-w8cs-01762075118.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63183');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:70289','نيكسيكيور بلس 20مجم/1680مجم | 14 كيس','Nexicure Plus 20/1680mg | 14 Sachets','أدوية','14 كيس',11200,'https://cdn.chefaa.com/public/uploads/products/nexicure-plus-201680mg-14-sachets-2ozq-01781039410.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:70289');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:71733','نيكسيكيور 40مجم | 30 قرص مغلف','NexiCure 40mg | 30 Coated Tabs','أدوية','30 قرص',22800,'https://cdn.chefaa.com/public/uploads/products/nexicure-40mg-30-coated-tabs-q4oz-01784484705.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:71733');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63821','نيكسيكيور 20مجم | 7 كيس','Nexicure 20mg | 7 Sachs','أدوية','7 كيس',7000,'https://cdn.chefaa.com/public/uploads/products/nexicure-20mg-7-sachs-rzei-01768784706.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63821');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73683','نيكسكيور بلس 1100/40مجم | 14 كبسولة جيلاتينية صلبة','Nexicure Plus 40/1100mg | 14 Hard Gelatin Caps','أدوية','14 كبسولة',10600,'https://cdn.chefaa.com/public/uploads/products/nexicure-plus-401100mg-14-hard-gelatin-caps-6j1i-01794434175.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73683');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26102','نيكسافار لعلاج اورام الكبد 200مجم | 60 قرص','Nexavar to Treat Liver Cancer 200mg | 60 Tabs','أدوية','60 قرص',1628000,'https://cdn.chefaa.com/public/uploads/products/nexavar-200-mg-60-tab-bzgu-01762783508.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26102');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10723','نيفيلوب بلاس | لخفض ضغط الدم 5/12.5مج | 20 قرص','Nevilob Plus | To Lower Blood Pressure 5/12.5mg | 20 Tabs','أدوية','20 قرص',8600,'https://cdn.chefaa.com/public/uploads/products/nevilob-plus-to-lower-blood-pressure-512-5mg-20tab-3e56-01665579618.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10723');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:26859','نيفستيم 480مكجم/0.5مل | 5 حقنة مملوءة مسبقًا','Nivestim 480mcg/0.5ml | 5 Prefilled Syringe','أدوية','',210000,'https://cdn.chefaa.com/public/uploads/products/nivestim-480-mcg05ml-5-prefilled-syringe-cn8l-01757844266.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:26859');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:45092','نيفروفلام 200مجم | 30 قرص','Nephroflam 200mg | 30 Tabs','أدوية','30 قرص',4200,'https://cdn.chefaa.com/public/uploads/products/nephroflam-200-mg-30-fctabs-pgld-01758020362.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:45092');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25469','نيستافورم | مرهم | 20جرام','Nystaform | Oint | 20gm','أدوية','',410,'https://cdn.chefaa.com/public/uploads/products/nystaform-oint-20gm-wcff-01668387662.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25469');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24405','نيستاتين | 100.000 وحدة دولية / مل | نقط فموية | 30مل','Nystatin | 100.000 i.u. /Ml | Oral drops | 30Ml','أدوية','',3000,'https://cdn.chefaa.com/public/uploads/products/nystatin-100000-iuml-oral-drops-30ml-vrd4-01666739392.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24405');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63820','نيزاكسيد 15مجم/مل شراب | 90مل‎','Nizaxid 15mg/ml Syrup | 90ml','أدوية','',4650,'https://cdn.chefaa.com/public/uploads/products/nizaxid-15mgml-syrup-90ml-iies-01768784428.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63820');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62643','نيرهافلوكس 40مجم | 20 فيلم قابل للذوبان','Nerhafluks 40mg | 20 Oro Dispersible Films','أدوية','',12000,'https://cdn.chefaa.com/public/uploads/products/nerhafluks-40-mg-20-dispe-films-icbs-01755686804.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62643');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:39830','نيركافيكس لتعزيز الطاقة 40ملجم | 30 فيلم سريع الذوبان بالفم','Nercafix to Promote Mental Alertness 40mg | 20 Orodispersable Films','أدوية','',5500,'https://cdn.chefaa.com/public/uploads/products/nercafix-40-mg-20-film-ijnd-01759239277.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:39830');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62645','نيرفالسيا | 20 كبسولة جيلاتينية','Nervalasia | 20 Hard Gelatin Caps','أدوية','20 كبسولة',23000,'https://cdn.chefaa.com/public/uploads/products/nervalasia-20-cap-sgbw-01755687463.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62645');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62644','نيرفال بلس | 30 قرص','Nerval Plus | 30 Tabs','أدوية','30 قرص',23000,'https://cdn.chefaa.com/public/uploads/products/nerval-plus-30-tab-fdoj-01755688019.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62644');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8762','نيرسيفاكسون مضاد حيوى 1جم للحقن العضلي | 1 فيال','Nercefaxon Antibiotic 1gm IM | 1 Vial','أدوية','1 فيال',5600,'https://cdn.chefaa.com/public/uploads/products/nercefaxon-antibiotic-1g-1vial-izpu-01671020883.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8762');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63185','نيتروبرينز 1مجم/مللي للحقن الوريدي | 50مل | 1 فيال','Nitroprinz 1mg/ml IV | 50ml | 1 Vial','أدوية','1 فيال',5150,'https://cdn.chefaa.com/public/uploads/products/nitroprinz-1mgml-50ml-1-vial-oqo6-01762076663.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63185');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:70299','نيتازوكسين 100مجم/5مل معلق | 60مل','Nitazoxin 100mg/5ml for Oral Susp. | 60ml','أدوية','',2200,'https://cdn.chefaa.com/public/uploads/products/nitazoxin-100mg5ml-for-oral-susp-60ml-ippm-01781040406.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:70299');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:60328','نيبيليت 5مجم | 14 قرص','Nebilet 5mg | 14 Tabs','أدوية','14 قرص',10200,'https://cdn.chefaa.com/public/uploads/products/nebilet-5mg-14-tabs-vebl-01740058904.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:60328');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10839','نيبيكارد | لعلاج الضغط المرتفع 5مج | 14 قرص','Nebicard | High Pressure 5mg | 14 Tabs','أدوية','14 قرص',4600,'https://cdn.chefaa.com/public/uploads/products/nebicard-high-pressure-5mg-14tab-fbgm-01719673902.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10839');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62653','نوماسيست للحفاظ علي دورة نوم صحية | 30 قرص','Nomassist to Maintain Healthy Sleep Cycle | 30 Tabs','أدوية','30 قرص',23000,'https://cdn.chefaa.com/public/uploads/products/nomassist-30-tab-ksx3-01755691994.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62653');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:67779','نولافر | مرهم ترياك | 40جم','Nolaver | Triac Ointment | 40gm','أدوية','',19000,'https://cdn.chefaa.com/public/uploads/products/nolaver-triac-ointment-40gm-fdg8-01777195619.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:67779');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10373','نوكسيلورن | مضاد للالتهابات 8مج | 30 قرص','Noxilorn | Anti-inflammatory 8mg | 30 Tabs','أدوية','30 قرص',2700,'https://cdn.chefaa.com/public/uploads/products/noxilorn-anti-inflammatory-8mg-30tab-snih-01719765998.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10373');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10162','نوفونورم | علاج السكر من النوع الثاني 0.5مج | 30 قرص','Novonorm | Type 2 Diabetes 0.5mg | 30 Tabs','أدوية','30 قرص',6600,'https://cdn.chefaa.com/public/uploads/products/novonorm-type2-diabetes-05mg-30tab-rppf-01719765864.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10162');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:64183','نوفوبانتوليكس 20مجم | 14 قرص','Novapantolix 20mg | 14 Tabs','أدوية','14 قرص',7000,'https://cdn.chefaa.com/public/uploads/products/novapantolix-20mg-14-tabs-mool-01769725777.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:64183');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:67407','نوفو بن 4 قلم انسولين | 1 قلم','Novopen 4 Insulin Pen | 1 Pen','أدوية','',35100,'https://cdn.chefaa.com/public/uploads/products/novopen-4-insulin-pen-1-pen-v1gz-01776688855.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:67407');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:56009','نوفراكت | محلول فموي من حمض الأليندرونيك 70مج | 75مل','Nofract | Alendronic Acid Oral Solution 70mg | 75ml','أدوية','',3200,'https://cdn.chefaa.com/public/uploads/products/nofract-70mg-alendronic-acid-oral-solution-75-ml6kbp-01736676421.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:56009');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63187','نوفاكتام 375مجم | 12 قرص‎','Novactam 375mg | 12 Tabs','أدوية','12 قرص',5850,'https://cdn.chefaa.com/public/uploads/products/novactam-375mg-12-tabs-jjgk-01762079073.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63187');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:49136','نورموكارد | 2.5مجم | 30 قرص','Normocard | 2.5mg | 30 Tabs','أدوية','30 قرص',1350,'https://cdn.chefaa.com/public/uploads/products/normocard-25mg-30-tabs-tkj4-01729504827.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:49136');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:62654','نورموكارد 10مجم | 30 قرص','Normocard 10mg | 30 Tabs','أدوية','30 قرص',8400,'https://cdn.chefaa.com/public/uploads/products/normocard-10-mg-30tab-lzwg-01755692121.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:62654');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:8291','نوراسين | مضاد حيوي | 400 مج | 10 اقراص','Noracin | Antibiotic | 400 mg | 10 Tab','أدوية','10 اقراص',2268,'https://cdn.chefaa.com/public/uploads/products/noracin-antibiotic-400mg-10tab-awiy-1644193557.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:8291');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:66754','نورادرينالين ميلان 8مجم/4مل وريد | 50 امبول','Noradrenaline Mylan 8mg/4ml I.V | 50 amps','أدوية','50 امبول',4750,'https://cdn.chefaa.com/public/uploads/products/noradrenaline-mylan-8mg4ml-iv-50-amps-rnsm-01775755502.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:66754');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63058','نوجيستريل 1.5مجم | 1 قرص','Nogestrel 1.5mg | 1 Tab','أدوية','1 قرص',1900,'https://cdn.chefaa.com/public/uploads/products/nogestrel-15mg-1-tab-jawb-01761506118.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63058');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63314','نوبيكا لعلاج أورام البروستاتا 300مجم | 112 قرص','Nubeqa to Treat Prostate Cancer 300mg | 112 Tabs','أدوية','112 قرص',5693900,'https://cdn.chefaa.com/public/uploads/products/nubeqa-to-treat-prostate-cancer-300mg-112-tabs-cz84-01762783178.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63314');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10325','نو-يوريك | لخفض حمض اليوريك 300مج | 20 قرص','No-Uric | To Lower Uric Acid 300mg | 20 Tabs','أدوية','20 قرص',3800,'https://cdn.chefaa.com/public/uploads/products/no-uric-to-lower-uric-acid-300mg-20tab-18k1-01719728883.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10325');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10324','نو-يوريك | لخفض حمض اليوريك 100مج | 50 قرص','No-Uric | To Lower Uric Acid 100mg | 50 Tabs','أدوية','50 قرص',6500,'https://cdn.chefaa.com/public/uploads/products/no-uric-to-lower-uric-acid-100mg-50tab-bntc-01719728962.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10324');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:73562','نو ميجران | 20 قرص','No Migrain | 20 Tabs','أدوية','20 قرص',9300,'https://cdn.chefaa.com/public/uploads/products/no-migrain-20-tabs-zwjm-01793653362.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:73562');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:37356','نو سبازم 10مجم | 30 قرص','Nu Spasm 10mg | 30 Tabs','أدوية','30 قرص',4400,'https://cdn.chefaa.com/public/uploads/products/nospasm-tablets-rgkx-01759747234.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:37356');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:61975','نو روس بودر لطرد السموم وتجديد الخلايا التالفة | 500جم','No Ros Detox Repair Healing Powder | 500gm','أدوية','',150000,'https://cdn.chefaa.com/public/uploads/products/no-ros-powder-500gm-dnmc-01755159968.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:61975');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:38116','نكسيام 40مج | 1 فيال','Nexium 40mg | 1 Vial','أدوية','1 فيال',10000,'https://cdn.chefaa.com/public/uploads/products/nexium-40-mg-vial-ed3o-01737639921.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:38116');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:47264','نرفجاب | 75 مجم | 30 كبسولة جيلاتينية','Nervagab | 75mg | 30 Gelatin Caps','أدوية','30 كبسولة',6900,'https://cdn.chefaa.com/public/uploads/products/nervagab-75mg-30-gelatin-caps-z3np-01726140797.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:47264');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24208','نت لوك | 20ملج | 20كبسولة','NetLook | 20Mg | 20Cap','أدوية','20 كبسولة',27400,'https://cdn.chefaa.com/public/uploads/products/netlook-20mg-20cap-t7n8-01719675515.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24208');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24204','نت لوك 40مج | 20 كبسولة','NetLook 40mg | 20 Caps','أدوية','20 كبسولة',39400,'https://cdn.chefaa.com/public/uploads/products/netlook-40mg-20cap-1pbi-01740568873.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24204');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24258','نت كلين | 500مج | 12 قرص','Nit Clean | 500mg | 12 Tabs','أدوية','12 قرص',4800,'https://cdn.chefaa.com/public/uploads/products/nit-clean-500-mg-12-tab-sjo8-01719676246.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24258');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9899','نبيدو | لتنشيط هرمون الذكورة | 1000 مج/4 مل | 1 حقن','Nebido | to Activate the Male Hormone | 1000 mg/4 ml | 1 Vial','أدوية','',65600,'https://cdn.chefaa.com/public/uploads/products/nebido-to-activate-the-male-hormone-1000mg4ml-1vial-vv59-01701244424.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9899');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:68015','نانولايز شراب | 100مل','Nanolase Syrup | 100ml','أدوية','',6500,'https://cdn.chefaa.com/public/uploads/products/nanolase-syrup-100ml-sugu-01777375080.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:68015');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25892','نانديورابولين 50مجم/1مل للحقن العضلي | 1 امبول','Nandurabolin 50mg/1ml IM | 1 Amp','أدوية','1 امبول',2350,'https://cdn.chefaa.com/public/uploads/products/nandurabolin-50mg1ml-1amp-e3le-01759927520.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25892');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24566','ناكاتو | شامبو للشعر | 200مل','Nakato | Hair shampoo | 200Ml','أدوية','',10000,'https://cdn.chefaa.com/public/uploads/products/nakato-hair-shampoo-200ml-tju6-01667087997.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24566');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9074','نافيلوكا | مضاد للفطريات | 200 مج | 14 كبسولة','Naviluca | Antifungal | 200 mg | 14 Cap','أدوية','14 كبسولة',21850,'https://cdn.chefaa.com/public/uploads/products/naviluka-antifungal-200mg-14cap-qkd2-01665415986.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9074');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:70988','نافيلوكا 2مجم/مل فيال للحقن الوريدي | 100مل','Naviluca 2mg/ml Vial for IV | 100ml','أدوية','',14700,'https://cdn.chefaa.com/public/uploads/products/naviluca-2mgml-vial-for-iv-100ml-eu0y-01781736532.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:70988');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:25038','نافكون أ قطرة عين | 15مل','Naphcon A Eye Drop | 15ml','أدوية','',1200,'https://cdn.chefaa.com/public/uploads/products/naphcon-a-eye-drops-15-ml-1m3n-01667739866.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:25038');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63814','ناش نوكت | 30 قرص','Nash Noct | 30 Tabs','أدوية','30 قرص',10500,'https://cdn.chefaa.com/public/uploads/products/nash-noct-30-tabs-hrqo-01768781072.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63814');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63813','ناش اس بايكارب 500مجم | 30 قرص','Nash S Bicarbon 500mg | 30 tabs','أدوية','30 قرص',6900,'https://cdn.chefaa.com/public/uploads/products/nash-s-bicarbon-500mg-30-tabs-vwg1-01768780881.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63813');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:63812','ناش اس بايكارب 1000مجم | 30 قرص','Nash S Bicarbon 1000mg | 30 tabs','أدوية','30 قرص',11000,'https://cdn.chefaa.com/public/uploads/products/nash-s-bicarbon-1000mg-30-tabs-vocr-01768780772.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:63812');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10729','ناتريكسام لعلاج أمراض ضغط الدم 1.5/10مج | 28 قرص','Natrixam Blood Pressure Diseases 1.5/10mg | 28 Tabs','أدوية','28 قرص',8800,'https://cdn.chefaa.com/public/uploads/products/natrixam-blood-pressure-diseases-1-5-10mg-28tab-631b-01719673682.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10729');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:71150','ناترول ميلاتونين 5مجم | 100 كبسولة','Natrol Melatonin 5mg | 100 Tabs','أدوية','100 كبسولة',175000,'https://cdn.chefaa.com/public/uploads/products/natrol-melatonin-5mg-100-tabs-ik51-01782057534.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:71150');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:24512','نابيزول | 40 ملجم | 1 فيال','Napizole | 40mg | 1vial','أدوية','1 فيال',6000,'https://cdn.chefaa.com/public/uploads/products/napizole-omeprazole-40-mg-1-vial-nw5a-01666802797.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:24512');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:31248','ميودونيا 20مجم | 30 قرص','Myodonia 25mg | 30 Tabs','أدوية','30 قرص',4200,'https://cdn.chefaa.com/public/uploads/products/myodonia-25-mg-30-fc-tabs-bzot-01758114652.png','💊',1,0,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:31248');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:10667','ميوجريل | لمنع النوبات القلبية 75مج | 30 قرص','Myogrel | To Prevent Heart Attacks 75mg | 30 Tabs','أدوية','30 قرص',12000,'https://cdn.chefaa.com/public/uploads/products/myogrel-to-prevent-heart-attacks-75mg-30tab-ti73-01719672002.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:10667');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9776','مينيرين ميلت | التبول اللاإرادي | 60 ميكروجرام | 30 قرص','Minirin Melt | Involuntary Urination | 60 MCG | 30 Tab','أدوية','30 قرص',51000,'https://cdn.chefaa.com/public/uploads/products/minirin-melt-involuntary-urination-60mcg-30tab-68qa-01732454296.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9776');
INSERT INTO products (merchant_id,sku,name_ar,name_en,category,unit,price_cents,image_url,emoji,in_stock,rx,price_on_request,hidden)
SELECT 3,'chefaa:9775','مينيرين ميلت | التبول اللاإرادي | 120ميكروجرام | 30 قرص','Minirin Melt | Involuntary Urination | 120 MCG | 30 Tab','أدوية','30 قرص',84000,'https://cdn.chefaa.com/public/uploads/products/minirin-melt-involuntary-urination-120mcg-30tab-75j5-01666529314.png','💊',1,1,0,0
WHERE NOT EXISTS (SELECT 1 FROM products WHERE sku='chefaa:9775');
