// Виды режимов: деньги, шары, ветер. Всё из простых тел, цвет в вершинах, контур запечён в сетку.
const THREE = globalThis.THREE, { PI, sin, cos, abs, min, max, hypot, floor, atan2, exp, random: R } = Math, TAU = PI * 2;
const rr = (a, b) => a + (b - a) * R(), cl = (v, a, b) => max(a, min(b, v)), FONT = '"Press Start 2P",monospace', COLB = 4096, COUT = 256;
const V = new THREE.Vector3(), M4 = new THREE.Matrix4(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), S1 = new THREE.Vector3(), E1 = new THREE.Euler(), Y = new THREE.Vector3(0, 1, 0);
const YEL = [1, .88, .29], WHT = [1, 1, 1], GRN = [.4, .95, .45], RED = [.95, .22, .18], ICE = [.72, .88, 1], ORG = [1, .55, .16], PNK = [1, .45, .8], DST = [.86, .92, 1], GRY = [.5, .52, .6];
const snd = (c, n, o = {}) => c.audio && c.audio.play && c.audio.play(n, o), quake = (c, k) => c.stage && c.stage.shake && c.stage.shake(k);

// ---------- сборка тел
class Tx { // как строитель предметов в actors.js, но короче
  constructor(ol = 0.035, oc = 0x17131f) { this.p = []; this.n = []; this.c = []; this.ol = ol; this.oc = oc; }
  add(T, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)), W = T.map(q => new THREE.Vector3(...q).applyMatrix4(m).add(V.set(x, y, z))), c = [(col >> 16 & 255) / 255, (col >> 8 & 255) / 255, (col & 255) / 255], K = {}, key = q => `${Math.round(q.x * 2e3)},${Math.round(q.y * 2e3)},${Math.round(q.z * 2e3)}`, N = [];
    for (let i = 0; i < W.length; i += 3) { const n = W[i + 1].clone().sub(W[i]).cross(W[i + 2].clone().sub(W[i])); if (n.length() < 1e-9) { N.push(null); continue; } n.normalize(); N.push(n); for (let j = 0; j < 3; j++) { const q = W[i + j], L = K[key(q)] ||= []; if (!L.some(o => o.dot(n) > .99)) L.push(n); this.p.push(q.x, q.y, q.z); this.n.push(n.x, n.y, n.z); this.c.push(...c); } }
    if (this.ol) { const o = this.oc, oc = [(o >> 16 & 255) / 255, (o >> 8 & 255) / 255, (o & 255) / 255], S = {}; for (const k in K) { const s = new THREE.Vector3(); for (const n of K[k]) s.add(n); S[k] = s.normalize().multiplyScalar(this.ol); } for (let i = 0; i < W.length; i += 3) if (N[i / 3]) for (const j of [0, 2, 1]) { const q = W[i + j], s = S[key(q)]; this.p.push(q.x + s.x, q.y + s.y, q.z + s.z); this.n.push(0, 1, 0); this.c.push(...oc); } }
    return this;
  }
  box(w, h, d, col, ...a) { const T = [], X = w / 2, H = h / 2, D = d / 2, v = (x, y, z) => [x * X, y * H, z * D], q = (A, B, C, E) => T.push(A, B, C, A, C, E); q(v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1)); q(v(1, -1, -1), v(-1, -1, -1), v(-1, 1, -1), v(1, 1, -1)); q(v(1, -1, 1), v(1, -1, -1), v(1, 1, -1), v(1, 1, 1)); q(v(-1, -1, -1), v(-1, -1, 1), v(-1, 1, 1), v(-1, 1, -1)); q(v(-1, 1, 1), v(1, 1, 1), v(1, 1, -1), v(-1, 1, -1)); q(v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1), v(-1, -1, 1)); return this.add(T, col, ...a); }
  lathe(P, n, col, ...a) { const T = [], v = (r, y, i) => [sin(i / n * TAU) * r, y, cos(i / n * TAU) * r]; for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < n; i++) { const A = v(...P[j], i), B = v(...P[j], i + 1), C = v(...P[j + 1], i + 1), D = v(...P[j + 1], i); if (P[j][0]) T.push(A, B, C); if (P[j + 1][0]) T.push(A, C, D); } return this.add(T, col, ...a); }
  cyl(r1, r2, h, n, col, ...a) { return this.lathe([[0, -h / 2], [r1, -h / 2], [r2, h / 2], [0, h / 2]], n, col, ...a); }
  sph(r, n, col, ...a) { const P = [], m = max(3, n >> 1); for (let i = 0; i <= m; i++) P.push([i % m ? sin(i / m * PI) * r : 0, -cos(i / m * PI) * r]); return this.lathe(P, n, col, ...a); }
  ring(r0, r, n, col, ...a) { const T = [], v = (i, j) => { const A = i / n * TAU, B = j / 5 * TAU, q = r0 + cos(B) * r; return [cos(A) * q, sin(A) * q, sin(B) * r]; }; for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) T.push(v(i, j), v(i + 1, j), v(i + 1, j + 1), v(i, j), v(i + 1, j + 1), v(i, j + 1)); return this.add(T, col, ...a); }
  geo() { const g = new THREE.BufferGeometry(); for (const [n, a] of [['position', this.p], ['normal', this.n], ['color', this.c]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3)); g.computeBoundingSphere(); g.userData.keep = 1; return g; }
}
const KEEP = {}, once = (k, f) => KEEP[k] ??= f();
const mat = () => once('mat', () => { const m = new THREE.MeshLambertMaterial({ vertexColors: true }); m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * .2;'); }; return m; });
const body = (k, f, ol) => new THREE.Mesh(once('g_' + k, () => { const b = new Tx(ol); f(b); return b.geo(); }), mat());
const canv = (w, h, f) => { const e = document.createElement('canvas'); e.width = w; e.height = h; const g = e.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; f(g, w, h); const t = new THREE.CanvasTexture(e); t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return t; };
const face = (k, w, h, cw, ch, f, o = {}) => { const m = new THREE.Mesh(once('p_' + w + '_' + h, () => { const g = new THREE.PlaneGeometry(w, h); g.userData.keep = 1; return g; }), once('f_' + k, () => new THREE.MeshBasicMaterial({ map: canv(cw, ch, f), ...o }))); return m; };
const ink = (g, s, x, y, px, col = '#fff', st = '#17131f', w = px * .32) => { g.font = `${px}px ${FONT}`; g.lineJoin = 'round'; g.lineWidth = w; g.strokeStyle = st; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); };

// ---------- подписи над головами: свой холст на каждого, перерисовка только при смене
class Tag {
  constructor(par, w = 2.5) { this.e = document.createElement('canvas'); this.e.width = 256; this.e.height = 64; this.g = this.e.getContext('2d'); this.t = new THREE.CanvasTexture(this.e); this.t.minFilter = THREE.LinearFilter; this.t.generateMipmaps = false; this.m = new THREE.SpriteMaterial({ map: this.t, transparent: true, depthTest: false, depthWrite: false }); this.o = new THREE.Sprite(this.m); this.o.scale.set(w, w / 4, 1); this.o.renderOrder = 20; this.o.visible = false; this.s = ''; this.pop = 0; this.w = w; par.add(this.o); }
  set(s, col = '#fff', st) { const k = s + col; if (k === this.s) return; this.s = k; const g = this.g; g.clearRect(0, 0, 256, 64); g.textAlign = 'center'; g.textBaseline = 'middle'; ink(g, s, 128, 35, s.length > 8 ? 24 : 30, col, st); this.t.needsUpdate = true; this.pop = 1; }
  tick(dt) { this.pop = max(0, this.pop - dt * 5); const k = this.w * (1 + this.pop * .35); this.o.scale.set(k, k / 4, 1); }
  free() { this.t.dispose(); this.m.dispose(); this.o.parent && this.o.parent.remove(this.o); }
}
class Pops { // всплывающие «+50»
  constructor(par, n = 10) { this.L = Array.from({ length: n }, () => ({ a: new Tag(par, 2.6), t: 9, x: 0, y: 0, z: 0 })); this.i = 0; }
  add(s, col, x, y, z) { const q = this.L[this.i = (this.i + 1) % this.L.length]; q.a.set(s, col); q.t = 0; q.x = x; q.y = y; q.z = z; }
  tick(dt) { for (const q of this.L) { q.t += dt; q.a.o.visible = q.t < 1; if (q.t > 1) continue; q.a.tick(dt); q.a.o.position.set(q.x, q.y + 1.6 * (1 - (1 - q.t) ** 2), q.z); q.a.m.opacity = min(1, (1 - q.t) * 3); } }
  free() { for (const q of this.L) q.a.free(); }
}
const alive = c => { const L = []; if (c.ents) for (const [id, e] of c.ents) if (!(e.fl & COUT) && e.y > -9 && e.vis !== false) L.push([id, e]); return L; };
const plat = (c, id) => (c.stage && c.stage.plat && c.stage.plat(id)) || (c.W && c.W.plats.get(id)) || null;

// ================================================= ДЕНЬГИ
const VAL = [1, 5, 10, 50, 405], NC = ['#e8eef6', '#ffd23a', '#d9b06a', '#6fb4ff', '#ff5a5a'];
const note = (k, bg, dk, s) => once('n_' + k, () => { const g = new THREE.BoxGeometry(.94, .05, .5); g.userData.keep = 1; const side = new THREE.MeshBasicMaterial({ color: dk }), top = new THREE.MeshBasicMaterial({ map: canv(128, 68, (x, w, h) => { x.fillStyle = dk; x.fillRect(0, 0, w, h); x.fillStyle = bg; x.fillRect(6, 6, w - 12, h - 12); x.fillStyle = dk; x.globalAlpha = .35; x.beginPath(); x.arc(28, 34, 15, 0, 7); x.arc(100, 34, 15, 0, 7); x.fill(); x.globalAlpha = 1; ink(x, s, 65, 37, 32, '#fff', dk, 10); }) }); return [g, [side, side, top, top, side, side]]; });
const coinG = () => once('coin', () => new Tx(.045, 0x5a3208).cyl(.27, .27, .1, 10, 0xffffff).cyl(.17, .17, .13, 8, 0xe0e0e0).geo());
const wadM = () => { const g = new THREE.Group(); g.add(body('wad', b => { b.box(1.25, .5, .72, 0x4fc25a); for (let i = 0; i < 4; i++) b.box(1.29, .03, .76, 0x2c7d3a, 0, -.17 + i * .11); b.box(.42, .56, .78, 0xff4a3a); }, .05)); const f = face('wad', .8, .42, 128, 64, (x, w, h) => { ink(x, '405', w / 2, h / 2 + 3, 40, '#ffe14a', '#7a1010', 14); }, { transparent: true }); f.rotation.x = -PI / 2; f.position.y = .3; g.add(f); const b = new THREE.Mesh(once('beamG', () => { const q = new THREE.PlaneGeometry(1.1, 7); q.userData.keep = 1; return q; }), once('beam', () => new THREE.MeshBasicMaterial({ map: canv(32, 128, (x, w, h) => { const q = x.createLinearGradient(0, h, 0, 0); q.addColorStop(0, 'rgba(255,225,74,.85)'); q.addColorStop(1, 'rgba(255,225,74,0)'); x.fillStyle = q; x.fillRect(5, 0, w - 10, h); }), transparent: true, depthWrite: false, side: THREE.DoubleSide }))); b.position.y = 3.4; g.add(b); return g; };
const crownM = () => body('crown', b => { b.lathe([[.36, 0], [.42, 0], [.46, .3], [.4, .3]], 10, 0xffd21f); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; b.lathe([[0, 0], [.13, .01], [0, .4]], 4, 0xffd21f, sin(a) * .42, .26, cos(a) * .42); b.sph(.085, 6, i & 1 ? 0xff4a5a : 0x4ac8ff, sin(a) * .42, .68, cos(a) * .42); } }, .04);
const atmM = () => {
  const g = new THREE.Group(); g.add(body('atm', b => { b.box(2, .22, 1.6, 0x4a4f66, 0, .11); b.box(1.76, 2.1, 1.34, 0x2f9e58, 0, 1.25); b.box(1.9, .5, 1.5, 0xffd23a, 0, 2.5); b.box(1.5, .34, .5, 0xd8dde8, 0, .95, .72, .35); b.box(.95, .1, .16, 0x14161f, .1, .55, .7); for (let i = 0; i < 9; i++) b.box(.12, .07, .1, 0x5a6072, -.45 + i % 3 * .17, 1.05 - floor(i / 3) * .1, .9 + floor(i / 3) * .04); b.box(.36, .2, .3, 0xff4a3a, -.62, 2.86, .1, 0, .3, .25); b.cyl(.03, .03, .6, 5, 0x9aa2b4, .6, 2.95); b.sph(.1, 6, 0xff3a3a, .6, 3.28); }, .05));
  const f = face('atm', 1.3, .72, 256, 140, (x, w, h) => { x.fillStyle = '#101a3a'; x.fillRect(0, 0, w, h); x.fillStyle = '#2a63ff'; x.fillRect(8, 8, w - 16, 34); ink(x, 'ОШИБКА', w / 2, 27, 20, '#fff', '#101a3a', 2); ink(x, '405', w / 2, 82, 44, '#ff5a4a', '#3a0a0a', 8); x.font = `12px ${FONT}`; x.fillStyle = '#9ad0ff'; x.fillText('денег нет, но вот', w / 2, 122); }); f.position.set(0, 1.62, .69); g.add(f);
  const t = face('atmt', 1.8, .44, 256, 62, (x, w, h) => { ink(x, 'БАНКОМАТ', w / 2, h / 2 + 3, 26, '#b3201c', '#fff6c8', 8); }, { transparent: true }); t.position.set(0, 2.5, .8); g.add(t); return g;
};
const money = {
  styles: { plaza: { top: '#c9b79c', side: '#8a6f5c' }, plaza2: { top: '#e2d2b4', side: '#8a6f5c' }, garage: { top: '#4fb6a8', side: '#2f7f86' }, matras: { top: '#ff7ab8', side: '#b8407a' }, atm: { top: '#2f9e58', side: '#2f9e58' } },
  build(c) {
    const G = c.group, s = c.s = { I: new Map(), tags: new Map(), pops: new Pops(G), sh: 0, hp: 1, got: 0, gt: 0, lead: 0, sc: new Map(), inst: [], wads: new Map(), smoke: 0 };
    const mk = (g, m) => { const i = new THREE.InstancedMesh(g, m, 180); i.frustumCulled = false; i.count = 0; G.add(i); return i; };
    const cm = k => once('cm' + k, () => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, color: k ? 0xffb81a : 0x93a4bb, emissive: k ? 0x4a2c00 : 0x141a24 }); return m; });
    s.inst = [mk(coinG(), cm(0)), mk(coinG(), cm(1)), mk(...note(2, '#d9a45a', '#7a4a1c', '10')), mk(...note(3, '#5aa8ff', '#1c4a9a', '50'))];
    s.atm = atmM(); G.add(s.atm); s.crown = crownM(); s.crown.visible = false; G.add(s.crown);
    for (const [id, k, x, y, z] of (c.info && c.info.cash) || []) s.I.set(id, { id, k, x0: x, y0: y, z0: z, x, y, z, T: .01, t: 1, r: id * 1.7 });
    if (document.fonts && document.fonts.load) document.fonts.load(`20px ${FONT}`, 'А0');
  },
  event(c, e) {
    const s = c.s;
    if (e.e === 'cash') for (let i = 0; i < e.a.length; i += 9) { const a = e.a, id = a[i]; s.I.set(id, { id, k: a[i + 1], x0: a[i + 2], y0: a[i + 3], z0: a[i + 4], x: a[i + 5], y: a[i + 6], z: a[i + 7], T: a[i + 8] / 1000, t: 0, r: R() * TAU }); }
    else if (e.e === 'take') for (let i = 0; i < e.a.length; i += 2) { const q = s.I.get(e.a[i]), id = e.a[i + 1]; if (!q) continue; if (!id) { q.fade = .4; continue; } q.to = id; q.f = 0; if (id === c.myId) (s.got += VAL[q.k]), (s.gt = .28), snd(c, 'coin', { x: q.x, z: q.z, vol: .8, rate: 1 + min(.5, (s.combo = (s.combo || 0) + 1) * .04) }), (s.ct = .8); if (q.k === 4) snd(c, 'cash', {}), c.fx.confetti(q.x, q.y, q.z, 50); }
    else if (e.e === 'lose') { const p = c.ent(e.id); if (p) { s.pops.add('-' + e.n + ' р', '#ff6a5a', p.x, max(0, p.y) + 2.2, e.f ? cl(p.z, -7, 7) : p.z); if (!e.f) c.fx.spray(p.x, p.y + 1.1, p.z, min(16, 5 + e.n / 12), [YEL, ORG, GRN], 5.5, .24, .7, 1, 1.2); if (e.id === c.myId) snd(c, 'cash', {}), quake(c, .25); } }
    else if (e.e === 'atm') { s.sh = e.h ? 1 : .6; c.fx.spray(0, 2.4, 0, e.h === 2 ? 26 : 8, [YEL, GRN, WHT], e.h === 2 ? 8 : 5, .26, .9, 1, 1.5); if (!s.at || c.t - s.at > .25) (s.at = c.t), snd(c, e.h === 2 ? 'cash' : 'iron', { x: 0, z: 0, vol: e.h === 2 ? 1 : .5 }); if (e.h === 2) snd(c, 'atm', { x: 0, z: 0 }), quake(c, .3); }
    else if (e.e === 'rain') { s.rain = 1; snd(c, 'cash', {}); snd(c, 'cheer', { vol: .6 }); }
  },
  update(c, dt) {
    const s = c.s, n = [0, 0, 0, 0], T = c.t || 0; s.clk = (s.clk || 0) + dt;
    for (const q of s.I.values()) {
      q.t += dt; const u = min(1, q.t / q.T); let x = q.x0 + (q.x - q.x0) * u, z = q.z0 + (q.z - q.z0) * u, y, k = 1, rx = 0, ry = q.r, rz = 0;
      if (q.y0 > 9) { y = q.y0 + (q.y - q.y0) * u; x += sin(q.t * 5 + q.r) * .5 * (1 - u); } else y = q.y0 + (q.y - q.y0) * u + 4 * (1 + q.T * 1.5) * u * (1 - u);
      if (u < 1) { rx = q.t * 9 + q.r; rz = q.t * 5; } else { const b = q.t - q.T; y += b < .3 ? abs(sin(b / .3 * PI)) * .28 : 0; if (q.k < 2) { rx = PI / 2; ry = s.clk * 3 + q.r; y += .34; } else { y += .1 + .05 * sin(s.clk * 4 + q.r); rz = .1 * sin(s.clk * 3 + q.r); } }
      if (q.to) { q.f += dt / .16; const p = c.ent(q.to); if (q.f >= 1 || !p) { s.I.delete(q.id); if (p) c.fx.p(p.x, p.y + 1.2, p.z, rr(-1, 1), 3, rr(-1, 1), YEL, .5, .1, .3, 3, 4, 1, .4); this.dropWad(s, q); continue; } x += (p.x - x) * q.f; y += (p.y + 1.1 - y) * q.f; z += (p.z - z) * q.f; k = 1 - q.f * .5; }
      if (q.fade !== undefined && (q.fade -= dt) <= 0) { s.I.delete(q.id); this.dropWad(s, q); continue; } if (q.fade) k = q.fade / .4;
      if (q.k === 4) { let w = s.wads.get(q.id); if (!w) { w = wadM(); s.wads.set(q.id, w); c.group.add(w); } w.position.set(x, y + .3 + .15 * sin(s.clk * 5), z); w.rotation.y = sin(s.clk * 1.5) * .5; w.scale.setScalar(k * (1.15 + .1 * sin(s.clk * 7))); if (R() < dt * 14) c.fx.p(x + rr(-.7, .7), y + .3, z + rr(-.5, .5), 0, rr(1, 2.5), 0, YEL, .34, .05, .7, 3, -.5, 1, .4); continue; }
      if (n[q.k] >= 180) continue; M4.compose(V.set(x, y, z), Q1.setFromEuler(E1.set(rx, ry, rz, 'YXZ')), S1.setScalar(k * (q.k === 1 ? 1.15 : 1.05))); s.inst[q.k].setMatrixAt(n[q.k]++, M4);
    }
    s.inst.forEach((m, i) => { m.count = n[i]; m.visible = n[i] > 0; m.instanceMatrix.needsUpdate = true; });
    if (c.data && c.data.m) { s.sc.clear(); let b = 0, bi = 0; for (let i = 0; i < c.data.m.length; i += 2) { const v = c.data.m[i + 1]; s.sc.set(c.data.m[i], v); if (v > b) (b = v), (bi = c.data.m[i]); } if (bi !== s.lead) { s.lead = bi; s.cp = 1; if (bi && bi === c.myId) snd(c, 'crown', {}); } s.hp = c.data.h; }
    // деньги над головами, корона на самом богатом
    const seen = new Set(); let le = null;
    for (const [id, e] of alive(c)) { seen.add(id); let t = s.tags.get(id); if (!t) s.tags.set(id, t = new Tag(c.group, 2.2)); const v = s.sc.get(id) || 0, L = id === s.lead; t.set(v + ' р', L ? '#ffe14a' : id === c.myId ? '#9dff8a' : '#fff'); t.w = L ? 2.9 : 2.2; t.tick(dt); const h = ((e.actor && e.actor.H) || 1.8) * (e.sc || 1); t.o.visible = true; t.o.position.set(e.x, e.y + h + 1.05, e.z); if (L) (le = e), (le.h2 = h); }
    for (const [id, t] of s.tags) if (!seen.has(id)) t.free(), s.tags.delete(id);
    s.crown.visible = !!le; if (le) { s.cp = max(0, (s.cp || 0) - dt * 2.5); s.crown.position.set(le.x, le.y + le.h2 + 1.55 + .1 * sin(s.clk * 4) + s.cp * 1.5, le.z); s.crown.rotation.y = s.clk * 2; s.crown.scale.setScalar(1.4 + s.cp * .6); if (R() < dt * 9) c.fx.p(le.x + rr(-.6, .6), le.y + le.h2 + 1.7, le.z + rr(-.6, .6), 0, 1, 0, YEL, .3, .05, .5, 3, -.3, 1, .5); }
    if ((s.ct = (s.ct || 0) - dt) < 0) s.combo = 0; if (s.got && (s.gt -= dt) < 0) { const e = c.ent(c.myId); if (e) s.pops.add('+' + s.got + ' р', '#8dff7a', e.x, e.y + 2.3, e.z); s.got = 0; }
    s.pops.tick(dt); s.sh = max(0, s.sh - dt * 3); const k = s.sh, A = s.atm; A.rotation.set(sin(s.clk * 60) * .09 * k, sin(s.clk * 47) * .07 * k, sin(s.clk * 53) * .11 * k + .015 * sin(s.clk * 9)); A.scale.set(1 + .12 * k * sin(s.clk * 40), 1 - .13 * k * sin(s.clk * 40), 1 + .12 * k * sin(s.clk * 40));
    if ((s.smoke -= dt) < 0) { s.smoke = .1 + s.hp * .4; c.fx.p(rr(-.6, .6), 2.8, rr(-.4, .4), rr(-.5, .5), 2, rr(-.4, .4), s.hp < .35 ? [.2, .2, .25] : GRY, .4, 1.1, .9, 4, -1, 1, 0, .7); if (s.hp < .5) c.fx.p(rr(-.7, .7), 2.3, .7, rr(-3, 3), 4, 3, YEL, .25, .05, .4, 5, 12, 1, .6); }
  },
  dropWad(s, q) { const w = s.wads.get(q.id); if (w) w.parent && w.parent.remove(w), s.wads.delete(q.id); },
  hud(c) { const s = c.s, my = s.sc.get(c.myId) || 0, b = s.sc.get(s.lead) || 0, l = s.lead && c.ro(s.lead); return { text: s.lead === c.myId && my ? `Ты самый богатый: ${my} р. Беги!` : `У тебя ${my} р` + (b ? `, у ${l && l.n || 'лидера'} ${b} р` : ''), big: c.left <= 10 ? 'ДОЖДЬ ИЗ ДЕНЕГ' : '', bar: b ? cl(my / b, 0, 1) : 0, color: s.lead === c.myId ? '#ffe14a' : '#7dff6a' }; },
  dispose(c) { const s = c.s; if (!s) return; for (const t of s.tags.values()) t.free(); s.pops.free(); for (const m of s.inst) m.dispose && m.dispose(); },
};

