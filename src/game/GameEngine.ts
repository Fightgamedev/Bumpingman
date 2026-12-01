import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArticulatedCharacter,
  buildPlayerModel,
} from './characterFactory';
import {
  buildRunnerWorld,
  LANE_XS,
  RunnerObstacle,
  RunnerWorldResult,
} from './runnerWorld';
import { NpcManager, RunnerNpc } from './npcSystem';
import { createStationTextures, StationTextureSet } from './textures';
import {
  FloatingPopup,
  GameOverSummary,
  GameSettings,
  HudSnapshot,
  NPC_PROFILES,
  NpcArchetype,
  NpcBubble,
  TOTAL_TRACK_DISTANCE,
  TRAIN_DEPARTURE_SECONDS,
} from '../types/game';
import { pickRandomDialogue } from './npcDialogue';
import { soundEngine } from '../audio/soundEngine';
import { voiceOverEngine, VoiceMilestoneId } from '../audio/voiceOverEngine';
import { haptics } from '../utils/haptics';

// Pre-allocated math helpers outside the render loop (zero GC)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _proj = new THREE.Vector3();

interface StarburstEffect {
  sprite: THREE.Sprite;
  age: number;
  duration: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onPopup: (popup: FloatingPopup) => void;
  onGameOver: (summary: GameOverSummary) => void;
  getBestScore: () => number;
}

function getComboTitle(combo: number): string | null {
  if (combo >= 15) return 'BUMPING LEGEND!';
  if (combo >= 10) return 'BUMPING MASTER!';
  if (combo >= 8) return 'RUSH HOUR RAMPAGE!';
  if (combo >= 5) return 'TOKYO TROUBLE!';
  if (combo >= 3) return 'SUGOI!';
  return null;
}

function getComboVoiceMilestone(combo: number): VoiceMilestoneId | null {
  if (combo === 3) return 'combo_3';
  if (combo === 5) return 'combo_5';
  if (combo === 8) return 'combo_8';
  if (combo === 10) return 'combo_10';
  if (combo >= 15 && combo % 5 === 0) return 'combo_15';
  return null;
}

function getComboMultiplier(combo: number): number {
  if (combo <= 1) return 1;
  return Math.min(6, 1 + Math.floor((combo - 1) / 2));
}

