// Draws the blog's cover and in-article images (original SVG/HTML art in the broadsheet
// palette) and saves them as JPEGs in assets/blog/. Covers are 1200×630, the size every
// share preview expects; figures are 1200×750.
// Run from the repo root:  node tools/blog-art.mjs
import { createRequire } from 'module';
import { mkdirSync, readFileSync } from 'fs';
import { resolve } from 'path';
const { chromium } = createRequire(import.meta.url)('playwright');

const OUT = 'assets/blog';
const GRAIN = 'data:image/png;base64,' + readFileSync(resolve('assets/paper-grain.png')).toString('base64');
const LOGO = 'data:image/svg+xml;base64,' + readFileSync(resolve('assets/logo-word.svg')).toString('base64');
const C = { ink: '#14140F', paper: '#F4F1E6', card: '#FBF7EC', red: '#A3201C', yel: '#FFE98A', lav: '#DAD7F4', pink: '#FFE3EE', mint: '#CFF0E9', peach: '#FFE2D8', mute: '#5B544B' };

const FONTS = 'https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,6..72,400;0,6..72,600;0,6..72,700;1,6..72,500;1,6..72,600&family=Libre+Franklin:wght@500;600;700;800&display=swap';

const base = (w, h, body, css = '') => `<!doctype html><html><head><meta charset="utf-8">
<link href="${FONTS}" rel="stylesheet"><style>
*{box-sizing:border-box}html,body{margin:0}
body{width:${w}px;height:${h}px;overflow:hidden;position:relative;color:${C.ink};font-family:'Fraunces',Georgia,serif;
 background:${C.paper} url(${GRAIN});background-size:512px}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(22,19,15,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(22,19,15,.06) 1px,transparent 1px);background-size:40px 40px}
.sans{font-family:'Plus Jakarta Sans',sans-serif}
.kick{font:700 15px/1 'Plus Jakarta Sans',sans-serif;letter-spacing:.18em;text-transform:uppercase}
.chip{display:inline-block;border:2px solid ${C.ink};box-shadow:4px 4px 0 ${C.ink};padding:9px 14px;font:700 17px/1 'Plus Jakarta Sans',sans-serif;letter-spacing:.06em;text-transform:uppercase;background:${C.card}}
.logo{height:30px}
${css}</style></head><body><div class="grid"></div>${body}</body></html>`;

// A hand-drawn wobble for the ink lines
const SKETCH = `<filter id="sk"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="3.2"/></filter>`;
const svg = (inner, vb = '0 0 460 460') => `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%"><defs>${SKETCH}</defs><g filter="url(#sk)" stroke="${C.ink}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${inner}</g></svg>`;

// ---------- Cover template ----------
const cover = ({ kicker, h1, chips, art, tint, tilt = -2.5 }) => base(1200, 630, `
<div style="position:absolute;inset:0;background:radial-gradient(circle at 92% 8%,${tint}cc,transparent 46%),radial-gradient(circle at 4% 100%,${C.yel}88,transparent 38%)"></div>
<div style="position:absolute;left:64px;top:56px;display:flex;align-items:center;gap:18px">
  <span class="chip" style="padding:9px 14px"><img class="logo" src="${LOGO}" style="display:block;height:24px"></span>
  <span class="kick">${kicker}</span></div>
<h1 style="position:absolute;left:64px;top:150px;width:640px;margin:0;font:600 64px/1.02 'Fraunces',serif;letter-spacing:-.02em">${h1}</h1>
<div style="position:absolute;left:64px;bottom:58px;display:flex;gap:16px;flex-wrap:wrap;width:680px">${chips.map(([t, bg]) => `<span class="chip" style="background:${bg}">${t}</span>`).join('')}</div>
<div style="position:absolute;right:56px;top:70px;width:410px;height:490px;background:${C.card} url(${GRAIN});background-size:512px;border:2px solid ${C.ink};box-shadow:8px 8px 0 ${C.ink};transform:rotate(${tilt}deg);padding:22px">
  <div style="width:100%;height:100%;border:1px solid ${C.ink};background:${tint}55">${art}</div></div>`,
  'h1 em{font-style:italic;color:' + C.red + ';background:linear-gradient(transparent 62%,' + C.yel + ' 62%,' + C.yel + ' 92%,transparent 92%)}');

