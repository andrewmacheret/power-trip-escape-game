import chapter1 from './chapter1.json';
import chapter2 from './chapter2.json';
import { checkAnswer, footprints, plates, singers, goatMarkers, phoneNumber, makeRoomCode, cleanRoomCode } from './lib.js';
import * as audio from './audio.js';
import { loadState, saveState, clearState, freshState, pickChapter, rememberChapter, chapterEnded } from './state.js';
import { createChapter2 } from './chapter2.js';
import {
  svgEl,
  footprintShape,
  footprintSVG,
  symbolSVG,
  plateShape,
  lockboxShape,
  gateShape,
  miniTargetSVG
} from './draw.js';
import { createMultiplayer } from './multiplayer.js';

const BASE = import.meta.env.BASE_URL;
const media = (path) => `${BASE}media/${path}`;
const params = new URLSearchParams(location.search);
const DEV = params.has('dev');

const CHAPTERS = [chapter1, chapter2];
const CH = pickChapter(params.get('chapter'), CHAPTERS.length);
const chapter = CHAPTERS[CH - 1];
rememberChapter(CH);
const FINAL = chapter.puzzles.at(-1).id;

const scenes = new Map(chapter.scenes.map((s) => [s.id, s]));
const puzzles = new Map(chapter.puzzles.map((p) => [p.id, p]));
const allFootprints = footprints(chapter);
const allPlates = plates(chapter);
const allSingers = singers(chapter);
const allNumbers = chapter.scenes.flatMap((s) => s.hotspots.filter((h) => h.type === 'number'));
const RING_COUNT = chapter.phone?.radii.length ?? 0;
const PHONE_SCENE = chapter.phone?.scene;

let state = loadState(chapter);
if (!scenes.has(state.scene)) state.scene = chapter.start;
audio.setMusic(state.music !== false);

const $ = (id) => document.getElementById(id);
const els = {
  game: $('game'),
  scene: $('scene'),
  caption: $('caption'),
  panel: $('scene-panel'),
  inventory: $('inventory'),
  drawer: $('drawer'),
  drawerBody: $('drawer-body'),
  drawerTab: $('drawer-tab'),
  toasts: $('toasts'),
  modal: $('modal'),
  dev: $('dev')
};

const mp = createMultiplayer({ onChange: onPlayers, chapter: chapter.id });

// chapter-specific mechanics beyond Chapter 1's engine
const hooks =
  CH === 2
    ? createChapter2({
        chapter,
        get state() {
          return state;
        },
        el: (...a) => el(...a),
        esc: (...a) => esc(...a),
        button: (...a) => button(...a),
        caption: (...a) => caption(...a),
        toast: (...a) => toast(...a),
        commit: (...a) => commit(...a),
        solve: (...a) => solve(...a),
        renderScene: () => renderScene(),
        renderScenePanel: () => renderScenePanel(),
        openModal: (...a) => openModal(...a),
        closeModal: (...a) => closeModal(...a),
        media: (...a) => media(...a),
        markFound: (...a) => markFound(...a),
        addItem: (...a) => addItem(...a),
        has: (...a) => has(...a),
        svgEl: (...a) => svgEl(...a),
        pct: (...a) => pct(...a),
        powerMap: (...a) => powerMap(...a),
        switchChapter: (...a) => switchChapter(...a)
      })
    : null;

let dial = [];
let modalKind = '';
let modalRefresh = null;
const lockDrafts = {};

// ---------- small helpers ----------

