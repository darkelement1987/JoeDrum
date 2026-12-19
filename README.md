# FM-1 TR-6S Studio

A **Roland TR-6S–inspired 6-track drum machine, browser emulator, and C firmware generator** for the **M-VAVE FM-1** (`JieLi AC7911B` / `pi32v2` RISC core with FPU, Cirrus Logic `CS4344` I2S DAC, 1.54" 240×240 TFT display, and 27-key F3–G5 silicone keyboard).

Audition sounds, kits, patterns, and performance fills safely in your browser via Web Audio and Web MIDI, then export the complete **`m-vave/fm1_open`** C source project—including your active kit and patterns—as a `.zip`.

> **Important:** A browser cannot compile a real M-VAVE FM-1 firmware package (**`FM1_OFFICIAL_OPEN.fwsc`**). Building requires **Windows x64**, **PowerShell**, the **JieLi Windows toolchain 2.5.3** (`C:\JL\pi32`), and the official [`m-vave/fm1_open`](https://github.com/m-vave/fm1_open) SDK (`sdk/Build.ps1`). The exported `.zip` therefore ships clean C99 reference modules plus accurate SDK setup scripts—never a fake binary.

---

## Features

- **1-to-1 M-VAVE FM-1 hardware layout** — exact knob, 2×6 button grid, and 27-key keyboard layout (`F3–G5`: 16 white step keys + 11 black function keys), with no desktop-only sequencer UI.
- **4 circuit-informed drum engines** (matched between Web Audio and `tr6s_fm_engine.c`):
  - **TR-606 Drumatix** — tight woody kick, thin snappy snare, dry rim/wood percussion, and sizzling 6-oscillator metallic hats.
  - **TR-808 Rhythm Composer** — deep bridged-T sub kick, dual-sine snare (`180/330 Hz`), 3-burst clap, and exact 6-oscillator Schmitt-trigger hat bank.
  - **TR-909 Rhythm Composer** — 2-stage pitch-sweep kick with beater click, triangle snare, 4-burst clap, and bright cymbal hats.
  - **FM-6S** — modern 4-operator-style FM percussion and metallic cowbell.
- **Dry by default (zero factory FX)** — all factory kits and the audio engine start with `drive`, `reverb`, `delay`, and per-track sends set to `0` and the master filter wide open. Effects only apply when you turn them on yourself or reload a saved session that already has them enabled.
- **Hands-on Performance Mode (`ARP`)** — enable Performance Mode and hold any of the first 6 black instrument keys (`BD–OH`) to trigger live step fills. While holding, turn **KNOB 1–4** to adjust fill speed/multiplier (`×0.5 / 1/8` up to `×4 / 1/64`), tune, decay, and velocity in real time.
- **6-track TR-REC sequencer** — 16 steps, 8 variations (`A–H`), `MAIN` + `FILL` layers, sub-steps/ratchets (`1×–4×`), probability, swing, per-track polyrhythmic `Last Step`, Global Accent, and Motion Recording.
- **Web MIDI & Export** — trigger over USB-MIDI, inspect incoming/outgoing MIDI messages, and download a validated `.zip` containing C99 reference source code, `README.md`, and `m-vave/fm1_open` SDK setup scripts (`install_firmware.ps1` / `install_firmware.bat` / `install_firmware.sh`).

---

## Quick Start (Installer)

### macOS / Linux / WSL / Git Bash

```bash
git clone <your-github-repo-url>
cd <repo-folder>
chmod +x install.sh
./install.sh
```

Non-interactive flags:

```bash
./install.sh --start         # Install dependencies and start at http://localhost:3000
./install.sh --build         # Run lint and build production bundle into dist/
./install.sh --firmware      # Set up m-vave/fm1_open and compile an extracted firmware folder
./install.sh --install-only  # Install npm dependencies only
```

### Windows

Double-click **`install.bat`** or run it from Command Prompt / PowerShell:

```bat
install.bat
```

### Manual Setup

Requires **Node.js 18+** and **npm**.

```bash
npm install
npm run dev      # Start local browser emulator at http://localhost:3000
npm run build    # Build production bundle into dist/
npm run lint     # Type-check with TypeScript (tsc --noEmit)
```

---

## Hardware Controls (M-VAVE FM-1)

### Left Panel
| Control | Function |
| --- | --- |
| **MASTER** | Master output volume |
| **SELECT** | Active track (`BD`, `SD`, `LT`, `HC`, `CH`, `OH`) |
| **PRESETS** | Switch factory kit (`TR-808`, `TR-909`, `TR-606`, `FM-6S`) |
| **ALGORITHM** | Switch drum engine for the selected track |
| **OCT– / OCT+** | Previous / next variation (`A–H`) |

### Right Panel (2×6 Buttons & KNOB 1–4)
| Button | Function / KNOB 1–4 |
| --- | --- |
| **HOME** | Live oscilloscope & `TUNE` · `DECAY` · `COLOR` · `DRIVE` |
| **EDIT** | Step editor (`STEP` · `REPT 1×–4×` · `PROB` · `VEL`). Press **EDIT** again to toggle `MAIN`/`FILL` layer |
| **ARP** | `LOOP` · `START` · `FILL` (speed) · `VEL` (`40–120%`). Press **ARP** again to toggle **Performance Mode** |
| **SEQ** | Compact 6×16 matrix (`BPM` · `SWING` · `LEN` · `LAYER`) |
| **FX** | Master `DRIVE` · `REVERB` · `DELAY` · `FILTER` |
| **SEL** | Track mixer (`LEVEL` · `PAN` · `REV SND` · `DLY SND`) |
| **ENV** | Envelope (`PITCH` · `DECAY` · `RATIO` · `FDBK`) |
| **LFO** | Per-track sine LFO (`RATE` · `DEPTH` · `TARGET` · `DLY TM`) |
| **GLO** | Global Accent (white keys 01–16) & `BPM` · `SWING` · `MIDI CH` · `DLY FB` |
| **SAVE** | Saves the active kit, patterns, and FX to `localStorage` |
| **PLAY** | Start / Stop sequencer |
| **REC** | Toggle per-step Motion Recording |

### 27-Key Keyboard (F3–G5)
- **16 white keys (`F3–G5`)**: Toggle steps 01–16 on the active layer (`MAIN`/`FILL`), or Global Accent on **GLO**.
- **Black keys 1–6 (`F#3–F#4`)**: `BD`, `SD`, `LT`, `HC`, `CH`, `OH`. When **Performance Mode** is on, holding a key plays a live step fill for that track (while held, **KNOB 1** controls fill speed `×0.5`–`×4`, **KNOB 2** tune, **KNOB 3** decay, and **KNOB 4** velocity).
- **`G#4` (hold)**: Play the programmed fill-in pattern.
- **`A#4`**: Toggle mute on the active track.
- **`C#5`**: Next variation (`A–H`).
- **`D#5`**: Context action (`HIT`, `ROLL` on ARP, `ACC` on EDIT, `SOLO` on SEL, `GEN` on GLO).
- **`F#5`**: Clear the current track (`CLR`).

### Browser Keyboard Shortcuts
- **Space** — Play / Stop
- **1–6** — `BD`–`OH` (hold in Performance Mode for live step fill)
- **P** — Toggle Performance Mode
- **F** — Hold programmed Fill-in pattern

---

## Building & Flashing Firmware on a Real M-VAVE FM-1

1. Click **Download Firmware** in the top-right corner of the app and extract the `.zip`.
2. On **Windows x64**, install **Git for Windows** and **JieLi Windows toolchain 2.5.3** (`https://jl-update.oss-cn-shenzhen.aliyuncs.com/2.5.3.exe`, default folder `C:\JL\pi32`).
   - Expected SHA-256 of `pi32\bin\clang.exe`: `d4bc97cf421c1ccc373dd8924ce88720ff7457b3f1478d15df4aeda6ae923bce`
3. Inside the extracted `fm1_tr6s/` folder, run:
   - **Windows:** double-click `install_firmware.bat` (or run `.\install_firmware.ps1` in PowerShell)
   - **macOS / Linux / WSL:** `chmod +x install_firmware.sh && ./install_firmware.sh` (clones `m-vave/fm1_open` and copies reference sources; final `.fwsc` compilation still requires Windows x64 + PowerShell)

   The script clones or reuses [`m-vave/fm1_open`](https://github.com/m-vave/fm1_open) and copies the TR-6S C99 reference modules into `fm1_open/reference/tr6s/` without overwriting `fm1_open/app/`.
4. To verify your toolchain, build the official firmware package:
   ```powershell
   .\install_firmware.ps1 -BuildOfficialSdk
   ```
   Or inside `fm1_open/`:
   ```powershell
   .\sdk\Build.ps1 -FirmwareOnly -Toolchain 'C:\JL\pi32'
   ```
   Output file: **`build/dx7/generated/FM1_OFFICIAL_OPEN.fwsc`** (for a custom TR-6S build, first port the reference modules in `reference/tr6s/` into `fm1_open/app/` using its real SDK callbacks checked by `llvm-nm.exe`).
5. Open **[FM1 Workbench](https://open.m-vave.com/fm1-workbench)** in Chrome or Edge, connect your FM-1 over **USB-C**, and flash the `.fwsc` file.

> **Warning:** Always back up your factory projects, voices, and samples before updating, and keep USB-C power connected during writes. Some newer FM-1 units ship with `UC25HQ80` SPI flash (JEDEC ID `0xB36014`). Never flash an unverified/fabricated binary.

---

## Project Structure

```text
.
├── install.sh                       # Installer for macOS / Linux / WSL / Git Bash
├── install.bat                      # Installer for Windows
├── README.md                        # Project documentation
├── index.html
├── package.json
└── src/
    ├── App.tsx                      # Sequencer scheduler, state & Performance Mode
    ├── types/synth.ts               # Shared types and FILL_SPEEDS
    ├── audio/
    │   ├── presets.ts               # TR-808, TR-909, TR-606 & FM-6S kits (dry defaults)
    │   └── tr6sEngine.ts            # Web Audio drum synthesis engine
    ├── components/
    │   ├── Fm1HardwareView.tsx      # Physical M-VAVE FM-1 faceplate & 27-key keyboard
    │   ├── Fm1Display.tsx           # 240×240 TFT screen renderer
    │   ├── RotaryKnob.tsx           # Rotary encoder control
    │   ├── FirmwareStudioView.tsx   # C firmware configurator & source browser
    │   └── MidiFlashView.tsx        # Web MIDI monitor & flash guide
    ├── firmware/
    │   ├── generateFirmware.ts      # Generates C99 source & m-vave/fm1_open setup scripts
    │   └── zipBuilder.ts            # Zero-dependency ZIP builder (STORE + CRC32)
    └── utils/
        └── webMidi.ts               # Web MIDI API wrapper
```

## License & GitHub Publishing Safety

This repository is safe to publish publicly on GitHub under **Apache-2.0**:
- **No secrets or API keys** are committed (`.env*` is gitignored; `.env.example` contains placeholders only).
- **No third-party GPL source or proprietary SDK binaries** from `m-vave/fm1_open` (such as `libfm1_engine.a`, `cfg_tool.bin`, `uboot.boot`, or `app/*.c`) are included in this repository.
- **`.gitignore` safeguards** block `fm1_open/`, `fm1_tr6s/`, `*.fwsc`, `*.bin`, `*.elf`, `*.zip`, and compiled object/archive files from being committed accidentally.
- **Clean-room SDK adapter** — the exported ZIP includes original `tr6s_fm1_adapter.h / .c` and `INTEGRATION.md` files that map onto the documented `m-vave/fm1_open` audio/input contract (`44100 Hz` / `44118 Hz` ALNK0, `128`-frame Q23 stereo blocks, `41` matrix keys, `7` encoders).
- **If you distribute a compiled `.fwsc` firmware binary** linked with `m-vave/fm1_open`, you must comply with `m-vave/fm1_open`'s **`GPL-3.0-only WITH GPL-3.0-linking-exception`** license and `THIRD_PARTY.md` (including setting `FM1_SOURCE_URL` to a matching source archive).
