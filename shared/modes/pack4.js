// Пак 4: «кажется началось» (падающий пол), «Суп варить будем» (кастрюля), «Чудовище» (все против великана).
import { BTN, ACT, CH } from '../const.js';
const TAU = Math.PI * 2, hyp = Math.hypot, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * clamp(t, 0, 1), R2 = v => Math.round(v * 100) / 100;

// смягчить свежие толчки от бойцов (любые: удар, нырок, приём, бросок): f(кого, кто, скорость) -> множитель
function soften(g, f) { for (const p of g.alive) { if (p.kt > (p.k0 || 0) + 0.02 && p.byT > 4.85 && !p.held) { const k = f(p, p.by, hyp(p.vx, p.vz) || 1); p.vx *= k; p.vz *= k; if (k < 1) { p.vy = Math.min(p.vy, 3.5 + 4 * k); p.kt = Math.min(p.kt, 0.15 + hyp(p.vx, p.vz) / 40); } } p.k0 = p.kt; } }

// ---------- 1. пол уходит из-под ног ----------
const FY = [4.5, 0, -4.5], TS = 1.03; // высота этажей, полразмера плитки
const floor = {
  id: 'floor', title: 'кажется началось', likes: 3, rule: 'Не стой: пол падает под ногами!', time: 50,
  setup(g) {
    const n = g.players.size, N = n <= 4 ? [4, 5, 6] : n <= 12 ? [5, 6, 7] : [6, 7, 8], d = (g.d = { T: [], by: new Map(), N, next: 0, acc: 0, rk: n <= 4 ? 0.9 : n <= 12 ? 0.6 : 0.6 }); // rk: чем больше народу, тем быстрее плитки отрастают
    N.forEach((k, f) => { const o = (k - 1) / 2, dz = (f - 1) * 1.1; // нижние этажи шире и чуть ближе к камере, поэтому выглядывают
      for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { if (k > 4 && (i === 0 || i === k - 1) && (j === 0 || j === k - 1)) continue;
        const b = g.box({ x: (i - o) * 2.12, y: FY[f] - 0.25, z: (j - o) * 2.12 + dz, hw: TS, hd: TS, hh: 0.25, st: 'tile' + f }), t = { b, f, s: 0, t: 0 }; d.T.push(t); d.by.set(b.id, t); } });
    const s = d.T.filter(t => t.f === 0); for (let i = s.length - 1; i > 0; i--) { const j = Math.floor(g.rnd() * (i + 1)); [s[i], s[j]] = [s[j], s[i]]; } d.sp = s;
  },
  spawn(g) { const t = g.d.sp[g.d.next++ % g.d.sp.length].b; return { x: t.x + (g.rnd() - 0.5) * 0.6, z: t.z + (g.rnd() - 0.5) * 0.6, y: FY[0] }; },
  // после удара сверху плитка под целью трескается
  strike(g, p) { if (p.act !== ACT.HEAVY || !p.gr) return; const x = p.x + Math.sin(p.yaw) * 1.7, z = p.z + Math.cos(p.yaw) * 1.7; for (const t of g.d.T) if (!t.s && Math.abs(t.b.x - x) < TS && Math.abs(t.b.z - z) < TS && Math.abs(t.b.y + 0.25 - p.y) < 0.5) this.shake(g, t, 0.3); },
  shake(g, t, s) { t.s = 1; t.t = s; g.setPlat(t.b, { wob: 1 }); },
  step(g, dt) {
    let hi = 2; for (const p of g.alive) hi = Math.min(hi, p.y > 2.5 ? 0 : p.y > -2 ? 1 : 2); // брошенные этажи не отрастают
    const d = g.d, end = g.left < 15, wait = lerp(0.7, 0.45, g.t / 40);
    for (const p of g.alive) if (p.gr && p.on) { const t = d.by.get(p.on); if (t && !t.s) this.shake(g, t, wait + (g.t < 1.5 ? 0.35 : 0) + t.f * 0.09 + (g.players.size > 12 ? 0.1 : 0)); }
    for (const t of d.T) {
      if (!t.s) continue; t.t -= dt; if (t.t > 0) continue;
      if (t.s === 1) { t.s = 2; g.setPlat(t.b, { on: false, wob: 0 }); t.t = end ? 1e9 : lerp(2.4, 7.5, g.t / 35) * d.rk; }
      else if (!end && t.f >= hi && !g.alive.some(p => Math.abs(p.x - t.b.x) < 1.6 && Math.abs(p.z - t.b.z) < 1.6 && Math.abs(p.y - t.b.y) < 2)) { t.s = 0; g.setPlat(t.b, { on: true }); }
    }
    if (end) { // конец: пол сыплется сам, к последней секунде почти ничего не остаётся
      if (!d.fin) { d.fin = 1; g.say_('пол сыплется сам!', 1); const L = d.T.filter(t => t.s < 2); d.rate = L.length / 13; }
      d.acc += d.rate * dt * lerp(0.6, 1.5, (15 - g.left) / 13); while (d.acc >= 1) { d.acc--; const L = d.T.filter(t => t.s === 0); if (L.length) this.shake(g, L[Math.floor(g.rnd() * L.length)], 0.75); }
    }
  },
  bot(g, p) {
    const d = g.d, a = p.ai, f = p.y > 2.5 ? 0 : p.y > -2 ? 1 : 2; let best = null, bs = -1e9; if (!p.gr && a.tt && a.tt.f === f && a.tt.s !== 2) return { x: a.tt.b.x, z: a.tt.b.z, stop: 0.2, fight: false }; if (a.hd === undefined || g.rnd() < 0.12) a.hd = g.rnd() * TAU;
    for (const t of d.T) { if (t.f !== f || t.s === 2 || t.b.id === p.on) continue; const x = t.b.x - p.x, z = t.b.z - p.z, l = hyp(x, z); if (l > 5.2) continue;
      const s = -Math.abs(l - 3.9) * 0.7 + (t.s ? -3.5 : 0) + (x * Math.sin(a.hd) + z * Math.cos(a.hd)) / (l || 1) * 0.9 - (g.near(t.b.x, t.b.z, 1.2).length ? 0.7 : 0) + g.rnd() * (1.3 - a.lvl); if (s > bs) (bs = s), (best = t); }
    if (!best) return { x: 0, z: (f - 1) * 1.1, fight: false }; if (best && bs < -2) a.hd = g.rnd() * TAU;
    a.tt = best; const l = hyp(best.b.x - p.x, best.b.z - p.z); return { x: best.b.x, z: best.b.z, stop: 0.25, fight: g.rnd() < 0.25 ? 1.7 : false, jump: l > 2.6 && g.rnd() < 0.35 + a.lvl * 0.6 };
  },
  info(g) { return { N: g.d.N, ts: TS, y: FY }; },
  data(g) { const c = [0, 0, 0]; for (const t of g.d.T) if (t.s < 2) c[t.f]++; return { c }; },
};

