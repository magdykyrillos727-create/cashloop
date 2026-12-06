// Drawn pictures for a lab's services. A blood test is a tube, an imaging scan is a scan, a heart trace is
// an ECG line: the picture must say which of those it is, because an X-ray drawn as a test tube is a lie.
//
// Key: /img/art/lab-<type>-v<n>.jpg, same scheme as the garments and the dishes.
const fs = require('fs');
const path = require('path');

const W = 600, H = 600;
const OUT = path.join(__dirname, '..', 'public', 'img', 'art');

const TYPES = [
  ['heart', /(رسم قلب|ecg|ekg|قلب|heart|echo|ايكو|إيكو)/i],
  ['scan', /(أشعة|اشعة|مقطعية|سينية|x-?ray|ct|scan|رنين|mri|سونار|ultrasound|موجات صوتية)/i],
  ['urine', /(بول|urine)/i],
  ['stool', /(براز|stool)/i],
  ['hormone', /(هرمون|hormone|tsh|ft3|ft4|فيتامين|vitamin|فيريتين|ferritin|testosterone|prolactin)/i],
  ['blood', /(دم|blood|سكر|glucose|hba1c|كوليسترول|cholesterol|دهون|lipid|كبد|liver|كلى|kidney|crp|esr|cbc|صورة)/i],
];

const typeOf = name => { const hit = TYPES.find(([, re]) => re.test(String(name || ''))); return hit ? hit[0] : 'blood'; };

const ACCENT = ['#c2183f', '#a8123a', '#d4436a'];
const plate = () => `<ellipse cx="300" cy="360" rx="180" ry="140" fill="#f6f1e8" stroke="#e3d9c9" stroke-width="6"/>
  <ellipse cx="300" cy="352" rx="140" ry="104" fill="#fffdf8"/>`;

const SHAPES = {
  // a blood tube: cap, label, and the serum line
  blood: a => `<g transform="rotate(-14 300 330)">
    <rect x="262" y="176" width="76" height="34" rx="10" fill="${a}"/>
    <rect x="268" y="204" width="64" height="250" rx="26" fill="#eef1f3" stroke="#d3d8dc" stroke-width="5"/>
    <path d="M268 300 l64 0 l0 128 q0 26 -32 26 q-32 0 -32 -26 z" fill="#a8232f"/>
    <rect x="278" y="252" width="44" height="54" rx="6" fill="#ffffff" stroke="#dfe3e6" stroke-width="4"/>
    <path d="M286 270 l28 0 M286 284 l20 0" stroke="#c9ced2" stroke-width="5"/></g>`,
  // an imaging scan: a film with a chest shadow, plus the scan corner marks
  scan: a => `<g transform="rotate(-4 300 330)">
    <rect x="196" y="150" width="208" height="300" rx="14" fill="#2a2f36"/>
    <rect x="212" y="166" width="176" height="268" rx="8" fill="#3d444d"/>
    <path d="M300 196 q46 30 46 96 q0 66 -46 96 q-46 -30 -46 -96 q0 -66 46 -96 z" fill="#cfd6dc" opacity=".9"/>
    <path d="M262 250 q38 -14 76 0 M262 286 q38 12 76 0" stroke="#8f979f" stroke-width="6" fill="none"/>
    <path d="M232 200 l0 -18 l18 0 M368 200 l0 -18 l-18 0 M232 430 l0 18 l18 0 M368 430 l0 18 l-18 0" stroke="${a}" stroke-width="6" fill="none"/></g>`,
  // a heart trace: the line, the grid, and a small heart
  heart: a => `${plate()}
    <rect x="186" y="266" width="228" height="140" rx="12" fill="#fff6f7" stroke="${a}" stroke-width="5"/>
    ${[0, 1, 2, 3].map(i => `<path d="M186 ${296 + i * 30} l228 0" stroke="#f3d3da" stroke-width="2"/>`).join('')}
    <path d="M196 336 l34 0 l14 -40 l16 76 l18 -52 l12 16 l44 0 l16 -30 l14 44 l16 -30 l38 0" stroke="${a}" stroke-width="8" fill="none" stroke-linecap="round"/>
    <path d="M300 226 q-26 -30 -44 -10 q-16 18 4 36 q14 14 40 34 q26 -20 40 -34 q20 -18 4 -36 q-18 -20 -44 10 z" fill="${a}" opacity=".18"/>`,
  // a sample cup
  urine: a => `<g transform="rotate(-6 300 330)">
    <rect x="252" y="196" width="96" height="34" rx="10" fill="${a}"/>
    <path d="M258 230 l84 0 l-8 196 q-1 18 -34 18 q-33 0 -34 -18 z" fill="#eef1f3" stroke="#d3d8dc" stroke-width="5"/>
    <path d="M264 320 l72 0 l-6 104 q-1 14 -30 14 q-29 0 -30 -14 z" fill="#e8c95c"/>
    <rect x="272" y="252" width="56" height="48" rx="6" fill="#ffffff" stroke="#dfe3e6" stroke-width="4"/></g>`,
  // a stool sample: the same cup, a different specimen, so the picture never claims the wrong test
  stool: a => `<g transform="rotate(-6 300 330)">
    <rect x="252" y="196" width="96" height="34" rx="10" fill="${a}"/>
    <path d="M258 230 l84 0 l-8 196 q-1 18 -34 18 q-33 0 -34 -18 z" fill="#eef1f3" stroke="#d3d8dc" stroke-width="5"/>
    <path d="M264 318 l72 0 l-6 106 q-1 14 -30 14 q-29 0 -30 -14 z" fill="#8a5a35"/>
    <rect x="272" y="252" width="56" height="48" rx="6" fill="#ffffff" stroke="#dfe3e6" stroke-width="4"/></g>`,
  // a hormone result: a chart going up
  hormone: a => `${plate()}
    <rect x="196" y="252" width="208" height="150" rx="12" fill="#ffffff" stroke="${a}" stroke-width="5"/>
    <path d="M214 384 l0 -118 M214 384 l176 0" stroke="#d8dde1" stroke-width="4"/>
    ${[0, 1, 2, 3].map(i => `<rect x="${232 + i * 42}" y="${356 - i * 22}" width="26" height="${28 + i * 22}" rx="4" fill="${a}" opacity="${0.45 + i * 0.15}"/>`).join('')}
    <circle cx="300" cy="220" r="24" fill="${a}" opacity=".15"/>`,
};

