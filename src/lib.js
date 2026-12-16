// Pure helpers shared by the game and the tests.

// FNV-1a, so answers in chapter1.json aren't readable at a glance.
export function hash(text) {
  let h = 0x811c9dc5;
  for (const ch of String(text).toUpperCase()) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export function checkAnswer(lock, guess) {
  return hash(guess) === lock.hash;
}

// Letters only, so "BIGFOOT HOODIES & GIFTS" counts B, I, G...
export function signLetters(text) {
  return text.toUpperCase().replace(/[^A-Z]/g, '');
}

// Each footprint names a letter on the sign: small number = line, big number = letter on that line (both 1-based, letters only).
export function signCell(chapter, col, row) {
  return signLetters(chapter.sign.rows[row - 1] ?? '')[col - 1] ?? '?';
}

export function footprintWord(chapter) {
  return footprints(chapter)
    .sort((a, b) => a.size - b.size)
    .map((f) => signCell(chapter, f.col, f.row))
    .join('');
}

export function footprints(chapter) {
  return chapter.scenes.flatMap((s) => s.hotspots.filter((h) => h.type === 'footprint'));
}

export function plates(chapter) {
  return chapter.scenes.flatMap((s) => s.hotspots.filter((h) => h.type === 'plate').map((h) => ({ ...h, scene: s.id })));
}

export function tunnelWord(chapter) {
  return plates(chapter)
    .sort((a, b) => a.n - b.n)
    .map((p) => {
      const treat = chapter.pastry.treats.find((t) => t.shape === p.shape);
      return treat ? treat.name.toUpperCase()[p.count - 1] : '?';
    })
    .join('');
}

// Letters next to the evenly spaced digit pins (clockwise from 12 o'clock) when the ring is turned `rotation` steps clockwise.
export function goatMarkers(ring, rotation, pins = 4) {
  const n = ring.length;
  const step = n / pins;
  return Array.from({ length: pins }, (_, m) => ring[(((m * step - rotation) % n) + n) % n]).join('');
}

// Reads a number with the goat's digit pins: each digit becomes the letter beside its pin, and a 0 is simply an O.
export function goatDecode(goat, rotation, digits) {
  const letters = goatMarkers(goat.ring, rotation, goat.pins.length);
  return [...String(digits)].map((d) => (goat.pins.includes(d) ? letters[goat.pins.indexOf(d)] : d === '0' ? 'O' : '?')).join('');
}

export function phoneNumber(phone, rings) {
  const digits = rings.map((r) => phone.labels[r - 1]).join('');
  return phone.dash ? `${digits.slice(0, phone.dash)}-${digits.slice(phone.dash)}` : digits;
}

export function semitoneRate(semitones) {
  return 2 ** (semitones / 12);
}

export function singers(chapter) {
  return chapter.scenes
    .flatMap((s) => s.hotspots.filter((h) => h.type === 'singer'))
    .sort((a, b) => a.n - b.n);
}

export const ROOM_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';

export function makeRoomCode(random = Math.random) {
  let code = '';
  for (let i = 0; i < 5; i++) code += ROOM_ALPHABET[Math.floor(random() * ROOM_ALPHABET.length)];
  return code;
}

export function cleanRoomCode(text) {
  return String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
}

// A row of toggles (falls channels, valve wheels), numbered from 1. Pressing one flips it plus anything in its `flips`;
// a `stuck` one won't move when pressed, though a linked neighbour can still drag it along.
export function startToggles(group) {
  return group.toggles.map((t) => !!t.startsOpen);
}

export function pressToggle(group, on, n) {
  const t = group.toggles[n - 1];
  if (!t) return { on: [...on], moved: [], stuck: false };
  if (t.stuck) return { on: [...on], moved: [], stuck: true };
  const moved = [n, ...(t.flips || [])];
  const next = [...on];
  for (const m of moved) next[m - 1] = !next[m - 1];
  return { on: next, moved, stuck: false };
}

export function toggleBits(on) {
  return on.map((b) => (b ? '1' : '0')).join('');
}

// Each generator runs if it was already running or a tube feeds it; fed while already running means overspeed.
export function generatorStatus(valves, open) {
  const status = valves.running.map(() => 'off');
  valves.running.forEach((r, i) => r && (status[i] = 'on'));
  open.forEach((isOpen, t) => {
    if (!isOpen) return;
    const g = valves.route[t] - 1;
    status[g] = valves.running[g] || status[g] !== 'off' ? 'over' : 'on';
  });
  return status;
}
