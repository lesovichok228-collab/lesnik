import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { CH, CHI, BTN, ACT, FL, TICK, ROUND, BREAK, RESPAWN, BOT_FILL } from '../shared/const.js';
import { PICKS, SPAWNS } from '../shared/map.js';

export const rng = (s = 1) => () => (s = s * 16807 % 2147483647) / 2147483647;
const O = { x: -8, z: 14 }; // чистая поляна
function duel(k1 = 'les', k2 = 'gir', dist = 1.6) {
  const sim = new Sim({ bots: false, rnd: rng(5) });
  const a = sim.players.get(sim.add({ name: 'А', ch: CHI[k1] })), b = sim.players.get(sim.add({ name: 'Б', ch: CHI[k2] }));
  place(a, O.x, O.z, 0); place(b, O.x, O.z + dist, Math.PI);
  a.prot = b.prot = 0; sim.drain();
  return { sim, a, b };
}
function place(p, x, z, yaw) { Object.assign(p, { x, z, yaw, vx: 0, vz: 0, kx: 0, kz: 0 }); }
const inp = (sim, p, o = {}) => sim.input(p.id, { q: p.lq + 1, x: 0, z: 0, f: p.yaw, b: 0, ...o });
function go(sim, n, fn) { const ev = []; for (let i = 0; i < n; i++) { fn?.(i); sim.step(); ev.push(...sim.drain()); } return ev; }
const has = (ev, e) => ev.filter(x => x.e === e);

