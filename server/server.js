// «Лесник Онлайн»: один процесс, http + WebSocket, одна комната.
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { promises as fsp, createReadStream } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Sim, cleanText } from '../shared/sim.js';
import { TICK, MAX_PLAYERS, VOICE_RANGE } from '../shared/const.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const br = promisify(zlib.brotliCompress), gz = promisify(zlib.gzip);
const MIME = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', txt: 'text/plain; charset=utf-8',
  webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', ico: 'image/x-icon',
  ogg: 'audio/ogg', opus: 'audio/ogg', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf',
  bin: 'application/octet-stream', glb: 'model/gltf-binary', wasm: 'application/wasm',
};
const TEXT = new Set(['html', 'js', 'mjs', 'css', 'json', 'webmanifest', 'svg', 'txt', 'bin', 'wasm', 'glb', 'ttf']);
const MAX_IP = 12, UID_KEEP = 20000, STALE = 3000;

/** Проверка Telegram initData. Возвращает пользователя или null. */
export function checkTg(initData, token, now = Date.now()) {
  if (!token || typeof initData !== 'string' || !initData || initData.length > 6000) return null;
  try {
    const q = new URLSearchParams(initData), hash = q.get('hash') || '';
    q.delete('hash');
    if (!/^[0-9a-f]{64}$/i.test(hash)) return null;
    const s = [...q].map(([k, v]) => `${k}=${v}`).sort().join('\n');
    const key = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
    const h = crypto.createHmac('sha256', key).update(s).digest();
    if (!crypto.timingSafeEqual(h, Buffer.from(hash, 'hex'))) return null;
    const age = now / 1000 - Number(q.get('auth_date'));
    if (!(age < 86400 && age > -300)) return null;
    const u = JSON.parse(q.get('user') || 'null');
    return u && u.id ? u : null;
  } catch { return null; }
}

/** Чистое имя, уникальное среди taken (Set в нижнем регистре). */
export function cleanName(raw, taken = new Set()) {
  const low = s => s.toLowerCase();
  let n = cleanText(raw, 18);
  // нельзя выдавать себя за бота; b, o и т.п. латиницей тоже
  while (/^[бb6][оo0][тt](?=$|[^\p{L}\p{N}])/iu.test(n)) n = n.slice(3).replace(/^[^\p{L}\p{N}]+/u, '');
  if (!/[\p{L}\p{N}\p{S}\p{P}]/u.test(n)) { do n = 'Гость ' + (10 + Math.floor(Math.random() * 90 * (taken.size > 40 ? 10 : 1))); while (taken.has(low(n))); }
  if (!taken.has(low(n))) return n;
  for (let i = 2; ; i++) { const s = ' ' + i, m = Array.from(n).slice(0, 18 - s.length).join('').trim() + s; if (!taken.has(low(m))) return m; }
}

