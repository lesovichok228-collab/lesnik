// Бойцы и предметы. Модели и ходьба взяты из старой игры («Лесник: выживач»), бои пересобраны под сетевой снимок.
// Поза действия целиком зависит от actMs, поэтому удар на экране совпадает с моментом h на сервере.
import { CH, ACT, ACTT, FL } from '../shared/const.js';
const THREE = globalThis.THREE;
THREE.ColorManagement.enabled = false; // цвета как в старой игре: рендерер с outputColorSpace = LinearSRGBColorSpace

const PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, min = Math.min, max = Math.max;
const cl = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const E = (v, a, b) => { const t = cl((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const L = (a, b, t) => a + (b - a) * t;
const W = a => a - Math.round(a / TAU) * TAU;
const MODELS = {};

// ================= ЗАГРУЗКА =================
const BASE = new URL('../assets/models/', import.meta.url).href;
let loading = null;
export function loadActors(onProgress) {
  return (loading ||= load(onProgress).catch(e => { loading = null; throw e; }));
}
const get = async (u, f) => {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(u);
      if (!r.ok) throw new Error(u + ' ' + r.status);
      return await r[f]();
    } catch (e) {
      if (i > 1) throw e;
      await new Promise(k => setTimeout(k, 400 * (i + 1)));
    }
  }
};
async function load(onProgress) {
  const D = await get(BASE + 'index.json', 'json'), ks = Object.keys(D);
  let done = 0;
  await Promise.all(ks.map(async k => {
    const [bin, img] = await Promise.all([
      get(BASE + k + '.bin', 'arrayBuffer'),
      get(BASE + k + '.webp', 'blob').then(b => new Promise((ok, no) => {
        const im = new Image(), u = URL.createObjectURL(b);
        im.onload = () => { URL.revokeObjectURL(u); ok(im); };
        im.onerror = () => no(new Error('текстура ' + k));
        im.src = u;
      })),
    ]);
    build(k, D[k], new Uint8Array(bin), img);
    onProgress && onProgress(++done / ks.length);
  }));
}
function build(k, d, B, img) {
  let at = 0;
  const vi = () => { let r = 0, s = 0, b; do { b = B[at++]; r |= (b & 127) << s; s += 7; } while (b > 127); return r; },
    zz = () => { const v = vi(); return v & 1 ? -(v + 1) / 2 : v / 2; };
  const n = d.n, i1 = new Uint16Array(d.i1), i2 = new Uint16Array(d.i2);
  let hw = 0, pr = 0;
  for (let i = 0; i < d.i1; i++) { const c = vi(); i1[i] = hw - c; if (!c) hw++; }
  for (let i = 0; i < d.i2; i++) i2[i] = pr += zz();
  const q = new Int16Array(n * 3), p = new Float32Array(n * 3), u = new Float32Array(n * 2);
  for (let a = 0; a < 3; a++) { pr = 0; for (let i = 0; i < n; i++) { q[i * 3 + a] = pr += zz(); p[i * 3 + a] = pr / d.ps; } }
  for (let a = 0; a < 2; a++) { pr = 0; for (let i = 0; i < n; i++) u[i * 2 + a] = (pr += zz()) / 8191; }
  const si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) si[i * 4] = B[at + i];
  for (let i = 0; i < n; i++) si[i * 4 + 1] = B[at + n + i];
  for (let i = 0; i < n; i++) { const w = Math.round((B[at + 2 * n + i] / 100) * 255); sw[i * 4] = w; sw[i * 4 + 1] = 255 - w; }
  // нормали, общие на швах текстуры
  const N = new Float32Array(n * 3), key = new Map(), first = new Uint16Array(n);
  for (let i = 0; i < n; i++) {
    const h = (q[i * 3] + 32768) * 4294967296 + (q[i * 3 + 1] + 32768) * 65536 + q[i * 3 + 2] + 32768, f = key.get(h);
    if (f === undefined) key.set(h, (first[i] = i)); else first[i] = f;
  }
  const acc = (ix, skip) => { for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3,
      x1 = p[b] - p[a], y1 = p[b + 1] - p[a + 1], z1 = p[b + 2] - p[a + 2], x2 = p[c] - p[a], y2 = p[c + 1] - p[a + 1], z2 = p[c + 2] - p[a + 2],
      nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2;
    for (let j = 0; j < 3; j++) { const f = first[ix[i + j]] * 3; if (skip && skip[f / 3]) continue; N[f] += nx; N[f + 1] += ny; N[f + 2] += nz; }
  } };
  acc(i1);
  // часть вершин есть только в дальней сетке: им нормали считаем по ней
  const has = new Uint8Array(n);
  for (let i = 0; i < d.i1; i++) has[first[i1[i]]] = 1;
  acc(i2, has);
  for (let i = 0; i < n; i++) if (first[i] === i) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; N[i * 3] /= l; N[i * 3 + 1] /= l; N[i * 3 + 2] /= l; }
  for (let i = 0; i < n; i++) { const f = first[i]; if (f !== i) { N[i * 3] = N[f * 3]; N[i * 3 + 1] = N[f * 3 + 1]; N[i * 3 + 2] = N[f * 3 + 2]; } }
  const BA = THREE.BufferAttribute, A = { position: new BA(p, 3), normal: new BA(N, 3), uv: new BA(u, 2), skinIndex: new BA(si, 4), skinWeight: new BA(sw, 4, true) };
  const geo = ix => { const g = new THREE.BufferGeometry(); for (const a in A) g.setAttribute(a, A[a]); g.setIndex(ix); return g; };
  const x1 = new BA(i1, 1), x2 = new BA(i2, 1);
  // у обводки те же буферы, но без волосков (они в конце индекса)
  const cut = (ix, o, a) => (o === a.length ? geo(ix) : geo(new BA(a.subarray(0, o), 1)));
  const g1 = geo(x1);
  g1.computeBoundingSphere();
  const sph = g1.boundingSphere.clone();
  sph.radius = sph.radius * 1.5 + 0.3;
  const t = new THREE.Texture(img);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 2;
  t.needsUpdate = true;
  const R = {};
  for (const [nm, , r] of d.b) R[nm] = r;
  MODELS[k] = { k, d, t, sph, R, g: [g1, geo(x2)], o: [cut(x1, d.o1, i1), cut(x2, d.o2, i2)] };
}

// ================= МАТЕРИАЛЫ =================
// обводка: вывернутая оболочка, толщина держится около пикселя-полутора на любом расстоянии
const VH = { value: 720 };
function olCompile(s) {
  s.uniforms.uK = this.uK;
  s.uniforms.uVH = VH;
  s.vertexShader = 'uniform float uK, uVH;\n' + s.vertexShader
    .replace('#include <begin_vertex>', 'float ow = clamp(-(modelViewMatrix * vec4(position, 1.)).z * 2.8 / (projectionMatrix[1][1] * uVH), .0035, .02) * uK; vec3 transformed = position + normal * ow;')
    .replace('#include <project_vertex>', '#include <project_vertex>\n vec4 oq = projectionMatrix * (mvPosition + vec4(0., 0., -.035, 0.)); gl_Position.z = oq.z / oq.w * gl_Position.w;');
}
const olMat = k => { const m = new THREE.MeshBasicMaterial({ color: 0x0d0a0c, side: THREE.BackSide }); m.uK = { value: k }; m.onBeforeCompile = olCompile; return m; };
// тело: uFx цвет и сила подкраски, uRim 1 красит только края силуэта
function bodyCompile(s) {
  s.uniforms.uFx = this.uFx;
  s.uniforms.uRim = this.uRim;
  s.fragmentShader = 'uniform vec4 uFx; uniform float uRim;\n' + s.fragmentShader.replace('#include <opaque_fragment>',
    '#include <opaque_fragment>\n float rm = 1. - abs(dot(normalize(vNormal), normalize(vViewPosition))); gl_FragColor.rgb = mix(gl_FragColor.rgb, uFx.rgb, clamp(uFx.a * mix(1., rm * rm * 2.4, uRim), 0., 1.));');
}
const bodyMat = t => {
  const m = new THREE.MeshLambertMaterial({ map: t, emissive: 0x33302f, emissiveMap: t });
  m.uFx = { value: new THREE.Vector4(1, 1, 1, 0) };
  m.uRim = { value: 0 };
  m.onBeforeCompile = bodyCompile;
  return m;
};
// предметы и оружие: один материал на всех, цвет в вершинах, контур запечён в сетку
let PMAT = null;
const propMat = () => {
  if (PMAT) return PMAT;
  PMAT = new THREE.MeshLambertMaterial({ vertexColors: true });
  PMAT.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * .22;'); };
  return PMAT;
};
let SHM = null, SHG = null;
function shadowMesh(r) {
  if (!SHM) {
    const n = 32, a = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) a[(y * n + x) * 4 + 3] = 150 * (1 - E(Math.hypot(x - 15.5, y - 15.5) / 15.5, 0.25, 1));
    const t = new THREE.DataTexture(a, n, n);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    SHM = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    SHG = new THREE.PlaneGeometry(2, 2);
    SHG.rotateX(-PI / 2);
  }
  const m = new THREE.Mesh(SHG, SHM);
  m.position.y = 0.02;
  m.scale.set(r[0], 1, r[1]);
  return m;
}

// ================= ПОЗЫ ЛЮДЕЙ =================
// кость: [замах, удар]; wr поворот оружия в кисти (PI/2+.25 торчит вперёд, PI продолжает руку), dy присед, lg нога выпада
const GRD = { armL: [-0.95, 0, 0.12], foreL: [-1.55, 0, -0.25], armR: [-0.75, 0, -0.18], foreR: [-1.45, 0, 0.15] };
const GRW = { armL: [-0.55, 0, 0.2], foreL: [-1.15, 0, -0.2], armR: [-0.55, 0, -0.22], foreR: [-0.85, 0, 0.1] };
const Z = 0;
const ANF = {
  jabR: { armR: [[0.35, Z, -0.35], [-1.62, Z, 0.16]], foreR: [[-2.2, Z, Z], [-0.05, Z, Z]], armL: [[-1, Z, 0.1], [-0.7, Z, 0.3]], foreL: [[-1.9, Z, -0.2], [-2, Z, -0.2]], spine: [[0.02, -0.55, Z], [0.22, 0.6, Z]], lg: 1 },
  jabL: { armL: [[0.35, Z, 0.35], [-1.62, Z, -0.16]], foreL: [[-2.2, Z, Z], [-0.05, Z, Z]], armR: [[-1, Z, -0.1], [-0.7, Z, -0.3]], foreR: [[-1.9, Z, 0.2], [-2, Z, 0.2]], spine: [[0.02, 0.55, Z], [0.22, -0.6, Z]], lg: -1 },
  hookR: { armR: [[-0.9, Z, -1.45], [-1.55, Z, 0.75]], foreR: [[-1.5, Z, Z], [-0.9, Z, Z]], armL: [[-1, Z, 0.2], [-0.8, Z, 0.5]], foreL: [[-1.9, Z, Z], [-1.7, Z, Z]], spine: [[Z, -0.85, Z], [0.2, 0.95, Z]], wr: [2.1, 3], lg: 1 },
  upper: { armR: [[0.75, Z, -0.3], [-2.35, Z, 0.1]], foreR: [[-1.1, Z, Z], [-1.35, Z, Z]], armL: [[-0.9, Z, 0.2], [-0.5, Z, 0.5]], foreL: [[-1.8, Z, Z], [-1.5, Z, Z]], spine: [[0.5, -0.6, Z], [-0.22, 0.5, Z]], dy: [-0.2, 0.05], lg: 1 },
  over: { armR: [[-2.95, Z, -0.4], [-0.72, Z, 0.18]], foreR: [[-1.25, Z, Z], [-0.12, Z, Z]], armL: [[-0.9, Z, 0.35], [-0.3, Z, 0.5]], foreL: [[-1.2, Z, Z], [-1.2, Z, Z]], spine: [[-0.14, -0.4, Z], [0.4, 0.4, Z]], wr: [1.25, 2.75], lg: 1 },
  side: { armR: [[-1.15, Z, -1.55], [-1.35, Z, 0.8]], foreR: [[-1.05, Z, Z], [-0.15, Z, Z]], armL: [[-0.7, Z, 0.5], [-0.35, Z, 0.75]], foreL: [[-1.4, Z, Z], [-1, Z, Z]], spine: [[0.02, -0.85, Z], [0.16, 0.75, Z]], wr: [2.1, 3.05], lg: 1 },
  back: { armR: [[-1.3, Z, 0.95], [-1.4, Z, -1.25]], foreR: [[-1.35, Z, Z], [-0.12, Z, Z]], armL: [[-0.5, Z, 0.5], [-0.6, Z, 0.6]], foreL: [[-1.3, Z, Z], [-1.2, Z, Z]], spine: [[0.1, 0.75, Z], [0.08, -0.6, Z]], wr: [2.1, 3.05], lg: -1 },
  hover: { armR: [[-3.05, Z, 0.12], [-0.62, Z, 0.16]], foreR: [[-1, Z, Z], [-0.08, Z, Z]], armL: [[-3.05, Z, -0.12], [-0.7, Z, -0.2]], foreL: [[-1, Z, Z], [-0.2, Z, Z]], spine: [[-0.36, Z, Z], [0.72, Z, Z]], head: [[0.2, Z, Z], [-0.2, Z, Z]], wr: [1.05, 2.8], dy: [0.02, -0.16], lg: 1 },
  hside: { armR: [[-0.95, Z, -1.75], [-1.38, Z, 0.95]], foreR: [[-0.7, Z, Z], [-0.08, Z, Z]], armL: [[-1.35, Z, -0.95], [-1.25, Z, 1.05]], foreL: [[-0.9, Z, Z], [-0.4, Z, Z]], spine: [[0.1, -1.2, Z], [0.24, 1.05, Z]], wr: [2.3, 3.1], dy: [-0.1, -0.12], lg: 1 },
  thrust: { armR: [[0.6, Z, -0.2], [-1.86, Z, 0.12]], foreR: [[-2.05, Z, Z], [-0.08, Z, Z]], armL: [[-0.75, Z, -0.45], [-0.5, Z, 0.35]], foreL: [[-1, Z, Z], [-1.3, Z, Z]], spine: [[0.08, -0.75, Z], [0.3, 0.55, Z]], wr: [3.05, 3.14], lg: 1 },
  kick: { armR: [[-0.6, Z, -0.6], [0.3, Z, -0.9]], foreR: [[-1.4, Z, Z], [-0.8, Z, Z]], armL: [[-0.8, Z, 0.5], [-0.9, Z, 0.8]], foreL: [[-1.4, Z, Z], [-1, Z, Z]], spine: [[0.12, Z, Z], [-0.42, Z, Z]], thighR: [[-1.35, Z, Z], [-1.6, Z, Z]], shinR: [[2, Z, Z], [0.08, Z, Z]], thighL: [[-0.1, Z, Z], [0.12, Z, Z]], shinL: [[0.35, Z, Z], [0.12, Z, Z]] },
  headb: { armR: [[-1.2, Z, 0.1], [-1, Z, 0.1]], foreR: [[-1.1, Z, Z], [-1.4, Z, Z]], armL: [[-1.2, Z, -0.1], [-1, Z, -0.1]], foreL: [[-1.1, Z, Z], [-1.4, Z, Z]], spine: [[-0.55, Z, Z], [0.75, Z, Z]], head: [[-0.5, Z, Z], [0.55, Z, Z]], lg: 1 },
  elbow: { armR: [[-2, Z, -0.1], [1.05, Z, -0.35]], foreR: [[-1.8, Z, Z], [-2, Z, Z]], armL: [[-0.8, Z, 0.3], [-1.2, Z, 0.2]], foreL: [[-1.4, Z, Z], [-1.2, Z, Z]], spine: [[0.45, 0.5, Z], [-0.32, -0.85, Z]] },
  elbowL: { armL: [[-2, Z, 0.1], [1.05, Z, 0.35]], foreL: [[-1.8, Z, Z], [-2, Z, Z]], armR: [[-0.8, Z, -0.3], [-1.2, Z, -0.2]], foreR: [[-1.4, Z, Z], [-1.2, Z, Z]], spine: [[0.45, -0.5, Z], [-0.32, 0.85, Z]] },
  bkick: { armR: [[-0.8, Z, -0.3], [-1.6, Z, -0.5]], foreR: [[-1.2, Z, Z], [-0.4, Z, Z]], armL: [[-0.8, Z, 0.3], [-1.6, Z, 0.5]], foreL: [[-1.2, Z, Z], [-0.4, Z, Z]], spine: [[0.25, Z, Z], [0.85, Z, Z]], thighR: [[-1.3, Z, Z], [1.25, Z, Z]], shinR: [[1.9, Z, Z], [0.15, Z, Z]], thighL: [[-0.15, Z, Z], [0.05, Z, Z]], shinL: [[0.3, Z, Z], [0.1, Z, Z]] },
  toss: { armR: [[-2.75, Z, -0.35], [-1, Z, 0.15]], foreR: [[-1.7, Z, Z], [-0.1, Z, Z]], armL: [[-1.4, Z, 0.1], [-0.4, Z, 0.4]], foreL: [[-0.3, Z, Z], [-1, Z, Z]], spine: [[-0.15, -0.65, Z], [0.3, 0.5, Z]], lg: 1 },
  swipe: { armR: [[-1.9, Z, -1.5], [-1.2, Z, 0.95]], foreR: [[-1.1, Z, Z], [-0.35, Z, Z]], armL: [[-0.9, Z, 0.4], [-0.5, Z, 0.8]], foreL: [[-1.2, Z, Z], [-0.9, Z, Z]], spine: [[-0.1, -0.9, Z], [0.3, 0.95, Z]], head: [[-0.1, 0.3, Z], [0.1, -0.3, Z]], lg: 1.2 },
  swipeL: { armL: [[-1.9, Z, 1.5], [-1.2, Z, -0.95]], foreL: [[-1.1, Z, Z], [-0.35, Z, Z]], armR: [[-0.9, Z, -0.4], [-0.5, Z, -0.8]], foreR: [[-1.2, Z, Z], [-0.9, Z, Z]], spine: [[-0.1, 0.9, Z], [0.3, -0.95, Z]], head: [[-0.1, -0.3, Z], [0.1, 0.3, Z]], lg: -1.2 },
  maul: { armR: [[-2.7, Z, -0.75], [-0.85, Z, 0.35]], foreR: [[-0.8, Z, Z], [-0.7, Z, Z]], armL: [[-2.7, Z, 0.75], [-0.85, Z, -0.35]], foreL: [[-0.8, Z, Z], [-0.7, Z, Z]], spine: [[-0.4, Z, Z], [0.75, Z, Z]], head: [[-0.35, Z, Z], [0.1, Z, Z]], dy: [0.04, -0.2], lg: 1.5 },
};
const ANK = {}; // кости каждой анимации заранее, чтобы не перебирать ключи в кадре
for (const a in ANF) ANK[a] = Object.keys(ANF[a]).filter(k => k !== 'wr' && k !== 'dy' && k !== 'lg');
// удары L1 L2 L3 HEAVY по оружию или по бойцу
const MOVES = {
  fist: ['jabR', 'jabL', 'hookR', 'upper'], axe: ['side', 'back', 'over', 'hover'], pipe: ['side', 'back', 'over', 'hside'], bat: ['side', 'back', 'over', 'hside'],
  chak: ['side', 'back', 'over', 'hover'], club: ['over', 'back', 'side', 'hover'], purse: ['hookR', 'back', 'over', 'kick'], sack: ['side', 'back', 'over', 'hover'], staff: ['side', 'back', 'thrust', 'hover'],
  prx: ['elbow', 'elbowL', 'bkick', 'elbow'], m3: ['jabR', 'jabL', 'hookR', 'maul'], ser: ['jabR', 'jabL', 'headb', 'maul'], bear: ['swipe', 'swipeL', 'swipe', 'maul'],
  dog: ['bite', 'nip', 'pounce', 'maul'], cat: ['swipe', 'swipeL', 'pounce', 'maul'], hog: ['gore', 'nip', 'gore', 'ram'], moose: ['gore', 'goreL', 'stomp', 'ram'],
  rat: ['bite', 'neck', 'neckL', 'pounce'], hare: ['swipe', 'swipeL', 'pounce', 'stomp'],
};

