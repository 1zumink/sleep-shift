#!/bin/bash
# Печатает report/index.html в report/sleep-shift-0417.pdf (сайт должен быть запущен на localhost:8742)
cd "$(dirname "$0")/.." || exit 1
p="$(mktemp -d)"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --user-data-dir="$p" --no-pdf-header-footer --virtual-time-budget=4000 --print-to-pdf="$PWD/report/sleep-shift-0417.pdf" "http://localhost:8742/report/" 2>/dev/null
rm -rf "$p"; ls -la report/sleep-shift-0417.pdf