export async function startServer({ port = 8080, host, token = '', root = ROOT, sim = new Sim({ bots: true, calm: true }), quiet = false } = {}) {
  const log = quiet ? () => { } : console.log;
  const clients = new Set(), ips = new Map(), gone = new Map(); // gone: uid → счёт недавно вышедших
  const online = () => { let n = 0; for (const c of clients) if (c.id) n++; return n; };

  // ---------- статика ----------
  const cache = new Map(); // путь → {tag, enc:{br,gzip}}
  const bases = [['/shared/', path.join(root, 'shared')], ['/', path.join(root, 'client')]];
  async function serve(req, res) {
    const fail = (c, m) => { res.writeHead(c, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' }); res.end(m); };
    let u;
    try { u = decodeURIComponent(req.url.split('?')[0].split('#')[0]); } catch { return fail(400, 'плохой адрес'); }
    if (u === '/health') {
      res.writeHead(200, { 'Content-Type': MIME.json, 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
      return res.end(req.method === 'HEAD' ? undefined : JSON.stringify({ ok: true, online: online(), players: sim.players.size }));
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405, 'только GET');
    if (u.includes('\0') || u.includes('\\') || u.split('/').some(s => s.startsWith('.'))) return fail(404, 'не найдено');
    const [pre, dir] = bases.find(([p]) => u.startsWith(p)) || [];
    if (!dir) return fail(404, 'не найдено');
    if (u.endsWith('/')) u += 'index.html';
    const f = path.resolve(dir, u.slice(pre.length));
    if (!f.startsWith(dir + path.sep)) return fail(404, 'не найдено');
    let st;
    try { st = await fsp.stat(f); } catch { return fail(404, 'не найдено'); }
    if (!st.isFile()) return fail(404, 'не найдено');
    const ext = path.extname(f).slice(1).toLowerCase(), tag = `${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}`;
    const h = {
      'Content-Type': MIME[ext] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', ETag: `W/"${tag}"`,
      'Cache-Control': u.startsWith('/assets/') ? 'public, max-age=604800' : 'no-cache',
    };
    if (TEXT.has(ext)) h.Vary = 'Accept-Encoding';
    const inm = req.headers['if-none-match'];
    if (inm && inm.split(',').some(t => t.trim().replace(/^W\//, '') === `"${tag}"`)) { res.writeHead(304, h); return res.end(); }
    const ae = String(req.headers['accept-encoding'] || ''), enc = !TEXT.has(ext) || st.size < 600 ? '' : /\bbr\b/.test(ae) ? 'br' : /\bgzip\b/.test(ae) ? 'gzip' : '';
    if (enc) {
      let c = cache.get(f);
      if (!c || c.tag !== tag) cache.set(f, c = { tag, enc: {} });
      const pr = c.enc[enc] ||= fsp.readFile(f).then(b => enc === 'br' ? br(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: b.length } }) : gz(b, { level: 7 }));
      let body;
      try { body = await pr; } catch { delete c.enc[enc]; return fail(500, 'ошибка'); }
      h['Content-Encoding'] = enc; h['Content-Length'] = body.length;
      res.writeHead(200, h);
      return res.end(req.method === 'HEAD' ? undefined : body);
    }
    h['Content-Length'] = st.size;
    res.writeHead(200, h);
    if (req.method === 'HEAD') return res.end();
    const s = createReadStream(f);
    s.on('error', () => res.destroy()); res.on('close', () => s.destroy());
    s.pipe(res);
  }
  const server = http.createServer((q, s) => { serve(q, s).catch(e => { log('http', e.message); if (!s.headersSent) s.writeHead(500); s.end(); }); });
  server.headersTimeout = 15000; server.requestTimeout = 30000;

  // ---------- WebSocket ----------
  const wss = new WebSocketServer({ noServer: true, maxPayload: 8192, perMessageDeflate: false });
  const ipOf = req => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim().slice(0, 64) || req.socket.remoteAddress || '?';
  server.on('upgrade', (req, sock, head) => {
    sock.on('error', () => { });
    const no = (c, m) => sock.end(`HTTP/1.1 ${c} ${m}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    if ((req.url || '').split('?')[0] !== '/ws') return no(404, 'Not Found');
    const ip = ipOf(req);
    if ((ips.get(ip) || 0) >= MAX_IP) return no(429, 'Too Many Requests');
    if (clients.size >= MAX_PLAYERS * 3) return no(503, 'Busy');
    wss.handleUpgrade(req, sock, head, ws => open(ws, ip));
  });
  const send = (c, s) => { if (c.ws.readyState === 1) c.ws.send(s); };
  function open(ws, ip) {
    const now = Date.now(), c = { ws, ip, id: 0, uid: '', t0: now, seen: now, alive: true, bm: 60, bv: 30, bad: 0, last: now };
    clients.add(c); ips.set(ip, (ips.get(ip) || 0) + 1);
    ws.on('pong', () => { c.alive = true; });
    ws.on('error', () => { });
    ws.on('message', (d, bin) => { try { message(c, d, bin); } catch (e) { log('msg', e.message); if (++c.bad > 50) ws.close(1008); } });
    ws.on('close', () => drop(c));
  }
  function drop(c) {
    if (!clients.delete(c)) return;
    const n = (ips.get(c.ip) || 1) - 1;
    if (n > 0) ips.set(c.ip, n); else ips.delete(c.ip);
    const p = c.id && sim.players.get(c.id);
    if (p) { if (c.uid) gone.set(c.uid, { k: p.k, d: p.d, s: p.s, rn: sim.round.n, t: Date.now() }); sim.remove(c.id); }
    c.id = 0;
  }
  function message(c, d, bin) {
    const now = Date.now(), el = (now - c.last) / 1000;
    c.last = c.seen = now;
    c.bm = Math.min(80, c.bm + el * 60); c.bv = Math.min(30, c.bv + el * 30);
    if (bin) {
      if (!c.id || d.length < 2 || d.length > 1201 || d[0] !== 1) return;
      if (c.bv < 1) return void (++c.bad > 2000 && c.ws.close(1008));
      c.bv--;
      return voice(c, d);
    }
    if (c.bm < 1) return void (++c.bad > 1500 && c.ws.close(1008)); // явный флуд
    c.bm--;
    if (c.id && d.length > 1024) return void c.bad++;
    let m;
    try { m = JSON.parse(d.toString()); } catch { if (++c.bad > 50) c.ws.close(1008); return; }
    if (!m || typeof m !== 'object') return;
    if (c.bad > 0 && c.bm > 20) c.bad -= 0.1;
    if (m.t === 'ping') return send(c, JSON.stringify({ t: 'pong', c: Number.isFinite(m.c) ? m.c : 0 }));
    if (m.t === 'join') { if (!c.id) join(c, m); return; }
    if (!c.id) return;
    if (m.t === 'in') sim.input(c.id, m);
    else if (m.t === 'ch') sim.setChar(c.id, m.ch);
    else if (m.t === 'say') sim.say(c.id, m.i);
    else if (m.t === 'chat') sim.chat(c.id, m.m);
    else if (m.t === 'opt') c.all = !!m.all; // слышать всех, а не только соседей
  }
  function join(c, m) {
    const tg = checkTg(m.tg, token), now = Date.now();
    c.uid = tg ? 'tg:' + tg.id : typeof m.uid === 'string' && m.uid.length >= 6 ? 'g:' + m.uid.slice(0, 64) : '';
    // оборвалась сеть, а старое соединение ещё висит: забираем место себе
    if (c.uid) for (const o of [...clients]) if (o !== c && o.id && o.uid === c.uid && now - o.seen > STALE) { drop(o); o.ws.terminate(); }
    if (online() >= MAX_PLAYERS) { send(c, '{"t":"full"}'); c.ws.close(1013, 'full'); return; }
    const taken = new Set([...sim.players.values()].map(p => p.name.toLowerCase()));
    const name = cleanName(tg ? [tg.first_name, tg.last_name].filter(Boolean).join(' ') || tg.username : m.name, taken);
    const g = c.uid && gone.get(c.uid), keep = g && now - g.t < UID_KEEP && g.rn === sim.round.n ? g : null;
    gone.delete(c.uid);
    c.id = sim.add({ name, ch: m.ch, uid: c.uid, keep, ver: !!tg });
    send(c, JSON.stringify(sim.hello(c.id)));
  }
  function voice(c, d) {
    const a = sim.players.get(c.id);
    if (!a) return;
    sim.voice(c.id);
    let out = null;
    for (const o of clients) {
      if (o === c || !o.id || o.ws.bufferedAmount > 16384) continue;
      const p = sim.players.get(o.id);
      if (!p || !o.all && (p.x - a.x) ** 2 + (p.z - a.z) ** 2 > VOICE_RANGE ** 2) continue;
      if (!out) { out = Buffer.allocUnsafe(d.length + 2); out[0] = 1; out.writeUInt16LE(c.id, 1); d.copy(out, 3, 1); }
      send(o, out);
    }
  }

  // ---------- цикл ----------
  let next = performance.now(), rv = -1, rt = 0, closed = false, timer, errs = 0;
  const stats = { ticks: 0, ms: 0, max: 0 };
  function loop() {
    if (closed) return;
    const now = performance.now();
    if (now - next > 250) next = now; // сервер подвис: не догонять лавиной
    while (next <= now) { next += 1000 / TICK; tick(); }
    timer = setTimeout(loop, Math.max(1, next - performance.now()));
  }
  function tick() {
    const t = performance.now();
    try {
      const ran = sim.step(), ev = sim.drain();
      if (!ran) return;
      const live = []; for (const c of clients) if (c.id) live.push(c);
      // ростер не чаще 6 раз/с, но всегда раньше событий о новых бойцах
      if (rv !== sim.rv && (++rt >= 5 || ev.some(e => e.e === 'spawn'))) {
        rv = sim.rv; rt = 0;
        const s = JSON.stringify({ t: 'ro', ro: sim.roster() });
        for (const c of live) send(c, s);
      }
      if (ev.length) { const s = JSON.stringify({ t: 'ev', e: ev }); for (const c of live) if (c.ws.bufferedAmount < 262144) send(c, s); }
      if (sim.snapDue) for (const c of live) {
        const b = c.ws.bufferedAmount;
        if (b > 1048576) c.ws.terminate(); else if (b < 49152) send(c, sim.snapshotStr(c.id));
      }
    } catch (e) { if (errs++ < 20) console.error('тик', e); }
    const ms = performance.now() - t;
    stats.ticks++; stats.ms += ms; if (ms > stats.max) stats.max = ms;
  }
  const beat = setInterval(() => {
    const now = Date.now();
    for (const c of [...clients]) {
      if (!c.alive || (!c.id && now - c.t0 > 60000)) { c.ws.terminate(); drop(c); continue; }
      c.alive = false; try { c.ws.ping(); } catch { }
    }
    for (const [k, g] of gone) if (now - g.t > UID_KEEP) gone.delete(k);
  }, 10000);

  await new Promise((ok, no) => { server.once('error', no); server.listen(port, host, ok); });
  loop();
  log('Лесник Онлайн: порт ' + server.address().port);
  async function close() {
    if (closed) return;
    closed = true; clearTimeout(timer); clearInterval(beat);
    for (const c of clients) c.ws.close(1001, 'restart');
    const done = new Promise(r => server.close(r));
    server.closeIdleConnections?.();
    const kill = setTimeout(() => { for (const c of clients) c.ws.terminate(); server.closeAllConnections?.(); }, 1500);
    await done; clearTimeout(kill);
  }
  return { port: server.address().port, sim, server, clients, stats, close };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const s = await startServer({ port: Number(process.env.PORT) || 8080, host: process.env.HOST || undefined, token: process.env.BOT_TOKEN || '' });
  const stop = () => { setTimeout(() => process.exit(0), 3000).unref(); s.close().then(() => process.exit(0)); };
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
}
