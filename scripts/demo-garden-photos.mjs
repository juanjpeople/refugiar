/**
 * Ilustraciones de la huerta de la casa demo. Dibuja cada escena en SVG, la pasa a WebP con sharp
 * (sin metadatos) y guarda foto y miniatura en `src/features/demo/garden-photos.json`, con el mismo
 * formato `$blob` que usan las fotos de `house.json`.
 *
 *   node scripts/demo-garden-photos.mjs
 *
 * Son dibujos, no fotos reales: muestran qué se espera ver en la bitácora de la huerta.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const W = 960;
const H = 720;
const OUT = new URL("../src/features/demo/garden-photos.json", import.meta.url);

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const between = (r, a, b) => a + (b - a) * r();
const pick = (r, list) => list[Math.floor(r() * list.length)];
const f = (n) => Math.round(n * 10) / 10;

const DEFS = `
  <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%">
    <feGaussianBlur in="SourceAlpha" stdDeviation="7"/>
    <feOffset dy="8"/>
    <feComponentTransfer><feFuncA type="linear" slope="0.32"/></feComponentTransfer>
    <feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
  <filter id="soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2.2"/></filter>
  <filter id="blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="10"/></filter>
  <radialGradient id="vignette" cx="50%" cy="45%" r="75%">
    <stop offset="60%" stop-color="#000" stop-opacity="0"/>
    <stop offset="100%" stop-color="#000" stop-opacity="0.28"/>
  </radialGradient>
  <linearGradient id="sun" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#fff6d8" stop-opacity="0.55"/>
    <stop offset="55%" stop-color="#fff6d8" stop-opacity="0"/>
  </linearGradient>
  <radialGradient id="radish" cx="38%" cy="35%" r="70%">
    <stop offset="0%" stop-color="#ff7aa0"/>
    <stop offset="45%" stop-color="#e0305f"/>
    <stop offset="100%" stop-color="#8f1238"/>
  </radialGradient>
  <radialGradient id="tomatoRed" cx="35%" cy="30%" r="70%">
    <stop offset="0%" stop-color="#ff8a66"/>
    <stop offset="50%" stop-color="#e53b22"/>
    <stop offset="100%" stop-color="#9e1d0e"/>
  </radialGradient>
  <radialGradient id="tomatoGreen" cx="35%" cy="30%" r="70%">
    <stop offset="0%" stop-color="#cfe98a"/>
    <stop offset="55%" stop-color="#86b83e"/>
    <stop offset="100%" stop-color="#4f7d20"/>
  </radialGradient>
  <radialGradient id="tomatoOrange" cx="35%" cy="30%" r="70%">
    <stop offset="0%" stop-color="#ffc27a"/>
    <stop offset="55%" stop-color="#f07f24"/>
    <stop offset="100%" stop-color="#b24d10"/>
  </radialGradient>
  <radialGradient id="lemon" cx="35%" cy="30%" r="70%">
    <stop offset="0%" stop-color="#fff7a8"/>
    <stop offset="50%" stop-color="#f5d424"/>
    <stop offset="100%" stop-color="#c79a08"/>
  </radialGradient>
  <linearGradient id="terracotta" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0%" stop-color="#a94e2c"/>
    <stop offset="35%" stop-color="#d9784c"/>
    <stop offset="100%" stop-color="#9a4424"/>
  </linearGradient>
  <linearGradient id="wood" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#b98252"/>
    <stop offset="100%" stop-color="#8a5a33"/>
  </linearGradient>
  <linearGradient id="soil" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#5a3a24"/>
    <stop offset="100%" stop-color="#3b2417"/>
  </linearGradient>
`;

const svg = (body, defs = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${DEFS}${defs}</defs>${body}<rect width="${W}" height="${H}" fill="url(#vignette)"/></svg>`;

/** Hoja en punta que nace en (0,0) y crece hacia arriba; se ubica con transform. */
function leaf(x, y, length, width, angle, fill, vein = "rgba(255,255,255,0.35)") {
  const l = length;
  const w = width;
  return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(angle)})"><path d="M0 0 C ${f(w)} ${f(-l * 0.25)} ${f(w)} ${f(-l * 0.72)} 0 ${f(-l)} C ${f(-w)} ${f(-l * 0.72)} ${f(-w)} ${f(-l * 0.25)} 0 0 Z" fill="${fill}"/><path d="M0 0 L0 ${f(-l * 0.9)}" stroke="${vein}" stroke-width="${f(Math.max(1, w / 10))}" fill="none"/></g>`;
}

function soilSpecks(r, x, y, w, h, count, colors) {
  let out = "";
  for (let i = 0; i < count; i++)
    out += `<circle cx="${f(between(r, x, x + w))}" cy="${f(between(r, y, y + h))}" r="${f(between(r, 0.8, 2.6))}" fill="${pick(r, colors)}"/>`;
  return out;
}

function sky(top = "#9fd3f2", bottom = "#e8f6ff") {
  return `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${top}"/><stop offset="100%" stop-color="${bottom}"/></linearGradient>`;
}

function cloud(x, y, s) {
  return `<g opacity="0.9" filter="url(#soft)"><ellipse cx="${x}" cy="${y}" rx="${70 * s}" ry="${26 * s}" fill="#fff"/><ellipse cx="${x - 40 * s}" cy="${y + 6 * s}" rx="${44 * s}" ry="${20 * s}" fill="#fff"/><ellipse cx="${x + 34 * s}" cy="${y - 10 * s}" rx="${46 * s}" ry="${24 * s}" fill="#fff"/></g>`;
}

function treeLine(r, y, colors, count = 14) {
  let out = "";
  for (let i = 0; i < count; i++) {
    const x = between(r, -40, W + 40);
    out += `<ellipse cx="${f(x)}" cy="${f(y + between(r, -20, 20))}" rx="${f(between(r, 60, 120))}" ry="${f(between(r, 50, 90))}" fill="${pick(r, colors)}"/>`;
  }
  return `<g filter="url(#blur)">${out}</g>`;
}

function grassBlades(r, x, y, w, h, count, colors) {
  let out = "";
  for (let i = 0; i < count; i++) {
    const bx = between(r, x, x + w);
    const by = between(r, y, y + h);
    const len = between(r, 8, 22) * (0.6 + ((by - y) / h) * 0.8);
    const lean = between(r, -6, 6);
    out += `<path d="M${f(bx)} ${f(by)} q ${f(lean / 2)} ${f(-len / 2)} ${f(lean)} ${f(-len)}" stroke="${pick(r, colors)}" stroke-width="${f(between(r, 1.4, 2.6))}" stroke-linecap="round" fill="none"/>`;
  }
  return out;
}