// ---------- 2. суп ----------
const S0 = -1.7, S1 = 4.75; // уровень супа в начале и к 46-й секунде
const soupY = t => S0 + (S1 - S0) * Math.pow(clamp((t - 2) / 44, 0, 1), 0.92);
const FLOATS = [ // вид, полширина, полглубина, сколько секунд держит одного
  ['potato', 1.05, 0.95, 2.6], ['carrot', 1.6, 0.6, 2.2], ['leaf', 1.25, 0.75, 1.3], ['pelmen', 0.95, 0.9, 2], ['carrot2', 0.6, 1.6, 2.2], ['onion', 0.9, 0.9, 1.8]];
const soup = {
  id: 'soup', title: 'Суп варить будем на Арчи чат?', likes: 4, rule: 'Лезь выше: суп горячий!', time: 55,
  setup(g) {
    const n = g.players.size, k = n <= 4 ? 0.85 : n <= 12 ? 1 : 1.14, d = (g.d = { k, F: [], B: new Map(), L: S0, i: 0, ld: 3.2, ln: 0, th: 1.2, z: [], fl: 0 });
    const tier = (x, z, w, dd, top, st) => g.box({ x, z, y: top - 4, hh: 4, hw: R2(w * k), hd: R2(dd * k), st }); // посуда стоит на дне
    d.tw = [tier(0, 0, 5.6, 5.2, 0, 'pot'), tier(0, -0.4, 3.7, 3.3, 1.4, 'pan'), tier(-0.35, -0.8, 2.35, 2.1, 2.8, 'bowl'), tier(-0.35, -1, 1.3, 1.2, 4.1, 'mug')];
    // по краям четыре стопки, каждая со ступенькой
    const q = 7.9; [[1, 1, 1.3], [-1, 1, 2.1], [-1, -1, 2.9], [1, -1, 3.5]].forEach(([sx, sz, h], i) => { const x = sx * q * 0.74, z = sz * q * 0.74; d.tw.push(tier(x / 1 * (1 / k) * k, z, 1.15, 1.1, h, i % 2 ? 'plates' : 'cups')); d.tw.push(g.box({ x: x + sx * 1.9 * k, z: z - sz * 0.5, y: h - 1.35 - 4, hh: 4, hw: R2(0.85 * k), hd: R2(0.85 * k), st: 'cups' })); });
    // между стопками плавает еда: каждая качается в своём секторе
    const m = n <= 4 ? 2 : 3; for (let s = 0; s < 4; s++) for (let j = 0; j < m; j++) {
      const f = FLOATS[(s * m + j * 2 + s) % FLOATS.length], a0 = s * TAU / 4, r = (j === 0 ? 7.3 : j === 1 ? 9.3 : 8.9) + (k - 1) * 4, sw = j === 2 ? 0 : 0.27;
      const F = { a0: a0 + (j === 0 ? 0 : j === 1 ? 0.22 : -0.3), r, sw, ph: g.rnd() * TAU, sp: 0.35 + g.rnd() * 0.25, hold: f[3], sink: 0 }; const x = Math.sin(F.a0) * r, z = Math.cos(F.a0) * r;
      F.b = g.box({ x: R2(x), z: R2(z), y: S0 + 0.1, hh: 0.3, hw: f[1], hd: f[2], st: f[0] }); d.F.push(F); }
  },
  spawn(g) { const d = g.d, n = Math.max(4, g.players.size), a = (d.i++ + 0.5) / n * TAU, s = Math.sin(a), c = Math.cos(a), m = 4.55 * d.k / Math.max(Math.abs(s), Math.abs(c)); return { x: s * m, z: c * m, y: 0 }; },
  burn(g, p) {
    const d = g.d, b = d.B.get(p.id) || { n: 0, t: -9 }; if (g.t - b.t < 0.5) return; b.n++; const quick = b.n > 1 && g.t - b.t < 3; b.t = g.t; d.B.set(p.id, b);
    if (quick || b.n >= 3) { g.emit({ e: 'boil', id: p.id, x: R2(p.x), y: R2(d.L), z: R2(p.z), o: 1 }); return g.out(p, 'soup'); }
    // первый раз жалко: подкидывает и чуть несёт к ближайшей опоре
    let q = null, qd = 1e9; for (const o of [...d.tw, ...d.F.map(f => f.b)]) { const top = o.y + o.hh; if (top < d.L + 0.15) continue; const dx = clamp(p.x, o.x - o.hw * 0.6, o.x + o.hw * 0.6) - p.x, dz = clamp(p.z, o.z - o.hd * 0.6, o.z + o.hd * 0.6) - p.z, l = hyp(dx, dz) + Math.max(0, top - d.L - 2.4) * 9; if (l < qd) (qd = l), (q = [dx, dz]); }
    p.prot = 0; const by = p.by, bt = p.byT; g.knock(p, q?.[0] || 0.01, q?.[1] || 0, Math.min(5, qd * 0.95), 5, 0, 12, true); p.by = by; p.byT = bt; p.y = Math.max(p.y, d.L + 0.05); p.vy = 13.2; p.kt = 0.25; p.dv = 0; p.prot = 0.7;
    g.emit({ e: 'boil', id: p.id, x: R2(p.x), y: R2(d.L), z: R2(p.z), n: b.n });
  },
  fall(g, p) { p.y = g.d.L; this.burn(g, p); },
  step(g, dt) {
    const d = g.d, L = (d.L = soupY(g.t)), on = {}; for (const p of g.alive) if (p.gr && p.on) on[p.on] = (on[p.on] || 0) + 1;
    soften(g, () => 0.62); // места мало, полный удар слишком легко топит
    for (const F of d.F) {
      const c = on[F.b.id] || 0; F.sink = clamp(F.sink + (c ? dt * (0.62 / F.hold) * (0.6 + c * 0.4) * lerp(0.8, 1.35, g.t / 50) : -dt * 0.45), 0, 0.95);
      const w = g.t * F.sp + F.ph, a = F.a0 + Math.sin(w) * F.sw; g.setPlat(F.b, { x: Math.sin(a) * F.r, z: Math.cos(a) * F.r, y: L + 0.16 + Math.sin(w * 3.1) * 0.07 - F.sink, wob: F.sink > 0.42 ? 1 : 0 });
    }
    for (const p of g.alive) if (!p.held && p.y < L - 0.12) this.burn(g, p);
    // поварёшка: раз по кругу, раз шлепком сверху
    d.ld -= dt;
    if (!d.lad && d.ld <= 0) {
      d.ln++; if (d.ln % 2) { const dir = g.rnd() < 0.5 ? 1 : -1, a = g.rnd() * TAU; d.lad = { k: 0, t: -1, a0: a, dir, T: lerp(3.1, 2.1, g.t / 50), o: g.obj('ladle', { st: 0 }), h: new Set() }; }
      else { let b = null, bn = 0; for (const p of g.alive) { const q = g.near(p.x, p.z, 2.2).length + g.rnd(); if (q > bn) (bn = q), (b = p); } if (b) { const y = g.floor(b.x, b.z, b.y + 1) ?? L; d.lad = { k: 1, t: -1.05, x: b.x, z: b.z, y, o: g.obj('ladle', { st: 1 }) }; g.emit({ e: 'mark', x: R2(b.x), y: R2(y), z: R2(b.z), r: 2.6, t: 1.05 }); } }
    }
    const l = d.lad; if (l) {
      l.t += dt; const o = l.o;
      if (l.k === 0) { // круг по краю кастрюли
        const u = clamp(l.t / l.T, 0, 1), a = l.a0 + l.dir * u * TAU * 1.05, R = 7.5 + (d.k - 1) * 4; o.x = Math.sin(a) * R; o.z = Math.cos(a) * R; o.yaw = Math.atan2(Math.sin(a - l.a0), Math.cos(a - l.a0)) + l.a0; o.yaw = Math.atan2(Math.sin(a), Math.cos(a)); o.y = L + (l.t < 0 ? -l.t * 6 : l.t > l.T ? (l.t - l.T) * 9 : 0); o.st = l.t < 0 ? 0 : l.dir > 0 ? 2 : 3;
        if (l.t >= 0 && l.t <= l.T) for (const p of g.near(o.x, o.z, 2.05)) if (!l.h.has(p.id) && p.y < L + 2 && p.y > L - 2) { l.h.add(p.id); const tx = Math.cos(a) * l.dir, tz = -Math.sin(a) * l.dir; if (g.knock(p, tx + Math.sin(a) * 0.15, tz + Math.cos(a) * 0.15, 11, 7, 0, 10)) g.emit({ e: 'clang', id: p.id, x: R2(p.x), y: R2(p.y), z: R2(p.z) }); }
        if (l.t > l.T + 0.7) { g.kill(o); d.lad = null; d.ld = lerp(3.2, 1.6, g.t / 50); }
      } else { // шлепок по самой плотной куче
        o.x = l.x; o.z = l.z; o.yaw = 0.6; o.y = l.y + (l.t < -0.18 ? 5 : l.t < 0 ? -l.t / 0.18 * 5 : l.t < 0.5 ? 0 : (l.t - 0.5) * 9);
        if (l.t >= 0 && !l.hit) { l.hit = 1; g.boom(l.x, l.y, l.z, 2.7, 11, 14, 0, 'slap'); }
        if (l.t > 1.1) { g.kill(o); d.lad = null; d.ld = lerp(3, 1.5, g.t / 50); }
      }
    }
    // повар сыплет ингредиенты
    d.th -= dt; if (d.th <= 0) {
      d.th = lerp(1.5, 0.55, g.t / 50) * (g.players.size > 12 ? 0.7 : 1); const A = g.alive, v = A[Math.floor(g.rnd() * A.length)], aim = v && g.rnd() < 0.7; const a = g.rnd() * TAU, r = Math.sqrt(g.rnd()) * 8.5, x = aim ? v.x + v.vx * 0.5 : Math.sin(a) * r, z = aim ? v.z + v.vz * 0.5 : Math.cos(a) * r;
      d.z.push(g.obj('veg', { x: clamp(x, -10, 10), z: clamp(z, -10, 10), y: L + 12, st: Math.floor(g.rnd() * 5), yaw: g.rnd() * TAU, vy: -4 }));
    }
    d.z = d.z.filter(o => { if (!g.objs.has(o.id)) return false; o.vy -= 11 * dt; o.y += o.vy * dt; o.yaw += dt * 5; const f = g.floor(o.x, o.z, o.y + 0.7), gd = f !== null && f > L ? f : L;
      if (o.y <= gd + 0.35 || g.near(o.x, o.z, 0.8, p => Math.abs(p.y + 0.9 - o.y) < 0.9).length) { for (const p of g.near(o.x, o.z, 1.45, p => Math.abs(p.y - o.y) < 1.9)) g.knock(p, p.x - o.x || 0.1, p.z - o.z || 0.1, 8, 5, 0, 8); g.emit({ e: 'veg', x: R2(o.x), y: R2(Math.max(gd, o.y - 0.3)), z: R2(o.z), k: o.st, w: gd === L ? 1 : 0 }); g.kill(o); return false; } return true; });
    if (!d.w1 && g.t > 30) { d.w1 = 1; g.say_('Суп почти готов!', 1); }
  },
  bot(g, p) {
    const d = g.d, L = d.L, a = p.ai, all = [...d.tw, ...d.F.map(f => f.b)]; let best = null, bs = -1e9; const cur = p.on && g.W.plats.get(p.on), ctop = cur ? cur.y + cur.hh : p.y;
    const need = L + lerp(0.5, 1.1, a.lvl);
    for (const o of all) { const top = o.y + o.hh; if (top < L + 0.12 || top > p.y + 1.62) continue; const x = clamp(p.x, o.x - o.hw * 0.7, o.x + o.hw * 0.7), z = clamp(p.z, o.z - o.hd * 0.7, o.z + o.hd * 0.7), l = hyp(x - p.x, z - p.z); if (l > 6) continue;
      const s = Math.min(top - need, 1.2) * 2.2 - l * 0.55 - (d.F.some(f => f.b === o) ? 1.2 : 0) + (o === cur ? 0.5 : 0) + g.rnd() * (1.2 - a.lvl); if (s > bs) (bs = s), (best = { o, x, z }); }
    const l = d.lad, G = { fight: false };
    if (l && l.k === 1 && l.t < 0 && hyp(l.x - p.x, l.z - p.z) < 2.8 && g.rnd() < a.lvl) { const w = Math.atan2(p.x - l.x, p.z - l.z); return { x: p.x + Math.sin(w) * 3, z: p.z + Math.cos(w) * 3, fight: false }; }
    if (!best) return { x: 0, z: 0, jump: true, fight: false };
    if (best.o === cur && ctop > need) { const v = g.near(p.x, p.z, 3, q => q !== p && Math.abs(q.y - p.y) < 1)[0]; if (v && g.rnd() < 0.3 + a.lvl * 0.3) return { foe: v, chase: 1, fight: 3 }; if (a.px === undefined || g.rnd() < 0.2) { a.px = g.rnd() * 1.4 - 0.7; a.pz = g.rnd() * 1.4 - 0.7; } return { x: cur.x + a.px * cur.hw, z: cur.z + a.pz * cur.hd, fight: g.rnd() < 0.4 ? 2 : false }; }
    G.x = best.x; G.z = best.z; G.stop = 0.2; const top = best.o.y + best.o.hh, dd = hyp(best.x - p.x, best.z - p.z); G.jump = top > p.y + 0.35 && dd < 1.7; G.brave = dd < 2.2; return G;
  },
  info(g) { return { k: g.d.k, S0, S1, tw: g.d.tw.map(b => [b.x, b.z, b.hw, b.hd, R2(b.y + b.hh), b.st]) }; },
  data(g) { return { L: R2(g.d.L) }; },
};

