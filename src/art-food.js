// Drawn dishes, for the same reason the garments are drawn: a shelf where every meal shows the same
// stock photo is worse than a shelf that shows a simple, honest picture of what the dish is.
//
// The key is the path, exactly like the garments: /img/art/food-<type>-c<n>-v<m>.jpg, so a later pass
// can replace any of them with a real photograph by changing image_url and image_kind only.
const fs = require('fs');
const path = require('path');

const W = 600, H = 600;
const OUT = path.join(__dirname, '..', 'public', 'img', 'art');

// a dish is drawn in a warm palette: the food itself, the plate, and a garnish
const PLATE = '#f6f1e8', PLATE_EDGE = '#e3d9c9', TABLE = '#f0e6d8';

const TYPES = [
  ['pizza', /(بيتزا|pizza)/i],
  ['burger', /(برجر|برج|burger|همبرجر|hamburger)/i],
  ['crepe', /(كريب|crepe|فطير|فطيرة|بان كيك|pancake)/i],
  ['sandwich', /(ساندويتش|سندوتش|sandwich|شاورما|shawarma|توست|toast|تونة|تونه|tuna)/i],
  ['fries', /(بطاطس|بطاطا|fries|فرايز|حلقات بصل|onion rings)/i],
  ['tenders', /(نجتس|ناجتس|nuggets|سترتس|strips|صوابع|أصابع|اصابع|موتزاريلا|mozzarella sticks|تشيكن فيليه|فيليه|فيليه)/i],
  ['kebab', /(كباب|كفتة|كفته|مشوي|مشوى|شيش|grill|kebab|kofta|ريش|ستيك|steak|سجق|سوسيس|sausage)/i],
  ['chicken', /(فراخ|فرخة|دجاج|chicken|تشكن|تشيكن|شيش طاووق|طاووق|كرسبي|crispy|زنجر|zinger|جريل|grill|مشوي)/i],
  ['fish', /(سمك|fish|جمبري|جمبرى|shrimp|سي فود|seafood)/i],
  ['koshary', /(كشري|koshary|koshari|أرز|ارز|rice|معكرونة|مكرونة|pasta|نودلز)/i],
  ['soup', /(شوربة|شوربه|soup|عدس|lentil)/i],
  ['salad', /(سلطة|سلطه|salad|تبولة|فتوش|كولسلو|coleslaw)/i],
  ['breakfast', /(فطار|فطور|breakfast|فول|طعمية|طعميه|فلافل|falafel|beans)/i],
  ['dessert', /(حلو|حلوى|كيك|cake|بسكوت|dessert|أم علي|ام علي|كنافة|بسبوسة|آيس|ايس|ice)/i],
  ['drink', /(عصير|juice|مشروب|drink|بيبسي|كولا|cola|شاي|tea|قهوة|coffee|مياه|water|سموذي|smoothie)/i],
];
const typeOf = name => { const hit = TYPES.find(([, re]) => re.test(String(name || ''))); return hit ? hit[0] : 'plate'; };

const plate = () => `<ellipse cx="300" cy="360" rx="196" ry="150" fill="${PLATE}" stroke="${PLATE_EDGE}" stroke-width="6"/>
  <ellipse cx="300" cy="352" rx="150" ry="112" fill="#fffdf8"/>`;

