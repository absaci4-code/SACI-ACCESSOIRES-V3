@echo off
setlocal
cd /d "%~dp0"
echo =============================================
echo   SACI ACCESSOIRES V3 - Installation
echo =============================================
node --version
if errorlevel 1 (echo Node.js is not installed or not on PATH.& pause & exit /b 1)
if not exist .env (
  echo.
  echo WARNING: .env was not found.
  echo If you are upgrading an existing SACI database, copy your OLD .env first.
  echo This preserves DATABASE_URL and APP_ENCRYPTION_KEY.
  echo.
  pause
  exit /b 1
)
echo Installing packages...
npm.cmd install --cache D:\npm-cache --no-audit --no-fund
if errorlevel 1 (echo Package installation failed.& pause & exit /b 1)
echo.
echo Installation complete. Next run: npm.cmd run check, npm.cmd test, npm.cmd run migrate
pause
