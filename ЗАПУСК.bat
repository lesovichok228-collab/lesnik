@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Нужен Node.js: поставьте LTS с https://nodejs.org и запустите снова & pause & exit /b)
start "Лесник Онлайн: сервер" cmd /k node server\server.js
timeout /t 2 >nul
start "" http://localhost:8080
echo.
echo Игра открыта на этом компьютере: http://localhost:8080
echo Сейчас появится временная ссылка вида https://....trycloudflare.com для друзей.
echo Она живёт, пока открыты эти два окна.
echo.
npx --yes cloudflared tunnel --url http://localhost:8080
pause