function woodPlanks(r, x, y, w, h, rows, base = "#a86f43") {
  let out = "";
  const ph = h / rows;
  for (let i = 0; i < rows; i++) {
    const shade = pick(r, ["#a86f43", "#b37a4b", "#9d653b", "#b88250"]);
    out += `<rect x="${f(x)}" y="${f(y + i * ph)}" width="${f(w)}" height="${f(ph - 3)}" rx="3" fill="${i === 0 ? base : shade}"/>`;
    for (let g = 0; g < 4; g++) {
      const gy = y + i * ph + between(r, 4, ph - 7);
      out += `<path d="M${f(x + between(r, 0, w * 0.2))} ${f(gy)} C ${f(x + w * 0.35)} ${f(gy + between(r, -3, 3))} ${f(x + w * 0.65)} ${f(gy + between(r, -3, 3))} ${f(x + between(r, w * 0.8, w))} ${f(gy)}" stroke="rgba(70,40,20,0.22)" stroke-width="1.3" fill="none"/>`;
    }
  }
  return out;
}

/* 1. Macetero del balcón: albahaca, perejil y romero. */
function planterScene() {
  const r = rng(11);
  let bars = "";
  for (let x = 20; x < W; x += 46) bars += `<rect x="${x}" y="215" width="7" height="330" fill="#3a3f44"/>`;
  const pot = (cx) =>
    `<g filter="url(#shadow)"><path d="M${cx - 78} 400 L${cx + 78} 400 L${cx + 62} 520 L${cx - 62} 520 Z" fill="url(#terracotta)"/><rect x="${cx - 88}" y="382" width="176" height="28" rx="6" fill="#c96a40"/><rect x="${cx - 88}" y="382" width="176" height="8" rx="4" fill="#e08a5e"/></g>`;
  let basil = "";
  for (let i = 0; i < 7; i++) {
    const a = -60 + i * 20;
    const rad = (a * Math.PI) / 180;
    basil += `<path d="M250 386 Q ${f(250 + Math.sin(rad) * 50)} ${f(386 - 90)} ${f(250 + Math.sin(rad) * 95)} ${f(386 - Math.cos(rad) * 150)}" stroke="#4d8f2e" stroke-width="4" fill="none"/>`;
  }
  for (let i = 0; i < 90; i++) {
    const a = between(r, -80, 80);
    const reach = between(r, 20, 150);
    const rad = (a * Math.PI) / 180;
    const x = 250 + Math.sin(rad) * reach * 0.75;
    const y = 382 - Math.cos(rad) * reach * 0.95;
    basil += leaf(x, y, between(r, 30, 42), between(r, 14, 19), a + between(r, -35, 35), pick(r, ["#3f9b3a", "#4eae45", "#5fbf52", "#378a33", "#69c95a"]), "rgba(255,255,255,0.45)");
  }
  let parsley = "";
  for (let i = 0; i < 26; i++) {
    const a = between(r, -50, 50);
    const len = between(r, 90, 170);
    const rad = (a * Math.PI) / 180;
    const ex = 480 + Math.sin(rad) * len;
    const ey = 384 - Math.cos(rad) * len;
    parsley += `<path d="M${480 + between(r, -14, 14)} 386 Q ${f(480 + Math.sin(rad) * len * 0.4)} ${f(384 - len * 0.6)} ${f(ex)} ${f(ey)}" stroke="#4d8f2e" stroke-width="2.4" fill="none"/>`;
    for (let k = 0; k < 3; k++) {
      const lx = ex + between(r, -14, 14);
      const ly = ey + between(r, -12, 8);
      for (let j = 0; j < 3; j++)
        parsley += leaf(lx, ly, between(r, 16, 24), between(r, 8, 11), j * 55 - 55 + a, pick(r, ["#246b24", "#2f7f2c", "#3a8f34"]));
    }
  }
  let rosemary = "";
  for (let i = 0; i < 9; i++) {
    const bx = 710 + between(r, -40, 40);
    const top = between(r, 170, 260);
    const lean = between(r, -30, 30);
    rosemary += `<path d="M${f(bx)} 388 Q ${f(bx + lean * 0.3)} ${f((388 + top) / 2)} ${f(bx + lean)} ${f(top)}" stroke="#6b5a3a" stroke-width="3.2" fill="none"/>`;
    for (let k = 0; k < 26; k++) {
      const t = k / 26;
      const sx = bx + lean * t * t;
      const sy = 388 - (388 - top) * t;
      const side = k % 2 ? 1 : -1;
      rosemary += `<path d="M${f(sx)} ${f(sy)} l ${f(side * between(r, 12, 18))} ${f(-between(r, 4, 9))}" stroke="${pick(r, ["#4f6b4a", "#5d7a56", "#41593d"])}" stroke-width="3" stroke-linecap="round"/>`;
      if (r() < 0.06) rosemary += `<circle cx="${f(sx + side * 8)}" cy="${f(sy - 6)}" r="3.4" fill="#a9b8f0"/>`;
    }
  }
  const body = `
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${cloud(220, 90, 1)}${cloud(720, 60, 0.8)}
    ${treeLine(r, 230, ["#7fb069", "#6aa05a", "#8fc07a", "#5e9150"], 16)}
    <rect x="0" y="300" width="${W}" height="260" fill="#cfd8dc" opacity="0.5"/>
    ${bars}
    <rect x="0" y="205" width="${W}" height="16" rx="4" fill="#2f3438"/>
    <rect x="0" y="540" width="${W}" height="${H - 540}" fill="#c47b55"/>
    ${Array.from({ length: 9 }, (_, i) => `<path d="M${i * 130 - 120} ${H} L${i * 110 - 20} 540" stroke="#a9623f" stroke-width="3"/>`).join("")}
    <path d="M0 610 L${W} 610 M0 680 L${W} 680" stroke="#a9623f" stroke-width="3"/>
    ${rosemary}${parsley}${basil}
    ${pot(250)}${pot(480)}${pot(710)}
    <g filter="url(#shadow)">
      <rect x="100" y="470" width="760" height="150" rx="10" fill="url(#wood)"/>
      ${woodPlanks(r, 108, 478, 744, 136, 3)}
      <rect x="92" y="462" width="776" height="18" rx="6" fill="#7a4a28"/>
    </g>
    <g transform="translate(300 350) rotate(8)"><rect x="-4" y="0" width="8" height="60" fill="#e9e2d0"/><rect x="-22" y="-26" width="44" height="30" rx="4" fill="#fbf8ef"/><path d="M-14 -14 h28" stroke="#7aa35a" stroke-width="3"/></g>
    <rect width="${W}" height="${H}" fill="url(#sun)"/>`;
  return svg(body, sky("#8fcdf0", "#eaf7ff"));
}

