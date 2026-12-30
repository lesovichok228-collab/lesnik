// Экраны и HUD. Только DOM, three.js не нужен.
import { CH, RESPAWN } from '../shared/const.js';
import { tg } from './tg.js';

const $ = s => document.querySelector(s);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const LS = {
  get(k, d) { try { const v = localStorage.getItem('lo_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('lo_' + k, JSON.stringify(v)); } catch (e) { /* хранилище закрыто */ } },
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = v => String(Math.round(v * 10) / 10).replace('.', ',');
const NAMES = 20;

// Пиксельные значки 11×11
const ICO = {
  atk: '......##.../.....####../....######./...#######./....######./...##.###../..##...#.../.##......../##........./#........../...........',
  dodge: '...........//#..#......./.#..#....../..#..#...../...#..#..../....#..#.../...#..#..../..#..#...../.#..#....../#..#......./...........',
  block: '###########/#####.#####/#####.#####/#####.#####/##.......##/#####.#####/#####.#####/.####.####./..###.###../...#####.../.....#.....',
  throw: '.......###./......#####/......#####/#..#..#####/.......###./.#..#....../...#......./..#.#....../.#........./#..#......./...........',
  mic: '....###..../....###..../....###..../.#..###..#./.#..###..#./.#..###..#./.##.....##./..#######../.....#...../.....#...../...#####...',
  micx: '#...###..../.#..###..../..#.###..../.#.####..#./.#..#.#..#./.#..##.#.#./.##....###./..#######../.....#..#../.....#...#./...#####..#',
  chat: '...........//##########./#........#./#.##.##..#./#........#./#.#####..#./#........#./##########./..##......./..#......../...........',
  phr: '.#########./###########/##.#.#.#.##/##.#.#.#.##/##.#.#.#.##/###########/##.#.#.#.##/.#########./...###...../...##....../...#.......',
  gear: '....###..../.#..###..#./..#######../..##...##../####...####/####...####/####...####/..##...##../..#######../.#..###..#./....###....',
  snd: '....#....../...##...#../####.#...#./####..#..#./####..#..#./####..#..#./####..#..#./####.#...#./...##...#../....#....../...........',
  sndx: '....#....../...##....../####.#...#./####..#.#../####...#.../####..#.#../####.#...#./####......./...##....../....#....../...........',
  skull: '..#######../.#########./###########/#...###...#/#...###...#/###########/####.#.####/.#########./..#.#.#.#../..#.#.#.#../...........',
  trap: '...........//#.#.#.#.#.#/#.#.#.#.#.#/###########/.#.......#./..#.....#../.#.......#./###########/#.#.#.#.#.#/#.#.#.#.#.#/...........',
  yell: '.......#..#/.....###...#/..######.#.#/########.#.#/########.#.#/########.#.#/..######.#.#/..##.###...#/..##...#..#./..##......./...........',
  slam: '....###..../....###..../....###..../....###..../..#######../...#####.../....###..../#....#....#/.#.......#./..##...##../....###....',
  blink: '..###....../.#...#...../.#...#.###./..###....#./...#.....#./.#####...#./...#..#####/..#.#..###./.#...#..#../.#...#...../...........',
  dash: '......#..../......##.../####..###../......####./.##########/###########/.##########/......####./####..###../......##.../......#....',
  spin: '...#####.../.##.....##./.#.......##/#...###...#/#..#...#..#/#..#.#.#..#/#..#.###..#/#...#...../.#......##./.##....##../...####....',
  shot: '#........../.##......../..##....###/...##..####/.......####/######..###/.......####/...##..####/..##....###/.##......../#..........',
  heal: '....###..../....###..../....###..../....###..../###########/###########/###########/....###..../....###..../....###..../....###....',
  buff: '.....#...../....###..../...#####.../..#######../.####.####./###..#..###/#...###...#/...#####.../..#######../.####.####./###.....###',
  pull: '###.....###/###.....###/...........//###.....###/###.....###/###.....###/###.....###/####...####/.#########./..#######../....###....',
  invis: '...........//..#..#..#../...........//.#.#####.#./...#...#.../#.#..#..#.#/...#...#.../.#.#####.#./...........//..#..#..#../...........',
};
export function icon(k) {
  let d = '';
  (ICO[k] || ICO.atk).split('/').filter(r => r).forEach((r, y) => { for (const m of r.matchAll(/#+/g)) d += `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`; });
  return `<svg viewBox="0 0 11 11" shape-rendering="crispEdges" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`;
}

// Понятное описание умения по его числам
export function skillText(c) {
  const s = c.sk, st = s.stun ? `, оглушает на ${num(s.stun)} с` : '', kb = s.kb >= 5 ? ', отбрасывает' : '';
  switch (s.kind) {
    case 'trap': return `Ставит капкан под ноги, до ${s.max} сразу. Кто наступит: урон ${s.dmg} и стоит ${num(s.stun)} с`;
    case 'yell': return `Крик ${s.arc >= 3 ? 'вокруг себя' : 'вперёд'} на ${num(s.r)} м: урон ${s.dmg}${st}${s.slow ? `, замедляет на ${num(s.slow)} с` : ''}${kb}`;
    case 'slam': return `Бьёт по земле вокруг на ${num(s.r)} м: урон ${s.dmg}${st}${kb}`;
    case 'blink': return `Прыжок за спину врагу до ${num(s.rng)} м: урон ${s.dmg}${st}`;
    case 'dash': return `Таран вперёд на ${num(s.dist)} м: урон ${s.dmg}${st}${kb}`;
    case 'spin': return `Вертушка ${num(s.dur)} с, бьёт всех ближе ${num(s.r)} м: по ${s.dmg} за оборот`;
    case 'shot': return s.n2 > 1 ? `Веер из ${s.n2} штук до ${num(s.rng)} м: по ${s.dmg} урона каждый${kb}` : `Пускает снаряд до ${num(s.rng)} м: урон ${s.dmg}${kb}`;
    case 'heal': return `Лечит себя на ${s.hp}`;
    case 'buff': return `На ${num(s.dur)} с: бег +${Math.round((s.spd - 1) * 100)}%, урон +${Math.round((s.dmg - 1) * 100)}%, получает меньше на ${Math.round((1 - s.def) * 100)}%`;
    case 'invis': return `Невидимка на ${num(s.dur)} с. Удар из невидимости сильнее в ${num(s.dmg)} раза`;
    case 'pull': return `Притягивает врага до ${num(s.rng)} м: урон ${s.dmg}${st}`;
  }
  return s.n;
}

const spare = c => ['Здарова', 'Иди сюда', 'РЕФ!', 'Ну всё', 'Не бухти', 'Это кто тут?', 'Кто крайний?', c.sk.n];

export class UI {
  constructor(cb = {}) {
    this.cb = cb;
    this.input = null; // проставляет Input
    this.touch = document.body.classList.contains('touch');
    this.screen = 'loading'; // loading | menu | game
    this.set = this.settings = Object.assign({ sens: 1, quality: tg.phone || matchMedia('(pointer: coarse)').matches ? 1 : 2, sfx: 0.8, voice: 1, music: 0.5, hearAll: true, micMode: 'ptt' }, LS.get('set', {}));
    this.ch = clamp(LS.get('ch', 0) | 0, 0, CH.length - 1);
    this.ro = [];
    this.myId = null;
    this.muted = new Set();
    this.talk = new Set();
    this.micState = 'off';
    this.por = {};
    this.PHR = null;
    this.open = new Set();
    this.val = new Map(); // что уже записано в DOM
    this.slots = new Map();
    this.freeSlots = [];
    import('./phrases.js').then(m => { this.PHR = m.PHR; this._phr(); }, () => {});
    this._build();
  }
  // ---------- общее ----------
  get playing() { return this.screen === 'game'; }
  get blocked() { return this.screen !== 'game' || this.open.has('pause') || this.open.has('chat') || this.open.has('hint'); }
  isOpen(k) { return this.open.has(k); }
  phraseList(ch) { const c = CH[ch]; return (this.PHR && this.PHR[c.k] && this.PHR[c.k].length && this.PHR[c.k]) || spare(c); }
  _w(key, v, f) { if (this.val.get(key) !== v) { this.val.set(key, v); f(v); } }
  _tx(sel, v) { this._w('t' + sel, v, x => ($(sel).textContent = x)); }
  _show(k, on, sel = '#' + k) {
    if (on) this.open.add(k); else this.open.delete(k);
    $(sel).classList.toggle('on', on);
    document.body.classList.toggle('o-' + k, on);
  }
  _pt(ch, cls = '') { // портрет или цветная заглушка
    const p = el('span', 'pt ' + cls);
    this._setPt(p, ch);
    return p;
  }
  _setPt(p, ch) {
    p.dataset.ch = ch;
    p.style.backgroundColor = `hsl(${(ch * 47) % 360} 38% 26%)`;
    const u = this.por[ch];
    p.style.backgroundImage = u ? `url(${u})` : '';
    p.textContent = u ? '' : CH[ch].n.slice(0, 3);
  }
  async setPortrait(ch, canvas) {
    try {
      const c = await canvas;
      this.por[ch] = typeof c === 'string' ? c : c.toDataURL('image/png');
      for (const p of document.querySelectorAll(`.pt[data-ch="${ch}"]`)) this._setPt(p, ch);
    } catch (e) { /* останется заглушка */ }
  }
  _say(b, f) { b.addEventListener('click', e => { f(e); if (this.playing && !this.open.has('pause') && e.detail) b.blur(); }); }
  _build() {
    for (const [s, k] of [['#bmic', 'micx'], ['#bchat', 'chat'], ['#bphr', 'phr'], ['#bpause', 'gear'], ['#bset', 'gear']]) $(s + ' .ic').innerHTML = icon(k);
    for (const b of document.querySelectorAll('#pad .ab')) b.querySelector('.ic').innerHTML = icon(b.dataset.b === 'skill' ? 'dash' : b.dataset.b);
    // меню
    this.cells = this._grid($('#grid'), i => this.pick(i), true);
    this.dcells = this._grid($('#dgrid'), i => this._next(i));
    $('#nick').value = LS.get('nick', '') || tg.name.slice(0, 16);
    $('#go').addEventListener('submit', e => {
      e.preventDefault();
      const name = this.nick();
      $('#nick').blur();
      LS.set('nick', $('#nick').value.trim() ? name : '');
      LS.set('ch', this.ch);
      this.cb.onPlay && this.cb.onPlay({ name, ch: this.ch });
    });
    this._say($('#bset'), () => this.pause(true));
    // чат
    $('#cform').addEventListener('submit', e => {
      e.preventDefault();
      const m = $('#cin').value.trim().slice(0, 120);
      $('#cin').value = '';
      this.closeChat();
      if (m && this.cb.onChat) this.cb.onChat(m);
    });
    $('#cx').addEventListener('click', () => this.closeChat());
    this._say($('#bchat'), () => (this.open.has('chat') ? this.closeChat() : this.openChat()));
    this._say($('#bphr'), () => this.phrases());
    this._say($('#top'), () => this.score(!this.open.has('score')));
    this._say($('#bpause'), () => this.pause(true));
    this._say($('#sx'), () => { this.score(false); this.input && this.input.lock(); });
    this._say($('#px'), () => this.pause(false));
    this._say($('#phx'), () => this.phrases(false));
    this._say($('#phm'), () => { this.phAll = !this.phAll; this._phr(); });
    this._say($('#hgo'), () => this.closeHint());
    $('#hint').addEventListener('click', () => this.closeHint());
    $('#score').addEventListener('click', e => { if (e.target.id === 'score') { this.score(false); this.input && this.input.lock(); } });
    // микрофон: удерживать, а короткое нажатие в режиме «по кнопке» включает до следующего нажатия
    const m = $('#bmic');
    m.addEventListener('pointerdown', e => {
      e.preventDefault();
      e.stopPropagation();
      try { m.setPointerCapture(e.pointerId); } catch (x) { /* палец уже убран */ }
      this._mt = performance.now();
      if (this._latch) { this._latch = false; this._mt = 0; return this.micUp(); }
      this.micDown();
    });
    const up = e => {
      if (!this._mt) return;
      const short = performance.now() - this._mt < 300;
      this._mt = 0;
      if (this._ptt && short && e.type === 'pointerup') { this._latch = true; return this._mic(); }
      if (!this._latch) this.micUp();
    };
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) m.addEventListener(n, up);
    m.addEventListener('keydown', e => { if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) { e.preventDefault(); e.stopPropagation(); if (this._ptt) this.micUp(); else { this.micDown(); this._latch = !!this._ptt; this._mic(); } } });
    // имена над головами
    for (let i = 0; i < NAMES; i++) {
      const o = el('div', 'nm');
      o.innerHTML = '<p></p><b></b><i><s></s></i>';
      const s = { o, p: o.children[0], n: o.children[1], h: o.querySelector('s'), vis: null, say: null, nt: null, hp: -1, vo: null };
      $('#names').append(o);
      this.freeSlots.push(s);
    }
    for (let i = 0; i < 4; i++) $('#dmg').append(el('i'));
    this.dmgN = 0;
    this._tick = setInterval(() => this._second(), 200);
    this._mic();
    this._sel(this.ch);
  }
  setTouch(on) { this.touch = on; this._mic(); if (this.open.has('hint')) this._hintBody(); }
  _grid(box, f, radio) {
    const cells = CH.map((c, i) => {
      const b = el('button', 'cell');
      b.type = 'button';
      b.append(this._pt(i), el('em', '', c.n));
      b.setAttribute('aria-label', c.n);
      if (radio) b.setAttribute('role', 'radio');
      this._say(b, () => f(i));
      box.append(b);
      return b;
    });
    if (radio) box.addEventListener('keydown', e => {
      const n = Math.max(1, getComputedStyle(box).gridTemplateColumns.split(' ').length), d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: n, ArrowUp: -n }[e.code];
      if (!d) return;
      e.preventDefault();
      const j = clamp(this.ch + d, 0, CH.length - 1);
      this.pick(j);
      cells[j].focus();
    });
    box.classList.add('sc');
    return cells;
  }
  back() { // Esc: закрыть верхнее окно или открыть паузу
    for (const [k, f] of [['hint', () => this.closeHint()], ['chat', () => this.closeChat()], ['phr', () => this.phrases(false)], ['pause', () => this.pause(false)], ['score', () => this.score(false)]]) if (this.open.has(k)) { f(); return true; }
    if (this.playing) { this.pause(true); return true; }
    return false;
  }

  // ---------- загрузка и меню ----------
  loading(frac, text) {
    if (frac >= 1 && this.screen !== 'loading') return;
    $('#loading').classList.add('on');
    $('#lbar').style.width = clamp(frac || 0, 0, 1) * 100 + '%';
    if (text) $('#ltext').textContent = text;
  }
  _to(s) {
    this.screen = s;
    window.LESNIK_READY = true;
    $('#loading').classList.remove('on');
    $('#menu').classList.toggle('on', s === 'menu');
    document.body.classList.toggle('play', s === 'game');
    document.body.classList.toggle('inmenu', s === 'menu');
  }
  menu(o = {}) {
    if (this.screen !== 'menu') {
      const first = this.screen === 'loading';
      this._to('menu');
      for (const k of ['pause', 'score', 'dead', 'end', 'phr', 'hint']) this._show(k, false);
      this.closeChat();
      this.names([]);
      this.status(null);
      if (this.input) { this.input.unlock(); this.input.reset(); }
      if (!$('#nick').value && tg.name) $('#nick').value = tg.name.slice(0, 16);
      this._sel(this.ch);
      this.cells[this.ch].scrollIntoView({ block: 'nearest' });
      if (first && this.cb.onChar) this.cb.onChar(this.ch);
    }
    if ('online' in o || 'players' in o) {
      const on = o.online, n = o.players | 0, e = $('#online');
      e.className = on === false ? 'off' : on == null ? 'wait' : 'ok';
      e.textContent = on === false ? 'Сервер спит. Можно подраться с ботами' : on == null ? 'Ищу сервер...' : n ? `Онлайн: ${n}` : 'Онлайн пока никого, есть боты';
    }
  }
  nick() { return ($('#nick').value.trim() || tg.name || 'Гость').slice(0, 16); }
  stageRect() { return $('#stage').getBoundingClientRect(); }
  pick(i) {
    this._sel(i);
    LS.set('ch', i);
    tg.haptic('select');
    this.cb.onChar && this.cb.onChar(i);
  }
  _sel(i) {
    this.ch = i;
    const c = CH[i];
    this.cells.forEach((b, j) => { b.classList.toggle('cur', j === i); b.setAttribute('aria-checked', j === i); b.tabIndex = j === i ? 0 : -1; });
    this.dcells.forEach((b, j) => b.classList.toggle('cur', j === i));
    if (this.pcells) this.pcells.forEach((b, j) => b.classList.toggle('cur', j === i));
    $('#in').textContent = c.n;
    $('#idt').textContent = c.d;
    $('#ist').innerHTML = '';
    for (const [n, v, f] of [['Здоровье', c.hp, c.hp / 180], ['Скорость', num(c.v), (c.v - 3) / 3.5], ['Удар', c.dmg, (c.dmg - 6) / 10]]) {
      const r = el('div', 'sr'), u = el('u'), s = el('s');
      s.style.width = clamp(f, 0.08, 1) * 100 + '%';
      u.append(s);
      r.append(el('span', '', n), u, el('b', '', v));
      $('#ist').append(r);
    }
    const k = $('#isk'), ic = el('span', 'ic'), d = el('p', '', skillText(c) + '. ');
    ic.innerHTML = icon(c.sk.kind);
    d.append(el('small', '', `Откат ${num(c.sk.cd)} с`));
    k.replaceChildren(ic, el('b', '', c.sk.n), d);
  }
  _next(i) { // сменить бойца во время игры
    this.pick(i);
    this._tx('#dh', `Выйдешь бойцом: ${CH[i].n}`);
    if (!this.open.has('dead')) this.toast(`${CH[i].n}: выйдешь после смерти`);
  }

  // ---------- игра ----------
  game() {
    if (this.screen === 'game') return;
    this._to('game');
    this.alive();
    $('#clog').replaceChildren();
    $('#feed').replaceChildren();
    this.phAll = false;
    this._phr();
    const k = this.touch ? 'hintT' : 'hintP';
    if (!LS.get(k, 0)) { LS.set(k, 1); this._hintBody(); this._show('hint', true); $('#hgo').focus({ preventScroll: true }); } else if (this.input) this.input.lock();
  }
  _hintBody() {
    const rows = this.touch
      ? [['Левый палец', 'ходить, до упора: бегом'], ['Правый палец', 'крутить камеру'], ['icon:atk', 'удар серией, держать: тяжёлый'], ['icon:' + CH[this.ch].sk.kind, 'умение: ' + CH[this.ch].sk.n], ['icon:dodge', 'рывок от удара'], ['icon:block', 'держать блок'], ['icon:throw', 'бросок издалека'], ['icon:mic', 'голос: держать или нажать']]
      : [['WASD', 'ходить, Shift: бегом'], ['Мышь', 'крутить камеру'], ['ЛКМ', 'удар серией, держать: тяжёлый'], ['ПКМ', 'держать блок'], ['Пробел', 'рывок от удара'], ['E', 'умение: ' + CH[this.ch].sk.n], ['F', 'бросок издалека'], ['V', 'держать и говорить голосом'], ['T, 1-8', 'фразы бойца'], ['Enter', 'чат'], ['Tab', 'счёт'], ['Esc', 'пауза и настройки']];
    $('#hbody').replaceChildren(...rows.map(([a, b]) => {
      const r = el('p'), x = el('b');
      if (a.startsWith('icon:')) x.innerHTML = icon(a.slice(5)); else x.textContent = a;
      r.append(x, el('span', '', b));
      return r;
    }));
  }
  closeHint() {
    if (!this.open.has('hint')) return false;
    this._show('hint', false);
    if (this.input) this.input.lock();
    return true;
  }
  lockHint(on) { $('#lockh').classList.toggle('on', !!on && !this.open.has('score') && !this.open.has('phr') && !this.open.has('dead') && !this.open.has('end')); }
  status(t) { const s = $('#status'); s.classList.toggle('on', !!t); if (t) s.textContent = t; }
  setRoster(ro, myId) {
    this.ro = ro || [];
    if (myId != null) this.myId = myId;
    const s = this.sorted = [...this.ro].sort((a, b) => b.k - a.k || a.d - b.d);
    const t = $('#t3'), top = s.slice(0, 3), me = s.findIndex(r => r.id === this.myId);
    if (me > 2) top[2] = s[me];
    t.replaceChildren(...top.map(r => {
      const e = el('span', r.id === this.myId ? 'my' : '');
      e.append(el('i', '', s.indexOf(r) + 1), el('em', '', r.n), el('b', '', r.k));
      return e;
    }));
    if (this.open.has('score')) this._score();
  }
  me(o) {
    if (o.ch != null) this._w('mch', o.ch, c => {
      this._setPt($('#mpt'), c);
      const b = $('#pad [data-b=skill]');
      b.querySelector('.ic').innerHTML = icon(CH[c].sk.kind);
      b.setAttribute('aria-label', 'Умение: ' + CH[c].sk.n);
      this.gch = c;
      this.phAll = false;
      this._phr();
    });
    if (o.hp != null) {
      const f = clamp(o.hp / (o.maxHp || 100), 0, 1);
      this._w('hp', Math.round(f * 200), v => ($('#mhp').style.transform = `scaleX(${v / 200})`));
      this._tx('#mhpn', String(Math.max(0, Math.ceil(o.hp))));
      this._w('low', f > 0 && f < 0.3, v => document.body.classList.toggle('lowhp', v));
    }
    if (o.stam != null) {
      this._w('st', Math.round(clamp(o.stam, 0, 100)), v => ($('#mst').style.transform = `scaleX(${v / 100})`));
      this._w('nost', o.stam < 22, v => $('#me').classList.toggle('tired', v));
    }
    this._cd('skill', o.cd, o.cdMax);
    this._cd('throw', o.thr, o.thrMax);
  }
  _cd(k, v, max) {
    if (v == null) return;
    this.cdm = this.cdm || {};
    const m = max || (this.cdm[k] = v > 0 ? Math.max(this.cdm[k] || 0, v) : 0) || 1;
    const b = (this.cde = this.cde || {})[k] || (this.cde[k] = $(`#pad [data-b=${k}]`));
    this._w('cd' + k, Math.round(clamp(v / m, 0, 1) * 72), p => {
      const was = b.classList.contains('cd');
      b.classList.toggle('cd', p > 0);
      b.firstChild.style.setProperty('--p', p * 5 + 'deg');
      if (was && !p) { b.classList.remove('rdy'); void b.offsetWidth; b.classList.add('rdy'); }
    });
    this._w('cn' + k, v > 0 ? String(Math.ceil(v)) : '', t => (b.querySelector('s').textContent = t));
  }
  round(o) {
    if (!o) return;
    this.rd = { ...this.rd, ...o, at: performance.now() };
    if (!o.brk && this.open.has('end')) { this._show('end', false); if (this.input) this.input.lock(); }
    this._second();
  }
  _second() {
    if (this.rd) {
      const l = Math.max(0, Math.ceil(this.rd.left - (performance.now() - this.rd.at) / 1000)), brk = !!this.rd.brk;
      this._tx('#clk', `${(l / 60) | 0}:${String(l % 60).padStart(2, '0')}`);
      this._w('hot', !brk && l <= 30, v => $('#clk').classList.toggle('hot', v));
      if (this.open.has('end')) this._tx('#ecd', brk ? `Новый раунд через ${l}` : 'Сейчас начнём');
    }
    if (this.deadAt) {
      const t = Math.ceil((this.deadAt - performance.now()) / 1000);
      this._tx('#dcd', t > 0 ? `Возвращаешься через ${t}` : 'Выходишь...');
    }
    const now = performance.now();
    for (const box of ['#feed', '#clog']) for (const l of $(box).children) if (l.till && now > l.till) { l.classList.add('old'); if (box === '#feed' && now > l.till + 500) l.remove(); }
  }
  feed(a, v) {
    const l = el('div', 'fl'), box = $('#feed'), nm = r => el('b', r.id === this.myId ? 'my' : '', r.n), k = el('span', 'ic');
    k.innerHTML = icon('skull');
    if (a && v && a.id !== v.id) l.append(nm(a));
    l.append(k);
    if (v) l.append(nm(v));
    l.till = performance.now() + 5500;
    box.append(l);
    while (box.children.length > 4) box.firstChild.remove();
  }
  chat(name, m, color) {
    const l = el('div', 'cl'), box = $('#clog');
    if (name) { const b = el('b', '', name + ': '); if (color) b.style.color = color; l.append(b); }
    l.append(m);
    l.till = performance.now() + 12000;
    box.append(l);
    while (box.children.length > 30) box.firstChild.remove();
    box.scrollTop = 1e6;
  }
  toast(m) {
    const t = $('#toast');
    t.textContent = m;
    t.classList.add('on');
    clearTimeout(this._tt);
    this._tt = setTimeout(() => t.classList.remove('on'), 2600);
  }
  damage(a) { // 0 спереди, π/2 справа, π сзади
    const i = $('#dmg').children[this.dmgN++ % 4];
    i.style.transform = `rotate(${a}rad)`;
    i.className = '';
    void i.offsetWidth;
    i.className = 'on';
  }
  dmg(n) { // цифра урона, который нанёс я
    const e = el('div', 'dn', n);
    e.style.marginLeft = ((Math.random() * 60) | 0) - 30 + 'px';
    $('#names').append(e);
    setTimeout(() => e.remove(), 700);
  }
  death({ killer, phrase, t } = {}) {
    const k = $('#dk'), self = !killer || killer.id === this.myId;
    k.replaceChildren();
    if (self) k.append(el('p', '', 'Сам справился'));
    else {
      const d = el('div');
      d.append(el('span', '', killer.n), el('small', '', CH[killer.ch].n + (killer.b ? ', бот' : '')));
      if (phrase) d.append(el('q', '', phrase));
      k.append(this._pt(killer.ch, 'xl'), d);
    }
    this.deadAt = performance.now() + (t == null ? RESPAWN : t) * 1000;
    this._tx('#dh', 'Сменить бойца');
    this.phrases(false);
    this._show('dead', true);
    this.dcells[this.ch].scrollIntoView({ block: 'nearest', inline: 'center' });
    if (this.input) this.input.unlock();
    this._second();
  }
  alive() {
    if (!this.open.has('dead')) return;
    this.deadAt = 0;
    this._show('dead', false);
    if (this.input && !this.blocked && !this.open.has('end') && !this.open.has('score')) this.input.lock();
  }
  endRound(top, myId = this.myId) {
    const p = $('#pod'), sk = ['Главный по лесу', 'Почти', 'Тоже дрался'];
    p.replaceChildren(...[1, 0, 2].filter(i => top[i]).map(i => {
      const r = top[i], d = el('div', 'pl p' + (i + 1));
      d.append(this._pt(r.ch, 'xl'), el('b', r.id === myId ? 'my' : '', r.n), el('small', '', sk[i]), el('u', '', i + 1), el('span', '', 'убийств: ' + r.k));
      return d;
    }));
    const s = this.sorted || [], i = s.findIndex(r => r.id === myId), n = top.findIndex(r => r.id === myId);
    $('#eme').textContent = n === 0 ? 'Ты первый. РЕФ заслужен' : i >= 0 ? `Твоё место: ${(n >= 0 ? n : i) + 1} из ${s.length}, убийств: ${s[i].k}` : '';
    this.score(false);
    this.phrases(false);
    this._show('end', true);
    this._second();
    if (this.input) this.input.unlock();
  }
  names(list) {
    const seen = this._seen || (this._seen = new Set());
    seen.clear();
    for (const o of list) {
      if (o.me && !o.say || o.vis === false || o.vis === 0) continue;
      let s = this.slots.get(o.id);
      if (!s) { if (!(s = this.freeSlots.pop())) continue; this.slots.set(o.id, s); }
      seen.add(o.id);
      const op = typeof o.vis === 'number' ? o.vis : 1;
      if (s.vis !== op) { s.vis = op; s.o.style.opacity = op; s.o.style.visibility = 'visible'; }
      s.o.style.transform = `translate3d(${o.x | 0}px,${o.y | 0}px,0) translate(-50%,-100%)`;
      const n = o.me ? '' : o.n;
      if (s.nt !== n) { s.nt = n; s.n.textContent = n; s.o.classList.toggle('me', !!o.me); }
      const h = Math.round(clamp(o.hp / (o.maxHp || 100), 0, 1) * 50);
      if (s.hp !== h) { s.hp = h; s.h.style.transform = `scaleX(${h / 50})`; }
      const y = o.say || '';
      if (s.say !== y) { s.say = y; s.p.textContent = y; s.p.className = y ? 'on' : ''; s.o.classList.toggle('top', !!y); }
      const vo = !!o.voice || this.talk.has(o.id);
      if (s.vo !== vo) { s.vo = vo; s.o.classList.toggle('vo', vo); }
    }
    for (const [id, s] of this.slots) if (!seen.has(id)) {
      s.o.style.visibility = 'hidden';
      s.vis = null;
      this.slots.delete(id);
      this.freeSlots.push(s);
    }
  }
  talking(ids) {
    this.talk = new Set(ids);
    const n = this.ro.filter(r => this.talk.has(r.id) && r.id !== this.myId).map(r => r.n);
    this._tx('#spk', n.length ? 'Говорит: ' + n.slice(0, 3).join(', ') : '');
  }
  net(ms) {
    this._tx('#ping', ms > 0 ? Math.round(ms) + ' мс' : '');
    this._w('bad', ms > 180, v => $('#ping').classList.toggle('bad', v));
  }

  // ---------- микрофон ----------
  // cb.onMic: 'on' попросить доступ и включить, 'off' выключить, 'down' и 'up' говорить по кнопке
  mic(state) {
    if (state === 'unsupported') { this.toast('Тут голос не работает. Открой игру в другом браузере'); state = 'off'; }
    if (state === 'denied' && this.micState !== 'denied') this.toast('Микрофон запрещён. Разреши его в настройках приложения');
    this.micState = state;
    if (state === 'off' || state === 'denied') this._ptt = this._latch = false;
    this._mic();
  }
  _mic() {
    const s = this.micState, open = this.set.micMode === 'open', b = $('#bmic');
    const live = s === 'live' || this._ptt, pc = !this.touch;
    b.className = 'ib ' + (s === 'denied' ? 'denied' : live ? 'live' : s);
    this._w('mici', s === 'off' || s === 'denied' ? 'micx' : 'mic', k => (b.querySelector('.ic').innerHTML = icon(k)));
    const t = s === 'denied' ? 'запрет' : s === 'off' ? 'голос' : live ? 'в эфире' : open ? 'слушаю' : pc ? 'держи V' : 'держи';
    b.querySelector('em').textContent = t;
    b.setAttribute('aria-label', { off: 'Голос выключен. Включить микрофон', denied: 'Микрофон запрещён. Попробовать ещё раз', live: 'Тебя слышно' }[live ? 'live' : s] || (open ? 'Микрофон включён. Выключить' : 'Держать, чтобы говорить'));
    if (this.open.has('pause')) this._micRow();
  }
  micDown() {
    const s = this.micState, on = m => this.cb.onMic && this.cb.onMic(m);
    if (s === 'off' || s === 'denied') { on('on'); if (this.set.micMode === 'ptt') this.toast(this.touch ? 'Держи кнопку и говори' : 'Держи V и говори'); return; }
    if (this.set.micMode === 'open') return on('off');
    if (this._ptt) return;
    this._ptt = true;
    on('down');
    this._mic();
  }
  micUp() {
    if (!this._ptt) return;
    this._ptt = this._latch = false;
    this.cb.onMic && this.cb.onMic('up');
    this._mic();
  }

  // ---------- чат и фразы ----------
  openChat() {
    if (this.open.has('chat')) return;
    this.phrases(false);
    this._show('chat', true, '#cform');
    if (this.input) this.input.reset();
    $('#cin').focus({ preventScroll: true });
    $('#clog').scrollTop = 1e6;
  }
  closeChat() {
    if (!this.open.has('chat')) return;
    this._show('chat', false, '#cform');
    $('#cin').blur();
    scrollTo(0, 0);
  }
  phrases(on = !this.open.has('phr')) {
    if (on === this.open.has('phr')) return;
    if (on) this.phAll = false;
    this._show('phr', on);
    if (on) this._phr();
    if (this.input) on ? this.input.unlock() : this.playing && !this.open.has('dead') && !this.open.has('end') && !this.blocked && this.input.lock();
  }
  _phr() {
    const c = this.gch != null ? this.gch : this.ch, all = this.phraseList(c), l = this.phAll ? all : all.slice(0, 8), box = $('#phl');
    if (!this.open.has('phr')) return;
    box.className = 'sc' + (this.phAll ? ' all' : '');
    box.replaceChildren(...l.map((t, i) => {
      const b = el('button');
      if (i < 8) b.append(el('kbd', '', i + 1));
      b.append(el('span', '', t));
      this._say(b, () => this.say(i));
      return b;
    }));
    box.scrollTop = 0;
    $('#phm').textContent = this.phAll ? 'Назад' : `Ещё ${Math.max(0, all.length - 8)}`;
    $('#phm').hidden = all.length <= 8;
  }
  say(i) {
    const n = performance.now();
    if (i < 0 || i >= this.phraseList(this.gch != null ? this.gch : this.ch).length) return;
    this.phrases(false);
    if (n - (this._st || -1e9) < 700) return;
    this._st = n;
    this.cb.onSay && this.cb.onSay(i);
  }

  // ---------- счёт ----------
  score(on) {
    if (on === this.open.has('score')) return;
    if (on) { this.phrases(false); this._score(); if (this.input) this.input.unlock(); }
    this._show('score', on);
  }
  _score() {
    const box = $('#stab'), h = el('div', 'rw hd');
    h.append(el('i', '', '#'), el('span'), el('b', '', 'Боец'), el('em', '', 'Уб.'), el('em', '', 'См.'), el('span', '', ''));
    const top = box.scrollTop;
    box.classList.add('sc');
    box.replaceChildren(h, ...(this.sorted || []).map((r, i) => {
      const w = el('div', 'rw' + (r.id === this.myId ? ' my' : '')), n = el('b', '', r.n), off = this.muted.has(r.id);
      n.append(el('small', '', CH[r.ch].n + (r.b ? ', бот' : '') + (r.s > 2 ? `, серия ${r.s}` : '')));
      w.append(el('i', '', i + 1), this._pt(r.ch), n, el('em', '', r.k), el('em', '', r.d));
      if (!r.b && r.id !== this.myId) {
        const b = el('button', 'ib' + (off ? ' off' : ''));
        b.innerHTML = icon(off ? 'sndx' : 'snd');
        b.setAttribute('aria-label', (off ? 'Включить голос: ' : 'Заглушить голос: ') + r.n);
        b.setAttribute('aria-pressed', off);
        this._say(b, () => this._mute(r.id, !this.muted.has(r.id)));
        w.append(b);
      } else w.append(el('span'));
      return w;
    }));
    box.scrollTop = top;
  }
  _mute(id, on) {
    if (on) this.muted.add(id); else this.muted.delete(id);
    this.cb.onMute && this.cb.onMute(id, on);
    if (this.open.has('score')) this._score();
  }

  // ---------- пауза и настройки ----------
  pause(on) {
    if (on === this.open.has('pause')) return;
    this._show('pause', on);
    if (on) {
      this.phrases(false);
      this.score(false);
      if (this.input) { this.input.unlock(); this.input.reset(); }
      this._pause();
    } else if (this.playing && this.input && !this.open.has('dead') && !this.open.has('end')) this.input.lock();
  }
  _setv(k, v) {
    this.set[k] = v;
    LS.set('set', this.set);
    if (k === 'micMode') { this.micUp(); this._mic(); }
    this.cb.onSetting && this.cb.onSetting(k, v);
  }
  _pause() {
    const g = this.playing, box = $('#pbody'), S = this.set, row = (n, ...x) => { const r = el('div', 'st'); r.append(el('span', '', n), ...x); return r; };
    $('#ptt').textContent = g ? 'ПАУЗА' : 'НАСТРОЙКИ';
    const rng = (n, k, a, b, st, f) => {
      const i = el('input'), v = el('b', '', f(S[k]));
      Object.assign(i, { type: 'range', min: a, max: b, step: st });
      i.value = S[k];
      i.setAttribute('aria-label', n);
      i.addEventListener('input', () => { v.textContent = f(+i.value); this._setv(k, +i.value); });
      return row(n, i, v);
    };
    const seg = (n, k, os) => {
      const d = el('div', 'seg');
      d.setAttribute('role', 'group');
      d.setAttribute('aria-label', n);
      const bs = os.map(([v, t]) => { const b = el('button', '', t); b.type = 'button'; b.addEventListener('click', () => { this._setv(k, v); pa(); }); d.append(b); return [v, b]; });
      const pa = () => bs.forEach(([v, b]) => { b.classList.toggle('cur', S[k] === v); b.setAttribute('aria-pressed', S[k] === v); });
      pa();
      return row(n, d);
    };
    const pc = v => Math.round(v * 100) + '%';
    box.className = 'pb sc';
    const kids = [
      rng(this.touch ? 'Камера' : 'Мышь', 'sens', 0.3, 2.5, 0.1, v => 'x' + num(v)),
      seg('Графика', 'quality', [[0, 'Слабая'], [1, 'Средняя'], [2, 'Сочная']]),
      rng('Звуки', 'sfx', 0, 1, 0.05, pc),
      rng('Музыка', 'music', 0, 1, 0.05, pc),
      rng('Голоса', 'voice', 0, 1, 0.05, pc),
      seg('Микрофон', 'micMode', [['ptt', 'По кнопке'], ['open', 'Всегда']]),
    ];
    this.mrow = el('div', 'seg');
    this.mrow.setAttribute('role', 'group');
    if (g) kids.push(row('Мой голос', this.mrow));
    kids.push(seg('Слышно', 'hearAll', [[true, 'Всю карту'], [false, 'Кто рядом']]));
    if (g) {
      const s = el('div', 'strip');
      this.pcells = this._grid(s, i => this._next(i));
      this.pcells[this.ch].classList.add('cur');
      kids.push(el('h4', '', 'Боец на следующий выход'), s);
    } else this.pcells = null;
    box.replaceChildren(...kids);
    this._micRow();
    const f = $('#pfoot'), bt = (t, c, fn) => { const b = el('button', c, t); b.type = 'button'; b.addEventListener('click', fn); return b; };
    f.replaceChildren(bt(g ? 'Драться' : 'Готово', 'big', () => this.pause(false)), bt('Позвать', '', async () => { const r = await tg.share(); if (r === 'copied') this.toast('Ссылка скопирована'); if (r === 'fail') this.toast('Не вышло поделиться'); }));
    if (g) f.append(bt('Управление', '', () => { this.pause(false); this._hintBody(); this._show('hint', true); if (this.input) this.input.unlock(); }), bt('В меню', 'red', () => { this.pause(false); this.cb.onExit && this.cb.onExit(); }));
    if (this.pcells) this.pcells[this.ch].scrollIntoView({ block: 'nearest', inline: 'center' });
    box.scrollTop = 0;
  }
  _micRow() {
    if (!this.mrow) return;
    const s = this.micState, on = s === 'on' || s === 'live', m = (t, v, c) => { const b = el('button', c ? 'cur' : '', t); b.type = 'button'; b.setAttribute('aria-pressed', c); b.addEventListener('click', () => { if (v !== (this.micState === 'on' || this.micState === 'live')) this.cb.onMic && this.cb.onMic(v ? 'on' : 'off'); }); return b; };
    this.mrow.replaceChildren(m(s === 'denied' ? 'Запрещён' : 'Вкл', true, on), m('Выкл', false, !on));
  }
}
