// Авторитетный бой, 30 Гц. Без зависимостей от node: работает и в браузере (тренировка офлайн).
import { TICK, DT, SNAP_EVERY, BOT_FILL, ROUND, BREAK, RESPAWN, PROTECT, PR, BTN, ACT, ACTT, FL, STAM, PICK, CH } from './const.js';
import { SPAWNS, PICKS, HALF } from './map.js';
import { stepMove, collide, segHit, clear, DODGE_V, DODGE_T } from './move.js';

const PI = Math.PI, TAU = PI * 2;
const wrap = a => { a = (a + PI) % TAU; return (a < 0 ? a + TAU : a) - PI; };
const adiff = (a, b) => Math.abs(wrap(a - b));
const r2 = v => Math.round(v * 100) / 100;
const num = (v, d = 0) => typeof v === 'number' && Number.isFinite(v) ? v : d;
const ZERO = { x: 0, z: 0, f: NaN, b: 0 };
const WALL = 1.5;           // тела выше этого закрывают от удара
const EDGE = BTN.HEAVY | BTN.DODGE | BTN.SKILL | BTN.THROW | BTN.ATK;
const STARVE = Math.round(0.25 * TICK), KEEP = 3, BUDGET = 4;
const IFRAME = 0.25, PERFECT = 0.15, IMM = 1.2, BUFT = 0.3;
const BOT_NAMES = ['Валера', 'Петрович', 'Толян', 'Михалыч', 'Зина', 'Кузьмич', 'Серёга', 'Палыч', 'Витёк', 'Степаныч', 'Люся', 'Геннадий', 'Колян', 'Семёныч', 'Жора', 'Борисыч'];

/** Убирает управляющие, невидимые и bidi-символы. */
export const cleanText = (s, max) => {
  if (typeof s !== 'string') return '';
  s = s.slice(0, max * 8).normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}\p{Cs}\u115F\u1160\u3164\uFFA0\u2800]/gu, ' ').replace(/\p{M}{3,}/gu, '').replace(/\s+/g, ' ').trim();
  return Array.from(s).slice(0, max).join('').trim();
};

// ---------- навигация ботов: сетка 1 м, поиск в ширину ----------
const NN = HALF * 2 + 1, FREE = new Uint8Array(NN * NN);
const cell = (x, z) => Math.max(0, Math.min(NN - 1, Math.round(z) + HALF)) * NN + Math.max(0, Math.min(NN - 1, Math.round(x) + HALF));
for (let j = 1; j < NN - 1; j++) for (let i = 1; i < NN - 1; i++) {
  const x = i - HALF, z = j - HALF;
  FREE[j * NN + i] = segHit(x, z, x + 1e-4, z, PR + 0.1) === 1 ? 1 : 0;
}
const freeCell = (x, z) => {
  const c = cell(x, z);
  if (FREE[c]) return c;
  let best = -1, bd = 1e9;
  for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
    const n = cell(x + dx, z + dz);
    if (!FREE[n]) continue;
    const d = Math.hypot(n % NN - HALF - x, (n / NN | 0) - HALF - z);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
};
const par = new Int32Array(NN * NN), que = new Int32Array(NN * NN), DIR = [1, -1, NN, -NN, NN + 1, NN - 1, -NN + 1, -NN - 1];
export function findPath(x1, z1, x2, z2) {
  const s = freeCell(x1, z1), g = freeCell(x2, z2);
  if (s < 0 || g < 0) return null;
  par.fill(-1); par[g] = g; que[0] = g;
  for (let h = 0, t = 1; h < t && par[s] < 0; h++) {
    const c = que[h];
    for (let k = 0; k < 8; k++) {
      const n = c + DIR[k];
      if (!FREE[n] || par[n] >= 0) continue;
      if (k > 3 && !(FREE[c + (k < 6 ? NN : -NN)] && FREE[c + (k % 2 ? -1 : 1)])) continue;
      par[n] = c; que[t++] = n;
    }
  }
  if (par[s] < 0) return null;
  const out = [];
  for (let c = s; ; c = par[c]) { out.push([c % NN - HALF, (c / NN | 0) - HALF]); if (c === g) break; }
  return out;
}

export class Sim {
  /** o.bots: добирать ботов; o.rnd: генератор 0..1; o.always: считать и без людей; o.fill: сколько бойцов добирать */
  constructor(o = {}) {
    this.calm = !!(arguments[0] || {}).calm;
    this.o = { bots: true, fill: BOT_FILL, ...o };
    this.rnd = o.rnd || Math.random;
    this.players = new Map(); this.shots = []; this.traps = []; this.ev = [];
    this.tick = 0; this.nid = 1; this.sid = 1; this.idle = 0;
    this.rv = 0;       // версия ростера: растёт при любом изменении
    this.round = { n: 1, left: ROUND, brk: 0 };
    this.pk = PICKS.map(() => 0); // сколько секунд до появления, 0 = лежит
    this.stat = { last: 0 };
    this._fill();
  }
  get humans() { let n = 0; for (const p of this.players.values()) if (!p.bot) n++; return n; }

