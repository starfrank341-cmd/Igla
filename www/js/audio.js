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

// шум для «шуршания» соломы (буфер создаётся один раз)
let noiseBuf = null;
function noise(c) {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) { last = last * 0.55 + (Math.random() * 2 - 1) * 0.45; d[i] = last; }
  }
  return noiseBuf;
}

// мягкий шорох сена: отфильтрованный шум с хрустящими щелчками
function rustle(vol = 0.5, dur = 0.22) {
  if (!state.settings.sound) return;
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  const src = c.createBufferSource();
  src.buffer = noise(c);
  src.playbackRate.value = 0.8 + Math.random() * 0.4;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(2200 + Math.random() * 1200, t);
  bp.frequency.exponentialRampToValueAtTime(900 + Math.random() * 400, t + dur);
  bp.Q.value = 0.9;
  const hp = c.createBiquadFilter();
  hp.type = 'highpass'; hp.frequency.value = 500;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  const n = 3 + (Math.random() * 3 | 0);
  for (let i = 0; i < n; i++) {
    const tt = t + (i / n) * dur * 0.8 + Math.random() * 0.02;
    g.gain.linearRampToValueAtTime(vol * (0.5 + Math.random() * 0.5) * 0.35, tt + 0.008);
    g.gain.linearRampToValueAtTime(vol * 0.06, tt + 0.03);
  }
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(hp).connect(bp).connect(g).connect(c.destination);
  src.start(t, Math.random() * 0.25);
  src.stop(t + dur + 0.02);
}

// «голос» животного: осциллятор с плавной линией высоты (+вибрато) через форманты (полосовые фильтры) —
// мягче и живее простых пищащих тонов
function voice({ delay = 0, type = 'sawtooth', freqs, dur, vol, formants, lp = 2200, lpStart = 0, vib = 0, vibRate = 5.5 }) {
  if (!state.settings.sound || vol <= 0.0005) return;
  const c = ac(); if (!c) return;
  const t0 = c.currentTime + delay;
  const o = c.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(freqs[0], t0);
  for (let i = 1; i < freqs.length; i++) o.frequency.linearRampToValueAtTime(freqs[i], t0 + dur * i / (freqs.length - 1));
  if (vib) {
    const lfo = c.createOscillator(), lg = c.createGain();
    lfo.frequency.value = vibRate; lg.gain.value = vib;
    lfo.connect(lg).connect(o.frequency); lfo.start(t0); lfo.stop(t0 + dur + 0.1);
  }
  const lpf = c.createBiquadFilter(); lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(lpStart || lp, t0);
  if (lpStart) lpf.frequency.linearRampToValueAtTime(lp, t0 + Math.min(0.25, dur * 0.3));   // «м-» — рот открывается
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.12, dur * 0.25));
  g.gain.setValueAtTime(vol, t0 + dur * 0.68);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(lpf);
  for (const [f, q, k] of formants) {
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
    const fg = c.createGain(); fg.gain.value = k;
    lpf.connect(bp).connect(fg).connect(g);
  }
  g.connect(c.destination);
  o.start(t0); o.stop(t0 + dur + 0.05);
}

