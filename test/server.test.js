import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { startServer, checkTg, cleanName } from '../server/server.js';
import { Sim } from '../shared/sim.js';
import { BTN } from '../shared/const.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(f, ms = 3000) { const t = Date.now(); for (; ;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error('не дождались: ' + f); await wait(10); } }
async function cli(port, o = {}, join = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, o), c = { ws, m: [], v: [], q: 0, closed: 0 };
  ws.on('message', (d, b) => b ? c.v.push(d) : c.m.push(JSON.parse(d))); ws.on('close', () => c.closed = 1); ws.on('error', () => { });
  await new Promise((r, n) => { ws.on('open', r); ws.on('error', n); });
  c.send = x => ws.send(typeof x === 'string' || Buffer.isBuffer(x) ? x : JSON.stringify(x));
  c.last = t => c.m.findLast(m => m.t === t);
  if (join) { c.send({ t: 'join', name: 'Игрок', ch: 0, uid: crypto.randomUUID(), tg: '', ...join }); c.id = (await until(() => c.last('hi') || c.last('full'))).id; }
  return c;
}
const up = o => startServer({ port: 0, quiet: true, sim: new Sim({ bots: false }), ...o });
function sign(token, user, date = Math.floor(Date.now() / 1000)) {
  const p = new URLSearchParams({ auth_date: String(date), query_id: 'AA', user: JSON.stringify(user) });
  const s = [...p].map(([k, v]) => k + '=' + v).sort().join('\n');
  p.set('hash', crypto.createHmac('sha256', crypto.createHmac('sha256', 'WebAppData').update(token).digest()).update(s).digest('hex'));
  return p.toString();
}

