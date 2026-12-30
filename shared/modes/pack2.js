// Деньги из банкомата, шары на льду, ветер на крыше.
import { CH } from '../const.js';
const { hypot, sin, cos, abs, min, max, floor, ceil, PI, atan2, round, sign } = Math, TAU = PI * 2, R1 = v => round(v * 100) / 100;
const cl = (v, a, b) => max(a, min(b, v)), rr = (g, a, b) => a + (b - a) * g.rnd(), wrap = a => atan2(sin(a), cos(a));
const near1 = (L, x, z) => { let b = null, bd = 1e9; for (const o of L) { const d = hypot(o.x - x, o.z - z); if (d < bd) (bd = d), (b = o); } return b; };
const wallAt = (b, x, z) => { const ex = x - b.x, ez = z - b.z, nx = cl(ex, -b.hw, b.hw), nz = cl(ez, -b.hd, b.hd); return [ex - nx, ez - nz]; }; // от стены к точке

// ================================================= 1. ДЕНЬГИ
const VAL = [1, 5, 10, 50, 405], RAIN = 10;
const wad = g => rr(g, 0, 1) < 0.46 ? 0 : g.rnd() < 0.5 ? 1 : g.rnd() < 0.72 ? 2 : 3;
// купюра летит из точки в точку T секунд, поднять можно под конец полёта. По сети идёт один раз, событием
function cash(g, k, x, y, z, tx, tz, T, own = 0) {
  const D = g.d; if (D.C.size > 170) return; let f = null;
  for (let i = 0; i < 7; i++) { f = g.floor(tx, tz); if (f !== null && (abs(tx) > 1.5 || abs(tz) > 1.3)) break; f = null; if (abs(tx) < 1.6 && abs(tz) < 1.5) { tx = sign(tx || 1) * (1.8 + i * 0.3); } else { tx *= 0.85; tz *= 0.85; } }
  if (f === null) return; const c = { id: ++D.id, k, x: tx, y: f, z: tz, at: g.t + T, die: g.t + T + (k === 4 ? 60 : 13), own, ot: g.t + T + 0.35 }; D.C.set(c.id, c); D.nw.push(c.id, k, R1(x), R1(y), R1(z), R1(tx), R1(f), R1(tz), round(T * 1000));
}
function spit(g, n, r0 = 2.4, r1 = 8, a = null) { for (let i = 0; i < n; i++) { const w = a === null ? g.rnd() * TAU : a + (g.rnd() - 0.5) * 2.2, r = rr(g, r0, r1) * g.d.S; cash(g, wad(g), 0, 2.5, 0, sin(w) * r * 1.1, cos(w) * r * 0.9, rr(g, 0.7, 1.15)); } }
function spill(g, p, n) { // выбить из бойца n рублей кучкой
  n = min(p.sc, max(5, round(n))); let left = n, m = 0; const a0 = g.rnd() * TAU;
  while (left >= 1 && m < 10) { const k = left >= 50 ? 3 : left >= 10 ? 2 : left >= 5 ? 1 : 0, a = a0 + m * 2.4, r = rr(g, 1.4, 3.2); left -= VAL[k]; m++; cash(g, k, p.x, p.y + 1.2, p.z, p.x + sin(a) * r, p.z + cos(a) * r, rr(g, 0.5, 0.8), p.id); }
  n -= left; p.sc -= n; g.d.dirty = 1; if (n > 0) g.emit({ e: 'lose', id: p.id, n }); return n;
}
const rich = g => { let b = null; for (const p of g.alive) if (p.sc > 0 && (!b || p.sc > b.sc)) b = p; return b; };
const money = {
  id: 'money', title: 'Он мне так и не вернул 405 рублей', likes: 5, rule: 'Собирай деньги, бей богатых и банкомат', time: 50, last: false,
  setup(g) {
    const n = g.players.size, S = n <= 8 ? 0.82 : n <= 16 ? 0.92 : 1; g.d = { S, C: new Map(), nw: [], tk: [], id: 0, si: 0, acc: 0, hp: 26 + n * 3, wads: n > 12 ? [14, 25, 36] : [16, 31], rt: 0, hpM: 26 + n * 3 };
    const f = (x0, x1, z0, z1, st = 'plaza') => g.box({ x: (x0 + x1) / 2 * S, z: (z0 + z1) / 2 * S, y: -0.5, hw: (x1 - x0) / 2 * S, hd: (z1 - z0) / 2 * S, st });
    f(-6, 6, -4.5, 4.5, 'plaza2'); for (const s of [-1, 1]) { const q = (a, b, c, d) => f(min(a * s, b * s), max(a * s, b * s), c, d); q(6, 10.5, -4.5, -1.3); q(6, 10.5, 1.3, 4.5); q(6, 7.1, -1.3, 1.3); q(9.4, 10.5, -1.3, 1.3); }
    f(-7.5, -1.3, -8, -4.5); f(1.3, 7.5, -8, -4.5); f(-1.3, 1.3, -8, -6.9); f(-7.5, 7.5, 4.5, 8);
    for (const s of [-1, 1]) g.box({ x: s * 4.7 * S, z: -6.6 * S, y: 0.55, hh: 0.55, hw: 1.35, hd: 0.8, st: 'garage', nospawn: 1 }), g.box({ x: s * 8.7 * S, z: 3.1 * S, y: 0.1, hh: 0.12, hw: 1.05, hd: 0.8, st: 'matras', bounce: 13, nospawn: 1 });
    g.d.atm = g.box({ x: 0, z: 0, y: 1.05, hh: 1.05, hw: 0.8, hd: 0.6, st: 'atm', wall: 1 });
  },
  spawn(g, p) { const n = max(6, g.players.size), a = g.d.si++ / n * TAU + 0.3; return { x: sin(a) * 6.3 * g.d.S, z: cos(a) * 5.6 * g.d.S, y: 0 }; },
  info(g) { return { atm: [0, 0], cash: [...g.d.C.values()].map(c => [c.id, c.k, R1(c.x), R1(c.y), R1(c.z)]) }; },
  start(g) { spit(g, 16 + g.players.size, 2.2, 7); g.emit({ e: 'atm', h: 2 }); },
  strike(g, p) {
    if (!p.hits || p.hits.has('atm')) return; const [x, z] = wallAt(g.d.atm, p.x, p.z), d = hypot(x, z); if (d > 1.35 || p.y > 2 || abs(wrap(atan2(-p.x, -p.z) - p.yaw)) > 1.1) return;
    p.hits.add('atm'); const hv = p.act === 4, k = hv ? 5 : p.act === 3 ? 3 : 1; spit(g, k, 1.9, 4.5, atan2(p.x, p.z)); g.emit({ e: 'atm', h: hv ? 1 : 0 }); g.d.hp -= k + 1;
    if (g.d.hp <= 0) { g.d.hp = g.d.hpM; g.say_('БАНКОМАТ РВАНУЛ!', 1); spit(g, 22 + g.players.size, 2.4, 9); g.boom(0, 1, 0, 4.2, 12, 3, 0, 'atm'); g.emit({ e: 'atm', h: 2 }); }
  },
  fall(g, p) { const n = ceil(p.sc / 2); if (n > 0) { p.sc -= n; g.emit({ e: 'lose', id: p.id, n, f: 1 }); let l = n, i = 0; while (l >= 5 && i++ < 9) { const k = l >= 50 ? 3 : l >= 10 ? 2 : 1, a = g.rnd() * TAU, r = rr(g, 2.4, 6) * g.d.S; l -= VAL[k]; cash(g, k, 0, 2.5, 0, sin(a) * r, cos(a) * r, 1); } } g.d.dirty = 1; g.respawn(p); p.md = 0; },
  step(g, dt) {
    const D = g.d, n = g.players.size, rain = g.left <= RAIN;
    D.acc += dt * (rain ? 5 + n * 0.75 : 1.8 + n * 0.2 + g.t * 0.03);
    if (rain && !D.rain) { D.rain = 1; g.say_('ДОЖДЬ ИЗ ДЕНЕГ!', 1); g.emit({ e: 'rain' }); }
    while (D.acc > 1) { D.acc--; if (rain && g.rnd() < 0.8) { const a = g.rnd() * TAU, r = (0.2 + 0.8 * Math.sqrt(g.rnd())) * 9.5 * D.S, x = sin(a) * r, z = cos(a) * r * 0.8; cash(g, wad(g), x + 1, 13, z, x, z, rr(g, 1.3, 1.9)); } else spit(g, 1); }
    if (D.wads.length && g.t > D.wads[0]) { D.wads.shift(); const a = g.rnd() * TAU; cash(g, 4, 0, 2.5, 0, sin(a) * 6 * D.S, cos(a) * 5 * D.S, 1.5); g.say_('ДОЛГ 405 РУБЛЕЙ! ХВАТАЙ!', 1); g.emit({ e: 'atm', h: 2 }); }
    const L = g.alive; if (D.lt === undefined || (D.lt -= dt) <= 0) (D.lt = 0.2), (D.L = rich(g)?.id || 0);
    for (const p of L) { // любой толчок с синяками вышибает деньги
      const d = p.dmg - (p.md || 0); if (p.dmg > 60) p.dmg = 60; if (d > 0.5 && p.sc > 0) spill(g, p, p.sc * cl(d * 0.02, 0.1, 0.4) * (p.id === D.L ? 1.25 : 1) + 5); p.md = p.dmg;
    }
    for (const c of D.C.values()) {
      if (g.t > c.die) { D.C.delete(c.id); D.tk.push(c.id, 0); continue; } if (g.t < c.at - 0.12) continue; let w = null, wd = 0.95;
      for (const p of L) if (!p.held && p.act !== 9 && (p.id !== c.own || g.t > c.ot)) { const d = hypot(p.x - c.x, p.z - c.z); if (d < wd && p.y - c.y < 1.3 && c.y - p.y < 1.7) (wd = d), (w = p); }
      if (w) { D.C.delete(c.id); D.tk.push(c.id, w.id); w.sc += VAL[c.k]; D.dirty = 1; if (c.k === 4) g.say_(`${w.name}: забрал 405 рублей!`); }
    }
    if (D.nw.length) g.emit({ e: 'cash', a: D.nw }), (D.nw = []); if (D.tk.length) g.emit({ e: 'take', a: D.tk }), (D.tk = []);
    if (D.dirty && (D.rt -= dt) <= 0) (D.rt = 0.5), (D.dirty = 0), g.rv++;
  },
  bot(g, p) {
    const D = g.d, a = p.ai; if ((a.mt = (a.mt || 0) - 0.3) <= 0) { a.mt = 1.5 + g.rnd() * 2; const r = g.rnd(); a.mm = r < 0.18 ? 'atm' : r < 0.42 ? 'rob' : 'pick'; }
    const L = g.players.get(D.L); if (a.mm === 'rob' && L && L !== p && !L.held && hypot(L.x - p.x, L.z - p.z) < 7) return { foe: L, chase: 1 };
    if (a.mm === 'atm' && g.left > RAIN) return { x: 0, z: 0, stop: 1.35, fight: 1.4, b: hypot(p.x, p.z) < 2.1 && g.rnd() < 0.5 ? (g.rnd() < 0.3 ? 2 : 1) : 0 };
    let b = null, bs = 0; for (const c of D.C.values()) { const s = (VAL[c.k] ** 0.5 + 1) / (hypot(c.x - p.x, c.z - p.z) + 1.2) * (0.5 + g.rnd() * (1.4 - a.lvl)); if (s > bs) (bs = s), (b = c); }
    return b ? { x: b.x, z: b.z, stop: 0.25, fight: 1.6 } : { x: sin(p.id) * 4, z: cos(p.id) * 4, stop: 1.5 };
  },
  rank(g) { const m = new Map(); for (const p of g.players.values()) (m.get(p.sc) || m.set(p.sc, []).get(p.sc)).push(p); return [...m.keys()].sort((a, b) => b - a).map(k => m.get(k)); },
  result(g) { const b = rich(g); return b ? { id: b.id, sc: b.sc } : null; },
  data(g) { return { m: g.alive.flatMap(p => [p.id, p.sc]), h: R1(g.d.hp / g.d.hpM) }; },
};