let lastPick = 0;
let rainNode = null;
export const sfx = {
  unlock() { ac(); },
  pick() {
    const now = performance.now();
    if (now - lastPick < 40) return;
    lastPick = now;
    rustle(0.55, 0.2 + Math.random() * 0.08);
  },
  // продажа: громкость зависит от расстояния до скупки (дальше 18 м — не слышно)
  coinAt(dist) {
    const k = 1 - dist / 18;
    if (k <= 0) return;
    const v = 0.045 * k * k;
    tone(988, 0.06, 'square', v); tone(1319, 0.12, 'square', v, 0, 0.06);
  },
  // курица (громкость по расстоянию), кот, ворона, находка, золотой час
  // курица: «ко-ко-ко» и иногда протяжное «кудах»; тише с расстоянием (дальше 14 м — не слышно)
  cluck(dist = 3) {
    const k = Math.max(0, 1 - dist / 14);
    if (k <= 0) return;
    const v = 0.11 * k * k, base = 480 + Math.random() * 90;
    const F = [[950, 5, 1], [1900, 7, 0.45], [3000, 9, 0.12]];
    const n = 2 + (Math.random() * 3 | 0);
    for (let i = 0; i < n; i++) voice({ delay: i * (0.12 + Math.random() * 0.04), freqs: [base * 1.05, base * 1.25, base * 0.95], dur: 0.085, vol: v * 0.9, formants: F, lp: 3200 });
    if (Math.random() < 0.35) voice({ delay: n * 0.14 + 0.05, freqs: [base * 1.1, base * 1.75, base * 1.5], dur: 0.38, vol: v, formants: F, lp: 3400, vib: 12, vibRate: 9 });
  },
  // корова: мягкое протяжное «му-у»; у каждой коровы чуть свой голос (pitch)
  moo(dist = 3, pitch = 1) {
    const k = Math.max(0, 1 - dist / 26);
    if (k <= 0) return;
    const p = pitch * (0.95 + Math.random() * 0.1), d = 1.0 + Math.random() * 0.5;
    voice({ freqs: [100 * p, 132 * p, 126 * p, 96 * p], dur: d, vol: 0.13 * k * k, type: 'sawtooth',
      formants: [[320, 3.5, 1.3], [720, 4.5, 0.7], [1450, 6, 0.18]], lp: 1500, lpStart: 260, vib: 2.5, vibRate: 5 });
  },
  meow() { tone(700, 0.35, 'sine', 0.08, 300); tone(1000, 0.25, 'sine', 0.05, -400, 0.2); },
  caw() { for (let i = 0; i < 2; i++) tone(420, 0.18, 'sawtooth', 0.06, -180, i * 0.25); },
  find() { tone(1320, 0.06, 'triangle', 0.08); tone(1760, 0.1, 'triangle', 0.08, 0, 0.06); tone(2093, 0.14, 'triangle', 0.06, 0, 0.12); },
  golden() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.18, 'triangle', 0.08, 0, i * 0.09)); },
  claim() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12, 'square', 0.04, 0, i * 0.07)); },
  // шум дождя (постоянный, громкость = сила дождя)
  rain(k) {
    if (!state.settings.sound || k < 0.02) { if (rainNode) rainNode.g.gain.value = 0; return; }
    const c = ac(); if (!c) return;
    if (!rainNode) {
      const src = c.createBufferSource(); src.buffer = noise(c); src.loop = true;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
      const g = c.createGain(); g.gain.value = 0;
      src.connect(lp).connect(g).connect(c.destination); src.start();
      rainNode = { src, g };
    }
    rainNode.g.gain.value = 0.05 * k;
  },
  // сеноед нашёл иглу: звон + чихание и остановка мотора
  stall() {
    tone(1500, 0.15, 'sine', 0.1); tone(2000, 0.25, 'sine', 0.08, 0, 0.1);
    for (let i = 0; i < 4; i++) tone(70 - i * 8, 0.12, 'sawtooth', 0.09 - i * 0.015, -20, 0.3 + i * 0.16);
    tone(55, 0.5, 'sawtooth', 0.05, -30, 0.95);
  },
  // полив из лейки: мягкое журчание (шум через низкочастотный фильтр с «бульканьем»)
  water() {
    if (!state.settings.sound) return;
    const c = ac(); if (!c) return;
    const t = c.currentTime, dur = 0.9;
    const src = c.createBufferSource(); src.buffer = noise(c); src.loop = true; src.playbackRate.value = 0.6;
    const lp = c.createBiquadFilter(); lp.type = 'bandpass'; lp.Q.value = 1.4;
    lp.frequency.setValueAtTime(900, t);
    for (let i = 0; i < 8; i++) lp.frequency.linearRampToValueAtTime(700 + Math.random() * 900, t + (i + 1) * dur / 9);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09, t + 0.12);
    g.gain.setValueAtTime(0.09, t + dur - 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(lp).connect(g).connect(c.destination); src.start(t); src.stop(t + dur + 0.05);
  },
  // сбор урожая: шорох листвы + два коротких «щелчка»
  harvest() { rustle(0.7, 0.3); tone(660, 0.07, 'triangle', 0.06, 0, 0.05); tone(880, 0.09, 'triangle', 0.06, 0, 0.12); },
  // посадка: глухой «тук» лопатки в землю
  plant() { tone(150, 0.1, 'sine', 0.12, -60); rustle(0.35, 0.15); },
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
