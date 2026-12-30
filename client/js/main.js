// Склейка: меню, матч, предсказание своего бойца, показ остальных, события.
import { CH, BTN, ACT, ACTT, FL, DT, TICK, SPEED } from '../shared/const.js';
import { world, newBody, stepMove } from '../shared/phys.js';
import { Net, healthUrl } from './net.js';
import { UI } from './ui.js';
import { Input } from './input.js';
import { tg } from './tg.js';
import { audio } from './audio.js';
import { VoiceChat } from './voicechat.js';
import { PHR } from './phrases.js';
import { MSG, pick, award } from './messages.js';
import { loadActors, Actor, portrait, makeProp } from './actors.js';
import { Stage } from './stage.js';
import { FX } from './fx.js';
import { VIEWS } from './modes/index.js';

const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; };
const uid = store('lo_uid') || (() => { const u = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join(''); store('lo_uid', u); return u; })();
const V = new THREE.Vector3(), LAG = 0.14, STEP = 1 / TICK;
let ui, input, net, vc = null, stage, fx, rnd, scene, cam, preview = null, ready = false, state = 'load', offline = false, myCh = 0, play$ = null;
let myId = -1, ro = new Map(), now = 0, last = 0, acc = 0, seq = 0, off = null, lastK = 0;
let W = world(), body = null, hist = [], err = { x: 0, y: 0, z: 0 }, lb = 0, me = null, pre = null;
let mode = null, phase = 'podium', left = 0, view = null, c = null, objs = new Map(), objT = 0, mvT = new Map(), out = true, ghost = { x: 0, z: 0 }, autoQ = 0, slowF = 0, fpsN = 0, menuT = 0, uiT = 0, fastT = 0, combo = { n: 0, t: 0 };
const ents = new Map();
// живые люди получают по цвету: кольцо на полу и имя. Боты без подписей
const COL = ['#3be0ff', '#ff5a8a', '#7dff6a', '#ff9a3a', '#b98aff', '#ffffff', '#36d6a0', '#ff6a5a'], colOf = id => { const h = [...ro.values()].filter(r => !r.b && r.id !== myId).map(r => r.id).sort((a, b) => a - b); return COL[Math.max(0, h.indexOf(id)) % COL.length]; };
const mine = (...ids) => ids.includes(myId), human = id => !!id && !rec(id).b;
const rec = id => ro.get(id) || { id, n: '?', ch: 0, k: 0, sc: 0, o: 1, b: 0 };