/* 2. Cajón de rabanitos con siembras escalonadas: recién sembrado, brotes, crecido y listo. */
function radishBoxScene() {
  const r = rng(23);
  const rows = [
    { y: 300, kind: "seed" },
    { y: 385, kind: "sprout" },
    { y: 480, kind: "young" },
    { y: 590, kind: "ready" },
  ];
  let plants = "";
  for (const row of rows) {
    const spread = 0.62 + (row.y - 300) / 900;
    const left = W / 2 - 330 * spread;
    const right = W / 2 + 330 * spread;
    if (row.kind === "seed") {
      plants += `<path d="M${f(left)} ${row.y} L${f(right)} ${row.y}" stroke="#2a180d" stroke-width="9" stroke-linecap="round"/>`;
      for (let x = left + 10; x < right; x += 16) plants += `<circle cx="${f(x + between(r, -3, 3))}" cy="${row.y}" r="2.6" fill="#a9784a"/>`;
      continue;
    }
    const step = row.kind === "ready" ? 70 : row.kind === "young" ? 50 : 34;
    for (let x = left + step / 2; x < right; x += step) {
      const px = x + between(r, -6, 6);
      if (row.kind === "sprout") {
        plants += `<path d="M${f(px)} ${row.y} l0 -12" stroke="#7fae4a" stroke-width="2.4"/>`;
        plants += `<ellipse cx="${f(px - 8)}" cy="${row.y - 14}" rx="9" ry="5.5" fill="#8cc152" transform="rotate(-20 ${f(px - 8)} ${row.y - 14})"/>`;
        plants += `<ellipse cx="${f(px + 8)}" cy="${row.y - 14}" rx="9" ry="5.5" fill="#9ccc5e" transform="rotate(20 ${f(px + 8)} ${row.y - 14})"/>`;
      } else if (row.kind === "young") {
        for (let k = 0; k < 5; k++)
          plants += leaf(px, row.y, between(r, 34, 46), between(r, 12, 16), -60 + k * 30 + between(r, -8, 8), pick(r, ["#5ea83e", "#6bb548", "#4e9634"]));
      } else {
        plants += `<ellipse cx="${f(px)}" cy="${row.y + 2}" rx="21" ry="16" fill="url(#radish)"/>`;
        plants += `<ellipse cx="${f(px - 6)}" cy="${row.y - 4}" rx="6" ry="3.5" fill="#fff" opacity="0.35"/>`;
        for (let k = 0; k < 6; k++)
          plants += leaf(px, row.y - 10, between(r, 62, 86), between(r, 18, 24), -70 + k * 28 + between(r, -10, 10), pick(r, ["#3f8f2f", "#4a9e37", "#58ad40", "#367f28"]));
      }
    }
  }
  const tag = (x, y, color) =>
    `<g filter="url(#shadow)"><rect x="${x - 3}" y="${y - 40}" width="6" height="50" fill="#e5dcc4"/><rect x="${x - 20}" y="${y - 62}" width="40" height="26" rx="4" fill="${color}"/></g>`;
  const body = `
    <rect width="${W}" height="${H}" fill="#9a8f80"/>
    ${Array.from({ length: 12 }, (_, i) => `<path d="M0 ${i * 64} L${W} ${i * 64 - 40}" stroke="#8a7f70" stroke-width="4"/>`).join("")}
    ${soilSpecks(r, 0, 0, W, H, 400, ["#8f8474", "#a69b8b", "#857a6b"])}
    <g filter="url(#shadow)">
      <path d="M150 220 L810 220 L900 690 L60 690 Z" fill="#7b4b29"/>
      <path d="M175 240 L785 240 L862 668 L98 668 Z" fill="url(#soil)"/>
      ${soilSpecks(r, 120, 245, 720, 420, 520, ["#6b4a33", "#2e1c10", "#7a5a40", "#4a301f"])}
      ${plants}
      <path d="M150 220 L810 220 L785 240 L175 240 Z" fill="#a06a3e"/>
      <path d="M60 690 L900 690 L862 668 L98 668 Z" fill="#8a5a33"/>
      <path d="M150 220 L175 240 L98 668 L60 690 Z" fill="#94603a"/>
      <path d="M810 220 L785 240 L862 668 L900 690 Z" fill="#6e4224"/>
    </g>
    ${tag(205, 300, "#f6e7b0")}${tag(190, 385, "#cde8b5")}${tag(165, 480, "#b5dcf0")}${tag(140, 590, "#f5c6cf")}
    <rect width="${W}" height="${H}" fill="url(#sun)"/>`;
  return svg(body);
}

/* 3. Cosecha de rabanitos sobre la mesa. */
function radishHarvestScene() {
  const r = rng(37);
  let bunch = "";
  const bulbs = [
    [330, 470], [395, 500], [460, 470], [370, 548], [440, 560], [505, 525], [300, 530], [520, 450], [410, 430],
  ];
  for (const [x, y] of bulbs) {
    bunch += `<path d="M${x} ${y} Q ${f((x + 660) / 2)} ${f((y + 250) / 2 + between(r, -30, 30))} 660 ${f(250 + between(r, -40, 40))}" stroke="${pick(r, ["#5a9a3a", "#6aa846", "#c2416a"])}" stroke-width="5" fill="none"/>`;
  }
  for (let i = 0; i < 16; i++)
    bunch += leaf(660 + between(r, -40, 40), 250 + between(r, -40, 50), between(r, 120, 190), between(r, 34, 50), between(r, 20, 120), pick(r, ["#3f8f2f", "#4a9e37", "#58ad40", "#2f7a26"]), "rgba(230,255,220,0.45)");
  for (const [x, y] of bulbs) {
    const tail = between(r, -40, 20);
    bunch += `<path d="M${x - 14} ${y + 14} q ${f(-30 + tail)} 40 ${f(-70 + tail)} 70" stroke="#f3efe6" stroke-width="4" stroke-linecap="round" fill="none"/>`;
    bunch += `<g filter="url(#shadow)"><circle cx="${x}" cy="${y}" r="38" fill="url(#radish)"/></g><ellipse cx="${x - 12}" cy="${y - 14}" rx="11" ry="6" fill="#fff" opacity="0.35"/>`;
  }
  const half = (x, y) =>
    `<g filter="url(#shadow)"><circle cx="${x}" cy="${y}" r="36" fill="#c41f52"/><circle cx="${x}" cy="${y}" r="31" fill="#fbf7f2"/><circle cx="${x}" cy="${y}" r="20" fill="none" stroke="#f1e6e6" stroke-width="2"/></g>`;
  const body = `
    <rect width="${W}" height="${H}" fill="#8a5a33"/>
    ${woodPlanks(r, 0, 0, W, H, 6, "#a86f43")}
    <g transform="rotate(-8 700 300)"><rect x="560" y="200" width="300" height="200" rx="12" fill="#f4efe4" filter="url(#shadow)"/><path d="M560 250 h300 M560 300 h300 M560 350 h300 M610 200 v200 M660 200 v200 M710 200 v200 M760 200 v200 M810 200 v200" stroke="#e1d6c3" stroke-width="3"/></g>
    ${bunch}
    <path d="M560 300 q 20 -14 40 0 q -20 16 -40 0" stroke="#d2b48c" stroke-width="7" fill="none"/>
    ${half(700, 560)}${half(790, 600)}
    <g filter="url(#shadow)"><circle cx="210" cy="300" r="34" fill="url(#radish)"/></g>
    <path d="M196 312 q -30 30 -70 44" stroke="#f3efe6" stroke-width="4" fill="none"/>
    <rect width="${W}" height="${H}" fill="url(#sun)"/>`;
  return svg(body);
}

