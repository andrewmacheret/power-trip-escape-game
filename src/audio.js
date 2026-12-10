// "Mom Mom Mom" soundboard: real clips from the trip, pitched live with playbackRate.
// Three buses: Mom (never muted), sound effects, and the background music (the only thing the 🎵 toggle touches).
import { semitoneRate } from './lib.js';
import { createMusic } from './music.js';

const SOUNDS = ['mom-1', 'mom-2', 'mom-3', 'mom-trestle'];
const base = import.meta.env.BASE_URL;

let ctx;
let master;
let momBus;
let music;
let musicOn = true;
const buffers = {};
let loading;

function context() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.connect(ctx.destination);
    momBus = ctx.createGain();
    momBus.connect(ctx.destination);
    music = createMusic(ctx);
    music.setOn(musicOn);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function unlock() {
  context();
  if (!loading) {
    loading = Promise.all(
      SOUNDS.map(async (name) => {
        try {
          const res = await fetch(`${base}media/sounds/${name}.m4a`);
          buffers[name] = await ctx.decodeAudioData(await res.arrayBuffer());
        } catch (err) {
          console.warn('Could not load sound', name, err);
        }
      })
    );
  }
  return loading;
}

export function setMusic(on) {
  musicOn = !!on;
  music?.setOn(musicOn);
}

// Turns the music down for `seconds` (a voicemail), or while `hold` is true (a video clip).
export function duck(seconds) {
  music?.duck(seconds);
}

export function holdMusic(hold) {
  music?.hold(hold);
}

// Plays one "Mom" at a pitch, `when` seconds from now.
export async function mom(semitones = 0, sound = 'mom-2', when = 0, gain = 1) {
  await unlock();
  const buffer = buffers[sound];
  if (!buffer) return 0;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = semitoneRate(semitones);
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(g).connect(momBus);
  src.start(ctx.currentTime + when);
  return buffer.duration / src.playbackRate.value;
}

export function randomPitch() {
  const choices = [-12, -9, -5, 0, 4, 7, 10, 12];
  return choices[Math.floor(Math.random() * choices.length)];
}

function tone(freq, start, dur, type = 'sine', gain = 0.15) {
  const c = context();
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0, c.currentTime + start);
  g.gain.linearRampToValueAtTime(gain, c.currentTime + start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
  osc.connect(g).connect(master);
  osc.start(c.currentTime + start);
  osc.stop(c.currentTime + start + dur + 0.05);
}

export function ring() {
  context();
  for (let i = 0; i < 2; i++) {
    tone(440, i * 0.5, 0.35, 'sine', 0.08);
    tone(480, i * 0.5, 0.35, 'sine', 0.08);
  }
  return 1.1;
}

// A crackly burst of phone static where a note should be.
export function staticBurst(when = 0, dur = 0.4) {
  const c = context();
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (Math.random() < 0.08 ? 1 : 0.35);
  const src = c.createBufferSource();
  src.buffer = buf;
  const band = c.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 1800;
  band.Q.value = 0.7;
  const g = c.createGain();
  const t = c.currentTime + when;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.35, t + 0.03);
  g.gain.setValueAtTime(0.35, t + dur - 0.08);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(band).connect(g).connect(master);
  src.start(t);
}

export function beep() {
  context();
  tone(1000, 0, 0.25, 'sine', 0.12);
  return 0.3;
}

export function click(ok = true) {
  context();
  if (ok) {
    tone(660, 0, 0.12, 'triangle', 0.2);
    tone(990, 0.1, 0.2, 'triangle', 0.2);
  } else {
    tone(140, 0, 0.25, 'square', 0.06);
  }
}

export function chime(seconds = 0) {
  context();
  [0, 7, 12, 16, 19].forEach((s, i) => mom(s + 5, 'mom-2', seconds + i * 0.16, 0.6));
}

export function sparkle() {
  context();
  [1318, 1568, 2093].forEach((f, i) => tone(f, i * 0.07, 0.3, 'sine', 0.06));
}

// An electric locomotive humming past: a low drone that swells, with a Doppler drop as it passes.
export function locomotive(duration = 6) {
  const c = context();
  const t = c.currentTime;
  const out = c.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(0.35, t + duration * 0.45);
  out.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  filter.connect(out).connect(master);
  const pan = c.createStereoPanner ? c.createStereoPanner() : null;
  if (pan) {
    pan.pan.setValueAtTime(-0.9, t);
    pan.pan.linearRampToValueAtTime(0.9, t + duration);
    out.disconnect();
    out.connect(pan).connect(master);
  }
  [
    [110, 'sawtooth', 0.25],
    [220, 'sawtooth', 0.12],
    [330, 'triangle', 0.08],
    [880, 'sine', 0.03]
  ].forEach(([freq, type, gain]) => {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq * 1.06, t);
    osc.frequency.setValueAtTime(freq * 1.06, t + duration * 0.45);
    osc.frequency.linearRampToValueAtTime(freq * 0.94, t + duration * 0.6);
    g.gain.value = gain;
    osc.connect(g).connect(filter);
    osc.start(t);
    osc.stop(t + duration + 0.1);
  });
  // two-tone horn as it arrives
  tone(311, duration * 0.3, 0.6, 'sawtooth', 0.05);
  tone(370, duration * 0.3, 0.6, 'sawtooth', 0.05);
}
