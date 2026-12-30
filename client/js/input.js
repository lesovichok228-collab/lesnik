// Управление: клавиатура и мышь на ПК, мультитач на телефоне.
import { BTN } from '../shared/const.js';
import { tg } from './tg.js';

const HOLD = 280; // мс до тяжёлого удара
const PMIN = -0.35, PMAX = 1.15;
const JR = 52; // радиус джойстика, px
const PAD = { skill: BTN.SKILL, dodge: BTN.DODGE, throw: BTN.THROW };
const typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '');

export class Input {
  constructor(canvas, ui) {
    this.c = canvas;
    this.ui = ui;
    ui.input = this;
    this.yaw = 0; // куда смотрит камера: (sin yaw, cos yaw)
    this.pitch = 0.3; // больше нуля: камера выше и смотрит вниз
    this.keys = new Set();
    this.imp = 0; // нажатия, которых ещё не видела sample()
    this.prev = 0;
    this.ptr = new Map(); // pointerId → {k:'joy'|'cam'|'btn', ...}
    this.jx = this.jy = 0;
    this.jrun = false;
    this.atkT = 0; // когда зажали удар, 0 = не зажат
    this.blk = 0; // сколько источников держат блок
    this.mblk = false;
    this.locked = false;
    this.wasLocked = false;
    this.want = false; // сейчас мышь должна быть захвачена
    this.free = false; // захват мыши запрещён, крутим обычным движением
    this.edge = 0;
    this.touch = false;
    if (tg.phone || matchMedia('(pointer: coarse)').matches) this.setTouch(true);
    this._pc();
    this._touch();
    const rs = () => this.reset();
    const away = () => { rs(); ui.micUp(); };
    addEventListener('blur', away);
    document.addEventListener('visibilitychange', () => document.hidden && away());
    let w = innerWidth, h = innerHeight;
    addEventListener('resize', () => { // поворот экрана: телефон теряет pointerup
      if (Math.abs(w - innerWidth) > 60) rs();
      w = innerWidth; h = innerHeight;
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
  reset() {
    this.keys.clear();
    this.imp = 0;
    this.jx = this.jy = 0;
    this.jrun = false;
    this.atkT = 0;
    this.blk = 0;
    this.mblk = false;
    this.ptr.clear();
    this._joy(null);
    for (const b of document.querySelectorAll('#pad .dn')) b.classList.remove('dn');
  }
  // удар: короткое нажатие = серия, удержание = тяжёлый
  _atk(down) {
    if (down) this.atkT = performance.now();
    else if (this.atkT) {
      this.imp |= performance.now() - this.atkT >= HOLD ? BTN.HEAVY : BTN.ATK;
      this.atkT = 0;
    }
  }
  _hold() {
    if (this.atkT && performance.now() - this.atkT >= HOLD) {
      this.atkT = 0;
      this.imp |= BTN.HEAVY;
    }
  }
  _look(dx, dy, k) {
    const s = k * (this.ui.settings.sens || 1);
    this.yaw -= dx * s; // вправо по экрану = (-cos yaw, sin yaw)
    if (this.yaw > Math.PI) this.yaw -= 2 * Math.PI;
    else if (this.yaw < -Math.PI) this.yaw += 2 * Math.PI;
    this.pitch = Math.min(PMAX, Math.max(PMIN, this.pitch + dy * s));
  }

  // ---------- ПК ----------
  lock() {
    if (this.touch || this.free || !this.ui.playing) return;
    this.want = true;
    if (this.locked) return;
    if (!this.c.requestPointerLock) return this._noLock();
    try {
      const p = this.c.requestPointerLock();
      if (p && p.catch) p.catch(e => e && e.name !== 'AbortError' && this._noLock());
    } catch (e) { this._noLock(); }
  }
  unlock() {
    this.want = false;
    if (document.pointerLockElement) document.exitPointerLock();
  }
  _noLock() {
    // без недавнего клика браузер отказывает всегда: это не запрет, просим кликнуть
    const act = navigator.userActivation ? navigator.userActivation.isActive : true;
    if (!this.wasLocked && act) this.free = true;
    this.ui.lockHint(!this.free && this.active);
  }
  _pc() {
    const ui = this.ui, c = this.c;
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === c;
      if (this.locked) {
        this.wasLocked = true;
        if (!this.want) document.exitPointerLock(); // окно успели открыть, пока браузер думал
      } else {
        this.atkT = 0;
        this.mblk = false;
        if (this.want && ui.playing && !ui.blocked) ui.pause(true); // нажали Esc
      }
      ui.lockHint(!this.locked && this.want && !this.free && !this.touch && this.active);
    });
    document.addEventListener('pointerlockerror', () => this._noLock());
    c.addEventListener('mousedown', e => {
      if (this.touch || !this.active) return;
      e.preventDefault();
      if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
      if (!this.locked && !this.free) return this.lock(); // первый клик только захватывает мышь
      if (e.button === 0) this._atk(true);
      if (e.button === 2) { this.mblk = true; this.imp |= BTN.BLOCK; }
    });
    addEventListener('mouseup', e => {
      if (e.button === 0 && !this.touch) this._atk(false);
      if (e.button === 2) this.mblk = false;
    });
    addEventListener('mousemove', e => {
      if (this.touch || !this.active) return void (this.edge = 0);
      if (this.locked) return this._look(e.movementX, e.movementY, 0.0024);
      if (!this.free) return;
      // без захвата: движение и перетаскивание крутят камеру, у края экрана она едет сама
      this.edge = 0;
      if (e.target !== c) return;
      this._look(e.movementX, e.movementY, 0.0042);
      const m = Math.max(24, innerWidth * 0.05);
      if (e.clientX < m) this.edge = -(1 - e.clientX / m);
      else if (e.clientX > innerWidth - m) this.edge = 1 - (innerWidth - e.clientX) / m;
    });
    document.addEventListener('mouseleave', () => (this.edge = 0));
    addEventListener('keydown', e => this._kd(e));
    addEventListener('keyup', e => {
      this.keys.delete(e.code);
      if (e.code === 'KeyV') ui.micUp();
      if (e.code === 'Tab' && this.tabT) {
        if (performance.now() - this.tabT > 350) { ui.score(false); this.lock(); }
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
    if (typing(e) || !ui.playing) return;
    if (ui.closeHint && ui.closeHint()) return e.preventDefault();
    if (ui.blocked) return;
    if (/^(Key[WASDEQFRVT]|Arrow|Space|Tab|Enter|Shift|Digit[1-8])/.test(k)) e.preventDefault();
    else return;
    if (e.repeat) return;
    if (/^(Key[WASD]|Arrow)/.test(k) && this.touch && !tg.phone) this.setTouch(false);
    this.keys.add(k);
    switch (k) {
      case 'Space': this.imp |= BTN.DODGE; break;
      case 'KeyE': case 'KeyQ': this.imp |= BTN.SKILL; break;
      case 'KeyF': this.imp |= BTN.THROW; break;
      case 'KeyR': this.imp |= BTN.HEAVY; break;
      case 'KeyV': ui.micDown(); break;
      case 'KeyT': ui.phrases(); break;
      case 'Enter': case 'NumpadEnter': this.keys.clear(); ui.openChat(); break;
      case 'Tab': // короткое нажатие оставляет таблицу, удержание показывает на время
        if (ui.isOpen('score')) { ui.score(false); this.lock(); } else { this.tabT = performance.now(); ui.score(true); }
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
    j.classList.toggle('run', !!p && this.jrun);
    j.style.transform = p ? `translate3d(${p.ox}px,${p.oy}px,0)` : '';
    document.getElementById('knob').style.transform = p ? `translate3d(${this.jx * JR}px,${this.jy * JR}px,0)` : '';
  }
  _touch() {
    addEventListener('pointerdown', e => e.pointerType === 'touch' && this.setTouch(true), true);
    this.c.addEventListener('pointerdown', e => {
      if (!this.touch || !this.active) return;
      e.preventDefault();
      let joy = false;
      for (const p of this.ptr.values()) if (p.k === 'joy') joy = true;
      const p = !joy && e.clientX < innerWidth * 0.45 ? { k: 'joy', ox: e.clientX, oy: e.clientY } : { k: 'cam', x: e.clientX, y: e.clientY };
      this.ptr.set(e.pointerId, p);
      try { this.c.setPointerCapture(e.pointerId); } catch (x) { /* палец уже убран */ }
      if (p.k === 'joy') this._joy(p);
    });
    for (const b of document.querySelectorAll('#pad .ab')) {
      const k = b.dataset.b;
      b.addEventListener('pointerdown', e => {
        if (!this.touch || !this.active) return;
        e.preventDefault();
        if (this.ptr.has(e.pointerId)) return;
        this.ptr.set(e.pointerId, { k: 'btn', b, name: k, x: e.clientX, y: e.clientY, far: false });
        try { b.setPointerCapture(e.pointerId); } catch (x) { /* палец уже убран */ }
        b.classList.add('dn');
        if (k === 'atk') this._atk(true);
        else if (k === 'block') { this.blk++; this.imp |= BTN.BLOCK; } else this.imp |= PAD[k];
        tg.haptic('light');
      });
    }
    const move = e => {
      const p = this.ptr.get(e.pointerId);
      if (!p) return;
      if (p.k === 'joy') {
        let dx = e.clientX - p.ox, dy = e.clientY - p.oy, l = Math.hypot(dx, dy);
        if (l > JR * 1.7) { // основание едет за пальцем, чтобы не терять ход
          const m = (l - JR * 1.7) / l;
          p.ox += dx * m; p.oy += dy * m;
          dx = e.clientX - p.ox; dy = e.clientY - p.oy; l = JR * 1.7;
        }
        const m = l < 7 ? 0 : Math.min(l, JR) / JR / l;
        this.jx = dx * m; this.jy = dy * m;
        this.jrun = l >= JR * 0.96;
        this._joy(p);
      } else {
        const dx = e.clientX - p.x, dy = e.clientY - p.y;
        // с кнопок тоже можно крутить камеру, но дрожание пальца не считаем
        if (p.k === 'btn' && !p.far) { if (Math.hypot(dx, dy) < 10) return; p.far = true; }
        p.x = e.clientX; p.y = e.clientY;
        if (this.active) this._look(dx, dy, 0.0068);
      }
    };
    const up = e => {
      const p = this.ptr.get(e.pointerId);
      if (!p) return;
      this.ptr.delete(e.pointerId);
      if (p.k === 'joy') {
        this.jx = this.jy = 0;
        this.jrun = false;
        this._joy(null);
      } else if (p.k === 'btn') {
        p.b.classList.remove('dn');
        if (p.name === 'atk') { if (e.type === 'pointerup') this._atk(false); else this.atkT = 0; }
        if (p.name === 'block') this.blk = Math.max(0, this.blk - 1);
      }
    };
    addEventListener('pointermove', move);
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) addEventListener(n, up, true);
    // iOS и старые WebView: не отдавать жест прокрутке и свайпу закрытия
    document.addEventListener('touchmove', e => { if (e.cancelable && !(e.target.closest && e.target.closest('.sc,input'))) e.preventDefault(); }, { passive: false });
    for (const n of ['gesturestart', 'dblclick']) document.addEventListener(n, e => e.preventDefault());
  }

  update(dt) {
    this._hold();
    if (!this.active) { this.edge = 0; return; }
    const k = this.keys, a = (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0) + this.edge;
    const v = (k.has('ArrowDown') ? 1 : 0) - (k.has('ArrowUp') ? 1 : 0);
    if (a || v) this._look(a * dt * 1000, v * dt * 600, 0.0024);
  }
  // ввод для сервера, 30 раз в секунду
  sample(camYaw = this.yaw) {
    this._hold();
    if (!this.active) {
      this.imp = this.prev = 0;
      this.atkT = 0;
      return { x: 0, z: 0, f: camYaw, b: 0 };
    }
    const k = this.keys;
    let r = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0) + this.jx;
    let f = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0) - this.jy;
    const l = Math.hypot(r, f);
    if (l > 1) { r /= l; f /= l; }
    const s = Math.sin(camYaw), c = Math.cos(camYaw);
    // сервер ловит начало нажатия, поэтому то же нажатие в соседней выборке ждёт одну очередь
    let b = this.imp & ~this.prev;
    this.imp &= ~b;
    this.prev = b;
    this.imp &= ~BTN.BLOCK;
    if (this.mblk || this.blk) b |= BTN.BLOCK;
    if (l > 0.1 && (this.jrun || k.has('ShiftLeft') || k.has('ShiftRight'))) b |= BTN.SPRINT;
    const q = v => Math.round(v * 1000) / 1000 || 0;
    return { x: q(f * s - r * c), z: q(f * c + r * s), f: q(camYaw), b };
  }
}