  // ---------- состав ----------
  add({ name, ch = 0, bot = false, uid = '', keep = null, ver = 0 } = {}) {
    if (!bot && !this.humans && this.idle > 20 * TICK) this._newRound(1);
    const id = this.nid; this.nid = this.nid % 65535 + 1;
    while (this.players.has(this.nid)) this.nid = this.nid % 65535 + 1;
    ch = Number.isInteger(ch) && CH[ch] ? ch : 0;
    const p = {
      id, name: String(name || 'Гость ' + id), ch, nextCh: ch, bot: !!bot, uid, ver: ver ? 1 : 0, k: 0, d: 0, s: 0,
      x: 0, z: 0, yaw: 0, vx: 0, vz: 0, kx: 0, kz: 0, flags: 0, spd: 1, rush: null, stam: STAM.max, ex: 0, sr: 0, nb: 0,
      hp: 1, act: 0, at: 0, ad: 0, fresh: this.calm && !bot ? 25 : 0,
      q: [], lq: 0, ack: 0, last: ZERO, starve: 0, bud: 0, pb: 0, held: 0,
      sayT: 0, chatT: 0, voiceT: 0, ai: bot ? { t: 0, path: null } : null,
    };
    if (keep) { p.k = keep.k | 0; p.d = keep.d | 0; p.s = keep.s | 0; }
    this.players.set(id, p);
    this._spawn(p); this.rv++;
    if (!bot) { this.idle = 0; this._fill(); }
    return id;
  }
  remove(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.players.delete(id);
    this.shots = this.shots.filter(s => s.o !== id); this.traps = this.traps.filter(t => t.o !== id);
    for (const q of this.players.values()) if (q.ai && q.ai.tgt === id) q.ai.tgt = 0;
    this.rv++;
    if (!p.bot) this._fill();
  }
  _fill() {
    if (!this.o.bots) return;
    const bots = [...this.players.values()].filter(p => p.bot), need = Math.max(0, this.o.fill - this.humans);
    if (bots.length > need) { // уходят мёртвые и слабые по счёту
      bots.sort((a, b) => (b.act === ACT.DEAD) - (a.act === ACT.DEAD) || a.k - b.k);
      for (let i = 0; i < bots.length - need; i++) this.remove(bots[i].id);
    }
    for (let i = bots.length; i < need; i++) {
      const used = new Set(), names = new Set();
      for (const p of this.players.values()) { used.add(p.ch); names.add(p.name); }
      const free = CH.map((_, i) => i).filter(i => !used.has(i)), nm = BOT_NAMES.map(n => 'бот ' + n).filter(n => !names.has(n));
      this.add({ name: this._pick(nm) || 'бот ' + i, ch: this._pick(free) ?? 0, bot: true });
    }
  }
  _pick(a) { return a[Math.floor(this.rnd() * a.length)]; }
  setChar(id, ch) {
    const p = this.players.get(id);
    if (p && Number.isInteger(ch) && CH[ch]) p.nextCh = ch;
  }
  say(id, i) {
    const p = this.players.get(id);
    if (!p || p.sayT > 0 || !Number.isInteger(i) || i < 0 || i > 23) return false;
    p.sayT = 2.5; this.ev.push({ e: 'say', id, i });
    return true;
  }
  chat(id, m) {
    const p = this.players.get(id);
    if (!p || p.chatT > 0 || !(m = cleanText(m, 120))) return false;
    p.chatT = 1; this.ev.push({ e: 'chat', id, m });
    return true;
  }
  voice(id) { const p = this.players.get(id); if (p) p.voiceT = 0.35; }

  // ---------- ввод ----------
  input(id, m) {
    const p = this.players.get(id);
    if (!p || p.bot || !m || typeof m !== 'object') return;
    const q = m.q;
    if (!Number.isSafeInteger(q) || q <= p.lq) return;
    let x = num(m.x), z = num(m.z);
    x = Math.max(-1, Math.min(1, x)); z = Math.max(-1, Math.min(1, z));
    const l = Math.hypot(x, z);
    if (l > 1) { x /= l; z /= l; }
    p.lq = q;
    if (p.fresh > 0 && (x || z || m.b)) p.fresh = 0;
    p.q.push({ q, x, z, f: Number.isFinite(m.f) ? wrap(m.f % TAU) : p.last.f, b: num(m.b) & 127 });
    if (p.q.length > 30) this._take(p);
  }
  _take(p) { const i = p.q.shift(); p.ack = i.q; this._press(p, i.b & ~p.pb & EDGE); p.pb = i.b; p.held = i.b; p.last = i; return i; }
  _press(p, b) { if (b) { p.bb = b; p.bt = BUFT; } }
  _inputs(p) {
    p.bud = Math.min(BUDGET, p.bud + 1);
    if (p.q.length) {
      p.starve = 0;
      let n = p.q.length > KEEP ? 2 : 1;
      while (n-- > 0 && p.q.length && p.bud >= 1) { stepMove(p, this._take(p), DT); p.bud--; }
      // клиент шлёт больше, чем прошло тиков сервера: лишнее движение не засчитываем
      while (p.q.length > KEEP && p.bud < 1) this._take(p);
      return;
    }
    p.starve++;
    if (p.starve <= STARVE) { stepMove(p, { x: p.last.x, z: p.last.z, f: p.last.f, b: p.last.b & (BTN.BLOCK | BTN.SPRINT) }, DT); p.bud--; }
    else { p.held = 0; stepMove(p, ZERO, DT); }
  }

