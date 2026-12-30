import test from 'node:test';
import assert from 'node:assert/strict';
import { stepMove, collide, segHit, clear } from '../shared/move.js';
import { CH, DT, BTN, ACT, FL, PR } from '../shared/const.js';
import { SOLIDS, HALF, SPAWNS, PICKS } from '../shared/map.js';
import { findPath } from '../shared/sim.js';

const mk = (o = {}) => ({ x: -10, z: 14, yaw: 0, vx: 0, vz: 0, kx: 0, kz: 0, act: 0, at: 0, flags: 0, ch: 0, spd: 1, stam: 100, rush: null, ...o });
const run = (p, i, n) => { for (let k = 0; k < n; k++) stepMove(p, { x: 0, z: 0, f: 0, b: 0, ...i }, DT); return p; };
const inside = p => SOLIDS.some(s => s.s === 'cir' ? Math.hypot(p.x - s.x, p.z - s.z) < s.r + PR - 0.06 : Math.hypot(Math.max(0, Math.abs(p.x - s.x) - s.hw), Math.max(0, Math.abs(p.z - s.z) - s.hd)) < PR - 0.06); // у забора помойки щель 0.85 м: допуск

test('разгон до скорости бойца, спринт быстрее и ест стамину', () => {
  const a = run(mk(), { x: 1 }, 25);
  assert.ok(Math.abs(a.vx - CH[0].v) < 0.05);
  const b = run(mk(), { x: 1, b: BTN.SPRINT }, 25);
  assert.ok(b.x > a.x + 1 && b.stam < 95);
  assert.ok(run(mk(), { x: 50, z: 50 }, 25).vx < CH[0].v * 0.72, 'вектор нормируется');
});
test('выдохся: спринт выключается и включается после отдыха', () => {
  const p = run(mk({ stam: 0.2 }), { z: 1, b: BTN.SPRINT }, 2);
  assert.equal(p.ex, 1);
  run(p, {}, 60);
  assert.equal(p.ex, 0);
});
test('блок и удар замедляют, стан держит на месте', () => {
  const free = run(mk(), { x: 1 }, 20).x;
  const bl = run(mk(), { x: 1, b: BTN.BLOCK }, 20);
  assert.ok(bl.flags & FL.BLOCK && bl.x < free - 1);
  assert.ok(run(mk({ act: ACT.HEAVY }), { x: 1 }, 20).x < free - 1);
  assert.equal(run(mk({ act: ACT.STUN }), { x: 1 }, 20).x, -10);
});
test('отброс затухает', () => {
  const p = run(mk({ kx: 8 }), {}, 90);
  assert.ok(p.x > -8.6 && p.x < -7.4 && p.kx === 0, String(p.x));
});
test('стены: скольжение, не пролетает на рывке, границы карты', () => {
  const p = run(mk({ x: -28, z: -37 }), { x: 0.5, z: 1 }, 40); // северная стена избы
  assert.ok(p.z < -35.4 && p.x > -27);
  const d = mk({ x: -28, z: -36.5, rush: { dx: 0, dz: 1, v: 60, t: 0.3 } });
  run(d, {}, 10);
  assert.ok(d.z < -35.4, 'сквозь стену');
  const e = run(mk({ x: 48, z: 0 }), { x: 1 }, 60);
  assert.ok(e.x <= HALF - PR + 1e-9);
});
test('случайная ходьба никогда не оставляет внутри тела', () => {
  let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let n = 0; n < 40; n++) {
    const p = mk({ x: r() * 98 - 49, z: r() * 98 - 49 }); collide(p); collide(p);
    for (let k = 0; k < 200; k++) {
      const a = r() * 6.28;
      if (r() < 0.05) p.rush = { dx: Math.sin(a), dz: Math.cos(a), v: 22, t: 0.4 };
      run(p, { x: Math.sin(a), z: Math.cos(a) }, 5);
      assert.ok(Number.isFinite(p.x + p.z) && !inside(p), `${p.x} ${p.z}`);
    }
  }
});
test('точки появления и подборы свободны и связаны путём', () => {
  for (const [x, z] of SPAWNS) assert.ok(!inside({ x, z }), 'спавн в стене ' + x + ',' + z);
  for (const [t, x, z] of PICKS) assert.ok(findPath(0, 8, x, z), t);
  for (const [x, z] of SPAWNS) {
    const p = findPath(x, z, 0, 8);
    assert.ok(p, 'нет пути ' + x + ',' + z);
    for (let i = 1; i < p.length; i++) assert.ok(clear(...p[i - 1], ...p[i], PR - 0.02), 'путь режет угол');
  }
});
test('луч', () => {
  assert.equal(segHit(-28, -40, -28, -30, 0, 1) < 1, true);
  assert.equal(segHit(-10, 14, -8, 14), 1);
  assert.equal(clear(-6, 0, -3, 0, 0, 1), true, 'бревно низкое');
});
