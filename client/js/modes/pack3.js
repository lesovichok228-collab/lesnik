// Вид трёх режимов: стулья на лодке, «Чат ВЫКЛ.», викторина.
import { CHI, FL } from '../../shared/const.js';
const THREE = globalThis.THREE, PI = Math.PI, sin = Math.sin, cos = Math.cos, R = Math.random, cl = (v, a, b) => Math.max(a, Math.min(b, v));
const W1 = [1, 1, 1], FOAM = [[1, 1, 1], [0.72, 0.92, 1], [0.4, 0.75, 1]];
// ---------- сборка фигур: цвет в вершинах, чёрный контур в той же сетке
class B {
  constructor(ol = 0.03) { this.p = []; this.n = []; this.c = []; this.ol = ol; }
  add(T, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)), V = T.map(q => new THREE.Vector3(q[0] * sx, q[1] * sy, q[2] * sz).applyMatrix4(m)), o = new THREE.Vector3(), K = {}, N = [], k = v => `${Math.round(v.x * 500)},${Math.round(v.y * 500)},${Math.round(v.z * 500)}`, C = [(col >> 16 & 255) / 255, (col >> 8 & 255) / 255, (col & 255) / 255];
    for (const v of V) v.add(o.set(x, y, z));
    for (let i = 0; i < V.length; i += 3) { const n = V[i + 1].clone().sub(V[i]).cross(V[i + 2].clone().sub(V[i])); if (n.length() < 1e-9) { N.push(null); continue; } n.normalize(); N.push(n); for (let j = 0; j < 3; j++) { const v = V[i + j], L = (K[k(v)] ||= []); if (!L.some(a => a.dot(n) > 0.99)) L.push(n); this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z); this.c.push(...C); } }
    if (this.ol) for (let i = 0; i < V.length; i += 3) if (N[i / 3]) for (const j of [0, 2, 1]) { const v = V[i + j], s = o.set(0, 0, 0); for (const n of K[k(v)]) s.add(n); s.normalize().multiplyScalar(this.ol); this.p.push(v.x + s.x, v.y + s.y, v.z + s.z); this.n.push(0, 1, 0); this.c.push(0.05, 0.04, 0.05); }
    return this;
  }
  box(w, h, d, col, ...a) { const X = w / 2, Y = h / 2, Z = d / 2, v = (x, y, z) => [x * X, y * Y, z * Z], T = [], q = (A, C, D, E) => T.push(A, C, D, A, D, E); q(v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1)); q(v(1, -1, -1), v(-1, -1, -1), v(-1, 1, -1), v(1, 1, -1)); q(v(1, -1, 1), v(1, -1, -1), v(1, 1, -1), v(1, 1, 1)); q(v(-1, -1, -1), v(-1, -1, 1), v(-1, 1, 1), v(-1, 1, -1)); q(v(-1, 1, 1), v(1, 1, 1), v(1, 1, -1), v(-1, 1, -1)); q(v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1), v(-1, -1, 1)); return this.add(T, col, ...a); }
  lathe(P, n, col, ...a) { const T = [], v = (p, i) => [sin(i / n * 2 * PI) * p[0], p[1], cos(i / n * 2 * PI) * p[0]]; for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < n; i++) { const A = v(P[j], i), C = v(P[j], i + 1), D = v(P[j + 1], i + 1), E = v(P[j + 1], i); if (P[j][0]) T.push(A, C, D); if (P[j + 1][0]) T.push(A, D, E); } return this.add(T, col, ...a); }
  cyl(r1, r2, h, n, col, ...a) { return this.lathe([[0, -h / 2], [r1, -h / 2], [r2, h / 2], [0, h / 2]], n, col, ...a); }
  sph(r, n, col, ...a) { const P = [], m = Math.max(3, n >> 1); for (let i = 0; i <= m; i++) P.push([i % m ? sin(i / m * PI) * r : 0, -cos(i / m * PI) * r]); return this.lathe(P, n, col, ...a); }
  geo() { const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', this.p], ['normal', this.n], ['color', this.c]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), 3)); g.computeBoundingSphere(); g.userData.keep = 1; return g; }
}
let MAT; const G = {};
const shape = (key, f, ol) => { MAT ||= new THREE.MeshLambertMaterial({ vertexColors: true }); const g = (G[key] ||= (() => { const b = new B(ol); f(b); return b.geo(); })()); return new THREE.Mesh(g, MAT); };
const free = (key, f, ol) => { const m = shape(key, f, ol); delete G[key]; m.geometry.userData.keep = 0; return m; }; // размер зависит от раунда: не копим
// ---------- текст
const FONT = '"Press Start 2P",monospace';
function wrap(x, s, w) { const L = []; let l = ''; for (const q of s.split(' ')) { const t = l ? l + ' ' + q : q; if (l && x.measureText(t).width > w) L.push(l), (l = q); else l = t; } L.push(l); return L; }
function card(w, h, draw) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d'); draw && draw(x, w, h); const t = new THREE.CanvasTexture(cv); t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return { cv, x, t, w, h, set(f) { x.clearRect(0, 0, w, h); f(x, w, h); t.needsUpdate = true; } }; }
function fit(x, s, X, Y, w, h, { max = 60, min = 12, fill = '#fff', ink = '#120c1c', lw = 0.22 } = {}) { // самый крупный кегль, что влезает
  let f = max, L; for (; f >= min; f -= 2) { x.font = `${f}px ${FONT}`; L = wrap(x, s, w); if (L.length * f * 1.35 <= h && L.every(l => x.measureText(l).width <= w)) break; }
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = f * lw; x.strokeStyle = ink; x.fillStyle = fill; L.forEach((l, i) => { const y = Y + (i - (L.length - 1) / 2) * f * 1.35; x.strokeText(l, X, y); x.fillText(l, X, y); }); return f;
}
const plane = (w, h, c, o = {}) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: c.t, transparent: true, depthWrite: false, ...o }));
const spr = (c, w, o = {}) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: c.t, transparent: true, depthWrite: false, ...o })); s.scale.set(w, w * c.h / c.w, 1); return s; };
const word = (s, fill = '#ffe14a', w = 512, h = 128) => card(w, h, x => fit(x, s, w / 2, h / 2, w - 24, h - 16, { max: 72, fill }));
const drop = (g, m) => { g.remove(m); m.geometry && !m.geometry.userData.keep && m.type !== 'Sprite' && m.geometry.dispose(); if (m.material !== MAT) { m.material.map && m.material.map.dispose(); m.material.dispose(); } };
const spray = (c, x, y, z, n, cols, sp, s, life) => c.fx.spray && c.fx.spray(x, y, z, n, cols, sp, s, life, 1, 1.4);
const mine = c => c.myId ?? c.me()?.id, meOut = c => !c.me() || c.me().out;
function clean(c) { c.group.traverse(o => { if (o.material && o.material !== MAT) { o.material.map && o.material.map.dispose(); o.material.dispose && o.material.dispose(); } }); }
// взлетающая надпись над бойцом
function pop(c, S, e, s, fill) { if (!e) return; const k = word(s, fill), m = spr(k, 3.4, { depthTest: false }); m.renderOrder = 12; m.position.set(e.x, e.y + 2.4, e.z); c.group.add(m); S.pops.push({ m, t: 0 }); }
function pops(c, S, dt) { S.pops = S.pops.filter(p => { p.t += dt; p.m.position.y += dt * 1.6; p.m.material.opacity = cl(3 - p.t * 2.4, 0, 1); if (p.t > 1.25) { drop(c.group, p.m); return false; } return true; }); }

