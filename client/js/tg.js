// Telegram Mini App. Вне Telegram всё безопасно превращается в пустышки.
const BG = '#1c0d3d';
const raw = (() => {
  // данные запуска есть в адресе ещё до загрузки библиотеки, а telegram.org может быть недоступен
  const read = s => new URLSearchParams(String(s || '').replace(/^[#?]/, ''));
  for (const s of [location.hash, location.search]) {
    const p = read(s);
    if (p.has('tgWebAppVersion') || p.has('tgWebAppData')) return { data: p.get('tgWebAppData') || '', plat: p.get('tgWebAppPlatform') || '', v: p.get('tgWebAppVersion') || '6.0' };
  }
  try { // после обновления страницы адрес мог потеряться, библиотека хранит его тут
    const o = JSON.parse(sessionStorage.getItem('__telegram__initParams') || 'null');
    if (o && o.tgWebAppVersion) return { data: o.tgWebAppData || '', plat: o.tgWebAppPlatform || '', v: o.tgWebAppVersion };
  } catch (e) { /* хранилище закрыто */ }
  return null;
})();
const userName = d => {
  try {
    const u = JSON.parse(new URLSearchParams(d).get('user') || 'null');
    return u ? (u.first_name || u.username || '').trim() : '';
  } catch (e) { return ''; }
};
const quiet = f => { try { return f(); } catch (e) { return undefined; } };
let W = null, started = null;
const ver = n => !!W && !!quiet(() => W.isVersionAtLeast(n));

// запасной путь: те же команды клиенту Telegram без библиотеки
function post(type, data) {
  const s = JSON.stringify(data || {});
  quiet(() => {
    if (window.TelegramWebviewProxy) window.TelegramWebviewProxy.postEvent(type, s);
    else if (window.external && 'notify' in window.external) window.external.notify(JSON.stringify({ eventType: type, eventData: data || {} }));
    else if (window.parent !== window) window.parent.postMessage(JSON.stringify({ eventType: type, eventData: data || {} }), 'https://web.telegram.org');
  });
}
function insets() {
  const a = (W && W.safeAreaInset) || {}, c = (W && W.contentSafeAreaInset) || {}, st = document.documentElement.style;
  for (const [v, k] of [['--st', 'top'], ['--sr', 'right'], ['--sb', 'bottom'], ['--sl', 'left']]) {
    const n = (+a[k] || 0) + (+c[k] || 0);
    st.setProperty(v, `max(${n}px, env(safe-area-inset-${k}, 0px))`);
  }
}
function apply(t) {
  W = t;
  tg.app = t;
  quiet(() => t.ready());
  quiet(() => t.expand());
  if (ver('6.1')) quiet(() => (t.setHeaderColor(BG), t.setBackgroundColor(BG)));
  if (ver('7.10')) quiet(() => t.setBottomBarColor(BG));
  if (ver('7.7')) quiet(() => t.disableVerticalSwipes());
  if (t.initData) tg.initData = t.initData;
  tg.name = userName(tg.initData) || tg.name;
  tg.platform = t.platform || tg.platform;
  if (ver('8.0')) {
    for (const n of ['safeAreaChanged', 'contentSafeAreaChanged', 'fullscreenChanged']) quiet(() => t.onEvent(n, () => { insets(); dispatchEvent(new Event('resize')); }));
    if (tg.phone) quiet(() => t.requestFullscreen());
  }
  insets();
}

export const tg = {
  is: !!raw,
  name: raw ? userName(raw.data) : '',
  initData: raw ? raw.data : '',
  platform: raw ? raw.plat : '',
  app: null,
  get phone() { return /^(android|ios)/.test(this.platform); },
  init() {
    if (started) return started;
    if (!tg.is) return (started = Promise.resolve(false));
    const s = document.getElementById('tgjs');
    const have = () => window.Telegram && window.Telegram.WebApp;
    const use = () => { if (have() && !W) apply(have()); };
    started = new Promise(ok => {
      if (have()) { use(); return ok(true); }
      let done = false;
      const end = good => {
        if (good) use();
        if (done) return;
        done = true;
        if (!W) {
          post('web_app_ready');
          post('web_app_expand');
          post('web_app_setup_swipe_behavior', { allow_vertical_swipe: false });
        }
        ok(!!W);
      };
      if (s) {
        s.addEventListener('load', () => end(true)); // может прийти и после ожидания, тогда просто донастроит
        s.addEventListener('error', () => end(false));
      }
      setTimeout(() => end(!!have()), 2500);
    });
    return started;
  },
  // kind: light medium heavy (удары), select (выбор), success error warning
  haptic(kind = 'light') {
    if (ver('6.1') && W.HapticFeedback) {
      quiet(() => {
        const h = W.HapticFeedback;
        if (kind === 'select') h.selectionChanged();
        else if (/success|error|warning/.test(kind)) h.notificationOccurred(kind);
        else h.impactOccurred(/^(light|medium|heavy|rigid|soft)$/.test(kind) ? kind : 'light');
      });
    } else if (!tg.is && navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) {
      quiet(() => navigator.vibrate({ select: 5, light: 10, medium: 18, heavy: 35 }[kind] || 15));
    }
  },
  // ссылка: window.LESNIK_BOT (например https://t.me/бот/игра) или адрес страницы без параметров запуска
  link() { return (window.LESNIK_BOT || location.origin + location.pathname).trim(); },
  // → 'sent' | 'copied' | 'fail'
  async share(text = 'Пошла возня! Залетай, я уже всех толкаю') {
    const url = tg.link();
    if (W) {
      const u = 'https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(text);
      if (quiet(() => (W.openTelegramLink(u), true))) return 'sent';
    }
    if (navigator.share) {
      try { await navigator.share({ title: 'Пошла возня', text, url }); return 'sent'; } catch (e) { if (e && e.name === 'AbortError') return 'sent'; }
    }
    try { await navigator.clipboard.writeText(text + ' ' + url); return 'copied'; } catch (e) { return 'fail'; }
  },
};
