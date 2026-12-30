// Эффекты ударов и приёмов. Два меша на всё: точки (частицы) и листы (кольца, звёзды, конусы).
// В кадре ничего не создаётся: только запись в готовые массивы.
import { CH } from '../shared/const.js';
const THREE = globalThis.THREE, PI = Math.PI, sin = Math.sin, cos = Math.cos, hyp = Math.hypot, R = Math.random;
const rr = (a, b) => a + (b - a) * R();
const NP = 700, NQ = 44, NE = 16;
// форма частицы
const SOFT = 0, SQ = 1, PLUS = 2, STAR = 3, PUFF = 4, SPARK = 5;
// форма листа
const RING = 0, BURST = 1, CONE = 2, CRACK = 3, SHIELD = 4, SWIRL = 5, GLOW = 6, ARC = 7;
const C = { wht: [1, 1, 1], yel: [1, .88, .29], org: [1, .55, .16], red: [.95, .22, .18], ice: [.72, .88, 1], blu: [.35, .65, 1], grn: [.4, .95, .45], pur: [.68, .34, .95], pnk: [1, .45, .8], gry: [.62, .66, .76], dst: [.82, .87, .97], brn: [.5, .34, .2], blk: [.16, .15, .22], tox: [.5, .8, .12] };
const CONF = [C.yel, C.red, C.grn, C.blu, C.pnk, C.wht];
// чем брызжет каждый снаряд
const PCOL = { snow: [C.wht, C.ice], bottle: [C.grn, C.ice], candy: [C.red, C.yel, C.pnk], cup: [C.wht, C.brn], micro: [C.gry, C.yel], chak: [C.yel, C.org], star: [C.yel, C.wht], heel: [C.red, C.pnk], pie: [C.org, C.brn], brick: [C.red, C.org], gift: CONF, shroom: [C.pur, C.tox], leaf: [C.grn, C.tox], dumpling: [C.wht, C.yel], mug: [C.wht, C.brn], pine: [C.grn, C.brn], mud: [C.brn, C.blk], bone: [C.wht, C.gry], fish: [C.ice, C.blu], cheese: [C.yel, C.org], nut: [C.brn, C.org], carrot: [C.org, C.grn], truck: [C.org, C.gry, C.yel] };

