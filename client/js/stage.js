// Сцена: платформы, предметы, тени и метки, окружение под ареной, праздник вокруг, камера, подиум.
// Все платформы рисуются за 2 вызова (тело и контур), все тени и метки за 1, гирлянды с салютом и снегом за 1.
import { makeProp, Actor } from './actors.js';
const THREE = globalThis.THREE, PI = Math.PI, sin = Math.sin, cos = Math.cos, abs = Math.abs, min = Math.min, max = Math.max, hyp = Math.hypot, exp = Math.exp;
const cl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), ease = t => t * t * (3 - 2 * t), back = t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const rgb = (c, o = [0, 0, 0]) => { if (Array.isArray(c)) return c; const n = typeof c === 'number' ? c : parseInt(hex6(c), 16); o[0] = (n >> 16 & 255) / 255; o[1] = (n >> 8 & 255) / 255; o[2] = (n & 255) / 255; return o; };
const hex6 = c => { c = String(c).replace('#', ''); if (/^[0-9a-f]{3}$/i.test(c)) c = c.replace(/./g, '$&$&'); return /^[0-9a-f]{6}$/i.test(c) ? c : 'c98a4b'; };
const H = (x, y = 0) => { const s = sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

// ================= УЗОРЫ ПОЛА: слой 64×64 = 2×2 м. r яркость (128 середина), g где цвет-акцент =================
const PAT = {
  plain: (x, y) => [(H(x >> 2, y >> 2) - .5) * .05, 0],
  planks: (x, y) => { const b = y >> 4, off = b * 23 % 64, e = y % 16, X = (x + off) % 64; return e === 0 || X === 0 ? [-.38, 0] : (X === 3 || X === 60) && (e === 4 || e === 11) ? [-.3, 0] : [(H(b, 3) - .5) * .16 + (H(b * 9 + (e >> 1), X >> 4) - .5) * .13 + (e === 1 ? .12 : 0), 0]; },
  bricks: (x, y) => { const r = y >> 4, X = (x + (r & 1) * 16) % 64, e = y % 16; return e < 2 || X % 32 < 2 ? [.02, 1] : [(H(r, X >> 5) - .5) * .22 + (e === 2 ? .14 : e === 15 ? -.12 : 0), 0]; },
  tiles: (x, y) => { const a = x % 32, b = y % 32; return a < 2 || b < 2 ? [-.22, 0] : [(H(x >> 5, y >> 5) - .5) * .08 + (a + b < 14 ? .1 : 0) + (a > 29 || b > 29 ? -.08 : 0), 0]; },
  checker: (x, y) => { const k = (x >> 5) + (y >> 5) & 1, a = x % 32, b = y % 32; return [a < 1 || b < 1 ? -.12 : a + b > 8 && a + b < 13 ? .1 : 0, k]; },
  shingle: (x, y) => { const r = y >> 4, X = (x + (r & 1) * 8) % 16 - 8, e = y % 16, d = X * X / 9 + e; return d > 14.5 ? [-.4, 0] : [(H(r, (x + (r & 1) * 8) >> 4) - .5) * .2 + (14 - e) * .012 + (d > 12.4 ? .14 : 0), 0]; },
  ice: (x, y) => { const d = (x + y) % 64, n = H(x >> 3, y >> 3); return [(n - .5) * .07 + (d > 20 && d < 27 || d > 30 && d < 33 ? .22 : 0) + (abs((x * 3 + y) % 64 - 32 - (y % 9)) < 1 && y < 40 ? .25 : 0), 0]; },
  metal: (x, y) => { const a = x % 64, b = y % 64; if (a < 2 || b < 2) return [-.35, 0]; if ((a < 9 && a > 4 || a > 56 && a < 61) && (b < 9 && b > 4 || b > 56 && b < 61)) return [.3, 0]; const X = x % 16, Y = y % 16, k = (x >> 4) + (y >> 4) & 1, d = k ? abs(X - Y) : abs(15 - X - Y); return [d < 2 && X > 2 && X < 13 ? .2 : (H(x >> 4, 1) - .5) * .05, 0]; },
  grass: (x, y) => { const n = H(x >> 1, y >> 2), f = H(x >> 2, (y >> 2) + 50); return f > .988 ? [.3, 1] : [n > .84 ? .2 : n < .16 ? -.17 : (H(x >> 4, y >> 4) - .5) * .1, 0]; },
  snow: (x, y) => { const n = H(x >> 1, y >> 1); return [n > .97 ? .16 : n < .06 ? -.07 : (H(x >> 4, y >> 3) - .5) * .05, 0]; },
  carpet: (x, y) => { const X = abs(x % 32 - 15.5), Y = abs(y % 32 - 15.5), d = X + Y; return [((x + y) & 1) * .07 - .03, d < 4 || d > 9 && d < 12 || (X < 2 && Y > 12) || (Y < 2 && X > 12) || (x % 64 < 3 || y % 64 < 3) ? 1 : 0]; },
  road: (x, y) => { const n = H(x >> 1, y >> 1); return x > 28 && x < 36 && y % 64 > 12 && y % 64 < 48 ? [.05, 1] : [n > .9 ? .2 : n < .12 ? -.16 : 0, 0]; },
  dirt: (x, y) => { const n = H(x >> 2, y >> 2); return [n > .92 ? .25 : n < .15 ? -.2 : (H(x >> 4, y >> 4) - .5) * .12, 0]; },
  stripes: (x, y) => [0, (x + y) % 32 < 16 ? 1 : 0],
  dots: (x, y) => { const X = x % 32 - 15.5, Y = y % 32 - 15.5; return [0, X * X + Y * Y < 64 ? 1 : 0]; },
  waves: (x, y) => { const d = (y + Math.round(sin(x / 64 * 4 * PI) * 3) + 64) % 16; return [d < 3 ? .25 : d < 5 ? -.12 : 0, 0]; },
  grate: (x, y) => [x % 8 < 2 || y % 8 < 2 ? .15 : -.45, 0],
  crack: (x, y) => { const a = Math.atan2(y - 31.5, x - 31.5), r = hyp(x - 31.5, y - 31.5), s = (a / PI / 2 + .5) * 7, i = Math.floor(s), f = abs(s - i - .5 + (H(i, r >> 2) - .5) * .4); return [f < .7 / (r + 3) * 1.6 && r < 34 ? -1 : 0, 0]; },
};
PAT.wood = PAT.planks; PAT.brick = PAT.bricks; PAT.tile = PAT.tiles; PAT.roof = PAT.shingle; PAT.hazard = PAT.stripes; PAT.check = PAT.checker; PAT.asphalt = PAT.road; PAT.sand = PAT.dirt; PAT.stripe = PAT.stripes;
PAT.crate = (x, y) => { const a = min(x, 63 - x), b = min(y, 63 - y), e = min(a, b); return e < 9 ? [e === 8 ? -.35 : e < 1 ? -.3 : .1, 0] : abs(x - y) < 6 ? [abs(x - y) === 5 ? -.35 : .1, 0] : [(y % 14 < 1 ? -.3 : -.12) + (H(x >> 3, y) - .5) * .08, 0]; };
const PN = Object.keys(PAT), PI_ = Object.fromEntries(PN.map((k, i) => [k, i]));
// top верх, side бок, acc акцент узора, cap кромка сверху по боку: 0 нет, 1 ровная, 2 подтёками
const ST = {
  wood: { top: '#e8a557', side: '#b9713a', acc: '#8a4c22', pattern: 'planks', cap: 1 },
  roof: { top: '#f0604a', side: '#c98d5c', acc: '#ffd9a0', pattern: 'shingle', sp: 'planks', cap: 1 },
  ice: { top: '#b4ecff', side: '#6cc3f2', acc: '#ffffff', pattern: 'ice', cap: 2 },
  metal: { top: '#b7c6da', side: '#7488a6', acc: '#ffcf3a', pattern: 'metal', cap: 1 },
  tile: { top: '#fff3dc', side: '#5bbfc4', acc: '#5bbfc4', pattern: 'tiles', cap: 1 },
  grass: { top: '#7fdc4c', side: '#b0713c', acc: '#fff2a0', pattern: 'grass', sp: 'dirt', cap: 2 },
  snow: { top: '#ffffff', side: '#7fa8dc', acc: '#d8ecff', pattern: 'snow', sp: 'ice', cap: 2 },
  carpet: { top: '#e23b55', side: '#a81f45', acc: '#ffcf5a', pattern: 'carpet', cap: 1 },
  brick: { top: '#f08a58', side: '#d9663f', acc: '#ffdcb8', pattern: 'bricks', cap: 1 },
  road: { top: '#71799a', side: '#4c5170', acc: '#ffe14a', pattern: 'road', sp: 'dirt', cap: 1 },
  bounce: { top: '#3a7bff', side: '#ffd23a', acc: '#ffffff', pattern: 'plain', cap: 1 },
  stone: { top: '#c3bfd6', side: '#8b84a8', acc: '#e8e4f4', pattern: 'bricks', cap: 1 },
  sand: { top: '#ffdf8a', side: '#dba552', acc: '#fff', pattern: 'dirt', cap: 2 },
  cake: { top: '#ff9fce', side: '#ffe0a8', acc: '#fff', pattern: 'dots', sp: 'plain', cap: 2 },
  gold: { top: '#ffd83a', side: '#e59a1c', acc: '#fff6c0', pattern: 'tiles', cap: 1 },
  hazard: { top: '#ffd23a', side: '#c98a1c', acc: '#33303e', pattern: 'stripes', cap: 0 },
  check: { top: '#ffffff', side: '#7a6cf0', acc: '#8f7dff', pattern: 'checker', sp: 'plain', cap: 1 },
  plain: { top: '#8fd0ff', side: '#4c8be0', acc: '#fff', pattern: 'plain', cap: 1 },
  lava: { top: '#ff7a2a', side: '#c22a1c', acc: '#ffe14a', pattern: 'waves', cap: 2 },
};

// ================= СБОРКА СЕТОК С ЦВЕТОМ В ВЕРШИНАХ =================
class Kit {
  constructor(ol = 0, oc = 0x1a0f22) { this.p = []; this.n = []; this.c = []; this.ol = ol; this.oc = oc; }
  tri(T, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { // T плоский список вершин
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)), V = T.map(q => new THREE.Vector3(...q).applyMatrix4(m)), a = new THREE.Vector3(), b = new THREE.Vector3(), c = rgb(col), S = {}, k = v => `${v.x * 999 | 0},${v.y * 999 | 0},${v.z * 999 | 0}`, N = [];
    for (let i = 0; i < V.length; i += 3) { const n = a.copy(V[i + 1]).sub(V[i]).cross(b.copy(V[i + 2]).sub(V[i])).clone(); if (n.length() < 1e-8) { N.push(null); continue; } n.normalize(); N.push(n); for (let j = 0; j < 3; j++) { const v = V[i + j]; this.p.push(v.x + x, v.y + y, v.z + z); this.n.push(n.x, n.y, n.z); this.c.push(...c); (S[k(v)] ||= new THREE.Vector3()).add(n); } }
    if (this.ol) { const o = rgb(this.oc); for (const q in S) S[q].normalize().multiplyScalar(this.ol); for (let i = 0; i < V.length; i += 3) if (N[i / 3]) for (const j of [0, 2, 1]) { const v = V[i + j], s = S[k(v)]; this.p.push(v.x + s.x + x, v.y + s.y + y, v.z + s.z + z); this.n.push(0, 1, 0); this.c.push(...o); } }
    return this;
  }
  box(w, h, d, col, ...a) { const T = [], X = w / 2, Y = h / 2, Z = d / 2, q = (...L) => { const v = L.map(([x, y, z]) => [x * X, y * Y, z * Z]); T.push(v[0], v[1], v[2], v[0], v[2], v[3]); };
    q([-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]); q([1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]); q([1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]); q([-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]); q([-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]); q([-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]); return this.tri(T, col, ...a); }
  lathe(P, n, col, ...a) { const T = [], v = (r, y, i) => [sin(i / n * PI * 2) * r, y, cos(i / n * PI * 2) * r]; for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < n; i++) { const A = v(...P[j], i), B = v(...P[j], i + 1), C = v(...P[j + 1], i + 1), D = v(...P[j + 1], i); if (P[j][0]) T.push(A, B, C); if (P[j + 1][0]) T.push(A, C, D); } return this.tri(T, col, ...a); }
  sph(r, n, col, x = 0, y = 0, z = 0, sy = 1) { const P = [], m = max(3, n >> 1); for (let i = 0; i <= m; i++) P.push([i === 0 || i === m ? 0 : sin(i / m * PI) * r, -cos(i / m * PI) * r * sy]); return this.lathe(P, n, col, x, y, z); }
  geo() { const g = new THREE.BufferGeometry(); for (const [n, a] of [['position', this.p], ['normal', this.n], ['color', this.c]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3)); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
}
const KMAT = () => new THREE.MeshLambertMaterial({ vertexColors: true });
const OWN = { // запасной вид частых предметов
  tomato(b) { b.sph(.3, 10, 0xf02818, 0, .27, 0, .88); b.sph(.09, 5, 0xff8a70, -.12, .4, .16); for (let i = 0; i < 5; i++) b.box(.07, .04, .2, 0x3fae3a, sin(i * 1.257) * .1, .53, cos(i * 1.257) * .1, .25, i * 1.257, 0); b.box(.05, .14, .05, 0x2f8a2c, 0, .6); },
  crate(b) { b.box(.9, .9, .9, 0xe0a050, 0, .45); for (const s of [-1, 1]) for (const t of [-1, 1]) { b.box(.16, .96, .16, 0xa8632c, s * .4, .45, t * .4); b.box(.96, .14, .16, 0xc07a3a, 0, .45 + s * .4, t * .41); b.box(.16, .14, .96, 0xc07a3a, t * .41, .45 + s * .4); } },
  barrel(b) { b.lathe([[0, 0], [.34, 0], [.42, .5], [.34, 1], [0, 1]], 12, 0xd8542c); b.lathe([[.4, .2], [.42, .3], [.4, .3]], 12, 0x4a5068); b.lathe([[.41, .68], [.42, .78], [.39, .78]], 12, 0x4a5068); },
  bomb(b) { b.sph(.42, 12, 0x3a3650, 0, .42); b.sph(.12, 5, 0x8f8ab8, -.16, .6, .24); b.lathe([[0, 0], [.13, 0], [.13, .12], [0, .12]], 8, 0x9aa0b8, 0, .8); b.box(.05, .22, .05, 0xe8c890, .03, .98, 0, 0, 0, -.35); b.sph(.09, 6, 0xffb02a, .08, 1.1); },
  ball(b) { b.sph(.45, 12, 0xffffff, 0, .45); for (let i = 0; i < 6; i++) { const a = i * 2.4, y = -.7 + i * .28, r = Math.sqrt(1 - y * y); b.sph(.14, 6, i & 1 ? 0xff4a5a : 0x3a7bff, sin(a) * r * .36, .45 + y * .36, cos(a) * r * .36); } },
  coin(b) { b.lathe([[0, -.05], [.32, -.05], [.32, .05], [0, .05]], 14, 0xffd23a, 0, .4, 0, PI / 2); b.box(.1, .32, .13, 0xfff2a0, 0, .4); },
};
Object.assign(OWN, { box: OWN.crate, yashik: OWN.crate });
const OLD = new Set('candy cup micro snow chak bottle star heel pie brick gift shroom leaf dumpling mug pine mud bone fish cheese nut carrot truck trap sem tush chai ref'.split(' '));
const BIGP = { truck: 1, trap: 1.25, sem: 1.1, tush: 1.1, chai: 1.1, ref: 1.1, micro: 1.25 };

