# Bumping Man (ぶつかり男)

> **A chaotic, dark-comedy 3D Japanese train station arcade runner built from scratch with Three.js, React 19, TypeScript, and procedural Web Audio.**

[![Play Live Demo](https://img.shields.io/badge/Play-Live%20Demo-f43f5e?style=for-the-badge&logo=googlechrome&logoColor=white)](https://ais-pre-c3j2vpmlcrgeqflpmagcdx-152353268269.asia-east1.run.app)
[![CI](https://img.shields.io/badge/CI-Typecheck%20%26%20Build-22c55e?style=for-the-badge&logo=githubactions&logoColor=white)](.github/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-38bdf8?style=for-the-badge)](LICENSE)

![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Three.js](https://img.shields.io/badge/Three.js-WebGL-000000?logo=threedotjs&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)
![Web Audio API](https://img.shields.io/badge/Audio-100%25%20Procedural%20Web%20Audio-f59e0b)

**Play Live:** [https://ais-pre-c3j2vpmlcrgeqflpmagcdx-152353268269.asia-east1.run.app](https://ais-pre-c3j2vpmlcrgeqflpmagcdx-152353268269.asia-east1.run.app)

---

## Table of Contents

1. [Overview](#overview)
2. [Core Gameplay Loop & Controls](#core-gameplay-loop--controls)
3. [Playable Stages & Daily Challenge](#playable-stages--daily-challenge)
4. [NPC Archetypes & Physics Classes](#npc-archetypes--physics-classes)
5. [System Design & Architecture](#system-design--architecture)
   - [High-Level Engine / UI Separation](#high-level-engine--ui-separation)
   - [Simulation Loop & Subsystem Data Flow](#simulation-loop--subsystem-data-flow)
   - [3D World Streaming & Procedural Assets](#3d-world-streaming--procedural-assets)
   - [Mobile Optimization & Adaptive Quality Tiers](#mobile-optimization--adaptive-quality-tiers)
   - [Procedural Audio & Priority Haptics](#procedural-audio--priority-haptics)
6. [Project Structure](#project-structure)
7. [Quick Start & Verification](#quick-start--verification)
8. [License](#license)

---

## Overview

**Bumping Man (ぶつかり男)** is a satirical 3D Japanese station arcade runner inspired by Japan's infamous rush-hour *butsukari otoko* phenomenon. Each stage transforms you into a distinct archetype racing across iconic Japanese transit hubs before the departure whistle blows—balancing high-speed lane weaving, cartoon shoulder-bump combos, chain bowling collisions, and stage-specific hazards.

Everything in the game—from 3D station geometry, animated character rigs, billboards, and particle bursts to dynamic synth/BGM tracks, katana clashes, and station announcements—is generated **100% procedurally in the browser** with zero external sprite sheets, audio files, or backend servers required.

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

| Action | Desktop Keyboard | Mobile / Touch |
| :--- | :--- | :--- |
| **Steer / Switch Lanes** | `A` / `D` or `ArrowLeft` / `ArrowRight` | Virtual Analog Pad or Horizontal Swipe |
| **Jump** | `W` or `ArrowUp` | Jump Button or Swipe Up |
| **Slide** | `S` or `ArrowDown` | Slide Button or Swipe Down |
| **Bump Dash / Katana Slash** | `Space` or `J` | Action Button (Dash / Slash / Smash) |
| **Fever Blast** *(100% Charge)* | `E` or `F` | Fever Blast Button |
| **Pause / Resume** | `Esc` or `P` | Pause Button (Top-Right HUD) |

---

## Playable Stages & Daily Challenge

| Stage | Hub & Distance | Timer & Target Train | Playable Character | Signature Mechanics & Hazards |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **Tokyo Station Express Dash**<br>*520m · Platform 14* | `65s` · 08:45 Shinkansen | **Bumping Man** (`ぶつかり男`) | Classic rush-hour rules: bump salarymen, tourists, ramen diners & Sumo wrestlers. Avoid Schoolgirls, Elderly passengers, Station Staff & chasing Security Guards. Busting *Chikan Otoko* grants `+1000 pts` & `+1 Life`. |
| **2** | **Kawaii Harajuku-Shinjuku Rush**<br>*600m · Platform 7* | `70s` · 21:15 Kawaii Express | **Kawaii Schoolgirl** (`カワイイ女子高生`) | Pastel Takeshita Street & Sakura Atrium aesthetic. **Everyone is fair game** (including Station Staff!). Crashing into *Chikan Otoko* causes an **instant loss**. |
| **3** | **Kyoto Samurai Slash Terminal**<br>*640m · Platform 9* | `72s` · 19:30 Shogun Shinkansen | **Samurai** (`サムライ剣豪`) | Wield a katana with metallic `'shing'` clash SFX and screen flashes. Bumped/slashed NPCs **split into 3 flying pieces** (head, torso, legs). Station Ninjas throw spinning **shurikens** and Security fires **Koban blasters**—dash to parry! Unblocked heavy/projectile hits strip **4 armor pieces** (*Kabuto, Do, Sode, Suneate*) down to a polka-dot *fundoshi*. |
| **4** | **Midnight Osaka Dotonbori Dash**<br>*680m · Platform 3* | `76s` · 23:40 Namba Rapid | **Drunk Salaryman** (`酔っ払い社員`) | Neon midnight Dotonbori with **open left/right platform drop-offs** onto live train tracks. Collect **Sake** bottles to steady your wobbling drunk distortion shader—but drinking **5 bottles within 18s** triggers a 3s *bero-bero* vomit stall. |
| **5** | **Shibuya Crossing Chaos**<br>*720m · Platform 1* | `78s` · 23:55 Yamanote Final | **American Gaijin** (`アメフト外人`) | Starts outdoors at **Shibuya Scramble Crossing** and charges **down a multi-tier subway staircase ramp** into Shibuya Station. Completely **unstoppable against all NPCs**. Heavy hits knock off **4 detachable football gear pieces** (*Helmet, Pads, Jersey, Cleats*). **Sake/Beer** trigger *Rage Speed*; **Weed** triggers *Herb Haze Slow-Mo & Super-Jump*. **Only moving Yamanote trains can stop you.** |
| **Daily** | **Daily Challenge**<br>*UTC Seeded (`YYYY-MM-DD`)* | Variable (`60s–75s`) | Rotates across characters | Deterministic daily FNV-1a seed rotates station hubs, shuffles interior zones, and applies modifiers (`NO JUMPING`, `1-LIFE SUDDEN DEATH`, `BULLET SPEED +22%`, `PURE SKILL`, `NO-MERCY RUSH`) with daily streak tracking. |

*(Stage 6 — **Tokyo Underground Mall** — is defined as an upcoming tour teaser in the stage registry.)*

---

## NPC Archetypes & Physics Classes

All 13 station NPCs inherit data-driven parameters from `NPC_STATS_REGISTRY` and belong to one of six behavioral physics classes handled by `NPCPhysicsController`:

- **Lightweight (`salaryman`, `headphone_guy`, `ramen_customer`)**: Low mass (`0.8–0.9`), high launch impulse, triggers up to 3-deep **chain bowling collisions**.
- **Heavyweight (`sumo`, `delivery_worker`)**: High mass (`2.4–2.6`) and knockback resistance; resists non-dashing hits and slows standard runners unless dashing, Samurai-slashing, or in Gaijin mode. Bumping a Sumo unleashes a **7.5m Sumo Smash shockwave**.
- **Aggressive (`security_guard`)**: High-speed chaser with glowing baton (`4.8 m/s`); pursues fouled runners and fires Koban blaster bolts in Stage 3.
- **Nervous (`tourist`, `sleeping_salaryman`)**: Swaying or panicked lane movement with suitcase/briefcase debris scatters and bonus score multipliers.
- **Special (`ninja`, `chikan_otoko`)**: Fast lane-darting shinobi (`3.3 m/s`, Stage 3 shurikens) and high-risk/high-reward *Chikan Otoko* (`+1000 pts` or Stage 2 instant loss).
- **Dangerous (`schoolgirl`, `elderly_woman`, `station_staff`)**: Protected passengers/staff whose legality toggles dynamically per stage via `NpcStageRuleFlags`.

Camera trauma shake scales dynamically from `NPCPhysicsController.computeCameraShakeIntensity()` using each NPC's mass, active combo count, and perfect-bump state.

---

## System Design & Architecture

### High-Level Engine / UI Separation

React manages only declarative menus, modals, mobile touch overlays, and the HUD. All 60fps simulation, Three.js rendering, physics, AI, and audio scheduling live inside a decoupled TypeScript engine (`GameEngine`) communicating via throttled immutable `HudSnapshot` payloads.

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
│  │  Stair/Ground Y   │  │  3-Piece Slices · │  │  4.8s Decay Timer · │  │
│  │  Live Trains      │  │  Projectiles      │  │  Fever & Shields    │  │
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

### Simulation Loop & Subsystem Data Flow

Each `requestAnimationFrame` tick executes a clamped delta update (`min(0.05, delta)` multiplied by active slow-motion hitstop/Weed time scale):

1. **Input & Ground Elevation**: Reads keyboard/joystick vectors, updates lane interpolation (`LANE_XS`), jump/slide arcs, and Stage 5 ramp height via `RunnerWorld.getGroundY(z)` (smoothly descending from outdoor Shibuya Crossing `-175m` to `-295m` underground).
2. **World Streaming & Obstacles**: Recycles station corridor chunks ahead/behind the player, animates Yamanote crossing warnings/trains, and checks open platform edges (Stages 4–5).
3. **NPC Update (`NpcManager`)**: Ticks pooled NPCs through `updateNpcAi`, `NPCPhysicsController` (player-NPC collision + NPC-NPC bowling pair collisions with `hitToken` deduplication), `updateNpcAnimation`, and Stage 3 enemy projectiles (`shuriken` & `blaster` parry detection).
4. **Scoring & Impact Feedback**: Updates `ComboScoringSystem`, triggers screen flashes (`bumpFlashTimer`, `samuraiSlashFlashTimer`, `crashFlashTimer`), point-light bursts (`impactLight`), multi-axis trauma shake, procedural Web Audio SFX, and priority haptics.
5. **Rendering & Throttled HUD Sync**: Renders via direct `WebGLRenderer` (Mobile/Low/Medium) or `EffectComposer` + `UnrealBloomPass` + custom `DrunkDistortionShader` (High/Shader-enabled), pushing `HudSnapshot` updates at the tier's `hudInterval` (`40ms–60ms`) or immediately on critical impact events.

### 3D World Streaming & Procedural Assets

- **Fixed Chunk & NPC Pooling**: `RunnerWorld` streams corridor/station segments inside a rolling `chunkBehind`–`chunkLookahead` window, while `NpcManager` pre-allocates a reusable pool (`POOL_RECIPE`) across all 13 archetypes so active runs never allocate new Three.js geometries mid-sprint.
- **Zero-GC Scratch Vectors**: Hot physics and camera loops reuse module-scoped `THREE.Vector2` / `THREE.Vector3` scratch objects (`_v3`, `_dir`, `_aimDir`) to avoid garbage-collection frame hitches.
- **Procedural Texture Atlas**: `StationTextureSet` draws signs, ramen bowls, Shibuya Scramble crosswalk stripes, kanji banners, stone/tile patterns, and neon storefronts onto HTML5 Canvases once per session with mipmapping capped to each hardware tier's `maxAnisotropy`.

### Mobile Optimization & Adaptive Quality Tiers

`src/game/qualityProfile.ts` inspects WebGL `WEBGL_debug_renderer_info`, software GL flags, `navigator.hardwareConcurrency`, `navigator.deviceMemory`, and coarse-pointer / mobile UA signals at startup to auto-select a hardware profile (also overridable in Settings with an optional live FPS counter):

| Tier | Target Hardware | Pixel Ratio Cap | Soft Shadows | Mirror Reflector | Bloom Pass | Drunk/Weed Shader | Draw Horizon | HUD Sync |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **`low`** | Older phones, software GL, ≤4 cores / ≤4GB RAM | `1.0x` | Off | Off | Off | Hardware GL only | `112m` (`92m` ahead) | `60ms` |
| **`medium`** *(Mobile Default)* | Flagship mobile GPUs (Adreno 7xx/8xx, Xclipse 9xx, Apple GPU, Mali-G710+) & weak desktop iGPUs | `1.25x` | Off | Off | Off | Hardware GL only | `130m` (`110m` ahead) | `50ms` |
| **`high`** *(Desktop Default)* | Dedicated / modern desktop GPUs | `2.0x` | On | On | On | On | `145m` (`125m` ahead) | `40ms` |

- **Lightweight Screen Warp on Mobile**: When Bloom is disabled on mobile (`low`/`medium`), Stage 4 drunk distortion and Stage 5 weed haze still run cleanly through a lightweight post-pass or direct renderer fallback without expensive multi-pass bloom overhead.

### Procedural Audio & Priority Haptics

- **Multi-Bus Web Audio (`SoundEngine`)**: Synthesizes real-time SFX (`sfxGain`), looping station crowd/train ambience (`ambienceGain`), and urgency-adaptive procedural BGM (`musicGain`). Stage 3 Samurai bumps trigger `playSamuraiShingClash()`—combining a sweeping high-pass noise transient, bandpass-filtered metallic bite, five detuned inharmonic steel partials, and a grounded impact thud.
- **Speech & Vocal Layer (`VoiceOverEngine` & `NpcVoiceSfxManager`)**: Uses Web Speech synthesis + procedural pitch-modulated vocal bursts for Japanese combo announcements, station warnings, and NPC bump reactions.
- **Priority-Locked Haptics (`HapticsEngine`)**: Wraps `navigator.vibrate` with priority locks so heavy collisions (`sumoSmash`, `gearBreak`, `foulImpact`, `gameOver`) cannot be overwritten by minor near-miss or footstep pulses. Configurable in Settings.

---

## Project Structure

```text
bumping-man/
├── .github/workflows/
│   └── ci.yml                  # GitHub Actions typecheck & Vite build CI
├── src/
│   ├── audio/
│   │   ├── soundEngine.ts      # Procedural Web Audio synth (SFX, ambience, BGM)
│   │   ├── voiceOverEngine.ts  # Milestone & stage intro Japanese voiceovers
│   │   └── npcVoiceSfxManager.ts # Per-archetype NPC vocal reactions
│   ├── components/
│   │   ├── ArcadeLogo.tsx      # Stylized arcade title & header branding
│   │   ├── GameplayHud.tsx     # Score, combo, armor/gear pills, screen flashes, FPS
│   │   ├── MainMenu.tsx        # Stage selector, Daily Challenge card, menu actions
│   │   ├── MobileControls.tsx  # Virtual analog pad, swipe gestures & action buttons
│   │   └── Modals.tsx          # Settings (quality, FPS, haptics), Guide, Scores
│   ├── game/
│   │   ├── GameEngine.ts       # Core Three.js loop, camera, player & post-processing
│   │   ├── runnerWorld.ts      # Chunked 3D station builder, ramps & live trains
│   │   ├── npcSystem.ts        # Pooled NPC manager, 3-piece slicing & projectiles
│   │   ├── npcAi.ts            # Lane-weaving, ninja darts, security chaser AI
│   │   ├── npcPhysics.ts       # Mass-based impulse, bowling chains & camera trauma
│   │   ├── npcAnimation.ts     # Procedural limb gait, slices & ragdoll tumbles
│   │   ├── npcDensity.ts       # Combo-multiplier dynamic crowd & risk scaling
│   │   ├── npcComboScoring.ts  # 4.8s combo window, hitToken dedup & fever charge
│   │   ├── npcConfig.ts        # 6 physics classes & stage-aware legality rules
│   │   ├── npcDialogue.ts      # Contextual Japanese/English speech bubbles
│   │   ├── npcTypes.ts         # Shared NPC & projectile runtime interfaces
│   │   ├── characterFactory.ts # Procedural 3D player/NPC meshes & detachable gear
│   │   ├── dailyChallenge.ts   # Deterministic UTC-seeded challenge generator
│   │   ├── qualityProfile.ts   # Hardware GPU detection & Low/Med/High presets
│   │   └── textures.ts         # Procedural CanvasTexture generators & cache
│   ├── types/
│   │   └── game.ts             # Stage definitions, NPC profiles, HUD & settings types
│   ├── utils/
│   │   ├── haptics.ts          # Priority-queued Vibration API controller
│   │   └── storage.ts          # LocalStorage persistence (scores, streaks, settings)
│   ├── App.tsx                 # Top-level screen router & engine lifecycle bridge
│   └── main.tsx                # React 19 entry point
├── .env.example                # Optional environment variable reference
├── .gitignore                  # Git exclusion rules
├── index.html                  # Viewport, meta tags & arcade Google Fonts
├── LICENSE                     # MIT License
├── package.json                # Dependencies & build scripts
├── tsconfig.json               # Strict TypeScript compiler configuration
└── vite.config.ts              # Vite + Tailwind v4 build configuration
```

---

## Quick Start & Verification

### Prerequisites

- **Node.js** `>= 20` (CI runs on Node `22`)
- **npm** (bundled with Node.js) or **Bun**

### Local Development

```bash
# 1. Clone the repository
git clone https://github.com/<your-username>/bumping-man.git
cd bumping-man

# 2. Install dependencies
npm install

# 3. Start the Vite development server on port 3000
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in a WebGL-enabled browser.

> **Environment Variables Note:** The game runs 100% client-side with zero required API keys or secrets. `.env.example` documents optional host variables (`GEMINI_API_KEY`, `APP_URL`) only for cloud-hosted preview deployments.

### Production Build & Typecheck

```bash
# Run strict TypeScript checks (matches CI)
npm run lint

# Build optimized production bundle into dist/
npm run build

# Preview production build locally
npm run preview
```

---

## License

Released under the [MIT License](LICENSE).
