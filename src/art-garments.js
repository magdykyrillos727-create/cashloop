// Drawn garments and shoes. Not photographs, and never pretending to be: one shape per type, painted in the
// colour the product name says, on the same cream card the rest of the app uses. Three variants per
// type-and-colour so a shelf of eight t-shirts does not repeat one picture.
//
// The path is the key: /img/art/<type>-<colour>-<variant>.jpg. When real photographs arrive, the same rows
// are pointed at the photo and image_kind flips from 'art' to 'photo'. Nothing else changes.
const fs = require('fs');
const path = require('path');

const W = 600, H = 600;
const OUT = path.join(__dirname, '..', 'public', 'img', 'art');

// Arabic colour words -> a body colour, a shade for the folds and a light for the highlight.
const COLOURS = [
  [/(أسود|اسود|black)/i, ['#2b2b30', '#17171b', '#4a4a52']],
  [/(أبيض|ابيض|white)/i, ['#f7f5f1', '#ddd8cf', '#ffffff']],
  [/(كريمي|كريم|أوف وايت|اوف وايت|cream|off.?white)/i, ['#f2e7d3', '#dccdb2', '#fffaf0']],
  [/(بيج|beige|sand|كافي)/i, ['#ddc8a8', '#c4ac86', '#f2e4cd']],
  [/(رمادي|رصاصي|grey|gray)/i, ['#9aa0a6', '#7c8288', '#c2c7cc']],
  [/(كحلي|navy)/i, ['#1f2b46', '#131c2f', '#33456b']],
  [/(أزرق|ازرق|blue)/i, ['#2f6fb3', '#215487', '#5b96d0']],
  [/(أحمر|احمر|red)/i, ['#b3202f', '#8c1622', '#d64a58']],
  [/(أخضر|اخضر|green)/i, ['#3f7d4f', '#2e5f3b', '#63a273']],
  [/(وردي|روز|بينك|pink|rose)/i, ['#d98aa0', '#bd6d84', '#f0b3c4']],
  [/(موف|بنفسجي|purple|violet)/i, ['#7a5a9c', '#5d4278', '#9c7dba']],
  [/(بني|هافان|brown|tan)/i, ['#7a5334', '#5d3d24', '#9b7350']],
  [/(أصفر|اصفر|yellow|مستردة)/i, ['#d9b23a', '#b3912a', '#eccd68']],
  [/(تركواز|فيروزي|teal)/i, ['#2f8f8a', '#226e6a', '#57b3ae']],
];
const DEFAULT_COLOUR = ['#8a8f96', '#6b7076', '#a9aeb4'];

const colourOf = name => (COLOURS.find(([re]) => re.test(String(name || ''))) || [null, DEFAULT_COLOUR])[1];

// type from the name, most specific first
const TYPES = [
  ['boot', /(بوت|هاف بوت|boot|chelsea|تشيلسي)/i],
  ['sneaker', /(سنيكر|سنيكرز|sneaker|كوتشي|كوتشى|رياضي|رياضى|running|trainer)/i],
  ['sandal', /(صندل|شبشب|sandals?|flip.?flop|سليبر|slipper)/i],
  ['shoe', /(حذاء|حذا|جزم|shoe|شوز|loafer|موكاسان)/i],
  ['sock', /(شراب|جوارب|socks?)/i],
  ['abaya', /(عباية|عبايه|abaya|جلابية|جلابيه|caftan|قفطان)/i],
  ['dress', /(فستان|dress|سكورت|skirt|جيبة|جيبه)/i],
  ['jacket', /(جاكيت|jacket|معطف|بالطو|coat|كوت|blazer|بليزر)/i],
  ['suit', /(بدلة|بدله|suit|طقم)/i],
  // a t-shirt and a shirt are checked before trousers: "short sleeve" is a sleeve, not a pair of shorts
  ['tshirt', /(تيشيرت|تيشرت|t-?shirt|تي شيرت)/i],
  ['shirt', /(قميص|shirt|بلوزة|بلوزه|blouse|تونيك|tunic|بولو|polo)/i],
  ['trousers', /(بنطلون|بنطال|جينز|jeans|trousers|pants|\bshorts?\b|شورت)/i],
  ['bag', /(شنطة|شنطه|حقيبة|bag|tote|كلاچ|clutch)/i],
  ['cap', /(كاب|طاقية|طاقيه|cap|hat|هات|بيريه)/i],
  ['scarf', /(طرحة|طرحه|شال|scarf|حجاب|ايشارب|إيشارب)/i],
];