// ================================================= ШАРЫ
const PAL = [0xff5a6a, 0x4ac8ff, 0x7dff6a, 0xffa030, 0xd07aff, 0xff7ad0, 0x4affd0, 0xf4f4ff];
const RAD = .98;
const shell = col => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uC: { value: new THREE.Color(col) }, uF: { value: 0 } },
  vertexShader: 'varying vec3 n,o,w;void main(){o=normalize(position);n=normalize(normalMatrix*o);vec4 p=modelViewMatrix*vec4(position,1.);w=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
  fragmentShader: `uniform vec3 uC;uniform float uF;varying vec3 n,o,w;void main(){vec3 N=normalize(n),W=normalize(w);float d=max(dot(N,W),0.),f=pow(1.-d,2.2);vec3 a=abs(normalize(o));
    float s=max(step(a.x,.055),step(a.z,.055));float cap=step(.93,a.y);float e=step(d,.3);
    vec3 q=mix(uC,vec3(1.),.25+.35*f);float al=.13+.6*f;q=mix(q,uC,max(s,cap)*.9);al=max(al,s*.55);al=max(al,cap*.75);
    float h=step(.955,dot(N,normalize(vec3(-.42,.62,.66)))),h2=step(.985,dot(N,normalize(vec3(-.1,.8,.6))));q=mix(q,vec3(1.),max(h,h2));al=max(al,max(h,h2)*.9);
    q=mix(q,uC*.35,step(d,.17));al=max(al,step(d,.17)*.85);q=mix(q,vec3(1.),uF);al=min(1.,al+uF*.4);gl_FragColor=vec4(q,al);}` });
