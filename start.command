#!/bin/bash
# Двойной клик: запускает сайт и открывает его в браузере. Остановить — закрыть окно или Ctrl-C.
cd "$(dirname "$0")" || exit 1
URL=http://localhost:8742/
if curl -sfI "$URL" >/dev/null; then open "$URL"; echo "Сайт уже запущен: $URL"; exit 0; fi
( for _ in $(seq 20); do curl -sfI "$URL" >/dev/null && { open "$URL"; break; }; sleep 0.3; done ) &
exec python3 -m http.server 8742 --bind 127.0.0.1
