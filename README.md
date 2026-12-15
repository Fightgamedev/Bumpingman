<p align="center">
  <img src="./public/icon-512.png" alt="Bumping Man App Icon" width="128" height="128" />
</p>

# Bumping Man (ぶつかり男)

> **A chaotic, dark-comedy 3D Japanese train station arcade runner built with Three.js, React 19, TypeScript, procedural Web Audio, and Capacitor Android packaging.**

### ⬇️ [Click Here to Download `bumpingmanv1.1.apk` (Android v1.1.0)](https://github.com/Fightgamedev/Bumpingman/raw/refs/heads/main/bumpingmanv1.1.apk)
### ⬇️ [Click Here to Download `Bumping-Man-1.1.0-Portable.exe` (Windows x64 · 94 MB)](https://github.com/Fightgamedev/Bumpingman/raw/refs/heads/main/Bumping-Man-1.1.0-Portable.exe)

[![Download Android APK](https://img.shields.io/badge/DOWNLOAD%20APK-bumpingmanv1.1.apk-10b981?style=for-the-badge&logo=android&logoColor=white)](https://github.com/Fightgamedev/Bumpingman/raw/refs/heads/main/bumpingmanv1.1.apk)
[![Download Windows EXE](https://img.shields.io/badge/DOWNLOAD%20WINDOWS-.EXE%20PORTABLE-0078d4?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/Fightgamedev/Bumpingman/raw/refs/heads/main/Bumping-Man-1.1.0-Portable.exe)
[![Download macOS DMG](https://img.shields.io/badge/MACOS-.DMG%20APPLE%20SILICON%20%26%20INTEL-000000?style=for-the-badge&logo=apple&logoColor=white)](#download--run-on-windows-exe--macos-dmg)
[![CI](https://img.shields.io/badge/CI-Typecheck%20%26%20Build-22c55e?style=for-the-badge&logo=githubactions&logoColor=white)](.github/workflows/ci.yml)
[![Build APK](https://img.shields.io/badge/Workflow-Build%20Android%20APK-3ddc84?style=for-the-badge&logo=android&logoColor=white)](.github/workflows/build-apk.yml)
[![Build Desktop](https://img.shields.io/badge/Workflow-Build%20Windows%20%26%20macOS-2563eb?style=for-the-badge&logo=electron&logoColor=white)](.github/workflows/build-desktop.yml)
[![Build Release AAB](https://img.shields.io/badge/Google%20Play-Release%20AAB-0ea5e9?style=for-the-badge&logo=googleplay&logoColor=white)](.github/workflows/build-release-aab.yml)
[![Linux Mint Desktop](https://img.shields.io/badge/Linux%20Mint-Desktop%20Launcher-87cf3e?style=for-the-badge&logo=linuxmint&logoColor=white)](#play-on-linux-mint-desktop-double-click-standalone-window)
[![AI Workflow](https://img.shields.io/badge/AI%20Agents-AGENTS.md-6366f1?style=for-the-badge)](AGENTS.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-38bdf8?style=for-the-badge)](LICENSE)

![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Three.js](https://img.shields.io/badge/Three.js-WebGL-000000?logo=threedotjs&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)
![Capacitor](https://img.shields.io/badge/Android-Capacitor%208%20%7C%20API%2036-119EFF?logo=capacitor&logoColor=white)

---

## Table of Contents

1. [Download & Run Android APK (`bumpingmanv1.1.apk`)](#download--run-android-apk-bumpingmanv11apk)
2. [Download & Run on Windows (`.exe`) & macOS (`.dmg`)](#download--run-on-windows-exe--macos-dmg)
3. [Play on Linux Mint Desktop (Double-Click Standalone Window)](#play-on-linux-mint-desktop-double-click-standalone-window)
4. [Overview](#overview)
5. [Core Gameplay Loop & Controls](#core-gameplay-loop--controls)
6. [Playable Stages & Daily Challenge](#playable-stages--daily-challenge)
7. [Stage 1 Visuals, VFX & Living World](#stage-1-visuals-vfx--living-world)
8. [NPC Archetypes & Physics Classes](#npc-archetypes--physics-classes)
9. [System Design & Architecture](#system-design--architecture)
10. [Project Structure](#project-structure)
11. [Quick Start, Testing & Error Recovery](#quick-start-testing--error-recovery)
12. [AI Coding Assistant Workflow (`AGENTS.md`)](#ai-coding-assistant-workflow-agentsmd)
13. [License](#license)

---

## Download & Run Android APK (`bumpingmanv1.1.apk`)

An installable Android APK is checked directly into the repository root at **[`bumpingmanv1.1.apk`](./bumpingmanv1.1.apk)** (**v1.1.0**, Package ID `com.bumpingman.arcade`, **Android 7.0 / API 24+** with the new Bumping Man icon, redesigned mobile menu, Japanese character voices, new sword SFX, offline WebGL assets & all `.glb` 3D character models bundled).

### How to Install & Play on Android

1. **Download the APK**:
   - Tap or click **[Download `bumpingmanv1.1.apk`](https://github.com/Fightgamedev/Bumpingman/raw/refs/heads/main/bumpingmanv1.1.apk)** to download directly to your Android phone.
   - *(Alternatively, download the latest build artifact from the [Build Android APK](.github/workflows/build-apk.yml) GitHub Actions workflow.)*
2. **Allow Sideloading ("Install unknown apps")**:
   - Open your Android **Files** app or Chrome **Downloads** and tap `bumpingmanv1.1.apk`.
   - When prompted, open **Settings** and enable **Allow from this source** for your browser or file manager.
3. **Install & Launch**:
   - Tap **Install**. Because `bumpingmanv1.1.apk` is debug-signed for open distribution (not downloaded from Google Play), Play Protect may display *"Unknown app"* or *"App isn't recognized"* — tap **More details -> Install anyway** (or **Scan app -> Install**).
   - Tap **Open** (or launch **Bumping Man** from your Android app drawer).
4. **First-Run Tips on Mobile**:
   - Tap **PLAY STAGE 1** to unlock mobile Web Audio playback (tap once if your device was muted; uncheck silent/ringer mute on your phone for full SFX, voiceovers, and arcade BGM).
   - Use the on-screen touch pad / swipe gestures plus **Jump**, **Slide**, **Dash/Slash**, and **Fever Blast** buttons.
   - If your device drops frames on older mobile GPUs, tap the **Settings** gear icon and switch Quality from `Medium` to `Low`.

### Rebuild `bumpingmanv1.1.apk` Locally

Requires **Node.js `>= 20`**, **Java 21 (JDK 21)**, and **Android SDK 36** (`platforms;android-36`, `build-tools;36.0.0`):

```bash
export ANDROID_HOME=/opt/android-sdk   # Adjust to your Android SDK path
npm install
chmod +x android/gradlew
npm run apk:build
```

This runs `npm run build` (automatically excluding unused `public/assets/aistudio/` reference stills from `dist/`), syncs `dist/` (including `public/assets/models/*.glb`) into Capacitor (`npx cap sync android`), builds `android/app/build/outputs/apk/debug/app-debug.apk`, and copies it to `./bumpingmanv1.1.apk`.

### Build a Signed Google Play Release `.aab` (`com.bumpingman.arcade` · v1.1.0)

Google Play requires a digitally signed **Android App Bundle (`.aab`)** targeting **Android 16 (API 36)** (`minSdk 24`, portrait orientation, R8 minification enabled).

#### Easiest Way on Linux: Double-Click GUI Builder (`build-aab-gui.py` + `build-aab-linux.sh`)

You do **not** need to install Android Studio or memorize commands. Double-clicking **`Build Bumping Man AAB.desktop`** (or running `build-aab-linux.sh`) opens a dark-themed **GUI window with a live color-coded Debug Console** (uses GTK 3 or Tkinter automatically, falling back to `zenity`/terminal if neither is installed):

1. **One-time setup & launch** (Linux disables running downloaded ZIP files by default):
   - Open a terminal and run:
     ```bash
     cd ~/Downloads/Bumpingman-main && chmod +x build-aab-linux.sh build-aab-gui.py "Build Bumping Man AAB.desktop" && bash build-aab-linux.sh
     ```
2. **After that**, you can just **double-click** **`Build Bumping Man AAB.desktop`** (click **Mark Executable** / **Allow Launching** if prompted).
3. Inside the GUI window:
   - Click **Check & Repair Files** to fix permissions, inspect required project/model files, restore missing files from `git` or a GitHub ZIP archive, repair `android/local.properties`, and download missing **Node.js 22**, **Java 21**, and **Android SDK 36** into `~/.local/share/bumping-man-tools/`.
   - Pick a safe folder outside the repo to create (or reuse) `bumping-man-upload.jks` (`chmod 600`).
   - Click **Build Signed AAB** and watch every step live in the **Debug Console** (with **Errors only**, **Copy Log**, **Save Log**, and **Stop** controls). Passwords are scrubbed from all console/log output and never saved to disk.
   - *(Want a shortcut directly on your Desktop or in your Linux app menu? Copy `bumping-man-aab-builder.desktop.template` to `~/Desktop/` or `~/.local/share/applications/` as `.desktop`, replace `/path/to/bumping-man` with your folder path, and run `chmod +x` on it.)*

#### Manual / GitHub Actions Options

1. **Create & back up your private Upload Keystore** on your own computer (never commit `.jks`/`.keystore`/`keystore.properties` to Git):
   ```bash
   keytool -genkeypair -v -keystore bumping-man-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
   ```
2. **Build & sign via GitHub Actions**:
   - In GitHub, open **Settings → Secrets and variables → Actions** and add:
     - `ANDROID_KEYSTORE_BASE64` (base64-encoded contents of `bumping-man-upload.jks`)
     - `ANDROID_KEYSTORE_PASSWORD`
     - `ANDROID_KEY_ALIAS` (`upload`)
     - `ANDROID_KEY_PASSWORD`
   - Run **Actions → [Build Signed Google Play AAB](.github/workflows/build-release-aab.yml) → Run workflow**, then download the verified `BumpingMan-Play-Release-AAB` artifact.
3. **Or build & sign locally**:
   - Copy `android/keystore.properties.example` to `android/keystore.properties` (git-ignored) and fill in your key details, then run:
     ```bash
     npm run aab:release
     ```
   - Output: `android/app/build/outputs/bundle/release/app-release.aab` (or use Android Studio **Build → Generate Signed App Bundle**).

---

## Download & Run on Windows (`.exe`) & macOS (`.dmg`)

Standalone Electron desktop installers live under [`desktop/`](./desktop/) with offline WebGL assets, all 5 `.glb` 3D character models, persistent high scores & settings (`127.0.0.1:41793`), procedural Web Audio, fullscreen shortcuts (`F11` / `Alt+Enter`), gamepad support, and the custom Bumping Man icon (`icon.ico` / `icon.icns` / `icon.png`).

### Download Prebuilt Installers

A ready-to-run portable Windows executable (**[`Bumping-Man-1.1.0-Portable.exe`](./Bumping-Man-1.1.0-Portable.exe)**, **94 MB**, x64) is checked into the repository root. The Windows Setup installer (with embedded `.ico` file icon) and native **macOS `.dmg`** builds (Apple Silicon & Intel) are built and published via **[GitHub Releases](https://github.com/Fightgamedev/Bumpingman/releases/latest)** and **[Build Desktop Installers (GitHub Actions)](.github/workflows/build-desktop.yml)**:

| Platform | File | Notes |
| :--- | :--- | :--- |
| **Windows (x64)** | **[`Bumping-Man-1.1.0-Portable.exe`](https://github.com/Fightgamedev/Bumpingman/raw/refs/heads/main/Bumping-Man-1.1.0-Portable.exe)** | Ready in repo root (94 MB) — no install required |
| **Windows (x64)** | `Bumping-Man-1.1.0-Setup.exe` | Installer with Desktop & Start Menu shortcuts + embedded `.ico` (via GitHub Actions / Releases) |
| **macOS (Apple Silicon)** | `Bumping-Man-1.1.0-mac-arm64.dmg` | For M1 / M2 / M3 / M4 Macs (via GitHub Actions / Releases) |
| **macOS (Intel)** | `Bumping-Man-1.1.0-mac-x64.dmg` | For Intel Macs (via GitHub Actions / Releases) |

### Running Unsigned Open-Source Builds

- **Windows (`.exe`)**: Double-click `Bumping-Man-1.1.0-Setup.exe` or `Bumping-Man-1.1.0-Portable.exe`. If Windows SmartScreen displays *"Windows protected your PC"*, click **More info → Run anyway**.
- **macOS (`.dmg`)**: Open the `.dmg`, drag **Bumping Man** into **Applications**. On first launch, **right-click** (or Control-click) `Bumping Man.app` → **Open** → **Open** (if macOS still blocks it, run `xattr -cr "/Applications/Bumping Man.app"` in Terminal).

### Build `.exe` & `.dmg` Automatically (GitHub Actions)

1. Open your GitHub repository → **Actions** → **[Build Desktop Installers (Windows .exe & macOS .dmg)](.github/workflows/build-desktop.yml)**.
2. Click **Run workflow** (leave **Publish built .exe & .dmg files to a GitHub Release** checked).
   - *(Or push any version tag like `git tag v1.1.0 && git push origin v1.1.0`.)*
3. GitHub Actions automatically builds native **Windows `.exe`** on `windows-latest` (with embedded `.ico` icon) and native **macOS `.dmg`** on `macos-latest` (Apple Silicon + Intel, with `.icns` icon and Apple `hdiutil`) and publishes them to **Releases** and **Workflow Artifacts**.

### Build Locally

Requires **Node.js `>= 20`**:

```bash
npm install
npm --prefix desktop install

# Build Windows .exe (Setup & Portable) — best run on Windows for embedded icon metadata
npm run desktop:win

# Build macOS .dmg (Apple Silicon & Intel) — requires macOS (uses Apple hdiutil)
npm run desktop:mac
```

Outputs are written to `desktop/release/` (git-ignored).

---

## Play on Linux Mint Desktop (Double-Click Standalone Window)

Run **Bumping Man** natively in its own clean desktop window on Linux Mint (Cinnamon / XFCE / MATE) with offline `.glb` 3D models, Web Audio, persistent high scores, keyboard shortcuts, and plug-and-play USB/Bluetooth gamepad support:

1. **One-time setup & launch** (if downloaded as a ZIP from GitHub):
   ```bash
   cd ~/Downloads/Bumpingman-main && chmod +x play-bumping-man-linux.sh play-bumping-man-linux.py "Play Bumping Man.desktop" && bash play-bumping-man-linux.sh
   ```
2. **After that**, just **double-click `Play Bumping Man.desktop`** (click **Mark Executable** / **Allow Launching** if prompted).
   - *(Want it on your Desktop or Mint Menu? Copy `play-bumping-man.desktop.template` to `~/Desktop/` or `~/.local/share/applications/` as `.desktop`, replace `/path/to/bumping-man` with your folder path, and run `chmod +x` on it.)*
3. **How it works:**
   - Automatically builds `dist/` on the first run if missing (and installs portable Node.js 22 if needed).
   - Serves the game strictly on `127.0.0.1` with exact `.glb` 3D model MIME types, opens a standalone **Chromium/Chrome/Brave/Edge `--app` window** (or native **GTK 3 + WebKit2GTK** / **Firefox** fallback), and shuts the local server down automatically when you close the window.

---

## Overview

**Bumping Man (ぶつかり男)** is a satirical 3D Japanese station arcade runner inspired by Japan's rush-hour *butsukari otoko* phenomenon. Race across five iconic Japanese transit hubs before the departure whistle blows—balancing high-speed lane weaving, shoulder-bump combos, chain bowling collisions, destructible station props, and stage-specific hazards.

Stage 1 (*Tokyo Station Express Dash*) combines stylized `.glb` rigged character models, realistic warm/cool station lighting, reflective concourse tiling, arcade hitstop & impact VFX, and an animated **Living World** (background commuters checking phones, reading signs, carrying luggage, opening train doors, live departure boards, and ticking station clocks). All audio—SFX, crowd ambience, voiceovers, and dynamic BGM—is synthesized procedurally in Web Audio with zero external sound files or backend servers required.

---

## Core Gameplay Loop & Controls

```text
  ┌──────────────┐     Weave / Jump / Slide     ┌─────────────────────────┐
  │ Depart Gate  │ ───────────────────────────► │  Bump Valid Commuters   │
  └──────────────┘                              └────────────┬────────────┘
         ▲                                                   │
         │                                     Combo Chain (4.8s Window)
         │                                     + Mass-Scaled Camera Shake
         │                                                   ▼
  ┌──────┴───────┐     Catch Departing Train    ┌─────────────────────────┐
  │ Station Goal │ ◄─────────────────────────── │ Chain Bowling + Fever!  │
  └──────────────┘     Before Timer Hits 0      └─────────────────────────┘
```

### Controls

| Action | Desktop Keyboard | Gamepad / Controller | Mobile / Touch |
| :--- | :--- | :--- | :--- |
| **Steer / Switch Lanes** | `A` / `D` or `ArrowLeft` / `ArrowRight` | Left Stick or D-Pad Left / Right | Virtual Analog Pad or Horizontal Swipe |
| **Jump** | `W` or `ArrowUp` | `A` or D-Pad Up | Jump Button or Swipe Up |
| **Slide** | `S` or `ArrowDown` | `B` or D-Pad Down | Slide Button or Swipe Down |
| **Bump Dash / Katana Slash** | `Space`, `J`, `K`, or `X` | `X`, `RB`, or `RT` | Action Button (Dash / Slash / Smash) |
| **Fever Blast** *(100% Charge)* | `E` or `F` | `Y`, `LB`, or `LT` | Fever Blast Button |
| **Sprint Hold** | `Shift` | *(Auto / Stick)* | Sprint |
| **Cycle Radio Station** | `R` | `Select` / `Back` | HUD Radio Button |
| **Pause / Resume / Close Modal** | `Esc` or `P` | `Start` (`B` closes modals) | Pause Button (Top-Right HUD) |
| **Start / Quick Restart** *(Menu / Game Over)* | `Enter` or `Space` | `Start` or `A` | Play / Retry Button |
| **Select Stage** *(Main Menu)* | `1` – `5` | Mouse / Touch | Stage Card |
| **Toggle Fullscreen** | `F11` or `Alt+Enter` | — | — |
| **Mute / Unmute Audio** | `M` | — | Settings Modal |

---

## Playable Stages & Daily Challenge

| Stage | Hub & Distance | Timer & Target Train | Playable Character | Signature Mechanics & Hazards |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **Tokyo Station Express Dash**<br>*520m · Platform 14* | `65s` · 08:45 Shinkansen | **Bumping Man** (`ぶつかり男`) | Rigged GLB hero (black pigeon tee & white green-pyramid cap), Tokyo Station lighting & Living World commuters. Bump salarymen, tourists, ramen diners & Sumo wrestlers; avoid Schoolgirls, Elderly passengers, Station Staff & chasing Security Guards. Busting *Chikan Otoko* grants `+1000 pts` & `+1 Life`. |
| **2** | **Kawaii Harajuku-Shinjuku Rush**<br>*600m · Platform 7* | `70s` · 21:15 Kawaii Express | **Kawaii Schoolgirl** (`カワイイ女子高生`) | Pastel Takeshita Street & Sakura Atrium aesthetic. **Everyone is fair game** (including Station Staff!). Crashing into *Chikan Otoko* causes an **instant loss**. |
| **3** | **Kyoto Samurai Slash Terminal**<br>*640m · Platform 9* | `72s` · 19:30 Shogun Shinkansen | **Samurai** (`サムライ剣豪`) | Wield a katana with metallic `'shing'` clash SFX and screen flashes. Bumped/slashed NPCs **split into 3 flying pieces** (head, torso, legs). Station Ninjas throw spinning **shurikens** and Security fires **Koban blasters**—dash to parry! Unblocked hits strip **4 armor pieces** down to a polka-dot *fundoshi*. |
| **4** | **Midnight Osaka Dotonbori Dash**<br>*680m · Platform 3* | `76s` · 23:40 Namba Rapid | **Drunk Salaryman** (`酔っ払い社員`) | Neon midnight Dotonbori with **open left/right platform drop-offs** onto live train tracks. Collect **Sake** bottles to steady your wobbling distortion shader—drinking **5 bottles within 18s** triggers a 3s *bero-bero* vomit stall. |
| **5** | **Shibuya Crossing Chaos**<br>*720m · Platform 1* | `78s` · 23:55 Yamanote Final | **American Gaijin** (`アメフト外人`) | Starts outdoors at **Shibuya Scramble Crossing** and charges **down a multi-tier subway staircase ramp** into Shibuya Station. **Unstoppable against all NPCs**, with 4 detachable football gear pieces. **Sake/Beer** trigger *Rage Speed*; **Weed** triggers *Herb Haze Slow-Mo & Super-Jump*. Only moving Yamanote trains stop you. |
| **Daily** | **Daily Challenge**<br>*UTC Seeded (`YYYY-MM-DD`)* | Variable (`60s–75s`) | Rotates across characters | Deterministic daily FNV-1a seed rotates station hubs, shuffles interior zones, and applies modifiers (`NO JUMPING`, `1-LIFE SUDDEN DEATH`, `BULLET SPEED +22%`, `PURE SKILL`, `NO-MERCY RUSH`) with daily streak tracking. |

---

## Stage 1 Visuals, VFX & Living World

- **Rigged GLB Models (`public/assets/models/*.glb`)**: `bumpingManPlayerAdapter.ts` and `stage1NpcVisualAdapter.ts` replace Stage 1 capsule primitives for the hero, Salaryman, Tourist, Headphone Guy, and Ramen Customer with dedicated animated 3D models while keeping gameplay hitboxes exact.
- **Japanese Station Architecture & Lighting**: Controlled warm interior overhead fixtures paired with cool concourse accents, tactile yellow platform paving, polished reflective floor surfaces, overhead signage, electronic departure boards, ticket gates, structural pillars, benches, and vending machines.
- **Arcade VFX (`stage1VfxSystem.ts` & `propDestructionSystem.ts`)**: Collision-scaled directional impact bursts, airborne trails, landing shockwave rings, escalating chain-reaction sparks, dash wind streaks, fever aura pulses, and breakable station props.
- **Living World (`stage1LivingCrowd.ts` & `stage1LivingWorld.ts`)**: Pooled non-colliding background commuters walking routes, reading signs, checking smartphones, chatting, reacting to nearby chaos, animated train doors, and live clocks/departure boards—isolated from gameplay physics and auto-scaled per quality tier.

---

## NPC Archetypes & Physics Classes

All 13 station NPCs inherit data-driven parameters from `NPC_STATS_REGISTRY` and belong to one of six behavioral physics classes handled by `NPCPhysicsController`:

- **Lightweight (`salaryman`, `headphone_guy`, `ramen_customer`)**: Low mass (`0.8–0.9`), high launch impulse, triggers up to 3-deep **chain bowling collisions**.
- **Heavyweight (`sumo`, `delivery_worker`)**: High mass (`2.4–2.6`) and knockback resistance; resists non-dashing hits unless dashing, Samurai-slashing, or in Gaijin mode. Bumping a Sumo unleashes a **7.5m Sumo Smash shockwave**.
- **Aggressive (`security_guard`)**: High-speed chaser with glowing baton (`4.8 m/s`); pursues fouled runners and fires Koban blaster bolts in Stage 3.
- **Nervous (`tourist`, `sleeping_salaryman`)**: Swaying or panicked lane movement with suitcase/briefcase debris scatters and bonus score multipliers.
- **Special (`ninja`, `chikan_otoko`)**: Fast lane-darting shinobi (`3.3 m/s`, Stage 3 shurikens) and high-risk/high-reward *Chikan Otoko* (`+1000 pts` or Stage 2 instant loss).
- **Dangerous (`schoolgirl`, `elderly_woman`, `station_staff`)**: Protected passengers/staff whose legality toggles dynamically per stage via `NpcStageRuleFlags`.

---

## System Design & Architecture

### High-Level Engine / UI Separation

React manages only declarative menus, modals, mobile touch overlays, and the HUD. All 60fps simulation, Three.js rendering, physics, AI, and audio scheduling live inside `GameEngine`, communicating via throttled immutable `HudSnapshot` payloads:

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                       React 19 UI & HUD Shell                           │
│   MainMenu  ·  GameplayHud  ·  MobileControls  ·  Modals & Settings     │
└───────┬──────────────────────────▲──────────────────────────┬───────────┘
        │ Direct Method Calls      │ Throttled HudSnapshot    │ Reads/Writes
        │ (Input, Start, Settings) │ + FloatingPopup Events   │
        ▼                          │                          ▼
┌──────────────────────────────────┴──────────────────────────────────────┐
│                   GameEngine (src/game/GameEngine.ts)                   │
│                                                                         │
│  ┌───────────────────┐  ┌───────────────────┐  ┌─────────────────────┐  │
│  │  RunnerWorld      │  │  NpcManager       │  │  ComboScoringSystem │  │
│  │  Chunk Pool       │  │  AI · Physics ·   │  │  hitToken Dedup ·   │  │
│  │  Living World ·   │  │  3-Piece Slices · │  │  4.8s Decay Timer · │  │
│  │  Stage 1 VFX      │  │  GLB Adapters     │  │  Fever & Shields    │  │
│  └───────────────────┘  └───────────────────┘  └─────────────────────┘  │
└───────┬──────────────────────────┬──────────────────────────┬───────────┘
        │                          │                          │
        ▼                          ▼                          ▼
┌──────────────────┐    ┌─────────────────────┐    ┌──────────────────────┐
│ Procedural Audio │    │ HapticsEngine       │    │ Browser Storage      │
│ SoundEngine      │    │ navigator.vibrate() │    │ High Scores, Daily   │
│ VoiceOverEngine  │    │ Priority Lock Queue │    │ Streaks & Settings   │
│ NpcVoiceSfxMgr   │    │                     │    │                      │
└──────────────────┘    └─────────────────────┘    └──────────────────────┘
```

### Adaptive Quality Tiers (`src/game/qualityProfile.ts`)

| Tier | Target Hardware | Pixel Ratio Cap | Soft Shadows | Mirror Reflector | Bloom Pass | Draw Horizon | HUD Sync |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`low`** | Older phones, software GL, <=4 cores / <=4GB RAM | `1.0x` | Off | Off | Off | `112m` (`92m` ahead) | `60ms` |
| **`medium`** *(Mobile Default)* | Modern mobile GPUs & integrated GPUs | `1.25x` | Off | Off | Off | `130m` (`110m` ahead) | `50ms` |
| **`high`** *(Desktop Default)* | Dedicated / modern desktop GPUs | `2.0x` | On | On | On | `145m` (`125m` ahead) | `40ms` |

---

## Project Structure

```text
bumping-man/
├── .github/workflows/
│   ├── ci.yml                      # Bun frozen-lockfile, typecheck, build & asset check
│   ├── build-apk.yml               # Automated Android SDK 36 APK build workflow
│   ├── build-desktop.yml           # Automated Windows .exe & macOS .dmg build + Release workflow
│   └── build-release-aab.yml       # Manual signed Google Play AAB release workflow
├── android/                        # Capacitor 8 native Android project (com.bumpingman.arcade, API 36)
│   └── keystore.properties.example # Template for local release signing credentials (git-ignored)
├── desktop/                        # Isolated Electron desktop wrapper (Windows .exe, macOS .dmg, Linux)
│   ├── main.cjs                    # Embedded loopback HTTP server, window, fullscreen & menu lifecycle
│   ├── preload.cjs                 # Sandboxed contextBridge API
│   ├── package.json                # Electron & electron-builder config (nsis, portable, dmg, AppImage)
│   ├── resources/                  # Desktop app icons (icon.png, multi-size icon.ico, 1024px icon.icns)
│   └── scripts/prepare-app.mjs     # Builds dist/ and syncs verified GLB assets into desktop/app/
├── public/assets/
│   ├── aistudio/                   # Design reference stills (excluded from dist/ and AAB/APK)
│   └── models/                     # Stage 1 GLB character assets (hero + 4 NPCs)
│       ├── bumping_man.glb
│       ├── npc_headphone_guy.glb
│       ├── npc_ramen_customer.glb
│       ├── npc_salaryman.glb
│       └── npc_tourist.glb
├── src/
│   ├── audio/
│   │   ├── npcVoiceSfxManager.ts   # Per-archetype NPC vocal reactions
│   │   ├── soundEngine.ts          # Procedural Web Audio synth (SFX, ambience, BGM)
│   │   └── voiceOverEngine.ts      # Milestone & stage intro voiceovers
│   ├── components/
│   │   ├── ArcadeLogo.tsx          # Stylized arcade title & header branding
│   │   ├── GameplayHud.tsx         # Score, combo, armor/gear pills, screen flashes, FPS
│   │   ├── MainMenu.tsx            # Stage selector, Daily Challenge card, menu actions
│   │   ├── MobileControls.tsx      # Virtual analog pad, swipe gestures & action buttons
│   │   ├── Modals.tsx              # Settings (quality, FPS, haptics), Guide, Scores
│   │   └── SuperFinishGoalModal.tsx # Post-run bonus / super-finish summary overlay
│   ├── game/
│   │   ├── GameEngine.ts           # Core Three.js loop, camera, player & post-processing
│   │   ├── bumpingManPlayerAdapter.ts # Stage 1 GLB player loader & costume overrides
│   │   ├── characterFactory.ts     # Procedural 3D player/NPC meshes & detachable gear
│   │   ├── dailyChallenge.ts       # Deterministic UTC-seeded challenge generator
│   │   ├── npcAi.ts                # Lane-weaving, ninja darts, security chaser AI
│   │   ├── npcAnimation.ts         # Procedural limb gait, slices & ragdoll tumbles
│   │   ├── npcComboScoring.ts      # 4.8s combo window, hitToken dedup & fever charge
│   │   ├── npcConfig.ts            # 6 physics classes & stage-aware legality rules
│   │   ├── npcDensity.ts           # Combo-multiplier dynamic crowd & risk scaling
│   │   ├── npcDialogue.ts          # Contextual Japanese/English speech bubbles
│   │   ├── npcPhysics.ts           # Mass-based impulse, bowling chains & camera trauma
│   │   ├── npcSystem.ts            # Pooled NPC manager, 3-piece slicing & projectiles
│   │   ├── npcTypes.ts             # Shared NPC & projectile runtime interfaces
│   │   ├── propDestructionSystem.ts # Shattering station props & debris pooling
│   │   ├── qualityProfile.ts       # Hardware GPU detection & Low/Med/High presets
│   │   ├── resourceManifest.ts     # Texture & geometry disposal tracking
│   │   ├── runnerWorld.ts          # Chunked 3D station builder, ramps & live trains
│   │   ├── stage1LivingCrowd.ts    # Non-colliding ambient Stage 1 station commuters
│   │   ├── stage1LivingWorld.ts    # Animated Stage 1 clocks, train doors & boards
│   │   ├── stage1NpcVisualAdapter.ts # Stage 1 NPC GLB attachment & pool reuse
│   │   ├── stage1VfxSystem.ts      # Collision bursts, chain streaks, fever & dust VFX
│   │   └── textures.ts             # Procedural CanvasTexture generators & cache
│   ├── types/
│   │   └── game.ts                 # Stage definitions, NPC profiles, HUD & settings types
│   ├── utils/
│   │   ├── desktopGamepad.ts       # Standard Gamepad API support for Linux desktop
│   │   ├── haptics.ts              # Priority-queued Vibration API controller
│   │   └── storage.ts              # LocalStorage persistence (scores, streaks, settings)
│   ├── App.tsx                     # Top-level screen router & engine lifecycle bridge
│   ├── index.css                   # Tailwind CSS v4 entry stylesheet
│   └── main.tsx                    # React 19 entry point
├── AGENTS.md                       # Universal AI coding-agent testing & error-recovery workflow
├── Build Bumping Man AAB.desktop   # Double-click launcher for the Linux AAB Builder GUI
├── build-aab-gui.py                # Dark-themed Linux GUI builder (live debug console & repair)
├── build-aab-linux.sh              # Linux AAB builder bootstrap & zenity/terminal fallback
├── bumping-man-aab-builder.desktop.template # Desktop/menu shortcut template for AAB Builder
├── Bumping-Man-1.1.0-Portable.exe  # Ready-to-run Windows x64 portable executable (94 MB)
├── bumpingmanv1.1.apk              # Ready-to-install Android APK v1.1.0 (debug-signed, API 24+)
├── bun.lock                        # Locked Bun dependency graph for CI
├── capacitor.config.json           # Capacitor 8 Android bridge settings
├── index.html                      # Viewport, meta tags & arcade Google Fonts
├── LICENSE                         # MIT License
├── metadata.json                   # App metadata
├── package.json                    # Dependencies & web/Android build scripts
├── Play Bumping Man.desktop        # Double-click Linux Mint desktop game launcher
├── play-bumping-man-linux.py       # Offline localhost server + standalone window launcher
├── play-bumping-man-linux.sh       # Linux Mint desktop bootstrap & crash-log wrapper
├── play-bumping-man.desktop.template # Desktop/menu shortcut template for playing the game
├── tsconfig.json                   # Strict TypeScript compiler configuration
└── vite.config.ts                  # Vite + Tailwind v4 build configuration
```

---

## Quick Start, Testing & Error Recovery

### Prerequisites

- **Node.js** `>= 20` (tested on `22.x`) + **npm** (or **Bun**)
- **Optional for Android APK/AAB**: **Java 21** + **Android SDK 36** (`platforms;android-36`, `build-tools;36.0.0`)
- **Optional for Desktop `.exe` / `.dmg`**: Electron builds automatically via GitHub Actions, or locally via `npm --prefix desktop install` (native `.dmg` requires macOS)

### 1. Run Locally in Browser

```bash
git clone https://github.com/Fightgamedev/Bumpingman.git
cd Bumpingman
npm install
npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)** in any WebGL-capable browser.

> **Environment Variables Note:** The game runs 100% client-side with zero required API keys or secrets. `.env.example` lists optional host environment variables (`GEMINI_API_KEY`, `APP_URL`) only for cloud-hosted preview deployments.

### 2. Static Checks & Production Build

```bash
npm run lint          # Runs strict TypeScript compiler check (tsc --noEmit)
npm run build         # Builds dist/ production bundle
npm run preview       # Serves dist/ locally for final smoke testing
```

If updating dependencies for GitHub Actions CI, always keep `bun.lock` synchronized:

```bash
bun install && bun install --frozen-lockfile && bun run lint && bun run build
```

### 3. Real Browser + Screenshot Testing (Recommended Before Pushing)

A green TypeScript or Vite build does not catch runtime WebGL issues, missing `.glb` textures, or mobile HUD overlap. Always test live at `http://localhost:3000` with a headless/headed browser:

```bash
# Example using playwright-cli while npm run dev is running on port 3000:
playwright-cli open http://localhost:3000
playwright-cli resize 1280 720
playwright-cli screenshot menu-desktop.png
# Click PLAY STAGE 1 using playwright-cli snapshot ref, test controls, capture gameplay:
playwright-cli snapshot
playwright-cli screenshot gameplay-desktop.png
playwright-cli console
playwright-cli resize 390 844
playwright-cli screenshot gameplay-mobile.png
playwright-cli close-all
rm -rf .playwright-cli/ *.png
```

Inspect every captured PNG visually and verify zero uncaught `pageerror` or `404` network requests before committing.

### 4. Fixing Common Errors

- **TypeScript complains about `android/` files**: Verify `tsconfig.json` includes `"exclude": ["dist", "android"]`.
- **GLB character models fail to load (`404`)**: Verify all 5 `.glb` files are in `public/assets/models/`, run `npm run build`, and for Android run `npm run cap:sync` so `capacitor.config.json` (`"androidScheme": "https"`) serves `/assets/models/*.glb` offline.
- **CI fails on `bun install --frozen-lockfile`**: Run `bun install` locally and commit the updated `bun.lock`.
- **Capacitor CLI fails with Node/TS config error**: Keep `@capacitor/*` on `^8.7.0` (matches Gradle `8.14.3` / AGP `8.13.0` / API `36`) and keep configuration in `capacitor.config.json` rather than `.ts`.
- **APK/AAB build fails**: Confirm `java -version` prints Java 21, `ANDROID_HOME` points to your Android SDK with `platforms;android-36` and `build-tools;36.0.0`, and run `chmod +x android/gradlew`.
- **Double-clicking a `.desktop` file on Linux Mint does nothing**: ZIP downloads strip executable bits. Run `chmod +x` on the `.desktop` and matching `.sh`/`.py` files inside your folder (e.g. `~/Downloads/Bumpingman-main`), then click **Mark Executable** / **Allow Launching** if prompted.

---

## AI Coding Assistant Workflow (`AGENTS.md`)

All AI coding models working in this repository should read **[`AGENTS.md`](./AGENTS.md)** first. It documents:

- Stage 1 vs. Stages 2–5 isolation boundaries (never break gameplay hitboxes, physics, or combo scoring).
- Mandatory browser + screenshot verification steps (`1280x720` desktop and `390x844` mobile) and cleanup rules.
- Full error-recovery playbook for Three.js (`matrixAutoUpdate`, scratch vectors, quality tiers), Vite, Bun CI, Playwright WebGL, and Capacitor Android APK builds.

---

## License

Released under the [MIT License](LICENSE).
