// Голосовой чат через игровой сервер: микрофон → 16 кГц → IMA ADPCM 4 бита → пакеты по 40 мс.
// Нагрузка пакета, 326 байт: [seq u16 LE][predictor i16 LE][index u8][уровень u8][320 байт ADPCM].
// seq считает кадры и во время молчания, поэтому приёмник отличает потерю от паузы.
export const VRATE = 16000, FRAME = 640, HEAD = 6, PACKET = HEAD + FRAME / 2;
const FSEC = FRAME / VRATE;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---------- кодек (чистые функции) ----------
const STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767];
const IDX = [-1, -1, -1, -1, 2, 4, 6, 8];
function advance(st, c) {
  const s = STEP[st.i];
  let d = s >> 3;
  if (c & 4) d += s;
  if (c & 2) d += s >> 1;
  if (c & 1) d += s >> 2;
  st.p = clamp(st.p + (c & 8 ? -d : d), -32768, 32767);
  st.i = clamp(st.i + IDX[c & 7], 0, 88);
  return st.p;
}
/** pcm: Float32Array[640] в -1..1; st: {p,i} состояние кодера, меняется; → Uint8Array пакета */
export function encodePacket(pcm, seq, st, level = 0) {
  const u = new Uint8Array(PACKET);
  u[0] = seq & 255;
  u[1] = (seq >> 8) & 255;
  u[2] = st.p & 255;
  u[3] = (st.p >> 8) & 255;
  u[4] = st.i;
  u[5] = clamp(Math.round(level * 255), 0, 255);
  for (let k = 0; k < FRAME; k++) {
    let d = clamp(Math.round(pcm[k] * 32767), -32768, 32767) - st.p, c = 0, s = STEP[st.i];
    if (d < 0) { c = 8; d = -d; }
    if (d >= s) { c |= 4; d -= s; }
    s >>= 1;
    if (d >= s) { c |= 2; d -= s; }
    s >>= 1;
    if (d >= s) c |= 1;
    advance(st, c);
    u[HEAD + (k >> 1)] |= k & 1 ? c << 4 : c;
  }
  return u;
}
/** → {seq, level 0..1, pcm Float32Array[640]} или null, если пакет битый. Каждый пакет самостоятелен. */
export function decodePacket(u) {
  if (!u || u.length !== PACKET || u[4] > 88) return null;
  const st = { p: ((u[2] | (u[3] << 8)) << 16) >> 16, i: u[4] }, pcm = new Float32Array(FRAME);
  for (let k = 0; k < FRAME; k++) {
    const b = u[HEAD + (k >> 1)];
    pcm[k] = advance(st, k & 1 ? b >> 4 : b & 15) / 32768;
  }
  return { seq: u[0] | (u[1] << 8), level: u[5] / 255, pcm };
}
/** Маскировка потери: повтор последнего периода голоса с затуханием от g0 до g1 */
export function conceal(prev, n, g0 = 0.85, g1 = 0.4) {
  const L = prev.length, W = 200, out = new Float32Array(n);
  let best = 0, lag = 160;
  for (let l = 40; l <= 320; l++) {
    let a = 0, b = 1e-9;
    for (let k = L - W; k < L; k += 2) {
      a += prev[k] * prev[k - l];
      b += prev[k - l] * prev[k - l];
    }
    const q = a > 0 ? (a * a) / b : 0;
    if (q > best * 1.02) { best = q; lag = l; }
  }
  for (let k = 0; k < n; k++) out[k] = prev[L - lag + (k % lag)] * (g0 + ((g1 - g0) * k) / n);
  return out;
}
/** Потоковая передискретизация с фильтром (оконный sinc). push(Float32Array) → Float32Array */
export class Resampler {
  constructor(from, to) {
    this.from = from;
    this.to = to;
    const cut = 0.92 * Math.min(1, to / from);
    this.H = Math.ceil(12 / Math.min(1, to / from));
    this.PH = 128;
    const H = this.H, W = 2 * H, tab = (this.tab = new Float32Array((this.PH + 1) * W));
    for (let p = 0; p <= this.PH; p++) {
      let sum = 0;
      for (let k = 0; k < W; k++) {
        const x = k - H + 1 - p / this.PH, a = Math.PI * x * cut, w = Math.abs(x) >= H ? 0 : 0.5 + 0.5 * Math.cos((Math.PI * x) / H);
        sum += tab[p * W + k] = (Math.abs(a) < 1e-9 ? 1 : Math.sin(a) / a) * w;
      }
      for (let k = 0; k < W; k++) tab[p * W + k] /= sum;
    }
    this.reset();
  }
  reset() {
    this.buf = new Float32Array(2 * this.H); // история, чтобы начало не щёлкало
    this.n = 0; // номер выходного отсчёта; целые числа, без накопления ошибки
    this.base = -this.H;
  }
  push(x) {
    const { H, PH, tab, from, to } = this, W = 2 * H;
    const b = new Float32Array(this.buf.length + x.length);
    b.set(this.buf);
    b.set(x, this.buf.length);
    const out = new Float32Array(Math.ceil((b.length * to) / from) + 2);
    let c = 0, s;
    for (;;) {
      const pos = (this.n * from) / to - H - this.base; // позиция внутри b (с задержкой H)
      s = Math.floor(pos) - H + 1;
      if (s + W > b.length) break;
      if (s >= 0) {
        const p = Math.round((pos - Math.floor(pos)) * PH) * W;
        let a = 0;
        for (let k = 0; k < W; k++) a += b[s + k] * tab[p + k];
        out[c++] = a;
      } else out[c++] = 0;
      this.n++;
    }
    const cutAt = clamp(s, 0, b.length);
    this.buf = b.slice(cutAt);
    this.base += cutAt;
    if (this.n >= to * 60) { this.n -= to * 60; this.base -= from * 60; }
    return out.subarray(0, c);
  }
}
/** Детектор речи: порог подстраивается под фоновый шум, хвост 300 мс */
export class Vad {
  constructor() { this.floor = 0.004; this.hold = 0; }
  push(rms) {
    this.floor += (rms - this.floor) * (rms < this.floor ? 0.25 : 0.006);
    this.floor = clamp(this.floor, 0.0006, 0.03);
    const thr = Math.max(0.006, this.floor * (this.hold > 0 ? 1.9 : 2.8));
    if (rms > thr) this.hold = 8; // 8 кадров по 40 мс
    else if (this.hold > 0) this.hold--;
    return this.hold > 0;
  }
}
const rmsOf = x => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s / x.length); };