/* 4. Almácigo de tomates: quedan seis plantines, los otros ya se repartieron. */
function seedTrayScene() {
  const r = rng(41);
  const cols = 6;
  const rowsN = 4;
  const cw = 104;
  const x0 = W / 2 - (cols * cw) / 2;
  const y0 = 170;
  let cells = "";
  let seedlings = "";
  const empty = new Set(["0,0", "1,0", "2,1", "0,2", "4,3", "5,0", "3,2", "1,3", "5,2", "2,3", "4,1", "3,0"]);
  for (let c = 0; c < cols; c++)
    for (let rr = 0; rr < rowsN; rr++) {
      const x = x0 + c * cw;
      const y = y0 + rr * cw;
      cells += `<rect x="${x + 6}" y="${y + 6}" width="${cw - 12}" height="${cw - 12}" rx="12" fill="#1f2124"/><rect x="${x + 14}" y="${y + 14}" width="${cw - 28}" height="${cw - 28}" rx="9" fill="url(#soil)"/>`;
      cells += soilSpecks(r, x + 16, y + 16, cw - 32, cw - 32, 18, ["#6b4a33", "#2e1c10", "#7a5a40"]);
      const cx = x + cw / 2;
      const cy = y + cw / 2;
      if (empty.has(`${c},${rr}`)) {
        cells += `<ellipse cx="${cx}" cy="${cy}" rx="18" ry="16" fill="#24150b"/>`;
        continue;
      }
      const turn = between(r, 0, 180);
      seedlings += `<g transform="translate(${f(cx)} ${f(cy)}) rotate(${f(turn)})">`;
      seedlings += leaf(0, 0, 44, 10, 90, "#8cc152") + leaf(0, 0, 44, 10, -90, "#9ccc5e");
      for (let k = 0; k < 3; k++) seedlings += leaf(0, 0, between(r, 40, 56), between(r, 14, 18), k * 120 + 30, pick(r, ["#3f8f2f", "#4a9e37", "#367f28"]));
      seedlings += `<circle r="5" fill="#6aa846"/></g>`;
    }
  const body = `
    <rect width="${W}" height="${H}" fill="#e9dcc6"/>
    <rect x="0" y="0" width="${W}" height="120" fill="#cfe6f5"/>
    <rect x="0" y="0" width="${W}" height="120" fill="url(#sun)"/>
    <path d="M${W / 2} 0 V120 M0 60 H${W}" stroke="#ffffff" stroke-width="10"/>
    <rect x="0" y="112" width="${W}" height="${H - 112}" fill="#d8c3a0"/>
    ${woodPlanks(r, 0, 120, W, H - 120, 5, "#d1b48a")}
    <g filter="url(#shadow)"><rect x="${x0 - 14}" y="${y0 - 14}" width="${cols * cw + 28}" height="${rowsN * cw + 28}" rx="18" fill="#2b2e32"/>${cells}</g>
    ${seedlings}
    <g transform="translate(${x0 + cols * cw + 40} 520) rotate(-12)" filter="url(#shadow)"><rect x="-6" y="-80" width="12" height="90" fill="#e5dcc4"/><rect x="-34" y="-118" width="68" height="44" rx="6" fill="#fbf8ef"/><path d="M-22 -100 h44 M-22 -88 h30" stroke="#d9534f" stroke-width="4"/></g>
    <path d="M0 0 L${W} ${H}" stroke="#fff6d8" stroke-opacity="0.18" stroke-width="160"/>`;
  return svg(body);
}

/* 5. Cantero de tomates con tutores y lechugas adelante. */
function tomatoBedScene() {
  const r = rng(53);
  let fence = "";
  for (let x = 0; x < W; x += 64) fence += `<rect x="${x + 2}" y="90" width="60" height="420" rx="4" fill="${pick(r, ["#c9a27a", "#bf9670", "#d2ab84"])}"/>`;
  let plants = "";
  for (const cx of [210, 480, 750]) {
    plants += `<rect x="${cx + 24}" y="90" width="9" height="440" rx="3" fill="#d9c08a"/>`;
    let px = cx;
    let py = 520;
    let stem = `M${px} ${py}`;
    for (let k = 0; k < 7; k++) {
      px = cx + (k % 2 ? 16 : -10);
      py -= 56;
      stem += ` L${px} ${py}`;
    }
    plants += `<path d="${stem}" stroke="#4d8a2e" stroke-width="7" fill="none" stroke-linejoin="round"/>`;
    for (let k = 0; k < 7; k++) plants += `<path d="M${cx + 28} ${f(470 - k * 56)} q -12 6 -20 0" stroke="#e8e1c8" stroke-width="3" fill="none"/>`;
    for (let k = 0; k < 34; k++)
      plants += leaf(cx + between(r, -95, 95), between(r, 140, 500), between(r, 38, 58), between(r, 14, 20), between(r, -120, 120), pick(r, ["#3d8a33", "#4b9a3e", "#2f7428", "#58a748"]));
    const fills = ["url(#tomatoRed)", "url(#tomatoRed)", "url(#tomatoOrange)", "url(#tomatoGreen)", "url(#tomatoGreen)"];
    for (let k = 0; k < 7; k++) {
      const tx = cx + between(r, -70, 70);
      const ty = between(r, 260, 470);
      const rad = between(r, 18, 26);
      plants += `<g filter="url(#shadow)"><circle cx="${f(tx)}" cy="${f(ty)}" r="${f(rad)}" fill="${pick(r, fills)}"/></g><ellipse cx="${f(tx - rad * 0.35)}" cy="${f(ty - rad * 0.4)}" rx="${f(rad * 0.3)}" ry="${f(rad * 0.18)}" fill="#fff" opacity="0.45"/>`;
      plants += `<path d="M${f(tx)} ${f(ty - rad)} l -8 -4 m 8 4 l 8 -4 m -8 4 l 0 -8 m 0 8 l -5 5 m 5 -5 l 5 5" stroke="#2f6b22" stroke-width="3" stroke-linecap="round"/>`;
    }
  }
  let lettuce = "";
  for (const cx of [120, 260, 400, 540, 680, 820]) {
    let head = "";
    for (let k = 0; k < 16; k++)
      head += `<ellipse cx="${f(cx + between(r, -40, 40))}" cy="${f(575 + between(r, -26, 10))}" rx="${f(between(r, 24, 36))}" ry="${f(between(r, 16, 24))}" fill="${pick(r, ["#a6d66a", "#93c95a", "#b9e07c", "#80b94b"])}" stroke="#6f9f3c" stroke-width="1.5"/>`;
    lettuce += `<g filter="url(#shadow)">${head}<ellipse cx="${cx}" cy="568" rx="16" ry="12" fill="#d6efa0"/></g>`;
  }
  const body = `
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${cloud(160, 50, 0.8)}
    ${fence}
    <rect x="0" y="500" width="${W}" height="220" fill="#6d8f4a"/>
    <rect x="30" y="510" width="${W - 60}" height="110" fill="url(#soil)"/>
    ${soilSpecks(r, 30, 512, W - 60, 100, 260, ["#6b4a33", "#2e1c10", "#7a5a40"])}
    ${plants}
    ${lettuce}
    <g filter="url(#shadow)"><rect x="18" y="610" width="${W - 36}" height="70" rx="6" fill="url(#wood)"/>${woodPlanks(r, 24, 616, W - 48, 58, 2)}</g>
    <rect width="${W}" height="${H}" fill="url(#sun)"/>`;
  return svg(body, sky());
}

