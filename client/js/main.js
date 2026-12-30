// Склейка: загрузка, меню, бой, камера, предсказание своего бойца, показ чужих.
import { CH, BTN, ACT, ACTT, FL, DT, STAM } from '../shared/const.js';
import { PICKS } from '../shared/map.js';
import { stepMove, DODGE_V, DODGE_T } from '../shared/move.js';
import { Net, healthUrl } from './net.js';
import { UI } from './ui.js';
import { Input } from './input.js';
import { tg } from './tg.js';
import { audio } from './audio.js';
import { VoiceChat } from './voicechat.js';
import { PHR } from './phrases.js';
import { loadActors, Actor, portrait, makeProp } from './actors.js';
import { buildWorld, rayBlock } from './world.js';
import { FX } from './fx.js';

const $ = id => document.getElementById(id),
  clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  wrap = a => Math.atan2(Math.sin(a), Math.cos(a)),
  store = (k, v) => {
    try {
      if (v === undefined) return localStorage.getItem(k);
      localStorage.setItem(k, v);
    } catch (e) {}
    return null;
  };
const uid = store('lo_uid') || (() => { const u = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join(''); store('lo_uid', u); return u; })();
const V = new THREE.Vector3();

let ui, input, net, vc = null, world, fx, rnd, scene, cam, preview = null, state = 'load', ready = false;
let myId = -1, myCh = 0, ro = new Map(), now = 0, last = 0, acc = 0, seq = 0, err = { x: 0, z: 0 }, hist = [], me = null, round = { n: 1, left: 0, brk: 0 };
let off = null, deadT = 0, killer = null, offline = false, lostN = 0, menuYaw = 0.3, uiT = 0, stepT = 0, pcam = { x: 0, y: 3, z: 8, d: 5 }, autoQ = 0, slowF = 0, fpsN = 0;
const ents = new Map(), projs = new Map(), traps = new Map(), propPool = new Map();
const LAG = 0.13; // насколько в прошлом показываем чужих

// ---------- предметы в полёте и капканы
function prop(k) {
  const a = propPool.get(k);
  if (a && a.length) { const o = a.pop(); o.visible = true; return o; }
  const o = makeProp(k);
  scene.add(o);
  return o;
}
function freeProp(k, o) {
  o.visible = false;
  if (!propPool.has(k)) propPool.set(k, []);
  propPool.get(k).push(o);
}
// ---------- бойцы
function ent(id, ch) {
  let e = ents.get(id);
  if (e && e.ch !== ch) dropEnt(id), (e = null);
  if (!e) {
    const actor = new Actor(ch);
    scene.add(actor.o);
    e = { id, ch, actor, buf: [], x: 0, z: 0, yaw: 0, hp: CH[ch].hp, act: 0, ms: 0, fl: 0, sp: 0, dir: 0, say: null, sayT: 0, seen: now };
    ents.set(id, e);
    audio.load(ch);
  }
  return e;
}
function dropEnt(id) {
  const e = ents.get(id);
  if (!e) return;
  scene.remove(e.actor.o);
  e.actor.dispose();
  ents.delete(id);
  if (vc) vc.forget(id);
}
function clearAll() {
  for (const id of [...ents.keys()]) dropEnt(id);
  for (const [, p] of projs) freeProp(p.k, p.o);
  for (const [, o] of traps) freeProp('trap', o);
  projs.clear();
  traps.clear();
  me = null;
  hist = [];
  off = null;
  err.x = err.z = 0;
}
const rec = id => ro.get(id) || { id, n: '?', ch: 0, k: 0, d: 0, s: 0, b: 0 };
function setRo(list) {
  ro = new Map(list.map(r => [r.id, r]));
  for (const id of [...ents.keys()]) if (!ro.has(id)) dropEnt(id);
  ui.setRoster(list, myId);
}

