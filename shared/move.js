// Движение и столкновения. Чистые функции: одинаковы на сервере и в предсказании клиента.
import { CH, PR, BTN, ACT, FL, STAM } from './const.js';
import { SOLIDS, HALF } from './map.js';

export const SPRINT_MUL = 1.45, KB_DECAY = 4, DODGE_V = 11, DODGE_T = 0.3;
const ACC = 12, MAXSTEP = 0.3;

// сетка для быстрых столкновений: в клетке 4 м лежат тела, которые могут задеть бойца внутри неё
const CELL = 4, GN = Math.ceil(HALF * 2 / CELL), grid = Array.from({ length: GN * GN }, () => []);
const gi = v => Math.max(0, Math.min(GN - 1, Math.floor((v + HALF) / CELL)));
for (const s of SOLIDS) {
  const w = (s.s === 'box' ? s.hw : s.r) + 1, d = (s.s === 'box' ? s.hd : s.r) + 1;
  for (let j = gi(s.z - d); j <= gi(s.z + d); j++) for (let i = gi(s.x - w); i <= gi(s.x + w); i++) grid[j * GN + i].push(s);
}

/** Вытолкнуть круг радиуса r из всех тел и границ карты. Меняет p.x, p.z. true, если было касание. */
export function collide(p, r = PR) {
  let touched = false;
  const lim = HALF - r;
  for (let it = 0; it < 4; it++) {
    let hit = false;
    const near = grid[gi(p.z) * GN + gi(p.x)];
    for (let n = 0; n < near.length; n++) {
      const s = near[n];
      let dx = p.x - s.x, dz = p.z - s.z;
      if (s.s === 'cir') {
        const R = s.r + r, q = dx * dx + dz * dz;
        if (q >= R * R - 1e-9) continue;
        const l = Math.sqrt(q);
        if (l < 1e-6) { dx = 1; dz = 0; } else { dx /= l; dz /= l; }
        p.x = s.x + dx * R; p.z = s.z + dz * R; hit = true;
      } else {
        if (Math.abs(dx) >= s.hw + r || Math.abs(dz) >= s.hd + r) continue;
        const cx = Math.max(-s.hw, Math.min(s.hw, dx)), cz = Math.max(-s.hd, Math.min(s.hd, dz));
        const ex = dx - cx, ez = dz - cz, q = ex * ex + ez * ez;
        if (q > 1e-12) {
          if (q >= r * r - 1e-9) continue;
          const l = Math.sqrt(q);
          p.x = s.x + cx + ex / l * r; p.z = s.z + cz + ez / l * r;
        } else { // центр внутри: через ближайшую грань
          const px = s.hw + r - Math.abs(dx), pz = s.hd + r - Math.abs(dz);
          // застряли между соседними телами: выходим по другой оси
          if ((px < pz) !== (it > 1)) p.x = s.x + (dx < 0 ? -1 : 1) * (s.hw + r); else p.z = s.z + (dz < 0 ? -1 : 1) * (s.hd + r);
        }
        hit = true;
      }
    }
    if (p.x > lim) { p.x = lim; hit = true; } else if (p.x < -lim) { p.x = -lim; hit = true; }
    if (p.z > lim) { p.z = lim; hit = true; } else if (p.z < -lim) { p.z = -lim; hit = true; }
    if (!hit) break;
    touched = true;
  }
  return touched;
}

/** Доля пути 0..1 до первого тела выше minH на отрезке (тела раздуты на pad); 1 = путь чист. */
export function segHit(x1, z1, x2, z2, pad = 0, minH = 0) {
  const dx = x2 - x1, dz = z2 - z1, L = dx * dx + dz * dz;
  let best = 1;
  for (let n = 0; n < SOLIDS.length; n++) {
    const s = SOLIDS[n];
    if (s.h < minH) continue;
    const ox = x1 - s.x, oz = z1 - s.z;
    if (s.s === 'cir') {
      const R = s.r + pad, c = ox * ox + oz * oz - R * R;
      if (c <= 0) return 0;
      const b = ox * dx + oz * dz;
      if (b >= 0 || L < 1e-9) continue;
      const D = b * b - L * c;
      if (D < 0) continue;
      const t = (-b - Math.sqrt(D)) / L;
      if (t < best) best = t;
    } else {
      const w = s.hw + pad, d = s.hd + pad;
      let a = 0, e = best;
      if (Math.abs(dx) < 1e-9) { if (Math.abs(ox) >= w) continue; }
      else { let t1 = (-w - ox) / dx, t2 = (w - ox) / dx; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; } if (t1 > a) a = t1; if (t2 < e) e = t2; if (a >= e) continue; }
      if (Math.abs(dz) < 1e-9) { if (Math.abs(oz) >= d) continue; }
      else { let t1 = (-d - oz) / dz, t2 = (d - oz) / dz; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; } if (t1 > a) a = t1; if (t2 < e) e = t2; if (a >= e) continue; }
      if (a < best) best = a;
    }
  }
  return best;
}
export const clear = (x1, z1, x2, z2, pad, minH) => segHit(x1, z1, x2, z2, pad, minH) >= 1;