/* 6. Césped recién cortado, con las franjas de la cortadora. */
function lawnScene() {
  const r = rng(67);
  const vx = W / 2;
  let stripes = "";
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = -1.4 + (2.8 * i) / n;
    const b = -1.4 + (2.8 * (i + 1)) / n;
    stripes += `<path d="M${vx + a * 120} 300 L${vx + b * 120} 300 L${vx + b * 900} ${H} L${vx + a * 900} ${H} Z" fill="${i % 2 ? "#6fb24a" : "#82c45a"}"/>`;
  }
  let flowers = "";
  for (let i = 0; i < 40; i++) {
    const x = between(r, 0, 170);
    const y = between(r, 300, 470);
    flowers += leaf(x, y + 24, 30, 9, between(r, -30, 30), "#3f8f2f");
    flowers += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(between(r, 7, 11))}" fill="${pick(r, ["#f2c94c", "#eb6f92", "#ffffff", "#bb86fc"])}"/><circle cx="${f(x)}" cy="${f(y)}" r="3" fill="#f6a623"/>`;
  }
  const body = `
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${cloud(260, 80, 1.1)}${cloud(760, 120, 0.7)}
    ${treeLine(r, 220, ["#4f8a3c", "#5e9b47", "#3f7731", "#6aa652"], 18)}
    ${Array.from({ length: 30 }, (_, i) => `<rect x="${i * 34}" y="215" width="26" height="90" rx="3" fill="#d8c3a0"/>`).join("")}
    <rect x="0" y="235" width="${W}" height="8" fill="#c2a882"/>
    <rect x="0" y="290" width="${W}" height="${H - 290}" fill="#76b84f"/>
    ${stripes}
    ${grassBlades(r, 0, 560, W, 160, 900, ["#4f9a33", "#5fae3f", "#8fd067", "#3f8a2a"])}
    ${flowers}
    <g filter="url(#shadow)"><ellipse cx="760" cy="560" rx="70" ry="30" fill="#2f6f9f" opacity="0.0"/></g>
    <g transform="translate(720 470)" filter="url(#shadow)">
      <rect x="-70" y="-26" width="140" height="70" rx="16" fill="#d64b3a"/>
      <rect x="-60" y="-40" width="90" height="24" rx="8" fill="#2f3438"/>
      <path d="M50 -20 L150 -150" stroke="#2f3438" stroke-width="9" stroke-linecap="round"/>
      <path d="M130 -160 L175 -138" stroke="#2f3438" stroke-width="12" stroke-linecap="round"/>
      <circle cx="-48" cy="46" r="20" fill="#1f2124"/><circle cx="48" cy="46" r="20" fill="#1f2124"/>
      <circle cx="-48" cy="46" r="7" fill="#9aa1a8"/><circle cx="48" cy="46" r="7" fill="#9aa1a8"/>
    </g>
    <rect width="${W}" height="${H}" fill="url(#sun)"/>`;
  return svg(body, sky("#8fcdf0", "#f2fbff"));
}

/* 7. Limonero con frutos y una canasta de cosecha. */
function lemonTreeScene() {
  const r = rng(79);
  let canopy = `<ellipse cx="480" cy="250" rx="235" ry="160" fill="#2a5f26"/><ellipse cx="400" cy="210" rx="120" ry="90" fill="#33702d"/><ellipse cx="560" cy="290" rx="130" ry="80" fill="#2f6929"/>`;
  for (let i = 0; i < 380; i++) {
    const a = between(r, 0, Math.PI * 2);
    const d = Math.sqrt(r()) * 1;
    const x = 480 + Math.cos(a) * 250 * d;
    const y = 250 + Math.sin(a) * 170 * d;
    canopy += leaf(x, y, between(r, 34, 48), between(r, 12, 17), between(r, 0, 360), pick(r, ["#2f6b2a", "#3b7d33", "#285c24", "#4a8f3e"]));
  }
  let fruit = "";
  for (let i = 0; i < 22; i++) {
    const a = between(r, 0, Math.PI * 2);
    const d = Math.sqrt(r()) * 0.9;
    const x = 480 + Math.cos(a) * 230 * d;
    const y = 260 + Math.sin(a) * 150 * d;
    fruit += `<g transform="rotate(${f(between(r, -30, 30))} ${f(x)} ${f(y)})" filter="url(#shadow)"><ellipse cx="${f(x)}" cy="${f(y)}" rx="22" ry="17" fill="url(#lemon)"/><circle cx="${f(x + 21)}" cy="${f(y)}" r="3.5" fill="#d1ab12"/></g>`;
  }
  let basket = "";
  for (let i = 0; i < 9; i++)
    basket += `<ellipse cx="${f(780 + between(r, -60, 60))}" cy="${f(560 + between(r, -14, 6))}" rx="24" ry="18" fill="url(#lemon)"/>`;
  const body = `
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${cloud(150, 90, 0.9)}${cloud(820, 70, 1)}
    ${treeLine(r, 430, ["#9cc985", "#8bbd73", "#a8d391"], 12)}
    <rect x="0" y="440" width="${W}" height="${H - 440}" fill="#79b553"/>
    ${grassBlades(r, 0, 470, W, 250, 700, ["#5fae3f", "#4f9a33", "#8fd067"])}
    <ellipse cx="480" cy="560" rx="200" ry="26" fill="#3f6f2a" opacity="0.45" filter="url(#blur)"/>
    <path d="M462 560 C 470 480 455 420 470 360 L 500 360 C 510 420 498 480 506 560 Z" fill="#6b4a2f"/>
    <path d="M478 400 C 440 360 420 330 400 300 M492 380 C 530 340 560 320 590 300" stroke="#6b4a2f" stroke-width="14" fill="none" stroke-linecap="round"/>
    <g filter="url(#shadow)">${canopy}</g>
    ${fruit}
    <g filter="url(#shadow)">
      ${basket}
      <path d="M700 560 Q 780 640 860 560 Z" fill="#c8955a"/>
      <path d="M705 575 Q 780 630 855 575 M712 592 Q 780 638 848 592" stroke="#9c6b38" stroke-width="3" fill="none"/>
      <path d="M700 560 Q 780 470 860 560" stroke="#9c6b38" stroke-width="7" fill="none"/>
    </g>
    <rect width="${W}" height="${H}" fill="url(#sun)"/>`;
  return svg(body, sky("#86c8f0", "#eef8ff"));
}