const BGS = [['#f5efe6', '#e7ddcd'], ['#f9ecef', '#eed9de'], ['#f0f2f3', '#dfe4e6']];
const bg = v => {
  const [a, b] = BGS[v % 3];
  return `<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
   <radialGradient id="sh"><stop offset="0" stop-color="#3d0b17" stop-opacity=".15"/><stop offset="1" stop-color="#3d0b17" stop-opacity="0"/></radialGradient></defs>
   <rect x="0" y="0" width="${W}" height="${H}" fill="url(#bg)"/><ellipse cx="300" cy="512" rx="${138 + (v % 3) * 8}" ry="20" fill="url(#sh)"/>`;
};

const VARIANTS = 36;
const svgFor = (type, variant) => {
  const tilt = [-4, 3][Math.floor(variant / 9) % 2];
  const scale = [1.44, 1.36][Math.floor(variant / 18) % 2];
  const accent = ACCENT[variant % 3];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 600 600">
   ${bg(variant)}
   <g transform="rotate(${tilt} 300 340) translate(300 340) scale(${scale}) translate(-300 -340)">${(SHAPES[type] || SHAPES.blood)(accent)}</g>
  </svg>`;
};

const keyFor = (type, variant) => `art/lab-${type}-v${variant + 1}.jpg`;
function render(product, id, variantOverride = null) {
  const text = [product.name_ar, product.name, product.name_en].filter(Boolean).join(' ');
  const type = typeOf(text);
  const variant = variantOverride != null ? variantOverride % VARIANTS : Math.abs(Number(id) || 0) % VARIANTS;
  return { type, variant, path: '/img/' + keyFor(type, variant), svg: svgFor(type, variant) };
}

module.exports = { render, typeOf, SHAPES, VARIANTS };

if (require.main === module) {
  fs.mkdirSync(OUT, { recursive: true });
  let n = 0;
  for (const type of Object.keys(SHAPES)) for (let v = 0; v < VARIANTS; v++) {
    fs.writeFileSync(path.join(OUT, `lab-${type}-v${v + 1}.svg`), svgFor(type, v)); n++;
  }
  console.log(`${n} svg files in ${OUT}`);
}
