// Управление: клавиатура и мышь на ПК, мультитач на телефоне. Камера не вращается, захвата мыши нет.
import { BTN } from '../shared/const.js';
import { tg } from './tg.js';

const HOLD = 250; // мс до тяжёлого удара
const JR = 48; // радиус джойстика, px
const BITS = [BTN.ATK, BTN.HEAVY, BTN.JUMP, BTN.SKILL, BTN.GRAB];
const typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '');

export class Input {
  constructor(canvas, ui) {
    this.c = canvas;
    this.ui = ui;
    ui.input = this;
    this.keys = new Set();
    this.q = {}; // бит → сколько нажатий sample() ещё не отдал
    this.prev = 0;
    this.ptr = new Map(); // pointerId → {k:'joy'|'btn', ...}
    this.jx = this.jy = 0;
    this.atkT = 0; // когда зажали удар, 0 = не зажат
    this.atkB = null; // кнопка, на которой рисуем заряд
    this.f = 0; // последний угол: sin f = x, cos f = z
    this.self = null; // {x,y} бойца на экране, если задать, f на ПК идёт за мышью
    this.mx = this.my = 0;
    this.mt = -1e9;
    this.touch = false;
    this._drop();
    if (tg.phone || matchMedia('(pointer: coarse)').matches) this.setTouch(true);
    this._pc();
    this._touch();
    const away = () => { this.reset(); ui.micUp(); };
    addEventListener('blur', away);
    document.addEventListener('visibilitychange', () => document.hidden && away());
    let w = innerWidth;
    addEventListener('resize', () => { // поворот экрана: телефон теряет pointerup
      if (Math.abs(w - innerWidth) > 60) this.reset();
      w = innerWidth;
    });
    addEventListener('contextmenu', e => !typing(e) && e.preventDefault());
  }
  setTouch(on) {
    if (this.touch === on) return;
    this.touch = on;
    document.body.classList.toggle('touch', on);
    this.ui.setTouch && this.ui.setTouch(on);
  }
  get active() { return this.ui.playing && !this.ui.blocked; }
  _drop() { for (const b of BITS) this.q[b] = 0; }
  reset() {
    this.keys.clear();
    this._drop();
    this.jx = this.jy = 0;
    this._charge(0);
    this.ptr.clear();
    this._joy(null);
    for (const b of document.querySelectorAll('#pad .dn')) b.classList.remove('dn');
  }
  press(bit) { this.q[bit] = Math.min(bit === BTN.SKILL || bit === BTN.GRAB ? 1 : 2, this.q[bit] + 1); }
  _charge(t) {
    this.atkT = t;
    if (this.atkB) this.atkB.classList.toggle('chg', !!t);
  }
  // удар: короткое нажатие = серия, удержание = тяжёлый. Помидор, бросок и вырывание сразу по нажатию
  _atk(down) {
    if (down) {
      if (this.ui.isGhost || this.ui.instant) return this.press(BTN.ATK);
      this._charge(performance.now());
    } else if (this.atkT) {
      this.press(performance.now() - this.atkT >= HOLD ? BTN.HEAVY : BTN.ATK);
      this._charge(0);
    }
  }
  _hold() {
    if (this.atkT && performance.now() - this.atkT >= HOLD) {
      this._charge(0);
      this.press(BTN.HEAVY);
    }
  }