// ================= ЧЕТВЕРОНОГИЕ =================
const ZOO = {
  dog: { tl: [0.6, 9], nk: 0.12, sl: 0.1, drop: 1 }, cat: { tl: [0.35, 1.3], nk: 0.06, sl: 0.07, drop: 0 }, hog: { tl: [0.35, 5], nk: 0.05, sl: 0.3, drop: 0.3 },
  moose: { tl: [0.4, 2.2], nk: 0.08, sl: 0.3, drop: 0 }, rat: { tl: [0.35, 4], nk: 0.16, sl: 0.07, sway: 1, drop: 0 }, hare: { tl: [0.1, 6], nk: 0.05, sl: 0.1, hop: 1, drop: 0.7, fx: 0.13 },
};
// w замах, s бросок 0..1. hx hy тело вперёд и вверх в длинах ноги, p наклон, ch грудь, nk шея, hd голова, jw пасть, ny поворот шеи
const ZACT = {
  bite(P, w, s) { P.hx += -0.16 * w + 0.5 * s; P.hy -= 0.12 * w; P.p += 0.05 * w - 0.08 * s; P.nk += 0.4 * w - 0.35 * s; P.hd += 0.15 * w + 0.12 * s; P.jw = max(P.jw, w * 1.1 - s * 0.35); },
  nip(P, w, s) { P.hx += -0.1 * w + 0.5 * s; P.ny += -0.5 * w + 0.35 * s; P.nk += 0.5 * w - 0.55 * s; P.hd += 0.2 * w; P.ry += -0.2 * w + 0.25 * s; P.jw = max(P.jw, w - s * 0.4); },
  pounce(P, w, s) { P.hy += -0.34 * w + 0.6 * s; P.hx += -0.14 * w + 0.5 * s; P.p += -0.05 * w + 0.32 * s; P.nk += 0.25 * w - 0.2 * s; P.jw = max(P.jw, w * 0.5 + s); P.air = max(P.air, s); },
  gore(P, w, s) { P.nk += -0.5 * w + 0.55 * s; P.hd += -0.45 * w + 0.6 * s; P.hy -= 0.14 * w; P.hx += -0.12 * w + 0.5 * s; P.p += -0.06 * w + 0.1 * s; P.jw = max(P.jw, w * 0.4); },
  goreL(P, w, s) { ZACT.gore(P, w, s); P.ny += 0.6 * w - 0.6 * s; P.ry += 0.25 * w - 0.3 * s; },
  ram(P, w, s) { P.nk += -0.35 * w - 0.4 * s; P.hd += -0.3 * w - 0.45 * s; P.hx += -0.3 * w + 0.7 * s; P.hy -= 0.1 * w; P.p -= 0.08 * s; },
  stomp(P, w, s) { P.st = max(P.st, w); P.p -= 0.12 * s; P.hy -= 0.12 * s; P.hx += 0.3 * s; P.nk -= 0.3 * s; P.jw = max(P.jw, w * 0.8); },
  maul(P, w, s) { P.st = max(P.st, w); P.hx += 0.5 * s; P.nk -= 0.5 * s; P.jw = max(P.jw, w); },
  swipe(P, w, s) { P.st = max(P.st, 0.3 * w); P.sw = w; P.ss = s; P.sd = 1; P.hx += 0.3 * s; P.ry += -0.35 * w + 0.7 * s; P.jw = max(P.jw, 0.6 * w); },
  swipeL(P, w, s) { ZACT.swipe(P, w, s); P.sd = -1; P.ry -= 2 * (-0.35 * w + 0.7 * s); },
  neck(P, w, s) { P.ny += -1.15 * w + 1.3 * s; P.nk += 0.15 * w - 0.5 * s; P.hx += 0.3 * s; P.ry += -0.25 * w + 0.35 * s; P.nx += -0.35 * w + 0.5 * s; P.jw = max(P.jw, 0.5 * w); },
  neckL(P, w, s) { P.ny -= -1.15 * w + 1.3 * s; P.nk += 0.15 * w - 0.5 * s; P.hx += 0.3 * s; P.ry -= -0.25 * w + 0.35 * s; P.nx -= -0.35 * w + 0.5 * s; P.jw = max(P.jw, 0.5 * w); },
  flick(P, w, s) { P.nk += -0.7 * w + 0.7 * s; P.hd += -0.3 * w + 0.5 * s; P.ny += -0.5 * w + 0.2 * s; P.hy += -0.1 * w + 0.06 * s; P.jw = max(P.jw, 0.3 * w + s); },
};
const TG = [[0, 0.5, 0.25, 0.75], [0, 0.5, 0.5, 1], [0, 0.05, 0.42, 0.52], [0, 0.13, 0.46, 0.6]];

// ================= БОЕЦ =================
const SCF = { ale: 0.94, vil: 0.84 }; // жираф не выше 3 м, кровать не длиннее 2.4 м
const SHR = { gir: [0.85, 0.8], vil: [1.35, 0.6], ale: [0.5, 1], moose: [0.55, 1.15], hog: [0.45, 0.95], bear: [0.75, 0.6], ser: [0.75, 0.55], dog: [0.35, 0.75], cat: [0.35, 0.7], rat: [0.35, 0.75], hare: [0.45, 0.6], squ: [0.35, 0.6] };
const BN = 8; // тело: x y z, наклоны rx ry rz, таз hx hy
let portraitMode = false;
const AX = new THREE.Vector3();

export class Actor {
  static outline = true;
  static shadow = true;
  static lod = [15, 32]; // дальше первого упрощённая сетка, дальше второго ещё и без обводки
  constructor(i) {
    const C = CH[i], G = MODELS[C.m];
    if (!G) throw new Error('нет модели ' + C.m);
    const D = G.d, k = C.m;
    this.ch = i;
    this.C = C;
    this.k = k;
    this.G = G;
    this.sc = (C.sc || 1) * (SCF[k] || 1);
    this.H = D.H * this.sc;
    this.b = {};
    this.names = [];
    this.bl = [];
    this.pl = [];
    this.pose = {};
    for (const [n, p, q] of D.b) {
      const b = new THREE.Bone(), r = p >= 0 ? D.b[p][2] : [0, 0, 0];
      b.position.set(q[0] - r[0], q[1] - r[1], q[2] - r[2]);
      if (p >= 0) this.bl[p].add(b);
      this.b[n] = b;
      this.names.push(n);
      this.bl.push(b);
      this.pl.push((this.pose[n] = [0, 0, 0]));
    }
    this.cur = new Float32Array(this.bl.length * 3); // что сейчас на экране
    this.from = new Float32Array(this.bl.length * 3); // откуда перетекаем при смене действия
    this.B = new Float32Array(BN);
    this.Bc = new Float32Array(BN);
    this.Bf = new Float32Array(BN);
    this.hip0 = this.bl[0].position.clone();
    this.mat = bodyMat(G.t);
    const m = (this.m = new THREE.SkinnedMesh(G.g[0], this.mat));
    m.add(this.bl[0]);
    m.bind(new THREE.Skeleton(this.bl));
    m.boundingSphere = G.sph;
    this.olm = olMat(1 / this.sc);
    const q = (this.q = new THREE.SkinnedMesh(G.o[0], this.olm));
    q.bind(m.skeleton, m.bindMatrix);
    q.boundingSphere = G.sph;
    m.add(q);
    if (D.side) m.rotation.y = -PI / 2; // звери нарисованы боком: нос по +x, поворачиваем на +z
    m.scale.setScalar(this.sc);
    this.body = new THREE.Group();
    this.body.add(m);
    if (k === 'vil') { // сам лежит, кровать под ним отдельно
      m.position.y = 0.47;
      m.position.z = -0.12;
      this.H += 0.47;
      this.bed = mesh('bed', BED, 0.012);
      this.body.add(this.bed);
    }
    this.pv = new THREE.Group(); // вокруг него кувыркаемся
    this.pv.add(this.body);
    this.o = new THREE.Group();
    this.o.add(this.pv);
    this.sh = shadowMesh(SHR[k] || [0.5, 0.45]);
    this.o.add(this.sh);
    this.far = 0;
    this.cd = 5;
    m.onBeforeRender = (r, s, cam) => {
      if (portraitMode) return;
      VH.value = r.domElement.height;
      const e = m.matrixWorld.elements, c = cam.matrixWorld.elements;
      this.cd = Math.hypot(e[12] - c[12], e[13] - c[13], e[14] - c[14]);
    };
    this.kind = k === 'gir' || k === 'vil' || k === 'ale' || k === 'squ' ? k : ZOO[k] ? 'quad' : 'man';
    this.flip = k === 'prx'; // лицом назад: анатомия смотрит на -z, а бьёт и идёт на +z
    this.mv = MOVES[k] || MOVES[C.w] || MOVES.fist;
    this.w = null;
    this.wr = this.wrT = this.wrF = PI / 2 + 0.25;
    if (C.w && C.w !== 'fist' && this.b.foreR) {
      this.hR = new THREE.Group();
      this.hR.position.set(D.hx, D.hy, 0.02);
      this.w = weapon(C.w);
      this.hR.add(this.w);
      this.b.foreR.add(this.hR);
    }
    if (this.kind === 'quad') this.quadInit();
    if (this.kind === 'man') { this.lgT = G.R.thighL[1] - G.R.shinL[1]; this.lgS = G.R.shinL[1]; }
    this.t = Math.random() * 9;
    this.ph = Math.random() * 6;
    this.sp = this.vx = this.vz = this.ld = this.rev = 0;
    this.act = 0;
    this.at = 0;
    this.ms = 0;
    this.st = 0;
    this.cf = 1;
    this.cfd = 0.001;
    this.tl = 0;
    this.spin = 0;
    this.fl = 0;
    this.op = 1;
    this.iv = 0;
    this.gz = 0;
    this.gt = 1;
    this.ly = 0;
    this.jw = 0;
    this.md = 0;
    this.sq = 1;
    this.first = 1;
  }
  setTalk(s) { this.tl = s; }
  setOpacity(a) { this.op = a; }
  flash() { this.fl = 1; }
  dispose() {
    this.o.parent && this.o.parent.remove(this.o);
    this.m.skeleton.dispose();
    this.mat.dispose();
    this.olm.dispose();
  }
  // поза: S задать, A подмешать с весом
  S(n, x, y = 0, z = 0) { const p = this.pose[n]; if (p) { p[0] = x; p[1] = y; p[2] = z; } }
  A(n, x, y, z, k) { const p = this.pose[n]; if (p) { p[0] += (x - p[0]) * k; p[1] += (y - p[1]) * k; p[2] += (z - p[2]) * k; } }
  add(n, x, y = 0, z = 0) { const p = this.pose[n]; if (p) { p[0] += x; p[1] += y; p[2] += z; } }

