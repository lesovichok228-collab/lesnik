// Набор 1: «Лесника фура сбила», «ЧТО ЭТО БЛЯТЬ ЗА УТЮГ», «повоняю тут малеха селедочкой, ничего?»
const lerp = (a, b, k) => a + (b - a) * Math.max(0, Math.min(1, k)), hyp = Math.hypot, R1 = v => Math.round(v * 10) / 10;
const pick = (g, a) => a[Math.floor(g.rnd() * a.length)];
const ring = (g, p, r) => { const L = [...g.players.values()], i = Math.max(0, L.indexOf(p)), a = i / Math.max(1, L.length) * Math.PI * 2 + 0.4; return { x: Math.sin(a) * r, z: Math.cos(a) * r }; };

// ===== 1. ФУРА ==========================================================================
// виды: 0 фура, 1 легковушка, 2 гигантская фура. hl полудлина, hw полуширина, top крыша, m масса
const VEH = [{ hl: 3.5, hw: 1.42, top: 1.72, v: 1, m: 2, pow: 9, up: 11.5, dmg: 30 }, { hl: 1.75, hw: 1.15, top: 1.3, v: 1.4, m: 1, pow: 7.5, up: 9, dmg: 22 }, { hl: 7, hw: 2.6, top: 3.5, v: 0.85, m: 9, pow: 14, up: 15, dmg: 50 }];
const LANE = 3.6, WARN = 1.25;
const vehY = e => (e > 0 ? -0.035 * e * e : 0); // фура выпрыгивает из пропасти и ныряет обратно
function launch(g, k, ax, c, dir) {
  const D = g.d, q = VEH[k], b = D.pool.find(b => !D.v.some(v => v.b === b)); if (!b) return false;
  const v = lerp(12, 17.5, g.t / g.mode.time) * q.v, pos = -dir * (D.S + q.hl + v * WARN), y = vehY(Math.abs(pos) - D.S - q.hl);
  const yaw = ax ? (dir > 0 ? 0 : Math.PI) : dir * Math.PI / 2, o = g.obj('fura', { x: ax ? c : pos, z: ax ? pos : c, y, yaw, st: k + 4 * Math.floor(g.rnd() * 5) });
  Object.assign(b, { x: o.x, z: o.z, y: y + (q.top + 0.35) / 2 }); g.setPlat(b, { on: false, hw: ax ? q.hw : q.hl, hd: ax ? q.hl : q.hw, hh: (q.top - 0.35) / 2 });
  D.v.push({ b, o, k, ax, c, dir, pos, v, w: WARN, hs: new Set(), id: ++D.vid }); return true;
}
const truck = {
  id: 'truck', title: 'Лесника фура сбила', likes: 4, rule: 'Полоса мигает красным? Уйди или прыгай на крышу!', time: 45,
  setup(g) {
    const n = g.players.size, L = n <= 4 ? 4 : n <= 14 ? 5 : 6, S = L * LANE / 2; g.d = { L, S, v: [], vid: 0, next: 0.25, big: 0, n: 0, pool: [] };
    if (L < 5) g.box({ x: 0, y: -0.5, z: 0, hw: S, hd: S, st: 'asf' });
    else { g.box({ x: 0, y: -0.5, z: 0, hw: S, hd: S - LANE, st: 'asf' }); for (const s of [-1, 1]) g.box({ x: 0, y: -0.5, z: s * (S - LANE / 2), hw: S - LANE, hd: LANE / 2, st: 'asf' }); }
    for (let i = 0; i < 8; i++) g.d.pool.push(g.box({ x: 0, y: -30, z: 60, hw: 1.4, hd: 3.5, hh: 0.68, st: 'fura', on: false, wall: 1, nospawn: 1 }));
  },
  spawn: (g, p) => ring(g, p, g.d.S * 0.6),
  info: g => ({ L: g.d.L, S: g.d.S, w: LANE, warn: WARN }),
  step(g, dt) {
    const D = g.d, last = g.left < 7.5;
    if (last && !D.big) { D.big = 1; D.next = 2.6; const ax = g.rnd() < 0.5 ? 1 : 0, p = pick(g, g.alive), c = p ? Math.max(-D.S + 2.4, Math.min(D.S - 2.4, ax ? p.x : p.z)) : 0; launch(g, 2, ax, c, g.rnd() < 0.5 ? 1 : -1); g.say_('ЕДЕТ ОЧЕНЬ БОЛЬШАЯ ФУРА', 1); }
    if ((D.next -= dt) <= 0) {
      const t = g.t, n = t < 7 ? 1 : t < 20 ? 2 : g.rnd() < 0.55 ? 3 : 2; D.next = lerp(2.7, 1.55, t / 36);
      // залп: обычно вдоль одной оси (навстречу друг другу), иногда крест-накрест
      const cross = n > 1 && g.rnd() < 0.4, ax0 = g.rnd() < 0.5 ? 1 : 0; let dir = g.rnd() < 0.5 ? 1 : -1;
      for (let i = 0; i < n; i++) {
        const ax = cross && i === n - 1 ? 1 - ax0 : ax0, free = []; for (let j = 0; j < D.L; j++) { const c = (j + 0.5) * LANE - D.S; if (!D.v.some(v => v.ax === ax && Math.abs(v.c - c) < VEH[v.k].hw + 1.5)) free.push(c); }
        if (free.length < 2) continue; let c = pick(g, free);
        if (g.rnd() < 0.55) { const p = pick(g, g.alive); if (p) { const u = ax ? p.x : p.z; for (const f of free) if (Math.abs(f - u) <= LANE / 2) c = f; } }
        launch(g, t > 5 && g.rnd() < 0.28 ? 1 : 0, ax, c, dir); if (g.rnd() < 0.6) dir = -dir;
      }
    }
    for (const v of D.v.slice()) {
      const q = VEH[v.k], o = v.o; v.w -= dt;
      if (v.fly) { o.x += v.fx * dt; o.z += v.fz * dt; o.y += v.fy * dt; v.fy -= 22 * dt; if (o.y < -14) { g.kill(o); D.v.splice(D.v.indexOf(v), 1); } continue; }
      v.pos += v.dir * v.v * dt; const e = Math.abs(v.pos) - D.S - q.hl, y = vehY(e); o.y = y; if (v.ax) o.z = v.pos; else o.x = v.pos;
      g.setPlat(v.b, { x: o.x, z: o.z, y: y + (q.top + 0.35) / 2, on: e < 1.2 }); // коробка твёрдая только над ареной
      if (v.pos * v.dir > 0 && e > 15) { g.setPlat(v.b, { on: false }); g.kill(o); D.v.splice(D.v.indexOf(v), 1); D.n++; continue; }
      for (const p of g.alive) {
        if (v.hs.has(p.id) || p.on === v.b.id || p.y > y + q.top - 0.42 || p.y + 1.5 < y + 0.2) continue; const al = (v.ax ? p.z : p.x) - v.pos, cr = (v.ax ? p.x : p.z) - v.c;
        if (Math.abs(al) > q.hl + 0.5 || Math.abs(cr) > q.hw + 0.36) continue;
        v.hs.add(p.id); if (p.held) { const h = g.players.get(p.held); if (h) { h.carry = 0; p.held = 0; } }
        const side = (cr / q.hw) * 0.55 + (g.rnd() - 0.5) * 0.5, front = al * v.dir > q.hl - 1.2 || Math.abs(cr) < q.hw * 0.7, f = front ? v.dir : v.dir * 0.4, s = front ? side : Math.sign(cr) || 1;
        p.prot = 0; if (g.knock(p, v.ax ? s : f, v.ax ? f : s, q.pow, q.up, 0, q.dmg)) p.fura = g.tick + 150, g.emit({ e: 'sbil', id: p.id, x: R1(p.x), y: R1(p.y), z: R1(p.z), k: v.k });
      }
    }
    // перекрёсток: кто легче, тот летит в космос
    for (const a of D.v) for (const b of D.v) if (a.ax === 1 && b.ax === 0 && !a.fly && !b.fly) {
      const A = VEH[a.k], B = VEH[b.k]; if (Math.abs(a.o.x - b.o.x) > A.hw + B.hl || Math.abs(a.o.z - b.o.z) > A.hl + B.hw || a.o.y < -1.5 || b.o.y < -1.5) continue;
      const l = A.m === B.m ? (g.rnd() < 0.5 ? a : b) : A.m < B.m ? a : b, w = l === a ? b : a; l.fly = 1; l.fy = 15; l.fx = (l.ax ? 0 : l.dir * 7) + (w.ax ? 0 : w.dir * 8); l.fz = (l.ax ? l.dir * 7 : 0) + (w.ax ? w.dir * 8 : 0); g.setPlat(l.b, { on: false }); l.o.st += 100;
      g.boom((a.o.x + b.o.x) / 2, 0.8, (a.o.z + b.o.z) / 2, 3, 6, 8, 0, 'truck');
    }
  },
  fall: (g, p) => g.out(p, p.fura > g.tick ? 'truck' : 'fall'),
  data: g => ({ w: g.d.v.filter(v => !v.fly && v.pos * v.dir < g.d.S).map(v => [v.ax, R1(v.c), v.dir, VEH[v.k].hw > 2 ? 5.2 : LANE, R1(Math.max(0, v.w)), v.id]) }),
  bot(g, p) {
    const D = g.d, a = p.ai, bad = (x, z, all) => D.v.some(v => { if (v.fly || (v.pos - v.dir * VEH[v.k].hl) * v.dir > (v.ax ? z : x) * v.dir + 0.8) return false; if (!all && v.w > WARN - (1 - a.lvl) * 1.15 - ((v.id * 7 + p.id * 13) % 10) * 0.055) return false; return Math.abs((v.ax ? x : z) - v.c) < VEH[v.k].hw + 0.65; });
    if (bad(p.x, p.z)) {
      let b = null, bd = 99; for (let i = 0; i < 20; i++) { const w = i / 20 * 6.283, r = 1.2 + (i % 4) * 0.9, x = p.x + Math.sin(w) * r, z = p.z + Math.cos(w) * r; if (g.floor(x, z, 1, 0.5) === null || bad(x, z, a.lvl > 0.5)) continue; if (r < bd) (bd = r), (b = { x, z }); }
      return b ? { ...b, stop: 0.15, fight: false } : { x: p.x * 0.5, z: p.z * 0.5, jump: 1, fight: false };
    }
    if (!a.wx || g.rnd() < 0.08) { a.wx = (g.rnd() - 0.5) * D.S * 1.3; a.wz = (g.rnd() - 0.5) * D.S * 1.3; }
    return bad(a.wx, a.wz) ? { x: p.x, z: p.z, fight: 1.8 } : { x: a.wx, z: a.wz, fight: 2.6 };
  },
};