// ---------- сообщения сервера
function onMsg(o) {
  if (o.t === 'hi') {
    clearAll();
    myId = o.id;
    seq = 0;
    lostN = 0;
    setRo(o.ro);
    setRound(o.round);
    (o.pk || []).forEach((v, i) => world.setPick(i, !!v));
    state = 'game';
    ui.alive();
    ui.game();
    if (ui.settings.hearAll) net.send({ t: 'opt', all: 1 });
    ui.status(offline ? 'Тренировка с ботами. Сервер не отвечает' : null);
    if (offline) setTimeout(() => offline && ui.status(null), 5000);
  } else if (o.t === 'ro') setRo(o.ro);
  else if (o.t === 's') onSnap(o);
  else if (o.t === 'ev') for (const e of o.e) onEv(e);
  else if (o.t === 'full') {
    leave();
    ui.toast('Мест нет. Попробуй через минуту');
  }
}
function setRound(r) {
  round = { n: r.n, left: r.left, brk: r.brk };
  ui.round(round);
}
function onSnap(o) {
  if (state !== 'game') return;
  const T = o.k / 30, d = now - T;
  off = off == null || Math.abs(d - off) > 1 ? d : d < off ? d : off + (d - off) * 0.02;
  for (const a of o.p) {
    const [id, x, z, yaw, hp, act, ms, fl] = a, r = ro.get(id);
    if (!r) continue;
    const e = ent(id, r.ch);
    e.seen = now;
    if (id === myId) onMe(e, o, a);
    e.hpT = hp;
    const b = e.buf;
    if (b.length && Math.hypot(x - b[b.length - 1].x, z - b[b.length - 1].z) > 5) b.length = 0;
    b.push({ T, x, z, yaw, hp, act, ms, fl });
    if (b.length > 24) b.shift();
  }
  for (const [id, e] of ents) if (now - e.seen > 1) dropEnt(id);
  // снаряды
  const s = new Set();
  for (const [id, k, x, z, yaw] of o.j || []) {
    s.add(id);
    let p = projs.get(id);
    if (!p) {
      p = { k, o: prop(k), x, z, yaw, t: 0, vx: 0, vz: 0, T };
      p.o.position.set(x, p.o.userData.y ?? 1.05, z);
      projs.set(id, p);
    } else {
      const dt = Math.max(0.03, T - p.T);
      p.vx = (x - p.x) / dt;
      p.vz = (z - p.z) / dt;
    }
    p.x = x;
    p.z = z;
    p.yaw = yaw;
    p.T = T;
    p.at = now;
  }
  for (const [id, p] of projs) if (!s.has(id)) freeProp(p.k, p.o), projs.delete(id);
  s.clear();
  for (const [id, x, z] of o.tr || []) {
    s.add(id);
    if (!traps.has(id)) {
      const t = prop('trap');
      t.position.set(x, 0, z);
      traps.set(id, t);
    }
  }
  for (const [id, t] of traps) if (!s.has(id)) freeProp('trap', t), traps.delete(id);
  if (o.r) setRound({ n: o.r[0], left: o.r[1], brk: o.r[2] });
  if (o.me && me) {
    const c = CH[me.ch];
    me.stam = me.stam == null ? o.me[0] : me.stam + (o.me[0] - me.stam) * 0.5;
    ui.me({ hp: me.hp, maxHp: c.hp, stam: me.stam, cd: o.me[1], cdMax: c.sk.cd, thr: o.me[2], thrMax: 2.5, ch: me.ch });
  }
}
// свой боец: сверяем предсказание с сервером
function onMe(e, o, [, x, z, yaw, hp, act, ms, fl]) {
  if (!me || me.ch !== e.ch) {
    me = { id: myId, x, z, yaw, vx: 0, vz: 0, kx: 0, kz: 0, act, at: ms / 1000, flags: fl, ch: e.ch, stam: 100, spd: 1, rush: null, hp, px: x, pz: z };
    hist = [];
    myCh = e.ch;
    if (!pcam.set) (input.yaw = Math.atan2(-x, -z)), (pcam.set = 1);
  }
  const wasDead = me.act === ACT.DEAD;
  me.hp = hp;
  // действие сервера главнее, но даём своему нажатию долететь
  if (!(me.pre && now < me.pre && act === ACT.IDLE)) {
    me.act = act;
    me.at = ms / 1000 + Math.min(0.2, net.ping / 2000);
    me.pre = 0;
  }
  me.flags = fl;
  const M = o.me || [];
  if (M[3] != null) me.spd = M[3];
  me.kx = M[6] || 0;
  me.kz = M[7] || 0;
  if (!me.pre) {
    const r = M[8];
    if (r && !me.rush) me.rush = { dx: r[0], dz: r[1], v: r[2], t: r[3] };
    else if (!r) me.rush = null;
    if (act && act !== ACT.HURT) me.yaw = yaw;
  }
  let h = null;
  while (hist.length && hist[0].q <= o.a) h = hist.shift();
  const dx = h ? x - h.x : x - me.x, dz = h ? z - h.z : z - me.z, m = Math.hypot(dx, dz);
  if (m > 3.5 || wasDead || act === ACT.DEAD) {
    me.x = me.px = x;
    me.z = me.pz = z;
    me.vx = me.vz = 0;
    err.x = err.z = 0;
    hist = [];
  } else if (m > 0.02 && (h || !hist.length)) {
    const k = m > 0.6 ? 0.6 : 0.3;
    me.x += dx * k;
    me.z += dz * k;
    me.px += dx * k;
    me.pz += dz * k;
    err.x -= dx * k;
    err.z -= dz * k;
    for (const q of hist) (q.x += dx * k), (q.z += dz * k);
  }
}
const posOf = id => {
  const e = ents.get(id);
  return e ? { x: e.x, z: e.z } : null;
};
function speak(id, i, force) {
  const e = ents.get(id), r = rec(id), t = (PHR[CH[r.ch].k] || [])[i];
  if (!t) return;
  const p = e ? { x: e.x, z: e.z, id } : { id };
  const s = audio.say(r.ch, i, p) || 0;
  if (e) {
    e.say = t;
    e.sayT = now + Math.max(2, s + 0.6);
    e.actor.setTalk(Math.max(1, s));
  }
  return t;
}
function onEv(e) {
  if (state !== 'game') return;
  switch (e.e) {
    case 'hit': {
      const v = ents.get(e.v), hv = !!e.h, x = v ? v.x : e.x, z = v ? v.z : e.z;
      fx.hit(x, 1.2, z, { heavy: hv, block: !!e.b });
      audio.play(e.b ? 'block' : hv ? 'heavy' : 'hit', { x, z });
      if (v && !e.b) v.actor.flash();
      if (e.v === myId) {
        const a = ents.get(e.a);
        if (a && e.a !== myId) ui.damage(wrap(input.yaw - Math.atan2(a.x - x, a.z - z)));
        tg.haptic(hv ? 'heavy' : 'medium');
        fx.shake = Math.max(fx.shake, hv ? 0.5 : 0.25);
      } else if (e.a === myId) {
        tg.haptic('light');
        ui.dmg && ui.dmg(e.d);
      }
      break;
    }
    case 'kill': {
      const v = ents.get(e.v);
      if (v) fx.kill(v.x, v.z), audio.play('death', { x: v.x, z: v.z });
      ui.feed(rec(e.a), rec(e.v));
      if (e.a === myId && e.v !== myId) {
        audio.play('kill', {});
        tg.haptic('success');
        if (e.s >= 3) ui.toast(e.s >= 7 ? `Серия ${e.s}. Легенда` : `Серия ${e.s}. Пошла жара`);
      }
      if (e.v === myId) {
        deadT = now + 3;
        killer = e.a !== e.v ? rec(e.a) : null;
        const L = killer ? PHR[CH[killer.ch].k] || [] : [];
        ui.death({ killer, phrase: L[Math.floor(Math.random() * Math.min(8, L.length))] || 'Лесник виноват', t: 3 });
        tg.haptic('error');
      }
      break;
    }
    case 'spawn': {
      const p = posOf(e.id);
      if (e.id === myId) {
        ui.alive();
        audio.play('spawn', {});
        pcam.set = 0;
        me = null;
      } else if (p) audio.play('spawn', { ...p, vol: 0.5 });
      const q = ents.get(e.id);
      if (q) q.buf.length = 0;
      break;
    }
    case 'skill': {
      const p = ents.get(e.id);
      if (!p) break;
      const s = CH[p.ch].sk, v = e.id === myId && me ? me.yaw : p.yaw;
      fx.skill(e.k, p.ch, p.x, p.z, v, p.actor.o);
      audio.play(e.k === 'shot' ? (s.proj === 'truck' ? 'truck' : 'throw') : e.k === 'spin' ? 'heavy' : e.k === 'trap' ? 'trapset' : e.k, { x: p.x, z: p.z });
      if (e.k === 'yell' || Math.random() < 0.25) speakSkill(p, s);
      break;
    }
    case 'pick': {
      const k = PICKS[e.i], p = posOf(e.id);
      world.setPick(e.i, false);
      if (p) audio.play(k[0] === 'ref' ? 'ref' : 'pick', p);
      if (e.id === myId) ui.toast({ sem: 'Семечки: +20 здоровья', tush: 'Тушёнка: +55 здоровья', chai: 'Чай: силы и скорость', ref: 'РЕФРЕФРЕФ! Урон выше' }[k[0]]), tg.haptic('light');
      break;
    }
    case 'pkon': world.setPick(e.i, true); break;
    case 'say': {
      const t = speak(e.id, e.i);
      if (t) { const r = rec(e.id); ui.chat(r.n, t, r.b ? '#8f99ad' : undefined); }
      break;
    }
    case 'chat': {
      const p = ents.get(e.id), r = rec(e.id);
      ui.chat(r.n, e.m);
      if (p) (p.say = e.m), (p.sayT = now + 3.5);
      break;
    }
    case 'boom': fx.boom(e.x, e.z, e.p); audio.play(e.p === 'gift' || e.p === 'truck' ? 'boom' : 'hit', { x: e.x, z: e.z, vol: 0.7 }); break;
    case 'trap': fx.trap(e.x, e.z); audio.play('trap', { x: e.x, z: e.z }); break;
    case 'round': audio.play('round', {}); ui.toast('Новый раунд. Счёт с нуля'); break;
    case 'end': ui.endRound(e.top, myId); audio.play('end', {}); break;
  }
}
// у крика и части приёмов звучит родная фраза, если она есть в списке бойца
function speakSkill(p, s) {
  const L = PHR[CH[p.ch].k] || [], n = t => t.toLowerCase().replace(/[^а-яё ]/g, '').trim(), i = L.findIndex(t => n(t) === n(s.n));
  if (i >= 0) speak(p.id, i);
}

