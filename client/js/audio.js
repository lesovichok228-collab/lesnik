// Звук: музыка, джинглы и эффекты целиком синтезом на WebAudio; реплики бойцов и диктор из assets/voice.
import { CH } from '../shared/const.js';
import { PHR } from './phrases.js';

const DIR = new URL('../assets/voice/', import.meta.url).href;
const VER = '9b9b36ed'; // меняет tools/extract-voice.mjs: файлы лежат в кеше неделю, а смещения должны совпасть
const FAR = 46, MAXFX = 20, MAXSAY = 3, KEEP = 56;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), rnd = (a, b) => a + Math.random() * (b - a);

let C = null, bus = null, NB = null; // контекст, шины, белый шум
const L = { x: 0, z: 0, yaw: 0 }, VOL = { sfx: 1, voice: 1, music: 0.7 };
const live = new Map(), lastAt = new Map(); // имя → [когда закончится]; имя → когда играло
let lastStep = 0;

function graph() {
  const g = v => { const n = C.createGain(); n.gain.value = v; return n; };
  bus = { all: g(1), sfx: g(VOL.sfx), voice: g(VOL.voice), music: g(VOL.music), rev: g(0.5), mus: g(1), drive: C.createWaveShaper(), amb: g(0) };
  const cmp = C.createDynamicsCompressor();
  cmp.threshold.value = -14;
  cmp.ratio.value = 6;
  cmp.attack.value = 0.003;
  cmp.release.value = 0.18;
  // последний рубеж: до 0.75 ровно, выше мягко прижимаем, на выходе никогда не больше 0.97
  const lim = C.createWaveShaper(), pad = C.createGain(), lc = new Float32Array(4097);
  for (let i = 0; i < 4097; i++) { const x = (i / 2048 - 1) * 2, a = Math.abs(x); lc[i] = Math.sign(x) * (a < 0.75 ? a : 0.75 + 0.22 * Math.tanh((a - 0.75) / 0.22)); }
  lim.curve = lc;
  pad.gain.value = 0.5;
  bus.all.connect(cmp).connect(pad).connect(lim).connect(C.destination);
  bus.out = lim;
  // лёгкий перегруз: удары плотнее и слышны на динамике телефона
  const cv = new Float32Array(1025);
  for (let i = 0; i < 1025; i++) cv[i] = Math.tanh((i / 512 - 1) * 2.2) / Math.tanh(2.2);
  bus.drive.curve = cv;
  bus.sfx.connect(bus.drive).connect(bus.all);
  bus.voice.connect(bus.all);
  bus.music.connect(bus.all);
  bus.amb.connect(bus.music);
  bus.mus.connect(bus.music);
  const n = C.sampleRate;
  NB = C.createBuffer(1, n * 2, n);
  const d = NB.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // короткое эхо зимнего двора
  const ir = C.createBuffer(1, (n * 0.7) | 0, n), q = ir.getChannelData(0);
  for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / q.length, 3) * 0.6;
  const cv2 = C.createConvolver(), lp = C.createBiquadFilter();
  cv2.buffer = ir;
  lp.frequency.value = 2600;
  bus.rev.connect(cv2).connect(lp).connect(bus.all);
}

// ---------- кирпичики ----------
// шум: t, длительность, громкость, фильтр, частота [→ to], q
function N(out, t, d, v, type, f, o = {}) {
  const s = C.createBufferSource(), b = C.createBiquadFilter(), g = C.createGain(), a = o.a || 0.002;
  s.buffer = NB;
  s.loop = true;
  b.type = type;
  b.Q.value = o.q || 0.8;
  b.frequency.setValueAtTime(f, t);
  if (o.to) b.frequency.exponentialRampToValueAtTime(o.to, t + d);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(v, t + a);
  g.gain.exponentialRampToValueAtTime(0.0005, t + d);
  s.connect(b).connect(g).connect(out);
  s.start(t, Math.random() * 1.5);
  s.stop(t + d + 0.02);
}
// тон: волна, частота → to
function O(out, t, d, v, type, f, o = {}) {
  const s = C.createOscillator(), g = C.createGain(), a = o.a || 0.003;
  let x = s;
  s.type = type;
  s.frequency.setValueAtTime(f, t);
  if (o.mid) {
    s.frequency.exponentialRampToValueAtTime(o.mid, t + d * 0.35);
    s.frequency.exponentialRampToValueAtTime(o.to || f, t + d);
  } else if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + (o.td || d));
  if (o.vib) {
    const l = C.createOscillator(), lg = C.createGain();
    l.frequency.value = o.vib;
    lg.gain.value = o.vd || f * 0.06;
    l.connect(lg).connect(s.frequency);
    l.start(t);
    l.stop(t + d + 0.02);
  }
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(v, t + a);
  if (o.hold) g.gain.setValueAtTime(v, t + d * o.hold);
  g.gain.exponentialRampToValueAtTime(0.0005, t + d);
  if (o.lp || o.bp) {
    const b = C.createBiquadFilter();
    b.type = o.lp ? 'lowpass' : 'bandpass';
    b.frequency.value = o.lp || o.bp;
    b.Q.value = o.q || 1;
    x = s.connect(b);
  }
  x.connect(g).connect(out);
  s.start(t);
  s.stop(t + d + 0.02);
}
// голос с формантами: рык, крик, «РЕФ»
function V(out, t, d, v, f0, f1, f2, form, o = {}) {
  const s = C.createOscillator(), g = C.createGain(), am = C.createOscillator(), ag = C.createGain();
  s.type = 'sawtooth';
  s.frequency.setValueAtTime(f0, t);
  s.frequency.linearRampToValueAtTime(f1, t + d * 0.4);
  s.frequency.linearRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(0.001, t);
  g.gain.linearRampToValueAtTime(v, t + (o.a || 0.04));
  g.gain.setValueAtTime(v, t + d * 0.65);
  g.gain.linearRampToValueAtTime(0.001, t + d);
  am.frequency.value = o.rough || 27;
  ag.gain.value = v * (o.rd === undefined ? 0.5 : o.rd);
  am.connect(ag).connect(g.gain);
  form.forEach(([f, q, k]) => {
    const b = C.createBiquadFilter(), bg = C.createGain();
    b.type = 'bandpass';
    b.frequency.value = f;
    b.Q.value = q;
    bg.gain.value = k;
    s.connect(b).connect(bg).connect(g);
  });
  g.connect(out);
  s.start(t);
  am.start(t);
  s.stop(t + d + 0.01);
  am.stop(t + d + 0.01);
}
// толпа: несколько голосов через общие форманты. bend [в середине, в конце] множители высоты
function choir(out, t, d, v, fs, bend, form, k, a) {
  const g = C.createGain(), m = C.createGain();
  m.gain.value = 1 / fs.length;
  g.gain.setValueAtTime(0.001, t);
  g.gain.linearRampToValueAtTime(v, t + a);
  g.gain.setValueAtTime(v, t + d * 0.6);
  g.gain.linearRampToValueAtTime(0.001, t + d);
  for (const f of fs) {
    const s = C.createOscillator(), b = f * k * rnd(0.96, 1.04), z = rnd(0, 0.07);
    s.type = 'sawtooth';
    s.frequency.setValueAtTime(b, t);
    s.frequency.linearRampToValueAtTime(b * bend[0], t + d * 0.38 + z);
    s.frequency.linearRampToValueAtTime(b * bend[1], t + d);
    s.connect(m);
    s.start(t + z);
    s.stop(t + d + 0.02);
  }
  for (const [f, q, e] of form) { const b = C.createBiquadFilter(), h = C.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q * 0.7; h.gain.value = e; m.connect(b).connect(h).connect(g); }
  g.connect(out);
}
const AH = [[700, 5, 1.6], [1200, 7, 1.1], [2600, 8, 0.5]], EH = [[560, 7, 2.2], [1750, 9, 1.5], [2600, 9, 0.8]], OO = [[330, 5, 1.8], [800, 7, 1], [2300, 8, 0.25]];
const mid = n => 440 * Math.pow(2, (n - 69) / 12);
const arp = (o, t, ns, dt, d, v, w = 'square', x) => ns.forEach((n, i) => O(o, t + i * dt, d, v, w, mid(n), x));