/** Enredadera sobre la cerca: tallos curvos con hojas a lo largo. */
function vines(r) {
  let out = "";
  for (const start of [40, 330, 620, 890]) {
    let x = start;
    let y = 60;
    let path = `M${x} ${y}`;
    const leaves = [];
    for (let k = 0; k < 8; k++) {
      const nx = x + between(r, -40, 40);
      const ny = y + between(r, 28, 42);
      path += ` Q ${f(x + between(r, -30, 30))} ${f((y + ny) / 2)} ${f(nx)} ${f(ny)}`;
      leaves.push([nx, ny]);
      x = nx;
      y = ny;
    }
    out += `<path d="${path}" stroke="#4d6b2f" stroke-width="3" fill="none"/>`;
    for (const [lx, ly] of leaves)
      for (let j = 0; j < 3; j++)
        out += leaf(lx, ly, between(r, 20, 30), between(r, 9, 13), between(r, -150, 150), pick(r, ["#3f7f33", "#2f6b2a", "#4a8f3e"]));
  }
  return out;
}

/* 8. Compostera de dos cajones: restos frescos y compost maduro. */
function compostScene() {
  const r = rng(97);
  const bin = (x, inner) => {
    let slats = "";
    for (let i = 0; i < 6; i++)
      slats += `<rect x="${x}" y="${290 + i * 52}" width="360" height="40" rx="4" fill="${pick(r, ["#a86f43", "#b37a4b", "#9d653b"])}"/>`;
    return `<g filter="url(#shadow)"><rect x="${x - 10}" y="270" width="20" height="340" fill="#7a4a28"/><rect x="${x + 350}" y="270" width="20" height="340" fill="#7a4a28"/>${inner}${slats}</g>`;
  };
  let scraps = "";
  for (let i = 0; i < 90; i++) {
    const x = between(r, 110, 450);
    const y = between(r, 240, 300);
    const kind = r();
    if (kind < 0.25) scraps += `<path d="M${f(x)} ${f(y)} q 14 -16 30 0" stroke="#f08a24" stroke-width="7" fill="none" stroke-linecap="round"/>`;
    else if (kind < 0.55) scraps += leaf(x, y, between(r, 20, 34), between(r, 8, 12), between(r, 0, 360), pick(r, ["#6aa846", "#9c7a3c", "#b5883a", "#4e9634"]));
    else if (kind < 0.7) scraps += `<path d="M${f(x)} ${f(y)} l 12 -8 l 10 10 z" fill="#f6f1e7"/>`;
    else scraps += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(between(r, 2, 5))}" fill="#3b2417"/>`;
  }
  const fresh = `<path d="M100 300 Q 280 210 460 300 Z" fill="#6b4a33"/>${scraps}`;
  const ripe = `<path d="M510 300 Q 690 230 870 300 Z" fill="#3b2417"/>${soilSpecks(r, 530, 250, 320, 50, 220, ["#2a180d", "#5a3a24", "#4a301f"])}`;
  const body = `
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${Array.from({ length: 16 }, (_, i) => `<rect x="${i * 62}" y="60" width="54" height="430" rx="4" fill="#bfa27f"/>`).join("")}
    ${vines(r)}
    <rect x="0" y="480" width="${W}" height="${H - 480}" fill="#6b5a45"/>
    ${soilSpecks(r, 0, 480, W, 240, 500, ["#5a4a38", "#7a6a55", "#4a3a2a"])}
    ${bin(100, fresh)}
    ${bin(510, ripe)}
    <g transform="rotate(14 760 260)" filter="url(#shadow)">
      <rect x="752" y="60" width="14" height="230" rx="6" fill="#b98252"/>
      <rect x="730" y="48" width="58" height="16" rx="6" fill="#2f3438"/>
      <path d="M736 290 v70 M752 290 v76 M768 290 v76 M784 290 v70 M732 290 h56" stroke="#5a6168" stroke-width="7" stroke-linecap="round"/>
    </g>
    <rect width="${W}" height="${H}" fill="url(#sun)"/>`;
  return svg(body, sky("#a7d8f5", "#eef8ff"));
}

/** Fondo de balcón para las macetas de cerca: verde desenfocado, baranda y piso. */
function balconyBackdrop(r) {
  let bars = "";
  for (let x = 10; x < W; x += 58) bars += `<rect x="${x}" y="150" width="9" height="330" fill="#3a3f44" opacity="0.55" filter="url(#soft)"/>`;
  return `
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${treeLine(r, 210, ["#7fb069", "#6aa05a", "#8fc07a", "#5e9150"], 18)}
    ${treeLine(r, 330, ["#6d9f5c", "#7fb069", "#5a8d4c"], 12)}
    ${bars}
    <rect x="0" y="140" width="${W}" height="18" rx="4" fill="#2f3438" opacity="0.7" filter="url(#soft)"/>
    <rect x="0" y="560" width="${W}" height="${H - 560}" fill="#c47b55"/>
    ${Array.from({ length: 9 }, (_, i) => `<path d="M${i * 130 - 120} ${H} L${i * 110 - 20} 560" stroke="#a9623f" stroke-width="3"/>`).join("")}
    <path d="M0 640 L${W} 640" stroke="#a9623f" stroke-width="3"/>`;
}

/** Maceta de barro grande, de frente. `top` es el borde de arriba. */
function bigPot(cx, top, w = 330, h = 250) {
  return `<ellipse cx="${cx}" cy="${top + h + 8}" rx="${w * 0.42}" ry="18" fill="#000" opacity="0.22" filter="url(#blur)"/>
    <g filter="url(#shadow)">
      <path d="M${cx - w / 2 + 10} ${top + 30} L${cx + w / 2 - 10} ${top + 30} L${cx + w / 2 - 50} ${top + h} L${cx - w / 2 + 50} ${top + h} Z" fill="url(#terracotta)"/>
      <rect x="${cx - w / 2}" y="${top}" width="${w}" height="44" rx="8" fill="#c96a40"/>
      <rect x="${cx - w / 2}" y="${top}" width="${w}" height="12" rx="6" fill="#e08a5e"/>
      <path d="M${cx - w / 2 + 40} ${top + 70} L${cx - w / 2 + 70} ${top + h - 10}" stroke="#fff" stroke-opacity="0.12" stroke-width="18"/>
    </g>`;
}