// ---------- приём одного говорящего ----------
const MINLEAD = 0.035, LAGMAX = 0.5, TMIN = 0.1, TMAX = 0.16;
class Speaker {
  constructor(ctx, out) {
    this.ctx = ctx;
    this.g = ctx.createGain();
    this.g.gain.value = 0;
    this.pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (this.pan) this.g.connect(this.pan).connect(out);
    else this.g.connect(out);
    this.rs = new Resampler(VRATE, ctx.sampleRate);
    this.q = new Map();
    this.src = new Set();
    this.target = 0.12;
    this.jit = 0;
    this.next = -1; // ждём этот seq
    this.at = 0; // когда зазвучит следующий кадр, в отсчётах контекста
    this.play = false;
    this.last = null; // последний кадр для маскировки
    this.tail = null; // продолжение маскировки для плавной склейки
    this.heard = -9;
    this.stat = { got: 0, lost: 0, late: 0, reset: 0 };
  }
  margin() { return this.at / this.ctx.sampleRate - this.ctx.currentTime; }
  push(p) {
    const now = this.ctx.currentTime, S = this.stat;
    S.got++;
    // дрожание сети: отклонение прихода от ровных 40 мс
    if (this.pSeq !== undefined) {
      const ds = ((p.seq - this.pSeq) << 16) >> 16;
      if (ds > 0 && ds < 8) {
        this.jit += (Math.abs(now - this.pAt - ds * FSEC) - this.jit) * 0.08;
        this.target = clamp(Math.max(0.06 + 3 * this.jit, this.target - 0.0004), TMIN, TMAX);
      }
    }
    this.pSeq = p.seq;
    this.pAt = this.heard = now;
    this.level = p.level;
    if (this.play) {
      const d = ((p.seq - this.next) << 16) >> 16;
      if (d < 0 && d > -50) return void S.late++; // опоздал, его место уже прозвучало
      if (d >= 25 || d <= -50 || this.margin() > LAGMAX) this.reset(); // отстали или новый счёт
    }
    if (!this.play) {
      this.play = true;
      this.next = p.seq;
      this.at = Math.ceil((now + this.target) * this.ctx.sampleRate);
      this.rs.reset();
      this.last = this.tail = null;
      this.fresh = true;
    }
    this.q.set(p.seq, p.pcm);
    this.flush();
  }
  flush() { // всё, что идёт подряд, ставим сразу: подтормаживания игры звук не рвут
    for (let x; (x = this.q.get(this.next)); ) {
      this.q.delete(this.next);
      if (this.margin() > this.target + 0.13 && rmsOf(x) < 0.012) { this.step(); continue; } // догоняем за счёт тихих кадров
      if (this.fresh) {
        for (let k = 0; k < 80; k++) x[k] *= k / 80;
        this.fresh = false;
      }
      if (this.tail) {
        for (let k = 0; k < 80; k++) x[k] = (x[k] * k + this.tail[k] * (80 - k)) / 80;
        this.tail = null;
      }
      this.emit(x);
      this.last = x;
      this.lost = 0;
      this.step();
    }
  }
  step() { this.next = (this.next + 1) & 65535; }
  pump() {
    if (!this.play || this.margin() > MINLEAD) return;
    if (this.margin() < 0.002) { // вкладку усыпили или связь встала
      this.stat.reset++;
      this.target = Math.min(TMAX, this.target + 0.02);
      return this.reset(true);
    }
    const last = this.last;
    if (!last) return;
    if (this.q.size && this.lost < 4) {
      const n = this.lost++, c = conceal(last, FRAME + 80, 0.9 * 0.6 ** n, 0.9 * 0.6 ** (n + 1));
      if (this.tail) for (let k = 0; k < 80; k++) c[k] = (c[k] * k + this.tail[k] * (80 - k)) / 80;
      this.tail = c.subarray(FRAME);
      this.stat.lost++;
      this.emit(c.slice(0, FRAME));
      this.step();
      this.flush();
    } else if (this.q.size) this.reset();
    else {
      // пакетов нет: реплика кончилась или связь моргнула. Плавно гасим; продолжение начнётся с новым запасом
      const c = conceal(last, FRAME, 0.8, 0);
      if (this.tail) for (let k = 0; k < 80; k++) c[k] = (c[k] * k + this.tail[k] * (80 - k)) / 80;
      this.emit(c);
      this.play = false;
    }
  }
  emit(x) {
    const y = this.rs.push(x), c = this.ctx;
    if (!y.length) return;
    const b = c.createBuffer(1, y.length, c.sampleRate), s = c.createBufferSource();
    b.getChannelData(0).set(y);
    s.buffer = b;
    s.connect(this.g);
    s.start(this.at / c.sampleRate);
    this.at += y.length;
    this.src.add(s);
    s.onended = () => { this.src.delete(s); s.disconnect(); };
  }
  reset(keep) {
    if (!keep) for (const s of this.src) try { s.stop(); } catch (e) {}
    this.q.clear();
    this.play = false;
    this.lost = 0;
  }
  dispose() {
    this.reset();
    this.g.disconnect();
    if (this.pan) this.pan.disconnect();
  }
}

