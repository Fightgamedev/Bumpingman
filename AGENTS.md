# AI Agent Workflow & Engineering Guide (`AGENTS.md`)

This repository includes this file so **any AI coding assistant** (Claude, Gemini, Codex/GPT, Cursor, Copilot, etc.) or human engineer can inspect, modify, verify in a real browser, capture screenshots, recover from errors, and rebuild the Android APK without breaking existing gameplay.

---

## 1. Architecture & Strict Boundaries

- **Tech Stack**: React 19, Vite, TypeScript (`strict`), Tailwind CSS v4, Three.js (`0.187`), Procedural Web Audio API, Capacitor 8 (`com.bumpingman.arcade`, API 36, v1.1.0).
- **Engine vs. UI Split**:
  - `src/game/GameEngine.ts` owns the Three.js scene, renderer, camera, lighting, chunk streaming, physics, collisions, Stage 1 VFX, living-world animation, and frame timing.
  - React (`src/App.tsx`, `src/components/*`) renders only menus, modals, mobile touch controls, and throttled immutable `HudSnapshot` payloads. Never put per-frame simulation inside React state.
- **Stage Isolation Rules (CRITICAL)**:
  - **Stage 1 (`tokyo-station`)** uses dedicated visual/living-world adapters:
    - `src/game/bumpingManPlayerAdapter.ts` (`/assets/models/bumping_man.glb`, black shirt with grey pigeon + white hat with green pyramid)
    - `src/game/stage1NpcVisualAdapter.ts` (maps `salaryman`, `tourist`, `headphone_guy`, `ramen_customer` to `public/assets/models/npc_*.glb`)
    - `src/game/stage1VfxSystem.ts` (light/medium/heavy impacts, airborne streaks, chain reactions, fever aura, camera punch)
    - `src/game/stage1LivingCrowd.ts` & `src/game/stage1LivingWorld.ts` (background platform/concourse commuters, train doors, clocks, departure boards)
    - `src/game/propDestructionSystem.ts` (destructible station props)
  - **Keep Stage 1 visual/ambient modules decoupled from gameplay collision physics & Stages 2–5**:
    - Background commuters in `stage1LivingCrowd.ts` MUST NOT interfere with `NpcManager` gameplay hitboxes, scoring, or chain reactions.
    - Do not alter `GameEngine.ts` collision rules, `npcPhysics.ts`, `npcComboScoring.ts`, or Stages 2–5 unless explicitly requested.