// ================= ИСТОРИЯ ПОЛОЖЕНИЙ: сглаживание между снимками =================
class Hist {
  constructor() { this.a = new Float64Array(40); this.n = 0; }
  push(t, x, y, z, w = 0) {
    const a = this.a; if (this.n) { const l = (this.n - 1) * 5, dt = t - a[l]; if (dt <= 1e-4) { a[l + 1] = x; a[l + 2] = y; a[l + 3] = z; a[l + 4] = w; return; } if (dt > .2) this._p(t - .067, a[l + 1], a[l + 2], a[l + 3], a[l + 4]); if (hyp(x - a[l + 1], y - a[l + 2], z - a[l + 3]) > 7) this.n = 0; }
    this._p(t, x, y, z, w);
  }
  _p(t, x, y, z, w) { const a = this.a; if (this.n === 8) { a.copyWithin(0, 5); this.n = 7; } const l = this.n++ * 5; a[l] = t; a[l + 1] = x; a[l + 2] = y; a[l + 3] = z; a[l + 4] = w; }
  at(t, o) { // пишет в o.x o.y o.z o.yaw
    const a = this.a, n = this.n; if (!n) return; let i = n - 1; while (i > 0 && a[i * 5] > t) i--;
    let k = 0, l = i * 5, m = l; if (a[l] < t && i < n - 1) { m = l + 5; k = (t - a[l]) / (a[m] - a[l]); } else if (i === n - 1 && n > 1 && t > a[l]) { const d = a[l] - a[l - 5]; if (d < .2) { m = l; l -= 5; k = 1 + min(.12, t - a[m]) / d; } }
    o.x = a[l + 1] + (a[m + 1] - a[l + 1]) * k; o.y = a[l + 2] + (a[m + 2] - a[l + 2]) * k; o.z = a[l + 3] + (a[m + 3] - a[l + 3]) * k; const d = a[m + 4] - a[l + 4]; o.yaw = a[l + 4] + Math.atan2(sin(d), cos(d)) * min(1, k);
  }
}

// ================= ОКРУЖЕНИЯ =================
// k вид низа для шейдера, a b c три цвета, sky верх и горизонт, fog во что уходят низы, y высота низа, snow летит ли снег
const ENV = {
  city: { k: 0, a: '#2c2560', b: '#ffb84a', c: '#5fe0ff', sky: ['#20155c', '#7a46c8'], fog: '#4a2f9a', y: -34, snow: 1, night: 1, hem: ['#fff6ff', '#a78fe0'] },
  water: { k: 1, a: '#1fa8e6', b: '#46d4f4', c: '#eaffff', sky: ['#38a0ff', '#bdf0ff'], fog: '#2aa6e4', y: -9.4, hem: ['#ffffff', '#9fd8f4'] },
  clouds: { k: 2, a: '#6f8cff', b: '#ffc4e4', c: '#ffffff', sky: ['#5a7cff', '#ffd0e8'], fog: '#b9b4ff', y: -12, hem: ['#ffffff', '#d8c4f8'] },
  soup: { k: 3, a: '#f0701c', b: '#ff9a34', c: '#ffd76a', sky: ['#7a2f8c', '#ffb060'], fog: '#e0601c', y: -9.4, hem: ['#fff8ec', '#f0b088'] },
  lava: { k: 4, a: '#c81e14', b: '#ff6a1a', c: '#ffe14a', sky: ['#3a1050', '#ff6a3a'], fog: '#a81e2a', y: -9.4, night: 1, hem: ['#fff4ea', '#f09a80'] },
  snow: { k: 5, a: '#a9ccff', b: '#d6e8ff', c: '#ffffff', sky: ['#4a6cf0', '#cfe4ff'], fog: '#a4c4ff', y: -12, snow: 1, hem: ['#ffffff', '#bcd2ff'] },
};
const WORDS_ENV = [[/суп|салат|солянк|чейнятин|хавал|угощен/i, 'soup'], [/насос|ванна|лодк|пират|вод|тунц|шпрот|селед|уплыв/i, 'water'], [/снег|ветер|замерз|мороз/i, 'snow'], [/жара|шашл|кост|вкус смерти/i, 'lava'], [/гараж|такси|фур|город|кабин|фсб|тряск/i, 'city'], [/конфет|шар|птиц|утро/i, 'clouds']];

const COMMON = 'uniform float uT;uniform sampler2D tN;float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.55);}';
const GROUND = `varying vec3 vW;uniform vec3 uA,uB,uC,uF,uCam;uniform float uK,uH;${COMMON}
void main(){vec2 p=vW.xz;vec3 c;float D=length(vW-uCam);
if(uK<.5){vec2 q=p/9.,g=fract(q),i=floor(q);c=mix(uA,uA*1.5,texture2D(tN,p*.01).r);float rx=step(g.x,.24),rz=step(g.y,.24);if(rx+rz>.5){c=vec3(.20,.17,.38);
 float L=step(.46,fract(g.x/.24))*step(fract(g.x/.24),.54)*rx*(1.-rz)*step(.5,fract(p.y*.4))+step(.46,fract(g.y/.24))*step(fract(g.y/.24),.54)*rz*(1.-rx)*step(.5,fract(p.x*.4));c+=L*.35;
 if(rx>.5&&rz<.5){float s=g.x<.12?1.:-1.,l=i.x*2.+step(.12,g.x),u=p.y*.16+s*uT*(.5+.5*h2(vec2(l,2.))),b=h2(vec2(floor(u),l));float m=smoothstep(.16,.0,length(vec2((fract(g.x/.12)-.5)*.5,(fract(u)-.5)*2.6)));if(b>.35)c+=m*(s>0.?vec3(1.,.9,.6):vec3(1.,.2,.15))*1.6;}
 if(rz>.5&&rx<.5){float s=g.y<.12?1.:-1.,l=i.y*2.+step(.12,g.y),u=p.x*.16+s*uT*(.5+.5*h2(vec2(l,7.))),b=h2(vec2(floor(u),l+9.));float m=smoothstep(.16,.0,length(vec2((fract(g.y/.12)-.5)*.5,(fract(u)-.5)*2.6)));if(b>.35)c+=m*(s>0.?vec3(1.,.9,.6):vec3(1.,.2,.15))*1.6;}}
 else{float n=h2(i);c=mix(c,n>.75?vec3(.25,.6,.45):n>.5?vec3(.55,.5,.85):c,.6);vec2 e=fract(p/1.5)-.5;c+=step(.93,h2(floor(p/1.5)))*smoothstep(.4,.0,length(e))*uB*1.1;}
 float m=texture2D(tN,p*.012+uT*.004).g;c=mix(c,uF,smoothstep(.62,.8,m)*.35);}
else if(uK<1.5){float n=texture2D(tN,p*.028+vec2(uT*.012,uT*.008)).r,m=texture2D(tN,p*.034-vec2(uT*.010,-uT*.013)).g,w=abs(n-m);c=mix(uA,uB,smoothstep(.2,.8,texture2D(tN,p*.009).b));c=mix(c,uC,step(w,.022)*.75+step(w,.05)*.25);float s=step(.985,h2(floor(p*2.)+floor(uT*2.)));c+=s*.4;}
else if(uK<2.5){vec2 q=p*.011+vec2(uT*.006,uT*.002);float n=texture2D(tN,q).r*.65+texture2D(tN,q*2.7+.3).g*.35,m=texture2D(tN,q+vec2(-.012,-.02)).r*.65+texture2D(tN,(q+vec2(-.012,-.02))*2.7+.3).g*.35;c=mix(uA,uA*1.15+.05,texture2D(tN,p*.004).b);float e=smoothstep(.47,.49,n);vec3 cl=mix(uB,uC,smoothstep(-.03,.05,n-m+.02));c=mix(c,cl,e);c=mix(c,uC,smoothstep(.62,.64,n)*.8);}
else if(uK<4.5){float n=texture2D(tN,p*.022+vec2(uT*.01,-uT*.006)).r,m=texture2D(tN,p*.03-vec2(uT*.012,uT*.008)).g;c=mix(uA,uB,smoothstep(.35,.65,n));c=mix(c,uC,uK<3.5?step(.66,m)*.55:step(abs(n-m),.05)*.9);
 vec2 q=p/6.4+vec2(uT*.02,sin(uT*.3)*.1),i=floor(q),f=fract(q)-.5;float r=h2(i);f-=vec2(h2(i+3.)-.5,h2(i+5.)-.5)*.4;f+=vec2(sin(uT+r*9.),cos(uT*.8+r*7.))*.02;float d=length(f);
 c=mix(c,uK<3.5?uB:uA,uK<3.5?.15:.3);if(uK<3.5){if(r>.72){c=mix(c,vec3(.6,.2,.05),step(d,.27)*.35);c=mix(c,vec3(1.,.55,.1),step(d,.24));c=mix(c,vec3(1.,.72,.25),step(d,.19));c=mix(c,vec3(1.,.5,.05),step(d,.07));}else if(r>.5){vec2 a=abs(f);d=max(a.x,a.y);c=mix(c,vec3(1.,.93,.65),step(d,.17));c=mix(c,vec3(1.,.98,.82),step(d,.13));}else if(r>.36){c=mix(c,vec3(.3,.65,.2),step(abs(f.x+f.y*.4),.03)*step(abs(f.y),.26)+step(abs(fract(f.y*9.)-.5),.2)*step(abs(f.x),.14)*step(abs(f.y),.22)*.8);}else if(r<.12){c=mix(c,vec3(1.,.98,.9),step(d,.23));c=mix(c,vec3(1.,.78,.15),step(d,.12));}
  vec2 b=fract(p*.55+vec2(0.,uT*.03))-.5;float o=length(b);c=mix(c,uC,step(o,.2)*step(.13,o)*step(.7,h2(floor(p*.55+vec2(0.,uT*.03))))*.8);}
 else c=mix(c,vec3(.42,.08,.12),step(.72,r)*step(d+texture2D(tN,p*.08).r*.25,.42));}
else{float n=texture2D(tN,p*.02).r;c=mix(uB,uC,smoothstep(.45,.5,n));c=mix(c,uA,smoothstep(.36,.34,n)*.7);c+=step(.99,h2(floor(p*3.)))*.15;}
c=mix(c,uF,smoothstep(uH*.28,uK>2.5&&uK<4.5?uH*.62:uH,D)*.94);gl_FragColor=vec4(c,1.);}`;

