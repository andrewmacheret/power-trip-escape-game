// An original, slow, dreamy lounge loop generated live with WebAudio, nothing to download:
// a Rhodes-style electric piano, soft string pads, a twangy baritone guitar drenched in reverb,
// and brushed finger snaps on 2 and 4. All parts and the chord sequence are written for this game.

const BPM = 64;
const BEAT = 60 / BPM;
const BEATS_PER_CHORD = 8;
const VOLUME = 0.27;
const DUCKED = 0.05;

// D minor with a minor-major glow: Dm(maj9), Bbmaj7, Gm9, Asus4 → A7(b9). MIDI note numbers;
// `ep2`/`pad2` take over for the second bar of a chord.
const CHORDS = [
  { root: 38, ep: [53, 57, 61, 64], pad: [62, 65, 69, 73] },
  { root: 34, ep: [53, 57, 62, 64], pad: [62, 65, 69, 70] },
  { root: 43, ep: [53, 57, 58, 62], pad: [62, 65, 67, 70] },
  { root: 45, ep: [55, 62, 64, 69], ep2: [55, 61, 64, 70], pad: [62, 64, 69], pad2: [61, 64, 67, 70] }
];

// Electric piano hits per chord: [beat, which notes, velocity].
const COMP = [
  [0, 'all', 1],
  [2.5, 'top', 0.45],
  [4, 'all', 0.7],
  [6, 'high', 0.4]
];

// Baritone guitar phrases, one per chord: [beat, note, beats held]. A null pass lets the guitar rest.
const PHRASES = [
  [
    [[0, 50, 2], [2, 52, 1], [3, 53, 3.5], [7, 49, 1]],
    [[0, 50, 3], [3, 46, 1], [4, 48, 1], [5, 45, 3]],
    [[0, 43, 2], [2, 46, 1], [3, 50, 4.5]],
    [[0, 52, 2], [2, 50, 1], [3, 49, 4]]
  ],
  [
    [[1, 45, 2], [3, 50, 4.5]],
    [[0, 53, 2], [2, 52, 1.5], [4, 50, 3.5]],
    [[0, 46, 2], [2, 45, 1], [3, 43, 4.5]],
    [[0, 45, 3], [4, 49, 2], [6, 52, 2]]
  ],
  null,
  [
    [[0, 57, 3], [3, 53, 1], [4, 52, 3.5]],
    [[1, 50, 2], [3, 46, 4.5]],
    [[0, 50, 1.5], [1.5, 48, 1.5], [3, 46, 1], [4, 43, 3.5]],
    [[0, 45, 2], [2, 49, 2], [4, 52, 1], [5, 57, 3]]
  ]
];

const freq = (midi) => 440 * 2 ** ((midi - 69) / 12);

// A long, darkening reverb tail: noise that decays and loses its highs as it fades.
function impulse(ctx, seconds = 6, decay = 3) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const p = i / len;
      const k = 0.9 - 0.85 * p;
      lp += k * (Math.random() * 2 - 1 - lp);
      data[i] = lp * (1 - p) ** decay;
    }
  }
  return buf;
}

// A plucked string (Karplus-Strong), rendered once per note and cached.
function pluck(ctx, midi, seconds = 5) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const period = Math.max(2, Math.round(sr / freq(midi) - 0.5));
  const buf = ctx.createBuffer(1, len, sr);
  const y = buf.getChannelData(0);
  let lp = 0;
  for (let i = 0; i < period; i++) {
    lp += 0.6 * (Math.random() * 2 - 1 - lp);
    y[i] = lp;
  }
  for (let i = period; i < len; i++) y[i] = 0.4985 * (y[i - period] + y[i - period - 1 >= 0 ? i - period - 1 : 0]);
  let peak = 0;
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(y[i]));
  for (let i = 0; i < len; i++) y[i] /= peak || 1;
  return buf;
}