// ---------- эффекты: [длительность, важность, функция(out, t, k высота), эхо] ----------
const FX = {
  swing: [0.2, 1, (o, t, k) => { N(o, t, 0.17, 0.8, 'bandpass', 700 * k, { to: 2600 * k, q: 1.6, a: 0.05 }); N(o, t + 0.03, 0.12, 0.1, 'highpass', 4000); }],
  hit: [0.22, 3, (o, t, k) => {
    N(o, t, 0.035, 0.9, 'highpass', 1800);
    N(o, t, 0.11, 0.85, 'lowpass', 1500 * k, { to: 260 });
    O(o, t, 0.16, 0.95, 'sine', 210 * k, { to: 52, td: 0.09 });
    O(o, t, 0.05, 0.25, 'square', 430 * k, { to: 120, lp: 1800 });
  }],
  heavy: [0.5, 4, (o, t, k) => {
    N(o, t, 0.05, 1, 'highpass', 1300);
    N(o, t, 0.24, 1, 'lowpass', 1100 * k, { to: 130 });
    O(o, t, 0.36, 1.1, 'sine', 165 * k, { to: 34, td: 0.2 });
    O(o, t, 0.12, 0.4, 'triangle', 300 * k, { to: 70 });
    for (let i = 0; i < 4; i++) N(o, t + 0.04 + i * 0.025, 0.03, 0.3, 'bandpass', rnd(1400, 3400), { q: 3 });
  }, 0.35],
  block: [0.3, 3, (o, t, k) => {
    N(o, t, 0.03, 0.6, 'highpass', 3200);
    O(o, t, 0.1, 0.4, 'sine', 170, { to: 80 });
    [1180, 1790, 2630].forEach((f, i) => O(o, t, 0.24 - i * 0.05, 0.13 - i * 0.03, 'triangle', f * k, { to: f * k * 0.96 }));
  }, 0.15],
  dodge: [0.26, 2, (o, t, k) => { N(o, t, 0.22, 0.75, 'bandpass', 2200 * k, { to: 450, q: 1.2, a: 0.03 }); N(o, t + 0.12, 0.1, 0.2, 'lowpass', 900); }],
  throw: [0.26, 2, (o, t, k) => { N(o, t, 0.2, 0.8, 'bandpass', 600 * k, { to: 2000 * k, q: 2, a: 0.04 }); O(o, t, 0.14, 0.14, 'sine', 260 * k, { to: 520 * k, a: 0.03 }); }],
  boom: [1.1, 5, (o, t, k) => {
    N(o, t, 0.04, 1, 'highpass', 900);
    N(o, t, 0.85, 1.2, 'lowpass', 1700 * k, { to: 70 });
    O(o, t, 0.7, 1.3, 'sine', 120 * k, { to: 26, td: 0.45 });
    O(o, t, 0.2, 0.5, 'sawtooth', 90, { to: 35, lp: 500 });
    for (let i = 0; i < 7; i++) N(o, t + rnd(0.12, 0.75), 0.04, 0.22, 'bandpass', rnd(900, 3800), { q: 4 });
  }, 0.7],
  slam: [0.8, 5, (o, t, k) => {
    O(o, t, 0.6, 1.3, 'sine', 105 * k, { to: 28, td: 0.3 });
    N(o, t, 0.4, 1.1, 'lowpass', 700 * k, { to: 80 });
    N(o, t, 0.04, 0.8, 'bandpass', 1800);
    N(o, t + 0.05, 0.6, 0.3, 'bandpass', 2600, { to: 700, a: 0.06 }); // снег сыплется
  }, 0.5],
  yell: [0.75, 4, (o, t, k) => { V(o, t, 0.62, 1.1, 170 * k, 290 * k, 180 * k, AH, { rough: 42 }); N(o, t, 0.6, 0.25, 'bandpass', 1500, { q: 1, a: 0.06 }); }, 0.6],
  dash: [0.45, 3, (o, t, k) => { N(o, t, 0.4, 0.95, 'bandpass', 380 * k, { to: 2900 * k, q: 1.1, a: 0.08 }); O(o, t, 0.34, 0.3, 'sawtooth', 70 * k, { to: 190 * k, lp: 700, a: 0.03 }); }],
  heal: [0.8, 3, (o, t) => { arp(o, t, [64, 67, 71, 76], 0.08, 0.42, 0.2, 'triangle'); arp(o, t + 0.04, [76, 79, 83, 88], 0.08, 0.26, 0.05, 'sine'); }, 0.4],
  buff: [0.7, 3, (o, t, k) => { O(o, t, 0.55, 0.5, 'sawtooth', 75 * k, { to: 260 * k, lp: 1300, a: 0.05, vib: 18 }); arp(o, t + 0.12, [57, 64, 69], 0.07, 0.3, 0.14); }, 0.25],
  invis: [0.6, 2, (o, t) => { O(o, t, 0.5, 0.28, 'sine', 1300, { to: 210, vib: 11 }); N(o, t, 0.5, 0.2, 'bandpass', 5200, { to: 700, q: 2 }); }, 0.5],
  blink: [0.35, 3, (o, t, k) => { O(o, t, 0.12, 0.34, 'square', 220 * k, { to: 1500 * k, lp: 3600 }); O(o, t + 0.11, 0.18, 0.4, 'sine', 900 * k, { to: 110 }); N(o, t + 0.1, 0.12, 0.4, 'bandpass', 2400, { to: 600 }); }, 0.3],
  pull: [0.6, 3, (o, t) => { [0, 0.13].forEach(d => O(o, t + d, 0.11, 0.5, 'square', 2350, { bp: 2350, q: 3, vib: 32, vd: 160, hold: 0.7 })); N(o, t + 0.24, 0.3, 0.5, 'bandpass', 2400, { to: 420, q: 1.5, a: 0.02 }); }, 0.35],
  trap: [0.4, 4, (o, t) => {
    N(o, t, 0.04, 1, 'highpass', 2600);
    [820, 1370, 2210, 3300].forEach((f, i) => O(o, t, 0.32 - i * 0.05, 0.22, 'square', f, { to: f * 0.93, lp: 5200 }));
    O(o, t, 0.12, 0.8, 'sine', 180, { to: 60 });
    O(o, t + 0.05, 0.2, 0.12, 'triangle', 1900, { to: 1750 });
  }, 0.3],
  trapset: [0.3, 2, (o, t) => [0, 0.09, 0.17].forEach((d, i) => { N(o, t + d, 0.03, 0.35, 'bandpass', 2600 + i * 500, { q: 3 }); O(o, t + d, 0.05, 0.12, 'square', 700 + i * 180, { to: 400, lp: 3000 }); })],
  pick: [0.22, 2, (o, t) => { O(o, t, 0.08, 0.2, 'square', 523); O(o, t + 0.065, 0.13, 0.2, 'square', 784); }],
  ref: [0.75, 5, (o, t, k) => {
    // «РЕФ!» и медь следом
    V(o, t, 0.31, 1.2, 135 * k, 215 * k, 150 * k, EH, { rd: 0.7 });
    N(o, t + 0.28, 0.17, 0.42, 'bandpass', 5200, { q: 0.6 });
    arp(o, t + 0.36, [60, 67, 72], 0.07, 0.24, 0.14, 'sawtooth', { lp: 2600 });
  }, 0.5],
  kill: [0.5, 5, (o, t) => { O(o, t, 0.2, 1, 'sine', 140, { to: 40 }); N(o, t, 0.08, 0.7, 'lowpass', 2200); arp(o, t + 0.05, [69, 76, 81], 0.06, 0.2, 0.17); }, 0.25],
  death: [0.9, 4, (o, t, k) => { V(o, t, 0.5, 0.9, 210 * k, 170 * k, 70 * k, OO, { rough: 21 }); N(o, t + 0.42, 0.3, 0.8, 'lowpass', 500, { to: 90 }); O(o, t + 0.42, 0.25, 0.8, 'sine', 100, { to: 38 }); }, 0.3],
  spawn: [0.6, 2, (o, t) => { O(o, t, 0.45, 0.25, 'triangle', 180, { to: 720, a: 0.05 }); N(o, t, 0.5, 0.18, 'bandpass', 600, { to: 4200, q: 2, a: 0.1 }); O(o, t + 0.32, 0.2, 0.18, 'square', 880, { lp: 3000 }); }, 0.3],
  step: [0.09, 0, (o, t, k) => { N(o, t, 0.05, 0.4, 'bandpass', 1500 * k, { q: 1.4, to: 700 }); N(o, t + 0.025, 0.05, 0.25, 'bandpass', 3100 * k, { q: 2 }); }],
  ui: [0.07, 4, (o, t) => { O(o, t, 0.05, 0.12, 'square', 660, { to: 880, lp: 3500 }); }],
  truck: [2.1, 5, (o, t) => {
    // фура: гудок, дизель и воздух следом
    [185, 233, 277].forEach(f => O(o, t, 0.95, 0.24, 'sawtooth', f, { to: f * 0.95, lp: 1700, hold: 0.8, a: 0.03 }));
    O(o, t, 1.9, 0.5, 'sawtooth', 58, { mid: 96, to: 42, lp: 420, vib: 23, vd: 9, a: 0.1 });
    N(o, t, 1.9, 0.5, 'lowpass', 500, { to: 180, a: 0.35 });
    N(o, t + 1.45, 0.5, 0.25, 'highpass', 3600, { a: 0.02 });
  }, 0.4],
  round: [1.4, 9, (o, t) => { // к бою: гонг и фанфара
    O(o, t, 1.2, 0.5, 'sine', 98, { to: 92 });
    [196, 311, 523].forEach(f => O(o, t, 1, 0.09, 'triangle', f));
    [[57, 0], [57, 0.14], [64, 0.28], [69, 0.42], [72, 0.56]].forEach(([n, d], i) => { O(o, t + d, i > 3 ? 0.6 : 0.16, 0.17, 'square', mid(n), { lp: 2600 }); O(o, t + d, 0.2, 0.25, 'triangle', mid(n - 24)); });
    [0, 0.28, 0.56].forEach(d => N(o, t + d, 0.12, 0.4, 'lowpass', 900));
  }, 0.4],
  end: [2.4, 9, (o, t) => {
    [[69, 0], [72, 0.16], [76, 0.32], [81, 0.48], [79, 0.72], [81, 0.96]].forEach(([n, d], i) => { const x = i > 4 ? 1.1 : 0.2; O(o, t + d, x, 0.16, 'square', mid(n), { lp: 3000, vib: i > 4 ? 6 : 0, vd: 5 }); O(o, t + d, x, 0.09, 'square', mid(n - 5), { lp: 2200 }); });
    [45, 41, 43, 45].forEach((n, i) => O(o, t + i * 0.32, 0.4, 0.4, 'triangle', mid(n)));
    N(o, t + 0.96, 0.9, 0.3, 'highpass', 5000);
  }, 0.4],
  // ---------- потасовка: мультяшные звуки ----------
  jump: [0.24, 2, (o, t, k) => { O(o, t, 0.2, 0.42, 'triangle', 230 * k, { to: 640 * k, a: 0.008 }); O(o, t, 0.12, 0.1, 'square', 460 * k, { to: 1250 * k, lp: 2400 }); N(o, t, 0.07, 0.2, 'bandpass', 1500); }],
  dive: [0.42, 2, (o, t, k) => { O(o, t, 0.36, 0.3, 'sine', 760 * k, { mid: 1150 * k, to: 280 * k, a: 0.02 }); N(o, t, 0.36, 0.7, 'bandpass', 900 * k, { to: 3000 * k, q: 1.2, a: 0.08 }); }],
  land: [0.2, 1, (o, t, k) => { O(o, t, 0.14, 0.8, 'sine', 190 * k, { to: 62, td: 0.07 }); N(o, t, 0.09, 0.5, 'lowpass', 900 * k, { to: 200 }); O(o, t + 0.03, 0.09, 0.1, 'square', 210 * k, { to: 330 * k, lp: 900 }); }],
  grab: [0.24, 3, (o, t, k) => { O(o, t, 0.07, 0.5, 'sine', 300 * k, { to: 900 * k }); N(o, t + 0.05, 0.04, 0.6, 'bandpass', 1700, { q: 2 }); O(o, t + 0.07, 0.13, 0.35, 'triangle', 520 * k, { to: 170 * k }); }],
  whack1: [0.2, 3, (o, t, k) => { N(o, t, 0.03, 0.9, 'highpass', 2200); N(o, t, 0.08, 0.7, 'bandpass', 1300 * k, { q: 1 }); O(o, t, 0.12, 0.7, 'sine', 260 * k, { to: 80, td: 0.06 }); O(o, t + 0.03, 0.12, 0.13, 'square', 520 * k, { to: 300 * k, lp: 2000 }); }],
  whack2: [0.36, 3, (o, t, k) => { N(o, t, 0.04, 1, 'highpass', 1600); N(o, t, 0.14, 0.95, 'lowpass', 1700 * k, { to: 220 }); O(o, t, 0.2, 1, 'sine', 200 * k, { to: 48, td: 0.1 }); O(o, t + 0.04, 0.26, 0.22, 'triangle', 340 * k, { mid: 560 * k, to: 300 * k, vib: 24, vd: 50 }); }],
  whack3: [0.75, 4, (o, t, k) => {
    // сковородой: удар, звон, пружина
    N(o, t, 0.05, 1, 'highpass', 1100); N(o, t, 0.26, 1, 'lowpass', 1300 * k, { to: 110 }); O(o, t, 0.36, 1.15, 'sine', 170 * k, { to: 32, td: 0.18 });
    [610, 985, 1520, 2380].forEach((f, i) => O(o, t, 0.5 - i * 0.09, 0.15 - i * 0.025, 'triangle', f * k, { to: f * k * 0.97 }));
    O(o, t + 0.09, 0.5, 0.2, 'triangle', 240 * k, { mid: 420 * k, to: 160 * k, vib: 17, vd: 70 });
  }, 0.35],
  bump: [0.3, 3, (o, t, k) => { O(o, t, 0.26, 0.6, 'triangle', 170 * k, { mid: 430 * k, to: 210 * k, vib: 28, vd: 40 }); O(o, t, 0.08, 0.6, 'sine', 240 * k, { to: 90 }); N(o, t, 0.03, 0.3, 'bandpass', 900); }],
  boing: [0.6, 3, (o, t, k) => { O(o, t, 0.55, 0.5, 'triangle', 150 * k, { mid: 380 * k, to: 230 * k, vib: 21, vd: 85 }); O(o, t, 0.4, 0.12, 'square', 300 * k, { mid: 760 * k, to: 460 * k, vib: 21, vd: 170, lp: 2200 }); }],
  fly: [1.2, 4, (o, t, k) => { O(o, t, 1.1, 0.34, 'sine', 1750 * k, { to: 260 * k, a: 0.03, hold: 0.7, vib: 7, vd: 26 }); O(o, t, 1.1, 0.05, 'triangle', 3500 * k, { to: 520 * k, a: 0.03, hold: 0.7 }); N(o, t, 0.5, 0.4, 'bandpass', 1500, { to: 420, a: 0.04 }); }, 0.35],
  splat: [0.4, 3, (o, t, k) => { N(o, t, 0.12, 1, 'lowpass', 2300 * k, { to: 350 }); N(o, t + 0.02, 0.2, 0.7, 'bandpass', 720 * k, { to: 1700 * k, q: 4 }); O(o, t, 0.1, 0.7, 'sine', 210 * k, { to: 65 }); [0.12, 0.19, 0.29].forEach(d => O(o, t + d, 0.05, 0.22, 'sine', rnd(380, 700), { to: 1100 })); }],
  truckhorn: [1.15, 5, (o, t, k) => {
    // дурной дудок: два коротких и длинный
    [[0, 0.13], [0.18, 0.13], [0.36, 0.72]].forEach(([d, l]) => [311, 392, 466].forEach((f, i) => O(o, t + d, l, 0.24, 'sawtooth', f * k, { to: f * k * (l > 0.5 ? 0.93 : 1), lp: 2300, hold: 0.85, a: 0.012, vib: i ? 0 : 6, vd: 5 })));
    N(o, t, 1.05, 0.35, 'lowpass', 420, { a: 0.2 });
  }, 0.45],
  trucksmash: [1.3, 5, (o, t, k) => {
    N(o, t, 0.06, 1, 'highpass', 900); N(o, t, 0.5, 1.2, 'lowpass', 1500 * k, { to: 90 }); O(o, t, 0.5, 1.2, 'sine', 130 * k, { to: 28, td: 0.3 });
    [310, 487, 733, 1190].forEach((f, i) => O(o, t + 0.01, 0.5 - i * 0.07, 0.16, 'square', f * k, { to: f * k * 0.9, lp: 3000 }));
    for (let i = 0; i < 9; i++) O(o, t + 0.12 + i * 0.055 + rnd(0, 0.03), 0.09, 0.09, 'triangle', rnd(2300, 5200)); // стекло
    [0.55, 0.78, 0.93].forEach((d, i) => { O(o, t + d, 0.16, 0.2 - i * 0.04, 'triangle', 640 + i * 90, { to: 560 }); N(o, t + d, 0.03, 0.4 - i * 0.1, 'bandpass', 2400); }); // колпак укатился
  }, 0.5],
  iron: [1.25, 5, (o, t, k) => {
    // утюг: свист сверху и чугунное «бдымс»
    O(o, t, 0.34, 0.26, 'sine', 1500 * k, { to: 520 * k, a: 0.02, hold: 0.8 });
    const q = t + 0.35; N(o, q, 0.05, 1, 'highpass', 1500); N(o, q, 0.3, 1.1, 'lowpass', 900, { to: 80 }); O(o, q, 0.45, 1.25, 'sine', 120 * k, { to: 30, td: 0.2 });
    [392, 655, 1048, 1571, 2330].forEach((f, i) => O(o, q, 0.8 - i * 0.12, 0.2 - i * 0.03, 'triangle', f * k));
  }, 0.5],
  steam: [0.9, 3, (o, t) => { N(o, t, 0.85, 0.75, 'highpass', 3000, { to: 5200, a: 0.05 }); N(o, t, 0.6, 0.35, 'bandpass', 1500, { to: 3200, q: 2, a: 0.08 }); O(o, t + 0.05, 0.6, 0.05, 'sine', 2350, { to: 2750, a: 0.1 }); }],
  coin: [0.4, 3, (o, t, k) => { O(o, t, 0.07, 0.24, 'square', 988 * k, { lp: 5000 }); O(o, t + 0.065, 0.3, 0.24, 'square', 1319 * k, { lp: 5000 }); O(o, t + 0.065, 0.2, 0.1, 'sine', 2637 * k); }],
  cash: [0.7, 4, (o, t) => { N(o, t, 0.05, 0.6, 'bandpass', 2600, { q: 2 }); O(o, t, 0.06, 0.4, 'sine', 180, { to: 90 }); N(o, t + 0.11, 0.05, 0.7, 'highpass', 3000); [2093, 2637, 3136].forEach((f, i) => O(o, t + 0.13 + i * 0.012, 0.5, 0.15, 'triangle', f)); for (let i = 0; i < 5; i++) O(o, t + 0.22 + i * 0.05, 0.06, 0.07, 'square', rnd(2600, 4200)); }, 0.2],
  atm: [1.2, 3, (o, t) => { [0, 0.11, 0.22].forEach((d, i) => O(o, t + d, 0.07, 0.2, 'square', [880, 880, 1175][i], { lp: 3200 })); for (let i = 0; i < 15; i++) { N(o, t + 0.38 + i * 0.045, 0.028, 0.55, 'bandpass', 1900 + (i % 2) * 500, { q: 1.5 }); } N(o, t + 0.36, 0.72, 0.18, 'bandpass', 420, { q: 3, a: 0.05 }); O(o, t + 1.08, 0.1, 0.2, 'square', 1568, { lp: 4000 }); }],
  wind: [1.6, 4, (o, t, k, q) => {
    const d = clamp(q.dur || 1.5, 0.4, 8);
    N(o, t, d, 1.1, 'bandpass', 420 * k, { to: 900 * k, q: 1.2, a: d * 0.35 }); N(o, t, d, 0.6, 'lowpass', 300, { a: d * 0.3 });
    O(o, t, d, 0.12, 'sine', 640 * k, { mid: 1080 * k, to: 520 * k, a: d * 0.3, vib: 3.1, vd: 60 });
  }],
  wave: [1.5, 4, (o, t) => { N(o, t, 1.4, 1, 'lowpass', 420, { to: 1500, a: 0.5 }); N(o, t + 0.45, 0.95, 0.6, 'highpass', 2300, { to: 3800, a: 0.12 }); O(o, t, 0.9, 0.5, 'sine', 70, { mid: 95, to: 45, a: 0.3 }); }, 0.2],
  chair: [0.4, 3, (o, t, k) => { O(o, t, 0.2, 0.22, 'sawtooth', 390 * k, { mid: 540 * k, to: 450 * k, bp: 1500, q: 3, vib: 45, vd: 90 }); [0.2, 0.27].forEach((d, i) => { N(o, t + d, 0.05, 0.8 - i * 0.3, 'bandpass', 800 * k, { q: 1.5 }); O(o, t + d, 0.09, 0.6 - i * 0.2, 'sine', 210 * k, { to: 110 }); }); }],
  slipper: [0.24, 3, (o, t, k) => { N(o, t, 0.02, 1, 'highpass', 2000); N(o, t + 0.004, 0.09, 1, 'bandpass', 1500 * k, { to: 700, q: 0.9 }); O(o, t, 0.08, 0.5, 'sine', 330 * k, { to: 130 }); N(o, t + 0.1, 0.05, 0.3, 'bandpass', 1100, { q: 1 }); }, 0.2],
  tilefall: [0.7, 3, (o, t, k) => { [0, 0.05, 0.09].forEach(d => N(o, t + d, 0.035, 0.8, 'bandpass', rnd(1500, 3200) * k, { q: 2 })); O(o, t + 0.1, 0.55, 0.28, 'triangle', 520 * k, { to: 95 * k, hold: 0.4 }); N(o, t + 0.1, 0.5, 0.4, 'lowpass', 1200, { to: 160 }); }],
  bubble: [0.45, 2, (o, t, k) => [0, 0.11, 0.2, 0.31].forEach(d => { const f = rnd(240, 480) * k; O(o, t + d, 0.09, 0.42, 'sine', f, { to: f * 2.4, a: 0.012 }); })],
  ladle: [0.9, 4, (o, t, k) => { N(o, t, 0.03, 0.8, 'highpass', 2400); [523, 1190, 1930, 2790].forEach((f, i) => O(o, t, 0.8 - i * 0.16, 0.26 - i * 0.05, 'triangle', f * k, { to: f * k * 0.985 })); N(o, t + 0.08, 0.5, 0.6, 'lowpass', 900, { to: 300, a: 0.12 }); [0.25, 0.4].forEach(d => O(o, t + d, 0.09, 0.3, 'sine', 300, { to: 640 })); }, 0.4],
  bomb: [1.2, 5, (o, t, k) => { N(o, t, 0.04, 1, 'highpass', 700); N(o, t, 0.7, 1.3, 'lowpass', 2100 * k, { to: 80 }); O(o, t, 0.6, 1.3, 'sine', 150 * k, { to: 27, td: 0.35 }); O(o, t + 0.03, 0.4, 0.3, 'square', 420 * k, { to: 60, lp: 1300 }); O(o, t + 0.3, 0.6, 0.12, 'sine', 420, { mid: 1250, to: 760, vib: 12, vd: 50 }); for (let i = 0; i < 6; i++) N(o, t + rnd(0.25, 0.9), 0.04, 0.3, 'bandpass', rnd(700, 2600), { q: 3 }); }, 0.6],
  stomp: [0.7, 5, (o, t, k) => { O(o, t, 0.5, 1.35, 'sine', 95 * k, { to: 27, td: 0.22 }); N(o, t, 0.25, 1.2, 'lowpass', 520 * k, { to: 70 }); N(o, t, 0.03, 0.6, 'bandpass', 1300); [0.1, 0.17, 0.25].forEach(d => N(o, t + d, 0.05, 0.35, 'bandpass', rnd(500, 1500), { q: 2 })); }, 0.45],
  tick: [0.09, 5, (o, t, k) => { O(o, t, 0.06, 0.5, 'sine', 1650 * k, { to: 1100 * k }); N(o, t, 0.015, 0.5, 'highpass', 3000); }],
  buzzer: [0.6, 6, (o, t, k) => { [147, 156, 294].forEach(f => O(o, t, 0.52, 0.3, 'square', f * k, { lp: 1900, hold: 0.88, a: 0.006 })); }, 0.2],
  correct: [0.7, 6, (o, t) => { arp(o, t, [72, 76, 79, 84], 0.075, 0.3, 0.22, 'square', { lp: 4200 }); arp(o, t + 0.22, [88, 91, 96], 0.06, 0.3, 0.08, 'sine'); }, 0.3],
  crown: [1.1, 5, (o, t) => { [[67, 0], [67, 0.1], [72, 0.2], [76, 0.3], [79, 0.42]].forEach(([n, d], i) => { const l = i > 3 ? 0.55 : 0.13; O(o, t + d, l, 0.2, 'sawtooth', mid(n), { lp: 3000, hold: 0.6 }); O(o, t + d, l, 0.12, 'sawtooth', mid(n - 5), { lp: 2200, hold: 0.6 }); }); for (let i = 0; i < 8; i++) O(o, t + 0.45 + i * 0.06, 0.12, 0.06, 'sine', rnd(2600, 5000)); }, 0.35],
  countdown: [0.3, 6, (o, t, k, q) => { const z = q.n === 0; [1, 2].forEach(m => O(o, t, z ? 0.55 : 0.16, m > 1 ? 0.09 : 0.32, 'square', (z ? 1047 : 523) * m * k, { lp: 4000, hold: 0.7 })); O(o, t, 0.12, 0.6, 'sine', 150, { to: 70 }); }, 0.2],
  crowd: [1.2, 4, (o, t, k) => { choir(o, t, 1.1, 1.5, [150, 178, 199, 224, 262, 300, 341], [1.32, 0.72], OO, k, 0.22); N(o, t, 1, 0.25, 'bandpass', 600, { q: 1.2, a: 0.25 }); }, 0.35],
  boo: [1.5, 5, (o, t, k) => { choir(o, t, 1.4, 1.7, [108, 121, 131, 149, 163, 178, 199], [1.04, 0.8], [[300, 5, 2], [620, 7, 1.1], [2200, 8, 0.12]], k, 0.12); N(o, t, 1.3, 0.2, 'lowpass', 500, { a: 0.2 }); }, 0.35],
  cheer: [2.2, 5, (o, t, k) => {
    choir(o, t, 1.3, 1.2, [196, 220, 247, 277, 311, 370, 415], [1.45, 1.05], EH, k, 0.09);
    N(o, t, 1.9, 0.6, 'bandpass', 1300, { to: 2100, q: 0.7, a: 0.2 });
    for (let i = 0; i < 24; i++) N(o, t + 0.15 + i * 0.07 + rnd(0, 0.05), 0.03, rnd(0.25, 0.6), 'bandpass', rnd(1000, 2200), { q: 1.4 });
    O(o, t + 0.5, 0.42, 0.13, 'sine', 1700, { mid: 2700, to: 2000, a: 0.03 });
  }, 0.35],
  pop: [0.12, 2, (o, t, k) => { O(o, t, 0.09, 0.6, 'sine', 380 * k, { to: 1150 * k }); N(o, t, 0.02, 0.4, 'bandpass', 2000); }],
  scratch: [0.36, 6, (o, t) => {
    [[0, 0.09, 500, 2900], [0.1, 0.07, 2600, 700], [0.18, 0.14, 1500, 240]].forEach(([d, l, a, b]) => { N(o, t + d, l, 1.1, 'bandpass', a, { to: b, q: 3, a: 0.006 }); O(o, t + d, l, 0.3, 'sawtooth', a / 4, { to: b / 4, lp: 3500, a: 0.006 }); });
  }],
};
const FLAT = { ui: 1, round: 1, end: 1, buzzer: 1, correct: 1, countdown: 1, crowd: 1, boo: 1, cheer: 1, tick: 1, scratch: 1 }; // без позиции
// поправка громкости, чтобы удары слышались поверх музыки, а длинные звуки её не душили
const GAIN = { whack1: 1.8, whack2: 1.7, whack3: 1.45, hit: 1.4, bump: 1.6, grab: 1.3, slipper: 1.9, splat: 1.6, pop: 1.5, tick: 1.5, land: 1.2, iron: 0.75, fly: 0.55, buzzer: 0.5, crowd: 0.8, boo: 0.8, cheer: 0.85, wave: 0.8, truckhorn: 0.75, pull: 0.7, chair: 0.8 };

