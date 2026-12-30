import test from 'node:test';
import assert from 'node:assert';
import { openLink, providers } from '../link.mjs';
import { startServer } from '../server/server.js';
test('ссылка: нерабочий сервис пропускается, рабочий проверяется, обрыв даёт новую', { timeout: 20000 }, async () => {
  await startServer({ port: 18234, quiet: true });
  const re = /http:\/\/localhost:\d+/g, ups = [], says = []; let downs = 0;
  const fake = (port, life) => ({ n: 'п' + port, re, cmd: `node -e "console.log('http://localhost:${port}');setTimeout(()=>{},${life})"` });
  const opt = { first: 50, step: 60, tries: 3, start: 3000, pause: 20 };
  await new Promise(res => openLink([fake(18999, 60000), fake(18234, 900)], { opt, say: t => says.push(t), up: u => ups.push(u), down: () => { if (++downs === 2) res(); } }));
  assert.ok(says.some(t => /п18999 не вышло/.test(t)));
  assert.deepEqual(ups.slice(0, 2), ['http://localhost:18234', 'http://localhost:18234']);
  assert.match(providers('http://localhost:8081')[1].cmd, /80:127\.0\.0\.1:8081 /);
  setTimeout(() => process.exit(process.exitCode || 0), 100).unref();
});
test('адреса сервисов узнаются в их настоящем выводе', () => {
  const [cf, lr] = providers('http://localhost:8080');
  assert.deepEqual('ef04793b6d73de.app.lhr.life tunneled with tls termination, https://ef04793b6d73de.app.lhr.life\n docs https://localhost.run/docs/'.match(lr.re), ['https://ef04793b6d73de.app.lhr.life']);
  assert.deepEqual('https://abc12.lhr.life'.match(lr.re), ['https://abc12.lhr.life']);
  assert.deepEqual('INF |  https://racial-kent-wit-encourage.trycloudflare.com   |'.match(cf.re), ['https://racial-kent-wit-encourage.trycloudflare.com']);
});
