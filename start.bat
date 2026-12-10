@echo off
REM Windows: double-click to start, then open http://localhost:4817
cd /d "%~dp0"
start "" http://localhost:4817
node App\server.mjs
