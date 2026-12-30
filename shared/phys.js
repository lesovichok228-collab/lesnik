// Движение и столкновения. Одна и та же функция на сервере и в предсказании клиента.
import { PR, PH, GRAV, JUMP, VMAX, ACT, BTN, CH } from './const.js';
export const world = () => ({ plats: new Map(), wind: { x: 0, z: 0 }, slip: 0, speed: 1, grav: 1, frozen: false });
const STEP = 0.38;
// Игрок p: x,y,z,vx,vy,vz,yaw,act,at,gr(на земле),coy,kt(оглушён толчком, с),on(id платформы),ch,big,ball,spd,sit,held
export function newBody(x = 0, y = 0, z = 0) { return { x, y, z, vx: 0, vy: 0, vz: 0, yaw: 0, act: 0, at: 0, gr: true, coy: 0, kt: 0, on: 0, spd: 1, big: 0, ball: 0, sit: 0, held: 0, jb: 0, dv: 0 }; }
export const rad = p => PR * (p.big ? 2.1 : p.ball ? 1.7 : 1), tall = p => PH * (p.big ? 2.2 : 1);
export function stepMove(p, i, dt, W) {
  const locked = p.held || p.sit || W.frozen || p.act === ACT.STUN || p.act === ACT.DEAD;
  let mx = locked ? 0 : i.x, mz = locked ? 0 : i.z;
  const l = Math.hypot(mx, mz); if (l > 1) mx /= l, mz /= l;
  if (p.held) { p.vx = p.vy = p.vz = 0; return; }
  p.kt = Math.max(0, p.kt - dt); p.coy = p.gr ? 0.1 : Math.max(0, p.coy - dt); p.jb = Math.max(0, p.jb - dt);
  if (l > 0.15 && p.kt <= 0 && p.act !== ACT.DODGE && p.act !== ACT.HEAVY) { const w = Math.atan2(mx, mz), d = Math.atan2(Math.sin(w - p.yaw), Math.cos(w - p.yaw)); p.yaw += d * Math.min(1, dt * (p.act ? 6 : 16)); }
  if (i.b & BTN.JUMP && !locked) p.jb = 0.12;
  if (p.jb > 0 && p.coy > 0 && p.kt <= 0) { p.vy = JUMP * (p.big ? 1.05 : 1); p.gr = false; p.coy = p.jb = 0; p.on = 0; p.dv = 0; p.jumped = 1; }
  else if (i.b & BTN.JUMP && !p.gr && p.coy <= 0 && !p.dv && p.kt <= 0 && !locked) { // нырок в воздухе
    const a = l > 0.15 ? Math.atan2(mx, mz) : p.yaw; p.dv = 1; p.jb = 0; p.yaw = a; p.vx = Math.sin(a) * 9.5; p.vz = Math.cos(a) * 9.5; p.vy = Math.max(p.vy, 3.2); p.act = ACT.DODGE; p.at = 0; p.dove = 1;
  }
  const slip = p.ball ? 0.9 : W.slip, c = CH[p.ch] || CH[0];
  const sp = VMAX * c.v0 * p.spd * W.speed * (p.act === ACT.HEAVY ? 0.35 : p.act >= 1 && p.act <= 3 ? 0.75 : 1) * (p.carry ? 0.78 : 1) * (p.big ? 0.85 : 1);
  const acc = (p.gr ? 55 * (1 - slip * 0.86) : 20) * (p.kt > 0 ? 0.12 : p.act === ACT.DODGE ? 0.15 : 1) * dt;
  let dx = mx * sp - p.vx, dz = mz * sp - p.vz; const d = Math.hypot(dx, dz);
  if (d > 1e-4) { const k = Math.min(1, acc / d); p.vx += dx * k; p.vz += dz * k; }
  p.vx += W.wind.x * dt * (p.gr ? 1 : 1.5) / c.wt; p.vz += W.wind.z * dt * (p.gr ? 1 : 1.5) / c.wt;
  p.vy = Math.max(-26, p.vy - GRAV * W.grav * dt);
  const r = rad(p), h = tall(p), foot = r * 0.62, y0 = p.y, was = p.on && W.plats.get(p.on);
  if (p.gr && was && was.on !== false) { p.x += was.dx || 0; p.z += was.dz || 0; if (was.dy) p.y += was.dy; }
  p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; p.gr = false; p.on = 0;
  for (const b of W.plats.values()) {
    if (b.on === false || b.ghost) continue;
    const top = b.y + b.hh, bot = b.y - b.hh, ex = p.x - b.x, ez = p.z - b.z;
    if (Math.abs(ex) > b.hw + r || Math.abs(ez) > b.hd + r) continue;
    const inX = Math.abs(ex) < b.hw + foot, inZ = Math.abs(ez) < b.hd + foot;
    if (inX && inZ && p.vy <= 0.01 && Math.max(y0, p.y) >= top - STEP && p.y <= top + 0.02) { // встал сверху
      if (!p.gr || top > p.y) { p.y = top; p.on = b.id; }
      p.gr = true; p.dv = 0; if (p.vy < -8) p.land = -p.vy; p.vy = b.bounce && p.vy < -1 ? (p.gr = false, b.bounce) : 0; continue;
    }
    if (p.y >= top - 0.03 || p.y + h <= bot) continue;
    if (Math.abs(ex) < b.hw && Math.abs(ez) < b.hd && p.vy > 0 && y0 + h <= bot + 0.1) { p.y = bot - h; p.vy = 0; continue; }
    // в стену: выталкиваем круг из прямоугольника
    const nx = Math.max(-b.hw, Math.min(b.hw, ex)), nz = Math.max(-b.hd, Math.min(b.hd, ez)); let qx = ex - nx, qz = ez - nz, q = Math.hypot(qx, qz);
    if (q > r) continue;
    if (q < 1e-5) { const ox = b.hw - Math.abs(ex), oz = b.hd - Math.abs(ez); if (ox < oz) { qx = Math.sign(ex) || 1; qz = 0; p.x = b.x + qx * (b.hw + r); } else { qz = Math.sign(ez) || 1; qx = 0; p.z = b.z + qz * (b.hd + r); } }
    else { qx /= q; qz /= q; p.x += qx * (r - q); p.z += qz * (r - q); }
    const vn = p.vx * qx + p.vz * qz; if (vn < 0) { const e = p.ball ? 1.7 : p.kt > 0 ? 1.35 : 1; p.vx -= vn * qx * e; p.vz -= vn * qz * e; }
  }
}
// есть ли опора под точкой: высота верха или null
export function floorAt(W, x, z, y = 1e9, m = 0) { let t = null; for (const b of W.plats.values()) if (b.on !== false && !b.ghost && !b.wall && Math.abs(x - b.x) <= b.hw - m && Math.abs(z - b.z) <= b.hd - m) { const k = b.y + b.hh; if (k <= y + 0.5 && (t === null || k > t)) t = k; } return t; }
