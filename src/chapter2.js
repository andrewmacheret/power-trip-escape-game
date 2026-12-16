// Chapter 2, Under Pressure: water channels, whirligigs, a pipe blueprint and the valve board.
import * as audio from './audio.js';
import { checkAnswer, startToggles, pressToggle, toggleBits, generatorStatus } from './lib.js';

const STATUS_TEXT = { off: 'dark', on: 'humming', over: 'overspeeding' };
const FALL_TAILS = ['Water way to start.', 'A trickle-down effect.', 'Stream of consciousness.', 'Current-ly in progress.', 'Gush a little.'];
const FALL_NAMES = { rain: 'cloud', cliff: 'cliff', tear: 'tear' };
const FALL_PLACES = { 'dryfalls-overlook': 'up at the overlook', 'dryfalls-cliffs': 'over at the cliffs', 'deer-stare': 'on the curious deer', 'deer-walk': 'on the passing deer' };
const list = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
const VALVE_TAILS = ['Turn, turn, turn.', 'Spin doctor at work.', 'Pipe down and think.', 'Keep your head.', 'Tube-r careful.'];

export function createChapter2(ctx) {
  const { chapter, el, esc, button, caption, commit, solve, openModal, closeModal, media, markFound, addItem } = ctx;
  const S = () => ctx.state;
  const falls = chapter.toggles.falls;
  const valves = chapter.toggles.valves;
  const pages = chapter.scenes
    .flatMap((s) => s.hotspots.filter((h) => h.page))
    .sort((a, b) => a.page.localeCompare(b.page, 'en', { numeric: true }));
  const tubes = chapter.scenes.flatMap((s) => s.hotspots.filter((h) => h.type === 'valve')).sort((a, b) => a.n - b.n);
  const fallHome = new Map(chapter.scenes.flatMap((s) => s.hotspots.filter((h) => h.type === 'channel').map((h) => [h.n, { s, h }])));
  const cliffFalls = chapter.scenes.find((s) => s.id === 'dryfalls-cliffs').hotspots.filter((h) => h.kind === 'cliff');
  // generators not named on the shift log are under repair and must stay dark
  const repair = Array.from({ length: valves.generators }, (_, i) => `G${i + 1}`).filter((g) => !pages.some((h) => h.page === g));
  let scene = null;
  let sceneEl = null;
  let presses = 0;

  function toggles(name) {
    const st = S();
    const group = chapter.toggles[name];
    const saved = st.toggles[name];
    if (!Array.isArray(saved) || saved.length !== group.toggles.length) st.toggles[name] = startToggles(group);
    return st.toggles[name];
  }

  // once solved (maybe by a crewmate), the board shows the shift log's six running and the rest resting
  const status = () =>
    S().solved.p4
      ? Array.from({ length: valves.generators }, (_, i) => (repair.includes(`G${i + 1}`) ? 'off' : 'on'))
      : generatorStatus(valves, toggles('valves'));
  const statusCode = (gen) => gen.map((g) => ({ off: '0', on: '1', over: '2' })[g]).join('');

  const pagesFound = () => pages.filter((h) => S().found[h.id]).length;

  function box(h, className, html = '') {
    const d = el('div', className, html);
    Object.assign(d.style, { left: `${h.x}%`, top: `${h.y}%`, width: `${h.w}%`, height: `${h.h}%` });
    return d;
  }

  function at(h, className, html = '') {
    const d = el('div', className, html);
    d.style.left = `${h.x + h.w / 2}%`;
    d.style.top = `${h.y + h.h / 2}%`;
    return d;
  }

  // ---------- overlays on the photo ----------

  function decorate(s, sc) {
    scene = s;
    sceneEl = sc;
    sc.querySelector('.ch2-layer')?.remove();
    const layer = el('div', 'ch2-layer');
    layer.dataset.scene = s.id;
    const st = S();
    if (s.area === 'falls') {
      const on = st.solved.p1 ? falls.toggles.map(() => true) : toggles('falls');
      for (const h of s.hotspots.filter((x) => x.type === 'channel')) {
        const [x, y, w, hh] = h.draw || [h.x, h.y, h.w, h.h];
        const d = box({ x, y, w, h: hh }, `stream ${h.kind}${on[h.n - 1] ? ' on' : ' off'}${st.solved.p1 ? ' roar' : ''}`);
        d.dataset.n = h.n;
        d.append(el('span', 'badge', String(h.n)));
        layer.append(d);
      }
    }
    if (s.id === 'generator-hall') {
      const gen = status();
      if (!st.solved.p4) layer.append(el('div', 'hall-dim'));
      // tags fan out above the far generators, with a leader line down to each one
      const lines = chapter.hall.tags.map(([tx, ty, , gx, gy]) => `<line x1="${tx}" y1="${ty}" x2="${gx}" y2="${gy}"/>`).join('');
      layer.append(el('div', 'gen-leads', `<svg viewBox="0 0 100 100" preserveAspectRatio="none">${lines}</svg>`));
      chapter.hall.tags.forEach(([tx, ty, k, gx, gy, size], i) => {
        const tag = el('div', `gen-tag ${gen[i]}`, `<span class="lamp-dot"></span>G${i + 1}`);
        tag.style.left = `${tx}%`;
        tag.style.top = `${ty}%`;
        tag.style.setProperty('--k', k);
        layer.append(tag);
        if (gen[i] !== 'off') {
          const glow = el('div', `gen-glow ${gen[i]}`);
          glow.style.left = `${gx}%`;
          glow.style.top = `${gy + 6.5 * size}%`;
          glow.style.setProperty('--k', size);
          layer.append(glow);
        }
      });
    }
    if (s.id === 'dam-spillway') {
      const open = toggles('valves');
      // each slot slants from its top (tx, ty) down-left to its bottom (bx, by); water runs along it
      const k = s.h / s.w;
      for (const h of tubes) {
        const [bx, by, tx, ty] = h.slot;
        if (open[h.n - 1]) {
          const w = el('div', 'tube-stream');
          const len = Math.hypot((bx - tx) * 1, (by - ty) * k);
          Object.assign(w.style, { left: `${tx}%`, top: `${ty}%`, height: `${(len / k).toFixed(2)}%` });
          w.style.setProperty('--tilt', `${((Math.atan2(tx - bx, (by - ty) * k) * 180) / Math.PI).toFixed(1)}deg`);
          layer.append(w);
        }
        const tag = el('div', `tube-tag${open[h.n - 1] ? ' open' : ''}${h.n % 2 ? '' : ' alt'}`, String(h.n));
        tag.style.left = `${tx}%`;
        tag.style.top = `${ty - 2.6}%`;
        layer.append(tag);
      }
    }
    const svg = sc.querySelector('svg.marks');
    if (svg) svg.before(layer);
    else sc.append(layer);
  }

  function refresh() {
    if (scene && sceneEl?.isConnected) decorate(scene, sceneEl);
    ctx.renderScenePanel();
  }

  function swirl(h) {
    const d = at(h, 'swirl');
    d.style.setProperty('--s', `${Math.max(h.w, h.h * 0.75)}`);
    sceneEl.append(d);
    setTimeout(() => d.remove(), 1700);
  }

  function jolt(h) {
    const d = box(h, 'jolt');
    sceneEl.append(d);
    setTimeout(() => d.remove(), 700);
  }

  function popPage(h, n) {
    sceneEl.querySelectorAll('.page-pop').forEach((p) => p.remove());
    const d = at(h, 'page-pop', `<small>SHIFT LOG</small><strong>${esc(h.page)} must run</strong><em>${n} of ${pages.length}</em>`);
    d.style.top = `${Math.max(h.y + h.h / 2, 22)}%`;
    d.style.left = `${Math.min(Math.max(h.x + h.w / 2, 14), 86)}%`;
    sceneEl.append(d);
    setTimeout(() => d.remove(), 4200);
  }

  // ---------- puzzle 1: the falls ----------

  const fallName = (n) => `${FALL_NAMES[fallHome.get(n).h.kind]} ${n}`;

  function pressChannel(s, h) {
    const st = S();
    if (st.solved.p1) {
      audio.splash(0.4);
      return caption(`Number ${h.n} pours along with the rest. Pour-fect.`, 'good');
    }
    const { on, moved } = pressToggle(falls, toggles('falls'), h.n);
    st.toggles.falls = on;
    commit();
    refresh();
    audio.splash(on[h.n - 1] ? 0.35 : 0.12);
    const say = (n) => `${fallName(n)} ${on[n - 1] ? 'starts' : 'stops'}`;
    const here = moved.slice(1).filter((n) => fallHome.get(n).s === s);
    const away = moved.slice(1).filter((n) => fallHome.get(n).s !== s);
    let text = `${say(h.n)[0].toUpperCase()}${say(h.n).slice(1)}`;
    const also = [...here.map(say), ...away.map((n) => `${say(n)} ${FALL_PLACES[fallHome.get(n).s.id]}`)];
    text += also.length ? `, and ${list(also)}.` : '.';
    if (checkAnswer(chapter.locks.falls, toggleBits(on))) {
      caption(`${text} The ground starts to shake...`, 'good');
      setTimeout(() => solve('p1'), 900);
    } else if (s.hotspots.filter((x) => x.type === 'channel').every((x) => on[x.n - 1])) {
      caption(`${text} All pouring here, but no roar. These falls run wider than one view.`);
    } else {
      caption(`${text} ${FALL_TAILS[presses++ % FALL_TAILS.length]}`);
    }
  }

  function openFact() {
    const b = el('div', 'closeup fact');
    b.append(el('h2', '', esc(chapter.fact.title)));
    const img = el('div', 'fact-photo');
    img.style.backgroundImage = `url('${media('photos/dryfalls-cliffs.jpg')}')`;
    // curtains of water over the cliff faces: [left, top, width, height] in %
    for (const { x, y, w, h } of cliffFalls) {
      const f = el('div', 'fact-fall');
      Object.assign(f.style, { left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` });
      img.append(f);
    }
    b.append(img);
    b.append(el('p', '', esc(chapter.fact.text)));
    b.append(button('Onward', () => closeModal(), 'control primary'));
    openModal('fact', b, { wide: true });
  }

  // ---------- puzzle 2: whirligigs ----------

  function spin(s, h) {
    const st = S();
    if (h.page && !st.found[h.id]) {
      audio.creak();
      jolt(h);
      markFound(h.id);
      addItem('notebook');
      commit();
      const n = pagesFound();
      caption(`${h.text} You tug out a torn page and tuck it in your notebook.`, 'good');
      popPage(h, n);
      if (n === pages.length && !st.solved.p2) setTimeout(() => solve('p2'), 1600);
      return;
    }
    audio.whoosh();
    swirl(h);
    caption(h.page ? 'Without that page in the way, it spins free. Wheel-y nice.' : h.text);
  }

  // ---------- puzzle 3: the blueprint ----------

  function pipePoints(d) {
    const pts = [];
    let x = 0;
    let y = 0;
    for (const [, cmd, val] of d.matchAll(/([MHV])([\d.]+(?:\s[\d.]+)?)/g)) {
      const nums = val.split(/\s/).map(Number);
      if (cmd === 'M') [x, y] = nums;
      else if (cmd === 'H') x = nums[0];
      else y = nums[0];
      pts.push([x, y]);
    }
    return pts;
  }

  // where along the pipe (in length units) is the closest point to (px, py)
  function nearest(pts, px, py) {
    let best = { dist: Infinity, at: 0 };
    let run = 0;
    for (let i = 1; i < pts.length; i++) {
      const [x1, y1] = pts[i - 1];
      const [x2, y2] = pts[i];
      const len = Math.hypot(x2 - x1, y2 - y1);
      const t = len ? Math.max(0, Math.min(1, ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / (len * len))) : 0;
      const dist = Math.hypot(x1 + t * (x2 - x1) - px, y1 + t * (y2 - y1) - py);
      if (dist < best.dist) best = { dist, at: run + t * len };
      run += len;
    }
    return { ...best, total: run };
  }

  function openBlueprint() {
    const bp = chapter.blueprint;
    const b = el('div', 'blueprint');
    b.append(el('h2', '', '📐 Outlet tube blueprint'));
    b.append(el('p', 'muted small', 'Tap a pipe to light up its whole run. Pinch or use + to zoom. Plumb the depths.'));
    const scroll = el('div', 'bp-scroll');
    const labels = (row, xs, y, prefix) =>
      xs
        .map(
          (x, i) => `<g class="bp-${row}" data-n="${i + 1}"><rect x="${x - 30}" y="${y - 22}" width="60" height="40" rx="6"/>
            <text x="${x}" y="${y + 8}" text-anchor="middle">${prefix}${i + 1}</text></g>`
        )
        .join('');
    const pipes = bp.pipes.map((p) => `<path class="bp-pipe" d="${p.d}"/>`).join('');
    scroll.innerHTML = `<svg class="bp-svg" viewBox="0 0 ${bp.w} ${bp.h}" role="img" aria-label="Blueprint of tangled, forking pipes joining outlet tubes T1 to T${bp.tubes.length} with generators G1 to G${bp.gens.length}">
      <defs><pattern id="bp-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" class="bp-gridline"/></pattern></defs>
      <rect width="${bp.w}" height="${bp.h}" fill="url(#bp-grid)" class="bp-paper"/>
      <text x="${bp.w / 2}" y="14" text-anchor="middle" class="bp-note">OUTLET TUBES</text>
      <text x="${bp.w / 2}" y="${bp.h - 4}" text-anchor="middle" class="bp-note">GENERATORS</text>
      ${pipes}
      <path class="bp-trace" d=""/>
      ${labels('tube', bp.tubes, 40, 'T')}${labels('gen', bp.gens, bp.h - 40, 'G')}
    </svg>`;
    const svg = scroll.querySelector('svg');
    const trace = svg.querySelector('.bp-trace');
    const paths = bp.pipes.map((p) => pipePoints(p.d));
    // tapping any stretch lights the whole tube: every branch from its outlet to each generator it reaches
    const light = (tube) => {
      const run = tube ? bp.pipes.filter((p) => p.from === tube) : [];
      trace.setAttribute('d', run.map((p) => p.d).join(' '));
      svg.querySelectorAll('.bp-tube, .bp-gen').forEach((g) => g.classList.remove('lit'));
      if (!tube) return;
      svg.querySelector(`.bp-tube[data-n="${tube}"]`).classList.add('lit');
      for (const p of run) svg.querySelector(`.bp-gen[data-n="${p.to}"]`).classList.add('lit');
    };
    svg.addEventListener('click', (ev) => {
      const pt = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse());
      const tubeHit = bp.tubes.findIndex((x) => Math.abs(pt.x - x) < 32 && Math.abs(pt.y - 40) < 24);
      let best = null;
      paths.forEach((pts, i) => {
        const n = nearest(pts, pt.x, pt.y);
        if (!best || n.dist < best.dist) best = { ...n, i };
      });
      const tube = tubeHit >= 0 ? tubeHit + 1 : best && best.dist <= 24 ? bp.pipes[best.i].from : 0;
      if (tube) audio.click(true);
      light(tube);
    });
    b.append(scroll);
    let zoom = 1;
    const setZoom = (z) => {
      zoom = Math.max(1, Math.min(3, z));
      svg.style.width = `${zoom * 100}%`;
    };
    const tools = el('div', 'bp-tools');
    tools.append(button('−', () => setZoom(zoom - 0.5)), button('+', () => setZoom(zoom + 0.5)), button('Done', () => closeModal(), 'control primary'));
    b.append(tools);
    openModal('blueprint', b, { wide: true });
  }

  // ---------- puzzle 4: the valve board ----------

  function wheelSVG(open) {
    const spokes = [0, 60, 120].map((a) => `<rect x="-2" y="-17" width="4" height="34" rx="2" transform="rotate(${a})"/>`).join('');
    return `<svg viewBox="-22 -22 44 44" aria-hidden="true"><g class="wheel-turn${open ? ' open' : ''}"><circle r="18" class="rim"/>${spokes}<circle r="5" class="hub"/></g></svg>`;
  }

  function turnValve(n) {
    audio.unlock();
    const st = S();
    if (st.solved.p4) {
      audio.click(false);
      return caption('Everything is humming. Quit while you\'re a-head.', 'good');
    }
    const before = toggles('valves');
    const was = generatorStatus(valves, before);
    const { on, moved, stuck } = pressToggle(valves, before, n);
    if (stuck) {
      audio.grind();
      document.querySelector(`.valve[data-n="${n}"]`)?.classList.add('shake');
      setTimeout(() => document.querySelector(`.valve[data-n="${n}"]`)?.classList.remove('shake'), 500);
      return caption(`Wheel ${n} grinds and won't budge. Rusted solid. How iron-ic.`, 'bad');
    }
    st.toggles.valves = on;
    commit();
    refresh();
    audio.creak();
    if (on[n - 1]) audio.splash(0.15);
    const now = generatorStatus(valves, on);
    let text = `Wheel ${n} ${on[n - 1] ? 'opens' : 'closes'} tube ${n}.`;
    for (const m of moved.slice(1)) text += ` Wheel ${m} turns with it, ${on[m - 1] ? 'opening' : 'closing'} tube ${m}.`;
    const changes = now.map((g, i) => (g !== was[i] ? `G${i + 1} ${STATUS_TEXT[g]}` : '')).filter(Boolean);
    if (changes.length) text += ` ${list(changes)}.`;
    const over = now.map((g, i) => (g === 'over' ? `G${i + 1}` : '')).filter(Boolean);
    const fixing = now.map((g, i) => (g !== 'off' && repair.includes(`G${i + 1}`) ? `G${i + 1}` : '')).filter(Boolean);
    if (checkAnswer(chapter.locks.valves, statusCode(now))) {
      caption(`${text} The whole dam starts to thrum...`, 'good');
      setTimeout(() => solve('p4'), 1000);
    } else if (over.length) {
      audio.whine();
      caption(`${text} ${list(over)} ${over.length > 1 ? 'are' : 'is'} fed twice. Too much pressure!`, 'bad');
    } else if (fixing.length) {
      caption(`${text} But ${list(fixing)} ${fixing.length > 1 ? 'are' : 'is'} under repair. Somebody's in hot water.`, 'bad');
    } else {
      caption(`${text} ${VALVE_TAILS[presses++ % VALVE_TAILS.length]}`);
    }
  }

  function lampStrip() {
    const gen = status();
    return el(
      'div',
      'lamps',
      gen.map((g, i) => `<span class="lamp ${g}" title="G${i + 1} ${STATUS_TEXT[g]}"><span class="lamp-dot"></span>G${i + 1}</span>`).join('')
    );
  }

  function panel(s, p) {
    if (s.id === 'dam-spillway') {
      const board = el('div', 'valve-board');
      const row = el('div', 'valves');
      const open = toggles('valves');
      for (const h of tubes) {
        const v = button(`${wheelSVG(open[h.n - 1])}<span>${h.n}</span>`, () => turnValve(h.n), `valve${open[h.n - 1] ? ' open' : ''}`);
        v.dataset.n = h.n;
        v.setAttribute('aria-label', `Wheel ${h.n}, tube ${open[h.n - 1] ? 'open' : 'closed'}`);
        row.append(v);
      }
      board.append(row, lampStrip());
      p.append(board);
      p.classList.add('full');
    } else if (s.id === 'generator-hall') {
      p.append(lampStrip());
      p.classList.remove('full');
    } else {
      p.classList.remove('full');
    }
  }

  // ---------- clicks ----------

  function activate(s, h, ev) {
    switch (h.type) {
      case 'channel':
        return pressChannel(s, h);
      case 'whirligig':
        return spin(s, h, ev);
      case 'gag':
        audio.gurgle();
        return caption(h.text);
      case 'blueprint':
        audio.unlock();
        if (!S().solved.p3) {
          addItem('blueprint');
          return solve('p3');
        }
        caption(h.text);
        return openBlueprint();
      case 'valve':
        return turnValve(h.n);
      case 'generator': {
        const gen = status();
        const group = (k) => h.units.filter((u) => gen[u - 1] === k).map((u) => `G${u}`);
        const parts = ['on', 'over', 'off'].filter((k) => group(k).length).map((k) => `${STATUS_TEXT[k][0].toUpperCase()}${STATUS_TEXT[k].slice(1)}: ${list(group(k))}.`);
        const all = h.units.map((u) => gen[u - 1]);
        const tail = all.includes('over')
          ? 'Somebody spun one out of control.'
          : S().solved.p4
            ? 'Running like a dream.'
            : all.every((g) => g === 'off')
              ? 'Down and out.'
              : 'A mixed bag of watts.';
        if (all.includes('over')) audio.whine();
        else if (all.includes('on')) audio.hum(1.5);
        return caption(`${parts.join(' ')} ${tail}`, all.includes('over') ? 'bad' : '');
      }
      default:
        return undefined;
    }
  }

  function onSolve(pid, finale) {
    if (pid === 'p1') {
      audio.splash(0.6);
      setTimeout(openFact, 1400);
    } else if (pid === 'p3') {
      openBlueprint();
    } else if (pid === 'p4') {
      audio.hum(3);
      setTimeout(finale, 2200);
    }
  }

  // ---------- notebook, backpack, dev ----------

  function notebook(b) {
    const found = pages.filter((h) => S().found[h.id]);
    if (!found.length) return;
    b.append(el('h3', '', 'Shift log'));
    const ul = el('ul', 'notes');
    for (const h of found) ul.append(el('li', '', `<strong class="note-number">${esc(h.page)}</strong> must run`));
    if (found.length === pages.length) ul.append(el('li', '', `<strong class="note-number">${repair.join(', ')}</strong> under repair: keep dry`));
    b.append(ul);
  }

  function openItem(item) {
    if (item === 'blueprint') {
      openBlueprint();
      return true;
    }
    return false;
  }

  function collectFor(pid) {
    const st = S();
    const now = Date.now();
    if (pid === 'p1') st.toggles.falls = falls.toggles.map(() => true);
    if (pid === 'p2') {
      pages.forEach((h, i) => (st.found[h.id] ||= now + i));
      addItem('notebook');
    }
    if (pid === 'p3') addItem('blueprint');
    if (pid === 'p4') {
      let on = startToggles(valves);
      for (const n of [1, 4, 7, 8, 9]) on = pressToggle(valves, on, n).on;
      st.toggles.valves = on;
    }
  }

  // ---------- the ending ----------

  // the ending stage is 16:9 with the photo covering it, so a photo's top and bottom are cropped
  const coverY = (y, aspect) => 50 + (y - 50) * ((16 / 9) / aspect);

  // beams from a projector by the river onto the spillway face, which glows with moving colour
  function laserShow() {
    const k = 75.25 / 100;
    const pt = ([x, y]) => `${x},${(y * k).toFixed(2)}`;
    const face = [[53, 47], [70, 45.5], [85, 43.5], [100, 42], [100, 67], [95, 66], [75, 64], [60, 62], [48, 61.5]];
    const [ox, oy] = [36, 78 * k];
    const beams = [[52, 52], [57, 55], [62, 50], [67, 57], [72, 49], [77, 56], [82, 48], [88, 55], [94, 50]]
      .map(([x, y], i) => {
        const len = Math.hypot(x - ox, y * k - oy);
        const deg = (Math.atan2(y * k - oy, x - ox) * 180) / Math.PI;
        return `<line class="beam" x1="${ox}" y1="${oy.toFixed(2)}" x2="${(ox + len).toFixed(2)}" y2="${oy.toFixed(2)}"
          style="--h:${(i * 40) % 360};--a:${deg.toFixed(1)}deg;transform-origin:${ox}px ${oy.toFixed(2)}px;animation-delay:${(-i * 0.37).toFixed(2)}s"/>`;
      })
      .join('');
    const bands = Array.from({ length: 6 }, (_, i) => `<rect class="band" x="${i * 20 - 20}" y="0" width="16" height="76" style="--h:${(i * 60) % 360}"/>`).join('');
    return `<div class="night-sky"></div>
      <svg viewBox="0 0 100 75.25" preserveAspectRatio="xMidYMid slice">
        <defs><clipPath id="spillway-face"><polygon points="${face.map(pt).join(' ')}"/></clipPath></defs>
        <g clip-path="url(#spillway-face)"><g class="bands">${bands}</g></g>
        ${beams}
        <circle class="projector" cx="${ox}" cy="${oy.toFixed(2)}" r="0.9"/>
      </svg>`;
  }

  function playEnding() {
    const b = el('div', 'ending ch2-ending');
    const stage = el('div', 'ending-stage ch2-stage');
    const bg = el('div', 'ch2-bg');
    stage.append(bg);
    const text = el('p', 'ending-text', 'The turbines shudder... the pressure builds...');
    const skip = button('Skip', () => step(5), 'control small');
    b.append(stage, text, skip);
    const timers = [];
    openModal('ending', b, { wide: true, onClose: () => timers.forEach(clearTimeout) });
    const photo = (id) => {
      stage.className = `ending-stage ch2-stage at-${id}`;
      bg.style.backgroundImage = `url('${media(`photos/${id}.jpg`)}')`;
      stage.querySelectorAll('.fx').forEach((n) => n.remove());
    };
    const fx = (html) => {
      const d = el('div', 'fx', html);
      stage.append(d);
      return d;
    };
    let at = -1;
    const step = (n) => {
      if (n <= at) return;
      at = n;
      timers.forEach(clearTimeout);
      timers.length = 0;
      const next = (ms) => timers.push(setTimeout(() => step(n + 1), ms));
      if (n === 0) {
        photo('generator-hall');
        stage.classList.add('dim');
        next(2600);
      } else if (n === 1) {
        stage.classList.remove('dim');
        stage.classList.add('spin');
        audio.hum(6);
        const gen = status();
        for (const [i, [, , , x, y, k]] of chapter.hall.tags.entries()) {
          if (gen[i] === 'off') continue;
          const g = fx('');
          g.className = 'fx gen-glow on';
          g.style.left = `${x}%`;
          g.style.top = `${coverY(y + 6.5 * k, 1600 / 1125)}%`;
          g.style.setProperty('--k', k);
        }
        text.textContent = '...and the six on the log spin up together. Grand Coulee makes more power than any other plant in the US. Hydro-electric slide!';
        next(6500);
      } else if (n === 2) {
        photo('canola-lines');
        fx(`<svg viewBox="0 0 100 64.06" preserveAspectRatio="xMidYMid slice"><path class="current" d="M-2 47.5 C 20 45.5, 40 44.6, 60 44.8 S 90 43.6, 102 43.4"/></svg>`);
        audio.zap(0.2);
        text.textContent = 'The current races out across the fields. Mustard up some applause for the canola!';
        next(5500);
      } else if (n === 3) {
        photo('canola-towers');
        const tops = [
          [15.5, 39],
          [38, 39.5],
          [57.5, 40.5],
          [85, 38.5],
          [96.5, 40]
        ].map(([x, y]) => [x, (y / 100) * 75.25]);
        const wires = tops
          .slice(1)
          .map(([x, y], i) => {
            const [x0, y0] = tops[i];
            return `<path class="wire" style="animation-delay:${0.6 + i * 0.9}s" d="M${x0} ${y0} Q ${(x0 + x) / 2} ${(y0 + y) / 2 + 3} ${x} ${y}"/>`;
          })
          .join('');
        const sparks = tops.map(([x, y], i) => `<circle class="spark" style="animation-delay:${i * 0.9}s" cx="${x}" cy="${y}" r="1.4"/>`).join('');
        fx(`<svg viewBox="0 0 100 75.25" preserveAspectRatio="xMidYMid slice">${wires}${sparks}</svg>`);
        tops.forEach((_, i) => audio.zap(i * 0.9));
        text.textContent = 'Tower by tower, the lines light up all the way to the horizon. Watt a view.';
        next(6000);
      } else if (n === 4) {
        photo('dam-spillway');
        stage.classList.add('night');
        fx(laserShow());
        audio.chime();
        text.textContent = 'And on the dam, the summer laser show kicks off. Totally lit.';
        text.classList.add('shout');
        next(7000);
      } else if (n === 5) {
        stage.className = 'ending-stage map';
        stage.innerHTML = ctx.powerMap(2);
        text.classList.remove('shout');
        text.innerHTML = '<strong>Chapter 2 complete!</strong> The power map lights its second dot. Dam good work!<br><span class="next">Chapter 3 coming soon. Watt\'s next?</span>';
        audio.sparkle();
        [0, 4, 7, 12].forEach((s, i) => audio.mom(s, 'mom-2', 0.3 + i * 0.22));
        const buttons = el('div', 'ending-buttons');
        buttons.append(
          button('Watch again', () => playEnding()),
          button('Chapter 1', () => ctx.switchChapter(1)),
          button('Close', () => closeModal(), 'control primary')
        );
        skip.replaceWith(buttons);
      }
    };
    step(0);
  }

  return {
    decorate,
    activate,
    panel,
    onSolve,
    notebook,
    openItem,
    collectFor,
    playEnding,
    counts: () => ({ p2: pagesFound() }),
    totals: { p2: pages.length },
    openBlueprint
  };
}