/* 9. Maceta de albahaca, de cerca. */
function basilScene() {
  const r = rng(91);
  let plant = "";
  for (let i = 0; i < 9; i++) {
    const a = -70 + i * 17.5;
    const rad = (a * Math.PI) / 180;
    plant += `<path d="M480 392 Q ${f(480 + Math.sin(rad) * 80)} ${f(392 - 130)} ${f(480 + Math.sin(rad) * 170)} ${f(392 - Math.cos(rad) * 240)}" stroke="#4d8f2e" stroke-width="6" fill="none"/>`;
  }
  for (let i = 0; i < 170; i++) {
    const a = between(r, -85, 85);
    const reach = between(r, 30, 260);
    const rad = (a * Math.PI) / 180;
    const x = 480 + Math.sin(rad) * reach * 0.8;
    const y = 390 - Math.cos(rad) * reach * 0.95;
    plant += leaf(x, y, between(r, 50, 72), between(r, 24, 32), a + between(r, -40, 40), pick(r, ["#3f9b3a", "#4eae45", "#5fbf52", "#378a33", "#69c95a"]), "rgba(255,255,255,0.45)");
  }
  for (const [x, y] of [[420, 120], [560, 140]]) {
    plant += `<path d="M${x} ${y + 70} L${x} ${y}" stroke="#4d8f2e" stroke-width="5"/>`;
    for (let k = 0; k < 6; k++) plant += `<ellipse cx="${x + (k % 2 ? 9 : -9)}" cy="${y + k * 11}" rx="7" ry="4.5" fill="#f2f0e6"/>`;
  }
  const body = `${balconyBackdrop(r)}${plant}${bigPot(480, 380)}
    <g transform="translate(630 440) rotate(10)"><rect x="-5" y="0" width="10" height="70" fill="#e9e2d0"/><rect x="-36" y="-34" width="72" height="38" rx="5" fill="#fbf8ef"/><path d="M-24 -20 h48 M-24 -8 h30" stroke="#5a9a3a" stroke-width="4"/></g>
    <rect width="${W}" height="${H}" fill="url(#sun)"/>`;
  return svg(body, sky("#8fcdf0", "#eaf7ff"));
}

/* 10. Maceta de perejil, de cerca. */
function parsleyScene() {
  const r = rng(97);
  let plant = "";
  for (let i = 0; i < 46; i++) {
    const a = between(r, -62, 62);
    const len = between(r, 150, 290);
    const rad = (a * Math.PI) / 180;
    const ex = 480 + Math.sin(rad) * len;
    const ey = 392 - Math.cos(rad) * len;
    plant += `<path d="M${f(480 + between(r, -30, 30))} 395 Q ${f(480 + Math.sin(rad) * len * 0.4)} ${f(392 - len * 0.6)} ${f(ex)} ${f(ey)}" stroke="#4d8f2e" stroke-width="3.4" fill="none"/>`;
    for (let k = 0; k < 4; k++) {
      const lx = ex + between(r, -22, 22);
      const ly = ey + between(r, -18, 14);
      for (let j = 0; j < 3; j++)
        plant += leaf(lx, ly, between(r, 24, 36), between(r, 12, 16), j * 55 - 55 + a, pick(r, ["#246b24", "#2f7f2c", "#3a8f34", "#2a7528"]));
    }
  }
  const body = `${balconyBackdrop(r)}${plant}${bigPot(480, 380)}
    <rect width="${W}" height="${H}" fill="url(#sun)"/>`;
  return svg(body, sky("#93cff0", "#edf8ff"));
}

/* 11. Maceta del romero, florecido. */
function rosemaryScene() {
  const r = rng(103);
  let plant = "";
  for (let i = 0; i < 15; i++) {
    const bx = 480 + between(r, -90, 90);
    const top = between(r, 60, 200);
    const lean = between(r, -110, 110);
    plant += `<path d="M${f(bx)} 395 Q ${f(bx + lean * 0.3)} ${f((395 + top) / 2)} ${f(bx + lean)} ${f(top)}" stroke="#6b5a3a" stroke-width="4.5" fill="none"/>`;
    for (let k = 0; k < 40; k++) {
      const tt = k / 40;
      const sx = bx + lean * tt * tt;
      const sy = 395 - (395 - top) * tt;
      const side = k % 2 ? 1 : -1;
      plant += `<path d="M${f(sx)} ${f(sy)} l ${f(side * between(r, 16, 26))} ${f(-between(r, 5, 12))}" stroke="${pick(r, ["#4f6b4a", "#5d7a56", "#41593d", "#6a8763"])}" stroke-width="4" stroke-linecap="round"/>`;
      if (r() < 0.09) plant += `<circle cx="${f(sx + side * 12)}" cy="${f(sy - 8)}" r="5" fill="${pick(r, ["#a9b8f0", "#8fa3ea", "#c3cdf5"])}"/>`;
    }
  }
  const bee = `<g transform="translate(640 150) rotate(-15)"><ellipse rx="16" ry="11" fill="#f2c230"/><path d="M-6 -10 v20 M4 -10 v20" stroke="#2b2b2b" stroke-width="5"/><ellipse cx="-4" cy="-14" rx="11" ry="7" fill="#fff" opacity="0.75"/><ellipse cx="8" cy="-13" rx="9" ry="6" fill="#fff" opacity="0.65"/></g>`;
  const body = `${balconyBackdrop(r)}${plant}${bee}${bigPot(480, 380)}
    <rect width="${W}" height="${H}" fill="url(#sun)"/>`;
  return svg(body, sky("#8cc9ee", "#eaf6ff"));
}

