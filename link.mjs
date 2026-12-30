// Временная https-ссылка. Пробует сервисы по очереди и отдаёт адрес, только когда игра по нему действительно открылась.
import { spawn } from 'node:child_process';
const wait = ms => new Promise(r => setTimeout(r, ms)), win = process.platform === 'win32';

export const providers = local => [
  { n: 'Cloudflare', cmd: `npx --yes cloudflared tunnel --no-autoupdate --protocol http2 --url ${local}`, re: /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/g },
  { n: 'localhost.run', cmd: `ssh -T -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30 -o ExitOnForwardFailure=yes -R 80:127.0.0.1:${new URL(local).port} nokey@localhost.run`, re: /https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.lhr\.life/g },
];
// останавливаем только то, что сами запустили
const kill = p => { if (p.exitCode != null) return; if (win) spawn('taskkill', ['/T', '/F', '/PID', String(p.pid)], { stdio: 'ignore' }); else try { process.kill(-p.pid); } catch {} };

export async function alive(url, log = () => {}) {
  try {
    const r = await fetch(url + '/health', { signal: AbortSignal.timeout(8000), cache: 'no-store' }), t = await r.text();
    if (r.ok && /"ok":true/.test(t)) return true;
    log(`проверка ${url}: ответ ${r.status}`);
  } catch (e) { log(`проверка ${url}: ${(e.cause && (e.cause.code || e.cause.message)) || e.message}`); }
  return false;
}
// Держит ссылку, пока сервис жив. up(url) вызывается для каждого проверенного адреса.
async function run(pr, up, log, { first = 8000, step = 6000, tries = 10, start = 90000 } = {}) {
  const p = spawn(pr.cmd, { shell: true, detached: !win, stdio: ['ignore', 'pipe', 'pipe'] });
  let buf = '', done = false, worked = false, bad = 0, url = '';
  const read = d => { const s = d.toString(); buf = (buf + s).slice(-20000); log(s.trimEnd()); };
  p.stdout.on('data', read); p.stderr.on('data', read);
  p.on('close', c => { done = true; log(`${pr.n}: программа закрылась, код ${c}`); });
  p.on('error', e => { done = true; log(`${pr.n}: ${e.message}`); });
  const last = () => (buf.match(pr.re) || []).pop() || '', t0 = Date.now();
  while (!done) {
    const u = last();
    if (!u) { if (Date.now() - t0 > start) { log(`${pr.n}: адрес не выдан`); break; } await wait(300); continue; }
    if (u !== url) { url = u; bad = 0; await wait(first); } // не спешим: ранний запрос запомнит «адреса нет»
    if (await alive(url, log)) { bad = 0; if (worked !== url) { worked = url; up(url, pr.n); } await wait(step * 5); }
    else if (++bad >= tries) { log(`${pr.n}: адрес ${url} не открывается`); break; }
    else await wait(step);
  }
  kill(p);
  return !!worked;
}
export async function openLink(list, { up, down, say, log = () => {}, opt } = {}) {
  let from = 0;
  for (let round = 0; round < 3; round++) {
    for (let i = from; i < list.length; i++) {
      say(`Пробую через ${list[i].n}...`);
      if (await run(list[i], up, log, opt)) { down(); from = i; round = -1; i--; await wait(opt?.pause ?? 3000); }
      else say(`Через ${list[i].n} не вышло.`);
    }
    from = 0;
    if (round < 0) continue;
    if (round >= 1) break;
  }
  return false;
}