  // ---------- шаг ----------
  step() {
    if (!this.o.always && !this.humans) { this.idle++; return false; }
    this.tick++;
    const all = this.players;
    for (const p of all.values()) {
      if (p.fresh > 0) { p.fresh -= DT; p.prot = PROTECT; } // новичок читает подсказку: не бить, пока не нажал что-нибудь
      for (const k of ['cd', 'thr', 'prot', 'imm', 'nb', 'slowT', 'buffT', 'refT', 'chaiT', 'invT', 'sayT', 'chatT', 'voiceT', 'bt', 'cw', 'pbT']) if (p[k] > 0) p[k] = Math.max(0, p[k] - DT);
      p.dt += DT; p.ht += DT;
      if (p.act === ACT.DEAD) {
        p.at += DT;
        if (p.q.length) { while (p.q.length) this._take(p); p.bt = 0; }
        if (p.at >= RESPAWN - 1e-6) this._spawn(p);
        continue;
      }
      p.spd = (p.slowT > 0 ? 0.55 : 1) * (p.buffT > 0 ? p.bspd : 1) * (p.chaiT > 0 ? PICK.chai.spd : 1);
      const was = p.flags & FL.BLOCK;
      if (p.bot) stepMove(p, this._bot(p), DT); else this._inputs(p);
      if (p.flags & FL.BLOCK) { if (!was) { p.blk = 0; p.perf = !(p.pbT > 0); } else p.blk += DT; } else if (was) p.pbT = 0.4;
      if (p.dt > 6 && p.hp < p.max) p.hp = Math.min(p.max, p.hp + 4 * DT);
    }
    for (const p of all.values()) if (p.act !== ACT.DEAD) this._act(p);
    this._shots(); this._traps(); this._separate(); this._picks(); this._clock();
    return true;
  }
  _clock() {
    const r = this.round;
    r.left -= DT;
    if (r.left > 0) return;
    if (!r.brk) {
      r.brk = 1; r.left = BREAK; this.shots.length = 0; this.traps.length = 0;
      const top = [...this.players.values()].sort((a, b) => b.k - a.k || a.d - b.d).slice(0, 10).map(p => ({ id: p.id, n: p.name, ch: p.ch, k: p.k }));
      this.ev.push({ e: 'end', top });
    } else this._newRound(r.n + 1);
  }
  _newRound(n) {
    this.round = { n, left: ROUND, brk: 0 };
    this.shots.length = 0; this.traps.length = 0; this.pk.fill(0);
    for (const p of this.players.values()) { p.k = p.d = p.s = 0; p.act = ACT.DEAD; }
    this.ev.push({ e: 'round', n });
    for (let i = 0; i < PICKS.length; i++) this.ev.push({ e: 'pkon', i });
    for (const p of this.players.values()) this._spawn(p);
    this.rv++;
  }
  _spawn(p) {
    let best = null, bs = -1;
    for (const [x, z] of SPAWNS) {
      let d = 60;
      for (const q of this.players.values()) if (q !== p && q.act !== ACT.DEAD) d = Math.min(d, Math.hypot(q.x - x, q.z - z));
      d += this.rnd() * 2;
      if (d > bs) { bs = d; best = [x, z]; }
    }
    if (p.ch !== p.nextCh) { p.ch = p.nextCh; this.rv++; }
    const c = CH[p.ch];
    Object.assign(p, {
      x: best[0], z: best[1], yaw: Math.atan2(-best[0], -best[1]), vx: 0, vz: 0, kx: 0, kz: 0, rush: null, flags: 0, spd: 1,
      hp: c.hp, max: c.hp, stam: STAM.max, ex: 0, sr: 0, nb: 0, act: ACT.IDLE, at: 0, ad: 0, done: 0,
      cd: 0, thr: 0, prot: PROTECT, imm: 0, slowT: 0, buffT: 0, bspd: 1, bdmg: 1, bdef: 1, refT: 0, chaiT: 0, invT: 0, invD: 1,
      spinT: 0, spinN: 0, bb: 0, bt: 0, combo: 0, cw: 0, blk: 0, perf: 0, pbT: 0, dt: 0, ht: 9, hn: 0, hits: null,
    });
    collide(p);
    if (p.ai) p.ai = { t: 0, path: null, tgt: 0 };
    this.ev.push({ e: 'spawn', id: p.id });
  }