test('вход, движение, чат, голос по радиусу, мусор, выход', async t => {
  const s = await up(); t.after(() => s.close());
  const a = await cli(s.port, { origin: 'https://example.github.io' }, { name: 'Аня' }), b = await cli(s.port, {}, { name: 'Аня', ch: 4 });
  const h = b.last('hi'); assert.deepEqual(h.ro.map(r => r.n), ['Аня', 'Аня 2']); assert.equal(h.ro[1].ch, 4);
  await until(() => a.last('ro')?.ro.length === 2);
  const pa = s.sim.players.get(a.id), pb = s.sim.players.get(b.id);
  Object.assign(pa, { x: -10, z: 14 }); Object.assign(pb, { x: -10, z: 24 });
  for (let i = 0; i < 20; i++) { a.send({ t: 'in', q: ++a.q, x: 1, z: 0, f: 1, b: 0 }); await wait(33); }
  await until(() => a.last('s')?.a === 20);
  const e = b.last('s').p.find(p => p[0] === a.id); assert.ok(e[1] > -9, 'x ' + e[1]);
  a.send({ t: 'ping', c: 42 }); await until(() => a.last('pong')?.c === 42);
  a.send({ t: 'chat', m: 'привет' }); await until(() => b.m.some(m => m.t === 'ev' && m.e.some(e => e.e === 'chat' && e.m === 'привет' && e.id === a.id)));
  a.send(Buffer.from([1, 9, 8, 7])); await until(() => b.v.length);
  assert.deepEqual([...b.v[0]], [1, a.id & 255, a.id >> 8, 9, 8, 7]); assert.equal(a.v.length, 0);
  await until(() => b.last('s').p.find(p => p[0] === a.id)[7] & 64);
  pb.x = 45; pb.z = -45; b.v.length = 0; a.send(Buffer.from([1, 1, 1])); await wait(120); assert.equal(b.v.length, 0, 'вне радиуса');
  Object.assign(pb, { x: -8, z: 14 }); // лимит голоса
  for (let i = 0; i < 100; i++) a.send(Buffer.alloc(200, 1)); a.send(Buffer.concat([Buffer.from([1]), Buffer.alloc(1300)]));
  await wait(200); assert.ok(b.v.length >= 20 && b.v.length <= 42, 'пакетов ' + b.v.length); assert.ok(b.v.every(v => v.length < 1204));
  for (const g of ['', '{', '[]', 'null', '1', '"x"', '{"t":"in"}', '{"t":"in","q":1e999}', '{"t":"ch","ch":-5}', '{"t":"ch","ch":"__proto__"}', '{"t":"say","i":1.5}', '{"t":"chat","m":{"a":1}}', '{"t":"join"}', '{"t":"__proto__"}', Buffer.alloc(0), Buffer.from([7, 7]), 'x'.repeat(5000)]) b.send(g);
  await wait(100); b.send({ t: 'ping', c: 7 }); await until(() => b.last('pong')?.c === 7);
  const big = await cli(s.port, {}, null); big.send('y'.repeat(20000)); await until(() => big.closed);
  a.ws.close(); await until(() => b.last('ro').ro.length === 1);
  assert.equal((await (await fetch(`http://127.0.0.1:${s.port}/health`)).json()).online, 1);
});
test('бой через сеть, возврат счёта по uid', async t => {
  const s = await up(); t.after(() => s.close());
  const a = await cli(s.port, {}, { uid: 'uid-aaaa-1' }), b = await cli(s.port);
  const pa = s.sim.players.get(a.id), pb = s.sim.players.get(b.id);
  Object.assign(pa, { x: -8, z: 14, prot: 0 }); Object.assign(pb, { x: -8, z: 15.5, prot: 0, hp: 20 });
  for (let i = 0; i < 40 && !pb.d; i++) { a.send({ t: 'in', q: ++a.q, x: 0, z: 0, f: 0, b: BTN.ATK }); await wait(33); }
  await until(() => b.m.some(m => m.t === 'ev' && m.e.some(e => e.e === 'kill' && e.a === a.id && e.v === b.id)));
  a.ws.close(); await until(() => s.sim.players.size === 1);
  const c = await cli(s.port, {}, { uid: 'uid-aaaa-1' }); assert.equal(c.last('hi').ro.find(r => r.id === c.id).k, 1);
});
test('мест нет и лимит на адрес', async t => {
  const s = await up(); t.after(() => s.close());
  const ip = i => ({ headers: { 'x-forwarded-for': `10.0.${i}.1, 1.1.1.1` } });
  for (let i = 0; i < 12; i++) await cli(s.port, ip(0));
  await assert.rejects(cli(s.port, ip(0)));
  for (let i = 0; i < 28; i++) await cli(s.port, ip(1 + i % 5));
  const f = await cli(s.port, ip(77)); assert.ok(f.last('full')); await until(() => f.closed);
});
test('статика: mime, сжатие, etag, кэш, обход каталогов, CORS', async t => {
  const s = await up(); t.after(() => s.close()); const u = `http://127.0.0.1:${s.port}`;
  let r = await fetch(u + '/shared/const.js', { headers: { 'accept-encoding': 'gzip, br' } }); assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /javascript/); assert.equal(r.headers.get('content-encoding'), 'br'); assert.equal(r.headers.get('cache-control'), 'no-cache'); assert.match(await r.text(), /export const TICK/);
  assert.equal((await fetch(u + '/shared/const.js', { headers: { 'if-none-match': r.headers.get('etag') } })).status, 304);
  r = await fetch(u + '/health'); assert.equal(r.headers.get('access-control-allow-origin'), '*'); assert.equal((await r.json()).ok, true);
  assert.equal((await fetch(u + '/shared/const.js', { method: 'POST' })).status, 405);
  const raw = p => new Promise(ok => { const c = net.connect(s.port, '127.0.0.1', () => c.write(`GET ${p} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`)); let d = ''; c.on('data', x => d += x); c.on('close', () => ok(d)); });
  for (const p of ['/../package.json', '/shared/../package.json', '/%2e%2e/package.json', '/shared/%2e%2e%2fserver/server.js', '/..%5cpackage.json', '/shared/..%2f..%2f..%2fetc/passwd', '/%00', '/%zz', '//etc/passwd']) assert.match(await raw(p), /^HTTP\/1.1 40[04]/, p);
});
test('имена и Telegram', async t => {
  assert.equal(cleanName('  Вася\u202E\u0000  Пупкин  '), 'Вася Пупкин'); assert.match(cleanName('\u200B\n'), /^Гость \d+$/); assert.match(cleanName(null), /^Гость/);
  assert.ok(!/^бот /i.test(cleanName('БОТ бот Валера'))); assert.equal(cleanName('Ботаник'), 'Ботаник'); assert.ok(Array.from(cleanName('😀'.repeat(50))).length <= 18);
  assert.equal(cleanName('а'.repeat(18), new Set(['а'.repeat(18)])).length, 18);
  const T = '123:abc', d = sign(T, { id: 5, first_name: 'Тёма' });
  assert.equal(checkTg(d, T).id, 5); assert.equal(checkTg(d, 'x'), null); assert.equal(checkTg(d.replace('%22id%22%3A5', '%22id%22%3A6'), T), null); assert.equal(checkTg(sign(T, { id: 5 }, 1000), T), null); assert.equal(checkTg('', T), null); assert.equal(checkTg(d, ''), null);
  const s = await up({ token: T }); t.after(() => s.close());
  const a = await cli(s.port, {}, { name: 'врун', tg: d }), b = await cli(s.port, {}, { name: 'гость', tg: 'hash=00' });
  const ro = b.last('hi').ro; assert.deepEqual([ro[0].n, ro[0].v, ro[1].n, ro[1].v], ['Тёма', 1, 'гость', undefined]); a.ws.close();
});
test('нагрузка: 40 игроков по сети', async t => {
  const s = await up(); t.after(() => s.close()); const cs = [];
  for (let i = 0; i < 40; i++) cs.push(await cli(s.port, { headers: { 'x-forwarded-for': '9.9.9.' + (i % 5) } }, { name: 'н' + i, ch: i % 24 }));
  s.stats.ticks = s.stats.ms = s.stats.max = 0; const n0 = cs[0].m.filter(m => m.t === 's').length, t0 = Date.now();
  for (let i = 0; Date.now() - t0 < 4000; i++) {
    for (const [j, c] of cs.entries()) { const a = i / 30 + j; c.send({ t: 'in', q: ++c.q, x: Math.sin(a), z: Math.cos(a), f: a % 6, b: (i + j) % 3 ? BTN.ATK : i % 50 === j ? BTN.SKILL : BTN.THROW }); if (j < 10) c.send(Buffer.alloc(80, 1)); }
    await wait(Math.max(0, t0 + (i + 1) * 33.3 - Date.now()));
  }
  const ms = s.stats.ms / s.stats.ticks, sn = cs[0].m.filter(m => m.t === 's').length - n0;
  console.log(`сеть, 40 игроков: тик ${ms.toFixed(2)} мс, худший ${s.stats.max.toFixed(1)} мс, снимков ${sn} за 4 с, снимок ${JSON.stringify(cs[0].last('s')).length} байт`);
  assert.ok(ms < 3, ms + ' мс'); assert.ok(sn > 45); assert.ok(cs.every(c => !c.closed));
});
test('SIGTERM завершает процесс', async () => {
  const p = spawn(process.execPath, [fileURLToPath(new URL('../server/server.js', import.meta.url))], { env: { ...process.env, PORT: '18431' } });
  await new Promise(r => p.stdout.once('data', r)); const c = await cli(18431);
  assert.ok(c.last('hi').ro.length === 6, 'боты добраны');
  p.kill('SIGTERM'); assert.equal(await new Promise(r => p.on('exit', r)), 0); await until(() => c.closed);
});
