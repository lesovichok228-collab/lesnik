// Вид режимов набора 1: фура, утюг, селёдка. Модели собираем из граней с цветом по вершинам, всё в один меш.
const THREE = globalThis.THREE, PI = Math.PI, sin = Math.sin, cos = Math.cos, R = Math.random, rr = (a, b) => a + (b - a) * R(), hex = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
class Mod { // строитель: коробки, призмы, шары
  constructor() { this.p = []; this.n = []; this.c = []; this.o = []; }
  tri(a, b, c, k) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; for (const q of [a, b, c]) { this.p.push(...q); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.c.push(...k); } }
  quad(a, b, c, d, k) { this.tri(a, b, c, k); this.tri(a, c, d, k); }
  // призма: контур [x,z] против часовой, если смотреть сверху при +z вниз; s масштаб верха; m матрица
  prism(pts, y0, y1, color, { s = 1, m = null, top = color, cx = 0, cz = 0, line = 1 } = {}) {
    const k = hex(color), kt = hex(top), V = new THREE.Vector3(), f = (x, y, z) => { V.set(x, y, z); if (m) V.applyMatrix4(m); return [V.x, V.y, V.z]; }, n = pts.length, A = pts.map(([x, z]) => f(x, y0, z)), B = pts.map(([x, z]) => f(cx + (x - cx) * s, y1, cz + (z - cz) * s)), i0 = this.p.length;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.quad(A[i], A[j], B[j], B[i], k); } for (let i = 1; i < n - 1; i++) { this.tri(B[0], B[i], B[i + 1], kt); this.tri(A[0], A[i + 1], A[i], k); }
    if (line) this.o.push([i0, this.p.length]); return this;
  }
  box(x, y, z, w, h, d, color, { rx = 0, ry = 0, rz = 0, s = 1, top = color, line = 1 } = {}) { const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)); m.setPosition(x, y, z); w /= 2; d /= 2; return this.prism([[-w, d], [w, d], [w, -d], [-w, -d]], -h / 2, h / 2, color, { s, m, top, line }); }
  cyl(x, y, z, r, h, color, { rx = 0, ry = 0, rz = 0, s = 1, n = 12, top = color, line = 1 } = {}) { const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)); m.setPosition(x, y, z); return this.prism(circ(r, n), -h / 2, h / 2, color, { s, m, top, line }); }
  ball(x, y, z, a, b, c, color, { n = 10, line = 1, y0 = -1 } = {}) { const k = hex(color), i0 = this.p.length, P = (i, j) => { const u = Math.max(y0 * PI / 2, -PI / 2 + i / 6 * PI), v = j / n * 2 * PI; return [x + cos(u) * sin(v) * a, y + sin(u) * b, z + cos(u) * cos(v) * c]; }; for (let i = 0; i < 6; i++) for (let j = 0; j < n; j++) this.quad(P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), k); if (line) this.o.push([i0, this.p.length]); return this; }
  geo(out = 0) {
    let P = this.p, N = this.n, C = this.c;
    if (out) { // обводка: та же форма, раздутая по сглаженным нормалям, рисуем изнанку
      const Q = [], M = []; for (const [a, b] of this.o) { const S = new Map(), K = i => P[i].toFixed(2) + P[i + 1].toFixed(2) + P[i + 2].toFixed(2); for (let i = a; i < b; i += 3) { const k = K(i), s = S.get(k) || [0, 0, 0]; s[0] += N[i]; s[1] += N[i + 1]; s[2] += N[i + 2]; S.set(k, s); } for (let i = a; i < b; i += 3) { const s = S.get(K(i)), l = Math.hypot(...s) || 1; Q.push(P[i] + s[0] / l * out, P[i + 1] + s[1] / l * out, P[i + 2] + s[2] / l * out); M.push(0, 1, 0); } }
      P = Q; N = M; C = null;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); if (C) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeBoundingSphere?.(); g.userData.keep = 1; return g;
  }
}
const circ = (r, n = 12) => Array.from({ length: n }, (_, i) => [sin(i / n * 2 * PI) * r, cos(i / n * 2 * PI) * r]);
let LAM, INK; const lam = () => (LAM ||= new THREE.MeshLambertMaterial({ vertexColors: true, color: 0xdedede })), ink = () => (INK ||= new THREE.MeshBasicMaterial({ color: 0x1a1226, side: THREE.BackSide }));
const CACHE = {}; // модель строится один раз, дальше только меши на той же геометрии
function model(key, f, line = 0.05) { const c = (CACHE[key] ||= (() => { const m = new Mod(); f(m); return { a: m.geo(), b: line ? m.geo(line) : null }; })()), g = new THREE.Group(); g.add(new THREE.Mesh(c.a, lam())); if (c.b) g.add(new THREE.Mesh(c.b, ink())); return g; }
const TEX = {};
function tex(key, w, h, f, rep) { return (TEX[key] ||= (() => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; f(cv.getContext('2d'), w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })()); }
const FONT = '"Press Start 2P", "Arial Black", Impact, sans-serif';
function word(g, w, h, s, col, sz) { g.font = `900 ${sz}px ${FONT}`; const m = g.measureText(s).width; if (m > w * 0.9) g.font = `900 ${Math.floor(sz * w * 0.9 / m)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = sz * 0.28; g.strokeStyle = '#1a1226'; g.strokeText(s, w / 2, h / 2); g.fillStyle = col; g.fillText(s, w / 2, h / 2); }
const label = (s, col = '#ffe14a') => { const t = tex('l' + s + col, 256, 96, (g, w, h) => word(g, w, h, s, col, 58)), o = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false })); o.renderOrder = 12; o.scale.set(2.67, 1, 1); return o; };
let PLANE; const plane = () => { if (!PLANE) { PLANE = new THREE.PlaneGeometry(1, 1); PLANE.userData.keep = 1; } return PLANE; };
const flat = (map, w, d, y, o = {}) => { const m = new THREE.Mesh(plane(), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, ...o })); m.rotation.x = -PI / 2; m.scale.set(w, d, 1); m.position.y = y; return m; };
const snd = (c, n, o) => { try { c.audio?.play(n, o || {}); } catch (e) {} }, shake = (c, k) => { try { c.stage.shake(k); } catch (e) {} };
const near = (c, x, z) => { const m = c.me?.(); return m ? Math.max(0, 1 - Math.hypot(m.x - x, m.z - z) / 16) : 0.4; };
// всплывающие надписи
let pops = []; const pop = (c, s, x, y, z, col, k = 1) => { if (pops.length > 9) return; const o = label(s, col); o.position.set(x, y, z); c.group.add(o); pops.push({ o, t: 0, k }); };
const popsUp = (c, dt) => { for (const p of pops) { p.t += dt; const s = p.k * (p.t < 0.12 ? 0.4 + p.t * 8 : 1.36 - Math.min(0.3, (p.t - 0.12) * 2)); p.o.scale.set(2.67 * s, s, 1); p.o.position.y += dt * 1.6; p.o.material.opacity = Math.min(1, (1.15 - p.t) * 4); if (p.t > 1.15) c.group.remove(p.o), p.o.material.dispose(); } pops = pops.filter(p => p.t <= 1.15); };
const K = { wht: [1, 1, 1], yel: [1, .8, .1], org: [1, .42, .08], red: [.9, .1, .08], gry: [.55, .58, .66], blk: [.1, .09, .14], dst: [.85, .85, .9], tox: [.36, .78, .08], tox2: [.62, .95, .2], fish: [.55, .75, .9] };
const S = {}; // состояние текущего раунда

// ===== ФУРА
const PAINT = [['#ffc928', 'ДОСТАВКА'], ['#ff5a4a', 'ПЕЛЬМЕНИ'], ['#3fb4ff', 'НАСОСЫ'], ['#59d04a', 'СОЛЯНКА'], ['#ff7ad0', 'СЕЛЁДКА']];
function wheels(m, x, zs, r) { for (const z of zs) for (const s of [-1, 1]) { m.cyl(s * x, r, z, r, 0.36, '#241f30', { rz: PI / 2, n: 10 }); m.cyl(s * (x + 0.19), r, z, r * 0.5, 0.05, '#d8dce8', { rz: PI / 2, n: 8, line: 0 }); } }
function fura(m, col, hl, hw, top) {
  const f = top / 1.72, cb = 1.75 * f, zc = hl - cb / 2; // кабина спереди (+z)
  m.box(0, (0.4 * f + top) / 2, -cb / 2 - 0.06, hw * 2 + 0.08, top - 0.4 * f + 0.04, hl * 2 - cb - 0.1, col, { top: '#fff6dc' });
  m.box(0, 0.42 * f, 0, hw * 1.7, 0.24 * f, hl * 2 - 0.2, '#3a3448'); for (const s of [-1, 1]) m.box(s * (hw + 0.04), 0.62 * f, -cb / 2, 0.06, 0.16 * f, hl * 2 - cb - 0.4, '#fff6dc', { line: 0 });
  m.box(0, (0.3 * f + top) / 2, zc, hw * 2 + 0.1, top - 0.3 * f + 0.04, cb, '#f04438', { top: '#ff7a5a' });
  m.box(0, top * 0.7, hl + 0.03, hw * 1.75, top * 0.36, 0.08, '#bfeaff', { line: 0 }); // стекло со злыми глазами
  for (const s of [-1, 1]) { m.box(s * hw * 0.42, top * 0.7, hl + 0.09, hw * 0.5, top * 0.25, 0.05, '#ffffff', { line: 0 }); m.box(s * hw * 0.34, top * 0.67, hl + 0.13, hw * 0.2, top * 0.16, 0.05, '#15101f', { line: 0 }); m.box(s * hw * 0.42, top * 0.85, hl + 0.14, hw * 0.66, top * 0.08, 0.06, '#15101f', { rz: s * 0.3, line: 0 });
    m.box(s * hw * 0.72, 0.62 * f, hl + 0.06, 0.42 * f, 0.3 * f, 0.12, '#fff7b0'); m.cyl(s * (hw - 0.12), top + 0.28 * f, hl - cb - 0.02, 0.11 * f, 0.7 * f, '#d8dce8', { n: 8 }); m.box(s * (hw + 0.24), top * 0.72, hl - 0.25, 0.3, 0.42 * f, 0.1, '#241f30'); }
  m.box(0, 0.6 * f, hl + 0.05, hw * 0.95, 0.36 * f, 0.1, '#15101f', { line: 0 }); for (let i = -2; i <= 2; i++) m.box(i * hw * 0.18, 0.61 * f, hl + 0.11, hw * 0.13, 0.26 * f, 0.06, '#ffffff', { line: 0 }); // решётка: зубы
  m.box(0, 0.3 * f, hl + 0.1, hw * 2 + 0.2, 0.22 * f, 0.26, '#d8dce8'); m.box(0, top + 0.1 * f, hl - 0.3 * f, hw * 1.1, 0.14 * f, 0.25 * f, '#ffb020');
  wheels(m, hw - 0.12, [hl - 0.85 * f, -hl + 0.7 * f, -hl + 1.65 * f], 0.42 * f);
}
function car(m, col) {
  m.box(0, 0.6, 0, 2.3, 0.62, 3.6, col); m.box(0, 1.08, -0.2, 2.34, 0.5, 2.04, '#bfeaff', { s: 0.93 }); m.box(0, 1.31, -0.2, 2.2, 0.1, 1.96, col); m.box(0, 0.9, -0.2, 2.36, 0.1, 2.2, col, { line: 0 });
  for (const s of [-1, 1]) { m.ball(s * 0.72, 0.72, 1.8, 0.22, 0.22, 0.1, '#fff7b0'); m.box(s * 0.75, 0.7, -1.82, 0.4, 0.2, 0.06, '#ff3030', { line: 0 }); m.box(s * 0.42, 1.08, 0.88, 0.5, 0.26, 0.05, '#ffffff', { line: 0 }); m.box(s * 0.34, 1.05, 0.92, 0.2, 0.18, 0.05, '#15101f', { line: 0 }); }
  m.box(0, 0.5, 1.83, 1, 0.2, 0.06, '#15101f', { line: 0 }); m.box(0, 0.4, 1.86, 2.2, 0.14, 0.16, '#d8dce8'); m.box(0, 0.4, -1.86, 2.2, 0.14, 0.16, '#d8dce8'); m.box(0, 1.46, -0.3, 0.9, 0.22, 0.5, '#ffe14a'); wheels(m, 1.05, [1.1, -1.15], 0.36);
}
const VH = [[3.5, 1.42, 1.72], [1.75, 1.15, 1.3], [7, 2.6, 3.5]];
const truckView = {
  styles: { asf: { top: '#5b6178', side: '#8a4a3c', pattern: 'road' }, fura: { top: '#fff6dc', side: '#f04438', hide: 1 } },
  build(c) {
    pops = []; S.w = new Map(); S.dead = 0; const { S: H, L } = c.info, m = new Mod(), cut = L >= 5 ? 3.6 : 0;
    for (let i = 1; i < L; i++) { const u = i * 3.6 - H; for (let v = -H + 0.5; v < H; v += 1.2) for (const ax of [0, 1]) { if (cut && Math.abs(u) > H - cut + 0.01 && Math.abs(v) > H - cut) continue; const e = cut && Math.abs(Math.abs(u) - (H - cut)) < 0.01 && Math.abs(v) > H - cut; if (e) continue; ax ? m.box(u, 0, v, 0.14, 0.05, 0.6, '#f4f0dc', { line: 0 }) : m.box(v, 0, u, 0.6, 0.05, 0.14, '#f4f0dc', { line: 0 }); } }
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const q = -1.5 + i * 0.5, e = s * (H - 0.75); m.box(q, 0, e, 0.27, 0.06, 1.1, '#ffd21f', { line: 0 }); m.box(e, 0, q, 1.1, 0.06, 0.27, '#ffd21f', { line: 0 }); }
    const g = m.geo(); g.userData.keep = 0; const me = new THREE.Mesh(g, lam()); me.position.y = 0.005; c.group.add(me);
    S.chev = tex('chev', 64, 64, g => { g.fillStyle = '#ff2418'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#ffd9c8'; g.beginPath(); g.moveTo(0, 40); g.lineTo(32, 10); g.lineTo(64, 40); g.lineTo(64, 58); g.lineTo(32, 28); g.lineTo(0, 58); g.fill(); }, true);
  },
  objects: { fura: {
    make(c) { const g = new THREE.Group(), q = new THREE.Group(); g.add(q); g.userData.q = q; return g; },
    update(g, o, c, dt) {
      const u = g.userData, fly = o.st >= 100, st = o.st % 100, k = st & 3, p = PAINT[(st >> 2) % 5], [hl, hw, top] = VH[k];
      if (!u.k) { u.k = 1; u.hx = 0; u.q.add(model('v' + k + (k === 2 ? '' : p[0]), m => (k === 1 ? car(m, p[0]) : fura(m, k === 2 ? '#ffc928' : p[0], hl, hw, top))));
        if (k !== 1) { const t = k === 2 ? 'ОЧЕНЬ БОЛЬШАЯ ФУРА' : p[1], cb = k === 2 ? 3.56 : 1.75, w = hl * 2 - cb - 0.5, mt = tex('t' + t, 512, 128, (g, w, h) => word(g, w, h, t, '#ffffff', 92)); for (const s of [-1, 1, 0]) { const m = new THREE.Mesh(plane(), new THREE.MeshBasicMaterial({ map: mt, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 })); m.scale.set(w, s ? w / 4 * 0.9 : w / 4 * 1.15, 1); m.position.set(s * (hw + 0.075), s ? top * 0.62 : top + 0.045, -cb / 2); if (s) m.rotation.y = s * PI / 2; else { m.rotation.order = 'YXZ'; m.rotation.x = -PI / 2; m.rotation.y = sin(o.yaw) > 0.5 ? -PI / 2 : sin(o.yaw) < -0.5 ? PI / 2 : cos(o.yaw) < 0 ? -PI / 2 : PI / 2; } u.q.add(m); } }
        snd(c, 'truckhorn', { x: o.x * 0.6, z: o.z * 0.6, rate: k === 1 ? 1.5 : k === 2 ? 0.55 : rr(0.85, 1.1), vol: k === 2 ? 1 : 0.7 }); }
      if (fly) { u.f = (u.f || 0) + dt; u.q.rotation.x += dt * 7; u.q.rotation.z += dt * 5; if (R() < dt * 25) c.fx?.puffs?.(g.position.x, g.position.y + 1, g.position.z, 1, K.blk, 0.5, 1.1, 0.7); return; }
      // наклон по дуге прыжка и подскоки на кочках
      const f = sin(o.yaw) * g.position.x + cos(o.yaw) * g.position.z, e = Math.abs(f) - c.info.S - hl, tilt = e > 0 ? Math.atan(0.07 * e) * Math.sign(f) : 0; u.q.rotation.x += (tilt - u.q.rotation.x) * Math.min(1, dt * 12); u.t = (u.t || 0) + dt; u.q.rotation.z = sin(u.t * 31) * 0.012; u.q.scale.y = 1 + sin(u.t * 38) * 0.012;
      if (e < 1 && (u.d = (u.d || 0) + dt) > 0.05) { u.d = 0; const bx = g.position.x - sin(o.yaw) * hl, bz = g.position.z - cos(o.yaw) * hl; c.fx?.puffs?.(bx, 0.4, bz, k === 2 ? 3 : 1, K.dst, 1.2, k === 2 ? 1.4 : 0.8, 0.5); if (k === 2) shake(c, 0.22); }
    } } },
  update(c, dt) {
    popsUp(c, dt); const seen = new Set(); S.t = (S.t || 0) + dt; const H = c.info.S; S.dan = 0; const me = c.me?.();
    for (const [ax, p, dir, w, tl, id] of c.data?.w || []) {
      seen.add(id); let q = S.w.get(id);
      if (!q) { const t = S.chev.clone(); t.needsUpdate = true; const len = H * 2 + 3; t.repeat.set(w > 4 ? 3 : 2, len / 1.8); q = { t, m: new THREE.Mesh(plane(), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })), b: label('!', '#ff3b30') }; q.m.scale.set(w - 0.15, len, 1); q.m.rotation.order = 'YXZ'; q.m.rotation.set(-PI / 2, ax ? (dir > 0 ? PI : 0) : (dir > 0 ? -PI / 2 : PI / 2), 0); q.m.position.set(ax ? p : 0, 0.05, ax ? 0 : p); q.m.renderOrder = 1; q.b.position.set(ax ? p : -dir * (H - 0.4), 1.7, ax ? -dir * (H - 0.4) : p); c.group.add(q.m, q.b); S.w.set(id, q); }
      q.t.offset.y -= dt * 2.6; q.m.material.opacity = tl > 0 ? (sin(S.t * 26) > -0.1 ? 0.88 : 0.3) : 0.28; q.b.visible = tl > 0; const s = 2 + sin(S.t * 26) * 0.35; q.b.scale.set(2.67 * s, s, 1);
      if (me && !me.out && Math.abs((ax ? me.x : me.z) - p) < w / 2 + 0.1 && me.y < 1) S.dan = 1;
    }
    for (const [id, q] of S.w) if (!seen.has(id)) { c.group.remove(q.m, q.b); q.t.dispose(); q.m.material.dispose(); q.b.material.dispose(); S.w.delete(id); }
  },
  event(c, e) {
    if (e.e === 'sbil') { const f = c.fx; f?.q?.(1, e.x, e.y + 1.2, e.z, 1, 2.3, 0.3, K.yel, { rot: R() * 6, par: 12 }); f?.q?.(0, e.x, e.y + 1, e.z, 0.5, 3, 0.35, K.wht, { par: 0.7 }); f?.spray?.(e.x, e.y + 1, e.z, 18, [K.yel, K.org, K.wht], 8, 0.24, 0.8, 3, 1.2); pop(c, ['БДЫЩ!', 'ФУРА!', 'ХРЯСЬ!', 'УЛЕТЕЛ!'][(R() * 4) | 0], e.x, e.y + 2.6, e.z, '#ffe14a', 1.3); const m = c.me?.(); shake(c, m && m.id === e.id ? 1.2 : 0.3 + 0.4 * near(c, e.x, e.z)); snd(c, 'whack', { x: e.x, z: e.z, rate: 0.6, vol: 1 }); snd(c, 'fly', { x: e.x, z: e.z }); }
  },
  hud: c => (S.dan ? { text: 'УЙДИ С ПОЛОСЫ!', big: 1, color: '#ff3b30' } : null),
  dispose() { for (const q of S.w?.values() || []) q.t.dispose(); S.w = new Map(); pops = []; },
};

// ===== УТЮГ И КОМПАНИЯ
const NOSE = [[0, 1.5], [0.42, 1.12], [0.74, 0.55], [0.86, -0.1], [0.86, -1.15], [-0.86, -1.15], [-0.86, -0.1], [-0.74, 0.55], [-0.42, 1.12]];
const scl = (k, z = 0) => NOSE.map(([x, y]) => [x * k, y * k + z]);
const THING = [
  m => { m.prism(scl(1.1), 0.02, 0.22, '#c9d2e4', { top: '#eef3ff' }); m.prism(scl(1.02), 0.22, 0.75, '#ff4a5e', { s: 0.93 }); m.prism(scl(0.95), 0.75, 1.24, '#ff6b7c', { s: 0.72, cz: -0.25, top: '#ffd0d6' });
    m.box(0, 1.55, 0.35, 0.3, 0.7, 0.28, '#2b2440', { rx: 0.3 }); m.box(0, 1.55, -0.85, 0.3, 0.75, 0.28, '#2b2440'); m.box(0, 1.92, -0.25, 0.42, 0.28, 1.7, '#3a3158'); m.cyl(0, 1.32, -0.2, 0.26, 0.18, '#ffe14a', { n: 10 }); m.cyl(0.25, 1.9, -1.35, 0.09, 0.9, '#2b2440', { rx: 1.2, n: 6 });
    for (const s of [-1, 1]) { m.ball(s * 0.42, 0.68, 0.98, 0.22, 0.24, 0.17, '#ffffff', { line: 0 }); m.ball(s * 0.4, 0.66, 1.12, 0.1, 0.13, 0.08, '#15101f', { line: 0 }); m.box(s * 0.44, 0.93, 1.05, 0.44, 0.1, 0.12, '#15101f', { rz: s * 0.4, ry: s * 0.6, line: 0 }); } },
  m => { const T = [[0, 1.75], [0.65, 1.6], [0.95, 1.1], [0.95, -1.1], [0.65, -1.6], [0, -1.75], [-0.65, -1.6], [-0.95, -1.1], [-0.95, 1.1], [-0.65, 1.6]], q = k => T.map(([x, z]) => [x * k, z * k]); m.prism(q(0.8), 0.18, 0.95, '#ffffff', { s: 1.25 }); m.prism(q(1.08), 0.95, 1.1, '#e6ecfa'); m.prism(q(0.92), 1.1, 1.13, '#b3123f', { line: 0 }); for (const a of [-1, 1]) for (const s of [-1, 1]) m.ball(a * 0.62, 0.14, s * 1.05, 0.16, 0.18, 0.16, '#ffc928'); m.cyl(0, 1.4, -1.5, 0.1, 0.6, '#ffc928', { n: 8 }); m.box(0, 1.68, -1.3, 0.16, 0.16, 0.55, '#ffc928'); for (const s of [-1, 1]) m.cyl(s * 0.32, 1.3, -1.52, 0.13, 0.14, s > 0 ? '#3fb4ff' : '#ff4a3a', { n: 8 }); for (let i = 0; i < 5; i++) m.ball(sin(i * 2.1) * 0.5, 1.16, cos(i * 1.7) * 0.8, 0.2, 0.14, 0.2, '#ff9ab8', { line: 0, n: 7 }); },
  m => { m.cyl(0, 0.2, 0, 1.25, 0.36, '#35304a', { s: 1.14, n: 16 }); m.prism(circ(1.26, 16), 0.38, 0.42, '#4d4666', { line: 0 }); m.box(0, 0.42, 2.1, 0.34, 0.18, 1.6, '#c4503c'); m.cyl(0, 0.42, 2.95, 0.2, 0.18, '#d8dce8', { n: 8 }); for (const [x, z] of [[-0.42, 0.3], [0.45, -0.3]]) { m.cyl(x, 0.45, z, 0.58, 0.07, '#ffffff', { n: 9, line: 0 }); m.ball(x, 0.48, z, 0.27, 0.22, 0.27, '#ffb400', { line: 0 }); } m.box(-0.35, 0.47, -0.65, 0.9, 0.1, 0.24, '#e8604a', { ry: 0.5, line: 0 }); },
  m => { m.box(0, 0.12, 0, 1.75, 0.24, 1.75, '#3a3448'); m.cyl(0, 0.85, 0, 0.8, 1.3, '#28c4b4', { n: 12 }); m.cyl(0, 1.6, 0, 0.92, 0.22, '#ffc928', { n: 12 }); m.cyl(0, 1.95, 0, 0.42, 0.55, '#28c4b4', { n: 10 }); m.cyl(0, 2.28, 0, 0.55, 0.14, '#d8dce8', { n: 10 }); m.cyl(0.95, 0.9, 0, 0.32, 0.75, '#ff7a3a', { rz: PI / 2, n: 10 }); m.cyl(1.35, 0.9, 0, 0.44, 0.14, '#d8dce8', { rz: PI / 2, n: 10 }); m.cyl(-0.25, 1, 0.8, 0.3, 0.12, '#ffffff', { rx: PI / 2, n: 12 }); m.box(-0.2, 1.04, 0.88, 0.06, 0.26, 0.04, '#ff2418', { rz: -0.7, line: 0 }); for (let i = 0; i < 4; i++) m.box(sin(i * PI / 2 + 0.78) * 1.02, 0.28, cos(i * PI / 2 + 0.78) * 1.02, 0.2, 0.14, 0.2, '#ffc928', { line: 0 }); },
];
const GLOW = [[1.2, 1.7], [1.25, 1.95], [1.55, 1.55], [1.1, 1.1]], NAMES = ['БАХ!', 'ВАННА!', 'ДЗЫНЬ!', 'НАСОС!'];
const ironView = {
  styles: { kaf: { top: '#f7f1e0', side: '#d08a5a', pattern: 'tile' }, kafb: { top: '#7fd3e8', side: '#d08a5a', pattern: 'tile' }, crk: { top: '#ff9a4a', side: '#b0402a', pattern: 'crack' }, zhelezo: { top: '#ff6b7c', side: '#c9d2e4', hide: 1 }, zharko: { top: '#ff6b7c', side: '#ff7a3a', hide: 1 } },
  build(c) {
    pops = []; S.sh = new Map(); S.t = 0; S.dan = 0;
    S.disc = tex('disc', 128, 128, g => { const r = g.createRadialGradient(64, 64, 8, 64, 64, 60); r.addColorStop(0, 'rgba(20,8,40,.95)'); r.addColorStop(0.8, 'rgba(20,8,40,.8)'); r.addColorStop(1, 'rgba(20,8,40,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    S.ring = tex('ring', 128, 128, g => { g.strokeStyle = '#ff2418'; g.lineWidth = 9; g.setLineDash([26, 13]); g.beginPath(); g.arc(64, 64, 56, 0, 7); g.stroke(); });
    S.glow = tex('glow', 64, 64, g => { const r = g.createRadialGradient(32, 32, 4, 32, 32, 31); r.addColorStop(0, 'rgba(255,220,90,1)'); r.addColorStop(0.5, 'rgba(255,110,20,.75)'); r.addColorStop(1, 'rgba(255,40,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  },
  objects: { drop: {
    make() { const g = new THREE.Group(), q = new THREE.Group(), s = flat(S.disc, 1, 1, 0.05), r = flat(S.ring, 3, 3, 0.06), w = flat(S.glow, 1, 1, 0.07); w.visible = false; for (const m of [s, r, w]) (m.material.polygonOffset = true), (m.material.polygonOffsetFactor = -4), (m.renderOrder = 1); g.add(q, s, r, w); g.userData = { q, s, r, w, ph: 0, a: 0, k: -1 }; return g; },
    update(g, o, c, dt) {
      const u = g.userData, k = Math.floor(o.st / 10) % 4, ph = o.st % 10; u.a += dt; if (u.k < 0) { u.k = k; u.q.add(model('d' + k, THING[k])); u.rx = rr(2, 4); }
      if (ph !== u.ph) { if (ph === 1) { g.position.y = 0; u.a = 0; u.q.rotation.set(0, 0, 0); } u.ph = ph; }
      u.s.visible = u.r.visible = ph === 0;
      if (ph === 0) { const y = Math.max(0, g.position.y), n = 1 - Math.min(1, y / 26), b = 1.1 + n * 2.9; u.s.scale.set(b, b, 1); u.s.material.opacity = 0.35 + n * 0.6; u.s.position.y = 0.05 - g.position.y; u.r.position.y = 0.06 - g.position.y; const w = 4 + sin(S.t * 20) * 0.35; u.r.scale.set(w, w, 1); u.r.rotation.z += dt * 2; u.r.material.opacity = 0.6 + 0.4 * sin(S.t * 24); u.q.rotation.x = sin(u.a * u.rx) * 0.35 * (1 - n); u.q.rotation.z = cos(u.a * u.rx) * 0.3 * (1 - n); const m = c.me?.(); if (m && !m.out && Math.hypot(m.x - o.x, m.z - o.z) < 2.3) S.dan = 2; u.q.scale.set(1, 1 + n * 0.12, 1); }
      else if (ph === 3) { u.q.rotation.x += dt * 2; u.q.rotation.z += dt * 1.3; u.w.visible = false; }
      else { const s = u.a < 0.5 ? 1 - Math.exp(-u.a * 9) * cos(u.a * 26) * 0.42 : 1; u.q.scale.set(2 - s, s, 2 - s);
        u.w.visible = ph === 1; if (ph === 1) { const z = GLOW[k], p = 1.25 + sin(S.t * 14) * 0.08; u.w.scale.set(z[0] * 2 * p, z[1] * 2 * p, 1); if ((u.st = (u.st || 0) + dt) > 0.07) { u.st = 0; const a = R() * 6.28; c.fx?.puffs?.(g.position.x + sin(a) * 0.9, 0.6 + R() * 0.8, g.position.z + cos(a) * 0.9, 1, k === 3 ? K.fish : K.wht, 0.7, 0.65, 0.75, 2.6); } } }
    } } },
  update(c, dt) { S.t += dt; S.hd = S.dan; S.dan = Math.max(0, S.dan - dt * 14); popsUp(c, dt); },
  event(c, e) {
    const f = c.fx;
    if (e.e === 'boom' && e.k === 'iron') { f?.q?.(3, e.x, 0.06, e.z, 2.1, 2.2, 1.6, K.blk, { flat: 1, rot: R() * 6, a: 0.8 }); f?.q?.(0, e.x, 0.09, e.z, 0.8, e.r * 1.15, 0.4, K.wht, { flat: 1, par: 1.2 }); f?.puffs?.(e.x, 0.25, e.z, 14, K.dst, 6, 0.95, 0.6); f?.spray?.(e.x, 0.3, e.z, 16, [K.wht, K.fish, K.gry], 6, 0.24, 0.8, 1, 1.4, 14); const k = e.r > 4 ? 2 : e.r > 3.5 ? 1 : 0; if (R() < 0.55 || k) pop(c, NAMES[k], e.x, 2.4, e.z, k ? '#7ff0ff' : '#ffe14a', 1.1); shake(c, 0.25 + 0.6 * near(c, e.x, e.z)); snd(c, k === 2 ? 'whack' : 'slam', { x: e.x, z: e.z, rate: 0.8 }); }
    else if (e.e === 'plush') { pop(c, 'ПЛЮЩ!', e.x, 3, e.z, '#ff5a4a', 1.4); f?.q?.(1, e.x, 1, e.z, 0.8, 2, 0.3, K.org, { rot: R() * 6, par: 11 }); }
    else if (e.e === 'psh') { pop(c, 'ПШШ!', e.x, 2, e.z, '#ffffff', 0.9); f?.puffs?.(e.x, 0.8, e.z, 7, K.wht, 2.4, 0.7, 0.6, 2); snd(c, 'trap', { x: e.x, z: e.z, vol: 0.5, rate: 1.5 }); }
    else if (e.e === 'dzyn') { f?.spray?.(e.x, 1, e.z, 8, [K.yel, K.wht], 4, 0.18, 0.4, 3); snd(c, 'whack', { x: e.x, z: e.z, rate: 1.6 }); }
  },
  hud: () => (S.hd > 0 ? { text: 'НАД ТОБОЙ УТЮГ!', big: 1, color: '#ff3b30' } : null),
  dispose() { pops = []; },
};

// ===== СЕЛЁДКА
const fish = m => { m.ball(0, 0, 0, 0.27, 0.38, 0.95, '#7fa8c8'); m.ball(0, -0.09, 0.03, 0.24, 0.3, 0.88, '#e8f2fa', { line: 0 }); m.prism([[0, 0.1], [0.12, -0.55], [-0.12, -0.55]], -0.05, 0.05, '#4d7ea8', { m: new THREE.Matrix4().makeRotationZ(PI / 2).setPosition(0, 0.12, -0.85) }); for (const s of [-1, 1]) { m.box(0, s * 0.26, -1.12, 0.1, 0.52, 0.34, '#4d7ea8', { rx: s * 0.6 }); m.ball(s * 0.2, 0.12, 0.62, 0.1, 0.13, 0.13, '#ffffff', { line: 0, n: 8 }); m.ball(s * 0.27, 0.12, 0.65, 0.05, 0.07, 0.07, '#15101f', { line: 0, n: 6 }); m.box(s * 0.26, -0.05, 0.12, 0.05, 0.2, 0.34, '#4d7ea8', { rx: 0.5, line: 0 }); } m.box(0, 0.4, 0.05, 0.08, 0.26, 0.6, '#4d7ea8', { rx: -0.2 }); m.box(0, -0.12, 0.93, 0.2, 0.06, 0.1, '#c4506a', { line: 0 }); };
const herringView = {
  styles: { prist: { top: '#e2a860', side: '#8a5230', pattern: 'wood' }, rynok: { top: '#4fc3b8', side: '#2a6f78', pattern: 'tile' }, most: { top: '#c98a4b', side: '#7a4a28', pattern: 'wood' }, batut: { top: '#ff5ab4', side: '#ffffff' }, larek: { top: '#ffe14a', side: '#ff6a4a', pattern: 'stripe' }, bochka: { top: '#8fd6ff', side: '#3a8fd0', pattern: 'wood' }, yashik: { top: '#ffc06a', side: '#c98a4b', pattern: 'wood' } },
  build(c) {
    pops = []; S.h = []; S.bits = []; S.t = 0; S.mine = null; const k = c.info.k, G = c.group;
    const tr = tex('tramp', 64, 64, g => { g.strokeStyle = '#fff'; g.lineWidth = 7; for (const r of [27, 15]) { g.beginPath(); g.arc(32, 32, r, 0, 7); g.stroke(); } g.fillStyle = '#ffe14a'; g.beginPath(); g.arc(32, 32, 7, 0, 7); g.fill(); });
    S.tr = []; for (const x of [-1, 1]) for (const z of [-1, 1]) { const m = flat(tr, 1.7, 1.7, 0.1); m.position.x = x * 4.6 * k; m.position.z = z * 4.6 * k; G.add(m); S.tr.push(m); }
    const sg = flat(tex('sign', 256, 128, (g, w, h) => word(g, w, h, 'РЫБА', '#1f8fd0', 74)), 2.6, 1.3, 1.32); G.add(sg);
    for (const [x, z, r] of [[7.9, 7.9, 1.57], [-7.9, -7.9, 1.57], [-7.9, 7.9, 0], [7.9, -7.9, 0]]) { const f = model('fish', fish); f.position.set(x * k, 2.1, z * k); f.rotation.set(0, r, PI / 2); f.scale.setScalar(0.8); G.add(f); }
    for (let i = 0; i < 8; i++) { const f = model('fish', fish); f.visible = false; f.scale.setScalar(0.45); G.add(f); S.bits.push({ f, t: 9, v: [0, 0, 0] }); }
  },
  update(c, dt) {
    S.t += dt; popsUp(c, dt); S.mine = null; const L = c.phase === 'play' ? c.data?.h || [] : [], me = c.me?.();
    S.tr.forEach((m, i) => { const s = 1.7 + sin(S.t * 5 + i) * 0.12; m.scale.set(s, s, 1); });
    for (let i = 0; i < Math.max(L.length, S.h.length); i++) {
      let h = S.h[i]; if (!h) { h = S.h[i] = { g: model('fish', fish), n: new Map(), r: flat(tex('stink', 64, 64, g => { g.strokeStyle = '#7dff2a'; g.lineWidth = 8; g.beginPath(); g.arc(32, 32, 26, 0, 7); g.stroke(); g.fillStyle = 'rgba(110,230,30,.35)'; g.fill(); }), 2.2, 2.2, 0.08), a: 0, f: 0, id: 0 }; c.group.add(h.g, h.r); }
      const d = L[i], e = d && c.ent(d[0]); h.g.visible = h.r.visible = !!e; for (const s of h.n.values()) s.visible = false; if (!e) { h.id = 0; continue; }
      const [id, t, max] = d, H = (e.actor?.H || 1.7), hot = t < 3, y = e.y + H + 0.75 + sin(S.t * 6) * 0.08; if (me && id === me.id && !me.out) S.mine = { t, max };
      if (!h.id) h.g.position.set(e.x, y + 4, e.z); h.id = id; const k = Math.min(1, dt * 16); h.g.position.x += (e.x - h.g.position.x) * k; h.g.position.y += (y - h.g.position.y) * k; h.g.position.z += (e.z - h.g.position.z) * k;
      h.g.rotation.y += dt * (hot ? 9 : 2.5); h.g.rotation.z = sin(S.t * 18) * 0.25; h.g.scale.setScalar(1.15 + (hot ? Math.abs(sin(S.t * 12)) * 0.4 : 0)); h.r.position.set(e.x, Math.max(e.y, 0) + 0.08, e.z); const w = 2.2 + sin(S.t * 8) * 0.25; h.r.scale.set(w, w, 1);
      const v = Math.ceil(t), key = (hot ? 'r' : 'y') + v; let s = h.n.get(key); if (!s) { s = label(String(v), hot ? '#ff3b30' : '#ffffff'); h.n.set(key, s); c.group.add(s); } s.visible = true; const z = hot ? 1.7 + (t % 1) * 0.6 : 1.25; s.scale.set(2.67 * z, z, 1); s.position.set(h.g.position.x, h.g.position.y + 1.05, h.g.position.z);
      if ((h.a += dt) > (hot ? 0.05 : 0.08)) { h.a = 0; const a = R() * 6.28, q = rr(0.3, 0.8); c.fx?.p?.(e.x + sin(a) * q, e.y + rr(0.3, 1.6), e.z + cos(a) * q, sin(a) * 0.4, rr(0.3, 1.1), cos(a) * 0.4, R() < 0.5 ? K.tox : K.tox2, 0.5, rr(0.9, 1.4), rr(0.6, 1), 4, -0.4, 1.5, 0, 0.62); }
      if (hot && v !== h.f) { h.f = v; snd(c, 'tick', { x: e.x, z: e.z }); }
    }
    for (const b of S.bits) if (b.t < 1.6) { b.t += dt; b.v[1] -= 20 * dt; b.f.position.x += b.v[0] * dt; b.f.position.y += b.v[1] * dt; b.f.position.z += b.v[2] * dt; b.f.rotation.x += dt * 9; b.f.rotation.y += dt * 6; b.f.visible = b.t < 1.6; }
  },
  event(c, e) {
    const f = c.fx;
    if (e.e === 'seld') { const p = c.ent(e.id), me = c.me?.(); if (p) { f?.puffs?.(p.x, p.y + 1, p.z, 9, K.tox2, 2.2, 0.8, 0.6); if (e.a && (!me || me.id === e.id || me.id === e.a || R() < 0.3)) pop(c, 'ДЕРЖИ!', p.x, p.y + 3.6, p.z, '#a8ff3a', 0.85); snd(c, 'splat', { x: p.x, z: p.z }); } if (me && me.id === e.id) shake(c, 0.5); }
    else if (e.e === 'bzz') { const y = e.y + 1; f?.q?.(1, e.x, y, e.z, 1.2, 3.4, 0.4, K.tox2, { rot: R() * 6, par: 14 }); f?.q?.(0, e.x, e.y + 0.08, e.z, 0.6, 5, 0.5, K.tox, { flat: 1, par: 1.2 }); f?.puffs?.(e.x, y, e.z, 18, K.tox, 6.5, 1.5, 1.1, 1.6); f?.puffs?.(e.x, y + 0.6, e.z, 10, K.tox2, 3, 1.3, 1.3, 3); f?.spray?.(e.x, y, e.z, 26, [K.fish, K.wht, K.tox2], 9, 0.24, 1, 1, 1.2);
      for (const b of S.bits) { const a = R() * 6.28, v = rr(3, 8); b.t = 0; b.f.visible = true; b.f.position.set(e.x, y, e.z); b.v = [sin(a) * v, rr(6, 12), cos(a) * v]; } pop(c, 'ФУУУ!', e.x, y + 2.2, e.z, '#a8ff3a', 1.9); shake(c, 0.9); snd(c, 'bomb', { x: e.x, z: e.z }); snd(c, 'splat', { x: e.x, z: e.z, rate: 0.6 }); }
  },
  hud: c => { const L = c.data?.h || []; if (S.mine) return { text: 'СЕЛЁДКА У ТЕБЯ! ДОГОНИ И ОТДАЙ', big: 1, bar: Math.max(0, Math.min(1, S.mine.t / S.mine.max)), color: S.mine.t < 3 ? '#ff3b30' : '#8aff3a' }; if (!L.length || c.me?.()?.out) return null; const n = c.ro?.(L[0][0])?.n; return { text: L.length > 1 ? 'Беги от зелёных! Селёдок: ' + L.length : 'Воняет: ' + (n || '?') + '. Беги!', color: '#8aff3a' }; },
  dispose() { S.h = []; S.bits = []; pops = []; },
};
export default { truck: truckView, iron: ironView, herring: herringView };