  update(dt, s) {
    dt = min(dt, 0.1);
    this.t += dt;
    const act = s.act | 0, fl = s.flags | 0, ms = s.actMs || 0, blk = act === 0 && fl & FL.BLOCK ? 1 : 0, spn = fl & FL.SPIN ? 1 : 0;
    // часы действия: снимки приходят рывками, между ними досчитываем сами
    let nw = act !== this.act || ms < this.ms - 80;
    if (nw) this.at = ms / 1000;
    else {
      this.at += dt;
      if (ms !== this.ms) { const e = ms / 1000 - this.at; this.at += abs(e) > 0.12 ? e : e * 0.4; }
    }
    this.ms = ms;
    const pa = this.act;
    this.act = act;
    const st = blk | (spn << 1);
    if (st !== this.st) nw = true;
    this.st = st;
    if (nw && !this.first) {
      this.from.set(this.cur);
      this.Bf.set(this.Bc);
      for (let i = 3; i < 6; i++) this.Bf[i] = W(this.Bf[i]);
      this.wrF = this.wr;
      this.cf = 0;
      this.cfd = act === ACT.HURT || act === ACT.DODGE ? 0.05 : act === ACT.DEAD ? 0.1 : act ? 0.07 : blk || spn ? 0.09 : pa === ACT.DEAD ? 0.001 : 0.16;
      if (act === ACT.DODGE) this.dd = s.moveDir || 0;
    }
    this.cf = min(1, this.cf + dt / this.cfd);
    // движение относительно взгляда
    const md = s.moveDir || 0, k10 = this.first ? 1 : 1 - Math.exp(-dt * 11), v = act === ACT.DEAD ? 0 : s.speed || 0;
    this.vx += (sin(md) * v - this.vx) * k10;
    this.vz += (cos(md) * v - this.vz) * k10;
    this.sp = Math.hypot(this.vx, this.vz);
    if (this.sp > 0.3) {
      const d = Math.atan2(this.vx, this.vz);
      if (abs(d) < 1.45) this.rev = 0; else if (abs(d) > 1.85) this.rev = 1;
      const g = this.rev ? W(d - PI) : d;
      this.ld += (g - this.ld) * k10;
    } else this.ld -= this.ld * k10;
    for (const p of this.pl) p[0] = p[1] = p[2] = 0;
    this.B.fill(0);
    this.wrT = PI / 2 + 0.25;
    this.sq = 1;
    this.roll = 0;
    this.blk = blk;
    this.spn = spn;
    if ((this.gt -= dt) < 0) { this.gt = 1 + Math.random() * 3.5; this.gz = Math.random() < 0.35 ? 0 : Math.random() - 0.5; }
    this[this.kind](dt);
    this.tl -= dt;
    // вертушка
    if (spn) this.spin = (this.spin + dt * 15) % TAU;
    else if (this.spin) { this.spin += (TAU - this.spin) * (1 - Math.exp(-dt * 14)); if (TAU - this.spin < 0.03) this.spin = 0; }
    this.apply(dt);
    this.look(dt, fl);
    this.first = 0;
  }
  apply(dt) {
    const e = E(this.cf, 0, 1), C = this.cur, F = this.from;
    for (let i = 0, j = 0; i < this.bl.length; i++, j += 3) {
      let p = this.pl[i], x = p[0], y = p[1], z = p[2];
      if (this.flip) { p = this.pl[this.sw[i]]; x = -p[0]; y = p[1]; z = -p[2]; }
      if (e < 1) { x = F[j] + (x - F[j]) * e; y = F[j + 1] + (y - F[j + 1]) * e; z = F[j + 2] + (z - F[j + 2]) * e; }
      C[j] = x; C[j + 1] = y; C[j + 2] = z;
      this.bl[i].rotation.set(x, y, z);
    }
    const B = this.Bc;
    for (let i = 0; i < BN; i++) B[i] = e < 1 ? this.Bf[i] + (this.B[i] - this.Bf[i]) * e : this.B[i];
    this.bl[0].position.set(this.hip0.x + B[6], this.hip0.y + B[7], this.hip0.z);
    const h = this.roll ? this.ph0 : 0;
    this.pv.position.y = h;
    if (this.roll) this.pv.quaternion.setFromAxisAngle(AX.set(cos(this.dd), 0, -sin(this.dd)), this.roll); else this.pv.quaternion.identity();
    this.body.position.set(B[0], B[1] - h, B[2]);
    this.body.rotation.set(B[3], B[4] + this.spin, B[5], 'YXZ');
    if (this.kind === 'vil') { const q = sin(this.t * 1.6); this.m.scale.set(this.sc, this.sc * (1 + q * 0.012), this.sc * (1 + q * 0.02)); }
    this.body.scale.set(2 - this.sq, this.sq, 2 - this.sq);
    if (this.hR) { this.wr = e < 1 ? L(this.wrF, this.wrT, e) : this.wrT; this.hR.rotation.x = this.wr; }
  }
  // цвет, прозрачность, детализация
  look(dt, fl) {
    const m = this.mat, u = m.uFx.value, t = this.t;
    this.fl = max(0, this.fl - dt * 7);
    this.iv += ((fl & FL.INVIS ? 1 : 0) - this.iv) * min(1, dt * 9);
    if (this.fl > 0.01) { u.set(1, 0.85, 0.75, this.fl * 0.85); m.uRim.value = 0; }
    else if (fl & FL.PROT) { u.set(0.75, 0.92, 1, 0.3 + 0.3 * sin(t * 16)); m.uRim.value = 0; }
    else if (fl & FL.BUFF) { u.set(1, 0.62, 0.05, 0.85 + 0.25 * sin(t * 9)); m.uRim.value = 1; }
    else if (fl & FL.SLOW) { u.set(0.35, 0.75, 0.2, 0.32 + 0.08 * sin(t * 5)); m.uRim.value = 0; }
    else u.w = 0;
    const a = this.op * (1 - 0.8 * this.iv), tr = a < 0.985;
    if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; }
    m.opacity = tr ? a : 1;
    const far = this.cd > Actor.lod[0] + (this.far ? -1.5 : 0) ? 1 : 0;
    if (far !== this.far) { this.far = far; this.m.geometry = this.G.g[far]; this.q.geometry = this.G.o[far]; }
    this.q.visible = Actor.outline && !tr && this.cd < Actor.lod[1];
    this.m.visible = a > 0.02;
    if (this.w) this.w.visible = a > 0.45;
    if (this.bed) this.bed.visible = a > 0.45;
    this.sh.visible = Actor.shadow && a > 0.45;
  }

  // --- удар по таблице: замах, пауза, рывок ровно к h, возврат к концу
  phase(d, h) {
    const at = this.at;
    this.fs = cl((at - h + 0.075) / 0.085);
    this.fw = E(at, 0, max(0.05, h * 0.62)) * (1 - this.fs);
    const r = cl((at - h - 0.08) / max(0.05, d - h - 0.08));
    this.fk = 1 - r * r * (3 - 2 * r);
    this.fs *= this.fk;
  }
  fight(name, d, h) {
    const a = ANF[name], K = ANK[name];
    this.phase(d, h);
    const w = this.fw, s = this.fs;
    for (let j = 0; j < K.length; j++) {
      const p = this.pose[K[j]];
      if (!p) continue;
      const Q = a[K[j]][0], X = a[K[j]][1];
      for (let i = 0; i < 3; i++) p[i] += (Q[i] - p[i]) * w + (X[i] - p[i]) * s;
    }
    if (a.lg && this.b.thighL) {
      const k = (w * 0.25 + s * 0.62) * (1 - E(this.sp, 1.6, 3)), l = a.lg > 0, m = abs(a.lg);
      this.A(l ? 'thighL' : 'thighR', -k * m, 0, 0, min(1, k * 3));
      this.A(l ? 'shinL' : 'shinR', k * 0.75 * m, 0, 0, min(1, k * 3));
      this.A(l ? 'thighR' : 'thighL', k * 0.5 * m, 0, 0, min(1, k * 3));
      this.A(l ? 'shinR' : 'shinL', k * 0.4 * m, 0, 0, min(1, k * 3));
      this.B[7] -= 0.07 * k * m;
    }
    if (a.dy) this.B[7] += a.dy[0] * w + a.dy[1] * s;
    if (a.wr) this.wrT += (a.wr[0] - this.wrT) * w + (a.wr[1] - this.wrT) * s;
    this.B[2] += (-0.05 * w + 0.16 * s) * this.H / 1.8;
  }

  // ================= ЛЮДИ И МЕДВЕДЬ =================
  man(dt) {
    const s = this.sp, t = this.t, B = this.B, act = this.act, bear = this.k === 'bear', gun = this.w, hs = this.H / 1.8;
    const run = cl((s - 2.6) / 2.6), wk = min(1, s / 1.4), dir = this.rev ? -1 : 1, fl = this.flip ? -1 : 1;
    this.ph += dt * dir * fl * (s * (2.55 - run * 0.75) + (s > 0.1 ? 1 : 0)) / hs;
    const w = sin(this.ph), c = cos(this.ph), a = wk * (0.5 + run * (bear ? 0.3 : 0.45)), br = sin(t * 2) * 0.02, id = 1 - wk;
    // ноги шагают туда, куда идёт, корпус смотрит на врага
    const hy = this.ld * 0.75;
    this.S('hips', 0, hy, 0);
    this.S('thighL', -w * a - run * 0.15 - id * 0.16, 0, id * 0.07);
    this.S('thighR', w * a - run * 0.15 + id * 0.12, 0, -id * 0.07);
    this.S('shinL', max(0, c) * (0.7 + run) * wk + 0.04 + id * 0.16);
    this.S('shinR', max(0, -c) * (0.7 + run) * wk + 0.04 + id * 0.12);
    const g = 1 - run * 0.65, R = gun ? GRW : GRD;
    this.S('armL', w * a * 0.85, 0, 0.09 + br);
    this.S('armR', -w * a * 0.85, 0, -0.09 - br);
    this.S('foreL', -0.12 - run * 1.2 - wk * 0.15);
    this.S('foreR', -0.12 - run * 1.2 - wk * 0.15);
    for (const n in R) this.A(n, R[n][0] + sin(t * 2.6) * 0.04 + (n === 'armL' ? w : n === 'armR' ? -w : 0) * a * 0.25, 0, R[n][2], g * (bear ? 0.6 : 0.8));
    this.S('spine', run * 0.24 * (this.rev ? -0.3 : 1) * fl + br + 0.05, -hy + w * 0.08 * wk, 0);
    this.S('head', -run * 0.15 * fl + sin(t * 0.9) * 0.03, this.gz * 0.35 * id, 0);
    if (bear) { this.add('spine', -0.05, w * 0.05 * wk, w * 0.08 * wk); this.S('earL', 0, 0, max(0, sin(t * 2.3) - 0.9) * 3); }
    B[7] = abs(c) * (0.035 * wk + run * 0.03) - 0.02 * wk - id * 0.012;
    let jw = 0;
    // сумка и мешок висят
    const hang = this.C.w === 'purse' || this.C.w === 'sack';
    const T = ACTT[act];
    if (act >= 1 && act <= 4) { this.fight(this.mv[act - 1], T.d, T.h); jw = this.fw; }
    else if (act === ACT.THROW) { this.fight('toss', T.d, T.h); this.wrT = 1.6; }
    else if (act === ACT.SKILL && !this.spn) jw = this.manSkill(this.C.sk.kind, T);
    else if (act === ACT.DODGE) {
      const k = cl(this.at / T.d), u = E(k, 0, 0.18) * (1 - E(k, 0.78, 1));
      this.roll = TAU * E(k, 0.02, 0.98);
      this.ph0 = 0.42 * this.H;
      this.tuck(u);
      B[7] -= 0.1 * u; B[1] = -0.3 * this.H / 1.8 * u;
    } else if (act === ACT.HURT) {
      const u = 1 - cl(this.at / T.d) ** 2;
      this.A('spine', -0.55, 0.45, 0, u); this.A('head', -0.5, 0.3, 0, u);
      this.A('armL', -0.7, 0, 0.6, u); this.A('armR', -0.4, 0, -0.9, u); this.A('foreL', -1.2, 0, 0, u); this.A('foreR', -0.9, 0, 0, u);
      this.add('thighL', -0.4 * u); this.add('shinL', 0.6 * u); B[2] -= 0.12 * u; jw = u;
    } else if (act === ACT.STUN) { this.stag(); jw = 0.5; }
    else if (act === ACT.DEAD) this.fall(bear);
    else if (this.spn) this.whirl();
    else if (this.blk) {
      const q = sin(t * 3) * 0.02;
      if (gun && !hang) {
        this.S('armR', -1.55 + q, 0, 0.35); this.S('foreR', -0.95, 0, 0.75); this.S('armL', -1.35 - q, 0, -0.25); this.S('foreL', -1.15, 0, -0.5);
        this.wrT = 1.95;
      } else { this.S('armR', -1.35 + q, 0, 0.42); this.S('foreR', -1.75, 0, 0.2); this.S('armL', -1.45 - q, 0, -0.42); this.S('foreL', -1.65, 0, -0.2); }
      this.add('spine', 0.16); this.A('head', 0.12, 0, 0, 1);
      if (wk < 0.5) { this.A('thighL', -0.5, 0, 0.1, id); this.A('shinL', 0.62, 0, 0, id); this.A('thighR', 0.12, 0, -0.12, id); this.A('shinR', 0.5, 0, 0, id); }
      B[7] -= 0.07;
    }
    if (hang) {
      const A = this.pose.armR, F = this.pose.foreR, u = act >= 1 && act <= 4 ? min(1, this.fw + this.fs) : act === ACT.SKILL || act === ACT.THROW || act === ACT.DODGE ? 0.5 : this.spn ? 1 : 0;
      this.wrT = L(PI - A[0] - F[0] - this.pose.spine[0] + w * 0.12 * wk, this.wrT, u);
    }
    if (this.tl > 0 && act !== ACT.DEAD) { this.add('head', sin(t * 13) * 0.08, 0, sin(t * 7) * 0.04); jw = max(jw, abs(sin(t * 12)) * 0.6); }
    if (act !== ACT.DEAD && act !== ACT.DODGE) {
      // таз на такой высоте, чтобы нижняя ступня стояла на земле; на бегу есть фаза полёта
      const l = this.lgT, k = this.lgS, a1 = this.pose.thighL[0], a2 = this.pose.thighR[0];
      B[7] = max(l * cos(a1) + k * cos(a1 + this.pose.shinL[0]), l * cos(a2) + k * cos(a2 + this.pose.shinR[0])) - l - k + run * abs(c) * 0.05;
    }
    this.S('jaw', jw * 0.5);
  }
  tuck(u) {
    this.A('thighL', -1.75, 0, 0.1, u); this.A('thighR', -1.75, 0, -0.1, u); this.A('shinL', 2.1, 0, 0, u); this.A('shinR', 2.1, 0, 0, u);
    this.A('spine', 0.75, 0, 0, u); this.A('head', 0.55, 0, 0, u);
    this.A('armL', -1.3, 0, -0.1, u); this.A('armR', -1.3, 0, 0.1, u); this.A('foreL', -1.6, 0, 0, u); this.A('foreR', -1.6, 0, 0, u);
  }
  stag() {
    const t = this.t, q = sin(t * 6.5), q2 = cos(t * 6.5), u = E(this.at, 0, 0.12);
    this.A('spine', -0.12 + q2 * 0.16, q * 0.25, q * 0.2, u); this.A('head', 0.25 + q2 * 0.2, q * 0.4, q * 0.35, u);
    this.A('armL', -0.3 + q * 0.3, 0, 0.75, u); this.A('armR', -0.3 - q * 0.3, 0, -0.75, u); this.A('foreL', -0.4, 0, 0, u); this.A('foreR', -0.4, 0, 0, u);
    this.A('thighL', -0.3 - q * 0.15, 0, 0.14, u); this.A('thighR', 0.1 + q * 0.15, 0, -0.14, u); this.A('shinL', 0.55, 0, 0, u); this.A('shinR', 0.4, 0, 0, u);
    this.B[7] -= 0.08 * u; this.B[5] += q * 0.05;
  }
  fall(side) {
    const at = this.at, B = this.B, k = E(at, 0.04, 0.5), kk = k * k, bn = sin(cl((at - 0.45) / 0.25) * PI) * 0.06, hs = this.H / 1.8;
    if (side) { B[5] = 1.5 * kk; B[1] = 0.52 * kk + bn; B[0] = 0.4 * kk; }
    else { B[3] = -1.52 * kk; B[1] = 0.17 * kk + bn; B[2] = 0.5 * kk; }
    this.wrT = L(this.wrT, PI, k);
    const m = E(at, 0, 0.18) * (1 - k);
    this.A('spine', 0.05, 0, 0, k); this.A('head', -0.05, 0.5, 0, k);
    this.A('armL', -0.2, 0, 1.25, k); this.A('armR', -0.3, 0, -1.05, k); this.A('foreL', -0.3, 0, 0.5, k); this.A('foreR', -0.4, 0, -0.6, k);
    this.A('thighL', -0.25, 0, 0.22, k); this.A('thighR', -0.05, 0, -0.18, k); this.A('shinL', 0.45, 0, 0, k); this.A('shinR', 0.1, 0, 0, k);
    this.add('thighL', -0.6 * m); this.add('shinL', 1.1 * m); this.add('thighR', -0.4 * m); this.add('shinR', 0.9 * m); B[7] -= 0.12 * m * hs;
  }
  whirl() {
    const q = sin(this.t * 20) * 0.05;
    this.S('armR', -0.25, 0, -1.45 + q); this.S('foreR', -0.1); this.S('armL', -0.25, 0, 1.4 - q); this.S('foreL', -0.25);
    this.S('spine', 0.14, 0, q); this.S('head', 0.05);
    this.wrT = PI; this.B[7] -= 0.08;
  }
  manSkill(kind, T) {
    const at = this.at, h = T.h, d = T.d, t = this.t, B = this.B, r = 1 - E(at, d - 0.18, d);
    const w = E(at, 0, h * 0.7) * (1 - E(at, h - 0.07, h)), s = E(at, h - 0.07, h + 0.01) * r, a = E(at, 0, 0.1) * r;
    if (kind === 'dash') {
      this.A('spine', 0.7, -0.35, 0, a); this.A('head', -0.45, 0.2, 0, a); this.A('armR', 0.5, 0, -0.45, a); this.A('foreR', -1.4, 0, 0, a); this.A('armL', -0.9, 0, -0.5, a); this.A('foreL', -1.9, 0, 0, a);
      B[7] -= 0.1 * a; B[3] += 0.12 * a;
      return a;
    }
    if (kind === 'slam') { this.fight('hover', d, h); B[1] += sin(cl(at / h) * PI) * 0.55; B[7] -= 0.14 * s; if (at < h) this.tuckLegs(sin(cl(at / h) * PI)); return 0.8; }
    if (kind === 'shot') { this.fight('toss', d, h); if (this.k === 'ser') { this.A('armL', -2.6 * 1, 0, 0.5, this.fw); this.A('armL', -1.5, 0, -0.1, this.fs); this.A('foreL', -0.1, 0, 0, this.fs); } this.wrT = 1.6; return 0.7; }
    if (kind === 'yell') {
      const q = sin(t * 45) * 0.04 * s;
      this.A('spine', -0.35, 0, 0, w); this.A('spine', 0.4, q, 0, s); this.A('head', -0.4, 0, 0, w); this.A('head', -0.25 + q, 0, 0, s);
      this.A('armL', 0.35, 0, 0.7, w); this.A('armR', 0.35, 0, -0.7, w); this.A('armL', -0.7, 0, 1.15, s); this.A('armR', this.C.w === 'staff' ? -2.6 : -0.7, 0, this.C.w === 'staff' ? -0.3 : -1.15, s);
      this.A('foreL', -0.6, 0, 0, a); this.A('foreR', -0.6, 0, 0, a);
      if (this.C.w === 'staff') this.wrT = L(this.wrT, 2.9, s);
      return s;
    }
    if (kind === 'heal') {
      const q = sin(at * 22) * 0.12;
      this.A('armL', -1.25, 0, -0.25, a); this.A('foreL', -2.0 + q, 0, -0.35, a); this.A('head', -0.28 + q * 0.4, 0, 0, a); this.A('spine', -0.12, 0, 0, a); this.A('armR', -0.2, 0, -0.35, a);
      return 0.6;
    }
    if (kind === 'buff') {
      const q = sin(t * 38) * 0.05;
      this.A('spine', 0.35, 0, 0, w); this.A('armL', -1.1, 0, -0.5, w); this.A('armR', -1.1, 0, 0.5, w);
      this.A('spine', -0.3, q, 0, s); this.A('head', -0.4, 0, q, s); this.A('armL', -1.0, 0, 1.5, s); this.A('armR', -1.0, 0, -1.5, s); this.A('foreL', -1.7 + q, 0, 0.2, s); this.A('foreR', -1.7 - q, 0, -0.2, s);
      this.sq = 1 - 0.08 * w + 0.07 * s;
      return s;
    }
    if (kind === 'trap') {
      this.A('spine', 0.85, 0, 0, a); this.A('armL', -1.35, 0, -0.1, a); this.A('foreL', -0.3 - 0.4 * s, 0, 0, a); this.A('armR', -0.5, 0, -0.5, a); this.A('head', -0.2, 0, 0, a);
      this.A('thighL', -1.25, 0, 0.12, a); this.A('shinL', 1.5, 0, 0, a); this.A('thighR', -0.35, 0, -0.1, a); this.A('shinR', 1.35, 0, 0, a);
      B[7] -= 0.3 * a;
      return 0;
    }
    if (kind === 'blink') {
      // сжался, крутанулся, вышел из-под земли с ударом
      this.A('armL', -1.1, 0, -0.7, w); this.A('armR', -1.1, 0, 0.7, w); this.A('foreL', -1.6, 0, 0, w); this.A('foreR', -1.6, 0, 0, w); this.A('spine', 0.4, 0, 0, w);
      this.tuckLegs(w * 0.5);
      B[7] -= 0.2 * w; B[4] = TAU * E(at, 0, h); this.sq = 1 - 0.25 * w + 0.06 * s;
      this.A('armR', this.flip ? 1.2 : -1.6, 0, 0, s); this.A('armL', this.flip ? 1.2 : -1.6, 0, 0, s); this.A('foreR', -0.2, 0, 0, s); this.A('foreL', -0.2, 0, 0, s);
      return 0;
    }
    if (kind === 'pull') {
      this.A('armL', -1.65, 0, 0, w); this.A('foreL', -0.05, 0, 0, w); this.A('spine', 0.2, -0.45, 0, w);
      this.A('armL', -0.5, 0, 0.3, s); this.A('foreL', -2.1, 0, 0, s); this.A('spine', -0.35, 0.5, 0, s); this.A('head', -0.1, -0.3, 0, s);
      B[2] -= 0.12 * s;
      return 0.8;
    }
    if (kind === 'invis') { this.tuck(a * 0.6); B[7] -= 0.3 * a; return 0; }
    // spin: раскрутка перед вертушкой
    this.A('spine', 0.1, -0.9, 0, w); this.A('armR', -0.6, 0, -1.4, a); this.A('armL', -0.6, 0, 1.3, a); this.A('foreR', -0.1, 0, 0, a);
    this.wrT = L(this.wrT, PI, a);
    return 0.5;
  }
  tuckLegs(u) { this.A('thighL', -1.1, 0, 0.1, u); this.A('thighR', -0.8, 0, -0.1, u); this.A('shinL', 1.5, 0, 0, u); this.A('shinR', 1.5, 0, 0, u); }

  // ================= ГИРОС В КРЕСЛЕ =================
  gir(dt) {
    const s = this.sp, t = this.t, B = this.B, act = this.act, T = ACTT[act], wk = cl(s / 2.5);
    this.ph += dt * (3 + s * 2.1);
    const p = this.ph, hop = abs(sin(p));
    // кресло скачет по снегу и клюёт носом в сторону хода
    B[1] = hop * 0.13 * wk; B[3] = (this.vz * 0.028 + sin(p * 2) * 0.045 * wk) ; B[5] = -this.vx * 0.035 + sin(p) * 0.04 * wk;
    const w = sin(t * 1.7) * 0.02;
    this.S('spine', w - B[3] * 0.4, 0, 0); this.S('head', -w, this.gz * 0.5 * (1 - wk), 0);
    this.S('armL', -0.25 * wk, 0, 0.05); this.S('armR', -0.25 * wk, 0, -0.05); this.S('foreL', -0.35 - hop * 0.2 * wk); this.S('foreR', -0.35 - hop * 0.2 * wk);
    if (act >= 1 && act <= 3) { this.fight(this.mv[act - 1], T.d, T.h); this.seat(act === 3 ? 0.35 : 0.2); }
    else if (act === ACT.HEAVY) this.girSlam(T, 0.45, 'maul');
    else if (act === ACT.SKILL) this.girSlam(T, 0.95, 'maul');
    else if (act === ACT.THROW) this.fight('toss', T.d, T.h);
    else if (act === ACT.DODGE) { const k = cl(this.at / T.d); B[1] += sin(k * PI) * 0.35; B[4] = TAU * E(k, 0, 1); this.S('armL', -0.4, 0, 1.2); this.S('armR', -0.4, 0, -1.2); }
    else if (act === ACT.HURT) { const u = 1 - cl(this.at / T.d); B[3] -= 0.22 * u; this.A('spine', -0.35, 0.3, 0, u); this.A('head', -0.4, 0.2, 0, u); this.A('armL', -0.7, 0, 0.8, u); this.A('armR', -0.7, 0, -0.8, u); }
    else if (act === ACT.STUN) { const q = sin(t * 6); B[5] += q * 0.09; B[3] += cos(t * 6) * 0.05; this.S('head', 0.25, q * 0.4, q * 0.3); this.S('spine', 0.1, q * 0.15, q * 0.1); this.S('armL', 0.1, 0, 0.4); this.S('armR', 0.1, 0, -0.4); }
    else if (act === ACT.DEAD) {
      // опрокинулся вместе с креслом
      const k = E(this.at, 0.05, 0.6), kk = k * k; B[3] = -1.5 * kk; B[1] = 0.5 * kk + sin(cl((this.at - 0.55) / 0.25) * PI) * 0.08; B[2] = 0.6 * kk;
      this.A('armL', -1.6, 0, 0.9, k); this.A('armR', -1.9, 0, -0.7, k); this.A('head', -0.3, 0.4, 0, k);
    } else if (this.spn) this.whirl();
    else if (this.blk) { this.S('armR', -1.5, 0, 0.55); this.S('foreR', -1.5, 0, 0.5); this.S('armL', -1.6, 0, -0.55); this.S('foreL', -1.4, 0, -0.5); this.S('spine', 0.12); this.S('head', 0.2); B[3] -= 0.1; }
    if (this.tl > 0 && act !== ACT.DEAD) this.add('head', sin(t * 12) * 0.08);
  }
  seat(k) { this.B[2] += this.fs * k; this.B[1] += this.fw * 0.12; this.B[3] += -0.12 * this.fw + 0.14 * this.fs; }
  girSlam(T, H, n) {
    this.fight(n, T.d, T.h);
    const at = this.at, u = cl(at / T.h);
    this.B[1] += sin(E(u, 0.15, 1) * PI) * H;
    this.B[3] += -0.3 * this.fw + 0.12 * this.fs;
    this.sq = 1 + 0.05 * this.fw - 0.1 * sin(cl((at - T.h) / 0.22) * PI);
  }

  // ================= ВИЛЬДОН НА КРОВАТИ =================
  vil(dt) {
    const s = this.sp, t = this.t, B = this.B, act = this.act, T = ACTT[act], wk = cl(s / 2.5);
    this.ph += dt * (2.5 + s * 2.2);
    const p = this.ph, hop = abs(sin(p));
    B[1] = hop * 0.15 * wk; B[3] = this.vz * 0.03 + sin(p * 2) * 0.05 * wk; B[5] = -this.vx * 0.03 + sin(p) * 0.055 * wk; B[4] = sin(p) * 0.05 * wk;
    this.S('head', 0, sin(t * 0.5) * 0.1 + this.gz * 0.2, 0);
    if (act >= 1 && act <= 5) {
      const kd = act === 5 ? 5 : act;
      this.phase(T.d, T.h);
      const w = this.fw, f = this.fs, up = sin(cl(this.at / T.h) * PI);
      if (kd === 1) { B[4] += -0.55 * w + 0.6 * f; B[2] += -0.2 * w + 0.6 * f; B[3] += -0.1 * w + 0.16 * f; }
      else if (kd === 2) { B[4] += 0.55 * w - 0.6 * f; B[2] += -0.2 * w + 0.6 * f; B[3] += -0.1 * w + 0.16 * f; }
      else if (kd === 3) { B[1] += up * 0.45; B[2] += -0.25 * w + 0.7 * f; B[3] += -0.45 * w + 0.3 * f; }
      else if (kd === 4) { B[1] += up * 0.9 + 0.1 * w; B[2] += -0.35 * w + 0.75 * f; B[3] += -0.75 * w + 0.35 * f; this.sq = 1 + 0.06 * w - 0.12 * f; }
      else { const a = E(this.at, 0, 0.1) * (1 - E(this.at, T.d - 0.15, T.d)), q = sin(this.at * 24); this.S('head', 0.1 + q * 0.16, 0, 0); B[1] += abs(q) * 0.06 * a; this.sq = 1 + q * 0.04 * a; }
      this.add('head', -0.2 * w + 0.25 * f);
    } else if (act === ACT.THROW) { this.phase(T.d, T.h); B[3] += -0.3 * this.fw + 0.28 * this.fs; B[1] += 0.12 * this.fw; this.add('head', -0.3 * this.fw + 0.4 * this.fs); }
    else if (act === ACT.DODGE) { const k = cl(this.at / T.d), d = this.dd; B[1] += sin(k * PI) * 0.55; B[3] += sin(k * PI) * 0.35 * cos(d); B[5] -= sin(k * PI) * 0.35 * sin(d); }
    else if (act === ACT.HURT) { const u = 1 - cl(this.at / T.d); B[3] -= 0.2 * u; B[5] += 0.08 * sin(this.at * 50) * u; this.add('head', -0.3 * u, 0.3 * u); }
    else if (act === ACT.STUN) { const q = sin(t * 6); B[5] += q * 0.08; B[3] += cos(t * 6) * 0.06; this.S('head', 0.1, q * 0.3, q * 0.25); }
    else if (act === ACT.DEAD) { const k = E(this.at, 0.05, 0.6), kk = k * k; B[3] = -1.5 * kk; B[1] = 0.17 * kk + sin(cl((this.at - 0.55) / 0.25) * PI) * 0.08; B[2] = 0.45 * kk; this.S('head', 0, 0.3 * k, 0.2 * k); }
    else if (this.blk) { B[3] -= 0.42; B[1] += 0.03; this.S('head', 0.25); }
    if (this.tl > 0 && act !== ACT.DEAD) this.add('head', sin(t * 11) * 0.05, 0, sin(t * 7) * 0.05);
  }

  // ================= АЛЁША, ЖИРАФ =================
  ale(dt) {
    const s = this.sp, t = this.t, B = this.B, act = this.act, T = ACTT[act], run = E(s, 2.5, 5), wk = min(1, s / 1.5);
    this.ph += dt * (this.rev ? -1 : 1) * (s * 1.35 + (s > 0.1 ? 1 : 0));
    const p = this.ph, a = wk * (0.34 + run * 0.16);
    for (let i = 0; i < 4; i++) {
      const o = L(i === 0 || i === 3 ? 0 : PI, i < 2 ? (i ? 0.5 : 0) : PI + (i === 3 ? 0.5 : 0), run), w = sin(p + o), c = cos(p + o);
      this.pose[THS[i]][0] = -w * a;
      this.pose[SHS[i]][0] = max(0, c) * a * 1.7;
    }
    B[4] = this.ld * 0.8;
    B[1] = wk * abs(cos(p)) * 0.05; this.S('hips', sin(p) * 0.05 * run);
    let nx = sin(t * 0.7) * 0.05 + sin(p) * 0.06 * wk + run * 0.12, ny = sin(t * 0.43) * 0.1 - B[4] * 0.6, nz = 0, n2 = nx * 0.5, hd = -nx, hy = this.gz * 0.5 * (1 - wk);
    if (act >= 1 && act <= 4 || act === ACT.THROW) {
      this.phase(T.d, T.h);
      const w = this.fw, f = this.fs, u = min(1, w + f);
      B[4] *= 1 - u * 0.7; ny *= 1 - u;
      if (act <= 2) { // шеей наотмашь слева и справа
        const q = act === 1 ? 1 : -1;
        nx += 0.45 * w + 1.0 * f; n2 += 0.2 * w + 0.35 * f; ny += q * (-1.1 * w + 0.75 * f); nz += q * (0.5 * w - 0.35 * f); hd += -0.5 * f; B[4] += q * (-0.25 * w + 0.3 * f);
      } else if (act === ACT.THROW) { nx += -0.35 * w + 0.6 * f; n2 += -0.35 * w + 0.5 * f; hd += -0.5 * w + 0.4 * f; }
      else { // сверху вниз, тяжёлый ещё и с подъёмом на дыбы
        const q = act === 4 ? 1 : 0.6;
        nx += -0.55 * w + 1.15 * f; n2 += -0.4 * w + 0.5 * f; hd += -0.3 * w + 0.1 * f;
        this.add('hips', (-0.5 * w + 0.1 * f) * q); B[1] += 0.12 * w * q;
        this.pose.th0[0] += -0.9 * w * q; this.pose.th1[0] += -0.6 * w * q; this.pose.sh0[0] += 1.2 * w * q; this.pose.sh1[0] += 0.9 * w * q; this.pose.th2[0] += 0.5 * w * q; this.pose.th3[0] += 0.5 * w * q;
      }
      B[2] += -0.15 * w + 0.35 * f;
    } else if (act === ACT.SKILL && !this.spn) { const a2 = E(this.at, 0, 0.15) * (1 - E(this.at, T.d - 0.15, T.d)); nx += 0.9 * a2; n2 += 0.4 * a2; ny -= 0.9 * a2; }
    else if (act === ACT.DODGE) {
      const k = cl(this.at / T.d), u = sin(k * PI), d = abs(this.dd) > 1.7 ? W(this.dd - PI) : this.dd;
      B[1] += u * 0.5; B[4] += d * 0.6 * u; B[5] -= sin(this.dd) * 0.25 * u; nx += 0.5 * u; hd -= 0.4 * u;
      for (let i = 0; i < 4; i++) { this.pose[THS[i]][0] += (i < 2 ? -0.9 : 0.5) * u; this.pose[SHS[i]][0] += 1.1 * u; }
    } else if (act === ACT.HURT) { const u = 1 - cl(this.at / T.d); nx -= 0.35 * u; nz += 0.4 * u; hy += 0.5 * u; B[2] -= 0.12 * u; }
    else if (act === ACT.STUN) { const q = sin(t * 5.5); nx += 0.35 + cos(t * 5.5) * 0.2; nz += q * 0.35; n2 += 0.2; hd += 0.2; B[5] += q * 0.05; }
    else if (act === ACT.DEAD) {
      const k = E(this.at, 0.05, 0.65), kk = k * k;
      B[5] = 1.5 * kk; B[1] = 0.38 * kk + sin(cl((this.at - 0.6) / 0.25) * PI) * 0.08; B[0] = 0.9 * kk;
      nx += 0.75 * k; n2 += 0.1 * k; hd += 0.2 * k; nz += -0.05 * k;
      this.pose.th0[0] -= 0.35 * k; this.pose.th3[0] += 0.3 * k; this.pose.sh0[0] += 0.5 * k; this.pose.sh2[0] += 0.4 * k;
    } else if (this.blk) { nx -= 0.3; n2 -= 0.45; hd += 1.1; B[1] -= 0.03; this.S('hips', -0.06); }
    if (this.spn) { nx = 1.0; n2 = 0.4; ny = nz = 0; hd = -0.4; this.pose.hips[0] = 0; }
    if (this.tl > 0 && act !== ACT.DEAD) hd += sin(t * 11) * 0.09;
    this.S('neck', nx, ny, nz); this.S('neck2', n2, ny * 0.35, nz * 0.6); this.S('head', hd, hy, 0);
  }

  // ================= БЕЛКА =================
  arms(x, z, f, k) { this.A('armL', x, 0, z, k); this.A('armR', x, 0, -z, k); this.A('foreL', f, 0, 0, k); this.A('foreR', f, 0, 0, k); }
  squ(dt) {
    const s = this.sp, t = this.t, B = this.B, act = this.act, T = ACTT[act], M = E(s, 0.1, 1.2);
    if (M > 0.01) this.ph += dt * (this.rev ? -1 : 1) * (6 + s * 1.5);
    const p = this.ph, h = sin(p), hc = cos(p), g = sin(t * 30) * (1 - M);
    B[4] = this.ld * 0.85;
    B[7] = max(0, h) * 0.085 * M;
    this.S('hips', 0.55 * M + hc * 0.2 * M);
    this.S('spine', 0.4 * M - hc * 0.28 * M + sin(t * 7) * 0.012);
    this.S('head', -0.85 * M + 0.02 * g, this.gz * (1 - M) - B[4] * 0.6, 0);
    this.S('jaw', this.tl > 0 ? abs(sin(t * 20)) * 0.4 : 0);
    for (let i = 0; i < 2; i++) {
      const n = i ? 'R' : 'L', w = p + i * 0.35;
      this.S('arm' + n, M * (-0.75 - sin(w) * 0.7) + 0.02 * g, 0, 0); this.S('fore' + n, M * (1.55 - max(0, cos(w)) * 0.7) + 0.05 * g * (i ? 1 : -1));
      this.S('thigh' + n, M * (-0.55 + sin(w + 2.4) * 0.8)); this.S('shin' + n, M * max(0, cos(w + 2.4)) * 0.7); this.S('ear' + n, 0.5 * M);
    }
    const fl = sin(t * 2.2) * 0.05;
    this.S('tail', 0.35 * M, 0, fl); this.S('tail2', -0.6 * M + hc * 0.3 * M + fl, 0, sin(t * 1.3) * 0.06); this.S('tail3', -0.6 * M + hc * 0.3 * M + fl * 2, 0, sin(t * 1.3 - 0.7) * 0.1);
    if (act >= 1 && act <= 5 || act === ACT.THROW) {
      this.phase(T.d, T.h);
      const w = this.fw, f = this.fs, up = sin(cl(this.at / T.h) * PI);
      B[4] *= 1 - min(1, w + f);
      if (act === 1 || act === 2) { const q = act === 1 ? 1 : -1; B[2] += -0.12 * w + 0.42 * f; B[1] += up * 0.12; B[4] += q * (-0.5 * w + 0.45 * f); this.add('spine', -0.2 * w + 0.45 * f); this.A(act === 1 ? 'armR' : 'armL', -1.6, 0, 0, w + f); this.A(act === 1 ? 'foreR' : 'foreL', 0.3, 0, 0, f); this.S('jaw', w * 0.5); }
      else if (act === 3) { B[4] += -0.4 * w + TAU * E(this.at, T.h - 0.12, T.d - 0.05); B[1] += up * 0.2; B[2] += 0.35 * f; this.A('tail', -0.9, 0, 0, w + f); this.A('tail2', -0.6, 0, 0, w + f); this.A('tail3', -0.5, 0, 0, w + f); }
      else if (act === 4) { B[1] += up * 0.95; B[2] += 0.45 * f; B[3] += -0.4 * w + 0.45 * f; this.arms(-2.4, 0.4, 0.2, w); this.arms(-0.9, 0, 0.4, f); this.S('jaw', w * 0.6); }
      else { B[1] += up * 0.15; B[2] += 0.15 * f; this.add('spine', -0.45 * w + 0.4 * f); this.arms(-2.2, 0.3, 0.2, w); this.arms(-1.1, 0.1, 0.7, f); this.S('jaw', w * 0.5); }
    } else if (act === ACT.DODGE) { const k = cl(this.at / T.d); this.roll = TAU * E(k, 0, 1); this.ph0 = 0.5; B[1] += sin(k * PI) * 0.3; B[4] = 0; this.A('tail', 0.6, 0, 0, 1); }
    else if (act === ACT.HURT) { const u = 1 - cl(this.at / T.d); this.add('spine', -0.4 * u, 0.4 * u); this.add('head', -0.3 * u); this.arms(-0.8, 0.8, 0, u); B[1] += 0.12 * u; B[2] -= 0.12 * u; }
    else if (act === ACT.STUN) { const q = sin(t * 7); this.add('head', 0.3, q * 0.4, q * 0.35); this.add('spine', 0.1, 0, q * 0.2); B[5] += q * 0.12; this.arms(0.1, 0.4, 0.4, 1); }
    else if (act === ACT.DEAD) { const k = E(this.at, 0.04, 0.45), kk = k * k; B[5] = 1.5 * kk; B[1] = 0.2 * kk + sin(cl((this.at - 0.42) / 0.2) * PI) * 0.08; B[0] = 0.4 * kk; this.add('head', 0.2 * k); this.arms(-0.6, 0.2, -0.3, k); this.A('tail2', 0.5, 0, 0, k); }
    else if (this.spn) this.arms(-0.5, 1.4, 0, 1);
    else if (this.blk) { this.arms(-1.9, -0.25, 0.1, 1); this.S('spine', 0.35); this.S('head', 0.25); this.S('tail', -0.5); this.S('tail2', -0.5); this.S('tail3', -0.7); this.sq = 0.93; }
  }

  // ================= ЧЕТВЕРОНОГИЕ: лапы считаются от земли =================
  quadInit() {
    const R = this.G.R, K = (this.K = ZOO[this.k]);
    this.R = R;
    this.LG = [0, 1, 2, 3].map(i => {
      const a = R['th' + i], b = R['sh' + i], f = R['ft' + i], A = [b[0] - a[0], b[1] - a[1]], F = [f[0] - b[0], f[1] - b[1]];
      return { x: a[0], y: a[1], A: Math.hypot(...A), E: Math.hypot(...F), aA: Math.atan2(A[1], A[0]), aE: Math.atan2(F[1], F[0]), s: Math.sign(A[0] * F[1] - A[1] * F[0]) || 1, fx0: f[0], fy: f[1], fx: f[0] + (i < 2 && K.fx ? K.fx : (i > 1 ? 0.02 : 0.05) * a[1]), h: i > 1, sd: i % 2 ? 1 : -1, th: 'th' + i, sh: 'sh' + i, ft: 'ft' + i };
    });
    this.lg = (R.th0[1] + R.th2[1]) / 2;
    this.tails = ['tail', 'tail2', 'tail3', 'tail4'].filter(n => this.b[n]);
    this.P = { hx: 0, hy: 0, p: 0, ch: 0, nk: 0, hd: 0, ny: 0, nx: 0, jw: 0, ry: 0, rl: 0, st: 0, air: 0, sw: 0, ss: 0, sd: 1, low: 0 };
    this.bnc = 0;
  }
  leg(l, x, y, fi, hox, hoy, ps, k0, k1, k2, w) {
    const px = l.fx - l.fx0, py = -l.fy, c = cos(fi), s = sin(fi);
    let dx = x - (px * c - py * s) - hox, dy = y - (px * s + py * c) - hoy, D = Math.hypot(dx, dy) || 1e-4;
    const mx = (l.A + l.E) * 0.995, mn = abs(l.A - l.E) + 0.02 * mx;
    if (D > mx || D < mn) { const k = (D > mx ? mx : mn) / D; dx *= k; dy *= k; D *= k; }
    const al = Math.acos(max(-1, min(1, (l.A * l.A + D * D - l.E * l.E) / (2 * l.A * D)))), ta = Math.atan2(dy, dx) - l.s * al,
      sa = Math.atan2(dy - sin(ta) * l.A, dx - cos(ta) * l.A), tt = W(ta - l.aA), ss = W(sa - l.aE);
    let a = W(tt - ps), b = W(ss - tt), f = W(fi - ss);
    if (w > 0) { a += W(k0 - a) * w; b += W(k1 - b) * w; f += W(k2 - f) * w; }
    this.pose[l.th][2] = a; this.pose[l.sh][2] = b; this.pose[l.ft][2] = f;
  }
  quad(dt) {
    const K = this.K, R = this.R, lg = this.lg, P = this.P, t = this.t, act = this.act, T = ACTT[act], B = this.B, s = this.sp / this.sc;
    for (const k in P) P[k] = 0;
    P.sd = 1;
    const fr = s / Math.sqrt(9.8 * lg), mv = E(s, 0.03, 0.35), tr = K.hop ? 0 : E(fr, 0.55, 0.95), ga = K.hop ? 1 : E(fr, 1.45, 2.05),
      duty = L(L(0.64, 0.5, tr), K.hop ? 0.34 : 0.3, ga), S = lg * L(L(0.5 + fr * 0.5, 0.95, tr), (K.hop ? 1 + 0.25 * min(1, fr / 3) : 1.35) * max(1, fr / 3.2), ga);
    if (s > 0.02) this.ph = (((this.ph + ((this.rev ? -1 : 1) * dt * s * duty) / S) % 64) + 64) % 64;
    const f0 = this.ph, cy = f0 * TAU;
    P.hy += mv * (1 - ga) * (cos(cy * 2 + 0.6) * L(0.012, 0.04, tr) - 0.015) + mv * ga * (sin(cy - 0.9) * (K.hop ? 0.3 : 0.07) + (K.hop ? 0.34 : 0.02));
    P.p += mv * ga * sin(cy + 0.55) * (K.hop ? 0.22 : 0.11);
    P.ch += mv * ga * sin(cy + 2.4) * (K.hop ? 0.34 : 0.2);
    P.rl += mv * (1 - ga) * sin(cy) * 0.025;
    P.ry += mv * (1 - ga) * sin(cy) * 0.035;
    P.nk += -mv * (P.p + P.ch) * 0.6 + mv * (1 - ga) * sin(cy * 2) * K.nk * 0.4 + mv * ga * sin(cy + 1) * K.nk - mv * ga * (K.sway ? 0.35 : 0.12);
    P.hd += mv * ga * (K.sway ? 0.3 : 0.1) - mv * (1 - ga) * sin(cy * 2) * K.nk * 0.2;
    const br = sin(t * (s > 3 ? 7 : 1.9)), idl = 1 - mv;
    P.hy += br * 0.006;
    P.nk += br * 0.02 * idl;
    this.ly += (idl * this.gz * (act || this.blk ? 0 : 1) - this.ly) * min(1, dt * 5);
    if (K.sway) { P.nk += sin(t * 1.3) * 0.05 * idl; P.nx += sin(t * 0.9) * 0.05 * idl; }
    // боком звери не ходят: тело поворачивается по ходу, морда остаётся на враге
    let yaw = this.ld * 0.85, die = 0;
    if (this.tl > 0) P.jw = abs(sin(t * 13)) * 0.7;
    if (act >= 1 && act <= 4 || act === ACT.THROW) { this.phase(T.d, T.h); ZACT[act === ACT.THROW ? 'flick' : this.mv[act - 1]](P, this.fw, this.fs); yaw *= 1 - min(1, this.fw + this.fs); }
    else if (act === ACT.SKILL) {
      const kd = this.C.sk.kind, at = this.at, a = E(at, 0, 0.1) * (1 - E(at, T.d - 0.15, T.d));
      this.phase(T.d, T.h);
      if (kd === 'dash') { P.nk -= 0.6 * a; P.hd -= 0.45 * a; P.hx += 0.25 * a; P.p -= 0.08 * a; yaw *= 1 - a; }
      else if (kd === 'yell') { P.st = 0.12 * this.fw; P.nk += 0.5 * this.fw - 0.05 * this.fs; P.hd += 0.2 * this.fw + 0.25 * this.fs + sin(t * 45) * 0.04 * this.fs; P.jw = max(P.jw, this.fs * 1.2); P.hx += -0.2 * this.fw + 0.25 * this.fs; }
      else if (kd === 'invis') { P.low = a; P.hy -= 0.3 * a; }
      else if (kd === 'buff') { P.st = E(at, 0, 0.15) * (1 - E(at, T.d - 0.15, T.d)); P.hd += 0.25 * P.st; } // встал и смотрит в душу
      else { ZACT.pounce(P, this.fw, this.fs); B[1] -= 0.25 * this.fw; this.sq = 1 - 0.3 * this.fw + 0.08 * this.fs; B[4] += TAU * E(at, 0, T.h); }
    } else if (act === ACT.HURT) { const u = 1 - cl(this.at / T.d) ** 2; P.hx -= 0.25 * u; P.hy -= 0.16 * u; P.ry += 0.22 * u; P.nk += 0.25 * u; P.ny += 0.6 * u; P.hd += 0.35 * u; P.jw = max(P.jw, 0.8 * u); P.rl += 0.14 * u; }
    else if (act === ACT.STUN) { const q = sin(t * 8); P.hy -= 0.2; P.rl += q * 0.13; P.ny += q * 0.5; P.nk -= 0.3 + cos(t * 8) * 0.12; P.jw = max(P.jw, 0.4); }
    else if (act === ACT.DODGE) {
      const k = cl(this.at / T.d), u = sin(k * PI), d = abs(this.dd) > 1.7 ? W(this.dd - PI) : this.dd;
      P.air = u; P.p += 0.3 * cos(k * PI) * (abs(this.dd) > 1.7 ? -1 : 1); B[1] += u * 0.35 * min(1.3, this.H); yaw = d * 0.9 * E(k, 0, 0.2); P.jw = 0.3;
    } else if (act === ACT.DEAD) die = E(this.at, 0.02, 0.5);
    else if (this.blk) { P.hy -= 0.24; P.nk -= 0.55; P.hd -= 0.35; P.hx -= 0.1; P.low = 0.5; }
    B[4] += yaw;
    P.ny += this.ly * 0.8 - yaw * 0.7;
    const ST = P.st;
    let hy = P.hy * lg, hx = P.hx * lg, p = P.p;
    if (ST > 0.01) {
      p = L(p, 0.98 + sin(t * 2.4) * 0.03, ST);
      const ox = R.th0[0] - R.hips[0], oy = R.th0[1] - R.hips[1];
      hx += (ox - (ox * cos(p) - oy * sin(p))) * ST; hy += (oy - (ox * sin(p) + oy * cos(p))) * ST;
      P.nk -= 0.45 * ST; P.hd -= 0.4 * ST;
    }
    if (die) {
      const d = die * die;
      P.rl = 1.5 * d; hy = L(hy, K.sl - R.hips[1] + 0.02, d) + sin(die * PI) * 0.12 * lg; p = 0.02 * d; P.nk = -0.25 * d; P.hd = 0.12 * d; P.ny = 0; P.jw = 0.35 * d;
    }
    this.S('hips', P.rl, P.ry, p); this.S('chest', 0, 0, P.ch); this.S('neck', P.nx, P.ny, P.nk); this.S('head', 0, P.ny * 0.25, P.hd); this.S('jaw', 0, 0, -0.62 * P.jw);
    const ta = K.tl[0], tf = K.tl[1], ex = E(s, 2, 5);
    for (let i = 0; i < this.tails.length; i++)
      this.S(this.tails[i], 0, sin(t * tf - i * 0.8) * ta * (0.45 + i * 0.3) * (1 - die) - P.ny * 0.1, (i ? 0 : -0.55 * ex * (1 - ST) - p * 0.75 * (1 - ST) + 0.35 * ST) + sin(t * tf * 0.5 - i) * 0.05 - (i ? 0.12 * ex : 0));
    const pin = max(ex * 0.6, act && act < 5 ? 0.7 : 0, P.low * 0.6), dv = P.hy - this.bnc, k = K.drop;
    this.bnc += dv * min(1, dt * 9);
    const er = min(0.9, max(-0.4, -dv * 9 * k)), ez = k > 0.6 ? 0.3 * ex * k : 0.75 * pin * (1 - k);
    this.S('earL', -er, 0, ez); this.S('earR', er, 0, ez);
    if (this.b.fan) this.S('fan', (t * (6 + this.sp * 5)) % TAU, 0, 0);
    // лапы от итоговой позы тела
    const cz = p + P.ch, ox = R.hips[0] + hx, oy = R.hips[1] + hy, cp = cos(p), sp = sin(p), cc = cos(cz), sc = sin(cz),
      qx = R.chest[0] - R.hips[0], qy = R.chest[1] - R.hips[1], chx = ox + qx * cp - qy * sp, chy = oy + qx * sp + qy * cp;
    B[6] = hx; B[7] = hy;
    for (let i = 0; i < 4; i++) {
      const l = this.LG[i], h = l.h;
      const ax = l.x - (h ? R.chest[0] : R.hips[0]), ay = l.y - (h ? R.chest[1] : R.hips[1]), C = h ? cc : cp, Q = h ? sc : sp,
        hox = (h ? chx : ox) + ax * C - ay * Q, hoy = (h ? chy : oy) + ax * Q + ay * C;
      const q = (f0 + L(L(TG[0][i], TG[1][i], tr), TG[K.hop ? 2 : 3][i], ga)) % 1;
      let x = l.fx, y = 0, fi = 0, w = 0, k0 = 0, k1 = 0, k2 = 0;
      if (q < duty) { const u = q / duty; x += S * (0.5 - u) * mv; fi = -0.55 * E(u, 0.6, 1) * mv; y = 0.05 * lg * E(u, 0.8, 1) * mv * (h ? 0.5 : 1); }
      else {
        const u = (q - duty) / (1 - duty), sn = max(0, sin(u * PI));
        x += S * (E(u, 0, 1) - 0.5) * mv;
        y = Math.pow(sn, 0.8) * lg * L(0.12, 0.3, max(ga, tr * 0.5)) * mv + 0.05 * lg * (1 - u) * mv * (h ? 0.5 : 1);
        fi = (-0.55 - (h ? 1 : 0.5) * sn) * (1 - E(u, 0.55, 1)) * mv + 0.18 * sn * E(u, 0.6, 1) * mv;
      }
      if (ST > 0.01 && h) { const m = sin(t * 7 + i * 2) * 0.12; k0 = -0.35 + m; k1 = -1 + m; k2 = 0.35; w = ST; }
      if (P.sw + P.ss > 0.01 && h && l.sd === P.sd) { k0 = 0.9 * P.sw + 1.25 * P.ss; k1 = -1 * P.sw + 0.1 * P.ss; k2 = 0.3; w = max(P.sw, P.ss); }
      if (P.air > 0.01) { if (h) { k0 = 0.85; k1 = -0.15; k2 = 0.35; } else { k0 = -0.75; k1 = 0.2; k2 = -0.5; } w = max(w, P.air * 0.9); }
      if (die) { if (h) { k0 = 0.35 + l.sd * 0.12; k1 = -0.35 + l.sd * 0.1; k2 = -0.5; } else { k0 = -0.1 + l.sd * 0.15; k1 = 0.1; k2 = -0.35; } w = die; }
      this.leg(l, x, y, fi, hox, hoy, h ? cz : p, k0, k1, k2, w);
    }
  }
}
const THS = ['th0', 'th1', 'th2', 'th3'], SHS = ['sh0', 'sh1', 'sh2', 'sh3'];
// у Прокса лево и право меняются местами вместе с разворотом позы
Object.defineProperty(Actor.prototype, 'sw', {
  get() {
    return (this._sw ||= this.names.map(n => { const m = /[LR]$/.test(n) ? n.slice(0, -1) + (n.endsWith('L') ? 'R' : 'L') : n; return this.names.indexOf(m); }));
  },
});

