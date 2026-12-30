// Звук: эффекты целиком синтезом на WebAudio, реплики бойцов из assets/voice, ветер и костёр фоном.
import { CH } from '../shared/const.js';
import { PHR } from './phrases.js';

const DIR = new URL('../assets/voice/', import.meta.url).href;
const FAR = 46, MAXFX = 22, MAXSAY = 3, KEEP = 56;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), rnd = (a, b) => a + Math.random() * (b - a);

let C = null, bus = null, NB = null; // контекст, шины, белый шум
const L = { x: 0, z: 0, yaw: 0 }, VOL = { sfx: 1, voice: 1, music: 0.7 };
const live = new Map(), lastAt = new Map(); // имя → [когда закончится]; имя → когда играло
let lastStep = 0;

function graph() {
  const g = v => { const n = C.createGain(); n.gain.value = v; return n; };
  bus = { all: g(1), sfx: g(VOL.sfx), voice: g(VOL.voice), music: g(VOL.music), rev: g(0.5), drive: C.createWaveShaper(), amb: g(0) };
  const cmp = C.createDynamicsCompressor();
  cmp.threshold.value = -14;
  cmp.ratio.value = 6;
  cmp.attack.value = 0.003;
  cmp.release.value = 0.18;
  bus.all.connect(cmp).connect(C.destination);
  // лёгкий перегруз: удары плотнее и слышны на динамике телефона
  const cv = new Float32Array(1025);
  for (let i = 0; i < 1025; i++) cv[i] = Math.tanh((i / 512 - 1) * 2.2) / Math.tanh(2.2);
  bus.drive.curve = cv;
  bus.sfx.connect(bus.drive).connect(bus.all);
  bus.voice.connect(bus.all);
  bus.music.connect(bus.all);
  bus.amb.connect(bus.music);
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
};
const FLAT = { ui: 1, round: 1, end: 1 }; // без позиции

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
const get = async (u, type) => { const r = await fetch(DIR + u); if (!r.ok) throw Error(u + ' ' + r.status); return r[type](); };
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
        bus.all.gain.setTargetAtTime(document.hidden ? 0 : 1, C.currentTime, 0.05); // голосовой чат идёт мимо и не глохнет
      });
      setInterval(ambTick, 250);
      loadIndex().catch(() => {});
      if (amb.on) { amb.on = false; audio.ambient(true); }
    }
    wake();
    return C;
  },
  listener(x, z, yaw) { L.x = x; L.z = z; L.yaw = yaw; },
  play(name, { x, z, vol = 1, rate = 1 } = {}) {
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
    same.push(t + f[0]);
    live.set(name, same);
    lastAt.set(name, t);
    const jazz = name === 'round' || name === 'end', { g, e } = outAt(P, vol * 0.6, jazz ? bus.music : bus.sfx, f[3]);
    f[2](g, t + 0.005, rate * rnd(0.93, 1.07));
    setTimeout(() => e.disconnect(), f[0] * 1000 + 400);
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
  names: Object.keys(FX),
  /** для проверок */
  _t: { decode, forceAlt: b => { alt = b; decoded.clear(); }, tap: n => bus.all.connect(n), says },
};