// ---------- ввод и предсказание: 30 раз в секунду
function tick() {
  if (!me) return;
  const i = input.sample(input.yaw);
  if (i.b && !audio.ok) audio.unlock();
  const q = ++seq;
  net.send({ t: 'in', q, x: +i.x.toFixed(3), z: +i.z.toFixed(3), f: +i.f.toFixed(3), b: i.b });
  me.px = me.x;
  me.pz = me.z;
  if (me.act !== ACT.DEAD) {
    if (me.act !== ACT.IDLE) {
      me.at += DT;
      if (me.at > ACTT[me.act].d && me.act !== ACT.STUN) me.act = ACT.IDLE;
    }
    const pre = a => { me.act = a; me.at = 0; me.pre = now + 0.35; };
    if (me.act === ACT.IDLE && !round.brk) {
      if (i.b & BTN.ATK) pre(ACT.L1), audio.play('swing', { x: me.x, z: me.z });
      else if (i.b & BTN.HEAVY && me.stam > STAM.heavy) pre(ACT.HEAVY), audio.play('swing', { x: me.x, z: me.z, rate: 0.7 });
      else if (i.b & BTN.DODGE && me.stam > STAM.dodge) {
        pre(ACT.DODGE);
        const l = Math.hypot(i.x, i.z), dx = l > 0.2 ? i.x / l : Math.sin(i.f), dz = l > 0.2 ? i.z / l : Math.cos(i.f);
        me.rush = { dx, dz, v: DODGE_V, t: DODGE_T };
        audio.play('dodge', { x: me.x, z: me.z });
        fx.dust(me.x, me.z);
      }
    }
    stepMove(me, i, DT);
    hist.push({ q, x: me.x, z: me.z });
    if (hist.length > 90) hist.shift();
  }
  me.inp = i;
}

