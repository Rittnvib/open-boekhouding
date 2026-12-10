#!/bin/bash
# macOS: double-click this file to start the app. It opens in your browser.
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then echo "Node.js is not installed. Get it from https://nodejs.org (version 21 or newer)."; read -r -p "Press Enter to close"; exit 1; fi
if curl -s -o /dev/null http://127.0.0.1:4817/api/ping; then open http://localhost:4817; exit 0; fi
node App/server.mjs &
for i in $(seq 1 30); do sleep 0.3; curl -s -o /dev/null http://127.0.0.1:4817/api/ping && break; done
open http://localhost:4817
wait
