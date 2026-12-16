import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  checkAnswer,
  footprints,
  footprintWord,
  goatDecode,
  goatMarkers,
  phoneNumber,
  plates,
  signCell,
  singers,
  tunnelWord,
  startToggles,
  pressToggle,
  toggleBits,
  generatorStatus
} from '../src/lib.js';
import { storageKey, pickChapter } from '../src/state.js';

const root = new URL('../', import.meta.url);
const chapter = JSON.parse(readFileSync(new URL('src/chapter1.json', root), 'utf8'));
const sceneIds = new Set(chapter.scenes.map((s) => s.id));
const media = (path) => new URL(`public/media/${path}`, root);
const hotspots = chapter.scenes.flatMap((s) => s.hotspots);

// The caboose lock: the notebook's numbers strung together, multiplied first, then read off the upright goat.
function finalNumber() {
  const notes = chapter.numbers.map((n) => hotspots.find((h) => h.id === n.id).note);
  assert.deepEqual(notes, ['1998', '1715', 'x294']);
  return Number(notes[0]) + Number(notes[1]) * Number(notes[2].slice(1));
}

test('every lock opens with the word its clues spell', () => {
  assert.equal(finalNumber(), 506208);
  const answers = { p1: footprintWord(chapter), p3: tunnelWord(chapter), p4: goatDecode(chapter.goat, 0, finalNumber()) };
  assert.deepEqual(answers, { p1: 'FOREST', p3: 'IRON', p4: 'TOPMOM' });
  for (const [id, word] of Object.entries(answers)) {
    assert.ok(checkAnswer(chapter.locks[id], word), `${id} should open with ${word}`);
    assert.equal(word.length, chapter.locks[id].length, `${id} length`);
  }
});

test('only the upright goat reads TOPMOM, and adding left to right reads nothing', () => {
  const { ring, pins, start } = chapter.goat;
  const n = ring.length;
  assert.equal(n % pins.length, 0);
  assert.ok(!pins.includes('0'), '0 is read as O, not a pin');
  for (let r = 1; r < n; r++) assert.notEqual(goatDecode(chapter.goat, r, 506208), 'TOPMOM', `rotation ${r}`);
  assert.notEqual(((start % n) + n) % n, 0, 'goat starts knocked over');
  assert.match(goatDecode(chapter.goat, 0, (1998 + 1715) * 294), /\?/);
  assert.equal(goatMarkers(ring, 0, pins.length).length, pins.length);
});

test('the voicemail plus the four singers dial a 555-01xx number', () => {
  const { melody, clear } = chapter.phone;
  const list = singers(chapter);
  assert.deepEqual(list.map((s) => s.n), [4, 5, 6, 7]);
  assert.equal(clear + list.length, melody.length);
  assert.deepEqual(list.map((s) => s.ring), melody.slice(clear));
  assert.match(phoneNumber(chapter.phone, melody), /^555-01\d\d$/);
  for (const ring of melody) assert.ok(ring >= 1 && ring <= chapter.phone.radii.length);
});

test('footprint sizes are distinct and each points at a letter on the sign', () => {
  const fps = footprints(chapter);
  assert.equal(new Set(fps.map((f) => f.size)).size, fps.length);
  for (const f of fps) {
    assert.match(signCell(chapter, f.col, f.row), /[A-Z]/, `${f.id} letter`);
    // players might count the & or - marks on the plain photo, so those mustn't change the answer
    const withSymbols = chapter.sign.rows[f.row - 1].replace(/\s/g, '');
    assert.equal(withSymbols[f.col - 1], signCell(chapter, f.col, f.row), `${f.id} is ambiguous`);
  }
});

test('every plate matches exactly one treat, and its count fits the name', () => {
  const ps = plates(chapter);
  assert.equal(new Set(ps.map((p) => p.n)).size, ps.length);
  for (const p of ps) {
    const hits = chapter.pastry.treats.filter((t) => t.shape === p.shape);
    assert.equal(hits.length, 1, `${p.id} treat`);
    assert.ok(p.count <= hits[0].name.length, `${p.id} count`);
  }
  assert.ok(chapter.pastry.treats.filter((t) => !t.shape).length >= 4, 'decoy treats');
});