// ====================== СТУЛЬЯ ======================
const CCOL = [0xff4d5e, 0x35c46a, 0x3f8cff, 0xffc92e, 0xc45cff, 0xff8a2a];
const tall = () => innerWidth < innerHeight;
const chairs = {
  env: 'water', get zoom() { return tall() ? 1.25 : 1; },
  styles: { deck: { top: '#d9a05a', side: '#7a4522', pattern: 'planks' }, mast: { top: '#f4ead2', side: '#a86a3a' } },
  objects: {
    chair: {
      make() {
        const g = new THREE.Group(), i = Math.floor(R() * 6), col = CCOL[i], b = shape('chair' + i, b => { b.box(0.95, 0.14, 0.9, col, 0, 0.5); b.box(0.95, 0.24, 0.12, col, 0, 1.24, -0.4); b.box(0.95, 0.2, 0.12, col, 0, 0.88, -0.4); for (const [x, z] of [[-0.38, 0.36], [0.38, 0.36]]) b.box(0.12, 0.46, 0.12, 0xf2e2c0, x, 0.22, z); for (const x of [-0.38, 0.38]) b.box(0.12, 1.4, 0.12, 0xf2e2c0, x, 0.68, -0.4); }, 0.035);
        const a = shape('arrow', b => { b.lathe([[0, 0], [0.42, 0.55], [0, 0.55]], 4, 0xffe14a); b.box(0.24, 0.45, 0.24, 0xffe14a, 0, 0.75); }, 0.05); g.add(b, a); g.userData = { b, a, t: R() * 6 }; return g;
      },
      update(m, o, c, dt) { const u = m.userData; u.t += dt; u.b.position.y = o.st === 0 ? Math.abs(sin(u.t * 9)) * 0.35 : 0; u.b.rotation.z = o.st === 0 ? sin(u.t * 9) * 0.16 : 0; const p = o.st === 1 ? 1 + sin(u.t * 14) * 0.08 : 1; u.b.scale.setScalar(p); u.a.visible = o.st === 1; u.a.position.y = 1.9 + Math.abs(sin(u.t * 7)) * 0.45; u.a.rotation.y = u.t * 3; },
    },
    fish: { make(c) { const g = new THREE.Group(), f = c.makeProp('fish'); f.scale.setScalar(2); f.position.y = 0.28; f.rotation.z = PI / 2; g.add(f); g.userData.f = f; return g; }, update(m, o, c) { m.userData.f.rotation.y = sin(c.t * 11 + o.id) * 0.4; } },
  },
  build(c) {
    const S = (c.S = { pops: [], notes: [], wave: null, boat: new THREE.Group(), n: 0, on: 1, seat: 0 }), { hw, hd } = c.info || { hw: 7, hd: 6 }, G = S.boat; c.group.add(G);
    // вода
    const wt = card(128, 128, x => { x.fillStyle = '#1c86d8'; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 26; i++) { x.fillStyle = i % 3 ? '#3aa4f0' : '#8fe0ff'; x.fillRect((i * 37 % 16) * 8, (i * 23 % 16) * 8, 8 * (1 + i % 3), 4); } }); wt.t.wrapS = wt.t.wrapT = THREE.RepeatWrapping; wt.t.magFilter = THREE.NearestFilter; wt.t.repeat.set(14, 14);
    const w = (S.water = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshBasicMaterial({ map: wt.t }))); w.rotation.x = -PI / 2; w.position.y = -1.9; c.group.add(w);
    // корпус, нос, корма
    G.add(free('hull', b => {
      const y = -1.75; b.box(hw * 2 + 0.3, 1.6, hd * 2 + 0.3, 0xd8342c, 0, y); b.box(hw * 2 + 0.5, 0.3, hd * 2 + 0.5, 0xfff2d8, 0, -1.1); b.box(1.8, 1.5, hd * 1.46, 0xd8342c, hw + 0.8, y); b.box(1.5, 1.4, hd * 0.82, 0xd8342c, hw + 2.2, y); b.box(1.2, 1.5, hd * 1.62, 0xb8261f, -hw - 0.5, y);
      for (let i = -2; i <= 2; i++) b.cyl(0.6, 0.6, 0.25, 12, 0xfff2d8, i * hw * 0.38, -1.75, hd + 0.2, PI / 2), b.cyl(0.36, 0.36, 0.3, 12, 0x1c4f8c, i * hw * 0.38, -1.75, hd + 0.22, PI / 2);
      b.sph(0.62, 8, 0xffe14a, hw + 3.1, -0.9, 0); b.box(0.5, 0.18, 0.18, 0xff7a2a, hw + 3.7, -0.95, 0); // утка на носу
    }, 0.06));
    // громкоговорители на мачте
    S.horn = shape('horn', b => { for (const q of [1, -1]) b.lathe([[0, 0], [0.2, 0], [0.24, 0.4], [0.8, 1.25], [0.64, 1.15], [0, 0.5]], 12, q > 0 ? 0xffb52e : 0xff4d5e, 0, 0, 0, 0, -0.6 * q, -PI / 2 * q); b.sph(0.42, 8, 0x2c2f3c); }, 0.05); S.horn.position.y = 4.6; G.add(S.horn);
    S.sign = card(512, 160); const s = spr(S.sign, 6.4, { depthTest: false }); s.renderOrder = 11; s.position.y = 6.6; G.add(s); S.sp = s;
    S.note = ['♪', '♫'].map((q, i) => word(q, i ? '#7dffb0' : '#ffe14a', 96, 96));
    for (let i = 0; i < 10; i++) { const m = spr(S.note[i % 2], 1, { opacity: 0 }); G.add(m); S.notes.push({ m, t: i / 5, a: R() * 6 }); }
    // волна
    const wv = (S.wv = free('wave', b => { const P = [[-2.6, -2], [2.2, -2], [2, 1], [2.7, 3], [1.7, 3.9], [0.2, 3.4], [-0.9, 1.2]], T = [], q = 22; for (let i = 1; i < P.length - 1; i++) for (const s of [1, -1]) { const A = [...P[0], s * q], C = [...P[i], s * q], D = [...P[i + 1], s * q]; s > 0 ? T.push(A, C, D) : T.push(A, D, C); } P.forEach((p, i) => { const r = P[(i + 1) % P.length]; T.push([...p, q], [...p, -q], [...r, -q], [...p, q], [...r, -q], [...r, q]); }); b.add(T, 0x2f9cf0); for (let i = 0; i < 26; i++) b.sph(0.75 + (i % 3) * 0.2, 7, i % 4 ? 0xffffff : 0xbfeaff, 1.9 + (i % 2) * 0.7, 3.4 + (i % 3) * 0.25, -21 + i * 1.7); }, 0.05)); wv.visible = false; c.group.add(wv);
    chairs._sign(S, '♪ ТОЛКАЙСЯ ♪', '#7dffb0');
  },
  _sign(S, s, fill) { S.sign.set((x, w, h) => fit(x, s, w / 2, h / 2, w - 20, h - 20, { max: 64, fill })); },
  update(c, dt) {
    const S = c.S, d = c.data || {}, b = d.b || [0, 0], k = 1 - Math.exp(-dt * 9), P = S.boat.position; P.x += (b[0] - P.x) * k; P.z += (b[1] - P.z) * k;
    const u = S.water.material.map.offset; u.x += dt * 0.05; u.y += dt * 0.03; S.water.position.y = -1.9 + sin(c.t * 1.3) * 0.12;
    const beat = S.on ? Math.abs(sin(c.t * 8)) : 0; S.horn.scale.setScalar(1 + beat * 0.3); S.horn.rotation.z = S.on ? sin(c.t * 8) * 0.12 : 0; S.sp.scale.setScalar(1).set(6.4 * (1 + beat * 0.08), 2 * (1 + beat * 0.08), 1);
    for (const n of S.notes) { n.t += dt; if (n.t > 2) { n.t = 0; n.a = R() * 6.28; n.on = S.on; } n.m.material.opacity = n.on ? cl(2.4 - n.t * 1.3, 0, 1) : 0; const r = 1 + n.t * 2.6; n.m.position.set(sin(n.a) * r, 4.6 + n.t * 1.1 + sin(n.t * 7) * 0.2, cos(n.a) * r); }
    if (S.wave) { const v = S.wave; v.t += dt; const x = v.d * (-16.5 + v.t * 34); S.wv.visible = v.t < 1.35; S.wv.position.set(x, -0.6 + sin(cl(v.t / 1.3, 0, 1) * PI) * 0.6, 0); S.wv.scale.x = v.d; if (v.t < 1.2) for (let i = 0; i < 3; i++) spray(c, x + v.d * 1.5, 2.4, (R() * 2 - 1) * 8, 2, FOAM, 6, 0.5, 0.6); if (v.t > 1.4) S.wave = null; }
    // сидящие: колени согнуть, посадить на сиденье
    if (c.ents) for (const e of c.ents.values()) if (e.fl & FL.SIT && e.vis) { const a = e.actor, L = a.b; if (L.thighL && L.shinL) { L.thighL.rotation.x = L.thighR.rotation.x = a.flip ? 1.45 : -1.45; L.shinL.rotation.x = L.shinR.rotation.x = a.flip ? -1.45 : 1.45; a.o.position.y += 0.66 - a.hip0.y * a.sc; } else a.o.position.y += 0.56; }
    pops(c, S, dt);
  },
  event(c, e) {
    const S = c.S;
    if (e.e === 'music') { S.on = e.on; S.n = e.n; c.audio.music?.(!!e.on); chairs._sign(S, e.on ? '♪ ТОЛКАЙСЯ ♪' : 'САДИСЬ!', e.on ? '#7dffb0' : '#ff5a4a'); if (!e.on) c.stage?.shake?.(0.3); }
    else if (e.e === 'seat') { const p = c.ent(e.id); if (p) { c.fx.dust(p.x, p.y, p.z); c.audio.play('land', { x: p.x, z: p.z, vol: 0.6 }); if (e.id === mine(c)) pop(c, S, p, 'СИЖУ!', '#7dffb0'); } }
    else if (e.e === 'wave') { S.wave = { d: e.d, t: 0 }; chairs._sign(S, 'СМЫВАЕТ!', '#8fe0ff'); c.stage?.shake?.(0.8); c.audio.play('boom', {}); }
    else if (e.e === 'out') { spray(c, cl(e.x, -16, 16), -1.6, e.z, 26, FOAM, 9, 0.45, 0.9); c.audio.play('splat', { x: e.x, z: e.z, vol: 0.6 }); }
    else if (e.e === 'life' && e.id === mine(c)) c.toast('Осталось жизней: ' + e.n);
    else if (e.e === 'result') c.audio.music?.(true);
  },
  dispose(c) { c.audio.music?.(true); clean(c); },
  hud(c) {
    const d = c.data || {}, e = c.ents?.get(mine(c)), sit = e && e.fl & FL.SIT, T = 4; if (meOut(c)) return { text: d.p === 1 ? 'Музыка играет' : d.p === 2 ? 'Все по стульям!' : 'Смывает!', color: '#8fe0ff' };
    if (d.p === 1) return { text: `Толкайся! Стульев будет ${d.n}`, big: '♪ ♪ ♪', color: '#7dffb0' };
    if (d.p === 2) return sit ? { text: 'Сидим не бухтим!', bar: cl(d.l / T, 0, 1), color: '#7dffb0' } : d.f ? { text: `Свободно: ${d.f}`, big: 'САДИСЬ!', bar: cl(d.l / T, 0, 1), color: '#ff5a4a' } : { text: 'Мест нет! Сбей соседа', big: 'БЕЙ!', bar: cl(d.l / T, 0, 1), color: '#ff5a4a' };
    return d.p === 3 ? { text: sit ? 'Сидишь? Живой!' : 'Держись!', big: 'ВОЛНА!', color: '#8fe0ff' } : null;
  },
};