function noise(ctx, seconds) {
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function envelope(param, t, peak, attack, release) {
  param.setValueAtTime(0.0001, t);
  param.exponentialRampToValueAtTime(peak, t + attack);
  param.exponentialRampToValueAtTime(0.0001, t + attack + release);
}

export function createMusic(ctx) {
  const out = ctx.createGain();
  out.gain.value = 0;
  out.connect(ctx.destination);

  const reverb = ctx.createConvolver();
  reverb.buffer = impulse(ctx);
  const wet = ctx.createGain();
  wet.gain.value = 0.7;
  reverb.connect(wet).connect(out);

  function bus(level, send) {
    const g = ctx.createGain();
    g.gain.value = level;
    g.connect(out);
    const s = ctx.createGain();
    s.gain.value = send;
    g.connect(s).connect(reverb);
    return g;
  }

  // electric piano, gently auto-panned like an old suitcase amp
  const epBus = bus(0.9, 0.45);
  const epPan = ctx.createStereoPanner();
  epPan.connect(epBus);
  const panLfo = ctx.createOscillator();
  const panDepth = ctx.createGain();
  panLfo.frequency.value = 2.6;
  panDepth.gain.value = 0.35;
  panLfo.connect(panDepth).connect(epPan.pan);
  panLfo.start();

  // string pads breathe through a slow filter sweep
  const padBus = bus(0.52, 0.6);
  const padFilter = ctx.createBiquadFilter();
  padFilter.type = 'lowpass';
  padFilter.frequency.value = 1100;
  padFilter.Q.value = 0.5;
  padFilter.connect(padBus);
  const sweep = ctx.createOscillator();
  const sweepDepth = ctx.createGain();
  sweep.frequency.value = 0.04;
  sweepDepth.gain.value = 400;
  sweep.connect(sweepDepth).connect(padFilter.frequency);
  sweep.start();

  // baritone guitar: twang EQ, tremolo, a slapback echo and a lot of reverb
  const gtrBus = bus(0.75, 1.1);
  const tremolo = ctx.createGain();
  tremolo.gain.value = 0.8;
  const tremLfo = ctx.createOscillator();
  const tremDepth = ctx.createGain();
  tremLfo.frequency.value = 4.2;
  tremDepth.gain.value = 0.2;
  tremLfo.connect(tremDepth).connect(tremolo.gain);
  tremLfo.start();
  const twang = ctx.createBiquadFilter();
  twang.type = 'peaking';
  twang.frequency.value = 1400;
  twang.Q.value = 1.1;
  twang.gain.value = 7;
  const lowCut = ctx.createBiquadFilter();
  lowCut.type = 'highpass';
  lowCut.frequency.value = 70;
  const gtrIn = ctx.createGain();
  gtrIn.connect(lowCut).connect(twang).connect(tremolo).connect(gtrBus);
  const slap = ctx.createDelay(1);
  slap.delayTime.value = BEAT * 0.75;
  const slapBack = ctx.createGain();
  slapBack.gain.value = 0.28;
  tremolo.connect(slap).connect(slapBack).connect(slap);
  slapBack.connect(gtrBus);

  const snapBus = bus(0.32, 0.5);
  const subBus = bus(0.4, 0.1);

  const plucks = {};
  const hiss = noise(ctx, 1);

  let on = false;
  let timer = 0;
  let next = 0;
  let chordIndex = 0;
  let duckUntil = 0;
  let held = false;

  function rhodes(note, t, velocity) {
    const f = freq(note);
    const len = 1.8 + (72 - note) * 0.08;
    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const index = ctx.createGain();
    const amp = ctx.createGain();
    carrier.frequency.value = f;
    mod.frequency.value = f;
    index.gain.setValueAtTime(f * 1.6 * velocity, t);
    index.gain.exponentialRampToValueAtTime(f * 0.15, t + 1.2);
    mod.connect(index).connect(carrier.frequency);
    envelope(amp.gain, t, 0.05 * velocity, 0.006, len);
    carrier.connect(amp).connect(epPan);
    // the bell-like tine at the start of each note
    const tine = ctx.createOscillator();
    const tineAmp = ctx.createGain();
    tine.frequency.value = f * 7;
    envelope(tineAmp.gain, t, 0.006 * velocity, 0.002, 0.25);
    tine.connect(tineAmp).connect(epPan);
    for (const o of [carrier, mod, tine]) {
      o.start(t);
      o.stop(t + len + 0.1);
    }
  }

  function strings(notes, t, seconds) {
    for (const note of notes) {
      for (const detune of [-9, 0, 8]) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = freq(note);
        osc.detune.value = detune;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.009, t + 2.2);
        g.gain.setValueAtTime(0.009, t + seconds - 0.3);
        g.gain.exponentialRampToValueAtTime(0.0001, t + seconds + 2.5);
        osc.connect(g).connect(padFilter);
        osc.start(t);
        osc.stop(t + seconds + 2.6);
      }
    }
  }

  function guitar(note, t, seconds) {
    plucks[note] ||= pluck(ctx, note);
    const src = ctx.createBufferSource();
    src.buffer = plucks[note];
    // a lazy whammy-bar scoop into the note
    src.detune.setValueAtTime(-40, t);
    src.detune.linearRampToValueAtTime(0, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.13, t);
    g.gain.setValueAtTime(0.13, t + seconds);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds + 0.6);
    src.connect(g).connect(gtrIn);
    src.start(t);
    src.stop(t + seconds + 0.7);
  }

  function snap(t, level) {
    const src = ctx.createBufferSource();
    src.buffer = hiss;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 2300;
    band.Q.value = 1.4;
    const g = ctx.createGain();
    envelope(g.gain, t, level, 0.002, 0.09);
    const pan = ctx.createStereoPanner();
    pan.pan.value = 0.25;
    src.connect(band).connect(g).connect(pan).connect(snapBus);
    src.start(t, Math.random() * 0.5, 0.2);
  }

  function brush(t, level) {
    const src = ctx.createBufferSource();
    src.buffer = hiss;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 5500;
    band.Q.value = 0.6;
    const g = ctx.createGain();
    envelope(g.gain, t, level, 0.07, 0.4);
    const pan = ctx.createStereoPanner();
    pan.pan.value = -0.3;
    src.connect(band).connect(g).connect(pan).connect(snapBus);
    src.start(t, Math.random() * 0.4, 0.55);
  }

  function sub(note, t, seconds) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.value = freq(note);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.8);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds + 0.5);
    osc.connect(g).connect(subBus);
    osc.start(t);
    osc.stop(t + seconds + 0.6);
  }

  function playChord(i, t) {
    const chord = CHORDS[i % CHORDS.length];
    const half = (BEATS_PER_CHORD / 2) * BEAT;
    sub(chord.root, t, BEATS_PER_CHORD * BEAT);
    if (chord.pad2) {
      strings(chord.pad, t, half);
      strings(chord.pad2, t + half, half);
    } else {
      strings(chord.pad, t, half * 2);
    }
    for (const [beat, which, velocity] of COMP) {
      const voicing = beat >= BEATS_PER_CHORD / 2 && chord.ep2 ? chord.ep2 : chord.ep;
      const notes = which === 'all' ? voicing : which === 'top' ? voicing.slice(-2) : voicing.slice(-1);
      // roll the chord a little, like a lazy hand
      notes.forEach((n, k) => rhodes(n, t + beat * BEAT + k * 0.035, velocity));
    }
    for (let beat = 0; beat < BEATS_PER_CHORD; beat++) {
      const human = (Math.random() - 0.5) * 0.02;
      brush(t + beat * BEAT, 0.05);
      if (beat % 2 === 1) snap(t + beat * BEAT + human, 0.5);
    }
    const phrase = PHRASES[Math.floor(i / CHORDS.length) % PHRASES.length];
    if (phrase) for (const [beat, note, len] of phrase[i % CHORDS.length]) guitar(note, t + beat * BEAT, len * BEAT);
  }

  function schedule(ahead = 3) {
    while (next < ctx.currentTime + ahead) {
      playChord(chordIndex, next);
      next += BEATS_PER_CHORD * BEAT;
      chordIndex++;
    }
  }

  function level() {
    if (!on) return 0;
    return held || ctx.currentTime < duckUntil ? DUCKED : VOLUME;
  }

  function fadeTo(value, seconds = 1.2) {
    const t = ctx.currentTime;
    out.gain.cancelScheduledValues(t);
    out.gain.setValueAtTime(out.gain.value, t);
    out.gain.linearRampToValueAtTime(value, t + seconds);
  }

  return {
    setOn(value) {
      if (value === on) return;
      on = value;
      if (on) {
        next = Math.max(next, ctx.currentTime + 0.1);
        schedule();
        timer = setInterval(schedule, 1000);
      } else {
        clearInterval(timer);
      }
      fadeTo(level(), on ? 2.5 : 0.8);
    },
    duck(seconds) {
      duckUntil = Math.max(duckUntil, ctx.currentTime + seconds);
      fadeTo(level(), 0.3);
      setTimeout(() => fadeTo(level(), 1.5), seconds * 1000 + 50);
    },
    hold(value) {
      held = value;
      fadeTo(level(), value ? 0.3 : 1.5);
    },
    // schedules `seconds` of music at once, for rendering offline previews
    scheduleAhead(seconds) {
      schedule(seconds);
    }
  };
}