// ================================================= 2. ШАРЫ
const BR = 0.45 * 1.7, CELL = 2;
const onlyBall = g => { for (const p of g.alive) p.ball = 1; };
// до T секунд один раз возвращаем упавшего: вылететь на второй секунде обидно
const save = T => function (g, p) { const S = g.d.sv ||= new Set(); if (g.t > T || S.has(p.id)) return g.out(p); S.add(p.id); p.dmg = 0; g.respawn(p); p.pv = null; if (g.d.R) p.ball = 1; g.emit({ e: 'saved', id: p.id }); };
const ball = {
  id: 'ball', title: 'Обрел идеальную форму - шар', likes: 4, rule: 'Тарань и выталкивай всех с арены', time: 45, noGrab: true,
  setup(g) {
    const n = g.players.size, R = n <= 8 ? 8.9 : n <= 16 ? 10.2 : 11, K = floor((R - 2.4) / CELL), N = floor(R / CELL), rings = Array.from({ length: K + 1 }, () => []), hole = new Set();
    g.d = { R, K, rings, bs: [], si: 0, k: 0, pt: 3.2, pw: 5.5, safe: R };
    const hr = N - 1.45 > 2.6 ? 3 : 2; for (const [i, j] of [[hr, hr - 1], [-hr, -(hr - 1)], [hr - 1, -hr], [-(hr - 1), hr]]) if (n > 4 || i > 0) hole.add(i + ',' + j);
    for (let j = -N; j <= N; j++) { let run = null; for (let i = -N; i <= N + 1; i++) { // клетки одного кольца в ряду склеены
      const d = hypot(i, j) * CELL, k = d > R || i > N || hole.has(i + ',' + j) ? -1 : min(K, floor((R - d) / CELL)); if (run && run.k === k) { run.b = i; continue; }
      if (run && run.k >= 0) rings[run.k].push(g.box({ x: (run.a + run.b) / 2 * CELL, z: j * CELL, y: -0.5, hw: (run.b - run.a + 1) / 2 * CELL, hd: CELL / 2, st: run.k & 1 ? 'ice2' : 'ice' })); run = { k, a: i, b: i }; } }
    const bump = (x, z, hw, hd, t, k) => { const b = g.box({ x, z, y: 0.45, hh: 0.45, hw, hd, st: 'bump', wall: 1 }); g.d.bs.push({ b, t, k }); return b; };
    const e = (N + 0.5) * CELL - 0.3, w = CELL * (N > 4 ? 2.3 : 1.9); bump(0, -e, w, 0.3, 'wall', 0); bump(-e, 0, 0.3, w, 'wall', 0); bump(e, 0, 0.3, w, 'wall', 0); bump(0, e, w, 0.3, 'wall', 0);
    const q = (hr - 1) * CELL + (n > 8 ? 0.6 : 0.2); for (const [x, z] of n > 4 ? [[1, 1], [-1, 1], [1, -1], [-1, -1]] : [[1, 1], [-1, -1]]) { const d = hypot(q * x, q * z); bump(x * q, z * q, 0.5, 0.5, 'post', min(K, max(0, floor((R - d) / CELL)))); }
    bump(0, 0, 0.6, 0.6, 'core', 99);
  },
  spawn(g) { const n = max(5, g.players.size), i = g.d.si++, a = i / n * TAU + 0.4, r = g.d.R * (n > 12 && i & 1 ? 0.45 : 0.7); let x = sin(a) * r, z = cos(a) * r; for (let k = 0; k < 8 && (g.floor(x, z, 5, 0) === null || g.d.bs.some(q => hypot(...wallAt(q.b, x, z)) < 0.9)); k++) (x = sin(a + k * 0.16) * r * 0.94), (z = cos(a + k * 0.16) * r * 0.94); return { x, z, y: 0 }; },
  placed: onlyBall, start: onlyBall, fall: save(21),
  info(g) { return { R: g.d.R, bs: g.d.bs.map(q => [q.b.id, q.t, R1(q.b.x), R1(q.b.z), q.b.hw, q.b.hd]) }; },
  strike(g, p) { // удар в шаре это рывок-таран
    if (!p.hits || p.hits.has('l')) return; p.hits.add('l'); if ((p.lc || 0) > g.t && p.lc < g.t + 2) return; const k = p.act === 4 ? 9 : 5.5; p.lc = g.t + (p.act === 4 ? 1.1 : 0.7); p.vx += sin(p.yaw) * k; p.vz += cos(p.yaw) * k; const v = hypot(p.vx, p.vz), q = min(1, 14 / v); p.vx *= q; p.vz *= q; g.emit({ e: 'lunge', id: p.id });
  },
  step(g, dt) {
    const D = g.d, L = g.alive; onlyBall(g); for (const p of L) p.dmg = min(p.dmg, 25 + g.t * 3); // злее к концу
    if (g.t < 1) for (const p of L) p.lc = min(p.lc || 0, g.t);
    // таранный удар: ядро уже разлетело шары (byT ровно 4), усиливаем того, в кого въехали
    for (const p of L) if (p.byT === 4) { const q = g.players.get(p.by); if (!q || !q.pv || !p.pv) continue; const x = p.x - q.x, z = p.z - q.z, l = hypot(x, z) || 1, a = (q.pv[0] * x + q.pv[1] * z) / l, b = -(p.pv[0] * x + p.pv[1] * z) / l;
      if (a > 1.5 && a > b) { const m = 1 + p.dmg / 130, v = hypot(p.vx, p.vz) * m, c = min(1, 21 / v) * m; p.vx *= c; p.vz *= c; p.vy = min(6, 1 + a * 0.36); p.gr = false; p.kt = min(0.5, 0.06 + a * 0.025); p.dmg = min(250, p.dmg + a * 0.9); if (a > 5) g.emit({ e: 'smash', x: R1((p.x + q.x) / 2), y: R1(p.y + 0.8), z: R1((p.z + q.z) / 2), p: R1(a), v: p.id, a: q.id }); } }
    for (const q of D.bs) if (q.b.on !== false) for (const p of L) { if (p.y > 1 || (p.bz || 0) > g.t) continue; const [x, z] = wallAt(q.b, p.x, p.z), d = hypot(x, z); if (d > BR + 0.1 || d < 1e-4) continue;
      const nx = x / d, nz = z / d, vn = p.vx * nx + p.vz * nz, k = (q.t === 'wall' ? 6 : q.t === 'post' ? 5.5 : 6.5) + g.t * 0.04; if (vn < k) (p.vx += nx * (k - vn)), (p.vz += nz * (k - vn)); p.vy = max(p.vy, 1.5); p.bz = g.t + 0.2; p.kt = max(p.kt, 0.22); p.dmg += 1; g.emit({ e: 'boing', b: q.b.id, id: p.id }); }
    // центр копит заряд и расталкивает
    D.pt -= dt; if (D.pt < 1 && !D.pq) (D.pq = 1), g.emit({ e: 'charge' }); if (D.pt <= 0) { D.pq = 0; D.pt = max(2.3, 4.6 - g.t * 0.05); const r = min(6.2, D.R * 0.62); g.emit({ e: 'pulse', r }); for (const p of L) { const d = hypot(p.x, p.z); if (d < r && p.y < 1.8) g.knock(p, p.x || 0.1, p.z || 0.1, (D.pw + g.t * 0.05) * (1 - d / r * 0.4), 3.5, 0, 3); } }
    // пол сужается
    const T = [13, 24, 33, 39][D.k] ?? 99, R = D.rings; if (D.k < D.K) { if (g.t > T - 2.2 && !D.w) { D.w = 1; for (const b of R[D.k]) g.setPlat(b, { wob: 1 }); for (const q of D.bs) if (q.k === D.k) g.setPlat(q.b, { wob: 1 }); D.safe = D.R - (D.k + 1) * CELL; g.emit({ e: 'crack' }); } if (g.t > T) { for (const b of R[D.k]) g.setPlat(b, { on: false, wob: 0 }); for (const q of D.bs) if (q.k === D.k) g.setPlat(q.b, { on: false, wob: 0 }); D.w = 0; D.k++; g.emit({ e: 'drop', r: R1(D.safe) }); } }
    for (const p of L) p.pv = [p.vx, p.vz];
  },
  bot(g, p) {
    const D = g.d, l = p.ai.lvl, px = p.x + p.vx * (0.5 + l * 0.6), pz = p.z + p.vz * (0.5 + l * 0.6), r = hypot(px, pz);
    if (r > D.safe - 0.9 || (g.floor(px, pz, 3) === null && l > 0.36)) { const a = atan2(p.x, p.z), q = D.safe * 0.4; return { x: sin(a) * q, z: cos(a) * q, fight: false }; }
    const f = near1(g.alive.filter(v => v !== p && !v.held), p.x, p.z); if (!f) return { x: 1.6, z: 0 }; const d = hypot(f.x - p.x, f.z - p.z), out = hypot(f.x, f.z) > hypot(p.x, p.z) - 0.6, ang = abs(wrap(atan2(f.x - p.x, f.z - p.z) - p.yaw));
    if (!out && d > 2.4 && g.rnd() < l) { const a = atan2(f.x, f.z), q = max(1.4, hypot(f.x, f.z) - 3); return { x: sin(a) * q, z: cos(a) * q, foe: f }; }
    return { foe: f, chase: 1, b: ang < 0.35 && d < 4 && g.rnd() < 0.12 + l * 0.25 ? (g.rnd() < 0.25 ? 2 : 1) : 0 };
  },
};

