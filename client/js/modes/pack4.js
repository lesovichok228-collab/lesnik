// Пак 4, вид: «кажется началось», «Суп варить будем», «Чудовище». Модели из простых тел, собранных в одну сетку с цветом в вершинах.
const THREE = globalThis.THREE, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, R = Math.random, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rr = (a, b) => a + R() * (b - a);
// ---------- сборщик моделей
const M4 = new THREE.Matrix4(), QT = new THREE.Quaternion(), EU = new THREE.Euler(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), CL = new THREE.Color();
let mat, matIn; const vmat = () => (mat ||= new THREE.MeshLambertMaterial({ vertexColors: true, color: '#cdc8d2' }));
class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; }
  at(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { this.m = new THREE.Matrix4().compose(V1.set(x, y, z), QT.setFromEuler(EU.set(rx, ry, rz)), V2.set(1, 1, 1)); return this; }
  _v(q, col) { V1.set(q[0], q[1], q[2]); V2.set(q[3], q[4], q[5]); if (this.m) { V1.applyMatrix4(this.m); V2.transformDirection(this.m); } this.p.push(V1.x, V1.y, V1.z); this.n.push(V2.x, V2.y, V2.z); this.c.push(col.r, col.g, col.b); }
  grid(nu, nv, f, col) { // f(u,v) -> [x,y,z,nx,ny,nz], col строка или (u,v)->строка
    const pt = []; for (let i = 0; i <= nu; i++) { pt.push([]); for (let j = 0; j <= nv; j++) pt[i].push(f(i / nu, j / nv)); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { CL.set(typeof col === 'function' ? col((i + 0.5) / nu, (j + 0.5) / nv) : col); for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) this._v(pt[i + a][j + b], CL); } return this;
  }
  // округлая глыба: p=2 шар, p=5 почти коробка
  blob(a, b, d, p, col, seg = 14, wob) {
    const P = v => Math.sign(v) * Math.pow(abs(v), 2 / p);
    return this.grid(seg, Math.max(6, seg * 0.6 | 0), (u, v) => { const t = u * TAU, f = (0.5 - v) * PI, cf = cos(f), x = P(cf) * P(sin(t)), y = P(sin(f)), z = P(cf) * P(cos(t)), k = wob ? wob(x, y, z) : 1, g = q => Math.sign(q) * Math.pow(abs(q), p - 1); let nx = g(x) / a, ny = g(y) / b, nz = g(z) / d; const l = Math.hypot(nx, ny, nz) || 1; return [x * a * k, y * b * k, z * d * k, nx / l, ny / l, nz / l]; }, col);
  }
  // тело вращения вокруг y: точки [r,y] сверху вниз
  lathe(pts, col, seg = 14, a0 = 0, a1 = TAU) {
    const n = pts.length - 1; for (let j = 0; j < n; j++) { const [r0, y0] = pts[j], [r1, y1] = pts[j + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y0 - y1) / l, ny = (r1 - r0) / l; const cc = Array.isArray(col) ? col[j] : col;
      this.grid(seg, 1, (u, v) => { const a = a0 + (a1 - a0) * u, r = r0 + (r1 - r0) * v; return [sin(a) * r, y0 + (y1 - y0) * v, cos(a) * r, sin(a) * nr, ny, cos(a) * nr]; }, typeof cc === 'function' ? u => cc(u) : cc); } return this;
  }
  box(w, h, d, col, top) { for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) { const n = [0, 0, 0]; n[ax] = s; const u = (ax + 1) % 3, v = (ax + 2) % 3, H = [w, h, d]; CL.set(ax === 1 && s > 0 && top ? top : col); const q = (a, b) => { const o = [0, 0, 0]; o[ax] = s * H[ax]; o[u] = a * H[u] * s; o[v] = b * H[v]; return [...o, ...n]; }; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) this._v(q(a, b), CL); } return this; }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.userData.keep = 1; return g; }
}
const GEO = {}; // сетки живут между раундами
const geo = (k, f) => (GEO[k] ||= (() => { const K = new Kit(); f(K); return K.geo(); })());
const mesh = (k, f, m) => new THREE.Mesh(geo(k, f), m || vmat());
const F = (c, n, ...a) => { try { c.fx?.[n]?.(...a); } catch (e) { /* эффект не важнее игры */ } }, snd = (c, n, o) => { try { c.audio?.play?.(n, o || {}); } catch (e) { /* */ } }, shake = (c, n) => { try { c.stage?.shake?.(n); } catch (e) { /* */ } };
// надпись над головой: рисуем сами, чтобы не зависеть от сцены
const label = (t, size, col) => { const cv = document.createElement('canvas'), g = cv.getContext('2d'), f = "bold 56px 'Press Start 2P', Rubik, Arial, sans-serif"; g.font = f; const w = Math.ceil(g.measureText(t).width) + 28; cv.width = w; cv.height = 84; g.font = f; g.lineJoin = 'round'; g.textBaseline = 'middle'; g.lineWidth = 16; g.strokeStyle = '#1a0f22'; g.strokeText(t, 14, 44); g.fillStyle = col; g.fillText(t, 14, 44); const x = new THREE.CanvasTexture(cv); x.generateMipmaps = false; x.minFilter = THREE.LinearFilter; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: x, transparent: true, depthTest: false })); s.scale.set(size * w / 84, size, 1); s.renderOrder = 9; return s; };
const drop = s => { s.material.map?.dispose(); s.material.dispose(); };
const glow = (col, a) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: a, depthWrite: false, side: THREE.DoubleSide });
const flatRing = (r0, r1, seg = 40) => { const g = new THREE.BufferGeometry(), p = [], ix = []; for (let i = 0; i <= seg; i++) { const a = i / seg * TAU; p.push(sin(a) * r0, 0, cos(a) * r0, sin(a) * r1, 0, cos(a) * r1); if (i < seg) { const b = i * 2; ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g; };
// платформу рисуем сами: an = -1 у записи сцены означает «ящик не рисовать», тени и пол при этом остаются
const plat = (c, id) => c.stage?.plat?.(id) || c.W?.plats.get(id), hide = (c, id) => { const e = c.stage?.plat?.(id); if (e) e.an = -1; };
const gone = b => b.on === false;

// ---------- 1. пол
const TC = [['#ffcf2e', '#ff9418', '#c96a12'], ['#ff7ab8', '#d93a88', '#9c2766'], ['#3fc6ff', '#1c86dc', '#17608f']], HOT = new THREE.Color('#ff3a1e'), WH = new THREE.Color('#ffffff');
const FACE = ['кажется', 'началось'];
const tallZoom = k => (typeof innerWidth === 'number' && innerWidth < innerHeight ? k : 1); // на телефоне отодвигаем камеру, чтобы видеть, куда бежать
const floorV = {
  env: 'city', get zoom() { return tallZoom(1.35); },
  styles: Object.fromEntries([0, 1, 2].map(i => ['tile' + i, { top: TC[i][0], side: TC[i][2] }])),
  build(c) {
    const s = (c.s = { T: new Map(), I: [], op: [1, 1, 1], f: 0 }), by = [[], [], []];
    for (const b of c.mode.pl) { const f = +String(b.st).slice(4) || 0, i = by[f].length, t = { id: b.id, f, i, x: b.x, y: b.y, z: b.z, s: b.on === false ? 2 : b.wob ? 1 : 0, t: b.on === false ? 9 : 0, k: 1, r: rr(-1, 1), q: rr(-1, 1), alt: (Math.round(b.x / 2.12 + 20) + Math.round(b.z / 2.12 + 20)) & 1 }; by[f].push(t); s.T.set(b.id, t); }
    const g = geo('tile', K => { K.at(0, 0, 0).blob(1.02, 0.25, 1.02, 9, (u, v) => (v < 0.34 ? '#ffffff' : '#8d8d99'), 20); K.at(0, 0.235, 0).box(0.8, 0.018, 0.8, '#ffffff', '#ffffff'); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) K.at(x * 0.62, 0.262, z * 0.62).box(0.09, 0.012, 0.09, '#b9b9c6'); });
    by.forEach((L, f) => { const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, color: '#d6d0dc' }), L.length); m.frustumCulled = false; m.renderOrder = f === 0 ? 3 : f === 1 ? 2 : 1; s.I.push({ m, L }); c.group.add(m); });
    s.o = new THREE.Object3D(); this.draw(c, 0.001);
  },
  event(c, e) {
    const s = c.s; if (e.e !== 'pl' || !s) return;
    for (const b of e.pl) { const t = s.T.get(b.id); if (!t) continue; hide(c, b.id); const n = b.on === false ? 2 : b.wob ? 1 : 0; if (n === t.s) continue; t.s = n; t.t = 0; if (n === 0) t.up = 1; else if (n === 2) { t.up = 0; if (R() < 0.5) F(c, 'puffs', t.x, t.y + 0.2, t.z, 3, [1, 0.9, 0.75], 1.6, 0.5, 0.4); const me = c.me(); if (me && Math.hypot(me.x - t.x, me.z - t.z) < 4 && abs(me.y - t.y) < 2) snd(c, 'land', { x: t.x, z: t.z, vol: 0.3, rate: 0.7 }); } else t.jit = R() * 9; }
  },
  draw(c, dt) {
    const s = c.s, me = c.me(), o = s.o; let my = me && !me.out ? me.y : -9; if (!me || me.out) for (const [id, e] of c.ents || []) if (e.x !== undefined && !c.ro?.(id)?.o && e.y < 8) my = Math.max(my, e.y); s.f = my > 2.6 ? 0 : my > -1.9 ? 1 : 2;
    s.I.forEach(({ m, L }, f) => {
      const want = f < s.f ? 0.13 : 1; s.op[f] += (want - s.op[f]) * Math.min(1, dt * 6); m.material.opacity = s.op[f]; m.material.depthWrite = s.op[f] > 0.7; let any = false;
      for (const t of L) {
        t.t += dt; let x = t.x, y = t.y, z = t.z, k = 1, a = 0, b = 0; CL.set(TC[f][t.alt]);
        if (t.s === 1) { const w = Math.min(1, t.t * 2.4); x += sin(c.now * 71 + t.jit) * 0.05; z += cos(c.now * 63 + t.jit) * 0.05; y -= 0.05 + w * 0.07; a = sin(c.now * 47 + t.jit) * 0.05; CL.lerp(HOT, 0.8 + w * 0.2); if (sin(c.now * 34) > 0.45) CL.lerp(WH, 0.45); }
        else if (t.s === 2) { const q = t.t; if (q > 1.1) k = 0; else { y -= 0.12 + q * q * 11; a = t.r * q * 3; b = t.q * q * 3; k = 1 - Math.max(0, q - 0.6) * 1.9; CL.lerp(HOT, 0.8 - q * 0.4); } }
        else if (t.up) { const q = t.t * 3.2; if (q >= 1) t.up = 0; k = q < 1 ? 1 - Math.pow(1 - q, 2) * (1 - q * 1.6) : 1; k = clamp(k, 0, 1.12); }
        o.position.set(x, y, z); o.rotation.set(a, 0, b); o.scale.setScalar(Math.max(0.0001, k)); o.updateMatrix(); m.setMatrixAt(t.i, o.matrix); m.setColorAt(t.i, CL); any = true;
      }
      if (any) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    });
  },
  update(c, dt) { c.now = (c.now || 0) + dt; const s = c.s; if (!s) return; if (!s.hd) { s.hd = 1; for (const t of s.T.values()) hide(c, t.id); } this.draw(c, dt); if (c.phase === 'play' && c.left < 15 && c.left > 0.5 && R() < dt * 2) shake(c, 0.12); },
  dispose(c) { for (const { m } of c.s?.I || []) m.material.dispose(), m.dispose?.(); },
  hud(c) { const s = c.s, me = c.me(); if (!s || !me || me.out) return null; const n = 2 - s.f; return { text: n === 2 ? 'Верхний этаж' : n === 1 ? 'Ниже ещё один этаж' : 'Последний этаж, ниже ничего!', bar: (n + 1) / 3, color: ['#ff3a2a', '#ff7ab8', '#ffd23c'][n] }; },
};