// ================= СБОРКА ПРЕДМЕТОВ =================
// Одна сетка на предмет: цвет в вершинах, контур (вывернутая оболочка) в той же сетке. Одна отрисовка на предмет.
class GB {
  constructor(ol = 0.014, oc = 0x0d0a0c) { this.p = []; this.n = []; this.c = []; this.ol = ol; this.oc = oc; }
  // T: список вершин по три на треугольник; место, поворот, масштаб
  add(T, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)), v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), V = [], N = [], K = {};
    for (const q of T) V.push(v.set(q[0] * sx, q[1] * sy, q[2] * sz).applyMatrix4(m).clone().add(a.set(x, y, z)));
    const R = ((col >> 16) & 255) / 255, G = ((col >> 8) & 255) / 255, B = (col & 255) / 255, key = q => `${Math.round(q.x * 5000)},${Math.round(q.y * 5000)},${Math.round(q.z * 5000)}`;
    for (let i = 0; i < V.length; i += 3) {
      const n = a.copy(V[i + 1]).sub(V[i]).cross(b.copy(V[i + 2]).sub(V[i])).clone();
      if (n.length() < 1e-9) { N.push(null); continue; }
      n.normalize();
      N.push(n);
      for (let j = 0; j < 3; j++) {
        const q = V[i + j], L = (K[key(q)] ||= []);
        if (!L.some(o => o.dot(n) > 0.99)) L.push(n);
        this.p.push(q.x, q.y, q.z); this.n.push(n.x, n.y, n.z); this.c.push(R, G, B);
      }
    }
    if (this.ol) {
      const o = this.oc, oR = ((o >> 16) & 255) / 255, oG = ((o >> 8) & 255) / 255, oB = (o & 255) / 255, S = {};
      for (const k in K) { const s = new THREE.Vector3(); for (const n of K[k]) s.add(n); s.normalize(); S[k] = s.multiplyScalar(this.ol); }
      for (let i = 0; i < V.length; i += 3) if (N[i / 3]) for (const j of [0, 2, 1]) { const q = V[i + j], s = S[key(q)]; this.p.push(q.x + s.x, q.y + s.y, q.z + s.z); this.n.push(0, 1, 0); this.c.push(oR, oG, oB); }
    }
    return this;
  }
  box(w, h, d, col, ...a) {
    const T = [], q = (A, B, C, D) => T.push(A, B, C, A, C, D), X = w / 2, Y = h / 2, Q = d / 2;
    const v = (x, y, z) => [x * X, y * Y, z * Q];
    q(v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1)); q(v(1, -1, -1), v(-1, -1, -1), v(-1, 1, -1), v(1, 1, -1));
    q(v(1, -1, 1), v(1, -1, -1), v(1, 1, -1), v(1, 1, 1)); q(v(-1, -1, -1), v(-1, -1, 1), v(-1, 1, 1), v(-1, 1, -1));
    q(v(-1, 1, 1), v(1, 1, 1), v(1, 1, -1), v(-1, 1, -1)); q(v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1), v(-1, -1, 1));
    return this.add(T, col, ...a);
  }
  // тело вращения по точкам [радиус, высота] снизу вверх
  lathe(P, n, col, ...a) {
    const T = [], v = (r, y, i) => [sin((i / n) * TAU) * r, y, cos((i / n) * TAU) * r];
    for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < n; i++) {
      const A = v(...P[j], i), B = v(...P[j], i + 1), C = v(...P[j + 1], i + 1), D = v(...P[j + 1], i);
      if (P[j][0]) T.push(A, B, C);
      if (P[j + 1][0]) T.push(A, C, D);
    }
    return this.add(T, col, ...a);
  }
  cyl(r1, r2, h, n, col, ...a) { return this.lathe([[0, -h / 2], [r1, -h / 2], [r2, h / 2], [0, h / 2]], n, col, ...a); }
  sph(r, n, col, ...a) { const P = [], m = max(3, n >> 1); for (let i = 0; i <= m; i++) P.push([i === 0 || i === m ? 0 : sin((i / m) * PI) * r, -cos((i / m) * PI) * r]); return this.lathe(P, n, col, ...a); }
  // плоская фигура толщиной d, точки против часовой, лицом на +z; звёздная относительно центра (cx, cy)
  slab(P, d, col, cx, cy, ...a) {
    const T = [], n = P.length, Q = d / 2;
    for (let i = 0; i < n; i++) {
      const A = P[i], B = P[(i + 1) % n];
      T.push([cx, cy, Q], [...A, Q], [...B, Q], [cx, cy, -Q], [...B, -Q], [...A, -Q], [...A, Q], [...A, -Q], [...B, -Q], [...A, Q], [...B, -Q], [...B, Q]);
    }
    return this.add(T, col, ...a);
  }
  ring(R, r, n, col, ...a) { // бублик в плоскости xy
    const T = [], v = (i, j) => { const A = (i / n) * TAU, B = (j / 5) * TAU, q = R + cos(B) * r; return [cos(A) * q, sin(A) * q, sin(B) * r]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) T.push(v(i, j), v(i + 1, j), v(i + 1, j + 1), v(i, j), v(i + 1, j + 1), v(i, j + 1));
    return this.add(T, col, ...a);
  }
  geo() {
    const g = new THREE.BufferGeometry(), A = (n, a) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), 3));
    A('position', this.p); A('normal', this.n); A('color', this.c);
    g.computeBoundingSphere();
    return g;
  }
}
const PG = {};
const mesh = (key, f, ...o) => {
  const g = (PG[key] ||= (() => { const b = new GB(...o); f(b); return b.geo(); })());
  return new THREE.Mesh(g, propMat());
};