/* 12. Macetón del patio con tres plantines de cherry y sus tutores. */
function cherryPotScene() {
  const r = rng(109);
  let tiles = "";
  for (let y = 420; y < H; y += 80)
    for (let x = -40 + ((y / 80) % 2) * 40; x < W; x += 120)
      tiles += `<rect x="${x}" y="${y}" width="116" height="76" rx="4" fill="${pick(r, ["#d9cbb3", "#d2c3a8", "#e0d3bc"])}"/>`;
  let plants = "";
  for (const cx of [390, 480, 570]) {
    const h = between(r, 170, 220);
    plants += `<rect x="${cx + 18}" y="${380 - h - 60}" width="8" height="${h + 80}" rx="3" fill="#d9c08a"/>`;
    plants += `<path d="M${cx} 400 Q ${cx - 10} ${f(400 - h / 2)} ${cx + 4} ${f(400 - h)}" stroke="#4d8a2e" stroke-width="6" fill="none"/>`;
    plants += `<path d="M${cx + 24} ${f(400 - h * 0.6)} q -12 6 -22 0" stroke="#e8e1c8" stroke-width="3" fill="none"/>`;
    for (let k = 0; k < 16; k++)
      plants += leaf(cx + between(r, -50, 50), between(r, 400 - h, 390), between(r, 34, 50), between(r, 13, 18), between(r, -110, 110), pick(r, ["#3d8a33", "#4b9a3e", "#58a748", "#2f7428"]));
    plants += `<circle cx="${cx + between(r, -10, 10)}" cy="${f(400 - h + 10)}" r="5" fill="#f5d424"/>`;
  }
  const body = `
    <rect width="${W}" height="${H}" fill="#efe6d6"/>
    <rect x="0" y="0" width="${W}" height="420" fill="#e7d8bf"/>
    ${Array.from({ length: 8 }, (_, i) => `<rect x="0" y="${i * 52}" width="${W}" height="50" fill="${i % 2 ? "#e2d2b6" : "#eadcc4"}"/>`).join("")}
    <rect x="0" y="410" width="${W}" height="14" fill="#c9b493"/>
    ${tiles}
    ${plants}
    ${bigPot(480, 390, 400, 280)}
    <ellipse cx="780" cy="640" rx="60" ry="18" fill="#000" opacity="0.15" filter="url(#blur)"/>
    <g transform="translate(780 560)" filter="url(#shadow)"><path d="M-50 0 h100 l -10 80 h-80 Z" fill="#7aa35a"/><rect x="-56" y="-10" width="112" height="16" rx="5" fill="#8db86a"/><path d="M50 10 q 60 -20 70 -70" stroke="#7aa35a" stroke-width="10" fill="none" stroke-linecap="round"/></g>
    <rect width="${W}" height="${H}" fill="url(#sun)"/>`;
  return svg(body);
}

/* 13. Lechugas mantecosas en el cantero, de cerca. */
function lettuceScene() {
  const r = rng(113);
  let heads = "";
  const spots = [[200, 330, 1.1], [480, 300, 1.2], [760, 340, 1.1], [330, 540, 1.3], [640, 560, 1.35]];
  for (const [cx, cy, s] of spots) {
    let head = "";
    for (let k = 0; k < 26; k++) {
      const a = between(r, 0, Math.PI * 2);
      const d = between(r, 20, 95) * s;
      head += `<ellipse cx="${f(cx + Math.cos(a) * d)}" cy="${f(cy + Math.sin(a) * d * 0.7)}" rx="${f(between(r, 40, 62) * s)}" ry="${f(between(r, 28, 40) * s)}" transform="rotate(${f((a * 180) / Math.PI)} ${f(cx + Math.cos(a) * d)} ${f(cy + Math.sin(a) * d * 0.7)})" fill="${pick(r, ["#a6d66a", "#93c95a", "#b9e07c", "#80b94b"])}" stroke="#6f9f3c" stroke-width="2"/>`;
    }
    for (let k = 0; k < 9; k++) {
      const a = between(r, 0, Math.PI * 2);
      head += `<ellipse cx="${f(cx + Math.cos(a) * 18 * s)}" cy="${f(cy + Math.sin(a) * 14 * s)}" rx="${f(30 * s)}" ry="${f(22 * s)}" fill="${pick(r, ["#d6efa0", "#c8e78c", "#e1f4b4"])}" stroke="#9cc664" stroke-width="1.5"/>`;
    }
    heads += `<g filter="url(#shadow)">${head}</g>`;
  }
  const drops = Array.from({ length: 26 }, () => `<circle cx="${f(between(r, 80, 880))}" cy="${f(between(r, 220, 660))}" r="${f(between(r, 2.5, 5))}" fill="#fff" opacity="0.7"/>`).join("");
  const body = `
    <rect width="${W}" height="${H}" fill="url(#soil)"/>
    ${soilSpecks(r, 0, 0, W, H, 900, ["#6b4a33", "#2e1c10", "#7a5a40", "#8a6a4c"])}
    ${grassBlades(r, 0, 0, W, 120, 260, ["#5fae3f", "#4f9a33"])}
    ${heads}
    ${drops}
    <rect width="${W}" height="${H}" fill="url(#sun)"/>`;
  return svg(body);
}

/* 14. Plantines de morrón en vasitos, listos para trasplantar. */
function pepperScene() {
  const r = rng(127);
  let cups = "";
  const spots = [[220, 470], [400, 450], [580, 470], [760, 450], [310, 610], [490, 600], [670, 610]];
  for (const [cx, cy] of spots) {
    let plant = `<path d="M${cx} ${cy - 40} Q ${cx - 6} ${cy - 110} ${cx + 4} ${cy - 160}" stroke="#4d8a2e" stroke-width="5" fill="none"/>`;
    for (let k = 0; k < 9; k++)
      plant += leaf(cx + between(r, -8, 8), cy - between(r, 70, 160), between(r, 44, 66), between(r, 16, 22), (k % 2 ? 1 : -1) * between(r, 30, 80), pick(r, ["#2f7a2a", "#3b8a33", "#2a6d25", "#46953c"]), "rgba(255,255,255,0.3)");
    cups += `${plant}<g filter="url(#shadow)"><path d="M${cx - 48} ${cy - 50} L${cx + 48} ${cy - 50} L${cx + 38} ${cy + 40} L${cx - 38} ${cy + 40} Z" fill="#f4f1ea"/><ellipse cx="${cx}" cy="${cy - 50}" rx="48" ry="10" fill="url(#soil)"/><path d="M${cx - 44} ${cy - 20} L${cx + 44} ${cy - 20}" stroke="#e1dccf" stroke-width="3"/></g>`;
  }
  const body = `
    <rect width="${W}" height="${H}" fill="#e9dcc6"/>
    <rect x="0" y="0" width="${W}" height="220" fill="#cfe6f5"/>
    <path d="M${W / 2} 0 V220 M0 110 H${W}" stroke="#ffffff" stroke-width="12"/>
    <rect x="0" y="210" width="${W}" height="${H - 210}" fill="#d8c3a0"/>
    ${woodPlanks(r, 0, 220, W, H - 220, 5, "#d1b48a")}
    ${cups}
    <g transform="translate(860 560) rotate(-10)" filter="url(#shadow)"><rect x="-6" y="-80" width="12" height="90" fill="#e5dcc4"/><rect x="-40" y="-122" width="80" height="46" rx="6" fill="#fbf8ef"/><path d="M-28 -104 h56 M-28 -92 h34" stroke="#d9534f" stroke-width="4"/></g>
    <path d="M0 0 L${W} ${H}" stroke="#fff6d8" stroke-opacity="0.18" stroke-width="180"/>`;
  return svg(body);
}

const scenes = {
  planter: planterScene,
  radishBox: radishBoxScene,
  radishHarvest: radishHarvestScene,
  seedTray: seedTrayScene,
  tomatoBed: tomatoBedScene,
  lawn: lawnScene,
  lemonTree: lemonTreeScene,
  compost: compostScene,
  basil: basilScene,
  parsley: parsleyScene,
  rosemary: rosemaryScene,
  cherryPot: cherryPotScene,
  lettuce: lettuceScene,
  pepper: pepperScene,
};

const out = {};
for (const [name, draw] of Object.entries(scenes)) {
  const source = Buffer.from(draw());
  const full = await sharp(source).flatten({ background: "#ffffff" }).webp({ quality: 80, effort: 6 }).toBuffer();
  const thumb = await sharp(source).resize(320, 240).flatten({ background: "#ffffff" }).webp({ quality: 72, effort: 6 }).toBuffer();
  out[name] = {
    width: W,
    height: H,
    blob: { $blob: full.toString("base64"), type: "image/webp" },
    thumb: { $blob: thumb.toString("base64"), type: "image/webp" },
  };
  console.log(`${name}: ${Math.round(full.length / 1024)} KB, miniatura ${Math.round(thumb.length / 1024)} KB`);
  // Para revisar los dibujos: PREVIEW_DIR=carpeta node scripts/demo-garden-photos.mjs
  if (process.env.PREVIEW_DIR) writeFileSync(join(process.env.PREVIEW_DIR, `${name}.webp`), full);
}
writeFileSync(OUT, JSON.stringify(out));