const ballG = () => once('ballG', () => { const b = new Tx(0); b.sph(1, 26, 0xffffff); return b.geo(); });
const bumpM = (t, hw, hd) => t === 'wall' ? body('bw' + hw + hd, b => { const L = max(hw, hd) * 2, ry = hw > hd ? 0 : PI / 2, n = Math.round(L / .8); b.box(L + .1, .3, .78, 0x5a2a86, 0, .15, 0, 0, ry); for (let i = 0; i < n; i++) { const q = (i + .5 - n / 2) * L / n; b.cyl(.36, .36, L / n, 9, i & 1 ? 0xfff2f8 : 0xff3f7f, ry ? 0 : q, .62, ry ? q : 0, ry ? PI / 2 : 0, 0, ry ? 0 : PI / 2); } }, .045)
  : t === 'post' ? body('bp', b => { b.cyl(.8, .8, .14, 14, 0x2a2f5a, 0, .07); b.cyl(.42, .5, .6, 12, 0xfff2f8, 0, .4); b.lathe([[0, .62], [.86, .66], [.9, .82], [.62, 1.12], [0, 1.2]], 14, 0xff3f7f); b.cyl(.34, .3, .14, 10, 0xffe14a, 0, 1.22); }, .05)
    : body('bc', b => { b.cyl(1.05, .95, .24, 16, 0x2a2f5a, 0, .12); b.cyl(.55, .6, .9, 14, 0x4ac8ff, 0, .6); b.ring(.68, .1, 14, 0xffe14a, 0, .45, 0, PI / 2); b.ring(.62, .1, 14, 0xff3f7f, 0, .85, 0, PI / 2); }, .05);
