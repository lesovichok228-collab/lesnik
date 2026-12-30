// Экраны и HUD. Только DOM, three.js не нужен.
import { CH, ROUNDS, T_INTRO, SPEED } from '../shared/const.js';
import { tg } from './tg.js';
import { likes } from './messages.js';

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
const now = () => performance.now();
const pick = a => a[Math.floor(Math.random() * a.length)];
const pl = (n, a, b, c) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c);
const again = (e, c) => { e.classList.remove(c); void e.offsetWidth; e.classList.add(c); };
const NAMES = 24;

// Сообщения чата с числом реакций, всё из MESSAGES.txt: бегущая строка, итог раунда, загрузка
const MSG = [
  [11, 'Накидайте реакций'], [9, 'Я погнал'], [9, 'Эта мемная)'], [9, 'фиксирую'], [8, 'повоняю тут малеха селедочкой, ничего?'], [7, 'что же ты такой обиженный то на всю жизнь'], [7, 'То что я скидывал было я не буду отрицать'], [7, 'Лесник жалуется на тебя'], [7, 'Я же заплатил'],
  [6, 'салат называется все что под руку попалось'], [6, 'меня барби разлюбила'], [6, 'Ну ты хоть нас не покидай 😭'], [6, 'Всем природы 🐈🌞☀️❤️'], [6, 'Обещал зделал'], [6, 'Лесников станет больше'], [6, 'Наглая морда'], [6, 'шквалистый ветер'], [6, 'Я просто 842 на такси потратил'], [6, 'Это могла быть ты'],
  [5, 'Кто на планету конфет?'], [5, 'Пираты есть в чате?'], [5, 'Такой кайф я никогда не испытывал'], [5, 'Брысь брысь'], [5, 'Чудовище'], [5, 'Лесник ты раньше другим был.'], [5, 'Пойду белок кормить'], [5, 'Шпрота лежанка'], [5, 'Я не знаю пока не доживу не узнаю'], [5, 'рефрефреф'], [5, 'Туннель работает'], [5, 'Терпим дальше'], [5, 'Качество и постоянство'], [5, 'Штраф за тарелку'], [5, 'Ура я живой'], [5, 'Езжай куда ехал'], [5, 'Он мне так и не вернул 405 рублей'], [5, 'сидим не бухтим лодку не раскачиваем'], [5, 'Чё за подставка нищенская'],
  [4, 'тишину хапнули'], [4, 'поршень'], [4, 'знает место'], [4, 'Вы чё оборзели все'], [4, 'Пока только в цирке'], [4, 'весь сброд арчи чата собрался'], [4, 'Мне зубную пасту подарили а зубы нет'], [4, 'Сейчас самое лучшее время есть солянку с дыней'], [4, 'наносит ответный удар'], [4, 'У меня не чего не получается!'], [4, 'Лесника фура сбила'], [4, 'Я не бот'], [4, 'Нервничать будешь'], [4, 'Извинись'], [4, 'Похоже что на тапок'], [4, 'вставать в 4 на поезд'], [4, 'Обрел идеальную форму - шар'], [4, 'Расческа сломалась'], [4, 'Дверь закрывал головой'], [4, 'Главный по тунцу'], [4, 'Наконец-то снег'], [4, 'Держим кулаки.'], [4, 'У меня нет слов, одни эмоции...'], [4, 'лень было даже пробел нажать'],
  [3, 'пошла возня'], [3, 'кажется началось'], [3, 'причина тряски'], [3, 'страха нет'], [3, 'пошла жара'], [3, 'о как'], [3, 'было было'],
];
const TITLES = { 1: ['Главный по тунцу', 'На все руки мастер!', 'Качество и постоянство', 'страха нет'], 2: ['Терпим дальше', 'фиксирую', 'Обещал зделал', 'Держим кулаки.'], 3: ['Ура я живой', 'о как', 'Пока только в цирке', 'знает место'], mid: ['Я не бот', 'У меня не сегодня...', 'было было', 'Езжай куда ехал', 'Дверь закрывал головой'], last: ['Терпила матча', 'У меня не чего не получается!', 'Извинись'] };
const COMBO = { 2: 'о как', 3: 'пошла жара', 4: 'страха нет', 5: 'весь сброд собрал' };
const VERB = { 0: ['сдул', 'уронил', 'выкинул'], self: ['сам улетел', 'сам упал', 'не удержался'] };