// ---------- кадр
function showEnts(dt) {
  const T = off == null ? 0 : now - off - LAG;
  for (const [id, e] of ents) {
    let x = e.x, z = e.z, act = 0, ms = 0;
    const b = e.buf, mine = id === myId && me;
    if (mine) {
      const a = clamp(acc / DT, 0, 1), k = Math.exp(-dt * 12);
      err.x *= k;
      err.z *= k;
      x = me.px + (me.x - me.px) * a + err.x;
      z = me.pz + (me.z - me.pz) * a + err.z;
      e.yaw = me.yaw;
      act = me.act;
      ms = me.at * 1000;
      e.fl = me.flags;
      if (me.inp && me.inp.b & BTN.BLOCK && act === 0) e.fl |= FL.BLOCK;
      e.hp = me.hp;
    } else if (b.length) {
      let i = b.length - 1;
      while (i > 0 && b[i].T > T) i--;
      const p = b[i], n = b[i + 1];
      if (n && T >= p.T) {
        const u = (T - p.T) / Math.max(1e-3, n.T - p.T);
        x = p.x + (n.x - p.x) * u;
        z = p.z + (n.z - p.z) * u;
        e.yaw = p.yaw + wrap(n.yaw - p.yaw) * u;
      } else {
        x = p.x;
        z = p.z;
        e.yaw = p.yaw;
      }
      act = p.act;
      ms = p.ms + Math.max(0, T - p.T) * 1000;
      if (n && n.act !== p.act && act && ms > ACTT[act].d * 1000) act = 0;
      e.fl = p.fl;
      e.hp = p.hp;
    }
    const vx = (x - e.x) / Math.max(dt, 1e-3), vz = (z - e.z) / Math.max(dt, 1e-3), s = Math.min(14, Math.hypot(vx, vz));
    e.sp += ((e.born ? s : 0) - e.sp) * Math.min(1, dt * 14);
    if (s > 0.4) e.dir = wrap(Math.atan2(vx, vz) - e.yaw);
    e.born = 1;
    e.x = x;
    e.z = z;
    // взмах чужих слышно с начала удара
    if (!mine && act !== e.act && (act === 1 || act === 2 || act === 3 || act === 4 || act === 7)) audio.play(act === 7 ? 'throw' : 'swing', { x, z, vol: 0.6, rate: act === 4 ? 0.7 : 1 });
    e.act = act;
    e.actor.o.position.set(x, 0, z);
    e.actor.o.rotation.y = e.yaw;
    e.actor.update(dt, { speed: e.sp, act, actMs: ms, flags: e.fl, moveDir: e.dir });
    if (vc && !mine) vc.setPos(id, x, z);
    if (mine && e.sp > 2 && !act && (stepT -= dt * e.sp) < 0) (stepT = 2.1), audio.play('step', { x, z, vol: 0.35 });
  }
  for (const [, p] of projs) {
    const a = Math.min(0.15, now - p.at);
    p.t += dt;
    const k = Math.min(1, dt * 25), q = p.o.position, big = p.k === 'truck';
    q.x += (p.x + p.vx * a - q.x) * k;
    q.z += (p.z + p.vz * a - q.z) * k;
    p.o.rotation.y = p.yaw;
    if (!big) p.o.rotation.x = p.t * 11;
  }
}
function camera(dt, yaw, tx, tz, H) {
  const por = innerHeight > innerWidth, want = (por ? 6.2 : 5.4) + Math.max(0, H - 2) * 1.6, py = 1.55 + Math.max(0, H - 2) * 0.6, pit = input.pitch;
  const cx = Math.cos(pit), side = por ? 0 : 0.45, rx = -Math.cos(yaw), rz = Math.sin(yaw);
  const ax = tx + rx * side, az = tz + rz * side;
  const gx = ax - Math.sin(yaw) * cx * want, gz = az - Math.cos(yaw) * cx * want, gy = py + Math.sin(pit) * want;
  const f = rayBlock(ax, az, py, gx, gz, gy), d = want * clamp(f - 0.04, 0.18, 1);
  pcam.d += (d - pcam.d) * Math.min(1, dt * (d < pcam.d ? 30 : 5));
  const y = Math.max(0.35, py + Math.sin(pit) * pcam.d);
  cam.position.set(ax - Math.sin(yaw) * cx * pcam.d, y, az - Math.cos(yaw) * cx * pcam.d);
  const s = fx.shake * 0.22;
  if (s > 0.002) cam.position.x += (Math.random() - 0.5) * s, (cam.position.y += (Math.random() - 0.5) * s);
  cam.lookAt(ax, py + 0.25, az);
}
function names() {
  const L = [], w = innerWidth, h = innerHeight;
  for (const [id, e] of ents) {
    const mine = id === myId;
    if (e.say && now > e.sayT) e.say = null;
    const d = Math.hypot(e.x - cam.position.x, e.z - cam.position.z);
    V.set(e.x, (e.actor.H || 1.8) + 0.35, e.z).project(cam);
    const r = rec(id), hid = e.fl & FL.INVIS && !mine;
    const vis = V.z < 1 && Math.abs(V.x) < 1.1 && Math.abs(V.y) < 1.15 && !hid && e.act !== ACT.DEAD && d < 38 && (!mine || !!e.say);
    if (!vis && !e.nv) continue;
    e.nv = vis;
    L.push({ id, n: r.n, x: (V.x * 0.5 + 0.5) * w, y: (0.5 - V.y * 0.5) * h, hp: e.hp, maxHp: CH[e.ch].hp, vis, say: e.say, voice: !!(e.fl & FL.VOICE), me: mine });
  }
  L.sort((a, b) => b.vis - a.vis);
  ui.names(L);
}
function frame(t) {
  requestAnimationFrame(frame);
  t /= 1000;
  const dt = Math.min(0.1, t - last);
  last = t;
  now = t;
  if (!ready || document.hidden) return;
  if (state === 'game') {
    input.update(dt);
    acc += dt;
    while (acc >= DT) (acc -= DT), tick();
    showEnts(dt);
    const m = ents.get(myId);
    if (m) {
      const k = killer && now < deadT && ents.get(killer.id);
      camera(dt, input.yaw, m.x, m.z, m.actor.H || 1.8);
      if (k) cam.lookAt(k.x, 1.4, k.z);
      world.occlude && world.occlude(m.x, m.z);
      audio.listener(m.x, m.z, input.yaw);
      if (vc) vc.listener(m.x, m.z, input.yaw);
    }
    names();
    if ((uiT -= dt) < 0) {
      uiT = 0.5;
      if (round.left > 0) round.left = Math.max(0, round.left - 0.5);
      ui.net(offline ? 0 : net.ping);
    }
    perf(dt);
  } else menuCam(dt);
  fx.update(dt);
  world.update(dt, cam, t);
  rnd.render(scene, cam);
}
// в меню выбранный боец стоит у костра, камера сдвинута так, чтобы он попал в #stage
function menuCam(dt) {
  menuYaw += dt * 0.35;
  if (!preview) return;
  const s = $('stage'), r = s && s.getBoundingClientRect(), w = innerWidth, h = innerHeight, H = Math.max(1.5, preview.H || 1.8);
  preview.o.rotation.y = Math.sin(menuYaw) * 0.6;
  preview.update(dt, { speed: 0, act: preview.pa || 0, actMs: preview.pa ? (now - preview.pt) * 1000 : 0, flags: 0, moveDir: 0 });
  if (preview.pa && now - preview.pt > ACTT[preview.pa].d) (preview.pa = 0), (preview.pn = now + 2.5);
  if (!preview.pa && now > (preview.pn || 0)) (preview.pa = [ACT.L1, ACT.HEAVY, ACT.SKILL][Math.floor(Math.random() * 3)]), (preview.pt = now);
  const ok = r && r.width > 40 && r.height > 40, fh = ok ? r.height / h : 0.6, fw = ok ? r.width / h : 0.6, th = Math.tan((cam.fov * Math.PI) / 360);
  const d = Math.max((H * 0.62) / (th * fh), (Math.max(1.5, H * 0.75) * 0.62) / (th * fw));
  cam.position.set(7, H * 0.62, 7 + d);
  cam.lookAt(7, H * 0.5, 7);
  if (ok) cam.setViewOffset(w, h, w / 2 - (r.left + r.width / 2), h / 2 - (r.top + r.height / 2), w, h);
}
function setPreview(ch) {
  myCh = ch;
  if (!ready || state === 'game') return;
  if (preview) scene.remove(preview.o), preview.dispose();
  preview = new Actor(ch);
  preview.o.position.set(7, 0, 7);
  preview.pn = now + 0.6;
  scene.add(preview.o);
}
// если телефон не тянет, сами опускаем качество
function perf(dt) {
  slowF += dt;
  fpsN++;
  if (slowF < 4) return;
  const f = fpsN / slowF;
  slowF = fpsN = 0;
  if (f < 30 && autoQ < 3) (autoQ += 1), resize();
}
function resize() {
  const q = +ui.settings.quality, max = [1, 1.35, 2][q] || 1.35;
  rnd.setPixelRatio(Math.max(0.6, Math.min(devicePixelRatio || 1, max) * [1, 0.8, 0.65, 0.55][autoQ]));
  rnd.setSize(innerWidth, innerHeight, false);
  cam.aspect = innerWidth / innerHeight;
  cam.fov = innerHeight > innerWidth ? 72 : 58;
  cam.updateProjectionMatrix();
}