const DISHES = {
  tenders: () => `${plate()}
    ${[[248, 318, -14], [300, 336, 6], [356, 330, 18], [276, 372, -6], [334, 380, 12]].map(([x, y, r]) =>
      `<g transform="rotate(${r} ${x} ${y})"><path d="M${x - 34} ${y} q10 -22 34 -22 q24 0 34 22 q-10 20 -34 20 q-24 0 -34 -20 z" fill="#d8a45c"/>
       <path d="M${x - 26} ${y - 4} q8 -12 26 -12" stroke="#e8c184" stroke-width="6" fill="none"/></g>`).join('')}
    <path d="M226 402 q74 22 148 -2" stroke="#4e7a3a" stroke-width="8" fill="none"/>`,
  crepe: () => `${plate()}
    <path d="M206 356 q94 -58 190 -4 q-24 66 -96 70 q-74 6 -94 -66 z" fill="#e8c078"/>
    <path d="M214 352 q92 -50 176 -4" stroke="#d0a35c" stroke-width="8" fill="none"/>
    <path d="M240 340 q60 -18 118 2" stroke="#8a4a2f" stroke-width="14" fill="none" stroke-linecap="round"/>
    <path d="M232 300 q28 -22 60 -10" stroke="#4e7a3a" stroke-width="8" fill="none"/>`,
  fries: () => `${plate()}
    <path d="M232 372 l132 0 l-14 46 q-52 12 -104 0 z" fill="#c0392b"/>
    <path d="M234 366 l128 0" stroke="#a5311f" stroke-width="8"/>
    ${[[252,300,-8],[276,286,4],[300,292,-3],[322,300,9],[342,306,-6],[264,318,12],[312,320,-10],[290,310,0]].map(([x,y,r])=>`<rect x="${x}" y="${y}" width="18" height="${372-y}" rx="6" fill="#e8b64a" transform="rotate(${r} ${x+9} ${y})"/>`).join('')}
    <path d="M226 348 q74 26 150 0" stroke="#4e7a3a" stroke-width="8" fill="none"/>`,
  plate: () => `${plate()}
    <path d="M214 372 q30 -62 74 -58 q44 4 46 58 z" fill="#f0dcb0"/>
    ${[0, 1, 2, 3, 4].map(i => `<circle cx="${232 + i * 18}" cy="${352 + (i % 2) * 10}" r="6" fill="#e2c98c"/>`).join('')}
    <path d="M330 384 q-14 -40 18 -46 q34 -6 40 34 q4 26 -20 30 q-30 4 -38 -18 z" fill="#a85f3c"/>
    <path d="M338 366 q22 -10 40 2" stroke="#c47a4f" stroke-width="7" fill="none"/>
    <path d="M212 330 q26 -18 52 -6 q-20 16 -52 6 z" fill="#4e7a3a"/>
    <path d="M300 392 q34 10 62 -2" stroke="#4e7a3a" stroke-width="7" fill="none"/>`,
  kebab: () => `${plate()}
    ${[0, 1, 2].map(i => `<g transform="rotate(-12 300 352)"><rect x="196" y="${318 + i * 34}" width="208" height="20" rx="10" fill="#8a4a2f"/>
      <rect x="196" y="${322 + i * 34}" width="208" height="8" rx="4" fill="#a85f3c"/>
      <circle cx="188" cy="${328 + i * 34}" r="7" fill="#d9d2c4"/></g>`).join('')}
    <path d="M232 300 q34 -20 68 -4" stroke="#4e7a3a" stroke-width="8" fill="none"/>`,
  chicken: () => `${plate()}
    <path d="M232 320 q56 -44 108 -6 q26 20 14 46 q-14 28 -52 22 q-58 -10 -70 -62 z" fill="#c98a3c"/>
    <path d="M232 320 q30 -22 56 -16" stroke="#e0a95c" stroke-width="10" fill="none"/>
    <rect x="340" y="336" width="46" height="16" rx="8" fill="#f2ead9"/>
    <path d="M212 396 q60 26 140 4" stroke="#4e7a3a" stroke-width="9" fill="none"/>`,
  koshary: () => `<ellipse cx="300" cy="300" rx="140" ry="52" fill="#efe6d6" stroke="${PLATE_EDGE}" stroke-width="5"/>
    <path d="M160 300 q0 120 140 120 q140 0 140 -120 z" fill="#f3e6cf" stroke="${PLATE_EDGE}" stroke-width="5"/>
    <ellipse cx="300" cy="302" rx="132" ry="44" fill="#e9d3a6"/>
    ${[0, 1, 2, 3, 4, 5, 6].map(i => `<circle cx="${218 + i * 28}" cy="${296 + (i % 2) * 14}" r="7" fill="#b8863f"/>`).join('')}
    <path d="M236 288 q40 -16 84 -4" stroke="#a8341f" stroke-width="9" fill="none"/>`,
  pizza: () => `<circle cx="300" cy="340" r="168" fill="#e6bd7a"/>
    <circle cx="300" cy="340" r="150" fill="#d9542f"/>
    <circle cx="300" cy="340" r="140" fill="#f0c25c"/>
    ${[[250, 290], [340, 300], [286, 360], [356, 366], [246, 372]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="20" fill="#b5301c"/>`).join('')}
    ${[[300, 260], [220, 340], [386, 330], [316, 410]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="14" ry="10" fill="#4e7a3a"/>`).join('')}
    <path d="M300 200 l0 280 M180 340 l240 0" stroke="#f7e6c4" stroke-width="4" opacity=".5"/>`,
  burger: () => `<path d="M186 300 q114 -104 228 0 z" fill="#d8a45c"/>
    <rect x="180" y="300" width="240" height="26" rx="10" fill="#4e7a3a"/>
    <rect x="176" y="326" width="248" height="30" rx="8" fill="#8a4a2f"/>
    <path d="M180 356 q120 44 240 0 l0 22 q-120 40 -240 0 z" fill="#f0c25c"/>
    <path d="M182 386 q118 40 236 0 l0 24 q-118 36 -236 0 z" fill="#d8a45c"/>
    ${[[250, 268], [300, 258], [350, 268]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#f6efdc"/>`).join('')}`,
  sandwich: () => `<g transform="rotate(-8 300 340)">
    <path d="M196 300 l208 0 l0 96 l-208 0 z" fill="#e8c48c"/>
    <path d="M196 300 l104 -72 l104 72 z" fill="#f0d19c"/>
    <path d="M212 330 q88 -18 176 0" stroke="#4e7a3a" stroke-width="10" fill="none"/>
    <path d="M212 356 q88 -16 176 0" stroke="#a8341f" stroke-width="10" fill="none"/></g>`,
  fish: () => `${plate()}
    <path d="M200 350 q60 -60 130 -14 q30 20 60 14 l0 40 q-30 -6 -60 14 q-70 46 -130 -14 z" fill="#b9c6cc"/>
    <path d="M330 336 l58 -30 l0 88 l-58 -30 z" fill="#9aa9b1"/>
    <circle cx="238" cy="344" r="7" fill="#3c2a22"/>
    <path d="M258 372 q40 12 74 -2" stroke="#8fa0a8" stroke-width="5" fill="none"/>
    <path d="M206 300 q30 -16 54 -6" stroke="#e0c34a" stroke-width="7" fill="none"/>`,
  soup: () => `<ellipse cx="300" cy="306" rx="150" ry="54" fill="#efe6d6" stroke="${PLATE_EDGE}" stroke-width="5"/>
    <path d="M150 306 q0 130 150 130 q150 0 150 -130 z" fill="#f3e6cf" stroke="${PLATE_EDGE}" stroke-width="5"/>
    <ellipse cx="300" cy="308" rx="140" ry="46" fill="#cf7b32"/>
    ${[[250, 300], [330, 312], [290, 328]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="#e0a15c"/>`).join('')}
    <path d="M258 250 q16 -26 0 -50 M300 244 q16 -26 0 -50 M342 250 q16 -26 0 -50" stroke="#d9d2c4" stroke-width="7" fill="none"/>`,
  salad: () => `<ellipse cx="300" cy="320" rx="156" ry="60" fill="#efe6d6" stroke="${PLATE_EDGE}" stroke-width="5"/>
    <path d="M144 320 q0 116 156 116 q156 0 156 -116 z" fill="#f3e6cf" stroke="${PLATE_EDGE}" stroke-width="5"/>
    <ellipse cx="300" cy="322" rx="146" ry="50" fill="#e7efdc"/>
    ${[[240, 316], [290, 306], [350, 318], [266, 336], [330, 338]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="17" fill="${i % 2 ? '#5d8f3f' : '#c9432c'}"/>`).join('')}`,
  breakfast: () => `${plate()}
    <ellipse cx="270" cy="344" rx="70" ry="48" fill="#c9a24a"/>
    ${[[248, 336], [282, 348], [262, 362]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="11" fill="#a8812f"/>`).join('')}
    ${[[356, 330], [380, 352], [352, 366]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="18" fill="#b5762f"/>`).join('')}
    <path d="M206 300 q60 -22 128 -6" stroke="#4e7a3a" stroke-width="8" fill="none"/>`,
  dessert: () => `${plate()}
    <path d="M300 250 l112 168 l-224 0 z" fill="#f2d9a8"/>
    <path d="M300 250 l112 168 l-40 0 l-72 -110 z" fill="#e5c58c"/>
    <path d="M300 250 l0 168" stroke="#a8341f" stroke-width="9"/>
    <circle cx="300" cy="250" r="13" fill="#a8341f"/>`,
  drink: () => `<path d="M236 250 l128 0 l-18 190 q-2 16 -18 16 l-56 0 q-16 0 -18 -16 z" fill="#e9dcc4" stroke="${PLATE_EDGE}" stroke-width="5"/>
    <path d="M246 288 l108 0 l-14 146 q-2 12 -14 12 l-52 0 q-12 0 -14 -12 z" fill="#e08a2f"/>
    <rect x="352" y="196" width="12" height="120" rx="6" fill="#c9432c" transform="rotate(10 358 256)"/>
    <ellipse cx="300" cy="250" rx="64" ry="14" fill="#f6efdc"/>`,
};

const BGS = [['#fbf7f0', '#f0e8dc'], ['#fdf3f4', '#f4e3e6'], ['#f7f8f9', '#e9ecef']];
const bg = v => {
  const [a, b] = BGS[v % 3];
  return `<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
   <radialGradient id="sh"><stop offset="0" stop-color="#3d0b17" stop-opacity=".16"/><stop offset="1" stop-color="#3d0b17" stop-opacity="0"/></radialGradient></defs>
   <rect x="0" y="0" width="${W}" height="${H}" fill="url(#bg)"/><ellipse cx="300" cy="520" rx="${140 + (v % 3) * 8}" ry="20" fill="url(#sh)"/>`;
};

const VARIANTS = 36;
const svgFor = (type, variant) => {
  const tilt = [-4, 3][Math.floor(variant / 9) % 2];
  const scale = [1, 0.95][Math.floor(variant / 18) % 2];
  const shift = [-8, 0, 8][Math.floor(variant / 3) % 3];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 600 600">
   ${bg(variant)}
   <g transform="rotate(${tilt} 300 340) translate(${300 + shift} 340) scale(${scale}) translate(-300 -340)">${(DISHES[type] || DISHES.plate)()}</g>
  </svg>`;
};

const keyFor = (type, variant) => `art/food-${type}-v${variant + 1}.jpg`;

function render(product, id, variantOverride = null) {
  const text = [product.name_ar, product.name, product.name_en].filter(Boolean).join(' ');
  const type = typeOf(text);
  const variant = variantOverride != null ? variantOverride % VARIANTS : Math.abs(Number(id) || 0) % VARIANTS;
  return { type, variant, path: '/img/' + keyFor(type, variant), svg: svgFor(type, variant) };
}

module.exports = { render, typeOf, DISHES, VARIANTS };

if (require.main === module) {
  fs.mkdirSync(OUT, { recursive: true });
  let n = 0;
  for (const type of Object.keys(DISHES)) for (let v = 0; v < VARIANTS; v++) {
    fs.writeFileSync(path.join(OUT, `food-${type}-v${v + 1}.svg`), svgFor(type, v)); n++;
  }
  console.log(`${n} svg files in ${OUT}`);
}