// ================= ОРУЖИЕ: рукоять в начале координат, вверх по +y, лезвие на +z =================
const WEAP = {
  axe(b) { b.box(0.045, 0.9, 0.055, 0x8a5a30, 0, 0.27); b.box(0.06, 0.17, 0.13, 0x6d747c, 0, 0.64, 0.02); b.slab([[-0.02, -0.075], [0.16, -0.15], [0.19, 0], [0.16, 0.15], [-0.02, 0.075]], 0.035, 0xc3ccd4, 0.06, 0, 0, 0.64, 0.09, 0, -PI / 2); b.box(0.055, 0.12, 0.065, 0xa32a22, 0, -0.1); },
  pipe(b) { b.cyl(0.032, 0.032, 0.95, 7, 0x7d868c, 0, 0.3); b.cyl(0.048, 0.048, 0.09, 6, 0x9a5a34, 0, 0.74); b.cyl(0.045, 0.045, 0.06, 6, 0x565d62, 0, 0.6); },
  bat(b) {
    b.lathe([[0, -0.16], [0.042, -0.16], [0.042, -0.13], [0.026, -0.12], [0.03, 0.15], [0.062, 0.5], [0.066, 0.75], [0.04, 0.82], [0, 0.82]], 8, 0xc08a4a);
    b.cyl(0.034, 0.034, 0.2, 7, 0x2d2a30, 0, 0);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, y = 0.48 + (i % 5) * 0.07; b.cyl(0.009, 0.007, 0.2, 4, 0xd7dde2, sin(a) * 0.06, y, cos(a) * 0.06, PI / 2, a, 0); }
  },
  chak(b) {
    b.cyl(0.03, 0.034, 0.36, 7, 0x7a4a24, 0, 0.02);
    b.box(0.15, 0.5, 0.15, 0xe0992a, 0, 0.45);
    for (let i = 0; i < 26; i++) { const a = i * 2.4, s = 0.05 + (i % 3) * 0.014; b.box(s, s * 1.5, s, [0xffc24a, 0xf0a830, 0xffd978, 0xc87a1c][i % 4], sin(a) * 0.082, 0.22 + (i / 26) * 0.5, cos(a) * 0.082, a, a * 1.7, i); }
  },
  club(b) { b.cyl(0.034, 0.034, 0.7, 8, 0x26272e, 0, 0.25); b.cyl(0.042, 0.042, 0.03, 8, 0x4a4c57, 0, 0.12); b.cyl(0.04, 0.04, 0.03, 8, 0x4a4c57, 0, 0.58); b.cyl(0.022, 0.022, 0.15, 6, 0x26272e, 0.08, 0.1, 0, 0, 0, PI / 2); },
  purse(b) { b.ring(0.13, 0.014, 10, 0x6b1030, 0, 0.14, 0, 0, PI / 2, 0); b.box(0.12, 0.24, 0.34, 0xd0214e, 0, 0.36); b.box(0.13, 0.09, 0.35, 0xa3163a, 0, 0.29); b.box(0.15, 0.05, 0.06, 0xffd24a, 0, 0.34); },
  sack(b) { b.lathe([[0, -0.06], [0.09, -0.08], [0.05, 0.02], [0.075, 0.08], [0.21, 0.24], [0.27, 0.45], [0.23, 0.65], [0.1, 0.75], [0, 0.76]], 9, 0xb0282c); b.ring(0.055, 0.02, 8, 0xffd24a, 0, 0.03, 0, PI / 2); b.box(0.15, 0.15, 0.02, 0x7e6a3c, 0, 0.42, 0.265); },
  staff(b) { b.cyl(0.028, 0.034, 1.65, 6, 0x6b4a2c, 0, 0.18); b.sph(0.095, 8, 0xe8e0cc, 0, 1.04, 0.01); b.box(0.035, 0.035, 0.03, 0x1a1210, -0.038, 1.05, 0.09); b.box(0.035, 0.035, 0.03, 0x1a1210, 0.038, 1.05, 0.09); b.cyl(0, 0.025, 0.17, 5, 0xc9b896, -0.12, 1.12, 0, 0, 0, 2.2); b.cyl(0, 0.025, 0.17, 5, 0xc9b896, 0.12, 1.12, 0, 0, 0, -2.2); b.box(0.03, 0.2, 0.02, 0xb6322c, 0.05, 0.85, 0.02, 0, 0, 0.2); b.box(0.03, 0.17, 0.02, 0x2f8f8a, -0.05, 0.86, 0.02, 0, 0, -0.2); },
};
// кровать Вильдона: голова на -x, лицом к зрителю на +z
const BED = b => {
  const wd = 0x7a4a26, dk = 0x54301a;
  b.box(2.36, 0.14, 0.86, wd, 0.06, 0.24); b.box(2.24, 0.16, 0.8, 0xe9e4d8, 0.06, 0.38);
  b.box(0.09, 0.98, 0.9, wd, -1.14, 0.55); b.box(0.11, 0.09, 0.96, dk, -1.14, 1.06); b.box(0.09, 0.62, 0.9, wd, 1.26, 0.37); b.box(0.11, 0.08, 0.96, dk, 1.26, 0.7);
  b.box(0.46, 0.16, 0.72, 0xffffff, -0.84, 0.52, -0.02, 0, 0, 0.18);
  b.box(1.2, 0.06, 0.88, 0x3f63b0, 0.6, 0.45); b.box(1.2, 0.24, 0.05, 0x3f63b0, 0.6, 0.35, 0.42); for (let i = 0; i < 3; i++) b.box(0.12, 0.25, 0.06, 0xffd24a, 0.2 + i * 0.4, 0.352, 0.425);
  for (const x of [-1.05, 1.17]) for (const z of [-0.34, 0.34]) b.cyl(0.1, 0.1, 0.07, 9, 0x26262c, x, 0.1, z, 0, 0, PI / 2);
};
const weapon = w => mesh('w_' + w, WEAP[w], 0.009);