test('scenes link up and their media exists', () => {
  assert.ok(sceneIds.has(chapter.start));
  for (const s of chapter.scenes) {
    assert.ok(chapter.areas[s.area], `${s.id} area`);
    assert.ok(existsSync(media(`photos/${s.id}.jpg`)), `${s.id} photo`);
    for (const e of s.exits) {
      assert.ok(sceneIds.has(e.to), `${s.id} exit to ${e.to}`);
      if (e.lock) assert.ok(chapter.locks[e.lock], `${s.id} lock ${e.lock}`);
    }
    const ids = new Set();
    for (const h of s.hotspots) {
      assert.ok(!ids.has(h.id), `${s.id} duplicate hotspot ${h.id}`);
      ids.add(h.id);
      if (h.lock) assert.ok(chapter.locks[h.lock], `${h.id} lock`);
      if (h.sound) assert.ok(existsSync(media(`sounds/${h.sound}.m4a`)), `${h.id} sound`);
      if (h.type === 'look') assert.ok(h.text, `${s.id}/${h.id} text`);
    }
  }
  for (const p of chapter.puzzles) if (p.clip) assert.ok(existsSync(media(`clips/${p.clip}.mp4`)), `${p.id} clip`);
});

test('every scene can be reached from the start', () => {
  const seen = new Set([chapter.start]);
  const queue = [chapter.start];
  while (queue.length) {
    const id = queue.shift();
    for (const e of chapter.scenes.find((x) => x.id === id).exits) {
      if (!seen.has(e.to)) {
        seen.add(e.to);
        queue.push(e.to);
      }
    }
  }
  assert.deepEqual([...seen].sort(), [...sceneIds].sort());
});

// ---------- Chapter 2: Under Pressure ----------

const ch2 = JSON.parse(readFileSync(new URL('src/chapter2.json', root), 'utf8'));
const press = (group, presses) => presses.reduce((on, n) => pressToggle(group, on, n).on, startToggles(group));

test('toggle links: flips drag neighbours, stuck wheels refuse, leaks start open', () => {
  const group = { toggles: [{ flips: [2] }, { stuck: true }, { startsOpen: true }] };
  assert.deepEqual(startToggles(group), [false, false, true]);
  assert.deepEqual(pressToggle(group, [false, false, true], 1), { on: [true, true, true], moved: [1, 2], stuck: false });
  assert.deepEqual(pressToggle(group, [true, true, true], 2), { on: [true, true, true], moved: [], stuck: true });
  assert.deepEqual(pressToggle(group, [true, true, true], 3).on, [true, true, false]);
  assert.deepEqual(pressToggle(group, [true, true, true], 9).on, [true, true, true]);
});

const subsets = (n) => Array.from({ length: 1 << n }, (_, m) => Array.from({ length: n }, (_, i) => i + 1).filter((k) => m & (1 << (k - 1))));

test('the twelve falls splash their neighbours across pages; 1, 4, 6, 9, 12 is the only fix', () => {
  const falls = ch2.toggles.falls;
  assert.equal(toggleBits(startToggles(falls)), '000010000000');
  assert.deepEqual(pressToggle(falls, startToggles(falls), 4).moved, [4, 3, 5]);
  const wins = subsets(12).filter((ps) => checkAnswer(ch2.locks.falls, toggleBits(press(falls, ps))));
  assert.deepEqual(wins, [[1, 4, 6, 9, 12]]);
  // every photo has a part to play, and the links cross from one photo to the next
  const home = new Map(ch2.scenes.flatMap((s) => s.hotspots.filter((h) => h.type === 'channel').map((h) => [h.n, s.id])));
  assert.deepEqual([...home.keys()].sort((x, y) => x - y), Array.from({ length: 12 }, (_, i) => i + 1));
  assert.equal(new Set([1, 4, 6, 9, 12].map((n) => home.get(n))).size, 3);
  assert.notEqual(home.get(3), home.get(4));
  assert.notEqual(home.get(7), home.get(8));
});