export class FX {
  constructor(scene, camera) {
    this.scene = scene; this.cam = camera; this.shake = 0; this.t = 0; this.uPx = { value: 700 }; this.lastFlash = -9;
    // --- частицы
    const P = this.P = { n: 0, live: 0, x: new Float32Array(NP * 3), c: new Float32Array(NP * 4), s: new Float32Array(NP * 4), v: new Float32Array(NP * 3), life: new Float32Array(NP), max: new Float32Array(NP), g: new Float32Array(NP), dr: new Float32Array(NP), s0: new Float32Array(NP), s1: new Float32Array(NP), w: new Float32Array(NP), fl: new Float32Array(NP) };
    const g = this.pg = new THREE.BufferGeometry(), at = (geo, n, a, k) => { const b = new THREE.BufferAttribute(a, k); b.usage = THREE.DynamicDrawUsage; geo.setAttribute(n, b); return b; };
    this.pa = [at(g, 'position', P.x, 3), at(g, 'col', P.c, 4), at(g, 'sh', P.s, 4)]; // sh: размер, форма, поворот, прибавка света
    const com = { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
    this.pm = new THREE.Points(g, new THREE.ShaderMaterial({ ...com, uniforms: { uPx: this.uPx },
      vertexShader: `attribute vec4 col,sh;uniform float uPx;varying vec4 c;varying vec3 k;void main(){c=col;k=sh.yzw;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(sh.x*uPx/max(.2,-p.z),0.,260.);if(col.a<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
      fragmentShader: `varying vec4 c;varying vec3 k;void main(){vec2 p=(gl_PointCoord-.5)*2.;p.y=-p.y;float s=sin(k.y),o=cos(k.y);p=mat2(o,s,-s,o)*p;float r=length(p),a=0.,ink=0.;
        if(k.x<.5){a=pow(max(0.,1.-r),1.6);}
        else if(k.x<1.5){float d=max(abs(p.x),abs(p.y));a=step(d,.66);ink=step(.46,d);}
        else if(k.x<2.5){float d=min(max(abs(p.x),abs(p.y)*3.),max(abs(p.x)*3.,abs(p.y)));a=step(d,.92);d=min(max(abs(p.x)*1.3,abs(p.y)*4.8),max(abs(p.x)*4.8,abs(p.y)*1.3));ink=step(.92,d);}
        else if(k.x<3.5){float d=pow(abs(p.x),.6)+pow(abs(p.y),.6);a=step(d,.98);ink=step(.74,d);}
        else if(k.x<4.5){vec2 q=floor(p*7.+.5)/7.;r=length(q);a=step(r,.86);ink=step(.0,r-.6-q.y*.2)*.55;}
        else{float d=abs(p.y)*4.5+abs(p.x);a=step(d,.95);}
        a*=c.a;if(a<.01)discard;vec3 q=c.rgb*(1.-ink*.62);gl_FragColor=vec4(q*a,a*(1.-k.z));}` }));
    this.pm.frustumCulled = false; this.pm.renderOrder = 8; this.pm.name = 'fx_p';
    // --- листы
    const Q = this.Q = { n: 0, live: 0, x: new Float32Array(NQ * 12), c: new Float32Array(NQ * 16), s: new Float32Array(NQ * 16), life: new Float32Array(NQ), max: new Float32Array(NQ), px: new Float32Array(NQ), py: new Float32Array(NQ), pz: new Float32Array(NQ), r0: new Float32Array(NQ), r1: new Float32Array(NQ), rot: new Float32Array(NQ), flat: new Uint8Array(NQ), kind: new Uint8Array(NQ), par: new Float32Array(NQ), a: new Float32Array(NQ), col: new Float32Array(NQ * 3) };
    const h = this.qg = new THREE.BufferGeometry(), uv = [], ix = [];
    for (let i = 0; i < NQ; i++) { uv.push(-1, -1, 1, -1, 1, 1, -1, 1); const b = i * 4; ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    this.qa = [at(h, 'position', Q.x, 3), at(h, 'col', Q.c, 4), at(h, 'sh', Q.s, 4)]; h.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); h.setIndex(ix); // sh: форма, прогресс, параметр, зерно
    this.qm = new THREE.Mesh(h, new THREE.ShaderMaterial({ ...com, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
      vertexShader: 'attribute vec4 col,sh;varying vec4 c,k;varying vec2 v;void main(){c=col;k=sh;v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec4 c,k;varying vec2 v;float h(float n){return fract(sin(n*91.7+k.w*7.3)*4375.5);}
        void main(){float r=length(v),a=0.,ad=0.,A=atan(v.x,v.y),t=k.y;vec3 q=c.rgb;if(r>1.)discard;
        if(k.x<.5){float w=mix(.30,.05,t)*k.z;a=step(1.-w,r);float e=smoothstep(.0,1.-w,r)*.32*(1.-t);q=mix(q,vec3(1.),step(1.-w*.45,r)*.5*(1.-t));if(a<.5){a=e;ad=.6;}}
        else if(k.x<1.5){float n=k.z,s=A/6.2832*n,i=floor(s),f=abs(fract(s)-.5)*2.;float L=.58+.42*h(i);float d=r/L,w=1.-f;float e=.30+.7*pow(w,1.4);a=step(d,e);q=mix(c.rgb,vec3(1.),step(d,e*.62));q*=1.-.72*step(e*.90,d);float hole=smoothstep(.35,1.,t);a*=step(hole*.95,r/e+.001);}
        else if(k.x<2.5){if(abs(A)>k.z)discard;float w=fract(r*3.2-t*3.);float b=step(.55,w),e=min(1.,step(w,.63)+step(.93,w));q=mix(mix(q,vec3(1.),smoothstep(.66,.95,w)*.45),q*.3,b*e);a=(b*.8+.2)*(1.-smoothstep(.72,1.,r))*step(r,.12+t*1.7)*smoothstep(.04,.16,r);a*=1.-smoothstep(k.z*.86,k.z,abs(A))*step(k.z,3.);ad=.05;}
        else if(k.x<3.5){float n=9.,s=A/6.2832*n,i=floor(s);float f=abs(fract(s)-.5+(h(i+floor(r*7.)*3.)-.5)*.32);float L=.55+.45*h(i+40.);float w=.12*(1.-r/L)+.012;a=step(f,w/(.25+r))*step(r,L)*.8;q=vec3(.12,.13,.22);a=max(a,smoothstep(.42,0.,r)*.35);}
        else if(k.x<4.5){float s=abs(v.x)*.92+abs(v.y)*.5;s=max(s,abs(v.y));a=step(s,.86);float e=step(.70,s);q=mix(c.rgb*.8,mix(c.rgb,vec3(1.),.45),e)*(1.-.6*step(.815,s));a*=e*.95+.22*(1.-e)+step(.86,fract((v.x+v.y)*1.6+t*2.))*.3;}
        else if(k.x<5.5){float s=fract(A/6.2832*3.+r*1.6-t*2.2);a=smoothstep(.45,.8,s)*smoothstep(1.,.75,r)*smoothstep(.05,.3,r)*.85;ad=.4;}
        else if(k.x<6.5){a=pow(1.-r,2.);ad=.85;}
        else{float x=A+3.1416-fract(t*1.6)*6.2832;x=mod(x,6.2832);float tail=1.-x/k.z;a=step(0.,tail)*step(.62+.28*(1.-tail),r)*step(r,.98)*mix(.5,1.,tail);q=mix(q,vec3(1.),step(.80,r));q*=1.-.65*min(1.,step(.95,r)+step(r,.655+.28*(1.-tail)));}
        a*=c.a;if(a<.01)discard;gl_FragColor=vec4(q*a,a*(1.-ad));}` }));
    this.qm.frustumCulled = false; this.qm.renderOrder = 7; this.qm.name = 'fx_q';
    // --- длящиеся источники (лечение, вертушка, рывок)
    this.E = Array.from({ length: NE }, () => ({ t: 0, d: 0, k: '', o: null, x: 0, z: 0, yaw: 0, r: 1, acc: 0, col: C.wht }));
    this.ei = 0; this.v = new THREE.Vector3(); this.u = new THREE.Vector3(); this.f = new THREE.Vector3(); this.sz = new THREE.Vector2();
    this.pm.onBeforeRender = (r, s, c) => { r.getDrawingBufferSize(this.sz); this.uPx.value = this.sz.y * c.projectionMatrix.elements[5] * .5; };
    scene.add(this.qm, this.pm);
  }
  // частица: место, скорость, цвет, размеры начало/конец, жизнь, форма, тяжесть, торможение, добавка света
  p(x, y, z, vx, vy, vz, col, s0, s1, life, sh = SQ, g = 9, dr = 1, add = 0, a = 1) {
    const P = this.P, i = P.n, j = i * 3, k = i * 4; P.n = (i + 1) % NP;
    P.x[j] = x; P.x[j + 1] = y; P.x[j + 2] = z; P.v[j] = vx; P.v[j + 1] = vy; P.v[j + 2] = vz; P.life[i] = P.max[i] = life; P.g[i] = g; P.dr[i] = dr; P.s0[i] = s0; P.s1[i] = s1; P.fl[i] = a;
    P.c[k] = col[0]; P.c[k + 1] = col[1]; P.c[k + 2] = col[2]; P.c[k + 3] = a; P.s[k] = s0; P.s[k + 1] = sh; P.s[k + 2] = sh === PLUS || sh === SOFT || sh === PUFF ? 0 : R() * 6.28; P.s[k + 3] = add; P.w[i] = sh === SQ || sh === STAR ? rr(-9, 9) : 0;
  }
  // лист: flat=1 на земле (поворот yaw), 0 лицом к камере
  q(kind, x, y, z, r0, r1, life, col, { flat = 0, rot = 0, par = 1, a = 1 } = {}) {
    const Q = this.Q, i = Q.n; Q.n = (i + 1) % NQ; Q.kind[i] = kind; Q.px[i] = x; Q.py[i] = y; Q.pz[i] = z; Q.r0[i] = r0; Q.r1[i] = r1; Q.life[i] = Q.max[i] = life; Q.flat[i] = flat; Q.rot[i] = rot; Q.par[i] = par; Q.a[i] = a; Q.col.set(col, i * 3);
    const s = R() * 10; for (let j = 0; j < 4; j++) Q.s[(i * 4 + j) * 4 + 3] = s;
  }
  // яркий всполох не чаще 3 раз в секунду на весь экран
  flashOK() { if (this.t - this.lastFlash < .36) return false; this.lastFlash = this.t; return true; }
  bump(x, z, k) { const c = this.cam.position, d = hyp(x - c.x, z - c.z); this.shake = Math.min(1, Math.max(this.shake, k * Math.max(0, 1 - d / 26))); }
  spray(x, y, z, n, cols, sp, s, life, sh = SQ, up = 1, g = 11) { for (let i = 0; i < n; i++) { const a = R() * 6.283, v = sp * rr(.35, 1), c = cols[(R() * cols.length) | 0]; this.p(x, y, z, sin(a) * v, sp * up * rr(.2, 1), cos(a) * v, c, s * rr(.6, 1.2), s * .35, life * rr(.6, 1.1), sh, g, 1.4); } }
  puffs(x, y, z, n, col, sp, s, life, up = .8) { for (let i = 0; i < n; i++) { const a = i / n * 6.283 + R() * .6, v = sp * rr(.6, 1.1); this.p(x + sin(a) * .15, y, z + cos(a) * .15, sin(a) * v, up * rr(.3, 1.2), cos(a) * v, col, s * .55, s * rr(.9, 1.35), life * rr(.7, 1.1), PUFF, -.3, 3.2, 0, .85); } }
  emit(k, d, x, z, o = null, r = 1, col = C.wht, yaw = 0) { const e = this.E[this.ei = (this.ei + 1) % NE]; e.k = k; e.t = 0; e.d = d; e.x = x; e.z = z; e.o = o; e.r = r; e.col = col; e.yaw = yaw; e.acc = 0; }

  hit(x, y, z, { heavy, block } = {}) {
    if (block) { this.q(SHIELD, x, y, z, .55, .85, .24, C.blu, { a: .95 }); for (let i = 0; i < 7; i++) { const a = R() * 6.28; this.p(x, y, z, sin(a) * 4, rr(0, 4), cos(a) * 4, i & 1 ? C.wht : C.ice, .3, .08, .28, SPARK, 8, 2, .4); } return; }
    const s = heavy ? 1.15 : .72;
    this.q(BURST, x, y, z, s * .55, s, heavy ? .26 : .18, heavy ? C.org : C.yel, { rot: R() * 6, par: heavy ? 11 : 8 });
    const n = heavy ? 14 : 7;
    for (let i = 0; i < n; i++) { const a = R() * 6.283, v = rr(2, heavy ? 7.5 : 5); this.p(x, y, z, sin(a) * v, rr(-.5, heavy ? 6 : 4), cos(a) * v, i % 3 ? C.yel : C.wht, .17, .05, rr(.22, .45), i % 2 ? STAR : SQ, 12, 1.5); }
    if (heavy) { this.q(RING, x, y, z, .4, 1.7, .28, C.wht, { par: .7, a: .8 }); this.puffs(x, .15, z, 6, C.dst, 3, .55, .5); }
  }
  boom(x, z, proj) {
    const cols = PCOL[proj] || CONF;
    if (proj === 'gift' || proj === 'truck') {
      const k = proj === 'truck' ? 1.45 : 1; if (this.flashOK()) this.q(GLOW, x, .9, z, 1.6 * k, 2.6 * k, .22, C.org, { a: .7 });
      this.q(BURST, x, 1, z, .8 * k, 1.9 * k, .3, C.org, { rot: R() * 6, par: 12 }); this.q(RING, x, .06, z, .5, 3 * k, .42, C.yel, { flat: 1 }); this.q(CRACK, x, .05, z, 1.5 * k, 1.6 * k, 1.8, C.blk, { flat: 1, rot: R() * 6, a: .7 });
      for (let i = 0; i < 9; i++) { const a = R() * 6.28, v = rr(1, 3.4) * k; this.p(x, .7, z, sin(a) * v, rr(1, 3.4), cos(a) * v, i % 3 === 0 ? C.org : i % 3 === 1 ? C.gry : C.blk, .5 * k, rr(1, 1.5) * k, rr(.45, .85), PUFF, -1, 2.6, 0, .9); }
      this.spray(x, .8, z, 20, cols, 7 * k, .19, .8, SQ, 1); this.bump(x, z, .55 * k); return;
    }
    this.q(BURST, x, 1, z, .3, .7, .16, cols[0], { rot: R() * 6, par: 7, a: .95 }); this.spray(x, 1, z, 11, cols, 4.2, proj === 'snow' ? .22 : .16, .55, proj === 'star' ? STAR : SQ, .8); if (proj === 'snow' || proj === 'mud' || proj === 'shroom' || proj === 'pie') this.puffs(x, 1, z, 5, cols[0], 1.6, .5, .4, .3);
  }
  slam(x, z, r = 4) {
    this.q(CRACK, x, .05, z, r * .75, r * .85, 2, C.blk, { flat: 1, rot: R() * 6, a: .85 }); this.q(RING, x, .08, z, .6, r, .38, C.yel, { flat: 1, par: 1.1 }); this.q(RING, x, .07, z, .2, r * .72, .5, C.wht, { flat: 1, par: .8, a: .7 });
    const n = 16; for (let i = 0; i < n; i++) { const a = i / n * 6.283, v = r * 2.3; this.p(x + sin(a) * .6, .2, z + cos(a) * .6, sin(a) * v, rr(.4, 1.6), cos(a) * v, C.dst, .45, rr(.9, 1.3), rr(.45, .7), PUFF, -.2, 3.4, 0, .9); }
    this.spray(x, .1, z, 22, [C.wht, C.ice, C.gry], 5, .2, .85, SQ, 1.5, 13); this.bump(x, z, .8);
  }
  yell(x, z, yaw, r = 7, arc = 1.3, col = C.ice) {
    const h = arc >= 3 ? 3.2 : arc / 2 + (arc > 1.45 ? .1 : 0); this.q(CONE, x, .1, z, r, r, .6, col, { flat: 1, rot: yaw, par: h, a: .9 }); this.q(CONE, x, .55, z, r * .7, r * .7, .4, col, { flat: 1, rot: yaw, par: h, a: .5 });
    for (let i = 0; i < 14; i++) { const a = yaw + rr(-1, 1) * Math.min(h, PI), v = rr(5, 10); this.p(x + sin(a) * .6, rr(.7, 1.6), z + cos(a) * .6, sin(a) * v, rr(-.3, .8), cos(a) * v, i % 3 ? col : C.wht, .3, .12, rr(.3, .55), i % 2 ? STAR : SQ, 1, 1.4, .3); }
    this.bump(x, z, .3);
  }
  heal(o) { if (!o) return; const p = o.position || o; this.q(RING, p.x, .07, p.z, .3, 1.5, .6, C.grn, { flat: 1 }); this.emit('heal', .9, p.x, p.z, o.position ? o : null, .7); }
  buffOn(x, z, col = C.org, o = null) { this.q(RING, x, .07, z, 1.6, .5, .45, col, { flat: 1, par: 1.2 }); this.q(RING, x, 1, z, .3, .95, .4, C.yel, { par: .7, a: .8 }); this.emit('buff', .7, x, z, o, .65, col); }
  dash(x, z, yaw, dist = 6) { this.puffs(x, .2, z, 8, C.dst, 2.6, .75, .55); this.spray(x, .15, z, 10, [C.wht, C.ice], 3.5, .17, .5, SQ, .8); if (yaw != null) this.emit('dash', .26, x, z, null, dist, C.ice, yaw); }
  dust(x, z) { this.puffs(x, .12, z, 6, C.dst, 1.9, .55, .45, .5); this.spray(x, .1, z, 5, [C.wht], 2.4, .13, .4, SQ, .7); }
  kill(x, z) {
    this.q(BURST, x, 1.1, z, .7, 1.7, .32, C.yel, { rot: R() * 6, par: 13 }); this.q(RING, x, .07, z, .4, 2.6, .5, C.yel, { flat: 1 });
    for (let i = 0; i < 38; i++) { const a = R() * 6.283, v = rr(1, 5); this.p(x, 1.2, z, sin(a) * v, rr(3.5, 8.5), cos(a) * v, CONF[i % 6], rr(.15, .24), .13, rr(1, 1.8), i % 5 ? SQ : STAR, 9, 1.7); }
    this.puffs(x, .5, z, 7, C.wht, 1.8, .8, .6); this.bump(x, z, .4);
  }
  trap(x, z) { this.q(BURST, x, .5, z, .4, 1.05, .22, C.red, { rot: R() * 6, par: 9 }); this.q(RING, x, .07, z, .2, 1.4, .35, C.red, { flat: 1 }); for (let i = 0; i < 12; i++) { const a = R() * 6.28; this.p(x, .3, z, sin(a) * 3.4, rr(2, 6), cos(a) * 3.4, i & 1 ? C.yel : C.gry, .26, .06, rr(.3, .5), SPARK, 12, 1.2, .3); } this.bump(x, z, .3); }
  blink(x, z) { this.q(SWIRL, x, 1, z, 1.3, .3, .4, C.pur, { a: 1 }); this.q(SWIRL, x, .07, z, 1.6, .5, .5, C.pur, { flat: 1 }); for (let i = 0; i < 14; i++) { const a = R() * 6.28; this.p(x + sin(a) * .5, rr(.2, 1.9), z + cos(a) * .5, sin(a) * 1.4, rr(.4, 2), cos(a) * 1.4, i % 3 ? C.pur : C.blk, .24, .06, rr(.35, .6), SQ, -1, 2); } this.puffs(x, .6, z, 5, C.blk, 1.2, .8, .45); }
  invis(x, z) { this.q(RING, x, 1, z, 1.3, .2, .35, C.ice, { par: .8, a: .7 }); this.puffs(x, .4, z, 6, C.dst, .9, .95, .6, .8); this.puffs(x, 1.2, z, 6, C.ice, .8, .85, .55, .8); for (let i = 0; i < 8; i++) this.p(x + rr(-.5, .5), rr(.3, 1.8), z + rr(-.5, .5), 0, rr(.3, 1), 0, C.wht, .22, .04, rr(.4, .8), STAR, -.5, 1); }
  pull(x, z, yaw, d = 10) { const h = .42; this.q(CONE, x, .1, z, d, d * .85, .5, C.blu, { flat: 1, rot: yaw, par: h, a: .8 }); for (let i = 0; i < 20; i++) { const a = yaw + rr(-h, h) * .8, r = rr(.4, 1) * d; this.p(x + sin(a) * r, rr(.5, 1.6), z + cos(a) * r, -sin(a) * r * 2.3, 0, -cos(a) * r * 2.3, i % 3 ? C.blu : i & 1 ? C.red : C.wht, .32, .1, .4, i & 1 ? SQ : SPARK, 0, .2, .2); } }
  spin(x, z, r = 2.4, d = 1.5, o = null) { this.emit('spin', d, x, z, o, r, C.ice); }

  /** kind из CH[].sk.kind; ch индекс бойца; obj необязательно: группа бойца, чтобы эффект ехал за ним. */
  skill(kind, ch, x, z, yaw = 0, obj = null) {
    const s = (CH[ch] && CH[ch].sk.kind === kind && CH[ch].sk) || {}, k = CH[ch] ? CH[ch].k : '';
    switch (kind) {
      case 'dash': this.dash(x, z, yaw, s.dist || 6); break;
      case 'slam': this.slam(x, z, s.r || 4); break;
      case 'yell': this.yell(x, z, yaw, s.r || 7, s.arc || 1.3, k === 'sha' ? C.tox : k === 'dog' ? C.org : C.blu); break;
      case 'shot': { const fx = x + sin(yaw) * .9, fz = z + cos(yaw) * .9; this.q(BURST, fx, 1.2, fz, .3, .75, .16, (PCOL[s.proj] || CONF)[0], { par: 8, rot: R() * 6 }); this.puffs(fx, 1, fz, s.proj === 'truck' ? 10 : 4, C.dst, s.proj === 'truck' ? 3.4 : 1.5, s.proj === 'truck' ? 1 : .5, .4); break; }
      case 'heal': this.q(GLOW, x, 1, z, .8, 1.7, .6, C.grn, { a: .55 }); if (obj) this.heal(obj); break;
      case 'buff': this.buffOn(x, z, k === 'hare' ? C.pnk : C.org, obj); break;
      case 'spin': this.spin(x, z, s.r || 2.4, s.dur || 1.5, obj); break;
      case 'trap': this.q(RING, x, .07, z, 1.1, .4, .35, C.gry, { flat: 1 }); this.dust(x, z); break;
      case 'blink': this.blink(x, z); break;
      case 'invis': this.invis(x, z); break;
      case 'pull': this.pull(x, z, yaw, s.rng || 10); break;
    }
  }

  update(dt) {
    dt = Math.min(dt, .1); this.t += dt; this.shake = this.shake < .004 ? 0 : this.shake * Math.exp(-dt * 6.5) - Math.min(this.shake * .5, dt * .12);
    for (const e of this.E) {
      if (!e.k) continue; e.t += dt; if (e.t > e.d) { e.k = ''; e.o = null; continue; }
      if (e.o) { e.x = e.o.position.x; e.z = e.o.position.z; } e.acc += dt;
      if (e.k === 'heal') while (e.acc > .045) { e.acc -= .045; const a = R() * 6.28, r = e.r * rr(.4, 1); this.p(e.x + sin(a) * r, rr(.2, 1.1), e.z + cos(a) * r, 0, rr(1.2, 2.2), 0, R() < .25 ? C.wht : C.grn, .34, .2, rr(.6, .9), PLUS, -.4, .5); }
      else if (e.k === 'buff') while (e.acc > .035) { e.acc -= .035; const a = R() * 6.28; this.p(e.x + sin(a) * e.r, .1, e.z + cos(a) * e.r, sin(a) * .3, rr(2.5, 4.5), cos(a) * .3, R() < .4 ? C.yel : e.col, .28, .05, rr(.35, .6), R() < .5 ? STAR : SQ, -1, .6, .25); }
      else if (e.k === 'dash') while (e.acc > .03) { e.acc -= .03; const d = e.t / e.d * e.r, x = e.x + sin(e.yaw) * d, z = e.z + cos(e.yaw) * d; this.p(x + rr(-.2, .2), .2, z + rr(-.2, .2), rr(-.8, .8), rr(.4, 1.3), rr(-.8, .8), C.dst, .45, rr(.8, 1.1), rr(.35, .55), PUFF, -.2, 2, 0, .85); for (let i = 0; i < 2; i++) this.p(x, rr(.5, 1.6), z, sin(e.yaw) * -2, 0, cos(e.yaw) * -2, C.wht, .34, .05, .28, SPARK, 0, 1, .4); }
      else if (e.k === 'spin') while (e.acc > .11) { e.acc -= .11; const b = e.t * 16; this.q(ARC, e.x, .95, e.z, e.r * .92, e.r, .26, C.blu, { flat: 1, rot: b, par: 3.4, a: .9 }); for (let i = 0; i < 3; i++) { const a = R() * 6.28; this.p(e.x + sin(a) * e.r * .8, rr(.1, .9), e.z + cos(a) * e.r * .8, cos(a) * 5, rr(.5, 2), -sin(a) * 5, i ? C.wht : C.ice, .2, .08, .4, SQ, 6, 1.5); } }
    }
    const P = this.P, H = P.x, Vv = P.v; let live = 0;
    for (let i = 0; i < NP; i++) {
      if (P.life[i] <= 0) continue; live = 1; const l = P.life[i] -= dt, j = i * 3, k = i * 4;
      if (l <= 0) { P.c[k + 3] = 0; continue; }
      const q = Math.max(0, 1 - P.dr[i] * dt); Vv[j] *= q; Vv[j + 2] *= q; Vv[j + 1] = Vv[j + 1] * (P.g[i] > 0 ? 1 : q) - P.g[i] * dt; H[j] += Vv[j] * dt; H[j + 1] += Vv[j + 1] * dt; H[j + 2] += Vv[j + 2] * dt;
      if (H[j + 1] < .06 && P.g[i] > 0) { H[j + 1] = .06; Vv[j + 1] *= -.3; Vv[j] *= .6; Vv[j + 2] *= .6; P.w[i] *= .5; }
      const t = 1 - l / P.max[i]; P.s[k] = P.s0[i] + (P.s1[i] - P.s0[i]) * (1 - (1 - t) * (1 - t)); P.s[k + 2] += P.w[i] * dt; P.c[k + 3] = P.fl[i] * Math.min(1, (1 - t) * 3);
    }
    if (live || this.P.live) for (const a of this.pa) a.needsUpdate = true; this.pm.visible = !!live; P.live = live;
    const Q = this.Q, X = Q.x, m = this.cam.matrixWorld; this.v.setFromMatrixColumn(m, 0); this.u.setFromMatrixColumn(m, 1); this.f.setFromMatrixColumn(m, 2); live = 0;
    for (let i = 0; i < NQ; i++) {
      if (Q.life[i] <= 0) continue; live = 1; const l = Q.life[i] -= dt, b = i * 12; if (l <= 0) { for (let j = 0; j < 12; j++) X[b + j] = 0; continue; }
      const t = 1 - l / Q.max[i], e = 1 - (1 - t) ** 3, r = Q.r0[i] + (Q.r1[i] - Q.r0[i]) * e, co = cos(Q.rot[i]), si = sin(Q.rot[i]), x = Q.px[i], y = Q.py[i], z = Q.pz[i], al = Q.a[i] * (Q.kind[i] === BURST ? 1 : Math.min(1, (1 - t) * 2.2));
      for (let j = 0; j < 4; j++) {
        const u = j === 0 || j === 3 ? -r : r, v = j < 2 ? -r : r, o = b + j * 3, k = (i * 4 + j) * 4;
        if (Q.flat[i]) { X[o] = x + u * co + v * si; X[o + 1] = y; X[o + 2] = z - u * si + v * co; } // верх листа смотрит по yaw
        else { const p = u * co - v * si, w = u * si + v * co; X[o] = x + this.v.x * p + this.u.x * w + this.f.x * .45; X[o + 1] = y + this.v.y * p + this.u.y * w + this.f.y * .45; X[o + 2] = z + this.v.z * p + this.u.z * w + this.f.z * .45; }
        Q.c[k] = Q.col[i * 3]; Q.c[k + 1] = Q.col[i * 3 + 1]; Q.c[k + 2] = Q.col[i * 3 + 2]; Q.c[k + 3] = al; Q.s[k] = Q.kind[i]; Q.s[k + 1] = t; Q.s[k + 2] = Q.par[i];
      }
    }
    if (live || Q.live) for (const a of this.qa) a.needsUpdate = true; this.qm.visible = !!live; Q.live = live;
  }
  dispose() { this.scene.remove(this.pm, this.qm); for (const o of [this.pm, this.qm]) o.geometry.dispose(), o.material.dispose(); }
}