// ---------- вход и выход
function play({ name, ch }) {
  if (!ready) return;
  myCh = ch;
  offline = false;
  audio.unlock();
  audio.ambient(true);
  if (preview) scene.remove(preview.o), preview.dispose(), (preview = null);
  cam.clearViewOffset();
  pcam.set = 0;
  ui.status('Захожу...');
  net.connect({ name, ch, uid, tg: tg.initData || '' });
  play.j = { name, ch, uid };
}
function leave() {
  net.close();
  if (vc) vc.stop(), (vc = null), ui.mic('off');
  audio.ambient(false);
  clearAll();
  state = 'menu';
  offline = false;
  if (document.pointerLockElement) document.exitPointerLock();
  ui.status(null);
  ui.menu({ online: true, players: 0 });
  setPreview(myCh);
  poll();
}
async function goOffline() {
  offline = true;
  try {
    await net.offline(play.j);
  } catch (e) {
    console.error(e);
    offline = false;
    leave();
    ui.toast('Сервер не отвечает');
  }
}
async function mic(m) {
  if (offline) return ui.toast('В тренировке голосовой чат выключен');
  if (m === 'down' || m === 'up') return vc && vc.ptt(m === 'down');
  if (m === 'off') {
    if (vc) vc.stop();
    return ui.mic('off');
  }
  audio.unlock();
  makeVoice();
  if (!vc) return;
  vc.mode = ui.settings.micMode || 'ptt';
  if (!(await vc.start()) && vc && vc.error) ui.toast(vc.error);
}
function makeVoice() {
  if (vc || !audio.ctx) return;
  vc = new VoiceChat({ send: u => net.voice(u), audioCtx: audio.ctx, onState: s => ui.mic(s), onTalking: ids => ui.talking(ids) });
  vc.volume = ui.settings.voice;
  vc.mode = ui.settings.micMode || 'ptt';
  vc.hearAll = !!ui.settings.hearAll;
}
let pollT;
async function poll() {
  clearTimeout(pollT);
  if (state === 'game') return;
  try {
    const c = new AbortController(), k = setTimeout(() => c.abort(), 9000), r = await fetch(healthUrl(), { signal: c.signal, cache: 'no-store' }), j = await r.json();
    clearTimeout(k);
    ui.menu({ online: true, players: j.online ?? 0 });
  } catch (e) {
    ui.menu({ online: false, players: 0 });
  }
  pollT = setTimeout(poll, 10000);
}
function setting(k, v) {
  if (k === 'sfx' || k === 'music') audio.vol(k, v);
  if (k === 'voice') audio.vol('voice', v), vc && (vc.volume = v);
  if (k === 'hearAll') vc && (vc.hearAll = !!v), net && net.send({ t: 'opt', all: v ? 1 : 0 });
  if (k === 'micMode' && vc) vc.mode = v;
  if (k === 'quality' && rnd) (autoQ = 0), Actor && (Actor.outline = +v > 0), resize();
}