test('серия из трёх ударов, урон, отдача', () => {
  const { sim, a, b } = duel(); const seen = new Set();
  const ev = go(sim, 55, () => { inp(sim, a, { b: BTN.ATK }); inp(sim, b); seen.add(a.act); });
  assert.ok(seen.has(1) && seen.has(2) && seen.has(3));
  const h = has(ev, 'hit');
  assert.ok(h.length >= 3, 'попаданий ' + h.length);
  assert.equal(h[0].d, CH[0].dmg); assert.equal(h[2].d, Math.round(CH[0].dmg * 1.4)); assert.equal(h[2].h, 1);
  assert.ok(b.hp < b.max); assert.equal(a.hp, a.max, 'себя не бьём');
});
test('блок режет 80%, тяжёлый половинит и роняет стойку, сзади блок не работает', () => {
  let { sim, a, b } = duel();
  go(sim, 12, () => { inp(sim, a); inp(sim, b, { b: BTN.BLOCK }); });
  assert.ok(b.flags & FL.BLOCK);
  let h = has(go(sim, 10, i => { inp(sim, a, { b: i ? 0 : BTN.ATK }); inp(sim, b, { b: BTN.BLOCK }); }), 'hit');
  assert.deepEqual([h.length, h[0].b, h[0].d], [1, 1, Math.round(12 * 0.2)]);
  assert.ok(b.stam < 95);
  go(sim, 10, () => { inp(sim, a); inp(sim, b, { b: BTN.BLOCK }); });
  h = has(go(sim, 18, i => { inp(sim, a, { b: i ? 0 : BTN.HEAVY }); inp(sim, b, { b: BTN.BLOCK }); }), 'hit');
  assert.deepEqual([h[0].b, h[0].d, h[0].h], [1, Math.round(12 * 2.2 * 0.5), 1]);
  assert.ok(!(b.flags & FL.BLOCK) && b.nb > 0);
  ({ sim, a, b } = duel()); b.yaw = 0;
  go(sim, 12, () => { inp(sim, a); inp(sim, b, { b: BTN.BLOCK }); });
  h = has(go(sim, 10, i => { inp(sim, a, { b: i ? 0 : BTN.ATK }); inp(sim, b, { b: BTN.BLOCK }); }), 'hit');
  assert.equal(h[0].b, 0);
});
test('идеальный блок станит нападающего', () => {
  const { sim, a, b } = duel();
  const ev = go(sim, 9, i => { inp(sim, a, { b: i ? 0 : BTN.ATK }); inp(sim, b, { b: i >= 3 ? BTN.BLOCK : 0 }); });
  assert.equal(has(ev, 'hit')[0].d, 0); assert.equal(a.act, ACT.STUN); assert.equal(b.hp, b.max);
});
test('рывок даёт неуязвимость', () => {
  const { sim, a, b } = duel();
  const ev = go(sim, 9, i => { inp(sim, a, { b: i ? 0 : BTN.ATK }); inp(sim, b, { x: 1, b: i === 2 ? BTN.DODGE : 0 }); });
  assert.equal(has(ev, 'hit').length, 0); assert.ok(b.stam < 80 && b.x > O.x + 1);
});
test('нет бесконечного стана', () => {
  const { sim, a, b } = duel('les', 'vil');
  b.hp = b.max = 1e6; let free = 0;
  go(sim, 300, () => { inp(sim, a, { b: BTN.ATK }); inp(sim, b); place(a, O.x, O.z, 0); place(b, O.x, O.z + 1.5, Math.PI); if (b.act === ACT.IDLE) free++; });
  assert.ok(free > 100, 'свободных тиков ' + free);
  b.imm = 0; sim._set(b, 0, 0); assert.ok(sim._stun(b, 0.5)); assert.ok(!sim._stun(b, 5));
  go(sim, 16); assert.ok(b.imm > 1); assert.ok(!sim._stun(b, 1));
});
test('бросок: попадает, кд, стена останавливает', () => {
  let { sim, a, b } = duel('les', 'gir', 8);
  let ev = go(sim, 40, i => { inp(sim, a, { b: i % 2 ? BTN.THROW : 0 }); inp(sim, b); });
  assert.deepEqual(has(ev, 'hit').map(h => h.d), [9]); assert.equal(has(ev, 'boom')[0].p, 'candy'); assert.ok(a.thr > 0);
  ({ sim, a, b } = duel()); place(a, -28, -37, 0); place(b, -28, -33.5, 0); // стена избы между ними
  ev = go(sim, 40, i => { inp(sim, a, { b: i ? 0 : BTN.THROW }); inp(sim, b); });
  assert.equal(has(ev, 'hit').length, 0); assert.equal(has(ev, 'boom').length, 1);
});
for (const c of CH) test('скилл: ' + c.n + ' (' + c.sk.kind + ')', () => {
  const k = c.sk.kind, dist = { slam: 2, yell: 3, dash: 3, blink: 5, pull: 6, shot: 5, spin: 1.6, invis: 1.8 }[k] || 1.8;
  const { sim, a, b } = duel(c.k, c.k === 'vil' ? 'gir' : 'vil', dist);
  if (k === 'heal') a.hp = 20;
  let inv = 0, spin = 0, buff = 0, tr = 0, mn = 99;
  const ev = go(sim, 75, i => {
    if (k === 'invis' && a.invT > 0 && i > 20) inp(sim, a, { b: BTN.ATK }); else inp(sim, a, { b: i ? 0 : BTN.SKILL });
    inp(sim, b, k === 'trap' && i > 30 ? { z: -1 } : {});
    const f = sim._flags(a); inv |= f & FL.INVIS; spin |= f & FL.SPIN; buff |= f & FL.BUFF; tr = Math.max(tr, sim.snapshot(b.id).tr.length); mn = Math.min(mn, Math.hypot(a.x - b.x, a.z - b.z));
  });
  assert.equal(has(ev, 'skill')[0]?.k, k); assert.ok(a.cd > 0);
  const hits = has(ev, 'hit');
  assert.ok(hits.every(h => h.v === b.id), 'задел себя');
  if (k === 'heal') return assert.ok(a.hp >= Math.min(a.max, 20 + c.sk.hp) - 1);
  if (k === 'buff') { assert.ok(buff); return assert.ok(a.spd > 1.2); }
  assert.ok(hits.length > 0, 'нет попаданий');
  if (k === 'invis') { assert.ok(inv && !(sim._flags(a) & FL.INVIS)); assert.equal(hits[0].d, c.dmg * 2); }
  if (k === 'spin') assert.ok(spin && hits.length >= 3);
  if (k === 'trap') { assert.equal(tr, 1); assert.equal(has(ev, 'trap').length, 1); assert.equal(hits[0].d, 22); }
  if (k === 'pull') assert.ok(mn < 2, 'не притянул ' + mn);
  if (k === 'blink') assert.ok(a.z > O.z + 4);
  if (k === 'shot') assert.ok(has(ev, 'boom').length === c.sk.n2);
  if (c.sk.slow) assert.ok(b.slowT > 0);
});
test('капканов не больше трёх', () => {
  const { sim, a } = duel('les', 'gir', 20);
  go(sim, 200, i => { a.cd = 0; inp(sim, a, { b: i % 30 === 0 ? BTN.SKILL : 0 }); });
  assert.equal(sim.traps.length, 3);
});
test('смерть, +15 hp, серия, смена бойца, возрождение и защита', () => {
  const { sim, a, b } = duel(); b.hp = 5; a.hp = 50;
  let ev = go(sim, 10, i => { inp(sim, a, { b: i ? 0 : BTN.ATK }); inp(sim, b); });
  assert.deepEqual(has(ev, 'kill')[0], { e: 'kill', a: a.id, v: b.id, s: 1 });
  assert.equal(b.act, ACT.DEAD); assert.equal(Math.round(a.hp), 65); assert.equal(a.k, 1); assert.equal(b.d, 1);
  sim.setChar(b.id, 3); sim.setChar(a.id, 5);
  ev = go(sim, RESPAWN * TICK + 2);
  assert.equal(has(ev, 'spawn')[0].id, b.id); assert.equal(b.ch, 3); assert.equal(b.hp, CH[3].hp); assert.equal(a.ch, 0, 'живой меняется только после смерти');
  assert.ok(sim._flags(b) & FL.PROT); assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 25);
  go(sim, 1, () => inp(sim, b, { b: BTN.ATK })); assert.equal(b.prot, 0, 'атака снимает защиту');
});
test('раунд, перерыв, обнуление счёта', () => {
  const { sim, a, b } = duel(); a.k = 7; b.k = 2; sim.round.left = 0.05;
  let ev = go(sim, 3);
  const top = has(ev, 'end')[0].top; assert.deepEqual([top[0].id, top[0].k, top[0].n, top[0].ch], [a.id, 7, 'А', 0]);
  assert.equal(sim.round.brk, 1); assert.ok(!sim._hurt(b, a, { dmg: 5 }), 'в перерыве урона нет');
  ev = go(sim, BREAK * TICK + 2);
  assert.equal(has(ev, 'round')[0].n, 2); assert.equal(a.k, 0); assert.ok(sim.round.left > ROUND - 1); assert.equal(sim.players.size, 2);
});
test('подборы и регенерация', () => {
  const { sim, a, b } = duel(); const i = PICKS.findIndex(p => p[0] === 'tush');
  place(a, PICKS[i][1], PICKS[i][2], 0);
  assert.equal(has(go(sim, 2), 'pick').length, 0, 'здоровому не нужно');
  a.hp = 30; assert.equal(has(go(sim, 2), 'pick')[0].i, i); assert.ok(a.hp >= 85); assert.equal(sim.hello(a.id).pk[i], 0);
  place(a, O.x, O.z, 0);
  assert.equal(has(go(sim, 26 * TICK), 'pkon').some(e => e.i === i), true); assert.ok(a.hp > 90);
  const r = PICKS.findIndex(p => p[0] === 'ref'); place(a, PICKS[r][1], PICKS[r][2], 0); go(sim, 1); assert.equal(sim._mul(a), 1.6);
});
test('ввод: спидхак, повторы, мусор, голодание', () => {
  const { sim, a, b } = duel('les', 'gir', 30); b.z = 40;
  a.x = -40; a.z = 40; place(b, 0, 48, 0); place(a, 5, 14.5, 0);
  const x0 = a.x;
  go(sim, 30, () => { for (let i = 0; i < 5; i++) inp(sim, a, { x: 1 }); });
  assert.ok(a.x - x0 < CH[0].v * 1.2, 'прошёл ' + (a.x - x0));
  for (const m of [null, 5, 'x', {}, { q: 'a' }, { q: NaN }, { q: 1e99 }, { q: a.lq }, { q: a.lq + 1, x: 'x', z: null, f: {}, b: 'z' }, { q: a.lq + 2, x: 1e308, z: -1e308, f: 1e300, b: 1e20 }, { q: a.lq + 3, x: Infinity, z: NaN, f: NaN, b: -1 }]) { sim.input(a.id, m); sim.step(); }
  assert.ok(Number.isFinite(a.x + a.z + a.yaw)); assert.ok(sim.snapshot(a.id).p.flat().every(Number.isFinite));
  place(a, 5, 14.5, 0); a.q.length = 0; sim._set(a, 0, 0); a.bb = a.bt = 0; a.rush = null; a.spinT = 0;
  inp(sim, a, { x: 1 }); go(sim, 60); const x = a.x; go(sim, 10);
  assert.equal(a.x, x, 'без вводов стоит'); assert.ok(x < 7.5);
});
test('подтверждение ввода и снимок по контракту', () => {
  const { sim, a } = duel(); go(sim, 30, () => inp(sim, a));
  const s = sim.snapshot(a.id);
  assert.equal(s.t, 's'); assert.equal(s.a, 30); assert.equal(s.k, 30); assert.ok(s.me.length >= 3);
  assert.equal(s.p.length, 2); assert.ok(s.p.every(e => e.length === 8)); assert.ok(Array.isArray(s.j) && Array.isArray(s.tr)); assert.equal(s.r.length, 3);
  assert.deepEqual(JSON.parse(sim.snapshotStr(a.id)), JSON.parse(JSON.stringify(s)));
  const h = sim.hello(a.id); assert.deepEqual([h.t, h.id, h.round.n, h.round.brk, h.pk.length], ['hi', a.id, 1, 0, PICKS.length]);
  assert.deepEqual(Object.keys(h.ro[0]), ['id', 'n', 'ch', 'k', 'd', 's', 'b']);
});
test('фразы и чат: пауза, длина, чистка', () => {
  const { sim, a } = duel();
  assert.ok(sim.say(a.id, 3)); assert.ok(!sim.say(a.id, 3)); assert.ok(!sim.say(a.id, 'x'));
  assert.ok(sim.chat(a.id, 'при\u202Eвет\n' + 'а'.repeat(300))); assert.ok(!sim.chat(a.id, 'ещё')); assert.ok(!sim.chat(a.id, {}));
  const m = has(sim.drain(), 'chat')[0].m; assert.ok(m.length <= 120 && !/[\u202E\n]/.test(m));
});
test('боты добираются, уходят, без людей симуляция стоит', () => {
  const sim = new Sim({ bots: true, rnd: rng(3) });
  assert.equal(sim.players.size, BOT_FILL); assert.equal(sim.step(), false); assert.equal(sim.tick, 0);
  assert.equal(new Set([...sim.players.values()].map(p => p.ch)).size, BOT_FILL);
  assert.ok([...sim.players.values()].every(p => p.name.startsWith('бот ')));
  const ids = []; for (let i = 0; i < 8; i++) { ids.push(sim.add({ name: 'Ч' + i, ch: i })); assert.equal(sim.players.size, Math.max(BOT_FILL, i + 1)); }
  assert.equal(sim.humans, 8); for (const i of ids) sim.remove(i); assert.equal(sim.players.size, BOT_FILL);
});
test('боты живут: дерутся, выходят из избы, не застревают', () => {
  const sim = new Sim({ bots: true, always: true, rnd: rng(11) }); let kills = 0, still = 0, n = 0; const old = new Map();
  for (let i = 0; i < 120 * TICK; i++) {
    sim.step(); kills += has(sim.drain(), 'kill').length;
    if (i % 60 === 0) for (const p of sim.players.values()) { const o = old.get(p.id); if (o && p.act === 0) { n++; if (Math.hypot(o[0] - p.x, o[1] - p.z) < 0.15) still++; } old.set(p.id, [p.x, p.z]); }
  }
  assert.ok(kills >= 6, 'убийств ' + kills); assert.ok(still / n < 0.1, 'стоят ' + still + '/' + n);
  for (const [x, z] of SPAWNS) {
    const s = new Sim({ bots: false, rnd: rng(2) }), h = s.players.get(s.add({ name: 'ч', ch: 0 })), b = s.players.get(s.add({ name: 'бот', ch: 1, bot: true }));
    place(h, x > 0 ? -20 : 15, 8.5, 0); h.hp = h.max = 1e6; h.prot = 0; place(b, x, z, 0); let d = 99;
    for (let i = 0; i < 25 * TICK && d > 3; i++) { s.step(); d = Math.hypot(h.x - b.x, h.z - b.z); }
    assert.ok(d <= 3, `бот не дошёл из ${x},${z}: ${d}`);
  }
});
// новичок: идёт на врага, реагирует раз в 0.35 с, жмёт удар с паузами, иногда кидает и жмёт скилл, не блокирует
export function novice(seed) {
  const r = rng(seed), sim = new Sim({ bots: false, rnd: r }), n = CH.length;
  const h = sim.players.get(sim.add({ name: 'н', ch: Math.floor(r() * n) })), b = sim.players.get(sim.add({ name: 'бот', ch: Math.floor(r() * n), bot: true }));
  place(h, -8, 20, 0); place(b, -8, 8, 0); let a = { x: 0, z: 0, f: 0, b: 0 };
  for (let i = 0; i < 90 * TICK; i++) {
    if (i % 10 === 0) {
      const dx = b.x - h.x, dz = b.z - h.z, d = Math.hypot(dx, dz) || 1, f = Math.atan2(dx, dz) + (r() - 0.5) * 0.6, near = d < CH[h.ch].rng + 0.5;
      a = { x: d > 1.3 ? Math.sin(f) : 0, z: d > 1.3 ? Math.cos(f) : 0, f, b: near ? (r() < 0.6 ? BTN.ATK : 0) : d < 12 && r() < 0.1 ? BTN.THROW : 0 };
      if (d < 6 && r() < 0.06) a.b = BTN.SKILL;
    }
    inp(sim, h, i % 10 > 5 ? { ...a, b: 0 } : a); sim.step(); sim.drain();
    if (h.d) return 0; if (b.d) return 1;
  }
  return 0.5;
}
test('сложность: новичок берёт у одного бота примерно 70%', () => {
  let w = 0; const N = 300; for (let i = 1; i <= N; i++) w += novice(i * 7919);
  console.log('новичок против бота:', (w / N * 100).toFixed(0) + '%');
  assert.ok(w / N > 0.6 && w / N < 0.82, 'доля побед ' + w / N);
});
test('40 бойцов быстрее 3 мс на тик', () => {
  const sim = new Sim({ bots: false, always: true, rnd: rng(9) });
  for (let i = 0; i < 40; i++) sim.add({ name: 'б' + i, ch: i % CH.length, bot: true });
  for (let i = 0; i < 200; i++) sim.step();
  const t = performance.now(), N = 900;
  for (let i = 0; i < N; i++) { sim.step(); sim.drain(); if (sim.snapDue) for (const id of sim.players.keys()) sim.snapshotStr(id); }
  const ms = (performance.now() - t) / N; console.log('тик, 40 ботов со снимками:', ms.toFixed(2), 'мс');
  assert.ok(ms < 3, ms + ' мс');
});