// ================= ПРЕДМЕТЫ: бросок летит на +z. Броски вокруг своего центра, фура, капкан и подборы стоят на y=0 =================
const star = (n, R, r, o = PI / 2) => Array.from({ length: n * 2 }, (_, i) => { const a = o + (i * PI) / n, q = i % 2 ? r : R; return [cos(a) * q, sin(a) * q]; });
const disc = (n, rx, ry) => Array.from({ length: n }, (_, i) => [cos((i / n) * TAU) * rx, sin((i / n) * TAU) * ry]);
const PROPS = {
  candy(b) { b.sph(0.13, 8, 0xe8344a, 0, 0, 0, 0, 0, 0, 1.25, 1, 1); b.box(0.05, 0.27, 0.27, 0xfff2e0); for (const s of [-1, 1]) b.lathe([[0.02, 0], [0.13, 0.14], [0, 0.11]], 6, 0xffb03a, s * 0.14, 0, 0, 0, 0, -s * PI / 2); },
  cup(b) { b.lathe([[0, -0.14], [0.09, -0.14], [0.12, 0.14], [0.1, 0.14], [0.09, 0.1], [0, 0.1]], 9, 0xf4f1e6); b.cyl(0.1, 0.1, 0.01, 9, 0x4a2412, 0, 0.11); b.ring(0.07, 0.02, 8, 0xf4f1e6, 0.16, 0, 0); b.box(0.13, 0.08, 0.02, 0xd23a2a, 0, 0, 0.1); },
  micro(b) { b.box(0.62, 0.38, 0.42, 0xe6e8ea); b.box(0.4, 0.26, 0.03, 0x1c2430, -0.07, 0, 0.21); b.box(0.1, 0.28, 0.03, 0x9aa2aa, 0.22, 0, 0.21); b.box(0.06, 0.05, 0.05, 0x5cff7a, 0.22, 0.09, 0.215); b.box(0.06, 0.06, 0.05, 0xd23a2a, 0.22, -0.07, 0.215); b.box(0.02, 0.22, 0.05, 0x5b636b, 0.13, 0, 0.23); },
  snow(b) { b.sph(0.17, 8, 0xf2f8ff); b.sph(0.08, 6, 0xd4e6fa, 0.1, 0.09, 0.05); b.sph(0.07, 6, 0xd4e6fa, -0.09, -0.08, 0.08); },
  chak(b) { b.box(0.26, 0.2, 0.26, 0xe0992a); for (let i = 0; i < 18; i++) { const a = i * 2.4, y = -0.11 + (i % 6) * 0.045; b.box(0.08, 0.11, 0.08, [0xffc24a, 0xf0a830, 0xffd978, 0xc87a1c][i % 4], sin(a) * 0.13, y, cos(a) * 0.13, a, a * 1.7, i); } b.box(0.1, 0.1, 0.1, 0xffd978, 0, 0.13, 0, 0.5, 0.4, 0); },
  bottle(b) { b.lathe([[0, -0.24], [0.085, -0.24], [0.085, 0.04], [0.032, 0.13], [0.032, 0.23], [0, 0.23]], 8, 0x2f9a4a); b.cyl(0.09, 0.09, 0.13, 8, 0xf4e2a0, 0, -0.09); b.cyl(0.04, 0.04, 0.04, 6, 0xd8b03a, 0, 0.24); },
  star(b) { b.slab(star(5, 0.27, 0.115), 0.09, 0xffd21f, 0, 0); b.slab(star(5, 0.15, 0.065), 0.11, 0xfff2a0, 0, 0); },
  heel(b) { b.slab([[0.2, -0.13], [0.24, -0.1], [0.2, -0.05], [0.05, -0.02], [-0.12, 0.12], [-0.2, 0.12], [-0.2, 0.02], [-0.02, -0.12]], 0.13, 0xe01f45, 0, -0.03, 0, 0, 0, 0, -PI / 2); b.cyl(0.012, 0.035, 0.22, 5, 0x26141a, 0, -0.06, -0.17); },
  pie(b) { b.sph(0.18, 9, 0xd98a3a, 0, 0, 0, 0, 0, 0, 0.75, 0.6, 1.3); for (const z of [-0.12, -0.04, 0.04, 0.12]) b.box(0.11, 0.03, 0.03, 0xffc67a, 0, 0.105 - abs(z) * 0.15, z, 0, 0.5); },
  brick(b) { b.box(0.17, 0.13, 0.36, 0xb8482c); b.box(0.09, 0.02, 0.09, 0x6e2616, 0, 0.065, 0.09); b.box(0.09, 0.02, 0.09, 0x6e2616, 0, 0.065, -0.09); },
  gift(b) { b.box(0.34, 0.3, 0.34, 0x2f9a4a); b.box(0.37, 0.07, 0.37, 0x38b45a, 0, 0.15); b.box(0.08, 0.36, 0.385, 0xffd24a, 0, 0.02); b.box(0.385, 0.36, 0.08, 0xffd24a, 0, 0.02); b.ring(0.07, 0.025, 7, 0xe8344a, 0.08, 0.25, 0, 0, 0.4, 0.4); b.ring(0.07, 0.025, 7, 0xe8344a, -0.08, 0.25, 0, 0, -0.4, -0.4); },
  shroom(b) { b.lathe([[0, -0.2], [0.075, -0.2], [0.05, 0.03], [0, 0.03]], 7, 0xf3ead2); b.lathe([[0, 0], [0.2, 0.0], [0.19, 0.07], [0.11, 0.17], [0, 0.2]], 9, 0xd8261c); for (let i = 0; i < 6; i++) b.sph(0.034, 5, 0xffffff, sin(i * 1.05) * 0.15, 0.1, cos(i * 1.05) * 0.15); b.sph(0.045, 5, 0xffffff, 0.02, 0.195, 0.02); },
  leaf(b) { b.slab([[0.0, -0.3], [0.1, -0.16], [0.15, 0.02], [0.09, 0.2], [0, 0.32], [-0.09, 0.2], [-0.15, 0.02], [-0.1, -0.16]], 0.04, 0x4fb83a, 0, 0, 0, 0, 0, PI / 2 - 0.4); b.box(0.025, 0.6, 0.06, 0x2c7a28, 0, 0, 0, PI / 2 - 0.4); },
  dumpling(b) { b.sph(0.17, 9, 0xf6e6c4, 0, 0, 0, 0, 0, 0, 1.1, 0.72, 0.95); b.slab(star(11, 0.24, 0.205), 0.035, 0xe4c88e, 0, 0, 0, -0.05, 0, PI / 2); b.sph(0.04, 5, 0xe4c88e, 0, 0.12); },
  mug(b) { b.lathe([[0, -0.19], [0.15, -0.19], [0.13, 0.12], [0, 0.12]], 9, 0xf0a020); b.cyl(0.155, 0.155, 0.05, 9, 0xcfe0e6, 0, -0.17); b.sph(0.15, 8, 0xfffbe8, 0, 0.13, 0, 0, 0, 0, 1, 0.55, 1); b.ring(0.09, 0.024, 8, 0xcfe0e6, 0.2, -0.02, 0); },
  pine(b) { b.lathe([[0, -0.22], [0.1, -0.2], [0.14, -0.08], [0.11, 0.08], [0.05, 0.2], [0, 0.23]], 8, 0x7c4a22); for (let i = 0; i < 15; i++) { const a = i * 2.4, y = -0.15 + i * 0.022, r = 0.135 - max(0, y) * 0.42; b.box(0.085, 0.05, 0.06, i % 2 ? 0xa86a32 : 0x935826, sin(a) * r, y, cos(a) * r, 0.35, a, 0); } },
  mud(b) { b.sph(0.17, 7, 0x5a3a1e, 0, 0, 0, 0, 0, 0, 1, 0.8, 1.1); b.sph(0.1, 6, 0x75502c, 0.11, 0.05, 0.05); b.sph(0.09, 6, 0x452a14, -0.1, -0.04, 0.1); b.sph(0.08, 6, 0x75502c, -0.03, 0.1, -0.1); b.sph(0.05, 5, 0x5a3a1e, 0.05, 0.02, -0.26); },
  bone(b) { b.cyl(0.042, 0.042, 0.34, 7, 0xf4ecd6, 0, 0, 0, PI / 2); for (const z of [-0.18, 0.18]) for (const x of [-0.052, 0.052]) b.sph(0.07, 7, 0xfff8e4, x, 0, z); },
  fish(b) { b.sph(0.13, 8, 0x7aa8c8, 0, 0, 0.03, 0, 0, 0, 0.55, 0.95, 1.7); b.slab([[-0.02, 0], [0.15, -0.13], [0.11, 0], [0.15, 0.13]], 0.035, 0x4f7ea2, 0.08, 0, 0, 0, -0.17, 0, PI / 2); b.slab([[-0.09, 0], [0.09, 0], [0, 0.1]], 0.025, 0x4f7ea2, 0, 0.04, 0, 0.1, 0.02, 0, PI / 2); b.sph(0.03, 5, 0xffffff, 0.055, 0.035, 0.17); b.sph(0.03, 5, 0xffffff, -0.055, 0.035, 0.17); b.sph(0.017, 4, 0x101010, 0.078, 0.035, 0.18); b.sph(0.017, 4, 0x101010, -0.078, 0.035, 0.18); },
  cheese(b) { b.slab([[-0.2, -0.14], [0.22, -0.14], [-0.2, 0.14]].map(([x, y]) => [x, y]), 0.2, 0xffcb30, -0.06, -0.04, 0, 0, 0, 0, -PI / 2); for (const [y, z, r] of [[-0.06, -0.12, 0.04], [-0.08, 0.02, 0.03], [0.02, -0.12, 0.026]]) { b.sph(r, 6, 0xd8931a, 0.1, y, z, 0, 0, 0, 0.3, 1, 1); b.sph(r, 6, 0xd8931a, -0.1, y, z, 0, 0, 0, 0.3, 1, 1); } },
  nut(b) { b.lathe([[0, -0.15], [0.03, -0.13], [0.1, -0.04], [0.105, 0.03], [0, 0.03]], 8, 0xc27a34); b.lathe([[0, 0], [0.125, 0], [0.11, 0.07], [0.03, 0.11], [0, 0.11]], 8, 0x6e4420, 0, 0.02); b.cyl(0.018, 0.014, 0.08, 5, 0x4a2c14, 0, 0.16); },
  carrot(b) { b.lathe([[0, -0.32], [0.045, -0.14], [0.085, 0.1], [0.05, 0.15], [0, 0.15]], 8, 0xff7a1a, 0, 0, 0, -PI / 2); for (const [x, r] of [[0, 0], [0.05, 0.4], [-0.05, -0.4]]) b.cyl(0.02, 0.035, 0.2, 5, 0x45b83a, x, 0, -0.23, -PI / 2, 0, r); },
  // фура: носом на +z, 3 м
  truck(b) {
    b.box(1.25, 1.35, 1.95, 0xe9edf0, 0, 1.12, -0.5); b.box(1.27, 0.24, 1.97, 0xd23a2a, 0, 0.98, -0.5); b.box(1.27, 0.09, 1.97, 0x2a5ac8, 0, 1.24, -0.5);
    b.box(1.2, 0.14, 2.9, 0x2a2d33, 0, 0.38, 0);
    b.box(1.2, 0.95, 0.78, 0xd23a2a, 0, 0.9, 1.05); b.box(1.12, 0.38, 0.7, 0xd23a2a, 0, 1.5, 0.98); b.box(1.04, 0.4, 0.06, 0x9fd4f0, 0, 1.17, 1.44); b.box(0.06, 0.34, 0.4, 0x9fd4f0, 0.59, 1.15, 1.12); b.box(0.06, 0.34, 0.4, 0x9fd4f0, -0.59, 1.15, 1.12);
    b.box(0.72, 0.28, 0.06, 0x2a2d33, 0, 0.76, 1.45); b.box(1.25, 0.2, 0.14, 0xb9c0c6, 0, 0.45, 1.46);
    for (const s of [-1, 1]) { b.box(0.22, 0.16, 0.08, 0xfff6b0, s * 0.47, 0.7, 1.46); b.box(0.07, 0.3, 0.1, 0x2a2d33, s * 0.7, 1.25, 1.4); for (const z of [1.05, -0.65, -1.15]) { b.cyl(0.29, 0.29, 0.22, 10, 0x1c1d22, s * 0.54, 0.29, z, 0, 0, PI / 2); b.cyl(0.13, 0.13, 0.24, 7, 0xb9c0c6, s * 0.55, 0.29, z, 0, 0, PI / 2); } }
  },
  trap(b) {
    b.cyl(0.17, 0.19, 0.06, 8, 0x8a2a1c, 0, 0.05); b.ring(0.42, 0.03, 14, 0x6d757c, 0, 0.05, 0, PI / 2); b.box(0.06, 0.04, 0.84, 0x565d64, 0, 0.04);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU + 0.2; b.cyl(0.045, 0, 0.19, 4, 0xe2e8ec, sin(a) * 0.42, 0.16, cos(a) * 0.42, -cos(a) * 0.35, 0, sin(a) * 0.35); }
    for (let i = 0; i < 4; i++) b.box(0.05, 0.03, 0.09, 0x8b949b, 0.5 + i * 0.075, 0.03, i % 2 ? 0.02 : -0.02, 0, 0.5);
  },
  // подборы: крупные, с цветным контуром
  sem(b) {
    b.box(0.46, 0.6, 0.2, 0xffc81e, 0, 0.38); b.box(0.48, 0.1, 0.22, 0xe09a10, 0, 0.7); b.box(0.48, 0.07, 0.22, 0xe09a10, 0, 0.06); b.sph(0.15, 9, 0x2a1c14, 0, 0.4, 0.1, 0, 0, 0, 1, 1, 0.35); b.slab(star(10, 0.2, 0.13), 0.04, 0xff8a1a, 0, 0, 0, 0.4, 0.105);
    b.slab(star(10, 0.2, 0.13), 0.04, 0xff8a1a, 0, 0, 0, 0.4, -0.105); b.sph(0.13, 9, 0x2a1c14, 0, 0.4, -0.1, 0, 0, 0, 1, 1, 0.35);
    for (const [x, z, r] of [[0.32, 0.12, 0.4], [-0.3, 0.16, 2], [0.2, 0.26, 1.2]]) b.sph(0.07, 6, 0x33333a, x, 0.045, z, 0, r, 0, 0.6, 0.45, 1.1);
  },
  tush(b) { b.cyl(0.28, 0.28, 0.46, 12, 0xc9a24a, 0, 0.29); b.cyl(0.285, 0.285, 0.3, 12, 0x3f7a3a, 0, 0.29); b.cyl(0.3, 0.3, 0.045, 12, 0xe4e9ec, 0, 0.06); b.cyl(0.3, 0.3, 0.045, 12, 0xe4e9ec, 0, 0.53); for (const s of [1, -1]) { b.box(0.26, 0.12, 0.04, 0xd23a2a, 0, 0.27, s * 0.275); b.box(0.1, 0.09, 0.05, 0xfff2dc, 0, 0.37, s * 0.275); } b.cyl(0.24, 0.24, 0.03, 12, 0xc9d2d8, 0.12, 0.64, -0.1, -0.7, 0, -0.5); },
  chai(b) {
    b.lathe([[0, 0], [0.2, 0], [0.2, 0.03], [0.15, 0.08], [0.21, 0.34], [0.21, 0.46], [0, 0.46]], 10, 0xc24a12, 0, 0.05); b.cyl(0.3, 0.33, 0.05, 12, 0xf2f2ea, 0, 0.03); b.ring(0.21, 0.025, 12, 0xffffff, 0, 0.5, 0, PI / 2); b.cyl(0.215, 0.215, 0.09, 10, 0xd8b03a, 0, 0.24); b.ring(0.1, 0.03, 8, 0xd8b03a, 0.29, 0.28);
    b.cyl(0.1, 0.1, 0.03, 9, 0xffe23a, 0.07, 0.53, 0.06, 0.3, 0, -0.4); for (const [x, y] of [[-0.06, 0.66], [0.03, 0.78], [-0.03, 0.9]]) b.sph(0.055, 6, 0xffffff, x, y, 0, 0, 0, 0, 1, 1.2, 1);
  },
  ref(b) {
    b.slab(disc(14, 0.42, 0.42), 0.13, 0xe0201a, 0, 0, 0, 0.5); b.slab(disc(14, 0.35, 0.35), 0.15, 0xffe14a, 0, 0, 0, 0.5);
    for (const s of [1, -1]) {
      const c = 0x8a0f0c, z = s * 0.085, X = x => x * s, B = (w, h, x, y) => b.box(w, h, 0.04, c, X(x), y, z);
      B(0.04, 0.24, -0.23, 0.5); B(0.1, 0.04, -0.18, 0.6); B(0.1, 0.04, -0.18, 0.49); B(0.04, 0.12, -0.12, 0.545); // Р
      B(0.04, 0.24, -0.045, 0.5); B(0.11, 0.04, 0.01, 0.6); B(0.09, 0.04, 0.0, 0.5); B(0.11, 0.04, 0.01, 0.4); // Е
      B(0.04, 0.26, 0.18, 0.5); B(0.18, 0.035, 0.18, 0.575); B(0.18, 0.035, 0.18, 0.455); B(0.035, 0.12, 0.105, 0.515); B(0.035, 0.12, 0.255, 0.515); // Ф
    }
    b.cyl(0.1, 0.14, 0.08, 8, 0x8a0f0c, 0, 0.04);
  },
};
const PSC = { nut: 1.25, cup: 1.15, candy: 1.2, brick: 1.15, bone: 1.15, star: 1.15, fish: 1.2, mug: 1.1, leaf: 1.35, pie: 1.15, carrot: 1.15, heel: 1.2 };
const RIM = { sem: 0xfff27a, tush: 0x7dff6a, chai: 0x6ae4ff, ref: 0xff4a3a, trap: 0xd23a2a, truck: 0x0d0a0c };
const FLOOR = { sem: 1, tush: 1, chai: 1, ref: 1, trap: 1, truck: 1 };
// userData.y: на какой высоте над землёй держать начало координат предмета
export function makeProp(proj) {
  const f = PROPS[proj] || PROPS.snow, m = mesh('p_' + proj, f, RIM[proj] && proj !== 'truck' ? (proj === 'trap' ? 0.018 : 0.03) : 0.016, RIM[proj]);
  m.name = proj;
  m.scale.setScalar(PSC[proj] || 1);
  m.userData.y = FLOOR[proj] ? 0 : 1.05;
  return m;
}