// ---------- микрофон ----------
const WORKLET = `registerProcessor('lesnik-mic',class extends AudioWorkletProcessor{
constructor(){super();this.b=new Float32Array(1024);this.n=0}
process(i){const c=i[0]&&i[0][0];if(c)for(let k=0;k<c.length;k++){this.b[this.n++]=c[k];if(this.n===1024){this.port.postMessage(this.b);this.n=0}}return true}})`;
const session = t => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch (e) {} };

export class VoiceChat {
  /** send(Uint8Array нагрузки), audioCtx: AudioContext или функция, onState('off'|'on'|'live'|'denied'|'unsupported'), onTalking([id]) */
  constructor({ send, audioCtx, onState, onTalking, range = 45 }) {
    this.send = send;
    this._ctx = audioCtx;
    this.onState = onState || (() => {});
    this.onTalking = onTalking || (() => {});
    this.range = range;
    this._mode = 'open';
    this.state = 'off';
    this.error = ''; // понятный текст для подсказки
    this.level = 0; // громкость своего микрофона 0..1
    this.hearAll = false;
    this._vol = 1;
    this.sp = new Map();
    this.pos = new Map();
    this.muted = new Set();
    this.lis = { x: 0, z: 0, yaw: 0 };
    this.seq = (Math.random() * 65536) | 0;
    this.talk = '';
    this.run = 0;
  }
  static supported() {
    return !!(globalThis.isSecureContext && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && (globalThis.AudioContext || globalThis.webkitAudioContext));
  }
  get ctx() { return typeof this._ctx === 'function' ? this._ctx() : this._ctx; }
  get mode() { return this._mode; }
  set mode(m) { this._mode = m === 'ptt' ? 'ptt' : 'open'; this.down = false; }
  get volume() { return this._vol; }
  set volume(v) {
    this._vol = clamp(+v || 0, 0, 2);
    if (this.out) this.out.gain.setTargetAtTime(this._vol, this.ctx.currentTime, 0.03);
  }
  _set(s) { if (s !== this.state) this.onState((this.state = s)); }