- **Performance & Three.js Rules**:
  - **NEVER** set `matrixAutoUpdate = false` on dynamic/animated meshes, NPCs, or crowd members that move or animate every frame (`matrix` won't update and characters freeze at the origin).
  - Pre-allocate pooled geometries, materials, and NPC slots (`POOL_RECIPE` in `npcSystem.ts`). Reuse module-scoped scratch vectors (`THREE.Vector3`, `THREE.Quaternion`) inside hot loops instead of allocating inside `requestAnimationFrame`.
  - Respect all 3 quality presets (`low`, `medium`, `high`) in `src/game/qualityProfile.ts` (shadow toggles, DPR caps, bloom/reflector gates, living crowd budgets).
  - Keep all GLB asset fetches as root-relative `/assets/models/*.glb` and listed in `public/assets/models/`.

---

## 2. Standard Verification Workflow (Run After Every Code Change)

Follow these steps in exact order whenever you modify code:

### Step A — Static Typecheck & Production Build

```bash
npm run lint
npm run build
```

If dependencies (`package.json`) changed, also sync `bun.lock` and verify CI parity:

```bash
bun install
bun install --frozen-lockfile
bun run lint
bun run build
```

### Step B — Start Dev Server on Port `3000`

The app and Capacitor WebView expect Vite on port `3000`:

```bash
npm run dev
```

*(Wait until `http://localhost:3000` responds with HTTP `200`. In non-interactive shells, start it in the background or use your environment's managed dev server, and shut down temporary background processes cleanly afterward.)*

### Step C — Mandatory Real Browser + Screenshot Testing

**Never rely on TypeScript or `vite build` alone.** A compiling Three.js app can still fail at runtime with a black WebGL canvas, missing `.glb` assets, inverted character rotations, or overlapping HUD controls.

Run Playwright (or `playwright-cli`) against `http://localhost:3000`:

1. **Desktop Viewport (`1280x720`)**:
   - Open `http://localhost:3000`, wait for network/fonts/canvas settle.
   - Capture screenshot #1 (Main Menu).
   - Click **Stage 1 (`PLAY STAGE 1` / `START RUN`)**, let gameplay run ~2–3 seconds, press movement/dash keys (`KeyD`, `Space`, `KeyW`), and capture screenshot #2 (Active Gameplay).
   - Check browser console logs (`console` + `pageerror`) and verify `0` uncaught errors and `0` failed `/assets/models/*.glb` requests.
2. **Mobile Viewport (`390x844`)**:
   - Resize or open at `390x844`.
   - Start Stage 1, verify touch controls (`MobileControls.tsx`) and HUD fit cleanly without clipping or overlapping text, and capture screenshot #3.
3. **Multi-Stage Smoke Check** (whenever modifying `GameEngine.ts`, `runnerWorld.ts`, `npcSystem.ts`, `qualityProfile.ts`, `App.tsx`, or `GameplayHud.tsx`):
   - Trigger Stage 2–5 entry (or Stage selector) and verify rendering, HUD, and exit/restart without WebGL context leaks.
4. **Visually Inspect Every Screenshot**:
   - Open the captured PNGs with your image-inspection tool (`view_file` / vision input). Confirm:
     - Station lighting, floor, ceiling, walls, and platform markings are clearly visible and properly contrast against characters.
     - Player wears black shirt with grey pigeon + white hat with green pyramid on Stage 1 and is upright and animated.
     - NPCs and background commuters are upright, scaled realistically, and not stacked at `(0,0,0)`.
     - No debug telemetry, broken modals, or HUD overlaps appear.
5. **Clean Up Temporary Browser Artifacts Before Committing**:
   ```bash
   playwright-cli close-all || true
   rm -rf .playwright-cli/ *.png
   ```

Example `playwright-cli` smoke test sequence:

```bash
playwright-cli open http://localhost:3000
playwright-cli resize 1280 720
playwright-cli screenshot menu-desktop.png
# Click PLAY / Start Stage 1 using snapshot element ref, wait 2s, capture:
playwright-cli snapshot
playwright-cli screenshot gameplay-desktop.png
playwright-cli console
playwright-cli resize 390 844
playwright-cli screenshot gameplay-mobile.png
playwright-cli close-all
```

### Step D — Rebuild & Verify Android Builds (If Web Assets, `capacitor.config.json`, or `android/` Changed)

Prerequisites: **Java 21** (`openjdk-21-jdk-headless`) and **Android SDK 36** (`platforms;android-36`, `build-tools;36.0.0`) with `ANDROID_HOME` set.

```bash
export ANDROID_HOME=/opt/android-sdk
export ANDROID_SDK_ROOT=/opt/android-sdk
chmod +x android/gradlew
npm run apk:build
```

Verify the resulting root APK is signed and contains the web bundle + GLB models:

```bash
ls -lh bumpingmanv1.1.apk
$ANDROID_HOME/build-tools/36.0.0/apksigner verify bumpingmanv1.1.apk
unzip -l bumpingmanv1.1.apk | grep -E "assets/public/(index\.html|assets/models/)"
```

For Google Play release bundles (`.aab`), run `npm run aab:release` locally with `android/keystore.properties` (never commit keys/passwords) or trigger `.github/workflows/build-release-aab.yml` using encrypted GitHub Secrets.

---

## 3. Error Recovery & Troubleshooting Matrix

If a build, browser check, or APK step fails, follow these exact fixes:

| Symptom / Error | Root Cause | Exact Fix |
| :--- | :--- | :--- |
| **`tsc --noEmit` errors inside `android/`** | Gradle or Capacitor files picked up by TS | Ensure `"exclude": ["dist", "android"]` is set in `tsconfig.json`. |
| **GitHub Actions `bun install --frozen-lockfile` fails** | `package.json` edited without updating `bun.lock` | Run `bun install`, confirm `bun install --frozen-lockfile` succeeds, and commit `bun.lock`. |
| **White or black 3D canvas in headless Chromium** | Headless Chromium lacks hardware GPU without GL flags | Verify `WebGL` context creation or run Chromium with `--use-gl=angle --use-angle=swiftshader`. Confirm `qualityProfile.ts` falls back to `low` gracefully. |
| **404 on `/assets/models/*.glb` in Web or Android APK** | Models missing from `public/assets/models/`, wrong `androidScheme`, or `cap sync` skipped | Confirm all 5 `.glb` files exist in `public/assets/models/`, `capacitor.config.json` has `"androidScheme": "https"`, and run `npm run cap:sync` before `./gradlew assembleDebug`. |
| **Characters or background crowd frozen at origin or upside down** | `matrixAutoUpdate = false` on dynamic meshes or mismatched GLB root transform | Leave `matrixAutoUpdate = true` (default) on all moving/animated nodes; inspect GLB wrappers inside `bumpingManPlayerAdapter.ts` / `stage1NpcVisualAdapter.ts` / `stage1LivingCrowd.ts`. |
| **`npx cap ...` crashes with `NodeJS >=24` or `CommonJS` TypeScript error** | Capacitor `9.x` requires Node 24+, or `capacitor.config.ts` fails under TypeScript 7 | Keep `@capacitor/core`, `@capacitor/cli`, and `@capacitor/android` on **`^8.7.0`** and use **`capacitor.config.json`** (not `.ts`). |
| **`gradlew assembleDebug` / `bundleRelease` fails with missing SDK / Java error** | Wrong JDK version or unset `ANDROID_HOME` | Use **Java 21** (`java -version`), set `ANDROID_HOME` + `ANDROID_SDK_ROOT`, accept `sdkmanager --licenses`, and install `"platform-tools" "platforms;android-36" "build-tools;36.0.0"`. |
| **Unwanted files appear in `git status`** | Playwright screenshots, Vite `dist/`, Gradle `.gradle/` caches, keystores | Remove `.playwright-cli/` temp captures and verify `.gitignore` excludes `dist/`, `node_modules/`, `android/.gradle/`, `android/app/build/`, `android/app/src/main/assets/public/`, `android/keystore.properties`, `*.jks`, `*.keystore`, and `*.aab`. |
| **Vite port `3000` conflict or hung dev process** | Stale background Vite process holding port `3000` | Check `lsof -i :3000` or stop stale `vite` process, then restart `npm run dev` on port `3000`. |

---

## 4. Pre-Commit Checklist

Before finishing any task or pushing to `main`:

1. `npx tsc --noEmit` exits `0`.
2. `npm run build` exits `0`.
3. `bun install --frozen-lockfile && bun run lint && bun run build` exits `0`.
4. Browser tests (`1280x720` + `390x844`) ran with `0` console/page errors and screenshots were visually inspected.
5. `bumpingmanv1.1.apk` was rebuilt and verified with `apksigner verify` if web assets or Android config changed.
6. `.playwright-cli/`, `dist/`, and temporary screenshots are removed/ignored (`git status` clean and no untracked artifacts).