const typeOf = name => { const n = String(name || ''); const hit = TYPES.find(([, re]) => re.test(n)); return hit ? hit[0] : 'tshirt'; };

// --- shapes -------------------------------------------------------------------------------------
// Each shape is drawn inside roughly x 150..450, y 120..500, on a 600 square.
const SHAPES = {
  tshirt: c => `
    <path d="M214 172 l-86 44 l32 84 l54 -22 l0 190 l172 0 l0 -190 l54 22 l32 -84 l-86 -44 q-43 26 -86 0 z" fill="${c[0]}"/>
    <path d="M214 172 q43 28 86 0" fill="none" stroke="${c[1]}" stroke-width="8"/>
    <path d="M300 205 l0 260" stroke="${c[1]}" stroke-width="3" opacity=".35"/>
    <path d="M232 250 q-6 60 2 96" stroke="${c[2]}" stroke-width="10" opacity=".45" fill="none"/>`,
  shirt: c => `
    <path d="M228 168 l-72 34 l20 64 l50 -16 l0 232 l148 0 l0 -232 l50 16 l20 -64 l-72 -34 l-72 20 z" fill="${c[0]}"/>
    <path d="M228 168 l72 20 l72 -20 l-24 -14 l-96 0 z" fill="${c[2]}"/>
    <path d="M300 188 l0 280" stroke="${c[1]}" stroke-width="4"/>
    ${[240, 285, 330, 375, 420].map(y => `<circle cx="300" cy="${y}" r="7" fill="${c[2]}"/>`).join('')}
    <path d="M250 210 l0 90" stroke="${c[1]}" stroke-width="8" opacity=".35"/>`,
  trousers: c => `
    <path d="M232 160 l136 0 l10 60 l-16 280 l-62 0 l-6 -200 l-6 200 l-62 0 l-16 -280 z" fill="${c[0]}"/>
    <rect x="232" y="160" width="136" height="34" fill="${c[1]}"/>
    <path d="M300 194 l0 306" stroke="${c[1]}" stroke-width="4" opacity=".6"/>
    <path d="M256 210 q10 20 0 40" stroke="${c[2]}" stroke-width="6" fill="none" opacity=".6"/>`,
  jeans: c => `
    <path d="M232 160 l136 0 l10 60 l-16 280 l-62 0 l-6 -200 l-6 200 l-62 0 l-16 -280 z" fill="${c[0]}"/>
    <rect x="232" y="160" width="136" height="30" fill="${c[1]}"/>
    <path d="M250 205 q16 16 0 34" stroke="${c[2]}" stroke-width="4" fill="none"/>
    <path d="M350 205 q-16 16 0 34" stroke="${c[2]}" stroke-width="4" fill="none"/>
    <path d="M240 200 l120 0" stroke="${c[2]}" stroke-width="3" stroke-dasharray="7 6" opacity=".8"/>
    <path d="M268 500 l0 -280" stroke="${c[2]}" stroke-width="3" stroke-dasharray="7 6" opacity=".6"/>`,
  jacket: c => `
    <path d="M226 168 l-74 36 l22 70 l48 -18 l0 226 l156 0 l0 -226 l48 18 l22 -70 l-74 -36 l-74 18 z" fill="${c[0]}"/>
    <path d="M300 186 l0 296" stroke="${c[1]}" stroke-width="6"/>
    <path d="M252 186 l-26 60 l30 10 l26 -52 z" fill="${c[2]}"/>
    <path d="M348 186 l26 60 l-30 10 l-26 -52 z" fill="${c[2]}"/>
    <circle cx="300" cy="300" r="6" fill="${c[2]}"/><circle cx="300" cy="360" r="6" fill="${c[2]}"/>`,
  dress: c => `
    <path d="M252 150 q48 22 96 0 l18 90 l-22 24 l50 236 l-188 0 l50 -236 l-22 -24 z" fill="${c[0]}"/>
    <path d="M252 150 q48 22 96 0" fill="none" stroke="${c[1]}" stroke-width="6"/>
    <path d="M262 264 q38 22 76 0" stroke="${c[1]}" stroke-width="5" fill="none" opacity=".7"/>
    <path d="M300 300 l0 200" stroke="${c[1]}" stroke-width="3" opacity=".35"/>`,
  sock: c => `
    <path d="M222 170 l84 0 l0 150 q0 40 -26 62 l-58 46 q-24 18 -40 -6 q-14 -22 8 -38 l32 -26 l0 -188 z" fill="${c[0]}"/>
    <rect x="222" y="170" width="84" height="34" fill="${c[1]}"/>
    <path d="M240 230 l48 0" stroke="${c[2]}" stroke-width="6" opacity=".7"/>`,
  sneaker: c => `
    <path d="M150 400 q0 -60 54 -78 l70 -26 q34 -12 54 12 l58 74 q52 10 60 46 l0 22 l-296 0 z" fill="${c[0]}"/>
    <path d="M150 430 l296 0 l0 26 q0 14 -16 14 l-264 0 q-16 0 -16 -14 z" fill="${c[1]}"/>
    <path d="M232 322 l70 44 M250 300 l70 44 M270 282 l66 42" stroke="${c[2]}" stroke-width="9" stroke-linecap="round"/>
    <path d="M356 356 q40 8 48 34" stroke="${c[2]}" stroke-width="7" fill="none"/>`,
  boot: c => `
    <path d="M232 150 l92 0 l0 210 q0 30 22 44 l66 40 q20 12 8 32 q-12 18 -34 8 l-116 -52 q-38 -18 -38 -62 z" fill="${c[0]}"/>
    <path d="M232 150 l92 0 l0 30 l-92 0 z" fill="${c[2]}"/>
    <path d="M210 470 l218 0 l0 24 q0 14 -16 14 l-186 0 q-16 0 -16 -14 z" fill="${c[1]}"/>
    <path d="M250 240 l56 0 M250 280 l56 0" stroke="${c[1]}" stroke-width="5" opacity=".5"/>`,
  sandal: c => `
    <path d="M160 434 q0 -16 16 -20 l248 0 q16 4 16 20 l0 20 l-280 0 z" fill="${c[1]}"/>
    <path d="M186 420 q44 -84 114 -84 q70 0 114 84" fill="none" stroke="${c[0]}" stroke-width="16" stroke-linecap="round"/>
    <path d="M300 340 l0 80" stroke="${c[0]}" stroke-width="14" stroke-linecap="round"/>
    <path d="M246 392 l108 0" stroke="${c[2]}" stroke-width="9" opacity=".8"/>`,
  shoe: c => `
    <path d="M168 420 q0 -58 62 -74 l86 -22 q40 -10 66 16 l30 30 q46 12 52 50 l0 20 l-296 0 z" fill="${c[0]}"/>
    <path d="M168 442 l296 0 l0 20 q0 12 -14 12 l-268 0 q-14 0 -14 -12 z" fill="${c[1]}"/>
    <path d="M236 360 q40 -22 82 -4" fill="none" stroke="${c[2]}" stroke-width="7"/>
    <path d="M300 386 l0 50" stroke="${c[1]}" stroke-width="5" opacity=".6"/>`,
  bag: c => `
    <path d="M196 250 l208 0 l16 210 l-240 0 z" fill="${c[0]}"/>
    <path d="M246 250 q54 -100 108 0" fill="none" stroke="${c[1]}" stroke-width="14"/>
    <rect x="196" y="250" width="208" height="26" fill="${c[2]}"/>
    <circle cx="300" cy="330" r="12" fill="${c[2]}"/>`,
  cap: c => `
    <path d="M190 330 q0 -110 110 -110 q110 0 110 110 l-220 0 z" fill="${c[0]}"/>
    <path d="M300 220 l0 110" stroke="${c[1]}" stroke-width="4" opacity=".6"/>
    <path d="M190 330 l220 0 q56 0 62 34 l-282 0 q0 -34 0 -34 z" fill="${c[1]}"/>`,
  scarf: c => `
    <path d="M212 200 q88 -60 176 0 l0 150 q-88 50 -176 0 z" fill="${c[0]}"/>
    <path d="M212 200 q88 40 176 0" fill="none" stroke="${c[1]}" stroke-width="8"/>
    <path d="M240 350 l-10 120 q40 20 80 0 l-10 -120" fill="${c[0]}" stroke="${c[1]}" stroke-width="4"/>
    <path d="M250 240 q50 24 100 0" stroke="${c[2]}" stroke-width="5" fill="none" opacity=".6"/>`,
  suit: c => `
    <path d="M228 168 l-74 36 l22 70 l48 -18 l0 226 l152 0 l0 -226 l48 18 l22 -70 l-74 -36 l-72 18 z" fill="${c[0]}"/>
    <path d="M300 186 l-34 60 l34 60 l34 -60 z" fill="${c[2]}"/>
    <path d="M300 186 l0 296" stroke="${c[1]}" stroke-width="5"/>
    <circle cx="300" cy="340" r="7" fill="${c[2]}"/>`,
  abaya: c => `
    <path d="M252 152 q48 20 96 0 l30 96 l-18 22 l26 232 l-172 0 l26 -232 l-18 -22 z" fill="${c[0]}"/>
    <path d="M300 172 l0 330" stroke="${c[1]}" stroke-width="4" opacity=".7"/>
    <path d="M252 152 q48 20 96 0" fill="none" stroke="${c[1]}" stroke-width="6"/>
    <path d="M262 230 q38 14 76 0" stroke="${c[2]}" stroke-width="4" fill="none" opacity=".6"/>`,
};