// ---------- 3. все против великана ----------
const HURT = { brick: 5, melon: 4, bomb: 7 };
const boss = {
  id: 'boss', title: 'Чудовище', likes: 5, rule: 'Вместе свалите великана!', time: 60, min: 2,
  setup(g) {
    const n = g.players.size, r = n <= 3 ? 7 : n <= 10 ? 8.6 : 10, d = (g.d = { gi: 0, r, hp: 1, max: 1, it: 0, lives: new Map(), st: 0, prev: 0, i: 0, wv: [] });
    const c = R2(r * 0.72); d.core = g.box({ x: 0, z: 0, y: -0.75, hh: 0.75, hw: c, hd: c, st: 'arena' }); // восьмиугольник: середина и четыре борта
    const w = R2((r - c) / 2), e = R2(r * 0.46); d.rim = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([x, z]) => g.box({ x: R2(x * (c + w)), z: R2(z * (c + w)), y: -0.75, hh: 0.75, hw: x ? w : e, hd: x ? e : w, st: 'rim', nospawn: 0 }));
    d.cov = [[-1, -1], [1, 1]].map(([x, z]) => g.box({ x: R2(x * r * 0.42), z: R2(z * r * 0.3), y: 0.6, hh: 0.6, hw: 1.05, hd: 0.75, st: 'crate', nospawn: 1 }));
    for (let i = 0, k = Math.min(10, 2 + Math.ceil(n / 3)); i < k; i++) this.item(g, 1);
  },
  spawn(g, p) { const d = g.d, n = Math.max(2, g.players.size), a = d.i++ / n * TAU; const q = Math.min(d.r * 0.68, d.r * 0.7 / Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a)))); return { x: Math.sin(a) * q, z: Math.cos(a) * q, y: 0 }; },
  pick(g) {
    const d = g.d, A = g.alive, H = A.filter(p => !p.bot), pool = H.length && (H.length > 3 || g.rnd() < 0.62) ? H : A.filter(p => p.bot).length ? A.filter(p => p.bot) : A, p = pool[Math.floor(g.rnd() * pool.length)]; if (!p) return;
    const m = (d.n = A.length - 1); d.gi = p.id; p.big = 1; p.x = 0; p.z = 0; p.y = 0; p.yaw = 0; d.max = d.hp = Math.round(m === 1 ? 4 : m === 2 ? 11 : 5 + 6.4 * Math.pow(m, 0.73)); // мелких больше, шкура толще
    d.pow = m <= 3 ? 0.2 + m * 0.2 : clamp(0.85 + m * 0.012, 0.85, 1.1); const lv = m <= 2 ? 3 : m <= 12 ? 2 : 1; for (const q of A) if (q !== p) d.lives.set(q.id, lv);
  },
  placed(g) { this.pick(g); },
  start(g) { if (!g.players.has(g.d.gi)) { this.pick(g); g.emit({ e: 'giant', id: g.d.gi }); } },
  item(g, first) {
    const d = g.d, m = [...g.objs.values()].filter(o => o.grab).length; if (m >= 4 + Math.min(8, g.players.size / 2)) return; const a = g.rnd() * TAU, q = d.r * (0.3 + g.rnd() * 0.38), u = g.rnd(), type = u < 0.34 ? 'bomb' : u < 0.68 ? 'melon' : 'brick';
    g.obj(type, { x: Math.sin(a) * q, z: Math.cos(a) * q, y: first ? 0.02 : 9, phys: 1, grab: 1, yaw: g.rnd() * TAU });
  },
  giant(g) { const p = g.players.get(g.d.gi); return p && !p.out ? p : null; },
  hurt(g, a, k, x, z, by) {
    const d = g.d, G = this.giant(g); if (!G || d.hp <= 0 || g.phase !== 'play') return; k = Math.min(k, d.max * 0.35); d.hp = Math.max(0, d.hp - k); const s = g.players.get(by); if (s) g.score(s, k);
    g.emit({ e: 'ouch', id: G.id, k, x: R2(x), y: R2(G.y + 2.2), z: R2(z), h: Math.ceil(d.hp / d.max * 100) });
    if (d.hp <= 0) { g.emit({ e: 'down', id: G.id, x: R2(G.x), z: R2(G.z) }); g.boom(G.x, G.y, G.z, 1, 0, 0, 0, 'big'); G.prot = 0; g.out(G, 'down'); g.say_('Чудовище свалили!', 1); g.end(); }
  },
  hit(g, a, v, h) { if (v.id !== g.d.gi) return; this.hurt(g, a, h.skill ? 2.5 : h.heavy ? 2 : h.dmg > 8 ? 1.4 : 0.8, a.x * 0.4 + v.x * 0.6, a.z * 0.4 + v.z * 0.6, a.id); },
  stomp(g, G, r, k) { const d = g.d; if (d.st > 0) return; d.st = 2.6; g.emit({ e: 'stomp', x: R2(G.x), y: R2(G.y), z: R2(G.z), r: R2(r) }); d.wv.push({ x: G.x, z: G.z, y: G.y, t: 0, r, k, h: new Set([G.id]) }); },
  strike(g, p) { if (p.id !== g.d.gi || p.act !== ACT.HEAVY) return; this.stomp(g, p, 4.6 + (g.t > 30 ? 1.2 : 0), 9.5); },
  fall(g, p) {
    const d = g.d; if (p.id === d.gi && d.hp > d.max * 0.4) { // пока силы есть, великан цепляется за край и выпрыгивает обратно, но это больно
      const l = hyp(p.x, p.z) || 1, q = d.r * 0.5; p.x *= q / l; p.z *= q / l; p.y = 5; p.vx = p.vz = 0; p.vy = 0; p.kt = 0; p.dv = 0; p.act = 0; d.air = 0; g.say_('Чудовище вылезло обратно!', 0); this.hurt(g, null, d.max * 0.35, p.x, p.z, p.byT > 0 ? p.by : 0); return; }
    if (p.id === d.gi) { g.emit({ e: 'down', id: p.id, x: R2(p.x), z: R2(p.z), f: 1 }); g.say_('Чудовище улетело вниз!', 1); return g.out(p); }
    const l = (d.lives.get(p.id) || 1) - 1; d.lives.set(p.id, l); if (l <= 0) return g.out(p); const G = this.giant(g), a = G ? Math.atan2(-G.x, -G.z) : 0; g.respawn(p, Math.sin(a) * d.r * 0.55, Math.cos(a) * d.r * 0.55);
  },
  step(g, dt) {
    const d = g.d, G = this.giant(g); d.st -= dt; if (!G) return; G.dmg = 0;
    soften(g, (p, by, l) => p === G ? 1 : by !== G.id ? 0.3 : p.thr > g.t ? 1 : Math.min(1, clamp(l * 0.55, 4.5, 8.5) * d.pow * (1 + p.dmg / 150) / l)); // свои своих почти не роняют, великан бьёт сильно, но не насмерть
    // приземлился после прыжка: топ. Волна бежит по земле, её можно перепрыгнуть
    if (!G.gr) d.air = Math.max(d.air || 0, G.y); else { if (d.air > G.y + 1) this.stomp(g, G, 5 + (g.t > 30 ? 1.2 : 0), 10); d.air = 0; }
    d.wv = d.wv.filter(w => { w.t += dt; const q = 1 + w.t * 11; for (const p of g.alive) if (!w.h.has(p.id) && !p.held) { const l = hyp(p.x - w.x, p.z - w.z); if (l < q + 0.3 && l > q - 1.5 && Math.abs(p.y - w.y) < 0.55) { w.h.add(p.id); g.knock(p, p.x - w.x, p.z - w.z, w.k * 0.62 * d.pow * (1 - l / w.r * 0.4), 7, G.id, 12); } } return q < w.r; });
    if (d.prev && !G.carry) G.gc = d.n === 1 ? 6 : d.n === 2 ? 4 : 2.4; // не может хватать без передышки
    if (d.prev && !G.carry && G.act === ACT.THROW) { const v = g.players.get(d.prev); if (v && !v.out) { v.thr = g.t + 0.2; v.vx *= 0.6 + d.pow * 0.4; v.vz *= 0.6 + d.pow * 0.4; } } d.prev = G.carry;
    // давит: кто влез под ноги бегущему, отлетает
    if (hyp(G.vx, G.vz) > 3.5) for (const p of g.near(G.x, G.z, 1.45, q => q !== G && !q.held && q.id !== d.prev && Math.abs(q.y - G.y) < 1.4 && !(q.sq > g.t))) { const f = (p.x - G.x) * G.vx + (p.z - G.z) * G.vz; if (f > 0) { p.sq = g.t + 0.8; if (g.knock(p, G.vx + (p.x - G.x) * 2, G.vz + (p.z - G.z) * 2, 6, 5, G.id, 7)) g.emit({ e: 'squash', id: p.id }); } }
    for (const o of [...g.objs.values()]) { // снаряды в великана
      if (!o.grab || o.held) continue; if (o.live) o.hot = 1; const wasHot = o.hot;
      if (o.live && o.own !== G.id && hyp(o.x - G.x, o.z - G.z) < 1.5 && o.y > G.y - 0.3 && o.y < G.y + 3.9) {
        const pw = o.type === 'bomb' ? 7 : o.type === 'brick' ? 5.5 : 4.5; g.knock(G, o.vx, o.vz, pw * (0.7 + (1 - d.hp / d.max) * 1.5), 3, o.own, 0, true); const by = o.own, k = HURT[o.type]; g.emit({ e: 'smash', k: o.type, x: R2(o.x), y: R2(o.y), z: R2(o.z) }); g.kill(o); if (o.type === 'bomb') g.boom(o.x, G.y, o.z, 2.6, 5.5, 5, by, 'bomb'); this.hurt(g, null, k, o.x, o.z, by); if (g.ended) return; continue; }
      if (wasHot && !o.live) { o.hot = 0; if (o.type === 'bomb') { g.kill(o); g.boom(o.x, o.y, o.z, 2.8, 6, 6, o.own, 'bomb'); } else if (o.type === 'melon') { g.kill(o); g.emit({ e: 'smash', k: 'melon', x: R2(o.x), y: R2(o.y), z: R2(o.z) }); } }
    }
    d.it -= dt; if (d.it <= 0) { d.it = lerp(2.2, 1.2, g.t / 40) * (d.n <= 2 ? 0.7 : lerp(1.25, 0.5, g.players.size / 24)); this.item(g); }
    if (g.t > 30 && !d.rage) { d.rage = 1; G.buff = 40; g.say_('Чудовище разозлилось!', 1); }
    // борта отваливаются
    const k = Math.floor((g.t - 34) / 5); if (g.t > 34 && k < 4) { const b = d.rim[k]; if (!b.wob && b.on !== false) { g.setPlat(b, { wob: 1 }); d.rt = g.t + 2; } } for (const b of d.rim) if (b.wob && g.t > d.rt) g.setPlat(b, { on: false, wob: 0 });
  },
  small(g) { return g.alive.filter(p => p.id !== g.d.gi); },
  done(g) { return !this.giant(g) || !this.small(g).length; },
  won(g) { const G = this.giant(g), s = this.small(g).length; return !!G && s < Math.max(1, g.d.n / 2); }, // великан победил
  rank(g) { const d = g.d, G = g.players.get(d.gi), s = this.small(g), o = g.order.filter(p => p !== G).reverse(); return this.won(g) ? [[G], s, ...o.map(p => [p])] : [s, o, [G]]; },
  result(g) { return { giant: g.d.gi, won: this.won(g) ? 1 : 0 }; },
  bot(g, p) {
    const d = g.d, G = this.giant(g), a = p.ai; if (!G) return {};
    if (p === G) {
      if (p.carry) { const w = Math.atan2(p.x, p.z) || 0.1; const q = d.r * 0.78; return { x: Math.sin(w) * q, z: Math.cos(w) * q, stop: 0.9, fight: false, b: p.ct > 0.5 && hyp(p.x, p.z) > d.r * 0.55 && g.rnd() < 0.5 ? BTN.ATK : 0 }; }
      const S = this.small(g).filter(q => !q.held); let b = null, bs = 1e9; for (const q of S) { const s = hyp(q.x - p.x, q.z - p.z) - hyp(q.x, q.z) * 0.35 + (q.id === a.last ? -1 : 0) - (hyp(q.vx, q.vz) < 1 ? 1.5 : 0); if (s < bs) (bs = s), (b = q); } if (!b) return {}; a.last = b.id;
      const l = hyp(b.x - p.x, b.z - p.z), cr = g.near(p.x, p.z, 3.8).length - 1, r = g.rnd(); let B = 0; if (l < 2.1 && r < 0.2 + a.lvl * 0.35) B = BTN.GRAB; else if (cr >= 2 && d.st <= 0 && r < 0.65) B = BTN.HEAVY; else if (l < 2.6 && r > 0.72) B = BTN.ATK; else if (l < 3.6 && r < 0.62 && p.cd <= 0 && (CH[p.ch].sk.kind !== 'dash' || g.floor(p.x + Math.sin(p.yaw) * 8, p.z + Math.cos(p.yaw) * 8) !== null)) B = BTN.SKILL;
      return { foe: b, chase: 1, stop: 1.1, b: B, jump: d.st <= 0 && l > 2.5 && l < 5 && r > 0.88 };
    }
    const gx = G.x - p.x, gz = G.z - p.z, gd = hyp(gx, gz);
    if (p.item) { const f = Math.abs(Math.atan2(Math.sin(Math.atan2(gx, gz) - p.yaw), Math.cos(Math.atan2(gx, gz) - p.yaw))); return { x: G.x, z: G.z, stop: 2, b: gd < 4.2 + a.lvl * 3 && f < 0.35 && g.rnd() < 0.7 ? BTN.ATK : 0, fight: false }; }
    let o = null, od = 7; for (const q of g.objs.values()) if (q.grab && !q.held && !q.live && q.y < 1.5) { const l = hyp(q.x - p.x, q.z - p.z) + (hyp(q.x - G.x, q.z - G.z) < 2.6 ? 2.5 : 0); if (l < od) (od = l), (o = q); }
    if (o && !(gd < 2.4 && g.rnd() < 0.5)) return { x: o.x, z: o.z, stop: 0.3, b: hyp(o.x - p.x, o.z - p.z) < 1.4 ? BTN.GRAB : 0, fight: false };
    const busy = G.carry || G.act === ACT.STUN || Math.cos(Math.atan2(-gx, -gz) - G.yaw) < 0.1; // спина открыта: бей
    if (busy || a.lvl > 0.72) return { foe: G, chase: 1, stop: 1.2, b: gd < 2.3 && g.rnd() < 0.35 ? (g.rnd() < 0.35 ? BTN.HEAVY : BTN.ATK) : 0 };
    if (gd < 4.5) { const w = Math.atan2(-gx, -gz) + (p.id % 2 ? 0.9 : -0.9), x = p.x + Math.sin(w) * 3, z = p.z + Math.cos(w) * 3, q = hyp(x, z), m = d.r * 0.7; return { x: q > m ? x / q * m : x, z: q > m ? z / q * m : z, fight: false, jump: d.wv.length > 0 && g.rnd() < a.lvl }; }
    return { foe: G, chase: 1, stop: 4, fight: false };
  },
  info(g) { return { gi: g.d.gi, r: g.d.r, n: g.d.n }; },
  data(g) { const d = g.d; return { g: d.gi, h: Math.ceil(d.hp / d.max * 100), s: this.small(g).length, l: d.n <= 12 ? [...d.lives] : undefined }; },
};
export default [floor, soup, boss];