// ---------- 2. суп
const ORG = [1, 0.6, 0.16], YEL = [1, 0.86, 0.35], WHT = [1, 1, 1], GRN = [0.4, 0.8, 0.3];
const FOOD = {
  potato: (K, w, h, d) => { const wob = (x, y, z) => 1 + 0.05 * sin(x * 5 + z * 3) * (1 - abs(y)); K.at(0, -h * 0.75, 0).blob(w * 1.07, h * 1.75, d * 1.07, 4, (u, v) => (v < 0.3 ? '#dda04a' : v < 0.55 ? '#c08034' : '#8a5a28'), 18, wob); for (const [x, z, r] of [[-0.5, 0.3, 0.12], [0.4, -0.4, 0.1], [0.55, 0.45, 0.08], [-0.2, -0.6, 0.09]]) K.at(x * w, h - 0.01, z * d).blob(r, 0.03, r * 0.8, 2, '#8a5a28', 8); },
  carrot: (K, w, h, d) => { const L = w > d, a = L ? w : d, b = L ? d : w; K.at(0, -h * 0.7, 0, 0, L ? 0 : PI / 2).grid(18, 14, (u, v) => { const x = v * 2 - 1, r = Math.pow(1 - Math.pow(abs(x), 6), 0.4) * (0.72 + 0.34 * (x * 0.5 + 0.5)), t = u * TAU, P = q => Math.sign(q) * Math.pow(abs(q), 0.62); return [x * a * 1.05, P(cos(t)) * h * 1.7 * Math.min(1, r * 1.35), -P(sin(t)) * b * 1.05 * r, x * 0.2, cos(t), -sin(t)]; }, (u, v) => ((v * 14 | 0) % 4 === 1 ? '#d9650f' : '#ff8a1e')); for (let i = -2; i <= 2; i++) K.at(0, 0, 0, 0, L ? 0 : PI / 2).m.multiply(new THREE.Matrix4().makeTranslation(a * 1.08, 0.05, i * 0.13).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(i * 0.35, 0, -0.95)))), K.blob(0.1, 0.62 - abs(i) * 0.08, 0.1, 2, i % 2 ? '#3fae3a' : '#64d24a', 7); },
  leaf: (K, w, h, d) => { K.at(0, h - 0.14, 0).grid(20, 6, (u, v) => { const t = u * TAU, r = v, x = cos(t), z = sin(t), e = Math.pow(abs(x), 3) * 0.28; return [x * r * w * 1.18, 0.13 + 0.03 * r * r, -z * r * d * (1.2 - e), 0, 1, 0]; }, (u, v) => (v > 0.8 ? '#3d7a2c' : (u * 20 | 0) % 2 ? '#6fb33f' : '#62a438')); K.at(0, h + 0.02, 0).box(w * 1.12, 0.03, 0.05, '#c6e08a'); for (const s of [-1, 0, 1]) for (const q of [-1, 1]) K.at(s * w * 0.42 + 0.12, h + 0.015, q * d * 0.38, 0, q * 0.75).box(0.03, 0.02, d * 0.4, '#b2d574'); K.at(-w * 1.3, h, 0, 0, 0, 0.3).box(0.28, 0.05, 0.06, '#7a5a2a'); },
  pelmen: (K, w, h, d) => { K.at(0, -0.12, 0).blob(w * 1.12, 0.16, d * 1.12, 2.6, '#e8d3a2', 26, (x, y, z) => 1 + 0.045 * sin(Math.atan2(x, z) * 13)); K.at(0, -0.1, 0).blob(w * 0.98, h + 0.12, d * 0.98, 3.4, (u, v) => (v < 0.35 ? '#fff4d8' : '#f3e0b4'), 18); for (const [x, z] of [[-0.24, 0.3], [0.24, 0.3]]) K.at(x, h + 0.01, z).blob(0.09, 0.03, 0.12, 2, '#2a1c14', 8); K.at(0, h + 0.01, 0.55).box(0.16, 0.02, 0.035, '#2a1c14'); },
  onion: (K, w, h, d) => { K.at(0, -0.3, 0).blob(w * 1.08, h + 0.28, d * 1.08, 3.2, '#c04a8c', 18); [[0.86, '#f6e3f2'], [0.7, '#c86aa8'], [0.6, '#fbeef8'], [0.42, '#c86aa8'], [0.33, '#fdf4fb'], [0.14, '#c86aa8']].forEach(([r, q], i) => K.at(0, h - 0.02 + i * 0.006, 0).blob(w * r, 0.03, d * r, 3, q, 16)); },
};
const DISH = { // посуда: тело доходит до дна, верх ровно по размеру ящика
  pot: (K, w, d, H) => { K.at(0, -H / 2, 0).box(w, H / 2, d, '#d8342c', '#ff6a4a'); K.at(0, -0.16, 0).box(w + 0.14, 0.13, d + 0.14, '#fff2dc'); K.at(0, 0.005, 0).box(w - 0.35, 0.015, d - 0.35, '#e8483a'); for (let i = -4; i <= 4; i++) for (const y of [-0.85, -1.75, -2.65]) if ((i + (y * 10 | 0)) & 1) { K.at(i * w / 4.6, y, d).blob(0.2, 0.2, 0.05, 2, '#fff2dc', 8); K.at(w, y, i * d / 4.6).blob(0.05, 0.2, 0.2, 2, '#fff2dc', 8); K.at(-w, y, i * d / 4.6).blob(0.05, 0.2, 0.2, 2, '#fff2dc', 8); } },
  pan: (K, w, d, H) => { K.at(0, -H / 2, 0).box(w, H / 2, d, '#3a4152', '#59637c'); K.at(0, -0.1, 0).box(w + 0.1, 0.09, d + 0.1, '#7d89a6'); K.at(0, 0.005, 0).box(w - 0.3, 0.012, d - 0.3, '#4a536a'); for (const s of [-1, 1]) K.at(s * (w + 0.35), -0.45, 0).box(0.38, 0.12, 0.55, '#8a4a26'); K.at(0, -0.8, d + 0.02).box(0.5, 0.3, 0.02, '#ffe14a'); },
  bowl: (K, w, d, H) => { K.at(0, -H / 2, 0).box(w, H / 2, d, '#f5f0e2', '#fffaf0'); for (const y of [-0.3, -0.55, -1.15]) K.at(0, y, 0).box(w + 0.03, y < -1 ? 0.12 : 0.06, d + 0.03, '#2f7fe0'); K.at(0, 0.005, 0).box(w - 0.22, 0.012, d - 0.22, '#dcebff'); for (let i = -2; i <= 2; i++) K.at(i * w * 0.4, -0.85, d + 0.02).blob(0.13, 0.13, 0.03, 2, '#e8483a', 8); },
  mug: (K, w, d, H) => { K.at(0, -H / 2, 0).box(w, H / 2, d, '#37b85e', '#7be08a'); K.at(0, -0.09, 0).box(w + 0.06, 0.08, d + 0.06, '#d8ffe0'); K.at(0, 0.005, 0).box(w - 0.2, 0.012, d - 0.2, '#58cc76'); K.at(w + 0.35, -0.65, 0).box(0.36, 0.1, 0.14, '#37b85e'); K.at(w + 0.35, -1.15, 0).box(0.36, 0.1, 0.14, '#37b85e'); K.at(w + 0.65, -0.9, 0).box(0.1, 0.33, 0.14, '#37b85e'); K.at(-0.35, -0.6, d + 0.02).box(0.12, 0.16, 0.03, '#17351f'); K.at(0.35, -0.6, d + 0.02).box(0.12, 0.16, 0.03, '#17351f'); K.at(0, -1, d + 0.02).box(0.4, 0.07, 0.03, '#17351f'); },
  plates: (K, w, d, H) => { const n = H / 0.36 | 0; for (let i = 0; i < n; i++) { const q = i % 3; K.at(0, -0.09 - i * 0.36, 0).box(w - (i ? 0.02 : 0), 0.09, d - (i ? 0.02 : 0), ['#fff8ea', '#5aa8ff', '#ffd23c'][q], i ? undefined : '#fff8ea'); K.at(0, -0.27 - i * 0.36, 0).box(w - 0.2, 0.09, d - 0.2, '#c9c2b4'); } K.at(0, 0.004, 0).box(w - 0.3, 0.01, d - 0.3, '#bfe0ff'); },
  cups: (K, w, d, H) => { const n = H / 0.95 | 0, C = ['#ff8a3c', '#a45cff', '#ff5a8c', '#33c2b0']; for (let i = 0; i < n; i++) { const y = -i * 0.95, q = C[(i + (w * 10 | 0)) % 4]; K.at(0, y - 0.42, 0).box(w - 0.02 * i, 0.42, d - 0.02 * i, q, i ? '#fff' : '#fff3e0'); K.at(0, y - 0.89, 0).box(w - 0.2, 0.055, d - 0.2, '#fff3e0'); K.at((i % 2 ? -1 : 1) * (w + 0.2), y - 0.42, 0).box(0.22, 0.26, 0.09, q); } K.at(0, 0.004, 0).box(w - 0.25, 0.01, d - 0.25, C[(w * 10 | 0) % 4]); },
};
const VEG = [
  K => K.blob(0.42, 0.4, 0.42, 2, '#e8362a', 10).at(0, 0.38, 0).blob(0.2, 0.06, 0.2, 2, '#3fae3a', 8),
  K => K.blob(0.44, 0.36, 0.4, 2.4, '#d9a552', 10),
  K => K.at(0, 0, 0, 0, 0, 0.9).lathe([[0, 0.62], [0.1, 0.55], [0.24, -0.45], [0.16, -0.6], [0, -0.62]], '#ff8a1e', 9),
  K => K.blob(0.4, 0.42, 0.4, 2, (u, v) => ((u * 10 | 0) % 2 ? '#c86aa8' : '#e8a8d4'), 10).at(0, 0.45, 0).blob(0.07, 0.2, 0.07, 2, '#7fbf4a', 6),
  K => K.blob(0.46, 0.44, 0.46, 2.6, (u, v) => ((u * 9 | 0) % 3 ? '#86d04a' : '#b8ee7a'), 10),
];
const VCOL = [[[0.95, 0.2, 0.15]], [[0.9, 0.7, 0.35]], [ORG], [[0.8, 0.4, 0.7]], [GRN]];
const CY = 1.1; // повар выглядывает из-за края
const soupMat = () => new THREE.ShaderMaterial({ transparent: true, uniforms: { t: { value: 0 }, r: { value: 11.2 } }, vertexShader: 'varying vec2 p;uniform float r;void main(){p=position.xz;vec4 w=vec4(position,1.);gl_Position=projectionMatrix*modelViewMatrix*w;}',
  fragmentShader: `varying vec2 p;uniform float t,r;float h(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5);}
  float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  void main(){vec2 q=floor(p*7.)/7.;float l=length(q),a=t*.22*(1.3-l/r);vec2 s=mat2(cos(a),sin(a),-sin(a),cos(a))*q;
  float w=n(s*.8+vec2(t*.15,0.))*.6+n(s*2.1-vec2(0.,t*.3))*.4;vec3 c=mix(vec3(.84,.25,.04),vec3(1.,.54,.1),smoothstep(.25,.75,w));c=mix(c,vec3(1.,.8,.3),step(.72,w)*.75);
  vec2 g=floor(s*.9),f=fract(s*.9)-.5;float k=h(g),b=fract(t*(.35+k*.5)+k*7.),d=length(f+vec2(k-.5,h(g+3.)-.5)*.5);if(k>.5){float R=b*.34;c=mix(c,vec3(1.,.93,.55),step(abs(d-R),.045)*(1.-b));}
  vec2 g2=floor(s*2.2);float k2=h(g2+9.);if(k2>.93&&length(fract(s*2.2)-.5)<.33)c=vec3(.42,.72,.2);
  c=mix(c,vec3(1.,.9,.62),smoothstep(r-1.1,r-.1,l+n(q*2.+t*.4)*.5)*.85);gl_FragColor=vec4(c,1.);}` });