// ---------- звериные голоса и бормотание для фраз без записи ----------
const PITCH = { les: 175, bur: 120, gir: 75, prx: 190, lot: 150, hail: 300, ser: 88, mar: 310, gua: 115, m1: 150, m2: 165, m3: 72, san: 100, sha: 140, ale: 260, vil: 95, bear: 70, moose: 90, hog: 105, dog: 210, cat: 420, rat: 480, squ: 560, hare: 380 };
const CRY = {
  dog: [0.34, (o, t) => [0, 0.17].forEach(d => { V(o, t + d, 0.13, 1.3, 330, 420, 150, AH, { a: 0.012, rd: 0.3, rough: 60 }); N(o, t + d, 0.07, 0.4, 'bandpass', 1300); })],
  cat: [0.55, (o, t) => V(o, t, 0.52, 1, 480, 760, 390, [[900, 5, 1.5], [1900, 7, 1.2], [3300, 8, 0.5]], { rd: 0.12, a: 0.08 })],
  hog: [0.42, (o, t) => [0, 0.15, 0.27].forEach((d, i) => { V(o, t + d, 0.13, 1.4, 95, i > 1 ? 210 : 120, 80, OO, { rough: 34, rd: 0.8, a: 0.015 }); N(o, t + d, 0.11, 0.3, 'bandpass', 650, { q: 3 }); })],
  bear: [0.7, (o, t) => { V(o, t, 0.66, 1.4, 75, 105, 55, OO, { rough: 29, rd: 0.8 }); N(o, t, 0.6, 0.3, 'lowpass', 600, { a: 0.1 }); }],
  moose: [0.75, (o, t) => V(o, t, 0.7, 1.2, 130, 230, 100, AH, { rough: 24, rd: 0.4, a: 0.1 })],
  squ: [0.36, (o, t) => [0, 0.07, 0.14, 0.24].forEach(d => { O(o, t + d, 0.05, 0.28, 'triangle', 1500, { mid: 2900, to: 1700 }); N(o, t + d, 0.02, 0.2, 'highpass', 3000); })],
  rat: [0.3, (o, t) => [0, 0.13].forEach(d => O(o, t + d, 0.11, 0.24, 'sawtooth', 1500, { mid: 2300, to: 1300, bp: 2200, q: 2 }))],
  hare: [0.25, (o, t) => [0, 0.12].forEach(d => O(o, t + d, 0.1, 0.28, 'triangle', 900, { mid: 1500, to: 800 }))],
};
const est = t => clamp(0.35 + t.length * 0.055, 0.6, 3.2);
function mumble(o, k, t, d) {
  const f = PITCH[k] || 150;
  for (let e = t + d; t < e - 0.08; t += rnd(0.12, 0.2)) V(o, t, rnd(0.09, 0.14), 0.7, f * rnd(0.9, 1.15), f * rnd(0.95, 1.25), f * rnd(0.8, 1), [AH, OO, EH][(Math.random() * 3) | 0], { a: 0.02, rd: 0.1 });
}

