// Открывает одно SSH-соединение, запускает server-run.sh и держит игру, пока открыто это окно.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { alive } from './link.mjs';
const f = n => new URL('./' + n, import.meta.url), IP = process.argv[2];
if (!/^\d+\.\d+\.\d+\.\d+$/.test(IP || '')) { console.log('Не указан адрес сервера.'); process.exit(1); }
const put = t => { try { writeFileSync(f('ССЫЛКА.txt'), '\ufeff' + t + '\r\n'); } catch {} }, log = t => { try { appendFileSync(f('журнал-сервер.txt'), t + '\n'); } catch {} };
try { writeFileSync(f('журнал-сервер.txt'), '\ufeff'); } catch {}
put('Ссылка ещё готовится');
let user = process.env.SSH_USER;
if (!user) { const rl = createInterface({ input: process.stdin, output: process.stdout }); user = (await rl.question('  Логин на сервере (просто Enter = root): ')).trim() || 'root'; rl.close(); }
if (!/^[a-z_][a-z0-9_.-]*$/i.test(user)) { console.log('Странный логин.'); process.exit(1); }
console.log('\n  Сейчас спросит пароль от сервера. Он не виден при вводе и никуда не сохраняется.\n');
const [cmd, ...args] = process.env.TEST_CMD ? process.env.TEST_CMD.split(' ') : ['ssh', '-T', '-o', 'StrictHostKeyChecking=accept-new', '-o', 'ConnectTimeout=20', '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=3', `${user}@${IP}`, 'bash -s'];
const p = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'inherit'] });
p.stdin.on('error', () => {});
p.stdin.write(readFileSync(f('server-run.sh'), 'utf8').replace(/\r/g, '') + `\nmain ${IP}\nexit\n`);
let beat, clean = false, up = false, rest = '';
const stop = () => { clearInterval(beat); try { p.stdin.write('stop\n'); p.stdin.end(); } catch {} };
p.stdout.setEncoding('utf8');
p.stdout.on('data', d => {
  const L = (rest + d).split('\n'); rest = L.pop();
  for (const l of L) {
    log(l);
    if (l.startsWith('@URL ')) {
      const u = l.slice(5).trim(); up = true; put(u);
      beat = setInterval(() => p.stdin.write('ping\n'), 5000); p.stdin.write('ping\n');
      console.log('\n  ССЫЛКА ДЛЯ ДРУЗЕЙ:  ' + u + '\n  Лежит и в файле ССЫЛКА.txt.\n\n  Не закрывайте окно, пока играете.\n  Закончили: нажмите Enter, и с сервера всё удалится.\n');
      if (!process.env.TEST_CMD) alive(u, log).then(k => { log('снаружи: ' + (k ? 'открывается' : 'НЕ открывается')); console.log(k ? '  Проверил отсюда: открывается.' : '  Отсюда адрес пока не открывается. Напишите об этом в чат.'); });
      createInterface({ input: process.stdin }).on('line', () => { console.log('  Выключаю и убираю за собой...'); stop(); });
    } else if (l === '@CLEAN') { clean = true; console.log('  Временные файлы с сервера удалены.'); }
    else if (l.startsWith('@STAT ')) process.stdout.write('\r  ' + l.slice(6) + '      ');
    else console.log('  ' + l);
  }
});
process.on('SIGINT', stop);
p.on('error', e => { console.log('  Не нашёл программу ssh: ' + e.message); process.exit(1); });
p.on('close', c => {
  clearInterval(beat); put('Ссылки сейчас нет'); log('код ' + c);
  console.log(clean ? (up ? '\n  Готово, можно закрыть окно.' : '\n  Игра не запущена, на сервере ничего не осталось. Причина выше.') : up ? '\n  Связь оборвалась. Сервер сам всё выключит и удалит примерно через минуту.' : '\n  Не удалось: проверьте логин, пароль и интернет.');
  process.exit(0);
});