const ball = {
  styles: { ice: { top: '#a9e6ff', side: '#4a9fe0' }, ice2: { top: '#d6f5ff', side: '#5fb4ee' }, bump: { top: '#ff3f7f', side: '#5a2a86' } },
  build(c) {
    const s = c.s = { B: new Map(), P: new Map(), ch: 0, clk: 0, crack: 0 };
    for (const [id, t, x, z, hw, hd] of (c.info && c.info.bs) || []) { const m = bumpM(t, hw, hd); m.position.set(x, 0, z); c.group.add(m); s.P.set(id, { m, t, x, z, k: 0, vy: 0 }); if (t === 'core') { s.orb = body('orb', b => b.sph(.62, 14, 0xffffff), .05); s.orb.material = new THREE.MeshLambertMaterial({ vertexColors: true, color: 0x4ac8ff, emissive: 0x202020 }); s.orb.position.set(x, 1.5, z); c.group.add(s.orb); } }
    s.wave = new THREE.Mesh(once('waveG', () => { const g = new THREE.PlaneGeometry(2, 2); g.userData.keep = 1; return g; }), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { u: { value: 1 } }, vertexShader: 'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform float u;void main(){float r=length(v),e=smoothstep(u-.28,u,r)*step(r,u);gl_FragColor=vec4(mix(vec3(.3,.85,1.),vec3(1.),step(u-.05,r)),e*(1.-u*u));}' })); s.wave.rotation.x = -PI / 2; s.wave.position.y = .06; s.wave.visible = false; c.group.add(s.wave);
  },
  event(c, e) {
    const s = c.s;
    if (e.e === 'bump' || e.e === 'smash') { const [i, j] = e.e === 'bump' ? [e.a, e.b] : [e.v, e.a], A = c.ent(i), B = c.ent(j); if (A && B) { const w = atan2(B.x - A.x, B.z - A.z); for (const [id, k] of [[i, 1], [j, 1]]) { const b = s.B.get(id); if (b) (b.sq = min(1, .35 + e.p * .06)), (b.sa = w), (b.fl = e.e === 'smash' ? 1 : .4); } }
      if (e.e === 'smash') { c.fx.hit(e.x, e.y, e.z, { heavy: e.p > 7 }); c.fx.q(0, e.x, .08, e.z, .4, 1.4 + e.p * .16, .35, WHT, { flat: 1, par: .9 }); c.fx.spray(e.x, e.y, e.z, 6 + e.p | 0, [WHT, ICE, PNK], 4 + e.p * .4, .24, .6, 3); snd(c, e.p > 8 ? 'bomb' : 'boing', { x: e.x, z: e.z, vol: cl(e.p / 11, .4, 1) }); if (e.v === c.myId || e.a === c.myId) quake(c, cl(e.p / 16, .2, .7)); } }
    else if (e.e === 'boing') { const b = s.P.get(e.b), p = c.ent(e.id); if (b) b.k = 1; if (p) { const q = s.B.get(e.id); if (q && b) (q.sq = .7), (q.sa = atan2(p.x - b.x, p.z - b.z)), (q.fl = .5); c.fx.bump(p.x, p.y, p.z, .7); snd(c, 'boing', { x: p.x, z: p.z, vol: .6 }); } }
    else if (e.e === 'lunge') { const p = c.ent(e.id); if (p) c.fx.dash(p.x, p.y, p.z, p.yaw, 3), snd(c, 'dash', { x: p.x, z: p.z, vol: .5 }); }
    else if (e.e === 'charge') { s.ch = 1; snd(c, 'buff', { x: 0, z: 0, vol: .8 }); }
    else if (e.e === 'pulse') { s.ch = 0; s.wv = 0; s.wr = e.r; for (const b of s.P.values()) if (b.t === 'core') b.k = 1.4; snd(c, 'slam', { x: 0, z: 0 }); quake(c, .3); c.fx.puffs(0, .3, 0, 12, DST, 7, .9, .5); }
    else if (e.e === 'crack') { s.crack = 2.2; snd(c, 'tilefall', { x: 0, z: 0 }); c.toast && c.toast('Край трещит! К центру!'); }
    else if (e.e === 'drop') { snd(c, 'tilefall', {}); quake(c, .5); for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, r = e.r + 1; c.fx.p(sin(a) * r, .1, cos(a) * r, rr(-1, 1), rr(1, 4), rr(-1, 1), i & 1 ? WHT : ICE, .5, .3, 1, 1, 14, .5); } }
  },
  update(c, dt) {
    const s = c.s; s.clk += dt; s.crack = max(0, s.crack - dt); const seen = new Set();
    for (const [id, e] of alive(c)) {
      if (!(e.fl & COLB) && c.phase !== 'intro') continue; seen.add(id); let b = s.B.get(id);
      if (!b) { const m = new THREE.Mesh(ballG(), shell(id === c.myId ? 0xffe14a : PAL[id % PAL.length])), g = new THREE.Group(); m.renderOrder = 5; g.add(m); c.group.add(g); s.B.set(id, b = { g, m, x: e.x, z: e.z, q: new THREE.Quaternion(), sq: 0, sa: 0, fl: 0, t: 0 }); }
      const dx = e.x - b.x, dz = e.z - b.z, d = hypot(dx, dz); b.x = e.x; b.z = e.z; if (d > 1e-4 && d < 2) b.q.premultiply(Q1.setFromAxisAngle(V.set(dz / d, 0, -dx / d), d / RAD));
      b.t += dt; b.sq *= exp(-dt * 4.5); b.fl = max(0, b.fl - dt * 5); const k = b.sq * .42 * cos(b.t * 26) * (b.sq > .02 ? 1 : 0), big = e.sc || 1; if (b.sq < .02) b.t = 0;
      b.g.position.set(e.x, e.y + RAD * big, e.z); b.g.rotation.y = b.sa; b.g.scale.set(RAD * big * (1 + k * .5), RAD * big * (1 + k * .5), RAD * big * (1 - k)); b.m.quaternion.copy(Q2.setFromAxisAngle(Y, -b.sa)).multiply(b.q); b.m.material.uniforms.uF.value = b.fl * .8;
      const a = e.actor; if (a && a.o) { const h = (a.H || 1.8), q = min(1, 1.62 / h); a.o.scale.multiplyScalar(q); a.o.position.y += .13 + max(0, 1.5 - h * q) * .3; } // боец помещается внутрь
      if (d / max(dt, .001) > 8.5 && R() < dt * 30) c.fx.p(e.x, e.y + .15, e.z, rr(-1, 1), 1, rr(-1, 1), WHT, .4, .9, .4, 4, -.2, 2, 0, .7);
    }
    for (const [id, b] of s.B) if (!seen.has(id)) { c.fx.spray(b.g.position.x, b.g.position.y, b.g.position.z, 14, [WHT, ICE, PNK], 6, .3, .7, 3); snd(c, 'pop', { x: b.x, z: b.z }); c.group.remove(b.g); b.m.material.dispose(); s.B.delete(id); }
    for (const [id, b] of s.P) { const p = plat(c, id); b.k *= exp(-dt * 5); if (p && p.on === false) { b.vy -= 26 * dt; b.m.position.y += b.vy * dt; b.m.rotation.x += dt * 2; b.m.visible = b.m.position.y > -14; if (b.t === 'core' && s.orb) s.orb.visible = false; continue; } const w = p && p.wob ? .05 * sin(s.clk * 45 + b.x) : 0, k = b.k * .3 * cos(s.clk * 30); b.m.position.set(b.x + w, p && p.wob ? abs(w) : 0, b.z + w); b.m.scale.set(1 + k, 1 - k * .8, 1 + k); }
    if (s.orb) { s.cc = (s.cc || 0) + ((s.ch ? 1 : 0) - (s.cc || 0)) * min(1, dt * 5); const k = s.cc; s.orb.material.color.setRGB(.29 + .71 * k, .78 - .5 * k, 1 - .7 * k); s.orb.scale.setScalar(.85 + .55 * k + .08 * k * sin(s.clk * 40) + .05 * sin(s.clk * 4)); s.orb.position.y = 1.5 + k * .3; if (k > .3 && R() < dt * 40) { const a = R() * TAU; c.fx.p(sin(a) * 2.4, 1.5, cos(a) * 2.4, -sin(a) * 5, 0, -cos(a) * 5, k > .7 ? ORG : ICE, .34, .1, .42, 3, 0, 0, .4); } }
    if (s.wv !== undefined && s.wv < 1) { s.wv += dt / .45; const u = min(1, s.wv); s.wave.visible = u < 1; s.wave.material.uniforms.u.value = 1 - (1 - u) ** 2; s.wave.scale.setScalar(s.wr || 5); }
  },
  hud(c) { const s = c.s, n = s.B.size; return s.crack > 0 ? { text: 'К центру!', big: 'КРАЙ ТРЕЩИТ', bar: s.crack / 2.2, color: '#ff5a4a' } : { text: `Шаров на льду: ${n}. Удар = таран`, bar: cl(c.left / 45, 0, 1), color: '#6ad8ff' }; },
  dispose(c) { const s = c.s; if (!s) return; for (const b of s.B.values()) b.m.material.dispose(); s.orb && s.orb.material.dispose(); s.wave.material.dispose(); },
};