// ====================== ЧАТ ВЫКЛ. ======================
const LC = ['#4dff7a', '#ffd23a', '#ff3b30', '#ffd23a'], LT = ['Чат ВКЛ.', 'Чат...', 'Чат ВЫКЛ.', 'Чат?..'];
const slipper = () => shape('tapok', b => { b.lathe([[0, 0], [0.95, 0], [1, 0.12], [0.95, 0.26], [0, 0.26]], 14, 0x7a3fd0, 0, 0, 0.75, 0, 0, 0, 0.78, 1, 1.1); b.lathe([[0, 0], [0.9, 0], [0.95, 0.12], [0.9, 0.26], [0, 0.26]], 14, 0x7a3fd0, 0, 0, -0.95, 0, 0, 0, 0.7, 1, 0.95); b.box(1.25, 0.24, 1.6, 0x7a3fd0, 0, 0.13, -0.1); b.sph(0.86, 12, 0xff5fa8, 0, 0.2, 0.8, 0, 0, 0, 1.02, 0.62, 1.1); b.sph(0.26, 8, 0xffffff, 0, 0.74, 1.0); }, 0.05);
const light = {
  env: 'city', get zoom() { return tall() ? 1.12 : 1.3; },
  styles: { road: { top: '#6d74a8', side: '#363a66', pattern: 'tiles' }, roadb: { top: '#8d7be0', side: '#43357e', pattern: 'tiles' }, stone: { top: '#ffb648', side: '#a3541e' }, check: { top: '#58c96b', side: '#24683c' }, finish: { top: '#ffe14a', side: '#a87412', pattern: 'checker' } },
  objects: { log: { make() { const g = new THREE.Group(), l = shape('log', b => { b.cyl(0.42, 0.42, 2.5, 10, 0xb06a34, 0, 0, 0, 0, 0, PI / 2); for (const x of [-1, 1]) { b.cyl(0.46, 0.46, 0.22, 10, 0xff4d3a, x * 0.75, 0, 0, 0, 0, PI / 2); b.cyl(0.3, 0.3, 0.06, 10, 0xf6d9a0, x * 1.27, 0, 0, 0, 0, PI / 2); b.cyl(0.05, 0.05, 9, 5, 0xe8d8a8, x * 0.75, 4.7); } }, 0.045); g.add(l); return g; }, update(m, o) { m.children[0].rotation.z = o.yaw * 0.5; m.rotation.y = 0; } } },
  build(c) {
    const I = c.info || { w: 5, z0: 10, z1: -40, fin: -35, logs: [] }, w = I.w, S = (c.S = { pops: [], fly: [], s: 0, k: 0, turn: PI, L: [], bulbs: [], sw: 0 });
    c.scene.traverse(o => { if (o.isLight) S.L.push([o, o.intensity]); });
    // фонари вдоль дороги: зелёный беги, красный замри
    S.bm = new THREE.MeshBasicMaterial({ color: LC[0] }); S.gm = new THREE.SpriteMaterial({ map: card(64, 64, x => { const g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }).t, color: LC[0], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const bulb = new THREE.BoxGeometry(0.6, 0.6, 0.6);
    for (let z = I.z0 - 2; z > I.z1; z -= 6.5) for (const s of [-1, 1]) { const p = shape('post', b => { b.cyl(0.16, 0.12, 5.6, 6, 0x2c2f4c, 0, -0.4); b.box(0.85, 0.16, 0.85, 0x2c2f4c, 0, 2.1); b.box(0.85, 0.2, 0.85, 0x2c2f4c, 0, 3); }, 0.04); p.position.set(s * (w + 0.55), 0, z); const m = new THREE.Mesh(bulb, S.bm), h = new THREE.Sprite(S.gm); m.position.set(p.position.x, 2.55, z); h.position.copy(m.position); h.scale.set(3, 3, 1); h.renderOrder = 7; c.group.add(p, m, h); S.bulbs.push(m); }
    // финиш
    const f = card(512, 128, x => fit(x, 'ФИНИШ', 256, 66, 490, 116, { max: 92, fill: '#fff' })), fm = plane(w * 1.5, w * 0.375, f, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); fm.rotation.x = -PI / 2; fm.position.set(0, 0.03, I.fin - 2.5); c.group.add(fm); for (const s of [-1, 1]) { const p = shape('fpost', b => { b.cyl(0.22, 0.22, 3.4, 8, 0xffe14a, 0, 1.6); b.sph(0.5, 8, 0xff4d5e, 0, 3.6); }, 0.05); p.position.set(s * w, 0, I.fin); c.group.add(p); }
    const ck = card(128, 16, x => { for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#fff' : '#16121e'; x.fillRect(i * 8, j * 8, 8, 8); } }); ck.t.magFilter = THREE.NearestFilter; const cm = plane(w * 2, 1.2, ck, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); cm.rotation.x = -PI / 2; cm.position.set(0, 0.03, I.fin - 0.6); c.group.add(cm);
    // Бурбек верхом на тапке, у руки рубильник
    const g = (S.g = new THREE.Group()); g.position.set(0, 5, -12); c.group.add(g); const t = slipper(); t.scale.set(2.6, 2.2, 2.6); t.position.y = -0.9; g.add(t); S.tap = t;
    if (c.Actor) { S.act = new c.Actor(CHI.bur); S.piv = new THREE.Group(); S.piv.scale.setScalar(4); S.piv.add(S.act.o); g.add(S.piv); }
    const box = shape('switch', b => { b.box(2.4, 3.2, 0.7, 0x59607c); b.box(1.7, 2.3, 0.2, 0x23263a, 0, -0.1, 0.4); b.box(0.5, 1.7, 0.2, 0x0c0d16, 0, -0.1, 0.5); }, 0.06); box.position.set(3.7, 2.6, 0.4); g.add(box); S.lev = shape('lever', b => { b.box(0.3, 1.5, 0.3, 0xd8dce8, 0, 0.7); b.sph(0.42, 8, 0xff3b30, 0, 1.5); }, 0.05); S.lev.position.set(3.7, 2.5, 1); g.add(S.lev);
    S.sign = card(640, 150); S.sm = spr(S.sign, 7.4, { depthTest: false }); S.sm.renderOrder = 11; S.sm.position.y = 9.2; g.add(S.sm); light._sign(S);
    // темнота на весь экран и луч взгляда
    S.dark = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { a: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=position.xy;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 v;uniform float a;void main(){float r=length(v*vec2(.8,.9)+vec2(0.,.12));gl_FragColor=vec4(.02,.01,.10,a*mix(.42,.86,smoothstep(.15,1.,r)));}' })); S.dark.frustumCulled = false; S.dark.renderOrder = 6; c.group.add(S.dark);
    S.eye = [-1, 1].map(s => { const m = new THREE.Sprite(S.gm.clone()); m.material.color.set('#ff2a20'); m.material.depthTest = false; m.scale.set(2, 2, 1); m.renderOrder = 7; g.add(m); m.userData.s = s; return m; });
  },
  _sign(S) { S.sign.set((x, w, h) => { x.fillStyle = '#140d22'; x.fillRect(6, 6, w - 12, h - 12); x.strokeStyle = LC[S.s]; x.lineWidth = 10; x.strokeRect(9, 9, w - 18, h - 18); fit(x, LT[S.s], w / 2, h / 2 + 4, w - 50, h - 40, { max: 62, fill: LC[S.s] }); }); },
  _set(c, s) { const S = c.S; if (S.s === s) return; S.s = s; S.bm.color.set(LC[s]); S.gm.color.set(LC[s]); light._sign(S); },
  update(c, dt) {
    const S = c.S, I = c.info || {}, m = c.me(); if (c.data && c.phase === 'play') light._set(c, c.data.s); S.t = (S.t || 0) + dt;
    const dark = S.s === 2 && c.phase === 'play' ? 1 : 0; S.k += (dark - S.k) * Math.min(1, dt * (dark ? 18 : 9)); S.dark.visible = S.k > 0.01; S.dark.material.uniforms.a.value = S.k; for (const [l, i] of S.L) l.intensity = i * (1 - 0.35 * S.k);
    // маячит вверху экрана, а у финиша вырастает в великана
    const g = S.g, V = (S.v ||= new THREE.Vector3()), cam = c.stage?.cam, u0 = cl((-19 - (m ? m.z : 6)) / 9, 0, 1), u = u0 * u0 * (3 - 2 * u0), F = 1 - u; let gx = 3, gz = (m ? m.z : 6) - 10;
    if (cam) { V.set(tall() ? 0.36 : 0.4, 0.2, 0.5).unproject(cam).sub(cam.position); const q = (cam.position.y - 1) / Math.max(0.05, -V.y); gx = cam.position.x + V.x * q; gz = cam.position.z + V.z * q; }
    g.scale.setScalar(0.5 + u * 0.14); const tx = gx * F, tz = gz * F + ((I.z1 ?? -40) - 0.6) * u, k = 1 - Math.exp(-dt * 6); if (!S.init) (S.init = 1), g.position.set(tx, 1, tz); g.position.x += (tx - g.position.x) * k; g.position.z += (tz - g.position.z) * k; g.position.y = 1.3 * F + 0.4 + sin(S.t * 1.7) * 0.3; S.tap.rotation.z = sin(S.t * 1.7) * 0.06;
    const want = S.s === 2 ? 0 : S.s === 1 ? 0.5 : S.s === 3 ? 1.7 : PI; S.turn += (want - S.turn) * Math.min(1, dt * (S.s === 0 ? 7 : 11));
    if (S.piv) { S.piv.rotation.y = S.turn + (S.s === 2 ? sin(S.t * 2.6) * 0.35 : 0); S.at = Math.max(0, (S.at || 0) - dt); S.act.update(dt, { speed: 0, act: S.at > 0 ? 7 : 0, actMs: (0.35 - S.at) * 1000, flags: 0, moveDir: 0 }); const y = (S.act.H || 1.8) * 4 * 0.9; for (const e of S.eye) { e.visible = S.k > 0.3; const a = S.piv.rotation.y; e.position.set(cos(a) * e.userData.s * 0.36 + sin(a) * 0.7, y, -sin(a) * e.userData.s * 0.36 + cos(a) * 0.7); e.scale.setScalar(1.5 + sin(S.t * 20) * 0.2); } }
    S.sw += ((S.s === 2 ? 1 : 0) - S.sw) * Math.min(1, dt * 20); S.lev.rotation.x = -0.3 + S.sw * 2.7;
    for (const f of S.fly) { f.t += dt; const e = c.ent(f.id), q = cl(f.t / f.T, 0, 1); if (e) (f.x = e.x), (f.y = e.y), (f.z = e.z); f.m.position.set(f.sx + (f.x - f.sx) * q, f.sy + (f.y + 1.3 - f.sy) * q + sin(q * PI) * 2.2, f.sz + (f.z - f.sz) * q); f.m.rotation.x += dt * 22; f.m.rotation.y += dt * 9; }
    S.fly = S.fly.filter(f => { if (f.t < f.T + 0.1) return true; c.group.remove(f.m); return false; });
    pops(c, S, dt);
  },
  event(c, e) {
    const S = c.S;
    if (e.e === 'light') { light._set(c, e.s); if (e.s === 2) { c.audio.music?.(false); c.audio.play('tick', { vol: 1, rate: 0.6 }); c.audio.say?.(CHI.bur, Math.max(0, c.PHR.bur.indexOf('Чат ВЫКЛ.')), {}); } else if (e.s === 0) { c.audio.music?.(true); c.audio.play('tick', { rate: 1.6 }); } }
    else if (e.e === 'slip') { const p = c.ent(e.id); if (!p) return; const m = slipper(), g = S.g.position; m.scale.setScalar(0.62); c.group.add(m); S.at = 0.35; S.fly.push({ m, id: e.id, t: 0, T: e.t + 0.08, sx: g.x + 2, sy: g.y + 5, sz: g.z + 2, x: p.x, y: p.y, z: p.z }); }
    else if (e.e === 'slap') { const p = c.ent(e.id); if (!p) return; c.fx.hit(p.x, p.y + 1.3, p.z, { heavy: true }); c.fx.trail?.(p.actor.o); p.actor.flash(); c.audio.play('whack', { x: p.x, z: p.z, rate: 0.6 }); pop(c, S, p, e.id === mine(c) ? 'ТАПКОМ В ЛОБ!' : 'ТАПОК!', '#ff8ac4'); if (e.id === mine(c)) c.stage?.shake?.(1); }
    else if (e.e === 'log') { const p = c.ent(e.id); if (p) c.fx.hit(p.x, p.y + 1, p.z, { heavy: true }), c.audio.play('whack', { x: p.x, z: p.z, rate: 0.8 }); }
    else if (e.e === 'cp') { if (e.id === mine(c)) pop(c, S, c.ent(e.id), 'СОХРАНЕНО', '#7dffb0'), c.audio.play('coin', {}); }
    else if (e.e === 'fin') { const p = c.ent(e.id); if (p) { c.fx.confetti(p.x, p.y + 1.5, p.z); pop(c, S, p, e.k + ' МЕСТО', '#ffe14a'); c.audio.play('cheer', { vol: 0.5 }); } }
    else if (e.e === 'result') light._set(c, 0), c.audio.music?.(true);
  },
  dispose(c) { const S = c.S; for (const [l, i] of S.L) l.intensity = i; if (S.act) S.act.dispose(); c.audio.music?.(true); clean(c); },
  hud(c) {
    const S = c.S, m = c.me(), I = c.info || {}, e = c.ents?.get(mine(c)); if (e && e.fl & FL.SIT) return { text: 'Дошёл! Рубильник твой', big: 'ФИНИШ!', color: '#ffe14a' };
    const p = m ? cl(((I.z0 ?? 10) - 4 - m.z) / ((I.z0 ?? 10) - 4 - (I.fin ?? -35)), 0, 1) : 0, T = ['БЕГИ!', 'СТОЙ!', 'ЗАМРИ!', 'ОБМАН?']; return { text: LT[S.s], big: T[S.s], bar: p, color: LC[S.s] };
  },
};

// ====================== ВИКТОРИНА ======================
const PC = ['#ff4d5e', '#3f8cff', '#2fc266', '#ffb52e'], PS = ['#8c1f30', '#1c3f8c', '#12693a', '#8c5a0e'];
const quiz = {
  env: 'clouds', get zoom() { return tall() ? 1.65 : 1.32; },
  styles: { ...Object.fromEntries(PC.map((q, i) => ['pad' + i, { top: q, side: PS[i] }])), mid: { top: '#efe6ff', side: '#6a5a94' } },
  build(c) {
    const I = c.info || { hw: 3, hd: 3, pads: [[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6]] }, S = (c.S = { pops: [], q: null, lab: [], t: 0, r: -1 });
    S.board = card(1024, 512); const z = I.pads[0][1] - I.hd - 2.2, b = plane(11.4, 5.7, S.board, { transparent: false, depthWrite: true }), g = (S.bg = new THREE.Group()); g.position.set(0, 3.4, z); g.rotation.x = -0.42; g.add(b);
    const fr = shape('frame', b => { b.box(12.2, 6.5, 0.5, 0x3b2a6e, 0, 0, -0.32); for (const s of [-1, 1]) b.cyl(0.24, 0.24, 9, 8, 0xffe14a, s * 5.2, -6.5, -0.6); b.sph(0.7, 10, 0xff5fa8, -6.1, 3.3, 0); b.sph(0.7, 10, 0x4dd0ff, 6.1, 3.3, 0); }, 0.07); g.add(fr); c.group.add(g);
    S.bulbs = []; const bg = new THREE.BoxGeometry(0.28, 0.28, 0.2); S.bm = ['#ffe14a', '#ff5fa8'].map(q => new THREE.MeshBasicMaterial({ color: q })); for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(bg, S.bm[i % 2]), top = i < 13; m.position.set(-5.88 + (i % 13) * 0.98, top ? 3.05 : -3.05, 0); g.add(m); }
    quiz._board(S, { head: 'ВИКТОРИНА ЧАТА', text: 'Встань на верный ответ', fill: '#ffe14a' }); if (I.q) quiz._ask(c, I.q);
  },
  _board(S, { head, text, fill = '#fff', foot, bg = '#1d1440' }) { S.board.set((x, w, h) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < h; i += 16) x.fillRect(0, i, w, 6); fit(x, head, w / 2, 62, w - 60, 90, { max: 56, fill: '#ffe14a' }); fit(x, text, w / 2, foot ? 250 : 296, w - 70, foot ? 270 : 360, { max: 84, min: 26, fill }); if (foot) fit(x, foot, w / 2, h - 58, w - 60, 90, { max: 58, fill: '#ff8ac4' }); }); },
  _ask(c, q) {
    const S = c.S, I = c.info; S.q = q; S.r = -1; for (const l of S.lab) drop(c.group, l.m); S.lab = [];
    quiz._board(S, q.k ? { head: 'ДОПИШИ СООБЩЕНИЕ', text: q.q + ' ...' } : { head: 'КТО ЭТО СКАЗАЛ?', text: '«' + q.q + '»' });
    q.a.forEach((a, i) => {
      if (a === null) return; const k = card(512, 512), [x, z] = I.pads[i], m = plane(I.hw * 1.92, I.hd * 1.92, k, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); m.rotation.x = -PI / 2; m.position.set(x, 0.04, z); m.renderOrder = 1; c.group.add(m); const l = { m, i, k, vy: 0 }; S.lab.push(l);
      const draw = (P) => k.set((x, w, h) => { x.lineWidth = 14; x.strokeStyle = 'rgba(255,255,255,.75)'; x.strokeRect(10, 10, w - 20, h - 20); if (q.k) fit(x, a, w / 2, h / 2, w - 60, h - 70, { max: 84, min: 28 }); else { if (P) x.drawImage(P, w / 2 - 180, 18, 360, 360); fit(x, c.CH[a].n, w / 2, 436, w - 50, 110, { max: 64, min: 28 }); } }); draw();
      if (!q.k) Promise.resolve(c.portrait(a, 200)).then(P => { if (S.lab.includes(l)) draw(P); }).catch(() => {});
    });
  },
  update(c, dt) {
    const S = c.S; S.t += dt; const f = Math.floor(S.t * 3) % 2; S.bm[0].color.set(f ? '#ffe14a' : '#fff'); S.bm[1].color.set(f ? '#7a2a58' : '#ff5fa8'); S.bg.position.y = (tall() ? 3 : 2.2) + sin(S.t * 1.4) * 0.12; if (c.stage?.cam) S.bg.position.x += (cl(c.stage.cam.position.x * 0.8, -4, 4) - S.bg.position.x) * Math.min(1, dt * 6);
    for (const l of S.lab) { if (S.r >= 0 && l.i !== S.r) { l.vy -= 26 * dt; l.m.position.y += l.vy * dt; if (l.m.position.y < -14) l.m.visible = false; } else if (S.r === l.i) l.m.material.color.setScalar(0.82 + 0.18 * sin(S.t * 14)); else if (c.data?.p === 2) l.m.position.y = 0.04 + R() * 0.05; }
    pops(c, S, dt);
  },
  event(c, e) {
    const S = c.S, me = mine(c);
    if (e.e === 'q') { quiz._ask(c, e); c.audio.play('coin', {}); }
    else if (e.e === 'lock') { S.lock = 1; c.audio.play('tick', { rate: 0.7 }); c.stage?.shake?.(0.35); }
    else if (e.e === 'ans') {
      S.r = e.r; S.ans = e; S.good = e.ok.includes(me); const p = c.info.pads[e.r]; c.fx.confetti(p[0], 1.5, p[1]); c.audio.play(S.good ? 'cheer' : 'splat', { vol: 0.6 });
      quiz._board(S, e.k ? { head: 'БЫЛО ТАК:', text: '«' + e.full + '»', foot: '♥ ' + e.n + (e.n > 4 ? ' лайков' : ' лайка'), bg: '#12492c' } : { head: 'ЭТО ' + c.CH[e.ch].n.toUpperCase(), text: '«' + e.full + '»', bg: '#12492c' });
      if (!e.k) { const i = c.PHR[c.CH[e.ch].k].indexOf(e.full); if (i >= 0) c.audio.say?.(e.ch, i, {}); }
      if (!meOut(c)) pop(c, S, c.ent(me), S.good ? 'ВЕРНО!' : 'МИМО!', S.good ? '#7dffb0' : '#ff5a4a');
    } else if (e.e === 'life' && e.id === me) c.toast('Осталось жизней: ' + e.n);
  },
  dispose(c) { clean(c); },
  hud(c) {
    const S = c.S, d = c.data || {}, q = S.q; if (!q) return { text: 'Сейчас будет вопрос' }; const v = d.v?.find(x => x[0] === mine(c)), h = v ? ' ' + '♥'.repeat(v[1]) : '';
    if (d.p === 1) { const n = Math.ceil(d.l); return { text: (q.k ? q.q + ' ...' : `Кто сказал: «${q.q}»`) + h, big: n <= 3 ? String(n) : '', bar: cl(d.l / q.T, 0, 1), color: d.l < 2.5 ? '#ff5a4a' : '#ffe14a' }; }
    if (d.p === 2) return { text: 'Ответ принят' + h, big: 'ДЕРЖИСЬ!', color: '#ff5a4a' };
    return S.ans && d.p === 3 ? { text: S.ans.k ? `♥ ${S.ans.n}: ${S.ans.full}` : `Это сказал: ${c.CH[S.ans.ch].n}`, big: S.good ? 'ВЕРНО!' : '', color: S.good ? '#7dffb0' : '#ff8ac4' } : null;
  },
};
export default { chairs, light, quiz };
