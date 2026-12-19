#!/usr/bin/env bash
set -euo pipefail

# FM-1 TR-6S Studio — Installer for macOS / Linux / WSL / Git Bash

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

MODE="menu"
if [[ "${1:-}" == "--start" ]]; then
  MODE="start"
elif [[ "${1:-}" == "--build" ]]; then
  MODE="build"
elif [[ "${1:-}" == "--firmware" ]]; then
  MODE="firmware"
elif [[ "${1:-}" == "--install-only" ]]; then
  MODE="install"
elif [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
  cat <<'EOF'
FM-1 TR-6S Studio Installer

Usage:
  ./install.sh                Interactive menu
  ./install.sh --start        Install dependencies and start at http://localhost:3000
  ./install.sh --build        Install dependencies and build production bundle (dist/)
  ./install.sh --firmware     Set up m-vave/fm1_open and compile a firmware folder (fm1_tr6s/)
  ./install.sh --install-only Install npm dependencies only
  ./install.sh --help         Show this help message
EOF
  exit 0
fi

print_header() {
  echo "=========================================="
  echo "  FM-1 TR-6S Studio — Installer"
  echo "=========================================="
}

check_node() {
  if ! command -v node >/dev/null 2>&1; then
    echo "ERROR: Node.js not found. Please install Node.js 18 or newer from https://nodejs.org/"
    exit 1
  fi
  if ! command -v npm >/dev/null 2>&1; then
    echo "ERROR: npm not found. Please install Node.js (including npm) from https://nodejs.org/"
    exit 1
  fi

  local node_major
  node_major="$(node -p "process.versions.node.split('.')[0]")"
  if [[ "$node_major" -lt 18 ]]; then
    echo "ERROR: Node.js $(node -v) is too old. Please install Node.js 18 or newer."
    exit 1
  fi
  echo "OK: Found Node.js $(node -v) and npm $(npm -v)."
}

install_deps() {
  echo ""
  echo "Installing dependencies..."
  if [[ -f "package-lock.json" ]]; then
    npm ci
  else
    npm install
  fi
  echo "OK: Dependencies installed."
}

run_firmware_setup() {
  echo ""
  echo "--- M-VAVE FM-1 Firmware Build ---"
  read -r -p "Path to extracted firmware folder [./fm1_tr6s]: " FW_DIR
  FW_DIR="${FW_DIR:-./fm1_tr6s}"

  if [[ ! -d "$FW_DIR" ]]; then
    echo "ERROR: Folder '$FW_DIR' does not exist."
    echo "Download the firmware ZIP from the browser app ('Download Firmware') and extract it first."
    exit 1
  fi

  if [[ -f "$FW_DIR/install_firmware.sh" ]]; then
    chmod +x "$FW_DIR/install_firmware.sh"
    "$FW_DIR/install_firmware.sh"
    return
  fi

  if ! command -v git >/dev/null 2>&1; then
    echo "ERROR: git not found. Please install git to clone m-vave/fm1_open."
    exit 1
  fi

  local SDK_ROOT="${FM1_OPEN_DIR:-$SCRIPT_DIR/fm1_open}"
  if [[ ! -d "$SDK_ROOT" ]]; then
    echo "Cloning official SDK into $SDK_ROOT..."
    git clone https://github.com/m-vave/fm1_open.git "$SDK_ROOT"
  else
    echo "OK: Found existing SDK at $SDK_ROOT"
  fi

  mkdir -p "$SDK_ROOT/reference/tr6s"
  cp -f "$FW_DIR"/*.c "$FW_DIR"/*.h "$SDK_ROOT/reference/tr6s/"
  echo "OK: Copied TR-6S reference C source files to $SDK_ROOT/reference/tr6s/"
  echo "    (m-vave/fm1_open/app/ was left untouched for safety.)"
  echo ""
  echo "IMPORTANT: Building a real FM1_OFFICIAL_OPEN.fwsc firmware package requires"
  echo "Windows x64 + PowerShell + JieLi Windows toolchain 2.5.3 (C:\\JL\\pi32):"
  echo "  https://jl-update.oss-cn-shenzhen.aliyuncs.com/2.5.3.exe"
  echo ""
  echo "Run on Windows (PowerShell):"
  echo "  ./sdk/Build.ps1 -FirmwareOnly -Toolchain 'C:\\JL\\pi32'"
  echo ""
  echo "Output firmware package: build/dx7/generated/FM1_OFFICIAL_OPEN.fwsc"
  echo "Always back up your factory presets first, then flash via:"
  echo "  https://open.m-vave.com/fm1-workbench"
}

print_header

if [[ "$MODE" == "firmware" ]]; then
  run_firmware_setup
  exit 0
fi

check_node
install_deps

if [[ "$MODE" == "menu" ]]; then
  echo ""
  echo "What would you like to do?"
  echo "  1) Start browser emulator (http://localhost:3000)"
  echo "  2) Build production bundle (dist/)"
  echo "  3) Compile a downloaded firmware folder (m-vave/fm1_open)"
  echo "  4) Exit"
  read -r -p "Choice [1]: " CHOICE
  CHOICE="${CHOICE:-1}"
  case "$CHOICE" in
    1) MODE="start" ;;
    2) MODE="build" ;;
    3) MODE="firmware" ;;
    4) MODE="install" ;;
    *) echo "Invalid choice."; exit 1 ;;
  esac
fi

case "$MODE" in
  start)
    echo ""
    echo "Starting FM-1 TR-6S Studio at http://localhost:3000 ..."
    npm run dev
    ;;
  build)
    echo ""
    echo "Running type-check and building production bundle..."
    npm run lint
    npm run build
    echo "OK: Production build ready in ./dist"
    ;;
  firmware)
    run_firmware_setup
    ;;
  install)
    echo "Done. Start later with: npm run dev"
    ;;
esac
