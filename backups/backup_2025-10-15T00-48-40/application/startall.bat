@echo off
echo Stopping any running servers...
taskkill /F /IM node.exe /T >nul 2>&1
timeout /t 5 /nobreak >nul
echo Starting TMS Mobli Servers...

REM Start Web Server with WebSocket support in background
start "TMS Web Server" /B node web_server.js

echo Web Server started on https://localhost:5889
echo WebSocket Server started on ws://localhost:5887 (real-time updates)

REM Start Mobile Server in foreground to show logs
echo Starting Mobile Server on https://localhost:5888
start https://localhost:5888
node mobile_server.js
