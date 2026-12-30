// Авторитетная игра: бойцы, толкание, захваты, предметы, раунды, боты. Без зависимостей, работает и в браузере.
import { CH, DT, SNAP_EVERY, BOT_FILL, ROUNDS, T_INTRO, T_RESULT, T_PODIUM, KILL_Y, BTN, ACT, ACTT, FL, MAX_PLAYERS } from './const.js';
import { world, newBody, stepMove, floorAt, rad, tall } from './phys.js';
import { MODES } from './modes/index.js';
const R2 = v => Math.round(v * 100) / 100, num = (v, a, b) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : 0), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const BN = ['Валера', 'Петрович', 'Колян', 'Семёныч', 'Толик', 'Серёга', 'Михалыч', 'Жека', 'Витёк', 'Степаныч', 'Лёха', 'Геннадич', 'Санёк', 'Борис', 'Аркаша', 'Вован'];
const SHOT = { n2: 1, spread: 0, spd: 14, r: 0.5 };
export class Sim {
  constructor(o = {}) {
    this.o = { bots: true, fill: BOT_FILL, ...o }; this.rnd = o.rnd || Math.random; this.modes = o.modes || MODES;
    this.players = new Map(); this.nid = 1; this.oid = 1; this.pid = 1; this.tick = 0; this.ev = []; this.rv = 0; this.snapDue = false;
    this.W = world(); this.objs = new Map(); this.mode = null; this.phase = 'podium'; this.pt = 0; this.rn = 0; this.bag = []; this.t = 0; this.left = 0; this.d = {}; this.order = []; this.res = null; this.idle = true; this.changed = [];
  }
  // ===== вход и выход
  add({ name, ch, bot = false, uid = '', keep = null, ver = false }) {
    const id = this.nid++; ch = Number.isInteger(ch) && CH[ch] ? ch : 0;
    const p = { id, name, ch, nch: ch, bot, uid, ver, tot: keep ? keep.k : 0, sc: 0, out: true, dmg: 0, q: [], last: { x: 0, z: 0, b: 0, f: 0 }, lb: 0, ack: 0, starve: 0, cd: 0, prot: 0, buff: 0, slow: 0, inv: 0, spin: 0, carry: 0, item: 0, hits: null, by: 0, byT: 0, say: 0, chat: 0, vt: 0, gc: 0, combo: 0, ai: { t: 0 }, gx: 0, gz: 6, tom: 0, ...newBody(0, 0, 0) };
    this.players.set(id, p); this.rv++;
    if (this.idle) { this.idle = false; this._bots(); this._newMatch(); }
    else if (this.phase === 'intro' && this.mode) this._place(p, true);
    return id;
  }
  remove(id) { const p = this.players.get(id); if (!p) return; this._letGo(p); if (p.held) this._letGo(this.players.get(p.held)); if (!p.out && this.phase === 'play') this.out(p, 'left'); this.players.delete(id); this.order = this.order.filter(x => x !== p); this.rv++; if (![...this.players.values()].some(x => !x.bot)) { for (const b of [...this.players.values()]) this.players.delete(b.id); this.idle = true; this.mode = null; this.objs.clear(); this.W.plats.clear(); } }
  setChar(id, ch) { const p = this.players.get(id); if (p && Number.isInteger(ch) && CH[ch]) { p.nch = ch; if (p.out || this.phase !== 'play') { p.ch = ch; this.rv++; } } }
  say(id, i) { const p = this.players.get(id); if (!p || !Number.isInteger(i) || i < 0 || i > 23 || p.say > 0) return; p.say = 2; this.ev.push({ e: 'say', id, i }); }
  chat(id, m) { const p = this.players.get(id); if (!p || p.chat > 0 || typeof m !== 'string') return; m = m.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, 120); if (m) { p.chat = 1; this.ev.push({ e: 'chat', id, m }); } }
  ready(id) { const p = this.players.get(id); if (!p || (this.phase !== 'intro' && this.phase !== 'result')) return; p.rdy = this.phase + this.rn; const h = [...this.players.values()].filter(q => !q.bot); this.ev.push({ e: 'rdy', n: h.filter(q => q.rdy === p.rdy).length, of: h.length }); if (h.every(q => q.rdy === p.rdy)) this.pt = Math.min(this.pt, this.phase === 'intro' ? 2.4 : 0.2); }
  voice(id) { const p = this.players.get(id); if (p) p.vt = 0.4; }
  input(id, m) { const p = this.players.get(id); if (!p || !m || !Number.isInteger(m.q)) return; p.q.push({ q: m.q, x: num(m.x, -1, 1), z: num(m.z, -1, 1), f: num(m.f, -10, 10), b: m.b & 63 }); if (p.q.length > 12) p.q.splice(0, p.q.length - 6); p.away = 0; }
  // ===== API для режимов (g)
  get alive() { return [...this.players.values()].filter(p => !p.out); }
  box(o) { const b = { id: this.pid++, hh: 0.5, on: true, st: 'wood', dx: 0, dy: 0, dz: 0, ...o }; this.W.plats.set(b.id, b); if (this.phase === 'play') this.changed.push(b.id); return b; }
  setPlat(b, o) { // двигать каждый тик можно: бойцы едут вместе с платформой
    const mv = o.x !== undefined || o.y !== undefined || o.z !== undefined;
    if (mv) { b.dx = (o.x ?? b.x) - b.x; b.dy = (o.y ?? b.y) - b.y; b.dz = (o.z ?? b.z) - b.z; b.mv = this.tick; }
    const keep = JSON.stringify([b.on, b.st, b.wob, b.col, b.ghost, b.hw, b.hd, b.hh]); Object.assign(b, o); if (JSON.stringify([b.on, b.st, b.wob, b.col, b.ghost, b.hw, b.hd, b.hh]) !== keep && !this.changed.includes(b.id)) this.changed.push(b.id);
  }
  obj(type, o = {}) { const b = { id: this.oid++, type, x: 0, y: 0, z: 0, yaw: 0, st: 0, vx: 0, vy: 0, vz: 0, t: 0, ...o }; this.objs.set(b.id, b); return b; }
  kill(o) { this.objs.delete(o.id); for (const p of this.players.values()) if (p.item === o.id) p.item = 0; }
  score(p, n) { p.sc += n; this.rv++; }
  say_(text, big = 0) { this.ev.push({ e: 'txt', m: text, big }); }
  emit(e) { this.ev.push(e); }
  floor(x, z, y, m) { return floorAt(this.W, x, z, y, m); }
  near(x, z, r, f = () => true) { return this.alive.filter(p => Math.hypot(p.x - x, p.z - z) < r && f(p)); }
  // толчок: dir (x,z), сила в м/с, вверх. Растёт от накопленных синяков, by чей удар
  knock(p, x, z, pow, up = 4, by = 0, dmg = 0, raw = false) {
    if (p.out || p.prot > 0 || this.phase !== 'play') return false;
    const l = Math.hypot(x, z) || 1, c = CH[p.ch]; if (!raw) pow *= (1 + p.dmg / 75) / (c.wt * (p.big ? 2.4 : 1));
    pow = Math.min(34, pow); p.dmg = Math.min(250, p.dmg + dmg * (p.buff > 0 && c.sk.def ? c.sk.def : 1));
    p.vx = x / l * pow; p.vz = z / l * pow; p.vy = Math.max(p.vy, up * Math.min(1.5, 0.8 + pow / 30)); p.gr = false; p.coy = 0; p.kt = Math.min(1.1, 0.12 + pow / 32); p.sit = 0;
    if (p.act !== ACT.STUN) { p.act = ACT.HURT; p.at = 0; } p.spin = 0; this._letGo(p); if (p.held) { const h = this.players.get(p.held); this._letGo(h); }
    if (by && by !== p.id) { p.by = by; p.byT = 5; } return true;
  }
  stun(p, s) { if (p.out || p.prot > 0 || p.si > 0) return; p.act = ACT.STUN; p.at = 0; p.sd = s; p.si = s + 1; p.sit = 0; this._letGo(p); }
  out(p, why = 'fall') { // выбыл из раунда
    if (p.out) return; this._letGo(p); if (p.held) this._letGo(this.players.get(p.held));
    p.out = true; p.sit = 0; this.order.push(p); p.gx = num(p.x, -14, 14); p.gz = num(p.z, -14, 14); const a = p.byT > 0 ? this.players.get(p.by) : null; if (a && a !== p) { a.kills = (a.kills || 0) + 1; }
    this.ev.push({ e: 'out', id: p.id, by: a ? a.id : 0, why, x: R2(p.x), y: R2(p.y), z: R2(p.z) }); this.rv++;
  }
  respawn(p, x, z, y = 6) { this._letGo(p); if (p.held) this._letGo(this.players.get(p.held)); const s = x === undefined ? this._spot() : { x, z }; Object.assign(p, newBody(s.x, y, s.z)); p.gr = false; p.prot = 1.5; p.dmg = 0; p.byT = 0; this.ev.push({ e: 'spawn', id: p.id }); }
  boom(x, y, z, r, pow, dmg, by = 0, k = 'boom') { this.ev.push({ e: 'boom', x: R2(x), y: R2(y), z: R2(z), r, k }); for (const p of this.alive) { const d = Math.hypot(p.x - x, p.z - z); if (d < r + 0.4 && Math.abs(p.y - y) < r + 1) this.knock(p, p.x - x || this.rnd() - 0.5, p.z - z || this.rnd() - 0.5, pow * (1 - d / r * 0.45), 6, by, dmg); } }
  _spot() { const c = []; for (const b of this.W.plats.values()) if (b.on !== false && !b.ghost && !b.wall && !b.nospawn && b.hw > 0.7 && b.hd > 0.7) c.push(b); let best = { x: 0, z: 0 }, bd = -1; for (let i = 0; i < 24 && c.length; i++) { const b = c[Math.floor(this.rnd() * c.length)], x = b.x + (this.rnd() * 2 - 1) * (b.hw - 0.6), z = b.z + (this.rnd() * 2 - 1) * (b.hd - 0.6); let d = 9; for (const p of this.alive) d = Math.min(d, Math.hypot(p.x - x, p.z - z)); if (d > bd) (bd = d), (best = { x, z }); } return best; }
  // ===== раунды
  _bots() {
    const all = [...this.players.values()], hum = all.filter(p => !p.bot).length, bots = all.filter(p => p.bot), want = this.o.bots && hum ? Math.max(0, this.o.fill - hum) : 0;
    while (bots.length > want) this.players.delete(bots.pop().id);
    while (bots.length < want) { const used = new Set([...this.players.values()].flatMap(p => [p.ch, p.name])), cs = CH.map((_, i) => i).filter(i => !used.has(i)), ns = BN.filter(n => !used.has('бот ' + n)); const id = this.nid++; const ch = cs[Math.floor(this.rnd() * cs.length)] ?? 0; const p = { id, name: 'бот ' + (ns[Math.floor(this.rnd() * ns.length)] || id), ch, nch: ch, bot: true, uid: '', tot: 0, sc: 0, out: true, dmg: 0, q: [], last: { x: 0, z: 0, b: 0, f: 0 }, lb: 0, ack: 0, cd: 0, prot: 0, buff: 0, slow: 0, inv: 0, spin: 0, carry: 0, item: 0, by: 0, byT: 0, say: 0, chat: 0, vt: 0, gc: 0, combo: 0, ai: { t: 0, lvl: 0.35 + this.rnd() * 0.5 }, gx: 0, gz: 6, tom: 0, ...newBody() }; this.players.set(id, p); bots.push(p); }
    this.rv++;
  }
  _newMatch() { this.rn = 0; for (const p of this.players.values()) p.tot = 0; this._nextRound(); }
  _nextRound(force) {
    this._bots(); this.rn++;
    if (!this.bag.length && !this.seen && this.modes.length > 5) { this.seen = 1; const e = ['floor', 'truck', 'money', 'chairs', 'soup'], q = this.modes.filter(m => e.includes(m.id)); for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; } this.bag = q; } // первый матч: самые понятные режимы
    if (!this.bag.length) { this.bag = this.modes.slice(); for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; } if (this.mode && this.bag[0].id === this.mode.id && this.bag.length > 1) this.bag.push(this.bag.shift()); }
    let i = this.bag.findIndex(m => (m.min || 1) <= this.players.size); if (i < 0) i = 0;
    this.mode = force || this.bag.splice(i, 1)[0]; this.objs.clear(); this.W = world(); this.d = {}; this.order = []; this.res = null; this.t = 0; this.phase = 'intro'; this.pt = T_INTRO; this.left = this.mode.time; this.ended = false; this.changed = []; this.W.frozen = true;
    this.mode.setup(this);
    for (const p of this.players.values()) this._place(p);
    this.mode.placed?.(this);
    this.ev.push({ e: 'mode', ...this._modeMsg() }); this.rv++;
  }
  _place(p, late) { p.ch = p.nch; const s = this.mode.spawn?.(this, p) || this._spot(), y = s.y ?? this.floor(s.x, s.z) ?? 0; Object.assign(p, newBody(s.x, y, s.z), { out: false, dmg: 0, sc: 0, cd: 1, prot: 0, buff: 0, slow: 0, inv: 0, spin: 0, carry: 0, item: 0, by: 0, byT: 0, si: 0, kills: 0, yaw: Math.atan2(-s.x, -s.z), hits: null }); if (late) this.rv++; }
  _modeMsg() { const m = this.mode; return { id: m.id, title: m.title, likes: m.likes || 0, rule: m.rule, time: m.time, n: this.rn, of: ROUNDS, pl: [...this.W.plats.values()].map(b => this._pl(b)), w: this._w(), info: m.info?.(this) || null }; }
  _pl(b) { return { id: b.id, x: R2(b.x), y: R2(b.y), z: R2(b.z), hw: b.hw, hh: b.hh, hd: b.hd, on: b.on !== false, st: b.st, wob: b.wob ? 1 : 0, col: b.col, wall: b.wall ? 1 : 0, ghost: b.ghost ? 1 : 0, bounce: b.bounce, ry: b.ry }; }
  _w() { const w = this.W; return [R2(w.wind.x), R2(w.wind.z), w.slip, w.speed, w.grav]; }
  end() { this.ended = true; } // режим может закончить раунд сам
  _finish() {
    const live = this.alive; let rank = this.mode.rank?.(this);
    if (!rank) { rank = [live, ...this.order.slice().reverse().map(p => [p])]; } // места: группы игроков от первого
    const flat = [], P = [5, 3, 2, 1]; let place = 0;
    for (const g of rank) { const gs = (Array.isArray(g) ? g : [g]).filter(p => p && this.players.has(p.id)); if (!gs.length) continue; const pts = gs.length > 5 && place === 0 ? 3 : P[place] || 0; for (const p of gs) { p.tot += pts; flat.push([p.id, pts, place + 1]); } place += gs.length; }
    this.res = flat; this.phase = 'result'; this.pt = T_RESULT; this.W.frozen = false; this.ev.push({ e: 'result', r: flat, info: this.mode.result?.(this) || null }); this.rv++;
  }
  step() {
    if (this.idle) { this.ev.length = 0; return false; }
    this.tick++; this.snapDue = this.tick % SNAP_EVERY === 0; this.pt -= DT;
    if (this.phase === 'intro' && this.pt <= 0) { this.phase = 'play'; this.W.frozen = false; this.mode.start?.(this); this.ev.push({ e: 'go' }); }
    else if (this.phase === 'result' && this.pt <= 0) { if (this.rn >= ROUNDS) { this.phase = 'podium'; this.pt = T_PODIUM; this.ev.push({ e: 'podium', top: [...this.players.values()].sort((a, b) => b.tot - a.tot).slice(0, 10).map(p => ({ id: p.id, n: p.name, ch: p.ch, k: p.tot })) }); } else this._nextRound(); }
    else if (this.phase === 'podium' && this.pt <= 0) { this._newMatch(); }
    for (const b of this.W.plats.values()) if (b.mv !== this.tick) b.dx = b.dy = b.dz = 0;
    if (this.phase === 'play') { this.t += DT; this.left = Math.max(0, this.mode.time - this.t); this.mode.step?.(this, DT); }
    for (const p of this.players.values()) this._player(p);
    this._separate(); this._items(); for (const p of this.players.values()) this._carry(p);
    if (this.phase === 'play') {
      const n = this.alive.length;
      if (this.ended || this.left <= 0 || (this.mode.done ? this.mode.done(this) : this.mode.last !== false && n <= 1)) this._finish();
    }
    return true;
  }
  _player(p) {
    let i;
    if (p.bot) i = this._ai(p);
    else if (p.q.length) { i = p.q.shift(); if (p.q.length > 3) { const j = p.q.shift(); j.b |= i.b; i = j; } p.ack = i.q; p.last = i; p.starve = 0; }
    else { p.starve += DT; i = p.starve < 0.3 ? { ...p.last, b: p.last.b & p.lb } : { x: 0, z: 0, f: p.yaw, b: 0 }; }
    const press = i.b & ~p.lb; p.lb = i.b;
    for (const k of ['cd', 'prot', 'buff', 'slow', 'inv', 'spin', 'byT', 'say', 'chat', 'vt', 'gc', 'tom', 'si']) if (p[k] > 0) p[k] -= DT;
    if (p.out) { // хейтер: летает над ареной и кидает помидоры
      const l = Math.hypot(i.x, i.z) || 1; p.gx = num(p.gx + i.x / Math.max(1, l) * 11 * DT, -13, 13); p.gz = num(p.gz + i.z / Math.max(1, l) * 11 * DT, -13, 13); p.x = p.gx; p.z = p.gz; p.y = 8;
      if (press & BTN.ATK && p.tom <= 0 && this.phase === 'play') { p.tom = 1.6; this.obj('tomato', { x: p.gx, y: 8, z: p.gz, vy: -4, own: p.id, tomato: 1 }); } return;
    }
    p.spd = (p.slow > 0 ? 0.6 : 1) * (p.buff > 0 ? CH[p.ch].sk.spd || 1.2 : 1);
    if (p.act) { p.at += DT; const T = p.act === ACT.STUN ? p.sd || 1 : ACTT[p.act].d; if (p.at >= T && !(p.act === ACT.DODGE && !p.gr) && !(p.act === ACT.HURT && p.kt > 0)) { p.act = 0; p.hits = null; } }
    if (p.act === ACT.DODGE && p.gr && p.at > 0.12 && p.at < 0.4) p.at = 0.4;
    const can = this.phase === 'play' && !p.held && !p.kt && p.act !== ACT.STUN && !p.sit, free = can && (!p.act || (p.act <= 3 && p.at > ACTT[p.act].h + 0.08));
    if (press & BTN.ATK) p.ab = 0.2; else if (p.ab > 0) p.ab -= DT;
    if (p.sit && this.mode.canStand !== false && press & BTN.JUMP) p.sit = 0;
    if (p.held && press) { p.esc = (p.esc || 0) + 1; if (p.esc >= 5) { const h = this.players.get(p.held); this._letGo(h); h && this.knock(h, h.x - p.x, h.z - p.z, 5, 3, p.id, 2); p.esc = 0; } }
    if (free && (press & BTN.GRAB) && this.mode.noGrab !== true) this._grab(p);
    else if (free && p.ab > 0) { if (p.carry || p.item) this._throw(p); else { p.act = p.act === 1 ? 2 : p.act === 2 ? 3 : 1; p.at = 0; p.ab = 0; p.hits = new Set(); } }
    else if (free && press & BTN.HEAVY && !p.carry) { p.act = ACT.HEAVY; p.at = 0; p.hits = new Set(); }
    else if (free && press & BTN.SKILL && p.cd <= 0 && this.mode.noSkill !== true) this._skill(p);
    if (p.act && p.hits && p.at >= ACTT[p.act].h) this._strike(p);
    if (p.act === ACT.DODGE && p.at < 0.5) for (const v of this.alive) if (v !== p && !(p.dh === v.id) && Math.hypot(v.x - p.x, v.z - p.z) < 0.95 && Math.abs(v.y - p.y) < 1.2) { p.dh = v.id; if (this.knock(v, p.vx, p.vz, 7, 4, p.id, 6)) this.ev.push({ e: 'hit', a: p.id, v: v.id, d: 6 }); } 
    if (p.act !== ACT.DODGE) p.dh = 0;
    if (p.spin > 0 && this.tick % 6 === 0) for (const v of this.near(p.x, p.z, 2.6, v => v !== p && Math.abs(v.y - p.y) < 1.5)) if (this.knock(v, v.x - p.x, v.z - p.z, 9, 4, p.id, 6)) this.ev.push({ e: 'hit', a: p.id, v: v.id, d: 6 });
    stepMove(p, { x: i.x, z: i.z, b: press & BTN.JUMP }, DT, this.W);
    if (p.jumped) { p.jumped = 0; this.ev.push({ e: 'jump', id: p.id }); } if (p.dove) { p.dove = 0; this.ev.push({ e: 'dive', id: p.id }); } if (p.land) { p.land = 0; }
    if (p.y < (this.mode?.killY ?? KILL_Y)) { if (this.phase === 'play' && this.mode.fall) this.mode.fall(this, p); else if (this.phase === 'play') this.out(p); else this.respawn(p); }
  }
  _strike(p) {
    const hv = p.act === ACT.HEAVY, rng = hv ? 2.3 : p.act === 3 ? 2 : 1.85, c = CH[p.ch], big = p.big ? 1.8 : 1; if (p.at > ACTT[p.act].h + 0.1) { p.hits = null; return; }
    for (const v of this.alive) {
      if (v === p || p.hits?.has(v.id) || v.held === p.id) continue; const x = v.x - p.x, z = v.z - p.z, d = Math.hypot(x, z); if (d > rng * big + rad(v) - 0.45 || Math.abs(v.y - p.y) > 1.5 * big || Math.abs(wrap(Math.atan2(x, z) - p.yaw)) > (d < 0.9 ? 2 : 1.05)) continue;
      p.hits.add(v.id); const pw = (hv ? 15 : p.act === 3 ? 10 : 5.2) * (p.buff > 0 ? c.sk.dmg || 1.3 : 1) * big * (0.85 + c.wt * 0.18), dm = hv ? 18 : p.act === 3 ? 10 : 6;
      if (this.knock(v, Math.sin(p.yaw) + x / (d || 1), Math.cos(p.yaw) + z / (d || 1), pw, hv ? 7 : p.act === 3 ? 5.5 : 2.6, p.id, dm)) { this.ev.push({ e: 'hit', a: p.id, v: v.id, d: dm, h: hv || p.act === 3 ? 1 : 0 }); this.mode.hit?.(this, p, v, { heavy: hv, dmg: dm }); }
    }
    this.mode.strike?.(this, p, rng);
  }
  _grab(p) {
    if (p.carry || p.item) return this._throw(p); if (p.gc > 0) return; p.gc = 0.5; let best = null, bd = 1.7;
    for (const o of this.objs.values()) if (o.grab && !o.held) { const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < bd && Math.abs(o.y - p.y) < 1.5) (bd = d), (best = o); }
    if (best) { p.item = best.id; best.held = p.id; best.vx = best.vy = best.vz = 0; this.ev.push({ e: 'grab', id: p.id }); return; }
    for (const v of this.alive) if (v !== p && !v.held && !v.carry && !v.big && v.prot <= 0) { const x = v.x - p.x, z = v.z - p.z, d = Math.hypot(x, z); if (d < bd && Math.abs(v.y - p.y) < 1 && Math.abs(wrap(Math.atan2(x, z) - p.yaw)) < 1.1) (bd = d), (best = v); }
    if (best) { p.carry = best.id; best.held = p.id; best.esc = 0; best.sit = 0; best.act = 0; best.spin = 0; this._letGo(best); p.ct = 0; this.ev.push({ e: 'grab', id: p.id, v: best.id }); }
    else { p.act = ACT.THROW; p.at = 0; p.hits = null; }
  }
  _throw(p) {
    p.act = ACT.THROW; p.at = 0; p.hits = null; p.ab = 0; const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
    if (p.carry) { const v = this.players.get(p.carry); this._letGo(p); if (v) { v.prot = 0; this.knock(v, s, c, 13, 6.5, p.id, 8); this.ev.push({ e: 'throw', id: p.id, v: v.id }); } }
    else if (p.item) { const o = this.objs.get(p.item); p.item = 0; if (o) { o.held = 0; o.x = p.x + s * 0.9; o.z = p.z + c * 0.9; o.y = p.y + 1.3; o.vx = s * 15 + p.vx * 0.4; o.vz = c * 15 + p.vz * 0.4; o.vy = 4; o.own = p.id; o.live = 1; o.t = 0; this.ev.push({ e: 'throw', id: p.id }); } }
  }
  _letGo(p) { if (!p) return; if (p.carry) { const v = this.players.get(p.carry); p.carry = 0; if (v) { v.held = 0; v.gr = false; v.prot = Math.max(v.prot, 0.25); } } if (p.item) { const o = this.objs.get(p.item); p.item = 0; if (o) { o.held = 0; o.vy = 3; } } }
  _carry(p) {
    if (p.carry) { const v = this.players.get(p.carry); if (!v || v.out) { p.carry = 0; return; } p.ct += DT; const h = tall(p) + 0.25; v.x = p.x; v.z = p.z; v.y = p.y + h; v.yaw = p.yaw; v.vx = p.vx; v.vz = p.vz; v.vy = 0; if (p.ct > 3) this._throw(p); }
    if (p.item) { const o = this.objs.get(p.item); if (!o) p.item = 0; else { o.x = p.x; o.z = p.z; o.y = p.y + tall(p) + 0.3; o.yaw = p.yaw; } }
  }
  _skill(p) {
    const k = CH[p.ch].sk, s = Math.sin(p.yaw), c = Math.cos(p.yaw); p.cd = Math.max(8, k.cd * 1.15); p.act = ACT.SKILL; p.at = 0; p.hits = null; this.ev.push({ e: 'skill', id: p.id, k: k.kind });
    const each = (r, f) => { for (const v of this.near(p.x, p.z, r, v => v !== p && Math.abs(v.y - p.y) < 2)) f(v, v.x - p.x, v.z - p.z); }, hit = (v, x, z, pw, up, d) => { if (this.knock(v, x, z, pw, up, p.id, d)) { this.ev.push({ e: 'hit', a: p.id, v: v.id, d, h: 1 }); this.mode.hit?.(this, p, v, { heavy: true, dmg: d, skill: 1 }); } };
    if (k.kind === 'dash') { p.act = ACT.DODGE; p.dv = 1; p.vx = s * 15; p.vz = c * 15; p.vy = 3.4; p.gr = false; p.dh = 0; }
    else if (k.kind === 'slam') { p.vy = 5; p.gr = false; each(k.r + 0.6, (v, x, z) => hit(v, x, z, 13, 8, 14)); }
    else if (k.kind === 'yell') each(k.r, (v, x, z) => { if (k.arc >= 3 || Math.abs(wrap(Math.atan2(x, z) - p.yaw)) < k.arc) { hit(v, x, z, k.kb ? 9 : 3, 4, 8); if (k.slow) v.slow = k.slow; else if (k.stun) this.stun(v, Math.min(1.1, k.stun)); } });
    else if (k.kind === 'shot') { const q = { ...SHOT, ...k }; for (let j = 0; j < q.n2; j++) { const a = p.yaw + (q.n2 > 1 ? (j / (q.n2 - 1) - 0.5) * q.spread * 2 : 0); this.obj('shot', { sub: q.proj, x: p.x + Math.sin(a), y: p.y + 0.9, z: p.z + Math.cos(a), yaw: a, vx: Math.sin(a) * q.spd, vz: Math.cos(a) * q.spd, own: p.id, shot: 1, pow: q.proj === 'truck' ? 19 : q.n2 > 5 ? 5 : 9, r: q.r, life: q.rng / q.spd }); } }
    else if (k.kind === 'heal') { p.dmg = 0; p.slow = 0; p.prot = 1; }
    else if (k.kind === 'buff') p.buff = k.dur; else if (k.kind === 'spin') p.spin = k.dur; else if (k.kind === 'invis') { p.inv = k.dur; p.buff = 1; }
    else if (k.kind === 'trap') this.obj('trap', { x: p.x - s * 0.9, y: p.y, z: p.z - c * 0.9, own: p.id, trap: 1, life: 15 });
    else if (k.kind === 'blink') { let b = null, bd = 9; each(9, (v, x, z) => { const d = Math.hypot(x, z); if (d < bd) (bd = d), (b = v); }); if (b) { const x = b.x - Math.sin(b.yaw) * 1.1, z = b.z - Math.cos(b.yaw) * 1.1; if (this.floor(x, z, b.y + 0.5) !== null) { p.x = x; p.z = z; p.y = b.y; p.vx = p.vz = 0; } p.yaw = Math.atan2(b.x - p.x, b.z - p.z); hit(b, b.x - p.x, b.z - p.z, 10, 5, 10); } }
    else if (k.kind === 'pull') { let b = null, bd = k.rng; each(k.rng, (v, x, z) => { const d = Math.hypot(x, z); if (d < bd && Math.abs(wrap(Math.atan2(x, z) - p.yaw)) < 0.9) (bd = d), (b = v); }); if (b) { hit(b, p.x - b.x, p.z - b.z, 4 + bd * 1.3, 4, 6); b.slow = 1; } }
  }
  _separate() { const L = this.alive.filter(p => !p.held); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j], x = b.x - a.x, z = b.z - a.z, r = rad(a) + rad(b), d = Math.hypot(x, z); if (d >= r || Math.abs(a.y - b.y) > 1.3) continue; const nx = d > 1e-4 ? x / d : 1, nz = d > 1e-4 ? z / d : 0, o = (r - d) * 0.5; if (!a.sit) { a.x -= nx * o; a.z -= nz * o; } if (!b.sit) { b.x += nx * o; b.z += nz * o; }
    if (a.ball && b.ball) { const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz; if (rv < -1) { const e = Math.min(20, -rv * 1.25 + 2), wa = CH[a.ch].wt, wb = CH[b.ch].wt, t = wa + wb; a.vx -= nx * e * wb / t * 1.3; a.vz -= nz * e * wb / t * 1.3; b.vx += nx * e * wa / t * 1.3; b.vz += nz * e * wa / t * 1.3; a.by = b.id; b.by = a.id; a.byT = b.byT = 4; this.ev.push({ e: 'bump', a: a.id, b: b.id, p: R2(-rv) }); } } } }
  _items() {
    for (const o of [...this.objs.values()]) {
      o.t += DT; if (o.life && o.t > o.life) { this.kill(o); continue; } if (o.held) continue;
      if (o.shot) { o.x += o.vx * DT; o.z += o.vz * DT; let b = 0; for (const v of this.alive) if (v.id !== o.own && !o.hs?.has(v.id) && Math.hypot(v.x - o.x, v.z - o.z) < o.r + 0.5 && Math.abs(v.y + 0.7 - o.y) < 1.4) { (o.hs ||= new Set()).add(v.id); if (this.knock(v, o.vx, o.vz, o.pow, 5, o.own, 8)) this.ev.push({ e: 'hit', a: o.own, v: v.id, d: 8, h: 1 }); b = 1; } if (b && o.sub !== 'truck') this.kill(o); continue; }
      if (o.trap) { if (o.t > 0.8) for (const v of this.alive) if (v.id !== o.own && v.gr && Math.hypot(v.x - o.x, v.z - o.z) < 0.9 && Math.abs(v.y - o.y) < 0.6) { this.stun(v, 1.3); v.dmg += 15; v.by = o.own; v.byT = 5; this.ev.push({ e: 'trap', x: R2(o.x), y: R2(o.y), z: R2(o.z) }); this.kill(o); break; } continue; }
      if (!o.phys && !o.tomato && !o.live) continue; // остальные двигает режим
      o.vy -= GRAVO * DT; o.x += o.vx * DT; o.y += o.vy * DT; o.z += o.vz * DT;
      if (o.live || o.tomato) for (const v of this.alive) if (v.id !== o.own && Math.hypot(v.x - o.x, v.z - o.z) < 0.85 && o.y > v.y - 0.3 && o.y < v.y + 1.9) { if (this.knock(v, o.vx || this.rnd() - 0.5, o.vz || this.rnd() - 0.5, o.tomato ? 4 : 11, 4, o.own, o.tomato ? 3 : 10)) this.ev.push({ e: 'hit', a: o.own, v: v.id, d: 5 }); o.live = 0; o.vx *= -0.2; o.vz *= -0.2; if (o.tomato) { v.slow = 1.2; this.ev.push({ e: 'splat', x: R2(o.x), y: R2(o.y), z: R2(o.z) }); this.kill(o); } break; }
      const f = this.floor(o.x, o.z, o.y + 0.6); if (f !== null && o.y < f + 0.02 && o.vy <= 0) { if (o.tomato) { this.ev.push({ e: 'splat', x: R2(o.x), y: R2(f), z: R2(o.z) }); this.kill(o); continue; } o.y = f; if (o.vy < -5) o.vy *= -0.3; else { o.vy = 0; o.live = 0; } o.vx *= 0.7; o.vz *= 0.7; }
      if (o.y < KILL_Y) { if (this.mode?.lost) this.mode.lost(this, o); if (this.objs.has(o.id) && o.y < KILL_Y) this.kill(o); }
    }
  }
  // ===== бот: режим говорит, куда и что делать, ядро бежит, прыгает и дерётся
  _ai(p) {
    const a = p.ai, I = { x: 0, z: 0, f: p.yaw, b: 0 }; if (p.out) { a.t -= DT; if (a.t < 0) { a.t = 1 + this.rnd() * 3; a.w = this.alive[Math.floor(this.rnd() * this.alive.length)]?.id; } const v = this.players.get(a.w); if (v && !v.out) { const x = v.x - p.gx, z = v.z - p.gz, d = Math.hypot(x, z); if (d > 0.7) { I.x = x / d; I.z = z / d; } else if (this.rnd() < 0.003) I.b = BTN.ATK; } return I; }
    if (this.phase !== 'play') return I;
    if (p.held) { if (this.rnd() < 0.12 + a.lvl * 0.15 && !(p.lb & 1)) I.b = 1; return I; }
    a.t -= DT; if (a.t <= 0 || !a.g) { a.t = 0.15 + this.rnd() * 0.35; a.g = this.mode.bot?.(this, p) || {}; a.wob = (this.rnd() - 0.5) * (1.2 - a.lvl); }
    const g = a.g; let foe = g.foe && !g.foe.out ? g.foe : null, tx = g.x, tz = g.z;
    if (!foe && g.fight !== false) { let bd = g.fight || 3; for (const v of this.alive) if (v !== p && !v.held && v.inv <= 0) { const d = Math.hypot(v.x - p.x, v.z - p.z); if (d < bd && Math.abs(v.y - p.y) < 1.3) (bd = d), (foe = v); } }
    if (foe && (tx === undefined || g.chase)) (tx = foe.x), (tz = foe.z);
    if (tx === undefined) { if (!a.rx || this.rnd() < 0.01) { const s = this._spot(); a.rx = s.x; a.rz = s.z; } tx = a.rx; tz = a.rz; }
    let x = tx - p.x, z = tz - p.z, d = Math.hypot(x, z); const stop = g.stop ?? 0.4;
    if (d > stop) { const w = Math.atan2(x, z) + a.wob * 0.5; I.x = Math.sin(w); I.z = Math.cos(w); }
    // край: впереди пусто, прыгаем, если там есть куда, иначе вдоль края
    if (p.gr && (I.x || I.z) && !g.brave) { const f = (k, q = 0) => { const w = Math.atan2(I.x, I.z) + q; return this.floor(p.x + Math.sin(w) * k, p.z + Math.cos(w) * k, p.y + 1.9); }; const h = f(1.1);
      if (h === null) { let ok = 0; for (const k of [2.4, 3.2, 4, 4.8]) if (f(k) !== null) { ok = k; break; } if (ok) { I.b |= BTN.JUMP; a.dive = ok > 3.6; } else { let q = 0; for (const t of [0.7, -0.7, 1.4, -1.4, 2.2, -2.2, 3.1]) if (f(1.3, t) !== null) { q = t; break; } const w = Math.atan2(I.x, I.z) + q; I.x = Math.sin(w); I.z = Math.cos(w); } }
      else if (h > p.y + 0.4) I.b |= BTN.JUMP; }
    else if (!p.gr && a.dive && p.vy < 1 && !(p.lb & BTN.JUMP)) { I.b |= BTN.JUMP; a.dive = false; }
    if (!p.gr && !(I.b & BTN.JUMP) && this.floor(p.x, p.z) === null && p.vy < 0 && !p.dv && this.rnd() < a.lvl * 0.3 && !(p.lb & BTN.JUMP)) { const s = this._spot(); const w = Math.atan2(s.x - p.x, s.z - p.z); I.x = Math.sin(w); I.z = Math.cos(w); I.b |= BTN.JUMP; }
    if (g.jump && p.gr && !(p.lb & BTN.JUMP)) I.b |= BTN.JUMP; if (g.b && !(p.lb & g.b)) I.b |= g.b;
    if (foe) { const fx = foe.x - p.x, fz = foe.z - p.z, fd = Math.hypot(fx, fz); if (fd < 1.8 && !p.act && !(p.lb & 51)) { const r = this.rnd(), k = 0.05 + a.lvl * 0.1; if (r < k) { I.x = fx / (fd || 1); I.z = fz / (fd || 1); const m = this.rnd(); if (Math.abs(wrap(Math.atan2(fx, fz) - p.yaw)) < 0.9) I.b |= p.carry || p.item ? BTN.ATK : m < 0.62 ? BTN.ATK : m < 0.8 ? BTN.HEAVY : m < 0.93 ? BTN.GRAB : BTN.SKILL; } } }
    if (p.carry && !(p.lb & 33)) { const e = this.floor(p.x + Math.sin(p.yaw) * 4, p.z + Math.cos(p.yaw) * 4) === null; if (e || p.ct > 1.6) I.b |= BTN.ATK; }
    if (this.rnd() < 0.0002) this.say(p.id, Math.floor(this.rnd() * 8));
    return I;
  }
  // ===== сеть
  roster() { return [...this.players.values()].map(p => ({ id: p.id, n: p.name, ch: p.ch, k: p.tot, sc: R2(p.sc), o: p.out ? 1 : 0, b: p.bot ? 1 : 0, v: p.ver ? 1 : 0 })); }
  hello(id) { return { t: 'hi', id, ro: this.roster(), mode: this.mode ? this._modeMsg() : null, ph: this._ph(), res: this.res }; }
  _ph() { return [this.phase, R2(Math.max(0, this.phase === 'play' ? this.left : this.pt)), this.rn, ROUNDS]; }
  _flags(p) { return (p.prot > 0 ? 2 : 0) | (p.inv > 0 ? 4 : 0) | (p.buff > 0 ? 8 : 0) | (p.slow > 0 ? 16 : 0) | (p.bot ? 32 : 0) | (p.vt > 0 ? 64 : 0) | (p.spin > 0 ? 128 : 0) | (p.out ? 256 : 0) | (p.gr ? 0 : 512) | (p.carry || p.item ? 1024 : 0) | (p.held ? 2048 : 0) | (p.ball ? 4096 : 0) | (p.big ? 8192 : 0) | (p.sit ? 16384 : 0); }
  _common() {
    if (this._ct === this.tick) return this._cs; const mv = []; for (const b of this.W.plats.values()) if (b.mv !== undefined && this.tick - b.mv < 4) mv.push([b.id, R2(b.x), R2(b.y), R2(b.z)]);
    const o = { p: [...this.players.values()].map(p => [p.id, R2(p.x), R2(p.y), R2(p.z), R2(p.yaw), p.act, Math.round(p.at * 1000), this._flags(p), Math.round(p.dmg)]), o: [...this.objs.values()].map(b => [b.id, b.sub || b.type, R2(b.x), R2(b.y), R2(b.z), R2(b.yaw), b.st]), ph: this._ph(), w: this._w() };
    if (mv.length) o.mv = mv; if (this.mode?.data) o.d = this.mode.data(this);
    this._ct = this.tick; return (this._cs = JSON.stringify(o).slice(1));
  }
  snapshotStr(id) { const p = this.players.get(id); if (!p) return '{}'; const v = [p.cd > 0 ? R2(p.cd) : 0, p.tom > 0 ? R2(p.tom) : 0, p.spd, R2(p.vx), R2(p.vy), R2(p.vz), R2(p.kt), p.gr ? 1 : 0, p.carry || 0, p.item || 0, p.sd || 0, p.dv]; return `{"t":"s","k":${this.tick},"a":${p.ack},"me":${JSON.stringify(v)},` + this._common(); }
  snapshot(id) { return JSON.parse(this.snapshotStr(id)); }
  drain() { if (this.changed.length) { this.ev.push({ e: 'pl', pl: this.changed.map(i => this.W.plats.get(i)).filter(Boolean).map(b => this._pl(b)) }); this.changed = []; } const e = this.ev; this.ev = []; return e; }
  force(id) { const m = this.modes.find(m => m.id === id); if (m) { this.idle = false; this._nextRound(m); } return !!m; } // для проверки
}
const GRAVO = 24;
export function cleanText(s, n) { return Array.from(String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, n).join('').trim(); }
