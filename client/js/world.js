// Мир: всё из shared/map.js плюс украшения, свет, небо, снег. Цвета считаются «как в файле»,
// поэтому рендереру нужен outputColorSpace = THREE.LinearSRGBColorSpace (как в старой игре).
import { SOLIDS, PICKS, HALF } from '../shared/map.js';
const THREE = globalThis.THREE, PI = Math.PI, sin = Math.sin, cos = Math.cos, hyp = Math.hypot;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), sstep = (a, b, v) => ((v = clamp((v - a) / (b - a), 0, 1)), v * v * (3 - 2 * v));
let seed = 7;
const rnd = (a = 1, b) => { seed = (seed * 48271) % 2147483647; const v = seed / 2147483647; return b == null ? v * a : a + v * (b - a); };
const pick = a => a[(rnd() * a.length) | 0];
const rgb = h => new THREE.Color().setRGB(((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255); // без пересчёта пространства
const FOG = 0x6d80ae, FOGN = 34, FOGF = 175;
const WARM = [1, 0.62, 0.26], COLD = [0.62, 0.78, 1];

// ---------- камера: доля луча до первого препятствия
const WALLS = SOLIDS.filter(s => s.t !== 'fir' && s.t !== 'birch'); // деревья не блокируют: они тают у камеры
/** Доля 0..1 пути от (x0,y0,z0) до (x1,y1,z1), на которой луч упирается в карту; 1 = путь свободен. */
export function rayBlock(x0, z0, y0, x1, z1, y1) {
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, m = 0.18;
  let best = 1;
  // бетонный забор по краю
  if (y0 + dy < 3.2 || y0 < 3.2) {
    const L = HALF - 0.05;
    if (x1 > L && dx > 0) best = Math.min(best, (L - x0) / dx);
    if (x1 < -L && dx < 0) best = Math.min(best, (-L - x0) / dx);
    if (z1 > L && dz > 0) best = Math.min(best, (L - z0) / dz);
    if (z1 < -L && dz < 0) best = Math.min(best, (-L - z0) / dz);
    if (best < 1 && y0 + dy * best > 3.1) best = 1;
  }
  for (let i = 0; i < WALLS.length; i++) {
    const s = WALLS[i];
    let a = 0, b = best, q;
    // высота
    const top = s.h + 0.12;
    if (Math.abs(dy) < 1e-6) { if (y0 > top) continue; }
    else { q = (top - y0) / dy; if (dy > 0) b = Math.min(b, q); else a = Math.max(a, q); }
    if (a >= b) continue;
    if (s.s === 'box') {
      const X = s.hw + m, Z = s.hd + m, ox = x0 - s.x, oz = z0 - s.z;
      if (Math.abs(ox) < X && Math.abs(oz) < Z && y0 < top) continue; // уже внутри: не дёргаем камеру
      if (Math.abs(dx) < 1e-6) { if (Math.abs(ox) > X) continue; }
      else { const u = (-X - ox) / dx, v = (X - ox) / dx; a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v)); }
      if (Math.abs(dz) < 1e-6) { if (Math.abs(oz) > Z) continue; }
      else { const u = (-Z - oz) / dz, v = (Z - oz) / dz; a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v)); }
    } else {
      const r = s.r + m, ox = x0 - s.x, oz = z0 - s.z, A = dx * dx + dz * dz, B = ox * dx + oz * dz, C = ox * ox + oz * oz - r * r;
      if (C < 0 && y0 < top) continue;
      if (A < 1e-9) { if (C > 0) continue; }
      else { const D = B * B - A * C; if (D < 0) continue; q = Math.sqrt(D); a = Math.max(a, (-B - q) / A); b = Math.min(b, (-B + q) / A); }
    }
    if (a < b && a < best) best = a;
  }
  return clamp(best, 0, 1);
}

// ---------- мягкая круглая тень под бойцом
let blobG, blobM;
export function makeBlob(r = 0.62) {
  if (!blobG) {
    blobG = new THREE.PlaneGeometry(2, 2); blobG.rotateX(-PI / 2);
    blobM = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      vertexShader: 'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 v;void main(){float a=1.-smoothstep(.15,1.,length(v));if(a<.01)discard;gl_FragColor=vec4(.03,.05,.13,a*.62);}',
    });
  }
  const m = new THREE.Mesh(blobG, blobM);
  m.scale.set(r, 1, r); m.position.y = 0.035; m.renderOrder = 2;
  return m;
}

// ---------- текстуры
async function loadPack(onP) {
  const r = await fetch(new URL('../assets/tex/tex.bin', import.meta.url));
  if (!r.ok) throw Error('Текстуры не загрузились');
  const buf = await r.arrayBuffer(), n = new DataView(buf).getUint32(0, true);
  const idx = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), T = {}, ks = Object.keys(idx);
  let done = 0;
  await Promise.all(ks.map(k => new Promise((ok, no) => {
    const [o, l] = idx[k], im = new Image(), u = URL.createObjectURL(new Blob([new Uint8Array(buf, 4 + n + o, l)], { type: 'image/webp' }));
    im.onload = () => { URL.revokeObjectURL(u); T[k] = im; onP && onP(0.6 * ++done / ks.length); ok(); };
    im.onerror = () => no(Error('Текстура ' + k)); im.src = u;
  })));
  return T;
}
const TILED = ['snow', 'asph', 'dirt', 'junk', 'logs', 'plank', 'corr', 'rust', 'brick', 'conc2', 'white', 'box'];
function tiled(im) {
  const t = new THREE.Texture(im);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; f(g, w, h); return c; };
const GRAF = ['СИДИМ НЕ БУХТИМ', 'ЧАТ ВЫКЛ.', 'ВСЁ ПЛОХО.', 'ТЫ СЛЕДУЮЩИЙ', 'ГДЕ РЕФ?', 'КАЗЕЛ!', 'ЛЕСНИК ТУТ БЫЛ', 'МХЧ'];
const GRAFC = ['#ffe14a', '#e8503a', '#cfd8ee', '#7de06a', '#ffe14a', '#ff7ab0', '#6ac4ff', '#ffa03a'];
function painted(T) {
  const P = {};
  // плита ПО-2 с ромбами
  P.po2 = cv(160, 96, (g, w, h) => {
    g.drawImage(T.conc, 0, 0, w, h); g.fillStyle = 'rgba(150,158,176,.45)'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(30,34,50,.5)'; g.fillRect(0, 0, 2, h); g.fillRect(w - 2, 0, 2, h); g.fillRect(0, h - 4, w, 4);
    g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(2, 0, w - 4, 3);
    const nx = 5, ny = 4, cw = (w - 12) / nx, ch = (h - 14) / ny;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const x = 6 + (i + .5) * cw, y = 6 + (j + .5) * ch, a = cw / 2 - 1.5, b = ch / 2 - 1;
      for (const [p, q, c] of [[-a, -b, 'rgba(255,255,255,.34)'], [a, -b, 'rgba(235,240,255,.12)'], [-a, b, 'rgba(20,24,44,.22)'], [a, b, 'rgba(14,18,38,.46)']]) {
        g.fillStyle = c; g.beginPath(); g.moveTo(x, y); g.lineTo(x + p, y); g.lineTo(x, y + q); g.fill();
      }
    }
  });
  const win = e => (g, w, h) => {
    g.fillStyle = e ? '#000' : '#5b7f86'; g.fillRect(0, 0, w, h);
    g.fillStyle = e ? '#c98a34' : '#ffd070'; g.fillRect(5, 5, w - 10, h - 10);
    g.fillStyle = e ? '#a86a22' : '#f0a848'; g.fillRect(5, 5, 8, h - 10); g.fillRect(w - 13, 5, 8, h - 10); g.fillRect(5, 5, w - 10, 5);
    g.fillStyle = e ? '#100' : '#dfe8ee'; g.fillRect(w / 2 - 2, 4, 4, h - 8); g.fillRect(4, h * .36, w - 8, 3);
    if (!e) { g.fillStyle = '#eef4ff'; g.fillRect(0, h - 4, w, 4); }
  };
  P.win = cv(48, 48, win(0)); P.wine = cv(48, 48, win(1));
  const oven = e => (g, w, h) => {
    if (e) g.fillStyle = '#000', g.fillRect(0, 0, w, h); else g.fillStyle = '#2a2024', g.fillRect(0, 0, w, h);
    const s = ['#8a2a10', '#d8541a', '#ff9a30', '#ffd860'];
    s.forEach((c, i) => { g.fillStyle = c; for (let x = 4 + i * 2; x < w - 4 - i * 2; x += 2) { const q = (h - 10 - i * 5) * (.55 + .45 * Math.abs(sin(x * 1.7 + i))); g.fillRect(x, h - 3 - q, 2, q); } });
  };
  P.oven = cv(40, 32, oven(0)); P.ovene = cv(40, 32, oven(1));
  P.end = cv(24, 24, g => { g.fillStyle = '#6a4326'; g.beginPath(); g.arc(12, 12, 12, 0, 7); g.fill(); g.fillStyle = '#d9a566'; g.beginPath(); g.arc(12, 12, 10, 0, 7); g.fill(); g.strokeStyle = '#a9743c'; for (const r of [7, 4, 1.5]) { g.beginPath(); g.arc(12, 12, r, 0, 7); g.stroke(); } });
  P.endq = cv(24, 24, g => { g.fillStyle = '#4a2e1c'; g.fillRect(0, 0, 24, 24); g.drawImage(P.end, 0, 0); });
  const bark = (a, b, c) => g => { g.fillStyle = a; g.fillRect(0, 0, 24, 48); for (let i = 0; i < 46; i++) { g.fillStyle = i % 2 ? b : c; const w = c === '#201c24' ? 2 + (i * 7) % 8 : 2, h = c === '#201c24' ? 1 + i % 2 : 4 + (i * 5) % 9; g.fillRect((i * 11) % 24, (i * 17) % 48, w, h); } };
  P.bark = cv(24, 48, bark('#4a3428', '#5d4434', '#33231c')); P.barkb = cv(24, 48, bark('#cfd2d8', '#b4b8c2', '#201c24'));
  GRAF.forEach((s, i) => (P['gr' + i] = cv(s.length * 12 + 12, 30, (g, w, h) => {
    g.font = 'bold 19px "Press Start 2P",monospace'; g.font = 'bold 20px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 5; g.strokeStyle = '#181420'; g.lineJoin = 'round'; g.strokeText(s, w / 2, h / 2, w - 8); g.fillStyle = GRAFC[i]; g.fillText(s, w / 2, h / 2, w - 8);
  })));
  return P;
}
function makeAtlas(T) {
  const items = [], P = painted(T);
  const add = (n, im, e) => items.push({ n, im, e, w: im.width, h: im.height });
  for (const k in T) if (!TILED.includes(k) && k !== 'conc' && !(k.endsWith('e') && T[k.slice(0, -1)])) add(k, T[k], T[k + 'e'] || (/^(s_|neon)/.test(k) ? T[k] : null));
  for (const k in P) if (!(k.endsWith('e') && P[k.slice(0, -1)])) add(k, P[k], P[k + 'e']);
  items.sort((a, b) => b.h - a.h);
  const W = 2048, H = 1024, D = 6, R = {};
  const e = cv(W, H, g => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); }), eg = e.getContext('2d');
  const c = cv(W, H, g => {
    let x = 0, y = 0, row = 0;
    for (const q of items) {
      if (x + q.w + D * 2 > W) { x = 0; y += row; row = 0; }
      const X = x + D, Y = y + D;
      if (Y + q.h + D > H) throw Error('атлас мал');
      // растянутая кромка от протечек в мипах
      if (!/^(fir|bir|gr\d|salam|f_bed|f_tv|end$)/.test(q.n)) for (const t of [6, 4, 2]) g.drawImage(q.im, X - t, Y - t, q.w + t * 2, q.h + t * 2);
      g.clearRect(X, Y, q.w, q.h); g.drawImage(q.im, X, Y);
      if (q.e) { eg.globalAlpha = /^s_/.test(q.n) ? 0.6 : 1; eg.drawImage(q.e, X, Y, q.w, q.h); eg.globalAlpha = 1; }
      R[q.n] = [(X + .3) / W, 1 - (Y + q.h - .3) / H, (X + q.w - .3) / W, 1 - (Y + .3) / H, q.w / q.h];
      x += q.w + D * 2; row = Math.max(row, q.h + D * 2);
    }
  });
  const tx = q => { const t = new THREE.Texture(q); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; };
  return { map: tx(c), emi: tx(e), R };
}