  // ---------- ПК ----------
  _pc() {
    const ui = this.ui, c = this.c;
    c.addEventListener('mousedown', e => {
      if (this.touch || !this.active) return;
      e.preventDefault();
      if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
      if (e.button === 0) this._atk(true);
      if (e.button === 2) this.press(ui.isGhost ? BTN.ATK : BTN.HEAVY);
    });
    addEventListener('mouseup', e => { if (e.button === 0 && !this.touch) this._atk(false); });
    addEventListener('mousemove', e => { this.mx = e.clientX; this.my = e.clientY; this.mt = performance.now(); });
    addEventListener('keydown', e => this._kd(e));
    addEventListener('keyup', e => {
      this.keys.delete(e.code);
      if (e.code === 'KeyJ') this._atk(false);
      if (e.code === 'KeyV') ui.micUp();
      if (e.code === 'Tab' && this.tabT) { // удержание показывает счёт на время, короткое нажатие оставляет
        if (performance.now() - this.tabT > 350) ui.score(false);
        this.tabT = 0;
      }
    });
  }
  _kd(e) {
    const ui = this.ui, k = e.code;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'Escape') {
      if (ui.back()) e.preventDefault();
      return;
    }
    if (typing(e) || !ui.playing || ui.blocked) return;
    const ae = document.activeElement;
    if (/^(Enter|NumpadEnter|Space)$/.test(k) && ae && ae.tagName === 'BUTTON' && ae.closest('.scr,#phr')) return; // кнопки окон с клавиатуры
    if (/^(Key[WASDEKQUJLVT]|Arrow|Space|Tab|Enter|NumpadEnter|Digit[1-8])/.test(k)) e.preventDefault();
    else return;
    if (e.repeat) return;
    if (/^(Key[WASD]|Arrow)/.test(k) && this.touch && !tg.phone) this.setTouch(false);
    this.keys.add(k);
    switch (k) {
      case 'Space': this.press(ui.isGhost ? BTN.ATK : BTN.JUMP); break;
      case 'KeyJ': this._atk(true); break;
      case 'KeyL': this.press(ui.isGhost ? BTN.ATK : BTN.HEAVY); break;
      case 'KeyE': case 'KeyK': this.press(BTN.GRAB); break;
      case 'KeyQ': case 'KeyU': this.press(BTN.SKILL); break;
      case 'KeyV': ui.micDown(); break;
      case 'KeyT': ui.phrases(); break;
      case 'Enter': case 'NumpadEnter': this.keys.clear(); ui.openChat(); break;
      case 'Tab':
        if (ui.isOpen('score')) ui.score(false); else { this.tabT = performance.now(); ui.score(true); }
        break;
      default:
        if (k.startsWith('Digit')) ui.say(+k[5] - 1);
    }
  }

  // ---------- телефон ----------
  _joy(p) {
    const j = document.getElementById('joy');
    if (!j) return;
    j.classList.toggle('on', !!p);
    j.style.transform = p ? `translate3d(${p.ox}px,${p.oy}px,0)` : '';
    document.getElementById('knob').style.transform = p ? `translate3d(${this.jx * JR}px,${this.jy * JR}px,0)` : '';
  }
  _touch() {
    const PAD = { jump: BTN.JUMP, grab: BTN.GRAB, skill: BTN.SKILL };
    addEventListener('pointerdown', e => e.pointerType === 'touch' && this.setTouch(true), true);
    this.c.addEventListener('pointerdown', e => {
      if (!this.touch || !this.active) return;
      e.preventDefault();
      if (e.clientX > innerWidth * 0.5) return;
      for (const p of this.ptr.values()) if (p.k === 'joy') return;
      const p = { k: 'joy', ox: e.clientX, oy: e.clientY };
      this.ptr.set(e.pointerId, p);
      try { this.c.setPointerCapture(e.pointerId); } catch (x) { /* палец уже убран */ }
      this._joy(p);
    });
    for (const b of document.querySelectorAll('#pad .ab')) {
      const k = b.dataset.b;
      if (k === 'atk') this.atkB = b;
      b.addEventListener('pointerdown', e => {
        if (!this.touch || !this.active) return;
        e.preventDefault();
        if (this.ptr.has(e.pointerId)) return;
        this.ptr.set(e.pointerId, { k: 'btn', b, name: k });
        try { b.setPointerCapture(e.pointerId); } catch (x) { /* палец уже убран */ }
        b.classList.add('dn');
        if (k === 'atk') this._atk(true); else this.press(k === 'tom' ? BTN.ATK : PAD[k]);
        tg.haptic('light');
      });
    }
    addEventListener('pointermove', e => {
      const p = this.ptr.get(e.pointerId);
      if (!p || p.k !== 'joy') return;
      let dx = e.clientX - p.ox, dy = e.clientY - p.oy, l = Math.hypot(dx, dy);
      if (l > JR * 1.5) { // основание едет за пальцем, чтобы не терять ход
        const m = (l - JR * 1.5) / l;
        p.ox += dx * m; p.oy += dy * m;
        dx = e.clientX - p.ox; dy = e.clientY - p.oy; l = JR * 1.5;
      }
      const m = l < 6 ? 0 : Math.min(1, l / (JR * 0.8)) / l; // полный ход чуть раньше края
      this.jx = dx * m; this.jy = dy * m;
      this._joy(p);
    });
    const up = e => {
      const p = this.ptr.get(e.pointerId);
      if (!p) return;
      this.ptr.delete(e.pointerId);
      if (p.k === 'joy') {
        this.jx = this.jy = 0;
        this._joy(null);
      } else {
        p.b.classList.remove('dn');
        if (p.name === 'atk') { if (e.type === 'pointerup') this._atk(false); else this._charge(0); }
      }
    };
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) addEventListener(n, up, true);
    // iOS и старые WebView: не отдавать жест прокрутке и свайпу закрытия
    document.addEventListener('touchmove', e => { if (e.cancelable && !(e.target.closest && e.target.closest('.sc,input'))) e.preventDefault(); }, { passive: false });
    for (const n of ['gesturestart', 'dblclick']) document.addEventListener(n, e => e.preventDefault());
  }

  // ввод для сервера, 30 раз в секунду: x вправо по экрану, z вниз по экрану, f угол, b биты BTN
  sample() {
    this._hold();
    if (!this.active) {
      this._drop();
      this.prev = 0;
      if (this.atkT) this._charge(0);
      return { x: 0, z: 0, f: this._q(this.f), b: 0 };
    }
    const k = this.keys, on = (a, b) => (k.has(a) || k.has(b) ? 1 : 0);
    let x = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft') + this.jx;
    let z = on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp') + this.jy;
    const l = Math.hypot(x, z);
    if (l > 1) { x /= l; z /= l; }
    if (l > 0.1) this.f = Math.atan2(x, z);
    else if (this.self && !this.touch && performance.now() - this.mt < 1500) this.f = Math.atan2(this.mx - this.self.x, this.my - this.self.y);
    // сервер ловит начало нажатия, поэтому между двумя нажатиями одной кнопки всегда есть пустая выборка
    let b = 0;
    for (const n of BITS) if (this.q[n] && !(this.prev & n)) { this.q[n]--; b |= n; }
    this.prev = b;
    if (this.ui.isGhost && b & BTN.ATK) {
      if (this.ui.tomT) b = 0; else this.ui.threw();
    }
    return { x: this._q(x), z: this._q(z), f: this._q(this.f), b };
  }
  _q(v) { return Math.round(v * 1000) / 1000 || 0; }
}
