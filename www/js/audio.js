// Простые синтезированные звуки через WebAudio (без файлов — меньше вес игры).
import { state } from './state.js';

let ctx = null;

function ac() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur = 0.08, type = 'sine', vol = 0.15, slide = 0, delay = 0) {
  if (!state.settings.sound) return;
  const c = ac(); if (!c) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

let lastPick = 0;
export const sfx = {
  unlock() { ac(); },
  pick() {
    const now = performance.now();
    if (now - lastPick < 40) return;
    lastPick = now;
    tone(260 + Math.random() * 80, 0.06, 'triangle', 0.08, -120);
  },
  scoop() { tone(180, 0.15, 'sawtooth', 0.06, -100); tone(320, 0.1, 'triangle', 0.06, -150, 0.04); },
  full() { tone(200, 0.12, 'square', 0.06); tone(150, 0.18, 'square', 0.06, 0, 0.12); },
  coin() { tone(988, 0.06, 'square', 0.04); tone(1319, 0.12, 'square', 0.04, 0, 0.06); },
  buy() { tone(523, 0.08, 'triangle', 0.1); tone(659, 0.08, 'triangle', 0.1, 0, 0.08); tone(784, 0.15, 'triangle', 0.1, 0, 0.16); },
  error() { tone(140, 0.15, 'sawtooth', 0.07); },
  needle(r) {
    const base = 600 + r * 120;
    for (let i = 0; i <= r + 1; i++) tone(base * Math.pow(1.26, i), 0.12, 'sine', 0.12, 0, i * 0.08);
  },
  reveal() { tone(1200, 0.25, 'sine', 0.08, 600); },
  detector(strength) { tone(400 + strength * 1100, 0.07, 'sine', 0.09 + strength * 0.06); },
  magnet() { tone(90, 0.5, 'sawtooth', 0.08, 300); },
  xray() { tone(300, 0.6, 'sine', 0.08, 1500); },
  melt() { tone(220, 0.25, 'sawtooth', 0.05, -120); tone(660, 0.2, 'sine', 0.08, 300, 0.1); },
  fire() { for (let i = 0; i < 6; i++) tone(80 + Math.random() * 60, 0.4, 'sawtooth', 0.05, -40, i * 0.12); },
  build() { tone(300, 0.06, 'square', 0.05); tone(450, 0.08, 'square', 0.05, 0, 0.07); },
  lighter() { tone(523, 0.15, 'triangle', 0.1); tone(784, 0.15, 'triangle', 0.1, 0, 0.15); tone(1047, 0.3, 'triangle', 0.1, 0, 0.3); },
};

export function vibrate(ms) {
  if (state.settings.vibro && navigator.vibrate) {
    try { navigator.vibrate(ms); } catch (e) {}
  }
}