// ---------- место в пространстве ----------
function place(x, z) {
  if (x === undefined || z === undefined || x === null) return { g: 1, p: 0, d: 0 };
  const dx = x - L.x, dz = z - L.z, d = Math.hypot(dx, dz);
  if (d > FAR) return null;
  // право слушателя = (-cos yaw, sin yaw)
  return { d, g: (1 / (1 + Math.pow(d / 9, 1.7))) * Math.min(1, (FAR - d) / 8), p: d < 0.3 ? 0 : clamp(((-dx * Math.cos(L.yaw) + dz * Math.sin(L.yaw)) / d) * Math.min(1, d / 3) * 0.8, -0.8, 0.8) };
}
function outAt(P, v, to, rev) {
  const g = C.createGain();
  g.gain.value = v * P.g;
  let e = g;
  if (C.createStereoPanner && P.p) {
    e = C.createStereoPanner();
    e.pan.value = P.p;
    g.connect(e);
  }
  if (P.d > 14) { // издалека глуше
    const f = C.createBiquadFilter();
    f.frequency.value = 9000 / (1 + (P.d - 14) / 7);
    e = e.connect(f);
  }
  e.connect(to);
  if (rev) {
    const r = C.createGain();
    r.gain.value = rev * VOL.sfx;
    e.connect(r).connect(bus.rev);
    setTimeout(() => r.disconnect(), 4500);
  }
  return { g, e };
}

// ---------- записи реплик ----------
let index = null, indexP = null, alt = false, altP = null, altQ = Promise.resolve();
const packs = new Map(), decoded = new Map(), says = new Map(); // боец → Promise<ArrayBuffer>; ключ → AudioBuffer; id → звучит
const get = async (u, type) => { const r = await fetch(DIR + u + '?v=' + VER); if (!r.ok) throw Error(u + ' ' + r.status); return r[type](); };
const loadIndex = () => indexP || (indexP = get('index.json', 'json').then(j => (index = j), e => { indexP = null; throw e; }));
function loadPack(k) {
  let p = packs.get(k);
  if (!p) {
    packs.set(k, (p = Promise.all([loadIndex(), get(k + '.bin', 'arrayBuffer')]).then(r => r[1])));
    p.catch(() => setTimeout(() => packs.delete(k), 4000)); // сеть моргнула: потом попробуем снова
  }
  return p;
}
const native = b => new Promise((ok, no) => { const p = C.decodeAudioData(b, ok, no); if (p && p.then) p.then(ok, no); });
// старые Safari/iOS не понимают ogg opus: тогда один раз грузим распаковщик на wasm
function loadAlt() {
  return altP || (altP = new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = DIR + 'opus-fallback.js';
    s.onload = () => { const D = window['ogg-opus-decoder']; D ? ok(new D.OggOpusDecoder({ forceStereo: false })) : no(Error('нет распаковщика')); };
    s.onerror = () => { altP = null; no(Error('распаковщик не загрузился')); };
    document.head.appendChild(s);
  }));
}
function altDecode(u8) {
  const job = altQ.then(async () => {
    const d = await loadAlt();
    await d.ready;
    const r = await d.decodeFile(u8), b = C.createBuffer(1, Math.max(1, r.samplesDecoded), r.sampleRate);
    b.getChannelData(0).set(r.channelData[0].subarray(0, r.samplesDecoded));
    await d.reset();
    return b;
  });
  altQ = job.catch(() => {});
  return job;
}
async function decode(k, i) {
  const key = k + i, was = decoded.get(key);
  if (was) { decoded.delete(key); decoded.set(key, was); return was; }
  const pack = await loadPack(k), e = index[k] && index[k][i];
  if (!e) return null;
  let b = null;
  if (!alt) try { b = await native(pack.slice(e[0], e[0] + e[1])); } catch (_) { alt = true; }
  if (!b) b = await altDecode(new Uint8Array(pack, e[0], e[1]));
  decoded.set(key, b);
  if (decoded.size > KEEP) decoded.delete(decoded.keys().next().value);
  return b;
}
function hush(id, fade = 0.05) {
  const s = says.get(id);
  if (!s) return;
  says.delete(id);
  if (s.g) {
    const t = C.currentTime;
    s.g.gain.cancelScheduledValues(t);
    s.g.gain.setTargetAtTime(0, t, fade / 3);
    setTimeout(() => { try { s.src && s.src.stop(); } catch (e) {} s.e.disconnect(); }, fade * 1000 + 60);
  }
}