// ---------- бойцы
function ent(id, ch) {
  let e = ents.get(id);
  if (e && e.ch !== ch) dropEnt(id), (e = null);
  if (!e) {
    const actor = new Actor(ch);
    scene.add(actor.o);
    e = { id, ch, actor, buf: [], x: 0, y: 0, z: 0, yaw: 0, act: 0, fl: 0, dmg: 0, sp: 0, dir: 0, say: null, sayT: 0, seen: now, sc: 1, vis: true };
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
  endView();
  objs.clear();
  body = me = null;
  hist = [];
  off = null;
  out = true;
}
function setRo(list) {
  ro = new Map(list.map(r => [r.id, r]));
  for (const id of [...ents.keys()]) if (!ro.has(id)) dropEnt(id);
  ui.setRoster(list, myId);
  const top = list.reduce((a, r) => (r.k > (a ? a.k : 0) ? r : a), null);
  stage.crown && stage.crown(top ? top.id : 0);
}
// ---------- режим
function endView() {
  if (!c) return;
  try { view && view.dispose && view.dispose(c); } catch (e) { console.error(e); }
  scene.remove(c.group);
  c.group.traverse(o => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); });
  c = view = null;
}
const safe = (f, ...a) => { try { return view && view[f] && view[f](c, ...a); } catch (e) { if (!view['!' + f]) (view['!' + f] = 1), console.error('режим', mode && mode.id, f, e); } };
function setMode(m, intro) {
  endView();
  mode = m;
  objs.clear();
  mvT.clear();
  W = world();
  for (const b of m.pl) W.plats.set(b.id, { ...b, dx: 0, dy: 0, dz: 0 });
  setW(m.w);
  view = VIEWS[m.id] || {};
  const group = new THREE.Group();
  scene.add(group);
  c = {
    THREE, scene, group, fx, audio, stage, view, info: m.info, data: null, t: 0, left: m.time, phase, PHR, CH, makeProp, portrait, Actor, W, mode: m,
    me: () => { const e = ents.get(myId); return e ? { id: myId, x: e.x, y: e.y, z: e.z, out } : null; },
    ent: id => ents.get(id) || null, ents, myId, ro: rec, text3d: (s, o) => stage.text3d(s, o), toast: t => ui.txt(t, 1),
  };
  stage.setMode(m, view, c);
  safe('build');
  for (const e of ents.values()) e.buf.length = 0, (e.vis = true), (e.actor.o.visible = true);
  body = null;
  hist = [];
  out = false;
  ui.ghost(false);
  ui.alive && ui.alive();
  if (intro) {
    ui.intro({ ...m, time: m.time / SPEED }, undefined, rec(myId).ch);
    audio.stinger('intro');
    audio.announce(m.id);
  }
  audio.theme(m.id);
  audio.music(true);
  audio.intensity(0);
}
function setW(w) { if (w) (W.wind.x = w[0]), (W.wind.z = w[1]), (W.slip = w[2]), (W.speed = w[3]), (W.grav = w[4]); }
function setPh(ph) {
  phase = ph[0];
  left = ph[1] / SPEED; // настоящие секунды
  W.frozen = phase === 'intro';
  if (c) (c.phase = phase), (c.left = ph[1]), (c.t = mode ? Math.max(0, mode.time - ph[1]) : 0);
  ui.phase(phase, left, ph[2], ph[3]);
}
// ---------- сообщения
function onMsg(o) {
  if (o.t === 'hi') {
    clearAll();
    myId = o.id;
    seq = 0;
    lb = 0;
    state = 'game';
    ui.game();
    setRo(o.ro);
    if (o.mode) setMode(o.mode, o.ph[0] === 'intro');
    setPh(o.ph);
    out = !!rec(myId).o;
    if (out && phase === 'play') ui.ghost(true, 'Раунд уже идёт. Пока кидай помидоры, скоро зайдёшь');
    ui.status(offline ? 'Тренировка с ботами. Сервер не отвечает' : null);
    if (offline) setTimeout(() => offline && ui.status(null), 4000);
  } else if (o.t === 'ro') setRo(o.ro);
  else if (o.t === 's') onSnap(o);
  else if (o.t === 'ev') for (const e of o.e) { try { onEv(e); } catch (x) { console.error(e.e, x); } }
  else if (o.t === 'full') { leave(); ui.toast('Мест нет. Попробуй через минуту'); }
}
function onSnap(o) {
  if (state !== 'game') return;
  const T = o.k / TICK, d = now - T;
  off = off == null || Math.abs(d - off) > 1 ? d : d < off ? d : off + (d - off) * 0.02;
  lastK = o.k;
  setPh(o.ph);
  setW(o.w);
  if (o.mv) for (const [id, x, y, z] of o.mv) {
    const b = W.plats.get(id);
    if (!b) continue;
    const m = mvT.get(id), n = m ? Math.max(1, (T - m.T) * TICK) : 1e9;
    b.dx = n < 9 ? (x - m.x) / n : 0; b.dy = n < 9 ? (y - m.y) / n : 0; b.dz = n < 9 ? (z - m.z) / n : 0;
    b.x = x; b.y = y; b.z = z;
    mvT.set(id, { T, x, y, z });
  }
  for (const [id, m] of mvT) if (T - m.T > 0.2) { const b = W.plats.get(id); if (b) b.dx = b.dy = b.dz = 0; mvT.delete(id); }
  if (o.mv) stage.move(o.mv, T);
  if (c) c.data = o.d ?? null;
  for (const a of o.p) {
    const [id, x, y, z, yaw, act, ms, fl, dmg] = a, r = ro.get(id);
    if (!r) continue;
    const gone = !!(fl & FL.OUT);
    if (gone) {
      const e = ents.get(id);
      if (e && !e.dieT) e.vis = false;
      if (id === myId) { if (!out) becomeGhost(); const k = Math.hypot(ghost.x - x, ghost.z - z) > 3 ? 1 : 0.1; ghost.x += (x - ghost.x) * k; ghost.z += (z - ghost.z) * k; body = null; }
      if (e) e.seen = now, (e.fl = fl);
      continue;
    }
    const e = ent(id, r.ch);
    e.seen = now;
    if (!e.vis) (e.vis = true), (e.buf.length = 0);
    e.dieT = 0;
    const B = e.buf, q = B[B.length - 1];
    if (q && Math.hypot(x - q.x, y - q.y, z - q.z) > 7) B.length = 0;
    B.push({ T, x, y, z, yaw, act, ms, fl });
    if (B.length > 20) B.shift();
    e.dmg = dmg;
    if (id === myId) { if (out) { out = false; ui.ghost(false); } onMe(o, a); }
  }
  for (const [id, e] of ents) if (now - e.seen > 1.5) dropEnt(id);
  // предметы
  const seen = new Set();
  for (const a of o.o) { const [id, type, x, y, z, yaw, st] = a; seen.add(id); let q = objs.get(id); if (!q) objs.set(id, (q = { id, type, x, y, z, yaw, st })); q.type = type; q.x = x; q.y = y; q.z = z; q.yaw = yaw; q.st = st; }
  for (const id of objs.keys()) if (!seen.has(id)) objs.delete(id);
  stage.objs([...objs.values()], T);
}
function becomeGhost(why) {
  out = true;
  body = null;
  ui.ghost(true, why);
}
// свой боец: берём состояние сервера и заново проигрываем ещё не учтённые нажатия
function onMe(o, [, x, y, z, yaw, act, ms, fl, dmg]) {
  const m = o.me, r = rec(myId), ox = body ? body.x : x, oy = body ? body.y : y, oz = body ? body.z : z, fresh = !body;
  while (hist.length && hist[0].q <= o.a) hist.shift();
  const b = body || newBody(x, y, z), pend = pre && now < pre.till && act === ACT.IDLE;
  Object.assign(b, { x, y, z, vx: m[3], vy: m[4], vz: m[5], kt: m[6], gr: !!m[7], spd: m[2], dv: m[11], ch: r.ch, carry: m[8], big: fl & FL.BIG ? 1 : 0, ball: fl & FL.BALL ? 1 : 0, sit: fl & FL.SIT ? 1 : 0, held: fl & FL.HELD ? 1 : 0, coy: m[7] ? 0.1 : 0, jb: 0, on: 0 });
  if (!pend) { b.act = act; b.at = ms / 1000; pre = null; }
  if (fresh) b.yaw = yaw; else if (act === ACT.HURT || b.held) b.yaw = yaw;
  body = b;
  const y0 = b.yaw;
  for (const h of hist) advance(b, h.i);
  if (!fresh && !hist.length) b.yaw = y0;
  const dx = ox - b.x, dy = oy - b.y, dz = oz - b.z;
  if (fresh || Math.hypot(dx, dy, dz) > 4) err.x = err.y = err.z = 0, (b.px = b.x), (b.py = b.y), (b.pz = b.z);
  else { err.x += dx; err.y += dy; err.z += dz; b.px -= dx; b.py -= dy; b.pz -= dz; }
  me = { cd: m[0], dmg, ch: r.ch, item: m[9] };
}
function advance(b, i) {
  if (b.act) { b.at += DT; const T = b.act === ACT.STUN ? 9 : ACTT[b.act].d; if (b.at >= T && !(b.act === ACT.DODGE && !b.gr) && !(b.act === ACT.HURT && b.kt > 0)) b.act = 0; }
  stepMove(b, i, DT, W);
}
// ---------- события
const at = id => { const e = ents.get(id); return e ? { x: e.x, y: e.y, z: e.z } : null; };
function speak(id, i) {
  const e = ents.get(id), r = rec(id), t = (PHR[CH[r.ch].k] || [])[i];
  if (!t) return null;
  if (r.b && [...ents.values()].some(q => q !== e && q.say && now < q.sayT)) return null; // боты не перебивают
  const s = audio.say(r.ch, i, e ? { x: e.x, z: e.z, id } : { id }) || 0;
  if (e) (e.say = t), (e.sayT = now + Math.max(4.5, s + 1.5, 3 + t.length * 0.07)), e.actor.setTalk(Math.max(1, s));
  return t;
}
const VERB = { left: 'сбежал', soup: 'сварился', herring: 'провонял', boom: 'взорвался', truck: 'попал под фуру', down: 'свалился' };
const OUT = { soup: 'Ты сварился в супе', herring: 'Селёдка рванула у тебя', truck: 'Тебя сбила фура', wave: 'Не хватило стула: смыло', quiz: 'Неверный ответ' };
// счётчики матча для смешных званий
const shake = n => { if (ui.settings.shake !== false) stage.shake(n); };
let stat = new Map();
const cnt = (id, k, n = 1) => { if (!id) return; let s = stat.get(id); if (!s) stat.set(id, (s = {})); s[k] = (s[k] || 0) + n; };
function onEv(e) {
  if (state !== 'game') return;
  switch (e.e) {
    case 'mode': if (e.n === 1) stat = new Map(); stage.podium(null); setMode(e, true); break;
    case 'go': audio.play('buzzer', {}); audio.stinger('go'); ui.go(); fastT = 0; break;
    case 'pl': for (const b of e.pl) { const w = W.plats.get(b.id); if (w) Object.assign(w, b); else W.plats.set(b.id, { ...b, dx: 0, dy: 0, dz: 0 }); } stage.plats(e.pl); break;
    case 'hit': {
      cnt(e.a, 'hits'); cnt(e.v, 'taken');
      const v = at(e.v) || e; if (v.x === undefined) break;
      const my = mine(e.a, e.v);
      fx.quiet = !my;
      fx.hit(v.x, (v.y || 0) + 1, v.z, { heavy: !!e.h && my });
      fx.quiet = false;
      audio.play('whack', { x: v.x, z: v.z, rate: e.h ? 0.8 : 1.1, vol: (e.h ? 1 : 0.7) * (my ? 1 : 0.35) });
      const ve = ents.get(e.v); if (ve) { ve.actor.flash(); if (e.h && my) fx.trail(ve.actor.o); }
      if (e.v === myId) { shake(e.h ? 0.6 : 0.3); tg.haptic(e.h ? 'heavy' : 'medium'); }
      else if (e.a === myId) { tg.haptic('light'); }
      break;
    }
    case 'bump': { const p = at(e.a), q = at(e.b); if (p && q) fx.bump((p.x + q.x) / 2, (p.y + q.y) / 2 + 0.9, (p.z + q.z) / 2, clamp(e.p / 15, 0, 1)), audio.play('bump', { x: p.x, z: p.z, vol: clamp(e.p / 10, 0.2, 1) }); if (e.a === myId || e.b === myId) shake(clamp(e.p / 25, 0.1, 0.5)); break; }
    case 'out': {
      const v = ents.get(e.id), r = rec(e.id), a = e.by ? rec(e.by) : null;
      cnt(e.id, 'out'); if (e.by) cnt(e.by, 'kos');
      if (human(e.id) || human(e.by)) ui.feed(a, r, VERB[e.why]);
      audio.play('fly', { x: e.x, z: e.z, vol: 0.5 }); if (human(e.id)) audio.play('crowd', { vol: 0.4 });
      if (v) (v.dieT = now), (v.vis = false);
      if (mine(e.id, e.by)) fx.kill(clamp(e.x, -14, 14), Math.max(-3, e.y), e.z); else fx.dust(clamp(e.x, -14, 14), Math.max(-3, e.y), e.z);
      if (e.id === myId) { becomeGhost(); audio.stinger('out'); tg.haptic('error'); ui.txt(a && a.id !== myId ? `Тебя вынес ${a.n}` : OUT[e.why] || 'Ты упал с арены', 1); }
      else if (e.by === myId) { audio.play('coin', {}); tg.haptic('success'); }
      break;
    }
    case 'spawn': { const p = ents.get(e.id); if (p) p.buf.length = 0; if (e.id === myId) body = null; break; }
    case 'grab': { cnt(e.id, 'grabs'); const p = at(e.id); p && audio.play('grab', p); break; }
    case 'throw': { cnt(e.id, 'throws'); const p = at(e.id); p && audio.play('throw', p); if (e.v) { const v = ents.get(e.v); v && fx.trail(v.actor.o); } break; }
    case 'jump': { cnt(e.id, 'jumps'); const p = at(e.id); if (p && e.id !== myId) audio.play('jump', { ...p, vol: 0.4 }); break; }
    case 'dive': { cnt(e.id, 'dives'); const p = at(e.id); if (p && e.id !== myId) audio.play('dive', { ...p, vol: 0.5 }); break; }
    case 'skill': { cnt(e.id, 'skills');
      const p = ents.get(e.id); if (!p) break;
      const s = CH[p.ch].sk;
      fx.skill(e.k, p.ch, p.x, p.z, p.yaw, p.actor.o, p.y);
      audio.play(s.proj === 'truck' ? 'truckhorn' : e.k === 'shot' ? 'throw' : e.k === 'spin' ? 'heavy' : e.k === 'trap' ? 'trapset' : e.k, p);
      const L = PHR[CH[p.ch].k] || [], n = t => t.toLowerCase().replace(/[^а-яё ]/g, '').trim(), i = L.findIndex(t => n(t) === n(s.n));
      if (i >= 0 && human(e.id)) speak(e.id, i);
      break;
    }
    case 'boom': fx.boom(e.x, e.y, e.z, e.r, e.k); audio.play(e.k === 'boom' ? 'bomb' : 'boom', e); { const p = at(myId); if (p && !out && Math.hypot(p.x - e.x, p.z - e.z) < (e.r || 2) + 2) shake(0.35); } break;
    case 'splat': fx.splat(e.x, e.y, e.z); audio.play('splat', { ...e, vol: 0.5 }); break;
    case 'trap': fx.trap(e.x, e.y, e.z); audio.play('trap', e); break;
    case 'txt': ui.txt(e.m, e.big); break;
    case 'result': {
      const my = e.r.find(r => r[0] === myId), win = my && my[2] === 1;
      stage.result(e.r.filter(q => q[2] === 1).map(q => q[0]));
      for (const q of e.r) if (q[2] === 1) cnt(q[0], 'wins');
      ui.result(e.r, myId, pick('result')); audio.stinger(win ? 'win' : 'lose'); if (win) audio.play('cheer', {}), tg.haptic('success');
      const w = e.r.filter(r => r[2] === 1).map(r => at(r[0])).filter(Boolean); for (const p of w.slice(0, 3)) fx.confetti(p.x, p.y + 1.5, p.z);
      break;
    }
    case 'podium': ui.ghost(false); { const L = [...ro.values()].sort((a, b) => b.k - a.k).map(q => ({ id: q.id, n: q.n, ch: q.ch, k: q.k, sc: q.sc, ...stat.get(q.id) })), A = award(L); for (const t of e.top) t.t = A[t.id] ? A[t.id].t : undefined; } ui.podium(e.top, myId); endView(); mode = null; for (const q of ents.values()) q.actor.o.visible = false; stage.podium(e.top); audio.theme('podium'); audio.stinger('podium'); audio.play('cheer', {}); break;
    case 'rdy': ui.ready(e.n, e.of); break;
    case 'say': { const t = speak(e.id, e.i); if (t) { const r = rec(e.id); if (!r.b) ui.chat(r.n, t); } break; }
    case 'chat': { const p = ents.get(e.id), r = rec(e.id); ui.chat(r.n, e.m); if (p) (p.say = e.m), (p.sayT = now + 5 + e.m.length * 0.07); break; }
  }
  if (c) safe('event', e);
}
// ---------- ввод 30 раз в секунду
function tick() {
  const i = input.sample(), q = ++seq, press = i.b & ~lb;
  lb = i.b;
  net.send({ t: 'in', q, x: +i.x.toFixed(2), z: +i.z.toFixed(2), f: +(i.f || 0).toFixed(2), b: i.b });
  for (const b of W.plats.values()) if (b.dx || b.dy || b.dz) (b.x += b.dx), (b.y += b.dy), (b.z += b.dz);
  if (out) { const l = Math.max(1, Math.hypot(i.x, i.z)); ghost.x = clamp(ghost.x + (i.x / l) * 11 * DT, -13, 13); ghost.z = clamp(ghost.z + (i.z / l) * 11 * DT, -13, 13); if (press & BTN.ATK && phase === 'play') audio.play('throw', {}); return; }
  if (!body) return;
  const st = { x: i.x, z: i.z, b: press & BTN.JUMP };
  body.px = body.x; body.py = body.y; body.pz = body.z;
  if (phase === 'play' && body.act === ACT.IDLE && !body.sit && !body.held && body.kt <= 0) {
    const a = press & BTN.HEAVY && !body.carry ? ACT.HEAVY : press & BTN.ATK ? (body.carry || (me && me.item) ? ACT.THROW : ACT.L1) : 0;
    if (a) (body.act = a), (body.at = 0), (pre = { till: now + 0.3 }), audio.play('swing', { x: body.x, z: body.z, rate: a === 4 ? 0.7 : 1 });
  }
  const wasG = body.gr, d0 = body.dv;
  advance(body, st);
  if (body.jumped) (body.jumped = 0), audio.play('jump', { x: body.x, z: body.z }), fx.jump(body.x, body.y, body.z);
  if (body.dove) (body.dove = 0), audio.play('dive', { x: body.x, z: body.z }), fx.dive(body.x, body.y, body.z, body.yaw);
  if (body.gr && !wasG) fx.land(body.x, body.y, body.z, 0.5), audio.play('land', { x: body.x, z: body.z, vol: 0.5 });
  hist.push({ q, i: st });
  if (hist.length > 40) hist.shift();
}
// ---------- кадр
function showEnts(dt, T) {
  for (const [id, e] of ents) {
    const a = e.actor, B = e.buf;
    a.o.visible = e.vis && phase !== 'podium';
    if (!a.o.visible || !B.length) continue;
    let x, y, z, yaw, act, ms, fl;
    if (id === myId && body && !body.held && !out) {
      const u = clamp(acc / STEP, 0, 1), k = Math.exp(-dt * 14);
      err.x *= k; err.y *= k; err.z *= k;
      x = body.px + (body.x - body.px) * u + err.x; y = body.py + (body.y - body.py) * u + err.y; z = body.pz + (body.z - body.pz) * u + err.z;
      yaw = body.yaw; act = body.act; ms = body.at * 1000; fl = (B[B.length - 1].fl & ~FL.AIR) | (body.gr ? 0 : FL.AIR);
    } else {
      let i = B.length - 1;
      while (i > 0 && B[i].T > T) i--;
      const p = B[i], n = B[i + 1], u = n && T >= p.T ? (T - p.T) / Math.max(1e-3, n.T - p.T) : 0;
      x = n ? p.x + (n.x - p.x) * u : p.x; y = n ? p.y + (n.y - p.y) * u : p.y; z = n ? p.z + (n.z - p.z) * u : p.z;
      yaw = n ? p.yaw + wrap(n.yaw - p.yaw) * u : p.yaw; act = p.act; ms = p.ms + Math.max(0, T - p.T) * 1000 * SPEED; fl = p.fl;
      if (n && n.act !== p.act && act && act !== 9 && ms > ACTT[act].d * 1000) act = 0;
    }
    const vx = (x - e.x) / Math.max(dt, 1e-3), vz = (z - e.z) / Math.max(dt, 1e-3), s = e.born ? Math.min(12, Math.hypot(vx, vz)) : 0;
    e.sp += (s - e.sp) * Math.min(1, dt * 14);
    if (s > 0.5) e.dir = wrap(Math.atan2(vx, vz) - yaw);
    e.born = 1; e.x = x; e.y = y; e.z = z; e.yaw = yaw; e.act = act; e.fl = fl;
    const air = fl & FL.AIR, held = fl & FL.HELD, big = fl & FL.BIG ? 2.1 : 1;
    e.sc += (big - e.sc) * Math.min(1, dt * 5);
    a.o.scale.setScalar(e.sc);
    // схваченный лежит на руках и дрыгается, улетающий кувыркается
    e.tilt = (e.tilt || 0) + ((held ? 1.45 : 0) - (e.tilt || 0)) * Math.min(1, dt * 12);
    e.tum = act === ACT.HURT && air ? (e.tum || 0) + dt * 11 : (e.tum || 0) * Math.exp(-dt * 12);
    a.o.position.set(x, y + (held ? 0.25 : 0), z);
    a.o.rotation.set(-e.tum, yaw + (held ? Math.sin(now * 25) * 0.12 : 0), e.tilt, 'YXZ');
    if (Math.abs(e.tum) > 0.05) a.o.position.y += Math.abs(Math.sin(e.tum / 2)) * 0.8;
    a.update(dt * SPEED, { speed: air || held ? (held ? 5 : 1.5) : fl & FL.BALL ? e.sp * 0.8 : e.sp / e.sc, act, actMs: ms, flags: fl, moveDir: e.dir });
    if (fl & FL.INVIS && id !== myId) a.setOpacity(0.06); else if (e.op) a.setOpacity(1);
    e.op = fl & FL.INVIS && id !== myId;
    stage.shadow && stage.shadow(e);
    if (id !== myId && human(id) && phase !== 'podium') stage.ring(a.o, 0.95, colOf(id));
    if (vc && id !== myId) vc.setPos(id, x, z);
  }
}
function names() {
  const L = [], w = innerWidth, h = innerHeight;
  if (phase !== 'podium') for (const [id, e] of ents) {
    if (e.say && now > e.sayT) e.say = null;
    if (!e.vis || !e.buf.length) continue;
    V.set(e.x, e.y + (e.actor.H || 1.8) * e.sc + 0.3, e.z).project(cam);
    if (V.z > 1 || Math.abs(V.x) > 1.05 || Math.abs(V.y) > 1.1 || (e.fl & FL.INVIS && id !== myId)) continue;
    const r = rec(id);
    const big = e.fl & FL.BIG, show = id === myId || !r.b || e.say || big;
    if (!show) continue;
    L.push({ id, col: id === myId ? null : r.b ? '#d9cfee' : colOf(id), n: big && id !== myId ? 'ЧУДОВИЩЕ' : r.n, x: (V.x * 0.5 + 0.5) * w, y: (0.5 - V.y * 0.5) * h, dmg: 0, vis: 1, say: e.say, voice: !!(e.fl & FL.VOICE), me: id === myId, bot: !!r.b });
  }
  ui.names(L);
}
function frame(t) {
  requestAnimationFrame(frame);
  t /= 1000;
  const dt = Math.min(0.1, t - last);
  last = t; now = t;
  if (!ready || document.hidden) return;
  if (state === 'game') {
    input.update && input.update(dt);
    acc += dt;
    while (acc >= STEP) (acc -= STEP), tick();
    const T = off == null ? 0 : now - off - LAG;
    showEnts(dt, T);
    left = Math.max(0, left - dt);
    if (c) { c.left = left * SPEED; c.t = mode ? Math.max(0, mode.time - c.left) : 0; safe('update', dt * SPEED); }
    const e = ents.get(myId), p = out ? { x: ghost.x, y: 0, z: ghost.z, out: true } : e && e.buf.length ? { id: myId, x: e.x, y: e.y, z: e.z, out: false } : null;
    stage.update(dt, { me: p, ents, phase, t: now, renderT: T, c });
    ring(p);
    if (p) { audio.listener(p.x, p.z, Math.PI); vc && vc.listener(p.x, p.z, Math.PI); }
    names();
    if ((uiT -= dt) < 0) {
      uiT = 0.1;
      const n = [...ro.values()].filter(r => !r.o).length;
      ui.tick({ left, alive: n, total: ro.size, hud: c && phase === 'play' ? safe('hud') || null : null });
      if (me && !out) ui.me({ dmg: me.dmg, cd: me.cd / SPEED, cdMax: Math.max(8, CH[me.ch].sk.cd * 1.15) / SPEED, ch: me.ch, carry: !!(body && (body.carry || me.item)), held: !!(body && body.held) });
      ui.net(offline ? 0 : net.ping);
      if (phase === 'play' && mode) { audio.intensity(left < 10 ? 0.35 : 0); if (left < 5.05 && Math.ceil(left) !== fastT && left > 0.2) (fastT = Math.ceil(left)), audio.play('tick', {}); }
    }
    perf(dt);
  } else menuCam(dt);
  fx.update(dt * SPEED);
  rnd.render(scene, cam);
}
// прицел хейтера
function ring(p) { if (p && p.out && phase === 'play') stage.ring({ x: p.x, y: 99, z: p.z }, 0.8, '#ff4030'); }
// ---------- меню: живая модель в #stage
let menuBg;
function menuCam(dt) {
  menuT += dt;
  if (!preview) return;
  const s = $('stage'), r = s && s.getBoundingClientRect(), w = innerWidth, h = innerHeight, H = Math.max(1.5, preview.H || 1.8), P = preview;
  if (P.pa && menuT - P.pt > ACTT[P.pa].d) (P.pa = 0), (P.pn = menuT + 1.6);
  if (!P.pa && menuT > (P.pn || 0)) (P.pa = [1, 3, 4, 5, 6][Math.floor(Math.random() * 5)]), (P.pt = menuT);
  P.o.rotation.y = Math.sin(menuT * 0.5) * 0.7;
  P.update(dt, { speed: 0, act: P.pa || 0, actMs: P.pa ? (menuT - P.pt) * 1000 : 0, flags: 0, moveDir: 0 });
  const ok = r && r.width > 40 && r.height > 40, fh = ok ? r.height / h : 0.5, fw = ok ? r.width / w : 0.5, th = Math.tan((cam.fov * Math.PI) / 360), d = Math.max((H * 0.6) / (th * fh), (Math.max(1.4, H * 0.7) * 0.6) / (th * fw * cam.aspect));
  stage.update(dt, { me: null, ents, phase: 'menu', t: now, renderT: 0, c: null });
  cam.position.set(0, 60 + H * 0.62, d); cam.lookAt(0, 60 + H * 0.5, 0);
  if (ok) cam.setViewOffset(w, h, w / 2 - (r.left + r.width / 2), h / 2 - (r.top + r.height / 2), w, h);
}
function setPreview(ch) {
  myCh = ch;
  if (!ready || state === 'game') return;
  if (preview) scene.remove(preview.o), preview.dispose();
  preview = new Actor(ch);
  preview.o.position.set(0, 60, 0);
  scene.add(preview.o);
  audio.load(ch);
}
function perf(dt) {
  slowF += dt; fpsN++;
  if (slowF < 4) return;
  const f = fpsN / slowF; slowF = fpsN = 0;
  if (f < 32 && autoQ < 3) autoQ++, resize();
}
function resize() {
  const q = +ui.settings.quality, max = [1, 1.35, 2][q] || 1.35;
  rnd.setPixelRatio(Math.max(0.6, Math.min(devicePixelRatio || 1, max) * [1, 0.8, 0.65, 0.55][autoQ]));
  rnd.setSize(innerWidth, innerHeight, false);
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
  stage && stage.resize && stage.resize();
}
// ---------- вход и выход
function play({ name, ch }) {
  if (!ready) return;
  myCh = ch; offline = false;
  audio.unlock(); audio.load(ch);
  if (preview) scene.remove(preview.o), preview.dispose(), (preview = null);
  cam.clearViewOffset();
  ui.status('Захожу...');
  play$ = { name, ch, uid };
  net.connect({ ...play$, tg: tg.initData || '' });
}
function leave() {
  net.close();
  if (vc) vc.stop(), (vc = null), ui.mic('off');
  clearAll();
  state = 'menu'; offline = false; mode = null;
  stage.menu && stage.menu();
  audio.theme('menu');
  ui.status(null);
  ui.menu({ online: null, players: 0 });
  setPreview(myCh);
  poll();
}
async function goOffline() {
  offline = true;
  try { await net.offline(play$); } catch (e) { console.error(e); offline = false; leave(); ui.toast('Сервер не отвечает'); }
}
async function mic(m) {
  if (offline) return ui.toast('В тренировке голосовой чат выключен');
  if (m === 'down' || m === 'up') return vc && vc.ptt(m === 'down');
  if (m === 'off') { if (vc) vc.stop(); return ui.mic('off'); }
  audio.unlock(); makeVoice();
  if (!vc) return;
  vc.mode = ui.settings.micMode || 'ptt';
  if (!(await vc.start()) && vc && vc.error) ui.toast(vc.error);
}
function makeVoice() {
  if (vc || !audio.ctx) return;
  vc = new VoiceChat({ send: u => net.voice(u), audioCtx: audio.ctx, onState: s => ui.mic(s), onTalking: ids => ui.talking(ids) });
  vc.volume = ui.settings.voice; vc.mode = ui.settings.micMode || 'ptt'; vc.hearAll = true;
}
let pollT;
async function poll() {
  clearTimeout(pollT);
  if (state === 'game') return;
  try { const a = new AbortController(), k = setTimeout(() => a.abort(), 9000), j = await (await fetch(healthUrl(), { signal: a.signal, cache: 'no-store' })).json(); clearTimeout(k); ui.menu({ online: true, players: j.online || 0, mode: j.mode }); } catch (e) { ui.menu({ online: false, players: 0 }); }
  pollT = setTimeout(poll, 10000);
}
function setting(k, v) {
  if (k === 'sfx' || k === 'music') audio.vol(k, v);
  if (k === 'voice') audio.vol('voice', v), vc && (vc.volume = v);
  if (k === 'micMode' && vc) vc.mode = v;
  if (k === 'quality' && rnd) (autoQ = 0), (Actor.outline = +v > 0), resize();
}
async function boot() {
  tg.init();
  ui = new UI({
    onPlay: play, onChar: ch => (state === 'game' ? ((myCh = ch), (play$.ch = ch), net.send({ t: 'ch', ch })) : setPreview(ch)),
    onSay: i => net.send({ t: 'say', i }), onChat: m => net.send({ t: 'chat', m }), onMic: mic, onMute: (id, b) => vc && vc.mute(id, b), onSetting: setting, onExit: leave, onReady: () => net.send({ t: 'rdy' }),
  });
  net = new Net({
    msg: onMsg, voice: (id, u) => vc && vc.receive(id, u), open: () => (ui.status(null), makeVoice()),
    lost: n => { if (state !== 'game' && n >= 2) goOffline(); else ui.status(state === 'game' ? 'Связь пропала. Возвращаю...' : 'Стучусь на сервер...'); },
  });
  const cv = $('c'), low = /Android [4-9]\b/.test(navigator.userAgent) || (navigator.hardwareConcurrency || 4) < 4;
  if (low && !store('lo_q')) (ui.settings.quality = 0), store('lo_q', 1);
  rnd = new THREE.WebGLRenderer({ canvas: cv, antialias: +ui.settings.quality === 2, powerPreference: 'high-performance' });
  rnd.outputColorSpace = THREE.LinearSRGBColorSpace;
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(40, 1, 0.5, 260);
  input = new Input(cv, ui);
  let a = 0, b = 0;
  const pr = () => ui.loading(0.02 + a * 0.7 + b * 0.27, a < 0.7 ? 'Собираю сброд...' : 'Ставлю арену...');
  pr();
  fx = new FX(scene, cam);
  stage = new Stage(scene, cam, { quality: +ui.settings.quality, fx, renderer: rnd });
  await Promise.all([loadActors(f => ((a = f), pr())), stage.init(f => ((b = f), pr()))]);
  stage.setBillboard && stage.setBillboard(MSG.map(m => ({ t: m.t, n: m.likes })));
  Actor.outline = +ui.settings.quality > 0;
  addEventListener('resize', resize);
  resize();
  for (const k of ['sfx', 'voice', 'music']) audio.vol(k, ui.settings[k]);
  ready = true; state = 'menu';
  ui.loading(1, '');
  stage.menu && stage.menu();
  ui.menu({ online: null, players: 0 });
  if (!preview) setPreview(myCh || 0);
  audio.theme('menu');
  poll();
  requestAnimationFrame(frame);
  for (let i = 0; i < CH.length; i++) { ui.setPortrait(i, await portrait(i, 128)); if (i % 4 === 3) await new Promise(r => setTimeout(r, 0)); }
}
addEventListener('pagehide', () => net && net.close());
document.addEventListener('visibilitychange', () => { if (document.hidden && vc && vc.mode === 'ptt') vc.ptt(false); if (!document.hidden && audio.ctx) audio.unlock(); });
window.__g = { get ents() { return ents; }, get body() { return body; }, get state() { return state; }, get phase() { return phase; }, get mode() { return mode; }, get left() { return left; }, get out() { return out; }, get net() { return net; }, get vc() { return vc; }, get input() { return input; }, get ui() { return ui; }, get rnd() { return rnd; }, get err() { return err; }, get cam() { return cam; }, get c() { return c; }, get ro() { return ro; }, get stage() { return stage; } };
boot().catch(e => { console.error(e); const p = document.createElement('div'); p.style.cssText = 'position:fixed;inset:auto 16px 16px;z-index:99;background:#8c2430;color:#fff;padding:12px;font:16px monospace'; p.textContent = 'Не загрузилось: ' + (e && e.message) + '. Обновите страницу'; document.body.append(p); });
