import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { checkAnswer, footprints, footprintWord, goatMarkers, plates, singers, tunnelWord } from '../src/lib.js';

const root = new URL('../', import.meta.url);
const chapter = JSON.parse(readFileSync(new URL('src/chapter1.json', root), 'utf8'));
const sceneIds = new Set(chapter.scenes.map((s) => s.id));
const media = (path) => new URL(`public/media/${path}`, root);

test('every lock opens with the word its clues spell', () => {
  const goatWord = goatMarkers(chapter.goat.ring, 0);
  assert.equal(goatWord, 'GOAT');
  const p3 = tunnelWord(chapter);
  const answers = { p1: footprintWord(chapter), p3, p4: p3 + goatWord };
  for (const [id, word] of Object.entries(answers)) {
    assert.ok(checkAnswer(chapter.locks[id], word), `${id} should open with ${word}`);
    assert.equal(word.length, chapter.locks[id].length, `${id} length`);
  }
});

test('the goat spells GOAT only when he is upright', () => {
  const n = chapter.goat.ring.length;
  assert.equal(n % 4, 0);
  for (let r = 1; r < n; r++) assert.notEqual(goatMarkers(chapter.goat.ring, r), 'GOAT', `rotation ${r}`);
  assert.notEqual(((chapter.goat.start % n) + n) % n, 0, 'goat starts knocked over');
});

test('the six singers give the phone melody', () => {
  const list = singers(chapter);
  assert.deepEqual(list.map((s) => s.n), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(list.map((s) => s.ring), chapter.phone.melody);
  for (const ring of chapter.phone.melody) assert.ok(ring >= 1 && ring <= chapter.phone.radii.length);
});

test('footprint sizes are distinct and point inside the sign', () => {
  const fps = footprints(chapter);
  assert.equal(new Set(fps.map((f) => f.size)).size, fps.length);
  const letters = chapter.sign.text.replace(/[^A-Za-z]/g, '').length;
  for (const f of fps) assert.ok(f.n >= 1 && f.n <= letters, `${f.id} number`);
});

test('every plate matches exactly one pastry sticker', () => {
  const ps = plates(chapter);
  assert.equal(new Set(ps.map((p) => p.n)).size, ps.length);
  for (const p of ps) {
    const hits = chapter.pastry.treats.filter((t) => t.symbol === p.symbol && t.color === p.color);
    assert.equal(hits.length, 1, `${p.id} sticker`);
  }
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
    for (const h of s.hotspots) {
      if (h.lock) assert.ok(chapter.locks[h.lock], `${h.id} lock`);
      if (h.sound) assert.ok(existsSync(media(`sounds/${h.sound}.m4a`)), `${h.id} sound`);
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