function noiseTex() { // три независимых бесшовных шума в одном изображении 256²
  const N = 256, d = new Uint8Array(N * N * 4), lat = (x, y, p, s) => H((x % p + p) % p + s * 57, (y % p + p) % p + s * 13);
  for (let ch = 0; ch < 3; ch++) { const f = new Float32Array(N * N); let lo = 9, hi = -9;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = 0, a = .5; for (let o = 0, p = 5; o < 4; o++, p *= 2, a *= .5) { const X = x / N * p, Y = y / N * p, i = X | 0, j = Y | 0, u = ease(X - i), w = ease(Y - j), s = ch * 5 + o; v += a * ((lat(i, j, p, s) * (1 - u) + lat(i + 1, j, p, s) * u) * (1 - w) + (lat(i, j + 1, p, s) * (1 - u) + lat(i + 1, j + 1, p, s) * u) * w); } f[y * N + x] = v; lo = min(lo, v); hi = max(hi, v); }
    for (let i = 0; i < N * N; i++) d[i * 4 + ch] = (f[i] - lo) / (hi - lo) * 255; }
  for (let i = 0; i < N * N; i++) d[i * 4 + 3] = 255;
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
function patTex() {
  const n = PN.length, d = new Uint8Array(64 * 64 * 4 * n); let o = 0;
  for (const k of PN) for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const [a, b] = PAT[k](x, y); d[o++] = cl(a * .5 + .5) * 255; d[o++] = b * 255; d[o++] = 0; d[o++] = 255; }
  const t = new THREE.DataArrayTexture(d, 64, 64, n); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
// куб с фаской: position = угол (±1), normal = сдвиг от угла
function slabGeo(hi) {
  const K = hi ? [1, .42, 0, 0, .42, 1] : [1, 0, 0, 1], n = K.length, G = K.map((o, i) => [i < n / 2 ? -1 : 1, (i < n / 2 ? -1 : 1) * o]), P = [], N = [], I = [];
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) { const b = P.length / 3, u = (ax + 1) % 3, v = (ax + 2) % 3;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const c = [0, 0, 0], o = [0, 0, 0]; c[ax] = s; o[ax] = s; c[u] = G[i][0]; o[u] = G[i][1]; c[v] = G[j][0]; o[v] = G[j][1]; const l = hyp(...o); P.push(...c); N.push(o[0] / l, o[1] / l, o[2] / l); }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = b + j * n + i, q = [a, a + 1, a + n + 1, a, a + n + 1, a + n]; I.push(...(s > 0 ? q : [q[0], q[2], q[1], q[3], q[5], q[4]])); } }
  return { P, N, I };
}
const PV = `attribute vec4 iP,iH,iA;uniform vec2 uPx;varying vec3 vL,vN;varying vec4 vH;varying float vY;
vec3 place(vec3 l,out vec3 n){float a=iA.y,s=sin(a),c=cos(a),S=sin(iP.w),C=cos(iP.w);n=normal;n=vec3(n.x*c-n.y*s,n.x*s+n.y*c,n.z);n=vec3(n.x*C+n.z*S,n.y,n.z*C-n.x*S);l=vec3(l.x*c-l.y*s,l.x*s+l.y*c,l.z);return vec3(l.x*C+l.z*S,l.y,l.z*C-l.x*S)+iP.xyz;}`;

const FONT = '"Press Start 2P",Pix,"Arial Black",system-ui,sans-serif';
const BB0 = ['пошла возня', 'кажется началось', 'причина тряски', 'Накидайте реакций🔥', 'страха нет', 'о как', 'Ура я живой', 'Терпим дальше', 'Держим кулаки.', 'Наконец-то снег', 'весь сброд арчи чата собрался', 'Туннель работает'];