const soupV = {
  env: 'city', get zoom() { return 1.06 * tallZoom(1.25); },
  styles: Object.fromEntries([...Object.keys(FOOD), 'carrot2', ...Object.keys(DISH)].map(k => [k, { top: '#e0b060', side: '#a06a30' }])),
  objects: {
    ladle: { shadow: 2, make(c) { const g = new THREE.Group(), m = mesh('ladle', K => { const n = 9, o = [], i = []; for (let k = 0; k <= n; k++) { const a = k / n * PI / 2; o.push([cos(a) * 2, 1.5 - sin(a) * 2]); i.unshift([cos(a) * 1.85, 1.5 - sin(a) * 1.85]); } K.lathe(o, u => ((u * 20 | 0) % 7 === 0 ? '#ffffff' : '#b9c6dc'), 20); K.lathe([...i], '#7f8ca8', 20); K.lathe([[1.84, 1.5], [2.06, 1.56], [2.06, 1.44]], '#eef4ff', 20); K.at(0, 0.6, 0).lathe([[0, 0], [1.75, 0]].reverse(), '#ff9a2c', 20); K.at(0, 5.3, 4.6, 0.78, 0, 0).box(0.26, 5.4, 0.13, '#cfd9ea'); K.at(0, 8.4, 7.7, 0.78, 0, 0).box(0.42, 1.9, 0.26, '#e8362a'); }); g.add(m); g.userData.m = m; return g; },
      update(o3, o, c, dt) { o3.userData.w = (o3.userData.w || 0) + dt; const m = o3.userData.m; m.rotation.z += ((o.st === 2 ? 0.28 : o.st === 3 ? -0.28 : 0) - m.rotation.z) * Math.min(1, dt * 5); if (o.st >= 2 && R() < dt * 30) F(c, 'spray', o3.position.x, (c.s?.L ?? 0) + 0.2, o3.position.z, 2, [ORG, YEL], 4, 0.3, 0.6); if (o.st >= 2 && !o3.userData.s) { o3.userData.s = 1; snd(c, 'heavy', { x: o.x, z: o.z, rate: 0.6 }); } } },
    veg: { shadow: 0, make() { const g = new THREE.Group(); g.userData.sh = new THREE.Mesh(geoRing(), glow('#ff2a1a', 0.75)); g.userData.sh.rotation.order = 'YXZ'; g.add(g.userData.sh); return g; },
      update(o3, o, c, dt) { const u = o3.userData; if (!u.m) { u.m = mesh('veg' + (o.st % 5), VEG[o.st % 5]); u.m.scale.setScalar(1.35); o3.add(u.m); } u.m.rotation.x += dt * 6; const L = c.s?.L ?? 0, f = c.stage?.floor?.(o.x, o.z, o.y + 0.5), gy = Math.max(L, f ?? L), h = Math.max(0, o3.position.y - gy); u.sh.position.y = gy + 0.08 - o3.position.y; u.sh.scale.setScalar(0.5 + Math.min(1.2, h / 9)); u.sh.material.opacity = clamp(1.1 - h / 14, 0.25, 0.9); } },
  },
  build(c) {
    const s = (c.s = { L: c.info?.S0 ?? -1.7, F: [], t: 0, mk: [], ch: 0 }), g = c.group, k = c.info?.k || 1, r = (s.r = 11 * (0.4 + 0.6 * k) + 0.3);
    for (const b of c.mode.pl) { const base = b.st === 'carrot2' ? 'carrot' : b.st; let m; if (FOOD[base]) { m = mesh('fd' + b.st + b.hw, K => FOOD[base](K, b.hw, b.hh, b.hd)); m.position.set(b.x, b.y, b.z); s.F.push({ id: b.id, m, w: 0, st: b.st }); } else if (DISH[b.st]) { m = mesh('ds' + b.st + b.hw + '_' + b.hd, K => DISH[b.st](K, b.hw, b.hd, 8)); m.position.set(b.x, b.y + b.hh, b.z); } if (m) g.add(m); hide(c, b.id); }
    // суп и кастрюля. Стенка видна только изнутри, поэтому ближний край не загораживает
    const sg = new THREE.BufferGeometry(), p = [0, 0, 0], ix = []; for (let i = 0; i <= 48; i++) { const a = i / 48 * TAU; p.push(sin(a) * r, 0, cos(a) * r); if (i) ix.push(0, i, i + 1); } sg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); sg.setIndex(ix);
    s.soup = new THREE.Mesh(sg, soupMat()); s.soup.material.uniforms.r.value = r; s.soup.position.y = s.L; s.soup.frustumCulled = false; g.add(s.soup);
    const wall = new Kit().lathe([[r, -6], [r, 5.6]], [u => ((u * 60 | 0) % 2 ? '#aebcd6' : '#a2b0cc')], 60), a = 1.15; wall.lathe([[r + 0.55, 5.45], [r + 0.5, 5.85], [r, 5.95], [r - 0.12, 5.6]].reverse(), '#e9f0ff', 44, a, TAU - a); for (const q of [-1, 1]) wall.at(q * (r + 1.2), 4.4, -1).box(1.1, 0.35, 2.1, '#d8342c'), wall.at(q * (r + 0.9), 4.42, -1).box(0.9, 0.36, 1.3, '#26305c');
    const ow = new Kit().lathe([[r - 0.02, 0.12], [r + 0.24, 0.12], [r + 0.24, -0.5], [r + 0.24, -9]], ['#fff2dc', '#fff2dc', u => ((u * 44 | 0) % 11 === 0 ? '#b8281f' : '#d8342c')], 56).geo(); ow.userData = {}; s.out = new THREE.Mesh(ow, vmat()); g.add(s.out);
    // линии внутри кастрюли: видно, как суп поднимается
    for (const y of [0, 1.4, 2.8, 4.2]) wall.at(0, 0, 0).lathe([[r - 0.03, y - 0.05], [r - 0.03, y + 0.05]], u => ((u * 80 | 0) % 2 ? '#e8483a' : '#aebcd6'), 80, a, TAU - a);
    const wg = wall.geo(); wg.userData = {}; g.add((s.wall = new THREE.Mesh(wg, vmat())));
    // повар за кастрюлей
    const chef = (s.chef = new THREE.Group()), body = mesh('chef', K => { K.at(0, 0, 0).blob(4.3, 4.6, 2.6, 2.6, (u, v) => (v > 0.45 && (u * 14 | 0) > 11 | (u * 14 | 0) < 2 ? '#ffffff' : '#f2f4ff'), 18); K.at(0, 5.6, 0.3).blob(2.7, 2.6, 2.4, 2.4, '#ffc79a', 16); K.at(0, 5.3, 2.7).blob(0.7, 0.6, 0.6, 2, '#ff9c7a', 10); for (const q of [-1, 1]) { K.at(q * 0.95, 4.55, 2.45, 0, 0, q * 0.35).blob(1.05, 0.4, 0.45, 2, '#3a2418', 10); K.at(q * 0.95, 6.15, 2.35).blob(0.42, 0.5, 0.25, 2, '#ffffff', 10); K.at(q * 0.88, 6.05, 2.6).blob(0.2, 0.27, 0.12, 2, '#1c1420', 8); K.at(q * 1, 6.95, 2.35, 0, 0, q * 0.3).box(0.55, 0.13, 0.15, '#3a2418'); K.at(q * 2.7, 5.6, 0.2).blob(0.45, 0.7, 0.5, 2, '#ffb588', 8); } K.at(0, 3.9, 2.4).blob(0.5, 0.25, 0.25, 2, '#a8322a', 8); K.at(0, 7.9, 0).lathe([[2.35, 1.5], [2.5, 0.8], [2.45, 0]], '#ffffff', 16); for (let i = 0; i < 6; i++) K.at(sin(i * TAU / 6) * 1.6, 9.9, cos(i * TAU / 6) * 1.4).blob(1.6, 1.4, 1.5, 2, i % 2 ? '#ffffff' : '#eef0ff', 10); K.at(0, 2.9, 2.2).blob(1.1, 0.4, 0.5, 2, '#e8362a', 8); }); chef.add(body); s.arm = [-1, 1].map(q => { const m = mesh('chefarm', K => { K.at(0, -1.6, 0.6, -0.35).blob(0.95, 2.1, 0.95, 2.6, '#ffffff', 10); K.at(0, -3.4, 1.5).blob(0.95, 0.95, 0.95, 2, '#ffc79a', 10); }); m.position.set(q * 4, 3.4, 0.6); m.rotation.z = q * 0.5; chef.add(m); return m; }); chef.scale.setScalar(0.8); chef.position.set(0, CY, -r - 3.4); g.add(chef);
  },
  event(c, e) {
    const s = c.s; if (!s) return;
    if (e.e === 'pl') for (const b of e.pl) hide(c, b.id);
    else if (e.e === 'boil') { F(c, 'spray', e.x, e.y + 0.2, e.z, 16, [ORG, YEL, [1, 0.35, 0.1]], 6.5, 0.34, 0.9, 1, 1.4); F(c, 'puffs', e.x, e.y + 0.5, e.z, 8, WHT, 2, 1, 0.8, 2.2); snd(c, 'splat', { x: e.x, z: e.z, rate: 0.7 }); if (e.id === c.myId) { shake(c, 0.7); c.toast?.(e.o ? 'СВАРИЛСЯ' : e.n > 1 ? 'ГОРЯЧО! Ещё раз, и ты бульон' : 'ГОРЯЧО!'); } const q = c.ent(e.id); try { c.audio?.cry?.(q?.ch ?? c.ro?.(e.id)?.ch, { x: e.x, z: e.z, vol: 0.7 }); } catch (x) { /* */ } if (q?.actor) F(c, 'trail', q.actor.o); if (e.id === c.myId) s.burn = e.n || 3; }
    else if (e.e === 'veg') { s.ch = 0.5; F(c, 'spray', e.x, e.y + 0.3, e.z, 9, e.w ? [ORG, YEL] : [...VCOL[e.k % 5], WHT], 4.5, 0.28, 0.6); if (e.w) F(c, 'puffs', e.x, e.y + 0.2, e.z, 3, WHT, 1, 0.7, 0.6, 1.5); snd(c, 'splat', { x: e.x, z: e.z, vol: 0.45, rate: e.w ? 0.6 : 1.1 }); }
    else if (e.e === 'clang') { F(c, 'hit', e.x, e.y + 1, e.z, { heavy: true }); snd(c, 'whack', { x: e.x, z: e.z, rate: 0.55 }); if (e.id === c.myId) shake(c, 0.8); }
    else if (e.e === 'mark') { const m = new THREE.Mesh(flatRing(0.82, 1), glow('#ff1e1e', 0.95)), d = new THREE.Mesh(flatRing(0, 1), glow('#ff3a1a', 0.35)); const g = new THREE.Group(); g.add(m, d); g.position.set(e.x, e.y + 0.09, e.z); m.scale.setScalar(e.r); c.group.add(g); s.mk.push({ g, d, t: 0, T: e.t, r: e.r }); snd(c, 'heavy', { x: e.x, z: e.z, rate: 0.5, vol: 0.6 }); }
    else if (e.e === 'boom' && e.k === 'slap') { shake(c, 0.8); F(c, 'slam', e.x, e.y, e.z, 2.7); }
  },
  update(c, dt) {
    const s = c.s; if (!s) return; s.t += dt; const L = c.data?.L; if (L !== undefined) s.L += (L - s.L) * Math.min(1, dt * 8); s.soup.position.y = s.L + sin(s.t * 1.7) * 0.03; s.out.position.y = s.L; s.soup.material.uniforms.t.value = s.t;
    if (!s.hd) { s.hd = 1; for (const b of c.mode.pl) hide(c, b.id); }
    for (const f of s.F) { const b = plat(c, f.id); if (!b) continue; const k = Math.min(1, dt * 14); f.m.position.x += (b.x - f.m.position.x) * k; f.m.position.y += (b.y - f.m.position.y) * k; f.m.position.z += (b.z - f.m.position.z) * k; f.w += dt; const a = b.wob ? 0.11 : 0.035; f.m.rotation.set(sin(f.w * (b.wob ? 9 : 1.6) + f.id) * a, 0, cos(f.w * (b.wob ? 8 : 1.3) + f.id * 2) * a); }
    if (R() < dt * 9) { const a = R() * TAU, r = Math.sqrt(R()) * (s.r - 1); F(c, 'puffs', sin(a) * r, s.L + 0.2, cos(a) * r, 1, [1, 0.97, 0.9], 0.3, rr(0.7, 1.2), 1.3, 2); } if (R() < dt * 12) { const a = R() * TAU, r = rr(5.5, s.r - 0.8); F(c, 'spray', sin(a) * r, s.L + 0.05, cos(a) * r, 2, [YEL, ORG], 1.6, 0.22, 0.5, 1, 1.6); }
    s.mk = s.mk.filter(m => { m.t += dt; m.d.scale.setScalar(Math.max(0.01, m.r * Math.min(1, m.t / m.T))); m.g.visible = m.t % 0.2 < 0.15; if (m.t < m.T + 0.1) return true; c.group.remove(m.g); return false; });
    s.ch = Math.max(0, s.ch - dt); s.chef.position.y = CY + sin(s.t * 2.2) * 0.25; s.chef.rotation.z = sin(s.t * 1.1) * 0.04; s.arm.forEach((m, i) => { const q = i ? 1 : -1, w = i === (s.t * 1.3 | 0) % 2 ? s.ch * 2 : 0; m.rotation.x += ((-0.5 - w * 1.7) - m.rotation.x) * Math.min(1, dt * 12); m.rotation.z = q * (0.5 + sin(s.t * 2 + i) * 0.1); });
  },
  dispose(c) { c.s?.soup.material.dispose(); },
  hud(c) { const s = c.s, me = c.me(); if (!s || !me || me.out) return null; const h = me.y - s.L; return { text: s.burn ? (s.burn > 1 ? 'Ожогов: 2 из 3' : 'Ожогов: 1 из 3') : h < 0.8 ? 'Суп у самых пяток!' : 'Суп поднимается', big: h < 0.45 && h > -0.5, bar: clamp(h / 3.5, 0, 1), color: h < 0.8 ? '#ff3a1e' : h < 1.8 ? '#ff9a2c' : '#6fe04a' }; },
};
let RG; const geoRing = () => { if (!RG) { RG = flatRing(0.7, 1, 24); RG.userData.keep = 1; } return RG; };