function esc(text) {
  return String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function el(tag, className = '', html = '') {
  const node = document.createElement(tag);
  if (tag === 'video') {
    // let Mom's videos be heard over the music
    node.addEventListener('play', () => audio.holdMusic(true));
    node.addEventListener('pause', () => audio.holdMusic(false));
    node.addEventListener('ended', () => audio.holdMusic(false));
  }
  if (className) node.className = className;
  if (html) node.innerHTML = html;
  return node;
}

function button(label, onClick, className = 'control small') {
  const b = el('button', className, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

const has = (item) => state.items.includes(item);

function addItem(item) {
  if (!has(item)) state.items.push(item);
}

function markFound(id) {
  if (!state.found[id]) state.found[id] = Date.now();
}

function foundCount(list) {
  return list.filter((h) => state.found[h.id]).length;
}

function summary() {
  const s = scenes.get(state.scene);
  return {
    name: state.name || 'Someone',
    area: chapter.areas[s.area],
    solved: { ...state.solved },
    counts: hooks
      ? hooks.counts()
      : { p1: foundCount(allFootprints), p2: foundCount(allSingers), p3: foundCount(allPlates), p4: foundCount(allNumbers) },
    ended: !!state.ended
  };
}

function commit() {
  saveState(state);
  mp.update(summary());
  renderInventory();
  renderDrawer();
  renderDev();
}

function caption(text, kind = '') {
  const s = scenes.get(state.scene);
  els.caption.className = `caption ${kind}`;
  els.caption.innerHTML = `<strong>${esc(s.title)}.</strong> ${esc(text)}`;
}

function toast(text) {
  const t = el('div', 'toast', esc(text));
  els.toasts.append(t);
  setTimeout(() => t.classList.add('leaving'), 4200);
  setTimeout(() => t.remove(), 4800);
}

// ---------- scenes ----------

const ARROWS = { up: '↑', down: '↓', left: '←', right: '→' };

function go(to) {
  if (!scenes.has(to)) return;
  const first = !state.visited.includes(to);
  state.scene = to;
  if (first) state.visited.push(to);
  dial = [];
  commit();
  renderScene();
  const s = scenes.get(to);
  caption(sceneText(s));
  preloadNeighbors(s);
}

function sceneText(s) {
  if (s.dark && !has('flashlight')) return s.darkText;
  if (s.after && state.solved[s.after.puzzle]) return s.after.text;
  return s.text;
}

function preloadNeighbors(s) {
  for (const e of s.exits) {
    const img = new Image();
    img.src = media(`photos/${e.to}.jpg`);
  }
}

function pct(v, total) {
  return (v / 100) * total;
}

function renderScene() {
  const s = scenes.get(state.scene);
  const sc = els.scene;
  sc.replaceChildren();
  sc.style.setProperty('--ar', s.w / s.h);
  sc.dataset.scene = s.id;
  const dark = !!s.dark;
  const lit = dark && has('flashlight');
  sc.classList.toggle('is-dark', dark);
  sc.classList.toggle('is-lit', lit);

  const img = new Image();
  img.className = 'photo';
  img.src = media(`photos/${s.id}.jpg`);
  img.alt = s.title;
  img.draggable = false;
  sc.append(img);

  for (const b of s.blur || []) {
    const blur = el('div', 'blur');
    Object.assign(blur.style, { left: `${b.x}%`, top: `${b.y}%`, width: `${b.w}%`, height: `${b.h}%` });
    sc.append(blur);
  }

  const svg = svgEl('svg', { viewBox: `0 0 ${s.w} ${s.h}`, class: 'marks' });
  for (const h of s.hotspots) {
    const g = renderHotspot(s, h);
    if (g) svg.append(g);
  }
  if (s.id === PHONE_SCENE) renderPhone(s, svg);
  sc.append(svg);
  hooks?.decorate(s, sc, svg);

  if (dark) {
    sc.append(el('div', 'darkness'));
    setupBeam(sc);
  } else {
    sc.onpointermove = null;
  }

  for (const e of s.exits) sc.append(exitButton(e));
  fitExits();
  renderScenePanel();
}

// keep exit buttons fully inside the photo on narrow screens
function fitExits() {
  const r = els.scene.getBoundingClientRect();
  if (!r.width) return;
  for (const b of els.scene.querySelectorAll('.exit')) {
    b.style.marginLeft = '0px';
    const e = b.getBoundingClientRect();
    const pad = 4;
    let shift = 0;
    if (e.left < r.left + pad) shift = r.left + pad - e.left;
    else if (e.right > r.right - pad) shift = r.right - pad - e.right;
    b.style.marginLeft = `${shift}px`;
  }
}

new ResizeObserver(() => fitExits()).observe(els.scene);

function setupBeam(sc) {
  const place = (x, y) => {
    const r = sc.getBoundingClientRect();
    sc.style.setProperty('--bx', `${x - r.left}px`);
    sc.style.setProperty('--by', `${y - r.top}px`);
    sc.style.setProperty('--br', `${Math.max(70, r.width * 0.13)}px`);
  };
  const r = sc.getBoundingClientRect();
  place(r.left + r.width / 2, r.top + r.height / 2);
  sc.onpointermove = (e) => place(e.clientX, e.clientY);
  sc.onpointerdown = (e) => place(e.clientX, e.clientY);
}

function hitRect(s, h) {
  if (h.poly) {
    return svgEl('polygon', { class: 'hit', points: h.poly.map(([x, y]) => `${pct(x, s.w)},${pct(y, s.h)}`).join(' ') });
  }
  return svgEl('rect', {
    class: 'hit',
    x: pct(h.x, s.w),
    y: pct(h.y, s.h),
    width: pct(h.w, s.w),
    height: pct(h.h, s.h),
    rx: s.w * 0.008
  });
}

function renderHotspot(s, h) {
  const x = pct(h.x, s.w);
  const y = pct(h.y, s.h);
  let g;
  if (h.type === 'footprint') {
    if (state.found[h.id]) return null;
    const k = (s.h * 0.075 * h.size) / 100;
    g = svgEl(
      'g',
      { class: 'hot footprint', transform: `translate(${x} ${y}) rotate(${h.rot || 0}) scale(${k}) translate(-30 -60)` },
      `<rect x="-12" y="-12" width="84" height="124" fill="transparent"/>${footprintShape(h.col, h.row)}`
    );
    g.addEventListener('click', () => collectFootprint(h));
  } else if (h.type === 'plate') {
    const k = (s.w * 0.06 * (h.size || 1)) / 80;
    g = svgEl(
      'g',
      { class: 'hot plate', transform: `translate(${x} ${y}) scale(${k}) translate(-40 -48)` },
      plateShape(h.n, h.shape, h.count, chapter.symbols[h.color])
    );
    g.addEventListener('click', () => readPlate(s, h));
  } else {
    g = svgEl('g', { class: `hot ${h.type}${h.type === 'closeup' && !state.found[h.id] ? ' fresh' : ''}`, 'data-id': h.id });
    const w = pct(h.w, s.w);
    const hh = pct(h.h, s.h);
    if (h.draw === 'lockbox') {
      g.append(svgEl('g', { class: 'drawing', transform: `translate(${x} ${y}) scale(${w / 100})` }, lockboxShape(!!state.solved[h.lock])));
    }
    if (h.draw === 'gate' && !state.solved[h.lock]) {
      g.append(svgEl('g', { class: 'drawing', transform: `translate(${x} ${y}) scale(${w / 100} ${hh / 100})` }, gateShape()));
    }
    g.append(hitRect(s, h));
    g.addEventListener('click', (ev) => activate(s, h, ev));
  }
  g.setAttribute('role', 'button');
  g.setAttribute('aria-label', h.type === 'footprint' ? 'Something on the ground' : h.id);
  // touch has no hover, so flash the highlight briefly on tap
  g.addEventListener('pointerdown', () => {
    g.classList.add('tapped');
    setTimeout(() => g.classList.remove('tapped'), 650);
  });
  return g;
}

function exitButton(e) {
  const locked = e.lock && !state.solved[e.lock];
  const b = el(
    'button',
    `exit exit-${e.dir}${locked ? ' locked' : ''}`,
    `<span class="arrow" aria-hidden="true">${ARROWS[e.dir]}</span><span class="exit-label">${locked ? '🔒 ' : ''}${esc(e.label)}</span>`
  );
  b.type = 'button';
  b.dataset.dir = e.dir;
  b.dataset.to = e.to;
  b.style.left = `${e.x}%`;
  b.style.top = `${e.y}%`;
  b.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (e.lock && !state.solved[e.lock]) {
      if (!chapter.locks?.[e.lock]?.length) {
        audio.click(false);
        return caption(e.lockText || "It's locked.", 'bad');
      }
      return openLock(e.lock);
    }
    if (e.needs && !has(e.needs)) return caption("You don't feel like you can make light of a dark situation.");
    go(e.to);
  });
  return b;
}

function floatNote(ev) {
  const r = els.scene.getBoundingClientRect();
  const n = el('div', 'float-note', '♪');
  n.style.left = `${ev.clientX - r.left}px`;
  n.style.top = `${ev.clientY - r.top}px`;
  els.scene.append(n);
  setTimeout(() => n.remove(), 1400);
}

function activate(s, h, ev) {
  audio.unlock();
  if (s.dark && !has('flashlight') && h.type !== 'lock') return caption("Too dark to see. You need a light. No bright ideas.");
  switch (h.type) {
    case 'look':
      caption(h.text);
      break;
    case 'number': {
      const first = !state.found[h.id];
      markFound(h.id);
      addItem('notebook');
      commit();
      if (first) audio.sparkle();
      caption(first ? h.text : `${h.text.split(' You jot')[0]} It's already in your notebook.`, first ? 'good' : '');
      break;
    }
    case 'closeup':
      addItem(h.item);
      markFound(h.id);
      commit();
      caption(h.text);
      els.scene.querySelector(`[data-id="${h.id}"]`)?.classList.remove('fresh');
      openCloseup(h.closeup);
      break;
    case 'sing':
      audio.mom(h.pitch === 'random' ? audio.randomPitch() : h.pitch, h.sound);
      floatNote(ev);
      caption(h.text);
      break;
    case 'chimes':
      audio.chime();
      floatNote(ev);
      caption(h.text);
      break;
    case 'singer':
      sing(s, h, ev);
      break;
    case 'voicemail':
      addItem('voicemail');
      markFound(h.id);
      commit();
      playVoicemail(h.text);
      renderScenePanel();
      break;
    case 'lock':
      if (state.solved[h.lock]) {
        if (h.lock === 'p4') return finale();
        caption("Unlocked. Open-and-shut case.");
      } else {
        openLock(h.lock);
      }
      break;
    case 'goat':
      openGoat();
      break;
    default:
      hooks?.activate(s, h, ev);
      break;
  }
}

function collectFootprint(h) {
  audio.unlock();
  markFound(h.id);
  commit();
  renderScene();
  audio.sparkle();
  const n = foundCount(allFootprints);
  caption(`A Bigfoot footprint: a big ${h.col} and a small ${h.row}. Toe-tally yours. (${n} of ${allFootprints.length})`, 'good');
}

function readPlate(s, h) {
  if (s.dark && !has('flashlight')) return;
  audio.unlock();
  if (!state.found[h.id]) {
    markFound(h.id);
    addItem('notebook');
    commit();
    audio.sparkle();
  }
  const shape = h.count === 1 ? h.shape : `${h.shape}s`;
  caption(`Tunnel No. ${h.n}, with ${h.count} ${h.color} ${shape} painted under it. Sketched in your notebook. Plate-nly a clue.`, 'good');
}

function sing(s, h, ev) {
  audio.mom(chapter.phone.pitches[h.ring - 1]);
  floatNote(ev);
  const first = !state.found[h.id];
  markFound(h.id);
  addItem('notebook');
  commit();
  caption(`${h.text}${first ? ' You jot it in your notebook.' : ''}`);
  els.scene.querySelectorAll('.bubble').forEach((b) => b.remove());
  const bubble = el(
    'div',
    'bubble',
    `<strong>#${h.n}</strong>${miniTargetSVG(RING_COUNT, h.ring, 54)}`
  );
  bubble.style.left = `${h.x + h.w / 2}%`;
  bubble.style.top = `${Math.max(h.y, 14)}%`;
  els.scene.append(bubble);
  setTimeout(() => bubble.remove(), 5000);
}

// Mom sings the first `clear` notes; the rest are lost in static.
function playVoicemail(intro = '') {
  const { melody, rhythm, pitches, clear } = chapter.phone;
  audio.unlock().then(() => {
    const start = audio.ring() + 0.3;
    audio.duck(rhythm[rhythm.length - 1] + 3.5);
    melody.forEach((ring, i) => {
      if (i < clear) audio.mom(pitches[ring - 1], 'mom-2', start + rhythm[i]);
      else audio.staticBurst(start + rhythm[i], 0.42);
    });
  });
  caption(`${intro ? `${intro} ` : ''}"Mom, Mom, Mom..." then static. ${melody.length - clear} notes are missing. Maybe somebody on the trail picked them up. Sound advice.`);
}

// ---------- the "CALL UR MOM" phone ----------

function renderPhone(s, svg) {
  const { center, radii } = chapter.phone;
  const cx = pct(center[0], s.w);
  const cy = pct(center[1], s.h);
  const g = svgEl('g', { class: 'phone' });
  for (let k = RING_COUNT; k >= 1; k--) {
    const inner = k === 1 ? 0 : radii[k - 2];
    const outer = radii[k - 1];
    const ring =
      k === 1
        ? svgEl('circle', { cx, cy, r: outer, class: 'ring-btn center' })
        : svgEl('circle', { cx, cy, r: (inner + outer) / 2, 'stroke-width': outer - inner, class: 'ring-btn' });
    ring.dataset.ring = k;
    ring.setAttribute('role', 'button');
    ring.setAttribute('aria-label', `Ring ${k}`);
    ring.addEventListener('click', (ev) => pressRing(k, ring, ev));
    g.append(ring);
  }
  // ring numbers along a ray to the lower left
  const angle = (200 * Math.PI) / 180;
  for (let k = 1; k <= RING_COUNT; k++) {
    const inner = k === 1 ? 0 : radii[k - 2];
    const mid = k === 1 ? radii[0] * 0.55 : (inner + radii[k - 1]) / 2;
    const lx = cx + mid * Math.cos(angle);
    const ly = cy - mid * Math.sin(angle);
    g.append(svgEl('circle', { cx: lx, cy: ly, r: 22, class: 'ring-num-bg' }));
    g.append(svgEl('text', { x: lx, y: ly + 9, class: 'ring-num', 'text-anchor': 'middle' }, chapter.phone.labels[k - 1]));
  }
  svg.append(g);
}

function pressRing(k, ring, ev) {
  audio.mom(chapter.phone.pitches[k - 1]);
  floatNote(ev);
  ring.classList.remove('flash');
  void ring.getBBox();
  ring.classList.add('flash');
  const digit = chapter.phone.labels[k - 1];
  if (state.solved.p2) return caption(`${digit}: "Mom!" Already called, but it still sings. Ring-a-ding-ding.`);
  const melody = chapter.phone.melody;
  if (dial.length >= melody.length) return;
  dial.push(k);
  renderScenePanel();
  caption(`Dialing ${phoneNumber(chapter.phone, dial)}`);
  if (dial.length === melody.length) {
    const ok = dial.every((v, i) => v === melody[i]);
    setTimeout(() => {
      if (ok) {
        const t = audio.ring();
        caption('Ring... ring... it\'s the Mom-ent of truth...');
        setTimeout(() => solve('p2'), t * 1000 + 400);
      } else {
        audio.beep();
        caption("No answer. That doesn't ring true. Replay her voicemail and try again.", 'bad');
        dial = [];
        renderScenePanel();
      }
    }, 600);
  }
}

function renderScenePanel() {
  const s = scenes.get(state.scene);
  const p = els.panel;
  p.replaceChildren();
  if (s.id === PHONE_SCENE && !state.solved.p2) {
    const { melody, labels, dash } = chapter.phone;
    const slots = melody
      .map((_, i) => `${i === dash ? '<span class="dash">-</span>' : ''}<span class="slot${dial[i] ? ' on' : ''}">${dial[i] ? labels[dial[i] - 1] : '·'}</span>`)
      .join('');
    p.append(el('span', 'dialer', `📞 <span class="slots">${slots}</span>`));
    p.append(button('Hang up', () => {
      dial = [];
      renderScenePanel();
      caption('Click. Start over. No hang-ups.');
    }));
  }
  if (has('voicemail') && (s.id === PHONE_SCENE || s.id === 'trail-trestle') && !state.solved.p2) {
    p.append(button('▶ Voicemail', () => playVoicemail()));
  }
  hooks?.panel(s, p);
}

// ---------- puzzles ----------

function solve(pid, { quiet = false } = {}) {
  if (state.solved[pid]) return;
  state.solved[pid] = true;
  if (!hooks && pid === 'p1') addItem('pass');
  if (!hooks && pid === 'p2') addItem('flashlight');
  commit();
  renderScene();
  const p = puzzles.get(pid);
  caption(p.solvedText, 'good');
  if (quiet) return;
  audio.sparkle();
  if (pid === FINAL) return hooks ? hooks.onSolve(pid, finale) : finale();
  hooks?.onSolve(pid);
  if (p.clip) playClip(p.clip, p.clipTitle, p.solvedText);
}

function currentPuzzle() {
  return chapter.puzzles.find((p) => !state.solved[p.id]);
}

// ---------- modals ----------

function openModal(kind, content, { wide = false, onClose } = {}) {
  const m = els.modal;
  if (m.open) m.close();
  m.replaceChildren();
  m.className = `modal modal-${kind}${wide ? ' wide' : ''}`;
  const close = button('✕', () => m.close(), 'control small round close');
  close.setAttribute('aria-label', 'Close');
  m.append(close, content);
  modalKind = kind;
  modalRefresh = null;
  m.onclose = () => {
    // a close event from the previous dialog can arrive after this one opened
    if (m.open) return;
    m.querySelectorAll('video').forEach((v) => v.pause());
    modalKind = '';
    modalRefresh = null;
    onClose?.();
  };
  m.showModal();
  return m;
}

function closeModal() {
  if (els.modal.open) els.modal.close();
}

els.modal.addEventListener('click', (e) => {
  if (e.target === els.modal) closeModal();
});

function playClip(name, title, text = '') {
  const box = el('div', 'clip');
  box.append(el('h2', '', esc(title)));
  if (text) box.append(el('p', 'clip-text', esc(text)));
  const video = el('video');
  video.src = media(`clips/${name}.mp4`);
  video.controls = true;
  video.playsInline = true;
  video.autoplay = true;
  box.append(video);
  box.append(button('Keep going', () => closeModal(), 'control primary'));
  openModal('clip', box);
  video.play().catch(() => {});
}

function cropStyle(sceneId, crop) {
  const s = scenes.get(sceneId);
  return `aspect-ratio:${(crop.w * s.w) / (crop.h * s.h)};background-image:url('${media(`photos/${sceneId}.jpg`)}');background-size:${10000 / crop.w}% auto;background-position:${(crop.x / (100 - crop.w)) * 100}% ${(crop.y / (100 - crop.h)) * 100}%`;
}

function openCloseup(kind) {
  if (kind === 'sign') {
    const box = el('div', 'closeup');
    box.append(el('h2', '', esc(chapter.sign.title)));
    const crop = el('div', 'crop');
    crop.setAttribute('style', cropStyle('chalet-sign', chapter.sign.crop));
    crop.setAttribute('role', 'img');
    crop.setAttribute('aria-label', chapter.sign.text);
    // keep the license plate blurred in the close-up too
    for (const b of scenes.get('chalet-sign').blur || []) {
      const c = chapter.sign.crop;
      const blur = el('div', 'blur');
      Object.assign(blur.style, {
        left: `${((b.x - c.x) / c.w) * 100}%`,
        top: `${((b.y - c.y) / c.h) * 100}%`,
        width: `${(b.w / c.w) * 100}%`,
        height: `${(b.h / c.h) * 100}%`
      });
      crop.append(blur);
    }
    box.append(crop);
    openModal('closeup', box, { wide: true });
  } else if (kind === 'pastry') {
    const box = el('div', 'closeup pastry');
    box.append(el('h2', '', esc(chapter.pastry.title)));
    box.append(el('p', '', esc(chapter.pastry.text)));
    const grid = el('div', 'case');
    for (const t of chapter.pastry.treats) {
      grid.append(
        el(
          'div',
          'treat',
          `<span class="treat-emoji" aria-hidden="true">${t.emoji}</span>
           <span class="treat-name">${esc(t.name)}</span>`
        )
      );
    }
    box.append(grid);
    openModal('closeup', box, { wide: true });
  }
}

function openFootprints() {
  const box = el('div', 'closeup');
  box.append(el('h2', '', "Bigfoot's footprints"));
  const found = allFootprints.filter((f) => state.found[f.id]).sort((a, b) => state.found[a.id] - state.found[b.id]);
  box.append(el('p', '', `You've found ${found.length} of ${allFootprints.length}. Shown at real size, in the order found. Shoe-perb.`));
  const tray = el('div', 'tray');
  for (const f of found) tray.append(el('div', 'tray-foot', footprintSVG(f.col, f.row, 110 * f.size)));
  box.append(tray);
  openModal('footprints', box, { wide: true });
}

function openNotebook() {
  const box = el('div', 'closeup notebook');
  box.append(el('h2', '', '📓 Notebook'));
  const sung = allSingers.filter((h) => state.found[h.id]).sort((a, b) => state.found[a.id] - state.found[b.id]);
  if (sung.length) {
    box.append(el('h3', '', 'Trail singers'));
    const ul = el('ul', 'notes');
    for (const h of sung) {
      const sceneTitle = chapter.scenes.find((s) => s.hotspots.includes(h)).title;
      ul.append(el('li', '', `<strong>Note #${h.n}</strong> ${esc(sceneTitle)} ${miniTargetSVG(RING_COUNT, h.ring, 28)}`));
    }
    box.append(ul);
  }
  // always in chapter order, so the notebook reads 1998, +1715, x294 whatever order they're found in
  const numbers = (chapter.numbers || []).map((n) => allNumbers.find((h) => h.id === n.id)).filter((h) => state.found[h.id]);
  if (numbers.length) {
    box.append(el('h3', '', 'Numbers'));
    const ul = el('ul', 'notes');
    for (const h of numbers) {
      const n = chapter.numbers.find((x) => x.id === h.id);
      ul.append(el('li', '', `<strong class="note-number">${esc(n?.entry ?? h.note)}</strong> ${esc(n?.label ?? '')}`));
    }
    box.append(ul);
  }
  const seen = allPlates.filter((h) => state.found[h.id]).sort((a, b) => state.found[a.id] - state.found[b.id]);
  if (seen.length) {
    box.append(el('h3', '', 'Tunnel plates'));
    const ul = el('ul', 'notes');
    for (const h of seen) {
      const shapes = Array.from({ length: h.count }, () => symbolSVG(h.shape, chapter.symbols[h.color], 18, h.shape)).join('');
      ul.append(el('li', '', `<strong>No. ${h.n}</strong> <span class="note-shapes" aria-label="${h.count} ${esc(h.shape)}${h.count === 1 ? '' : 's'}">${shapes}</span>`));
    }
    box.append(ul);
  }
  hooks?.notebook(box);
  if (!sung.length && !seen.length && !numbers.length && !box.querySelector('h3')) box.append(el('p', '', 'No entries yet. Note-thing at all.'));
  openModal('notebook', box);
}

function openLock(pid) {
  audio.unlock();
  const lock = chapter.locks[pid];
  const letters = lockDrafts[pid] || (lockDrafts[pid] = Array(lock.length).fill('A'));
  let focus = 0;
  const box = el('div', 'lock');
  box.append(el('h2', '', `🔒 ${esc(lock.title)}`));
  if (lock.text) box.append(el('p', '', esc(lock.text)));
  const wheels = el('div', 'wheels');
  const msg = el('p', 'lock-msg', '&nbsp;');
  const shift = (i, d) => {
    letters[i] = String.fromCharCode(((letters[i].charCodeAt(0) - 65 + d + 26) % 26) + 65);
    focus = i;
    draw();
  };
  const draw = () => {
    wheels.replaceChildren();
    letters.forEach((ch, i) => {
      const w = el('div', `wheel${i === focus ? ' focus' : ''}`);
      w.append(button('▲', () => shift(i, -1), 'wheel-btn'));
      const face = el('div', 'wheel-face', ch);
      face.addEventListener('click', () => {
        focus = i;
        draw();
      });
      w.append(face);
      w.append(button('▼', () => shift(i, 1), 'wheel-btn'));
      wheels.append(w);
    });
  };
  const attempt = () => {
    if (checkAnswer(lock, letters.join(''))) {
      audio.click(true);
      closeModal();
      solve(pid);
    } else {
      audio.click(false);
      msg.textContent = 'Click... the lock doesn\'t budge. Key-p trying.';
      wheels.classList.remove('shake');
      void wheels.offsetWidth;
      wheels.classList.add('shake');
    }
  };
  draw();
  box.append(wheels, msg);
  const tryBtn = button('Open', attempt, 'control primary');
  box.append(tryBtn);
  box.append(el('p', 'small muted', 'Type letters, or use the arrows. Enter tries the lock.'));
  const m = openModal('lock', box);
  m.onkeydown = (e) => {
    if (/^[a-z]$/i.test(e.key)) {
      letters[focus] = e.key.toUpperCase();
      focus = Math.min(focus + 1, letters.length - 1);
      draw();
    } else if (e.key === 'Backspace' || e.key === 'ArrowLeft') {
      focus = Math.max(0, focus - 1);
      draw();
    } else if (e.key === 'ArrowRight') {
      focus = Math.min(letters.length - 1, focus + 1);
      draw();
    } else if (e.key === 'ArrowUp') {
      shift(focus, -1);
    } else if (e.key === 'ArrowDown') {
      shift(focus, 1);
    } else if (e.key === 'Enter') {
      attempt();
    } else {
      return;
    }
    e.preventDefault();
  };
}

function openGoat() {
  audio.unlock();
  const g = chapter.goat;
  const s = scenes.get(g.scene);
  const D = window.innerWidth < 520 ? 170 : 220;
  const scale = D / 2 / g.radius;
  const cx = pct(g.center[0], s.w);
  const cy = pct(g.center[1], s.h);
  const box = el('div', 'goat-box');
  box.append(el('h2', '', '🐐 The goat medallion'));
  const dialEl = el('div', 'goat-dial');
  dialEl.style.setProperty('--d', `${D}px`);
  const spin = el('div', 'goat-spin');
  const face = el('div', 'goat-face');
  face.style.backgroundImage = `url('${media(`photos/${g.scene}.jpg`)}')`;
  face.style.backgroundSize = `${s.w * scale}px ${(s.h * scale) / g.squash}px`;
  face.style.backgroundPosition = `${-(cx * scale - D / 2)}px ${-((cy * scale) / g.squash - D / 2)}px`;
  spin.append(face);
  [...g.ring].forEach((ch, i) => {
    const letter = el('span', 'goat-letter', ch);
    letter.style.transform = `rotate(${i * (360 / g.ring.length)}deg) translateY(calc(var(--d) / -2 - 17px))`;
    spin.append(letter);
  });
  dialEl.append(spin);
  const pinStep = 360 / g.pins.length;
  g.pins.forEach((n, i) => {
    const pin = el('span', 'goat-pin', `<b>${esc(n)}</b>`);
    pin.style.transform = `rotate(${i * pinStep}deg) translateY(calc(var(--d) / -2 - 50px))`;
    pin.firstChild.style.transform = `rotate(${-i * pinStep}deg)`;
    dialEl.append(pin);
  });
  box.append(dialEl);
  const update = (animate = true) => {
    spin.style.transition = animate ? '' : 'none';
    spin.style.transform = `rotate(${state.goat * (360 / g.ring.length)}deg)`;
    return ((state.goat % g.ring.length) + g.ring.length) % g.ring.length === 0;
  };
  const turn = (d) => {
    state.goat += d;
    audio.click(true);
    if (update()) {
      audio.sparkle();
      audio.mom(7, 'mom-2', 0.2);
    }
    saveState(state);
  };
  const controls = el('div', 'goat-controls');
  controls.append(button('⟲ Turn left', () => turn(-1)), button('Turn right ⟳', () => turn(1)));
  box.append(controls);
  openModal('goat', box);
  update(false);
  els.modal.onkeydown = (e) => {
    if (e.key === 'ArrowLeft') turn(-1);
    else if (e.key === 'ArrowRight') turn(1);
  };
}

function openHints() {
  const p = currentPuzzle();
  const box = el('div', 'hints');
  if (!p) {
    box.append(el('h2', '', 'All done!'), el('p', '', esc(chapter.allDone ?? "You solved every puzzle in this chapter. You're the GOAT.")));
    return openModal('hints', box);
  }
  box.append(el('h2', '', `💡 ${p.icon} ${esc(p.name)}`));
  const shown = state.hints[p.id] || 0;
  const list = el('ol', 'hint-list');
  p.hints.slice(0, shown).forEach((h) => list.append(el('li', '', esc(h))));
  if (!shown) box.append(el('p', 'muted', 'Stuck like sap? Hints get more direct each time. The last one gives the answer.'));
  box.append(list);
  if (shown < p.hints.length) {
    box.append(
      button(shown ? 'Another hint' : 'Show a hint', () => {
        state.hints[p.id] = shown + 1;
        commit();
        openHints();
      }, 'control primary')
    );
  }
  openModal('hints', box);
}

function openMap() {
  const box = el('div', 'map');
  box.append(el('h2', '', '🗺️ Trail map'));
  box.append(el('p', 'muted', 'Jump back to anywhere you have been.'));
  for (const [area, name] of Object.entries(chapter.areas)) {
    const visited = chapter.scenes.filter((s) => s.area === area && state.visited.includes(s.id));
    if (!visited.length) continue;
    box.append(el('h3', '', esc(name)));
    const row = el('div', 'map-row');
    for (const s of visited) {
      const b = button(
        `<img src="${media(`photos/${s.id}.jpg`)}" alt="" loading="lazy"><span>${esc(s.title)}</span>`,
        () => {
          closeModal();
          go(s.id);
        },
        `map-spot${s.id === state.scene ? ' here' : ''}`
      );
      row.append(b);
    }
    box.append(row);
  }
  openModal('map', box, { wide: true });
}

function openItem(item) {
  if (hooks?.openItem(item)) return;
  if (item === 'footprints') return openFootprints();
  if (item === 'sign') return openCloseup('sign');
  if (item === 'pastry') return openCloseup('pastry');
  if (item === 'notebook') return openNotebook();
  if (item === 'voicemail') {
    return playVoicemail("Encore! A Mom-cert.");
  }
  if (item === 'flashlight') return caption('Mom\'s flashlight. In the dark, it points wherever your mouse goes. A bright idea.');
  if (item === 'pass') return caption('A Northwest Forest Pass. Bigfoot says hi. Fir-st class ticket.');
}

// ---------- backpack ----------

const ITEMS = {
  sign: ['📸', 'Sign photo'],
  pastry: ['📸', 'Pastry case'],
  pass: ['🎫', 'Forest Pass'],
  voicemail: ['📞', 'Voicemail'],
  notebook: ['📓', 'Notebook'],
  flashlight: ['🔦', 'Flashlight'],
  blueprint: ['📐', 'Blueprint']
};

function renderInventory() {
  const inv = els.inventory;
  inv.replaceChildren();
  inv.append(el('span', 'inv-title', '🎒'));
  const feet = allFootprints.filter((f) => state.found[f.id]).sort((a, b) => state.found[a.id] - state.found[b.id]);
  if (feet.length) {
    const b = button(
      `<span class="mini-feet">${feet.map((f) => footprintSVG(f.col, f.row, 30 * f.size)).join('')}</span><span>Footprints ${feet.length}/${allFootprints.length}</span>`,
      () => openFootprints(),
      'item feet'
    );
    inv.append(b);
  }
  for (const item of state.items) {
    if (!ITEMS[item]) continue;
    const [icon, label] = ITEMS[item];
    inv.append(button(`<span class="item-icon">${icon}</span><span>${label}</span>`, () => openItem(item), 'item'));
  }
  if (!feet.length && !state.items.length) {
    inv.append(el('span', 'muted small', 'Empty backpack. Sack-rilege! Click around the photos.'));
  }
}

// ---------- family play ----------

function chips(p) {
  const counts = p.counts || {};
  const totals = hooks ? hooks.totals : { p1: allFootprints.length, p2: allSingers.length, p3: allPlates.length, p4: allNumbers.length };
  return chapter.puzzles
    .map((pz) => {
      const done = p.solved?.[pz.id];
      const count = totals[pz.id] ? ` ${counts[pz.id] || 0}/${totals[pz.id]}` : '';
      return `<span class="chip${done ? ' good' : ''}" title="${esc(pz.name)}">${pz.icon}${done ? ' ✓' : count}</span>`;
    })
    .join('');
}

function renderDrawer() {
  const active = mp.active;
  els.drawer.hidden = !active;
  els.game.classList.toggle('has-drawer', active);
  if (!active) return;
  const collapsed = !!state.drawerCollapsed;
  els.drawer.classList.toggle('collapsed', collapsed);
  els.drawerTab.setAttribute('aria-expanded', String(!collapsed));
  const me = { ...summary(), name: state.name ? `${state.name} (you)` : 'You', online: true };
  const rows = [me, ...mp.players]
    .map(
      (p) => `<li class="player${p.online === false ? ' offline' : ''}">
        <div class="player-name"><span class="dot" aria-hidden="true"></span>${esc(p.name)}</div>
        <div class="player-where">${esc(p.area || '')}${p.online === false ? ' · away' : ''}</div>
        <div class="player-chips">${chips(p)}</div>
      </li>`
    )
    .join('');
  const status = {
    connecting: 'Connecting…',
    waiting: 'Waiting for family to join…',
    connected: '',
    error: "Couldn't reach the relays. You can keep playing solo.",
    off: ''
  }[mp.status];
  els.drawerBody.innerHTML = `
    <div class="drawer-head"><strong>Crew</strong>${mp.code ? `<span class="chip">Room ${esc(mp.code)}</span>` : ''}</div>
    ${status && !mp.players.length ? `<p class="muted small">${esc(status)}</p>` : ''}
    <ul class="players">${rows}</ul>`;
}

els.drawerTab.addEventListener('click', () => {
  state.drawerCollapsed = !state.drawerCollapsed;
  saveState(state);
  renderDrawer();
});

function onPlayers({ before, after }) {
  if (after && !after.fake && !before) toast(`${after.name} joined 👋`);
  if (after && before) {
    for (const pz of chapter.puzzles) {
      if (after.solved?.[pz.id] && !before.solved?.[pz.id]) toast(pz.toast.replace('{name}', after.name));
    }
  }
  if (after?.fake && !before) toast(`${after.name} joined 👋`);
  updateFamilyLabel();
  renderDrawer();
  if (modalKind === 'family' || modalKind === 'waiting') modalRefresh?.();
}

function updateFamilyLabel() {
  const label = $('family-label');
  if (mp.code) {
    const others = mp.players.filter((p) => p.online !== false).length;
    label.textContent = `Room ${mp.code}${others ? ` · ${others + 1} playing` : ''}`;
  } else {
    label.textContent = 'Play with family';
  }
}

async function joinRoomCode(code) {
  code = cleanRoomCode(code);
  if (!code) return;
  state.room = code;
  saveState(state);
  const url = new URL(location.href);
  url.searchParams.set('room', code);
  history.replaceState(null, '', url);
  await mp.join(code, summary());
  updateFamilyLabel();
  renderDrawer();
}

async function leaveRoom() {
  state.room = '';
  saveState(state);
  const url = new URL(location.href);
  url.searchParams.delete('room');
  history.replaceState(null, '', url);
  await mp.leave();
  updateFamilyLabel();
  renderDrawer();
}

function shareLink(code) {
  const url = new URL(location.href);
  url.search = '';
  url.searchParams.set('chapter', CH);
  url.searchParams.set('room', code);
  return url.toString();
}

function openFamily(prefill = '') {
  const box = el('div', 'family');
  const draw = () => {
    box.replaceChildren();
    box.append(el('h2', '', '👪 Play with family'));
    if (!mp.code) {
      box.append(
        el(
          'p',
          '',
          'Everyone plays in their own browser and solves at their own pace. You\'ll see each other\'s progress, and the ending waits for the whole crew.'
        )
      );
      const name = el('label', 'field', '<span>Your name</span>');
      const nameInput = el('input');
      nameInput.maxLength = 24;
      nameInput.value = state.name;
      nameInput.placeholder = 'Your Name';
      nameInput.autocomplete = 'nickname';
      name.append(nameInput);
      box.append(name);
      const saveName = () => {
        const n = nameInput.value.trim().slice(0, 24);
        if (!n) {
          nameInput.focus();
          nameInput.classList.add('invalid');
          return false;
        }
        state.name = n;
        saveState(state);
        return true;
      };
      const join = el('div', 'join-row');
      const codeInput = el('input');
      codeInput.placeholder = 'Room code';
      codeInput.value = prefill;
      codeInput.maxLength = 12;
      codeInput.autocapitalize = 'characters';
      codeInput.setAttribute('aria-label', 'Room code');
      join.append(codeInput, button('Join', async () => {
        if (!saveName()) return;
        if (!cleanRoomCode(codeInput.value)) return codeInput.focus();
        await joinRoomCode(codeInput.value);
        draw();
      }, prefill ? 'control primary' : 'control'));
      box.append(join);
      if (!prefill) {
        box.append(el('p', 'or muted small', 'or'));
        box.append(
          button('Start a new room', async () => {
            if (!saveName()) return;
            await joinRoomCode(makeRoomCode());
            draw();
          }, 'control primary')
        );
      }
      setTimeout(() => (state.name ? codeInput : nameInput).focus(), 50);
    } else {
      box.append(el('p', '', 'Share this code or link with your family:'));
      box.append(el('div', 'room-code', esc(mp.code)));
      const link = shareLink(mp.code);
      const row = el('div', 'join-row');
      const linkInput = el('input');
      linkInput.value = link;
      linkInput.readOnly = true;
      linkInput.setAttribute('aria-label', 'Share link');
      const copy = button('Copy link', async () => {
        try {
          await navigator.clipboard.writeText(link);
          copy.textContent = 'Copied!';
        } catch {
          linkInput.select();
        }
      });
      row.append(linkInput, copy);
      box.append(row);
      const others = mp.players;
      box.append(
        el(
          'p',
          'muted small',
          others.length
            ? `Here now: ${others.map((p) => esc(p.name)).join(', ')}`
            : mp.status === 'error'
              ? "Couldn't reach the relays. You can keep playing solo."
              : 'Waiting for others to join… (it can take a few seconds to connect)'
        )
      );
      box.append(button('Leave room', async () => {
        await leaveRoom();
        draw();
      }));
    }
  };
  draw();
  openModal('family', box);
  modalRefresh = () => {
    if (mp.code) draw();
  };
}

// ---------- the ending ----------

function finale() {
  const waitingFor = mp.players.filter((p) => p.online !== false && !p.solved?.[FINAL]);
  if (mp.active && waitingFor.length) return openWaiting();
  playEnding();
}

function openWaiting() {
  const box = el('div', 'waiting');
  const draw = () => {
    const waitingFor = mp.players.filter((p) => p.online !== false && !p.solved?.[FINAL]);
    if (!waitingFor.length) {
      closeModal();
      playEnding();
      return;
    }
    box.replaceChildren();
    box.append(el('h2', '', esc(chapter.waiting?.title ?? '🚂 Waiting for the crew')));
    box.append(el('p', '', esc(chapter.waiting?.text ?? "The door is open! The ending plays when everyone's aboard. Caboose rules.")));
    const ul = el('ul', 'players');
    for (const p of mp.players) {
      ul.append(el('li', `player${p.online === false ? ' offline' : ''}`, `<div class="player-name">${esc(p.name)}</div><div class="player-chips">${chips(p)}</div>`));
    }
    box.append(ul);
    box.append(button('Play ending now', () => {
      closeModal();
      playEnding();
    }, 'control primary'));
  };
  draw();
  openModal('waiting', box);
  modalRefresh = draw;
}

function powerMap(lit = 1) {
  const dots = [
    { x: 30, y: 30, label: 'Iron Goat' },
    { x: 62, y: 44, label: 'The Coulee', side: 'right' },
    { x: 80, y: 62, label: '?' },
    { x: 55, y: 78, label: '?' },
    { x: 26, y: 66, label: '?' }
  ].map((d, i) => ({ ...d, on: i < lit }));
  const path = dots.map((d, i) => `${i ? 'L' : 'M'}${d.x} ${d.y}`).join(' ');
  const litPath = dots.slice(0, lit).map((d, i) => `${i ? 'L' : 'M'}${d.x} ${d.y}`).join(' ');
  const names = dots.filter((d) => d.on).map((d) => d.label).join(' and ');
  return `<svg class="power-map" viewBox="0 0 100 100" role="img" aria-label="Power map: ${esc(names)} ${lit === 1 ? 'is' : 'are'} lit">
    <path d="M8 12 L92 12 L92 88 L8 88 Z" fill="none" stroke="currentColor" stroke-opacity="0.15" stroke-dasharray="2 2"/>
    <path d="${path}" fill="none" stroke="currentColor" stroke-opacity="0.35" stroke-width="0.8" stroke-dasharray="1.5 1.5"/>
    ${lit > 1 ? `<path class="lit-line" d="${litPath}" fill="none" stroke-width="1.2"/>` : ''}
    ${dots
      .map(
        (d) => `<g class="${d.on ? 'lit' : 'unlit'}"><circle cx="${d.x}" cy="${d.y}" r="${d.on ? 3.4 : 2.4}"/>
        <text x="${d.side ? d.x + 5 : d.x}" y="${d.side ? d.y + 1.5 : d.y - 5}" text-anchor="${d.side ? 'start' : 'middle'}">${esc(d.label)}</text></g>`
      )
      .join('')}
  </svg>`;
}

function playEnding() {
  state.ended = true;
  commit();
  if (hooks) return hooks.playEnding();
  const box = el('div', 'ending');
  const stageEl = el('div', 'ending-stage');
  stageEl.style.backgroundImage = `url('${media('photos/caboose.jpg')}')`;
  stageEl.append(el('div', 'smoke'), el('div', 'train', '🚆'));
  const text = el('p', 'ending-text', 'The smoke clears... a coal-lective gasp...');
  const skip = button('Skip', () => step(3), 'control small');
  box.append(stageEl, text, skip);
  openModal('ending', box, { wide: true, onClose: () => timers.forEach(clearTimeout) });
  const timers = [];
  let at = 0;
  const step = (n) => {
    if (n <= at && n !== 0) return;
    at = n;
    timers.forEach(clearTimeout);
    if (n === 1) {
      stageEl.classList.add('go');
      audio.locomotive(6);
      text.textContent = '...and an electric locomotive bolts down the line. The Great Northern went electric through the Cascade Tunnel in 1909.';
      timers.push(setTimeout(() => step(2), 6500));
    } else if (n === 2) {
      stageEl.replaceChildren();
      stageEl.classList.add('video');
      const video = el('video');
      video.src = media('clips/caboose.mp4');
      video.playsInline = true;
      video.autoplay = true;
      video.controls = true;
      const shownAt = Date.now();
      video.onended = () => timers.push(setTimeout(() => step(3), Math.max(3000, 9000 - (Date.now() - shownAt))));
      stageEl.append(video);
      video.play().catch(() => {});
      text.textContent = 'Sing it! All aboard the loco-Mom-tive!';
      text.classList.add('shout');
      timers.push(setTimeout(() => step(3), 15000));
    } else if (n === 3) {
      stageEl.querySelectorAll('video').forEach((v) => v.pause());
      stageEl.replaceChildren();
      stageEl.classList.remove('video', 'go');
      stageEl.classList.add('map');
      stageEl.style.backgroundImage = '';
      stageEl.innerHTML = powerMap();
      text.classList.remove('shout');
      text.innerHTML = '<strong>Chapter 1 complete!</strong> The power map lights its first dot. In ample time, too!<br><span class="next">Next stop, Chapter 2: Under Pressure. Stay current.</span>';
      skip.replaceWith(
        el('div', 'ending-buttons'),
      );
      const buttons = box.querySelector('.ending-buttons');
      buttons.append(
        button('Watch again', () => playEnding()),
        button('Close', () => closeModal()),
        button('Continue to Chapter 2 ▶', () => switchChapter(2), 'control primary')
      );
      audio.sparkle();
    }
  };
  timers.push(setTimeout(() => step(1), 3200));
}

// ---------- intro ----------

function openIntro() {
  const box = el('div', 'intro');
  box.append(el('h2', '', `Power Trip ${chapter.emoji ?? '🐐🚂'}`));
  box.append(el('p', 'intro-chapter', `Chapter ${CH}: ${esc(chapter.title)}`));
  box.append(el('p', 'lede', esc(chapter.intro)));
  box.append(
    el(
      'ul',
      'how',
      `<li>Click around the photos to search. Things sing when you find them.</li>
       <li>Arrows walk you around. The 🗺️ map jumps back to places you've been.</li>
       <li>What you pick up goes in your 🎒 backpack at the bottom.</li>
       <li>Stuck? 💡 hints get more direct each time.</li>
       <li>Sound on! 🔊 The 🎵 button turns the music off, but Mom always gets through.</li>`
    )
  );
  const row = el('div', 'intro-buttons');
  row.append(
    button('Chapters', () => {
      state.introSeen = true;
      saveState(state);
      openChapters();
    }),
    button('Play with family', () => {
      state.introSeen = true;
      saveState(state);
      audio.unlock();
      openFamily();
    }),
    button('Start', () => {
      state.introSeen = true;
      saveState(state);
      audio.unlock();
      closeModal();
    }, 'control primary')
  );
  box.append(row);
  openModal('intro', box);
}

// ---------- chapters ----------

function switchChapter(n) {
  if (n === CH) return closeModal();
  rememberChapter(n);
  const url = new URL(location.href);
  url.searchParams.set('chapter', n);
  location.href = url.toString();
}

function openChapters() {
  const box = el('div', 'chapters');
  box.append(el('h2', '', '📖 Chapters'));
  box.append(el('p', 'muted', 'Each chapter saves its own progress. Chapter and verse.'));
  const list = el('div', 'chapter-list');
  CHAPTERS.forEach((c, i) => {
    const n = i + 1;
    const done = chapterEnded(c);
    list.append(
      button(
        `<img src="${media(`photos/${c.start}.jpg`)}" alt="" loading="lazy">
         <span class="chapter-name"><small>Chapter ${n}${done ? ' ✓' : ''}</small>${esc(c.title)}</span>`,
        () => switchChapter(n),
        `chapter-card${n === CH ? ' here' : ''}`
      )
    );
  });
  box.append(list);
  openModal('chapters', box);
}

// ---------- dev mode ----------

const FAKE_NAMES = ['Anonycow', 'Anonymoose', 'Anonymom', 'Anonydod', 'Anonymil'];

function solveAll(upTo) {
  for (const p of chapter.puzzles) {
    if (p.id === upTo) break;
    collectFor(p.id);
    state.solved[p.id] = true;
  }
}

function collectFor(pid) {
  if (hooks) return hooks.collectFor(pid);
  const now = Date.now();
  if (pid === 'p1') {
    allFootprints.forEach((f, i) => (state.found[f.id] ||= now + i));
    addItem('sign');
    addItem('pass');
  }
  if (pid === 'p2') {
    allSingers.forEach((f, i) => (state.found[f.id] ||= now + i));
    addItem('voicemail');
    addItem('notebook');
    addItem('flashlight');
  }
  if (pid === 'p3') {
    allPlates.forEach((f, i) => (state.found[f.id] ||= now + i));
    addItem('pastry');
    addItem('notebook');
  }
  if (pid === 'p4') {
    allNumbers.forEach((f, i) => (state.found[f.id] ||= now + i));
    addItem('notebook');
  }
}

function renderDev() {
  if (!DEV) return;
  const d = els.dev;
  d.hidden = false;
  d.replaceChildren();
  d.append(el('strong', '', 'dev'));
  for (const p of chapter.puzzles) {
    d.append(button(`${p.icon} ${state.solved[p.id] ? '✓' : 'solve'}`, () => {
      collectFor(p.id);
      solve(p.id, { quiet: p.id !== FINAL });
    }, 'control small'));
  }
  const pick = el('select', 'select small');
  pick.append(el('option', '', 'Jump to…'));
  for (const s of chapter.scenes) {
    const o = el('option', '', esc(s.id));
    o.value = s.id;
    pick.append(o);
  }
  pick.addEventListener('change', () => {
    if (!pick.value || pick.value === 'Jump to…') return;
    if (!state.visited.includes(pick.value)) state.visited.push(pick.value);
    go(pick.value);
  });
  d.append(pick);
  d.append(button('Clues', () => {
    chapter.puzzles.forEach((p) => collectFor(p.id));
    commit();
    renderScene();
  }));
  d.append(button('+ player', () => {
    const name = FAKE_NAMES[mp.fakes.size % FAKE_NAMES.length];
    mp.addFake({ name, area: chapter.areas[scenes.get(chapter.start).area], solved: {}, counts: { p1: 1 } });
    renderDrawer();
  }));
  d.append(button('Fakes ▶', () => {
    const totals = hooks ? hooks.totals : { p1: allFootprints.length, p2: allSingers.length, p3: allPlates.length, p4: allNumbers.length };
    for (const [id, p] of mp.fakes) {
      const next = chapter.puzzles.find((pz) => !p.solved?.[pz.id]);
      if (!next) continue;
      const area = next.area ?? { p1: 'Iron Goat Trail', p2: 'Tunnels', p3: 'Caboose', p4: 'Caboose' }[next.id];
      mp.setFake(id, { solved: { ...p.solved, [next.id]: true }, area, counts: totals });
    }
  }));
  d.append(button('Outlines', () => document.body.classList.toggle('outlines')));
  d.append(button('Reset', () => {
    clearState();
    location.href = `${location.pathname}?dev&chapter=${CH}`;
  }));
}

// ---------- boot ----------

function setMusicButton() {
  const b = $('btn-music');
  const on = state.music !== false;
  b.classList.toggle('off', !on);
  b.setAttribute('aria-pressed', String(on));
  b.title = on ? 'Music on (click to turn off)' : 'Music off (click to turn on)';
  b.setAttribute('aria-label', on ? 'Music on' : 'Music off');
}

function openReset() {
  const box = el('div', 'confirm');
  box.append(el('h2', '', 'Reset the game?'));
  box.append(el('p', '', esc(chapter.reset ?? "This wipes your progress on this device: footprints, notebook, solved locks, everything. You'll start over at the Espresso Chalet.")));
  const row = el('div', 'confirm-buttons');
  row.append(
    button('Cancel', () => closeModal()),
    button('Reset game', () => {
      const keep = { name: state.name, room: state.room, music: state.music, drawerCollapsed: state.drawerCollapsed };
      clearState();
      saveState({ ...freshState(chapter), ...keep, introSeen: true });
      location.reload();
    }, 'control danger')
  );
  box.append(row);
  openModal('confirm', box);
}

$('btn-map').addEventListener('click', openMap);
$('btn-hint').addEventListener('click', openHints);
$('btn-family').addEventListener('click', () => openFamily());
$('btn-reset').addEventListener('click', openReset);
$('btn-chapter').textContent = `Chapter ${CH}: ${chapter.title} ▾`;
$('btn-chapter').addEventListener('click', openChapters);
$('btn-music').addEventListener('click', () => {
  state.music = state.music === false;
  audio.unlock();
  audio.setMusic(state.music);
  saveState(state);
  setMusicButton();
});

document.addEventListener('pointerdown', () => audio.unlock(), { once: true });

document.addEventListener('keydown', (e) => {
  if (els.modal.open || e.target.closest('input, select, textarea')) return;
  const dir = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key];
  if (dir) {
    const exit = els.scene.querySelector(`.exit[data-dir="${dir}"]`);
    if (exit) {
      e.preventDefault();
      exit.click();
    }
  } else if (e.key === 'm' || e.key === 'M') {
    openMap();
  } else if (e.key === 'h' || e.key === 'H') {
    openHints();
  }
});

if (DEV) {
  window.powerTrip = { state: () => state, chapter, mp, solve, go, goatMarkers, hooks };
}

setMusicButton();
renderScene();
caption(sceneText(scenes.get(state.scene)));
renderInventory();
renderDrawer();
renderDev();
preloadNeighbors(scenes.get(state.scene));

const roomParam = cleanRoomCode(params.get('room'));
if (roomParam && roomParam !== state.room) {
  state.introSeen = true;
  if (state.name) joinRoomCode(roomParam);
  else openFamily(roomParam);
} else if (state.room) {
  joinRoomCode(state.room);
  if (!state.introSeen) openIntro();
} else if (!state.introSeen) {
  openIntro();
}

export { freshState };