export class GameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: StationTextureSet;
  private world: RunnerWorldResult;
  private npcManager: NpcManager;
  private playerModel: ArticulatedCharacter;
  private keyLight: THREE.DirectionalLight;
  private playerLaneHalo: THREE.Mesh;

  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();

  private mode: 'menu' | 'playing' | 'paused' | 'finale' | 'gameover' = 'menu';
  private finaleOutcome: 'caught_train' | 'missed_train' = 'caught_train';
  private finaleTimer = 0;
  private settings: GameSettings;

  // Runner Player state
  private playerPos = new THREE.Vector3(0, 0, 0);
  private prevPlayerZ = 0;
  private playerVy = 0;
  private targetLane = 2; // 0..4 (2 = center)
  private playerYaw = Math.PI; // facing -Z
  private playerWalkPhase = 0;
  private currentForwardSpeed = 8.6;
  private isGrounded = true;
  private slideTimer = 0;
  private slideGraceTimer = 0;
  private queuedJumpTimer = 0;
  private queuedSlideTimer = 0;
  private dashTimer = 0;
  private dashCooldown = 0;
  private dashHitSomething = false;
  private stumbleTimer = 0;
  private invulnTimer = 0;
  private escalatorBoostTimer = 0;
  private sprintHeld = false;
  private keySprintHeld = false;

  // Joystick continuous-step helpers
  private joyInput = new THREE.Vector2(0, 0);
  private joyLaneCooldown = 0;
  private joyJumpLatched = false;
  private joySlideLatched = false;
  private keyInput = new THREE.Vector2(0, 0);

  // Camera state
  private camPos = new THREE.Vector3(0, 4.4, 7.2);
  private camLookAt = new THREE.Vector3(0, 1.4, -8);
  private shakeIntensity = 0;

  // Score & Gameplay state
  private score = 0;
  private bumps = 0;
  private combo = 0;
  private comboTimer = 0;
  private maxCombo = 0;
  private perfectBumps = 0;
  private obstaclesDodged = 0;
  private lives = 3;
  private readonly maxLives = 5;
  private timeRemaining = TRAIN_DEPARTURE_SECONDS;
  private hudSyncTimer = 0;
  private popupSeq = 1;
  private warningMessage: string | null = null;
  private warningMessageTimer = 0;
  private comboBanner: string | null = null;
  private comboBannerTimer = 0;
  private chaserActive = false;
  private laneSwitchTimer = 0;

  private dodgedObsSet = new Set<string>();
  private nearMissCooldowns = new Map<number, number>();
  private triggeredGates = new Set<string>();
  private starbursts: StarburstEffect[] = [];

  constructor(
    container: HTMLElement,
    settings: GameSettings,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.settings = settings;
    this.callbacks = callbacks;
    haptics.setEnabled(settings.haptics);
    voiceOverEngine.setEnabled(settings.voiceOvers);
    voiceOverEngine.setVolume(settings.sfxVolume);

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xdbeafe);
    this.scene.fog = new THREE.FogExp2(0xdbeafe, 0.011);

    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.1, 145);
    this.camera.position.copy(this.camPos);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x64748b, 0.92);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xfffbeb, 1.45);
    this.keyLight.position.set(10, 22, 14);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 68;
    this.keyLight.shadow.camera.left = -16;
    this.keyLight.shadow.camera.right = 16;
    this.keyLight.shadow.camera.top = 24;
    this.keyLight.shadow.camera.bottom = -28;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.65);
    rimLight.position.set(-14, 12, -20);
    this.scene.add(rimLight);

    this.textures = createStationTextures(
      this.renderer.capabilities.getMaxAnisotropy()
    );
    this.world = buildRunnerWorld(this.textures);
    this.scene.add(this.world.group);

    this.playerModel = buildPlayerModel(this.textures);
    this.playerModel.root.position.copy(this.playerPos);
    this.playerModel.root.rotation.y = this.playerYaw;
    this.scene.add(this.playerModel.root);

    this.playerLaneHalo = new THREE.Mesh(
      new THREE.RingGeometry(0.58, 0.78, 28),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.42,
      })
    );
    this.playerLaneHalo.rotation.x = -Math.PI / 2;
    this.playerLaneHalo.position.set(0, 0.028, 0);
    this.scene.add(this.playerLaneHalo);

    this.npcManager = new NpcManager(this.scene, this.textures);
    this.npcManager.seedMenuPreview(this.world.obstacles);
    this.npcManager.setIndicatorsVisible(settings.showTargetIndicators);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindInputEvents();
    this.handleResize();
    this.startLoop();
  }

  public updateSettings(next: GameSettings): void {
    this.settings = next;
    soundEngine.setVolumes(next.sfxVolume, next.ambienceVolume);
    haptics.setEnabled(next.haptics);
    voiceOverEngine.setEnabled(next.voiceOvers);
    voiceOverEngine.setVolume(next.sfxVolume);
    this.npcManager.setIndicatorsVisible(next.showTargetIndicators);
  }

  public startNewRun(durationSeconds = TRAIN_DEPARTURE_SECONDS): void {
    soundEngine.unlock();
    voiceOverEngine.unlock();
    voiceOverEngine.stop();
    soundEngine.setUrgency(0);
    soundEngine.startStationAmbience();

    this.mode = 'playing';
    this.finaleTimer = 0;
    this.score = 0;
    this.bumps = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.perfectBumps = 0;
    this.obstaclesDodged = 0;
    this.lives = 3;
    this.timeRemaining = durationSeconds;
    this.hudSyncTimer = 0;
    this.warningMessage = null;
    this.warningMessageTimer = 0;
    this.comboBanner = null;
    this.comboBannerTimer = 0;
    this.chaserActive = false;
    this.laneSwitchTimer = 0;

    this.dodgedObsSet.clear();
    this.nearMissCooldowns.clear();
    this.triggeredGates.clear();
    for (const fx of this.starbursts) {
      this.scene.remove(fx.sprite);
      (fx.sprite.material as THREE.SpriteMaterial).dispose();
    }
    this.starbursts = [];

    this.targetLane = 2;
    this.playerPos.set(LANE_XS[2], 0, 0);
    this.prevPlayerZ = 0;
    this.playerVy = 0;
    this.playerWalkPhase = 0;
    this.isGrounded = true;
    this.playerYaw = Math.PI;
    this.currentForwardSpeed = 8.6;
    this.slideTimer = 0;
    this.slideGraceTimer = 0;
    this.queuedJumpTimer = 0;
    this.queuedSlideTimer = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.stumbleTimer = 0;
    this.invulnTimer = 0;
    this.escalatorBoostTimer = 0;
    this.joyInput.set(0, 0);
    this.joyLaneCooldown = 0;
    this.joyJumpLatched = false;
    this.joySlideLatched = false;

    this.playerModel.rig.position.set(0, 0, 0);
    this.playerModel.rig.rotation.set(0, 0, 0);
    this.playerModel.root.position.copy(this.playerPos);
    this.playerModel.root.rotation.y = this.playerYaw;
    this.playerLaneHalo.position.set(this.playerPos.x, 0.028, this.playerPos.z);

    this.camPos.set(0, 4.3, 6.2);
    this.camLookAt.set(0, 1.4, -10);

    this.world.resetTrain();
    this.npcManager.resetForNewRun(this.world.obstacles);
    this.npcManager.setIndicatorsVisible(this.settings.showTargetIndicators);
    this.clock.getDelta();
    this.pushHudSnapshot();
  }

  public pauseGame(): void {
    if (this.mode === 'playing') {
      this.mode = 'paused';
      soundEngine.stopStationAmbience();
      voiceOverEngine.stop();
      haptics.stop();
    }
  }

  public resumeGame(): void {
    if (this.mode === 'paused') {
      this.mode = 'playing';
      this.clock.getDelta();
      soundEngine.startStationAmbience();
    }
  }

  public returnToMenu(): void {
    this.mode = 'menu';
    soundEngine.stopStationAmbience();
    voiceOverEngine.stop();
    haptics.stop();
    this.playerPos.set(0, 0, 0);
    this.playerModel.rig.position.set(0, 0, 0);
    this.playerModel.rig.rotation.set(0, 0, 0);
    this.playerModel.root.position.copy(this.playerPos);
    this.world.resetTrain();
    this.npcManager.seedMenuPreview(this.world.obstacles);
  }

  public stepLane(dir: -1 | 1): void {
    if (this.mode !== 'playing') return;
    const next = THREE.MathUtils.clamp(this.targetLane + dir, 0, LANE_XS.length - 1);
    if (next !== this.targetLane) {
      this.targetLane = next;
      this.laneSwitchTimer = 0.7;
      soundEngine.playLaneSwitch();
    }
  }

  public triggerJump(): void {
    if (this.mode !== 'playing') return;
    if (!this.isGrounded) {
      this.queuedJumpTimer = 0.14;
      return;
    }
    this.queuedJumpTimer = 0;
    this.queuedSlideTimer = 0;
    this.slideTimer = 0;
    this.slideGraceTimer = 0;
    this.playerVy = 11.6;
    this.isGrounded = false;
    soundEngine.playJump();
    haptics.jump();
  }

  public triggerSlide(): void {
    if (this.mode !== 'playing') return;
    this.queuedSlideTimer = 0;
    if (!this.isGrounded) {
      // Fast-fall straight into a crisp full slide!
      this.playerVy = Math.min(this.playerVy, -20);
      this.queuedSlideTimer = 0.16;
    }
    this.slideTimer = 0.85;
    this.slideGraceTimer = 0.16;
    soundEngine.playSlide();
    haptics.slide();
  }

  public triggerBumpDash(): void {
    if (this.mode !== 'playing') return;
    if (this.dashCooldown > 0 || this.dashTimer > 0 || this.stumbleTimer > 0) return;

    this.dashTimer = 0.28;
    this.dashCooldown = 0.42;
    this.dashHitSomething = false;
    soundEngine.playDashWhoosh();
    haptics.dash();
  }

  public setJoystickVector(nx: number, ny: number): void {
    this.joyInput.set(nx, ny);
    if (Math.abs(nx) < 0.25) {
      this.joyLaneCooldown = 0;
    }
    if (ny > -0.22) {
      this.joyJumpLatched = false;
    }
    if (ny < 0.22) {
      this.joySlideLatched = false;
    }
  }

  public setSprintHeld(held: boolean): void {
    this.sprintHeld = held;
  }

  private bindInputEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    const baseFov = w < h ? 70 : 58;
    this.camera.fov = baseFov;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private keysDown = new Set<string>();

  private handleKeyDown = (e: KeyboardEvent): void => {
    const firstPress = !this.keysDown.has(e.code);
    this.keysDown.add(e.code);
    this.syncKeyState();

    if (this.mode !== 'playing') return;

    if (firstPress) {
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
        this.stepLane(-1);
      } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
        this.stepLane(1);
      } else if (e.code === 'KeyW' || e.code === 'ArrowUp') {
        e.preventDefault();
        this.triggerJump();
      } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
        e.preventDefault();
        this.triggerSlide();
      } else if (e.code === 'Space' || e.code === 'KeyJ') {
        e.preventDefault();
        this.triggerBumpDash();
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
    this.syncKeyState();
  };

  private syncKeyState(): void {
    let x = 0;
    let y = 0;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) x -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) x += 1;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) y -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) y += 1;
    this.keyInput.set(x, y);
    this.keySprintHeld =
      this.keysDown.has('ShiftLeft') || this.keysDown.has('ShiftRight');
  }

  private startLoop(): void {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (this.disposed) return;
      const delta = Math.min(this.clock.getDelta(), 0.05);
      const elapsed = this.clock.elapsedTime;

      this.step(delta, elapsed);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private step(delta: number, elapsed: number): void {
    if (this.mode === 'paused') return;

    this.world.update(this.playerPos.z, elapsed, delta);

    // Update starburst effects
    for (let i = this.starbursts.length - 1; i >= 0; i--) {
      const fx = this.starbursts[i];
      fx.age += delta;
      const t = fx.age / fx.duration;
      if (t >= 1) {
        this.scene.remove(fx.sprite);
        (fx.sprite.material as THREE.SpriteMaterial).dispose();
        this.starbursts.splice(i, 1);
      } else {
        const s = 1.2 + Math.sin(t * Math.PI) * 1.4;
        fx.sprite.scale.set(s, s, 1);
        (fx.sprite.material as THREE.SpriteMaterial).opacity = 1 - t * t;
      }
    }

    if (this.mode === 'menu') {
      this.npcManager.update(
        delta,
        elapsed,
        this.playerPos,
        'entrance',
        0,
        this.world.obstacles,
        this.settings.showTargetIndicators,
        false,
        () => {}
      );
      const angle = elapsed * 0.2;
      _v1.set(Math.sin(angle) * 5.2, 4.0, 5.5 + Math.cos(angle) * 2.5);
      this.camera.position.lerp(_v1, 1 - Math.exp(-3 * delta));
      _v2.set(0, 1.5, -14);
      this.camera.lookAt(_v2);
      return;
    }

    if (this.mode === 'finale') {
      this.stepFinale(delta, elapsed);
      return;
    }

    if (this.mode === 'gameover') {
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 6, delta);
      return;
    }

    // ---------------- ACTIVE RUNNER GAMEPLAY ----------------
    this.timeRemaining = Math.max(0, this.timeRemaining - delta);
    const urgencyRatio = THREE.MathUtils.clamp(
      1 - this.timeRemaining / TRAIN_DEPARTURE_SECONDS,
      0,
      1
    );
    soundEngine.setUrgency(urgencyRatio);

    if (this.timeRemaining <= 0) {
      this.beginTrainFinale('missed_train');
      return;
    }

    // Cooldowns & banners
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - delta);
    if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - delta);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - delta);
    if (this.slideTimer > 0) {
      this.slideTimer = Math.max(0, this.slideTimer - delta);
      this.slideGraceTimer = 0.16;
    } else if (this.slideGraceTimer > 0) {
      this.slideGraceTimer = Math.max(0, this.slideGraceTimer - delta);
    }
    if (this.queuedJumpTimer > 0) this.queuedJumpTimer = Math.max(0, this.queuedJumpTimer - delta);
    if (this.queuedSlideTimer > 0) this.queuedSlideTimer = Math.max(0, this.queuedSlideTimer - delta);
    if (this.laneSwitchTimer > 0) this.laneSwitchTimer = Math.max(0, this.laneSwitchTimer - delta);
    if (this.escalatorBoostTimer > 0) {
      this.escalatorBoostTimer = Math.max(0, this.escalatorBoostTimer - delta);
    }
    if (this.warningMessageTimer > 0) {
      this.warningMessageTimer -= delta;
      if (this.warningMessageTimer <= 0) this.warningMessage = null;
    }
    if (this.comboBannerTimer > 0) {
      this.comboBannerTimer -= delta;
      if (this.comboBannerTimer <= 0) this.comboBanner = null;
    }
    if (this.combo > 0) {
      this.comboTimer -= delta;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.comboTimer = 0;
      }
    }

    this.processJoystickRunnerActions(delta);
    this.updateRunnerPlayer(delta, elapsed);

    const distMeters = Math.max(0, -this.playerPos.z);
    const progressRatio = THREE.MathUtils.clamp(distMeters / TOTAL_TRACK_DISTANCE, 0, 1);
    const zone = this.world.getZoneAtDistance(distMeters);

    const npcState = this.npcManager.update(
      delta,
      elapsed,
      this.playerPos,
      zone.id,
      progressRatio,
      this.world.obstacles,
      this.settings.showTargetIndicators,
      true,
      () => {
        soundEngine.playSecurityWhistle();
      }
    );
    this.chaserActive = npcState.chaserActive;

    this.checkRunnerCollisions(delta);
    this.checkTicketGates();
    this.checkEscalatorBoosts();
    this.updateCamera(delta);

    // Check reaching Platform 14 Shinkansen boarding zone!
    if (distMeters >= TOTAL_TRACK_DISTANCE) {
      this.beginTrainFinale('caught_train');
      return;
    }

    this.hudSyncTimer += delta;
    if (this.hudSyncTimer >= 0.04) {
      this.hudSyncTimer = 0;
      this.pushHudSnapshot();
    }
  }

  private processJoystickRunnerActions(delta: number): void {
    // Lane switching via left/right stick tilt
    if (Math.abs(this.joyInput.x) > 0.36) {
      if (this.joyLaneCooldown <= 0) {
        this.stepLane(this.joyInput.x < 0 ? -1 : 1);
        this.joyLaneCooldown = 0.21;
      } else {
        this.joyLaneCooldown -= delta;
      }
    }

    // Responsive Jump via stick up, Slide via stick down
    if (this.joyInput.y < -0.46 && !this.joyJumpLatched) {
      this.joyJumpLatched = true;
      this.triggerJump();
    }
    if (this.joyInput.y > 0.46 && !this.joySlideLatched) {
      this.joySlideLatched = true;
      this.triggerSlide();
    }
  }

  private updateRunnerPlayer(delta: number, elapsed: number): void {
    const distMeters = Math.max(0, -this.playerPos.z);
    const progressRatio = THREE.MathUtils.clamp(distMeters / TOTAL_TRACK_DISTANCE, 0, 1);
    const isFinalSprint = distMeters >= 435 || this.timeRemaining <= 14;

    // Auto-forward base speed ramps from 8.6 -> 13.4 m/s (+ final sprint & boost!)
    let targetSpeed = THREE.MathUtils.lerp(8.6, 13.4, progressRatio);
    if (isFinalSprint) targetSpeed += 2.2;
    if (this.sprintHeld || this.keySprintHeld) targetSpeed *= 1.15;
    if (this.escalatorBoostTimer > 0) targetSpeed *= 1.32;
    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - delta);
      targetSpeed += 6.2;
    } else if (this.stumbleTimer > 0) {
      targetSpeed *= 0.42;
    }

    this.currentForwardSpeed = THREE.MathUtils.damp(
      this.currentForwardSpeed,
      targetSpeed,
      8,
      delta
    );

    // Move forward (-Z) and track previous Z for swept collision checks
    this.prevPlayerZ = this.playerPos.z;
    this.playerPos.z -= this.currentForwardSpeed * delta;

    // Lateral lane damp
    const desiredX = LANE_XS[this.targetLane];
    const prevX = this.playerPos.x;
    this.playerPos.x = THREE.MathUtils.damp(this.playerPos.x, desiredX, 15, delta);
    const vx = (this.playerPos.x - prevX) / Math.max(0.001, delta);

    // Vertical Jump Physics + buffered landing actions
    if (!this.isGrounded || this.playerVy !== 0) {
      this.playerVy -= 28.5 * delta;
      this.playerPos.y += this.playerVy * delta;
      if (this.playerPos.y <= 0) {
        this.playerPos.y = 0;
        this.playerVy = 0;
        this.isGrounded = true;
        if (this.queuedJumpTimer > 0) {
          this.triggerJump();
        } else if (this.queuedSlideTimer > 0) {
          this.queuedSlideTimer = 0;
          this.slideTimer = 0.85;
          this.slideGraceTimer = 0.16;
        }
      }
    }

    // Subtle visual lean into lane changes while staying aimed forward (-Z)
    const leanYaw = THREE.MathUtils.clamp(-vx * 0.045, -0.35, 0.35);
    this.playerYaw = Math.PI + leanYaw;

    // Rig animation (run, dash, jump, slide, stumble)
    if (this.isGrounded && this.slideTimer <= 0) {
      this.playerWalkPhase += delta * this.currentForwardSpeed * 1.18;
      soundEngine.playFootstep(this.currentForwardSpeed > 11.5);
    }

    const swing = this.isGrounded ? Math.sin(this.playerWalkPhase) * 0.72 : 0.35;
    this.playerModel.leftLeg.rotation.x = swing;
    this.playerModel.rightLeg.rotation.x = -swing;

    if (this.slideTimer > 0) {
      // Baseball slide pose under low bars!
      this.playerModel.rig.position.y = THREE.MathUtils.damp(
        this.playerModel.rig.position.y,
        -0.46,
        18,
        delta
      );
      this.playerModel.rig.rotation.x = THREE.MathUtils.damp(
        this.playerModel.rig.rotation.x,
        -0.95,
        18,
        delta
      );
      this.playerModel.rig.rotation.z = 0.15;
    } else if (this.dashTimer > 0) {
      this.playerModel.rig.position.y = 0;
      this.playerModel.rig.rotation.z = 0.28;
      this.playerModel.rig.rotation.x = 0.24;
      this.playerModel.rightArm.rotation.x = -0.85;
      this.playerModel.rightArm.rotation.z = -0.5;
      this.playerModel.leftArm.rotation.x = 0.65;
    } else if (!this.isGrounded) {
      this.playerModel.rig.position.y = 0;
      this.playerModel.rig.rotation.x = 0.12;
      this.playerModel.rig.rotation.z = 0;
      this.playerModel.leftArm.rotation.x = -0.9;
      this.playerModel.rightArm.rotation.x = -0.9;
      this.playerModel.rightArm.rotation.z = 0;
    } else if (this.stumbleTimer > 0) {
      this.playerModel.rig.position.y = 0;
      this.playerModel.rig.rotation.x = -0.22 * Math.sin(elapsed * 28);
      this.playerModel.rig.rotation.z = 0.2 * Math.cos(elapsed * 22);
    } else {
      this.playerModel.rig.position.y = THREE.MathUtils.damp(
        this.playerModel.rig.position.y,
        0,
        14,
        delta
      );
      this.playerModel.rig.rotation.z = THREE.MathUtils.damp(
        this.playerModel.rig.rotation.z,
        -vx * 0.028,
        14,
        delta
      );
      this.playerModel.rig.rotation.x = THREE.MathUtils.damp(
        this.playerModel.rig.rotation.x,
        0.12,
        12,
        delta
      );
      this.playerModel.leftArm.rotation.x = -swing * 0.9;
      this.playerModel.rightArm.rotation.x = swing * 0.9;
      this.playerModel.rightArm.rotation.z = 0;
    }

    this.playerModel.root.position.copy(this.playerPos);
    this.playerModel.root.rotation.y = this.playerYaw;

    // Keep shadow frustum & subtle glowing floor halo anchored around the runner
    this.keyLight.position.set(10, 22, this.playerPos.z + 10);
    this.keyLight.target.position.set(0, 0, this.playerPos.z - 12);
    this.playerLaneHalo.position.set(this.playerPos.x, 0.028, this.playerPos.z);
    const haloMat = this.playerLaneHalo.material as THREE.MeshBasicMaterial;
    if (this.dashTimer > 0) {
      haloMat.color.setHex(0xfacc15);
      haloMat.opacity = 0.78;
      this.playerLaneHalo.scale.setScalar(1.3);
    } else if (this.escalatorBoostTimer > 0) {
      haloMat.color.setHex(0x22d3ee);
      haloMat.opacity = 0.68;
      this.playerLaneHalo.scale.setScalar(1.18);
    } else {
      haloMat.color.setHex(0x38bdf8);
      haloMat.opacity = 0.36;
      this.playerLaneHalo.scale.setScalar(1.0);
    }
  }

  private checkRunnerCollisions(delta: number): void {
    for (const [id, cd] of this.nearMissCooldowns) {
      if (cd - delta <= 0) this.nearMissCooldowns.delete(id);
      else this.nearMissCooldowns.set(id, cd - delta);
    }

    // 1. Static Track Obstacles (Jumpable, Slideable, Full) with swept-Z & visual-aligned bounds
    const segMinZ = Math.min(this.prevPlayerZ, this.playerPos.z) - 0.28;
    const segMaxZ = Math.max(this.prevPlayerZ, this.playerPos.z) + 0.28;
    const playerHalfX = 0.28;

    for (const obs of this.world.obstacles) {
      // Quick Z culling
      if (obs.maxZ < segMinZ - 2.2) continue;
      if (obs.minZ > segMaxZ + 2.2) {
        // Award dodge bonus ONLY when player actively swerved out of that obstacle's lane or grazed it closely
        const obsCenterX = (obs.minX + obs.maxX) * 0.5;
        const lateralDist = Math.abs(this.playerPos.x - obsCenterX);
        if (
          this.playerPos.z < -12 &&
          this.stumbleTimer <= 0 &&
          !this.dodgedObsSet.has(obs.id) &&
          obs.minZ < this.playerPos.z + 3.4 &&
          (lateralDist < 1.3 || (this.laneSwitchTimer > 0 && lateralDist < 2.35))
        ) {
          this.dodgedObsSet.add(obs.id);
          this.obstaclesDodged += 1;
          this.score += 25;
          soundEngine.playDodgeBonus();
          haptics.nearMiss('obstacle');
          this.emitWorldPopup(this.playerPos, '+25', 'DODGED!', 'dodge');
        }
        continue;
      }

      const hitX =
        this.playerPos.x + playerHalfX > obs.minX &&
        this.playerPos.x - playerHalfX < obs.maxX;
      const hitZ = segMaxZ > obs.minZ && segMinZ < obs.maxZ;
      if (!hitX || !hitZ) continue;

      if (obs.kind === 'jump' && this.playerPos.y > 0.48) {
        if (!this.dodgedObsSet.has(obs.id)) {
          this.dodgedObsSet.add(obs.id);
          this.obstaclesDodged += 1;
          this.score += 35;
          soundEngine.playDodgeBonus();
          this.emitWorldPopup(this.playerPos, '+35', 'CLEAN LEAP!', 'dodge');
        }
        continue;
      }

      if (obs.kind === 'slide' && (this.slideTimer > 0 || this.slideGraceTimer > 0)) {
        if (!this.dodgedObsSet.has(obs.id)) {
          this.dodgedObsSet.add(obs.id);
          this.obstaclesDodged += 1;
          this.score += 35;
          soundEngine.playDodgeBonus();
          this.emitWorldPopup(this.playerPos, '+35', 'SMOOTH SLIDE!', 'dodge');
        }
        continue;
      }

      // Hit obstacle!
      if (!this.dodgedObsSet.has(obs.id) && this.invulnTimer <= 0) {
        this.dodgedObsSet.add(obs.id);
        this.handleObstacleStumble(obs);
      }
    }

    // 2. Active NPC Collisions (Asymmetric: generous bump envelope on valid NPCs, tight fair box on dangers)
    const bumpRadius = this.dashTimer > 0 ? 1.68 : 1.22;
    const dangerRadius = 0.80;
    const obstacleCartRadius = 0.92;

    for (const npc of this.npcManager.getAllNpcs()) {
      if (!npc.active || npc.state === 'knocked') continue;

      const dx = npc.pos.x - this.playerPos.x;
      const dz = npc.pos.z - this.playerPos.z;
      const dist = Math.hypot(dx, dz);

      const isHazardOrObstacle =
        npc.category === 'dangerous' ||
        npc.category === 'chaser' ||
        npc.category === 'obstacle';

      const effectiveRadius =
        npc.category === 'obstacle'
          ? obstacleCartRadius
          : isHazardOrObstacle
            ? dangerRadius
            : npc.archetype === 'sumo'
              ? bumpRadius + 0.34
              : bumpRadius;

      if (dist < effectiveRadius) {
        // Security Guard Chaser -> instant bust unless jumping high right over!
        if (npc.category === 'chaser') {
          if (this.playerPos.y > 1.15) continue;
          this.triggerCaughtGameOver(npc);
          return;
        }

        // Moving Obstacle: Delivery Worker + Cart -> jump over or crash!
        if (npc.category === 'obstacle') {
          if (this.playerPos.y > 0.85) {
            if (!npc.dodgedAwarded) {
              npc.dodgedAwarded = true;
              this.obstaclesDodged += 1;
              this.score += 45;
              soundEngine.playDodgeBonus();
              this.emitWorldPopup(this.playerPos, '+45', 'CART LEAP!', 'dodge');
            }
            continue;
          }
          if (this.invulnTimer <= 0) {
            this.handleDeliveryCrash(npc);
          }
          continue;
        }

        // Dangerous NPCs (Schoolgirl, Elderly Woman) -> resets combo & loses 1 life!
        if (npc.category === 'dangerous') {
          if (this.playerPos.y > 1.15) continue;
          if (this.invulnTimer <= 0) {
            this.handleDangerousFoul(npc);
            if (this.mode !== 'playing') return;
          }
          continue;
        }

        // Valid / Bonus Targets -> BUMP!
        if (this.playerPos.y < 1.35) {
          this.executeSuccessfulBump(npc, dx, dz);
        }
      } else if (
        this.playerPos.z < -12 &&
        (npc.category === 'dangerous' || npc.category === 'chaser') &&
        dist < 1.65 &&
        Math.abs(dx) > 0.85 &&
        !this.nearMissCooldowns.has(npc.id)
      ) {
        this.nearMissCooldowns.set(npc.id, 3.0);
        this.score += 35;
        soundEngine.playDodgeBonus();
        haptics.nearMiss('protected');
        this.emitWorldPopup(this.playerPos, '+35', 'CLOSE CALL!', 'dodge');
      }
    }
  }

  private handleObstacleStumble(obs: RunnerObstacle): void {
    this.dashTimer = 0;
    this.stumbleTimer = 0.55;
    this.invulnTimer = 0.8;
    this.shakeIntensity = 0.32;
    this.combo = 0;
    this.comboTimer = 0;
    this.playerPos.z += 1.4;
    this.warningMessage = `BONK! Hit ${obs.label}!`;
    this.warningMessageTimer = 1.5;
    soundEngine.playObstacleStumble();
    haptics.stumble();
    this.emitWorldPopup(this.playerPos, 'BONK!', 'Combo Reset', 'warning');
  }

  private handleDeliveryCrash(npc: RunnerNpc): void {
    this.dashTimer = 0;
    this.stumbleTimer = 0.65;
    this.invulnTimer = 1.0;
    this.shakeIntensity = 0.42;
    this.combo = 0;
    this.comboTimer = 0;
    this.playerPos.z += 2.2;
    this.npcManager.spawnBoxScatter(npc.pos);
    npc.state = 'knocked';
    npc.stateTimer = 0.7;
    npc.knockVel.set((Math.random() - 0.5) * 6, 0, -6);
    npc.spinRate = 10;
    npc.speechLine = pickRandomDialogue('delivery_worker', 'bump');
    npc.speechTimer = 1.8;
    npc.speechStyle = 'speech';
    npc.speechIsBump = true;
    this.warningMessage = 'DELIVERY CRASH! Combo Reset!';
    this.warningMessageTimer = 1.7;
    soundEngine.playDeliveryCrash();
    haptics.stumble();
    this.emitWorldPopup(this.playerPos, 'CRASH!', 'Watch the Cart!', 'warning');
  }

  private handleDangerousFoul(npc: RunnerNpc): void {
    this.lives = Math.max(0, this.lives - 1);
    this.combo = 0;
    this.comboTimer = 0;
    this.dashTimer = 0;
    this.stumbleTimer = 0.6;
    this.invulnTimer = 1.15;
    this.shakeIntensity = 0.48;

    npc.state = 'knocked';
    npc.stateTimer = 0.85;
    npc.knockVel.set((npc.pos.x - this.playerPos.x >= 0 ? 1 : -1) * 7, 0, -5);
    npc.spinRate = 12;
    npc.speechLine = pickRandomDialogue(npc.archetype, 'bump');
    npc.speechTimer = 2.0;
    npc.speechStyle = 'speech';
    npc.speechIsBump = true;

    const profile = NPC_PROFILES[npc.archetype];
    this.warningMessage = `OUCH! -1 LIFE! (${this.lives} LEFT) · Avoid ${profile.label}!`;
    this.warningMessageTimer = 2.0;
    soundEngine.playSecurityWhistle();
    haptics.stumble();
    this.emitWorldPopup(
      this.playerPos,
      '-1 LIFE!',
      'Combo Reset!',
      'danger'
    );

    if (this.lives <= 0) {
      this.triggerCaughtGameOver(npc);
    }
  }

  private executeSuccessfulBump(npc: RunnerNpc, dx: number, dz: number): void {
    const profile = NPC_PROFILES[npc.archetype];
    const isPerfect =
      this.dashTimer > 0.08 && this.dashTimer < 0.25 && !this.dashHitSomething;
    this.dashHitSomething = true;

    this.bumps += 1;
    this.combo += 1;
    this.comboTimer = 4.8;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    if (isPerfect) this.perfectBumps += 1;

    const multiplier = getComboMultiplier(this.combo);
    const basePts = profile.basePoints + (isPerfect ? 60 : 0);
    const totalPts = basePts * multiplier;
    this.score += totalPts;

    // Knockback physics
    const len = Math.max(0.01, Math.hypot(dx, dz));
    const knockForce = npc.archetype === 'sumo' ? 14.5 : 10.5;
    npc.state = 'knocked';
    npc.stateTimer = 0.9;
    npc.knockVel.set((dx / len) * knockForce, 0, (dz / len) * knockForce - 3);
    npc.spinRate = (Math.random() < 0.5 ? 1 : -1) * 15;

    npc.speechLine = pickRandomDialogue(npc.archetype, 'bump');
    npc.speechTimer = 1.75;
    npc.speechCooldown = 4.0;
    npc.speechStyle = 'speech';
    npc.speechIsBump = true;

    // Comic Starburst
    _v3.copy(this.playerPos).lerp(npc.pos, 0.55);
    _v3.y = 1.35;
    this.spawnStarburst(_v3);

    // Special Archetype Effects!
    const isChikan = npc.archetype === 'chikan_otoko';
    if (isChikan) {
      this.lives = Math.min(this.maxLives, this.lives + 1);
      soundEngine.playExtraLife();
      voiceOverEngine.playMilestone('chikan_bust');
      haptics.sumoSmash();
    } else if (npc.archetype === 'ramen_customer') {
      if (npc.model.ramenBowl) npc.model.ramenBowl.visible = false;
      this.npcManager.spawnRamenExplosion(npc.pos);
      soundEngine.playRamenSplash();
    } else if (npc.archetype === 'sumo') {
      this.triggerSumoSmash(npc.pos, multiplier);
    } else {
      soundEngine.playCartoonBump(this.combo, isPerfect);
    }

    // Japanese Voice-Over Clips for High-Combo Milestones (replaces static center-screen text banners!)
    const voiceMilestone = getComboVoiceMilestone(this.combo);
    if (!isChikan && npc.archetype !== 'sumo' && voiceMilestone) {
      soundEngine.playComboMilestone();
      voiceOverEngine.playMilestone(voiceMilestone);
    }

    this.shakeIntensity =
      npc.archetype === 'sumo'
        ? 0.52
        : isChikan
          ? 0.44
          : isPerfect
            ? 0.34
            : 0.22;
    if (npc.archetype !== 'sumo' && !isChikan) {
      haptics.bump(isPerfect, this.combo);
    }

    const label = `+${totalPts}!`;
    const sub = isChikan
      ? `+1 EXTRA LIFE! · x${multiplier}`
      : npc.archetype === 'sumo'
        ? `SUMO SMASH! x${multiplier}`
        : isPerfect
          ? `PERFECT! x${multiplier}`
          : multiplier > 1
            ? `${profile.label} · x${multiplier}`
            : profile.label;
    this.emitWorldPopup(
      _v3,
      label,
      sub,
      npc.archetype === 'sumo'
        ? 'sumo'
        : isChikan || isPerfect
          ? 'perfect'
          : 'score'
    );
  }

  private triggerSumoSmash(origin: THREE.Vector3, multiplier: number): void {
    soundEngine.playSumoSmash();
    voiceOverEngine.playMilestone('sumo_smash');
    haptics.sumoSmash();
    this.npcManager.triggerSumoShockwave(origin);

    // Knock back all nearby target/bonus NPCs within 7.5m!
    let chainBonus = 0;
    for (const other of this.npcManager.getAllNpcs()) {
      if (!other.active || other.state === 'knocked') continue;
      if (other.category !== 'target' && other.category !== 'bonus') continue;
      const d = Math.hypot(other.pos.x - origin.x, other.pos.z - origin.z);
      if (d < 7.5) {
        other.state = 'knocked';
        other.stateTimer = 0.9;
        const odx = other.pos.x - origin.x;
        const odz = other.pos.z - origin.z;
        const olen = Math.max(0.1, Math.hypot(odx, odz));
        other.knockVel.set((odx / olen) * 12, 0, (odz / olen) * 12 - 2);
        other.spinRate = 16;
        if (other.archetype === 'ramen_customer') {
          if (other.model.ramenBowl) other.model.ramenBowl.visible = false;
          this.npcManager.spawnRamenExplosion(other.pos);
        }
        this.bumps += 1;
        chainBonus += 150 * multiplier;
      }
    }
    if (chainBonus > 0) {
      this.score += chainBonus;
      this.emitWorldPopup(
        origin,
        `+${chainBonus}!`,
        'SHOCKWAVE CHAIN!',
        'sumo'
      );
    }
  }

  private checkTicketGates(): void {
    for (const gate of this.world.gateTriggers) {
      const key = `${gate.x}-${gate.z}`;
      if (this.triggeredGates.has(key)) continue;
      if (Math.hypot(this.playerPos.x - gate.x, this.playerPos.z - gate.z) < 1.8) {
        this.triggeredGates.add(key);
        soundEngine.playTicketGateBeep();
      }
    }
  }

  private checkEscalatorBoosts(): void {
    for (const strip of this.world.escalatorStrips) {
      if (
        this.targetLane === strip.lane &&
        this.playerPos.z <= strip.maxZ &&
        this.playerPos.z >= strip.minZ
      ) {
        if (this.escalatorBoostTimer <= 0.1) {
          soundEngine.playDodgeBonus();
          this.emitWorldPopup(this.playerPos, 'TURBO!', 'Escalator Boost!', 'dodge');
        }
        this.escalatorBoostTimer = 0.45;
        break;
      }
    }
  }

  private beginTrainFinale(outcome: 'caught_train' | 'missed_train'): void {
    this.mode = 'finale';
    this.finaleOutcome = outcome;
    this.finaleTimer = 0;
    soundEngine.stopStationAmbience();
    haptics.gameOver(outcome);

    if (outcome === 'caught_train') {
      // Time bonus for catching the 08:45 Express early!
      const timeBonus = Math.round(this.timeRemaining * 40);
      this.score += 500 + timeBonus;
      this.comboBanner = 'BOARDED 08:45 EXPRESS!';
      this.comboBannerTimer = 2.4;
      soundEngine.playTrainHornVictory();
      this.emitWorldPopup(
        this.playerPos,
        `+${500 + timeBonus}!`,
        'TRAIN CATCH BONUS!',
        'perfect'
      );
    } else {
      this.comboBanner = 'THE 08:45 TRAIN DEPARTED!';
      this.comboBannerTimer = 2.4;
      soundEngine.playTrainMissedSad();
    }
    this.pushHudSnapshot();
  }

  private stepFinale(delta: number, elapsed: number): void {
    this.finaleTimer += delta;
    this.world.updateFinaleTrain(this.finaleOutcome, this.finaleTimer, delta);

    if (this.finaleOutcome === 'caught_train') {
      // Leap onto Platform 14 Shinkansen boarding portal (x = 7.4, z = -520)
      if (this.finaleTimer < 0.75) {
        const t = this.finaleTimer / 0.75;
        this.playerPos.x = THREE.MathUtils.lerp(this.playerPos.x, 7.6, delta * 7);
        this.playerPos.z = THREE.MathUtils.lerp(this.playerPos.z, -520, delta * 7);
        this.playerPos.y = Math.sin(t * Math.PI) * 1.4;
        this.playerModel.root.position.copy(this.playerPos);
        this.playerModel.root.rotation.y = Math.PI * 0.5;
      } else {
        // Inside train departing smoothly
        this.playerModel.root.visible = false;
      }
      // Dramatic platform camera panning to watch Shinkansen depart!
      _v1.set(2.2, 3.6, -509);
      this.camera.position.lerp(_v1, 1 - Math.exp(-5 * delta));
      _v2.set(7.5, 1.8, -524 - Math.max(0, this.finaleTimer - 0.6) * 14);
      this.camera.lookAt(_v2);
    } else {
      // Missed train: player slumps in disbelief while train leaves Platform 14 in the distance!
      this.playerModel.rig.position.y = THREE.MathUtils.damp(
        this.playerModel.rig.position.y,
        -0.45,
        8,
        delta
      );
      this.playerModel.rig.rotation.x = THREE.MathUtils.damp(
        this.playerModel.rig.rotation.x,
        0.55 + Math.sin(elapsed * 8) * 0.05,
        8,
        delta
      );
      this.playerModel.root.position.copy(this.playerPos);

      _v1.set(this.playerPos.x + 2.6, 2.5, this.playerPos.z + 4.8);
      this.camera.position.lerp(_v1, 1 - Math.exp(-5 * delta));
      _v2.set(this.playerPos.x + 1.2, 1.1, this.playerPos.z - 8);
      this.camera.lookAt(_v2);
    }

    if (this.finaleTimer >= 2.25) {
      this.playerModel.root.visible = true;
      this.finishFinale();
    }
  }

  private finishFinale(): void {
    this.mode = 'gameover';
    const prevBest = this.callbacks.getBestScore();
    const best = Math.max(this.score, prevBest);
    const dist = Math.min(TOTAL_TRACK_DISTANCE, Math.round(Math.max(0, -this.playerPos.z)));

    if (this.finaleOutcome === 'caught_train') {
      this.callbacks.onGameOver({
        score: this.score,
        bestScore: best,
        isNewBest: this.score > prevBest && this.score > 0,
        bumps: this.bumps,
        maxCombo: this.maxCombo,
        perfectBumps: this.perfectBumps,
        obstaclesDodged: this.obstaclesDodged,
        distanceMeters: TOTAL_TRACK_DISTANCE,
        totalMeters: TOTAL_TRACK_DISTANCE,
        timeRemaining: this.timeRemaining,
        outcome: 'caught_train',
        headline: 'CAUGHT THE 08:45 EXPRESS!',
        reason: `You blasted through Tokyo Station with ${this.timeRemaining.toFixed(1)}s to spare and leaped aboard the Shinkansen!`,
      });
    } else {
      this.callbacks.onGameOver({
        score: this.score,
        bestScore: best,
        isNewBest: this.score > prevBest && this.score > 0,
        bumps: this.bumps,
        maxCombo: this.maxCombo,
        perfectBumps: this.perfectBumps,
        obstaclesDodged: this.obstaclesDodged,
        distanceMeters: dist,
        totalMeters: TOTAL_TRACK_DISTANCE,
        timeRemaining: 0,
        outcome: 'missed_train',
        headline: 'TRAIN LEFT WITHOUT YOU!',
        reason: `The 08:45 Shinkansen doors slammed shut at ${dist}m / ${TOTAL_TRACK_DISTANCE}m!`,
      });
    }
  }

  private triggerCaughtGameOver(npc: RunnerNpc): void {
    this.mode = 'gameover';
    npc.speechLine = pickRandomDialogue(npc.archetype, 'bump');
    npc.speechTimer = 3.0;
    npc.speechStyle = 'speech';
    npc.speechIsBump = true;
    this.pushHudSnapshot();
    soundEngine.stopStationAmbience();
    soundEngine.playPoliceWhistleGameOver();
    haptics.gameOver('caught');

    this.shakeIntensity = 0.58;
    const profile = NPC_PROFILES[npc.archetype];
    const prevBest = this.callbacks.getBestScore();
    const best = Math.max(this.score, prevBest);
    const dist = Math.min(TOTAL_TRACK_DISTANCE, Math.round(Math.max(0, -this.playerPos.z)));

    this.callbacks.onGameOver({
      score: this.score,
      bestScore: best,
      isNewBest: this.score > prevBest && this.score > 0,
      bumps: this.bumps,
      maxCombo: this.maxCombo,
      perfectBumps: this.perfectBumps,
      obstaclesDodged: this.obstaclesDodged,
      distanceMeters: dist,
      totalMeters: TOTAL_TRACK_DISTANCE,
      timeRemaining: this.timeRemaining,
      outcome: 'caught',
      headline: profile.gameOverHeadline || 'BUSTED AT TOKYO STATION!',
      reason:
        profile.gameOverReason ||
        `You were stopped by ${profile.label} at ${dist}m!`,
      hitArchetype: npc.archetype,
    });
  }

  private spawnStarburst(pos: THREE.Vector3): void {
    const mat = new THREE.SpriteMaterial({
      map: this.textures.starburst,
      transparent: true,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(pos);
    sprite.scale.set(1.35, 1.35, 1);
    sprite.renderOrder = 20;
    this.scene.add(sprite);
    this.starbursts.push({ sprite, age: 0, duration: 0.42 });
  }

  private emitWorldPopup(
    worldPos: THREE.Vector3,
    text: string,
    subtext: string | undefined,
    variant: FloatingPopup['variant']
  ): void {
    _proj.copy(worldPos);
    _proj.y += 1.4;
    _proj.project(this.camera);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const sx = THREE.MathUtils.clamp(((_proj.x + 1) / 2) * w, 72, w - 72);
    const sy = THREE.MathUtils.clamp(((-_proj.y + 1) / 2) * h, 72, h - 105);

    this.callbacks.onPopup({
      id: this.popupSeq++,
      x: sx,
      y: sy,
      text,
      subtext,
      variant,
      createdAt: performance.now(),
    });
  }

  private updateCamera(delta: number): void {
    const sens = this.settings.cameraSensitivity;
    const followDist = 5.6;
    const followHeight = 3.55 + this.playerPos.y * 0.4;

    _v1.set(
      this.playerPos.x * 0.72,
      followHeight,
      this.playerPos.z + followDist
    );

    const dampRate = 6.5 + sens * 3.5;
    this.camPos.x = THREE.MathUtils.damp(this.camPos.x, _v1.x, dampRate, delta);
    this.camPos.y = THREE.MathUtils.damp(this.camPos.y, _v1.y, dampRate, delta);
    this.camPos.z = _v1.z; // Lock Z tracking cleanly at runner speed

    _v2.set(
      this.playerPos.x * 0.55,
      1.55 + this.playerPos.y * 0.35,
      this.playerPos.z - 8.5
    );
    this.camLookAt.lerp(_v2, 1 - Math.exp(-10 * delta));

    this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 10, delta);
    this.camera.position.copy(this.camPos);
    if (this.shakeIntensity > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
    }

    // Dynamic speed FOV!
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const baseFov = w < h ? 70 : 58;
    const speedExtra = THREE.MathUtils.clamp((this.currentForwardSpeed - 8.6) * 0.9, 0, 8);
    const targetFov =
      this.dashTimer > 0
        ? baseFov + speedExtra + 6
        : baseFov + speedExtra;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 9, delta);
      this.camera.updateProjectionMatrix();
    }

    this.camera.lookAt(this.camLookAt);
  }

  private pushHudSnapshot(): void {
    const distMeters = Math.min(TOTAL_TRACK_DISTANCE, Math.max(0, -this.playerPos.z));
    const progressRatio = THREE.MathUtils.clamp(distMeters / TOTAL_TRACK_DISTANCE, 0, 1);
    const zone = this.world.getZoneAtDistance(distMeters);
    const isFinalSprint = distMeters >= 435 || this.timeRemaining <= 14;

    let minDangerDist = Infinity;
    let nearestLabel: string | null = null;
    for (const npc of this.npcManager.getAllNpcs()) {
      if (!npc.active) continue;
      if (npc.category !== 'dangerous' && npc.category !== 'chaser') continue;
      const d = Math.hypot(npc.pos.x - this.playerPos.x, npc.pos.z - this.playerPos.z);
      if (d < minDangerDist) {
        minDangerDist = d;
        nearestLabel = NPC_PROFILES[npc.archetype].label;
      }
    }

    const dangerLevel =
      minDangerDist < 7.5
        ? THREE.MathUtils.clamp((7.5 - minDangerDist) / 5.5, 0, 1)
        : 0;

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const speechBubbles: NpcBubble[] = [];

    for (const npc of this.npcManager.getAllNpcs()) {
      if (!npc.active || npc.speechTimer <= 0 || !npc.speechLine) continue;
      _proj.set(
        npc.pos.x,
        npc.pos.y + npc.model.rig.position.y + 2.35,
        npc.pos.z
      );
      _proj.project(this.camera);
      if (_proj.z < -1 || _proj.z > 1) continue;
      const sx = ((_proj.x + 1) / 2) * w;
      const sy = ((-_proj.y + 1) / 2) * h;
      if (sx < 40 || sx > w - 40 || sy < 50 || sy > h - 95) continue;

      speechBubbles.push({
        npcId: npc.id,
        x: sx,
        y: sy,
        jp: npc.speechLine.jp,
        gloss: npc.speechLine.gloss,
        style: npc.speechStyle,
        isDangerous: npc.category === 'dangerous' || npc.category === 'chaser',
        isBump: npc.speechIsBump,
      });
    }

    this.callbacks.onHudUpdate({
      score: this.score,
      bumps: this.bumps,
      combo: this.combo,
      comboName: getComboTitle(this.combo),
      multiplier: getComboMultiplier(this.combo),
      comboTimerRatio: this.combo > 0 ? this.comboTimer / 4.8 : 0,
      maxCombo: this.maxCombo,
      perfectBumps: this.perfectBumps,
      obstaclesDodged: this.obstaclesDodged,
      timeRemaining: this.timeRemaining,
      distanceMeters: Math.round(distMeters),
      totalMeters: TOTAL_TRACK_DISTANCE,
      progressRatio,
      currentZoneName: zone.name,
      currentZoneJapanese: zone.japaneseName,
      lives: this.lives,
      maxLives: this.maxLives,
      dangerLevel,
      nearestDangerLabel: dangerLevel > 0.15 ? nearestLabel : null,
      chaserActive: this.chaserActive,
      isFinalSprint,
      warningMessage: this.warningMessage,
      comboBanner: this.comboBanner,
      dashCooldownRatio: this.dashCooldown / 0.42,
      speedKmh: Math.round(this.currentForwardSpeed * 2.8),
      isJumping: !this.isGrounded,
      isSliding: this.slideTimer > 0,
      speechBubbles,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    soundEngine.stopStationAmbience();
    voiceOverEngine.stop();
    haptics.stop();

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);

    this.npcManager.dispose();
    this.textures.dispose();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else if (mesh.material) {
          mesh.material.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