// ---------- 3. чудовище
const arrow = () => { const m = new THREE.Mesh(geo('arrow', K => { K.at(0, 0, 0).lathe([[0.26, 0.4], [0.26, 0.38], [0, 0]], '#ffe14a', 4); K.at(0, 0.58, 0).box(0.09, 0.18, 0.09, '#ffe14a'); }), (matIn ||= new THREE.MeshBasicMaterial({ vertexColors: true }))); m.name = 'arr'; return m; };
const item = (k, f, y) => ({ make() { const g = new THREE.Group(), m = mesh('it' + k, f); m.position.y = y; g.add(m, (g.userData.a = arrow())); g.userData.m = m; return g; }, update(o3, o, c, dt) { const u = o3.userData; u.t = (u.t || R() * 6) + dt; const low = abs(o.y) < 0.4; u.a.visible = low && c.phase !== 'result'; u.a.position.y = 1.35 + sin(u.t * 5) * 0.14; u.a.rotation.y += dt * 3; const fly = o.y > 0.6 && (abs(o.x - (u.x ?? o.x)) + abs(o.z - (u.z ?? o.z))) > 0.02; u.x = o.x; u.z = o.z; if (fly) { u.m.rotation.x += dt * 12; if (R() < dt * 25) F(c, 'puffs', o3.position.x, o3.position.y, o3.position.z, 1, WHT, 0.3, 0.45, 0.35, 0.2); } else u.m.rotation.x *= 1 - Math.min(1, dt * 8); if (k === 'bomb' && R() < dt * 14) F(c, 'spray', o3.position.x + 0.1, o3.position.y + 1.02, o3.position.z, 1, [YEL, ORG], 1.6, 0.2, 0.3); } });
const bossV = {
  env: 'clouds', get zoom() { return tallZoom(1.2); },
  styles: { arena: { top: '#f4c24e', side: '#a8502a', pattern: 'checker' }, rim: { top: '#e85a3c', side: '#7a2a24', pattern: 'stripes' }, crate: { top: '#c98a4b', side: '#8f5a2a', pattern: 'crate' } },
  objects: {
    bomb: item('bomb', K => { K.blob(0.46, 0.46, 0.46, 2, (u, v) => (v < 0.4 && u > 0.05 && u < 0.18 ? '#8a93b8' : '#262a3e'), 14); K.at(0, 0.45, 0).lathe([[0.14, 0.12], [0.16, 0]], '#8f97b4', 8); K.at(0.04, 0.62, 0, 0, 0, -0.4).box(0.03, 0.11, 0.03, '#d8b070'); K.at(-0.15, 0.08, 0.42).blob(0.08, 0.1, 0.05, 2, '#ffffff', 6); K.at(0.15, 0.08, 0.42).blob(0.08, 0.1, 0.05, 2, '#ffffff', 6); }, 0.46),
    melon: item('melon', K => K.blob(0.56, 0.48, 0.48, 2.1, u => ((u * 16 | 0) % 2 ? '#2f8a34' : '#7ed24a'), 16).at(0.55, 0.1, 0, 0, 0, -0.6).blob(0.05, 0.16, 0.05, 2, '#8a5a28', 6), 0.48),
    brick: item('brick', K => { K.box(0.52, 0.24, 0.28, '#c4482c', '#e0683c'); for (const x of [-0.3, 0, 0.3]) K.at(x, 0.24, 0).blob(0.1, 0.02, 0.14, 2.5, '#6a2214', 8); K.at(0, 0, 0.285).box(0.4, 0.03, 0.005, '#e88a5c'); }, 0.24),
  },
  build(c) {
    const s = (c.s = { gi: c.info?.gi, hp: 100, hs: 100, wv: [], t: 0, fl: 0 }), g = c.group, r = c.info?.r || 8.6;
    // круг на полу и угловые столбы с флагами
    const d = (s.deco = new THREE.Mesh(flatRing(r * 0.5, r * 0.54, 56), glow('#fff2c8', 0.75))); d.position.y = 0.025; const d2 = new THREE.Mesh(flatRing(0, r * 0.16, 30), glow('#e85a3c', 0.6)); d2.position.y = 0.025; g.add(d, d2);
    const q = r * 0.72; for (const [x, z, k] of [[-1, -1, 0], [1, -1, 1], [1, 1, 2], [-1, 1, 3]]) { const m = mesh('post' + (k & 1), K => { K.at(0, -0.4, 0).lathe([[0.2, 1.1], [0.24, 0]], u => ((u * 8 | 0) % 2 ? '#fff2dc' : '#e8362a'), 8); K.at(0, 0.85, 0).blob(0.3, 0.3, 0.3, 2, k & 1 ? '#ffe14a' : '#4fd0ff', 10); }); m.position.set(x * (q + 0.32), 0, z * (q + 0.32)); g.add(m); }
    // метка великана: рога, кольцо под ногами, имя
    const G = (s.G = new THREE.Group()); s.horn = mesh('horns', K => { for (const e of [-1, 1]) { K.at(e * 0.42, 0, 0, 0, 0, -e * 0.75).lathe([[0, 0.62], [0.09, 0.4], [0.17, 0]], ['#fff6dc', '#f0d49a'], 8); K.at(e * 0.36, -0.12, 0.38, 0, 0, e * 0.45).box(0.26, 0.07, 0.07, '#c81e14'); } }); s.ring = new THREE.Mesh(flatRing(0.86, 1.06, 36), glow('#ff2a1a', 0.85)); s.ring.position.y = 0.05; G.add(s.horn, s.ring); s.tag = label('ЧУДОВИЩЕ', 0.75, '#ff5a3a'); G.add(s.tag); g.add(G);
  },
  tell(c) { const s = c.s; if (!c.myId || !s.gi) return; if (s.gi === c.myId) c.toast?.('ТЫ ЧУДОВИЩЕ! Хватай и выкидывай всех'); else c.toast?.('ВАЛИТЕ ЧУДОВИЩЕ! Хватай бомбу и кидай'); },
  event(c, e) {
    const s = c.s; if (!s) return;
    if (e.e === 'giant') { s.gi = e.id; s.told = 0; }
    else if (e.e === 'stomp') { F(c, 'slam', e.x, e.y, e.z, 2.4); shake(c, 0.8); snd(c, 'slam', { x: e.x, z: e.z }); const m = new THREE.Mesh(geo('wave', K => K.lathe([[0.86, 0.02], [0.95, 0.5], [1, 0.42], [1.02, 0.02]], ['#ffe9a8', '#ffffff', '#ff9a2c'], 40)), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })); m.position.set(e.x, e.y, e.z); m.scale.set(1, 1, 1); c.group.add(m); s.wv.push({ m, t: 0, r: e.r }); }
    else if (e.e === 'ouch') { s.hp = e.h; s.fl = 0.25; const q = c.ent(e.id); q?.actor?.flash?.(); if (e.k >= 4) { F(c, 'hit', e.x, e.y, e.z, { heavy: true }); shake(c, 0.35); } F(c, 'spray', e.x, e.y, e.z, 3 + e.k * 2, [[1, 0.25, 0.2], YEL, WHT], 4.5, 0.26, 0.6, 3); if (e.k >= 2) { const p = label('-' + Math.round(e.k), 0.9, '#ffe14a'); p.position.set(e.x, e.y + 1.2, e.z); c.group.add(p); (s.nm ||= []).push({ p, t: 0 }); } }
    else if (e.e === 'smash') { if (e.k === 'melon') { F(c, 'spray', e.x, e.y + 0.4, e.z, 18, [[1, 0.22, 0.28], [1, 0.4, 0.45], [0.35, 0.75, 0.25], [0.1, 0.08, 0.1]], 6, 0.32, 0.9); snd(c, 'splat', { x: e.x, z: e.z }); } else if (e.k === 'brick') { F(c, 'spray', e.x, e.y + 0.3, e.z, 14, [[0.8, 0.3, 0.18], [0.95, 0.5, 0.3]], 5.5, 0.3, 0.9); F(c, 'puffs', e.x, e.y, e.z, 5, [0.9, 0.7, 0.55], 1.6, 0.6, 0.5); snd(c, 'whack', { x: e.x, z: e.z, rate: 0.6 }); } }
    else if (e.e === 'squash') { const q = c.ent(e.id); if (q) { F(c, 'dust', q.x, q.y, q.z); if (q.actor) F(c, 'stars', q.actor.o, 1); } snd(c, 'land', { x: q?.x, z: q?.z }); }
    else if (e.e === 'down') { s.dead = 1; s.hp = 0; shake(c, 1.4); if (!e.f) { F(c, 'slam', e.x, 0, e.z, 6); F(c, 'boom', e.x, 1, e.z, 3, 'boom'); } F(c, 'confetti', clamp(e.x, -9, 9), 2.5, clamp(e.z, -9, 9), 60, 1.3); snd(c, 'boom', { x: e.x, z: e.z, rate: 0.6 }); }
  },
  update(c, dt) {
    const s = c.s; if (!s) return; s.t += dt; if (!s.told && c.phase === 'play' && c.t > 0.8) { s.told = 1; if (c.t < 8) this.tell(c); } const d = c.data; if (d) { s.gi = d.g || s.gi; if (!s.dead) s.hp = d.h; } s.hs += (s.hp - s.hs) * Math.min(1, dt * 7); s.fl = Math.max(0, s.fl - dt);
    const e = c.ent(s.gi), ok = !!e && !s.dead && !(c.ro?.(s.gi)?.o) && e.x !== undefined; s.G.visible = ok;
    if (ok) { const o = e.actor?.o, h = 3.75; s.G.position.set(o ? o.position.x : e.x, o ? o.position.y : e.y, o ? o.position.z : e.z); s.horn.position.y = h; s.horn.rotation.y = e.yaw || 0; s.horn.scale.setScalar(1.35 + (s.fl > 0 ? 0.35 : 0)); if (s.tag) s.tag.position.set(0, h + 1.35, 0); s.ring.scale.setScalar(1.15 + sin(s.t * 7) * 0.08); s.ring.material.opacity = 0.65 + sin(s.t * 7) * 0.25; if (c.phase === 'play' && c.t > 30 && R() < dt * 16) F(c, 'puffs', s.G.position.x + rr(-0.5, 0.5), s.G.position.y + h, s.G.position.z, 1, [1, 0.35, 0.25], 0.5, 0.7, 0.6, 1.6); }
    s.wv = s.wv.filter(w => { w.t += dt; const q = 1 + w.t * 11, k = q / w.r; w.m.scale.set(q, 1.5 * (1.1 - k * 0.6), q); w.m.material.opacity = 0.9 * (1 - k * k); if (k < 1) return true; c.group.remove(w.m); w.m.material.dispose(); return false; });
    if (s.nm) s.nm = s.nm.filter(n => { n.t += dt; n.p.position.y += dt * 1.8; if (n.p.material) n.p.material.opacity = clamp(2 - n.t * 2, 0, 1); if (n.t < 1) return true; c.group.remove(n.p); drop(n.p); return false; });
  },
  dispose(c) { if (c.s?.tag) drop(c.s.tag); for (const n of c.s?.nm || []) drop(n.p); },
  hud(c) { const s = c.s; if (!s || !s.gi) return null; const d = c.data || {}, me = s.gi === c.myId, l = d.l?.find(x => x[0] === c.myId)?.[1]; const txt = me ? `Ты чудовище! Осталось выкинуть: ${d.s ?? '?'}` : `Чудовище${l > 1 ? `. Твоих попыток: ${l}` : l === 1 ? '. Последняя попытка!' : ''}`; return { text: txt, big: c.t < 5, bar: clamp(s.hs / 100, 0, 1), color: s.fl > 0 ? '#ffffff' : s.hs > 50 ? '#ff4a2e' : '#ffb02e' }; },
};
export default { floor: floorV, soup: soupV, boss: bossV };
