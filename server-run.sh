# Игра на сервере на один вечер. Всё лежит в одной временной папке и удаляется при закрытии окна.
# Чужие программы, порты, файрвол и настройки не трогает. Не влезает: ничего не запускает.
main() {
set -u; export LC_ALL=C
IP="$1"; DOMAIN="${DOMAIN:-${IP//./-}.sslip.io}"; TLS="${TLS:-}"; BASE="${BASE:-/opt}"; UNIT=lesnik-online; D=""; MODE=""; GP=""
say() { echo "$*"; }
stop() {
  trap - EXIT; trap '' HUP PIPE TERM INT
  [ "$MODE" = systemd ] && systemctl stop $UNIT >/dev/null 2>&1
  [ -n "$GP" ] && { kill -TERM -- -"$GP" 2>/dev/null; sleep 1; kill -KILL -- -"$GP" 2>/dev/null; }
  case "$D" in "$BASE"/lesnik-tmp.??????) rm -rf -- "$D";; esac
  echo "@CLEAN" 2>/dev/null
}
die() { say "СТОП: $*"; exit 1; }
trap stop EXIT; trap 'exit 1' HUP PIPE TERM INT
# ---------- проверка
[ "$(id -u)" = 0 ] || die "нужен вход под root: иначе не получится ограничить память и процессор."
MEM=$(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo); DISK=$(df -Pm "$BASE" | awk 'NR==2{print $4}'); CORES=$(nproc); LOAD=$(cut -d' ' -f1 /proc/loadavg)
say "Сервер: свободно памяти $MEM МБ, диска $DISK МБ, ядер $CORES, нагрузка $LOAD"
[ "$MEM" -ge "${NEED_MEM:-300}" ] || die "мало свободной памяти, игра может помешать вашему боту. Ничего не запускаю."
[ "$DISK" -ge 500 ] || die "мало места на диске. Ничего не запускаю."
awk -v l="$LOAD" -v c="$CORES" 'BEGIN{exit !(l < c*0.8)}' || die "процессор уже занят (нагрузка $LOAD на $CORES ядер). Ничего не запускаю."
command -v curl >/dev/null || die "на сервере нет curl."
SD=0; [ -d /run/systemd/system ] && command -v systemd-run >/dev/null && SD=1
[ $SD = 1 ] || [ "${ALLOW_NOSD:-}" = 1 ] || die "нет systemd, не могу ограничить память и процессор."
[ $SD = 1 ] && systemctl is-active -q $UNIT && die "игра уже запущена из другого окна."
busy() { cat /proc/net/tcp /proc/net/tcp6 2>/dev/null | awk '$4=="0A"{print $2}' | grep -qi ":$(printf %04X "$1")\$"; }
P80=0; P443=0; busy 80 || P80=1; busy 443 || P443=1
GAME=18080; while busy $GAME; do GAME=$((GAME+1)); done
SPORT=""
if [ $P443 = 1 ]; then SPORT=443; elif [ $P80 = 1 ]; then for p in 8443 2053 2083 2096; do busy $p || { SPORT=$p; break; }; done; fi
if [ -n "$SPORT" ]; then say "Порты: беру свободные $SPORT$([ $P80 = 1 ] && echo ' и 80')"; else say "Порты 80 и 443 заняты вашими программами, их не трогаю."; fi
case "$(uname -m)" in
  x86_64) A=x64; CA=amd64; NS=bd960f941dc8bede095da8f8fc9c90cb714e80bf01ac4c04a0d3218c3039360cdf92eba862adda948e358ea7403233976d3a7551ce262ed914e1824579590a23; CS=0e85544340290a16ce4bfb76fe7d65e9de1bf3a6e67f5ccfff30b30d27ea4c73e078077b7bf3e58ae60b6b12e44327705287059c775bca5782e8ee85ea7edd75;;
  aarch64) A=arm64; CA=arm64; NS=f909eb171c3d051d7fb9c66a633d2f0e1813277b701ba342d30df3cce55175e26f486804d3db7e1564734f3d8844bd9e354918c76d96168036f032aa7bd98b1e; CS=9e5e76d7888542924de2c25353ae87c5f77e2a22c5b1198633cae13688922282e05383d142599205c88d8d80eee5e967d291214d7abce4835329a191b20dd6e0;;
  *) die "незнакомый процессор $(uname -m).";;