// ================= ПОРТРЕТЫ =================
let PR_ = null, prT = 0;
const PC = new Map();
const PIDLE = { speed: 0, act: 0, actMs: 0, flags: 0, moveDir: 0 };
export function portrait(i, size = 128) {
  if (!MODELS[CH[i].m]) return loadActors().then(() => portrait(i, size));
  const key = i + ':' + size;
  if (PC.has(key)) return PC.get(key);
  if (!PR_) {
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'low-power' }), s = new THREE.Scene(), c = new THREE.PerspectiveCamera(22, 1, 0.1, 60);
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.setPixelRatio(1);
    r.setClearColor(0, 0);
    s.add(new THREE.HemisphereLight(0xffffff, 0x8890a0, 2));
    const d = new THREE.DirectionalLight(0xfff0dd, 1.6);
    d.position.set(2, 3, 4);
    s.add(d);
    PR_ = { r, s, c };
  }
  clearTimeout(prT);
  const { r, s, c } = PR_, a = new Actor(i), cv = document.createElement('canvas'), vh = VH.value;
  cv.width = cv.height = size;
  r.setSize(size, size, false);
  VH.value = size;
  a.gz = 0; a.gt = 99; a.t = 1; a.ph = 0;
  a.update(0.001, PIDLE);
  a.m.geometry = a.G.g[0]; a.q.geometry = a.G.o[0];
  a.sh.visible = false;
  a.q.visible = true;
  a.o.rotation.y = a.G.d.side || a.kind === 'ale' ? 0.85 : a.w ? -0.4 : 0.3;
  s.add(a.o);
  // кадр по настоящим габаритам в этом повороте
  a.o.updateMatrixWorld(true);
  a.m.skeleton.update();
  const v = AX, P = a.G.g[0].attributes.position, n = P.count;
  const X = new Float32Array(n), Y = new Float32Array(n);
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  for (let j = 0; j < n; j += 3) { v.fromBufferAttribute(P, j); a.m.applyBoneTransform(j, v); v.applyMatrix4(a.m.matrixWorld); X[j] = v.x; Y[j] = v.y; y0 = min(y0, v.y); y1 = max(y1, v.y); }
  // мелкий значок: люди по грудь, жираф с шеей; крупный портрет целиком
  if (size <= 200 && (a.kind === 'man' || a.kind === 'ale')) y0 = y1 - (y1 - y0) * (a.k === 'ser' ? 0.66 : 0.46);
  for (let j = 0; j < n; j += 3) if (Y[j] >= y0) { x0 = min(x0, X[j]); x1 = max(x1, X[j]); }
  if (a.bed) { x0 = min(x0, -1.15); x1 = max(x1, 1.25); y0 = 0; }
  const half = max((x1 - x0) * (a.kind === 'man' && size <= 200 ? 0.85 : 1), y1 - y0) / 2 * 1.08, dist = half / Math.tan(11 * PI / 180) + 0.6;
  c.position.set((x0 + x1) / 2, (y0 + y1) / 2 + half * 0.25, dist);
  c.lookAt((x0 + x1) / 2, (y0 + y1) / 2, 0);
  portraitMode = true;
  r.render(s, c);
  portraitMode = false;
  VH.value = vh;
  cv.getContext('2d').drawImage(r.domElement, 0, 0);
  a.dispose();
  PC.set(key, cv);
  prT = setTimeout(() => { if (PR_) { PR_.r.dispose(); PR_.r.forceContextLoss(); PR_ = null; } }, 2000);
  return cv;
}