test('the valve board: wheels 1, 4, 7, 8, 9 run the six on the log and nothing else does', () => {
  const valves = ch2.toggles.valves;
  assert.deepEqual(generatorStatus(valves, startToggles(valves)), ['off', 'off', 'off', 'off', 'on', 'on', 'on', 'off']);
  assert.equal(pressToggle(valves, startToggles(valves), 6).stuck, true);
  const code = (open) => generatorStatus(valves, open).map((g) => ({ off: '0', on: '1', over: '2' })[g]).join('');
  const open = press(valves, [1, 4, 7, 8, 9]);
  assert.equal(toggleBits(open), '1001001001');
  assert.equal(code(open), '11101101');
  assert.ok(checkAnswer(ch2.locks.valves, code(open)));
  const wins = subsets(10).filter((ps) => !ps.includes(6) && checkAnswer(ch2.locks.valves, code(press(valves, ps))));
  assert.deepEqual(wins, [[1, 4, 7, 8, 9]]);
  // the other valid wiring, tubes 1, 3, 4 and 6, would work if wheel 6 weren't rusted
  assert.equal(code([1, 3, 4, 6].reduce((o, t) => ((o[t - 1] = true), o), Array(10).fill(false))), '11101101');
  // two feeds at once overspeed a generator
  assert.equal(generatorStatus(valves, [false, true, false, false, false, false, true, false, false, false])[0], 'over');
});

test('the blueprint pipes and shift-log pages agree with the forking valve routing', () => {
  const { route, generators } = ch2.toggles.valves;
  const edges = route.flatMap((gs, i) => gs.map((g) => [i + 1, g]));
  assert.deepEqual(ch2.blueprint.pipes.map((p) => [p.from, p.to]), edges);
  assert.equal(ch2.blueprint.tubes.length, route.length);
  assert.equal(ch2.blueprint.gens.length, generators);
  assert.ok(route.some((gs) => gs.length > 1), 'a tube forks');
  const fed = edges.map(([, g]) => g);
  assert.ok(fed.some((g, i) => fed.indexOf(g) !== i), 'two tubes merge');
  const pages = ch2.scenes.flatMap((s) => s.hotspots).filter((h) => h.page).map((h) => h.page).sort();
  assert.deepEqual(pages, ['G1', 'G2', 'G3', 'G5', 'G6', 'G8']);
  const tubes = ch2.scenes.find((s) => s.id === 'dam-spillway').hotspots.filter((h) => h.type === 'valve');
  assert.deepEqual(tubes.map((h) => h.n), Array.from({ length: route.length }, (_, i) => i + 1));
  for (const h of tubes) assert.equal(h.poly.length, 4, `tube ${h.n} outline`);
});

test('chapter 2 scenes link up, have media and hints, and are all reachable', () => {
  const ids = new Set(ch2.scenes.map((s) => s.id));
  const seen = new Set([ch2.start]);
  const queue = [ch2.start];
  while (queue.length) {
    const id = queue.shift();
    for (const e of ch2.scenes.find((x) => x.id === id).exits) {
      assert.ok(ids.has(e.to), `exit to ${e.to}`);
      if (e.lock) assert.ok(e.lockText && ch2.puzzles.some((p) => p.id === e.lock), `${e.to} lock`);
      if (!seen.has(e.to)) {
        seen.add(e.to);
        queue.push(e.to);
      }
    }
  }
  assert.deepEqual([...seen].sort(), [...ids].sort());
  for (const s of ch2.scenes) {
    assert.ok(ch2.areas[s.area], `${s.id} area`);
    assert.ok(existsSync(media(`photos/${s.id}.jpg`)), `${s.id} photo`);
    for (const h of s.hotspots) if (h.type === 'look') assert.ok(h.text, `${s.id}/${h.id} text`);
  }
  for (const p of ch2.puzzles) assert.equal(p.hints.length, 3, `${p.id} hints`);
});

test('each chapter keeps its own save, and the URL picks the chapter', () => {
  assert.equal(storageKey(chapter), 'power-trip:v2');
  assert.equal(storageKey(ch2), 'power-trip:chapter2:v1');
  assert.equal(pickChapter('2', 2), 2);
  assert.equal(pickChapter('9', 2), 1);
  assert.equal(pickChapter(null, 2), 1);
});
