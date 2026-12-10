// An original, slow, dreamy synth loop generated live with WebAudio: warm pads, a soft bass,
// and a sparse vibraphone-ish arpeggio drifting through a long reverb. No samples, nothing to download.

const CHORD_SECONDS = 9;
const VOLUME = 0.2;
const DUCKED = 0.04;

// E minor drift: Em9, Cmaj7, Am9, B7sus4 (MIDI note numbers).
const CHORDS = [
  { bass: 40, pad: [52, 55, 59, 62, 66], bells: [71, 74, 78, 79, 83] },
  { bass: 36, pad: [52, 55, 59, 60, 64], bells: [67, 71, 72, 76, 79] },
  { bass: 33, pad: [52, 55, 57, 60, 64], bells: [69, 71, 72, 76, 79] },
  { bass: 35, pad: [52, 54, 57, 59, 64], bells: [66, 69, 71, 76, 78] }
];

// Which bell tones play in each chord, as [beat, index into bells]; one beat is 1.5 s.
const PATTERNS = [
  [[0, 0], [1, 2], [2.5, 1], [4, 3]],
  [[0.5, 2], [2, 0], [3, 4], [5, 1]],
  [[0, 1], [1.5, 3], [3, 2]],
  [[0.5, 4], [2, 3], [3.5, 1], [5, 0]]
];

const freq = (midi) => 440 * 2 ** ((midi - 69) / 12);

function impulse(ctx, seconds = 4, decay = 2.6) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** decay;
  }
  return buf;
}

export function createMusic(ctx) {
  const out = ctx.createGain();
  out.gain.value = 0;
  out.connect(ctx.destination);

  const reverb = ctx.createConvolver();
  reverb.buffer = impulse(ctx);
  const wet = ctx.createGain();
  wet.gain.value = 0.55;
  reverb.connect(wet).connect(out);

  const dry = ctx.createGain();
  dry.gain.value = 0.5;
  dry.connect(out);
  dry.connect(reverb);

  // a slow filter sweep keeps the pads breathing
  const padFilter = ctx.createBiquadFilter();
  padFilter.type = 'lowpass';
  padFilter.frequency.value = 700;
  padFilter.Q.value = 0.8;
  const lfo = ctx.createOscillator();
  const lfoDepth = ctx.createGain();
  lfo.frequency.value = 0.05;
  lfoDepth.gain.value = 350;
  lfo.connect(lfoDepth).connect(padFilter.frequency);
  lfo.start();
  padFilter.connect(dry);

  // the bells echo through a feedback delay
  const delay = ctx.createDelay(2);
  delay.delayTime.value = 0.75;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.35;
  const bellBus = ctx.createGain();
  bellBus.connect(dry);
  bellBus.connect(delay);
  delay.connect(feedback).connect(delay);
  delay.connect(reverb);

  let on = false;
  let timer = 0;
  let next = 0;
  let chord = 0;
  let duckUntil = 0;
  let held = false;

  function pad(note, t) {
    for (const detune of [-7, 6]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = freq(note);
      osc.detune.value = detune;
      const end = t + CHORD_SECONDS + 2.5;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.03, t + 3);
      g.gain.setValueAtTime(0.03, t + CHORD_SECONDS - 0.5);
      g.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(g).connect(padFilter);
      osc.start(t);
      osc.stop(end + 0.1);
    }
  }

  function bass(note, t) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq(note);
    const end = t + CHORD_SECONDS + 1;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 1.5);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(g).connect(dry);
    osc.start(t);
    osc.stop(end + 0.1);
  }

  function bell(note, t) {
    for (const [mult, level] of [
      [1, 0.07],
      [4, 0.012]
    ]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq(note) * mult;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(level, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (mult === 1 ? 2.8 : 0.8));
      osc.connect(g).connect(bellBus);
      osc.start(t);
      osc.stop(t + 3);
    }
  }

  function schedule() {
    while (next < ctx.currentTime + 3) {
      const c = CHORDS[chord % CHORDS.length];
      c.pad.forEach((n) => pad(n, next));
      bass(c.bass, next);
      for (const [beat, i] of PATTERNS[chord % PATTERNS.length]) bell(c.bells[i], next + beat * 1.5);
      next += CHORD_SECONDS;
      chord++;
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
    }
  };
}
