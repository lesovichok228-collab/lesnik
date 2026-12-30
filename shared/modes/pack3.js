// Режимы: стулья на лодке, «Чат ВЫКЛ.» и викторина чата.
import { ACT, BTN, CHI } from '../const.js';
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), r2 = v => Math.round(v * 100) / 100;
const mix = (g, a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(g.rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ====================== СТУЛЬЯ НА ЛОДКЕ ======================
const chairsFor = a => (a <= 6 ? a - 1 : Math.floor(a * 0.75));
const chairs = {
  id: 'chairs', title: 'сидим не бухтим лодку не раскачиваем', likes: 5, rule: 'Музыка стихла: садись на стул! Стула нет: смоет', time: 60, min: 2, killY: -3.2, canStand: false,
  setup(g) {
    const n = g.players.size, hw = 6 + n * 0.13, hd = 5 + n * 0.1;
    const P = [[0, 0, hw, hd, 'deck'], [hw + 0.8, 0, 0.8, hd * 0.72, 'deck'], [hw + 2.2, 0, 0.6, hd * 0.4, 'deck'], [-hw - 0.5, 0, 0.5, hd * 0.8, 'deck']];
    const pl = P.map(([x, z, w, d, st], i) => ({ b: g.box({ x, y: -0.5, z, hw: w, hd: d, st, nospawn: i > 0 }), x, z }));
    pl.push({ b: g.box({ x: 0, y: 2.2, z: 0, hw: 0.28, hd: 0.28, hh: 2.2, st: 'mast', wall: 1 }), x: 0, z: 0 });
    Object.assign(g.d, { hw, hd, pl, bx: 0, bz: 0, ph: 0, pt: 0, k: 0, seats: new Map(), ch: [], a: 0, lives: new Map(), max: n <= 2 ? 3 : n <= 4 ? 2 : 1, wash: new Map(), dir: 1 });
    g.W.slip = 0.3;
    for (let i = 0; i < 2 + Math.floor(n / 5); i++) this._fish(g);
  },
  _fish(g, y = 0) { const d = g.d; g.obj('fish', { x: (g.rnd() * 2 - 1) * (d.hw - 1), z: (g.rnd() * 2 - 1) * (d.hd - 1), y, phys: 1, grab: 1 }); },
  spawn(g, p) { const d = g.d, L = [...g.players.keys()], i = L.indexOf(p.id), a = i / L.length * 6.283; return { x: Math.sin(a) * (d.hw - 1.2), z: Math.cos(a) * (d.hd - 1.2) }; },
  info(g) { return { hw: g.d.hw, hd: g.d.hd, max: g.d.max }; },
  start(g) { this._music(g); },
  _life(g, p) { return g.d.lives.get(p.id) ?? g.d.max; },
  _music(g) {
    const d = g.d, al = g.alive, n = al.length; for (const s of d.ch) g.kill(s); d.ch = []; d.k++;
    for (const [id] of d.seats) { const p = g.players.get(id); if (p) (p.sit = 0), (p.prot = 0); } d.seats.clear();
    let R = 0; if (d.max > 1) R = al.reduce((s, p) => s + this._life(g, p), 0) - 1; else for (let a = n; a > 1; a = chairsFor(a)) R++;
    const c = cl((g.left - 1.2) / Math.max(1, R), 4.4, 9.5) * (1.06 - 0.02 * d.k); d.T = cl(c * 0.44, 2.4, 4); d.ph = 1; d.pt = cl((c - 1.1 - d.T) * (0.75 + g.rnd() * 0.5), 1.2, 4.6);
    d.n = Math.max(1, chairsFor(n)); d.dir = g.rnd() < 0.5 ? -1 : 1;
    for (let i = 0; i < d.n; i++) d.ch.push(g.obj('chair', { y: 0, st: 0, i }));
    g.emit({ e: 'music', on: 1, n: d.n, k: d.k });
  },
  _stop(g) { // стулья разбегаются по свободным местам, подальше от людей
    const d = g.d; d.ph = 2; d.pt = d.T; d.full = 0; const got = [];
    for (const s of d.ch) {
      let b = null, bs = -1; for (let i = 0; i < 26; i++) { const x = (g.rnd() * 2 - 1) * (d.hw - 0.9), z = (g.rnd() * 2 - 1) * (d.hd - 0.9); if (Math.hypot(x, z) < 1.1) continue; let q = 9; for (const o of got) q = Math.min(q, Math.hypot(o.x - x, o.z - z) - 0.2); for (const p of g.alive) q = Math.min(q, Math.hypot(p.x - d.bx - x, p.z - d.bz - z)); if (q > bs) (bs = q), (b = { x, z }); if (q > 2.4) break; }
      got.push(b); s.tx = b.x; s.tz = b.z; s.st = 1;
    }
    g.emit({ e: 'music', on: 0, n: d.n });
  },
  _unseat(g, id) { const d = g.d, s = d.seats.get(id); if (!s) return; s.o.st = 1; s.o.by = 0; d.seats.delete(id); },
  step(g, dt) {
    const d = g.d; d.pt -= dt;
    // качка
    const A = Math.min(1.3, 0.35 + d.k * 0.13), nx = Math.sin(g.t * 0.9) * A, nz = Math.sin(g.t * 0.63 + 1) * A * 0.55; d.bx = nx; d.bz = nz;
    for (const q of d.pl) g.setPlat(q.b, { x: q.x + nx, z: q.z + nz });
    g.W.wind = { x: Math.cos(g.t * 0.9) * A * 3, z: Math.cos(g.t * 0.63 + 1) * A * 2 };
    if (d.ph === 1) {
      d.a += dt * d.dir * (0.75 + d.k * 0.07);
      d.ch.forEach((s, i) => { const a = d.a + i / d.ch.length * 6.283; s.rx = Math.sin(a) * d.hw * 0.62; s.rz = Math.cos(a) * d.hd * 0.6; s.x = nx + s.rx; s.z = nz + s.rz; s.yaw = a;
        for (const p of g.near(s.x, s.z, 0.8, p => Math.abs(p.y - s.y) < 0.8 && !(p.cht > g.t))) { p.cht = g.t + 0.8; if (g.knock(p, p.x - s.x + Math.cos(a) * d.dir, p.z - s.z - Math.sin(a) * d.dir, 3.6, 3)) g.emit({ e: 'hit', a: 0, v: p.id, d: 2 }); } });
      if (d.pt <= 0) this._stop(g);
    } else if (d.ph === 2) {
      const k = 1 - Math.exp(-dt * 13); let free = 0;
      for (const s of d.ch) { s.rx += (s.tx - s.rx) * k; s.rz += (s.tz - s.rz) * k; s.x = nx + s.rx; s.z = nz + s.rz; s.yaw *= 1 - k; if (s.st === 1) free++; }
      const since = d.T - d.pt;
      for (const [id, s] of [...d.seats]) { const p = g.players.get(id); if (!p || p.out || !p.sit || p.held) { this._unseat(g, id); if (p) p.cht = g.t + 0.45; continue; } p.x = s.o.x; p.z = s.o.z; p.vx = p.vz = 0; p.yaw = s.o.yaw; if (g.t - s.t > 2) p.prot = 0.2; }
      if (since > 0.3) for (const s of d.ch) if (s.st === 1) {
        let b = null, bd = 0.82; for (const p of g.alive) if (!p.sit && !p.held && !p.carry && p.kt <= 0 && p.act !== ACT.STUN && !(p.cht > g.t) && Math.abs(p.y) < 0.9) { const q = Math.hypot(p.x - s.x, p.z - s.z); if (q < bd) (bd = q), (b = p); }
        if (b) { s.st = 2; s.by = b.id; b.sit = 1; b.vx = b.vz = 0; b.x = s.x; b.z = s.z; d.seats.set(b.id, { o: s, t: g.t }); free--; g.emit({ e: 'seat', id: b.id }); }
      }
      if (!free) { d.full += dt; if (d.full > 2.2) d.pt = Math.min(d.pt, 0); } else d.full = 0;
      if (d.pt <= 0) { d.ph = 3; d.pt = 1.25; d.wd = g.rnd() < 0.5 ? -1 : 1; d.wet = new Set(); g.emit({ e: 'wave', d: d.wd }); }
    } else if (d.ph === 3) { // волна идёт поперёк лодки
      for (const s of d.ch) { s.x = nx + s.rx; s.z = nz + s.rz; }
      for (const [id, s] of d.seats) { const p = g.players.get(id); if (!p || p.out) continue; p.sit = 1; p.prot = 0.2; p.x = s.o.x; p.z = s.o.z; p.vx = p.vz = 0; }
      const front = d.wd * (-14 + (1.25 - d.pt) * 34);
      for (const p of g.alive) if (!d.seats.has(p.id) && !d.wet.has(p.id) && (front - p.x) * d.wd > 0) { d.wet.add(p.id); p.prot = 0; if (p.held) g._letGo(g.players.get(p.held)); d.wash.set(p.id, g.t + 0.95); g.knock(p, d.wd, (g.rnd() - 0.5) * 0.7, 24, 9, 0, 0, true); }
      if (d.pt <= 0 && !d.wash.size) this._music(g);
    }
    for (const [id, t] of [...d.wash]) if (g.t > t) { const p = g.players.get(id); d.wash.delete(id); if (p && !p.out) this._lose(g, p, 'wave'); }
    if (d.fishT > 0 && (d.fishT -= dt) <= 0) this._fish(g, 9);
  },
  _lose(g, p, why) { const n = this._life(g, p) - 1; g.d.lives.set(p.id, n); g.d.wash.delete(p.id); this._unseat(g, p.id); if (n <= 0) g.out(p, why); else { g.respawn(p, g.d.bx + (g.rnd() - 0.5) * 6, g.d.bz + 2); g.emit({ e: 'life', id: p.id, n }); } },
  fall(g, p) { if (g.d.max > 1 && g.d.ph === 1) g.respawn(p, g.d.bx + (g.rnd() - 0.5) * 6, g.d.bz + 2); else this._lose(g, p, 'fall'); },
  lost(g, o) { if (o.type === 'fish') g.d.fishT = 1.5; },
  hit(g, a, v, i) { const s = g.d.seats.get(v.id); if (!s || v.sit || i.heavy || i.dmg >= 10) return; v.sit = 1; v.vx = v.vy = v.vz = v.kt = 0; v.y = 0; v.act = 0; }, // слабый тычок со стула не сбивает
  bot(g, p) {
    const d = g.d; if (p.sit) return { stop: 99, x: p.x, z: p.z, fight: false };
    if (d.ph === 2) {
      if (p.item || p.carry) return { b: BTN.ATK, x: p.x, z: p.z };
      if (d.T - d.pt < 0.75 - p.ai.lvl * 0.7) return { x: p.x + p.vx, z: p.z + p.vz };
      let b = null, bd = 99; for (const s of d.ch) if (s.st === 1) { let q = Math.hypot(s.x - p.x, s.z - p.z); if (p.ai.lvl > 0.55) for (const v of g.near(s.x, s.z, q * 0.6, v => v !== p)) if (v) { q += 2.5; break; } if (q < bd) (bd = q), (b = s); }
      if (b) return { x: b.x, z: b.z, stop: 0.1, fight: false };
      let f = null; bd = 99; for (const [id, s] of d.seats) { const v = g.players.get(id), q = v ? Math.hypot(v.x - p.x, v.z - p.z) + (g.t - s.t > 1.6 ? 20 : 0) : 99; if (q < bd) (bd = q), (f = v); }
      return f ? { foe: f, chase: 1, b: bd < 1.9 && g.rnd() < 0.5 ? BTN.HEAVY : 0 } : {};
    }
    const a = p.id * 2.4 + g.t * 0.8 * d.dir; let it = null; if (!p.item && p.id % 4 === 0) for (const o of g.objs.values()) if (o.grab && !o.held && Math.hypot(o.x - p.x, o.z - p.z) < 3) it = o;
    if (it) return { x: it.x, z: it.z, stop: 0.2, b: Math.hypot(it.x - p.x, it.z - p.z) < 1.2 ? BTN.GRAB : 0 };
    return { x: d.bx + Math.sin(a) * d.hw * 0.4, z: d.bz + Math.cos(a) * d.hd * 0.4, fight: p.id % 3 ? false : 1.8 };
  },
  data(g) { const d = g.d, o = { p: d.ph, n: d.n || 0, l: r2(Math.max(0, d.pt)), b: [r2(d.bx), r2(d.bz)], f: d.ph === 2 ? d.ch.filter(s => s.st === 1).length : 0 }; if (d.ph === 1) delete o.l; if (d.max > 1) o.v = g.alive.map(p => [p.id, this._life(g, p)]); return o; },
};

// ====================== ЧАТ ВЫКЛ. ======================
const CP = [6, -7, -18.4, -28.8], FIN = -35, LOGZ = [-10.8, -13, -15.2, -32.4];
const light = {
  id: 'light', title: 'Чат ВЫКЛ.', likes: 4, rule: 'Чат ВКЛ: беги! Чат ВЫКЛ: замри, а то тапок в лоб', time: 55, last: false, canStand: false, killY: -6,
  setup(g) {
    const n = g.players.size, w = n > 14 ? 6.6 : n > 8 ? 5.6 : 4.8, B = (z0, z1, x, hw, st, o) => g.box({ x, y: -0.5, z: (z0 + z1) / 2, hw, hd: Math.abs(z0 - z1) / 2, st, nospawn: st === 'finish' ? 0 : 1, ...o });
    B(10, 1, 0, w, 'road'); for (const s of [-1, 1]) B(1, -1.6, s * w * 0.68, w * 0.32, 'roadb'); B(-1.6, -3, 0, w, 'road'); B(-3, -5.6, 0, w * 0.36, 'roadb');
    B(-5.6, -9, 0, w, 'check'); B(-9, -17, 0, w * 0.66, 'road'); B(-17, -20, 0, w, 'check');
    const s1 = [-0.55, 0.55].map(k => k * w), s2 = n > 8 ? [-0.75, 0, 0.75].map(k => k * w) : [-0.6, 0.35].map(k => k * w);
    for (const x of s1) B(-21.4, -23.2, x, 1.25, 'stone'); for (const x of s2) B(-24.6, -26.4, x, 1.25, 'stone');
    B(-27.8, -30, 0, w, 'check'); B(-30, FIN, 0, w * 0.8, 'road'); B(FIN, -39.5, 0, w, 'finish');
    Object.assign(g.d, { w, s1, s2, ph: 0, pt: 1.7, fin: [], cp: new Map(), mv: new Map(), sl: [], k: 0, fk: 0, logs: LOGZ.map((z, i) => g.obj('log', { z, y: 0.75, i })) });
  },
  spawn(g, p) { const L = [...g.players.keys()], i = L.indexOf(p.id), per = Math.min(8, L.length), row = Math.floor(i / 8); return { x: ((i % 8) - (per - 1) / 2) * (g.d.w * 1.8 / per), z: 5 + row * 1.6 }; },
  placed(g) { for (const p of g.players.values()) p.yaw = Math.PI; },
  info(g) { return { follow: 1, w: g.d.w, cp: CP, fin: FIN, logs: LOGZ, z0: 10, z1: -40 }; },
  start(g) { g.emit({ e: 'light', s: 0 }); },
  step(g, dt) {
    const d = g.d; d.pt -= dt;
    if (d.pt <= 0) { // 0 беги, 1 поворачивается, 2 темно, 3 обманка
      const hard = g.t / 55; const go = s => { d.ph = s; g.emit({ e: 'light', s }); };
      if (d.ph === 0) { if (d.k > 0 && !d.fk && g.rnd() < 0.42) { go(3); d.pt = 0.65; d.fk = 1; } else { go(1); d.pt = 0.62 - hard * 0.14; } }
      else if (d.ph === 3) { go(0); d.pt = 0.5 + g.rnd() * 0.9; }
      else if (d.ph === 1) { go(2); d.k++; d.fk = 0; d.pt = 1.5 + g.rnd() * 1.1; d.dark = 0; }
      else { go(0); d.pt = 1.25 + g.rnd() * (1.7 - hard * 0.6); }
    }
    // брёвна
    for (const o of d.logs) { const f = o.i === 3 ? 2.5 : 1.55 + o.i * 0.22, a = g.t * f + o.i * 2.1, R = d.w * (o.i === 3 ? 0.75 : 0.72); o.x = Math.sin(a) * R; const vx = Math.cos(a); o.y = 0.75 + (o.x / R) ** 2 * 0.5; o.yaw = Math.sin(a) * 0.4;
      for (const p of g.alive) if (!p.fin && !(p.lgT > g.t) && Math.abs(p.z - o.z) < 0.85 && Math.abs(p.x - o.x) < 1.35 && p.y < o.y + 0.35 && p.y > -1) { p.lgT = g.t + 1.2; if (g.knock(p, Math.sign(vx) * 1.4, 0.8, 9.5, 5.5, 0, 6)) g.emit({ e: 'log', id: p.id }); } }
    if (d.ph === 2) { d.dark += dt; if (d.dark > 0.32) for (const p of g.alive) {
      if (p.fin || p.prot > 0 || p.slp || p.held || p.lgT > g.t + 0.1) { d.mv.delete(p.id); continue; }
      const mv = Math.hypot(p.vx, p.vz) > 1 || Math.abs(p.vy) > 2.5 ? (d.mv.get(p.id) || 0) + dt : 0; d.mv.set(p.id, mv);
      if (mv > 0.13) { p.slp = 1; d.sl.push({ id: p.id, t: 0.38 }); g.emit({ e: 'slip', id: p.id, t: 0.38 }); }
    } } else d.mv.clear();
    for (const s of d.sl) if ((s.t -= dt) <= 0) { const p = g.players.get(s.id); if (!p || p.out) continue; p.prot = 0; if (p.held) g._letGo(g.players.get(p.held)); d.cp.set(p.id, Math.max(0, (d.cp.get(p.id) || 0) - 1)); g.knock(p, (g.rnd() - 0.5) * 0.35, 1, 21, 8, 0, 0, true); p.slT = g.t + 1.6; p.slp = 2; g.emit({ e: 'slap', id: p.id }); }
    d.sl = d.sl.filter(s => s.t > 0);
    for (const p of g.alive) {
      if (p.slp === 2 && g.t > p.slT) p.slp = 0;
      if (p.fin) { p.prot = 0.3; p.vx = p.vz = 0; continue; }
      if (p.gr && !p.slp && p.kt <= 0) { let c = d.cp.get(p.id) || 0; while (c < 3 && p.z < CP[c + 1] + 0.9) c++; if (c !== (d.cp.get(p.id) || 0)) { d.cp.set(p.id, c); g.emit({ e: 'cp', id: p.id }); } }
      if (p.gr && p.z < FIN - 0.4 && p.kt <= 0) { g._letGo(p); p.fin = 1; p.sit = 1; const k = d.fin.push(p) - 1; p.x = cl(p.x, -d.w + 0.8, d.w - 0.8); p.yaw = 0; g.score(p, 100 - k); g.emit({ e: 'fin', id: p.id, k: k + 1 }); }
    }
  },
  fall(g, p) { const c = g.d.cp.get(p.id) || 0; p.slp = 0; g.respawn(p, (g.rnd() * 2 - 1) * g.d.w * 0.7, CP[c], 4); p.yaw = Math.PI; p.prot = 1; },
  bot(g, p) {
    const d = g.d, L = p.ai.lvl; if (p.fin) return { x: p.x, z: p.z, stop: 9, fight: false };
    if (p.bk !== d.k) { p.bk = d.k; p.dumb = g.rnd() < 0.3 - L * 0.25; } // этот раз проморгал
    const hold = { x: p.x, z: p.z, stop: 9, fight: 1.7 };
    if (d.ph === 2 && !p.dumb) return hold; if (d.ph === 1 && !p.dumb && g.rnd() < 0.55 + L * 0.5) return hold; if (d.ph === 3 && g.rnd() < 0.6) return hold;
    const s = p.id % 2 ? 1 : -1, w = d.w, near = A => A.reduce((a, b) => (Math.abs(b - p.x) < Math.abs(a - p.x) ? b : a));
    const W = [[s * w * 0.68, 1.6], [s * w * 0.68, -2.3], [0, -3], [0, -6.4], [s * w * 0.3, -9.6], [s * w * 0.3, -17.6], [near(d.s1), -20.4], [near(d.s1), -22.8], [near(d.s2), -26], [near(d.s2), -28.6], [s * w * 0.3, -31], [0, FIN - 2]];
    const t = W.find(q => q[1] < p.z - 0.35) || W[W.length - 1]; let stop = 0.1, tz = t[1], lg = d.logs.find(o => p.z - o.z > 0.6 && p.z - o.z < 2.3);
    if (lg && Math.abs(lg.x - p.x) < 2.2 && g.rnd() < 0.25 + L * 0.6) return { x: p.x, z: p.z, stop: 9, fight: false };
    return { x: t[0], z: tz - (Math.abs(t[0] - p.x) < 0.8 ? 1 : 0), stop, fight: 1.3 };
  },
  done(g) { return g.d.fin.length >= Math.min(3, Math.max(1, g.players.size - 1)); },
  rank(g) { const f = g.d.fin.filter(p => g.players.has(p.id)), r = [...g.players.values()].filter(p => !p.fin || !f.includes(p)).sort((a, b) => a.z - b.z); return [...f, ...r].map(p => [p]); },
  data(g) { return { s: g.d.ph, f: g.d.fin.length }; },
};

// ====================== ВИКТОРИНА ======================
// [кто, цитата]: копия из client/js/phrases.js, каждая есть ровно у одного бойца
export const QUOTES = [
  ['les', 'Объясните я просто из леса'], ['les', 'Я слон или ещё нет?'], ['les', 'Уши в помойке нашел'], ['les', 'Мне некогда, я картошку ворую'], ['les', 'Живот разговаривает. Матом'], ['les', 'Это же моя крыша поехала'],
  ['bur', 'Залысину они уважают.'], ['bur', 'Поворачивайся. Веник ждать не любит.'], ['bur', 'Расходитесь спать'], ['bur', 'Радикулит. Назад не разогнуться'],
  ['gir', 'Где мои палочки?!'], ['gir', 'Самоликвидация. Ашалеть.'], ['gir', 'Алло, склад? Мне аптечку!'],
  ['prx', 'Верни куртку'], ['prx', 'Я ко всем спиной. Это честно.'], ['prx', 'Семья голодает'],
  ['lot', 'Кто борщ заказывал?'], ['lot', 'Я устал. Я лёг.'], ['lot', 'Держи. Свежая. Была.'],
  ['hail', 'Работать ЗАПАДЛО!!!'], ['hail', 'не жизнь, а мечта'], ['hail', 'Прям хохотушка'],
  ['ser', 'ДВЕ ФУРЫ!'], ['ser', 'Белка жирная'], ['ser', 'Кто сидел на мешке?!'],
  ['mar', 'Купите мне квартиру'], ['mar', 'Сейчас зелёнкой намажу.'], ['mar', 'Трактор проиграл наш'],
  ['gua', 'Запишите: упал сам'], ['gua', 'Тактический отход. Обед'], ['gua', 'Значит, свидетелей двое. Я и я.'],
  ['m1', 'По рюкзаку не бей, там обед!'], ['m1', 'О, абрикосик. Схуднул'], ['m1', 'Бой на шампурах!'],
  ['m2', 'Меня даже не Максим зовут'], ['m2', 'Ушёл и даже реакцию не поставил'],
  ['m3', 'Ты кто? Я ем.'], ['m3', 'Я не толстый. Я близко'], ['m3', 'Мне сказали, будет торт. Где торт?'],
  ['san', 'Уголь закончился. Бью руками!'], ['san', 'Бороду не трожь, она своя!'],
  ['sha', 'Подвинься, я тощий'], ['sha', 'Займу до вчера!'], ['ale', 'я админ, а не сигнализация'], ['ale', 'сверху видно всё'],
  ['vil', 'папочка похудел, папочка в прайме'], ['vil', 'я уже выехал. мысленно'], ['vil', 'пять звёзд. шестую не дают'],
  ['bear', 'Ты чё, с завода?!'], ['bear', 'Я вообще-то интеллигент!'], ['moose', 'У меня и прав нет. Лосям не дают'], ['moose', 'Ничего не вижу, но еду!'],
  ['hog', 'Дай дорогу, у меня роллы!'], ['hog', 'Ой. Борщ потёк. Или это я.'], ['dog', 'Гав. То есть добрый день'], ['dog', 'палку не отдам. Палка рабочая'],
  ['cat', 'Я по делам. Скоро не ждите'], ['cat', 'Четыре утра. Самое время поорать'], ['rat', 'Обещали сыр. Где сыр?'], ['rat', 'Король не бежит! Король обходит!'],
  ['squ', 'Хвост! Он в кадре!'], ['squ', 'Просто сижу. Красиво сижу'], ['hare', 'Я не мягкий. Я набитый'], ['hare', 'Вчера волк приходил. Извинялся'],
];
// [лайки, начало, конец]: копия из MESSAGES.txt
export const SPLIT = [
  [8, 'Молодая мамочка примет в дар', 'турбомолекулярный насос'], [7, 'что же ты такой обиженный то', 'на всю жизнь'], [7, 'Лесник жалуется', 'на тебя'], [7, 'Мне уже страшно сюда заходить, поэтому', 'закрываюсь в туалете и открываю чат'],
  [6, 'салат называется', 'все что под руку попалось'], [6, 'целая ванна', 'из вина'], [6, 'меня барби', 'разлюбила'], [6, 'Майор', 'под феном'], [6, 'Сегодня готовлю', 'чейнятину'], [6, 'Зачем нужен бмв', 'если есть хавал'],
  [6, 'Лесников станет', 'больше'], [6, 'Я просто 842', 'на такси потратил'], [6, 'Ну ты хоть нас', 'не покидай'], [5, 'опять три сарая', 'забрали?'], [5, 'Кто на планету', 'конфет?'], [5, 'Пираты есть', 'в чате?'], [5, 'Такой кайф я никогда', 'не испытывал'],
  [5, 'Приделал новый держатель', 'в туалете. На все руки мастер!'], [5, 'Лесник ты раньше', 'другим был.'], [5, '3 лайка и я ногой выбиваю', 'у него телефон из рук'], [5, 'Пойду белок', 'кормить'], [5, 'Шпрота', 'лежанка'], [5, 'Ща кабину', 'снесу'],
  [5, 'деревенский кот решил, что это печка', 'и лег там спать'], [5, 'Туннель', 'работает'], [5, 'Чит-код для плавающих машин', 'в GTA San Andreas'], [5, 'Штраф', 'за тарелку'], [5, 'Угощенье', 'для бурава'], [5, 'Почему у меня на сковородке', 'написано чейн'],
  [5, 'Тайна Египта', 'звучит как понос'], [5, 'У тебя насос', 'маленький'], [5, 'Он мне так и не вернул', '405 рублей'], [5, 'Зубенко', 'Михаил Петрович'], [5, 'Чё за подставка', 'нищенская'],
  [4, 'Мне зубную пасту подарили', 'а зубы нет'], [4, 'Сейчас самое лучшее время есть', 'солянку с дыней'], [4, 'Кокосовый по привычке начал', 'ковыряться в помойке'], [4, 'Лесника фура', 'сбила'], [4, 'Прокс на коврике', 'у входа'], [4, 'Отис вечно', 'на кровати'],
  [4, 'Воду рефни мне', 'горячую домой'], [4, 'Зачем белку', 'в костер кинул'], [4, 'арчи чат сходка', 'в гараже гироса'], [4, 'бурбек готовится', 'дратся с лезником'], [4, 'Отгрызли', 'жуки'], [4, 'Дверь закрывал', 'головой'], [4, 'Пол телефона', 'в этом коте'],
  [4, 'Главный', 'по тунцу'], [4, 'Вкус', 'смерти'], [4, 'Скоро даже Лесник', 'в избушке не спрячется'], [4, 'насос в туалете', 'спрятался?'], [4, 'Едет насос', 'на свадьбу'], [4, 'лень было', 'даже пробел нажать'], [4, 'Лесник замерз', 'в бомжовне'], [4, 'Это я малышка,', 'прими заявку'],
];
const THINK = [7, 6.2, 5.4, 4.8, 4.2, 3.7], LOCK = 0.5, SHOW = 3.4;
const quiz = {
  id: 'quiz', title: 'лень было даже пробел нажать', likes: 4, rule: 'Встань на верный ответ! Остальные проваливаются', time: 56,
  setup(g) {
    const n = g.players.size, hw = 2.6 + n * 0.045, hd = 2.8 + n * 0.045, e = 0.6, X = e + hw, Z = e + hd;
    const pads = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z], i) => g.box({ x: x * X, y: -0.5, z: z * Z, hw, hd, st: 'pad' + i }));
    const mid = [g.box({ x: 0, y: -0.5, z: 0, hw: e, hd: e + 2 * hd, st: 'mid', nospawn: 1 }), ...[-1, 1].map(s => g.box({ x: s * X, y: -0.5, z: 0, hw, hd: e, st: 'mid', nospawn: 1 }))];
    const Q = mix(g, QUOTES).slice(0, 3).map(([k, q]) => { const o = mix(g, Object.keys(CHI).filter(x => x !== k)).slice(0, 3), a = mix(g, [k, ...o]); return { k: 0, q, a: a.map(x => CHI[x]), r: a.indexOf(k), n: 0, full: q }; });
    for (const [n, s, f] of mix(g, SPLIT).slice(0, 3)) { const o = mix(g, SPLIT.filter(x => x[2] !== f)).slice(0, 2).map(x => x[2]), a = mix(g, [f, ...o, null]); Q.push({ k: 1, q: s, a, r: a.indexOf(f), n, full: s + ' ' + f }); }
    const byLen = k => Q.filter(q => q.k === k).sort((a, b) => b.full.length - a.full.length), a = byLen(0), b = byLen(1), first = g.rnd() < 0.5; const qs = []; for (let i = 0; i < 3; i++) qs.push(...(first ? [a[i], b[i]] : [b[i], a[i]]));
    Object.assign(g.d, { pads, mid, qs, i: -1, ph: 0, pt: 0.5, hw, hd, lives: new Map(), max: 3 });
  },
  spawn(g, p) { const d = g.d, i = [...g.players.keys()].indexOf(p.id), b = d.pads[i % 4], a = i * 2.4; return { x: b.x + Math.sin(a) * d.hw * 0.55, z: b.z + Math.cos(a) * d.hd * 0.55 }; },
  _pub(g) { const d = g.d, q = d.qs[d.i]; return q && d.ph > 0 ? { i: d.i, k: q.k, q: q.q, a: q.a, T: THINK[d.i] } : null; }, // без правильного ответа
  info(g) { const d = g.d; return { hw: d.hw, hd: d.hd, pads: d.pads.map(b => [r2(b.x), r2(b.z)]), max: d.max, of: d.qs.length, q: this._pub(g) }; },
  _life(g, p) { return g.d.lives.get(p.id) ?? g.d.max; },
  _on(b, p, m = 0.3) { return Math.abs(p.x - b.x) < b.hw + m && Math.abs(p.z - b.z) < b.hd + m && p.y > -1; },
  _next(g) {
    const d = g.d; d.i++; if (d.i >= d.qs.length) { d.i--; d.over = 1; d.ph = 4; return; } const q = d.qs[d.i]; d.ph = 1; d.pt = THINK[d.i]; d.gone = 0;
    d.pads.forEach((b, i) => g.setPlat(b, { on: true, wob: q.a[i] === null ? 1 : 0 })); for (const b of d.mid) g.setPlat(b, { on: true, wob: 0 });
    for (const p of g.alive) if (p.bot) { const o = [0, 1, 2, 3].filter(i => q.a[i] !== null && i !== q.r); p.qg = g.rnd() < 0.47 + p.ai.lvl * 0.13 ? q.r : o[Math.floor(g.rnd() * o.length)]; p.qt = THINK[d.i] - 0.5 - g.rnd() * THINK[d.i] * 0.5; p.qx = g.rnd() * 1.5 - 0.75; p.qz = g.rnd() * 1.5 - 0.75; }
    g.emit({ e: 'q', ...this._pub(g) });
  },
  step(g, dt) {
    const d = g.d, q = d.qs[d.i]; d.pt -= dt;
    if (d.ph === 1 && !d.gone && d.pt < THINK[d.i] - 1.4) { d.gone = 1; d.pads.forEach((b, i) => q.a[i] === null && g.setPlat(b, { on: false, wob: 0 })); }
    if (d.pt > 0) return;
    if (d.ph === 0 || d.ph === 3) this._next(g);
    else if (d.ph === 1) { d.ph = 2; d.pt = LOCK; for (const b of [...d.pads, ...d.mid]) if (b.on) g.setPlat(b, { wob: 1 }); g.emit({ e: 'lock' }); }
    else if (d.ph === 2) {
      d.ph = 3; d.pt = SHOW; const ok = d.pads[q.r], good = []; for (const p of g.alive) if (this._on(ok, p)) { good.push(p.id); g.score(p, 1); }
      for (const b of [...d.pads, ...d.mid]) g.setPlat(b, { on: b === ok, wob: 0 });
      g.emit({ e: 'ans', i: d.i, r: q.r, k: q.k, n: q.n, full: q.full, ch: q.k ? undefined : q.a[q.r], ok: good });
    }
  },
  fall(g, p) {
    const d = g.d, n = this._life(g, p) - 1; d.lives.set(p.id, n); if (n <= 0) return g.out(p, 'fall');
    const b = d.ph === 3 ? d.pads[d.qs[d.i].r] : d.pads.filter(b => b.on)[Math.floor(g.rnd() * d.pads.filter(b => b.on).length)]; g.respawn(p, b.x + (g.rnd() - 0.5) * d.hw, b.z + (g.rnd() - 0.5) * d.hd, 5); g.emit({ e: 'life', id: p.id, n });
  },
  bot(g, p) {
    const d = g.d; if (d.ph === 3 || d.ph === 0) { const b = d.ph === 3 ? d.pads[d.qs[d.i].r] : null; return b ? { x: b.x + (p.qx || 0), z: b.z + (p.qz || 0), stop: 0.8, fight: 2 } : { fight: 2 }; }
    if (d.ph === 1 && d.pt > p.qt) return { fight: 2.4 }; const b = d.pads[p.qg ?? 0]; return this._on(b, p, -0.8) ? { x: b.x + p.qx * d.hw * 0.8, z: b.z + p.qz * d.hd * 0.8, stop: 0.7, fight: 1.9 } : { x: b.x + p.qx, z: b.z + p.qz, fight: false };
  },
  done(g) { return !!g.d.over || (g.players.size > 1 && g.alive.length <= 1); },
  rank(g) { const m = new Map(); for (const p of g.alive) m.set(p.sc, [...(m.get(p.sc) || []), p]); return [...[...m.entries()].sort((a, b) => b[0] - a[0]).map(x => x[1]), ...g.order.slice().reverse().map(p => [p])]; },
  data(g) { const d = g.d; return { p: d.ph, i: d.i, l: r2(Math.max(0, d.pt)), v: g.alive.map(p => [p.id, this._life(g, p)]) }; },
};
export default [chairs, light, quiz];