  /** Вызывать из обработчика касания/клика. → true, если микрофон включился */
  async start() {
    if (this.stream || this.busy) return !!this.stream;
    if (!VoiceChat.supported()) {
      this.error = globalThis.isSecureContext ? 'Этот браузер не даёт микрофон' : 'Микрофон работает только по https';
      this._set('unsupported');
      return false;
    }
    const run = ++this.run;
    this.busy = true;
    this.error = '';
    session('play-and-record');
    const main = this.ctx;
    if (main && main.state !== 'running') main.resume().catch(() => {});
    let st = null;
    try {
      const au = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
      try {
        st = await navigator.mediaDevices.getUserMedia({ audio: au });
      } catch (e) {
        if (e.name !== 'OverconstrainedError' && e.name !== 'TypeError') throw e;
        st = await navigator.mediaDevices.getUserMedia({ audio: true });
      }
      if (run !== this.run) return st.getTracks().forEach(t => t.stop()), false;
      this.stream = st;
      await this._capture(st, run);
      if (run !== this.run) return false;
    } catch (e) {
      if (st) st.getTracks().forEach(t => t.stop());
      if (run !== this.run) return false;
      this._release();
      const no = e.name === 'NotAllowedError' || e.name === 'SecurityError' || e.name === 'PermissionDeniedError';
      this.error = no ? 'Нет доступа к микрофону. Разреши его в настройках' : e.name === 'NotFoundError' ? 'Микрофон не найден' : 'Микрофон занят или не запустился';
      this._set(no ? 'denied' : 'unsupported');
      return false;
    } finally {
      if (run === this.run) this.busy = false;
    }
    for (const t of st.getAudioTracks()) t.onended = () => this.stream === st && this.stop();
    this._set('on');
    return true;
  }
  async _capture(st, run) {
    // Свой контекст на микрофон: на iOS частота железа меняется, когда включается запись, а общий контекст остаётся на старой
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    let c = null, node = null;
    try {
      c = this.mic = new AC({ latencyHint: 'interactive' });
      if (c.state !== 'running') await Promise.race([c.resume(), new Promise(r => setTimeout(r, 600))]);
      if (c.state !== 'running') throw 0;
    } catch (e) {
      if (c) c.close().catch(() => {});
      this.mic = null;
      c = this.ctx;
      if (!c) throw Error('нет AudioContext');
    }
    if (run !== this.run) return;
    const from = c.createMediaStreamSource(st);
    let rs = new Resampler(c.sampleRate, VRATE);
    this.fr = new Float32Array(FRAME);
    this.fn = 0;
    this.enc = { p: 0, i: 0 };
    this.vad = new Vad();
    this.pre = null;
    this.on = false;
    this.tailN = 0;
    const eat = x => {
      if (run !== this.run) return;
      if (rs.from !== c.sampleRate) rs = new Resampler(c.sampleRate, VRATE);
      const y = rs.push(x);
      for (let k = 0; k < y.length; k++) {
        this.fr[this.fn++] = y[k];
        if (this.fn === FRAME) { this._frame(this.fr); this.fr = new Float32Array(FRAME); this.fn = 0; }
      }
    };
    if (c.audioWorklet && globalThis.AudioWorkletNode) {
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
      try {
        await c.audioWorklet.addModule(url);
        node = new AudioWorkletNode(c, 'lesnik-mic', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' });
        node.port.onmessage = e => eat(e.data);
        this.via = 'worklet';
      } catch (e) { node = null; }
      URL.revokeObjectURL(url);
    }
    if (run !== this.run) return;
    if (!node) {
      node = c.createScriptProcessor(1024, 1, 1);
      node.onaudioprocess = e => eat(e.inputBuffer.getChannelData(0));
      this.via = 'script';
    }
    const z = c.createGain();
    z.gain.value = 0;
    from.connect(node);
    node.connect(z);
    z.connect(c.destination);
    this.nodes = [from, node, z];
  }
  _frame(x) {
    this.seq = (this.seq + 1) & 65535;
    const rms = rmsOf(x), speech = this.vad.push(rms);
    this.level = Math.min(1, Math.sqrt(rms * 4));
    let want;
    if (this._mode === 'ptt') {
      if (this.down) this.tailN = 4; // отпустил кнопку: ещё 160 мс, чтобы не съесть конец слова
      want = this.tailN > 0;
      if (want && !this.down) this.tailN--;
    } else want = speech;
    const send = (f, seq, l) => this.send(encodePacket(f, seq, this.enc, l));
    if (want && !this.on) {
      if (this.pre && this._mode === 'open') send(this.pre, (this.seq + 65535) & 65535, 0); // начало слова
      this.on = true;
      this._set('live');
    }
    if (want) send(x, this.seq, this.level);
    else if (this.on) {
      for (let k = 0; k < FRAME; k++) x[k] *= 1 - k / FRAME;
      send(x, this.seq, 0);
      this.on = false;
      this._set('on');
      this.pre = null; // этот кадр уже ушёл
      return;
    }
    this.pre = x;
  }
  _release() {
    if (this.stream) this.stream.getTracks().forEach(t => { t.onended = null; t.stop(); });
    for (const n of this.nodes || []) try { n.disconnect(); } catch (e) {}
    if (this.nodes && this.nodes[1].port) this.nodes[1].port.onmessage = null;
    if (this.mic) this.mic.close().catch(() => {});
    this.stream = this.nodes = this.mic = null;
    this.level = 0;
    this.on = this.down = false;
    session('playback');
  }
  stop() {
    this.run++;
    this.busy = false;
    this._release();
    this._set('off');
  }
  ptt(down) { this.down = !!down; }

  receive(id, u8) {
    const c = this.ctx;
    if (!c || c.state !== 'running' || this.muted.has(id)) return;
    const p = decodePacket(u8);
    if (!p) return;
    if (!this.out) {
      this.out = c.createGain();
      this.out.gain.value = this._vol;
      const lim = c.createDynamicsCompressor();
      lim.threshold.value = -10;
      lim.ratio.value = 8;
      lim.attack.value = 0.004;
      this.out.connect(lim).connect(c.destination);
    }
    let s = this.sp.get(id);
    if (!s) {
      this.sp.set(id, (s = new Speaker(c, this.out)));
      this._place(id, s, true);
    }
    s.push(p);
    if (!this.timer) this.timer = setInterval(() => this._tick(), 15);
    this._talk();
  }
  _tick() {
    const now = this.ctx.currentTime;
    for (const [id, s] of this.sp) {
      s.pump();
      if (now - s.heard > 20) { s.dispose(); this.sp.delete(id); }
    }
    this._talk();
    if (!this.sp.size) { clearInterval(this.timer); this.timer = 0; }
  }
  _talk() {
    const now = this.ctx.currentTime, ids = [];
    for (const [id, s] of this.sp) if (now - s.heard < 0.3) ids.push(id);
    const k = ids.join();
    if (k !== this.talk) { this.talk = k; this.onTalking(ids); }
  }
  _place(id, s, snap) {
    const p = this.pos.get(id), L = this.lis, t = s.ctx.currentTime;
    let g = 0.9, pan = 0;
    if (!this.hearAll && p) {
      const dx = p.x - L.x, dz = p.z - L.z, d = Math.hypot(dx, dz);
      g = Math.pow(clamp(1 - (d - 3) / (this.range + 3), 0, 1), 1.7);
      if (d > 0.3) pan = ((-dx * Math.cos(L.yaw) + dz * Math.sin(L.yaw)) / d) * 0.75 * Math.min(1, d / 4);
    }
    if (snap) {
      s.g.gain.value = g;
      if (s.pan) s.pan.pan.value = pan;
    } else {
      s.g.gain.setTargetAtTime(g, t, 0.06);
      if (s.pan) s.pan.pan.setTargetAtTime(pan, t, 0.06);
    }
  }
  setPos(id, x, z) {
    const p = this.pos.get(id);
    if (p) { p.x = x; p.z = z; } else this.pos.set(id, { x, z });
  }
  /** раз в кадр, после setPos: пересчитывает громкость и панораму говорящих */
  listener(x, z, yaw) {
    this.lis.x = x;
    this.lis.z = z;
    this.lis.yaw = yaw;
    for (const [id, s] of this.sp) this._place(id, s);
  }
  mute(id, b) {
    if (b) {
      this.muted.add(id);
      const s = this.sp.get(id);
      if (s) { s.dispose(); this.sp.delete(id); this._talk(); }
    } else this.muted.delete(id);
  }
  /** игрок вышел */
  forget(id) {
    const s = this.sp.get(id);
    if (s) s.dispose();
    this.sp.delete(id);
    this.pos.delete(id);
    this.muted.delete(id);
  }
}