// ===== 2. УТЮГ ==========================================================================
const CELL = 3;
// 0 утюг, 1 ванна, 2 сковородка, 3 насос. hw/hd коробка внутри модели, r/pow волна
const DROP = [{ hw: 0.72, hd: 1.0, hh: 0.6, r: 3.3, pow: 6.5, hot: 2 }, { hw: 0.8, hd: 1.35, hh: 0.5, r: 3.7, pow: 7.5, hot: 0.9, two: 1 }, { hw: 0.95, hd: 0.95, hh: 0.2, r: 4.2, pow: 7, hot: 2.4 }, { hw: 0.7, hd: 0.7, hh: 0.8, r: 3.3, pow: 8, hot: 1.4 }];
const tileAt = (g, x, z) => g.d.tl.find(t => t.s < 3 && Math.abs(x - t.x) <= CELL / 2 && Math.abs(z - t.z) <= CELL / 2);
const crack = (g, t, s) => { if (t && t.s < 2) { t.s = 2; t.tc = s; g.setPlat(t.b, { st: 'crk' }); } };
function dropAt(g, t, k) {
  const D = g.d, b = D.pool.find(b => !D.dr.some(q => q.b === b)); if (!b) return; t.s = Math.max(t.s, 1); const T = lerp(1.55, 1.05, g.t / 38), yaw = Math.floor(g.rnd() * 4) * Math.PI / 2, x = t.x + (g.rnd() - 0.5) * 0.5, z = t.z + (g.rnd() - 0.5) * 0.5;
  g.setPlat(b, { x, y: DROP[k].hh, z, on: false }); const o = g.obj('drop', { x, z, y: 26, yaw, st: k * 10 }); D.dr.push({ o, b, k, t, ph: 0, a: 0, T, vx: 0, vz: 0, vy: 0, cd: new Map(), by: 0, on: 0 });
}
const iron = {
  id: 'iron', title: 'ЧТО ЭТО БЛЯТЬ ЗА УТЮГ', likes: 4, rule: 'Беги из тени! Сверху летят утюги', time: 45,
  setup(g) {
    const n = g.players.size, N = n <= 3 ? 5 : n <= 12 ? 6 : 7; g.d = { N, tl: [], dr: [], pool: [], next: 0.3, n: 0 };
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { if (N > 5 && (i === 0 || i === N - 1) && (j === 0 || j === N - 1)) continue; const x = (i - (N - 1) / 2) * CELL, z = (j - (N - 1) / 2) * CELL; g.d.tl.push({ x, z, s: 0, tc: 0, b: g.box({ x, y: -0.4, z, hw: CELL / 2 - 0.03, hd: CELL / 2 - 0.03, hh: 0.4, st: (i + j) % 2 ? 'kaf' : 'kafb' }) }); }
    for (let i = 0; i < 16; i++) g.d.pool.push(g.box({ x: 0, y: -30, z: 60, hw: 0.7, hd: 1, hh: 0.6, st: 'zhelezo', on: false, wall: 1, nospawn: 1 }));
  },
  spawn: (g, p) => ring(g, p, g.d.N * CELL * 0.33),
  info: g => ({ N: g.d.N, c: CELL }),
  step(g, dt) {
    const D = g.d;
    if ((D.next -= dt) <= 0) {
      const t = g.t, n = (t < 10 ? 1 : t < 30 ? 2 : 3) + (D.N > 6 ? 1 : 0); D.next = lerp(2.3, 1.45, t / 38);
      for (let i = 0; i < n; i++) {
        const ok = D.tl.filter(t => t.s === 0); if (!ok.length) break; let c = pick(g, ok);
        if (g.rnd() < 0.42) { const p = pick(g, g.alive), q = p && tileAt(g, p.x + p.vx * 0.25, p.z + p.vz * 0.25); if (q && q.s === 0) c = q; }
        dropAt(g, c, t > 16 && g.rnd() < lerp(0.25, 0.6, (t - 16) / 22) ? 1 + Math.floor(g.rnd() * 3) : 0); D.n++;
      }
    }
    for (const t of D.tl) if (t.s === 2) { t.tc -= dt; if (t.tc < 1.1 && !t.b.wob) g.setPlat(t.b, { wob: 1 }); if (t.tc <= 0) { t.s = 3; g.setPlat(t.b, { on: false }); } }
    for (const q of D.dr.slice()) {
      const o = q.o, K = DROP[q.k]; q.a += dt; const turn = Math.abs(Math.sin(o.yaw)) > 0.5;
      if (q.ph === 0) { // летит
        const u = q.a / q.T; o.y = Math.max(0, 26 * (1 - u * u)); if (u < 1) continue;
        o.y = 0; if (g.floor(o.x, o.z, 0.5) === null) { q.ph = 3; q.vy = -14; continue; }
        q.ph = 1; q.a = 0; o.st = q.k * 10 + 1; Object.assign(q.b, { x: o.x, y: K.hh, z: o.z, bounce: 10 }); g.setPlat(q.b, { on: true, hw: turn ? K.hd : K.hw, hd: turn ? K.hw : K.hd, hh: K.hh, st: 'zharko' });
        const under = g.near(o.x, o.z, 1.6, p => p.y < 2.2); g.boom(o.x, 0, o.z, K.r, K.pow, 12, 0, 'iron'); for (const p of under) if (!p.out && p.prot <= 0) { p.vy = 15; p.dmg = Math.min(250, p.dmg + 14); g.emit({ e: 'plush', id: p.id, x: R1(p.x), z: R1(p.z) }); }
        crack(g, q.t, K.hot + 1.9); if (K.two) { const nb = D.tl.filter(t => t.s === 0 && Math.abs(t.x - q.t.x) + Math.abs(t.z - q.t.z) < CELL + 0.1); if (nb.length) crack(g, pick(g, nb), K.hot + 2.6); }
      } else if (q.ph === 1) { // горячий: пышет паром и отталкивает
        for (const p of g.near(o.x, o.z, Math.max(K.hd, K.hw) + 0.62, p => p.y < K.hh * 2 + 0.5)) if ((q.cd.get(p.id) || 0) < g.t) { q.cd.set(p.id, g.t + 0.6); if (g.knock(p, p.x - o.x, p.z - o.z, 6, 4.5, 0, 7)) g.emit({ e: 'psh', id: p.id, x: R1(p.x), z: R1(p.z) }); }
        if (q.a > K.hot) { q.ph = 2; q.a = 0; o.st = q.k * 10 + 2; q.b.bounce = 0; g.setPlat(q.b, { st: 'zhelezo' }); }
      } else if (q.ph === 2) { // остыл: можно столкнуть, и тогда берегись
        for (const p of g.near(o.x, o.z, Math.max(K.hd, K.hw) + 0.7, p => p.y < 0.8 && p.gr)) { const x = o.x - p.x, z = o.z - p.z, l = hyp(x, z) || 1; if ((p.vx * x + p.vz * z) / l > 1) { q.vx += x / l * 14 * dt; q.vz += z / l * 14 * dt; q.by = p.id; } }
        const sp = hyp(q.vx, q.vz), f = Math.max(0, 1 - 1.9 * dt);
        if (sp > 0.05) { o.x += q.vx * dt; o.z += q.vz * dt; q.vx *= f; q.vz *= f; g.setPlat(q.b, { x: o.x, z: o.z }); }
        if (sp > 3.2) for (const p of g.near(o.x, o.z, Math.max(K.hd, K.hw) + 0.6, p => p.id !== q.by && p.y < 1)) if ((q.cd.get(p.id) || 0) < g.t) { q.cd.set(p.id, g.t + 0.6); if (g.knock(p, q.vx, q.vz, 5 + sp * 0.6, 6, q.by, 12)) g.emit({ e: 'hit', a: q.by, v: p.id, d: 12, h: 1 }); }
        const t = tileAt(g, o.x, o.z); if (!t) { q.ph = 3; q.vy = 0; g.setPlat(q.b, { on: false }); o.st = q.k * 10 + 3; } else if (t !== q.t && t.s < 2 && (q.on += dt) > 1.6) crack(g, t, 1.6);
      } else { q.vy -= 26 * dt; o.y += q.vy * dt; o.x += q.vx * dt; o.z += q.vz * dt; if (o.y < -14) { g.kill(o); D.dr.splice(D.dr.indexOf(q), 1); } }
    }
  },
  strike(g, p, rng) { // пнуть остывший утюг
    for (const q of g.d.dr) { if (q.ph !== 2 || (q.cd.get('s' + p.id) || 0) > g.t) continue; const x = q.o.x - p.x, z = q.o.z - p.z, d = hyp(x, z) || 1; if (d > rng + 0.8 || p.y > 1.5 || (Math.sin(p.yaw) * x + Math.cos(p.yaw) * z) / d < 0.4) continue; q.cd.set('s' + p.id, g.t + 0.3); const pw = p.act === 4 ? 13 : p.act === 3 ? 9 : 6; q.vx += x / d * pw; q.vz += z / d * pw; q.by = p.id; g.emit({ e: 'dzyn', x: R1(q.o.x), z: R1(q.o.z) }); }
  },
  bot(g, p) {
    const D = g.d, a = p.ai, me = tileAt(g, p.x, p.z), thr = (x, z) => D.dr.some(q => { if (q.ph > 1) return false; if (q.ph === 0 && q.a < (1 - a.lvl) * 1.1 + ((q.o.id * 7 + p.id * 3) % 10) * 0.05) return false; return hyp(q.o.x - x, q.o.z - z) < (q.ph ? 2 : 2.9); });
    const bad = t => t.s === 3 ? 9 : (t.s === 2 ? (t.tc < 1.6 + a.lvl ? 7 : 2.5) : 0) + (thr(t.x, t.z) ? 6 : 0);
    if (me && !bad(me) && !thr(p.x, p.z)) { if (!a.wt || a.wt.s || g.rnd() < 0.07) { const o = D.tl.filter(t => t.s === 0 && hyp(t.x - p.x, t.z - p.z) < 7); a.wt = o.length ? pick(g, o) : me; } if (bad(a.wt)) a.wt = me; return { x: a.wt.x, z: a.wt.z, stop: 0.6, fight: 2.4 }; }
    let b = null, bs = -1e9; for (const t of D.tl) { if (t.s === 3) continue; const d = hyp(t.x - p.x, t.z - p.z); if (d > 8) continue; const s = -d - bad(t) * 1.6 + D.tl.filter(k => k.s < 2 && hyp(k.x - t.x, k.z - t.z) < 4.4).length * 0.22; if (s > bs) (bs = s), (b = t); }
    return b ? { x: b.x, z: b.z, stop: 0.3, fight: false } : {};
  },
};

