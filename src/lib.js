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

export function footprintWord(chapter) {
  const letters = signLetters(chapter.sign.text);
  return footprints(chapter)
    .sort((a, b) => a.size - b.size)
    .map((f) => letters[f.n - 1])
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
    .map((p) => chapter.pastry.treats.find((t) => t.symbol === p.symbol && t.color === p.color)?.letter ?? '?')
    .join('');
}

// Letters under the numbered markers (12, 3, 6 and 9 o'clock) when the ring is turned `rotation` steps clockwise.
export function goatMarkers(ring, rotation) {
  const n = ring.length;
  const quarter = n / 4;
  return [0, 1, 2, 3].map((m) => ring[(((m * quarter - rotation) % n) + n) % n]).join('');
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