// ================================================= ВЕТЕР
const snowTop = (b, w, d, y) => b.box(w, .16, d, 0xf6fbff, 0, y, 0);
const sign = (k, s, w, h, col, bg) => face('s_' + k, w, h, 256, Math.round(256 * h / w), (x, W, H) => { x.fillStyle = bg; x.fillRect(0, 0, W, H); ink(x, s, W / 2, H / 2 + 3, min(H * .6, W / s.length * .92), col, '#17131f', 7); });
const kiosk = () => { const g = new THREE.Group(); g.add(body('kiosk', b => { b.box(2.4, 1.5, 1.7, 0x3f8fe0, 0, .75); b.box(1.7, .62, .1, 0xbfeaff, 0, 1, .86); for (let i = 0; i < 6; i++) b.box(.44, .1, .8, i & 1 ? 0xfff2f2 : 0xff4a4a, -1.1 + i * .44, 1.56, 1.05, .35); b.box(1.8, .1, .3, 0xd9a45a, 0, .62, 1); b.box(2.6, .2, 1.9, 0x2a5aa0, 0, 1.6); for (let i = 0; i < 5; i++) b.box(.2, .3, .12, [0xff4a3a, 0xffd23a, 0x7dff6a, 0xff7ad0, 0xffa030][i], -.6 + i * .3, .9, .93); snowTop(b, 2.5, 1.8, 1.76); }, .045)); const f = sign('lar', 'ЛАРЁК', 1.9, .48, '#ffe14a', '#c4281c'); f.position.set(0, 2.08, .5); g.add(f); return g; };
const COVM = {
  larek: kiosk,
  lift: () => { const g = new THREE.Group(); g.add(body('lift', b => { b.box(3, 1.5, 1.9, 0xc96a4a, 0, .75); for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) b.box(.46, .03, .03, 0x8a3f2c, -1.15 + j * .58 + (i & 1) * .15, .35 + i * .42, .96); b.box(.8, 1.25, .1, 0x4a6a8a, -.7, .63, .96); b.box(.1, .1, .1, 0xffd23a, -.42, .63, 1.03); b.box(3.2, .2, 2.1, 0x7a8294, 0, 1.55); snowTop(b, 3.1, 2, 1.72); }, .045)); const f = sign('lift', 'НЕ ВЛЕЗАЙ', 1.5, .34, '#ffe14a', '#2a2f3a'); f.position.set(.62, .95, .975); g.add(f); return g; },
  truba: () => body('truba', b => { b.box(1.5, 1.3, 1.2, 0xb85a3e, 0, .65); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) b.box(.4, .03, .03, 0x7a3524, -.48 + j * .48, .3 + i * .36, .61); b.box(1.7, .18, 1.4, 0x8a93a4, 0, 1.36); for (const x of [-.36, .36]) b.cyl(.2, .2, .4, 8, 0x5a6274, x, 1.65), b.lathe([[0, 0], [.34, 0], [0, .24]], 8, 0x3a4252, x, 1.9); }, .045),
  ant: () => body('ant', b => { b.box(.8, .3, .8, 0x7a8294, 0, .15); b.cyl(.07, .05, 3.4, 6, 0xc8d0dc, 0, 1.9); for (let i = 0; i < 5; i++) b.box(1.7 - i * .24, .06, .06, 0xe8eef6, 0, 2.2 + i * .28); b.cyl(.5, .1, .16, 10, 0xf4f8ff, .3, 1.35, .15, 1.2, .5); }, .04),
};
const GRAB = { // летящий мусор
  w_dosh: () => { const g = new THREE.Group(); g.add(body('dosh', b => { b.box(1, .5, 1, 0xf4f4ee, 0, 0); b.box(1.1, .1, 1.1, 0xe03a2c, 0, .27); b.box(1.02, .2, 1.02, 0xe03a2c, 0, -.03); for (let i = 0; i < 6; i++) b.ring(.15, .035, 6, 0xffd86a, rr(-.3, .3), .36, rr(-.3, .3), PI / 2 + rr(-.4, .4), 0, 0); }, .045)); const f = sign('dosh', 'ДОШИК', .98, .24, '#ffe14a', '#e03a2c'); f.position.set(0, -.02, .53); g.add(f); return g; },
  w_kover: () => { const geo = new THREE.PlaneGeometry(2.9, 1.8, 12, 1), m = new THREE.Mesh(geo, once('kovM', () => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, map: canv(256, 160, (x, w, h) => { x.fillStyle = '#ffe9b8'; x.fillRect(0, 0, w, h); x.fillStyle = '#8c1626'; x.fillRect(8, 0, w - 16, h); x.fillStyle = '#d9a43a'; x.fillRect(18, 10, w - 36, h - 20); x.fillStyle = '#c4283a'; x.fillRect(24, 16, w - 48, h - 32); const dia = (X, Y0, r, c1, c2) => { for (const [k, q] of [[r, c1], [r * .62, c2], [r * .3, c1]]) { x.fillStyle = q; x.beginPath(); x.moveTo(X - k * 1.25, Y0); x.lineTo(X, Y0 - k); x.lineTo(X + k * 1.25, Y0); x.lineTo(X, Y0 + k); x.fill(); } }; dia(w / 2, h / 2, 54, '#1f2f6a', '#ffd86a'); for (const X of [48, w - 48]) for (const Z of [38, h - 38]) dia(X, Z, 18, '#1f6a4a', '#ffe9b8'); }) }))); const g = new THREE.Group(); m.rotation.order = 'YXZ'; m.rotation.x = -PI / 2; g.add(m); g.userData.k = m; return g; },
  w_holod: () => { const g = new THREE.Group(); g.add(body('holod', b => { b.box(1.25, 2.3, 1.1, 0xf4f8ff); b.box(1.29, .06, 1.14, 0x9aa8c0, 0, .42); b.box(.09, .55, .12, 0x8a94a8, .45, .85, .6); b.box(.09, .7, .12, 0x8a94a8, .45, -.05, .6); [[-.3, .8, 0xff4a4a], [-.05, .95, 0xffd23a], [-.35, .1, 0x4ac8ff], [0, -.1, 0x7dff6a], [-.2, -.4, 0xff7ad0]].forEach(([x, y, q]) => b.box(.16, .16, .05, q, x, y, .58)); for (const x of [-.45, .45]) b.box(.2, .14, .8, 0x3a4252, x, -1.2); }, .05)); const f = sign('zil', 'ЗИЛ', .5, .2, '#d8202a', '#f4f8ff'); f.position.set(-.25, 1, .575); g.add(f); return g; },
  w_velik: () => body('velik', b => { for (const x of [-.72, .72]) { b.ring(.5, .07, 14, 0x23252f, x, .1); b.ring(.44, .025, 12, 0xd8dee8, x, .1); for (let i = 0; i < 3; i++) b.box(.86, .025, .025, 0xd8dee8, x, .1, 0, 0, 0, i * PI / 3); b.cyl(.08, .08, .2, 7, 0xffd23a, x, .1, 0, PI / 2); } const l = (x0, y0, x1, y1, q = 0xff3f7f) => b.box(hypot(x1 - x0, y1 - y0), .1, .1, q, (x0 + x1) / 2, (y0 + y1) / 2, 0, 0, 0, atan2(y1 - y0, x1 - x0)); l(-.72, .1, -.25, .8); l(-.72, .1, 0, .08); l(0, .08, -.28, .85); l(0, .08, .5, .78); l(-.25, .75, .5, .78); l(.72, .1, .46, 1.02); b.box(.4, .1, .22, 0x23252f, -.3, .95); b.box(.1, .08, .8, 0xc8d0dc, .46, 1.05); b.box(.16, .1, .2, 0x23252f, .46, 1.05, .38); b.box(.16, .1, .2, 0x23252f, .46, 1.05, -.38); }, .035),
  w_larek: kiosk, w_truba: () => COVM.truba(), w_ant: () => COVM.ant(),
};
const flyU = (m, o, c, dt) => {
  const u = m.userData, k = o.type; u.t = (u.t || R() * 5) + dt; const p = m.children[0] && !m.isMesh ? m : m;
  if (k === 'w_kover') { const q = u.k, P = q.geometry.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, sin(P.getX(i) * 2.6 - u.t * 15) * .24); P.needsUpdate = true; m.rotation.set(0, o.yaw - PI / 2, 0); q.position.y = .45 + sin(u.t * 6) * .12; }
  else if (k === 'w_velik') { m.rotation.set(0, o.yaw - PI / 2, 0); m.rotation.order = 'YXZ'; m.rotation.z = -u.t * 6; m.position.y = o.y + .65 + abs(sin(u.t * 6)) * .45; m.scale.setScalar(1.15); }
  else if (k === 'w_holod') { m.rotation.order = 'YXZ'; m.rotation.set(u.t * 5.2, o.yaw, 0); m.position.y = o.y + .75 + abs(sin(u.t * 5.2)) * .5; }
  else if (k === 'w_dosh') { m.rotation.order = 'YXZ'; m.rotation.set(u.t * 9, o.yaw, u.t * 4); m.position.y = o.y + .5 + sin(u.t * 7) * .15; m.scale.setScalar(1.15); }
  else { m.rotation.order = 'YXZ'; m.rotation.set(min(u.t0 = (u.t0 || 0) + dt, 4) * 1.4, o.yaw * min(1, u.t0) + u.t0 * 2, u.t0 * .8); }
  if (R() < dt * 18) c.fx.p(o.x + rr(-.6, .6), max(.1, o.y + rr(0, .8)), o.z + rr(-.6, .6), 0, rr(.2, 1), 0, DST, .35, .8, .4, 4, -.2, 2, 0, .8);
};
const O = Object.fromEntries(Object.entries(GRAB).map(([k, make]) => [k, { make, update: flyU }]));
const arrowTex = () => canv(128, 256, (x, w, h) => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(64, 6); x.lineTo(122, 84); x.lineTo(86, 84); x.lineTo(86, 246); x.lineTo(42, 246); x.lineTo(42, 84); x.lineTo(6, 84); x.closePath(); x.lineWidth = 9; x.strokeStyle = '#17131f'; x.lineJoin = 'round'; x.stroke(); x.fill(); });
const NS = 190;
const wind = {
  styles: { roof: { top: '#e6f1fb', side: '#c2785a' }, cov_larek: { top: '#2a5aa0', side: '#3f8fe0' }, cov_lift: { top: '#7a8294', side: '#c96a4a' }, cov_truba: { top: '#8a93a4', side: '#b85a3e' }, cov_ant: { top: '#7a8294', side: '#7a8294' }, cov_par: { top: '#f6fbff', side: '#a86a50' } },
  objects: O,
  build(c) {
    const G = c.group, s = c.s = { cov: new Map(), L: [], clk: 0, a: 0, A: 0, ph: 0, n: 0, sh: new Set(), ar: [], rip: [], sn: 0 };
    const I = c.info || {}; for (const [id, t, x, z] of I.cov || []) { const m = (COVM[t] || COVM.truba)(); m.position.set(x, 0, z); G.add(m); s.cov.set(id, { m, t, x, z, k: 0 }); }
    s.hw = I.hw || 9; s.hd = I.hd || 6;
    // дом под крышей: девять этажей окон
    const H = 13; const fac = (w, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), once('fac', () => new THREE.MeshLambertMaterial({ map: canv(512, 512, (x, W, h) => { x.fillStyle = '#b9785c'; x.fillRect(0, 0, W, h); for (let j = 0; j < 9; j++) { x.fillStyle = '#9a5f48'; x.fillRect(0, j * 57 + 52, W, 5); for (let i = 0; i < 9; i++) { const on = (i * 7 + j * 5) % 4; x.fillStyle = '#5a3426'; x.fillRect(i * 57 + 11, j * 57 + 9, 37, 37); x.fillStyle = on === 0 ? '#ffd86a' : on === 1 ? '#ff9f5a' : '#4a6a9a'; x.fillRect(i * 57 + 14, j * 57 + 12, 31, 31); x.fillStyle = '#5a3426'; x.fillRect(i * 57 + 28, j * 57 + 12, 3, 31); } } }), emissive: 0x3a2a20 }))); m.position.y = -1.02 - H / 2; G.add(m); return m; }; fac(s.hw * 2 - 3.4, s.hd * 2 - .2); fac(s.hw * 2 - .2, s.hd * 2 - 3.2);
    // полосы снега и ветра
    const g = once('strG', () => { const q = new THREE.BoxGeometry(.075, .03, 1); q.userData.keep = 1; return q; }); s.st = new THREE.InstancedMesh(g, once('strM', () => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .8, depthWrite: false })), NS); s.st.frustumCulled = false; G.add(s.st); s.S = Array.from({ length: NS }, () => ({ x: rr(-17, 17), y: rr(.2, 5), z: rr(-13, 13), v: rr(.7, 1.35), l: rr(.6, 1.6) }));
    // большие стрелки на крыше
    s.arM = new THREE.MeshBasicMaterial({ map: once('arT', arrowTex), transparent: true, depthWrite: false, color: 0xffe14a, opacity: 0 }); s.arr = new THREE.Group(); for (const [x, z] of [[0, 0], [-4.4, .8], [4.4, .8]]) { const h = new THREE.Group(), m = new THREE.Mesh(once('arG', () => { const q = new THREE.PlaneGeometry(2.3, 4.4); q.userData.keep = 1; return q; }), s.arM); m.rotation.x = -PI / 2; m.rotation.z = PI; h.position.set(x, .07, z); h.add(m); m.renderOrder = 2; s.arr.add(h); s.ar.push([h, m]); } G.add(s.arr);
    s.lnM = once('lnM', () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: canv(64, 768, (x, w, h) => { x.fillStyle = 'rgba(255,60,50,.2)'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,60,50,.95)'; for (let i = 0; i < 12; i++) { const y = h - i * 64 - 8; x.beginPath(); x.moveTo(5, y); x.lineTo(32, y - 24); x.lineTo(59, y); x.lineTo(59, y - 20); x.lineTo(32, y - 44); x.lineTo(5, y - 20); x.fill(); } }) }));
    // ветроуказатель
    s.sock = new THREE.Group(); s.sock.add(body('sockp', b => { b.cyl(.06, .05, 2.6, 6, 0xc8d0dc, 0, 1.3); b.sph(.1, 6, 0xffd23a, 0, 2.65); }, .035)); s.sk = body('sock', b => { for (let i = 0; i < 5; i++) b.cyl(.34 - i * .045, .3 - i * .045, .42, 8, i & 1 ? 0xffffff : 0xff5a1f, 0, 0, .25 + i * .42, PI / 2); }, .035); s.sk.position.y = 2.45; s.sock.add(s.sk); const l = (I.cov || []).find(q => q[1] === 'lift'); s.sock.position.set(l ? l[2] + 1 : 0, 1.6, l ? l[3] - .4 : 0); G.add(s.sock);
    s.home = new THREE.Vector3(0, 0, 0);
  },
  event(c, e) {
    const s = c.s;
    if (e.e === 'warn') { s.wa = e.a; s.warn = e.h ? 2.5 : 1.35; s.h = e.h; snd(c, 'wind', { dur: 1.6, vol: .8 + min(.4, e.n * .05), rate: .9 }); if (e.h) snd(c, 'wind', { dur: 8, vol: 1, rate: 1.4 }), quake(c, .7); }
    else if (e.e === 'gust') { snd(c, 'wind', { dur: 2.6, vol: 1.1, rate: 1.1 + e.n * .05 }); quake(c, .2 + e.n * .04); }
    else if (e.e === 'lane') { const len = 24, h = new THREE.Group(), m = new THREE.Mesh(new THREE.PlaneGeometry(e.w * 2, len), s.lnM); m.rotation.x = -PI / 2; m.rotation.z = PI; h.rotation.y = e.a; h.position.set(e.x, .05 + s.L.length * .004, e.z); h.add(m); c.group.add(h); s.L.push({ h, m, t: e.t + .5, T: e.t + .5, a: e.a }); if (e.k === 'holod' || e.k === 'larek') snd(c, 'truckhorn', { vol: .25 }); }
    else if (e.e === 'whack') { c.fx.hit(e.x, e.y, e.z, { heavy: e.k !== 'w_dosh' }); if (e.k === 'w_dosh') c.fx.spray(e.x, e.y, e.z, 16, [YEL, ORG, WHT], 5, .25, .8, 1); snd(c, e.k === 'w_holod' || e.k === 'w_larek' ? 'iron' : 'whack2', { x: e.x, z: e.z }); if (e.id === c.myId) quake(c, .5); }
    else if (e.e === 'crash') { const b = s.cov.get(e.b); if (b) b.k = 1; const col = e.k === 'w_dosh' ? [YEL, RED, WHT] : e.k === 'w_velik' ? [PNK, GRY, WHT] : [WHT, ICE, GRY]; c.fx.spray(e.x, e.y, e.z, 20, col, 6.5, .34, .9, 1, 1.1); c.fx.puffs(e.x, e.y, e.z, 7, DST, 3, .9, .5); snd(c, e.k === 'w_dosh' ? 'splat' : 'iron', { x: e.x, z: e.z, vol: .8 }); if (e.k === 'w_holod') quake(c, .35); }
    else if (e.e === 'rip') { const b = s.cov.get(e.b), p = plat(c, e.b); if (b) { b.m.visible = false; c.fx.puffs(b.x, .4, b.z, 14, DST, 5, 1.3, .7); c.fx.spray(b.x, .6, b.z, 22, [ORG, WHT, GRY], 7, .36, 1, 1); snd(c, 'trucksmash', { x: b.x, z: b.z }); quake(c, .6); } else if (p) { const m = body('par' + p.hw.toFixed(2) + p.hd.toFixed(2), q => q.box(p.hw * 2, .5, p.hd * 2, 0xc2785a).box(p.hw * 2 + .1, .12, p.hd * 2 + .1, 0xf6fbff, 0, .28)); m.position.set(p.x, .25, p.z); c.group.add(m); s.rip.push({ m, t: 0, vx: sin(s.a) * 9, vz: cos(s.a) * 9 }); c.fx.puffs(p.x, .3, p.z, 10, DST, 4, 1, .6); snd(c, 'tilefall', { x: p.x, z: p.z }); } }
    else if (e.e === 'tail') { const p = c.ent(e.id); if (p) c.fx.trail(p.actor && p.actor.o); snd(c, 'fly', p ? { x: p.x, z: p.z, vol: .7 } : {}); }
    else if (e.e === 'saved') this.saved(c, e);
  },
  saved(c, e) { if (e.id === c.myId && c.toast) c.toast('Повезло! Следующий раз насовсем'); },
  update(c, dt) {
    const s = c.s, d = c.data; s.clk += dt; if (d && d.a !== undefined) { const q = atan2(sin(d.a - s.a), cos(d.a - s.a)); s.a += q * min(1, dt * 9); s.A += (d.A - s.A) * min(1, dt * 9); s.ph = d.p; s.sh = Array.isArray(d.s) ? d.s : []; }
    s.warn = max(0, (s.warn || 0) - dt); const ux = sin(s.a), uz = cos(s.a), A = s.A, k = cl(A / 30, 0, 1.4);
    // снежные полосы несёт ветром
    Q1.setFromAxisAngle(Y, s.a); for (let i = 0; i < NS; i++) { const q = s.S[i], v = (2 + A * .85) * q.v; q.x += ux * v * dt; q.z += uz * v * dt; q.y -= (1.2 - k * .8) * dt * q.v; if (q.y < .1) q.y = 5; if (abs(q.x) > 17) q.x = -Math.sign(q.x) * 16.9; if (abs(q.z) > 13) q.z = -Math.sign(q.z) * 12.9; const w = .8 + k * .5; M4.compose(V.set(q.x, q.y, q.z), Q1, S1.set(1.3 * w, 1.3 * w, q.l * (.12 + k * 2.6))); s.st.setMatrixAt(i, M4); } s.st.instanceMatrix.needsUpdate = true;
    // стрелки
    const on = s.warn > 0, gust = s.ph >= 2; s.arM.opacity += ((on ? .55 + .45 * abs(sin(s.clk * 11)) : gust ? .32 : 0) - s.arM.opacity) * min(1, dt * 14); s.arM.color.setHex(gust ? 0xff5a4a : 0xffe14a); s.arr.visible = s.arM.opacity > .02; for (const [h, m] of s.ar) { h.rotation.y = on && s.wa !== undefined && !s.h ? s.wa : s.a; const p = (s.clk * (gust ? 2.4 : 1.4)) % 1; m.position.z = (p - .5) * 1.1; h.scale.setScalar(on ? 1.12 + .1 * sin(s.clk * 11) : 1); }
    for (const l of s.L) { l.t -= dt; const u = 1 - l.t / l.T; l.h.scale.x = .8 + .2 * sin(s.clk * 18); l.m.visible = l.t > 0 && (sin(s.clk * 26) > -.55); } s.L = s.L.filter(l => { if (l.t > 0) return true; c.group.remove(l.h); l.m.geometry.dispose(); return false; });
    s.sk.rotation.set(cl(1.2 - k * 1.25, .02, 1.2) + sin(s.clk * 13) * .07 * k, s.a + sin(s.clk * 17) * .12 * k, 0, 'YXZ');
    for (const b of s.cov.values()) { b.k *= exp(-dt * 5); const w = b.k * .12 * sin(s.clk * 40) + (gust ? .012 * sin(s.clk * 31 + b.x) : 0) * (b.t === 'ant' ? 4 : 1); b.m.rotation.set(w + (b.t === 'ant' ? uz * k * .14 : 0), 0, w - (b.t === 'ant' ? ux * k * .14 : 0)); }
    for (const r of s.rip) { r.t += dt; r.m.position.x += r.vx * dt; r.m.position.z += r.vz * dt; r.m.position.y += (3 - r.t * 5) * dt; r.m.rotation.x += dt * 5; r.m.rotation.y += dt * 3; r.m.visible = r.t < 3; }
    // спрятавшимся зелёное кольцо, остальных обдувает
    if ((s.sn -= dt) < 0) { s.sn = .22; for (const [id, e] of alive(c)) if (s.sh.includes(id) && A > 10) c.fx.q(0, e.x, e.y + .06, e.z, .75, .85, .3, GRN, { flat: 1, par: .7, a: .8 }); else if (A > 18) c.fx.p(e.x + ux * .5, e.y + rr(.4, 1.4), e.z + uz * .5, ux * 9, .5, uz * 9, WHT, .4, .7, .35, 4, 0, 1, 0, .7); }
    if (s.ph === 3 && R() < dt * 2) quake(c, .15);
  },
  hud(c) {
    const s = c.s, me = s.sh.includes(c.myId), hid = me ? 'Ты в укрытии' : 'Спрячься за трубу или ларёк!'; const g = cl(s.A / 36, 0, 1);
    if (s.warn > 0 && !s.h) return { text: hid, big: 'СЕЙЧАС ДУНЕТ!', bar: s.warn / 1.35, color: '#ffe14a' };
    if (s.ph === 3) return { text: hid, big: 'УРАГАН', bar: 1, color: '#ff5a4a' }; if (s.ph === 2) return { text: hid, bar: g, color: me ? '#7dff6a' : '#ff5a4a' }; return { text: 'Затишье. Бей по ветру!', bar: g, color: '#9adfff' };
  },
  dispose(c) { const s = c.s; if (!s) return; s.arM.dispose(); s.st.dispose && s.st.dispose(); },
};
const bev = ball.event; ball.event = function (c, e) { if (e.e === 'saved') return wind.saved(c, e); bev.call(this, c, e); };
export default { money, ball, wind };