// ===== 3. СЕЛЁДКА =======================================================================
const held = (g, id) => g.d.h.find(h => h.id === id);
function give(g, h, p, from) {
  h.id = p.id; h.cd = 0.45; if (from) { h.no = from.id; h.nt = 1.6; } p.ai.fp = 0; g.emit({ e: 'seld', id: p.id, a: from ? from.id : 0 });
}
function fresh(g, h) { // новая селёдка: тому, у кого её давно не было
  const L = g.alive.filter(p => !held(g, p.id) && !p.boomed); if (!L.length) { h.id = 0; return; } L.sort((a, b) => (g.d.seen.get(a.id) || 0) - (g.d.seen.get(b.id) || 0) + (g.rnd() - 0.5) * 1.5);
  const p = L[0]; g.d.seen.set(p.id, (g.d.seen.get(p.id) || 0) + 1); h.max = h.t = lerp(9, 5.6, g.t / 45) + g.rnd() * 1.2; h.no = 0; give(g, h, p); }
const herring = {
  id: 'herring', title: 'повоняю тут малеха селедочкой, ничего?', likes: 8, rule: 'Вонючая селёдка у тебя? Догони и отдай!', time: 60,
  setup(g) {
    const n = g.players.size, k = n <= 4 ? 0.82 : n <= 12 ? 1 : 1.14; g.d = { k, h: [], seen: new Map(), wp: [], fly: [], lives: new Map(), n };
    const B = (x, z, hw, hd, o = {}) => g.box({ x: x * k, z: z * k, hw: hw * k, hd: hd * k, y: -0.5, st: 'prist', ...o }), top = (x, z, hw, hd, h, st, o = {}) => g.box({ x: x * k, z: z * k, hw, hd, hh: h / 2, y: h / 2, st, nospawn: 1, ...o });
    B(0, 0, 3.9, 3.9, { st: 'rynok' }); for (const x of [-1, 1]) for (const z of [-1, 1]) B(x * 7.3, z * 7.3, 2.8, 2.8);
    for (const s of [-1, 1]) { B(0, s * 7.3, 4.6, 1.05, { st: 'most' }); B(s * 7.3, 0, 1.05, 4.6, { st: 'most' }); } // мостики по кругу
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) B(x * 5.08, z * 5.08, x ? 1.2 : 0.95, x ? 0.95 : 1.2, { st: 'most' });
    for (const x of [-1, 1]) for (const z of [-1, 1]) g.box({ x: x * 4.6 * k, z: z * 4.6 * k, hw: 0.95, hd: 0.95, hh: 0.2, y: -0.12, st: 'batut', bounce: 13.5, nospawn: 1 });
    top(0, 0, 1.5, 1.5, 1.3, 'larek'); // прилавок посередине, на него можно запрыгнуть
    for (const [x, z] of [[7.9, 7.9], [-7.9, -7.9]]) top(x, z, 1.15, 0.6, 1.9, 'bochka', { wall: 1 }); for (const [x, z] of [[-7.9, 7.9], [7.9, -7.9]]) top(x, z, 0.6, 1.15, 1.9, 'bochka', { wall: 1 });
    for (const [x, z] of [[6, 8.6], [-6, -8.6], [-8.6, 6], [8.6, -6]]) top(x, z, 0.5, 0.5, 1.1, 'yashik');
    for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || z) g.d.wp.push({ x: x * 6.6 * k, z: z * 6.6 * k }); for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) g.d.wp.push({ x: x * 2.7 * k, z: z * 2.7 * k });
  },
  spawn(g, p) { const L = [...g.players.values()], i = L.indexOf(p), c = g.d.k * 6.7, q = [[c, c], [-c, -c], [-c, c], [c, -c]][(i + 4) % 4], j = Math.floor(i / 4), a = j * 2.4; return { x: q[0] + Math.sin(a) * (j ? 1.1 : 0), z: q[1] + Math.cos(a) * (j ? 1.1 : 0) }; },
  info: g => ({ k: g.d.k }),
  start(g) { const n = g.players.size, c = n > 16 ? 3 : n > 9 ? 2 : 1; for (const p of g.players.values()) { p.boomed = 0; g.d.lives.set(p.id, n <= 3 ? 2 : 1); } for (let i = 0; i < c; i++) { const h = { id: 0, t: 0, max: 1, cd: 0, no: 0, nt: 0, w: 0 }; g.d.h.push(h); fresh(g, h); h.t += i * 1.6; h.max = h.t; } },
  step(g, dt) {
    const D = g.d;
    for (const f of D.fly.slice()) if ((f.t -= dt) <= 0) { D.fly.splice(D.fly.indexOf(f), 1); const p = f.p; if (p.out || !g.players.has(p.id)) continue; const l = (D.lives.get(p.id) || 1) - 1; D.lives.set(p.id, l); p.boomed = 0; if (l > 0) g.respawn(p); else g.out(p, 'herring'); }
    for (const h of D.h) {
      if (h.w > 0) { if ((h.w -= dt) <= 0) fresh(g, h); continue; }
      let p = g.players.get(h.id); if (!p || p.out) { fresh(g, h); p = g.players.get(h.id); if (!p || !h.id) continue; }
      h.t -= dt; h.cd -= dt; h.nt -= dt; if (h.nt <= 0) h.no = 0; p.buff = Math.max(p.buff, 0.08);
      if (h.cd <= 0 && !p.held) for (const v of g.alive) { if (v === p || v.id === h.no || v.boomed || held(g, v.id)) continue; if (hyp(v.x - p.x, v.z - p.z) < 1.08 && Math.abs(v.y - p.y) < 1.4) { give(g, h, v, p); break; } }
      if (h.t <= 0) { // БАБАХ
        p = g.players.get(h.id); const x = p.x, y = p.y, z = p.z; p.prot = 0; if (p.held) { const q = g.players.get(p.held); if (q) q.carry = 0; p.held = 0; }
        g.boom(x, y + 0.6, z, 4.2, 9, 16, 0, 'herring'); g.emit({ e: 'bzz', id: p.id, x: R1(x), y: R1(y), z: R1(z) });
        const a = g.rnd() * 6.283; g.knock(p, Math.sin(a), Math.cos(a), 9, 16, 0, 0, true); p.boomed = 1; D.fly.push({ p, t: 0.95 }); h.id = 0; h.w = 1.1;
      }
    }
  },
  hit(g, a, v) { const h = held(g, a.id); if (h && v.id !== h.no && !v.boomed && !held(g, v.id)) give(g, h, v, a); },
  fall(g, p) { // упал: возвращаешься, но селёдка теперь твоя
    if (p.boomed) { p.boomed = 0; const l = (g.d.lives.get(p.id) || 1) - 1; g.d.lives.set(p.id, l); if (l <= 0) return g.out(p, 'herring'); }
    g.respawn(p); if (!held(g, p.id)) { const h = g.d.h.filter(h => h.id && h.w <= 0).sort((a, b) => b.t - a.t)[0]; if (h && h.t > 1) { const q = g.players.get(h.id); h.t = Math.max(h.t, 3); give(g, h, p, q); } }
  },
  data: g => ({ h: g.d.h.filter(h => h.id && h.w <= 0).map(h => [h.id, R1(Math.max(0, h.t)), R1(h.max)]) }),
  bot(g, p) {
    const D = g.d, a = p.ai, h = held(g, p.id);
    if (h) { let b = null, bd = 99; for (const v of g.alive) if (v !== p && v.id !== h.no && !v.boomed && !held(g, v.id)) { const d = hyp(v.x - p.x, v.z - p.z) + (v.id === a.fp ? -2 : 0); if (d < bd) (bd = d), (b = v); } if (!b) return {}; a.fp = b.id; const k = Math.min(0.5, bd * 0.08) * a.lvl; return { x: b.x + b.vx * k, z: b.z + b.vz * k, foe: b, stop: 0, jump: b.y > p.y + 0.6 && bd < 3 }; }
    let q = null, qd = 99; for (const h of D.h) { const v = g.players.get(h.id); if (v && h.no !== p.id) { const d = hyp(v.x - p.x, v.z - p.z); if (d < qd) (qd = d), (q = v); } }
    if (!q || qd > 5.5 + a.lvl * 2) { if (!a.wp || g.rnd() < 0.06) a.wp = pick(g, D.wp); return { x: a.wp.x, z: a.wp.z, stop: 0.8, fight: 1.7 }; }
    let b = null, bs = -1e9; for (const w of D.wp) { const d = hyp(w.x - p.x, w.z - p.z), e = hyp(w.x - q.x, w.z - q.z), dot = d > 0.5 ? ((w.x - p.x) * (q.x - p.x) + (w.z - p.z) * (q.z - p.z)) / d / (qd || 1) : 0, s = e - d * 0.7 - dot * 5 + (w === a.wp ? 1.5 : 0); if (s > bs) (bs = s), (b = w); }
    a.wp = b; return { x: b.x, z: b.z, stop: 0.3, fight: false };
  },
};
export default [truck, iron, herring];