export class Stage {
  /** quality 0 слабый телефон, 1 обычный, 2 ПК */
  constructor(scene, cam, { quality = 1, fx = null } = {}) {
    this.scene = scene; this.cam = cam; this.q = quality; this.fx = fx; this.view = {}; this.c = null; this.info = {}; this.clock = 0; this.lastT = null; this.sh = 0; this.crId = 0; this.win = null; this.bb = BB0.slice(); this.bi = 0; this.bt = 0; this.pod = null; this.group = new THREE.Group(); scene.add(this.group);
    this.P = new Map(); this.O = new Map(); this.I = new Map(); this.uT = { value: 0 }; this.dt = 0; this.tmp = { x: 0, y: 0, z: 0, yaw: 0 }; this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(); this.S = new THREE.Vector3(); this.V = new THREE.Vector3();
    cam.fov = 40; cam.near = .5; cam.far = 260; cam.updateProjectionMatrix();
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xb0a8e0, 2.95); this.sun = new THREE.DirectionalLight(0xfff2d8, 1.75); this.sun.position.set(5, 11, 8); scene.add(this.hemi, this.sun);
    Actor.shadow = false; // тени рисуем сами, на высоте пола
    this.C = { x: 0, y: 0, z: 0, d: 30, p: .74, yw: 0, vx: 0, vz: 0, vd: 0, ax: 0, az: 0, set: 0 }; this.B = { x0: -8, x1: 8, z0: -8, z1: 8, y: 0 }; this.fit = {}; this.it = 9; this.phase = '';
    this.W = () => (typeof innerWidth === 'number' ? innerWidth : 1280); this.Hh = () => (typeof innerHeight === 'number' ? innerHeight : 720);
    this._plats(); this._marks(); this._env(); this._decor(); this._crown(); this.setEnv('city');
  }
  async init(onProgress) { try { await Promise.race([document.fonts?.load?.('20px "Press Start 2P"', 'ЛЕСlatin'), new Promise(r => setTimeout(r, 1500))]); } catch { /* без шрифта тоже можно */ } this._bb(0); this._bb(1); this._bb(2); onProgress?.(1); }

  // ================= ПЛАТФОРМЫ =================
  _plats() {
    this.cap = 420; const n = this.cap, mk = (hi, attrs) => { const s = slabGeo(hi), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(s.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(s.N, 3)); g.setIndex(s.I); for (const k in attrs) g.setAttribute(k, attrs[k]); g.instanceCount = 0; return g; };
    const A = {}; for (const k of ['iP', 'iH', 'iA', 'iT', 'iS', 'iC']) { A[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); A[k].usage = THREE.DynamicDrawUsage; }
    this.pA = A; this.tP = patTex(); this.uFog = { value: new THREE.Vector4(.3, .2, .6, -10) }; this.uTint = { value: new THREE.Vector3(1, 1, 1) };
    const body = this.pg = mk(this.q > 0, A), line = this.lg = mk(false, { iP: A.iP, iH: A.iH, iA: A.iA, iS: A.iS }), u = { tP: { value: this.tP }, uT: this.uT, uFog: this.uFog, uTint: this.uTint, uPx: { value: new THREE.Vector2(.004, 0) } }; this.uPx = u.uPx;
    this.pm = new THREE.Mesh(body, new THREE.ShaderMaterial({ uniforms: u, vertexShader: PV + `attribute vec4 iT,iS,iC;varying vec4 vT,vS,vC,vA;
      void main(){vec3 h=iH.xyz*iA.x;float r=min(.17,min(h.x,min(h.y,h.z))*.8);vL=position*(h-r)+normal*r;vH=vec4(h,iH.w);vT=iT;vS=iS;vC=iC;vA=iA;vec3 n;vec3 w=place(vL,n);vN=normal;vY=w.y;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: `uniform highp sampler2DArray tP;uniform float uT;uniform vec4 uFog;uniform vec3 uTint;varying vec3 vL,vN;varying vec4 vH,vT,vS,vC,vA;varying float vY;
      void main(){float fl=floor(vC.w/8.+.001),cap=mod(vC.w,8.);if(mod(fl,2.)>.5&&mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.)>.5)discard;
      vec3 N=normalize(vN),aN=abs(N),c;float up=vH.y-vL.y;bool top=N.y>.55;
      if(top){vec2 q=vL.xz+vH.xz;vec4 t=texture(tP,vec3(q*.5,vT.w));c=mix(vT.rgb,vC.rgb,t.g)*(t.r*2.);
        if(fl>1.5){vec2 u=vL.xz/vH.xz;float d=max(abs(u.x),abs(u.y)),e=length(u);c=d>.84?vS.rgb:mix(vT.rgb,vC.rgb,step(.5,fract(e*2.2-uT*.9))*.65);}
        float e=min(vH.x-abs(vL.x),vH.z-abs(vL.z));c=mix(c,c*1.18+.07,step(e,.16));c*=1.-.14*step(e,.24)*step(.16,e);}
      else{vec2 q=aN.x>aN.z?vec2(vL.z+vH.z,up):vec2(vL.x+vH.x,up);vec4 t=texture(tP,vec3(q*.5,vS.w));c=mix(vS.rgb,mix(vS.rgb,vC.rgb,.5),t.g)*(t.r*2.);
        float w=.17+(cap>1.5?.09*(.6+sin(floor(q.x*16.)*.55)+.7*sin(floor(q.x*16.)*1.31)):0.);if(cap>.5&&up<w)c=vT.rgb*.93;else if(cap>.5&&up<w+.07)c*=.66;
        c*=aN.x>aN.z?.80:.95;c*=mix(1.,.58,clamp((up-.3)/2.6,0.,1.));}
      if(N.y<-.3)c*=.55;float bev=1.-max(aN.x,max(aN.y,aN.z));c+=bev*step(0.,N.y)*.45;c*=uTint;
      if(vA.z>0.){vec2 q=vL.xz/max(vH.x,vH.z)*.5+.5;if(top)c*=1.-.75*step(texture(tP,vec3(q,${PI_.crack}.)).r,.2);c=mix(c,vec3(1.,.28,.16),vA.z*(.28+.2*sin(uT*17.)));}
      c=mix(c,vec3(1.),vA.w);c=mix(c,uFog.rgb,smoothstep(-1.5,uFog.w,vY)*.8);gl_FragColor=vec4(c,1.);}` }));
    this.lm = new THREE.Mesh(line, new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, vertexShader: PV + `attribute vec4 iS;varying vec3 vK;
      void main(){vec3 h=iH.xyz*iA.x;float r=min(.17,min(h.x,min(h.y,h.z))*.8);vec3 n,l=position*(h-r)+normal*r;vec3 w=place(l,n);vec4 m=viewMatrix*vec4(w,1.);float o=clamp(-m.z*uPx.x*1.7,.02,.09);w+=n*o;vK=iS.rgb*.22;vY=w.y;vL=l;vN=n;vH=iH;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: `uniform vec4 uFog;varying vec3 vK;varying float vY;void main(){gl_FragColor=vec4(mix(vK+vec3(.03,.01,.07),uFog.rgb,smoothstep(-1.5,uFog.w,vY)*.8),1.);}` }));
    for (const m of [this.pm, this.lm]) { m.frustumCulled = false; m.renderOrder = -2; this.scene.add(m); }
  }
  _style(b) { const v = this.view.styles?.[b.st], s = v ? { ...ST.plain, acc: '#ffffff', ...v } : ST[b.st] || ST[b.st === 'dirt' ? 'grass' : 'wood']; return b.bounce && !v ? { ...ST.bounce, ...(b.col ? {} : 0) } : s; }
  /** добавить или изменить платформы: список из msg.pl и события pl */
  plats(list, T) {
    for (const b of list || []) {
      let e = this.P.get(b.id); const now = this.lastT ?? this.clock;
      if (!e) { e = { id: b.id, h: new Hist(), an: b.on === false ? -1 : 0, at: 0, dl: 0, fv: 0, fy: 0, tl: 0, sq: 0, moved: false, x: b.x, y: b.y, z: b.z, yaw: 0, cx: b.x, cy: b.y, cz: b.z, on: b.on }; e.h.push(now, b.x, b.y, b.z); this.P.set(b.id, e); this.fitKey = ''; }
      else { const on = b.on !== false; if (e.on !== false && !on) { e.an = 2; e.at = 0; e.fv = 1; e.fy = 0; e.tl = (H(b.id) - .5) * 1.6; } else if (e.on === false && on) { e.an = 1; e.at = 0; e.dl = 0; e.fy = 0; e.h.n = 0; } if (!e.moved || !e.h.n) { if (e.h.n && hyp(b.x - e.x, b.y - e.y, b.z - e.z) > .02 && T === undefined && this.lastT !== null) e.h.push(this.lastT, b.x, b.y, b.z); else { e.h.n = 0; e.h.push(now, b.x, b.y, b.z); } } else if (on) e.h.push(T ?? now, b.x, b.y, b.z); }
      e.on = b.on !== false; e.hw = b.hw; e.hh = b.hh; e.hd = b.hd; e.st = b.st; e.wob = b.wob; e.col = b.col; e.wall = b.wall; e.ghost = b.ghost; e.bounce = b.bounce; e.hide = !!this.view.styles?.[b.st]?.hide; e.ry = b.ry || 0;
      const s = this._style(b), top = rgb(b.col ?? s.top), side = b.col !== undefined && b.col !== null ? top.map((v, i) => v * [.62, .58, .72][i]) : rgb(s.side || s.top), acc = b.col !== undefined && b.col !== null ? top.map(v => v * .55 + .45) : rgb(s.acc || s.accent || '#ffffff');
      e.T = [...top, PI_[s.pattern] ?? PI_[b.st] ?? 0]; e.Sd = [...side, PI_[s.sp || s.pattern] ?? 0]; e.Ac = [...acc, (s.cap ?? 1) + 8 * ((b.ghost ? 1 : 0) + (b.bounce ? 2 : 0))];
    }
    this.dirty = true;
  }
  /** mv из снимка: [[id,x,y,z]...], T секунды сервера этого снимка */
  move(mv, T = this.clock) { this.lastT = T; for (const m of mv || []) { const e = this.P.get(m[0]); if (e) { e.moved = true; e.h.push(T, m[1], m[2], m[3]); } } }
  /** запись платформы: x,y,z центр НА ЭКРАНЕ, hw,hh,hd,on; null если нет */
  plat(id) { return this.P.get(id) || null; }
  y(id) { const b = this.P.get(id); return b ? b.y + b.hh : 0; }
  /** высота пола на экране под точкой или null */
  floor(x, z, y = 1e9) { if (this.pod) { for (const p of this.pod.a) if (abs(x - p.x) < 1.2 && abs(z) < 1.1 && y > p.h - .4) return p.h; return x * x + z * z < 46 ? 0 : null; } let t = null; for (const b of this.P.values()) if (b.on && !b.ghost && abs(x - b.x) <= b.hw + .1 && abs(z - b.z) <= b.hd + .1) { const k = b.y + b.hh; if (k <= y + .45 && (t === null || k > t)) t = k; } return t; }
  bounced(id) { const e = this.P.get(id); if (e) e.sq = 1; }
  _platStep(dt, T) {
    const A = this.pA, P = A.iP.array, h = A.iH.array, a = A.iA.array; let n = 0; const st = this.dirty; this.hid ||= 0; let hid = 0; if (this.pod) { this.pm.visible = this.lm.visible = false; return; } this.pm.visible = this.lm.visible = true;
    for (const e of this.P.values()) {
      e.h.at(T, e); let s = 1, x = e.x, y = e.y, z = e.z, tl = 0, warn = 0, fl = 0; e.at += dt;
      if (e.an === 0) { const t = (e.at - e.dl) / .45; s = t <= 0 ? 0 : t >= 1 ? 1 : max(.02, back(t)); }
      else if (e.an === 1) { const t = e.at / .4; s = t >= 1 ? 1 : max(.02, back(t)); fl = max(0, .5 - t * .6); }
      else if (e.an === 2) { e.fv += 24 * dt; e.fy -= e.fv * dt; y += e.fy; tl = e.tl * min(1, e.at * 1.5); s = max(0, 1 - max(0, e.at - .7) * 1.4); if (s <= 0) e.an = -1; }
      if (e.an === -1 || s <= 0 || e.hide) { hid++; if (e.slot !== -1) this.dirty = true; e.slot = -1; continue; }
      if (e.wob && e.on) { const t = this.clock * 34 + e.id * 1.7; x += sin(t) * .05; z += cos(t * 1.13) * .05; y += sin(t * .7) * .03; tl += sin(t * .9) * .014; warn = 1; }
      if (e.sq > 0) { e.sq = max(0, e.sq - dt * 2.4); y -= sin(e.sq * PI * 3) * e.sq * .22; }
      if (n >= this.cap) break; if (e.slot !== n) { this.dirty = true; e.slot = n; } const j = n * 4;
      P[j] = x; P[j + 1] = y; P[j + 2] = z; P[j + 3] = e.ry; h[j] = e.hw; h[j + 1] = e.hh; h[j + 2] = e.hd; h[j + 3] = 0; a[j] = s; a[j + 1] = tl; a[j + 2] = warn; a[j + 3] = fl; n++;
    }
    if (st || this.dirty) { let i = 0; for (const e of this.P.values()) if (e.slot >= 0) { i = e.slot * 4; A.iT.array.set(e.T, i); A.iS.array.set(e.Sd, i); A.iC.array.set(e.Ac, i); } A.iT.needsUpdate = A.iS.needsUpdate = A.iC.needsUpdate = true; this.dirty = false; }
    A.iP.needsUpdate = A.iH.needsUpdate = A.iA.needsUpdate = true; this.pg.instanceCount = this.lg.instanceCount = n;
  }

  // ================= ТЕНИ, КОЛЬЦО =================
  _marks() {
    const n = this.mcap = 160, g = this.mg = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 1, 1, 0, 1, 1, 0, -1, -1, 0, -1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.mP = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.mK = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('iP', this.mP); g.setAttribute('iK', this.mK); g.instanceCount = 0; this.mn = 0;
    this.mm = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { uT: this.uT },
      vertexShader: 'attribute vec4 iP,iK;varying vec2 v;varying vec4 k;void main(){v=position.xz;k=iK;gl_Position=projectionMatrix*viewMatrix*vec4(iP.xyz+position*iP.w,1.);}',
      fragmentShader: `uniform float uT;varying vec2 v;varying vec4 k;void main(){float r=length(v);if(r>1.)discard;if(k.w<1.){gl_FragColor=vec4(.07,.03,.16,k.w*smoothstep(1.,.45,r));return;}
      float a=atan(v.x,v.y),b=smoothstep(.98,.93,r)*smoothstep(.62,.67,r),d=smoothstep(.95,.91,r)*smoothstep(.67,.71,r),s=step(.18,fract(a/6.2832*4.+uT*.35));float o=b*s;vec3 c=mix(vec3(.1,.05,.12),k.rgb,d*step(.21,fract(a/6.2832*4.+uT*.35)));gl_FragColor=vec4(c,max(o*.95,.16*smoothstep(1.,.2,r)));}` }));
    this.mm.frustumCulled = false; this.mm.renderOrder = 2; this.scene.add(this.mm);
  }
  _mark(x, y, z, r, cr, cg, cb, k) { if (this.mn >= this.mcap) return; const i = this.mn++ * 4, P = this.mP.array, K = this.mK.array; P[i] = x; P[i + 1] = y; P[i + 2] = z; P[i + 3] = r; K[i] = cr; K[i + 1] = cg; K[i + 2] = cb; K[i + 3] = k; }
  /** тень-пятно на полу под точкой. Можно звать из режима каждый кадр: shadow({x,y,z}, радиус) */
  shadow(o, r) { if (o.actor) o._sf = this.fr; r ??= o.actor ? .62 * this._big(o) : .55; const p = o.position || o, f = this.floor(p.x, p.z, p.y); if (f === null) return null; const h = max(0, p.y - f); this._mark(p.x, f + .025, p.z, r * (1 + h * .07), 0, 0, 0, max(.22, .52 - h * .035)); return f; }
  _big(e) { return e.sc || (e.big ? 2.1 : 1); }
  _out(e) { return e.out || e.vis === false || (e.fl & 256) || (e.buf && !e.buf.length); }
  /** цветное кольцо на полу, на один кадр: ring({x,y,z}, 1.2, '#ff4040') */
  ring(o, r = .95, col = '#ffe14a') { const p = o.position || o, f = this.floor(p.x, p.z, p.y); if (f === null) return; const c = rgb(col, this._rc ||= [0, 0, 0]); this._mark(p.x, f + .035, p.z, r, c[0], c[1], c[2], 1); }
  _crown() { const b = new Kit(.035); b.lathe([[0, 0], [.3, 0], [.33, .16], [0, .16]], 10, 0xffc81e); for (let i = 0; i < 5; i++) { const a = i * 1.2566; b.lathe([[.1, 0], [0, .3]], 4, 0xffe14a, sin(a) * .24, .14, cos(a) * .24); b.sph(.065, 6, i & 1 ? 0xff4a5a : 0x4ae0ff, sin(a) * .25, .46, cos(a) * .25); } b.lathe([[0, -.42], [.16, -.12], [0, -.12]], 4, 0xffe14a, 0, 0, 0); this.cr = new THREE.Mesh(b.geo(), this.kmat = KMAT()); this.cr.visible = false; this.scene.add(this.cr); }
  /** корона над бойцом id (0 убрать) */
  crown(id) { this.crId = id || 0; }

  // ================= ПРЕДМЕТЫ =================
  _inst(type, r) { // одинаковые предметы без своего update рисуем пачкой
    let I = this.I.get(type); if (I) return I; I = { parts: null, make: r?.make, lift: 0, own: !!r }; this.I.set(type, I); const root = r ? r.make(this.c) : this._prop(type); if (!r) I.lift = root.userData.lift;
    let ok = !!root && r?.inst !== false && !r?.update; root?.traverse?.(m => { if (m !== root || m.isMesh) if (!(m.isMesh && !m.isSkinnedMesh && !m.isInstancedMesh) && !(m.type === 'Group' || m.type === 'Object3D')) ok = false; if (m.material && (Array.isArray(m.material) || m.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender && m.onBeforeRender.toString().length > 20)) ok = false; });
    I.first = root; if (!ok) return I;
    root.position.set(0, 0, 0); root.updateMatrixWorld(true); I.parts = []; root.traverse(m => { if (!m.isMesh || !m.visible) return; const im = new THREE.InstancedMesh(m.geometry, m.material, 128); im.frustumCulled = false; im.count = 0; im.renderOrder = m.renderOrder; im.instanceMatrix.usage = THREE.DynamicDrawUsage; this.group.add(im); I.parts.push({ im, m: m.matrixWorld.clone() }); }); return I;
  }
  _prop(type) { if (OWN[type]) { const g = (this.pgeo ||= {})[type] ||= (() => { const b = new Kit(.03); OWN[type](b); return b.geo(); })(); const m = new THREE.Mesh(g, this.kmat); m.userData.lift = 0; return m; } const m = makeProp(OLD.has(type) ? type : 'gift'); m.scale.multiplyScalar(BIGP[type] || 1.6); m.geometry.computeBoundingBox(); m.userData.lift = -m.geometry.boundingBox.min.y * m.scale.y; return m; }
  /** предметы снимка, T секунды сервера этого снимка */
  objs(list, T = this.clock) {
    this.lastT = T; this.ok = (this.ok || 0) + 1;
    for (let q of list || []) {
      if (!Array.isArray(q)) { const r = this._row ||= []; r[0] = q.id; r[1] = q.type; r[2] = q.x; r[3] = q.y; r[4] = q.z; r[5] = q.yaw; r[6] = q.st; q = r; }
      let o = this.O.get(q[0]);
      if (!o || o.type !== q[1]) { if (o) this._drop(o); const r = this.view.objects?.[q[1]], I = this._inst(q[1], r); o = { id: q[0], type: q[1], r, I, h: new Hist(), t: 0, x: q[2], y: q[3], z: q[4], yaw: q[5] || 0, st: q[6], m: null, rl: 0, sp: 0, k: 0, sr: r?.shadow ?? (BIGP[q[1]] === 1 ? 1.3 : .5) }; if (!I.parts) { o.m = I.first && !I.used ? I.first : r ? r.make(this.c) : this._prop(q[1]); I.used = 1; if (o.m) { o.s0 = o.m.scale.clone(); this.group.add(o.m); } } this.O.set(q[0], o); }
      o.h.push(T, q[2], q[3], q[4], q[5] || 0); o.st = q[6]; o.k = this.ok;
    }
    for (const o of this.O.values()) if (o.k !== this.ok) { this._drop(o); this.O.delete(o.id); }
  }
  _drop(o) { if (o.m) { this.group.remove(o.m); o.r?.dispose?.(o.m, this.c); } }
  /** сглаженная запись предмета {x,y,z,yaw,st,t} или null */
  obj(id) { return this.O.get(id) || null; }
  _objStep(dt, T) {
    for (const I of this.I.values()) if (I.parts) I.n = 0;
    for (const o of this.O.values()) {
      const px = o.x, pz = o.z, py = o.y; o.h.at(T, o); o.t += dt; const v = dt > 0 ? hyp(o.x - px, o.z - pz) / dt : 0; o.sp += (min(v, 40) - o.sp) * .3; if (!o.r && o.sp > 2.5 && BIGP[o.type] !== 1 && o.type !== 'trap') o.rl += dt * min(14, o.sp * 1.6); else if (o.rl) { o.rl = o.sp > .3 || abs(o.y - py) > .01 ? o.rl : 0; }
      const s = o.t < .22 ? max(.05, back(o.t / .22)) : 1, y = o.y + o.I.lift - (o.type === 'truck' && !o.r ? .9 : 0);
      if (o.sr) this.shadow(o, o.sr);
      if (o.I.parts) { this.E.set(o.rl, o.yaw, 0, 'YXZ'); this.Q.setFromEuler(this.E); this.M.compose(this.V.set(o.x, y, o.z), this.Q, this.S.set(s, s, s)); const i = o.I.n++; if (i < 128) for (const p of o.I.parts) { (this.M2 ||= new THREE.Matrix4()).multiplyMatrices(this.M, p.m); this.M2.toArray(p.im.instanceMatrix.array, i * 16); } }
      else if (o.m) { o.m.position.set(o.x, y, o.z); o.m.rotation.set(o.rl, o.yaw, 0, 'YXZ'); o.m.scale.copy(o.s0).multiplyScalar(s); try { o.r?.update?.(o.m, o, this.c, dt); } catch (e) { if (!o.r.bad) { o.r.bad = 1; console.error('objects.' + o.type, e); } } }
    }
    for (const I of this.I.values()) if (I.parts) for (const p of I.parts) { p.im.count = min(128, I.n); p.im.visible = I.n > 0; if (I.n) p.im.instanceMatrix.needsUpdate = true; }
  }

  // ================= НИЗ, НЕБО, ГОРОД =================
  _env() {
    this.tN = noiseTex(); const u = this.eu = { uT: this.uT, tN: { value: this.tN }, uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uC: { value: new THREE.Vector3() }, uF: { value: new THREE.Vector3() }, uCam: { value: new THREE.Vector3() }, uK: { value: 0 }, uH: { value: 190 } };
    const g = new THREE.PlaneGeometry(420, 420); g.rotateX(-PI / 2); this.gr = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: GROUND })); this.gr.renderOrder = -1;
    this.su = { uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uN: { value: 1 }, uF: u.uF };
    this.sky = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({ uniforms: this.su, side: THREE.BackSide, depthWrite: false, depthTest: false, vertexShader: 'varying vec3 v;void main(){v=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position*50.,1.);gl_Position=p.xyww;}', fragmentShader: 'uniform vec3 uA,uB,uF;uniform float uN;varying vec3 v;void main(){vec3 d=normalize(v);vec3 c=mix(uB,uA,smoothstep(.0,.55,d.y));c=mix(c,uF,smoothstep(.06,-.05,d.y));vec2 q=floor(d.xz/(abs(d.y)+.35)*60.);float s=step(.985,fract(sin(dot(q,vec2(12.9,78.2)))*43758.5))*smoothstep(.05,.3,d.y);c+=s*uN*.8;gl_FragColor=vec4(c,1.);}' })); this.sky.frustumCulled = false; this.sky.renderOrder = -9;
    // дома: куб на экземпляр, окна в шейдере. Верх y=0, растут вниз
    const n = this.bn = [70, 130, 170][this.q] ?? 130, b = new THREE.BoxGeometry(1, 1, 1), G = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal']) G.setAttribute(k, b.attributes[k]); G.setIndex(b.index); const P = [], S = []; let i = 0;
    for (let r = 0; P.length < n * 3 && r < 40; r++) for (let j = -9; j <= 9 && P.length < n * 3; j++) { const h = H(r + 3, j + 40); if (h < .16) continue; const cx = j * 9 + 5.6, cz = 16 - r * 9 + 5.6 - 9; if (abs(cx) > 26 + r * 9) continue; const w = 4.4 + H(j, r) * 1.8, d = 4.4 + H(r, j) * 1.8, t = h > .93 ? 19 : 4 + h * 12; P.push(cx, t, cz); S.push(w, t, d, i++); }
    G.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(P), 3)); G.setAttribute('iS', new THREE.InstancedBufferAttribute(new Float32Array(S), 4)); G.instanceCount = i;
    this.city = new THREE.Mesh(G, new THREE.ShaderMaterial({ uniforms: { ...u, uG: { value: -34 } }, vertexShader: 'attribute vec3 iP;attribute vec4 iS;uniform float uG;varying vec3 l,n,w;varying vec4 s;void main(){l=position+.5;n=normal;s=iS;w=vec3(iP.x+position.x*iS.x,uG+l.y*iS.y,iP.z+position.z*iS.z)+vec3(modelMatrix[3][0],0.,modelMatrix[3][2]);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
      fragmentShader: `uniform vec3 uF,uCam;uniform float uT,uH;varying vec3 l,n,w;varying vec4 s;float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.55);}void main(){float sw=floor(s.w+.5),r=h2(vec2(sw,3.));vec3 b=r<.25?vec3(.45,.35,.85):r<.5?vec3(.35,.45,.9):r<.75?vec3(.7,.36,.75):vec3(.32,.55,.8),c;
      if(n.y>.5){c=mix(vec3(.72,.76,1.),b,.35);vec2 e=min(l.xz,1.-l.xz)*s.xz;if(min(e.x,e.y)<.3)c=b*1.25;vec2 q=l.xz*s.xz-s.xz*vec2(.3+.3*r,.4);if(max(abs(q.x),abs(q.y))<.6)c=b*.7;if(s.y>18.){float m=length(l.xz-.5)*s.x;c=mix(c,vec3(1.,.2,.2),smoothstep(1.,.2,m)*(.5+.5*sin(uT*3.+sw)));}}
      else{vec2 q=vec2(abs(n.x)>.5?l.z*s.z:l.x*s.x,l.y*s.y)*vec2(1.1,.9);vec2 f=fract(q),i=floor(q);float o=h2(i+sw*7.),a=step(.2,f.x)*step(f.x,.8)*step(.25,f.y)*step(f.y,.8);vec3 W=o>.52?(o>.9?vec3(.5,.95,1.):o>.72?vec3(1.,.82,.4):vec3(1.,.62,.3)):b*.45;c=mix(b*(abs(n.x)>.5?.42:.55),W,a);c*=.55+.45*l.y;}
      c=mix(c,uF,smoothstep(uH*.35,uH,length(w-uCam))*.32+.68);gl_FragColor=vec4(c,1.);}` })); this.city.frustumCulled = false;
    // ёлки для зимы
    const kt = new Kit(); kt.lathe([[0, 0], [.35, 0], [.3, 1], [0, 1]], 6, 0x8a5a34); for (let k = 0; k < 3; k++) { kt.lathe([[0, 0], [2.1 - k * .55, 0], [0, 2.4 - k * .2]], 7, k & 1 ? 0x1c7c50 : 0x176c46, 0, 1 + k * 1.5, 0); kt.lathe([[0, 0], [1 - k * .25, 0], [0, 1.15]], 7, 0xdcebff, 0, 2.28 + k * 1.44, 0); }
    this.trees = new THREE.InstancedMesh(kt.geo(), this.tmat = KMAT(), 90); for (let k = 0; k < 90; k++) { const s = .8 + H(k, 5) * .9; let x = (H(k, 1) - .5) * 110, z = 20 - H(k, 2) * 90; if (abs(x) < 13 && z > -14) x += x < 0 ? -14 : 14; this.trees.setMatrixAt(k, this.M.compose(this.V.set(x, 0, z), this.Q.identity(), this.S.set(s, s, s))); } this.trees.frustumCulled = false;
    this.scene.add(this.sky, this.gr, this.city, this.trees);
  }
  /** имя: city, water, clouds, soup, lava, snow. Или объект {base:'water', a:'#..', b, c, sky:[верх,горизонт], fog} */
  setEnv(e) {
    const E = typeof e === 'object' && e ? { ...(ENV[e.base] || ENV.clouds), ...e } : ENV[e] || ENV.city, s = (u, c) => u.value.set(...rgb(c)), u = this.eu; this.env = E; u.uK.value = E.k; s(u.uA, E.a); s(u.uB, E.b); s(u.uC, E.c); s(u.uF, E.fog); s(this.su.uA, E.sky[0]); s(this.su.uB, E.sky[1]); this.su.uN.value = E.night ? 1 : 0;
    const f = rgb(E.fog); this.uFog.value.set(f[0], f[1], f[2], max(-15, E.y)); this.gr.position.y = E.y; this.city.visible = E.k === 0; this.trees.visible = E.k === 5; this.trees.position.y = E.y; this.hemi.color.set(E.hem[0]); this.hemi.groundColor.set(E.hem[1]); this.du.uSn.value = E.snow ? 1 : 0; this.scene.background = null;
  }

  // ================= ПРАЗДНИК: гирлянды, салют, снег, экраны =================
  _decor() {
    this.dec = new THREE.Group(); this.scene.add(this.dec); this.du = { uT: this.uT, uS: { value: 700 }, uSn: { value: 1 }, uOy: { value: 0 }, uCam: { value: new THREE.Vector3() }, uSz: { value: new THREE.Vector3(12, 12, 0) } };
    this.pts = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.du, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, premultipliedAlpha: true,
      vertexShader: `attribute vec3 aC;attribute vec4 aK;uniform float uT,uS,uSn,uOy;uniform vec3 uCam;varying vec4 c;varying float k;float h(float n){return fract(sin(n*91.7)*4375.5);}
      void main(){vec3 p=position;float s=.5;k=aK.x;c=vec4(aC,1.);
      if(aK.x<.5){float b=.45+.55*step(.5,fract(uT*.7+aK.y));c.rgb*=b;s=aK.z;c.a=b;}
      else if(aK.x<1.5){float P=2.6+aK.y*.37,t=uT/P+aK.y*.31,cy=floor(t);t=fract(t);float q=h(cy+aK.y*17.),up=.32;vec3 o=vec3((h(cy*3.1+aK.y)-.5)*56.,uOy*1.12-9.+h(cy*1.7+aK.y*3.)*9.,-34.-h(cy*2.3+aK.y)*16.)+vec3(uCam.x*.6,0.,uCam.z-22.);
        if(t<up){float f=t/up;p=o+vec3(0.,-16.*(1.-f)*(1.-f),0.);p.y-=aK.w*2.2*f*(1.-f);s=.55;c=vec4(1.,.8,.4,1.-aK.w);}
        else{float f=(t-up)/(1.-up),R=(5.+3.*h(cy+aK.y*5.))*(1.-exp(-4.*f));p=o+position*R*aK.z;p.y-=f*f*5.;s=(1.-f)*1.15;vec3 a=.5+.5*cos(6.283*(q+vec3(0.,.33,.67)));a=mix(a,vec3(1.),.25);c=vec4(mix(a,vec3(1.,.95,.7),step(.8,aK.w)),(1.-f)*step(fract(aK.w*9.+f*5.),.85));}}
      else{float t=uT*(.5+aK.y*.5);p.y=mod(position.y-t*2.2,26.)-9.+uOy;p.x+=sin(t+aK.y*20.)*1.2;p.xz=mod(p.xz-uCam.xz+vec2(20.,34.),vec2(40.,44.))-vec2(20.,34.)+uCam.xz;s=.13+.09*aK.z;c=vec4(1.,1.,1.,.85*uSn);}
      vec4 m=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp(s*uS/max(1.,-m.z),0.,90.);if(c.a<=.01)gl_Position=vec4(2.,2.,2.,1.);}`,
      fragmentShader: 'varying vec4 c;varying float k;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;if(k<.5){float a=step(r,.42),g=pow(1.-r,2.)*.8*c.a;vec3 q=mix(c.rgb,vec3(1.),step(r,.2)*.8*c.a);gl_FragColor=vec4(q*(a+g*(1.-a)),a);}else if(k<1.5){float a=pow(1.-r,1.4)*1.5;gl_FragColor=vec4(c.rgb*a*c.a,a*c.a*.25);}else{float a=step(r,.8)*c.a;gl_FragColor=vec4(c.rgb*a,a);}}' }));
    this.pts.frustumCulled = false; this.pts.renderOrder = 5; this.scene.add(this.pts);
    this.dmat = KMAT(); this.frame = new THREE.Mesh(new THREE.BufferGeometry(), this.dmat); this.dmat.side = THREE.DoubleSide; this.dec.add(this.frame);
    const k = this.ts = this.q ? 1 : .5, cv = document.createElement('canvas'); cv.width = 512 * k; cv.height = 768 * k; const t = this.tt = new THREE.CanvasTexture(cv); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; this.scr = [0, 1, 2].map(() => ({ on: true })); this.scv = cv; // три экрана строками в одной текстуре
    this.sm = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ map: t })); this.sm.frustumCulled = false; this.dec.add(this.sm); this._festive();
  }
  _festive() { // пересобрать под размер арены
    const B = this.B, f = this.info?.follow, w = max(8, (B.x1 - B.x0) / 2 + 2.6), cx = (B.x0 + B.x1) / 2, zb = f ? 0 : B.z0 - 3.4, k = new Kit(), P = [], C = [], K = [], L = [], cols = [[1, .35, .3], [1, .85, .25], [.35, 1, .5], [.35, .75, 1], [1, .5, .9]], bulb = (x, y, z, s) => { const i = K.length / 4; P.push(x, y, z); C.push(...cols[i % 5]); K.push(0, (i % 5) * .2 + (i & 1) * .1, s, 0); };
    this.per = 24; const posts = []; // столбы: сзади дугой и по бокам
    const poles = f ? [-1, 1].map(s => [0, 1, 2, 3, 4, 5].map(i => [cx + s * (w + .6), 3.6, 36 - i * 12])) : [[[cx - w - 2.6, 1.2, B.z0 + (B.z1 - B.z0) * .66], [cx - w - 2.2, 1.9, zb + 5], [cx - w * .72 - 1, 2.7, zb - 2], [cx, 3.3, zb - 3.4], [cx + w * .72 + 1, 2.7, zb - 2], [cx + w + 2.2, 1.9, zb + 5], [cx + w + 2.6, 1.2, B.z0 + (B.z1 - B.z0) * .66]]];
    const y0 = B.y; for (const row of poles) row.forEach((p, i) => { p[1] += y0; posts.push(p); k.lathe([[0, -36], [.24, -36], [.13, 0], [0, 0]], 6, 0xf2e8ff, p[0], p[1], p[2]); for (let j = 0; j < 9; j++) k.lathe([[.16, 0], [.16, .7]], 6, 0xff4a6a, p[0], p[1] - 1.4 - j * 1.5, p[2]); k.sph(.3, 8, 0xffe14a, p[0], p[1] + .15, p[2]); if (!i) return; const q = row[i - 1], d = hyp(p[0] - q[0], p[2] - q[2]), n = max(5, Math.round(d / 1.05)); let lx = q[0], ly = q[1], lz = q[2]; for (let j = 1; j <= n; j++) { const t = j / n, x = q[0] + (p[0] - q[0]) * t, z = q[2] + (p[2] - q[2]) * t, y = q[1] + (p[1] - q[1]) * t - 4 * t * (1 - t) * d * .13; L.push([lx, ly, lz], [x, y, z], [x, y + .06, z], [lx, ly, lz], [x, y + .06, z], [lx, ly + .06, lz]); lx = x; ly = y; lz = z; if (j < n) bulb(x, y - .16, z, .62); } });
    // экраны: центральный и два по бокам
    const W = min(8.6, w * .95), sc = f ? [[cx - w - 4.2, 1.4, -5, .62, 6], [cx + w + 4.2, 1.4, -17, -.62, 6], [0, -99, 0, 0, 1]] : [[cx, -.7, zb - 1.6, 0, W], [cx - w * .8 - 3.8, -1.2, zb + .4, .5, W * .74], [cx + w * .8 + 3.8, -1.2, zb + .4, -.5, W * .74]];
    const sp = [], su = []; sc.forEach(([x, y, z, r, s], i) => { y += y0; if (!(this.scr[i].on = s > 1)) return; const h = s / 2, X = (a, b) => [x + cos(r) * a + sin(r) * b, z - sin(r) * a + cos(r) * b]; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const q = X(u * s / 2, .16 - v * h * .06); sp.push(q[0], y + v * h / 2, q[1]); su.push((u + 1) / 2, 1 - (i + (1 - v) / 2) / 3); } k.box(s + .5, h + .5, .2, 0x4a2a8c, x, y, z, -.12, r); for (const a of [-1, 1]) { const q = X(a * s * .36, -.35); k.box(.3, 34, .3, 0x6a4ab0, q[0], y - 17, q[1]); }
      const nx = Math.round(s / .75), ny = Math.round(h / .75), e = .19, put = (u, v) => { const q = X(u, .2 - v * .12); bulb(q[0], y + v, q[1], .5); }; for (let j = 0; j <= nx; j++) { put((j / nx - .5) * (s + e), h / 2 + e * .5); put((j / nx - .5) * (s + e), -h / 2 - e * .5); } for (let j = 1; j < ny; j++) { put(-s / 2 - e * .5, (j / ny - .5) * h); put(s / 2 + e * .5, (j / ny - .5) * h); } });
    if (L.length) k.tri(L, 0x4a3a78); this.frame.geometry.dispose(); this.frame.geometry = k.geo(); this.frame.frustumCulled = false; const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2)); this.sm.geometry.dispose(); this.sm.geometry = sg; this.bulbs = K.length / 4;
    const sh = this.q ? 5 : 3, np = this.q ? 64 : 40; for (let s = 0; s < sh; s++) for (let i = 0; i < np; i++) { const u = H(i, s) * 2 - 1, a = H(i + 9, s) * PI * 2, q = Math.sqrt(1 - u * u); P.push(cos(a) * q, u, sin(a) * q); C.push(1, 1, 1); K.push(1, s, .75 + H(i, 7) * .3, i / np); }
    for (let i = 0; i < [50, 110, 170][this.q]; i++) { P.push(H(i, 1) * 40, H(i, 2) * 26, H(i, 3) * 44); C.push(1, 1, 1); K.push(2, H(i, 4), H(i, 5), 0); }
    const g = this.pts.geometry; g.dispose(); const G = this.pts.geometry = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('aC', new THREE.Float32BufferAttribute(C, 3)); G.setAttribute('aK', new THREE.Float32BufferAttribute(K, 4)); this.bp = G.attributes.position; this.b0 = new Float32Array(P.slice(0, this.bulbs * 3)); this.dy = this.dz = 0; this.dec.position.set(0, 0, 0); this.du.uOy.value = 0;
  }
  _off(y, z) { if (this.dy === y && this.dz === z) return; this.dy = y; this.dz = z; this.dec.position.set(0, y, z); this.du.uOy.value = y; const a = this.bp.array; for (let i = 0; i < this.bulbs; i++) { a[i * 3 + 1] = this.b0[i * 3 + 1] + y; a[i * 3 + 2] = this.b0[i * 3 + 2] + z; } this.bp.needsUpdate = true; }
  /** сообщения на экранах: строки или {t|text|title, n|likes} */
  setBillboard(list) { const l = (list || []).filter(Boolean); this.bb = l.length ? l.slice() : BB0.slice(); this.bi = 0; this.bt = 9; }
  _bb(i) {
    const g = this.scv.getContext('2d'), it = this.bb[this.bi++ % this.bb.length], t = String(it.t ?? it.text ?? it.title ?? it), n = it.n ?? it.likes, hu = [[58, 24, 120], [120, 22, 90], [16, 62, 130]][this.bi % 3], W = 512, Hh = 256; g.setTransform(this.ts, 0, 0, this.ts, 0, i * 256 * this.ts);
    const b = g.createLinearGradient(0, 0, 0, Hh); b.addColorStop(0, `rgb(${hu.map(v => min(255, v * 1.5 | 0))})`); b.addColorStop(1, `rgb(${hu})`); g.fillStyle = b; g.fillRect(0, 0, W, Hh); g.fillStyle = 'rgba(255,255,255,.05)'; for (let y = 0; y < Hh; y += 8) g.fillRect(0, y, W, 4);
    g.textAlign = 'center'; g.textBaseline = 'middle'; let fs = 52, L; const hh = n ? 190 : 240; for (; ; fs -= 4) { g.font = `${fs}px ${FONT}`; L = ['']; for (const w of t.split(/\s+/)) { const q = L[L.length - 1], z = q ? q + ' ' + w : w; if (!q || g.measureText(z).width < W - 40) L[L.length - 1] = z; else L.push(w); } if (fs <= 18 || L.length * fs * 1.35 < hh && L.every(q => g.measureText(q).width < W - 30)) break; }
    L.forEach((q, j) => { const y = (n ? 100 : 128) + (j - (L.length - 1) / 2) * fs * 1.35; g.fillStyle = '#1a0830'; g.fillText(q, W / 2 + 4, y + 5); g.fillStyle = '#ffe14a'; g.fillText(q, W / 2, y); });
    if (n) { g.font = `28px ${FONT}`; g.fillStyle = '#ff6a8a'; g.fillText(`❤ ${n}`, W / 2, 222); } this.tt.needsUpdate = true;
  }

  // ================= РЕЖИМ =================
  setMode(msg, View, c) {
    this.podium(null); this.phase = 'intro'; this.fx?.clear?.(); const old = this.O.size ? [...this.O.values()] : [], I0 = [...this.I.values()]; this.view = View || {}; this.c = c || null; this.info = msg.info || {}; if (c?.fx) this.fx = c.fx; if (this.fx) this.fx.floor = (x, z, y) => this.floor(x, z, y);
    for (const o of this.O.values()) this._drop(o); this.O.clear(); for (const I of this.I.values()) for (const p of I.parts || []) { this.group.remove(p.im); p.im.dispose(); } const free = m => m?.traverse?.(q => { if (q.geometry && !q.geometry.userData.keep) q.geometry.dispose(); }); for (const I of I0) if (I.own) free(I.first); for (const o of old) if (o.r) free(o.m); this.I.clear(); this.P.clear(); this.dirty = true; this.win = null; this.crId = 0; this.mn = 0;
    const t = msg.title || msg.id || ''; let env = this.view.env || this.info.env; if (!env) { env = WORDS_ENV.find(([r]) => r.test(t))?.[1]; if (!env) { let h = 0; for (const ch of String(msg.id || t)) h = h * 31 + ch.charCodeAt(0) >>> 0; env = ['city', 'clouds', 'city', 'water'][h % 4]; } } this.setEnv(env);
    this.plats(msg.pl || []); this._bounds(); for (const e of this.P.values()) { e.dl = .1 + hyp(e.x - (this.B.x0 + this.B.x1) / 2, this.info.follow ? 0 : e.z - (this.B.z0 + this.B.z1) / 2) * .055 + H(e.id) * .12; e.at = 0; }
    this._festive(); if (t) { this.bb = [{ t, n: msg.likes }, ...this.bb.filter(q => (q.t ?? q) !== t)].slice(0, 40); this.bi = 0; this._bb(0); this._bb(1); this._bb(2); this.bt = 0; } this.it = 0; this.phase = 'intro'; this.C.set = 0;
  }
  /** заставка меню: пустая сцена над городом, герой ведущего стоит на y=60 */
  menu() { this.setMode({ pl: [] }, { env: 'city' }, null); this.phase = 'menu'; this.it = 9; }
  resize() { this.fitKey = ''; }
  /** надпись в мире: спрайт высотой size метров на строку */
  text3d(str, { size = .6, color = '#ffe14a', bg = '' } = {}) {
    str = String(str); const key = str + color + bg, M = this.txt ||= new Map(); let t = M.get(key);
    if (!t) { const cv = document.createElement('canvas'), g = cv.getContext('2d'), F = `40px ${FONT}`, L = str.split('\n'); g.font = F; const w = Math.ceil(max(...L.map(q => g.measureText(q).width))) + 36, h = L.length * 54 + 18; cv.width = w; cv.height = h; g.font = F; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = '#1a0f22'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6); } L.forEach((q, i) => { const y = 36 + i * 54; if (!bg) { g.strokeStyle = '#1a0f22'; g.lineWidth = 12; g.strokeText(q, w / 2, y); } g.fillStyle = color; g.fillText(q, w / 2, y); }); const x = new THREE.CanvasTexture(cv); x.generateMipmaps = false; x.minFilter = THREE.LinearFilter; t = { x, w, h }; M.set(key, t); if (M.size > 90) { const [k0, o] = M.entries().next().value; o.x.dispose(); M.delete(k0); } }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t.x, transparent: true, depthWrite: false })); s.scale.set(t.w / 54 * size, t.h / 54 * size, 1); s.renderOrder = 6; return s;
  }
  _bounds() { const B = this.B; let a = 1e9, b = -1e9, c = 1e9, d = -1e9, y = -1e9, ys = 0, n = 0, far = 0; for (const e of this.P.values()) { if (!e.on || e.wall && this.P.size > 1 && e.hh > 1.4) continue; a = min(a, e.x - e.hw); b = max(b, e.x + e.hw); c = min(c, e.z - e.hd); d = max(d, e.z + e.hd); const s = e.hw * e.hd; ys += (e.y + e.hh) * s; n += s; y = max(y, e.y + e.hh); far++; } if (!far) { a = c = -8; b = d = 8; n = 1; y = 0; } B.x0 = a; B.x1 = b; B.z0 = c; B.z1 = d; B.y = ys / n; B.yt = min(y, B.y + 5); this.fitKey = ''; }

  // ================= КАМЕРА =================
  // на каком расстоянии и куда смотреть, чтобы прямоугольник арены влез в кадр
  _fit(p, asp, f = 1) {
    const key = p.toFixed(3) + asp.toFixed(3); if (this.fitKey === key) return this.fit; this.fitKey = key; const B = this.B, t = Math.tan(this.cam.fov * PI / 360), s = sin(p), c = cos(p), cx = (B.x0 + B.x1) / 2; let d = 20, cz = (B.z0 + B.z1) / 2;
    for (let i = 0; i < 24; i++) { let mx = 0, y0 = 9, y1 = -9; for (const x of [B.x0, B.x1]) for (const z of [B.z0, B.z1]) for (const y of [B.y, z === B.z0 ? B.yt + 2.6 : B.y - .6]) { const X = x - cx, Y = y - B.y, Z = z - cz, dp = max(2, d - Y * s - Z * c), u = (Y * c - Z * s) / (dp * t); mx = max(mx, abs(X) / (dp * t * asp)); y0 = min(y0, u); y1 = max(y1, u); } cz -= ((y0 + y1) / 2 - .01) * d * t / s * .8; d *= 1 + (max(mx / .97, (y1 - y0) / 1.84) - 1) * .8; }
    this.fit = { d, x: cx, z: cz }; return this.fit;
  }
  _camera(dt, me, ents, phase) {
    const C = this.C, cam = this.cam, B = this.B, w = this.W(), h = this.Hh(), asp = cam.aspect || w / h, tan = Math.tan(cam.fov * PI / 360), fo = this.info?.follow, tall = asp < 1; let p = tall ? .8 : .74, tx, tz, ty = B.y, d, rate = 3.2;
    if (phase === 'menu') { this.sky.visible = true; cam.position.set(0, 61.2, 5); cam.lookAt(0, 61, 0); cam.updateMatrixWorld(); return; }
    const F = this._fit(p, asp), dm = h / (78 * tan), pc = w >= 900 && h >= 560 && !fo; // 44 px на метр: боец с головы до ног ≈ 60 px
    d = pc ? F.d : fo ? min(dm, max(17, (B.x1 - B.x0 + 3) / (2 * tan * asp))) : min(F.d, dm); const kf = F.d / d, near = kf > 1.02;
    if (this.view.zoom) d *= this.view.zoom;
    if (phase === 'podium' || this.pod) { const W = tall ? 8.3 : 11.5, D = max(W / (2 * tan * asp), 9.5); tx = 0; ty = tall ? 1.9 : 2.1; tz = 0; d = D * (1.12 - .12 * ease(cl(this.pt / 5))); p = .2; rate = 2.2; if (this.pt < .05) C.set = 0; }
    else {
      let x = F.x, z = F.z, k = near ? 1 : .12; const mex = me ? me.x : F.x, mez = me ? me.z : F.z;
      if (near || fo) { let ax = 0, az = 0, n = 0; if (me && ents && !me.out) for (const e of ents) if (e.id !== me.id && !this._out(e)) { const X = e.x - mex, Z = e.z - mez, q = X * X + Z * Z; if (q < 49) { const g = 1 - q / 49; ax += X * g; az += Z * g; n += g; } } const m = n ? .45 / n : 0, kk = 1 - exp(-dt * 1.6); C.ax += (cl(ax * m, -1.8, 1.8) - C.ax) * kk; C.az += (cl(az * m, -1.8, 1.8) - C.az) * kk;
        const hw = d * tan * asp, bx = max(0, (B.x1 - B.x0) / 2 - hw + 1.6), cx = (B.x0 + B.x1) / 2; x = cx + cl(mex + C.ax - cx, -bx, bx); if (fo) z = mez + C.az - (this.info.dir ?? 1) * d * .1; else { const hz = d * tan / sin(p), bz = max(0, (B.z1 - B.z0) / 2 - hz + 3), cz = F.z; z = cz + cl(mez + C.az - cz, -bz, bz); } }
      else { x += cl(mex - x, -12, 12) * k; z += cl(mez - z, -12, 12) * k; }
      if (me && !me.out && me.gr !== false && me.y > B.y - 3) { const q = this.floor(me.x, me.z, me.y); if (q !== null) C.fy = q; } ty += cl(((C.fy ?? B.y) - B.y) * (near || fo ? .85 : .2), -3, 12); if (me && (near || fo) && mex > B.x0 - 2.5 && mex < B.x1 + 2.5 && me.y > B.y - 3) { const lx = d * tan * asp * .62, lz = d * tan / sin(p) * .5; x = cl(x, mex - lx, mex + lx); z = cl(z, mez - lz, mez + lz); } tx = x; tz = z;
      if (phase === 'result' && this.win?.length && ents) { let X = 0, Z = 0, Y = 0, n = 0; for (const e of ents) if (this.win.includes(e.id) && !this._out(e)) { X += e.x; Z += e.z; Y += e.y; if (++n === 3) break; } if (n) { tx = X / n; tz = Z / n; ty = max(B.y - 2, Y / n) + .9; d = tall ? 13 : 11; p = .5; rate = 2; } }
    }
    if (!C.set) { C.set = 1; C.x = tx; C.y = ty; C.z = tz; C.d = d; C.p = p; C.vx = C.vz = 0; C.fy = undefined; }
    const k = 1 - exp(-dt * rate), sm = (a, b, v, r) => { const o = 2 * r, x = a - b, q = (C[v] + o * x) * dt, e = 1 / (1 + o * dt + .48 * (o * dt) ** 2); C[v] = (C[v] - o * q) * e; return b + (x + q) * e; };
    C.x = sm(C.x, tx, 'vx', rate * (near ? 1.5 : 1)); C.z = sm(C.z, tz, 'vz', rate * (near ? 1.5 : 1)); C.y += (ty - C.y) * k; C.d += (d - C.d) * k; C.p += (p - C.p) * k;
    let X = C.x, Y = C.y, Z = C.z, D = C.d, Pp = C.p, yw = 0;
    if (phase === 'intro' && this.it < 3.8) { this.it += dt; const u = cl(this.it / 3.8), e = 1 - ease(ease(u)); yw = (fo ? .5 : -1.15) * e; Pp += (.34 - Pp) * e * .9; D *= 1 - .3 * sin(PI * min(1, u * 1.1)) * e - (fo ? .25 : .12) * e; if (fo) Z += (((this.info.dir ?? 1) > 0 ? B.z0 : B.z1) - Z) * ease(cl(1 - u * 1.12)); else { X += (F.x - X) * e; Z += (F.z - 2 - Z) * e; } Y += .8 * e; }
    else if (phase !== 'intro') this.it = 9;
    this.sky.visible = Pp < cam.fov * PI / 360 + .12; // небо видно, только когда в кадре горизонт
    const s = max(this.sh, this.fx?.shake || 0), t = this.clock; this.sh = this.sh < .01 ? 0 : this.sh * exp(-dt * 6); const q = s * s * .55 + s * .12, sx = sin(t * 71) * q, sy = sin(t * 83 + 1) * q;
    cam.position.set(X + sin(yw) * cos(Pp) * D + sx, Y + sin(Pp) * D + sy, Z + cos(yw) * cos(Pp) * D); cam.lookAt(X + sx * .6, Y + sy * .6, Z); cam.updateMatrixWorld();
  }
  /** тряска 0..1 */
  shake(n) { this.sh = min(1, max(this.sh, n)); }
  /** id победителей: в фазе result камера наедет на них */
  result(ids) { this.win = ids && ids.length ? ids.slice(0, 3) : null; }

  // ================= ПОДИУМ =================
  /** top: [{id,n,ch,k}] первые трое встают на постамент; podium(null) убирает */
  podium(top) {
    if (this.pod) { for (const a of this.pod.a) a.actor.dispose(); this.scene.remove(this.pod.g); this.pod.t.dispose(); for (const m of this.pod.own) { m.geometry.dispose(); m.material.dispose(); } this.pod = null; this.C.set = 0; }
    if (!top) return; const g = new THREE.Group(), b = new Kit(.05), HH = [2.1, 1.35, .85], XX = [0, -2.5, 2.5], CC = [0xffd23a, 0xb4c0dc, 0xe0864a], cv = document.createElement('canvas'); cv.width = 768; cv.height = 256; const q = cv.getContext('2d'), own = [], a = [];
    b.lathe([[0, -.6], [6.6, -.6], [6.8, -.1], [6.8, 0], [0, 0]], 28, 0x5a30b8); b.lathe([[6.82, -.34], [6.9, -.22], [6.82, -.1]], 28, 0xffe14a); b.lathe([[0, 0], [4.6, 0], [4.6, .04], [0, .04]], 28, 0x7446d8);
    q.textAlign = 'center'; q.textBaseline = 'middle'; const P = [], U = [];
    top.slice(0, 3).forEach((e, i) => { b.box(2.3, HH[i], 2, CC[i], XX[i], HH[i] / 2); b.box(2.46, .16, 2.16, 0xf2ecff, XX[i], HH[i] - .06); q.fillStyle = ['#e0921a', '#8c9cc4', '#b8602c'][i]; q.font = `${i ? 96 : 120}px ${FONT}`; q.fillText(i + 1, i * 256 + 132, 84); q.fillStyle = '#fff'; q.fillText(i + 1, i * 256 + 128, 78); let fs = 30; do { q.font = `${fs}px ${FONT}`; fs -= 2; } while (q.measureText(e.n || '').width > 236 && fs > 10); q.fillStyle = '#2a1440'; q.fillText(e.n || '', i * 256 + 128, 176); q.font = `26px ${FONT}`; q.fillText(`${e.k ?? ''}`, i * 256 + 128, 222);
      const h = min(HH[i] - .16, 1.9), w = 2.2, hh = min(h, w), y = HH[i] - .16 - hh / 2, v0 = hh < 1.1 ? .58 : 1; for (const [x, yy] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { P.push(XX[i] + x * w / 2, y + yy * hh / 2, 1.09); U.push((i + (x + 1) / 2) / 3, hh < 1.1 ? (yy + 1) / 2 * v0 : (yy + 1) / 2); }
      try { const A = new Actor(e.ch); A.o.position.set(XX[i], HH[i], 0); g.add(A.o); a.push({ actor: A, i, x: XX[i], h: HH[i] }); } catch (err) { console.warn('подиум', err.message); } });
    const m = new THREE.Mesh(b.geo(), KMAT()), t = new THREE.CanvasTexture(cv), fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); const f = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ map: t, transparent: true })); own.push(m, f); g.add(m, f); this.scene.add(g);
    this.pod = { g, a, t, own }; this.pt = 0; this.cf = 0; this.group.visible = false; this.C.set = 0; this.B = { x0: -7, x1: 7, z0: -5, z1: 6, y: 2.4, yt: 2 }; this.fitKey = ''; this.info = {}; this._festive(); this.crId = 0; this.fx?.clear?.();
  }
  _podStep(dt) {
    this.pt += dt; const t = this.pt, S = this._ps ||= { speed: 0, act: 0, actMs: 0, flags: 0, moveDir: 0 };
    for (const p of this.pod.a) { const u = (t * (1.5 - p.i * .18) + p.i * .37) % 2, hop = p.i === 0 ? abs(sin(t * 4.2)) * .42 : u < .5 ? sin(u * 2 * PI) * .22 : 0; S.act = p.i === 0 && u > 1 && u < 1.45 ? 7 : p.i === 1 && u < .3 ? 1 : p.i === 2 && u > 1.2 && u < 1.6 ? 4 : 0; S.actMs = S.act ? (S.act === 7 ? u - 1 : S.act === 1 ? u : u - 1.2) * 1000 | 0 : 0; p.actor.o.position.y = p.h + hop; p.actor.o.rotation.y = p.i === 0 ? sin(t * 1.3) * .5 : (p.i === 1 ? .3 : -.3) + sin(t * 2 + p.i) * .12; p.actor.update(dt, S); this._mark(p.x, p.h + .03, 0, .6, 0, 0, 0, .45 - hop * .4); }
    if (this.pod.a[0]) { const A = this.pod.a[0].actor; this.cr.visible = true; this.cr.position.set(0, A.o.position.y + A.H + .55, 0); this.cr.rotation.y = t * 2; }
    if (this.fx && (this.cf -= dt) < 0) { this.cf = .32; this.fx.confetti((Math.random() - .5) * 9, 3.6 + Math.random() * 1.5, -1.5 + Math.random() * 3, 16, .8); }
  }

  /** каждый кадр. me и ents это записи бойцов {id,x,y,z,out,big,actor}; ents массив, Map или любой перебор. t секунды раунда,
   *  renderT время сервера, на которое сейчас рисуем (как у бойцов); platT то же для платформ, если их надо показывать раньше */
  update(dt, { me = null, ents = null, phase = '', t = 0, renderT, platT } = {}) {
    dt = min(dt, .1); this.clock += dt; this.uT.value = this.clock % 3600; const T = renderT ?? (this.lastT === null ? this.clock : (this.auto = (this.auto ?? this.lastT) + dt, this.auto += cl(this.lastT - .1 - this.auto, -.2, .2) * min(1, dt * 5), abs(this.lastT - this.auto) > 1 ? this.auto = this.lastT - .1 : this.auto));
    if (phase && phase !== this.phase) this.phase = phase; if (ents instanceof Map) { const L = this.L_ ||= []; L.length = 0; for (const e of ents.values()) L.push(e); ents = L; } else if (ents && !Array.isArray(ents)) ents = [...ents];
    this.group.visible = !this.pod; this._platStep(dt, platT ?? T); this.cr.visible = false;
    if (this.pod) { this.mn = 0; this._podStep(dt); }
    else {
      this._objStep(dt, T);
      let mb = 1; for (const e of ents || []) if (!this._out(e)) { const big = this._big(e); if (me && e.id === me.id) mb = e.fl & 4096 ? 1.6 : big; if (e._sf !== this.fr) this.shadow(e, .62 * big); if (e.id === this.crId) { this.cr.visible = true; this.cr.position.set(e.x, e.y + (e.actor?.H || 1.6) * big + .75 + sin(this.clock * 4) * .08, e.z); this.cr.rotation.y = this.clock * 2; } for (const b of this.P.values()) if (b.bounce && b.sq < .4 && abs(e.x - b.x) < b.hw && abs(e.z - b.z) < b.hd && e.y - b.y - b.hh < .25 && e.y > b.y) b.sq = 1; }
      if (me && !me.out) this.ring(me, 1.05 * mb);
    }
    this._camera(dt, me, ents, this.phase);
    this.mP.needsUpdate = this.mK.needsUpdate = true; this.mg.instanceCount = this.mn; this.mn = 0; this.fr = (this.fr | 0) + 1;
    const cp = this.cam.position; this.eu.uCam.value.copy(cp); this.du.uCam.value.copy(cp); this.gr.position.x = cp.x; this.gr.position.z = cp.z - 60; this.uPx.value.x = 2 * Math.tan(this.cam.fov * PI / 360) / this.Hh(); this.du.uS.value = this.Hh() * min(2, globalThis.devicePixelRatio || 1) / (2 * Math.tan(this.cam.fov * PI / 360));
    if (this.info?.follow) { const z0 = Math.round((this.C.z) / 24) * 24; this._off(0, z0); const c = Math.round(cp.z / 9) * 9; this.city.position.z = c; this.trees.position.z = Math.round(cp.z / 90) * 90; } else { this._off(this.phase === 'menu' ? 59.6 : 0, 0); this.city.position.z = 0; this.trees.position.z = 0; }
    { const q = this.phase === 'menu' || this.phase === 'podium'; this.dec.visible = q; this.pts.visible = q; }
    if ((this.bt += dt) > 7) { this.bt = 0; this.bk = ((this.bk ?? -1) + 1) % 3; if (this.scr[this.bk].on) this._bb(this.bk); }
  }
  dispose() {
    this.podium(null); for (const o of this.O.values()) this._drop(o); for (const I of this.I.values()) for (const p of I.parts || []) p.im.dispose(); const all = [this.group, this.pm, this.lm, this.mm, this.cr, this.sky, this.gr, this.city, this.trees, this.dec, this.pts, this.hemi, this.sun]; this.scene.remove(...all);
    for (const r of all) r.traverse?.(m => { m.geometry?.dispose?.(); if (m.isMesh && m.parent !== this.group) m.material?.dispose?.(); }); this.tt.dispose(); for (const t of this.txt?.values() || []) t.x.dispose(); this.tP.dispose(); this.tN.dispose(); if (this.fx) this.fx.floor = null;
  }
}
export const STYLES = Object.keys(ST), PATTERNS = PN, ENVS = Object.keys(ENV);