// ================================================= 3. ВЕТЕР
const HUR = 25; // с какой секунды ураган
const FLY = { dosh: { r: 0.8, h: 1.1, y: 0.5, v: 13, pw: 7, up: 3.5, d: 6 }, kover: { r: 1.25, h: 0.7, y: 0.35, v: 9, pw: 8.5, up: 5, d: 6 }, velik: { r: 1, h: 1, y: 0, v: 11, pw: 11, up: 5, d: 10 }, holod: { r: 1.15, h: 1.15, y: 0, v: 9.5, pw: 16, up: 7, d: 16 }, larek: { r: 1.9, h: 2, y: 0, v: 8, pw: 18, up: 8, d: 18 } };
// насколько боец прикрыт от ветра стеной: 0 открыт, 1 спрятан
function shade(g, p) {
  const w = g.W.wind, A = hypot(w.x, w.z); if (A < 1) return 0; const ux = -w.x / A, uz = -w.z / A;
  for (const c of g.d.cov) { const b = c.b; if (b.on === false || p.y > b.y + b.hh - 0.5) continue; for (let s = 0.5; s <= 2.8; s += 0.35) { const [x, z] = wallAt(b, p.x + ux * s, p.z + uz * s); if (hypot(x, z) < 0.12) return s < 2 ? 1 : 0.75; } }
  return 0;
}
function toss(g, type, wait = 0.95) { // заказать предмет: дорожка-предупреждение, потом полёт по ветру
  const D = g.d, a = D.a, ux = sin(a), uz = cos(a), L = g.alive, t = L.length && g.rnd() < 0.6 ? L[floor(g.rnd() * L.length)] : { x: rr(g, -0.8, 0.8) * D.hw, z: rr(g, -0.8, 0.8) * D.hd };
  const s = 17, x = t.x - ux * s, z = t.z - uz * s; D.q.push({ type, x, z, ux, uz, a, at: g.t + wait }); g.emit({ e: 'lane', x: R1(t.x), z: R1(t.z), a: R1(a), w: FLY[type].r, k: type, t: wait });
}
const wind = {
  id: 'wind', title: 'шквалистый ветер', likes: 6, rule: 'Прячься от ветра и не улети с крыши', time: 45, killY: -8, fall: save(21),
  setup(g) {
    const n = g.players.size, S = n <= 4 ? 0.8 : n <= 8 ? 0.9 : n <= 16 ? 1 : 1.08, hw = 9.6 * S, hd = 6.9 * S; g.W.slip = 0.62;
    g.d = { S, hw, hd, cov: [], par: [], rp: 0, q: [], si: 0, a: g.rnd() * TAU, A: 4, to: 4, ph: 0, pt: 0.5, n: 0, acc: 0, br: 0 };
    g.box({ x: 0, z: 0, y: -0.5, hw, hd: hd - 1.6 * S, st: 'roof' }); for (const s of [-1, 1]) g.box({ x: 0, z: s * (hd - 0.8 * S), y: -0.5, hw: hw - 2 * S, hd: 0.8 * S, st: 'roof' });
    // бортик не даёт просто съехать, но его отрывает кусок за куском
    const par = (x, z, w, d) => g.d.par.push(g.box({ x, z, y: 0.24, hh: 0.24, hw: w, hd: d, st: 'cov_par', wall: 1 })), X = hw - 2 * S, Z = hd - 1.6 * S;
    for (const s of [-1, 1]) { for (const i of [-1, 0, 1]) par(i * X * 0.68, s * (hd - 0.16), X * 0.25, 0.14); for (const i of [-1, 1]) par(s * (hw - 0.16), i * Z * 0.52, 0.14, Z * 0.36); }
    const c = (t, x, z, w, d, h, k) => { const b = g.box({ x: x * S, z: z * S, y: h / 2, hh: h / 2, hw: w, hd: d, st: 'cov_' + t, wall: 1 }); g.d.cov.push({ b, t, k }); };
    c('lift', 0.3, -1.9, 1.5, 0.95, 1.5, 0); c('larek', -5.6, 2.3, 1.2, 0.85, 1.6, 1); c('truba', 5.7, -3.3, 0.75, 0.6, 1.4, 0); c('truba', 4.7, 3, 0.75, 0.6, 1.4, 3); c('truba', -5.2, -3.4, 0.75, 0.6, 1.4, 2); c('ant', -0.6, 3.6, 0.32, 0.32, 1.5, 4);
  },
  spawn(g) { const n = max(6, g.players.size), i = g.d.si++; let a = i / n * TAU + 0.2, x, z; for (let k = 0; k < 8; k++, a += 0.14) { const r = n > 14 && i & 1 ? 0.42 : 0.7; x = sin(a) * r * g.d.hw; z = cos(a) * r * g.d.hd; if (!g.d.cov.some(q => hypot(...wallAt(q.b, x, z)) < 0.8)) break; } return { x, z, y: 0 }; },
  info(g) { return { hw: g.d.hw, hd: g.d.hd, par: g.d.par.map(b => [b.id, R1(b.x), R1(b.z), b.hw, b.hd]), cov: g.d.cov.map(q => [q.b.id, q.t, R1(q.b.x), R1(q.b.z), q.b.hw, q.b.hd, R1(q.b.hh * 2)]) }; },
  hit(g, a, v) { const w = g.W.wind, A = hypot(w.x, w.z), l = hypot(v.vx, v.vz); if (A > 10 && l > 1 && (v.vx * w.x + v.vz * w.z) / A / l > 0.45) { v.vx *= 1.3; v.vz *= 1.3; g.emit({ e: 'tail', id: v.id }); } },
  step(g, dt) {
    const D = g.d, W = g.W, hur = g.t > HUR, n = g.players.size; D.pt -= dt;
    if (hur && !D.hur) { D.hur = 1; D.ph = 2; D.pt = 99; g.say_('УРАГАН!!!', 1); g.emit({ e: 'warn', a: R1(D.a), n: 9, h: 1 }); D.turn = g.rnd() < 0.5 ? -1 : 1; }
    if (hur) { D.to = 28.5 + (g.t - HUR) * 0.9; D.a += D.turn * dt * (0.4 + (g.t - HUR) * 0.03); }
    else if (D.pt <= 0) {
      if (D.ph === 0) { D.ph = 1; D.pt = D.n ? 1.35 : 1.2; let a, i = 0; do a = g.rnd() * TAU; while (abs(wrap(a - D.a)) < 1 && i++ < 9); D.na = a; g.emit({ e: 'warn', a: R1(a), n: D.n + 1 }); D.a = a; D.to = 5; }
      else if (D.ph === 1) { D.ph = 2; D.n++; D.pt = 2.3 + D.n * 0.12; D.to = 27 + D.n * 1.1; g.emit({ e: 'gust', a: R1(D.a), n: D.n }); toss(g, D.n % 3 === 0 ? 'holod' : D.n & 1 ? 'dosh' : 'kover', 0.7); }
      else { D.ph = 0; D.pt = max(0.5, 1.5 - D.n * 0.12); D.to = 4; }
    }
    D.A += (D.to - D.A) * min(1, dt * (D.to > D.A ? 5 : 6)); W.wind.x = sin(D.a) * D.A; W.wind.z = cos(D.a) * D.A;
    for (const p of g.alive) { p.dmg = min(p.dmg, 15 + g.t * 2); // за стеной тихо; разницу в весе сглаживаем, чтобы тяжёлые не стояли столбом
      const k = shade(g, p); p.sh = k; const wt = CH[p.ch].wt, full = (p.gr ? 1 : 1.5) / wt, want = (p.gr ? 1 : 1.5) / wt ** 0.35 * (1 - k * 0.92), q = (want - full) * dt; p.vx += W.wind.x * q; p.vz += W.wind.z * q;
      if (p.held) p.vx = p.vz = 0;
    }
    if (g.t > 12 + D.rp * 1.9 && D.par.length && D.ph === 2) { // отрываем кусок бортика с подветренной стороны
      D.rp++; const b = D.par.reduce((a, b) => (b.x * sin(D.a) + b.z * cos(D.a) > a.x * sin(D.a) + a.z * cos(D.a) ? b : a)); D.par.splice(D.par.indexOf(b), 1); g.setPlat(b, { on: false }); g.emit({ e: 'rip', b: b.id, k: 'par' }); }
    // мусор по ветру
    if (D.ph === 2) { D.acc += dt * (0.5 + n * 0.035 + g.t * 0.022 + (hur ? 0.5 : 0)); if (D.acc > 1) { D.acc = 0; const r = g.rnd(); toss(g, r < 0.38 ? 'dosh' : r < 0.64 ? 'kover' : r < 0.84 ? 'velik' : 'holod'); } }
    if (g.t > HUR + 2 + D.br * 3.6) { D.br++; const c = D.cov.find(q => q.k === D.br); if (c) { g.setPlat(c.b, { on: false }); g.emit({ e: 'rip', b: c.b.id, k: c.t }); const F = FLY.larek; g.obj('w_' + c.t, { x: c.b.x, y: 0.2, z: c.b.z, yaw: D.a, vx: sin(D.a) * F.v, vz: cos(D.a) * F.v, F: c.t === 'larek' ? F : FLY.velik, up: 1, hs: new Set() }); if (c.t === 'larek') g.say_('ЛАРЁК УЛЕТЕЛ!', 1); } }
    D.q = D.q.filter(q => { if (g.t < q.at) return true; const F = FLY[q.type], v = F.v + g.t * 0.08; g.obj('w_' + q.type, { x: q.x, y: F.y, z: q.z, yaw: q.a, vx: q.ux * v, vz: q.uz * v, F, hs: new Set(), life: 4.5 }); return false; });
    for (const o of [...g.objs.values()]) { if (!o.F) continue; const F = o.F; o.x += o.vx * dt; o.z += o.vz * dt; if (o.up) { o.vx *= 1 + dt; o.vz *= 1 + dt; if (o.t > 0.7) o.y += dt * 7 * o.t; if (o.t > 4) { g.kill(o); continue; } }
      else if (abs(o.x) < D.hw + 1 && abs(o.z) < D.hd + 1) { const c = D.cov.find(q => q.b.on !== false && hypot(...wallAt(q.b, o.x, o.z)) < 0.3); if (c) { g.emit({ e: 'crash', x: R1(o.x), y: R1(o.y + 0.6), z: R1(o.z), k: o.type, b: c.b.id }); g.kill(o); continue; } }
      for (const p of g.alive) if (!o.hs.has(p.id) && hypot(p.x - o.x, p.z - o.z) < F.r + 0.35 && p.y < o.y + F.h && p.y + 1.5 > o.y) { o.hs.add(p.id); if (g.knock(p, o.vx, o.vz, F.pw, F.up, 0, F.d)) g.emit({ e: 'whack', id: p.id, k: o.type, x: R1(p.x), y: R1(p.y + 0.9), z: R1(p.z) }); } }
  },
  bot(g, p) {
    const D = g.d, l = p.ai.lvl, ux = sin(D.a), uz = cos(D.a), ex = max(abs(p.x) - D.hw + 2, abs(p.z) - D.hd + 2);
    if (D.ph >= 1 || g.t > HUR - 1.5) { // в укрытие, если успеваем
      let b = null, bs = 1e9; for (const q of D.cov) { if (q.b.on === false || q.t === 'ant') continue; const e = abs(ux) * q.b.hw + abs(uz) * q.b.hd + 0.75, x = q.b.x + ux * e, z = q.b.z + uz * e, c = g.near(x, z, 0.9, v => v !== p).length, s = hypot(x - p.x, z - p.z) + c * 1.2 + (p.id * 7 + q.b.id * 3) % 5 * (1 - l); if (s < bs) (bs = s), (b = { x, z }); }
      if (b && bs < 5 + l * 5) return { ...b, brave: 1, stop: 0.3, fight: g.t < 10 ? false : 1.7 }; const q = 3.5; return { x: -ux * q, z: -uz * q, brave: 1, stop: 0.6, fight: 1.5 };
    }
    if (ex > 0) return { x: p.x * 0.3, z: p.z * 0.3, fight: 1.6, brave: 1 }; const f = near1(g.alive.filter(v => v !== p && !v.held && hypot(v.x - p.x, v.z - p.z) < 6), p.x, p.z); return f && (p.id + floor(g.t / 4)) % 3 && abs(f.x) < D.hw - 1.4 && abs(f.z) < D.hd - 1.4 ? { foe: f, chase: 1, brave: 1 } : { brave: 1, x: -ux * 2 + sin(p.id) * 2, z: -uz * 2 + cos(p.id * 3) * 2, stop: 1, fight: 2 };
  },
  data(g) { const D = g.d; return { a: R1(wrap(D.a)), A: round(D.A * 10) / 10, p: g.t > HUR ? 3 : D.ph, s: g.alive.filter(p => p.sh > 0.5).map(p => p.id) }; },
};
export default [money, ball, wind];
