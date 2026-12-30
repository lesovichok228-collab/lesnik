// Локальный запуск: сервер на этом компьютере и, по желанию, временная https-ссылка для друзей и Telegram.
import { spawn } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { startServer } from './server/server.js';
import { openLink, providers } from './link.mjs';

const win = process.platform === 'win32', LINK = fileURLToPath(new URL('./ССЫЛКА.txt', import.meta.url));
const save = t => { try { writeFileSync(LINK, '\ufeff' + t + '\r\n'); } catch {} };
const LOG = fileURLToPath(new URL('./журнал.txt', import.meta.url));
const log = t => { try { appendFileSync(LOG, new Date().toISOString().slice(11, 19) + ' ' + t + '\n'); } catch {} };
let port = +process.env.PORT || 8080, ok = false;
for (let i = 0; i < 10 && !ok; i++) {
  try { await startServer({ port, token: process.env.BOT_TOKEN || '', quiet: true }); ok = true; }
  catch (e) { if (e.code !== 'EADDRINUSE') throw e; port++; }
}
if (!ok) { console.log('Не нашёл свободный порт. Закройте старые окна игры и запустите снова.'); process.exit(1); }
const local = 'http://localhost:' + port;
console.log('\n  ПОШЛА ВОЗНЯ: игра запущена. Не закрывайте это окно, пока играете.\n\n  На этом компьютере:  ' + local);
for (const a of Object.values(networkInterfaces()).flat()) if (a && a.family === 'IPv4' && !a.internal && /^(192\.168|10\.)/.test(a.address)) console.log('  В домашнем Wi-Fi:    http://' + a.address + ':' + port + '  (без голоса)');
if (win) spawn('cmd', ['/c', 'start', '', local], { stdio: 'ignore' });

const rl = createInterface({ input: process.stdin, output: process.stdout });
const a = await rl.question('\n  Нужна ссылка через интернет для друзей и Telegram?\n  Её сделает бесплатный сервис Cloudflare или localhost.run, по ней игру откроет любой, у кого она есть.\n  Напишите 1 и нажмите Enter, если нужна. Просто Enter: только локально. ').catch(() => '');
rl.close();
if (a.trim() === '1') {
  try { writeFileSync(LOG, '\ufeff'); } catch {}
  log(`${process.platform} node ${process.version}`);
  console.log('\n  Делаю ссылку и проверяю, что она открывается. Это до двух минут.');
  save('Ссылка ещё готовится');
  await openLink(providers(local), {
    log,
    say: t => { console.log('  ' + t); log(t); },
    up: (url, n) => {
      save(url); log('ГОТОВО ' + n + ' ' + url);
      console.log('\n  ССЫЛКА ДЛЯ ДРУЗЕЙ:  ' + url + '\n  Проверена, открывается. Лежит и в файле ССЫЛКА.txt. Работает, пока открыто это окно.\n');
    },
    down: () => { save('Ссылка пропала, делаю новую'); console.log('\n  Ссылка пропала, делаю новую...'); },
  });
  save('Ссылки сейчас нет');
  console.log('\n  Ссылка не получилась. На этом компьютере и в домашнем Wi-Fi игра работает.\n  Подробности в файле журнал.txt.');
} else console.log('\n  Хорошо, играем локально.');
