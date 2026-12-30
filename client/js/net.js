// Связь с сервером. Если сервер недоступен, та же симуляция крутится прямо в браузере (тренировка с ботами).
import { TICK, SNAP_EVERY } from '../shared/const.js';

export function serverUrl() {
  const q = new URLSearchParams(location.search).get('server');
  const base = (q || window.LESNIK_SERVER || '').trim();
  if (!base) return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
  return base.replace(/^http/, 'ws').replace(/\/+$/, '').replace(/\/ws$/, '') + '/ws';
}
export const healthUrl = () => serverUrl().replace(/^ws/, 'http').replace(/\/ws$/, '/health');

export class Net {
  constructor(on) {
    this.on = on; // {msg(o), voice(id,u8), open(), lost(), offline()}
    this.ws = null;
    this.sim = null;
    this.ping = 0;
    this.want = false;
    this.tries = 0;
    this.join = null;
  }
  connect(join) {
    this.join = join;
    this.want = true;
    this.tries = 0;
    this._open();
  }
  _open() {
    clearTimeout(this.rt);
    let ws;
    try {
      ws = new WebSocket(serverUrl());
    } catch (e) {
      return this._fail();
    }
    this.ws = ws;
    ws.binaryType = 'arraybuffer';
    // бесплатный хостинг может просыпаться до минуты
    const to = setTimeout(() => ws.readyState !== 1 && ws.close(), 12000);
    ws.onopen = () => {
      clearTimeout(to);
      this.tries = 0;
      ws.send(JSON.stringify({ t: 'join', ...this.join }));
      clearInterval(this.pt);
      this.pt = setInterval(() => this.send({ t: 'ping', c: Math.round(performance.now()) }), 2000);
      this.on.open();
    };
    ws.onmessage = e => {
      if (ws !== this.ws) return;
      if (typeof e.data !== 'string') {
        const u = new Uint8Array(e.data);
        if (u[0] === 1 && u.length > 3) this.on.voice(u[1] | (u[2] << 8), u.subarray(3));
        return;
      }
      let o;
      try {
        o = JSON.parse(e.data);
      } catch (_) {
        return;
      }
      if (o.t === 'pong') this.ping = Math.max(0, performance.now() - o.c);
      else {
        if (o.t === 'full') this.want = false;
        this.on.msg(o);
      }
    };
    ws.onclose = () => {
      clearTimeout(to);
      clearInterval(this.pt);
      if (ws !== this.ws) return;
      this.ws = null;
      if (this.want) this._fail();
    };
    ws.onerror = () => {};
  }
  _fail() {
    this.tries++;
    this.on.lost(this.tries);
    if (this.want) this.rt = setTimeout(() => this.want && this._open(), Math.min(6000, 600 * this.tries));
  }
  async offline(join) {
    this.close();
    const { Sim } = await import('../shared/sim.js');
    this.join = join;
    const sim = (this.sim = new Sim({ bots: true }));
    const id = (this.sid = sim.add({ name: join.name, ch: join.ch, uid: 'me' }));
    this.on.msg(JSON.parse(JSON.stringify(sim.hello(id))));
    let last = performance.now(),
      acc = 0,
      n = 0,
      ro = '';
    this.lt = setInterval(() => {
      const t = performance.now();
      acc = Math.min(0.25, acc + (t - last) / 1000);
      last = t;
      while (acc >= 1 / TICK) {
        acc -= 1 / TICK;
        sim.step();
        const ev = sim.drain();
        if (ev.length) this.on.msg({ t: 'ev', e: ev });
        if (++n % SNAP_EVERY === 0) {
          const r = JSON.stringify(sim.roster());
          if (r !== ro) this.on.msg({ t: 'ro', ro: JSON.parse((ro = r)) });
          this.on.msg(JSON.parse(JSON.stringify(sim.snapshot(id))));
        }
      }
    }, 1000 / TICK / 2);
  }
  send(o) {
    if (this.sim) {
      const s = this.sim,
        i = this.sid;
      if (o.t === 'in') s.input(i, o);
      else if (o.t === 'ch') s.setChar(i, o.ch), (this.join.ch = o.ch);
      else if (o.t === 'say') s.say(i, o.i);
      else if (o.t === 'rdy') s.ready(i);
      else if (o.t === 'chat') s.chat(i, o.m);
      return;
    }
    if (o.t === 'ch') this.join.ch = o.ch;
    if (this.ws && this.ws.readyState === 1 && this.ws.bufferedAmount < 65536) this.ws.send(JSON.stringify(o));
  }
  voice(u8) {
    if (!this.ws || this.ws.readyState !== 1 || this.ws.bufferedAmount > 16384) return;
    const b = new Uint8Array(u8.length + 1);
    b[0] = 1;
    b.set(u8, 1);
    this.ws.send(b);
  }
  close() {
    this.want = false;
    clearTimeout(this.rt);
    clearInterval(this.pt);
    clearInterval(this.lt);
    this.sim = null;
    const w = this.ws;
    this.ws = null;
    if (w) w.close();
  }
}