/** Множитель скорости от текущего действия. */
export function actMul(act, flags) {
  if (act === ACT.STUN || act === ACT.DEAD) return 0;
  if (flags & FL.SPIN) return 0.9;
  switch (act) {
    case ACT.L1: case ACT.L2: case ACT.L3: return 0.55;
    case ACT.HEAVY: return 0.35;
    case ACT.SKILL: return 0.4;
    case ACT.THROW: return 0.7;
    case ACT.HURT: return 0.4;
    default: return flags & FL.BLOCK ? 0.45 : 1;
  }
}

const slide = (p, dx, dz) => {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / MAXSTEP));
  let t = false;
  for (let i = 0; i < n; i++) { p.x += dx / n; p.z += dz / n; if (collide(p)) t = true; }
  return t;
};

/**
 * Один шаг движения. inp {x,z,f,b}. Не продвигает act/at: этим занят sim (клиент берёт из снимка или ведёт сам).
 * Меняет: x,z,yaw,vx,vz,kx,kz,stam,rush, бит FL.BLOCK, ex (выдохся: спринт запрещён до 15 стамины), sr (пауза до восстановления), spr.
 */
export function stepMove(p, inp, dt) {
  const act = p.act | 0;
  let ix = +inp.x || 0, iz = +inp.z || 0;
  const l = Math.hypot(ix, iz);
  if (l > 1) { ix /= l; iz /= l; }
  // блок держится только из свободного состояния
  if (act === ACT.IDLE && (inp.b & BTN.BLOCK) && p.stam > 0 && !(p.nb > 0) && !p.rush && !(p.flags & FL.SPIN)) p.flags |= FL.BLOCK;
  else p.flags &= ~FL.BLOCK;
  // поворот: в замахе, броске и скилле взгляд зафиксирован (наведение ставит сервер)
  const lock = (act >= ACT.L1 && act <= ACT.SKILL && !(p.flags & FL.SPIN)) || act === ACT.THROW || act === ACT.STUN || act === ACT.DEAD;
  if (!lock && Number.isFinite(inp.f)) p.yaw = inp.f;

  let mul = actMul(act, p.flags);
  p.spr = 0;
  if ((inp.b & BTN.SPRINT) && act === ACT.IDLE && !(p.flags & (FL.BLOCK | FL.SPIN)) && l > 0.3 && !p.ex && !p.rush) {
    mul *= SPRINT_MUL; p.spr = 1;
    p.stam -= STAM.sprint * dt; p.sr = Math.max(p.sr || 0, 0.35);
    if (p.stam <= 0) { p.stam = 0; p.ex = 1; }
  }
  if (p.sr > 0) p.sr -= dt;
  else if (!(p.flags & FL.BLOCK) && act !== ACT.DEAD) p.stam = Math.min(STAM.max, p.stam + STAM.regen * dt);
  if (p.ex && p.stam >= 15) p.ex = 0;

  const v = CH[p.ch].v * (p.spd ?? 1) * mul, k = Math.min(1, ACC * dt);
  if (p.rush) {
    const r = p.rush, t = Math.min(dt, r.t);
    const ox = p.x, oz = p.z;
    const hit = slide(p, r.dx * r.v * t, r.dz * r.v * t);
    r.t -= dt;
    // упёрся лбом: рывок окончен
    if (hit && Math.hypot(p.x - ox, p.z - oz) < r.v * t * 0.3) r.t = 0;
    p.vx = r.dx * v; p.vz = r.dz * v;
    if (r.t <= 1e-6) p.rush = null;
    p.kx = p.kz = 0;
    return p;
  }
  p.vx += (ix * v - p.vx) * k; p.vz += (iz * v - p.vz) * k;
  if (Math.abs(p.vx) < 1e-3) p.vx = 0;
  if (Math.abs(p.vz) < 1e-3) p.vz = 0;
  const mx = (p.vx + p.kx) * dt, mz = (p.vz + p.kz) * dt;
  if (mx || mz) {
    const ox = p.x, oz = p.z;
    if (slide(p, mx, mz)) { // не копить скорость в стену
      const rx = (p.x - ox) / dt - p.kx, rz = (p.z - oz) / dt - p.kz;
      if (Math.abs(rx) < Math.abs(p.vx)) p.vx = rx * p.vx > 0 ? rx : 0;
      if (Math.abs(rz) < Math.abs(p.vz)) p.vz = rz * p.vz > 0 ? rz : 0;
    }
  }
  const dc = Math.exp(-KB_DECAY * dt);
  p.kx *= dc; p.kz *= dc;
  if (Math.abs(p.kx) + Math.abs(p.kz) < 0.05) p.kx = p.kz = 0;
  return p;
}