// ---------- Figure template ----------
const figure = (title, sub, inner, css = '') => base(1200, 750, `
<div style="position:absolute;left:56px;top:44px;right:56px;display:flex;justify-content:space-between;align-items:flex-end;border-bottom:4px double ${C.ink};padding-bottom:16px">
  <div><div class="kick" style="color:${C.red}">${sub}</div><div style="font:600 44px/1.05 'Fraunces',serif;margin-top:10px;letter-spacing:-.01em">${title}</div></div>
  <img src="${LOGO}" style="height:26px;margin-bottom:6px"></div>
<div style="position:absolute;left:56px;right:56px;top:170px;bottom:44px">${inner}</div>`, css);

// ---------- The art ----------
const house = (x, y, s, fill) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 70 L80 0 L160 70 Z" fill="${C.red}"/><rect x="18" y="70" width="124" height="110" fill="${fill}"/><rect x="62" y="118" width="36" height="62" fill="${C.card}"/><rect x="30" y="88" width="24" height="22" fill="${C.card}"/><rect x="106" y="88" width="24" height="22" fill="${C.card}"/></g>`;

const ART = {
  brokerage: svg(`
    ${house(40, 40, 1.1, C.yel)}
    <g transform="translate(250 255) rotate(-28)"><circle cx="0" cy="0" r="42" fill="${C.card}"/><circle cx="0" cy="0" r="16" fill="${C.lav}"/><path d="M40 -8 H150 V8 H40 Z" fill="${C.card}"/><path d="M118 8 V30 M138 8 V24" /></g>
    <g transform="translate(200 345) rotate(-6)"><rect x="0" y="0" width="190" height="70" rx="8" fill="${C.pink}"/><text x="95" y="46" text-anchor="middle" font-family="Plus Jakarta Sans" font-weight="800" font-size="30" fill="${C.ink}" stroke="none">₹ FEE</text>
      <circle cx="95" cy="35" r="58" fill="none" stroke="${C.red}" stroke-width="9"/><path d="M54 76 L136 -6" stroke="${C.red}" stroke-width="9"/></g>
    <path d="M330 70 l10 -22 l10 22 l22 10 l-22 10 l-10 22 l-10 -22 l-22 -10 Z" fill="${C.yel}"/>`),
  costs: svg(`
    <path d="M30 400 H430" />
    <g><rect x="50" y="250" width="100" height="150" fill="${C.mint}"/>${[0, 1, 2].map(i => `<rect x="68" y="${270 + i * 40}" width="22" height="22" fill="${C.card}"/><rect x="110" y="${270 + i * 40}" width="22" height="22" fill="${C.card}"/>`).join('')}<text x="100" y="236" text-anchor="middle" font-family="Plus Jakarta Sans" font-weight="800" font-size="22" stroke="none" fill="${C.ink}">PG</text></g>
    <g><rect x="180" y="170" width="110" height="230" fill="${C.lav}"/>${[0, 1, 2, 3, 4].map(i => `<rect x="198" y="${188 + i * 40}" width="26" height="22" fill="${C.card}"/><rect x="246" y="${188 + i * 40}" width="26" height="22" fill="${C.card}"/>`).join('')}<text x="235" y="156" text-anchor="middle" font-family="Plus Jakarta Sans" font-weight="800" font-size="22" stroke="none" fill="${C.ink}">COLIVING</text></g>
    <g><rect x="320" y="110" width="100" height="290" fill="${C.peach}"/><path d="M320 110 L370 70 L420 110" fill="${C.red}"/>${[0, 1, 2, 3, 4, 5].map(i => `<rect x="336" y="${128 + i * 42}" width="24" height="24" fill="${C.card}"/><rect x="380" y="${128 + i * 42}" width="24" height="24" fill="${C.card}"/>`).join('')}<text x="370" y="56" text-anchor="middle" font-family="Plus Jakarta Sans" font-weight="800" font-size="22" stroke="none" fill="${C.ink}">FLAT</text></g>
    <g transform="translate(40 40) rotate(-8)"><rect width="120" height="54" fill="${C.yel}"/><text x="60" y="37" text-anchor="middle" font-family="Plus Jakarta Sans" font-weight="800" font-size="26" stroke="none" fill="${C.ink}">₹ / mo?</text></g>`),
  flatmate: svg(`
    <g transform="translate(40 200)"><path d="M0 40 L60 0 H220 L160 40 Z" fill="${C.peach}"/><rect x="0" y="40" width="160" height="150" fill="${C.yel}"/><path d="M160 40 L220 0 V150 L160 190 Z" fill="#F2D36B"/>
      <text x="80" y="110" text-anchor="middle" font-family="Plus Jakarta Sans" font-weight="800" font-size="20" stroke="none" fill="${C.ink}">MOVING</text><text x="80" y="136" text-anchor="middle" font-family="Plus Jakarta Sans" font-weight="800" font-size="20" stroke="none" fill="${C.ink}">OUT</text><path d="M20 160 H140" stroke-dasharray="8 8"/></g>
    <g transform="translate(330 120)"><circle cx="0" cy="0" r="34" fill="${C.lav}"/><path d="M-58 130 Q-58 52 0 52 Q58 52 58 130 Z" fill="${C.mint}"/></g>
    <path d="M120 150 Q190 60 270 110" fill="none" stroke-width="4" stroke-dasharray="10 9"/><path d="M254 94 L272 112 L248 118" fill="none" stroke-width="4"/>
    <g transform="translate(150 70) rotate(18)"><circle r="18" fill="${C.card}"/><circle r="7" fill="${C.pink}"/><path d="M18 -5 H66 V5 H18 Z" fill="${C.card}"/><path d="M52 5 V16" /></g>
    <g transform="translate(300 330) rotate(4)"><rect width="130" height="56" fill="${C.card}"/><text x="65" y="36" text-anchor="middle" font-family="Plus Jakarta Sans" font-weight="800" font-size="22" stroke="none" fill="${C.red}">✓ OK’D</text></g>`),
  techparks: svg(`
    <ellipse cx="230" cy="235" rx="170" ry="150" fill="${C.card}" stroke-dasharray="14 10"/>
    <path d="M230 30 V440 M20 235 H440 M80 90 L380 380 M380 90 L80 380" stroke="${C.mute}" stroke-width="2"/>
    <ellipse cx="230" cy="235" rx="170" ry="150" fill="none" stroke="${C.red}" stroke-width="6" stroke-dasharray="1 0" opacity=".85"/>
    ${[[392, 200, C.yel], [300, 395, C.lav], [250, 92, C.mint], [345, 300, C.pink], [205, 300, C.peach]].map(([x, y, f]) => `<g transform="translate(${x} ${y})"><path d="M0 0 C-22 -26 -22 -54 0 -54 C22 -54 22 -26 0 0 Z" fill="${f}"/><circle cx="0" cy="-36" r="7" fill="${C.card}"/></g>`).join('')}
    <g transform="translate(150 190)"><rect width="60" height="70" fill="${C.lav}"/><rect x="66" y="-26" width="44" height="96" fill="${C.mint}"/>${[0, 1, 2].map(i => `<path d="M10 ${14 + i * 20} H50 M74 ${-10 + i * 24} H102"/>`).join('')}</g>`),
  agreement: svg(`
    <g transform="translate(90 40) rotate(-4)"><rect width="260" height="350" fill="${C.card}"/><rect x="0" y="0" width="260" height="56" fill="${C.lav}"/>
      <text x="130" y="38" text-anchor="middle" font-family="Fraunces" font-weight="700" font-size="20" stroke="none" fill="${C.ink}">RENTAL AGREEMENT</text>
      ${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<path d="M26 ${92 + i * 26} H${i % 3 === 2 ? 170 : 234}" stroke-width="2.5"/>`).join('')}
      <path d="M150 312 q15 -25 30 0 t30 0 t24 -6" fill="none"/></g>
    <g transform="translate(110 330) rotate(-12)"><circle r="56" fill="none" stroke="${C.red}" stroke-width="6"/><circle r="42" fill="none" stroke="${C.red}" stroke-width="3"/><text y="8" text-anchor="middle" font-family="Plus Jakarta Sans" font-weight="800" font-size="20" stroke="none" fill="${C.red}">₹ STAMP</text></g>
    <g transform="translate(330 300) rotate(38)"><rect x="-12" y="-120" width="24" height="150" fill="${C.yel}"/><path d="M-12 30 L0 58 L12 30 Z" fill="${C.card}"/><rect x="-12" y="-130" width="24" height="18" fill="${C.red}"/></g>`),
  checklist: svg(`
    <g transform="translate(70 40) rotate(3)"><rect width="250" height="360" rx="10" fill="#E3C79A"/><rect x="18" y="34" width="214" height="310" fill="${C.card}"/><rect x="80" y="-12" width="90" height="40" rx="8" fill="${C.mute}"/>
      ${[0, 1, 2, 3, 4, 5].map(i => `<rect x="36" y="${60 + i * 46}" width="24" height="24" fill="${i < 4 ? C.mint : C.card}"/>${i < 4 ? `<path d="M40 ${72 + i * 46} l7 7 l13 -16" stroke="${C.red}" stroke-width="4" fill="none"/>` : ''}<path d="M76 ${72 + i * 46} H${i % 2 ? 180 : 210}" stroke-width="2.5"/>`).join('')}</g>
    <g transform="translate(350 120)"><path d="M0 0 C-30 40 -30 70 0 70 C30 70 30 40 0 0 Z" fill="#9FD4F0"/></g>
    <g transform="translate(330 250)"><path d="M30 0 L0 60 H26 L12 110 L60 40 H32 L48 0 Z" fill="${C.yel}"/></g>`),
};

// ---------- Covers ----------
const COVERS = {
  'flats-without-brokerage': { kicker: 'Renting in Bengaluru', h1: 'How to avoid <em>paying brokerage</em> in Bangalore', chips: [['What to ask', C.pink], ['What to check', C.mint], ['2026 guide', C.card]], art: ART.brokerage, tint: C.lav },
  'pg-vs-coliving-vs-flat': { kicker: 'Money', h1: 'PG, coliving or a flat: <em>what a month really costs</em>', chips: [['PG', C.mint], ['Coliving', C.lav], ['1 BHK', C.peach]], art: ART.costs, tint: C.mint, tilt: 2 },
  'replacement-flatmate': { kicker: 'Moving out', h1: 'Leaving early? Find a <em>replacement flatmate</em>', chips: [['Lease takeover', C.yel], ['Landlord consent', C.mint], ['Deposit back', C.card]], art: ART.flatmate, tint: C.peach },
  'areas-near-tech-parks': { kicker: 'Neighbourhoods', h1: 'Where to rent in Bangalore <em>near your tech park</em>', chips: [['ORR', C.yel], ['Whitefield', C.lav], ['E-City', C.mint], ['Manyata', C.pink]], art: ART.techparks, tint: C.yel, tilt: 2 },
  'rental-agreement': { kicker: 'The paperwork', h1: 'Your Bangalore rental agreement, <em>clause by clause</em>', chips: [['Deposit', C.yel], ['Lock-in', C.lav], ['Notice', C.pink], ['Stamp paper', C.card]], art: ART.agreement, tint: C.lav },
  'house-visit-checklist': { kicker: 'House hunting', h1: '18 things to check <em>before you say yes</em>', chips: [['Water', C.mint], ['Power', C.yel], ['Monsoon', C.lav], ['Printable', C.card]], art: ART.checklist, tint: C.mint, tilt: 2 },
};

// ---------- Figures ----------
const bar = (label, parts, total, max) => `<div style="display:grid;grid-template-columns:220px 1fr 150px;align-items:center;gap:22px;margin-bottom:34px">
  <div class="sans" style="font-weight:800;font-size:20px;text-transform:uppercase;letter-spacing:.06em">${label}</div>
  <div style="display:flex;height:76px;border:2px solid ${C.ink};box-shadow:5px 5px 0 ${C.ink};width:${(total / max) * 100}%">${parts.map(([t, v, bg]) => `<div class="sans" style="flex:${v};background:${bg};border-right:2px solid ${C.ink};display:flex;flex-direction:column;justify-content:center;padding:0 12px;font-size:15px;font-weight:600;overflow:hidden;white-space:nowrap"><b style="font-size:19px">₹${v.toLocaleString('en-IN')}</b>${t}</div>`).join('')}</div>
  <div style="font:700 30px/1 'Fraunces',serif">₹${total.toLocaleString('en-IN')}</div></div>`;

const stack = (label, parts) => {
  const total = parts.reduce((s, p) => s + p[1], 0);
  return `<div style="display:flex;flex-direction:column;align-items:stretch;justify-content:flex-end;height:100%;width:250px">
  <div style="font:700 34px/1 'Fraunces',serif;text-align:center;margin-bottom:12px">₹${total.toLocaleString('en-IN')}</div>
  <div style="border:2px solid ${C.ink};box-shadow:6px 6px 0 ${C.ink};display:flex;flex-direction:column-reverse">${parts.map(([t, v, bg]) => `<div class="sans" style="height:${Math.max(38, v / 100)}px;background:${bg};border-top:2px solid ${C.ink};display:flex;justify-content:space-between;align-items:center;padding:0 12px;font-size:15px;font-weight:600"><span>${t}</span><b>₹${v.toLocaleString('en-IN')}</b></div>`).join('')}</div>
  <div class="sans" style="text-align:center;margin-top:16px;font-weight:800;font-size:19px;letter-spacing:.06em;text-transform:uppercase">${label}</div></div>`;
};

const FIGURES = {
  'flats-without-brokerage-cash': figure('Cash to move in: with and without brokerage', 'Example · ₹25,000 a month 1 BHK', `
    <div style="padding-top:30px">
    ${bar('With brokerage', [['first month', 25000, C.yel], ['deposit (6 months)', 150000, C.lav], ['brokerage', 25000, C.pink]], 200000, 200000)}
    ${bar('Without brokerage', [['first month', 25000, C.yel], ['deposit (6 months)', 150000, C.lav]], 175000, 200000)}
    <div class="sans" style="display:flex;justify-content:space-between;align-items:center;margin-top:40px;border-top:1px solid ${C.ink};padding-top:22px;font-size:18px">
      <span>One month’s brokerage is common in Bengaluru; some brokers ask for two.</span>
      <span class="chip" style="background:${C.mint}">₹25,000 difference</span></div></div>`),

  'pg-vs-coliving-vs-flat-costs': figure('One month, three ways to live', 'Illustrative monthly costs · prices vary by area', `
    <div style="display:flex;justify-content:space-around;align-items:flex-end;height:100%;padding-bottom:10px">
    ${stack('Shared PG room', [['Rent, food, Wi-Fi, cleaning', 11000, C.mint], ['Electricity share', 1000, C.yel]])}
    ${stack('Coliving, private room', [['Rent, Wi-Fi, cleaning', 18000, C.lav], ['Food', 5000, C.peach], ['Electricity', 1500, C.yel]])}
    ${stack('Own 1 BHK', [['Rent', 22000, C.peach], ['Maintenance', 2500, C.pink], ['Food & cook', 7000, C.mint], ['Power, water, gas', 2500, C.yel], ['Wi-Fi', 800, C.lav]])}
    </div>`),

  'replacement-flatmate-steps': figure('Handing over your room in five steps', 'Move-out, the clean way', `
    <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:22px;height:100%;padding-top:30px">
    ${[['1', 'Tell your landlord', 'Check the notice period and lock-in, and ask if a replacement is OK.', C.yel],
       ['2', 'List the room', 'Photos, the monthly total, house rules and your move-out date.', C.lav],
       ['3', 'Run the visits', 'Show it to people who fit the house rules and your flatmates.', C.mint],
       ['4', 'Landlord approves', 'They meet the new tenant and say yes in writing.', C.pink],
       ['5', 'Hand over', 'Meter readings, keys, inventory, and your deposit back.', C.peach]].map(([n, t, d, bg], i) => `
      <div style="position:relative;background:${bg};border:2px solid ${C.ink};box-shadow:6px 6px 0 ${C.ink};padding:22px 18px;transform:rotate(${[-1.5, 1, -1, 1.5, -1][i]}deg);align-self:${i % 2 ? "end" : "start"};height:330px">
        <div style="font:700 72px/1 'Fraunces',serif;color:${C.red}">${n}</div>
        <div style="font:600 27px/1.1 'Fraunces',serif;margin:14px 0 12px">${t}</div>
        <div class="sans" style="font-size:16px;line-height:1.45">${d}</div></div>`).join('')}
    </div>`),

  'areas-near-tech-parks-map': figure('Tech hubs and the neighbourhoods around them', 'Schematic, not to scale', `
    <svg viewBox="0 0 1088 536" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%"><defs>${SKETCH}</defs>
      <g filter="url(#sk)" fill="none" stroke-linecap="round">
        <path d="M520 255 L534 8 M520 255 L640 512 " stroke="${C.mute}" stroke-width="2.5" stroke-dasharray="10 8"/>
        <ellipse cx="560" cy="275" rx="330" ry="215" stroke="${C.red}" stroke-width="7"/>
      </g>
      <g font-family="Plus Jakarta Sans" font-weight="700" font-size="15" fill="${C.mute}">
        <text x="546" y="22">to the airport</text><text x="560" y="482" text-anchor="end">Hosur Road</text></g>
      <text x="96" y="118" font-family="Plus Jakarta Sans" font-weight="800" font-size="18" letter-spacing="2" fill="${C.red}">OUTER RING ROAD</text>
      <path d="M262 124 Q300 128 318 160" fill="none" stroke="${C.red}" stroke-width="2"/>
      ${[[530, 95, 'Hebbal', 'end'], [520, 255, 'MG Road', 'end'], [650, 238, 'Indiranagar'], [868, 250, 'Marathahalli'], [1010, 200, "Whitefield", "end"],
         [600, 345, 'Koramangala'], [690, 415, 'HSR Layout'], [500, 405, 'BTM Layout', 'end'], [410, 338, 'Jayanagar', 'end'],
         [850, 352, 'Bellandur'], [905, 440, 'Sarjapur Road'], [640, 512, 'Electronic City', 'end']].map(([x, y, t, a]) => `<circle cx="${x}" cy="${y}" r="8" fill="${C.ink}"/><text x="${a ? x - 14 : x + 14}" y="${y + 7}" text-anchor="${a ? 'end' : 'start'}" font-family="Fraunces" font-weight="600" font-size="23" fill="${C.ink}">${t}</text>`).join('')}
      ${[[556, 64, 'Manyata Tech Park', C.pink], [950, 128, 'ITPL', C.lav], [905, 288, 'ORR tech parks', C.yel], [664, 494, 'E-City Phase 1–2', C.mint]].map(([x, y, t, f]) => `<g transform="translate(${x} ${y})"><rect x="4" y="4" width="${t.length * 10.5 + 28}" height="34" fill="${C.ink}"/><rect width="${t.length * 10.5 + 28}" height="34" fill="${f}" stroke="${C.ink}" stroke-width="2.5"/><text x="14" y="23" font-family="Plus Jakarta Sans" font-weight="800" font-size="16" fill="${C.ink}">${t}</text></g>`).join('')}
    </svg>`),
  'rental-agreement-annotated': figure('What to read before you sign', 'The clauses that cost money', `
    <div style="display:grid;grid-template-columns:420px 1fr;gap:50px;height:100%">
      <div style="background:${C.card};border:2px solid ${C.ink};box-shadow:8px 8px 0 ${C.ink};padding:26px 30px;transform:rotate(-1.2deg)">
        <div style="font:700 24px/1 'Fraunces',serif;text-align:center;border-bottom:2px solid ${C.ink};padding-bottom:12px">RESIDENTIAL RENTAL AGREEMENT</div>
        ${['Rent ₹ ____ due on the __ of each month', 'Security deposit ₹ ____ refundable within __ days', 'Lock-in period: __ months', 'Notice period: __ month(s) either side', 'Painting / cleaning on vacating: ₹ ____', 'Maintenance paid by: tenant / owner', 'Term: 11 months, renewable at __ %'].map((t, i) => `<div class="sans" style="display:flex;gap:10px;align-items:baseline;font-size:15.5px;padding:11px 0;border-bottom:1px dotted ${C.ink}"><b style="color:${C.red};font-size:18px">${i + 1}</b>${t}</div>`).join('')}
      </div>
      <div style="display:grid;gap:14px;align-content:center">
        ${[['1 · Rent and due date', 'Is maintenance inside the rent or on top? What’s the late fee?', C.yel],
           ['2 · Deposit', 'The amount, and how many days after you leave it must come back.', C.lav],
           ['3 · Lock-in', 'Leave before it ends and you may owe rent for the rest of it.', C.pink],
           ['4 · Notice', 'Usually one or two months, for both of you.', C.mint],
           ['5 · Deductions', 'Fix painting and cleaning charges as a number, not “as actuals”.', C.peach],
           ['6–7 · Upkeep, renewal', 'Who pays maintenance, and the yearly increase: write it down now.', C.card]].map(([t, d, bg]) => `<div style="display:grid;grid-template-columns:230px 1fr;gap:16px;align-items:center;background:${bg};border:2px solid ${C.ink};padding:12px 16px"><b class="sans" style="font-size:17px">${t}</b><span class="sans" style="font-size:16px;line-height:1.35">${d}</span></div>`).join('')}
      </div></div>`),

  'house-visit-checklist-card': figure('The house-visit checklist', 'Print it, or keep it open on your phone', `
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:20px 36px;height:100%;align-content:start;padding-top:8px">
    ${[['Water', ['Cauvery supply, borewell or tankers?', 'Run the taps: pressure and colour', 'Is there a sump and overhead tank?'], C.mint],
       ['Power', ['Power backup for lights and fans?', 'Separate meter for the flat?', 'Enough sockets, AC points, geyser'], C.yel],
       ['Monsoon', ['Damp patches or fresh paint on walls', 'Does the street flood? Ask a neighbour', 'Basement parking that fills up'], C.lav],
       ['Kitchen & gas', ['Piped gas or cylinder?', 'Exhaust, chimney, counter space', 'Where the washing machine goes'], C.peach],
       ['Building', ['Parking for bike or car', 'Lift, security, visitor rules', 'Society rules on food, pets, guests'], C.pink],
       ['Commute & signal', ['Drive at rush hour, not on Sunday', 'Mobile signal in every room', 'Wi-Fi providers in the building'], C.card]].map(([h, items, bg], i) => `
      <div style="background:${bg};border:2px solid ${C.ink};box-shadow:5px 5px 0 ${C.ink};padding:16px 18px">
        <div class="sans" style="font-weight:800;font-size:16px;letter-spacing:.12em;text-transform:uppercase;margin-bottom:8px">${h}</div>
        ${items.map(t => `<div class="sans" style="display:flex;gap:10px;align-items:flex-start;font-size:15.5px;line-height:1.3;padding:6px 0"><span style="flex:none;width:18px;height:18px;border:2px solid ${C.ink};background:${C.card};margin-top:1px"></span>${t}</div>`).join('')}
      </div>`).join('')}
    </div>`),
};

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
const shots = [...Object.entries(COVERS).map(([k, v]) => [k, cover(v), 1200, 630]), ...Object.entries(FIGURES).map(([k, v]) => [k, v, 1200, 750])];
for (const [name, html, w, h] of shots) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(html, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 84 });
  console.log(`${OUT}/${name}.jpg`);
}
await browser.close();