async function boot() {
  tg.init();
  ui = new UI({
    onPlay: play,
    onChar: ch => (state === 'game' ? ((myCh = ch), (play.j.ch = ch), net.send({ t: 'ch', ch })) : setPreview(ch)),
    onSay: i => net.send({ t: 'say', i }),
    onChat: m => net.send({ t: 'chat', m }),
    onMic: mic,
    onMute: (id, b) => vc && vc.mute(id, b),
    onSetting: setting,
    onExit: leave,
  });
  net = new Net({
    msg: onMsg,
    voice: (id, u) => vc && vc.receive(id, u),
    open: () => (ui.status(null), makeVoice()),
    lost: n => {
      lostN = n;
      if (state !== 'game' && n >= 2) goOffline();
      else ui.status(state === 'game' ? 'Связь пропала. Возвращаю...' : 'Бужу сервер...');
    },
  });
  const cv = $('c'), low = /Android [4-9]\b/.test(navigator.userAgent) || (navigator.hardwareConcurrency || 4) < 4;
  if (low && !store('lo_q')) ui.settings.quality = 0;
  rnd = new THREE.WebGLRenderer({ canvas: cv, antialias: +ui.settings.quality === 2, powerPreference: 'high-performance' });
  rnd.outputColorSpace = THREE.LinearSRGBColorSpace;
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(58, 1, 0.1, 260);
  input = new Input(cv, ui);
  ui.loading(0.02, 'Топлю печку...');
  let a = 0, b = 0;
  const pr = () => ui.loading(0.02 + a * 0.6 + b * 0.36, a < 0.7 ? 'Собираю сброд...' : 'Чищу снег...');
  await loadActors(f => ((a = f), pr()));
  world = await buildWorld(scene, { quality: +ui.settings.quality, onProgress: f => ((b = f), pr()) });
  fx = new FX(scene, cam);
  Actor.outline = +ui.settings.quality > 0;
  addEventListener('resize', resize);
  resize();
  for (const k of ['sfx', 'voice', 'music']) audio.vol(k, ui.settings[k]);
  ready = true;
  state = 'menu';
  ui.loading(1, '');
  ui.menu({ online: true, players: 0 });
  if (!preview) setPreview(myCh || +(store('lo_ch') || 0));
  poll();
  requestAnimationFrame(frame);
  for (let i = 0; i < CH.length; i++) {
    ui.setPortrait(i, await portrait(i, 128));
    if (i % 4 === 3) await new Promise(r => setTimeout(r, 0));
  }
}
addEventListener('pagehide', () => net && net.close());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && vc && vc.mode === 'ptt') vc.ptt(false);
  if (!document.hidden) audio.unlock && audio.ctx && audio.unlock();
});
window.__g = { get ents() { return ents; }, get me() { return me; }, get state() { return state; }, get net() { return net; }, get vc() { return vc; }, get input() { return input; }, get ui() { return ui; }, get rnd() { return rnd; }, get err() { return err; }, get cam() { return cam; } };
boot().catch(e => {
  console.error(e);
  const p = document.createElement('div');
  p.style.cssText = 'position:fixed;inset:auto 16px 16px;z-index:99;background:#8c2430;color:#fff;padding:12px;font:16px monospace';
  p.textContent = 'Не загрузилось: ' + (e && e.message) + '. Обновите страницу';
  document.body.append(p);
});