const BGS = [['#fbf7f0', '#f0e8dc'], ['#fdf3f4', '#f4e3e6'], ['#f7f8f9', '#e9ecef']];
const bg = v => {
  const [a, b] = BGS[v % 3];
  return `<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
  <radialGradient id="sh"><stop offset="0" stop-color="#3d0b17" stop-opacity=".18"/><stop offset="1" stop-color="#3d0b17" stop-opacity="0"/></radialGradient>
 </defs><rect x="0" y="0" width="${W}" height="${H}" fill="url(#bg)"/>
 <ellipse cx="300" cy="505" rx="${140 + (v % 3) * 6}" ry="22" fill="url(#sh)"/>`;
};
function svgFor(type, colour, variant) {
  const shape = SHAPES[type] || SHAPES.tshirt;
  const tilt = [-5, 4][Math.floor(variant / 3) % 2];
  const scale = [1, 0.95][Math.floor(variant / 6) % 2];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 600 600">
   ${bg(variant)}
   <g transform="rotate(${tilt} 300 320) translate(300 320) scale(${scale}) translate(-300 -320)"
      stroke="${colour[1]}" stroke-width="2.6" stroke-opacity=".55">${shape(colour)}</g>
  </svg>`;
}

const VARIANTS = 12;
const keyFor = (type, colourIndex, variant) => `art/${type}-c${colourIndex + 1}-v${variant + 1}.jpg`;


function render(product, id, variantOverride = null) {
  const text = [product.name_ar, product.name, product.name_en].filter(Boolean).join(' ');
  const type = typeOf(text);
  let ci = COLOURS.findIndex(([re]) => re.test(text));
  // The name says no colour, so any colour is true: pick one from the row itself rather than painting
  // forty sneakers the same grey.
  if (ci < 0) ci = Math.abs(Number(id) || 0) % COLOURS.length;
  const colour = COLOURS[ci][1];
  const variant = variantOverride != null ? variantOverride % VARIANTS : Math.abs(Number(id) || 0) % VARIANTS;
  return { type, colour, variant, path: '/img/' + keyFor(type, ci, variant), svg: svgFor(type, colour, variant) };
}

module.exports = { render, typeOf, colourOf, SHAPES, COLOURS };

if (require.main === module) {
  fs.mkdirSync(OUT, { recursive: true });
  const types = Object.keys(SHAPES);
  let n = 0;
  for (const type of types) {
    COLOURS.forEach(([, colour], ci) => {
      for (let v = 0; v < 12; v++) {
        const f = path.join(OUT, `${type}-c${ci + 1}-v${v + 1}.svg`);
        fs.writeFileSync(f, svgFor(type, colour, v));
        n++;
      }
    });
    const f = path.join(OUT, `${type}-c${COLOURS.length + 1}-v1.svg`);
    fs.writeFileSync(f, svgFor(type, DEFAULT_COLOUR, 0));
    n++;
  }
  console.log(`${n} svg files for ${types.length} types in ${OUT}`);
}