// ---------- фон ----------
const amb = { on: false, t: 0, fire: null, wind: null };
function windOn() {
  if (amb.wind) return;
  const mk = (type, f, q, v, lf, ld) => {
    const s = C.createBufferSource(), b = C.createBiquadFilter(), g = C.createGain(), l = C.createOscillator(), lg = C.createGain(), l2 = C.createOscillator(), g2 = C.createGain();
    s.buffer = NB;
    s.loop = true;
    s.playbackRate.value = 0.7;
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    g.gain.value = v;
    l.frequency.value = lf;
    lg.gain.value = ld;
    l2.frequency.value = lf * 1.7;
    g2.gain.value = v * 0.5;
    l.connect(lg).connect(b.frequency);
    l2.connect(g2).connect(g.gain);
    s.connect(b).connect(g).connect(bus.amb);
    s.start(); l.start(); l2.start();
  };
  mk('lowpass', 320, 0.7, 0.34, 0.07, 130); // гул
  mk('bandpass', 760, 5, 0.12, 0.11, 260); // посвист
  const g = C.createGain(), s = C.createBufferSource(), b = C.createBiquadFilter(), p = C.createStereoPanner ? C.createStereoPanner() : null;
  g.gain.value = 0;
  s.buffer = NB;
  s.loop = true;
  s.playbackRate.value = 0.5;
  b.frequency.value = 420;
  const roar = C.createGain();
  roar.gain.value = 0.35;
  s.connect(b).connect(roar).connect(g);
  s.start(0, 0.7);
  if (p) g.connect(p).connect(bus.amb);
  else g.connect(bus.amb);
  amb.fire = { g, p };
  amb.wind = true;
}
function ambTick() {
  if (!C || C.state !== 'running' || !amb.on) return;
  let best = null;
  for (const f of audio.fires) { const P = place(f.x, f.z); if (P && (!best || P.g > best.g)) best = P; }
  const t = C.currentTime, v = best && best.d < 22 ? best.g * (1 - best.d / 22) : 0, F = amb.fire;
  F.g.gain.setTargetAtTime(v, t, 0.15);
  if (F.p) F.p.pan.setTargetAtTime(best ? best.p : 0, t, 0.15);
  if (v > 0.02) for (let i = 0; i < 3; i++) if (Math.random() < 0.5) N(F.g, t + Math.random() * 0.25, rnd(0.008, 0.035), rnd(0.3, 1.1), 'bandpass', rnd(1100, 5200), { q: 2, a: 0.001 });
}

