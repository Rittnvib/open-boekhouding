#!/bin/sh
# Linux / macOS terminal: ./start.sh  then open http://localhost:4817
cd "$(dirname "$0")" && exec node App/server.mjs
