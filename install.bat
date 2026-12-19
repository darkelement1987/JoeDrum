@echo off
setlocal enabledelayedexpansion

REM FM-1 TR-6S Studio — Windows Installer

cd /d "%~dp0"

echo ==========================================
echo   FM-1 TR-6S Studio — Windows Installer
echo ==========================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo ERROR: Node.js not found.
  echo Please install Node.js 18 or newer from https://nodejs.org/
  pause
  exit /b 1
)

where npm >nul 2>&1
if errorlevel 1 (
  echo ERROR: npm not found.
  echo Please install Node.js ^(including npm^) from https://nodejs.org/
  pause
  exit /b 1
)

for /f "delims=." %%v in ('node -p "process.versions.node.split('.')[0]"') do set NODE_MAJOR=%%v
if %NODE_MAJOR% LSS 18 (
  echo ERROR: Node.js is too old. Please install Node.js 18 or newer from https://nodejs.org/
  pause
  exit /b 1
)

echo OK: Found Node.js and npm.
echo.
echo Installing dependencies...
if exist "package-lock.json" (
  call npm ci
) else (
  call npm install
)
if errorlevel 1 (
  echo ERROR: npm install failed.
  pause
  exit /b 1
)

echo.
echo What would you like to do?
echo   1^) Start browser emulator ^(http://localhost:3000^)
echo   2^) Build production bundle ^(dist\^)
echo   3^) Compile a downloaded firmware folder ^(m-vave/fm1_open^)
echo   4^) Exit
echo.
set /p CHOICE="Choice [1]: "
if "%CHOICE%"=="" set CHOICE=1

if "%CHOICE%"=="1" (
  echo.
  echo Starting FM-1 TR-6S Studio at http://localhost:3000 ...
  call npm run dev
  goto :end
)

if "%CHOICE%"=="2" (
  echo.
  call npm run lint
  if errorlevel 1 goto :fail
  call npm run build
  if errorlevel 1 goto :fail
  echo OK: Production build ready in .\dist
  pause
  goto :end
)

if "%CHOICE%"=="3" (
  echo.
  set /p FW_DIR="Path to extracted firmware folder [.\fm1_tr6s]: "
  if "!FW_DIR!"=="" set FW_DIR=.\fm1_tr6s
  if not exist "!FW_DIR!" (
    echo ERROR: Folder "!FW_DIR!" does not exist. Download the firmware ZIP from the app first.
    pause
    exit /b 1
  )
  if exist "!FW_DIR!\install_firmware.bat" (
    call "!FW_DIR!\install_firmware.bat"
    goto :end
  )
  echo Please run install_firmware.bat ^(or install_firmware.ps1 in PowerShell^) from the extracted firmware ZIP.
  pause
  goto :end
)

if "%CHOICE%"=="4" (
  echo Done. Start later with: npm run dev
  goto :end
)

echo Invalid choice.
pause
exit /b 1

:fail
echo ERROR: Build or TypeScript check failed.
pause
exit /b 1

:end
endlocal