// ---------- музыка: ноты в строках, инструменты считаются один раз в короткие буферы ----------
const MR = 32000; // частота буферов
const TAU = Math.PI * 2, tri = p => 1 - 4 * Math.abs(((p + 0.25) % 1) - 0.5), saw = p => 2 * (p % 1) - 1;
let seed = 7;
const nz = () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5) - 1;
const wavs = new Map(); // имя → AudioBuffer
// резонатор для голосовых и варгана
const reson = (f, bw) => { let a = 0, b = 0; const r = Math.exp(-Math.PI * bw / MR), c = 2 * r * Math.cos(TAU * f / MR); return x => { const y = x * (1 - r) + c * a - r * r * b; b = a; a = y; return y; }; };
const harm = (list, f, d, t) => { let s = 0; for (let i = 0; i < list.length; i++) if (f * (i + 1) < 14000) s += list[i] * Math.sin(TAU * f * (i + 1) * t + d * i); return s; };
// [основная нота (0: без высоты), длина с, петля?, () => функция(t) отсчёта, уровень]
const INS = {
  kick: [0, 0.3, 0, () => { let p = 0; return t => { p += (46 + 150 * Math.exp(-t * 34)) / MR; return Math.tanh(Math.sin(TAU * p) * 1.7) * Math.exp(-t * 11) + nz() * 0.3 * Math.exp(-t * 300); }; }],
  snare: [0, 0.2, 0, () => { let l = 0; return t => { const n = nz(), h = n - l; l = n; return (h * 0.5 + n * 0.35) * Math.exp(-t * 24) + Math.sin(TAU * 195 * t) * 0.5 * Math.exp(-t * 32); }; }],
  clap: [0, 0.24, 0, () => { const f = reson(1250, 900); return t => f(nz()) * (t < 0.03 ? Math.exp(-(t % 0.011) * 260) : Math.exp(-(t - 0.03) * 26)); }],
  hat: [0, 0.06, 0, () => { let l = 0; return t => { const n = nz(), h = n - l; l = n; return h * Math.exp(-t * 85); }; }],
  ohat: [0, 0.24, 0, () => { let l = 0; return t => { const n = nz(), h = n - l; l = n; return h * Math.exp(-t * 17); }; }],
  tom: [0, 0.3, 0, () => { let p = 0; return t => { p += (95 + 90 * Math.exp(-t * 18)) / MR; return Math.sin(TAU * p) * Math.exp(-t * 12); }; }],
  wood: [0, 0.07, 0, () => t => Math.sin(TAU * 1180 * t) * Math.exp(-t * 75) + Math.sin(TAU * 1930 * t) * 0.4 * Math.exp(-t * 110)],
  boing: [50, 0.42, 0, () => { const f = reson(500, 90), g = reson(1500, 160); let i = 0; return t => { const x = saw(146.8 * t), w = 0.5 + 0.5 * Math.sin(TAU * 5.5 * t); i++; return (f(x) * (1 - w) + g(x) * 1.5 * w + x * 0.08) * Math.exp(-t * 7); }; }],
  hey: [0, 0.34, 0, () => { const F = [reson(560, 80), reson(1850, 120), reson(2700, 180)]; return t => { const e = t < 0.05 ? t / 0.05 : Math.max(0, 1 - (t - 0.12) / 0.22), b = 1 + 0.35 * Math.sin(Math.min(1, t / 0.2) * 3), x = saw(176 * b * t) + saw(223 * b * t + 0.3) + saw(149 * b * t + 0.7) + nz() * (t < 0.06 ? 1.2 : 0.15); return (F[0](x) + F[1](x) * 0.8 + F[2](x) * 0.4) * Math.min(1, e); }; }],
  // две струны Карплуса и Стронга: балалайка
  pluck: [69, 0.8, 0, () => { const mk = f => { const n = MR / f, N = Math.floor(n), fr = n - N, a = new Float32Array(N + 1); for (let i = 0; i <= N; i++) a[i] = nz(); let i = 0, l = 0; return () => { const j = (i + 1) % (N + 1), y = a[i] * fr + a[j] * (1 - fr); a[i] = (y * 0.62 + l * 0.38) * 0.993; l = y; i = j; return y; }; }, A = mk(441.7), B = mk(443.2); return t => (A() + B()) * Math.exp(-t * 3.2); }],
  pizz: [57, 0.4, 0, () => t => (harm([1, 0.55, 0.3, 0.16, 0.08], 220, 0, t) + nz() * 0.25 * Math.exp(-t * 200)) * Math.exp(-t * 11)],
  tuba: [45, 0.5, 0, () => t => harm([0.8, 1, 0.7, 0.42, 0.25, 0.14, 0.08], 110, 0.4, t) * Math.min(1, t / 0.014) * Math.exp(-t * 5)],
  b808: [33, 0.9, 0, () => { let p = 0; return t => { p += (55 + 110 * Math.exp(-t * 40)) / MR; return Math.tanh(Math.sin(TAU * p) * 3.2) * Math.exp(-t * 2.8) + Math.sin(TAU * 2 * p) * 0.18 * Math.exp(-t * 6); }; }],
  cow: [72, 0.34, 0, () => { const f = reson(900, 700); return t => { const x = Math.sign(Math.sin(TAU * 523.25 * t)) + Math.sign(Math.sin(TAU * 785.6 * t)) * 0.8; return (f(x) * 1.5 + x * 0.12) * (0.35 * Math.exp(-t * 45) + 0.65 * Math.exp(-t * 11)); }; }],
  bell: [81, 0.7, 0, () => t => (Math.sin(TAU * 880 * t) + 0.4 * Math.sin(TAU * 2640 * t) * Math.exp(-t * 9) + 0.2 * Math.sin(TAU * 4752 * t) * Math.exp(-t * 20)) * Math.exp(-t * 6)],
  // петли по 0.25 с: целое число периодов у обоих голосов
  acc: [69, 0.25, 1, () => t => harm([1, 0.8, 0.75, 0.5, 0.42, 0.3, 0.24, 0.18, 0.13, 0.1], 440, 0.9, t) + harm([1, 0.75, 0.6, 0.45, 0.3, 0.2, 0.15, 0.1], 444, 1.3, t)],
  chip: [69, 0.25, 1, () => t => ((440 * t) % 1 < 0.25 ? 1 : -0.334)],
  brass: [69, 0.25, 1, () => t => harm([0.7, 1, 0.9, 0.72, 0.55, 0.4, 0.3, 0.2, 0.14], 440, 0.5, t) + harm([0.7, 1, 0.8, 0.6, 0.4, 0.25], 436, 0.2, t) * 0.7],
  flute: [69, 0.25, 1, () => t => { const v = Math.sin(TAU * 8 * t) * 0.35; return Math.sin(TAU * 440 * t + v) + 0.22 * Math.sin(TAU * 880 * t + v * 2) + 0.08 * Math.sin(TAU * 1320 * t); }],
};
function wav(n) {
  let b = wavs.get(n);
  if (b) return b;
  const [base, len, loop, mk] = INS[n], N = Math.round(len * MR), f = mk();
  b = C.createBuffer(1, N, MR);
  const d = b.getChannelData(0);
  let pk = 0;
  for (let i = 0; i < N; i++) { d[i] = f(i / MR); pk = Math.max(pk, Math.abs(d[i])); }
  if (!loop && base) { let m = 0; for (const x of d) m += x / N; for (let i = 0; i < N; i++) d[i] -= m * Math.min(1, (N - i) / 400); }
  const tail = loop ? 0 : Math.min(200, N >> 2);
  for (let i = 0; i < N; i++) d[i] *= (0.9 / pk) * (tail && i > N - tail ? (N - i) / tail : 1);
  wavs.set(n, b);
  return b;
}
// одна нота: источник и громкость, больше ничего
function tone(o, n, t, m, d, v) {
  const [base, len, loop] = INS[n], s = C.createBufferSource(), g = C.createGain(), r = base ? Math.pow(2, (m - base) / 12) : m || 1;
  s.buffer = wav(n);
  s.playbackRate.value = r;
  s.loop = !!loop;
  const e = loop ? d : Math.min(d, len / r);
  if (loop) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.setValueAtTime(v, t + Math.max(0.013, e - 0.03)); }
  else { g.gain.setValueAtTime(v, t); g.gain.setValueAtTime(v, t + e * 0.8); }
  g.gain.linearRampToValueAtTime(0, t + e + 0.02);
  s.connect(g).connect(o);
  s.start(t);
  s.stop(t + e + 0.03);
}
const NN = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const nn = s => NN[s[0]] + (s[1] === '#' ? 1 : 0) + 12 * (+s.slice(-1) + 1);
const triad = s => { const x = /^([a-g]#?)(m?)(7?)$/.exec(s), r = NN[x[1][0]] + (x[1][1] ? 1 : 0), th = x[2] ? 3 : 4; return { r, n: [0, th, 7].concat(x[3] ? [10] : []) }; };
// chords: по аккорду на такт, 'g/a7' пополам. bass и ch: шаги такта (из 16). Слои: at порог накала
// drums: строка из 16 знаков на инструмент (x сильно, o слабо)
const THEMES = {
  gopak: {
    vol: 1.15, bpm: 148, chords: 'dm dm gm dm a7 dm a#/c a7/dm f c f a7 dm gm a7 dm', bass: ['tuba', 0.5, [0, 8]], ch: ['pluck', 0.2, [4, 12], 57],
    lead: [
      'd5 . a4 . d5 e5 f5 . e5 . d5 . a4 . a4 .', 'd5 e5 f5 g5 a5 . f5 . a5 . f5 . d5 . . .', 'g5 . a#5 . a5 g5 f5 . g5 . d5 . a#4 . d5 .', 'f5 . e5 f5 d5 . a4 . f4 a4 d5 . d5 . . .',
      'c#5 . e5 . c#5 d5 e5 . g5 . e5 . c#5 . a4 .', 'f5 e5 d5 . a5 . . . f5 e5 d5 . a4 . . .', 'a#4 d5 f5 . d5 . f5 . c5 e5 g5 . e5 . g5 .', 'a5 g5 f5 e5 c#5 . e5 . d5 . d5 . d5 . . .',
      'c5 . f5 . a5 . f5 . c5 . f5 . a5 . . .', 'g5 . e5 . c5 . e5 . g5 f5 e5 d5 c5 . . .', 'a5 . g5 a5 f5 . c5 . f5 g5 a5 . c6 . . .', 'a#5 . a5 . g5 . e5 . c#5 . e5 . a5 . . .',
      'd6 . a5 . f5 . a5 . d6 c6 a#5 a5 g5 f5 e5 d5', 'a#5 . g5 . d5 . g5 . a#5 a5 g5 f5 d5 . . .', 'e5 f5 e5 d5 c#5 . a4 . c#5 d5 e5 f5 g5 . e5 .', 'd5 . f5 . a5 . f5 . d5 . a4 . d5 . . .'],
    parts: [['pluck', 0.62, 0, 0, 4], ['chip', 0.11, 0.3, 12, 0.9], ['acc', 0.13, 0.6, 0, 1.5]],
    drums: [['kick', 0.7, 0, 'x...o...x...o...'], ['snare', 0.4, 0, '....x.......x...'], ['hat', 0.22, 0.25, '..x...x...x...x.'], ['clap', 0.4, 0.5, '....x..o....x.oo'], ['hey', 0.5, 0, '............x...', 4]],
  },
  phonk: {
    vol: 0.62, bpm: 134, chords: 'fm fm c# d# fm fm c# c7', bass: ['b808', 0.62, [0, 3, 6, 10, 11]], ch: null,
    lead: [
      'f5 . f5 g#5 . f5 . c6 . a#5 . g#5 f5 . d#5 .', 'f5 . f5 g#5 . f5 . c5 . d#5 . f5 . . . .', 'c#5 . c#5 f5 . c#5 . g#5 . f5 . d#5 c#5 . c5 .', 'd#5 . d#5 g5 . a#5 . g5 . f5 . d#5 g5 . . .',
      'f5 . c6 g#5 . f5 . c6 . a#5 g#5 . a#5 . g#5 .', 'f5 f5 . g#5 . f5 d#5 . c5 . d#5 . f5 . . .', 'c#5 . f5 g#5 . c#6 . g#5 . f5 . f5 g#5 . f5 .', 'g5 . e5 . c5 . e5 . a#5 a#5 . g5 e5 . c5 .'],
    parts: [['cow', 0.6, 0, 0, 3], ['chip', 0.07, 0.55, 0, 0.7]],
    drums: [['kick', 0.85, 0, 'x.....x...x.....'], ['clap', 0.6, 0, '....x.......x...'], ['snare', 0.25, 0.4, '....x..o....x..x'], ['hat', 0.24, 0, 'x.x.x.x.x.x.x.xx'], ['hat', 0.16, 0.45, '.x.x.x.x.x.x.x.x'], ['ohat', 0.2, 0.3, '..x.......x.....'], ['boing', 0.42, 0, '........x..x....', 2], ['hey', 0.4, 0.6, '............x...', 2]],
  },
  polka: {
    vol: 1.3, bpm: 140, chords: 'c c g7 c c f g7 c am e7 am e7 f c d7 g7', bass: ['tuba', 0.62, [0, 8]], ch: ['acc', 0.075, [4, 12], 60],
    lead: [
      'e5 . g5 . e5 . g5 . c6 . b5 a5 g5 . . .', 'e5 f5 e5 d5 c5 . e5 . g5 . . . g4 . . .', 'f5 . d5 . b4 . d5 . f5 . e5 d5 b4 . . .', 'e5 . c5 . g4 . c5 . e5 . . . . . . .',
      'g5 . g5 a5 g5 . e5 . c5 . e5 . g5 . . .', 'a5 . a5 b5 c6 . a5 . f5 . a5 . c6 . . .', 'b5 a5 g5 f5 e5 . d5 . b4 . d5 . g5 . f5 .', 'e5 . d5 . c5 . g4 . c5 . c5 . c5 . . .',
      'a5 . e5 . c5 . e5 . a5 . g#5 a5 b5 . a5 .', 'g#5 . e5 . b4 . e5 . g#5 . f#5 g#5 b5 . . .', 'c6 . a5 . e5 . a5 . c6 . b5 a5 g#5 . . .', 'b5 a5 g#5 . e5 . . . b4 c5 d5 . e5 . . .',
      'f5 . a5 . c6 . a5 . f5 g5 a5 . c6 . . .', 'e5 . g5 . c6 . g5 . e5 f5 g5 . e5 . . .', 'f#5 . a5 . d6 . a5 . c6 . a5 . f#5 . d5 .', 'g5 . b5 . d6 . b5 . g5 . f5 . d5 . b4 .'],
    parts: [['acc', 0.24, 0, 0, 1.6], ['flute', 0.1, 0.35, 12, 1.2], ['pluck', 0.3, 0.65, 0, 2]],
    drums: [['kick', 0.65, 0, 'x.......x.......'], ['snare', 0.34, 0, '....x.......x..o'], ['hat', 0.2, 0.2, '..x.x.x...x.x.x.'], ['wood', 0.35, 0.45, 'x.xx..x.x.xx..x.'], ['boing', 0.4, 0, '..............x.', 4], ['hey', 0.45, 0.3, '........x...x...', 8]],
  },
  tense: {
    vol: 1, bpm: 112, chords: 'em em c b7 em am f# b7', bass: ['pizz', 0.6, [0, 3, 6, 8, 11]], ch: null,
    lead: [
      'b4 . . . c5 . b4 . . . a#4 . b4 . . .', 'e5 . . . d#5 . e5 . . . g5 . f#5 . e5 .', 'e5 . . c5 . . g4 . . . a4 . a#4 . b4 .', 'd#5 . . . f#5 . d#5 . b4 . . . . . a5 .',
      'g5 . . f#5 . . e5 . . . d#5 . e5 . . .', 'c5 . e5 . a5 . . . g#5 . a5 . c6 . . .', 'a#5 . . f#5 . . c#5 . e5 . . . c#5 . . .', 'b4 . c5 . b4 . a#4 . b4 . . . d#5 . f#5 .'],
    parts: [['pizz', 0.5, 0, 12, 2], ['bell', 0.16, 0.3, 12, 4], ['flute', 0.12, 0.6, 0, 1.4]],
    drums: [['wood', 0.5, 0, 'x.......o.......'], ['wood', 0.3, 0.4, '....x.......x...'], ['kick', 0.7, 0.3, 'x..x............'], ['tom', 0.5, 0.65, '........x.x.x.x.'], ['hat', 0.18, 0.5, '..x...x...x...x.'], ['boing', 0.35, 0, '..........x.....', 4]],
  },
  menu: {
    vol: 0.95, bpm: 118, chords: 'g em c d7 g b7 c/d7 g', bass: ['tuba', 0.42, [0, 6, 8]], ch: ['pluck', 0.17, [4, 7, 12, 15], 55],
    lead: [
      'd5 . . b4 . . d5 . g5 . . . f#5 . e5 .', 'e5 . . g5 . . e5 . b4 . . . . . . .', 'c5 . e5 . g5 . . a5 . . g5 . e5 . . .', 'f#5 . . a5 . . f#5 . d5 . e5 f#5 . . . .',
      'g5 . . d5 . . b4 . d5 . . . g5 . a5 .', 'b5 . . a5 . . f#5 . d#5 . . . . . . .', 'e5 . g5 . c6 . . . a5 . f#5 . d5 . e5 .', 'g5 . . . b4 . d5 . g4 . . . . . . .'],
    parts: [['flute', 0.26, 0, 0, 2.6], ['acc', 0.09, 0.4, 0, 2]],
    drums: [['kick', 0.5, 0, 'x.....x.x.......'], ['clap', 0.26, 0, '....x.......x...'], ['hat', 0.15, 0, '..x.o.x...x.o.xo'], ['boing', 0.42, 0, '............x.x.', 2]],
  },
  podium: {
    vol: 0.95, bpm: 126, chords: 'a# a# d# f7 gm d# f7 a#', bass: ['tuba', 0.6, [0, 4, 8, 12]], ch: ['brass', 0.06, [2, 6, 10, 14], 58],
    lead: [
      'f5 . . f5 a#5 . . . d6 . . c6 a#5 . . .', 'd6 . . d6 c6 . a#5 . f5 . . . . . . .', 'g5 . . g5 a#5 . . . d#6 . . d6 c6 . a#5 .', 'c6 . a5 . f5 . a5 . c6 . . . . . . .',
      'a#5 . . a#5 d6 . . . g6 . . f6 d6 . . .', 'd#6 . d6 . c6 . a#5 . g5 . . . a#5 . . .', 'a5 . a#5 . c6 . d#6 . d6 . c6 . a5 . c6 .', 'a#5 . . f5 d5 . f5 . a#5 . . . . . . .'],
    parts: [['brass', 0.2, 0, 0, 3], ['chip', 0.06, 0, 0, 1.2]],
    drums: [['kick', 0.7, 0, 'x...x...x...x...'], ['snare', 0.25, 0, '....x..oo...x.xx'], ['hat', 0.18, 0, '..x...x...x...x.'], ['clap', 0.24, 0, '....x.......x...'], ['hey', 0.4, 0, '........x...x...', 4]],
  },
};
// режим → [тема, на сколько полутонов сдвинуть, чем заменить ведущий инструмент, темп]
const SET = {
  truck: ['gopak', 0], herring: ['gopak', 3, 'acc'], wind: ['gopak', -2, 'flute', 1.05], iron: ['phonk', 2, 'chip', 1.04], money: ['phonk', 0], floor: ['phonk', -3, 'bell', 1.06], boss: ['phonk', -5, 'brass', 0.94],
  ball: ['polka', 5, 'flute'], chairs: ['polka', 0], soup: ['polka', -3, 'pluck', 0.96], light: ['tense', -2, 'bell', 0.94], quiz: ['tense', 0],
};
const LV = { acc: 0.24, flute: 0.3, chip: 0.17, bell: 0.42, brass: 0.2, pluck: 0.62 };
const tunes = new Map();
// тема → готовый список событий по шагам
function tune(name) {
  let R = tunes.get(name);
  if (R) return R;
  const own = Object.keys(SET), s = THEMES[name] ? [name, 0] : SET[name] || SET[own[[...String(name)].reduce((a, c) => a + c.charCodeAt(0), 0) % own.length]], T = THEMES[s[0]];
  const bars = T.lead.length, ev = Array.from({ length: bars * 16 }, () => []), ch = T.chords.split(' ').map(x => x.split('/').map(triad));
  const put = (i, n, m, d, v, at) => ev[i].push([n, m, d, v, at || 0]);
  for (let b = 0; b < bars; b++) {
    const at = q => { const c = ch[b % ch.length]; return c[(q * c.length) >> 4]; };
    const [bi, bv, bs] = T.bass;
    bs.forEach((q, i) => { const c = at(q), half = ch[b % ch.length].length > 1, lo = bi === 'b808' ? 29 : bi === 'pizz' ? 40 : 34; let m = c.r; while (m < lo) m += 12; if (!half && i && (bi === 'tuba' ? i % 2 : i === 2)) m += c.n[2] > 6 && m + 7 < lo + 14 ? 7 : -5; put(b * 16 + q, bi, m, (bs[i + 1] || 16) - q, bv); });
    if (T.ch) for (const q of T.ch[2]) { const c = at(q); for (const k of c.n.slice(-3)) { let m = c.r + k; while (m < T.ch[3]) m += 12; put(b * 16 + q, T.ch[0], m, 1.4, T.ch[1]); } }
    const tk = T.lead[b].split(' ');
    if (tk.length !== 16) throw Error('такт ' + name + b);
    T.parts.forEach(([n, v, thr, up, gate], j) => tk.forEach((x, q) => {
      if (x === '.') return;
      let l = 1;
      while (q + l < 16 && tk[q + l] === '.') l++;
      const sw = !j && s[2];
      if (!sw && j && n === s[2]) return; // ведущий уже играет этим
      const inst = sw || n, loop = INS[inst][2];
      put(b * 16 + q, inst, nn(x) + up, Math.min(l, sw ? (loop ? 1.7 : 4) : gate), sw ? LV[sw] : v, thr);
    }));
    for (const [n, v, thr, pat, every] of T.drums) if (!every || b % every === every - 1) [...pat].forEach((x, q) => x !== '.' && put(b * 16 + q, n, n === 'boing' ? 50 + (at(q).r + 10) % 12 : 0, 8, x === 'x' ? v : v * 0.5, thr));
  }
  tunes.set(name, (R = { ev, bpm: T.bpm * (s[3] || 1), vol: MIX * T.vol, key: s[1], n: ev.length }));
  return R;
}
const AHEAD = 0.4;
const M = { on: true, name: null, step: 0, next: 0, want: 0, cur: 0, g: null, key: 0, timer: 0 };
function group(t) { const g = C.createGain(); g.gain.setValueAtTime(1, t); g.connect(bus.mus); return g; }
function cut(g, t, d = 0.012) { // без щелчка заглушить всё, что уже поставлено в очередь
  if (!g) return;
  g.gain.cancelScheduledValues(0);
  g.gain.setValueAtTime(1, Math.max(C.currentTime, t - d));
  g.gain.linearRampToValueAtTime(0, Math.max(C.currentTime + 0.004, t));
  setTimeout(() => g.disconnect(), (t - C.currentTime + 0.1) * 1000);
}
const beat = T => 15 / (T.bpm * (1 + 0.24 * M.cur)); // секунд в шаге
function pump(until) {
  const T = tune(M.name), F = DRUM;
  while (M.next < until) {
    const i = M.step % T.n, bar = i >> 4;
    if (!(i & 3)) M.cur += clamp(M.want - M.cur, -0.25, 0.08); // темп не прыгает
    if (!(i & 15)) M.key = T.key + (M.cur > 0.8 ? 2 : M.cur > 0.5 ? 1 : 0); // к концу тон выше
    const dt = beat(T);
    for (const [n, m, d, v, thr] of T.ev[i]) if (thr <= M.cur + 0.001) tone(M.g, n, M.next, F[n] ? m : m + M.key, d * dt, v * T.vol);
    if (M.cur > 0.75 && (bar & 3) === 3 && (i & 15) > 11) tone(M.g, 'snare', M.next, 0, 1, (0.2 + (i & 3) * 0.07) * T.vol); // дробь
    M.next += dt;
    M.step++;
  }
}
const DRUM = { kick: 1, snare: 1, clap: 1, hat: 1, ohat: 1, tom: 1, wood: 1, hey: 1 }, MIX = 0.62;
function musTick() {
  if (!C || !M.name || !M.on || C.state !== 'running' || document.hidden || VOL.music <= 0) { if (M.g) { cut(M.g, C.currentTime + 0.03, 0.03); M.g = null; } return; }
  const t = C.currentTime;
  if (!M.g) { M.step -= M.step % 16; M.next = t + 0.03; M.g = group(t); }
  if (M.next < t + 0.005) M.next = t + 0.02; // страница подвисла: продолжаем с этого места
  pump(t + AHEAD);
}
let duckT = 0;
function duck(t, d, v = 0.3) { // приглушить музыку под джингл или диктора
  const g = bus.mus.gain, now = C.currentTime;
  duckT = Math.max(duckT, t + d);
  g.cancelScheduledValues(now);
  g.setTargetAtTime(v, Math.max(now, t - 0.05), 0.03);
  g.setTargetAtTime(1, duckT, 0.16);
}
const line = (o, t, n, u, v, s) => { let q = 0; for (const x of s.split(' ')) { const [a, l] = x.split(':'); if (a !== '.') for (const y of a.split('+')) tone(o, n, t + q * u, nn(y), (+l || 1) * u * 0.92, v); q += +l || 1; } };
// джингл: [длина, когда после него говорит диктор, функция]
const STING = {
  intro: [1.25, 0.95, (o, t) => { for (let i = 0; i < 12; i++) tone(o, 'snare', t + i * 0.055, 0, 1, 0.1 + i * 0.03); tone(o, 'boing', t + 0.3, 45, 1, 0.4); line(o, t + 0.68, 'brass', 0.1, 0.24, 'c5+e5+g5:1 c5+f5+a5:1 d5+g5+b5:3'); tone(o, 'kick', t + 0.88, 0, 1, 0.8); tone(o, 'ohat', t + 0.88, 0, 1, 0.4); }],
  go: [0.8, 0.3, (o, t) => { tone(o, 'hey', t, 1, 1, 0.75); tone(o, 'kick', t, 0, 1, 0.9); tone(o, 'clap', t, 0, 1, 0.6); line(o, t, 'chip', 0.055, 0.17, 'g4 c5 e5 g5 c6:4'); line(o, t + 0.22, 'brass', 0.1, 0.17, 'c5+e5+g5:4'); }],
  win: [1.9, 1.35, (o, t) => { line(o, t, 'brass', 0.11, 0.24, 'g4+c5 g4+c5 c5+e5 e5+g5:2 c5+e5 e5+g5+c6:5'); line(o, t + 0.75, 'chip', 0.05, 0.1, 'c6 e6 g6 c6 e6 g6 c6 e6 g6 c7:4'); [0, 0.33, 0.77].forEach(d => { tone(o, 'kick', t + d, 0, 1, 0.8); tone(o, 'tuba', t + d, 48 - (d ? 5 : 0), 0.4, 0.5); }); tone(o, 'ohat', t + 0.77, 0, 1, 0.4); [1.1, 1.25, 1.4].forEach(d => tone(o, 'clap', t + d, 0, 1, 0.45)); tone(o, 'hey', t + 1.4, 1.1, 1, 0.5); }],
  lose: [1.9, 1.5, (o, t) => { // тромбон расстроился
    [[62, 0, 0.26], [60, 0.3, 0.26], [57, 0.6, 0.26]].forEach(([m, d, l]) => { O(o, t + d, l, 0.3, 'sawtooth', mid(m), { to: mid(m) * 0.985, lp: 1200, hold: 0.8, a: 0.025 }); tone(o, 'tuba', t + d, m - 12, l, 0.35); });
    O(o, t + 0.9, 0.85, 0.33, 'sawtooth', mid(55), { to: mid(50), lp: 1050, hold: 0.75, a: 0.03, vib: 6.5, vd: 12 }); tone(o, 'boing', t + 1.55, 43, 1, 0.5); }],
  podium: [2.6, 2.1, (o, t) => { for (let i = 0; i < 14; i++) tone(o, 'snare', t + i * 0.05, 0, 1, 0.08 + i * 0.022); line(o, t + 0.7, 'brass', 0.12, 0.25, 'f4+a#4+d5:1 f4+a#4+d5:1 a#4+d5+f5:2 g4+c5+d#5:1 a4+c5+f5:1 d5+f5+a#5:7'); [0.7, 0.94, 1.42].forEach(d => { tone(o, 'kick', t + d, 0, 1, 0.8); tone(o, 'tuba', t + d, d > 1 ? 46 : 41, 0.5, 0.5); }); tone(o, 'ohat', t + 1.42, 0, 1, 0.5); line(o, t + 1.45, 'bell', 0.06, 0.2, 'a#5 d6 f6 a#6 f6 a#6 d7:4'); tone(o, 'hey', t + 1.9, 1, 1, 0.6); }],
  out: [1.1, 0.95, (o, t) => { O(o, t, 0.62, 0.34, 'sine', 1300, { to: 190, a: 0.02, hold: 0.8, vib: 9, vd: 30 }); tone(o, 'boing', t + 0.62, 41, 1, 0.75); tone(o, 'tuba', t + 0.62, 38, 0.4, 0.6); O(o, t + 0.86, 0.12, 0.3, 'sine', 260, { to: 720 }); }],
};
let stingT = 0;

// ---------- диктор ----------
let annP = null, annI = null, annBin = null;
const annBuf = new Map(), annLast = new Map(), annCur = { end: 0, pr: 0, g: null, id: 0 };
const PRI = { out: 1, hit: 0, lose: 3, win: 3, podium: 4, go: 2, start: 2, menu: 0, count: 2, last: 1, fight: 1 };
const annLoad = () => annP || (annP = Promise.all([get('announce.json', 'json'), get('announce.bin', 'arrayBuffer')]).then(r => { annI = r[0]; annBin = r[1]; }, e => { annP = null; throw e; }));
async function annGet(e) {
  let b = annBuf.get(e[0]);
  if (b) return b;
  if (!alt) try { b = await native(annBin.slice(e[0], e[0] + e[1])); } catch (_) { alt = true; }
  if (!b) b = await altDecode(new Uint8Array(annBin, e[0], e[1]));
  annBuf.set(e[0], b);
  return b;
}
const annJingle = t => { const g = C.createGain(); g.gain.value = 0.5; g.connect(bus.music); line(g, t, 'bell', 0.09, 0.5, 'g5 b5 d6:3'); tone(g, 'boing', t + 0.2, 45, 1, 0.5); setTimeout(() => g.disconnect(), 2500); };

const wake = () => C && C.state !== 'running' && C.state !== 'closed' && C.resume().catch(() => {});

export const audio = {
  get ctx() { return C; },
  /** где горят костры, для треска */
  fires: [{ x: 0, z: 0 }],
  /** вызвать из первого касания; повторный вызов безвреден. → AudioContext|null */
  unlock() {
    if (!C) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {} // iOS: звук и при беззвучном режиме
      C = new AC({ latencyHint: 'interactive' });
      graph();
      const s = C.createBufferSource();
      s.buffer = C.createBuffer(1, 1, C.sampleRate);
      s.connect(C.destination);
      s.start();
      // звонок или свёрнутое приложение глушат контекст: будим первым же касанием
      for (const e of ['pointerdown', 'touchend', 'keydown']) addEventListener(e, wake, { passive: true });
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) wake();
        musTick(); // свёрнуто: музыка встаёт, вернулись: с начала такта
        bus.all.gain.setTargetAtTime(document.hidden ? 0 : 1, C.currentTime, 0.05); // голосовой чат идёт мимо и не глохнет
      });
      setInterval(ambTick, 250);
      M.timer = setInterval(musTick, 90);
      annLoad().catch(() => {});
      loadIndex().catch(() => {});
      if (amb.on) { amb.on = false; audio.ambient(true); }
    }
    wake();
    return C;
  },
  listener(x, z, yaw) { L.x = x; L.z = z; L.yaw = yaw; },
  play(name, o = {}) {
    const { x, z, vol = 1, rate = 1 } = o || {};
    if (name === 'whack') name += clamp(Math.round(o.pow || (rate <= 0.85 ? 3 : vol > 0.75 ? 2 : 1)), 1, 3);
    const f = FX[name];
    if (!f || !C || C.state !== 'running' || document.hidden || VOL.sfx <= 0) return;
    const P = FLAT[name] ? { g: 1, p: 0, d: 0 } : place(x, z);
    if (!P || P.g * vol < 0.02) return;
    const t = C.currentTime;
    // не больше трёх одинаковых и MAXFX всего; важное пробивается сквозь мелочь
    let all = 0;
    for (const [n, a] of live) { const b = a.filter(e => e > t); live.set(n, b); all += b.length; }
    const same = live.get(name) || [];
    if (name === 'step') { if (t - lastStep < 0.05 || all > 10) return; lastStep = t; }
    if (same.length >= (f[1] > 3 ? 4 : 3) || t - (lastAt.get(name) || -1) < 0.025 || all >= MAXFX + f[1] * 2) return;
    const len = name === 'wind' && o.dur > 0 ? Math.min(o.dur, 8) + 0.1 : f[0];
    same.push(t + len);
    live.set(name, same);
    lastAt.set(name, t);
    const jazz = name === 'round' || name === 'end', { g, e } = outAt(P, vol * 0.6 * (GAIN[name] || 1), jazz ? bus.music : bus.sfx, f[3]);
    f[2](g, t + 0.005, rate * (FLAT[name] ? 1 : rnd(0.93, 1.07)), o);
    setTimeout(() => e.disconnect(), len * 1000 + 400);
  },
  /** заранее скачать записи бойца (номер или ключ) */
  load(ch) {
    const k = typeof ch === 'string' ? ch : (CH[ch] || {}).k;
    return k ? loadPack(k).then(() => true, () => false) : Promise.resolve(false);
  },
  /** реплика; → длительность в секундах (для облачка и рта). id: у одного бойца звучит одна */
  say(ch, i, { x, z, id = 'me' } = {}) {
    const k = (CH[ch] || {}).k, text = k && PHR[k][i];
    if (!text) return 0;
    const e = index && index[k] ? index[k][i] : undefined, cry = !e && CRY[k], dur = e ? e[2] : est(text) + (cry ? cry[0] : 0);
    const P = place(x, z);
    if (!C || C.state !== 'running' || document.hidden || !P || VOL.voice <= 0) return dur;
    hush(id);
    const now = C.currentTime;
    for (const [q, s] of says) if (s.end < now) says.delete(q);
    if (says.size >= MAXSAY) { // место только тому, кто ближе самого дальнего
      let far = null;
      for (const [q, s] of says) if (!far || s.d > far[1].d) far = [q, s];
      if (far[1].d <= P.d) return dur;
      hush(far[0]);
    }
    const me = { d: P.d, end: now + dur + 0.7, g: null };
    says.set(id, me);
    const wire = v => { const o = outAt(P, v, bus.voice, P.d > 10 ? 0.15 : 0); me.g = o.g; me.e = o.e; return o.g; };
    const synth = () => { // записи нет или не успела: звериный голос и бормотание
      if (says.get(id) !== me || me.g) return;
      const o = wire(0.9), t = C.currentTime + 0.01, c = CRY[k];
      if (c) c[1](o, t);
      const t0 = c ? c[0] : 0, d = Math.max(0, dur - t0 - 0.1);
      if (d > 0.15) mumble(o, k, t + t0, d);
      me.end = t + dur;
      setTimeout(() => says.get(id) === me && hush(id), dur * 1000 + 150);
    };
    if (e === 0) { synth(); return dur; }
    const to = setTimeout(synth, 500);
    decode(k, i).then(b => {
      clearTimeout(to);
      if (says.get(id) !== me || me.g) return;
      if (!b) return synth();
      const s = (me.src = C.createBufferSource());
      s.buffer = b;
      s.playbackRate.value = (index[k][i] || [])[3] || 1;
      s.connect(wire(1.25));
      s.start();
      me.end = C.currentTime + b.duration / s.playbackRate.value;
      s.onended = () => { if (says.get(id) === me) says.delete(id); me.e.disconnect(); };
    }).catch(() => { clearTimeout(to); synth(); });
    return dur;
  },
  /** звериный голос отдельно, например при ударе или гибели; у людей ничего */
  cry(ch, { x, z, vol = 0.7 } = {}) {
    const c = CRY[(CH[ch] || {}).k], P = place(x, z);
    if (!c || !P || !C || C.state !== 'running' || document.hidden) return;
    const { g, e } = outAt(P, vol, bus.sfx, 0);
    c[1](g, C.currentTime + 0.005);
    setTimeout(() => e.disconnect(), c[0] * 1000 + 300);
  },
  ambient(on) {
    amb.on = !!on;
    if (!C) return;
    if (on) windOn();
    bus.amb.gain.setTargetAtTime(on ? 0.5 : 0, C.currentTime, 0.6);
  },
  /** kind: sfx | voice (реплики) | music (ветер, костёр, джинглы раунда); v 0..1 */
  vol(kind, v) {
    if (!(kind in VOL)) return;
    VOL[kind] = clamp(+v || 0, 0, 1.5);
    if (C) bus[kind].gain.setTargetAtTime(VOL[kind], C.currentTime, 0.03);
  },
  /** музыка включена? false: мгновенно со скрэтчем, true: обратно с начала такта. quiet: без скрэтча */
  music(on, { quiet } = {}) {
    on = !!on;
    if (M.on === on) return;
    M.on = on;
    if (!C || C.state !== 'running' || document.hidden) return;
    if (M.g) { cut(M.g, C.currentTime + 0.008, 0.008); M.g = null; }
    if (!quiet && M.name) audio.play('scratch', { vol: on ? 0.5 : 1, rate: on ? 1.5 : 1 });
    if (on) musTick();
  },
  /** тема (gopak|phonk|polka|tense|menu|podium) или id режима; null: стихнуть. Меняется на ближайшей доле */
  theme(name) {
    name = name || null;
    if (name === M.name) return;
    const was = M.g, T = M.name && tune(M.name);
    M.name = name;
    M.want = M.cur = 0;
    if (!was) { M.step = 0; return void (name && C && musTick()); }
    const now = C.currentTime;
    if (!name) { cut(was, now + 0.35, 0.35); M.g = null; M.step = 0; return; }
    const dt = beat(T) * 4;
    let t = M.next + ((4 - (M.step & 3)) & 3) * (dt / 4);
    while (t - dt > now + 0.04) t -= dt;
    cut(was, t);
    M.g = group(t);
    M.step = 0;
    M.next = t;
    musTick();
  },
  /** 0..1: накал раунда. Темп до +24%, больше инструментов, тон выше */
  intensity(v) { M.want = clamp(+v || 0, 0, 1); },
  /** intro | go | win | lose | podium | out. Кроме intro, следом сам говорит диктор (voice: false отключает). → секунд */
  stinger(kind, { voice = true } = {}) {
    const s = STING[kind];
    if (!s) return 0;
    if (!C || C.state !== 'running' || document.hidden) return s[0];
    const t = C.currentTime + 0.01, g = C.createGain();
    g.gain.value = 0.75;
    g.connect(bus.music);
    duck(t, s[0] * 0.85, 0.22);
    s[2](g, t);
    setTimeout(() => g.disconnect(), s[0] * 1000 + 900);
    stingT = t + s[1];
    if (voice && kind !== 'intro') audio.announce(kind);
    return s[0];
  },
  /** диктор: id режима или start, go, win, lose, out, podium, menu, count, last, hit, fight, king, phone, refund. Нет записи: джингл. → секунд */
  announce(key, { vol = 1 } = {}) {
    if (!C || C.state !== 'running' || document.hidden) return 0;
    const now = C.currentTime, pr = PRI[key] === undefined ? 5 : PRI[key], A = annCur;
    if (now < A.end && pr < A.pr) return 0;
    const t = Math.max(now + 0.02, stingT), list = annI && annI[key];
    let e = null;
    if (list && list.length) { // не повторяемся
      let i = (Math.random() * list.length) | 0;
      if (list.length > 1 && i === annLast.get(key)) i = (i + 1) % list.length;
      annLast.set(key, i);
      e = list[i];
    }
    if (A.g) { A.g.gain.cancelScheduledValues(now); A.g.gain.setTargetAtTime(0, now, 0.02); A.g = null; }
    const id = ++A.id, dur = e ? e[2] : 0.6;
    A.end = t + dur;
    A.pr = pr;
    if (annI && !e) { annJingle(t); return dur; }
    annLoad().then(() => e || (e = (annI[key] || [])[0])).then(e => e && annGet(e)).then(b => {
      if (A.id !== id) return;
      const at = Math.max(t, C.currentTime + 0.01);
      if (!b) return annJingle(at);
      if (at - t > 1.5) return; // опоздал
      const s = C.createBufferSource(), g = (A.g = C.createGain()), r = C.createGain();
      s.buffer = b;
      g.gain.value = 1.35 * vol * e[3];
      r.gain.value = 0.22;
      s.connect(g).connect(bus.voice);
      g.connect(r).connect(bus.rev); // как на стадионе
      duck(at, b.duration);
      s.start(at);
      A.end = at + b.duration;
      s.onended = () => { if (A.g === g) A.g = null; g.disconnect(); setTimeout(() => r.disconnect(), 900); };
    }).catch(() => A.id === id && annJingle(Math.max(t, C.currentTime + 0.01)));
    return dur;
  },
  names: [...Object.keys(FX), 'whack'],
  themes: Object.keys(THEMES),
  stingers: Object.keys(STING),
  /** для проверок */
  _t: { decode, forceAlt: b => { alt = b; decoded.clear(); }, tap: n => bus.out.connect(n), says, M, SET, INS, FX, tunes: () => tunes, ann: () => annI,
    /** отрисовать вне реального времени: kind fx|theme|sting → AudioBuffer */
    async offline(kind, name, sec, { k = 0, vol = 1, opt = {} } = {}) {
      const keep = [C, bus, NB, wavs.size ? new Map(wavs) : null, { ...M }], X = new OfflineAudioContext(1, Math.ceil(sec * 44100), 44100);
      C = X;
      graph();
      if (kind === 'fx') { const { g } = outAt({ g: 1, p: 0, d: 0 }, vol * 0.6 * (GAIN[name] || 1), bus.sfx, FX[name][3]); FX[name][2](g, 0.005, 1, opt); }
      else if (kind === 'sting') { const g = C.createGain(); g.gain.value = 0.75; g.connect(bus.music); STING[name][2](g, 0.01); }
      else { Object.assign(M, { name, step: 0, next: 0.02, want: k, cur: k, key: 0 }); M.g = group(0); pump(sec); }
      [C, bus, NB] = keep;
      Object.assign(M, keep[4]);
      return X.startRendering();
    } },
};
