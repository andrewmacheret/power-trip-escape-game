// SVG drawings layered over the photos: footprints, stickers, plates, the lockbox and the gate.

export const SVG_NS = 'http://www.w3.org/2000/svg';

export function svgEl(tag, attrs = {}, html = '') {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (html) el.innerHTML = html;
  return el;
}

// A Bigfoot footprint, 60 wide and 100 tall, painted with a big column number and a small row number.
export function footprintShape(col, row, color = '#3a2414', paint = '#ffe9b0') {
  const toes = [
    [11, 15, 6],
    [21, 8, 6.5],
    [32, 5, 6.5],
    [43, 8, 5.5],
    [51, 15, 4.5]
  ]
    .map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 1.15}"/>`)
    .join('');
  return `<g fill="${color}">${toes}<path d="M30 99C15 99 9 86 11 72C13 58 6 48 9 36C11 26 19 21 31 21C43 21 51 27 51 39C51 51 47 60 49 73C51 87 45 99 30 99Z"/></g>
<text x="30" y="70" text-anchor="middle" font-family="'Trebuchet MS', Verdana, sans-serif" font-weight="700" fill="${paint}" style="font-variant-numeric: lining-nums"><tspan font-size="${String(col).length > 1 ? 21 : 25}">${col}</tspan><tspan font-size="15" dx="1">${row}</tspan></text>`;
}

export function footprintSVG(col, row, height) {
  return `<svg class="footprint-svg" viewBox="0 0 60 100" width="${height * 0.6}" height="${height}" aria-label="Footprint with a big ${col} and a small ${row}">${footprintShape(col, row)}</svg>`;
}

function starPoints(outer = 0.95, inner = 0.4) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(r * Math.cos(a)).toFixed(3)},${(r * Math.sin(a) + 0.05).toFixed(3)}`);
  }
  return pts.join(' ');
}

const SHAPES = {
  circle: '<circle r="0.78"/>',
  triangle: '<polygon points="0,-0.85 0.9,0.72 -0.9,0.72"/>',
  star: `<polygon points="${starPoints()}"/>`,
  moon: '<path d="M0.35 -0.8A0.85 0.85 0 1 0 0.35 0.8A0.9 0.9 0 0 1 0.35 -0.8Z"/>',
  crescent: '<path d="M0.35 -0.8A0.85 0.85 0 1 0 0.35 0.8A0.9 0.9 0 0 1 0.35 -0.8Z"/>',
  diamond: '<polygon points="0,-0.92 0.65,0 0,0.92 -0.65,0"/>',
  heart: '<path d="M0 0.8C-0.9 0.1 -0.95 -0.7 -0.42 -0.76C-0.16 -0.79 0 -0.58 0 -0.42C0 -0.58 0.16 -0.79 0.42 -0.76C0.95 -0.7 0.9 0.1 0 0.8Z"/>'
};

// A sticker shape in a -1..1 box.
export function symbolShape(symbol, color) {
  return `<g fill="${color}" stroke="rgba(0,0,0,0.35)" stroke-width="0.06">${SHAPES[symbol] || SHAPES.circle}</g>`;
}

export function symbolSVG(symbol, color, size = 28, label = '') {
  return `<svg class="symbol-svg" viewBox="-1 -1 2 2" width="${size}" height="${size}" role="img" aria-label="${label || `${symbol}`}">${symbolShape(symbol, color)}</svg>`;
}

// Where `count` shapes sit on a plate's 80x56 panel: one row for up to 4, two rows above that.
function plateSlots(count) {
  const rows = count > 4 ? 2 : 1;
  const perRow = Math.ceil(count / rows);
  const size = rows > 1 ? 8 : Math.min(15, 34 / perRow + 2);
  const slots = [];
  for (let i = 0; i < count; i++) {
    const r = Math.floor(i / perRow);
    const inRow = Math.min(perRow, count - r * perRow);
    const gap = 72 / inRow;
    slots.push({ x: 4 + gap * (i % perRow) + gap / 2, y: rows > 1 ? 58 + r * 22 : 69, size });
  }
  return slots;
}

// A tunnel number plate, 80 wide and 96 tall, with `count` shapes painted on a panel under it.
export function plateShape(n, shape, count, color) {
  const shapes = plateSlots(count)
    .map((s) => `<g transform="translate(${s.x.toFixed(1)} ${s.y}) scale(${s.size})">${symbolShape(shape, color)}</g>`)
    .join('');
  return `<rect x="4" y="2" width="72" height="34" rx="5" fill="#f4efe1" stroke="#1d2a3a" stroke-width="4"/>
<text x="40" y="27" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="20" fill="#1d2a3a">No. ${n}</text>
<rect x="1" y="44" width="78" height="50" rx="6" fill="rgba(20,22,24,0.72)" stroke="#1d2a3a" stroke-width="2"/>
${shapes}`;
}

// The Northwest Forest Pass lockbox, 100 wide and 150 tall.
export function lockboxShape(open) {
  return `<rect x="46" y="0" width="8" height="150" fill="#5b4632"/>
<rect x="6" y="30" width="88" height="70" rx="6" fill="#2f5d3a" stroke="#18331f" stroke-width="4"/>
<text x="50" y="52" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="800" font-size="12" fill="#f2e6b5">NORTHWEST</text>
<text x="50" y="66" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="800" font-size="12" fill="#f2e6b5">FOREST PASS</text>
${
  open
    ? '<rect x="18" y="74" width="64" height="20" rx="3" fill="#18331f"/><text x="50" y="88" text-anchor="middle" font-size="12" fill="#9fe59f" font-family="system-ui">OPEN</text>'
    : '<path d="M42 84v-8a8 8 0 0 1 16 0v8" fill="none" stroke="#c9c9c9" stroke-width="4"/><rect x="38" y="82" width="24" height="16" rx="3" fill="#d4a72c"/>'
}`;
}

// An iron gate across the tunnel exit, drawn in a 100x100 box that's stretched over the opening.
export function gateShape() {
  let bars = '';
  for (let x = 6; x <= 94; x += 11) bars += `<rect x="${x - 1.6}" y="0" width="3.2" height="100" fill="#2b2b2b" stroke="#111" stroke-width="0.6"/>`;
  return `${bars}<rect x="0" y="10" width="100" height="4" fill="#333"/><rect x="0" y="86" width="100" height="4" fill="#333"/>
<rect x="44" y="47" width="12" height="11" rx="1.5" fill="#b8860b" stroke="#5a4205" stroke-width="0.8"/>
<path d="M46.5 47v-4a3.5 3.5 0 0 1 7 0v4" fill="none" stroke="#888" stroke-width="1.4"/>`;
}

// A small target for the singers' speech bubbles, with one ring lit.
export function miniTargetSVG(ringCount, lit, size = 64) {
  let rings = '';
  for (let r = ringCount; r >= 1; r--) {
    const radius = (r / ringCount) * 0.95;
    const on = r === lit;
    rings += `<circle r="${radius}" fill="${on ? '#facc15' : r % 2 ? '#3b4a55' : '#26323a'}" stroke="#0b0d0c" stroke-width="0.02"/>`;
  }
  return `<svg viewBox="-1 -1 2 2" width="${size}" height="${size}" role="img" aria-label="Ring ${lit} lit">${rings}</svg>`;
}