// Пиксельные значки 11×11
const ICO = {
  atk: '...#####.../..#######../.#########./.#########./##########./####.#####./####.#####./.##.######./..#######../.........../..#######..',
  jump: '.....#...../....###..../...#####.../..#######../.####.####./.###...###./.....#...../....###..../...#####.../..###.###../..##...##..',
  grab: '....#.#..../..#.#.#.#../..#.#.#.#../..#.#.#.#../#.#######../##.######../.########../..#######../..######.../...#####.../...#####...',
  tom: '.....#...../..##.#.##../...#####.../.####.####./.#########./###########/##.########/##.########/.##.######./..#######../....###....',
  man: '....###..../...#####.../...#####.../....###..../.........../..#######../.#########./.#########./.#########./.#########./...........',
  horn: '........#../......###../...######.#/#########.#/#########.#/#########.#/...######.#/..#...###../..##....#../...##....../...........',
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

// Что делает супер. Урона нет, тут всё про толкание
export const superCd = c => Math.max(8, c.sk.cd * 1.15);
export function skillText(c) {
  const s = c.sk;
  switch (s.kind) {
    case 'trap': return 'Кладёт капкан за спину. Кто наступит, встанет столбом: толкай';
    case 'yell': return s.slow ? `Порча на всех вокруг: ${num(s.slow)} с еле ползут` : s.arc >= 3 ? 'Орёт на всех вокруг и сдувает к краю' : s.kb >= 5 ? 'Орёт вперёд: толпу сдувает как ветром' : 'Орёт вперёд: всех оттолкнёт и оглушит';
    case 'slam': return 'Прыг и бах об землю: всех рядом подкинет и раскидает';
    case 'blink': return 'Появляется у врага за спиной и сразу даёт пинка';
    case 'dash': return 'Таран вперёд. Кого задел, тот полетел. Тормози до края';
    case 'spin': return `Крутится ${num(s.dur)} с и расшвыривает всех рядом`;
    case 'shot': return s.proj === 'truck' ? 'Выпускает фуру. Сносит всех на пути, не тормозит' : s.n2 > 5 ? `Веер из ${s.n2} штук: каждая подвинет` : `Веер из ${s.n2} штук: каждая хорошо толкает`;
    case 'heal': return 'Снимает все синяки, и секунду тебя не сдвинуть';
    case 'buff': return `${num(s.dur)} с бегает быстрее, а толкает сильнее`;
    case 'invis': return `${num(s.dur)} с тебя не видно. Подкрадись и толкни`;
    case 'pull': return 'Дёргает врага к себе. Лучше всего через пропасть';
  }
  return s.n;
}

const spare = c => ['Здарова', 'Иди сюда', 'РЕФ!', 'Ну всё', 'Не бухти', 'Это кто тут?', 'Кто крайний?', c.sk.n];
// синяки: 0% белый, 60% жёлтый, 200% красный
const dmgCol = v => (v < 60 ? `hsl(50 100% ${100 - v * 0.6}%)` : `hsl(${Math.max(0, 50 - (v - 60) * 0.42) | 0} 100% ${Math.max(58, 64 - (v - 60) * 0.05) | 0}%)`);

// правило коротко: что делать и чего бояться
const HELP = {
  truck: ['Уходи с красной полосы: по ней едет фура', 'Собьёт фура или упадёшь с края, вылетишь'], iron: ['Выходи из тени: туда упадёт утюг', 'Пол ломается, не провались'],
  herring: ['Селёдка у тебя? Догони любого и ударь', 'У кого рванёт, тот вылетит'], money: ['Собери больше всех денег. Бей банкомат и богатых', 'Ударили или упал: часть денег потеряешь'],
  ball: ['Разгонись и вытолкни других с арены', 'Край рушится, держись ближе к центру'], wind: ['Дует ветер? Встань за трубу или ларёк', 'Сдует с крыши, вылетишь'],
  chairs: ['Музыка стихла? Беги и садись на стул', 'Стульев меньше, чем людей. Остался стоять, смоет'], light: ['Зелёный: беги вверх. Красный: стой и не двигайся', 'Шевельнулся на красном, отбросит назад'],
  quiz: ['Прочитай вопрос и встань на ответ', 'Неверные площадки провалятся'], floor: ['Всё время двигайся: плитки под тобой падают', 'Упал ниже последнего этажа, вылетел'],
  soup: ['Лезь выше: суп поднимается', 'Два ожога подряд, и ты вылетел'], boss: ['Кидай в великана бомбы и арбузы', 'Великан ты? Скинь всех вниз'],
};
export class UI {
  constructor(cb = {}) {
    this.cb = cb;
    this.input = null; // проставляет Input
    this.touch = document.body.classList.contains('touch');
    this.screen = 'loading'; // loading | menu | game
    this.set = this.settings = Object.assign({ quality: tg.phone || matchMedia('(pointer: coarse)').matches ? 1 : 2, sfx: 0.8, voice: 1, music: 0.5, micMode: 'ptt', shake: true }, LS.get('set', {}));
    this.ch = clamp(LS.get('ch', 0) | 0, 0, CH.length - 1);
    this.ro = [];
    this.sorted = [];
    this.tot0 = new Map(); // очки до начала раунда
    this.myId = null;
    this.ph = '';
    this.isGhost = false;
    this.instant = false; // удар срабатывает сразу: бросок или вырывание
    this.muted = new Set();
    this.talk = new Set();
    this.micState = 'off';
    this.por = {};
    this.PHR = null;
    this.open = new Set();
    this.val = new Map(); // что уже записано в DOM
    this.slots = new Map();
    this.freeSlots = [];
    this.tms = new Set();
    this.kn = 0; this.kt = 0;
    import('./phrases.js').then(m => { this.PHR = m.PHR; this._phr(); }, () => {});
    this._build();
  }
  // ---------- общее ----------
  get playing() { return this.screen === 'game'; }
  get blocked() { return this.screen !== 'game' || this.open.has('pause') || this.open.has('chat'); }
  isOpen(k) { return this.open.has(k); }
  phraseList(ch) { const c = CH[ch]; return (this.PHR && this.PHR[c.k] && this.PHR[c.k].length && this.PHR[c.k]) || spare(c); }
  _w(key, v, f) { if (this.val.get(key) !== v) { this.val.set(key, v); f(v); } }
  _tx(sel, v) { this._w('t' + sel, v, x => ($(sel).textContent = x)); }
  _fx(n) { this.cb.onFx && this.cb.onFx(n); }
  _later(ms, f, group = 'x') { const t = { group, id: setTimeout(() => { this.tms.delete(t); f(); }, ms) }; this.tms.add(t); }
  _cancel(group) { for (const t of this.tms) if (t.group === group) { clearTimeout(t.id); this.tms.delete(t); } }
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
    p.style.backgroundColor = `hsl(${(ch * 47) % 360} 62% 44%)`;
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
    for (const [s, k] of [['#bmic', 'micx'], ['#bchat', 'chat'], ['#bphr', 'phr'], ['#bpause', 'gear'], ['#bset', 'gear'], ['#alv', 'man']]) $(s + ' .ic').innerHTML = icon(k);
    for (const b of document.querySelectorAll('#pad .ab')) b.querySelector('.ic').innerHTML = icon(b.dataset.b === 'skill' ? 'dash' : b.dataset.b);
    $('#iav').innerHTML = icon('horn');
    // меню
    this.cells = this._grid($('#grid'), i => this.pick(i), true);
    const line = $('#tick div'), ms = [...MSG].sort(() => Math.random() - 0.5).slice(0, 12);
    for (let k = 0; k < 2; k++) for (const [n, t] of ms) { const b = el('span', '', t); b.append(el('i', '', '🔥 ' + n)); line.append(b); }
    $('#nick').value = LS.get('nick', '') || tg.name.slice(0, 16);
    $('#go').addEventListener('submit', e => {
      e.preventDefault();
      const name = this.nick();
      $('#nick').blur();
      LS.set('nick', $('#nick').value.trim() ? name : '');
      LS.set('ch', this.ch);
      tg.haptic('heavy');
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
    this._say($('#sx'), () => this.score(false));
    this._say($('#px'), () => this.pause(false));
    this._say($('#phx'), () => this.phrases(false));
    this._say($('#phm'), () => { this.phAll = !this.phAll; this._phr(); });
    for (const id of ['#irdy', '#rrdy']) this._say($(id), () => { $(id).disabled = true; this.cb.onReady && this.cb.onReady(); });
    this._say($('#pinv'), () => this._share());
    this._say($('#pag'), () => {
      this._show('pod', false);
      const l = Math.ceil(this._left());
      this.toast(l > 0 ? `Новый матч через ${l} с` : 'Ща начнём');
      this.cb.onAgain && this.cb.onAgain();
    });
    $('#score').addEventListener('click', e => { if (e.target.id === 'score') this.score(false); });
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
      o.innerHTML = '<p></p><b></b><i></i>';
      const s = { o, p: o.children[0], n: o.children[1], h: o.children[2], vis: null, say: null, nt: null, dm: null, vo: null };
      $('#names').append(o);
      this.freeSlots.push(s);
    }
    this._int = setInterval(() => this._second(), 100);
    this._mic();
    this._sel(this.ch);
  }
  setTouch(on) { this.touch = on; this._mic(); }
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
    for (const [k, f] of [['chat', () => this.closeChat()], ['phr', () => this.phrases(false)], ['pause', () => this.pause(false)], ['score', () => this.score(false)]]) if (this.open.has(k)) { f(); return true; }
    if (this.playing) { this.pause(true); return true; }
    return false;
  }
  async _share() {
    const r = await tg.share();
    if (r === 'copied') this.toast('Ссылка скопирована, кидай в чат');
    if (r === 'fail') this.toast('Не вышло поделиться');
  }

  // ---------- загрузка и меню ----------
  loading(frac, text) {
    if (frac >= 1 && this.screen !== 'loading') return;
    $('#loading').classList.add('on');
    $('#lbar').style.transform = `scaleX(${clamp(frac || 0, 0.03, 1)})`;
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
  _clear() { // убрать всё, что висит от прошлых фаз
    for (const g of ['intro', 'res', 'pod', 'big']) this._cancel(g);
    for (const k of ['res', 'pod', 'intro']) this._show(k, false);
    $('#intro').className = '';
    $('#big').className = $('#combo').className = '';
    $('#pops').replaceChildren();
    this.kn = 0;
  }
  menu(o = {}) {
    if (this.screen !== 'menu') {
      const first = this.screen === 'loading';
      this._to('menu');
      this._clear();
      this.ghost(false);
      this._phase('');
      this.rd = null;
      this.tot0.clear();
      for (const k of ['pause', 'score', 'phr']) this._show(k, false);
      this.closeChat();
      this.names([]);
      this.status(null);
      if (this.input) this.input.reset();
      if (!$('#nick').value && tg.name) $('#nick').value = tg.name.slice(0, 16);
      this._sel(this.ch);
      this.cells[this.ch].scrollIntoView({ block: 'nearest' });
      if (first && this.cb.onChar) this.cb.onChar(this.ch);
    }
    if ('online' in o || 'players' in o) {
      const on = o.online, n = o.players | 0, e = $('#online');
      e.className = on === false ? 'off' : on == null ? 'wait' : 'ok';
      e.textContent = on === false ? 'Сервер спит, есть боты' : on == null ? 'Ищу сервер...' : n ? `Онлайн: ${n}` : 'Пока одни боты';
    }
  }
  nick() { return ($('#nick').value.trim() || tg.name || 'Гость').slice(0, 16); }
  stageRect() { return $('#stage').getBoundingClientRect(); }
  pick(i) {
    this._sel(i);
    LS.set('ch', i);
    tg.haptic('select');
    this._fx('click');
    this.cb.onChar && this.cb.onChar(i);
  }
  _sel(i) {
    this.ch = i;
    const c = CH[i], ws = CH.map(x => x.wt), vs = CH.map(x => x.v0), f = (v, a) => (v - Math.min(...a)) / (Math.max(...a) - Math.min(...a));
    this.cells.forEach((b, j) => { b.classList.toggle('cur', j === i); b.setAttribute('aria-checked', j === i); b.tabIndex = j === i ? 0 : -1; });
    if (this.pcells) this.pcells.forEach((b, j) => b.classList.toggle('cur', j === i));
    $('#in').textContent = c.n;
    $('#idt').textContent = c.d;
    $('#ist').replaceChildren(...[['Вес', f(c.wt, ws)], ['Скорость', f(c.v0, vs)]].map(([n, v]) => {
      const r = el('div', 'sr'), u = el('u'), s = el('s');
      s.style.transform = `scaleX(${0.1 + v * 0.9})`;
      u.append(s);
      r.append(el('span', '', n), u);
      r.setAttribute('aria-label', `${n}: ${Math.round(1 + v * 9)} из 10`);
      return r;
    }));
    const k = $('#isk'), ic = el('span', 'ic'), d = el('p', '', skillText(c) + '. ');
    ic.innerHTML = icon(c.sk.kind);
    d.append(el('small', '', `Раз в ${Math.round(superCd(c))} с`));
    k.replaceChildren(ic, el('b', '', c.sk.n), d);
    again($('#info'), 'pop');
  }
  _next(i) { // сменить бойца во время игры
    this.pick(i);
    this.toast(`${CH[i].n}: выйдет в следующем раунде`);
  }

  // ---------- игра: состояние ----------
  game() {
    if (this.screen === 'game') return;
    this._to('game');
    this._clear();
    this.ghost(false);
    $('#clog').replaceChildren();
    $('#feed').replaceChildren();
    this.phAll = false;
    this._phr();
    this.hud(null);
  }
  status(t) { const s = $('#status'); s.classList.toggle('on', !!t); if (t) s.textContent = t; }
  _phase(p) {
    if (this.ph === p) return;
    for (const k of ['intro', 'play', 'result', 'podium']) document.body.classList.toggle('p-' + k, k === p);
    this.ph = p;
  }
  // ph из снимка: phase(фаза, осталось, раунд, всего) или phase([...])
  phase(...a) {
    if (Array.isArray(a[0])) a = a[0];
    if (!a || !a[0]) return;
    const [p, left, n, of] = a, was = this.ph;
    this.rd = { left, n, of: of || ROUNDS, at: now() };
    this._phase(p);
    if (was !== p) {
      if (p === 'play' && this.open.has('intro') && !this.gone) this.go();
      if (p !== 'result') this._show('res', false);
      if (p !== 'podium') this._show('pod', false);
      if (p === 'intro' || p === 'podium') this.ghost(false);
      this._second();
    }
  }
  // 10 раз в секунду: {left, alive, total, hud}
  tick(o) {
    if (o.left != null && this.rd) { this.rd.left = o.left; this.rd.at = now(); }
    if (o.alive != null) this._alive(o.alive, o.total);
    if ('hud' in o) this.hud(o.hud);
  }
  _alive(n, all) {
    this._w('alv', `${n}/${all}`, v => { $('#alv b').textContent = v; $('#alv').setAttribute('aria-label', 'Живых: ' + v); again($('#alv'), 'bump'); });
  }
  _left() { return this.rd ? Math.max(0, this.rd.left - (now() - this.rd.at) / 1000) : 0; }
  setRoster(ro, myId) {
    this.ro = ro || [];
    if (myId != null) this.myId = myId;
    this.sorted = [...this.ro].sort((a, b) => b.k - a.k || (b.sc || 0) - (a.sc || 0));
    if (this.ph !== 'result' && this.ph !== 'podium') for (const r of this.ro) if (!this.tot0.has(r.id)) this.tot0.set(r.id, r.k);
    this._alive(this.ro.filter(r => !r.o).length, this.ro.length);
    if (this.open.has('score')) this._score();
  }
  // o: {ch, dmg, cd, cdMax, tom, carry, item, held}
  me(o) {
    if (o.ch != null) this._w('mch', o.ch, c => {
      this._setPt($('#mpt'), c);
      const b = $('#pad [data-b=skill]');
      b.querySelector('.ic').innerHTML = icon(CH[c].sk.kind);
      b.setAttribute('aria-label', 'Супер: ' + CH[c].sk.n);
      this.gch = c;
      this.phAll = false;
      this._phr();
    });
    if (o.dmg != null) this._w('dmg', Math.round(o.dmg), v => {
      const e = $('#mdm'), up = v > (this._dm || 0);
      this._dm = v;
      e.textContent = v + '%';
      e.style.color = dmgCol(v);
      $('#me').classList.toggle('hot', v >= 100);
      if (up) again($('#me'), 'hit');
    });
    this._cd('skill', o.cd, o.cdMax || superCd(CH[this.gch != null ? this.gch : this.ch]));
    this._cd('tom', o.tom, 1.6);
    const full = !!(o.carry || o.item), held = !!o.held;
    this.instant = full || held;
    this._w('full', full, v => { $('#pad [data-b=atk] em').textContent = v ? 'Бросок' : 'Удар'; $('#pad [data-b=atk]').classList.toggle('lit', v); });
    this._w('held', held, v => { const e = $('#esc'); e.textContent = this.touch ? 'Тебя схватили! Долби кнопки' : 'Тебя схватили! Долби пробел'; e.classList.toggle('on', v); });
  }
  _cd(k, v, max) {
    if (v == null) return;
    const b = (this.cde = this.cde || {})[k] || (this.cde[k] = $(`#pad [data-b=${k}]`));
    this._w('cd' + k, Math.round(clamp(v / max, 0, 1) * 72), p => {
      const was = b.classList.contains('cd');
      b.classList.toggle('cd', p > 0);
      b.firstChild.style.setProperty('--p', p * 5 + 'deg');
      if (was && !p) { again(b, 'rdy'); if (k === 'skill') this._fx('ready'); }
    });
    this._w('cn' + k, v > 0 && k !== 'tom' ? String(Math.ceil(v)) : '', t => (b.querySelector('s').textContent = t));
  }
  _second() {
    if (this.rd && this.playing) {
      const f = this._left(), l = Math.ceil(f);
      this._tx('#clk', this.ph === 'podium' ? 'ФИНАЛ' : `${(l / 60) | 0}:${String(l % 60).padStart(2, '0')}`);
      this._tx('#rnd', this.rd.n ? `раунд ${this.rd.n} из ${this.rd.of}` : '');
      this._w('hot', this.ph === 'play' && l <= 10, v => $('#clk').classList.toggle('hot', v));
      if (this.open.has('intro') && !this.gone) this._w('icnt', l > 0 && l <= 3 ? l : 0, v => {
        const e = $('#icnt');
        e.textContent = v || '';
        if (v) { again(e, 'tk'); this._fx('tick'); tg.haptic('light'); }
        if (v === 1) $('#intro').classList.add('bye');
      });
      if (this.open.has('pod')) this._tx('#pcd', l > 0 ? `Новый матч через ${l}` : 'Ща начнём');
    }
    const t = now();
    if (this.tomT) { this._cd('tom', Math.max(0, this.tomT - t) / 1000, 1.6); if (t > this.tomT) this.tomT = 0; }
    for (const box of ['#feed', '#clog']) for (const l of $(box).children) if (l.till && t > l.till) { l.classList.add('old'); if (box === '#feed' && t > l.till + 400) l.remove(); }
  }
  net(ms) {
    this._tx('#ping', ms > 180 ? 'связь ' + Math.round(ms) + ' мс' : '');
  }

  // ---------- карточка режима ----------
  // msg = событие mode: {title, likes, rule, n, of}. left: сколько секунд до начала
  intro(msg, left = T_INTRO / SPEED, ch = this.ch) {
    this._clear();
    this.ghost(false);
    this.hud(null);
    this.score(false);
    $('#feed').replaceChildren();
    this.rd = { left, n: msg.n, of: msg.of || ROUNDS, at: now() };
    this._phase('intro');
    this.tot0.clear();
    if (msg.n > 1) for (const r of this.ro) this.tot0.set(r.id, r.k);
    this.gone = false;
    this.mt = msg.time || 0;
    this.val.delete('icnt');
    $('#irn').textContent = msg.n >= (msg.of || ROUNDS) ? 'Последний раунд' : `Раунд ${msg.n} из ${msg.of || ROUNDS}`;
    const t = String(msg.title || ''), n = t.length;
    $('#ittl').textContent = t;
    $('#ittl').className = n < 16 ? 'xl' : n < 34 ? 'l' : n < 70 ? 'm' : 's';
    const h = this.help = HELP[msg.id] || [msg.rule || '', ''];
    $('#irule').textContent = h[0];
    $('#irule').className = h[0].length > 38 ? 'm' : '';
    $('#irisk').textContent = h[1];
    $('#irisk').hidden = !h[1];
    $('#iwho').replaceChildren(this._pt(ch), el('span', '', 'Ты: ' + CH[ch].n + '. Ищи жёлтый круг'));
    this.ready(0, 0);
    const lk = msg.likes | 0, le = $('#ilk');
    $('#irea').hidden = !lk;
    le.textContent = 0;
    $('#icnt').textContent = '';
    for (const f of document.querySelectorAll('.fire')) f.remove();
    this._show('intro', true);
    this._later(260, () => { this._fx('slam'); tg.haptic('heavy'); }, 'intro');
    for (let i = 1; i <= lk; i++) this._later(520 + (i * 700) / lk, () => {
      le.textContent = i;
      again($('#irea span'), 'bump');
      const f = el('i', 'fire', '🔥');
      f.style.setProperty('--dx', (Math.random() * 120 - 60 | 0) + 'px');
      f.style.setProperty('--ro', (Math.random() * 60 - 30 | 0) + 'deg');
      $('#irea').append(f);
      this._fx('like');
    }, 'intro');
    this._later(900, () => { this._fx('rule'); tg.haptic('medium'); }, 'intro');
    this._second();
  }
  // сколько людей нажали «Понятно» или «Дальше»
  ready(n, of) {
    for (const [id, t] of [['#irdy', 'Понятно'], ['#rrdy', 'Дальше']]) { const b = $(id); b.textContent = n && of > 1 ? `Ждём: ${n} из ${of}` : t; if (!n) b.disabled = false; }
  }
  // событие go: «ВОЗНЯ!»
  go() {
    if (this.gone) return;
    this.gone = true;
    if (this.rd && this.mt) this.rd = { ...this.rd, left: this.mt, at: now() };
    this._phase('play');
    this._cancel('intro');
    $('#intro').classList.add('bye');
    const e = $('#icnt');
    e.textContent = 'ВОЗНЯ!';
    again(e, 'tk');
    e.classList.add('gg');
    this._fx('go');
    tg.haptic('heavy');
    this._later(750, () => { this._show('intro', false); e.classList.remove('gg'); $('#intro').className = ''; }, 'intro');
  }

  // ---------- по ходу боя ----------
  // строка режима по центру сверху: {text, big, bar 0..1, color} или null
  hud(o) {
    const m = $('#mh');
    if (this.ph === 'play' && this.help && !(o && (o.text || o.big))) o = { ...o, text: this.help[0] }; // правило видно весь раунд
    this._w('hon', !!o, v => m.classList.toggle('on', v));
    if (!o) return;
    this._tx('#mht', o.text || '');
    this._w('hlg', String(o.text || '').length + String(typeof o.big === 'boolean' ? '' : o.big ?? '').length > 34, v => m.classList.toggle('lg', v));
    this._w('hbig', typeof o.big === 'string' || typeof o.big === 'number' ? String(o.big) : '', v => { const b = $('#mhb'); b.textContent = v; b.hidden = !v; again(b, 'bump'); });
    this._w('hcol', o.color || '#ffe14a', v => m.style.setProperty('--c', v));
    this._w('hbar', o.bar == null ? -1 : Math.round(clamp(o.bar, 0, 1) * 200), v => { $('#mhl').hidden = v < 0; $('#mhl i').style.transform = `scaleX(${Math.max(0, v) / 200})`; });
  }
  // событие txt: big = огромная надпись, иначе плашка
  txt(m, big = 0) {
    const e = $('#big'), n = String(m).length, t = now(), busy = (this.txU || 0) - t;
    if (busy > 0) { clearTimeout(this.txQ); this.txQ = setTimeout(() => this.txt(m, big), busy); return; } // не перебивать, дать дочитать
    this.txU = t + 1500;
    this._cancel('big');
    e.textContent = m;
    e.className = '';
    void e.offsetWidth;
    e.className = 'on ' + (big ? 'b' : 's') + (n > 26 ? ' lng' : n > 13 ? ' mid' : '');
    this._later(3200, () => (e.className = ''), 'big');
  }
  // надпись в точке экрана: «БАМ!», «+1»
  pop(t, x, y, color = '#ffe14a') {
    const box = $('#pops'), e = el('i', '', t);
    e.style.left = clamp(x, 40, innerWidth - 40) + 'px';
    e.style.top = clamp(y, 40, innerHeight - 40) + 'px';
    e.style.color = color;
    e.style.setProperty('--ro', (Math.random() * 24 - 12 | 0) + 'deg');
    box.append(e);
    while (box.children.length > 14) box.firstChild.remove();
    setTimeout(() => e.remove(), 800);
  }
  // t: число подряд или готовая надпись
  combo(t, sub = '') {
    if (typeof t === 'number') t = `${COMBO[clamp(t - 1, 2, 5)]} x${t}`;
    const c = $('#combo');
    c.replaceChildren(el('b', '', t), el('small', '', sub));
    c.className = '';
    void c.offsetWidth;
    c.className = 'on';
  }
  // a кто (или null), v кого: записи ростера; why глагол для вылета без обидчика
  feed(a, v, why) {
    if (!v) return;
    const l = el('div', 'fl'), box = $('#feed'), nm = r => el('b', r.id === this.myId ? 'my' : '', r.n), by = a && a.id !== v.id;
    if (by) l.append(nm(a), el('i', '', pick(VERB[0])), nm(v));
    else l.append(nm(v), el('i', '', why === 'left' ? 'ушёл домой' : why || pick(VERB.self)));
    if (v.id === this.myId) l.classList.add('bad'); else if (by && a.id === this.myId) l.classList.add('good');
    l.till = now() + 6000;
    box.append(l);
    while (box.children.length > 2) box.firstChild.remove();
    if (by && a.id === this.myId) {
      const t = now();
      this.kn = t - this.kt < 7000 ? this.kn + 1 : 1;
      this.kt = t;
      this.combo(this.kn < 2 ? 'Вынес!' : `Минус ${this.kn}`, v.n);
      tg.haptic('success');
    }
  }
  // o: строка (зашёл посреди раунда) или {late:true}
  ghost(on, o) {
    on = !!on;
    if (on === this.isGhost) return;
    this.isGhost = on;
    document.body.classList.toggle('ghost', on);
    const g = $('#gho');
    g.className = '';
    if (!on) return;
    this.instant = false;
    this.phrases(false);
    g.children[0].textContent = o ? 'Раунд уже идёт' : 'Ты вылетел';
    g.children[1].textContent = o ? 'Пока кидай помидоры, скоро зайдёшь' : 'Жди следующий раунд и кидай помидоры в живых';
    void g.offsetWidth;
    g.className = 'on';
    $('#pad [data-b=tom] kbd').textContent = 'ЛКМ, пробел';
    if (this.input) this.input.reset();
  }

  // помидор ушёл: откат рисуем сами
  threw() { this.tomT = now() + 1600; this._second(); }

  // ---------- итоги ----------
  // rows: как в событии result [[id, очки, место]] или [{id,n,ch,pts,place,tot}], say сообщение на память
  result(rows, myId, say) {
    if (myId != null) this.myId = myId;
    this._clear();
    this.score(false);
    this.phrases(false);
    this._phase('result');
    const by = new Map(this.ro.map(r => [r.id, r]));
    let L = (rows || []).map(r => {
      if (!Array.isArray(r)) return { pts: 0, ...r, was: (r.tot || 0) - (r.pts || 0) };
      const x = by.get(r[0]);
      if (!x) return null;
      const was = this.tot0.has(r[0]) ? this.tot0.get(r[0]) : Math.max(0, x.k - r[1]);
      return { id: r[0], n: x.n, ch: x.ch, pts: r[1], place: r[2], was, tot: was + r[1] };
    }).filter(Boolean).sort((a, b) => a.place - b.place || b.tot - a.tot);
    const mine = L.find(r => r.id === this.myId), land = innerWidth > innerHeight, max = land ? (innerHeight < 500 ? 8 : 12) : clamp(Math.floor((innerHeight - 250) / 46), 5, 12);
    if (L.length > max) { L = L.slice(0, max); if (mine && !L.includes(mine)) L[max - 1] = mine; }
    $('#rh').textContent = !mine ? 'Итог раунда' : mine.place === 1 ? 'ТЫ ПЕРВЫЙ!' : `Ты ${mine.place}-й`;
    $('#res').classList.toggle('win1', !!mine && mine.place === 1);
    $('#rrows').className = L.length > 6 ? 'two' : '';
    $('#rrows').replaceChildren(...L.map((r, i) => {
      const w = el('div', 'rr' + (r.id === this.myId ? ' my' : '') + (r.place === 1 ? ' one' : '')), s = el('strong', '', r.was), p = el('em', '', r.pts ? '+' + r.pts : '');
      w.style.setProperty('--i', i);
      w.append(el('i', '', r.place), this._pt(r.ch), el('b', '', r.n), p, s);
      for (let k = 1; k <= r.pts; k++) this._later(900 + i * 70 + k * 130, () => { s.textContent = r.was + k; again(s, 'bump'); if (r.id === this.myId) { this._fx('point'); tg.haptic('light'); } }, 'res');
      return w;
    }));
    const m = say ? [likes(say), say] : pick(MSG), b = $('#rmem');
    b.replaceChildren(el('small', '', 'Чат на память'), el('p', '', m[1]));
    if (m[0]) b.append(el('i', '', '🔥 ' + m[0]));
    this._show('res', true);
  }
  // top: [{id,n,ch,k,t?}], t = свой титул, иначе подберём
  podium(top = [], myId) {
    if (myId != null) this.myId = myId;
    this._clear();
    this.score(false);
    this.phrases(false);
    this.ghost(false);
    this._phase('podium');
    const last = this.ro.length || top.length, title = (r, i) => { const a = i < 3 ? TITLES[i + 1] : i >= last - 1 ? TITLES.last : TITLES.mid; return r.t || a[(r.id * 7 + r.k) % a.length]; };
    $('#p3').replaceChildren(...[1, 0, 2].filter(i => top[i]).map(i => {
      const r = top[i], d = el('div', 'pl p' + (i + 1));
      d.append(el('q', '', title(r, i)), this._pt(r.ch, 'xl'), el('b', r.id === this.myId ? 'my' : '', r.n), el('u', '', i + 1), el('small', '', `${r.k} ${pl(r.k, 'очко', 'очка', 'очков')}`));
      return d;
    }));
    let i = top.findIndex(r => r.id === this.myId), me = top[i];
    if (i < 0) { i = this.sorted.findIndex(r => r.id === this.myId); me = this.sorted[i]; }
    $('#pme').textContent = !me || i < 0 ? '' : i === 0 ? 'Это ты. Поздравляем, фиксирую' : i < 3 ? 'Ты в тройке. Обещал зделал' : `Ты ${i + 1}-й: «${title(me, i)}», ${me.k} ${pl(me.k, 'очко', 'очка', 'очков')}`;
    $('#conf').replaceChildren(...Array.from({ length: 26 }, (_, j) => { const c = el('i'); c.style.cssText = `left:${(j * 37) % 100}%;background:${['#ffe14a', '#ff3f6e', '#3be0ff', '#7dff8a'][j % 4]};animation-delay:${-(j * 0.37) % 3.4}s;animation-duration:${2.6 + (j % 5) * 0.4}s`; return c; }));
    this._show('pod', true);
    this._fx('podium');
    tg.haptic('success');
    this._second();
  }

  // ---------- чат-лента, плашки, имена ----------
  chat(name, m, color) {
    const l = el('div', 'cl'), box = $('#clog');
    if (name) { const b = el('b', '', name + ': '); if (color) b.style.color = color; l.append(b); }
    l.append(m);
    l.till = now() + 9000;
    box.append(l);
    while (box.children.length > 30) box.firstChild.remove();
    box.scrollTop = 1e6;
  }
  toast(m) {
    const t = $('#toast');
    t.textContent = m;
    t.classList.add('on');
    clearTimeout(this._tt);
    this._tt = setTimeout(() => t.classList.remove('on'), 4000);
  }
  // list: [{id, n, x, y, dmg, vis (true|false|0..1), say, voice, me}], x,y пиксели экрана над головой
  names(list) {
    const seen = this._seen || (this._seen = new Set());
    seen.clear();
    for (const o of list) {
      if (o.vis === false || o.vis === 0) continue;
      let s = this.slots.get(o.id);
      if (!s) { if (!(s = this.freeSlots.pop())) continue; this.slots.set(o.id, s); }
      seen.add(o.id);
      const op = typeof o.vis === 'number' ? o.vis : 1;
      if (s.vis !== op) { s.vis = op; s.o.style.opacity = op; s.o.style.visibility = 'visible'; }
      s.o.style.transform = `translate3d(${o.x | 0}px,${o.y | 0}px,0) translate(-50%,-100%)`;
      const n = o.me ? 'ТЫ' : o.n;
      if (s.nt !== n || s.mine !== !!o.me) { s.nt = n; s.mine = !!o.me; s.n.textContent = n; s.o.classList.toggle('me', !!o.me); }
      if (s.col !== (o.col || '')) { s.col = o.col || ''; s.n.style.color = s.col; }
      const h = Math.round(o.dmg || 0);
      if (s.dm !== h) { s.dm = h; s.h.textContent = h ? h + '%' : ''; s.h.style.color = dmgCol(h); }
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

  // ---------- микрофон ----------
  // cb.onMic: 'on' попросить доступ и включить, 'off' выключить, 'down' и 'up' говорить по кнопке
  mic(state) {
    if (state === 'unsupported' && this.micState !== state) this.toast('Тут голос не работает. Открой игру в другом браузере');
    if (state === 'denied' && this.micState !== 'denied') this.toast('Микрофон запрещён. Разреши его в настройках приложения');
    this.micState = state;
    if (/off|denied|unsupported/.test(state)) this._ptt = this._latch = false;
    this._mic();
  }
  _mic() {
    const s = this.micState, open = this.set.micMode === 'open', b = $('#bmic');
    const live = s === 'live' || this._ptt, pc = !this.touch;
    b.className = 'ib ' + (s === 'denied' || s === 'unsupported' ? 'denied' : live ? 'live' : s);
    this._w('mici', /off|denied|unsupported/.test(s) ? 'micx' : 'mic', k => (b.querySelector('.ic').innerHTML = icon(k)));
    const t = s === 'denied' ? 'запрет' : s === 'unsupported' ? 'нет' : s === 'off' ? 'голос' : live ? 'в эфире' : open ? 'слушаю' : pc ? 'держи V' : 'держи';
    b.querySelector('em').textContent = t;
    b.setAttribute('aria-label', { off: 'Голос выключен. Включить микрофон', denied: 'Микрофон запрещён. Попробовать ещё раз', unsupported: 'Голос тут не работает', live: 'Тебя слышно' }[live ? 'live' : s] || (open ? 'Микрофон включён. Выключить' : 'Держать, чтобы говорить'));
    if (this.open.has('pause')) this._micRow();
  }
  micDown() {
    const s = this.micState, on = m => this.cb.onMic && this.cb.onMic(m);
    if (s === 'unsupported') return this.toast('Тут голос не работает. Открой игру в другом браузере');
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
    if (on && !this.playing) return;
    if (on) this.phAll = false;
    this._show('phr', on);
    if (on) this._phr();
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
    if (on) { this.phrases(false); this._score(); }
    this._show('score', on);
  }
  _score() {
    const box = $('#stab'), h = el('div', 'rw hd');
    h.append(el('i', '', '#'), el('span'), el('b', '', 'Боец'), el('em', '', 'Очки'), el('span'));
    const top = box.scrollTop;
    box.classList.add('sc');
    box.replaceChildren(h, ...this.sorted.map((r, i) => {
      const w = el('div', 'rw' + (r.id === this.myId ? ' my' : '') + (r.o ? ' out' : '')), n = el('b', '', r.n), off = this.muted.has(r.id);
      n.append(el('small', '', CH[r.ch].n + (r.o ? ', кидает помидоры' : '')));
      w.append(el('i', '', i + 1), this._pt(r.ch), n, el('em', '', r.k));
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
      this.closeChat();
      if (this.input) this.input.reset();
      this._pause();
    }
  }
  _setv(k, v) {
    this.set[k] = v;
    LS.set('set', this.set);
    if (k === 'micMode') { this.micUp(); this._mic(); }
    this.cb.onSetting && this.cb.onSetting(k, v);
  }
  _pause(help) {
    const g = this.playing, box = $('#pbody'), S = this.set, row = (n, ...x) => { const r = el('div', 'st'); r.append(el('span', '', n), ...x); return r; };
    $('#ptt').textContent = help ? 'УПРАВЛЕНИЕ' : g ? 'ПАУЗА' : 'НАСТРОЙКИ';
    const f = $('#pfoot'), bt = (t, c, fn) => { const b = el('button', c, t); b.type = 'button'; b.addEventListener('click', fn); return b; };
    box.className = 'pb sc';
    this.mrow = this.pcells = null;
    if (help) {
      const L = this.touch
        ? [['Левый палец', 'бегать'], ['Удар', 'толкать, держать: сильный толчок'], ['Прыжок', 'второй раз в воздухе: нырок'], ['Хватай', 'взять бойца или вещь'], ['Бросок', 'кнопка удара, когда кого-то держишь'], ['Супер', CH[this.ch].sk.n], ['Схватили?', 'долби кнопки, вырвешься']]
        : [['WASD, стрелки', 'бегать'], ['ЛКМ или J', 'толкать, держать: сильный толчок'], ['ПКМ или L', 'сразу сильный толчок'], ['Пробел', 'прыжок, второй раз в воздухе: нырок'], ['E или K', 'взять бойца или вещь, ещё раз: бросить'], ['Q или U', 'супер: ' + CH[this.ch].sk.n], ['V', 'держать и говорить голосом'], ['T, 1-8', 'фразы бойца'], ['Enter', 'чат'], ['Tab', 'счёт']];
      box.replaceChildren(...L.map(([a, b]) => { const r = el('p', 'hr'); r.append(el('b', '', a), el('span', '', b)); return r; }));
      f.replaceChildren(bt('Назад', 'big', () => this._pause()));
      return;
    }
    const rng = (n, k) => {
      const i = el('input'), pc = v => Math.round(v * 100) + '%', v = el('b', '', pc(S[k]));
      Object.assign(i, { type: 'range', min: 0, max: 1, step: 0.05 });
      i.value = S[k];
      i.setAttribute('aria-label', n);
      i.addEventListener('input', () => { v.textContent = pc(+i.value); this._setv(k, +i.value); });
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
    const kids = [rng('Звуки', 'sfx'), rng('Музыка', 'music'), rng('Голоса', 'voice')];
    if (g) { this.mrow = el('div', 'seg'); this.mrow.setAttribute('role', 'group'); kids.push(row('Мой голос', this.mrow)); }
    kids.push(seg('Микрофон', 'micMode', [['ptt', 'По кнопке'], ['open', 'Всегда']]), seg('Графика', 'quality', [[0, 'Слабая'], [1, 'Средняя'], [2, 'Сочная']]), seg('Тряска', 'shake', [[true, 'Да'], [false, 'Нет']]));
    if (g) {
      const s = el('div', 'strip');
      this.pcells = this._grid(s, i => this._next(i));
      this.pcells[this.ch].classList.add('cur');
      kids.push(el('h4', '', 'Боец на следующий раунд'), s);
    }
    box.replaceChildren(...kids);
    this._micRow();
    f.replaceChildren(bt(g ? 'В ВОЗНЮ' : 'Готово', 'big', () => this.pause(false)), bt('Позвать друзей', '', () => this._share()), bt('Управление', '', () => this._pause(true)));
    if (g) f.append(bt('Выйти в меню', 'red', () => { this.pause(false); this.cb.onExit && this.cb.onExit(); }));
    if (this.pcells) this.pcells[this.ch].scrollIntoView({ block: 'nearest', inline: 'center' });
    box.scrollTop = 0;
  }
  _micRow() {
    if (!this.mrow) return;
    const s = this.micState, on = s === 'on' || s === 'live', m = (t, v, c) => { const b = el('button', c ? 'cur' : '', t); b.type = 'button'; b.setAttribute('aria-pressed', c); b.addEventListener('click', () => { if (v !== (this.micState === 'on' || this.micState === 'live')) this.cb.onMic && this.cb.onMic(v ? 'on' : 'off'); }); return b; };
    this.mrow.replaceChildren(m(s === 'denied' ? 'Запрещён' : s === 'unsupported' ? 'Не работает' : 'Вкл', true, on), m('Выкл', false, !on));
  }
}
