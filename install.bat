@echo off
setlocal enabledelayedexpansion

REM FM-1 TR-6S Studio - Windows Installer

cd /d "%~dp0"

echo ==========================================
echo   FM-1 TR-6S Studio - Windows Installer
echo ==========================================
echo.

REM Allow jumping straight to firmware setup without requiring Node.js
if /I "%~1"=="--firmware" goto :firmware

REM Check PATH first, then common Windows Node.js install locations
where node >nul 2>&1
if errorlevel 1 (
  if exist "%ProgramFiles%\nodejs\node.exe" (
    set "PATH=%ProgramFiles%\nodejs;%PATH%"
  ) else if exist "%ProgramFiles(x86)%\nodejs\node.exe" (
    set "PATH=%ProgramFiles(x86)%\nodejs;%PATH%"
  ) else if exist "%LocalAppData%\Programs\nodejs\node.exe" (
    set "PATH=%LocalAppData%\Programs\nodejs;%PATH%"
  )
)

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js 18 or newer was not found on your PATH.
  echo.
  echo Choose an option:
  echo   1^) Install Node.js LTS automatically ^(via winget^)
  echo   2^) Skip Node.js and run FM-1 firmware setup ^(m-vave/fm1_open^)
  echo   3^) Exit and install manually from https://nodejs.org/
  echo.
  set /p NODE_CHOICE="Choice [1]: "
  if "!NODE_CHOICE!"=="" set NODE_CHOICE=1

  if "!NODE_CHOICE!"=="2" goto :firmware
  if "!NODE_CHOICE!"=="3" (
    echo Please install Node.js LTS from https://nodejs.org/ and run install.bat again.
    pause
    exit /b 1
  )

  where winget >nul 2>&1
  if errorlevel 1 (
    echo ERROR: winget is not available on this Windows system.
    echo Please install Node.js LTS manually from https://nodejs.org/
    pause
    exit /b 1
  )

  echo.
  echo Installing Node.js LTS via winget...
  winget install --id OpenJS.NodeJS.LTS --exact --accept-package-agreements --accept-source-agreements
  if errorlevel 1 (
    echo ERROR: Node.js installation failed. Please install it from https://nodejs.org/
    pause
    exit /b 1
  )

  if exist "%ProgramFiles%\nodejs\node.exe" (
    set "PATH=%ProgramFiles%\nodejs;%PATH%"
  )
  where node >nul 2>&1
  if errorlevel 1 (
    echo.
    echo Node.js was installed. Please close this window and double-click install.bat again
    echo so Windows refreshes your PATH.
    pause
    exit /b 0
  )
)

where npm >nul 2>&1
if errorlevel 1 (
  echo ERROR: npm not found.
  echo Please install Node.js ^(including npm^) from https://nodejs.org/
  pause
  exit /b 1
)

for /f "delims=." %%v in ('node -p "process.versions.node.split('.')[0]"') do set NODE_MAJOR=%%v
if !NODE_MAJOR! LSS 18 (
  echo ERROR: Node.js is too old ^(found v!NODE_MAJOR!^). Please install Node.js 18 or newer from https://nodejs.org/
  pause
  exit /b 1
)

echo OK: Found Node.js and npm.
echo.
echo Installing dependencies...
if exist "package-lock.json" (
  call npm ci --no-audit --no-fund
  if errorlevel 1 (
    echo.
    echo NOTE: npm ci reported a lockfile mismatch. Falling back to npm install...
    call npm install --no-audit --no-fund
  )
) else (
  call npm install --no-audit --no-fund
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
echo   3^) Setup FM-1 firmware folder ^(m-vave/fm1_open^)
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

if "%CHOICE%"=="3" goto :firmware

if "%CHOICE%"=="4" (
  echo Done. Start later with: npm run dev
  goto :end
)

echo Invalid choice.
pause
exit /b 1

:firmware
echo.
set /p FW_DIR="Path to extracted firmware folder [.\fm1_tr6s]: "
if "!FW_DIR!"=="" set FW_DIR=.\fm1_tr6s
if not exist "!FW_DIR!" (
  echo ERROR: Folder "!FW_DIR!" does not exist.
  echo Download the firmware ZIP from the browser app first and extract it.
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

:fail
echo ERROR: Build or TypeScript check failed.
pause
exit /b 1

:end
endlocal