// ---------- сборщик статики: один меш на материал
class Batch {
  constructor(R) { this.R = R; this.m = {}; this.at(0, 0, 0); }
  at(x, y, z, r = 0) { this.X = x; this.Y = y; this.Z = z; this.r = r; this.co = cos(r); this.si = sin(r); return this; }
  tf(p) { return [this.X + p[0] * this.co + p[2] * this.si, this.Y + p[1], this.Z - p[0] * this.si + p[2] * this.co]; }
  g(k) { return this.m[k] || (this.m[k] = { p: [], n: [], u: [], c: [], i: [] }); }
  // mt: имя тайла, имя картинки атласа или 'cut:имя' (деревья)
  quad(mt, P, uv = [0, 0, 1, 1], col = 1, col2 = col, nrm) {
    let key = mt, r = null;
    if (mt.startsWith('cut:')) { key = 'cut'; r = this.R[mt.slice(4)]; } else if (!TILED.includes(mt)) { key = 'atlas'; r = this.R[mt]; }
    if (key === 'cut' || key === 'atlas') if (!r) throw Error('нет ' + mt);
    const G = this.g(key), b = G.p.length / 3, Q = P.map(p => this.tf(p)), U = typeof uv[0] === 'number' ? [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]] : uv;
    const a = Q[0], e = [0, 1, 2].map(i => Q[1][i] - a[i]), f = [0, 1, 2].map(i => Q[2][i] - a[i]);
    let n = nrm;
    if (!n) { n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = hyp(...n) || 1; n = n.map(v => v / l); }
    Q.forEach((q, i) => {
      G.p.push(...q); G.n.push(...n);
      const u = U[i]; r ? G.u.push(r[0] + (r[2] - r[0]) * u[0], r[1] + (r[3] - r[1]) * u[1]) : G.u.push(u[0], u[1]);
      const c = i > 1 ? col2 : col; Array.isArray(c) ? G.c.push(...c) : G.c.push(c, c, c);
    });
    G.i.push(b, b + 1, b + 2); if (Q.length > 3) G.i.push(b, b + 2, b + 3);
    return this;
  }
  // коробка: t имя или {f,b,l,r,t,d}; y низ; s метров на тайл (0 = растянуть)
  box(t, x, y, z, w, h, d, s = 0, col = 1, rot = 0, noDark) {
    if (rot) { const o = [this.X, this.Y, this.Z, this.r], q = this.tf([x, y, z]); this.at(q[0], q[1], q[2], this.r + rot); this.box(t, 0, 0, 0, w, h, d, s, col, 0, noDark); return this.at(...o); }
    const T = typeof t === 'string' ? { f: t, b: t, l: t, r: t, t } : t, a = w / 2, c = d / 2, Y = y + h;
    const U = (m, p, q) => (s && TILED.includes(m) ? [0, 0, p / s, q / s] : [0, 0, 1, 1]), dk = noDark ? col : Array.isArray(col) ? col.map(v => v * .7) : col * .7;
    T.f && this.quad(T.f, [[x - a, y, z + c], [x + a, y, z + c], [x + a, Y, z + c], [x - a, Y, z + c]], U(T.f, w, h), dk, col);
    T.b && this.quad(T.b, [[x + a, y, z - c], [x - a, y, z - c], [x - a, Y, z - c], [x + a, Y, z - c]], U(T.b, w, h), dk, col);
    T.r && this.quad(T.r, [[x + a, y, z + c], [x + a, y, z - c], [x + a, Y, z - c], [x + a, Y, z + c]], U(T.r, d, h), dk, col);
    T.l && this.quad(T.l, [[x - a, y, z - c], [x - a, y, z + c], [x - a, Y, z + c], [x - a, Y, z - c]], U(T.l, d, h), dk, col);
    T.t && this.quad(T.t, [[x - a, Y, z + c], [x + a, Y, z + c], [x + a, Y, z - c], [x - a, Y, z - c]], U(T.t, w, d), col);
    T.d && this.quad(T.d, [[x - a, y, z - c], [x + a, y, z - c], [x + a, y, z + c], [x - a, y, z + c]], U(T.d, w, d), dk);
    return this;
  }
  cyl(mt, x, y, z, r0, r1, h, n = 8, col = 1, s = 0, cap = mt) {
    const m = (c, k) => (Array.isArray(c) ? c.map(v => v * k) : c * k);
    for (let i = 0; i < n; i++) {
      const a = i / n * 2 * PI, b = (i + 1) / n * 2 * PI, k = s ? 2 * PI * r0 / s : 1;
      this.quad(mt, [[x + sin(a) * r0, y, z + cos(a) * r0], [x + sin(b) * r0, y, z + cos(b) * r0], [x + sin(b) * r1, y + h, z + cos(b) * r1], [x + sin(a) * r1, y + h, z + cos(a) * r1]], [i / n * k, 0, (i + 1) / n * k, s ? h / s : 1], m(col, .72), col);
      if (cap && r1 > .01) this.quad(cap, [[x, y + h, z], [x + sin(a) * r1, y + h, z + cos(a) * r1], [x + sin(b) * r1, y + h, z + cos(b) * r1]], [[.5, .5], [.5 + sin(a) / 2, .5 + cos(a) / 2], [.5 + sin(b) / 2, .5 + cos(b) / 2]], cap === mt ? col : 1);
    }
    return this;
  }
  bar(mt, a, b, r, col = 1) {
    const d = [0, 1, 2].map(i => b[i] - a[i]), l = hyp(...d), up = Math.abs(d[1] / l) > .9 ? [1, 0, 0] : [0, 1, 0];
    const cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], nm = v => { const m = hyp(...v); return v.map(t => t / m * r); };
    const u = nm(cr(d, up)), v = nm(cr(u, d)), K = [[1, 1], [-1, 1], [-1, -1], [1, -1]], P = (o, k) => [0, 1, 2].map(i => o[i] + u[i] * k[0] + v[i] * k[1]);
    for (let i = 0; i < 4; i++) { const p = K[i], q = K[(i + 1) % 4]; this.quad(mt, [P(a, q), P(a, p), P(b, p), P(b, q)], [0, 0, 1, l], col); }
    return this;
  }
  // сугроб или куча: гладкий купол
  dome(mt, x, z, rx, rz, h, n = 9, k = 3, j = .15, col = 1, s = 2, y0 = 0, pw = 1.6) {
    const G = this.g(mt), V = [], b = G.p.length / 3;
    for (let q = 0; q <= k; q++) for (let i = 0; i < n; i++) {
      const t = 1 - q / k, a = i / n * 2 * PI + q * .3, e = q === k ? 1 : 1 + (q ? rnd(-j, j) : rnd(-j, 0) * .5);
      V.push([x + sin(a) * rx * t * e, y0 + h * (1 - t ** pw) * (q === 0 ? 1 : 1 + rnd(-j, j)) , z + cos(a) * rz * t * e]);
    }
    for (const v of V) {
      const w = this.tf(v), nx = (v[0] - x) / rx, nz = (v[2] - z) / rz, N = [nx * h / rx * 1.4, 1, nz * h / rz * 1.4], l = hyp(...N);
      G.p.push(...w); G.n.push((N[0] * this.co + N[2] * this.si) / l, N[1] / l, (N[2] * this.co - N[0] * this.si) / l); G.u.push(w[0] / s, (w[2] + w[1]) / s);
      const c = (Array.isArray(col) ? col : [col, col, col]).map(q => q * (mt === 'snow' ? .97 : .8) + q * (mt === 'snow' ? .03 : .2) * ( Math.min(1, (v[1] - y0) / h * 1.5))); G.c.push(...c);
    }
    for (let q = 0; q < k; q++) for (let i = 0; i < n; i++) { const i2 = (i + 1) % n, a = b + q * n + i, c = b + q * n + i2; G.i.push(a, c, c + n); if (q < k - 1) G.i.push(a, c + n, a + n); }
    return this;
  }
  build(mats, parent, lamps, noShadow) {
    for (const k in this.m) {
      const G = this.m[k], g = new THREE.BufferGeometry();
      if (lamps) bake(G, lamps);
      g.setAttribute('position', new THREE.Float32BufferAttribute(G.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(G.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(G.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(G.c, 3)); g.setIndex(G.i);
      const m = new THREE.Mesh(g, mats(k)); m.name = 'w_' + k; m.matrixAutoUpdate = false; m.castShadow = !noShadow; m.receiveShadow = true; parent.add(m);
    }
  }
}
// тёплые пятна света запекаются в цвета вершин
function lampAt(L, x, y, z, nx, ny, nz, out) {
  out[0] = out[1] = out[2] = 0;
  for (const l of L) {
    const dx = l.x - x, dy = l.y - y, dz = l.z - z, d = hyp(dx, dy, dz);
    if (d > l.r) continue;
    const k = l.i * (1 - d / l.r) ** 2 * (.35 + .65 * Math.max(0, (dx * nx + dy * ny + dz * nz) / (d + .001)));
    out[0] += k * l.c[0]; out[1] += k * l.c[1]; out[2] += k * l.c[2];
  }
}
function bake(G, L) {
  const o = [0, 0, 0];
  for (let i = 0; i < G.p.length; i += 3) { lampAt(L, G.p[i], G.p[i + 1], G.p[i + 2], G.n[i], G.n[i + 1], G.n[i + 2], o); for (let j = 0; j < 3; j++) G.c[i + j] *= 1 + o[j] * .62; }
}

// ---------- тропинки: грязь [x0,z0,x1,z1,ширина], асфальт
const DIRT = [[-28, -29, -28, -24, 1.3], [-28, -24, -17, -13, 1.5], [-17, -13, -4, -4, 1.7], [-28, -23, -38, -14, 1.2], [-38, -12, -24, 0, 1.2], [-24, 0, -4, 0, 1.5], [-4, 4, -17, 14, 1.6], [-17, 14, -27, 25, 1.8], [3, 4, 14, 20, 1.6], [14, 20, 19, 26, 1.8], [4, -3, 13, -6, 1.6], [13, -6, 26, -12, 1.6], [-16, 30, 0, 36, 1.2], [0, 36, 17, 30, 1.3], [0, -6, 0, -30, 1.3], [0, -30, 14, -30, 1.4]];
const ASPH = [[27, -27, 27, 27, 3.1], [15, -30, 43, -30, 4.2], [17, 25.5, 41, 25.5, 4], [40, 21, 30, 23, 2.5], [44, -30, 50, -30, 3.6]];
const segD = (x, z, s) => { const a = s[2] - s[0], b = s[3] - s[1], t = clamp(((x - s[0]) * a + (z - s[1]) * b) / (a * a + b * b), 0, 1); return hyp(x - s[0] - a * t, z - s[1] - b * t); };
const splat = (x, z) => {
  let d = 0, a = 0;
  for (const s of DIRT) d = Math.max(d, 1 - sstep(s[4] * .55, s[4] * 1.5, segD(x, z, s)));
  d = Math.max(d, 1 - sstep(4, 8.5, hyp(x, z)), (1 - sstep(5, 11, hyp((x + 28) * .8, z - 28))) * .95, (1 - sstep(2.5, 5, hyp(x + 42, z + 8))) * .7);
  for (const s of ASPH) a = Math.max(a, 1 - sstep(s[4] * .75, s[4] * 1.3, segD(x, z, s)));
  return [d, a];
};

export async function buildWorld(scene, { quality = 1, onProgress } = {}) {
  seed = 7;
  const T = await loadPack(onProgress), AT = makeAtlas(T), TX = {}, trash = [];
  for (const k of TILED) TX[k] = tiled(T[k]);
  const root = new THREE.Group(); root.name = 'world'; scene.add(root);
  const uT = { value: 0 }, uCam = { value: new THREE.Vector3() }, uFog = { value: rgb(FOG) }, uPx = { value: 700 };
  const mc = {}, mats = k => mc[k] || (mc[k] = mkMat(k));
  function mkMat(k) {
    if (k === 'atlas') return new THREE.MeshLambertMaterial({ map: AT.map, vertexColors: true, alphaTest: .4, emissiveMap: AT.emi, emissive: rgb(0xffffff), emissiveIntensity: .6 });
    if (k === 'cut') {
      const m = new THREE.MeshLambertMaterial({ map: AT.map, vertexColors: true, alphaTest: .38 });
      // дерево у самой камеры тает, чтобы не закрывать бой
      m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nfloat nr=smoothstep(3.6,6.6,length(vViewPosition));if(nr<1.&&nr<=fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.0671,.00584)))))discard;'); };
      return m;
    }
    return new THREE.MeshLambertMaterial({ map: TX[k], vertexColors: true });
  }

  // ---------- свет и туман
  scene.fog = new THREE.Fog(FOG, FOGN, FOGF); scene.fog.color.copy(uFog.value);
  scene.background = rgb(FOG);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 2.55); hemi.color.copy(rgb(0xb4c6f4)); hemi.groundColor.copy(rgb(0x7480a8));
  const moon = new THREE.DirectionalLight(0xffffff, 1.75); moon.color.copy(rgb(0xc4d4ff));
  const MD = new THREE.Vector3(-.5, .74, .45).normalize();
  moon.position.copy(MD).multiplyScalar(60);
  root.add(hemi, moon, moon.target);
  if (quality >= 2) {
    moon.castShadow = true; const c = moon.shadow.camera; c.left = c.bottom = -24; c.right = c.top = 24; c.near = 10; c.far = 110; c.updateProjectionMatrix();
    moon.shadow.mapSize.set(1536, 1536); moon.shadow.bias = -.0006; moon.shadow.normalBias = .05; moon.shadow.radius = 4;
  }

  // ---------- лампы: r радиус пятна, i сила, b живой точечный свет
  const L = [], G = []; // G: свечения [x,y,z,цвет,размер,мигание]
  const lamp = (x, y, z, c, r, i, glow = 1.6, live = 1) => { L.push({ x, y, z, c, r, i, live }); if (glow) G.push([x, y, z, c, glow, 0]); };
  const S = new Batch(AT.R), W = new Batch(AT.R), wires = [], smoke = [], AO = [];
  const bulbs = (a, b, sag, n, sz = .3) => { // гирлянда
    let p = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n, q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
      if (p) wires.push(...p, ...q); p = q;
      if (i && i < n) G.push([q[0], q[1] - .06, q[2], [[1, .25, .2], [1, .85, .3], [.3, 1, .4], [.35, .6, 1], [1, .45, .9]][i % 5], sz, 1 + i % 5]);
    }
  };
  const snowcap = (x, y, z, w, d, h = .14, r = 0) => S.box('snow', x, y, z, w, h, d, 3, 1.02, r, 1);
  const K = { blk: [.13, .13, .16], dk: [.24, .25, .3], gry: [.55, .57, .62], wht: [.95, .96, 1], brn: [.42, .28, .18], red: [.72, .2, .16], grn: [.24, .46, .3], blue: [.24, .4, .66], yel: [.95, .76, .2], teal: [.2, .5, .5] };

  // ---------- предметы карты
  const MK = {
    hutwall(s) {
      const w = s.hw * 2, d = s.hd * 2;
      S.at(s.x, 0, s.z);
      S.box('logs', 0, 0, 0, w, s.h, d, 1.5, 1.12);
      const ns = s.hw > s.hd, side = ns ? Math.sign(s.z + 31) : Math.sign(s.x + 28);
      const n = ns ? (s.hw > 3 ? [-2.6, 2.6] : [0]) : [-1.6, 1.6];
      for (const q of n) for (const o of [1, -1]) { // окна видно с обеих сторон
        S.at(s.x, 0, s.z, (ns ? 0 : PI / 2) + (o < 0 ? PI : 0));
        const X = (ns ? q : -q) * o; if (ns && side < 0 && o > 0) continue; // на северной стене внутри ковёр
        S.box({ f: 'win', l: 'white', r: 'white', t: 'snow' }, X, 1.15, .23, 1.05, 1.05, .08, 0, 1, 0, 1);
      }
      for (const q of ns ? [-s.hw, s.hw] : []) S.at(s.x + q, 0, s.z).box('logs', 0, 0, 0, .5, s.h + .02, .5, 1.5, .85);
    },
    stove(s) {
      S.at(s.x, 0, s.z);
      S.box('brick', 0, 0, 0, 1.8, 1.25, 1.8, 1.1, 1.25); S.box('white', 0, 1.25, 0, 1.84, .1, 1.84, 0, K.wht);
      S.box('brick', -.25, 1.35, -.25, 1.3, .65, 1.3, 1.1, 1.2);
      S.at(s.x, 0, s.z).quad('oven', [[-.42, .4, .915], [.42, .4, .915], [.42, 1, .915], [-.42, 1, .915]]);
      S.box('white', 0, .28, 1, 1, .1, .2, 0, K.dk);
      S.box('white', .55, 1.35, .5, .36, .3, .36, 0, K.teal); // чайник
      G.push([s.x, .72, s.z + .95, WARM, 1.5, 0]);
    },
    woodpile(s) {
      S.at(s.x, 0, s.z);
      for (let r = 0; r < 4; r++) for (let i = 0; i < 11 - (r % 2); i++) {
        const z = -1.8 + i * .36 + (r % 2) * .18, y = .18 + r * .33, R = .175, c = rnd(.85, 1.2);
        for (let q = 0; q < 6; q++) { const a = q / 6 * 2 * PI, b = (q + 1) / 6 * 2 * PI; S.quad('logs', [[-.68, y + sin(b) * R, z + cos(b) * R], [.68, y + sin(b) * R, z + cos(b) * R], [.68, y + sin(a) * R, z + cos(a) * R], [-.68, y + sin(a) * R, z + cos(a) * R]], [0, .1, .8, .25], c); }
        for (const e of [-1, 1]) S.quad('end', [[e * .69, y - R, z + e * R], [e * .69, y - R, z - e * R], [e * .69, y + R, z - e * R], [e * .69, y + R, z + e * R]], undefined, c);
      }
      S.dome('snow', 0, 0, .8, 2.05, .22, 10, 2, .08, 1, 3, 1.28);
    },
    stump(s) { S.at(s.x, 0, s.z).cyl('logs', 0, 0, 0, s.r + .05, s.r - .03, s.h, 9, .9, 1.2, 'endq'); S.bar('plank', [.1, s.h - .08, .05], [.55, s.h + .62, .12], .035, 1.2); S.box('white', .12, s.h - .06, .05, .1, .2, .34, 0, K.gry, .15); },
    well(s) {
      S.at(s.x, 0, s.z).cyl('logs', 0, 0, 0, s.r, s.r, s.h - .1, 8, 1.1, 1.3, null); S.cyl('plank', 0, s.h - .1, 0, s.r + .05, s.r + .05, .1, 8, 1, 1); S.cyl('white', 0, s.h, 0, .62, .62, .015, 8, [.05, .07, .13]);
      for (const x of [-.75, .75]) S.bar('plank', [x, 1, 0], [x, 2.5, 0], .07, 1);
      S.bar('logs', [-.75, 1.9, 0], [.75, 1.9, 0], .09, 1); S.bar('white', [0, 1.9, 0], [0, 1.45, 0], .015, K.dk); S.cyl('corr', 0, 1.16, 0, .14, .19, .3, 7, .9);
      for (const e of [0, PI]) { S.at(s.x, 0, s.z, e); S.quad('snow', [[-1.1, 2.2, .85], [1.1, 2.2, .85], [1.1, 2.85, 0], [-1.1, 2.85, 0]], [0, 0, 1, .5]); S.quad('plank', [[-1.1, 2.82, 0], [1.1, 2.82, 0], [1.1, 2.17, .85], [-1.1, 2.17, .85]], [0, 0, 2, 1], .7); }
    },
    garage(s) {
      const r = s.f > 0 ? 0 : PI; S.at(s.x, 0, s.z, r);
      const m = s.v % 2 ? 'brick' : 'conc2';
      S.box({ f: m, b: m, l: m, r: m }, 0, 0, 0, s.hw * 2, s.h, s.hd * 2, 1.6, s.v % 2 ? 1.1 : .95);
      S.quad('gar' + s.v % 4, [[-1.75, 0, s.hd + .03], [1.75, 0, s.hd + .03], [1.75, 2.35, s.hd + .03], [-1.75, 2.35, s.hd + .03]], undefined, .8, 1.15);
      S.box('white', 0, 2.35, s.hd + .02, 3.7, .09, .1, 0, K.dk);
      snowcap(0, s.h, 0, s.hw * 2 + .12, s.hd * 2 + .16, .2);
      if (s.v % 2 === 0) { S.box('white', 0, 2.5, s.hd + .15, .22, .12, .3, 0, K.dk); lamp(s.x, 2.42, s.z + s.f * (s.hd + .3), WARM, 7.5, 1.9, 1.5); }
    },
    car(s) {
      const lx = s.hw > s.hd, c = [[.74, .24, .18], [.3, .5, .62], [.6, .42, .3]][s.v], junk = s.v === 2, m = junk ? 'rust' : 'white';
      S.at(s.x, 0, s.z, lx ? PI / 2 : 0); const k = junk ? 1.15 : c;
      const y = junk ? .12 : .3;
      S.box(m, 0, y, 0, 1.8, .52, 3.96, 1.4, k); // кузов
      // салон трапецией
      const A = [[-.82, y + .52, 1], [.82, y + .52, 1], [.82, y + .52, -1.35], [-.82, y + .52, -1.35]], B = [[-.68, 1.36, .45], [.68, 1.36, .45], [.68, 1.36, -1], [-.68, 1.36, -1]], gl = junk ? [.12, .13, .17] : [.3, .4, .55];
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; S.quad('white', [A[i], A[j], B[j], B[i]], undefined, gl, gl.map(v => v * 1.35)); S.bar(m, A[i], B[i], .045, k); }
      S.box(m, 0, 1.34, -.275, 1.38, .06, 1.47, 1, k); S.bar(m, [-.76, y + .5, -.2], [-.69, 1.36, -.2], .04, k); S.bar(m, [.76, y + .5, -.2], [.69, 1.36, -.2], .04, k);
      S.dome('snow', 0, -.275, .72, .78, .14, 8, 2, .06, 1, 2, 1.39); if (junk) S.dome('snow', .1, 1.5, .8, .45, .2, 8, 2, .1, 1, 2, .6); else S.dome('snow', 0, -1.68, .7, .28, .1, 8, 2, .1, 1, 2, .8);
      for (const e of [1, -1]) {
        S.box('white', 0, y + .06, e * 1.96, 1.86, .13, .1, 0, junk ? K.dk : [.75, .77, .82]);
        for (const q of [-1, 1]) {
          S.box('white', q * .66, y + .24, e * 1.97, .34, .18, .06, 0, e > 0 ? (junk ? K.dk : [1.5, 1.4, 1.1]) : [.8, .12, .1]);
          if (!junk || (e > 0 && q > 0)) { S.box('white', q * .83, 0, e * 1.2, .22, .62, .62, 0, K.blk); S.box('white', q * .89, .16, e * 1.2, .12, .3, .3, 0, K.gry); }
          else S.box('conc2', q * .7, 0, e * 1.2, .35, .14, .5, 1);
        }
      }
      if (s.v === 0) { S.box('white', 0, y + .22, 1.99, .5, .12, .02, 0, K.wht); S.box('box', .2, 1.42, -.3, .9, .4, .7, 0, 1.05); }
    },
    tires(s) { S.at(s.x, 0, s.z); for (let i = 0; i < 4; i++) { const x = rnd(-.05, .05), z = rnd(-.05, .05); S.cyl('white', x, i * .275, z, .74, .78, .13, 12, K.blk, 0, null); S.cyl('white', x, i * .275 + .13, z, .78, .72, .125, 12, [.19, .19, .23]); } S.cyl('white', 0, 1.1, 0, .38, .38, .012, 10, [.04, .04, .07]); S.dome('snow', .3, .2, .4, .35, .1, 7, 2, .1, 1, 2, 1.09); },
    pvz(s) {
      S.at(s.x, 0, s.z, PI); const w = s.hw * 2, d = s.hd * 2, v = [.46, .22, .66];
      S.quad('pvz', [[-s.hw, 0, s.hd], [s.hw, 0, s.hd], [s.hw, s.h, s.hd], [-s.hw, s.h, s.hd]], undefined, 1, 1.1);
      S.box({ b: 'corr', l: 'corr', r: 'corr' }, 0, 0, 0, w, s.h, d, 2, v.map(q => q * 1.7));
      S.box('white', 0, s.h - .12, 0, w + .16, .22, d + .16, 0, [.62, .34, .86]); snowcap(0, s.h + .1, 0, w, d, .2);
      for (const x of [-2.7, 2.7]) S.bar('white', [x, s.h, s.hd - .5], [x, s.h + .9, s.hd - .4], .06, K.dk);
      S.box({ f: 's_pvz', b: 'white', l: 'white', r: 'white', t: 'snow' }, 0, s.h + .3, s.hd - .3, 9, 1.12, .2, 0, 1.15, 0, 1);
      S.quad('neon', [[-5.6, 2.55, s.hd + .06], [-3.4, 2.55, s.hd + .06], [-3.4, 3.4, s.hd + .06], [-5.6, 3.4, s.hd + .06]]);
      S.box('conc2', 3.9, 0, s.hd + .3, 2.2, .1, .6, 1);
      lamp(s.x, 2.6, s.z - s.hd - 1.2, [1, .72, .45], 10, 1.9, 0); lamp(s.x - 4, 2.6, s.z - s.hd - 1, [1, .7, .42], 7, 1.2, 0, 0); lamp(s.x + 4.5, 3, s.z - s.hd - .8, [1, .3, .35], 5, 1.1, 0, 0);
      G.push([s.x + 4.5, 3, s.z - s.hd - .12, [1, .25, .3], 2.6, 0]);
      bulbs([s.x - 6, 3.7, s.z - 4.12], [s.x, 3.7, s.z - 4.12], .3, 14); bulbs([s.x, 3.7, s.z - 4.12], [s.x + 6, 3.7, s.z - 4.12], .3, 14);
    },
    kiosk(s) {
      S.at(s.x, 0, s.z, PI);
      S.quad('kiosk', [[-s.hw, 0, s.hd], [s.hw, 0, s.hd], [s.hw, s.h, s.hd], [-s.hw, s.h, s.hd]], undefined, 1, 1.1);
      S.box({ b: 'corr', l: 'corr', r: 'corr' }, 0, 0, 0, s.hw * 2, s.h, s.hd * 2, 1.5, [.3, .85, .8]);
      S.box('white', 0, s.h - .05, .12, s.hw * 2 + .3, .14, s.hd * 2 + .4, 0, K.teal); snowcap(0, s.h + .09, .12, s.hw * 2 + .24, s.hd * 2 + .34, .16);
      S.box({ f: 's_shop', b: 'white', l: 'white', r: 'white', t: 'snow' }, 0, s.h + .2, s.hd - .1, 2.7, .68, .14, 0, 1.15, 0, 1);
      lamp(s.x, 2, s.z - s.hd - .9, [1, .75, .42], 7, 1.9, 0); bulbs([s.x - 1.9, 2.6, s.z - 1.75], [s.x + 1.9, 2.6, s.z - 1.75], .2, 9);
    },
    stop(s) {
      S.at(s.x, 0, s.z); const w = s.hw * 2;
      S.box('conc2', 0, 0, 0, w, .12, 1.6, 1.5); S.box('corr', 0, .12, -.74, w, 2.2, .1, 1.2, [.55, .75, 1.05]);
      for (const e of [-1, 1]) { S.box('corr', e * (s.hw - .05), .12, -.25, .1, 2.2, 1, 1.2, [.55, .75, 1.05]); S.box('white', e * (s.hw - .08), 0, .7, .1, 2.35, .1, 0, K.gry); }
      S.box('white', 0, 2.32, 0, w + .1, .12, 1.7, 0, K.blue); snowcap(0, 2.44, 0, w, 1.6, .16);
      S.box('plank', 0, .5, -.05, w - .5, .1, 1.2, 1, 1.25); for (const x of [-2, 0, 2]) S.box('conc2', x, .1, -.05, .25, .42, 1, 1, .8);
      S.quad('s_stop', [[-2.5, 1.98, .86], [2.5, 1.98, .86], [2.5, 2.44, .86], [-2.5, 2.44, .86]], undefined, 1.1);
      S.quad('gr2', [[-1.6, 1.15, -.67], [.4, 1.15, -.67], [.4, 1.7, -.67], [-1.6, 1.7, -.67]]);
      lamp(s.x, 2.2, s.z + .3, [.85, .92, 1], 7, 1.5, 1.1);
    },
    boxes(s) {
      S.at(s.x, 0, s.z);
      for (const [x, z, w, y, r] of [[-.5, -.5, .95, 0, .05], [.5, -.48, .9, 0, -.05], [-.48, .5, .9, 0, 0], [.5, .5, .95, 0, .04], [-.35, -.3, .75, .62, .2], [.45, .1, .7, .62, -.2]]) S.box('box', x, y, z, w, .64, w, 0, rnd(.9, 1.15), r);
      S.dome('snow', -.4, -.3, .4, .4, .1, 7, 2, .1, 1, 2, 1.25);
    },
    scooter(s) {
      S.at(s.x, 0, s.z); const y = K.yel;
      S.box('white', -.05, .14, 0, 1.05, .07, .2, 0, y); for (const x of [-.62, .6]) { for (let i = 0; i < 2; i++) S.box('white', x, .02 + i * .0, 0, .24, .24, .09, 0, K.blk, 0); S.box('white', x, .09, 0, .1, .1, .11, 0, K.gry); }
      S.bar('white', [.58, .2, 0], [.42, 1, 0], .035, K.dk); S.bar('white', [.42, 1, -.28], [.42, 1, .28], .03, K.blk); S.box('white', .47, .72, 0, .1, .16, .16, 0, y); S.box('snow', -.1, .21, 0, .6, .05, .18, 1);
      G.push([s.x + .62, .3, s.z, [.4, 1, .5], .4, 0]);
    },
    bin(s) {
      S.at(s.x, 0, s.z); S.box('rust', 0, .16, 0, 1.9, .95, 1.3, 1.2, [.62, 1.5, .8]); for (const x of [-.99, .99]) S.box('white', x, .85, 0, .06, .1, 1.1, 0, K.dk);
      for (const x of [-.8, .8]) for (const z of [-.5, .5]) S.box('white', x, 0, z, .14, .17, .14, 0, K.blk);
      S.dome('junk', 0, 0, .95, .65, .3, 9, 2, .2, 1.2, 1.6, 1.08); S.box('box', rnd(-.4, .4), 1.18, .1, .42, .3, .35, 0, 1, rnd(3)); S.box('white', rnd(-.6, 0), 1.2, -.2, .3, .24, .3, 0, K.dk, 1); S.dome('snow', .35, -.25, .45, .3, .12, 7, 2, .1, 1, 2, 1.26);
    },
    fence(s) {
      const lx = s.hw > s.hd; S.at(s.x, 0, s.z, lx ? 0 : PI / 2); const w = 2 * (lx ? s.hw : s.hd), n = Math.round(w / 2);
      for (let i = 0; i < n; i++) S.box('corr', -w / 2 + (i + .5) * w / n, 0, 0, w / n - .02, s.h - (i % 3) * .06, .12, 1.1, i % 4 === 1 ? [.75, 1, .8] : [.95, .85, .75].map(v => v * rnd(.85, 1.1)));
      for (let i = 0; i <= n; i++) S.box('white', -w / 2 + i * w / n, 0, 0, .1, s.h + .08, .28, 0, K.dk);
      if (lx) { S.at(s.x, 0, s.z, PI).box({ f: 's_dump', b: 'white', l: 'white', r: 'white', t: 'snow' }, 0, s.h - .1, .1, 3.2, .85, .1, 0, 1.1, 0, 1); lamp(s.x, 3, s.z - .6, WARM, 9, 1.8, 1.7); S.at(s.x, 0, s.z).bar('white', [0, s.h, -.1], [0, 3.1, -.1], .05, K.dk).bar('white', [0, 3.1, -.1], [0, 3.06, -.6], .04, K.dk); }
    },
    heap(s) {
      S.at(s.x, 0, s.z).dome('junk', 0, 0, s.r, s.r, s.h, 13, 5, .13, 1.15, 2.4); S.dome('snow', .2, -.1, s.r * .5, s.r * .45, .26, 9, 2, .12, 1, 2, s.h * .84);
      for (let i = 0; i < 9; i++) { const a = rnd(6.28), q = rnd(.45, .85), h = s.h * (1 - q ** 1.6), x = sin(a) * s.r * q, z = cos(a) * s.r * q; i % 3 ? S.box(pick(['box', 'rust', 'white']), x, h - .12, z, rnd(.3, .6), rnd(.25, .45), rnd(.3, .5), 0, pick([K.wht, 1, K.blue.map(v => v * 1.4), K.red]), rnd(3)) : S.cyl('white', x, h - .05, z, .3, .3, .2, 9, K.blk); }
    },
    fridge(s) { S.at(s.x, 0, s.z, PI).box('white', 0, .04, 0, .96, 1.74, .94, 0, [.86, .9, .95]); S.box('white', 0, 1.2, .48, .94, .025, .02, 0, K.dk); for (const y of [.75, 1.3]) S.box('white', .34, y, .5, .05, .3, .05, 0, K.gry); S.box('white', -.2, 1.45, .478, .2, .16, .01, 0, K.red); S.box('white', .05, .85, .478, .16, .2, .01, 0, K.yel); snowcap(0, 1.78, 0, .92, .9, .1); },
    sofa(s) {
      const c = [.62, .26, .24]; S.at(s.x, 0, s.z, PI - .5); S.box('white', 0, .08, 0, 1.9, .34, 1, 0, c); for (const x of [-.42, .42]) S.box('white', x, .42, .08, .8, .14, .8, 0, [.72, .33, .28]);
      S.box('white', 0, .3, -.44, 1.9, .6, .24, 0, c, 0); for (const x of [-.93, .93]) S.box('white', x, .1, 0, .2, .56, 1, 0, c.map(v => v * .85)); S.dome('snow', -.4, .1, .4, .35, .12, 7, 2, .1, 1, 2, .54); S.dome('snow', .2, -.44, .7, .12, .08, 7, 2, .1, 1, 2, .89);
    },
    fire(s) {
      S.at(s.x, 0, s.z); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; S.dome('conc2', sin(a) * .68, cos(a) * .68, .19, .17, .24, 6, 2, .15, .75, 1); }
      S.cyl('white', 0, 0, 0, .6, .5, .05, 9, [.2, .08, .05]); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + .2; S.bar('logs', [sin(a) * .5, .06, cos(a) * .5], [sin(a + .4) * .06, .48, cos(a + .4) * .06], .065, .7); }
      L.push({ x: 0, y: .9, z: 0, c: [1, .52, .18], r: 11, i: 1.5, live: 0 }); G.push([0, .7, 0, [1, .5, .16], 5, 0]);
    },
    log(s) {
      const lx = s.hw > s.hd, l = lx ? s.hw : s.hd, R = .27; S.at(s.x, 0, s.z, lx ? PI / 2 : 0);
      for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, b = (i + 1) / 8 * 6.283, p = q => [sin(q) * R, .25 + cos(q) * .25]; const [x0, y0] = p(a), [x1, y1] = p(b); S.quad('logs', [[x0, y0, l], [x1, y1, l], [x1, y1, -l], [x0, y0, -l]], [[0, i / 8], [0, (i + 1) / 8], [1.6, (i + 1) / 8], [1.6, i / 8]], 1.05); }
      for (const e of [1, -1]) S.quad('end', [[-e * R, 0, e * (l + .005)], [e * R, 0, e * (l + .005)], [e * R, .5, e * (l + .005)], [-e * R, .5, e * (l + .005)]]);
    },
    rock(s) { S.at(s.x, 0, s.z).dome('conc2', 0, 0, s.r, s.r, s.h, 9, 4, .1, [.72, .76, .88], 1.7, 0, 2.6); S.dome('snow', 0, 0, s.r * .72, s.r * .7, .24, 9, 2, .12, 1, 2, s.h * .86); },
    concrete(s) {
      const lx = s.hw > s.hd, l = lx ? s.hw : s.hd; S.at(s.x, 0, s.z, lx ? 0 : PI / 2); S.box('conc2', 0, 0, 0, l * 2, s.h, .8, 1.3, .98); snowcap(0, s.h, 0, l * 2 - .06, .74, .12);
      const g = 'gr' + [5, 1, 0, 3][i0++ % 4], asp = AT.R[g][4], gw = Math.min(l * 1.7, .75 * asp), gh = gw / asp;
      for (const e of [0, PI]) S.at(s.x, 0, s.z, (lx ? 0 : PI / 2) + e).quad(g, [[-gw / 2, .5 - gh / 2, .412], [gw / 2, .5 - gh / 2, .412], [gw / 2, .5 + gh / 2, .412], [-gw / 2, .5 + gh / 2, .412]]);
      // фонарь стоит прямо на блоке
      S.at(s.x, 0, s.z).cyl('white', 0, s.h, 0, .07, .05, 4.1, 6, K.dk); const d = hyp(s.x, s.z), ux = -s.x / d, uz = -s.z / d; S.bar('white', [0, 5.2, 0], [ux * .9, 5.35, uz * .9], .04, K.dk); S.box('white', ux * .9, 5.22, uz * .9, .4, .12, .4, 0, K.dk);
      lamp(s.x + ux * .9, 5.1, s.z + uz * .9, WARM, 11, 2, 2.4); poles.push([s.x, 4.9, s.z]);
    },
    banya(s) {
      S.at(s.x, 0, s.z).cyl('logs', 0, 0, 0, s.r, s.r, s.h, 12, 1.05, 1.5, null); S.cyl('plank', 0, s.h, 0, s.r + .3, .5, 1.5, 12, .9, 1.4); S.cyl('snow', 0, s.h + .13, 0, s.r + .3, .48, 1.52, 12, 1, 2.5); S.cyl('snow', 0, s.h, 0, s.r + .34, s.r + .3, .14, 12, .98, 2, null);
      S.box('brick', .9, s.h + .5, -.6, .55, 1.6, .55, .9, 1.1); snowcap(.9, s.h + 2.1, -.6, .6, .6, .08); smoke.push([s.x + .9, s.h + 2.2, s.z - .6, 1]);
      const R = s.r * cos(PI / 12) + .03; S.at(s.x, 0, s.z, PI / 2 + PI / 12); S.quad('f_door', [[-.6, 0, R], [.6, 0, R], [.6, 2.05, R], [-.6, 2.05, R]]); S.at(s.x, 0, s.z, PI / 2 - PI / 12 * 1).quad('win', [[-.4, 1.1, R], [.4, 1.1, R], [.4, 1.9, R], [-.4, 1.9, R]]); S.at(s.x, 0, s.z, PI / 12).quad('win', [[-.4, 1.1, R], [.4, 1.1, R], [.4, 1.9, R], [-.4, 1.9, R]]);
      lamp(s.x + s.r + .5, 2.2, s.z, WARM, 8, 1.9, 1.7);
    },
    fir(s) { tree('fir' + s.v, s.x, s.z, rnd(7.2, 9.5), 1); },
    birch(s) { tree('bir' + (s.v % 2), s.x, s.z, rnd(7.5, 9.5), 2); },
  };
  let i0 = 0; const poles = [];
  function tree(n, x, z, h, near) {
    const w = h * AT.R[n][4] * (near === 1 ? 1.12 : 1), y0 = near === 1 ? .55 : near ? 0 : -.2, r = rnd(PI), c = rnd(.92, 1.12), N = near ? 3 : 2;
    if (near) { S.at(x, 0, z).cyl(near === 1 ? 'cut:bark' : 'cut:barkb', 0, 0, 0, near === 1 ? .32 : .24, near === 1 ? .2 : .1, near === 1 ? 1.25 : 2.6, 6, near === 1 ? 1.1 : 1, 0, null); S.dome('snow', 0, 0, 1.05, 1.05, .16, 9, 2, .15); }
    for (let i = 0; i < N; i++) for (const e of [0, PI]) { S.at(x, 0, z, r + i * PI / N + e); const u = e ? [1, 0, 0, 1] : undefined; S.quad('cut:' + n, [[-w / 2, y0, 0], [w / 2, y0, 0], [w / 2, y0 + h, 0], [-w / 2, y0 + h, 0]], u, c * .85, c * 1.12, [0, 1, 0]); }
  }
  for (const s of SOLIDS) { if (!MK[s.t]) { S.at(s.x, 0, s.z); s.s === 'box' ? S.box('conc2', 0, 0, 0, s.hw * 2, s.h, s.hd * 2, 1.5) : S.cyl('conc2', 0, 0, 0, s.r, s.r, s.h, 10); console.warn('нет вида для', s.t); } else MK[s.t](s); }

  // ---------- изба: пол, убранство, притолока, крыша
  const HX = -28, HZ = -31;
  S.at(HX, 0, HZ); S.quad('plank', [[-4.7, .025, 3.9], [4.7, .025, 3.9], [4.7, .025, -3.7], [-4.7, .025, -3.7]], [0, 0, 7, 6], 1.05);
  S.quad('f_rug', [[-1.7, .045, 1.5], [1.7, .045, 1.5], [1.7, .045, -.7], [-1.7, .045, -.7]], undefined, 1.2);
  S.quad('carpet', [[-.6, .9, -3.57], [2, .9, -3.57], [2, 2.7, -3.57], [-.6, 2.7, -3.57]], undefined, 1.05);
  S.at(HX + 4.56, 0, HZ - 1.2, -PI / 2).quad('f_bed', [[-1.4, 0, 0], [1.4, 0, 0], [1.4, 1.72, 0], [-1.4, 1.72, 0]], undefined, 1.1);
  S.at(HX + 3.4, 0, HZ - 3.55).quad('f_tv', [[-.85, 0, 0], [.85, 0, 0], [.85, 2.1, 0], [-.85, 2.1, 0]], undefined, 1.15);
  S.at(HX, 0, HZ + 3.8).box({ f: 'logs', b: 'logs', d: 'logs' }, 0, 2.25, 0, 1.24, .75, .4, 1.5, 1.1);
  for (const e of [-1, 1]) S.box('plank', e * .64, 0, 0, .1, 2.3, .5, 1, 1.2); S.box('plank', 0, 2.2, 0, 1.4, .1, .5, 1, 1.2);
  S.at(HX + 1.35, 0, HZ + 4.03, 0).box('f_door', 0, .05, .06, 1.1, 2.1, .06, 0, 1); // дверь распахнута
  S.box('plank', -1.35, 0, .75, 2, .18, .02, 1, 1);
  lamp(HX, 2.5, HZ, [1, .68, .32], 7.5, 1.9, 1.8); lamp(HX, 2.75, HZ + 4.5, WARM, 7, 1.9, 1.6);
  S.at(HX, 0, HZ).box('white', 0, 2.62, 4.4, .22, .1, .7, 0, K.dk);
  const RF = new Batch(AT.R), roof = new THREE.Group(), OX = 5.5, OZ = 4.55, RY = 5.2, EY = 2.85; root.add(roof);
  for (const e of [0, PI]) {
    RF.at(HX, 0, HZ, e);
    RF.quad('snow', [[-OX, EY + .22, OZ], [OX, EY + .22, OZ], [OX, RY + .2, 0], [-OX, RY + .2, 0]], [0, 0, 4, 1.8], .97, 1.05);
    RF.quad('snow', [[-OX, EY, OZ], [OX, EY, OZ], [OX, EY + .22, OZ], [-OX, EY + .22, OZ]], [0, 0, 4, .1], .85);
    RF.quad('plank', [[-OX, RY, 0], [OX, RY, 0], [OX, EY, OZ], [-OX, EY, OZ]], [0, 0, 6, 3], .75);
    RF.at(HX, 0, HZ, e + PI / 2).quad('logs', [[-3.9, 3, 5.05], [3.9, 3, 5.05], [0, RY - .02, 5.05]], [[0, 0], [5, 0], [2.5, 1.5]], 1.05);
    RF.quad('win', [[-.45, 3.35, 5.08], [.45, 3.35, 5.08], [.45, 4.25, 5.08], [-.45, 4.25, 5.08]]);
    for (const m of [0, 1]) { const s1 = m ? 1 : -1; RF.quad('snow', m ? [[0, RY, OX], [OZ, EY, OX], [OZ, EY + .22, OX], [0, RY + .2, OX]].map(p => [p[0], p[1], p[2]]) : [[s1 * OZ, EY, OX], [0, RY, OX], [0, RY + .2, OX], [s1 * OZ, EY + .22, OX]], [0, 0, 2, .1], .9); }
  }
  RF.at(-31.6, 0, -33.5).box('brick', 0, 3, 0, .7, 2.7, .7, .9, 1.1).box('snow', 0, 5.7, 0, .8, .1, .8, 1); smoke.push([-31.6, 5.9, -33.5, 1]);
  { const y = EY + .02, z = HZ + OZ + .02; bulbs([HX - OX, y, z], [HX, y, z], .22, 12); bulbs([HX, y, z], [HX + OX, y, z], .22, 12); }

  // ---------- гирлянды у костра и ёлки в огнях
  const P0 = poles.slice().sort((a, b) => Math.atan2(a[0], a[2]) - Math.atan2(b[0], b[2]));
  P0.forEach((p, i) => bulbs(p, P0[(i + 1) % P0.length], 1.1, 18, .42));
  for (const [x, z] of [[-20, 6], [20, 12], [17, 1], [-14, 22], [7, -28]]) { const t = SOLIDS.find(s => s.x === x && s.z === z); if (!t || t.t !== 'fir') continue; for (let i = 0; i < 34; i++) { const q = i / 34, a = i * .95, r = 1.55 * (1 - q) + .15; G.push([x + sin(a) * r, 1.1 + q * 6.2, z + cos(a) * r, [[1, .25, .2], [1, .85, .3], [.3, 1, .4], [.35, .6, 1]][i % 4], .34, 1 + i % 4]); } G.push([x, 8, z, [1, .9, .4], 1.3, 0]); }
  // вывеска гаражей, въезд, баннеры
  S.at(28, 0, -41.1); for (const x of [-3.5, 3.5]) S.bar('white', [x, 2.8, 1.2], [x, 4.6, 1.2], .07, K.dk);
  S.box({ f: 's_gar', b: 'white', l: 'white', r: 'white', t: 'snow' }, 0, 3.4, 1.3, 7.8, 1.25, .16, 0, 1.15, 0, 1); lamp(28, 4.4, -38.4, [.7, 1, .75], 8, .8, 0, 0);

  // ---------- забор ПО-2 по краю, граффити
  const F = HALF + .28, FH = 2.6; let gi = 0;
  for (let sd = 0; sd < 4; sd++) for (let i = 0; i < 25; i++) {
    const u = -F + (i + .5) * F * 2 / 25, w = F * 2 / 25, r = [0, PI / 2, PI, -PI / 2][sd], gate = sd === 3 && i === 5; // лицом внутрь карты
    S.at(-sin(r) * F, 0, -cos(r) * F, r); const c = rnd(.88, 1.06), t = rnd(-.03, .05);
    if (sd === 3 && Math.abs(-u + 30) < 2 && 0) continue;
    S.quad('po2', [[u - w / 2 + .05, 0, 0], [u + w / 2 - .05, 0, 0], [u + w / 2 - .05, FH + t, 0], [u - w / 2 + .05, FH + t, 0]], undefined, c * .8, c);
    S.box({ f: 'conc2', t: 'snow', l: 'conc2', r: 'conc2' }, u - w / 2, 0, 0, .24, FH + .12, .24, 1, .9);
    S.quad('snow', [[u - w / 2, FH + t, .1], [u + w / 2, FH + t, .1], [u + w / 2, FH + t + .14, -.05], [u - w / 2, FH + t + .14, -.05]], [0, 0, 1, .1], 1.05);
    if (i % 3 === 1) { const k = gi++ % 11, n = k < 8 ? 'gr' + k : k === 8 ? 'graf' : k === 9 ? 's_noentry' : 'salam', a = AT.R[n][4], h = n === 'graf' ? 2 : 1.15, W2 = Math.min(3.9, h * a), H2 = W2 / a, y = n === 'graf' ? 1.15 : 1.4; S.quad(n, [[u - W2 / 2, y - H2 / 2, .03], [u + W2 / 2, y - H2 / 2, .03], [u + W2 / 2, y + H2 / 2, .03], [u - W2 / 2, y + H2 / 2, .03]], undefined, .95); }
    S.dome('snow', u + rnd(-1, 1), .25, rnd(1.7, 2.6), rnd(.6, 1), rnd(.25, .5), 9, 2, .15);
  }
  // сугробы вдоль стен и дорог
  const drift = (x, z, a, b, h, r = 0) => S.at(x, 0, z, r).dome('snow', 0, 0, a, b, h, 9, 2, .14);
  for (const [x, z, a, b] of [[-28, -35.2, 5, .7], [-33.2, -31, .7, 3.6], [-22.8, -33.6, .6, 1.4], [28, -41.3, 11, .8], [28, -18.7, 9, .8], [32, 38.3, 5.5, .8], [38.4, 34, .8, 3.5], [18, 31.7, 1.7, .5], [40, 16.9, 2.6, .5], [-27, 32.8, 5, .6]]) drift(x, z, a, b, .32);
  for (let i = 0; i < 46; i++) { const e = i % 2 ? 1 : -1, z = -23 + i, x = 27 + e * (3.6 + rnd(.5)); if (z > 20 || Math.abs(z + 12) < 2.5 || SOLIDS.some(s => hyp(s.x - x, s.z - z) < 1.5)) continue; drift(x, z, rnd(.5, .8), rnd(1, 1.7), rnd(.16, .3)); }
  for (let i = 0; i < 46; i++) { const x = rnd(-47, 47), z = rnd(-47, 47), q = splat(x, z); if (q[0] + q[1] > .08 || SOLIDS.some(s => hyp(s.x - x, s.z - z) < 2.6 + (s.r || Math.max(s.hw, s.hd)))) continue; drift(x, z, rnd(1, 2.4), rnd(.8, 1.7), rnd(.14, .3), rnd(3)); }

  // ---------- за забором: пятиэтажки и лес
  const house = (x, z, r, n, k) => { W.at(x, 0, z, r); const kk = 'h' + k, h = 16.5, w = AT.R[kk][4] * h; for (let i = 0; i < n; i++) { const X = (i - (n - 1) / 2) * w; W.quad(kk, [[X - w / 2, 0, 5], [X + w / 2, 0, 5], [X + w / 2, h, 5], [X - w / 2, h, 5]], undefined, .95, 1.1); } W.box({ l: 'conc2', r: 'conc2' }, 0, 0, 0, n * w, h, 10, 4, .8); W.box('white', 0, h, 0, n * w + .4, .5, 10.6, 0, K.gry); W.box('snow', 0, h + .5, 0, n * w, .3, 10, 8, 1); for (let i = 0; i < n; i++) W.box('conc2', (i - (n - 1) / 2) * w + 3, h + .8, 0, 1.6, 1.7, 1.6, 2, .8); };
  house(-22, -78, 0, 2, 2); house(26, -84, 0, 3, 3); house(80, -40, -PI / 2, 2, 4); house(76, 18, -PI / 2, 2, 2); house(88, 62, -PI * .7, 2, 3); house(34, 82, PI, 2, 4); house(-16, 90, PI, 2, 2); house(-80, 44, PI / 2, 2, 3); house(-90, -62, PI * .27, 2, 4);
  for (let i = 0; i < 230; i++) {
    const a = i / 230 * 4, sd = a | 0, u = (a - sd) * 116 - 58, d = rnd(54, 72), west = sd === 3 ? 0 : 1; if (west && rnd() < .45) continue;
    const [x, z] = [[u, -d], [d, u], [-u, d], [-d, -u]][sd]; const f = rnd() < .75; tree(f ? 'fir' + ((rnd() * 3) | 0) : 'bir' + ((rnd() * 2) | 0), x, z, rnd(8, west ? 11 : 14.5), 0);
  }
  onProgress && onProgress(.75);

  // ---------- мягкие тени у подножия предметов: один меш с альфой в вершинах
  {
    const p = [], c = [], ix = [], y = .03, v = (x, z, a) => (p.push(x, y, z), c.push(.05, .07, .17, a), p.length / 3 - 1);
    for (const s of SOLIDS) {
      const o = clamp(s.h * .45, .35, 1.1), a = s.t === 'fire' ? 0 : .5; if (!a) continue;
      if (s.s === 'cir') { const n = 12, ri = s.t === 'fir' || s.t === 'birch' ? .2 : s.r * .92, ro = s.t === 'fir' ? 1.9 : s.r + o, cc = v(s.x, s.z, a), b = p.length / 3; for (let i = 0; i < n; i++) { const q = i / n * 6.2832; v(s.x + sin(q) * ri, s.z + cos(q) * ri, a); v(s.x + sin(q) * ro + .15, s.z + cos(q) * ro - .1, 0); } for (let i = 0; i < n; i++) { const i1 = b + i * 2, i2 = b + (i + 1) % n * 2; ix.push(cc, i1, i2, i1, i1 + 1, i2 + 1, i1, i2 + 1, i2); } }
      else { const xs = [-s.hw - o, -s.hw, s.hw, s.hw + o], zs = [-s.hd - o, -s.hd, s.hd, s.hd + o], b = p.length / 3; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) v(s.x + xs[i], s.z + zs[j], i % 3 && j % 3 ? a : 0); for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { if (i === 1 && j === 1) continue; const q = b + j * 4 + i; (i === 0 && j === 0) || (i === 2 && j === 2) ? ix.push(q, q + 4, q + 5, q, q + 5, q + 1) : ix.push(q, q + 4, q + 1, q + 1, q + 4, q + 5); } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); g.setIndex(ix);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.renderOrder = 1; m.name = 'ao'; root.add(m);
  }

  // ---------- земля: снег, грязь и асфальт смешаны в одном материале
  {
    const n = 88, H = 55, st = H * 2 / n, p = [], nr = [], u = [], c = [], sp = [], ix = [], o = [0, 0, 0];
    const v = (x, z, bk) => { const s = bk ? splat(x, z) : [0, 0]; p.push(x, 0, z); nr.push(0, 1, 0); u.push(x / 4, -z / 4); sp.push(s[0], s[1]); lampAt(bk ? L : [], x, 0, z, 0, 1, 0, o); const k = .9 + .05 * sin(x * .35 + sin(z * .21) * 2) * cos(z * .29); { const m = Math.min(1, Math.max(0, o[0] - o[2])), w = sp[sp.length - 2] + sp[sp.length - 1] > .5 ? .75 : .2; c.push(k * (1 + o[0] * w), k * (1 + o[1] * w - m * .06), k * (1 + o[2] * w - m * .38)); } return p.length / 3 - 1; };
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) v(-H + i * st, -H + j * st, 1);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * (n + 1) + i; ix.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2); }
    const E = 190; for (const [x0, z0, x1, z1] of [[-E, -E, E, -H], [-E, H, E, E], [-E, -H, -H, H], [H, -H, E, H]]) { const a = v(x0, z1), b = v(x1, z1), d = v(x1, z0), e = v(x0, z0); ix.push(a, b, d, a, d, e); }
    const g = new THREE.BufferGeometry(); for (const [k, a, m] of [['position', p, 3], ['normal', nr, 3], ['uv', u, 2], ['color', c, 3], ['sp', sp, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, m)); g.setIndex(ix);
    const m = new THREE.MeshLambertMaterial({ map: TX.snow, vertexColors: true });
    m.onBeforeCompile = s => {
      s.uniforms.tD = { value: TX.dirt }; s.uniforms.tA = { value: TX.asph };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 sp;varying vec2 vSp;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvSp=sp;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tD,tA;varying vec2 vSp;').replace('#include <map_fragment>', `
        vec3 g0=texture2D(map,vMapUv).rgb*.6+texture2D(map,vMapUv*.27+.3).rgb*.4,gd=texture2D(tD,vMapUv*1.3).rgb,ga=texture2D(tA,vMapUv*.9).rgb;
        float nz=(texture2D(tD,vMapUv*.31).g-.36)*3.2+(gd.g-.36)*1.6;
        float kd=smoothstep(.38,.62,vSp.x+nz*.35),ka=smoothstep(.42,.6,vSp.y+nz*.3);
        vec3 gc=mix(g0,mix(gd*1.12,g0,.16),kd);gc=mix(gc,mix(ga*1.15,g0,.1),ka);
        diffuseColor.rgb*=gc;`);
    };
    const q = new THREE.Mesh(g, m); q.receiveShadow = true; q.name = 'ground'; root.add(q);
  }
  S.build(mats, root, L); W.build(k => mats(k), root, null, true);
  // крыша отдельно: у неё свои материалы, чтобы таять
  const rm = []; RF.build(k => { const m = mkMat(k); rm.push(m); return m; }, roof, L);
  for (const o of root.children) if (o.name === 'w_atlas' && quality < 2) o.castShadow = false;
  // лампы не должны просвечивать «насквозь» при тенях: дерево даёт тень по альфе
  // ---------- провода
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x141a2c })); root.add(m); }

  // ---------- небо: градиент, луна, звёзды
  const sky = (() => {
    const g = new THREE.BufferGeometry(), p = [], ix = [], n = 24, k = 8;
    for (let j = 0; j <= k; j++) for (let i = 0; i <= n; i++) { const a = i / n * 2 * PI, e = -.12 + j / k * (PI / 2 + .12); p.push(sin(a) * cos(e), sin(e), cos(a) * cos(e)); }
    for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) { const q = j * (n + 1) + i; ix.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, depthWrite: false, depthTest: false, uniforms: { fog: uFog, md: { value: new THREE.Vector3(-.62, .5, -.6).normalize() } },
      vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position*50.,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 fog,md;
        float h3(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
        void main(){vec3 n=normalize(d);float h=max(n.y,0.);
        vec3 c=mix(fog,vec3(.27,.34,.6),smoothstep(0.,.32,h));c=mix(c,vec3(.10,.14,.33),smoothstep(.25,.95,h));
        float w=max(0.,dot(normalize(vec3(n.x,.0001,n.z)),normalize(vec3(-.75,0.,.6))));c+=vec3(.42,.17,.05)*pow(w,3.)*(1.-smoothstep(.0,.42,h))*.8;
        float m=dot(n,md);c+=vec3(.35,.42,.6)*pow(max(m,0.),60.)*.55;
        if(m>.996){vec3 q=n-md*m;float b=h3(floor(q*130.));c=vec3(.95,.95,.86)-step(.72,b)*.1;}
        vec3 q=floor(n*150.);float s=step(.9975,h3(q))*smoothstep(.18,.5,h);c+=s*.5*h3(q+3.);
        gl_FragColor=vec4(c,1.);}`,
    })); m.frustumCulled = false; m.renderOrder = -10; root.add(m); return m;
  })();

  // ---------- точки: свечения ламп и гирлянд, дым, снег. Всё движение в шейдере
  const pts = (attrs, n, uni, vs, fs, add) => {
    const g = new THREE.BufferGeometry(); for (const k in attrs) g.setAttribute(k, new THREE.Float32BufferAttribute(attrs[k], attrs[k].length / n));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uT, uCam, uPx, uFog, ...uni }, vertexShader: 'uniform float uT,uPx;uniform vec3 uCam;' + vs, fragmentShader: 'uniform vec3 uFog;' + fs }));
    m.frustumCulled = false; root.add(m); return m;
  };
  {
    const n = G.length, a = { position: [], col: [], sz: [], ph: [] }; for (const g of G) { a.position.push(g[0], g[1], g[2]); a.col.push(...g[3]); a.sz.push(g[4]); a.ph.push(g[5]); }
    pts(a, n, {}, 'attribute vec3 col;attribute float sz,ph;varying vec3 c;varying float k;void main(){vec4 p=modelViewMatrix*vec4(position,1.);p.xyz*=1.-.25/max(1.,-p.z);k=ph;float b=ph>0.?.62+.38*sin(uT*1.6+ph*1.257):1.;c=col*b*clamp(1.35+p.z/110.,.0,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(sz*uPx/-p.z,420.);}',
      'varying vec3 c;varying float k;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;float a=pow(1.-r,2.2);gl_FragColor=vec4(c*a*(k>0.?.8:.55)+vec3(1.,.95,.85)*smoothstep(k>0.?.42:.14,0.,r)*(k>0.?.75:.8)*max(max(c.r,c.g),c.b),1.);}', 1).renderOrder = 5;
  }
  {
    const M = 14, a = { position: [], ph: [] }; for (const s of smoke) for (let i = 0; i < M; i++) { a.position.push(s[0], s[1], s[2]); a.ph.push(i / M); }
    for (let i = 0; i < 16; i++) { a.position.push(rnd(-.3, .3), .8, rnd(-.3, .3)); a.ph.push(2 + i / 16); } // искры костра
    pts(a, a.ph.length, {}, 'attribute float ph;varying float t,e;void main(){e=step(1.5,ph);t=fract(ph+uT*mix(.09,.3,e));vec3 q=position;q.y+=t*mix(6.5,3.6,e);q.x+=mix(t*t*3.2+sin(ph*40.+uT*.4)*.4*t,sin(ph*60.+uT*2.)*.5*t,e);q.z+=mix(-t*1.1,cos(ph*77.+uT*1.7)*.5*t,e);vec4 p=modelViewMatrix*vec4(q,1.);gl_Position=projectionMatrix*p;gl_PointSize=mix(.7+t*2.6,.07,e)*uPx/-p.z;}',
      'varying float t,e;void main(){float r=length(gl_PointCoord-.5)*2.;if(e>.5)gl_FragColor=vec4(1.,.75-t*.4,.25,1.-t);else{float a=smoothstep(1.,.2,r)*(1.-t)*min(1.,t*8.)*.42;gl_FragColor=vec4(mix(vec3(.78,.82,.95),uFog,t*.5),a);}}').renderOrder = 4;
  }
  {
    const n = [380, 850, 1700][quality] ?? 850, a = { position: [], ph: [] }; for (let i = 0; i < n; i++) { a.position.push(rnd(), rnd(), rnd()); a.ph.push(rnd()); }
    pts(a, n, {}, 'attribute float ph;varying float o;const vec3 B=vec3(34.,16.,34.);void main(){vec3 q=position*B;q.y-=uT*(1.1+ph*.9);q.x+=uT*.7+sin(uT*(.6+ph)+ph*40.)*.6;q.z+=cos(uT*(.5+ph)+ph*30.)*.6;q=mod(q-uCam+B*.5,B)-B*.5+uCam;vec4 p=modelViewMatrix*vec4(q,1.);float d=-p.z;o=smoothstep(.8,2.4,d)*(1.-smoothstep(13.,17.,length(q.xz-uCam.xz)))*step(0.,q.y);gl_Position=projectionMatrix*p;gl_PointSize=clamp((.035+ph*.045)*uPx/d,1.5,14.);}',
      'varying float o;void main(){vec2 p=abs(gl_PointCoord-.5);if(p.x+p.y>.62||o<.02)discard;gl_FragColor=vec4(.93,.96,1.,o*.85);}').renderOrder = 6;
  }

  // ---------- пламя костра: два листа, всегда лицом к камере
  const flame = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.1), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 v;uniform float uT;float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){vec2 p=floor(v*vec2(26.,32.))/vec2(26.,32.);float t=floor(uT*11.)/11.;float x=(p.x-.5)*2.;x+=(n(vec2(p.x*3.,p.y*3.-t*2.4))-.5)*.75*p.y;
      float w=.62*pow(1.-p.y,.75)*smoothstep(-.12,.16,p.y);float f=w-abs(x)+(n(vec2(p.x*7.,p.y*5.-t*3.4))-.5)*.42;if(f<.02||p.y>.96)discard;
      vec3 c=f>.40?vec3(1.,.96,.68):f>.25?vec3(1.,.8,.28):f>.11?vec3(1.,.52,.12):vec3(.86,.24,.08);gl_FragColor=vec4(c,.95);}`,
  }));
  flame.position.set(0, 1.08, 0); flame.renderOrder = 3; root.add(flame);
  const fireL = new THREE.PointLight(0xffffff, 26, 17, 1.6); fireL.color.copy(rgb(0xff8a34)); fireL.position.set(0, 1.5, 0); root.add(fireL);
  // второй живой свет ходит за камерой по ближайшим лампам
  const LV = L.filter(l => l.live); let roam = null, rk = 0;
  if (quality > 0) { roam = new THREE.PointLight(0xffffff, 0, 13, 1.6); roam.cur = null; root.add(roam); }

  // ---------- подборы
  let mk = null; try { mk = (await import('./actors.js')).makeProp; } catch (e) { console.warn('actors.js недоступен, подборы заглушкой'); }
  const PC = { sem: [1, .82, .3], tush: [1, .35, .25], chai: [.4, .8, 1], ref: [.85, .4, 1] }, PK = [];
  {
    const n = PICKS.length, p = [], uv = [], c = [], ix = [], k = [];
    const q4 = (P, U, s, i) => { const b = p.length / 3; P.forEach((v, j) => { p.push(...v); uv.push(...U[j]); c.push(...PC[PICKS[i][0]]); k.push(s, 1); }); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); };
    PICKS.forEach(([t, x, z], i) => {
      const r = t === 'ref' ? 1.15 : .85; q4([[x - r, .05, z + r], [x + r, .05, z + r], [x + r, .05, z - r], [x - r, .05, z - r]], [[-1, -1], [1, -1], [1, 1], [-1, 1]], 0, i);
      const H = t === 'ref' ? 4.5 : 1.7, w = .5; for (const a of [.4, .4 + PI / 2]) q4([[x - cos(a) * w, .05, z + sin(a) * w], [x + cos(a) * w, .05, z - sin(a) * w], [x + cos(a) * w, H, z - sin(a) * w], [x - cos(a) * w, H, z + sin(a) * w]], [[-1, 0], [1, 0], [1, 1], [-1, 1]], 1, i);
    });
    const g = new THREE.BufferGeometry(); for (const [kk, a, m] of [['position', p, 3], ['uv', uv, 2], ['color', c, 3], ['k', k, 2]]) g.setAttribute(kk, new THREE.Float32BufferAttribute(a, m)); g.setIndex(ix);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT }, vertexShader: 'attribute vec3 color;attribute vec2 k;varying vec3 c;varying vec2 v,q;void main(){c=color;v=uv;q=k;gl_Position=k.y<.5?vec4(2.,2.,2.,1.):projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 c;varying vec2 v,q;uniform float uT;void main(){float a;if(q.x<.5){float r=length(v);if(r>1.)discard;a=smoothstep(.62,.8,r)*smoothstep(1.,.86,r)*.85+(1.-r)*.45;float w=fract(uT*.45);a+=smoothstep(.09,0.,abs(r-w))*(1.-w)*.45;}else a=pow(1.-abs(v.x),2.)*pow(1.-v.y,1.5)*.42;gl_FragColor=vec4(q.x<.5?mix(c*.8,c,a):c,min(a,.95));}' }));
    m.renderOrder = 3; m.name = 'pickfx'; root.add(m);
    PICKS.forEach(([t, x, z], i) => {
      let o = null; try { o = mk && mk(t); } catch (e) { console.warn('makeProp', t, e); }
      if (!o) { const g = new THREE.BoxGeometry(.4, .4, .4); const mm = new THREE.MeshLambertMaterial(); mm.color.setRGB(...PC[t]); o = new THREE.Mesh(g, mm); }
      const h = new THREE.Group(); h.position.set(x, .75, z); h.add(o); root.add(h); PK.push({ h, x, z, on: true, pop: 1, i, b: g.attributes.k, vs: 12 });
    });
  }
  function setPick(i, on) {
    const p = PK[i]; if (!p) return; on = !!on; if (on && !p.on) p.pop = 0; p.on = on;
    for (let j = 0; j < p.vs; j++) p.b.setY(i * p.vs + j, on ? 1 : 0); p.b.needsUpdate = true;
  }

  // ---------- крыша
  let want = 1, op = 1, occT = 9;
  const inHut = (x, z, m) => Math.abs(x - HX) < OX + m && Math.abs(z - HZ) < OZ + m;
  /** Позиция бойца каждый кадр: крыша тает, когда он в избе или вплотную к ней. */
  function occlude(px, pz) { want = inHut(px, pz, .4) ? 0 : 1; occT = 0; }

  const D = new THREE.Vector3(), sz = new THREE.Vector2();
  // высота кадра нужна размеру точек; берём у рендерера в момент отрисовки
  sky.onBeforeRender = (r, sc, cam) => {
    // мир рисуется в «сырых» цветах старой игры; тень нужна только на высоком качестве
    if (r.outputColorSpace !== THREE.LinearSRGBColorSpace) r.outputColorSpace = THREE.LinearSRGBColorSpace;
    if (quality >= 2 && !r.shadowMap.enabled) { r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; }
    r.getDrawingBufferSize(sz); uPx.value = sz.y * cam.projectionMatrix.elements[5] * .5; };
  let T0 = 0;
  function update(dt, camera, t) {
    T0 = t == null ? T0 + dt : t; uT.value = T0 % 3600; const c = uCam.value; camera.getWorldPosition(c); camera.getWorldDirection(D);
    // точка интереса перед камерой
    const fx = c.x + D.x * 6, fz = c.z + D.z * 6;
    if (quality >= 2) { const st = 48 / 1536 * 8, X = Math.round((c.x + D.x * 12) / st) * st, Z = Math.round((c.z + D.z * 12) / st) * st; moon.target.position.set(X, 0, Z); moon.position.set(X + MD.x * 60, MD.y * 60, Z + MD.z * 60); }
    flame.rotation.y = Math.atan2(c.x, c.z);
    fireL.intensity = 24 + sin(T0 * 7.1) * 2 + sin(T0 * 11.7 + 1) * 1.6 + sin(T0 * 3.3) * 1.5; fireL.position.x = sin(T0 * 5.3) * .06;
    if (roam) {
      let b = null, bd = 18; for (const l of LV) { const d = hyp(l.x - fx, l.z - fz) * (l === roam.cur ? .8 : 1); if (d < bd) bd = d, b = l; }
      if (b === roam.cur) rk = Math.min(1, rk + dt * 2.5); else { rk -= dt * 3.5; if (rk <= 0 || !roam.cur) { rk = 0; roam.cur = b; if (b) roam.position.set(b.x, Math.min(b.y, 3.4), b.z), roam.color.setRGB(b.c[0], b.c[1], b.c[2]); } }
      roam.intensity = roam.cur ? 5.5 * rk : 0;
    }
    occT += dt; const w = (occT < .5 ? want : 1) && !inHut(c.x, c.z, .8) ? 1 : 0;
    if (op !== w) { op = clamp(op + (w ? dt : -dt) * 5, 0, 1); roof.visible = op > .02; for (const m of rm) { const tr = op < 1; if (m.transparent !== tr) m.transparent = tr, m.needsUpdate = true; m.opacity = op; } }
    for (const p of PK) {
      const d = hyp(p.x - c.x, p.z - c.z); p.h.visible = p.on && d < 48; if (!p.h.visible) continue;
      p.pop = Math.min(1, p.pop + dt * 3); const s = p.pop < 1 ? p.pop * (1 + .5 * sin(p.pop * PI)) : 1; p.h.scale.setScalar(Math.max(.01, s)); p.h.rotation.y = T0 * 1.5 + p.i; p.h.position.y = .75 + sin(T0 * 2.2 + p.i * 1.7) * .1;
    }
  }
  function dispose() {
    scene.remove(root); scene.fog = null;
    root.traverse(o => { if (PK.some(p => p.h === o || p.h.getObjectById(o.id))) return; o.geometry && o.geometry.dispose(); o.material && o.material.dispose && o.material.dispose(); o.shadow && o.shadow.map && o.shadow.map.dispose(); });
    for (const k in TX) TX[k].dispose(); AT.map.dispose(); AT.emi.dispose();
  }
  root.updateMatrixWorld(true);
  onProgress && onProgress(1);
  return { update, setPick, occlude, groundY: 0, dispose, root, lamps: L, rayBlock };
}