  // ---------- действия ----------
  _set(p, act, d) { p.act = act; p.at = 0; p.ad = d ?? ACTT[act]?.d ?? 0; p.done = 0; }
  _aim(p, range, cone) { // ближайший видимый враг в конусе
    let best = null, bs = 1e9;
    for (const q of this.players.values()) {
      if (q === p || q.act === ACT.DEAD || q.prot > 0) continue;
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
      if (d > range) continue;
      const a = d < 0.3 ? 0 : adiff(Math.atan2(dx, dz), p.yaw);
      if (a > cone || (q.invT > 0 && d > 3)) continue;
      const s = d + a * 2;
      if (s < bs && clear(p.x, p.z, q.x, q.z, 0, WALL)) { bs = s; best = q; }
    }
    return best;
  }
  _face(p, q) { if (q) p.yaw = Math.atan2(q.x - p.x, q.z - p.z); }
  _reveal(p) { p.prot = 0; }
  _act(p) {
    if (p.act !== ACT.IDLE) {
      p.at += DT;
      const h = ACTT[p.act]?.h || 0;
      if (p.act === ACT.SKILL) this._skillRun(p, h);
      else if (!p.done && h && p.at >= h - 1e-6) { p.done = 1; if (p.act === ACT.THROW) this._throw(p); else this._melee(p); }
      if (p.at >= p.ad - 1e-6) {
        if (p.act === ACT.STUN) p.imm = IMM;
        if (p.act === ACT.HURT && p.hn >= 3) { p.imm = IMM; p.hn = 0; }
        if (p.act >= ACT.L1 && p.act <= ACT.L3) { p.combo = p.act % 3; p.cw = 0.35; }
        this._set(p, ACT.IDLE, 0);
      }
    }
    const b = p.bt > 0 ? p.bb : 0, i = p.pb;
    // рывком можно прервать концовку удара
    if ((b & BTN.DODGE) && p.stam >= STAM.dodge && !p.rush && (p.act === ACT.IDLE || (p.act <= ACT.HEAVY && p.done))) {
      let { x, z } = p.last; const l = Math.hypot(x, z);
      if (l < 0.2) { x = -Math.sin(p.yaw); z = -Math.cos(p.yaw); } else { x /= l; z /= l; }
      p.stam -= STAM.dodge; p.sr = 0.6; p.bt = 0;
      this._set(p, ACT.DODGE); p.rush = { dx: x, dz: z, v: DODGE_V, t: DODGE_T };
      p.flags &= ~FL.BLOCK;
      return;
    }
    if (p.act !== ACT.IDLE || p.rush) return;
    const c = CH[p.ch];
    if ((b & BTN.SKILL) && !(p.cd > 0)) {
      p.bt = 0; p.cd = c.sk.cd; this._reveal(p); this._set(p, ACT.SKILL); p.hits = new Set(); p.flags &= ~FL.BLOCK;
      const kind = c.sk.kind;
      if (kind === 'dash') this._face(p, this._aim(p, c.sk.dist + 1, 0.45));
      else if (kind === 'shot') this._face(p, this._aim(p, c.sk.rng, 0.35));
      else if (kind === 'yell' || kind === 'pull') this._face(p, this._aim(p, c.sk.r || c.sk.rng, 0.8));
      this.ev.push({ e: 'skill', id: p.id, k: kind });
    } else if ((b & BTN.THROW) && !(p.thr > 0)) {
      p.bt = 0; p.thr = 2.5; this._reveal(p); this._set(p, ACT.THROW); p.flags &= ~FL.BLOCK;
      this._face(p, this._aim(p, 18, 0.35));
    } else if ((b & BTN.HEAVY) && p.stam >= STAM.heavy) {
      p.bt = 0; p.stam -= STAM.heavy; p.sr = 0.6; this._swing(p, ACT.HEAVY);
    } else if ((b & BTN.ATK) || (p.held & BTN.ATK)) {
      p.bt = 0; this._swing(p, (p.cw > 0 ? p.combo : 0) + 1);
    }
  }
  _swing(p, act) {
    this._reveal(p); this._set(p, act); p.flags &= ~FL.BLOCK; p.cw = 0;
    const r = CH[p.ch].rng, q = this._aim(p, r + 1.6, 1);
    this._face(p, q);
    const gap = q ? Math.hypot(q.x - p.x, q.z - p.z) - r * 0.75 : 0.3; // короткий подшаг к цели
    if (gap > 0) { const v = Math.min(gap, 1) * 4.5; p.kx += Math.sin(p.yaw) * v; p.kz += Math.cos(p.yaw) * v; }
  }
  _mul(p) { return (p.buffT > 0 ? p.bdmg : 1) * (p.refT > 0 ? PICK.ref.dmg : 1); }
  _inv(p) { if (p.invT > 0) { p.invT = 0; return p.invD; } return 1; } // удар из невидимости
  _melee(p) {
    const c = CH[p.ch], H = p.act === ACT.HEAVY, L3 = p.act === ACT.L3;
    const dmg = c.dmg * (H ? 2.2 : L3 ? 1.4 : 1) * this._inv(p), arc = H || L3 ? 1.2 : 1;
    this._area(p, c.rng + 0.35, arc, { dmg, kb: H ? 8 : L3 ? 5 : 1.2, heavy: H, big: H || L3, melee: 1 });
  }
  _area(p, r, arc, o) {
    let n = 0;
    for (const q of this.players.values()) {
      if (q === p || q.act === ACT.DEAD || (o.once && o.once.has(q.id))) continue;
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
      if (d > r || (arc < 3.1 && d > 0.5 && adiff(Math.atan2(dx, dz), p.yaw) > arc) || !clear(p.x, p.z, q.x, q.z, 0, WALL)) continue;
      if (p.act === ACT.STUN) break; // поймали на идеальный блок посреди удара
      if (this._hurt(q, p, o)) n++;
      o.once?.add(q.id);
    }
    return n;
  }
  _throw(p) {
    const inv = this._inv(p);
    this._shot(p, p.yaw, { dmg: 9 * inv, spd: 18, r: 0.35, rng: 20, proj: CH[p.ch].proj, kb: 1.5 });
  }
  _shot(p, yaw, o) {
    const dx = Math.sin(yaw), dz = Math.cos(yaw);
    // из рук: чуть впереди, но не сквозь стену
    const f = segHit(p.x, p.z, p.x + dx * 0.6, p.z + dz * 0.6, 0.1, 1) * 0.6;
    this.shots.push({ id: this.sid = this.sid % 1e6 + 1, o: p.id, x: p.x + dx * f, z: p.z + dz * f, dx, dz, yaw, left: o.rng, mul: this._mul(p), pierce: o.r > 1, splash: o.proj === 'gift' && o.boom ? 1.8 : 0, hits: new Set(), ...o });
  }
  _skillRun(p, h) {
    const s = CH[p.ch].sk;
    if (s.kind === 'dash') {
      if (!p.done && p.at >= 0.12) { p.done = 1; p.rush = { dx: Math.sin(p.yaw), dz: Math.cos(p.yaw), v: 22, t: s.dist / 22 }; }
      else if (p.done === 1) {
        this._area(p, 1.35, 3.14, { dmg: s.dmg, kb: s.kb, stun: s.stun, big: 1, once: p.hits, kx: Math.sin(p.yaw), kz: Math.cos(p.yaw) });
        if (!p.rush) p.done = 2;
      }
      return;
    }
    if (p.spinT > 0) {
      p.spinT -= DT; p.spinN -= DT;
      if (p.spinN <= 0) { p.spinN += 0.3; this._area(p, s.r, 3.14, { dmg: s.dmg, kb: 1.5 }); }
      if (p.spinT <= 1e-6) p.spinT = 0;
      return;
    }
    if (p.done || p.at < h - 1e-6) return;
    p.done = 1;
    const sx = Math.sin(p.yaw), cz = Math.cos(p.yaw);
    switch (s.kind) {
      case 'slam': this._area(p, s.r, 3.14, { dmg: s.dmg, kb: s.kb, stun: s.stun, big: 1 }); break;
      case 'yell': this._area(p, s.r, s.arc, { dmg: s.dmg, kb: s.kb, stun: s.stun, slow: s.slow, big: 1 }); break;
      case 'shot': for (let i = 0; i < s.n2; i++) this._shot(p, p.yaw + (s.n2 > 1 ? (i / (s.n2 - 1) - 0.5) * s.spread : 0), { ...s, boom: 1, big: s.dmg > 14 }); break;
      case 'heal': p.hp = Math.min(p.max, p.hp + s.hp); break;
      case 'buff': p.buffT = s.dur; p.bspd = s.spd; p.bdmg = s.dmg; p.bdef = s.def; break;
      case 'invis': p.invT = s.dur; p.invD = s.dmg; break;
      case 'spin': p.spinT = s.dur; p.spinN = 0; p.ad = p.at + s.dur; break;
      case 'trap': {
        const mine = this.traps.filter(t => t.o === p.id);
        if (mine.length >= s.max) this.traps.splice(this.traps.indexOf(mine[0]), 1);
        const t = { id: this.sid = this.sid % 1e6 + 1, o: p.id, x: p.x + sx * 1.1, z: p.z + cz * 1.1, life: s.life, arm: 0.5, s };
        collide(t, 0.3);
        if (!clear(p.x, p.z, t.x, t.z, 0, WALL)) { t.x = p.x; t.z = p.z; }
        this.traps.push(t); break;
      }
      case 'blink': {
        const q = this._aim(p, s.rng, 1.2);
        if (q) {
          const o = { x: q.x - Math.sin(q.yaw) * 1.1, z: q.z - Math.cos(q.yaw) * 1.1 };
          collide(o);
          if (!clear(q.x, q.z, o.x, o.z, 0, 0)) { const d = Math.hypot(q.x - p.x, q.z - p.z) || 1; o.x = q.x - (q.x - p.x) / d; o.z = q.z - (q.z - p.z) / d; collide(o); }
          p.x = o.x; p.z = o.z; p.vx = p.vz = p.kx = p.kz = 0; this._face(p, q);
          this._hurt(q, p, { dmg: s.dmg, kb: 2, stun: s.stun, big: 1, melee: 1 });
        } else p.rush = { dx: sx, dz: cz, v: 60, t: s.rng * 0.6 / 60 };
        break;
      }
      case 'pull': {
        const q = this._aim(p, s.rng, 0.9);
        if (!q || !this._hurt(q, p, { dmg: s.dmg, kb: 0, stun: s.stun, big: 1 }) || q.act === ACT.DEAD) break;
        const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz);
        if (d > 1.4) q.rush = { dx: dx / d, dz: dz / d, v: (d - 1.3) / 0.25, t: 0.25 };
      }
    }
  }

  // ---------- урон ----------
  /** o: dmg, kb, kx/kz направление, stun, slow, heavy, big, melee, mul, sx/sz откуда прилетело. true, если попало мимо блока */
  _hurt(v, a, o) {
    if (this.round.brk || v === a || v.act === ACT.DEAD || v.prot > 0 || (v.act === ACT.DODGE && v.at < IFRAME)) return false;
    let dmg = o.dmg * (o.mul ?? this._mul(a)) * (v.buffT > 0 ? v.bdef : 1);
    if (a.bot && !v.bot) dmg *= 0.65;
    const sx = o.sx ?? a.x, sz = o.sz ?? a.z;
    let dx = v.x - sx, dz = v.z - sz; const l = Math.hypot(dx, dz);
    if (o.kx !== undefined) { dx = o.kx; dz = o.kz; } else if (l > 1e-3) { dx /= l; dz /= l; } else { dx = Math.sin(a.yaw); dz = Math.cos(a.yaw); }
    let blocked = 0, stun = o.stun || 0, kb = o.kb || 0;
    if ((v.flags & FL.BLOCK) && v.act === ACT.IDLE && (l < 0.3 || adiff(Math.atan2(sx - v.x, sz - v.z), v.yaw) < 1.25)) {
      blocked = 1; v.sr = 0.6;
      if (v.perf && v.blk <= PERFECT) {
        this.ev.push({ e: 'hit', a: a.id, v: v.id, d: 0, x: r2(v.x), z: r2(v.z), h: o.big ? 1 : 0, b: 1 });
        if (o.melee) this._stun(a, 0.8);
        return false;
      }
      v.stam -= STAM.block + (o.heavy ? 20 : 0);
      dmg *= o.heavy ? 0.5 : 0.2; kb *= 0.4; stun = 0;
      if (o.heavy || v.stam <= 0) { v.stam = Math.max(0, v.stam); v.nb = 1; v.flags &= ~FL.BLOCK; if (v.stam <= 0) stun = 0.7; else this._flinch(v); }
    }
    dmg = Math.max(1, Math.round(dmg));
    v.hp -= dmg; v.dt = 0;
    v.kx += dx * kb; v.kz += dz * kb;
    const k = Math.hypot(v.kx, v.kz);
    if (k > 14) { v.kx *= 14 / k; v.kz *= 14 / k; }
    this.ev.push({ e: 'hit', a: a.id, v: v.id, d: dmg, x: r2(v.x), z: r2(v.z), h: o.big ? 1 : 0, b: blocked });
    if (v.ai && this.rnd() < 0.6) v.ai.tgt = a.id;
    if (v.hp <= 0) { this._kill(v, a); return true; }
    if (stun) { if (!this._stun(v, stun) && !blocked) this._flinch(v); } else if (!blocked) this._flinch(v);
    if (o.slow && !blocked) v.slowT = o.slow;
    return !blocked;
  }
  _stun(v, t) {
    if (v.imm > 0 || v.act === ACT.DEAD || v.act === ACT.STUN) return false;
    this._set(v, ACT.STUN, t); v.rush = null; v.spinT = 0; v.bt = 0; v.flags &= ~(FL.BLOCK | FL.SPIN);
    return true;
  }
  _flinch(v) { // короткая отдача; скилл не сбивает, больше трёх подряд не держит
    if (v.imm > 0 || v.act === ACT.STUN || v.act === ACT.SKILL || v.act === ACT.DEAD) return;
    v.hn = v.ht > 1.5 ? 1 : v.hn + 1; v.ht = 0;
    this._set(v, ACT.HURT); v.rush = null; v.cw = 0;
  }
  _kill(v, a) {
    v.hp = 0; v.d++; v.s = 0; v.rush = null; v.spinT = 0; v.kx = v.kz = v.vx = v.vz = 0; v.invT = v.buffT = v.refT = v.chaiT = v.slowT = 0; v.flags = 0;
    this._set(v, ACT.DEAD);
    a.k++; a.s++;
    if (a.act !== ACT.DEAD) a.hp = Math.min(a.max, a.hp + 15);
    this.ev.push({ e: 'kill', a: a.id, v: v.id, s: a.s });
    this.rv++;
    if (this.rnd() < 0.35) this.say(a.id, Math.floor(this.rnd() * 8));
  }
  _shots() {
    const keep = [];
    for (const s of this.shots) {
      const a = this.players.get(s.o);
      if (!a) continue;
      let st = Math.min(s.spd * DT, s.left), end = false;
      const f = segHit(s.x, s.z, s.x + s.dx * st, s.z + s.dz * st, Math.min(s.r, 0.25), 1);
      if (f < 1) { st *= f; end = true; }
      const x1 = s.x + s.dx * st, z1 = s.z + s.dz * st;
      // первый задетый по пути
      const got = [];
      for (const q of this.players.values()) {
        if (q === a || q.act === ACT.DEAD || q.prot > 0 || s.hits.has(q.id)) continue;
        const t = Math.max(0, Math.min(st, (q.x - s.x) * s.dx + (q.z - s.z) * s.dz));
        if (Math.hypot(q.x - s.x - s.dx * t, q.z - s.z - s.dz * t) < s.r + PR && !(q.act === ACT.DODGE && q.at < IFRAME)) got.push([t, q]);
      }
      got.sort((x, y) => x[0] - y[0]);
      let ex = x1, ez = z1;
      const hit = (q, x, z) => { s.hits.add(q.id); this._hurt(q, a, { dmg: s.dmg, kb: s.kb, big: s.big, mul: s.mul, sx: x - s.dx * 0.5, sz: z - s.dz * 0.5 }); };
      for (const [t, q] of got) {
        const x = s.x + s.dx * t, z = s.z + s.dz * t;
        if (!s.splash) hit(q, x, z);
        if (!s.pierce) { ex = x; ez = z; end = true; break; }
      }
      s.x = ex; s.z = ez; s.left -= st;
      if (s.left <= 1e-6) end = true;
      if (end) {
        if (s.splash) for (const q of this.players.values()) if (q !== a && q.act !== ACT.DEAD && Math.hypot(q.x - ex, q.z - ez) < s.splash + PR && clear(ex - s.dx * 0.3, ez - s.dz * 0.3, q.x, q.z, 0, WALL)) { s.hits.add(q.id); this._hurt(q, a, { dmg: s.dmg, kb: s.kb, big: 1, mul: s.mul, sx: ex, sz: ez }); }
        this.ev.push({ e: 'boom', x: r2(ex), z: r2(ez), p: s.proj });
      } else keep.push(s);
    }
    this.shots = this.round.brk ? [] : keep;
  }
  _traps() {
    this.traps = this.traps.filter(t => {
      if ((t.life -= DT) <= 0) return false;
      if ((t.arm -= DT) > 0) return true;
      const a = this.players.get(t.o);
      if (!a) return false;
      for (const q of this.players.values()) {
        if (q === a || q.act === ACT.DEAD || q.prot > 0 || (q.act === ACT.DODGE && q.at < IFRAME) || Math.hypot(q.x - t.x, q.z - t.z) > t.s.r) continue;
        q.flags &= ~FL.BLOCK; // под ноги блок не спасает
        this.ev.push({ e: 'trap', x: r2(t.x), z: r2(t.z) });
        this._hurt(q, a, { dmg: t.s.dmg, stun: t.s.stun, big: 1, sx: t.x, sz: t.z });
        return false;
      }
      return true;
    });
  }
  _separate() {
    const L = [];
    for (const p of this.players.values()) if (p.act !== ACT.DEAD && !p.rush) L.push(p);
    const D = PR * 2;
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j];
      let dx = b.x - a.x, dz = b.z - a.z;
      if (dx > D || dx < -D || dz > D || dz < -D) continue;
      const d = Math.hypot(dx, dz);
      if (d >= D) continue;
      if (d < 1e-4) { const r = this.rnd() * TAU; dx = Math.sin(r); dz = Math.cos(r); } else { dx /= d; dz /= d; }
      const k = (D - d) * 0.25;
      a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k;
      collide(a); collide(b);
    }
  }
  _picks() {
    for (let i = 0; i < PICKS.length; i++) {
      if (this.pk[i] > 0) { if ((this.pk[i] -= DT) <= 0) { this.pk[i] = 0; this.ev.push({ e: 'pkon', i }); } continue; }
      const [t, x, z] = PICKS[i], d = PICK[t];
      for (const p of this.players.values()) {
        if (p.act === ACT.DEAD || Math.abs(p.x - x) > 1.1 || Math.hypot(p.x - x, p.z - z) > 1.1 || (d.hp && p.hp >= p.max)) continue;
        if (d.hp) p.hp = Math.min(p.max, p.hp + d.hp);
        else if (t === 'chai') { p.stam = STAM.max; p.ex = 0; p.chaiT = d.dur; }
        else p.refT = d.dur;
        this.pk[i] = d.r; this.ev.push({ e: 'pick', id: p.id, i });
        break;
      }
    }
  }

  // ---------- боты ----------
  _bot(p) {
    const ai = p.ai, R = this.rnd;
    ai.t -= DT; ai.nav = (ai.nav || 0) - DT; ai.pause = (ai.pause || 0) - DT; ai.bl = (ai.bl || 0) - DT; ai.st = (ai.st || 0) - DT;
    if (ai.st <= 0) { ai.st = 0.6 + R(); ai.sd = R() < 0.5 ? -1 : 1; ai.err = (R() - 0.5) * 0.35; }
    let q = this.players.get(ai.tgt);
    if (q && (q.act === ACT.DEAD || (q.invT > 0 && Math.hypot(q.x - p.x, q.z - p.z) > 3))) q = null;
    const dec = ai.t <= 0; // решения 5 раз в секунду: человеческая реакция
    if (dec) {
      ai.t = 0.17 + R() * 0.08;
      ai.re = (ai.re || 0) - 1;
      if (!q || ai.re <= 0) {
        ai.re = 12; let bs = 1e9; q = null;
        const load = {};
        for (const b of this.players.values()) if (b.ai && b !== p) load[b.ai.tgt] = (load[b.ai.tgt] || 0) + 1;
        for (const o of this.players.values()) {
          if (o === p || o.act === ACT.DEAD || o.invT > 0) continue;
          const s = Math.hypot(o.x - p.x, o.z - p.z) + (load[o.id] || 0) * 12 + (o.prot > 0 ? 15 : 0) + (o.id === ai.tgt ? -4 : 0);
          if (s < bs) { bs = s; q = o; }
        }
        ai.tgt = q ? q.id : 0;
      }
      ai.pick = -1;
      if (p.hp < p.max * 0.4) {
        let bd = 30;
        PICKS.forEach(([t, x, z], i) => { const d = Math.hypot(x - p.x, z - p.z); if (PICK[t].hp && !this.pk[i] && d < bd) { bd = d; ai.pick = i; } });
      }
      if (R() < 0.004) this.say(p.id, Math.floor(R() * 8));
    }
    const out = ai.out ||= { x: 0, z: 0, f: 0, b: 0 };
    out.b = 0; p.last = out; p.held = 0;
    let gx, gz, d = 99, see = false;
    if (q) { d = Math.hypot(q.x - p.x, q.z - p.z); see = d < 24 && clear(p.x, p.z, q.x, q.z, 0, WALL); }
    const flee = ai.pick >= 0 && !this.pk[ai.pick];
    if (flee) { gx = PICKS[ai.pick][1]; gz = PICKS[ai.pick][2]; }
    else if (q) { gx = q.x; gz = q.z; }
    else { out.x = out.z = 0; return out; }
    // куда идти: напрямую или по пути
    const gd = Math.hypot(gx - p.x, gz - p.z), rng = CH[p.ch].rng;
    if (ai.nav <= 0) {
      ai.nav = 0.4 + R() * 0.2;
      if (gd < 0.3 || clear(p.x, p.z, gx, gz, PR - 0.02)) ai.path = null;
      else ai.path = findPath(p.x, p.z, gx, gz);
      const mv = Math.hypot(p.x - (ai.px ?? 99), p.z - (ai.pz ?? 99)); ai.px = p.x; ai.pz = p.z;
      ai.stuck = mv < 0.25 && ai.want && p.act === ACT.IDLE ? 0.35 : 0;
    }
    let tx = gx, tz = gz;
    if (ai.path) {
      const P = ai.path;
      while (P.length > 1 && (Math.hypot(P[0][0] - p.x, P[0][1] - p.z) < 0.35 || clear(p.x, p.z, P[1][0], P[1][1], PR - 0.02))) P.shift();
      [tx, tz] = P[0];
    }
    let mx = tx - p.x, mz = tz - p.z; const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
    if (ai.stuck > 0) { ai.stuck -= DT; const t = mx; mx = mx * 0.3 - mz * ai.sd; mz = mz * 0.3 + t * ai.sd; }
    ai.want = 1;
    if (!flee && see && !ai.path) {
      if (d < rng + 0.1) { const k = ai.pause > 0 ? 0.6 : 0.25, s = ai.pause > 0 && d < 2.2 ? -0.4 : 0; const t = mx; mx = mx * s - mz * ai.sd * k; mz = mz * s + t * ai.sd * k; ai.want = 0; }
    } else if (gd > 9 && p.stam > 45) out.b |= BTN.SPRINT;
    out.x = mx; out.z = mz;
    out.f = see && d < 14 && !(flee && d > 4) ? Math.atan2(q.x - p.x, q.z - p.z) + ai.err : Math.atan2(mx, mz);
    if (ai.bl > 0) { out.b |= BTN.BLOCK; out.x *= 0.5; out.z *= 0.5; return out; }
    if (!dec || !q || !see || q.prot > 0 || this.round.brk) return out;
    const danger = d < CH[q.ch].rng + 0.8 && q.act >= ACT.L1 && q.act <= ACT.HEAVY && !q.done;
    if (danger && R() < 0.16) { if (R() < 0.6) ai.bl = 0.35 + R() * 0.5; else this._press(p, BTN.DODGE); return out; }
    if (!(p.cd > 0) && ai.pause <= 0 && R() < 0.25 && this._skillOk(p, d)) { this._press(p, BTN.SKILL); return out; }
    if (d < rng + 0.3) {
      if (ai.pause > 0) return out;
      if (!(ai.burst > 0)) ai.burst = 1 + Math.floor(R() * 3);
      if (p.act === ACT.IDLE || p.done) {
        this._press(p, R() < 0.12 && p.stam > 40 ? BTN.HEAVY : BTN.ATK);
        if (--ai.burst <= 0) ai.pause = 0.6 + R() * 0.9;
      }
    } else if (d > 5 && d < 15 && !(p.thr > 0) && R() < 0.12) this._press(p, BTN.THROW);
    return out;
  }
  _skillOk(p, d) {
    const s = CH[p.ch].sk;
    switch (s.kind) {
      case 'trap': return d < 6;
      case 'dash': return d > 2 && d < s.dist;
      case 'slam': case 'yell': case 'spin': return d < s.r * 0.75;
      case 'shot': return d > 2 && d < s.rng * 0.7;
      case 'heal': return p.hp < p.max * 0.6;
      case 'buff': return d < 8;
      case 'invis': return d > 3 && d < 12;
      case 'blink': case 'pull': return d > 3 && d < s.rng;
    }
    return false;
  }

  // ---------- выдача ----------
  _flags(p) {
    let f = p.flags & FL.BLOCK;
    if (p.prot > 0) f |= FL.PROT;
    if (p.invT > 0) f |= FL.INVIS;
    if (p.buffT > 0 || p.refT > 0) f |= FL.BUFF;
    if (p.slowT > 0) f |= FL.SLOW;
    if (p.bot) f |= FL.BOT;
    if (p.voiceT > 0) f |= FL.VOICE;
    if (p.spinT > 0) f |= FL.SPIN;
    p.flags = f;
    return f;
  }
  _common() {
    if (this._ck === this.tick && this._cn === this.rv) return this._c;
    const p = [];
    for (const q of this.players.values()) p.push([q.id, r2(q.x), r2(q.z), r2(q.yaw), Math.ceil(q.hp), q.act, Math.round(q.at * 1000), this._flags(q)]);
    const c = { p, j: this.shots.map(s => [s.id, s.proj, r2(s.x), r2(s.z), r2(s.yaw)]), tr: this.traps.map(t => [t.id, r2(t.x), r2(t.z), t.o]) };
    if (Math.floor(this.tick / SNAP_EVERY) % 15 === 0) c.r = this._r();
    this._ck = this.tick; this._cn = this.rv; this._cs = null;
    return this._c = c;
  }
  _r() { return [this.round.n, Math.max(0, Math.round(this.round.left * 10) / 10), this.round.brk]; }
  _me(p) {
    const r3 = v => Math.round((v || 0) * 1000) / 1000;
    const m = [Math.round(p.stam * 10) / 10, r2(p.cd || 0), r2(p.thr || 0), r3(p.spd), r3(p.vx), r3(p.vz), r3(p.kx), r3(p.kz)];
    if (p.rush) m.push([r3(p.rush.dx), r3(p.rush.dz), r3(p.rush.v), r3(p.rush.t)]);
    return m;
  }
  snapshot(id) {
    const c = this._common(), p = this.players.get(id);
    return { t: 's', k: this.tick, a: p ? p.ack : 0, me: p ? this._me(p) : [0, 0, 0], ...c };
  }
  /** То же строкой: общая часть сериализуется один раз на тик. */
  snapshotStr(id) {
    const c = this._common(), p = this.players.get(id);
    this._cs ||= JSON.stringify(c).slice(1);
    return `{"t":"s","k":${this.tick},"a":${p ? p.ack : 0},"me":${p ? JSON.stringify(this._me(p)) : '[0,0,0]'},${this._cs}`;
  }
  roster() { return [...this.players.values()].map(p => { const o = { id: p.id, n: p.name, ch: p.ch, k: p.k, d: p.d, s: p.s, b: p.bot ? 1 : 0 }; if (p.ver) o.v = 1; return o; }); }
  hello(id) { const [n, left, brk] = this._r(); return { t: 'hi', id, round: { n, left, brk }, ro: this.roster(), pk: this.pk.map(t => t > 0 ? 0 : 1) }; }
  drain() { const e = this.ev; this.ev = []; return e; }
  /** Есть ли что слать: снимок раз в SNAP_EVERY тиков. */
  get snapDue() { return this.tick % SNAP_EVERY === 0; }
}