esac
# ---------- файлы: только во временную папку, с проверкой контрольных сумм
mkdir -p "$BASE"; D=$(mktemp -d "$BASE/lesnik-tmp.XXXXXX") || die "не создать временную папку."
chmod 755 "$D"; mkdir "$D/data" "$D/bin" "$D/game"; chmod 1777 "$D/data"
say "Скачиваю во временную папку $D (потом удалится)..."
get() { nice -n 19 curl -fsSL --retry 3 --max-time 240 --limit-rate 4M -o "$2" "$1" || die "не скачалось: $1"; }
hex() { sha512sum "$1" | cut -d' ' -f1; }
get "https://registry.npmjs.org/node-linux-$A/-/node-linux-$A-22.24.0.tgz" "$D/n.tgz"
[ "$(hex "$D/n.tgz")" = "$NS" ] || die "файл Node повреждён."
nice -n 19 tar xzf "$D/n.tgz" -C "$D/bin" --strip-components=2 package/bin/node || die "не распаковался Node."; rm "$D/n.tgz"
get "https://registry.npmjs.org/ws/-/ws-8.23.4.tgz" "$D/w.tgz"
[ "$(hex "$D/w.tgz")" = "7c2bc15bde74b023d0771b7d867c4cbc135f12ea155feca85f8ec07c557596b3641f65156b9d5e93d338e0c6cd62a27cc8be9a901dc935dcd26068de0efdc333" ] || die "файл ws повреждён."
get "https://codeload.github.com/lesovichok228-collab/lesnik/tar.gz/refs/heads/online" "$D/g.tgz"
nice -n 19 tar xzf "$D/g.tgz" -C "$D/game" --strip-components=1 || die "не распаковалась игра."
mkdir -p "$D/game/node_modules/ws"; tar xzf "$D/w.tgz" -C "$D/game/node_modules/ws" --strip-components=1; rm "$D/g.tgz" "$D/w.tgz"
if [ -n "$SPORT" ]; then
  get "https://github.com/caddyserver/caddy/releases/download/v2.11.9/caddy_2.11.9_linux_$CA.tar.gz" "$D/c.tgz"
  [ "$(hex "$D/c.tgz")" = "$CS" ] || die "файл Caddy повреждён."
  nice -n 19 tar xzf "$D/c.tgz" -C "$D/bin" caddy; rm "$D/c.tgz"
  { echo "{"; echo " admin off"; echo " persist_config off"; echo " skip_install_trust"; echo " https_port $SPORT"; [ $P80 = 1 ] || echo " auto_https disable_redirects"; echo "}"
    echo "https://$DOMAIN:$SPORT {"; [ -n "$TLS" ] && echo " tls $TLS"; echo " reverse_proxy 127.0.0.1:$GAME"; echo "}"; } > "$D/Caddyfile"
fi
HOSTB=127.0.0.1; [ -n "$SPORT" ] || HOSTB=0.0.0.0
cat > "$D/run.sh" <<R
cd "$D/game"; export HOME="$D/data" XDG_DATA_HOME="$D/data" XDG_CONFIG_HOME="$D/data" NODE_ENV=production GOMEMLIMIT=60MiB
PORT=$GAME HOST=$HOSTB "$D/bin/node" --max-old-space-size=96 server/server.js & a=\$!
b=\$a; [ -f "$D/Caddyfile" ] && { "$D/bin/caddy" run --config "$D/Caddyfile" --adapter caddyfile & b=\$!; }
trap 'kill \$a \$b 2>/dev/null; wait' TERM INT
wait -n; kill \$a \$b 2>/dev/null; wait
R
chmod -R a+rX "$D/bin" "$D/game" "$D/run.sh"; [ -f "$D/Caddyfile" ] && chmod 644 "$D/Caddyfile"
# ---------- запуск с потолком. Не хватит памяти: первой закроется игра, а не бот
QUOTA=$((CORES > 1 ? 50 : 35))%
if [ $SD = 1 ]; then
  MODE=systemd
  systemd-run --quiet --collect --unit=$UNIT --description="Poshla Voznya (temporary)" \
    -p MemoryMax=260M -p MemorySwapMax=0 -p CPUQuota=$QUOTA -p CPUWeight=20 -p IOWeight=20 -p TasksMax=100 -p OOMScoreAdjust=900 -p RuntimeMaxSec=28800 \
    -p DynamicUser=yes -p ProtectSystem=strict -p ProtectHome=yes -p NoNewPrivileges=yes -p ReadWritePaths="$D/data" \
    -p AmbientCapabilities=CAP_NET_BIND_SERVICE -p CapabilityBoundingSet=CAP_NET_BIND_SERVICE \
    -p StandardOutput=append:"$D/data/log" -p StandardError=append:"$D/data/log" /bin/bash "$D/run.sh" || die "не запустилось."
  alive() { systemctl is-active -q $UNIT; }
else
  MODE=plain; setsid nice -n 15 bash "$D/run.sh" >"$D/data/log" 2>&1 </dev/null & GP=$!
  alive() { kill -0 "$GP" 2>/dev/null; }
fi
fail() { say "--- журнал:"; tail -n 15 "$D/data/log" 2>/dev/null | cut -c1-300; die "$1"; }
for i in $(seq 30); do curl -fs --max-time 3 "http://127.0.0.1:$GAME/health" >/dev/null && break; alive || fail "игра закрылась при запуске."; sleep 1; done
URL=""
if [ -n "$SPORT" ]; then
  say "Игра работает. Получаю https-адрес, это до двух минут..."
  U="https://$DOMAIN"; [ $SPORT = 443 ] || U="$U:$SPORT"
  for i in $(seq 40); do alive || fail "игра закрылась."; curl -fs ${TLS:+-k} --max-time 5 --resolve "$DOMAIN:$SPORT:127.0.0.1" "$U/health" >/dev/null && { URL="$U"; break; }; sleep 3; done
  [ -n "$URL" ] || fail "не удалось получить https-сертификат."
else
  URL="http://$IP:$GAME"; say "Без https: голосового чата не будет, Telegram такой адрес не откроет."
fi
command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q '^Status: active' && say "На сервере включён файрвол ufw. Если адрес не откроется, значит он закрывает порт ${SPORT:-$GAME}. Сам я его не меняю."
say "Потолок игры: 260 МБ памяти, $QUOTA одного ядра."
echo "@URL $URL"
# ---------- живём, пока открыто окно: оно шлёт сигнал каждые 5 с
n=0
while :; do
  if IFS= read -r -t 60 x; then [ "$x" = stop ] && break; else break; fi
  alive || fail "игра закрылась."
  n=$((n+1)); [ $((n % 12)) = 0 ] && echo "@STAT свободно памяти $(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo) МБ, нагрузка $(cut -d' ' -f1 /proc/loadavg), игроков $(curl -s --max-time 3 http://127.0.0.1:$GAME/health | grep -o '"online":[0-9]*' | cut -d: -f2)"
done
exit 0
}
