import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  ArticulatedCharacter,
  buildAmericanFootballMesh,
  buildAmericanGaijinModel,
  buildBeerBottlePickupMesh,
  buildDrunkSalarymanModel,
  buildSakeBottlePickupMesh,
  buildSamuraiModel,
  buildSchoolKidModel,
  buildWeedPickupMesh,
} from './characterFactory';
import { BumpingManPlayerAdapter } from './bumpingManPlayerAdapter';
import {
  buildRunnerWorld,
  LANE_XS,
  PropDestructionEvent,
  RunnerObstacle,
  RunnerWorldResult,
} from './runnerWorld';
import { PropDestructionSystem, PropImpactContext } from './propDestructionSystem';
import {
  CrowdDensityTier,
  NpcManager,
  PairCollisionEvent,
  RunnerNpc,
} from './npcSystem';
import {
  Stage1ImpactStrength,
  Stage1VfxSystem,
} from './stage1VfxSystem';
import { Stage1LivingCrowdSystem } from './stage1LivingCrowd';
import {
  COMBO_RESET_SECONDS,
  ComboScoringSystem,
  getComboMultiplier,
  getStage1ComboTierLabel,
} from './npcComboScoring';
import { createStationTextures, StationTextureSet } from './textures';
import {
  ResourceManifestItemResult,
  ResourceManifestReport,
  verifyAndRepairTextureSet,
} from './resourceManifest';
import {
  DailyChallengeConfig,
  DrunkGearPiece,
  FloatingPopup,
  GaijinGearPiece,
  GaijinPickupKind,
  GameOverSummary,
  GameSettings,
  getLevelById,
  HudSnapshot,
  LevelDefinition,
  LevelId,
  NPC_PROFILES,
  NpcBubble,
  PlayerCharacterId,
  QualityPreset,
  RadioStationId,
  ResolvedQualityTier,
  SamuraiArmorPiece,
  Stage1ClothPiece,
  Stage2ClothPiece,
} from '../types/game';
import {
  detectHardwareTier,
  getQualityProfileConfig,
  QualityProfileConfig,
  resolveQualityTier,
} from './qualityProfile';
import { toDailyWorldOptions } from './dailyChallenge';
import { pickRandomDialogue } from './npcDialogue';
import { soundEngine } from '../audio/soundEngine';
import { voiceOverEngine, VoiceMilestoneId } from '../audio/voiceOverEngine';
import { npcVoiceSfxManager } from '../audio/npcVoiceSfxManager';
import { haptics } from '../utils/haptics';

// Pre-allocated math helpers outside the render loop (zero GC)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _proj = new THREE.Vector3();

const DRUNK_VISION_SHADER = {
  name: 'DrunkWobbleChromaticShader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uIntensity: { value: 0 },
    uWeedIntensity: { value: 0 },
    uAspect: { value: 1.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uIntensity;
    uniform float uWeedIntensity;
    uniform float uAspect;
    varying vec2 vUv;

    void main() {
      vec2 centered = vUv - 0.5;
      float edgeDist = length(centered);
      float aspectDist = length(centered * vec2(uAspect, 1.0));

      float totalWarp = uIntensity + uWeedIntensity * 0.42;

      // Subtle liquid-sway viewport distortion (gentler near center, stronger toward edges)
      float edgeMask = smoothstep(0.05, 0.72, edgeDist);
      float warpWeight = totalWarp * (0.28 + 0.72 * edgeMask);
      float wobbleX =
        sin(vUv.y * 7.2 + uTime * 2.4) * 0.0052 +
        cos(vUv.x * 4.8 - uTime * 1.7) * 0.0028;
      float wobbleY =
        cos(vUv.x * 6.4 + uTime * 2.1) * 0.0044 +
        sin(vUv.y * 4.2 + uTime * 2.9) * 0.0024;
      vec2 warpedUv = clamp(vUv + vec2(wobbleX, wobbleY) * warpWeight, 0.001, 0.999);

      // Wobbly radial chromatic aberration shift that intensifies without sake (or gentle dreamy shimmer for weed)
      vec2 radialDir = edgeDist > 0.0001 ? centered / edgeDist : vec2(1.0, 0.0);
      vec2 swirlDir = vec2(
        sin(uTime * 3.1 + vUv.y * 4.5),
        cos(uTime * 2.6 + vUv.x * 4.5)
      );
      float caBase = (0.0022 + 0.0175 * aspectDist) * (uIntensity + uWeedIntensity * 0.34);
      float breath = 0.82 + 0.28 * sin(uTime * 2.3);
      vec2 shift = (radialDir * breath + swirlDir * 0.42) * caBase;

      vec2 uvR = clamp(warpedUv + shift, 0.001, 0.999);
      vec2 uvG = warpedUv;
      vec2 uvB = clamp(warpedUv - shift, 0.001, 0.999);

      float r = texture2D(tDiffuse, uvR).r;
      vec4 centerSample = texture2D(tDiffuse, uvG);
      float b = texture2D(tDiffuse, uvB).b;
      vec3 col = vec3(r, centerSample.g, b);

      if (uWeedIntensity > 0.001) {
        vec3 emeraldHaze = col * vec3(0.72, 1.18, 0.80) + vec3(0.02, 0.09, 0.04) * smoothstep(0.18, 0.85, edgeDist);
        col = mix(col, emeraldHaze, clamp(uWeedIntensity * 0.52, 0.0, 0.62));
      }

      gl_FragColor = vec4(col, centerSample.a);
    }
  `,
};

const CINEMATIC_GRADE_SHADER = {
  name: 'CinematicStationGradeShader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uContrast: { value: 1.07 },
    uSaturation: { value: 1.12 },
    uVignette: { value: 0.22 },
    uWarmTint: { value: new THREE.Vector3(1.03, 1.0, 0.96) },
    uShadowCool: { value: new THREE.Vector3(0.0, 0.012, 0.032) },
    uSpeedEdgeIntensity: { value: 0.0 },
    uImpactPulse: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignette;
    uniform vec3 uWarmTint;
    uniform vec3 uShadowCool;
    uniform float uSpeedEdgeIntensity;
    uniform float uImpactPulse;
    varying vec2 vUv;

    void main() {
      vec2 centered = vUv - 0.5;
      float edgeDist = length(centered);
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;

      // Subtle Stage 1 peripheral speed-fringe accent on hardware GPUs (0.0 outside Stage 1)
      if (uSpeedEdgeIntensity > 0.001) {
        float fringeMask = smoothstep(0.36, 0.82, edgeDist) * uSpeedEdgeIntensity;
        vec2 radialDir = edgeDist > 0.0001 ? centered / edgeDist : vec2(0.0);
        vec2 shift = radialDir * (0.0045 * fringeMask);
        float rSample = texture2D(tDiffuse, clamp(vUv + shift, 0.001, 0.999)).r;
        float bSample = texture2D(tDiffuse, clamp(vUv - shift, 0.001, 0.999)).b;
        col = mix(col, vec3(rSample, col.g, bSample), clamp(fringeMask * 0.72, 0.0, 0.75));
      }

      // Preserve crisp highlight saturation & warm-cool twilight separation in linear space
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);
      col = max(vec3(0.0), (col - 0.18) * uContrast + 0.18);

      float shadowMask = 1.0 - smoothstep(0.04, 0.45, luma);
      float highlightMask = smoothstep(0.35, 1.15, luma);
      col += uShadowCool * shadowMask;
      col *= mix(vec3(1.0), uWarmTint, highlightMask);

      // Subtle Stage 1 peripheral impact energy flash (0.0 outside Stage 1)
      if (uImpactPulse > 0.001) {
        float pulseMask = smoothstep(0.32, 0.85, edgeDist) * uImpactPulse;
        col += vec3(0.22, 0.16, 0.08) * pulseMask;
      }

      // Subtle optical edge vignette framing the concourse perspective
      float vig = 1.0 - dot(centered, centered) * (uVignette + uSpeedEdgeIntensity * 0.08);
      col *= clamp(vig, 0.62, 1.0);

      gl_FragColor = vec4(max(vec3(0.0), col), tex.a);
    }
  `,
};

interface StarburstEffect {
  sprite: THREE.Sprite;
  age: number;
  duration: number;
}

interface VomitParticle {
  mesh: THREE.Mesh;
  active: boolean;
  vel: THREE.Vector3;
  age: number;
  life: number;
  landed: boolean;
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

export class GameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private colorGradePass: ShaderPass | null = null;
  private drunkPass: ShaderPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: StationTextureSet;
  private resourceManifestReport: ResourceManifestReport | null = null;
  private world: RunnerWorldResult;
  private npcManager: NpcManager;
  private stage1Vfx: Stage1VfxSystem;
  private stage1LivingCrowd: Stage1LivingCrowdSystem;
  private propDestruction: PropDestructionSystem;
  private bumpingManAdapter: BumpingManPlayerAdapter;
  private bumpingManModel: ArticulatedCharacter;
  private schoolKidModel: ArticulatedCharacter;
  private samuraiModel: ArticulatedCharacter;
  private drunkSalarymanModel: ArticulatedCharacter;
  private americanGaijinModel: ArticulatedCharacter;
  private playerModel: ArticulatedCharacter;
  private currentLevel: LevelDefinition = getLevelById('tokyo-station');
  private activeDailyChallenge: DailyChallengeConfig | null = null;
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private sunFillLight: THREE.DirectionalLight;
  private impactLight: THREE.PointLight;
  private playerLaneHalo: THREE.Mesh;
  private speedLines: THREE.Mesh[] = [];
  private speedLineGeo: THREE.BoxGeometry;
  private speedLineMat: THREE.MeshBasicMaterial;
  private atmosphereMotes: THREE.Points;
  private atmosphereGeo: THREE.BufferGeometry;
  private atmosphereMat: THREE.PointsMaterial;

  private isSoftwareGl: boolean;
  private contextLost = false;
  private detectedQualityTier: ResolvedQualityTier;
  private qualityConfig: QualityProfileConfig;
  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private lastTickMs = 0;
  private fpsFrames = 0;
  private fpsAccum = 0;
  private currentFps = 60;

  private mode: 'menu' | 'playing' | 'paused' | 'finale' | 'gameover' = 'menu';
  private finaleOutcome: 'caught_train' | 'missed_train' = 'caught_train';
  private finaleTimer = 0;
  private finaleDoorsClosedChimed = false;
  private finaleFadeRatio = 0;
  private finaleStartPos = new THREE.Vector3();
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
  private bumpVisualTimer = 0;
  private bumpVisualSeq = 0;
  private bumpVisualSide: -1 | 1 = 1;
  private slashAnimTimer = 0;
  private ceilingBonkCooldown = 0;
  private lastKawaiiVoiceAt = 0;
  private lastDangerCryAt = 0;
  private stumbleTimer = 0;
  private invulnTimer = 0;
  private escalatorBoostTimer = 0;
  private sprintHeld = false;
  private keySprintHeld = false;

  // Stage 4 Drunk Salaryman & Stage 5 Shibuya Pickups state
  private sakePickups: Array<{
    mesh: THREE.Group;
    x: number;
    y: number;
    z: number;
    kind: GaijinPickupKind;
    collected: boolean;
  }> = [];
  private sakeMeter = 100;
  private sakeCollected = 0;
  private drunkSwayPhase = 0;
  private spinBurstTimer = 0;
  private spinBurstCooldown = 4.2;
  private spinDirection: -1 | 1 = 1;
  private trackFallPhase: 'none' | 'falling' | 'train_hit' = 'none';
  private trackFallSide: 'left' | 'right' = 'right';
  private trackFallTimer = 0;
  private lastEdgeWarnAt = 0;
  private lastLowSakeWarnAt = 0;
  private stageIntroTimer = 0;
  private drunkRunClock = 0;
  private recentSakeTimestamps: number[] = [];
  private vomitTimer = 0;
  private vomitEmitCooldown = 0;
  private vomitVoiceTimer = 0;
  private vomitParticles: VomitParticle[] = [];
  private vomitGeo: THREE.SphereGeometry;
  private vomitMat: THREE.MeshStandardMaterial;
  private timeSinceLastSake = 0;
  private drunkShaderIntensity = 0;

  // Stage 5 American Gaijin state
  private gaijinGearState: Record<GaijinGearPiece, boolean> = {
    helmet: true,
    pads: true,
    jersey: true,
    cleats: true,
  };
  private gearBrokenCount = 0;
  private gaijinGearLossCooldown = 0;
  private gaijinGearHitsBuffer = 0;
  private fumbleActive = false;
  private fumblePos = new THREE.Vector3();
  private fumbleVel = new THREE.Vector3();
  private fumbleTimer = 0;
  private fumbleCooldown = 0;
  private fumbleBallMesh: THREE.Group | null = null;
  private fumbleRingMesh: THREE.Mesh | null = null;
  private pickupsConsumed = 0;
  private gaijinRageTimer = 0;
  private gaijinWeedTimer = 0;
  private weedShaderIntensity = 0;
  private weedSmokeCooldown = 0;
  private trainCrossingAlert: string | null = null;
  private lastCrossingWarnText: string | null = null;
  private lastCrossingBellAt = 0;

  // Stage 3 Samurai detachable armor & parry stats
  private samuraiArmorState: Record<SamuraiArmorPiece, boolean> = {
    kabuto: true,
    do: true,
    sode: true,
    suneate: true,
  };
  private samuraiArmorLostCount = 0;
  private samuraiDeflects = 0;

  // Stage 1, 2 & 4 comedic clothing / item loss state
  private stage1ClothesState: Record<Stage1ClothPiece, boolean> = {
    cap: true,
    jacket: true,
    shorts: true,
  };
  private stage2ClothesState: Record<Stage2ClothPiece, boolean> = {
    phone: true,
    backpack: true,
    uniform: true,
    blue_bikini: true,
    pink_heart: true,
    cute_prints: true,
  };
  private stage2StripLevel = 0;
  private stage2CutePrintIdx = 0;
  private drunkGearState: Record<DrunkGearPiece, boolean> = {
    phone: true,
    jacket: true,
    tie: true,
    glasses: true,
  };
  private vomitDropStep = 0;
  private kanjiBannerTimer = 0;
  private kanjiBannerDuration = 1.75;
  private kanjiBannerPayload: {
    kanji: string;
    romaji: string;
    sub: string;
    tone: 'hen' | 'saikou' | 'recover';
  } | null = null;

  // Combo Abilities & Impact Polish
  private comboCharge = 0; // 0..100
  private feverTimer = 0;
  private shieldActive = false;
  private shakeTrauma = 0; // 0..1.2
  private shakeRoll = 0;
  private hitstopTimer = 0;
  private crashFlashTimer = 0;
  private bumpFlashTimer = 0;
  private samuraiSlashFlashTimer = 0;
  private lastDensityTier: CrowdDensityTier = 'NORMAL';

  // Joystick continuous-step helpers
  private joyInput = new THREE.Vector2(0, 0);
  private joyLaneCooldown = 0;
  private joyJumpLatched = false;
  private joySlideLatched = false;
  private keyInput = new THREE.Vector2(0, 0);

  // Camera state (low over-the-shoulder arcade chase perspective)
  private camPos = new THREE.Vector3(0, 2.55, 5.45);
  private camLookAt = new THREE.Vector3(0, 1.5, -13.5);
  private shakeIntensity = 0;
  private lateralBank = 0;
  private stageBaseExposure = 0.88;
  private stage1BaseBloom = 0.12;
  private stage1BloomBoost = 0;
  private stage1ShaderPulse = 0;
  private stage1CamFovPunch = 0;
  private stage1CamLandingDip = 0;
  private stage1CamImpulseX = 0;
  private stage1CamImpulseZ = 0;
  private envProbeCache = new Map<string, THREE.Texture>();

  // Separated Combo & Scoring Subsystem
  private comboSystem = new ComboScoringSystem();
  private get score(): number {
    return this.comboSystem.score;
  }
  private set score(v: number) {
    this.comboSystem.score = v;
  }
  private get bumps(): number {
    return this.comboSystem.bumps;
  }
  private set bumps(v: number) {
    this.comboSystem.bumps = v;
  }
  private get chops(): number {
    return this.comboSystem.chops;
  }
  private set chops(v: number) {
    this.comboSystem.chops = v;
  }
  private get combo(): number {
    return this.comboSystem.combo;
  }
  private set combo(v: number) {
    this.comboSystem.combo = v;
  }
  private get comboTimer(): number {
    return this.comboSystem.comboTimer;
  }
  private set comboTimer(v: number) {
    this.comboSystem.comboTimer = v;
  }
  private get maxCombo(): number {
    return this.comboSystem.maxCombo;
  }
  private set maxCombo(v: number) {
    this.comboSystem.maxCombo = v;
  }
  private get perfectBumps(): number {
    return this.comboSystem.perfectBumps;
  }
  private set perfectBumps(v: number) {
    this.comboSystem.perfectBumps = v;
  }
  private obstaclesDodged = 0;
  private lives = 3;
  private maxLives = 5;
  private timeRemaining = this.currentLevel.durationSeconds;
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
    voiceOverEngine.setVolume(settings.voiceVolume);
    npcVoiceSfxManager.setEnabled(settings.voiceOvers);
    npcVoiceSfxManager.setVolume(settings.voiceVolume);

    const glProbe = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl =
          probeCanvas.getContext('webgl2') ??
          probeCanvas.getContext('webgl') ??
          (probeCanvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
        if (!gl) return { software: true, gpu: '' };
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param) ?? '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return {
          software: /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu),
          gpu,
        };
      } catch {
        return { software: true, gpu: '' };
      }
    })();
    this.isSoftwareGl = glProbe.software;
    this.detectedQualityTier = detectHardwareTier(glProbe.gpu, this.isSoftwareGl);
    const initialTier = resolveQualityTier(settings.qualityPreset, this.detectedQualityTier);
    this.qualityConfig = getQualityProfileConfig(initialTier, this.isSoftwareGl);

    this.renderer = this.createResilientRenderer(
      !this.isSoftwareGl && initialTier === 'high'
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, this.qualityConfig.pixelRatioCap)
    );
    this.renderer.shadowMap.enabled = this.qualityConfig.enableShadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.addEventListener(
      'webglcontextlost',
      this.handleContextLost,
      false
    );
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.handleContextRestored,
      false
    );
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x111827);
    this.scene.fog = new THREE.FogExp2(0x111827, 0.008);

    this.camera = new THREE.PerspectiveCamera(
      60,
      w / h,
      0.1,
      this.qualityConfig.cameraFar
    );
    this.camera.position.copy(this.camPos);

    // Custom Tokyo Station PMREM Environment for crisp realistic reflections (falls back safely to null)
    let envVerified = false;
    try {
      const envTex = this.getStageEnvironmentTexture('tokyo-station');
      if (envTex) {
        this.scene.environment = envTex;
        envVerified = true;
      }
    } catch (err) {
      console.warn('[ResourceManifest] Environment PMREM fallback active:', err);
      this.scene.environment = null;
    }

    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x524034, 1.08);
    this.scene.add(this.hemiLight);

    const shadowRes = initialTier === 'high' ? 2048 : 1024;
    this.keyLight = new THREE.DirectionalLight(0xffc278, 1.95);
    this.keyLight.position.set(16, 17, 10);
    this.keyLight.castShadow = this.qualityConfig.enableShadows;
    this.keyLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 56;
    this.keyLight.shadow.camera.left = -12;
    this.keyLight.shadow.camera.right = 12;
    this.keyLight.shadow.camera.top = 20;
    this.keyLight.shadow.camera.bottom = -22;
    this.keyLight.shadow.bias = -0.00035;
    this.keyLight.shadow.normalBias = 0.024;
    this.keyLight.shadow.radius = 2.5;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 1.32);
    this.rimLight.position.set(-14, 12, -18);
    this.scene.add(this.rimLight);

    this.sunFillLight = new THREE.DirectionalLight(0xff9f59, 1.05);
    this.sunFillLight.position.set(18, 4.5, -8);
    this.scene.add(this.sunFillLight);

    if (!this.isSoftwareGl) {
      try {
        this.composer = new EffectComposer(this.renderer);
        this.composer.setPixelRatio(this.renderer.getPixelRatio());
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.bloomPass = new UnrealBloomPass(
          new THREE.Vector2(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2))),
          0.26,
          0.38,
          0.9
        );
        this.bloomPass.enabled = this.qualityConfig.enableBloom;
        this.composer.addPass(this.bloomPass);
        this.colorGradePass = new ShaderPass(CINEMATIC_GRADE_SHADER);
        this.colorGradePass.enabled = true;
        this.composer.addPass(this.colorGradePass);
        this.drunkPass = new ShaderPass(DRUNK_VISION_SHADER);
        this.drunkPass.uniforms.uAspect.value = w / Math.max(1, h);
        this.drunkPass.enabled = false;
        this.composer.addPass(this.drunkPass);
        this.composer.addPass(new OutputPass());
      } catch (err) {
        console.warn('[GameEngine] Post-processing fallback active:', err);
        this.colorGradePass?.dispose();
        this.drunkPass?.dispose();
        this.composer?.dispose();
        this.composer = null;
        this.bloomPass = null;
        this.colorGradePass = null;
        this.drunkPass = null;
      }
    }

    this.applyStageLighting('tokyo-station');

    const targetAniso = Math.min(
      this.renderer.capabilities.getMaxAnisotropy(),
      this.qualityConfig.maxAnisotropy
    );
    const textureManifestCheck = verifyAndRepairTextureSet(
      () => createStationTextures(targetAniso),
      targetAniso
    );
    this.textures = textureManifestCheck.textures;
    this.world = buildRunnerWorld(
      this.textures,
      this.isSoftwareGl,
      this.currentLevel.id,
      undefined,
      {
        enableReflector: this.qualityConfig.enableReflector,
        chunkLookahead: this.qualityConfig.chunkLookahead,
        chunkBehind: this.qualityConfig.chunkBehind,
        showSkylineWindows: this.qualityConfig.showSkylineWindows,
        showAmbientStreaks: this.qualityConfig.showAmbientStreaks,
        qualityTier: this.qualityConfig.tier,
      }
    );
    this.scene.add(this.world.group);

    this.bumpingManAdapter = new BumpingManPlayerAdapter(this.textures, {
      enableShadows: this.qualityConfig.enableShadows,
      maxAnisotropy: targetAniso,
    });
    this.bumpingManModel = this.bumpingManAdapter.character;
    this.bumpingManModel.root.position.copy(this.playerPos);
    this.bumpingManModel.root.rotation.y = this.playerYaw;
    this.scene.add(this.bumpingManModel.root);

    this.schoolKidModel = buildSchoolKidModel(this.textures);
    this.schoolKidModel.root.position.copy(this.playerPos);
    this.schoolKidModel.root.rotation.y = this.playerYaw;
    this.schoolKidModel.root.visible = false;
    this.scene.add(this.schoolKidModel.root);

    this.samuraiModel = buildSamuraiModel(this.textures);
    this.samuraiModel.root.position.copy(this.playerPos);
    this.samuraiModel.root.rotation.y = this.playerYaw;
    this.samuraiModel.root.visible = false;
    this.scene.add(this.samuraiModel.root);

    this.drunkSalarymanModel = buildDrunkSalarymanModel(this.textures);
    this.drunkSalarymanModel.root.position.copy(this.playerPos);
    this.drunkSalarymanModel.root.rotation.y = this.playerYaw;
    this.drunkSalarymanModel.root.visible = false;
    this.scene.add(this.drunkSalarymanModel.root);

    this.americanGaijinModel = buildAmericanGaijinModel(this.textures);
    this.americanGaijinModel.root.position.copy(this.playerPos);
    this.americanGaijinModel.root.rotation.y = this.playerYaw;
    this.americanGaijinModel.root.visible = false;
    this.scene.add(this.americanGaijinModel.root);

    this.playerModel = this.bumpingManModel;

    this.playerLaneHalo = new THREE.Mesh(
      new THREE.RingGeometry(0.56, 0.88, 36),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
      })
    );
    const haloInnerGlow = new THREE.Mesh(
      new THREE.CircleGeometry(0.58, 32),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      })
    );
    this.playerLaneHalo.add(haloInnerGlow);
    this.playerLaneHalo.rotation.x = -Math.PI / 2;
    this.playerLaneHalo.position.set(0, 0.028, 0);
    this.scene.add(this.playerLaneHalo);

    this.fumbleBallMesh = buildAmericanFootballMesh(this.textures);
    this.fumbleBallMesh.scale.setScalar(1.38);
    this.fumbleBallMesh.visible = false;
    this.scene.add(this.fumbleBallMesh);

    this.fumbleRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.48, 0.74, 24),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      })
    );
    this.fumbleRingMesh.rotation.x = -Math.PI / 2;
    this.fumbleRingMesh.visible = false;
    this.scene.add(this.fumbleRingMesh);

    // Dynamic impact point light for punchy flashes on polished station floor
    this.impactLight = new THREE.PointLight(0xfde047, 0, 12, 1.4);
    this.impactLight.position.set(0, 1.6, 0);
    this.scene.add(this.impactLight);

    // Pooled 3D speed-streak wind lines around the runner
    this.speedLineGeo = new THREE.BoxGeometry(0.032, 0.032, 2.8);
    this.speedLineMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    for (let i = 0; i < 16; i++) {
      const line = new THREE.Mesh(this.speedLineGeo, this.speedLineMat);
      line.visible = false;
      line.userData = {
        offsetX: (Math.random() < 0.5 ? -1 : 1) * (1.8 + Math.random() * 3.8),
        offsetY: 0.5 + Math.random() * 2.8,
        offsetZ: -Math.random() * 22,
        speedMul: 1.5 + Math.random() * 0.9,
      };
      this.scene.add(line);
      this.speedLines.push(line);
    }

    // Pooled floating concourse dust/light motes for spatial depth
    const moteCount = 96;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePositions[i * 3] = (Math.random() - 0.5) * 18;
      motePositions[i * 3 + 1] = 0.6 + Math.random() * 5.2;
      motePositions[i * 3 + 2] = -Math.random() * 44;
    }
    this.atmosphereGeo = new THREE.BufferGeometry();
    this.atmosphereGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(motePositions, 3)
    );
    this.atmosphereMat = new THREE.PointsMaterial({
      color: 0xe0f2fe,
      size: 0.085,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.atmosphereMotes = new THREE.Points(this.atmosphereGeo, this.atmosphereMat);
    this.atmosphereGeo.setDrawRange(
      0,
      Math.max(12, Math.round(96 * this.qualityConfig.moteRatio))
    );
    this.scene.add(this.atmosphereMotes);

    // Pooled 3D comic lime-green vomit droplet particles for Stage 4 binge penalty
    this.vomitGeo = new THREE.SphereGeometry(0.11, 8, 8);
    this.vomitMat = new THREE.MeshStandardMaterial({
      color: 0x84cc16,
      emissive: 0x65a30d,
      emissiveIntensity: 0.72,
      roughness: 0.28,
    });
    for (let i = 0; i < 28; i++) {
      const m = new THREE.Mesh(this.vomitGeo, this.vomitMat);
      m.visible = false;
      this.scene.add(m);
      this.vomitParticles.push({
        mesh: m,
        active: false,
        vel: new THREE.Vector3(),
        age: 0,
        life: 0.85,
        landed: false,
      });
    }

    this.npcManager = new NpcManager(this.scene, this.textures);
    this.npcManager.setMaxActiveCap(this.qualityConfig.maxActiveNpcs);
    this.npcManager.setQualityTier(this.qualityConfig.tier);
    this.npcManager.setVisualQualityOptions({
      enableShadows: this.qualityConfig.enableShadows,
      maxAnisotropy: targetAniso,
    });
    this.stage1Vfx = new Stage1VfxSystem(
      this.scene,
      this.textures,
      this.qualityConfig.tier
    );
    this.stage1Vfx.setActive(true);
    this.stage1LivingCrowd = new Stage1LivingCrowdSystem(
      this.scene,
      this.textures,
      this.qualityConfig.tier
    );
    this.stage1LivingCrowd.setActive(this.isStage1Active());
    this.npcManager.setGroundHeightProvider((z) => this.world.getGroundY(z));
    this.npcManager.setLevelRules(
      this.currentLevel.onlyStaffFoul,
      this.currentLevel.totalMeters,
      {
        staffBumpable: this.currentLevel.staffBumpable,
        chikanInstantLose: this.currentLevel.chikanInstantLose,
        isSamuraiStage: this.currentLevel.isSamuraiStage,
        isDrunkStage: this.currentLevel.isDrunkStage,
        isGaijinStage: this.currentLevel.isGaijinStage,
        isStage1: this.currentLevel.id === 'tokyo-station',
      }
    );
    this.npcManager.seedMenuPreview(this.world.obstacles);
    this.npcManager.setIndicatorsVisible(settings.showTargetIndicators);

    this.propDestruction = new PropDestructionSystem(this.scene);
    this.propDestruction.setGroundHeightProvider((z) => this.world.getGroundY(z));

    this.safeCompileScene();

    soundEngine.setVolumes(
      settings.sfxVolume,
      settings.ambienceVolume,
      settings.voiceVolume
    );
    soundEngine.setRadioStation(settings.radioStation ?? 'city-pop', false);
    this.resourceManifestReport = this.verifyResourceManifest(
      textureManifestCheck.items,
      envVerified
    );
    this.bindInputEvents();
    this.handleResize();
    this.startLoop();
  }

  public getResourceManifestReport(): ResourceManifestReport | null {
    return this.resourceManifestReport;
  }

  private verifyResourceManifest(
    textureItems: ResourceManifestItemResult[],
    envVerified: boolean
  ): ResourceManifestReport {
    const audioItems = soundEngine.verifyAudioManifest();
    const envItem: ResourceManifestItemResult = envVerified
      ? { id: 'env:station_pmrem', category: 'environment', status: 'verified' }
      : {
          id: 'env:station_pmrem',
          category: 'environment',
          status: 'fallback',
          detail: 'PMREM environment unavailable; using scene lights fallback',
        };

    const items = [...textureItems, envItem, ...audioItems];
    const textureFallbackCount = items.filter(
      (i) => i.category !== 'audio' && i.status === 'fallback'
    ).length;
    const audioSilentFallbackCount = items.filter(
      (i) => i.category === 'audio' && i.status === 'silent'
    ).length;
    const verifiedCount = items.filter((i) => i.status === 'verified').length;

    const report: ResourceManifestReport = {
      checkedAt: Date.now(),
      allPrimaryAssetsAvailable:
        textureFallbackCount === 0 && audioSilentFallbackCount === 0,
      verifiedCount,
      textureFallbackCount,
      audioSilentFallbackCount,
      items,
    };

    if (!report.allPrimaryAssetsAvailable) {
      console.warn(
        `[ResourceManifest] Verified ${verifiedCount}/${items.length} assets ` +
          `(texture fallbacks: ${textureFallbackCount}, silent audio fallbacks: ${audioSilentFallbackCount}).`
      );
    }

    return report;
  }

  public getDetectedQualityTier(): ResolvedQualityTier {
    return this.detectedQualityTier;
  }

  public setRadioStation(station: RadioStationId): void {
    this.settings = { ...this.settings, radioStation: station };
    soundEngine.setRadioStation(station, true);
    this.pushHudSnapshot();
  }

  public cycleRadioStation(): RadioStationId {
    const next = soundEngine.cycleRadioStation();
    this.settings = { ...this.settings, radioStation: next };
    this.pushHudSnapshot();
    return next;
  }

  public updateSettings(next: GameSettings): void {
    const qualityChanged = next.qualityPreset !== this.settings.qualityPreset;
    const fpsChanged = next.showFpsCounter !== this.settings.showFpsCounter;
    const radioChanged = next.radioStation !== this.settings.radioStation;
    this.settings = next;
    soundEngine.setVolumes(
      next.sfxVolume,
      next.ambienceVolume,
      next.voiceVolume
    );
    if (radioChanged && next.radioStation) {
      soundEngine.setRadioStation(next.radioStation, true);
    }
    haptics.setEnabled(next.haptics);
    voiceOverEngine.setEnabled(next.voiceOvers);
    voiceOverEngine.setVolume(next.voiceVolume);
    npcVoiceSfxManager.setEnabled(next.voiceOvers);
    npcVoiceSfxManager.setVolume(next.voiceVolume);
    this.npcManager.setIndicatorsVisible(next.showTargetIndicators);
    if (qualityChanged) {
      this.applyQualityPreset(next.qualityPreset);
    } else if (fpsChanged || radioChanged) {
      this.pushHudSnapshot();
    }
  }

  private applyQualityPreset(preset: QualityPreset): void {
    const tier = resolveQualityTier(preset, this.detectedQualityTier);
    const cfg = getQualityProfileConfig(tier, this.isSoftwareGl);
    this.qualityConfig = cfg;

    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, cfg.pixelRatioCap)
    );
    this.camera.far = cfg.cameraFar;
    this.camera.updateProjectionMatrix();

    const shadowsChanged = this.renderer.shadowMap.enabled !== cfg.enableShadows;
    this.renderer.shadowMap.enabled = cfg.enableShadows;
    this.keyLight.castShadow = cfg.enableShadows;
    const targetShadowRes = tier === 'high' ? 2048 : 1024;
    if (this.keyLight.shadow.mapSize.width !== targetShadowRes) {
      this.keyLight.shadow.mapSize.set(targetShadowRes, targetShadowRes);
      this.keyLight.shadow.map?.dispose();
      this.keyLight.shadow.map = null;
    }
    if (shadowsChanged) {
      this.renderer.shadowMap.needsUpdate = true;
      this.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mat = (obj as THREE.Mesh).material;
          if (Array.isArray(mat)) {
            mat.forEach((m) => {
              m.needsUpdate = true;
            });
          } else if (mat) {
            mat.needsUpdate = true;
          }
        }
      });
    }

    if (this.bloomPass) {
      this.bloomPass.enabled = cfg.enableBloom;
    }
    if (this.colorGradePass) {
      this.colorGradePass.enabled = !this.isSoftwareGl;
    }

    const appliedAniso = Math.min(
      this.renderer.capabilities.getMaxAnisotropy(),
      cfg.maxAnisotropy
    );
    this.textures.setAnisotropy(appliedAniso);
    this.bumpingManAdapter.applyQuality({
      enableShadows: cfg.enableShadows,
      maxAnisotropy: appliedAniso,
    });
    this.atmosphereGeo.setDrawRange(
      0,
      Math.max(12, Math.round(96 * cfg.moteRatio))
    );
    this.world.setQualityOptions({
      enableReflector: cfg.enableReflector,
      chunkLookahead: cfg.chunkLookahead,
      chunkBehind: cfg.chunkBehind,
      showSkylineWindows: cfg.showSkylineWindows,
      showAmbientStreaks: cfg.showAmbientStreaks,
      qualityTier: cfg.tier,
    });
    this.npcManager.setMaxActiveCap(cfg.maxActiveNpcs);
    this.npcManager.setQualityTier(cfg.tier);
    this.npcManager.setVisualQualityOptions({
      enableShadows: cfg.enableShadows,
      maxAnisotropy: appliedAniso,
    });
    this.stage1Vfx.setQualityTier(cfg.tier);
    this.stage1LivingCrowd.setQualityTier(cfg.tier);
    this.handleResize();
    this.pushHudSnapshot();
  }

  private selectPlayerModel(charId: PlayerCharacterId): void {
    this.bumpingManModel.root.visible = charId === 'bumping_man';
    this.schoolKidModel.root.visible = charId === 'school_kid';
    this.samuraiModel.root.visible = charId === 'samurai';
    this.drunkSalarymanModel.root.visible = charId === 'drunk_salaryman';
    this.americanGaijinModel.root.visible = charId === 'american_gaijin';
    this.playerModel =
      charId === 'samurai'
        ? this.samuraiModel
        : charId === 'school_kid'
          ? this.schoolKidModel
          : charId === 'drunk_salaryman'
            ? this.drunkSalarymanModel
            : charId === 'american_gaijin'
              ? this.americanGaijinModel
              : this.bumpingManModel;
    this.playerModel.rig.position.set(0, 0, 0);
    this.playerModel.rig.rotation.set(0, 0, 0);
    this.bumpingManAdapter.resetTransformsAndIdle();
    this.playerModel.root.position.copy(this.playerPos);
    this.playerModel.root.rotation.y = this.playerYaw;
    if (this.samuraiModel.slashArc) {
      this.samuraiModel.slashArc.visible = false;
    }
    if (this.samuraiModel.samuraiArmor) {
      this.samuraiModel.samuraiArmor.kabuto.visible = true;
      this.samuraiModel.samuraiArmor.do.visible = true;
      this.samuraiModel.samuraiArmor.sode.visible = true;
      this.samuraiModel.samuraiArmor.suneate.visible = true;
    }
    this.resetAllCharacterGearVisibility();
    if (this.drunkSalarymanModel.dizzyStars) {
      this.drunkSalarymanModel.dizzyStars.visible = false;
    }

    voiceOverEngine.setPersona(
      charId === 'school_kid'
        ? 'kawaii'
        : charId === 'samurai'
          ? 'samurai'
          : charId === 'drunk_salaryman'
            ? 'drunk'
            : charId === 'american_gaijin'
              ? 'gaijin'
              : 'default'
    );
  }

  private applyLevelSetup(levelId: LevelId): void {
    const level = getLevelById(levelId);
    const wasDaily = this.activeDailyChallenge !== null;
    this.activeDailyChallenge = null;
    this.maxLives = level.isGaijinStage ? 1 : 5;

    if (wasDaily || level.id !== this.currentLevel.id) {
      this.scene.remove(this.world.group);
      this.world.dispose();
      this.world = buildRunnerWorld(
        this.textures,
        this.isSoftwareGl,
        level.id,
        undefined,
        {
          enableReflector: this.qualityConfig.enableReflector,
          chunkLookahead: this.qualityConfig.chunkLookahead,
          chunkBehind: this.qualityConfig.chunkBehind,
          showSkylineWindows: this.qualityConfig.showSkylineWindows,
          showAmbientStreaks: this.qualityConfig.showAmbientStreaks,
          qualityTier: this.qualityConfig.tier,
        }
      );
      this.scene.add(this.world.group);

      const skyHex =
        level.id === 'shinjuku-express'
          ? 0x1e1033
          : level.id === 'kyoto-samurai'
            ? 0x160f1a
            : level.id === 'osaka-dotonbori'
              ? 0x090d1a
              : level.id === 'shibuya-crossing'
                ? 0x0f172a
                : 0x162238;
      (this.scene.background as THREE.Color).setHex(skyHex);
      if (this.scene.fog) {
        const fog = this.scene.fog as THREE.FogExp2;
        fog.color.setHex(skyHex);
        fog.density =
          level.id === 'shibuya-crossing'
            ? 0.0046
            : level.id === 'tokyo-station'
              ? 0.0052
              : 0.008;
      }
      this.safeCompileScene();
    }

    this.applyStageLighting(level.id);

    this.atmosphereMat.color.setHex(
      level.isKawaiiTheme
        ? 0xf9a8d4
        : level.isSamuraiStage || level.isDrunkStage
          ? 0xfbbf24
          : level.isGaijinStage
            ? 0xf87171
            : level.id === 'tokyo-station'
              ? 0xfde68a
              : 0xe0f2fe
    );

    this.currentLevel = level;
    this.selectPlayerModel(level.characterId);
    this.npcManager.setGroundHeightProvider((z) => this.world.getGroundY(z));
    this.propDestruction.setGroundHeightProvider((z) => this.world.getGroundY(z));
    this.npcManager.setLevelRules(level.onlyStaffFoul, level.totalMeters, {
      staffBumpable: level.staffBumpable,
      chikanInstantLose: level.chikanInstantLose,
      isSamuraiStage: level.isSamuraiStage,
      isDrunkStage: level.isDrunkStage,
      isGaijinStage: level.isGaijinStage,
      isStage1: level.id === 'tokyo-station',
    });
    this.stage1Vfx.setActive(level.id === 'tokyo-station');
    const isStage1 = level.id === 'tokyo-station';
    this.stage1LivingCrowd.setActive(isStage1);
    if (isStage1) {
      this.stage1LivingCrowd.reset(0);
    }
    this.resetStage1FxState();
  }

  private applyDailySetup(daily: DailyChallengeConfig): void {
    const needsRebuild =
      this.activeDailyChallenge?.seed !== daily.seed ||
      this.currentLevel.id !== 'daily-challenge';

    this.activeDailyChallenge = daily;
    this.maxLives = daily.maxLives;

    if (needsRebuild) {
      this.scene.remove(this.world.group);
      this.world.dispose();
      this.world = buildRunnerWorld(
        this.textures,
        this.isSoftwareGl,
        'daily-challenge',
        toDailyWorldOptions(daily),
        {
          enableReflector: this.qualityConfig.enableReflector,
          chunkLookahead: this.qualityConfig.chunkLookahead,
          chunkBehind: this.qualityConfig.chunkBehind,
          showSkylineWindows: this.qualityConfig.showSkylineWindows,
          showAmbientStreaks: this.qualityConfig.showAmbientStreaks,
          qualityTier: this.qualityConfig.tier,
        }
      );
      this.scene.add(this.world.group);

      (this.scene.background as THREE.Color).setHex(daily.skyColor);
      if (this.scene.fog) {
        const fog = this.scene.fog as THREE.FogExp2;
        fog.color.setHex(daily.skyColor);
        fog.density = 0.008;
      }
      this.safeCompileScene();
    }

    this.applyStageLighting('daily-challenge', daily.characterId);

    this.atmosphereMat.color.setHex(
      daily.characterId === 'samurai' || daily.characterId === 'drunk_salaryman'
        ? 0xfbbf24
        : daily.characterId === 'school_kid'
          ? 0xf9a8d4
          : daily.characterId === 'american_gaijin'
            ? 0xf87171
            : 0xe0f2fe
    );

    this.currentLevel = {
      id: 'daily-challenge',
      number: 0,
      name: daily.title,
      japaneseName: daily.japaneseTitle,
      stationShortName: daily.stationShortName,
      city: 'Tokyo Daily',
      characterId: daily.characterId,
      characterName: daily.characterName,
      totalMeters: daily.totalMeters,
      durationSeconds: daily.durationSeconds,
      trainName: daily.trainName,
      departureTimeLabel: daily.departureTimeLabel,
      platformLabel: daily.platformLabel,
      shortPlatformLabel: daily.shortPlatformLabel,
      onlyStaffFoul: daily.onlyStaffFoul,
      isSamuraiStage: daily.characterId === 'samurai',
      isKawaiiTheme: daily.characterId === 'school_kid',
      isGaijinStage: daily.characterId === 'american_gaijin',
      playable: true,
      description: daily.constraintDescription,
      rulesSummary: `${daily.constraintLabel} · ${daily.objectiveLabel}`,
      accentColor: daily.accentHex,
      zones: daily.zones,
    };

    this.selectPlayerModel(daily.characterId);
    this.npcManager.setGroundHeightProvider((z) => this.world.getGroundY(z));
    this.propDestruction.setGroundHeightProvider((z) => this.world.getGroundY(z));
    this.npcManager.setLevelRules(daily.onlyStaffFoul, daily.totalMeters, {
      isSamuraiStage: daily.characterId === 'samurai',
      isDrunkStage: daily.characterId === 'drunk_salaryman',
      isGaijinStage: daily.characterId === 'american_gaijin',
    });
    this.stage1Vfx.setActive(false);
    this.stage1LivingCrowd.setActive(false);
    this.resetStage1FxState();
  }

  public previewLevel(levelId: LevelId): void {
    this.playerPos.set(0, 0, 0);
    this.playerYaw = Math.PI;
    this.applyLevelSetup(levelId);
    this.world.resetTrain();
    this.npcManager.seedMenuPreview(this.world.obstacles, this.currentLevel.totalMeters);
    this.npcManager.setIndicatorsVisible(this.settings.showTargetIndicators);
    this.pushHudSnapshot();
  }

  public previewDailyChallenge(daily: DailyChallengeConfig): void {
    this.playerPos.set(0, 0, 0);
    this.playerYaw = Math.PI;
    this.applyDailySetup(daily);
    this.world.resetTrain();
    this.npcManager.seedMenuPreview(this.world.obstacles, this.currentLevel.totalMeters);
    this.npcManager.setIndicatorsVisible(this.settings.showTargetIndicators);
    this.pushHudSnapshot();
  }

  public startDailyRun(daily: DailyChallengeConfig): void {
    soundEngine.unlock();
    voiceOverEngine.unlock();
    voiceOverEngine.stop();
    npcVoiceSfxManager.stop();
    soundEngine.setUrgency(0);
    soundEngine.setCrowdDensity(1.0, 0);
    soundEngine.startStationAmbience();

    this.applyDailySetup(daily);
    this.initRunState(daily.startLives);
  }

  public startNewRun(levelId: LevelId = this.currentLevel.id): void {
    soundEngine.unlock();
    voiceOverEngine.unlock();
    voiceOverEngine.stop();
    npcVoiceSfxManager.stop();
    soundEngine.setUrgency(0);
    soundEngine.setCrowdDensity(1.0, 0);
    soundEngine.startStationAmbience();

    if (levelId === 'daily-challenge' && this.activeDailyChallenge) {
      this.applyDailySetup(this.activeDailyChallenge);
      this.initRunState(this.activeDailyChallenge.startLives);
      return;
    }

    this.applyLevelSetup(levelId);
    this.initRunState(this.currentLevel.isGaijinStage ? 1 : 3);
  }

  private initRunState(startingLives: number): void {
    this.mode = 'playing';
    this.finaleTimer = 0;
    this.finaleDoorsClosedChimed = false;
    this.finaleFadeRatio = 0;
    this.playerLaneHalo.visible = true;
    this.comboSystem.reset();
    this.obstaclesDodged = 0;
    this.lives = startingLives;
    this.timeRemaining = this.currentLevel.durationSeconds;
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
    this.stage1Vfx.setActive(this.isStage1Active());
    this.stage1Vfx.reset();
    this.stage1LivingCrowd.setActive(this.isStage1Active());
    if (this.isStage1Active()) {
      this.stage1LivingCrowd.reset(0);
    }
    this.resetStage1FxState();

    this.targetLane = 2;
    this.playerPos.set(LANE_XS[2], 0, 0);
    this.prevPlayerZ = 0;
    this.playerVy = 0;
    this.playerWalkPhase = 0;
    this.isGrounded = true;
    this.playerYaw = Math.PI;
    this.currentForwardSpeed = this.currentLevel.isGaijinStage ? 10.2 : 8.6;
    this.slideTimer = 0;
    this.slideGraceTimer = 0;
    this.queuedJumpTimer = 0;
    this.queuedSlideTimer = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.slashAnimTimer = 0;
    this.lastKawaiiVoiceAt = 0;
    this.lastDangerCryAt = 0;
    if (this.samuraiModel.slashArc) this.samuraiModel.slashArc.visible = false;
    if (this.drunkSalarymanModel.dizzyStars) {
      this.drunkSalarymanModel.dizzyStars.visible = false;
    }

    this.sakeMeter = 100;
    this.sakeCollected = 0;
    this.drunkSwayPhase = 0;
    this.spinBurstTimer = 0;
    this.spinBurstCooldown = 4.2;
    this.spinDirection = Math.random() < 0.5 ? -1 : 1;
    this.trackFallPhase = 'none';
    this.trackFallSide = 'right';
    this.trackFallTimer = 0;
    this.lastEdgeWarnAt = 0;
    this.lastLowSakeWarnAt = 0;
    this.drunkRunClock = 0;
    this.timeSinceLastSake = 0;
    this.recentSakeTimestamps = [];
    this.vomitTimer = 0;
    this.vomitEmitCooldown = 0;
    this.vomitVoiceTimer = 0;
    this.gaijinGearState = { helmet: true, pads: true, jersey: true, cleats: true };
    if (this.americanGaijinModel.gaijinGear) {
      this.americanGaijinModel.gaijinGear.helmet.visible = true;
      this.americanGaijinModel.gaijinGear.pads.visible = true;
      this.americanGaijinModel.gaijinGear.jersey.visible = true;
      this.americanGaijinModel.gaijinGear.cleats.visible = true;
    }
    this.gearBrokenCount = 0;
    this.gaijinGearLossCooldown = 0;
    this.gaijinGearHitsBuffer = 0;
    this.resetFumbleState();
    this.pickupsConsumed = 0;
    this.gaijinRageTimer = 0;
    this.gaijinWeedTimer = 0;
    this.weedShaderIntensity = 0;
    this.weedSmokeCooldown = 0;
    this.trainCrossingAlert = null;
    this.lastCrossingWarnText = null;
    this.lastCrossingBellAt = 0;
    this.samuraiArmorState = { kabuto: true, do: true, sode: true, suneate: true };
    if (this.samuraiModel.samuraiArmor) {
      this.samuraiModel.samuraiArmor.kabuto.visible = true;
      this.samuraiModel.samuraiArmor.do.visible = true;
      this.samuraiModel.samuraiArmor.sode.visible = true;
      this.samuraiModel.samuraiArmor.suneate.visible = true;
    }
    this.samuraiArmorLostCount = 0;
    this.samuraiDeflects = 0;
    this.vomitDropStep = 0;
    this.kanjiBannerTimer = 0;
    this.kanjiBannerPayload = null;
    this.resetAllCharacterGearVisibility();
    this.npcManager.setStage2StripLevel(0);

    if (this.currentLevel.isGaijinStage) {
      this.vomitMat.color.setHex(0x4ade80);
      this.vomitMat.emissive.setHex(0x22c55e);
    } else {
      this.vomitMat.color.setHex(0x84cc16);
      this.vomitMat.emissive.setHex(0x65a30d);
    }

    this.resetVomitParticles();
    this.rebuildSakePickups();

    if (this.currentLevel.isDrunkStage) {
      this.stageIntroTimer = 3.8;
      this.drunkShaderIntensity = 0.16;
      voiceOverEngine.playDrunkIntroWarning();
    } else {
      this.stageIntroTimer = 0;
      this.drunkShaderIntensity = 0;
      if (this.currentLevel.characterId === 'school_kid') {
        voiceOverEngine.playMilestone('kawaii_intro');
      } else if (this.currentLevel.characterId === 'samurai') {
        voiceOverEngine.playMilestone('samurai_intro');
      } else if (this.currentLevel.characterId === 'american_gaijin') {
        voiceOverEngine.playMilestone('gaijin_intro');
      } else {
        voiceOverEngine.playMilestone('default_intro');
      }
    }

    this.stumbleTimer = 0;
    this.bumpVisualTimer = 0;
    this.bumpVisualSeq = 0;
    this.bumpVisualSide = 1;
    this.invulnTimer = 0;
    this.escalatorBoostTimer = 0;
    this.comboCharge = 0;
    this.feverTimer = 0;
    this.shieldActive = false;
    this.shakeTrauma = 0;
    this.shakeIntensity = 0;
    this.shakeRoll = 0;
    this.hitstopTimer = 0;
    this.crashFlashTimer = 0;
    this.bumpFlashTimer = 0;
    this.samuraiSlashFlashTimer = 0;
    this.lastDensityTier = 'NORMAL';
    this.lateralBank = 0;
    this.impactLight.intensity = 0;
    for (const line of this.speedLines) line.visible = false;

    this.joyInput.set(0, 0);
    this.joyLaneCooldown = 0;
    this.joyJumpLatched = false;
    this.joySlideLatched = false;

    this.playerModel.rig.position.set(0, 0, 0);
    this.playerModel.rig.rotation.set(0, 0, 0);
    this.playerModel.leftArm.rotation.set(0, 0, 0);
    this.playerModel.rightArm.rotation.set(0, 0, 0);
    this.playerModel.leftElbow?.rotation.set(0, 0, 0);
    this.playerModel.rightElbow?.rotation.set(0, 0, 0);
    this.playerModel.leftLeg.rotation.set(0, 0, 0);
    this.playerModel.rightLeg.rotation.set(0, 0, 0);
    this.playerModel.leftKnee?.rotation.set(0, 0, 0);
    this.playerModel.rightKnee?.rotation.set(0, 0, 0);
    this.bumpingManAdapter.resetTransformsAndIdle();
    this.playerModel.root.visible = true;
    this.playerModel.root.position.copy(this.playerPos);
    this.playerModel.root.rotation.y = this.playerYaw;
    this.playerLaneHalo.position.set(this.playerPos.x, 0.028, this.playerPos.z);

    this.camPos.set(0, 2.55, 5.45);
    this.camLookAt.set(0, 1.5, -13.5);

    this.world.resetTrain();
    this.propDestruction.reset();
    this.npcManager.resetForNewRun(this.world.obstacles, this.currentLevel.totalMeters);
    this.npcManager.setIndicatorsVisible(this.settings.showTargetIndicators);
    this.clock.getDelta();
    this.pushHudSnapshot();
  }

  private clearSakePickups(): void {
    for (const item of this.sakePickups) {
      this.scene.remove(item.mesh);
      item.mesh.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
    }
    this.sakePickups = [];
  }

  private rebuildSakePickups(): void {
    this.clearSakePickups();
    if (!this.currentLevel.isDrunkStage && !this.currentLevel.isGaijinStage) return;
    for (const spot of this.world.sakePickupSpots) {
      const kind: GaijinPickupKind = spot.kind ?? 'sake';
      const mesh =
        kind === 'beer'
          ? buildBeerBottlePickupMesh(this.textures)
          : kind === 'weed'
            ? buildWeedPickupMesh(this.textures)
            : buildSakeBottlePickupMesh(this.textures);
      const y = this.world.getGroundY(spot.z);
      mesh.position.set(spot.x, y, spot.z);
      this.scene.add(mesh);
      this.sakePickups.push({
        mesh,
        x: spot.x,
        y,
        z: spot.z,
        kind,
        collected: false,
      });
    }
  }

  public pauseGame(): void {
    if (this.mode === 'playing') {
      this.mode = 'paused';
      soundEngine.stopStationAmbience();
      voiceOverEngine.stop();
      npcVoiceSfxManager.stop();
      haptics.stop();
    }
  }

  public resumeGame(): void {
    if (this.mode === 'paused') {
      this.mode = 'playing';
      this.clock.getDelta();
      soundEngine.unlock();
      soundEngine.startStationAmbience();
    }
  }

  public returnToMenu(): void {
    this.mode = 'menu';
    this.trackFallPhase = 'none';
    this.stageIntroTimer = 0;
    this.vomitTimer = 0;
    this.timeSinceLastSake = 0;
    this.drunkShaderIntensity = 0;
    this.gaijinRageTimer = 0;
    this.gaijinWeedTimer = 0;
    this.ceilingBonkCooldown = 0;
    this.weedShaderIntensity = 0;
    this.trainCrossingAlert = null;
    this.finaleFadeRatio = 0;
    this.finaleDoorsClosedChimed = false;
    this.playerLaneHalo.visible = true;
    this.crashFlashTimer = 0;
    this.bumpFlashTimer = 0;
    this.bumpVisualTimer = 0;
    this.bumpVisualSeq = 0;
    this.bumpVisualSide = 1;
    this.samuraiSlashFlashTimer = 0;
    this.kanjiBannerTimer = 0;
    this.kanjiBannerPayload = null;
    this.vomitDropStep = 0;
    this.resetFumbleState();
    this.gaijinGearLossCooldown = 0;
    this.gaijinGearHitsBuffer = 0;
    this.resetAllCharacterGearVisibility();
    this.npcManager.setStage2StripLevel(0);
    this.lastDensityTier = 'NORMAL';
    if (this.drunkPass) this.drunkPass.enabled = false;
    this.resetVomitParticles();
    this.clearSakePickups();
    soundEngine.stopStationAmbience();
    voiceOverEngine.stop();
    npcVoiceSfxManager.stop();
    haptics.stop();
    this.playerPos.set(0, 0, 0);
    this.playerModel.root.visible = true;
    this.playerModel.rig.position.set(0, 0, 0);
    this.playerModel.rig.rotation.set(0, 0, 0);
    this.playerModel.leftArm.rotation.set(0, 0, 0);
    this.playerModel.rightArm.rotation.set(0, 0, 0);
    this.playerModel.leftElbow?.rotation.set(0, 0, 0);
    this.playerModel.rightElbow?.rotation.set(0, 0, 0);
    this.playerModel.leftLeg.rotation.set(0, 0, 0);
    this.playerModel.rightLeg.rotation.set(0, 0, 0);
    this.playerModel.leftKnee?.rotation.set(0, 0, 0);
    this.playerModel.rightKnee?.rotation.set(0, 0, 0);
    this.bumpingManAdapter.resetTransformsAndIdle();
    this.playerModel.root.position.copy(this.playerPos);
    this.world.resetTrain();
    this.propDestruction.reset();
    this.npcManager.seedMenuPreview(this.world.obstacles, this.currentLevel.totalMeters);
  }

  private resetFumbleState(): void {
    this.fumbleActive = false;
    this.fumbleTimer = 0;
    this.fumbleCooldown = 0;
    if (this.fumbleBallMesh) this.fumbleBallMesh.visible = false;
    if (this.fumbleRingMesh) this.fumbleRingMesh.visible = false;
    if (this.americanGaijinModel.gaijinFootball) {
      this.americanGaijinModel.gaijinFootball.visible = true;
    }
  }

  private resetAllCharacterGearVisibility(): void {
    this.stage1ClothesState = { cap: true, jacket: true, shorts: true };
    if (this.bumpingManModel.stage1Clothes) {
      this.bumpingManModel.stage1Clothes.cap.visible = true;
      this.bumpingManModel.stage1Clothes.jacket.visible = true;
      this.bumpingManModel.stage1Clothes.shorts.visible = true;
    }
    this.stage2ClothesState = {
      phone: true,
      backpack: true,
      uniform: true,
      blue_bikini: true,
      pink_heart: true,
      cute_prints: true,
    };
    this.stage2StripLevel = 0;
    this.stage2CutePrintIdx = 0;
    this.schoolKidModel.stage2SetUnderwearPrint?.(0);
    this.schoolKidModel.head.rotation.set(0, 0, 0);
    if (this.schoolKidModel.stage2Clothes) {
      this.schoolKidModel.stage2Clothes.phone.visible = true;
      this.schoolKidModel.stage2Clothes.backpack.visible = true;
      this.schoolKidModel.stage2Clothes.uniform.visible = true;
      this.schoolKidModel.stage2Clothes.blue_bikini.visible = true;
      this.schoolKidModel.stage2Clothes.pink_heart.visible = true;
      this.schoolKidModel.stage2Clothes.cute_prints.visible = true;
    }
    this.drunkGearState = { phone: true, jacket: true, tie: true, glasses: true };
    if (this.drunkSalarymanModel.drunkGear) {
      this.drunkSalarymanModel.drunkGear.phone.visible = true;
      this.drunkSalarymanModel.drunkGear.jacket.visible = true;
      this.drunkSalarymanModel.drunkGear.tie.visible = true;
      this.drunkSalarymanModel.drunkGear.glasses.visible = true;
    }
    this.gaijinGearState = { helmet: true, pads: true, jersey: true, cleats: true };
    if (this.americanGaijinModel.gaijinGear) {
      this.americanGaijinModel.gaijinGear.helmet.visible = true;
      this.americanGaijinModel.gaijinGear.pads.visible = true;
      this.americanGaijinModel.gaijinGear.jersey.visible = true;
      this.americanGaijinModel.gaijinGear.cleats.visible = true;
    }
    if (this.americanGaijinModel.gaijinFootball) {
      this.americanGaijinModel.gaijinFootball.visible = true;
    }
  }

  public skipStageIntro(): void {
    if (this.mode === 'playing' && this.stageIntroTimer > 0) {
      this.stageIntroTimer = 0;
      soundEngine.playUiClick();
      this.emitWorldPopup(this.playerPos, 'KANPAI!!', 'STAY OFF BOTH EDGES!', 'perfect');
      this.pushHudSnapshot();
    }
  }

  public stepLane(dir: -1 | 1): void {
    if (this.mode !== 'playing' || this.stageIntroTimer > 0 || this.vomitTimer > 0) return;
    const next = THREE.MathUtils.clamp(this.targetLane + dir, 0, LANE_XS.length - 1);
    if (next !== this.targetLane) {
      this.targetLane = next;
      this.laneSwitchTimer = 0.7;
      soundEngine.playLaneSwitch();
    }
  }

  public triggerJump(): void {
    if (this.mode !== 'playing' || this.stageIntroTimer > 0 || this.vomitTimer > 0) return;
    if (this.activeDailyChallenge?.noJumping) {
      this.warningMessage = 'NO JUMPING IN TODAY\'S DAILY CHALLENGE!';
      this.warningMessageTimer = 1.1;
      soundEngine.playTicketGateBeep();
      return;
    }
    if (!this.isGrounded) {
      this.queuedJumpTimer = 0.14;
      return;
    }
    this.queuedJumpTimer = 0;
    this.queuedSlideTimer = 0;
    this.slideTimer = 0;
    this.slideGraceTimer = 0;
    const superJumpBoost =
      this.currentLevel.isGaijinStage && this.gaijinWeedTimer > 0 ? 1.48 : 1.0;
    this.playerVy = 11.6 * superJumpBoost;
    this.isGrounded = false;
    soundEngine.playJump();
    haptics.jump();
  }

  public triggerSlide(): void {
    if (this.mode !== 'playing' || this.stageIntroTimer > 0 || this.vomitTimer > 0) return;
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
    if (this.mode !== 'playing' || this.stageIntroTimer > 0 || this.vomitTimer > 0) return;
    if (this.dashCooldown > 0 || this.dashTimer > 0 || this.stumbleTimer > 0) return;

    const isGaijin = this.currentLevel.characterId === 'american_gaijin';
    this.dashTimer = isGaijin ? 0.36 : 0.28;
    this.dashCooldown = isGaijin ? 0.44 : 0.42;
    this.dashHitSomething = false;
    this.bumpVisualSide = this.bumpVisualSide === 1 ? -1 : 1;
    this.bumpVisualTimer = Math.max(this.bumpVisualTimer, this.dashTimer);
    this.bumpVisualSeq += 1;
    if (this.currentLevel.characterId === 'samurai') {
      this.slashAnimTimer = 0.28;
      soundEngine.playKatanaSlash(this.combo);
    } else if (isGaijin) {
      soundEngine.playTackleDash();
      this.shakeTrauma = Math.min(1.2, this.shakeTrauma + 0.24);
      this.impactLight.color.setHex(0xfacc15);
      this.impactLight.intensity = 7.2;
      this.npcManager.spawnCrashDebris(this.playerPos, 'sparks');
    } else {
      soundEngine.playDashWhoosh();
      if (this.isStage1Active()) {
        this.stage1Vfx.emitPlayerDashBurst(this.playerPos, false);
        this.stage1CamFovPunch = Math.max(this.stage1CamFovPunch, 1.85);
      }
    }
    haptics.dash();
  }

  public triggerFeverBlast(): void {
    if (this.mode !== 'playing' || this.stageIntroTimer > 0 || this.vomitTimer > 0) return;
    if (this.activeDailyChallenge?.noAbilities) return;
    if (this.comboCharge < 100 || this.feverTimer > 0) return;

    this.comboCharge = 0;
    this.feverTimer = 3.4;
    this.invulnTimer = Math.max(this.invulnTimer, 0.8);
    this.hitstopTimer = 0.05;
    this.shakeTrauma = Math.min(1.2, this.shakeTrauma + 0.95);
    this.bumpFlashTimer = 0.42;
    if (this.currentLevel.characterId === 'samurai') {
      this.samuraiSlashFlashTimer = 0.34;
    }
    this.impactLight.color.setHex(0x38bdf8);
    this.impactLight.intensity = 9.0;
    this.impactLight.position.set(this.playerPos.x, 1.8, this.playerPos.z - 2);

    this.npcManager.triggerSumoShockwave(this.playerPos, 0x38bdf8);
    if (this.isStage1Active()) {
      this.stage1Vfx.emitPlayerDashBurst(this.playerPos, true);
      this.stage1BloomBoost = Math.max(this.stage1BloomBoost, 0.2);
      this.stage1ShaderPulse = 0.9;
      this.stage1CamFovPunch = Math.max(this.stage1CamFovPunch, 4.0);
    }
    soundEngine.playFeverBlast();
    if (this.currentLevel.characterId === 'samurai') {
      soundEngine.playSamuraiShingClash(this.combo, true);
    }
    voiceOverEngine.playMilestone('fever_blast');
    haptics.feverBlast();
    if (this.currentLevel.characterId === 'samurai') {
      this.pushHudSnapshot();
    }

    const multiplier = Math.max(2, getComboMultiplier(this.combo) + 1);
    let blastedCount = 0;
    let totalFeverPts = 0;

    for (const npc of this.npcManager.getAllNpcs()) {
      if (!npc.active || npc.aiState === 'knocked' || npc.state === 'knocked') continue;
      const effCat = this.npcManager.getEffectiveCategory(npc);
      if (effCat !== 'target' && effCat !== 'bonus') continue;
      const dz = this.playerPos.z - npc.pos.z; // positive when ahead
      if (dz >= -2 && dz <= 15) {
        const dx = npc.pos.x - this.playerPos.x;
        const len = Math.max(0.1, Math.hypot(dx, dz));
        npc.hitToken = this.npcManager.allocHitToken();
        npc.chainRootToken = npc.hitToken;
        if (this.currentLevel.characterId === 'samurai') {
          this.chops += 1;
          this.npcManager.sliceNpc(npc, dx, -1);
        } else {
          npc.aiState = 'knocked';
          npc.state = 'knocked';
          npc.stateTimer = 1.2;
          npc.chainDepth = 1;
          npc.canChainCollide = npc.stats.canChainCollide;
          npc.knockVel.set((dx / len) * 14, 0, -14);
          npc.knockVelY = 7.5 + Math.random() * 2.5;
          npc.spinRate = (Math.random() < 0.5 ? 1 : -1) * 18;
          npc.rollRate = 15;
        }
        npc.speechLine = pickRandomDialogue(
          npc.archetype,
          'bump',
          this.currentLevel.characterId
        );
        npc.speechTimer = 1.8;
        npc.speechStyle = 'speech';
        npc.speechIsBump = true;

        if (npc.archetype === 'ramen_customer') {
          if (npc.model.ramenBowl) npc.model.ramenBowl.visible = false;
          this.npcManager.spawnRamenExplosion(npc.pos);
        } else if (npc.archetype === 'salaryman' || npc.archetype === 'sleeping_salaryman') {
          this.npcManager.spawnCrashDebris(npc.pos, 'briefcase');
        } else if (npc.archetype === 'tourist') {
          this.npcManager.spawnCrashDebris(npc.pos, 'suitcase');
        } else {
          this.npcManager.spawnCrashDebris(npc.pos, 'sparks');
        }

        _v3.copy(npc.pos);
        _v3.y = 1.4;
        if (this.isStage1Active()) {
          this.stage1Vfx.emitCollisionImpact({
            pos: _v3,
            dirX: npc.knockVel.x || dx,
            dirZ: npc.knockVel.z || -1,
            strength: 'heavy',
            combo: this.combo,
            isDash: false,
            isFever: true,
          });
        } else {
          this.spawnStarburst(_v3);
        }

        blastedCount += 1;
        this.bumps += 1;
        this.combo += 1;
        this.comboTimer = 5.0;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;
        totalFeverPts += NPC_PROFILES[npc.archetype].basePoints * multiplier;
      }
    }

    const baseFeverBonus = 300 + totalFeverPts;
    this.score += baseFeverBonus;
    this.emitWorldPopup(
      this.playerPos,
      `+${baseFeverBonus}!`,
      blastedCount > 0 ? `FEVER SHOCKWAVE x${blastedCount}!` : 'FEVER RUSH!',
      'sumo'
    );
    this.pushHudSnapshot();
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
    window.addEventListener('blur', this.handleWindowBlur);
  }

  private handleWindowBlur = (): void => {
    if (this.keysDown.size > 0) {
      this.keysDown.clear();
      this.syncKeyState();
    }
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    const baseFov = w < h ? 66 : 58;
    this.camera.fov = baseFov;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(
        Math.max(1, Math.floor(w / 2)),
        Math.max(1, Math.floor(h / 2))
      );
    }
    if (this.drunkPass) {
      this.drunkPass.uniforms.uAspect.value = w / Math.max(1, h);
    }
  };

  private keysDown = new Set<string>();

  private handleKeyDown = (e: KeyboardEvent): void => {
    const firstPress = !this.keysDown.has(e.code);
    this.keysDown.add(e.code);
    this.syncKeyState();

    if (this.mode !== 'playing') return;

    if (this.stageIntroTimer > 0 && firstPress) {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        this.skipStageIntro();
      }
      return;
    }

    if (firstPress) {
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
        e.preventDefault();
        this.stepLane(-1);
      } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
        e.preventDefault();
        this.stepLane(1);
      } else if (e.code === 'KeyW' || e.code === 'ArrowUp') {
        e.preventDefault();
        this.triggerJump();
      } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
        e.preventDefault();
        this.triggerSlide();
      } else if (e.code === 'Space' || e.code === 'KeyJ' || e.code === 'KeyK' || e.code === 'KeyX') {
        e.preventDefault();
        this.triggerBumpDash();
      } else if (e.code === 'KeyE' || e.code === 'KeyF') {
        e.preventDefault();
        this.triggerFeverBlast();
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

  private createResilientRenderer(preferAntialias: boolean): THREE.WebGLRenderer {
    const attempts: THREE.WebGLRendererParameters[] = [
      { antialias: preferAntialias, powerPreference: 'high-performance' },
      { antialias: false, powerPreference: 'default' },
      { antialias: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: false },
    ];
    let lastError: unknown = null;
    for (const opts of attempts) {
      try {
        return new THREE.WebGLRenderer(opts);
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError instanceof Error
      ? lastError
      : new Error('Unable to initialize WebGL 3D graphics context.');
  }

  private safeCompileScene(): void {
    if (this.isSoftwareGl || this.contextLost) return;
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch (err) {
      console.warn('[GameEngine] Scene shader pre-compile fallback:', err);
    }
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.safeCompileScene();
  };

  private startLoop(): void {
    const afterDraw = (cb: () => void) => {
      try {
        const gl = this.renderer.getContext() as WebGL2RenderingContext | WebGLRenderingContext | null;
        if (
          !gl ||
          gl.isContextLost?.() ||
          !('fenceSync' in gl) ||
          typeof gl.fenceSync !== 'function'
        ) {
          this.frameId = window.setTimeout(cb, 80);
          return;
        }
        const gl2 = gl as WebGL2RenderingContext;
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        const poll = () => {
          if (this.disposed) return;
          if (gl2.isContextLost?.()) {
            this.frameId = window.setTimeout(cb, 120);
            return;
          }
          const state = sync ? gl2.getSyncParameter(sync, gl2.SYNC_STATUS) : gl2.ALREADY_SIGNALED;
          if (state === gl2.UNSIGNALED) {
            this.frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl2.deleteSync(sync);
            this.frameId = window.setTimeout(cb, 80);
          }
        };
        this.frameId = window.setTimeout(poll, 5);
      } catch {
        this.frameId = window.setTimeout(cb, 80);
      }
    };

    this.lastTickMs = performance.now();

    const tick = () => {
      if (this.disposed) return;
      const nowMs = performance.now();
      const rawSec = Math.max(0.001, (nowMs - this.lastTickMs) * 0.001);
      this.lastTickMs = nowMs;
      this.fpsFrames += 1;
      this.fpsAccum += rawSec;
      if (this.fpsAccum >= 0.45) {
        this.currentFps = Math.max(
          1,
          Math.min(240, Math.round(this.fpsFrames / this.fpsAccum))
        );
        this.fpsFrames = 0;
        this.fpsAccum = 0;
      }

      const delta = Math.min(this.clock.getDelta(), 0.05);
      const elapsed = this.clock.elapsedTime;

      try {
        this.step(delta, elapsed);
        this.camera.getWorldDirection(_v1);
        _v2.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
        soundEngine.updateAudioListener(this.camera.position, _v1, _v2);
        this.updateDrunkPostProcessing(delta, elapsed);

        if (!this.contextLost) {
          const useComposer = Boolean(
            this.composer &&
              (this.qualityConfig.enableBloom ||
                Boolean(this.colorGradePass?.enabled) ||
                Boolean(this.drunkPass?.enabled))
          );
          if (useComposer && this.composer) {
            try {
              this.composer.render();
            } catch (err) {
              console.warn('[GameEngine] Post-processing disabled after render error:', err);
              this.composer.dispose();
              this.composer = null;
              this.bloomPass = null;
              this.colorGradePass = null;
              this.drunkPass = null;
              this.renderer.render(this.scene, this.camera);
            }
          } else {
            this.renderer.render(this.scene, this.camera);
          }
        }
      } catch (err) {
        console.error('[GameEngine] Frame update error:', err);
      }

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

    const worldTimeScale =
      this.mode === 'playing' &&
      this.currentLevel.isGaijinStage &&
      this.gaijinWeedTimer > 0
        ? 0.62
        : 1.0;

    this.world.update(this.playerPos.z, elapsed, delta * worldTimeScale);
    this.propDestruction.update(delta * worldTimeScale);
    this.stage1Vfx.update(delta * worldTimeScale);
    if (this.isStage1Active()) {
      this.stage1LivingCrowd.update(
        delta * worldTimeScale,
        elapsed,
        this.playerPos,
        this.world.getStage1TrainState?.() ?? null
      );
    }
    this.updateStage1ShaderAccents(delta);
    this.atmosphereMotes.position.z = this.playerPos.z;
    this.atmosphereMotes.position.y =
      this.world.getGroundY(this.playerPos.z) + Math.sin(elapsed * 0.7) * 0.18;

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
      if (this.currentLevel.characterId === 'bumping_man') {
        this.bumpingManAdapter.update({
          mode: 'menu',
          delta,
          elapsed,
          forwardSpeed: 0,
          isGrounded: true,
          playerVy: 0,
          lateralVelocity: 0,
          groundSlope: 0,
          slideTimer: 0,
          dashTimer: 0,
          stumbleTimer: 0,
          feverActive: false,
          sprintActive: false,
          finalePhase: 'none',
          trackFallPhase: 'none',
        });
      }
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
      const angle = elapsed * 0.18;
      _v1.set(Math.sin(angle) * 2.2, 2.55, 5.45 + Math.cos(angle) * 0.9);
      this.camera.position.lerp(_v1, 1 - Math.exp(-3 * delta));
      _v2.set(0, 1.5, -13.5);
      this.camera.lookAt(_v2);
      return;
    }

    if (this.mode === 'finale') {
      this.stepFinale(delta, elapsed);
      return;
    }

    if (this.mode === 'gameover') {
      if (this.currentLevel.characterId === 'bumping_man') {
        this.bumpingManAdapter.update({
          mode: 'gameover',
          delta,
          elapsed,
          forwardSpeed: 0,
          isGrounded: true,
          playerVy: 0,
          lateralVelocity: 0,
          groundSlope: 0,
          slideTimer: 0,
          dashTimer: 0,
          stumbleTimer: 0,
          feverActive: false,
          sprintActive: false,
          finalePhase: 'none',
          trackFallPhase: 'none',
        });
      }
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 6, delta);
      return;
    }

    if (this.trackFallPhase !== 'none') {
      this.stepVomitParticles(delta);
      this.stepTrackFall(delta, elapsed);
      return;
    }

    // Stage 4 Pre-Run Japanese Male Warning Intro (pauses clock & run speed)
    if (this.stageIntroTimer > 0) {
      this.stageIntroTimer = Math.max(0, this.stageIntroTimer - delta);
      this.playerModel.rig.rotation.z = Math.sin(elapsed * 3.8) * 0.17;
      this.playerModel.rig.rotation.x = 0.14 + Math.cos(elapsed * 2.6) * 0.06;
      this.playerModel.leftArm.rotation.x = -0.35 + Math.sin(elapsed * 3.8) * 0.25;
      this.playerModel.rightArm.rotation.x = -0.25 - Math.sin(elapsed * 3.8) * 0.25;
      if (this.playerModel.dizzyStars) {
        this.playerModel.dizzyStars.visible = true;
        this.playerModel.dizzyStars.rotation.y += delta * 3.8;
      }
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
      const orbitX = Math.sin(elapsed * 1.1) * 3.8;
      _v1.set(orbitX, 2.75, 4.9);
      this.camera.position.lerp(_v1, 1 - Math.exp(-4.5 * delta));
      _v2.set(0, 1.05, -2.5);
      this.camera.lookAt(_v2);
      if (this.stageIntroTimer === 0) {
        this.emitWorldPopup(this.playerPos, 'RUN!!', 'WATCH BOTH EDGES!', 'perfect');
      }
      this.pushHudSnapshot();
      return;
    }

    this.stepVomitParticles(delta);

    // Brief arcade hitstop freeze-frame on heavy crashes & super impacts
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - delta);
      this.updateCamera(delta);
      return;
    }

    // ---------------- ACTIVE RUNNER GAMEPLAY ----------------
    this.timeRemaining = Math.max(0, this.timeRemaining - delta);
    const urgencyRatio = THREE.MathUtils.clamp(
      1 - this.timeRemaining / this.currentLevel.durationSeconds,
      0,
      1
    );
    soundEngine.setUrgency(urgencyRatio);

    if (this.timeRemaining <= 0) {
      this.vomitTimer = 0;
      this.beginTrainFinale('missed_train');
      return;
    }

    // Stage 4 Over-Drinking 3-Second "Bero Bero" Vomit Cooldown!
    if (this.vomitTimer > 0) {
      this.vomitTimer = Math.max(0, this.vomitTimer - delta);
      this.currentForwardSpeed = 0;
      this.vomitVoiceTimer -= delta;
      if (this.vomitVoiceTimer <= 0 && this.vomitTimer > 0.6) {
        this.vomitVoiceTimer = 1.6;
        soundEngine.playDrunkVomit();
        voiceOverEngine.playDrunkVomitLine();
      }
      this.vomitEmitCooldown -= delta;
      if (this.vomitEmitCooldown <= 0) {
        this.vomitEmitCooldown = 0.04;
        this.spawnVomitDroplets();
      }

      // Stage 4: Progressively lose personal articles (phone, jacket, tie & glasses) during vomit cooldown!
      if (this.vomitTimer <= 2.75 && this.vomitDropStep === 0) {
        this.vomitDropStep = 1;
        this.dropDrunkVomitArticle('phone', 'DROPPED PHONE!!');
      } else if (this.vomitTimer <= 1.85 && this.vomitDropStep === 1) {
        this.vomitDropStep = 2;
        this.dropDrunkVomitArticle('jacket', 'SUIT JACKET OFF!!');
      } else if (this.vomitTimer <= 0.95 && this.vomitDropStep === 2) {
        this.vomitDropStep = 3;
        this.dropDrunkVomitArticle('tie', 'LOST TIE & GLASSES!!');
        this.dropDrunkVomitArticle('glasses');
      }

      // Comedic hunched retching animation + camera framing
      this.playerModel.rig.position.y = -0.16 + Math.abs(Math.sin(elapsed * 18)) * 0.09;
      this.playerModel.rig.rotation.x = 0.86 + Math.sin(elapsed * 22) * 0.18;
      this.playerModel.rig.rotation.z = Math.sin(elapsed * 13) * 0.14;
      this.playerModel.rig.rotation.y = Math.sin(elapsed * 5) * 0.1;
      this.playerModel.leftArm.rotation.x = -0.85;
      this.playerModel.rightArm.rotation.x = -0.85;
      this.playerModel.leftLeg.rotation.x = 0.25;
      this.playerModel.rightLeg.rotation.x = -0.25;
      if (this.playerModel.dizzyStars) {
        this.playerModel.dizzyStars.visible = true;
        this.playerModel.dizzyStars.rotation.y += delta * 8.5;
      }

      _v1.set(
        this.playerPos.x + 1.65,
        2.15,
        this.playerPos.z + 4.3
      );
      this.camera.position.lerp(_v1, 1 - Math.exp(-7 * delta));
      _v2.set(this.playerPos.x, 0.85, this.playerPos.z - 0.8);
      this.camera.lookAt(_v2);

      if (this.warningMessageTimer > 0) {
        this.warningMessageTimer -= delta;
        if (this.warningMessageTimer <= 0) this.warningMessage = null;
      }
      if (this.vomitTimer === 0) {
        this.sakeMeter = 55;
        this.timeSinceLastSake = 0;
        this.invulnTimer = 1.3;
        this.playerModel.rig.position.set(0, 0, 0);
        this.playerModel.rig.rotation.set(0, 0, 0);
        this.playerModel.leftLeg.rotation.set(0, 0, 0);
        this.playerModel.rightLeg.rotation.set(0, 0, 0);
        this.emitWorldPopup(this.playerPos, 'RECOVERED!', 'EASY ON THE SAKE!', 'dodge');
      }
      this.pushHudSnapshot();
      return;
    }

    // Stage 4 Drunk Salaryman sobriety drain + sake bottle survival
    if (this.currentLevel.isDrunkStage) {
      this.drunkRunClock += delta;
      this.timeSinceLastSake += delta;
      const drainRate = this.feverTimer > 0 ? 2.1 : 5.2;
      this.sakeMeter = Math.max(0, this.sakeMeter - drainRate * delta);
      if (this.sakeMeter < 28 && this.sakeMeter > 0) {
        const nowMs = performance.now();
        if (nowMs - this.lastLowSakeWarnAt > 3600) {
          this.lastLowSakeWarnAt = nowMs;
          this.warningMessage = 'SAKE LOW! DRINK A BOTTLE OR PASS OUT!';
          this.warningMessageTimer = 1.5;
        }
      }
      if (this.sakeMeter <= 0) {
        this.triggerDrunkGameOver('passed_out');
        return;
      }
      this.updateSakePickups(delta, elapsed);
      if (this.vomitTimer > 0) {
        this.pushHudSnapshot();
        return;
      }
    }

    // Stage 5 American Gaijin Rage/Weed pickups, armor/fumble cooldowns & emerald haze puffs
    if (this.currentLevel.isGaijinStage) {
      if (this.gaijinGearLossCooldown > 0) {
        this.gaijinGearLossCooldown = Math.max(0, this.gaijinGearLossCooldown - delta);
      }
      if (this.fumbleCooldown > 0) {
        this.fumbleCooldown = Math.max(0, this.fumbleCooldown - delta);
      }
      if (this.gaijinRageTimer > 0) {
        this.gaijinRageTimer = Math.max(0, this.gaijinRageTimer - delta);
      }
      if (this.gaijinWeedTimer > 0) {
        this.gaijinWeedTimer = Math.max(0, this.gaijinWeedTimer - delta);
        this.weedSmokeCooldown -= delta;
        if (this.weedSmokeCooldown <= 0) {
          this.weedSmokeCooldown = 0.08;
          this.spawnWeedSmokePuff();
        }
      }
      this.updateSakePickups(delta, elapsed);
    }

    // Cooldowns, abilities & visual timers
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - delta);
    if (this.slashAnimTimer > 0) this.slashAnimTimer = Math.max(0, this.slashAnimTimer - delta);
    if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - delta);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - delta);
    if (this.feverTimer > 0) this.feverTimer = Math.max(0, this.feverTimer - delta);
    if (this.crashFlashTimer > 0) this.crashFlashTimer = Math.max(0, this.crashFlashTimer - delta);
    if (this.bumpFlashTimer > 0) this.bumpFlashTimer = Math.max(0, this.bumpFlashTimer - delta);
    if (this.samuraiSlashFlashTimer > 0) {
      this.samuraiSlashFlashTimer = Math.max(0, this.samuraiSlashFlashTimer - delta);
    }
    if (this.kanjiBannerTimer > 0) {
      this.kanjiBannerTimer = Math.max(0, this.kanjiBannerTimer - delta);
      if (this.kanjiBannerTimer === 0) {
        this.kanjiBannerPayload = null;
      }
    }
    if (this.impactLight.intensity > 0.05) {
      this.impactLight.intensity = THREE.MathUtils.damp(this.impactLight.intensity, 0, 14, delta);
    } else {
      this.impactLight.intensity = 0;
    }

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
    this.comboSystem.tick(delta);

    this.processJoystickRunnerActions(delta);
    this.updateRunnerPlayer(delta, elapsed);
    if (this.currentLevel.isGaijinStage && this.fumbleActive) {
      this.updateFumbleBall(delta, elapsed);
    }
    if (this.trackFallPhase !== 'none' || this.mode !== 'playing') {
      this.pushHudSnapshot();
      return;
    }

    // Stage 5: Check underground Yamanote crossing train warning & lethal impact
    if (this.currentLevel.isGaijinStage) {
      const crossingWarn = this.world.getCrossingWarning?.(this.playerPos.z) ?? null;
      this.trainCrossingAlert = crossingWarn;
      if (crossingWarn && crossingWarn !== this.lastCrossingWarnText) {
        this.lastCrossingWarnText = crossingWarn;
        const nowMs = performance.now();
        if (nowMs - this.lastCrossingBellAt > 2400) {
          this.lastCrossingBellAt = nowMs;
          soundEngine.playCrossingBell();
          voiceOverEngine.playMilestone('gaijin_train_warn');
        }
      } else if (!crossingWarn) {
        this.lastCrossingWarnText = null;
      }

      if (this.world.checkCrossingTrainHit?.(this.playerPos)) {
        this.triggerGaijinTrainHit();
        return;
      }
    } else {
      this.trainCrossingAlert = null;
    }

    const distMeters = Math.max(0, -this.playerPos.z);
    const progressRatio = THREE.MathUtils.clamp(distMeters / this.currentLevel.totalMeters, 0, 1);
    const zone = this.world.getZoneAtDistance(distMeters);

    const effectiveComboMultiplier = this.comboSystem.getActiveMultiplier(
      this.feverTimer > 0
    );

    const npcState = this.npcManager.update(
      delta * worldTimeScale,
      elapsed,
      this.playerPos,
      zone.id,
      progressRatio,
      this.world.obstacles,
      this.settings.showTargetIndicators,
      true,
      () => {
        soundEngine.playSecurityWhistle();
      },
      this.handleNpcPairCollision,
      (kind) => {
        if (kind === 'shuriken') soundEngine.playShurikenThrow();
        else soundEngine.playPoliceGunshot();
      },
      effectiveComboMultiplier,
      this.combo
    );
    if (this.isStage1Active()) {
      this.stage1Vfx.trackAirborneAndLandingNpcs(
        this.npcManager.getAllNpcs(),
        (z) => this.world.getGroundY(z),
        delta * worldTimeScale
      );
    }
    this.chaserActive = npcState.chaserActive;
    soundEngine.setCrowdDensity(
      npcState.density.densityMultiplier,
      npcState.density.surgeRatio
    );

    const nextDensityTier = npcState.density.tierLabel;
    if (nextDensityTier !== this.lastDensityTier) {
      if (
        (nextDensityTier === 'CROWDED' &&
          (this.lastDensityTier === 'NORMAL' || this.lastDensityTier === 'BUSY')) ||
        nextDensityTier === 'RUSH SURGE'
      ) {
        this.emitWorldPopup(
          this.playerPos,
          nextDensityTier === 'RUSH SURGE' ? 'RUSH SURGE!!' : 'CROWD SURGE!',
          `${effectiveComboMultiplier}x Multiplier = Dense Hazards!`,
          'danger'
        );
      }
      this.lastDensityTier = nextDensityTier;
    }

    this.checkRunnerCollisions(delta);
    if (this.mode === 'playing' && this.currentLevel.isSamuraiStage) {
      this.checkEnemyProjectiles();
    }
    if (this.mode !== 'playing') return;
    this.checkTicketGates();
    this.checkEscalatorBoosts();
    this.updateCamera(delta);

    // Check reaching Platform boarding zone!
    if (distMeters >= this.currentLevel.totalMeters) {
      this.beginTrainFinale('caught_train');
      return;
    }

    this.hudSyncTimer += delta;
    if (this.hudSyncTimer >= this.qualityConfig.hudInterval) {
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
    const progressRatio = THREE.MathUtils.clamp(distMeters / this.currentLevel.totalMeters, 0, 1);
    const isFinalSprint = distMeters >= this.currentLevel.totalMeters - 85 || this.timeRemaining <= 14;
    const isGaijin = Boolean(this.currentLevel.isGaijinStage);

    // Auto-forward base speed ramps from 8.6 -> 13.4 m/s (+ daily speed scale, combo perks, Rage, Fever & sprint!)
    let targetSpeed =
      THREE.MathUtils.lerp(isGaijin ? 10.2 : 8.6, isGaijin ? 14.8 : 13.4, progressRatio) *
      (this.activeDailyChallenge?.speedScale ?? 1);
    if (isFinalSprint) targetSpeed += 2.2;
    if (this.combo >= 3) targetSpeed *= 1.09; // Speed Rush perk
    if (this.feverTimer > 0) targetSpeed *= 1.32;
    if (isGaijin && this.gaijinRageTimer > 0) targetSpeed *= 1.32;
    if (this.sprintHeld || this.keySprintHeld) targetSpeed *= 1.15;
    if (this.escalatorBoostTimer > 0) targetSpeed *= 1.32;
    if (this.bumpVisualTimer > 0) {
      this.bumpVisualTimer = Math.max(0, this.bumpVisualTimer - delta);
    }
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

    const isDrunk = Boolean(this.currentLevel.isDrunkStage);
    const hasOpenEdges = isDrunk || isGaijin;
    const activeEdge = hasOpenEdges
      ? this.world.openEdgeRanges.find(
          (r) => this.playerPos.z <= r.maxZ && this.playerPos.z >= r.minZ
        )
      : undefined;

    // Stage 4 Drunk Salaryman: wobbly sinusoidal sway + progressive sake escalation + spin bursts!
    let desiredX: number = LANE_XS[this.targetLane];
    if (isDrunk) {
      const bottles = this.sakeCollected;
      const drunkScale = Math.min(2.0, bottles * 0.24);
      this.drunkSwayPhase += delta * (2.6 + progressRatio * 0.65 + drunkScale * 1.35);
      if (this.spinBurstTimer > 0) {
        this.spinBurstTimer = Math.max(0, this.spinBurstTimer - delta);
      } else {
        this.spinBurstCooldown -= delta;
        if (this.spinBurstCooldown <= 0) {
          this.spinBurstTimer = 1.05 + Math.min(0.55, bottles * 0.08);
          this.spinBurstCooldown =
            Math.max(1.65, 4.2 - Math.min(2.1, bottles * 0.36)) + Math.random() * 1.5;
          this.spinDirection =
            this.targetLane >= 3
              ? Math.random() < 0.65
                ? 1
                : -1
              : this.targetLane <= 1
                ? Math.random() < 0.65
                  ? -1
                  : 1
                : Math.random() < 0.5
                  ? -1
                  : 1;
          soundEngine.playDrunkSpin();
          voiceOverEngine.playMilestone('drunk_spin');
          this.warningMessage = 'DIZZY SPIN! COUNTER-STEER!';
          this.warningMessageTimer = 1.25;
        }
      }

      const swayBase = 0.54 + Math.min(0.68, bottles * 0.11);
      const swayAmp = this.spinBurstTimer > 0 ? swayBase + 0.24 : swayBase;
      const lurchOffset =
        bottles >= 2
          ? Math.sin(this.drunkSwayPhase * 2.15) * Math.min(0.32, bottles * 0.055)
          : 0;
      const swayOffset = Math.sin(this.drunkSwayPhase) * swayAmp + lurchOffset;
      const spinDrift =
        this.spinBurstTimer > 0
          ? this.spinDirection * (0.98 + Math.min(0.55, bottles * 0.09))
          : 0;
      const minClampX = activeEdge?.leftOpen ? -5.85 : -4.82;
      const maxClampX = activeEdge?.rightOpen ? 5.85 : 4.82;
      desiredX = THREE.MathUtils.clamp(desiredX + swayOffset + spinDrift, minClampX, maxClampX);
    } else if (isGaijin && activeEdge) {
      // On Stage 5 open Platform 1, outer lanes sit near edges; small drift or wide swerve can drop onto Yamanote tracks
      const minClampX = activeEdge.leftOpen ? -5.55 : -4.82;
      const maxClampX = activeEdge.rightOpen ? 5.55 : 4.82;
      desiredX = THREE.MathUtils.clamp(desiredX, minClampX, maxClampX);
    }

    // Lateral lane damp (steering feels looser & wobblier with more sake!)
    const prevX = this.playerPos.x;
    const dampSpeed = isDrunk ? Math.max(7.2, 11.8 - this.sakeCollected * 0.55) : 15;
    this.playerPos.x = THREE.MathUtils.damp(
      this.playerPos.x,
      desiredX,
      dampSpeed,
      delta
    );
    const vx = (this.playerPos.x - prevX) / Math.max(0.001, delta);
    const drunkRoll = isDrunk
      ? Math.sin(this.drunkSwayPhase * 0.9) *
        (this.spinBurstTimer > 0 ? 0.095 : 0.032 + Math.min(0.045, this.sakeCollected * 0.008))
      : 0;
    this.lateralBank = THREE.MathUtils.damp(
      this.lateralBank,
      THREE.MathUtils.clamp(-vx * 0.011, -0.05, 0.05) + drunkRoll,
      10,
      delta
    );

    // Check falling off EITHER left or right open platform edge onto the live tracks (Stage 4 & Stage 5 Platform 1)!
    if (hasOpenEdges && activeEdge) {
      const edgeThreshold = isGaijin ? 5.28 : 5.25;
      const fellSide: 'left' | 'right' | null =
        activeEdge.leftOpen && this.playerPos.x < -edgeThreshold
          ? 'left'
          : activeEdge.rightOpen && this.playerPos.x > edgeThreshold
            ? 'right'
            : null;
      if (fellSide !== null) {
        this.trackFallPhase = 'falling';
        this.trackFallSide = fellSide;
        this.trackFallTimer = 0;
        this.dashTimer = 0;
        this.slideTimer = 0;
        this.world.triggerTrackHitTrain(this.playerPos.z, fellSide);
        soundEngine.playSlapstickFall();
        voiceOverEngine.playMilestone(isGaijin ? 'gaijin_train_warn' : 'drunk_edge');
        this.warningMessage =
          fellSide === 'left'
            ? 'FELL OFF LEFT EDGE! ONCOMING TRAIN!'
            : 'FELL OFF RIGHT EDGE! ONCOMING TRAIN!';
        this.warningMessageTimer = 2.0;
        this.emitWorldPopup(
          this.playerPos,
          'WHOA!!',
          fellSide === 'left' ? 'TUMBLED LEFT ON TRACKS!' : 'TUMBLED RIGHT ON TRACKS!',
          'danger'
        );
        return;
      }
      if (
        isDrunk &&
        ((activeEdge.leftOpen && this.playerPos.x < -3.45) ||
          (activeEdge.rightOpen && this.playerPos.x > 3.45))
      ) {
        const nowMs = performance.now();
        if (nowMs - this.lastEdgeWarnAt > 4200) {
          this.lastEdgeWarnAt = nowMs;
          voiceOverEngine.playMilestone('drunk_edge');
        }
      }
    }

    // Elevation-aware Ground & Vertical Jump Physics (Shibuya Scramble -> Stairs -> Underground Station)
    const groundY = this.world.getGroundY(this.playerPos.z);
    const groundSlope = this.world.getGroundSlope(this.playerPos.z);
    if (this.ceilingBonkCooldown > 0) {
      this.ceilingBonkCooldown = Math.max(0, this.ceilingBonkCooldown - delta);
    }

    if (!this.isGrounded || this.playerVy !== 0) {
      this.playerVy -= 28.5 * delta;
      this.playerPos.y += this.playerVy * delta;

      // Stage 5 Underground Station Ceiling Clamp (prevents Super Jump from clipping through the ceiling!)
      const ceilingY = isGaijin ? (this.world.getCeilingHeight?.(this.playerPos.z) ?? null) : null;
      const playerHeadHeight = 1.88;
      if (ceilingY !== null && this.playerPos.y + playerHeadHeight > ceilingY) {
        this.playerPos.y = Math.max(groundY, ceilingY - playerHeadHeight);
        if (this.playerVy > 0) {
          this.playerVy = -Math.max(3.6, Math.min(7.4, this.playerVy * 0.34));
          if (this.ceilingBonkCooldown <= 0) {
            this.ceilingBonkCooldown = 0.28;
            this.shakeTrauma = Math.min(1.2, this.shakeTrauma + 0.32);
            this.bumpFlashTimer = 0.14;
            this.impactLight.color.setHex(0xfacc15);
            this.impactLight.intensity = 5.5;
            _v3.set(this.playerPos.x, ceilingY - 0.15, this.playerPos.z);
            this.npcManager.spawnCrashDebris(_v3, 'sparks');
            this.propDestruction.spawnDebrisBurst(_v3, 'concrete', 1.15, 0, 8);
            soundEngine.playPropDestruction3D('stone_crack', _v3, 0.95);
            soundEngine.playCeilingBonk();
            haptics.nearMiss('obstacle');
            _v3.set(this.playerPos.x, this.playerPos.y + 1.85, this.playerPos.z);
            this.emitWorldPopup(_v3, 'BONK!', 'LOW STATION CEILING!', 'warning');
          }
        }
      }

      if (this.playerPos.y <= groundY) {
        const wasAirborne = !this.isGrounded;
        const impactVy = this.playerVy;
        this.playerPos.y = groundY;
        this.playerVy = 0;
        this.isGrounded = true;
        if (wasAirborne && this.isStage1Active()) {
          this.stage1Vfx.emitPlayerJumpLanding(this.playerPos, impactVy);
          this.stage1CamLandingDip = Math.max(
            -0.15,
            this.stage1CamLandingDip -
              THREE.MathUtils.clamp(Math.abs(impactVy) * 0.0085, 0.055, 0.14)
          );
        }
        if (this.queuedJumpTimer > 0) {
          this.triggerJump();
        } else if (this.queuedSlideTimer > 0) {
          this.queuedSlideTimer = 0;
          this.slideTimer = 0.85;
          this.slideGraceTimer = 0.16;
        }
      }
    } else {
      this.playerPos.y = groundY;
    }

    // Subtle visual lean into lane changes while staying aimed forward (-Z)
    const leanYaw = THREE.MathUtils.clamp(-vx * 0.045, -0.35, 0.35);
    this.playerYaw = Math.PI + leanYaw;

    // Rig animation (run, dash, jump, slide, stumble)
    if (this.isGrounded && this.slideTimer <= 0) {
      this.playerWalkPhase += delta * this.currentForwardSpeed * 1.18;
      soundEngine.playFootstep(this.currentForwardSpeed > 11.5);
    }

    const useGltfBumpingMan =
      this.currentLevel.characterId === 'bumping_man' &&
      this.bumpingManAdapter.isUsingGltf();

    if (useGltfBumpingMan) {
      this.bumpingManAdapter.update({
        mode: 'playing',
        delta,
        elapsed,
        forwardSpeed: this.currentForwardSpeed,
        isGrounded: this.isGrounded,
        playerVy: this.playerVy,
        lateralVelocity: vx,
        groundSlope,
        slideTimer: this.slideTimer,
        dashTimer: this.dashTimer,
        stumbleTimer: this.stumbleTimer,
        feverActive: this.feverTimer > 0,
        sprintActive:
          this.sprintHeld || this.keySprintHeld || this.escalatorBoostTimer > 0,
        bumpVisualTimer: this.bumpVisualTimer,
        bumpVisualSeq: this.bumpVisualSeq,
        bumpVisualSide: this.bumpVisualSide,
        trackFallPhase: this.trackFallPhase,
        trackFallSide: this.trackFallSide,
        finalePhase: 'none',
      });
    } else {
      const phaseSin = this.isGrounded ? Math.sin(this.playerWalkPhase) : 0.48;
      const swing = this.isGrounded ? phaseSin * 0.72 : 0.35;
      this.playerModel.leftLeg.rotation.x = swing;
      this.playerModel.rightLeg.rotation.x = -swing;

      let leftKneeX = this.isGrounded ? 0.16 + Math.max(0, -phaseSin) * 0.78 : 0.52;
      let rightKneeX = this.isGrounded ? 0.16 + Math.max(0, phaseSin) * 0.78 : 0.34;
      let leftElbowX = -0.58 - Math.max(0, phaseSin) * 0.42;
      let rightElbowX = -0.58 - Math.max(0, -phaseSin) * 0.42;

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
        leftKneeX = 0.25;
        rightKneeX = 0.78;
        leftElbowX = -0.65;
        rightElbowX = -0.65;
      } else if (this.dashTimer > 0 || this.slashAnimTimer > 0) {
        if (this.currentLevel.characterId === 'samurai') {
          this.playerModel.rig.position.y = 0;
          const slashProgress = 1 - Math.max(this.dashTimer, this.slashAnimTimer) / 0.28;
          this.playerModel.rig.rotation.z = 0.22 * Math.sin(slashProgress * Math.PI);
          this.playerModel.rig.rotation.x = 0.22;
          this.playerModel.rightArm.rotation.x = THREE.MathUtils.lerp(-1.95, 0.72, slashProgress);
          this.playerModel.rightArm.rotation.z = THREE.MathUtils.lerp(-0.95, 0.55, slashProgress);
          this.playerModel.leftArm.rotation.x = 0.6;
        } else if (this.currentLevel.characterId === 'american_gaijin') {
          // Stage 5 Explosive Football Tackle Spear + Heisman Stiff-Arm + Cradled Ball!
          const tackleP = 1 - Math.min(1, this.dashTimer / 0.36);
          this.playerModel.rig.position.y = -0.24 * Math.sin(tackleP * Math.PI);
          this.playerModel.rig.rotation.x = 0.64;
          this.playerModel.rig.rotation.z = -0.26 * Math.sin(tackleP * Math.PI);
          this.playerModel.rightArm.rotation.set(-1.42, 0.45, 0.38);
          this.playerModel.leftArm.rotation.set(-1.68, 0.14, 0.34);
          const tackleSwing = Math.sin(elapsed * 34) * 1.05;
          this.playerModel.leftLeg.rotation.x = tackleSwing;
          this.playerModel.rightLeg.rotation.x = -tackleSwing;
        } else {
          this.playerModel.rig.position.y = 0;
          this.playerModel.rig.rotation.z = 0.28;
          this.playerModel.rig.rotation.x = 0.24;
          this.playerModel.rightArm.rotation.x = -0.85;
          this.playerModel.rightArm.rotation.z = -0.5;
          this.playerModel.leftArm.rotation.x = 0.65;
          leftKneeX = 0.45;
          rightKneeX = 0.45;
          leftElbowX = -0.75;
          rightElbowX = -0.55;
        }
      } else if (!this.isGrounded) {
        this.playerModel.rig.position.y = 0;
        this.playerModel.rig.rotation.x = 0.12;
        this.playerModel.rig.rotation.z = 0;
        this.playerModel.leftArm.rotation.x = -0.9;
        this.playerModel.rightArm.rotation.x = isGaijin ? -0.55 : -0.9;
        this.playerModel.rightArm.rotation.z = isGaijin ? 0.16 : 0;
        leftKneeX = 0.62;
        rightKneeX = 0.32;
        leftElbowX = -0.55;
        rightElbowX = -0.55;
      } else if (this.stumbleTimer > 0) {
        this.playerModel.rig.position.y = 0;
        this.playerModel.rig.rotation.x = -0.22 * Math.sin(elapsed * 28);
        this.playerModel.rig.rotation.z = 0.2 * Math.cos(elapsed * 22);
        leftKneeX = 0.3;
        rightKneeX = 0.3;
        leftElbowX = -0.45;
        rightElbowX = -0.45;
      } else {
        this.playerModel.rig.position.y = THREE.MathUtils.damp(
          this.playerModel.rig.position.y,
          0,
          14,
          delta
        );
        const drunkBodyWobble = isDrunk ? Math.sin(this.drunkSwayPhase * 1.35) * 0.16 : 0;
        this.playerModel.rig.rotation.z = THREE.MathUtils.damp(
          this.playerModel.rig.rotation.z,
          -vx * 0.028 + drunkBodyWobble,
          14,
          delta
        );
        const slopeLean = groundSlope * 0.55;
        this.playerModel.rig.rotation.x = THREE.MathUtils.damp(
          this.playerModel.rig.rotation.x,
          (isDrunk ? 0.16 + Math.cos(this.drunkSwayPhase * 1.1) * 0.08 : isGaijin ? 0.18 : 0.12) + slopeLean,
          12,
          delta
        );
        this.playerModel.leftArm.rotation.x = isDrunk ? -0.42 + swing * 0.4 : -swing * 0.9;
        if (
          this.currentLevel.characterId === 'school_kid' &&
          this.stage2ClothesState.phone
        ) {
          this.playerModel.rightArm.rotation.set(-1.18, 0.25, -0.22);
        } else {
          this.playerModel.rightArm.rotation.x = isGaijin ? -0.45 + swing * 0.35 : swing * 0.9;
          this.playerModel.rightArm.rotation.y = 0;
          this.playerModel.rightArm.rotation.z = isDrunk ? 0.18 : isGaijin ? 0.16 : 0;
        }
        this.playerModel.leftArm.rotation.z = 0;
      }

      if (this.playerModel.leftKnee) this.playerModel.leftKnee.rotation.x = leftKneeX;
      if (this.playerModel.rightKnee) this.playerModel.rightKnee.rotation.x = rightKneeX;
      if (this.playerModel.leftElbow) this.playerModel.leftElbow.rotation.x = leftElbowX;
      if (this.playerModel.rightElbow) this.playerModel.rightElbow.rotation.x = rightElbowX;

      if (this.currentLevel.characterId === 'school_kid') {
        const lookingAtPhone =
          this.stage2ClothesState.phone &&
          this.isGrounded &&
          this.slideTimer <= 0 &&
          this.dashTimer <= 0 &&
          this.stumbleTimer <= 0;
        this.playerModel.head.rotation.x = THREE.MathUtils.damp(
          this.playerModel.head.rotation.x,
          lookingAtPhone ? 0.24 : 0,
          14,
          delta
        );
      }
    }

    if (isDrunk) {
      if (this.spinBurstTimer > 0) {
        this.playerModel.rig.rotation.y += delta * 15 * this.spinDirection;
        this.playerModel.rig.rotation.z = Math.sin(elapsed * 16) * 0.26;
      } else {
        // Normalize Y rotation to [-PI, PI] and damp back to forward
        let curY = this.playerModel.rig.rotation.y % (Math.PI * 2);
        if (curY > Math.PI) curY -= Math.PI * 2;
        if (curY < -Math.PI) curY += Math.PI * 2;
        this.playerModel.rig.rotation.y = THREE.MathUtils.damp(curY, 0, 12, delta);
      }
      if (this.playerModel.dizzyStars) {
        this.playerModel.dizzyStars.visible =
          this.spinBurstTimer > 0 || this.sakeMeter < 35;
        this.playerModel.dizzyStars.rotation.y += delta * 4.8;
      }
    }

    if (this.playerModel.slashArc) {
      const slActive =
        this.currentLevel.characterId === 'samurai' &&
        (this.dashTimer > 0 || this.slashAnimTimer > 0);
      this.playerModel.slashArc.visible = slActive;
      if (slActive) {
        const sp = 1 - Math.max(this.dashTimer, this.slashAnimTimer) / 0.28;
        this.playerModel.slashArc.rotation.z = -1.1 + sp * 2.4;
        const smat = this.playerModel.slashArc.material as THREE.MeshBasicMaterial;
        smat.opacity = 0.9 * (1 - sp * 0.75);
      }
    }

    this.playerModel.root.position.copy(this.playerPos);
    this.playerModel.root.rotation.y = this.playerYaw;

    // Keep shadow frustum, glowing floor halo & 3D speed-streak lines anchored around runner
    const isStage1 = this.currentLevel.id === 'tokyo-station';
    this.keyLight.position.set(
      isStage1 ? 14 : 10,
      groundY + (isStage1 ? 16 : 21),
      this.playerPos.z + (isStage1 ? 6 : 8)
    );
    this.keyLight.target.position.set(this.playerPos.x * 0.35, groundY, this.playerPos.z - 10);
    this.sunFillLight.position.set(18, groundY + 4.5, this.playerPos.z - 8);
    this.impactLight.position.x = this.playerPos.x;
    this.impactLight.position.y = this.playerPos.y + 1.6;
    this.impactLight.position.z = this.playerPos.z - 0.6;
    this.playerLaneHalo.position.set(this.playerPos.x, groundY + 0.028, this.playerPos.z);
    const haloMat = this.playerLaneHalo.material as THREE.MeshBasicMaterial;
    if (this.feverTimer > 0) {
      haloMat.color.setHex(0xf472b6);
      haloMat.opacity = 0.88;
      this.playerLaneHalo.scale.setScalar(1.45 + Math.sin(elapsed * 20) * 0.12);
    } else if (isGaijin && this.gaijinWeedTimer > 0) {
      haloMat.color.setHex(0x4ade80);
      haloMat.opacity = 0.82;
      this.playerLaneHalo.scale.setScalar(1.32 + Math.sin(elapsed * 12) * 0.08);
    } else if (isGaijin && this.gaijinRageTimer > 0) {
      haloMat.color.setHex(0xf59e0b);
      haloMat.opacity = 0.85;
      this.playerLaneHalo.scale.setScalar(1.38 + Math.sin(elapsed * 18) * 0.1);
    } else if (this.dashTimer > 0) {
      haloMat.color.setHex(0xfacc15);
      haloMat.opacity = 0.78;
      this.playerLaneHalo.scale.setScalar(1.3);
    } else if (this.shieldActive) {
      haloMat.color.setHex(0x22d3ee);
      haloMat.opacity = 0.68;
      this.playerLaneHalo.scale.setScalar(1.22);
    } else if (this.escalatorBoostTimer > 0) {
      haloMat.color.setHex(0x22d3ee);
      haloMat.opacity = 0.68;
      this.playerLaneHalo.scale.setScalar(1.18);
    } else {
      haloMat.color.setHex(isGaijin ? 0xef4444 : 0x38bdf8);
      haloMat.opacity = isStage1 ? 0.76 : 0.38;
      this.playerLaneHalo.scale.setScalar(isStage1 ? 1.08 : 1.0);
    }

    const isSprinting =
      this.sprintHeld ||
      this.keySprintHeld ||
      this.escalatorBoostTimer > 0;
    const showWind =
      this.currentForwardSpeed > (isStage1 ? 11.1 : 12.0) ||
      (isStage1 && isSprinting) ||
      this.dashTimer > 0 ||
      this.feverTimer > 0 ||
      this.gaijinRageTimer > 0 ||
      this.escalatorBoostTimer > 0;
    this.speedLineMat.color.setHex(
      this.gaijinWeedTimer > 0
        ? 0x4ade80
        : this.feverTimer > 0 || this.gaijinRageTimer > 0
          ? 0xfde047
          : isStage1 && this.combo >= 5
            ? 0xfde047
            : 0xe0f2fe
    );
    this.speedLineMat.opacity =
      this.feverTimer > 0 || this.gaijinRageTimer > 0
        ? 0.62
        : isStage1 && (this.dashTimer > 0 || isSprinting)
          ? 0.48
          : 0.36;
    if (isStage1) {
      this.stage1Vfx.updateSprintAndSlideEffects({
        pos: this.playerPos,
        groundY,
        forwardSpeed: this.currentForwardSpeed,
        isSprinting,
        isDash: this.dashTimer > 0,
        isFever: this.feverTimer > 0,
        isGrounded: this.isGrounded,
        isSliding: this.slideTimer > 0,
        combo: this.combo,
        delta,
      });
    }
    for (let i = 0; i < this.speedLines.length; i++) {
      const line = this.speedLines[i];
      if (!showWind || i >= this.qualityConfig.maxSpeedLines) {
        line.visible = false;
        continue;
      }
      line.visible = true;
      const d = line.userData as {
        offsetX: number;
        offsetY: number;
        offsetZ: number;
        speedMul: number;
      };
      d.offsetZ += this.currentForwardSpeed * d.speedMul * delta;
      if (d.offsetZ > 4) {
        d.offsetZ = -20 - Math.random() * 8;
        d.offsetX = (Math.random() < 0.5 ? -1 : 1) * (1.8 + Math.random() * 3.8);
        d.offsetY = 0.5 + Math.random() * 2.8;
      }
      line.position.set(
        this.playerPos.x + d.offsetX,
        this.playerPos.y + d.offsetY,
        this.playerPos.z + d.offsetZ
      );
    }
  }

  private checkRunnerCollisions(delta: number): void {
    for (const [id, cd] of this.nearMissCooldowns) {
      if (cd - delta <= 0) this.nearMissCooldowns.delete(id);
      else this.nearMissCooldowns.set(id, cd - delta);
    }

    const isGaijin = Boolean(this.currentLevel.isGaijinStage);
    const impactCtx = this.getPropImpactContext();
    const canSmashGatePosts =
      impactCtx.isGaijin ||
      impactCtx.isFever ||
      impactCtx.isDashing ||
      impactCtx.forwardSpeed >= 12.1 ||
      (!impactCtx.isGrounded && Math.abs(impactCtx.verticalVelocity) >= 7.5);

    // 0. Destructible Overhead Signs, Departure Boards, Lights, Banners, Vents & Ticket Gate Machines
    const motionEvents = this.world.processPropMotion(
      this.playerPos,
      this.prevPlayerZ,
      this.playerVy,
      canSmashGatePosts,
      impactCtx.isGaijinRaging || impactCtx.isDashing || impactCtx.isFever
    );
    for (const ev of motionEvents) {
      this.applyPropDestructionEvent(ev, impactCtx);
    }

    // 1. Static Track Obstacles (Jumpable, Slideable, Full) with swept-Z & elevation-aware bounds
    const segMinZ = Math.min(this.prevPlayerZ, this.playerPos.z) - 0.28;
    const segMaxZ = Math.max(this.prevPlayerZ, this.playerPos.z) + 0.28;
    const playerHalfX = 0.28;

    for (const obs of this.world.obstacles) {
      if (obs.smashed) continue;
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

      const obsGroundY = this.world.getGroundY((obs.minZ + obs.maxZ) * 0.5);
      const heightOverObs = this.playerPos.y - obsGroundY;

      if (obs.kind === 'jump' && heightOverObs > 0.48) {
        if (!this.dodgedObsSet.has(obs.id)) {
          this.dodgedObsSet.add(obs.id);
          this.obstaclesDodged += 1;
          this.score += 35;
          soundEngine.playDodgeBonus();
          this.emitWorldPopup(this.playerPos, '+35', 'CLEAN LEAP!', 'dodge');
        }
        continue;
      }

      if (obs.kind === 'slide' && isGaijin && heightOverObs > 2.25) {
        if (!this.dodgedObsSet.has(obs.id)) {
          this.dodgedObsSet.add(obs.id);
          this.obstaclesDodged += 1;
          this.score += 45;
          soundEngine.playDodgeBonus();
          this.emitWorldPopup(this.playerPos, '+45', 'SUPER LEAP!', 'dodge');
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

      // High-speed / Jump-force / Dash / Fever / Stage 5 Football hits smash cleanly through destructible props!
      if (this.propDestruction.canBreakProp(impactCtx, obs.kind)) {
        if (!this.dodgedObsSet.has(obs.id)) {
          this.dodgedObsSet.add(obs.id);
          this.obstaclesDodged += 1;
          obs.smashed = true;
          const impactForce = this.propDestruction.computeImpactForce(impactCtx);
          const smashEv = this.world.smashPropObstacle(obs.id, this.playerPos, impactForce);
          if (smashEv) {
            this.applyPropDestructionEvent(smashEv, impactCtx);
          } else {
            const fallbackMat =
              obs.kind === 'full' ? 'concrete' : obs.kind === 'slide' ? 'metal' : 'wood';
            const fallbackPropKind =
              obs.kind === 'full' ? 'pillar' : obs.kind === 'slide' ? 'slide_gantry' : 'bench';
            const res = this.propDestruction.triggerBreak(
              this.playerPos,
              fallbackMat,
              impactCtx,
              isGaijin ? 75 : 65,
              0,
              { propKind: fallbackPropKind }
            );
            this.score += res.bonusPoints;
            this.shakeTrauma = Math.min(1.2, this.shakeTrauma + res.screenShake);
            if (res.hitstop > 0) {
              this.hitstopTimer = Math.max(this.hitstopTimer, res.hitstop);
            }
            this.bumpFlashTimer = 0.14;
            this.impactLight.color.setHex(res.flashColor);
            this.impactLight.intensity = res.flashIntensity;
            this.npcManager.spawnCrashDebris(this.playerPos, 'sparks');
            haptics.bump(obs.kind === 'full', this.combo, res.impactForce);
            this.emitWorldPopup(
              this.playerPos,
              `+${res.bonusPoints}!`,
              isGaijin ? 'GAIJIN SMASH!' : impactCtx.isFever ? 'FEVER SMASH!' : 'PROP SMASH!',
              'perfect'
            );
          }
          // Stage 5: Crashing into heavy full pillars without Tackle/Rage/Fever can knock the football loose!
          if (
            isGaijin &&
            obs.kind === 'full' &&
            this.dashTimer <= 0 &&
            this.feverTimer <= 0 &&
            this.gaijinRageTimer <= 0
          ) {
            this.triggerFootballFumble();
          }
        }
        continue;
      }

      // Hit obstacle!
      if (!this.dodgedObsSet.has(obs.id) && this.invulnTimer <= 0) {
        this.dodgedObsSet.add(obs.id);
        this.handleObstacleStumble(obs);
      }
    }

    // 2. Active NPC Collisions (Asymmetric: generous bump envelope + combo perks!)
    const speedReachBonus = this.combo >= 3 ? 0.18 : 0;
    const bumpRadius =
      this.feverTimer > 0
        ? 2.15
        : this.dashTimer > 0 || isGaijin
          ? 1.72 + speedReachBonus
          : 1.24 + speedReachBonus;
    const dangerRadius = 0.80;
    const obstacleCartRadius = 0.92;

    const isStage1 = this.currentLevel.id === 'tokyo-station';
    for (const npc of this.npcManager.getAllNpcs()) {
      if (
        !npc.active ||
        npc.aiState === 'knocked' ||
        npc.aiState === 'getting_up' ||
        npc.aiState === 'comedian_gag' ||
        npc.state === 'knocked' ||
        npc.recoveryImmunityTimer > 0 ||
        (isStage1 && npc.hasScoredPlayerBump)
      ) {
        continue;
      }

      const effCat = this.npcManager.getEffectiveCategory(npc);
      let dx = npc.pos.x - this.playerPos.x;
      let dz = npc.pos.z - this.playerPos.z;

      // 5+ Combo Perk: Shoulder Magnet gently pulls nearby valid targets into your bump arc!
      if (
        (this.combo >= 5 || this.feverTimer > 0) &&
        (effCat === 'target' || effCat === 'bonus') &&
        dz < 0.8 &&
        dz > -3.6 &&
        Math.abs(dx) < 2.25 &&
        Math.abs(dx) > 0.25
      ) {
        npc.pos.x = THREE.MathUtils.damp(npc.pos.x, this.playerPos.x, 4.8, delta);
        dx = npc.pos.x - this.playerPos.x;
      }

      const dist = Math.hypot(dx, dz);

      const isHazardOrObstacle =
        !isGaijin &&
        (effCat === 'dangerous' || effCat === 'chaser' || effCat === 'obstacle');

      const effectiveRadius =
        !isGaijin && effCat === 'obstacle'
          ? obstacleCartRadius
          : !isGaijin && effCat === 'chaser'
            ? npc.aiState === 'lunging'
              ? dangerRadius + 0.06
              : npc.aiState === 'recovering'
                ? dangerRadius - 0.08
                : dangerRadius
            : isHazardOrObstacle
              ? dangerRadius
              : npc.archetype === 'sumo'
                ? bumpRadius + 0.34
                : bumpRadius;

      if (dist < effectiveRadius) {
        const heightOverNpc = this.playerPos.y - npc.pos.y;

        // Security Guard Chaser -> instant bust unless jumping high right over or in Fever (or Gaijin!)
        if (!isGaijin && effCat === 'chaser') {
          if (heightOverNpc > 1.15 || this.feverTimer > 0) continue;
          this.triggerCaughtGameOver(npc);
          return;
        }

        // Moving Obstacle: Delivery Worker + Cart -> jump over, Fever smash, or crash (Gaijin plows straight through!)
        if (!isGaijin && effCat === 'obstacle') {
          if (heightOverNpc > 0.85) {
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

        // Dangerous NPCs -> Stage 2 strips items first before hearts; otherwise resets combo & loses 1 life!
        if (!isGaijin && effCat === 'dangerous') {
          if (heightOverNpc > 1.15 || this.feverTimer > 0) continue;
          if (this.invulnTimer <= 0) {
            this.handleDangerousFoul(npc);
            if (this.mode !== 'playing') return;
          }
          continue;
        }

        // Valid / Bonus Targets (or ALL NPCs on Stage 5!) -> BUMP!
        if (Math.abs(heightOverNpc) < 1.45) {
          this.executeSuccessfulBump(npc, dx, dz);
          if (this.mode !== 'playing') return;
        }
      } else {
        // Stage 2 Kawaii Schoolgirl danger cry when approaching Chikan Otoko ahead!
        if (
          this.currentLevel.chikanInstantLose &&
          npc.archetype === 'chikan_otoko' &&
          dz < 0 &&
          dz > -9.5 &&
          Math.abs(dx) < 2.2
        ) {
          const nowMs = performance.now();
          if (nowMs - this.lastDangerCryAt > 4800) {
            this.lastDangerCryAt = nowMs;
            voiceOverEngine.playMilestone('kawaii_danger');
          }
        }
        if (
          !isGaijin &&
          this.playerPos.z < -12 &&
          (effCat === 'dangerous' || effCat === 'chaser') &&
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
  }

  private getPropImpactContext(): PropImpactContext {
    return {
      forwardSpeed: this.currentForwardSpeed,
      verticalVelocity: this.playerVy,
      isGrounded: this.isGrounded,
      isDashing: this.dashTimer > 0,
      isFever: this.feverTimer > 0,
      isGaijin: Boolean(this.currentLevel.isGaijinStage),
      isGaijinRaging: this.gaijinRageTimer > 0,
      combo: this.combo,
    };
  }

  private applyPropDestructionEvent(
    ev: PropDestructionEvent,
    impactCtx: PropImpactContext
  ): void {
    const res = this.propDestruction.triggerBreak(
      ev.pos,
      ev.materialKind,
      impactCtx,
      ev.points,
      ev.lateralBias ?? 0,
      { propKind: ev.kind, electric: ev.electric }
    );
    this.score += res.bonusPoints;
    this.bumpFlashTimer = 0.18;
    _v3.set(ev.pos.x, ev.pos.y, ev.pos.z);

    this.shakeTrauma = Math.min(1.2, this.shakeTrauma + res.screenShake);
    if (res.hitstop > 0) {
      this.hitstopTimer = Math.max(this.hitstopTimer, res.hitstop);
    }
    this.impactLight.color.setHex(res.flashColor);
    this.impactLight.intensity = res.flashIntensity;
    this.npcManager.spawnCrashDebris(_v3, 'sparks');

    if (ev.kind === 'pillar') {
      haptics.bump(true, this.combo, 2.2);
    } else if (ev.kind === 'ticket_gate') {
      haptics.bump(true, this.combo, 1.5);
    } else if (ev.kind === 'bench' || ev.kind === 'luggage') {
      haptics.bump(false, this.combo, res.impactForce);
    } else {
      haptics.nearMiss('obstacle');
    }

    this.emitWorldPopup(_v3, `${ev.title} +${res.bonusPoints}`, ev.subtitle, 'perfect');
  }

  private handleObstacleStumble(obs: RunnerObstacle): void {
    // 8+ Combo Perk: Bumper Shield absorbs 1 crash without breaking combo!
    if (this.shieldActive) {
      this.shieldActive = false;
      this.invulnTimer = 0.85;
      this.shakeTrauma = Math.min(1.2, this.shakeTrauma + 0.55);
      this.bumpFlashTimer = 0.28;
      this.impactLight.color.setHex(0x38bdf8);
      this.impactLight.intensity = 6.5;
      this.npcManager.spawnCrashDebris(this.playerPos, 'shield');
      soundEngine.playShieldBreak();
      haptics.shieldBreak();
      this.emitWorldPopup(this.playerPos, 'SHIELD SAVE!', 'Combo Preserved!', 'dodge');
      return;
    }

    if (
      this.currentLevel.isSamuraiStage &&
      this.detachSamuraiArmorPiece(`BONKED ${obs.label.toUpperCase()}!`)
    ) {
      this.dashTimer = 0;
      this.bumpVisualTimer = 0;
      this.stumbleTimer = 0.24;
      this.invulnTimer = 0.85;
      this.shakeTrauma = Math.min(1.2, this.shakeTrauma + 0.64);
      this.crashFlashTimer = 0.26;
      this.impactLight.color.setHex(0xf59e0b);
      this.impactLight.intensity = 7.0;
      this.npcManager.spawnCrashDebris(this.playerPos, 'sparks');
      return;
    }

    this.dashTimer = 0;
    this.bumpVisualTimer = 0;
    this.stumbleTimer = 0.55;
    this.invulnTimer = 0.85;
    this.shakeTrauma = Math.min(1.2, this.shakeTrauma + 0.78);
    this.hitstopTimer = 0.04;
    this.crashFlashTimer = 0.42;
    this.impactLight.color.setHex(0xef4444);
    this.impactLight.intensity = 7.5;
    this.combo = 0;
    this.comboTimer = 0;
    this.playerPos.z += 1.4;
    this.npcManager.spawnCrashDebris(this.playerPos, 'sparks');
    this.warningMessage = `BONK! Hit ${obs.label}!`;
    this.warningMessageTimer = 1.5;
    soundEngine.playObstacleStumble();
    haptics.heavyCrash();
    this.emitWorldPopup(this.playerPos, 'CRASH!', 'Combo Reset', 'warning');
    this.triggerStageComedyClothDamage();
  }

  private handleDeliveryCrash(npc: RunnerNpc): void {
    const isDashing = this.dashTimer > 0;
    const isSamurai = Boolean(this.currentLevel.isSamuraiStage);
    if (this.shieldActive || this.feverTimer > 0 || isDashing) {
      if (this.shieldActive && this.feverTimer <= 0 && !isDashing) {
        this.shieldActive = false;
        soundEngine.playShieldBreak();
        haptics.shieldBreak();
        this.npcManager.spawnCrashDebris(npc.pos, 'shield');
      } else {
        soundEngine.playDeliveryCrash();
        haptics.bump(true, this.combo, npc.stats.mass);
      }
      if (isSamurai && isDashing) {
        this.detachSamuraiArmorPiece('CART SMASH!');
      }
      const cartSmashShake =
        npc.physicsController.computeCameraShakeIntensity({
          bypassedHeavy: true,
        }) * 0.85;
      this.invulnTimer = Math.max(this.invulnTimer, 0.55);
      this.shakeTrauma = Math.min(1.2, this.shakeTrauma + cartSmashShake);
      this.npcManager.spawnBoxScatter(npc.pos);
      npc.aiState = 'knocked';
      npc.state = 'knocked';
      npc.stateTimer = 1.1;
      npc.canChainCollide = false;
      npc.hitToken = this.npcManager.allocHitToken();
      npc.knockVel.set((Math.random() - 0.5) * 9, 0, -10);
      npc.knockVelY = 7.2;
      npc.spinRate = 14;
      npc.rollRate = 12;
      this.score += 120;
      this.emitWorldPopup(
        this.playerPos,
        '+120!',
        isDashing ? 'DASH BREAK! CART SMASHED!' : 'CART SMASHED!',
        'dodge'
      );
      return;
    }

    if (isSamurai && this.detachSamuraiArmorPiece('CART CRASH!')) {
      this.invulnTimer = 0.95;
      this.stumbleTimer = 0.28;
      this.shakeTrauma = Math.min(1.2, this.shakeTrauma + 0.72);
      this.crashFlashTimer = 0.3;
      this.npcManager.spawnBoxScatter(npc.pos);
      npc.aiState = 'knocked';
      npc.state = 'knocked';
      npc.stateTimer = 1.05;
      npc.canChainCollide = false;
      npc.knockVel.set((Math.random() - 0.5) * 7, 0, -7);
      npc.knockVelY = 6.2;
      npc.spinRate = 12;
      npc.rollRate = 13;
      return;
    }

    const cartCrashShake = npc.physicsController.computeCameraShakeIntensity({
      isCrash: true,
    });
    this.dashTimer = 0;
    this.stumbleTimer = 0.65;
    this.currentForwardSpeed *= 0.42;
    this.invulnTimer = 1.05;
    this.shakeTrauma = Math.min(1.2, this.shakeTrauma + cartCrashShake);
    this.hitstopTimer = 0.05;
    this.crashFlashTimer = 0.5;
    this.impactLight.color.setHex(0xef4444);
    this.impactLight.intensity = 8.5;
    this.comboSystem.resetCombo();
    this.playerPos.z += 2.2;
    this.npcManager.spawnBoxScatter(npc.pos);
    this.npcManager.spawnCrashDebris(npc.pos, 'sparks');
    if (this.isStage1Active()) {
      _v3.copy(npc.pos);
      this.stage1Vfx.emitCollisionImpact({
        pos: _v3,
        dirX: 0,
        dirZ: 1,
        strength: 'foul',
        combo: 0,
        isDash: false,
        isFever: false,
      });
      this.stage1ShaderPulse = Math.max(this.stage1ShaderPulse, 0.7);
      this.stage1CamImpulseZ = Math.min(0.18, this.stage1CamImpulseZ + 0.14);
      this.stage1LivingCrowd.notifyChaosEvent(_v3, 1.3);
    }
    npc.aiState = 'knocked';
    npc.state = 'knocked';
    npc.stateTimer = 1.05;
    npc.canChainCollide = false;
    npc.knockVel.set((Math.random() - 0.5) * 7, 0, -7);
    npc.knockVelY = 6.2;
    npc.spinRate = 12;
    npc.rollRate = 13;
    const crashLine = pickRandomDialogue(
      'delivery_worker',
      'bump',
      this.currentLevel.characterId
    );
    npc.speechLine = crashLine;
    npc.speechTimer = 1.8;
    npc.speechStyle = 'speech';
    npc.speechIsBump = true;
    npcVoiceSfxManager.playNpcBumpReaction(
      'delivery_worker',
      this.currentLevel.characterId,
      crashLine,
      true
    );
    this.warningMessage = 'DELIVERY CRASH! Combo Reset!';
    this.warningMessageTimer = 1.7;
    soundEngine.playDeliveryCrash();
    haptics.heavyCrash();
    this.emitWorldPopup(this.playerPos, 'CRASH!', 'Watch the Cart!', 'warning');
    this.triggerStageComedyClothDamage();
  }

  private hasStage2ProtectiveLayer(): boolean {
    return (
      this.currentLevel.characterId === 'school_kid' &&
      (this.stage2ClothesState.phone ||
        this.stage2ClothesState.backpack ||
        this.stage2ClothesState.uniform ||
        this.stage2ClothesState.blue_bikini ||
        this.stage2ClothesState.pink_heart)
    );
  }

  private handleDangerousFoul(npc: RunnerNpc): void {
    const isStage2Protected = this.hasStage2ProtectiveLayer();
    const isChikan =
      this.currentLevel.chikanInstantLose && npc.archetype === 'chikan_otoko';

    if (isStage2Protected) {
      // Clarified Stage 2 rule: Lose items/outfits first before deducting hearts!
      this.comboSystem.resetCombo();
      this.shieldActive = false;
      this.dashTimer = 0;
      this.stumbleTimer = 0.36;
      this.invulnTimer = 1.15;
      this.hitstopTimer = 0.04;
      this.crashFlashTimer = 0.42;
    } else {
      const foulShake = npc.physicsController.computeCameraShakeIntensity({
        isCrash: true,
      });
      this.lives = Math.max(0, this.lives - 1);
      this.comboSystem.resetCombo();
      this.shieldActive = false;
      this.dashTimer = 0;
      this.stumbleTimer = 0.6;
      this.invulnTimer = 1.15;
      this.shakeTrauma = Math.min(1.2, this.shakeTrauma + foulShake);
      this.hitstopTimer = 0.045;
      this.crashFlashTimer = 0.55;
    }
    this.impactLight.color.setHex(isChikan ? 0xf472b6 : 0xdc2626);
    this.impactLight.intensity = 8.0;
    if (this.isStage1Active()) {
      _v3.copy(npc.pos);
      this.stage1Vfx.emitCollisionImpact({
        pos: _v3,
        dirX: npc.pos.x - this.playerPos.x >= 0 ? 1 : -1,
        dirZ: -0.5,
        strength: 'foul',
        combo: 0,
        isDash: false,
        isFever: false,
      });
      this.stage1ShaderPulse = Math.max(this.stage1ShaderPulse, 0.72);
      this.stage1CamImpulseZ = Math.min(0.18, this.stage1CamImpulseZ + 0.14);
      this.stage1LivingCrowd.notifyChaosEvent(_v3, 1.3);
    }

    npc.aiState = 'knocked';
    npc.state = 'knocked';
    npc.stateTimer = 1.0;
    npc.canChainCollide = false;
    npc.knockVel.set((npc.pos.x - this.playerPos.x >= 0 ? 1 : -1) * 7.5, 0, -5.5);
    npc.knockVelY = 5.5;
    npc.spinRate = 13;
    npc.rollRate = 11;
    const foulLine = pickRandomDialogue(
      npc.archetype,
      'bump',
      this.currentLevel.characterId
    );
    npc.speechLine = foulLine;
    npc.speechTimer = 2.0;
    npc.speechStyle = 'speech';
    npc.speechIsBump = true;
    npcVoiceSfxManager.playNpcBumpReaction(
      npc.archetype,
      this.currentLevel.characterId,
      foulLine,
      true
    );

    if (isStage2Protected) {
      if (isChikan) {
        voiceOverEngine.playMilestone('kawaii_danger');
      }
      this.warningMessage = isChikan
        ? 'KYAA!! CHIKAN GRABBED AN ITEM! OTAKU ESCALATING!'
        : 'ITEM LOST!! PROTECT REMAINING GEAR!';
      this.warningMessageTimer = 1.8;
      haptics.heavyCrash();
      this.emitWorldPopup(this.playerPos, 'ITEM LOST!', 'Combo Reset!', 'warning');
      this.triggerStageComedyClothDamage();
      return;
    }

    const profile = NPC_PROFILES[npc.archetype];
    this.warningMessage = this.currentLevel.onlyStaffFoul
      ? `STAFF FOUL! -1 LIFE! (${this.lives} LEFT) · Don't bump ${profile.label}!`
      : `OUCH! -1 LIFE! (${this.lives} LEFT) · Avoid ${profile.label}!`;
    this.warningMessageTimer = 2.0;
    soundEngine.playSecurityWhistle();
    haptics.foulImpact(this.lives);
    this.emitWorldPopup(
      this.playerPos,
      '-1 LIFE!',
      'Combo Reset!',
      'danger'
    );
    this.triggerStageComedyClothDamage();

    if (this.lives <= 0) {
      this.triggerCaughtGameOver(npc);
    }
  }

  private executeSuccessfulBump(npc: RunnerNpc, dx: number, dz: number): void {
    if (npc.aiState === 'knocked') return;

    const profile = NPC_PROFILES[npc.archetype];
    const isSamurai = this.currentLevel.characterId === 'samurai';
    const isGaijin = Boolean(this.currentLevel.isGaijinStage);
    const isKawaii =
      Boolean(this.currentLevel.isKawaiiTheme) ||
      this.currentLevel.characterId === 'school_kid';
    const isDashing = this.dashTimer > 0;
    const isFever = this.feverTimer > 0;
    const isPerfect =
      this.dashTimer > 0.08 && this.dashTimer < 0.25 && !this.dashHitSomething;
    this.dashHitSomething = true;

    const isStage1 = this.currentLevel.id === 'tokyo-station';
    const hitToken = this.npcManager.allocHitToken();
    const physicsRes = npc.physicsController.applyPlayerImpact(
      npc,
      dx,
      dz,
      this.currentForwardSpeed,
      isDashing || isGaijin,
      isFever || isGaijin,
      isSamurai,
      hitToken,
      this.npcManager.getAllNpcs(),
      isStage1
    );

    if (isSamurai) {
      this.slashAnimTimer = 0.28;
      this.npcManager.sliceNpc(npc, dx, dz, npc.stats.canChainCollide);
    }

    const scoreRes = this.comboSystem.registerPlayerBump(npc, {
      isPerfect,
      isSamurai,
      feverActive: isFever,
      shieldActive: this.shieldActive,
      noAbilities: Boolean(this.activeDailyChallenge?.noAbilities),
      dailyScoreBonusPct: this.activeDailyChallenge?.scoreBonusPct ?? 0,
      isStage1,
    });
    if (!scoreRes.scored) return;

    // Visual-only directional shoulder-bump trigger (Upper-body layer in Stage 1 GLB adapter)
    this.bumpVisualSide =
      Math.abs(dx) < 0.08
        ? (this.bumpVisualSide === 1 ? -1 : 1)
        : dx > 0
          ? 1
          : -1;
    this.bumpVisualTimer = npc.archetype === 'sumo' ? 0.42 : 0.36;
    this.bumpVisualSeq += 1;

    if (physicsRes.heavyResisted && !isGaijin) {
      this.currentForwardSpeed = Math.max(
        3.2,
        this.currentForwardSpeed * physicsRes.playerSpeedMultiplier
      );
      this.playerPos.z += physicsRes.playerPushbackZ;
    }

    // Stage 5: Football armor stays on much longer (3 heavy hits / Sumo + 4.2s cooldown), & non-tackle crashes knock football loose!
    let lostGearPiece: GaijinGearPiece | null = null;
    let remainingGearCount = 4;
    if (
      isGaijin &&
      (npc.archetype === 'sumo' ||
        npc.archetype === 'security_guard' ||
        npc.archetype === 'delivery_worker' ||
        npc.archetype === 'tourist')
    ) {
      if (this.gaijinGearLossCooldown <= 0) {
        this.gaijinGearHitsBuffer += 1;
        if (npc.archetype === 'sumo' || this.gaijinGearHitsBuffer >= 3) {
          const intact = (['cleats', 'pads', 'jersey', 'helmet'] as GaijinGearPiece[]).filter(
            (p) => this.gaijinGearState[p]
          );
          if (intact.length > 0) {
            const nonHelmet = intact.filter((p) => p !== 'helmet');
            const pool = nonHelmet.length > 0 ? nonHelmet : intact;
            lostGearPiece = pool[Math.floor(Math.random() * pool.length)];
            this.gaijinGearState[lostGearPiece] = false;
            if (this.americanGaijinModel.gaijinGear?.[lostGearPiece]) {
              this.americanGaijinModel.gaijinGear[lostGearPiece].visible = false;
            }
            this.gearBrokenCount += 1;
            this.gaijinGearLossCooldown = 4.2;
            this.gaijinGearHitsBuffer = 0;
            remainingGearCount = intact.length - 1;
            this.npcManager.spawnGaijinGearDebris(this.playerPos, lostGearPiece);
            soundEngine.playGearBreak();
            voiceOverEngine.playMilestone('gaijin_gear_break');
          }
        }
      }

      if (
        !isDashing &&
        !isFever &&
        this.gaijinRageTimer <= 0 &&
        (npc.archetype === 'sumo' ||
          npc.archetype === 'delivery_worker' ||
          npc.archetype === 'security_guard')
      ) {
        this.triggerFootballFumble();
      }
    }

    let lostSamuraiPiece: SamuraiArmorPiece | null = null;
    if (isSamurai && (npc.archetype === 'sumo' || npc.archetype === 'tourist')) {
      if (this.detachSamuraiArmorPiece(npc.archetype === 'sumo' ? 'SUMO COLLISION!' : 'SUITCASE CLASH!', false)) {
        lostSamuraiPiece = 'do'; // marker that armor popped on this hit
      }
    }

    if (scoreRes.unlockedShield) {
      this.shieldActive = true;
      this.emitWorldPopup(this.playerPos, 'SHIELD ON!', '8-Hit Bonus!', 'dodge');
    }

    if (this.feverTimer <= 0 && !this.activeDailyChallenge?.noAbilities) {
      this.comboCharge = Math.min(100, this.comboCharge + scoreRes.chargeGain);
    }

    const multiplier = scoreRes.multiplier;
    const totalPts = scoreRes.pointsAwarded;
    const isChikan =
      npc.archetype === 'chikan_otoko' && !this.currentLevel.chikanInstantLose;

    const bumpLine = pickRandomDialogue(
      npc.archetype,
      'bump',
      this.currentLevel.characterId
    );
    npc.speechLine = bumpLine;
    npc.speechTimer = 1.75;
    npc.speechCooldown = 4.0;
    npc.speechStyle = 'speech';
    npc.speechIsBump = true;

    // Comic Starburst + Archetype-Specific Realistic Debris Scatter!
    _v3.copy(this.playerPos).lerp(npc.pos, 0.55);
    _v3.y = npc.pos.y + 1.35;
    if (isStage1) {
      const strength: Stage1ImpactStrength =
        npc.archetype === 'sumo'
          ? 'sumo'
          : npc.archetype === 'comedian'
            ? 'comedian'
            : isDashing || isFever || physicsRes.heavyResisted
              ? 'heavy'
              : isPerfect || this.combo >= 4 || this.currentForwardSpeed > 11.4
                ? 'medium'
                : 'light';
      this.stage1Vfx.emitCollisionImpact({
        pos: _v3,
        dirX: npc.knockVel.x || dx,
        dirZ: npc.knockVel.z || -1,
        strength,
        combo: this.combo,
        isDash: isDashing,
        isFever,
        isPerfect,
        comedianGag: npc.comedianGag,
      });
      this.stage1LivingCrowd.notifyChaosEvent(
        _v3,
        strength === 'sumo' || strength === 'heavy' ? 1.4 : 0.9
      );
      if (strength === 'sumo' || strength === 'heavy' || strength === 'comedian') {
        this.stage1CamFovPunch = Math.min(4.4, this.stage1CamFovPunch + 2.4);
        this.stage1CamImpulseX = THREE.MathUtils.clamp(-Math.sign(dx || 0.01) * 0.09, -0.14, 0.14);
        this.stage1CamImpulseZ = Math.min(0.16, this.stage1CamImpulseZ + 0.12);
        this.stage1BloomBoost = Math.max(this.stage1BloomBoost, strength === 'sumo' ? 0.18 : 0.12);
        this.stage1ShaderPulse = Math.max(this.stage1ShaderPulse, 0.52);
      } else if (strength === 'medium') {
        this.stage1CamFovPunch = Math.min(3.4, this.stage1CamFovPunch + 1.15);
        this.stage1CamImpulseZ = Math.min(0.12, this.stage1CamImpulseZ + 0.06);
        this.stage1BloomBoost = Math.max(this.stage1BloomBoost, 0.06);
        this.stage1ShaderPulse = Math.max(this.stage1ShaderPulse, 0.25);
      } else {
        this.stage1CamFovPunch = Math.min(2.2, this.stage1CamFovPunch + 0.45);
        this.stage1CamImpulseZ = Math.min(0.08, this.stage1CamImpulseZ + 0.03);
      }
    } else {
      this.spawnStarburst(_v3);
    }

    if (npc.archetype === 'salaryman' || npc.archetype === 'sleeping_salaryman' || npc.archetype === 'angry_commuter') {
      this.npcManager.spawnCrashDebris(npc.pos, 'briefcase');
    } else if (isStage1 && npc.archetype === 'comedian') {
      if (npc.comedianGag === 'briefcase_explosion') {
        this.npcManager.spawnCrashDebris(npc.pos, 'briefcase');
        this.npcManager.spawnCrashDebris(npc.pos, 'briefcase');
      } else {
        this.npcManager.spawnCrashDebris(npc.pos, 'briefcase');
      }
      this.npcManager.spawnCrashDebris(npc.pos, 'sparks');
    } else if (npc.archetype === 'headphone_guy') {
      this.npcManager.spawnCrashDebris(npc.pos, 'phone');
    } else if (npc.archetype === 'tourist' || isChikan) {
      this.npcManager.spawnCrashDebris(npc.pos, 'suitcase');
      this.npcManager.spawnCrashDebris(npc.pos, 'sparks');
    } else if (npc.archetype === 'delivery_worker') {
      if (npc.model.dollyCart) npc.model.dollyCart.visible = false;
      this.npcManager.spawnBoxScatter(npc.pos);
    } else {
      this.npcManager.spawnCrashDebris(npc.pos, 'sparks');
    }

    const isHeavySamuraiClash = isPerfect || npc.archetype === 'sumo' || npc.archetype === 'ninja';

    // Special Archetype & Character Effects!
    if (isChikan) {
      this.lives = Math.min(this.maxLives, this.lives + 1);
      soundEngine.playExtraLife();
      if (isSamurai) soundEngine.playSamuraiShingClash(this.combo, true);
      voiceOverEngine.playMilestone('chikan_bust');
      haptics.sumoSmash();
    } else if (isStage1 && npc.archetype === 'comedian') {
      if (npc.comedianGag === 'combo_jackpot') {
        this.comboSystem.activateComedianMultiplier(6.0);
        this.combo += 1;
        this.comboTimer = 5.0;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      }
      soundEngine.playComboMilestone();
      soundEngine.playCartoonBump(this.combo, true);
      haptics.bump(true, this.combo, 1.5);
    } else if (npc.archetype === 'ramen_customer') {
      if (npc.model.ramenBowl) npc.model.ramenBowl.visible = false;
      this.npcManager.spawnRamenExplosion(npc.pos);
      soundEngine.playRamenSplash();
      if (isSamurai) soundEngine.playSamuraiShingClash(this.combo, isHeavySamuraiClash);
    } else if (npc.archetype === 'sumo') {
      this.triggerSumoSmash(npc.pos, multiplier);
      if (isSamurai) soundEngine.playSamuraiShingClash(this.combo, true);
    } else if (isSamurai) {
      soundEngine.playSamuraiShingClash(this.combo, isHeavySamuraiClash);
    } else if (isKawaii) {
      soundEngine.playKawaiiBump(this.combo);
    } else {
      soundEngine.playCartoonBump(this.combo, isPerfect || isGaijin);
    }

    const displayCombo = this.combo;
    const displayMultiplier =
      isStage1 && npc.archetype === 'comedian' && npc.comedianGag === 'combo_jackpot'
        ? this.comboSystem.getActiveMultiplier(isFever)
        : multiplier;

    if (
      isStage1 &&
      (displayCombo === 2 ||
        displayCombo === 3 ||
        displayCombo === 5 ||
        displayCombo === 8 ||
        displayCombo === 10 ||
        (displayCombo > 10 && displayCombo % 5 === 0))
    ) {
      this.comboBanner = `${getStage1ComboTierLabel(displayCombo)} (${displayCombo} HIT)`;
      this.comboBannerTimer = 1.45;
    }

    // Japanese Voice-Over Clips for High-Combo Milestones + Main Character Lines (Stages 1-5) + NPC Reactions
    const voiceMilestone = getComboVoiceMilestone(this.combo);
    if (!isChikan && npc.archetype !== 'sumo' && voiceMilestone) {
      soundEngine.playComboMilestone();
      voiceOverEngine.playMilestone(voiceMilestone);
    } else if (isKawaii && !isChikan && npc.archetype !== 'sumo') {
      const nowMs = performance.now();
      if (nowMs - this.lastKawaiiVoiceAt > 3000) {
        this.lastKawaiiVoiceAt = nowMs;
        voiceOverEngine.playMilestone('kawaii_bump');
      } else {
        npcVoiceSfxManager.playNpcBumpReaction(
          npc.archetype,
          this.currentLevel.characterId,
          bumpLine
        );
      }
    } else if (isSamurai && !isChikan && npc.archetype !== 'sumo') {
      const nowMs = performance.now();
      if (npc.archetype === 'ninja' && nowMs - this.lastKawaiiVoiceAt > 2200) {
        this.lastKawaiiVoiceAt = nowMs;
        voiceOverEngine.playMilestone('samurai_slash');
      } else if (nowMs - this.lastKawaiiVoiceAt > 2800) {
        this.lastKawaiiVoiceAt = nowMs;
        voiceOverEngine.playMilestone(
          isPerfect || isDashing ? 'samurai_slash' : 'samurai_bump'
        );
      } else {
        npcVoiceSfxManager.playNpcBumpReaction(
          npc.archetype,
          this.currentLevel.characterId,
          bumpLine
        );
      }
    } else if (
      this.currentLevel.characterId === 'drunk_salaryman' &&
      !isChikan &&
      npc.archetype !== 'sumo'
    ) {
      const nowMs = performance.now();
      if (nowMs - this.lastKawaiiVoiceAt > 2900) {
        this.lastKawaiiVoiceAt = nowMs;
        voiceOverEngine.playMilestone('drunk_bump');
      } else {
        npcVoiceSfxManager.playNpcBumpReaction(
          npc.archetype,
          this.currentLevel.characterId,
          bumpLine
        );
      }
    } else if (isGaijin && !isChikan && npc.archetype !== 'sumo' && !lostGearPiece) {
      const nowMs = performance.now();
      if (nowMs - this.lastKawaiiVoiceAt > 3000) {
        this.lastKawaiiVoiceAt = nowMs;
        voiceOverEngine.playMilestone('gaijin_bump');
      } else {
        npcVoiceSfxManager.playNpcBumpReaction(
          npc.archetype,
          this.currentLevel.characterId,
          bumpLine
        );
      }
    } else if (!isChikan && npc.archetype !== 'sumo' && !lostGearPiece) {
      const nowMs = performance.now();
      if (
        this.currentLevel.characterId === 'bumping_man' &&
        nowMs - this.lastKawaiiVoiceAt > 3100
      ) {
        this.lastKawaiiVoiceAt = nowMs;
        voiceOverEngine.playMilestone('default_bump');
      } else {
        npcVoiceSfxManager.playNpcBumpReaction(
          npc.archetype,
          this.currentLevel.characterId,
          bumpLine
        );
      }
    }

    // Mass-scaled multi-axis trauma screen shake via NPCPhysicsController + micro hitstop + warm flash light!
    const bypassedHeavy = isDashing || isFever || isSamurai || isGaijin;
    const baseMassShake = npc.physicsController.computeCameraShakeIntensity({
      bypassedHeavy,
      isPerfect,
      combo: this.combo,
    });
    const traumaBoost = isChikan ? Math.max(baseMassShake, 0.78) : baseMassShake;
    this.shakeTrauma = Math.min(1.2, this.shakeTrauma + traumaBoost);
    if (npc.archetype === 'sumo' || isChikan || isPerfect || isSamurai || lostGearPiece) {
      this.hitstopTimer = npc.archetype === 'sumo' ? 0.045 : 0.03;
    }
    this.bumpFlashTimer = isPerfect || this.combo >= 3 || isGaijin || isSamurai ? 0.26 : 0.14;
    if (isSamurai) {
      this.samuraiSlashFlashTimer = isHeavySamuraiClash ? 0.28 : 0.22;
    }
    this.impactLight.color.setHex(
      isSamurai
        ? 0xe0f2fe
        : isKawaii
          ? 0xf472b6
          : isGaijin
            ? 0xef4444
            : npc.archetype === 'sumo' || isChikan
              ? 0xfacc15
              : 0xfbbf24
    );
    this.impactLight.intensity =
      npc.archetype === 'sumo' || lostGearPiece || isSamurai ? 8.8 : 5.5;
    if (isSamurai) {
      this.pushHudSnapshot();
    }

    if (lostGearPiece) {
      haptics.gearBreak(remainingGearCount);
    } else if (npc.archetype !== 'sumo' && !isChikan && !lostSamuraiPiece) {
      haptics.bump(isPerfect || isGaijin, this.combo, npc.stats.mass);
    }

    const samuraiChopLines = [
      `3-PIECE CHOP! x${multiplier}`,
      `HEADS UP! 3-WAY SPLIT x${multiplier}`,
      `TRIPLE BENTO! x${multiplier}`,
      `1·2·3 PIECE SPLIT! x${multiplier}`,
    ];
    const samuraiSub =
      npc.archetype === 'ninja'
        ? `NINJA CHOPPED IN 3! x${multiplier}`
        : npc.archetype === 'sumo'
          ? `3-PIECE SUMO SUSHI! x${multiplier}`
          : samuraiChopLines[Math.floor(Math.random() * samuraiChopLines.length)];

    const label = lostGearPiece ? `${lostGearPiece.toUpperCase()} OFF! +${totalPts}` : `+${totalPts}!`;
    const comedianSubMap: Record<string, string> = {
      helicopter_spin: `HELICOPTER SPIN! x${displayMultiplier}`,
      briefcase_explosion: `PAPER EXPLOSION! x${displayMultiplier}`,
      exaggerated_stumble: `SLAPSTICK STUMBLE! x${displayMultiplier}`,
      dramatic_knees: `DRAMATIC FINALE! x${displayMultiplier}`,
      combo_jackpot: `JACKPOT +1x MULTI! x${displayMultiplier}`,
      backflip_recovery: `ACROBAT FLIP! x${displayMultiplier}`,
    };
    const sub = lostGearPiece
      ? remainingGearCount === 0
        ? 'BARE & UNSTOPPABLE!!'
        : `ARMOR KNOCKED OFF (${remainingGearCount}/4 LEFT)`
      : isChikan
        ? isGaijin
          ? `CHIKAN TACKLED! x${multiplier}`
          : `+1 EXTRA LIFE! · x${multiplier}`
        : isStage1 && npc.archetype === 'comedian'
          ? comedianSubMap[npc.comedianGag] || `COMEDY BONUS! x${displayMultiplier}`
          : isSamurai
            ? samuraiSub
            : npc.archetype === 'sumo'
              ? physicsRes.heavyResisted && !isGaijin
                ? `HEAVY SUMO! DASH TO BREAK!`
                : `SUMO SMASH! x${multiplier}`
              : physicsRes.heavyResisted && !isGaijin
                ? `HEAVY SUITCASE! x${multiplier}`
                : isKawaii && npc.archetype === 'station_staff'
                  ? `KAWAII STAFF BOOP! x${multiplier}`
                  : isPerfect
                    ? `PERFECT! x${multiplier}`
                    : scoreRes.varietyBonus
                      ? `${profile.label} · VARIETY x${multiplier}`
                      : multiplier > 1
                        ? `${profile.label} · x${multiplier}`
                        : profile.label;
    this.emitWorldPopup(
      _v3,
      label,
      sub,
      lostGearPiece
        ? 'warning'
        : npc.archetype === 'sumo'
          ? 'sumo'
          : isChikan || isPerfect || isSamurai || npc.archetype === 'comedian'
            ? 'perfect'
            : 'score',
      isStage1 ? this.combo : undefined,
      isStage1
        ? npc.archetype === 'sumo' || this.combo >= 8
          ? 'large'
          : this.combo >= 3 || isPerfect || npc.archetype === 'comedian'
            ? 'medium'
            : 'normal'
        : undefined
    );
  }

  private detachSamuraiArmorPiece(causeLabel?: string, emitPopup = true): boolean {
    const pieces: SamuraiArmorPiece[] = ['kabuto', 'do', 'sode', 'suneate'];
    const intact = pieces.filter((p) => this.samuraiArmorState[p]);
    if (intact.length === 0) return false;

    const piece = intact[Math.floor(Math.random() * intact.length)];
    this.samuraiArmorState[piece] = false;
    if (this.samuraiModel.samuraiArmor?.[piece]) {
      this.samuraiModel.samuraiArmor[piece].visible = false;
    }
    this.samuraiArmorLostCount += 1;
    const remaining = intact.length - 1;
    this.npcManager.spawnSamuraiArmorDebris(this.playerPos, piece);
    soundEngine.playGearBreak();
    voiceOverEngine.playMilestone('samurai_armor_break');
    haptics.gearBreak(remaining);

    const pieceMeta: Record<SamuraiArmorPiece, { title: string; joke: string }> = {
      kabuto: { title: 'KABUTO OFF!', joke: 'SHINY CHONMAGE EXPOSED!' },
      do: { title: 'CUIRASS OFF!', joke: 'BARE CHEST & BANDAGES!' },
      sode: { title: 'PAULDRONS OFF!', joke: 'POLKA-DOT FUNDOSHI TIME!' },
      suneate: { title: 'SHINGUARDS OFF!', joke: 'STRIPED TABI SOCKS ONLY!' },
    };
    const meta = pieceMeta[piece];
    this.warningMessage =
      remaining === 0
        ? `FULL FUNDOSHI MODE! 0/4 ARMOR LEFT!`
        : `${meta.title} ${meta.joke} (${remaining}/4 LEFT)`;
    this.warningMessageTimer = 1.8;

    if (emitPopup) {
      this.emitWorldPopup(
        this.playerPos,
        meta.title,
        remaining === 0 ? 'BARE FUNDOSHI SAMURAI!' : `${causeLabel ? causeLabel + ' · ' : ''}${meta.joke}`,
        'warning'
      );
    }
    return true;
  }

  private triggerStageComedyClothDamage(): void {
    const charId = this.currentLevel.characterId;

    if (charId === 'bumping_man') {
      const order: Stage1ClothPiece[] = ['jacket', 'shorts', 'cap'];
      const nextPiece = order.find((p) => this.stage1ClothesState[p]);
      if (nextPiece) {
        this.stage1ClothesState[nextPiece] = false;
        if (this.bumpingManModel.stage1Clothes?.[nextPiece]) {
          this.bumpingManModel.stage1Clothes[nextPiece].visible = false;
        }
        this.npcManager.spawnStage1ClothDebris(this.playerPos, nextPiece);
      }
      soundEngine.playClothRip(false);
      this.shakeTrauma = Math.min(1.2, this.shakeTrauma + 0.92);
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
      this.bumpFlashTimer = 0.35;
      this.impactLight.color.setHex(0xfef08a);
      this.impactLight.intensity = 8.0;

      const subMap: Record<Stage1ClothPiece, string> = {
        jacket: 'JACKET RIPPED OFF!!',
        shorts: 'HEART BOXERS EXPOSED!!',
        cap: 'CAP BLOWN OFF!!',
      };
      this.kanjiBannerPayload = {
        kanji: '変へとう！',
        romaji: 'HEN HETOU!',
        sub: nextPiece ? subMap[nextPiece] : 'BARE COMEDY MODE!!',
        tone: 'hen',
      };
      this.kanjiBannerDuration = 1.75;
      this.kanjiBannerTimer = 1.75;
      return;
    }

    if (charId === 'school_kid') {
      const order = [
        'phone',
        'backpack',
        'uniform',
        'blue_bikini',
        'pink_heart',
      ] as const;
      const cutePrintNames = [
        'DUCK YELLOW',
        'MOUSE MINT',
        'STAR LAVENDER',
        'BERRY CORAL',
      ];
      const nextPiece = order.find((p) => this.stage2ClothesState[p]);
      let subText = '';

      if (nextPiece) {
        this.stage2ClothesState[nextPiece] = false;
        if (this.schoolKidModel.stage2Clothes?.[nextPiece]) {
          this.schoolKidModel.stage2Clothes[nextPiece].visible = false;
        }
        this.npcManager.spawnStage2ClothDebris(this.playerPos, nextPiece);
        this.stage2StripLevel = Math.min(5, this.stage2StripLevel + 1);
        if (nextPiece === 'pink_heart') {
          this.stage2CutePrintIdx = 0;
          this.schoolKidModel.stage2SetUnderwearPrint?.(0);
          subText = `${cutePrintNames[0]} PRINT!!`;
        } else {
          const pieceSubMap: Record<
            'phone' | 'backpack' | 'uniform' | 'blue_bikini',
            string
          > = {
            phone: 'SMARTPHONE DROPPED!!',
            backpack: 'BACKPACK KNOCKED OFF!!',
            uniform: 'BLUE BIKINI REVEAL!!',
            blue_bikini: 'PINK HEART PANTIES!!',
          };
          subText = pieceSubMap[nextPiece];
        }
      } else {
        this.stage2StripLevel = 6;
        this.stage2CutePrintIdx = (this.stage2CutePrintIdx + 1) % 4;
        this.schoolKidModel.stage2SetUnderwearPrint?.(this.stage2CutePrintIdx);
        this.npcManager.spawnStage2ClothDebris(this.playerPos, 'cute_prints');
        subText = `${cutePrintNames[this.stage2CutePrintIdx]} PRINT!!`;
      }

      this.npcManager.setStage2StripLevel(this.stage2StripLevel);

      const isExcitingReveal = this.stage2StripLevel >= 3;
      soundEngine.playClothRip(isExcitingReveal);
      if (isExcitingReveal) {
        voiceOverEngine.playMilestone('otaku_excited');
      }
      this.shakeTrauma = Math.min(1.2, this.shakeTrauma + 0.98);
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
      this.bumpFlashTimer = 0.42;
      this.impactLight.color.setHex(isExcitingReveal ? 0x38bdf8 : 0xf472b6);
      this.impactLight.intensity = 8.5;

      this.kanjiBannerPayload = {
        kanji: '最高！',
        romaji: 'SAIKOU!',
        sub: subText,
        tone: 'saikou',
      };
      this.kanjiBannerDuration = 1.85;
      this.kanjiBannerTimer = 1.85;
    }
  }

  private triggerFootballFumble(): void {
    if (!this.currentLevel.isGaijinStage || this.fumbleActive || this.fumbleCooldown > 0) {
      return;
    }
    this.fumbleActive = true;
    this.fumbleTimer = 6.5;
    this.fumbleCooldown = 4.0;
    if (this.americanGaijinModel.gaijinFootball) {
      this.americanGaijinModel.gaijinFootball.visible = false;
    }
    const groundY = this.world.getGroundY(this.playerPos.z);
    this.fumblePos.set(this.playerPos.x, groundY + 1.05, this.playerPos.z - 2.3);
    const sideDir = Math.random() < 0.5 ? -1 : 1;
    this.fumbleVel.set(
      sideDir * (4.0 + Math.random() * 2.5),
      7.4,
      -(this.currentForwardSpeed + 9.2)
    );
    if (this.fumbleBallMesh) {
      this.fumbleBallMesh.position.copy(this.fumblePos);
      this.fumbleBallMesh.visible = true;
    }
    if (this.fumbleRingMesh) {
      this.fumbleRingMesh.position.set(this.fumblePos.x, groundY + 0.04, this.fumblePos.z);
      this.fumbleRingMesh.visible = true;
    }
    this.shakeTrauma = Math.min(1.2, this.shakeTrauma + 0.56);
    soundEngine.playFootballFumble();
    haptics.fumbleDrop();
    this.warningMessage = 'FUMBLE!! GRAB THE BOUNCING FOOTBALL!';
    this.warningMessageTimer = 2.1;
    this.emitWorldPopup(this.playerPos, 'FUMBLE!!', 'RECOVER THE BALL!', 'warning');
    this.pushHudSnapshot();
  }

  private updateFumbleBall(delta: number, elapsed: number): void {
    if (!this.fumbleActive || !this.fumbleBallMesh || !this.fumbleRingMesh) return;
    this.fumbleTimer -= delta;

    // Smoothly slow forward Z speed slightly below Gaijin's run speed after initial kick so player can catch it!
    const targetFz = -(this.currentForwardSpeed * 0.72);
    this.fumbleVel.z = THREE.MathUtils.damp(this.fumbleVel.z, targetFz, 2.2, delta);
    this.fumbleVel.y -= 24 * delta;

    this.fumblePos.addScaledVector(this.fumbleVel, delta);
    if (this.fumblePos.x < -4.25) {
      this.fumblePos.x = -4.25;
      this.fumbleVel.x = Math.abs(this.fumbleVel.x) * 0.85 + 1.2;
    } else if (this.fumblePos.x > 4.25) {
      this.fumblePos.x = 4.25;
      this.fumbleVel.x = -Math.abs(this.fumbleVel.x) * 0.85 - 1.2;
    }

    const groundY = this.world.getGroundY(this.fumblePos.z);
    if (this.fumblePos.y <= groundY + 0.24) {
      this.fumblePos.y = groundY + 0.24;
      this.fumbleVel.y = 5.4 + Math.random() * 2.5;
      this.fumbleVel.x = (Math.random() - 0.5) * 9.2;
    }

    this.fumbleBallMesh.position.copy(this.fumblePos);
    this.fumbleBallMesh.rotation.x += delta * 11;
    this.fumbleBallMesh.rotation.y += delta * 8;
    this.fumbleBallMesh.rotation.z += delta * 6;
    this.fumbleBallMesh.visible = true;

    this.fumbleRingMesh.position.set(this.fumblePos.x, groundY + 0.04, this.fumblePos.z);
    this.fumbleRingMesh.scale.setScalar(1 + Math.sin(elapsed * 18) * 0.16);
    this.fumbleRingMesh.visible = true;

    const dx = Math.abs(this.playerPos.x - this.fumblePos.x);
    const dz = Math.abs(this.playerPos.z - this.fumblePos.z);
    const dy = Math.abs(this.playerPos.y + 0.8 - this.fumblePos.y);
    if (dx < 1.3 && dz < 1.55 && dy < 2.2) {
      this.recoverFumbleBall();
      return;
    }

    if (this.fumbleTimer <= 0 || this.fumblePos.z > this.playerPos.z + 3.8) {
      this.resetFumbleState();
      this.fumbleCooldown = 3.5;
      this.emitWorldPopup(this.playerPos, 'BALL LOST', 'New Snap!', 'warning');
      this.pushHudSnapshot();
    }
  }

  private recoverFumbleBall(): void {
    this.resetFumbleState();
    this.fumbleCooldown = 4.2;
    const bonusCombo = 3;
    this.combo += bonusCombo;
    this.comboTimer = Math.max(this.comboTimer, COMBO_RESET_SECONDS);
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    const pts = 500 * getComboMultiplier(this.combo);
    this.score += pts;
    this.comboCharge = Math.min(100, this.comboCharge + 24);
    this.shakeTrauma = Math.min(1.2, this.shakeTrauma + 0.96);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
    this.bumpFlashTimer = 0.36;
    this.impactLight.color.setHex(0xfacc15);
    this.impactLight.intensity = 9.0;

    soundEngine.playFumbleRecover();
    haptics.fumbleRecover();
    voiceOverEngine.playMilestone('gaijin_fumble_recover');
    this.npcManager.spawnCrashDebris(this.playerPos, 'sparks');
    _v3.copy(this.playerPos);
    _v3.y += 1.55;
    this.spawnStarburst(_v3);

    this.warningMessage = null;
    this.warningMessageTimer = 0;
    this.emitWorldPopup(
      _v3,
      `+${pts}!`,
      `FUMBLE RECOVERED! +${bonusCombo} COMBO!`,
      'perfect'
    );
    this.kanjiBannerPayload = {
      kanji: '好球回復！',
      romaji: 'NICE FUMBLE RECOVER!',
      sub: `+${bonusCombo} COMBO · +${pts} PTS`,
      tone: 'recover',
    };
    this.kanjiBannerDuration = 1.9;
    this.kanjiBannerTimer = 1.9;
    this.pushHudSnapshot();
  }

  private dropDrunkVomitArticle(
    piece: DrunkGearPiece,
    popupText?: string
  ): void {
    if (!this.drunkGearState[piece]) return;
    this.drunkGearState[piece] = false;
    if (this.drunkSalarymanModel.drunkGear?.[piece]) {
      this.drunkSalarymanModel.drunkGear[piece].visible = false;
    }
    this.npcManager.spawnDrunkGearDebris(this.playerPos, piece);
    this.shakeTrauma = Math.min(1.2, this.shakeTrauma + 0.28);
    soundEngine.playClothRip(false);
    if (popupText) {
      this.emitWorldPopup(this.playerPos, popupText, 'BERO VOMIT DROP!', 'warning');
    }
  }

  private checkEnemyProjectiles(): void {
    const groundY = this.world.getGroundY(this.playerPos.z);
    const jumpHeight = this.playerPos.y - groundY;
    const isParrying =
      this.dashTimer > 0 || this.slashAnimTimer > 0 || this.feverTimer > 0;
    const isDucking = this.slideTimer > 0 || this.slideGraceTimer > 0;

    for (const proj of this.npcManager.getProjectiles()) {
      if (!proj.active || proj.deflected) continue;
      const dx = proj.pos.x - this.playerPos.x;
      const dz = proj.pos.z - this.playerPos.z;
      const dist = Math.hypot(dx, dz);

      if (isParrying && dist < 1.65 && Math.abs(jumpHeight) < 1.8) {
        this.npcManager.deflectProjectile(proj, dx);
        this.samuraiDeflects += 1;
        const pts = 100 * getComboMultiplier(this.combo);
        this.score += pts;
        this.comboTimer = Math.max(this.comboTimer, 3.5);
        this.bumpFlashTimer = 0.22;
        this.impactLight.color.setHex(0x38bdf8);
        this.impactLight.intensity = 7.0;
        this.shakeTrauma = Math.min(1.2, this.shakeTrauma + 0.42);
        _v3.copy(proj.pos);
        this.spawnStarburst(_v3);
        soundEngine.playKatanaDeflect();
        voiceOverEngine.playMilestone('samurai_deflect');
        haptics.bump(true, this.combo);
        this.emitWorldPopup(
          _v3,
          `PARRIED! +${pts}`,
          proj.kind === 'shuriken' ? 'SHURIKEN SLICED!' : 'BULLET DEFLECTED!',
          'perfect'
        );
        continue;
      }

      if (
        !proj.dodgedAwarded &&
        proj.pos.z >= this.playerPos.z - 0.35 &&
        proj.pos.z <= this.playerPos.z + 1.2 &&
        Math.abs(dx) < 1.15 &&
        (jumpHeight > 0.65 || isDucking)
      ) {
        proj.dodgedAwarded = true;
        this.obstaclesDodged += 1;
        this.score += 30;
        soundEngine.playDodgeBonus();
        this.emitWorldPopup(
          this.playerPos,
          '+30',
          jumpHeight > 0.65 ? 'MATRIX LEAP!' : 'NINJA LIMBO!',
          'dodge'
        );
        continue;
      }

      if (
        dist < 0.62 &&
        jumpHeight <= 0.65 &&
        !isDucking &&
        this.invulnTimer <= 0
      ) {
        this.npcManager.consumeProjectile(proj);
        this.invulnTimer = 0.9;
        this.crashFlashTimer = 0.42;
        this.shakeTrauma = Math.min(1.2, this.shakeTrauma + 0.68);
        this.impactLight.color.setHex(0xef4444);
        this.impactLight.intensity = 7.5;

        if (this.shieldActive) {
          this.shieldActive = false;
          this.npcManager.spawnCrashDebris(this.playerPos, 'shield');
          soundEngine.playShieldBreak();
          haptics.shieldBreak();
          this.emitWorldPopup(this.playerPos, 'SHIELD SAVE!', 'Blocked Shot!', 'dodge');
          continue;
        }

        if (
          this.detachSamuraiArmorPiece(
            proj.kind === 'shuriken' ? 'SHURIKEN HIT!' : 'BLASTER HIT!'
          )
        ) {
          this.stumbleTimer = 0.25;
          continue;
        }

        this.lives = Math.max(0, this.lives - 1);
        this.comboSystem.resetCombo();
        this.stumbleTimer = 0.52;
        soundEngine.playObstacleStumble();
        haptics.foulImpact(this.lives);
        this.warningMessage =
          proj.kind === 'shuriken'
            ? `SHURIKEN IN THE FUNDOSHI! -1 LIFE (${this.lives} LEFT)`
            : `SHOT BY KOBAN BLASTER! -1 LIFE (${this.lives} LEFT)`;
        this.warningMessageTimer = 1.8;
        this.emitWorldPopup(
          this.playerPos,
          '-1 LIFE!',
          proj.kind === 'shuriken' ? 'NINJA STAR OUCH!' : 'POLICE BLASTER!',
          'danger'
        );
        if (this.lives <= 0) {
          this.triggerProjectileGameOver(proj.kind);
          return;
        }
      }
    }
  }

  private handleNpcPairCollision = (event: PairCollisionEvent): void => {
    const {
      source,
      victim,
      chainDepth,
      chainImpactIndex,
      cameraShakeIntensity,
      reactionKind,
    } = event;
    const isSamurai = this.currentLevel.characterId === 'samurai';
    const isStage1 = this.currentLevel.id === 'tokyo-station';
    const chainRes = this.comboSystem.registerChainReaction(
      victim,
      chainDepth,
      chainImpactIndex,
      {
        isSamurai,
        feverActive: this.feverTimer > 0,
        dailyScoreBonusPct: this.activeDailyChallenge?.scoreBonusPct ?? 0,
        isStage1,
        reactionKind,
      }
    );
    if (!chainRes.scored) return;

    if (isSamurai) {
      this.npcManager.sliceNpc(
        victim,
        victim.pos.x - source.pos.x,
        -1,
        victim.canChainCollide
      );
    }

    if (reactionKind === 'heavy_ricochet') {
      this.npcManager.spawnCrashDebris(victim.pos, 'sparks');
      const wallLine = pickRandomDialogue(
        victim.archetype,
        'bump',
        this.currentLevel.characterId
      );
      victim.speechLine = wallLine;
      victim.speechTimer = 1.6;
      victim.speechStyle = 'speech';
      victim.speechIsBump = true;
    } else if (victim.archetype === 'ramen_customer') {
      if (victim.model.ramenBowl) victim.model.ramenBowl.visible = false;
      this.npcManager.spawnRamenExplosion(victim.pos);
    } else if (
      victim.archetype === 'salaryman' ||
      victim.archetype === 'sleeping_salaryman' ||
      victim.archetype === 'angry_commuter' ||
      victim.archetype === 'comedian'
    ) {
      this.npcManager.spawnCrashDebris(victim.pos, 'briefcase');
    } else if (victim.archetype === 'tourist') {
      this.npcManager.spawnCrashDebris(victim.pos, 'suitcase');
    } else {
      this.npcManager.spawnCrashDebris(victim.pos, 'sparks');
    }

    _v3.copy(victim.pos);
    _v3.y = victim.pos.y + 1.45;
    if (isStage1) {
      this.stage1Vfx.emitChainReaction({
        sourcePos: source.pos,
        victimPos: victim.pos,
        chainDepth,
        chainImpactIndex,
        reactionKind,
        combo: chainRes.newCombo,
      });
      this.stage1LivingCrowd.notifyChaosEvent(
        victim.pos,
        Math.min(1.5, 0.8 + chainDepth * 0.25)
      );
      this.stage1BloomBoost = Math.max(
        this.stage1BloomBoost,
        0.05 + Math.min(0.14, chainDepth * 0.045)
      );
      this.stage1ShaderPulse = Math.max(
        this.stage1ShaderPulse,
        0.24 + Math.min(0.45, chainDepth * 0.15)
      );
      this.stage1CamFovPunch = Math.min(
        4.2,
        this.stage1CamFovPunch + 0.65 * chainDepth
      );
    } else {
      this.spawnStarburst(_v3);
    }
    if (isSamurai) {
      soundEngine.playSamuraiShingClash(chainRes.newCombo, true);
      this.samuraiSlashFlashTimer = Math.max(this.samuraiSlashFlashTimer, 0.22);
      this.bumpFlashTimer = Math.max(this.bumpFlashTimer, 0.22);
      this.impactLight.color.setHex(0xe0f2fe);
      this.impactLight.intensity = Math.max(this.impactLight.intensity, 7.5);
      this.pushHudSnapshot();
    } else if (reactionKind === 'heavy_ricochet' && victim.archetype === 'sumo') {
      soundEngine.playSumoSmash();
    } else {
      soundEngine.playCartoonBump(chainRes.newCombo, true);
    }

    if (
      isStage1 &&
      (chainRes.newCombo === 2 ||
        chainRes.newCombo === 3 ||
        chainRes.newCombo === 5 ||
        chainRes.newCombo === 8 ||
        chainRes.newCombo === 10 ||
        (chainRes.newCombo > 10 && chainRes.newCombo % 5 === 0))
    ) {
      this.comboBanner = `${chainRes.tierLabel} (${chainRes.newCombo} HIT)`;
      this.comboBannerTimer = 1.45;
    }

    haptics.chainReaction(chainImpactIndex);
    this.shakeTrauma = Math.min(1.2, this.shakeTrauma + cameraShakeIntensity);
    const popupSub =
      reactionKind === 'heavy_ricochet'
        ? 'HEAVY WALL RICOCHET!'
        : reactionKind === 'stumbled'
          ? `STUMBLE CHAIN x${chainImpactIndex}!`
          : chainImpactIndex >= 3
            ? 'STRIKE x3!'
            : `BOWL x${chainImpactIndex}!`;
    this.emitWorldPopup(
      _v3,
      `+${chainRes.pointsAwarded}!`,
      popupSub,
      reactionKind === 'heavy_ricochet' ? 'sumo' : 'combo',
      isStage1 ? chainRes.newCombo : undefined,
      isStage1 ? 'chain' : undefined
    );
  };

  private triggerSumoSmash(origin: THREE.Vector3, multiplier: number): void {
    soundEngine.playSumoSmash();
    voiceOverEngine.playMilestone('sumo_smash');
    haptics.sumoSmash();
    this.npcManager.triggerSumoShockwave(origin);

    // Knock back (or chop in half as Samurai!) all nearby target/bonus NPCs within 7.5m!
    let chainBonus = 0;
    const isSamurai = this.currentLevel.characterId === 'samurai';
    const isStage1 = this.currentLevel.id === 'tokyo-station';
    if (isSamurai) {
      this.samuraiSlashFlashTimer = Math.max(this.samuraiSlashFlashTimer, 0.3);
      this.pushHudSnapshot();
    }
    for (const other of this.npcManager.getAllNpcs()) {
      if (
        !other.active ||
        other.aiState === 'knocked' ||
        other.aiState === 'getting_up' ||
        other.aiState === 'comedian_gag' ||
        other.recoveryImmunityTimer > 0 ||
        (isStage1 && (other.hasScoredPlayerBump || other.hasScoredChain))
      ) {
        continue;
      }
      const otherCat = this.npcManager.getEffectiveCategory(other);
      if (otherCat !== 'target' && otherCat !== 'bonus') continue;
      const d = Math.hypot(other.pos.x - origin.x, other.pos.z - origin.z);
      if (d < 7.5) {
        const odx = other.pos.x - origin.x;
        const odz = other.pos.z - origin.z;
        const olen = Math.max(0.1, Math.hypot(odx, odz));
        other.hitToken = this.npcManager.allocHitToken();
        other.chainRootToken = other.hitToken;
        if (isStage1) {
          other.hasScoredChain = true;
        }
        if (isSamurai) {
          this.chops += 1;
          this.npcManager.sliceNpc(other, odx, -1);
        } else {
          other.aiState = 'knocked';
          other.state = 'knocked';
          other.stateDuration = 1.15;
          other.stateTimer = 1.15;
          other.chainDepth = 1;
          other.canChainCollide = other.stats.canChainCollide;
          other.knockVel.set((odx / olen) * 13, 0, (odz / olen) * 13 - 2);
          other.knockVelY = 7.4;
          other.spinRate = 17;
          other.rollRate = 14;
        }
        if (other.archetype === 'ramen_customer') {
          if (other.model.ramenBowl) other.model.ramenBowl.visible = false;
          this.npcManager.spawnRamenExplosion(other.pos);
        } else {
          this.npcManager.spawnCrashDebris(other.pos, 'sparks');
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
    this.finaleDoorsClosedChimed = false;
    this.finaleFadeRatio = 0;
    this.finaleStartPos.copy(this.playerPos);
    this.hudSyncTimer = 0;

    this.vomitTimer = 0;
    this.slideTimer = 0;
    this.dashTimer = 0;
    this.bumpVisualTimer = 0;
    this.stumbleTimer = 0;
    this.resetFumbleState();
    this.gaijinWeedTimer = 0;
    this.weedShaderIntensity = 0;
    this.drunkShaderIntensity = 0;
    if (this.drunkPass) this.drunkPass.enabled = false;
    this.trainCrossingAlert = null;
    this.warningMessage = null;
    this.warningMessageTimer = 0;
    for (const line of this.speedLines) line.visible = false;

    soundEngine.stopStationAmbience();
    haptics.gameOver(outcome);

    if (outcome === 'caught_train') {
      const timeBonus = Math.round(Math.max(0, this.timeRemaining) * 40);
      this.score += 500 + timeBonus;
      this.comboBanner = `GOAL!! CATCHING ${this.currentLevel.trainName}!`;
      this.comboBannerTimer = 2.85;
      this.shakeTrauma = 0.8;
      this.bumpFlashTimer = 0.34;
      this.impactLight.color.setHex(0xfacc15);
      this.impactLight.intensity = 9.5;
      this.playerLaneHalo.visible = false;

      soundEngine.playSuperFinishGoalImpact();
      this.npcManager.triggerSumoShockwave(this.playerPos, 0xfacc15);
      this.propDestruction.spawnDebrisBurst(this.playerPos, 'glass_spark', 2.0, 0, 14);
      _v3.set(this.playerPos.x, this.playerPos.y + 1.8, this.playerPos.z);
      this.spawnStarburst(_v3);
      this.emitWorldPopup(
        _v3,
        'GOAL!!',
        `+${500 + timeBonus} CATCH BONUS!`,
        'sumo'
      );
    } else {
      this.comboBanner = `THE ${this.currentLevel.trainName} DEPARTED!`;
      this.comboBannerTimer = 2.4;
      soundEngine.playTrainMissedSad();
    }
    this.pushHudSnapshot();
  }

  private stepFinale(delta: number, elapsed: number): void {
    this.finaleTimer += delta;
    const t = this.finaleTimer;
    this.world.updateFinaleTrain(this.finaleOutcome, t, delta);
    const finaleZ = -this.currentLevel.totalMeters;
    const platformY = this.world.getGroundY(finaleZ);
    const ceilY = this.world.getCeilingHeight?.(finaleZ) ?? null;
    const maxCamY = ceilY !== null ? ceilY - 0.7 : 99;

    this.bumpFlashTimer = Math.max(0, this.bumpFlashTimer - delta);
    this.crashFlashTimer = Math.max(0, this.crashFlashTimer - delta);
    this.shakeTrauma = Math.max(0, this.shakeTrauma - delta * 1.4);
    this.impactLight.intensity = THREE.MathUtils.damp(this.impactLight.intensity, 1.4, 5, delta);

    const distMeters = Math.min(this.currentLevel.totalMeters, Math.max(0, -this.playerPos.z));
    const progressRatio = THREE.MathUtils.clamp(distMeters / this.currentLevel.totalMeters, 0, 1);
    const zone = this.world.getZoneAtDistance(distMeters);
    this.npcManager.update(
      delta,
      elapsed,
      this.playerPos,
      zone.id,
      progressRatio,
      this.world.obstacles,
      false,
      false,
      () => {},
      this.handleNpcPairCollision
    );

    if (this.finaleOutcome === 'caught_train') {
      const targetYawWave = -0.96; // faces directly toward 3/4 platform camera

      const useGltfFinale =
        this.currentLevel.characterId === 'bumping_man' &&
        this.bumpingManAdapter.isUsingGltf();

      if (t < 1.15) {
        // Beat 1: Platform GOAL! celebration jump & V-pose
        const approachT = Math.min(1, t / 0.65);
        const easeApproach = 1 - Math.pow(1 - approachT, 3);
        this.playerPos.x = THREE.MathUtils.lerp(this.finaleStartPos.x, 5.05, easeApproach);
        this.playerPos.z = THREE.MathUtils.lerp(this.finaleStartPos.z, finaleZ, easeApproach);
        const rawHop =
          t < 0.85
            ? Math.sin((t / 0.85) * Math.PI) * 1.45
            : Math.abs(Math.sin(elapsed * 10)) * 0.08;
        const rawY = platformY + rawHop;
        this.playerPos.y =
          ceilY !== null ? Math.min(rawY, Math.max(platformY, ceilY - 2.15)) : rawY;

        this.playerModel.root.visible = true;
        this.playerModel.root.rotation.y = THREE.MathUtils.lerp(
          this.playerYaw,
          -0.62,
          Math.min(1, t / 0.38)
        );
        if (useGltfFinale) {
          this.bumpingManAdapter.update({
            mode: 'finale',
            delta,
            elapsed,
            forwardSpeed: 0,
            isGrounded: false,
            playerVy: 0,
            lateralVelocity: 0,
            groundSlope: 0,
            slideTimer: 0,
            dashTimer: 0,
            stumbleTimer: 0,
            feverActive: false,
            sprintActive: false,
            finalePhase: 'hop',
          });
        } else {
          this.playerModel.rig.position.y = 0.04;
          this.playerModel.rig.rotation.set(-0.14, 0, 0);
          this.playerModel.leftArm.rotation.set(-2.78 + Math.sin(elapsed * 14) * 0.12, 0, 0.42);
          this.playerModel.rightArm.rotation.set(-2.78 - Math.sin(elapsed * 14) * 0.12, 0, -0.42);
          this.playerModel.leftElbow?.rotation.set(-0.22, 0, 0);
          this.playerModel.rightElbow?.rotation.set(-0.22, 0, 0);
          this.playerModel.leftLeg.rotation.x = t < 0.85 ? -0.3 : 0.1;
          this.playerModel.rightLeg.rotation.x = t < 0.85 ? 0.3 : -0.1;
          this.playerModel.leftKnee?.rotation.set(0.25, 0, 0);
          this.playerModel.rightKnee?.rotation.set(0.25, 0, 0);
        }

        _v1.set(1.2, Math.min(platformY + 2.35, maxCamY), finaleZ + 5.8);
        _v2.set(6.3, platformY + 1.35, finaleZ);
        this.camPos.lerp(_v1, 1 - Math.exp(-7 * delta));
        this.camLookAt.lerp(_v2, 1 - Math.exp(-9 * delta));
      } else if (t < 1.95) {
        // Beat 2: Walk cleanly across boarding sill into the enlarged open train vestibule
        const walkT = THREE.MathUtils.clamp((t - 1.15) / 0.8, 0, 1);
        const smoothWalk = walkT * walkT * (3 - 2 * walkT);
        this.playerPos.x = THREE.MathUtils.lerp(5.05, 8.08, smoothWalk);
        this.playerPos.z = finaleZ;
        this.playerPos.y = platformY + Math.abs(Math.sin(walkT * Math.PI * 4)) * 0.05;

        this.playerModel.root.rotation.y = THREE.MathUtils.lerp(
          -0.62,
          Math.PI * 0.5,
          Math.min(1, (t - 1.15) / 0.25)
        );
        if (useGltfFinale) {
          this.bumpingManAdapter.update({
            mode: 'finale',
            delta,
            elapsed,
            forwardSpeed: 4,
            isGrounded: true,
            playerVy: 0,
            lateralVelocity: 0,
            groundSlope: 0,
            slideTimer: 0,
            dashTimer: 0,
            stumbleTimer: 0,
            feverActive: false,
            sprintActive: false,
            finalePhase: 'walk',
          });
        } else {
          const stride = Math.sin(walkT * Math.PI * 6) * 0.68;
          this.playerModel.rig.position.y = 0;
          this.playerModel.rig.rotation.set(0.1, 0, 0);
          this.playerModel.leftLeg.rotation.x = stride;
          this.playerModel.rightLeg.rotation.x = -stride;
          this.playerModel.leftKnee?.rotation.set(0.22, 0, 0);
          this.playerModel.rightKnee?.rotation.set(0.22, 0, 0);
          this.playerModel.leftArm.rotation.set(-stride * 0.75, 0, 0.12);
          this.playerModel.rightArm.rotation.set(stride * 0.75, 0, -0.12);
          this.playerModel.leftElbow?.rotation.set(-0.35, 0, 0);
          this.playerModel.rightElbow?.rotation.set(-0.35, 0, 0);
        }

        _v1.set(1.55, Math.min(platformY + 2.05, maxCamY), finaleZ + 5.05);
        _v2.set(7.65, platformY + 1.32, finaleZ);
        this.camPos.lerp(_v1, 1 - Math.exp(-6.5 * delta));
        this.camLookAt.lerp(_v2, 1 - Math.exp(-8 * delta));
      } else if (t < 2.85) {
        // Beat 3: Turn inside train vestibule & wave cheerfully at camera
        this.playerPos.set(8.08, platformY, finaleZ);
        const turnT = THREE.MathUtils.clamp((t - 1.95) / 0.3, 0, 1);
        this.playerModel.root.rotation.y = THREE.MathUtils.lerp(
          Math.PI * 0.5,
          targetYawWave,
          turnT
        );
        if (useGltfFinale) {
          this.bumpingManAdapter.update({
            mode: 'finale',
            delta,
            elapsed,
            forwardSpeed: 0,
            isGrounded: true,
            playerVy: 0,
            lateralVelocity: 0,
            groundSlope: 0,
            slideTimer: 0,
            dashTimer: 0,
            stumbleTimer: 0,
            feverActive: false,
            sprintActive: false,
            finalePhase: 'wave',
          });
        } else {
          this.playerModel.rig.position.y = Math.abs(Math.sin(elapsed * 7.5)) * 0.03;
          this.playerModel.rig.rotation.set(0, 0, 0);
          this.playerModel.leftLeg.rotation.x = 0;
          this.playerModel.rightLeg.rotation.x = 0;
          this.playerModel.leftKnee?.rotation.set(0, 0, 0);
          this.playerModel.rightKnee?.rotation.set(0, 0, 0);
          this.playerModel.leftArm.rotation.set(-0.18, 0, 0.2);
          this.playerModel.rightArm.rotation.set(-2.55, 0, -0.5 + Math.sin(elapsed * 14) * 0.44);
          this.playerModel.leftElbow?.rotation.set(-0.2, 0, 0);
          this.playerModel.rightElbow?.rotation.set(-0.35, 0, 0);
        }

        _v1.set(1.9, Math.min(platformY + 1.82, maxCamY), finaleZ + 4.35);
        _v2.set(7.92, platformY + 1.32, finaleZ);
        this.camPos.lerp(_v1, 1 - Math.exp(-6 * delta));
        this.camLookAt.lerp(_v2, 1 - Math.exp(-8 * delta));
      } else if (t < 3.45) {
        // Beat 4: Doors close smoothly right in front of the waving character
        if (!this.finaleDoorsClosedChimed) {
          this.finaleDoorsClosedChimed = true;
          soundEngine.playTicketGateBeep();
          soundEngine.playTrainHornVictory();
          this.comboBanner = `DOORS CLOSING — ${this.currentLevel.trainName}!`;
          this.comboBannerTimer = 1.6;
        }
        this.playerPos.set(8.08, platformY, finaleZ);
        this.playerModel.root.rotation.y = targetYawWave;
        if (useGltfFinale) {
          this.bumpingManAdapter.update({
            mode: 'finale',
            delta,
            elapsed,
            forwardSpeed: 0,
            isGrounded: true,
            playerVy: 0,
            lateralVelocity: 0,
            groundSlope: 0,
            slideTimer: 0,
            dashTimer: 0,
            stumbleTimer: 0,
            feverActive: false,
            sprintActive: false,
            finalePhase: 'wave',
          });
        } else {
          this.playerModel.rig.position.y = 0;
          this.playerModel.rig.rotation.set(0, 0, 0);
          this.playerModel.leftLeg.rotation.x = 0;
          this.playerModel.rightLeg.rotation.x = 0;
          this.playerModel.leftArm.rotation.set(-0.15, 0, 0.18);
          this.playerModel.rightArm.rotation.set(-2.52, 0, -0.45 + Math.sin(elapsed * 12) * 0.32);
        }

        _v1.set(1.8, Math.min(platformY + 1.85, maxCamY), finaleZ + 4.55);
        _v2.set(7.92, platformY + 1.32, finaleZ);
        this.camPos.lerp(_v1, 1 - Math.exp(-5 * delta));
        this.camLookAt.lerp(_v2, 1 - Math.exp(-8 * delta));
      } else {
        // Beat 5: Train pulls out, camera pulls back along platform, screen fades to dark
        const moveT = t - 3.45;
        this.playerPos.z -= (8.5 + moveT * 24) * delta;
        this.playerPos.y = platformY;
        this.playerModel.root.rotation.y = targetYawWave;
        if (useGltfFinale) {
          this.bumpingManAdapter.update({
            mode: 'finale',
            delta,
            elapsed,
            forwardSpeed: 0,
            isGrounded: true,
            playerVy: 0,
            lateralVelocity: 0,
            groundSlope: 0,
            slideTimer: 0,
            dashTimer: 0,
            stumbleTimer: 0,
            feverActive: false,
            sprintActive: false,
            finalePhase: 'wave',
          });
        } else {
          this.playerModel.rig.position.y = 0;
          this.playerModel.rig.rotation.set(0, 0, 0);
          this.playerModel.leftLeg.rotation.x = 0;
          this.playerModel.rightLeg.rotation.x = 0;
          this.playerModel.leftArm.rotation.set(-0.15, 0, 0.18);
          this.playerModel.rightArm.rotation.set(-2.45, 0, -0.42 + Math.sin(elapsed * 10) * 0.25);
        }

        const pullT = THREE.MathUtils.clamp(moveT / 0.85, 0, 1);
        const easePull = pullT * pullT * (3 - 2 * pullT);
        _v1.set(
          THREE.MathUtils.lerp(1.8, -2.2, easePull),
          Math.min(platformY + THREE.MathUtils.lerp(1.85, 4.4, easePull), maxCamY),
          finaleZ + THREE.MathUtils.lerp(4.55, 14.8, easePull)
        );
        _v2.set(
          THREE.MathUtils.lerp(7.92, 8.55, easePull),
          platformY + 1.65,
          finaleZ - easePull * 9.0
        );
        this.camPos.lerp(_v1, 1 - Math.exp(-5.5 * delta));
        this.camLookAt.lerp(_v2, 1 - Math.exp(-6.5 * delta));

        this.finaleFadeRatio = THREE.MathUtils.clamp((t - 3.55) / 0.72, 0, 1);
      }

      this.playerModel.root.position.copy(this.playerPos);
      this.impactLight.position.set(this.playerPos.x, this.playerPos.y + 1.5, this.playerPos.z);

      const shakeSq = this.shakeTrauma * this.shakeTrauma;
      this.camera.position.copy(this.camPos);
      if (shakeSq > 0.002) {
        const shakeT = elapsed * 46;
        this.camera.position.x += Math.sin(shakeT * 1.1) * 0.26 * shakeSq;
        this.camera.position.y += Math.cos(shakeT * 1.4) * 0.2 * shakeSq;
      }
      this.camera.lookAt(this.camLookAt);

      this.hudSyncTimer += delta;
      if (this.hudSyncTimer >= 0.03) {
        this.hudSyncTimer = 0;
        this.pushHudSnapshot();
      }

      if (t >= 4.35) {
        this.finishFinale();
      }
      return;
    }

    // Missed train: player slumps in disbelief while train leaves platform in the distance!
    if (
      this.currentLevel.characterId === 'bumping_man' &&
      this.bumpingManAdapter.isUsingGltf()
    ) {
      this.bumpingManAdapter.update({
        mode: 'finale',
        delta,
        elapsed,
        forwardSpeed: 0,
        isGrounded: true,
        playerVy: 0,
        lateralVelocity: 0,
        groundSlope: 0,
        slideTimer: 0,
        dashTimer: 0,
        stumbleTimer: 0,
        feverActive: false,
        sprintActive: false,
        finalePhase: 'missed',
      });
    } else {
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
    }
    this.playerModel.root.position.copy(this.playerPos);

    _v1.set(this.playerPos.x + 2.6, this.playerPos.y + 2.5, this.playerPos.z + 4.8);
    this.camera.position.lerp(_v1, 1 - Math.exp(-5 * delta));
    _v2.set(this.playerPos.x + 1.2, this.playerPos.y + 1.1, this.playerPos.z - 8);
    this.camera.lookAt(_v2);

    if (this.finaleTimer >= 2.25) {
      this.playerModel.root.visible = true;
      this.finishFinale();
    }
  }

  private evaluateDailyObjective(): { met: boolean; progress: string } {
    const daily = this.activeDailyChallenge;
    if (!daily) return { met: false, progress: '' };
    const dist = Math.min(daily.totalMeters, Math.round(Math.max(0, -this.playerPos.z)));
    switch (daily.objectiveType) {
      case 'bumps':
        return {
          met: this.bumps >= daily.objectiveTarget,
          progress: `${this.bumps}/${daily.objectiveTarget} Bumps`,
        };
      case 'combo':
        return {
          met: this.maxCombo >= daily.objectiveTarget,
          progress: `${this.maxCombo}/${daily.objectiveTarget} Max Combo`,
        };
      case 'score':
        return {
          met: this.score >= daily.objectiveTarget,
          progress: `${this.score.toLocaleString()}/${daily.objectiveTarget.toLocaleString()} pts`,
        };
      case 'survive':
        return {
          met: this.lives >= 1 && dist >= daily.totalMeters,
          progress: `${dist}m/${daily.totalMeters}m · ${this.lives} Life`,
        };
    }
  }

  private finishFinale(): void {
    this.mode = 'gameover';
    this.finaleFadeRatio = 0;
    this.playerLaneHalo.visible = true;
    this.playerModel.root.visible = true;
    this.playerModel.rig.position.set(0, 0, 0);
    this.playerModel.rig.rotation.set(0, 0, 0);
    this.playerModel.leftArm.rotation.set(0, 0, 0);
    this.playerModel.rightArm.rotation.set(0, 0, 0);
    this.playerModel.leftElbow?.rotation.set(0, 0, 0);
    this.playerModel.rightElbow?.rotation.set(0, 0, 0);
    this.playerModel.leftLeg.rotation.set(0, 0, 0);
    this.playerModel.rightLeg.rotation.set(0, 0, 0);
    this.playerModel.leftKnee?.rotation.set(0, 0, 0);
    this.playerModel.rightKnee?.rotation.set(0, 0, 0);
    this.bumpingManAdapter.resetTransformsAndIdle();
    this.playerModel.root.rotation.y = Math.PI;

    const prevBest = this.callbacks.getBestScore();
    const best = Math.max(this.score, prevBest);
    const total = this.currentLevel.totalMeters;
    const dist = Math.min(total, Math.round(Math.max(0, -this.playerPos.z)));
    const daily = this.activeDailyChallenge;
    const dailyEval = this.evaluateDailyObjective();

    if (this.finaleOutcome === 'caught_train') {
      const dailyCompleted = Boolean(daily && dailyEval.met);
      this.callbacks.onGameOver({
        levelId: this.currentLevel.id,
        levelNumber: this.currentLevel.number,
        levelName: this.currentLevel.name,
        characterId: this.currentLevel.characterId,
        trainLabel: this.currentLevel.trainName,
        platformLabel: this.currentLevel.platformLabel,
        onlyStaffFoul: this.currentLevel.onlyStaffFoul,
        staffBumpable: this.currentLevel.staffBumpable,
        chikanInstantLose: this.currentLevel.chikanInstantLose,
        isKawaiiTheme: this.currentLevel.isKawaiiTheme,
        isSamuraiStage: this.currentLevel.isSamuraiStage,
        isDrunkStage: this.currentLevel.isDrunkStage,
        isGaijinStage: this.currentLevel.isGaijinStage,
        isGoalFinish: true,
        gearBrokenCount: this.gearBrokenCount,
        armorLostCount: this.samuraiArmorLostCount,
        deflects: this.samuraiDeflects,
        pickupsConsumed: this.pickupsConsumed,
        sakeCollected: this.sakeCollected,
        isDailyChallenge: Boolean(daily),
        dailyDateKey: daily?.dateKey,
        dailyConstraintLabel: daily?.constraintLabel,
        dailyObjectiveLabel: daily?.objectiveLabel,
        dailyObjectiveProgress: dailyEval.progress,
        dailyObjectiveMet: dailyEval.met,
        dailyCompleted,
        score: this.score,
        bestScore: best,
        isNewBest: this.score > prevBest && this.score > 0,
        bumps: this.bumps,
        chops: this.chops,
        maxCombo: this.maxCombo,
        perfectBumps: this.perfectBumps,
        obstaclesDodged: this.obstaclesDodged,
        distanceMeters: total,
        totalMeters: total,
        timeRemaining: this.timeRemaining,
        outcome: 'caught_train',
        headline: daily
          ? dailyCompleted
            ? 'GOAL! DAILY CLEARED!'
            : 'GOAL! TRAIN CAUGHT'
          : 'GOAL!',
        reason: daily
          ? dailyCompleted
            ? `Mission complete on ${daily.stationShortName}! Constraint (${daily.constraintLabel}) & goal (${dailyEval.progress}) cleared with ${this.timeRemaining.toFixed(1)}s left.`
            : `You caught the ${this.currentLevel.trainName}, but finished at ${dailyEval.progress} (needed ${daily.objectiveLabel}). Try again before the 24h reset!`
          : `You blasted through ${this.currentLevel.stationShortName} and hopped aboard the ${this.currentLevel.trainName} at ${this.currentLevel.platformLabel} with ${this.timeRemaining.toFixed(1)}s left!`,
      });
    } else {
      this.callbacks.onGameOver({
        levelId: this.currentLevel.id,
        levelNumber: this.currentLevel.number,
        levelName: this.currentLevel.name,
        characterId: this.currentLevel.characterId,
        trainLabel: this.currentLevel.trainName,
        platformLabel: this.currentLevel.platformLabel,
        onlyStaffFoul: this.currentLevel.onlyStaffFoul,
        staffBumpable: this.currentLevel.staffBumpable,
        chikanInstantLose: this.currentLevel.chikanInstantLose,
        isKawaiiTheme: this.currentLevel.isKawaiiTheme,
        isSamuraiStage: this.currentLevel.isSamuraiStage,
        isDrunkStage: this.currentLevel.isDrunkStage,
        isGaijinStage: this.currentLevel.isGaijinStage,
        gearBrokenCount: this.gearBrokenCount,
        armorLostCount: this.samuraiArmorLostCount,
        deflects: this.samuraiDeflects,
        pickupsConsumed: this.pickupsConsumed,
        sakeCollected: this.sakeCollected,
        isDailyChallenge: Boolean(daily),
        dailyDateKey: daily?.dateKey,
        dailyConstraintLabel: daily?.constraintLabel,
        dailyObjectiveLabel: daily?.objectiveLabel,
        dailyObjectiveProgress: dailyEval.progress,
        dailyObjectiveMet: false,
        dailyCompleted: false,
        score: this.score,
        bestScore: best,
        isNewBest: this.score > prevBest && this.score > 0,
        bumps: this.bumps,
        chops: this.chops,
        maxCombo: this.maxCombo,
        perfectBumps: this.perfectBumps,
        obstaclesDodged: this.obstaclesDodged,
        distanceMeters: dist,
        totalMeters: total,
        timeRemaining: 0,
        outcome: 'missed_train',
        headline: 'TRAIN LEFT WITHOUT YOU!',
        reason: `The ${this.currentLevel.trainName} doors slammed shut at ${dist}m / ${total}m!`,
      });
    }
  }

  private resetVomitParticles(): void {
    for (const p of this.vomitParticles) {
      p.active = false;
      p.landed = false;
      p.mesh.visible = false;
      p.mesh.scale.set(1, 1, 1);
    }
  }

  private spawnWeedSmokePuff(): void {
    const slot = this.vomitParticles.find((p) => !p.active);
    if (!slot) return;
    slot.active = true;
    slot.landed = false;
    slot.age = 0;
    slot.life = 0.72 + Math.random() * 0.28;
    slot.mesh.visible = true;
    slot.mesh.scale.setScalar(1.0 + Math.random() * 0.7);
    slot.mesh.position.set(
      this.playerPos.x + (Math.random() - 0.5) * 0.5,
      this.playerPos.y + 1.55 + Math.random() * 0.35,
      this.playerPos.z + 0.15
    );
    slot.vel.set(
      (Math.random() - 0.5) * 1.4,
      1.8 + Math.random() * 1.2,
      1.6 + Math.random() * 1.4
    );
  }

  private spawnVomitDroplets(): void {
    for (let burst = 0; burst < 2; burst++) {
      const slot = this.vomitParticles.find((p) => !p.active);
      if (!slot) break;
      slot.active = true;
      slot.landed = false;
      slot.age = 0;
      slot.life = 0.8 + Math.random() * 0.35;
      slot.mesh.visible = true;
      slot.mesh.scale.setScalar(0.8 + Math.random() * 0.65);
      slot.mesh.position.set(
        this.playerPos.x + (Math.random() - 0.5) * 0.2,
        this.playerPos.y + 1.05 + Math.random() * 0.14,
        this.playerPos.z - 0.52
      );
      slot.vel.set(
        (Math.random() - 0.5) * 1.9,
        0.7 + Math.random() * 1.5,
        -2.2 - Math.random() * 2.2
      );
    }
  }

  private stepVomitParticles(delta: number): void {
    const isSmoke = Boolean(this.currentLevel.isGaijinStage);
    for (const p of this.vomitParticles) {
      if (!p.active) continue;
      p.age += delta;
      if (p.age >= p.life) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      if (isSmoke) {
        p.mesh.position.addScaledVector(p.vel, delta);
        const s = 1.1 + (p.age / p.life) * 1.5;
        p.mesh.scale.setScalar(s * (1 - (p.age / p.life) * 0.4));
        continue;
      }
      if (!p.landed) {
        p.vel.y -= 14.5 * delta;
        p.mesh.position.addScaledVector(p.vel, delta);
        if (p.mesh.position.y <= 0.05) {
          p.mesh.position.y = 0.05;
          p.landed = true;
          p.mesh.scale.set(1.85, 0.25, 1.85);
        }
      } else {
        const fade = 1 - p.age / p.life;
        p.mesh.scale.set(1.85 * (0.5 + fade * 0.6), 0.25, 1.85 * (0.5 + fade * 0.6));
      }
    }
  }

  private updateSakePickups(delta: number, elapsed: number): void {
    const isGaijin = Boolean(this.currentLevel.isGaijinStage);
    if (!isGaijin) {
      // Prune rolling 18-second bottle history for 5-bottle binge detection
      const cutoff = this.drunkRunClock - 18.0;
      while (this.recentSakeTimestamps.length > 0 && this.recentSakeTimestamps[0] < cutoff) {
        this.recentSakeTimestamps.shift();
      }
    }

    for (const item of this.sakePickups) {
      if (item.collected) continue;
      const dz = item.z - this.playerPos.z;
      item.mesh.visible = dz < 14 && dz > -75;
      if (!item.mesh.visible) continue;

      item.mesh.rotation.y += delta * 2.4;
      const bottle = item.mesh.children[1];
      if (bottle) {
        bottle.position.y = 0.72 + Math.sin(elapsed * 4.5 + item.x) * 0.08;
      }

      const horizDist = Math.hypot(item.x - this.playerPos.x, item.z - this.playerPos.z);
      const vertDist = Math.abs(this.playerPos.y - item.y);
      if (horizDist < 1.45 && vertDist < 2.2) {
        item.collected = true;
        item.mesh.visible = false;

        if (isGaijin) {
          this.pickupsConsumed += 1;
          this.sakeCollected += 1;
          this.bumpFlashTimer = 0.28;
          if (item.kind === 'weed') {
            this.gaijinWeedTimer = 7.5;
            this.score += 300;
            this.impactLight.color.setHex(0x22c55e);
            this.impactLight.intensity = 7.5;
            soundEngine.playWeedInhale();
            voiceOverEngine.playMilestone('gaijin_weed');
            haptics.bump(true, this.combo);
            this.emitWorldPopup(
              this.playerPos,
              '+300!',
              'HERB HAZE! SLOW-MO + SUPER JUMP!',
              'dodge'
            );
          } else {
            this.gaijinRageTimer = 6.5;
            this.score += 250;
            this.impactLight.color.setHex(0xf59e0b);
            this.impactLight.intensity = 7.5;
            if (item.kind === 'beer') {
              soundEngine.playBeerPop();
            } else {
              soundEngine.playSakePickup();
            }
            voiceOverEngine.playMilestone('gaijin_rage');
            haptics.bump(true, this.combo);
            this.emitWorldPopup(
              this.playerPos,
              '+250!',
              item.kind === 'beer' ? 'BEER RAGE! +32% SPEED!' : 'SAKE RAGE! +32% SPEED!',
              'perfect'
            );
          }
          continue;
        }

        this.timeSinceLastSake = 0;
        const triggersVomit = this.recentSakeTimestamps.length >= 4;

        this.recentSakeTimestamps.push(this.drunkRunClock);
        this.sakeCollected += 1;
        this.score += 150;
        this.bumpFlashTimer = 0.24;
        this.impactLight.color.setHex(triggersVomit ? 0x84cc16 : 0xfbbf24);
        this.impactLight.intensity = 6.5;

        if (triggersVomit) {
          this.vomitTimer = 3.0;
          this.vomitDropStep = 0;
          this.vomitEmitCooldown = 0;
          this.vomitVoiceTimer = 1.6;
          this.recentSakeTimestamps = [];
          this.sakeMeter = 100;
          this.spinBurstTimer = 0;
          this.dashTimer = 0;
          this.slideTimer = 0;
          this.currentForwardSpeed = 0;
          this.shakeTrauma = Math.min(1.0, this.shakeTrauma + 0.55);
          soundEngine.playDrunkVomit();
          voiceOverEngine.playDrunkVomitLine();
          haptics.stumble();
          this.warningMessage = 'BERO BERO! DRANK 5 BOTTLES! (3s STOP!)';
          this.warningMessageTimer = 2.0;
          this.emitWorldPopup(
            this.playerPos,
            'BERO BERO!!',
            '5 BOTTLES! 3s VOMIT STOP!',
            'danger'
          );
          break;
        }

        this.sakeMeter = Math.min(100, this.sakeMeter + 34);
        this.spinBurstTimer = 0;
        this.spinBurstCooldown = Math.max(this.spinBurstCooldown, 1.9);
        soundEngine.playSakePickup();
        voiceOverEngine.playMilestone('drunk_sake');
        haptics.bump(true, this.combo);
        this.emitWorldPopup(
          this.playerPos,
          '+150!',
          this.recentSakeTimestamps.length >= 4
            ? '4/5 BOTTLES! NEXT = VOMIT!'
            : '+34% SAKE! VISION STEADY!',
          'perfect'
        );
      }
    }
  }

  private stepTrackFall(delta: number, elapsed: number): void {
    this.trackFallTimer += delta;
    this.world.updateTrackHitTrain(delta);

    const sideSign = this.trackFallSide === 'left' ? -1 : 1;
    const railCenterX = sideSign * 8.05;
    const baseGroundY = this.world.getGroundY(this.playerPos.z);

    if (this.trackFallPhase === 'falling') {
      // Slapstick cartwheel arc off the platform edge onto the live rail bed!
      const t = Math.min(1, this.trackFallTimer / 0.62);
      const startEdgeX = sideSign * 5.25;
      this.playerPos.x = THREE.MathUtils.lerp(startEdgeX, railCenterX, t);
      this.playerPos.y = baseGroundY + Math.sin(t * Math.PI) * 1.35 - t * 0.78;
      this.playerPos.z -= 4.2 * delta;

      if (
        this.currentLevel.characterId === 'bumping_man' &&
        this.bumpingManAdapter.isUsingGltf()
      ) {
        this.bumpingManAdapter.update({
          mode: 'playing',
          delta,
          elapsed,
          forwardSpeed: 0,
          isGrounded: false,
          playerVy: 0,
          lateralVelocity: 0,
          groundSlope: 0,
          slideTimer: 0,
          dashTimer: 0,
          stumbleTimer: 0,
          feverActive: false,
          sprintActive: false,
          trackFallPhase: 'falling',
          trackFallSide: this.trackFallSide,
        });
      } else {
        this.playerModel.rig.rotation.z -= sideSign * delta * 15.5;
        this.playerModel.rig.rotation.x += delta * 7.5;
        this.playerModel.leftArm.rotation.z = -1.25;
        this.playerModel.rightArm.rotation.z = 1.25;
        this.playerModel.leftLeg.rotation.z = -0.55;
        this.playerModel.rightLeg.rotation.z = 0.55;
        if (this.playerModel.dizzyStars) {
          this.playerModel.dizzyStars.visible = true;
          this.playerModel.dizzyStars.rotation.y += delta * 10;
        }
      }
      this.playerModel.root.position.copy(this.playerPos);

      _v1.set(railCenterX - sideSign * 4.4, baseGroundY + 2.35, this.playerPos.z + 5.8);
      this.camera.position.lerp(_v1, 1 - Math.exp(-8 * delta));
      _v2.set(railCenterX, baseGroundY + 0.5, this.playerPos.z - 6);
      this.camera.lookAt(_v2);

      if (this.trackFallTimer >= 0.62) {
        this.trackFallPhase = 'train_hit';
        this.shakeTrauma = 1.2;
        this.crashFlashTimer = 0.65;
        this.impactLight.color.setHex(0xef4444);
        this.impactLight.intensity = 10;
        this.impactLight.position.set(this.playerPos.x, baseGroundY + 1.2, this.playerPos.z);
        this.npcManager.spawnCrashDebris(this.playerPos, 'sparks');
        soundEngine.playTrainStrikeCrash();
        haptics.gameOver('caught');
      }
    } else if (this.trackFallPhase === 'train_hit') {
      this.playerPos.z += 27 * delta;
      this.playerPos.y = Math.max(
        baseGroundY - 0.4,
        this.playerPos.y + delta * 4.2 + Math.sin(elapsed * 22) * 0.14
      );
      if (
        this.currentLevel.characterId === 'bumping_man' &&
        this.bumpingManAdapter.isUsingGltf()
      ) {
        this.bumpingManAdapter.update({
          mode: 'playing',
          delta,
          elapsed,
          forwardSpeed: 0,
          isGrounded: false,
          playerVy: 0,
          lateralVelocity: 0,
          groundSlope: 0,
          slideTimer: 0,
          dashTimer: 0,
          stumbleTimer: 0,
          feverActive: false,
          sprintActive: false,
          trackFallPhase: 'train_hit',
          trackFallSide: this.trackFallSide,
        });
      } else {
        this.playerModel.rig.rotation.y += delta * 24;
        this.playerModel.rig.rotation.z += delta * 20;
        this.playerModel.rig.rotation.x += delta * 16;
      }
      this.playerModel.root.position.copy(this.playerPos);

      this.shakeTrauma = Math.max(0.25, this.shakeTrauma - delta * 1.4);
      const t = elapsed * 50;
      _v1.set(
        railCenterX - sideSign * 4.4 + Math.sin(t) * 0.25,
        baseGroundY + 2.5 + Math.cos(t) * 0.2,
        this.playerPos.z + 6.5
      );
      this.camera.position.lerp(_v1, 1 - Math.exp(-9 * delta));
      _v2.set(railCenterX, baseGroundY + 1.0, this.playerPos.z - 2);
      this.camera.lookAt(_v2);

      if (this.trackFallTimer >= 1.22) {
        this.trackFallPhase = 'none';
        if (this.currentLevel.isGaijinStage) {
          this.triggerGaijinTrainGameOver('edge');
        } else {
          this.triggerDrunkGameOver('train_hit');
        }
      }
    }
  }

  private triggerGaijinTrainHit(): void {
    this.shakeTrauma = 1.2;
    this.crashFlashTimer = 0.65;
    this.impactLight.color.setHex(0xef4444);
    this.impactLight.intensity = 10;
    this.impactLight.position.copy(this.playerPos);
    this.npcManager.spawnCrashDebris(this.playerPos, 'sparks');
    soundEngine.playTrainStrikeCrash();
    haptics.gameOver('caught');
    this.triggerGaijinTrainGameOver('crossing');
  }

  private triggerGaijinTrainGameOver(cause: 'crossing' | 'edge'): void {
    this.mode = 'gameover';
    this.trackFallPhase = 'none';
    this.trainCrossingAlert = null;
    soundEngine.stopStationAmbience();
    this.pushHudSnapshot();

    const prevBest = this.callbacks.getBestScore();
    const best = Math.max(this.score, prevBest);
    const total = this.currentLevel.totalMeters;
    const dist = Math.min(total, Math.round(Math.max(0, -this.playerPos.z)));
    const daily = this.activeDailyChallenge;
    const dailyEval = this.evaluateDailyObjective();
    const sideWord = this.trackFallSide === 'left' ? 'LEFT' : 'RIGHT';

    this.callbacks.onGameOver({
      levelId: this.currentLevel.id,
      levelNumber: this.currentLevel.number,
      levelName: this.currentLevel.name,
      characterId: this.currentLevel.characterId,
      trainLabel: this.currentLevel.trainName,
      platformLabel: this.currentLevel.platformLabel,
      onlyStaffFoul: this.currentLevel.onlyStaffFoul,
      staffBumpable: this.currentLevel.staffBumpable,
      chikanInstantLose: this.currentLevel.chikanInstantLose,
      isKawaiiTheme: this.currentLevel.isKawaiiTheme,
      isSamuraiStage: this.currentLevel.isSamuraiStage,
      isDrunkStage: false,
      isGaijinStage: true,
      gearBrokenCount: this.gearBrokenCount,
      pickupsConsumed: this.pickupsConsumed,
      sakeCollected: this.sakeCollected,
      lossKind: 'train_hit',
      trackFallSide: cause === 'edge' ? this.trackFallSide : undefined,
      isDailyChallenge: Boolean(daily),
      dailyDateKey: daily?.dateKey,
      dailyConstraintLabel: daily?.constraintLabel,
      dailyObjectiveLabel: daily?.objectiveLabel,
      dailyObjectiveProgress: dailyEval.progress,
      dailyObjectiveMet: false,
      dailyCompleted: false,
      score: this.score,
      bestScore: best,
      isNewBest: this.score > prevBest && this.score > 0,
      bumps: this.bumps,
      chops: this.chops,
      maxCombo: this.maxCombo,
      perfectBumps: this.perfectBumps,
      obstaclesDodged: this.obstaclesDodged,
      distanceMeters: dist,
      totalMeters: total,
      timeRemaining: this.timeRemaining,
      outcome: 'caught',
      headline:
        cause === 'crossing'
          ? 'SMASHED BY YAMANOTE TRAIN!'
          : 'FELL ONTO SHIBUYA TRACKS!',
      reason:
        cause === 'crossing'
          ? `Nothing in Tokyo could stop you — until a speeding Yamanote Express blasted across the underground crossing at ${dist}m!`
          : `You charged off the ${sideWord} open Platform 1 edge at ${dist}m straight into an oncoming Yamanote Express!`,
    });
  }

  private triggerDrunkGameOver(lossKind: 'passed_out' | 'train_hit'): void {
    this.mode = 'gameover';
    this.trackFallPhase = 'none';
    this.vomitTimer = 0;
    soundEngine.stopStationAmbience();
    if (lossKind === 'passed_out') {
      soundEngine.playTrainMissedSad();
      haptics.gameOver('missed_train');
    }
    this.pushHudSnapshot();

    const prevBest = this.callbacks.getBestScore();
    const best = Math.max(this.score, prevBest);
    const total = this.currentLevel.totalMeters;
    const dist = Math.min(total, Math.round(Math.max(0, -this.playerPos.z)));
    const daily = this.activeDailyChallenge;
    const dailyEval = this.evaluateDailyObjective();
    const sideWord = this.trackFallSide === 'left' ? 'LEFT' : 'RIGHT';

    this.callbacks.onGameOver({
      levelId: this.currentLevel.id,
      levelNumber: this.currentLevel.number,
      levelName: this.currentLevel.name,
      characterId: this.currentLevel.characterId,
      trainLabel: this.currentLevel.trainName,
      platformLabel: this.currentLevel.platformLabel,
      onlyStaffFoul: this.currentLevel.onlyStaffFoul,
      staffBumpable: this.currentLevel.staffBumpable,
      chikanInstantLose: this.currentLevel.chikanInstantLose,
      isKawaiiTheme: this.currentLevel.isKawaiiTheme,
      isSamuraiStage: this.currentLevel.isSamuraiStage,
      isDrunkStage: true,
      sakeCollected: this.sakeCollected,
      lossKind,
      trackFallSide: lossKind === 'train_hit' ? this.trackFallSide : undefined,
      isDailyChallenge: Boolean(daily),
      dailyDateKey: daily?.dateKey,
      dailyConstraintLabel: daily?.constraintLabel,
      dailyObjectiveLabel: daily?.objectiveLabel,
      dailyObjectiveProgress: dailyEval.progress,
      dailyObjectiveMet: false,
      dailyCompleted: false,
      score: this.score,
      bestScore: best,
      isNewBest: this.score > prevBest && this.score > 0,
      bumps: this.bumps,
      chops: this.chops,
      maxCombo: this.maxCombo,
      perfectBumps: this.perfectBumps,
      obstaclesDodged: this.obstaclesDodged,
      distanceMeters: dist,
      totalMeters: total,
      timeRemaining: this.timeRemaining,
      outcome: 'caught',
      headline:
        lossKind === 'train_hit'
          ? 'HIT BY MIDNIGHT EXPRESS!'
          : 'PASSED OUT ON THE PLATFORM!',
      reason:
        lossKind === 'train_hit'
          ? `You cartwheeled off the ${sideWord} open platform edge at ${dist}m and got launched by the oncoming express!`
          : `You ran dry at ${dist}m without enough sake (${this.sakeCollected} bottles drunk) and passed out!`,
    });
  }

  private triggerCaughtGameOver(npc: RunnerNpc): void {
    this.mode = 'gameover';
    const caughtLine = pickRandomDialogue(
      npc.archetype,
      'bump',
      this.currentLevel.characterId
    );
    npc.speechLine = caughtLine;
    npc.speechTimer = 3.0;
    npc.speechStyle = 'speech';
    npc.speechIsBump = true;
    npcVoiceSfxManager.playNpcBumpReaction(
      npc.archetype,
      this.currentLevel.characterId,
      caughtLine,
      true
    );
    this.pushHudSnapshot();
    soundEngine.stopStationAmbience();
    soundEngine.playPoliceWhistleGameOver();
    haptics.gameOver('caught');

    this.shakeIntensity = 0.58;
    const profile = NPC_PROFILES[npc.archetype];
    const prevBest = this.callbacks.getBestScore();
    const best = Math.max(this.score, prevBest);
    const total = this.currentLevel.totalMeters;
    const dist = Math.min(total, Math.round(Math.max(0, -this.playerPos.z)));
    const daily = this.activeDailyChallenge;
    const dailyEval = this.evaluateDailyObjective();

    this.callbacks.onGameOver({
      levelId: this.currentLevel.id,
      levelNumber: this.currentLevel.number,
      levelName: this.currentLevel.name,
      characterId: this.currentLevel.characterId,
      trainLabel: this.currentLevel.trainName,
      platformLabel: this.currentLevel.platformLabel,
      onlyStaffFoul: this.currentLevel.onlyStaffFoul,
      staffBumpable: this.currentLevel.staffBumpable,
      chikanInstantLose: this.currentLevel.chikanInstantLose,
      isKawaiiTheme: this.currentLevel.isKawaiiTheme,
      isSamuraiStage: this.currentLevel.isSamuraiStage,
      isDrunkStage: this.currentLevel.isDrunkStage,
      armorLostCount: this.samuraiArmorLostCount,
      deflects: this.samuraiDeflects,
      sakeCollected: this.sakeCollected,
      isDailyChallenge: Boolean(daily),
      dailyDateKey: daily?.dateKey,
      dailyConstraintLabel: daily?.constraintLabel,
      dailyObjectiveLabel: daily?.objectiveLabel,
      dailyObjectiveProgress: dailyEval.progress,
      dailyObjectiveMet: false,
      dailyCompleted: false,
      score: this.score,
      bestScore: best,
      isNewBest: this.score > prevBest && this.score > 0,
      bumps: this.bumps,
      chops: this.chops,
      maxCombo: this.maxCombo,
      perfectBumps: this.perfectBumps,
      obstaclesDodged: this.obstaclesDodged,
      distanceMeters: dist,
      totalMeters: total,
      timeRemaining: this.timeRemaining,
      outcome: 'caught',
      headline:
        profile.gameOverHeadline ||
        `BUSTED AT ${this.currentLevel.city.toUpperCase()}!`,
      reason:
        profile.gameOverReason ||
        `You were stopped by ${profile.label} at ${dist}m!`,
      hitArchetype: npc.archetype,
    });
  }

  private triggerProjectileGameOver(kind: 'shuriken' | 'bullet'): void {
    this.mode = 'gameover';
    this.pushHudSnapshot();
    soundEngine.stopStationAmbience();
    soundEngine.playPoliceWhistleGameOver();
    haptics.gameOver('caught');

    this.shakeIntensity = 0.58;
    const prevBest = this.callbacks.getBestScore();
    const best = Math.max(this.score, prevBest);
    const total = this.currentLevel.totalMeters;
    const dist = Math.min(total, Math.round(Math.max(0, -this.playerPos.z)));
    const daily = this.activeDailyChallenge;
    const dailyEval = this.evaluateDailyObjective();

    this.callbacks.onGameOver({
      levelId: this.currentLevel.id,
      levelNumber: this.currentLevel.number,
      levelName: this.currentLevel.name,
      characterId: this.currentLevel.characterId,
      trainLabel: this.currentLevel.trainName,
      platformLabel: this.currentLevel.platformLabel,
      onlyStaffFoul: this.currentLevel.onlyStaffFoul,
      staffBumpable: this.currentLevel.staffBumpable,
      chikanInstantLose: this.currentLevel.chikanInstantLose,
      isKawaiiTheme: this.currentLevel.isKawaiiTheme,
      isSamuraiStage: this.currentLevel.isSamuraiStage,
      isDrunkStage: this.currentLevel.isDrunkStage,
      armorLostCount: this.samuraiArmorLostCount,
      deflects: this.samuraiDeflects,
      sakeCollected: this.sakeCollected,
      isDailyChallenge: Boolean(daily),
      dailyDateKey: daily?.dateKey,
      dailyConstraintLabel: daily?.constraintLabel,
      dailyObjectiveLabel: daily?.objectiveLabel,
      dailyObjectiveProgress: dailyEval.progress,
      dailyObjectiveMet: false,
      dailyCompleted: false,
      score: this.score,
      bestScore: best,
      isNewBest: this.score > prevBest && this.score > 0,
      bumps: this.bumps,
      chops: this.chops,
      maxCombo: this.maxCombo,
      perfectBumps: this.perfectBumps,
      obstaclesDodged: this.obstaclesDodged,
      distanceMeters: dist,
      totalMeters: total,
      timeRemaining: this.timeRemaining,
      outcome: 'caught',
      headline:
        kind === 'shuriken'
          ? 'SHURIKEN IN THE FUNDOSHI!'
          : 'KOBAN BLASTER TAKEDOWN!',
      reason:
        kind === 'shuriken'
          ? `A Station Ninja pinned your polka-dot fundoshi at ${dist}m after your armor blew off! Dash to parry shurikens with your katana!`
          : `Kyoto Station Police blasted you mid-sprint at ${dist}m after stripping all your armor! Time your Dash slash to deflect rounds!`,
      hitArchetype: kind === 'shuriken' ? 'ninja' : 'security_guard',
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

  private isStage1Active(): boolean {
    return this.currentLevel.id === 'tokyo-station';
  }

  private resetStage1FxState(): void {
    this.stage1BloomBoost = 0;
    this.stage1ShaderPulse = 0;
    this.stage1CamFovPunch = 0;
    this.stage1CamLandingDip = 0;
    this.stage1CamImpulseX = 0;
    this.stage1CamImpulseZ = 0;
    if (this.bloomPass && this.isStage1Active()) {
      this.bloomPass.strength = this.stage1BaseBloom;
    }
    if (this.colorGradePass) {
      this.colorGradePass.uniforms.uSpeedEdgeIntensity.value = 0;
      this.colorGradePass.uniforms.uImpactPulse.value = 0;
    }
  }

  private updateStage1ShaderAccents(delta: number): void {
    const isS1 = this.isStage1Active();
    this.stage1BloomBoost = THREE.MathUtils.damp(this.stage1BloomBoost, 0, 10, delta);
    this.stage1ShaderPulse = THREE.MathUtils.damp(this.stage1ShaderPulse, 0, 12, delta);

    if (this.bloomPass && this.qualityConfig.enableBloom && isS1) {
      this.bloomPass.strength = this.stage1BaseBloom + this.stage1BloomBoost;
    }
    if (this.colorGradePass && !this.isSoftwareGl) {
      if (isS1 && (this.mode === 'playing' || this.mode === 'finale')) {
        const speedNorm = THREE.MathUtils.clamp(
          (this.currentForwardSpeed - 10.6) / 6.2,
          0,
          1
        );
        const sprintTarget = THREE.MathUtils.clamp(
          speedNorm * 0.68 +
            (this.dashTimer > 0 ? 0.34 : 0) +
            (this.feverTimer > 0 ? 0.45 : 0),
          0,
          1
        );
        this.colorGradePass.uniforms.uSpeedEdgeIntensity.value =
          THREE.MathUtils.damp(
            this.colorGradePass.uniforms.uSpeedEdgeIntensity.value,
            sprintTarget,
            10,
            delta
          );
        this.colorGradePass.uniforms.uImpactPulse.value = this.stage1ShaderPulse;
      } else {
        this.colorGradePass.uniforms.uSpeedEdgeIntensity.value = 0;
        this.colorGradePass.uniforms.uImpactPulse.value = 0;
      }
    }
  }

  private emitWorldPopup(
    worldPos: THREE.Vector3,
    text: string,
    subtext: string | undefined,
    variant: FloatingPopup['variant'],
    comboCount?: number,
    emphasis?: FloatingPopup['emphasis']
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
      comboCount,
      emphasis,
    });
  }

  private updateCamera(delta: number): void {
    const sens = this.settings.cameraSensitivity;
    const isStage1 = this.isStage1Active();
    if (isStage1) {
      this.stage1CamLandingDip = THREE.MathUtils.damp(this.stage1CamLandingDip, 0, 13, delta);
      this.stage1CamImpulseX = THREE.MathUtils.damp(this.stage1CamImpulseX, 0, 14, delta);
      this.stage1CamImpulseZ = THREE.MathUtils.damp(this.stage1CamImpulseZ, 0, 14, delta);
      this.stage1CamFovPunch = THREE.MathUtils.damp(this.stage1CamFovPunch, 0, 10, delta);
    }
    const groundY = this.world.getGroundY(this.playerPos.z);
    const groundSlope = this.world.getGroundSlope(this.playerPos.z);
    const jumpLift = Math.max(0, this.playerPos.y - groundY);
    const slideDip = this.slideTimer > 0 ? -0.24 : 0;
    const strideBob = this.isGrounded && this.slideTimer <= 0
      ? Math.sin(this.playerWalkPhase * 2) * 0.032
      : 0;
    const followDist = 5.45;
    const rawFollowHeight =
      groundY +
      2.55 +
      jumpLift * 0.42 +
      slideDip +
      strideBob +
      (isStage1 ? this.stage1CamLandingDip : 0);
    const camCeil = this.currentLevel.isGaijinStage
      ? (this.world.getCeilingHeight?.(this.playerPos.z) ?? null)
      : null;
    const followHeight =
      camCeil !== null ? Math.min(rawFollowHeight, camCeil - 0.65) : rawFollowHeight;

    _v1.set(
      this.playerPos.x * 0.76,
      followHeight,
      this.playerPos.z + followDist
    );

    const dampRate = 6.5 + sens * 3.5;
    this.camPos.x = THREE.MathUtils.damp(this.camPos.x, _v1.x, dampRate, delta);
    this.camPos.y = THREE.MathUtils.damp(this.camPos.y, _v1.y, dampRate, delta);
    this.camPos.z = _v1.z; // Lock Z tracking cleanly at runner speed

    _v2.set(
      this.playerPos.x * 0.56,
      groundY + 1.5 + jumpLift * 0.32 + slideDip * 0.4 - groundSlope * 1.4,
      this.playerPos.z - 13.5
    );
    this.camLookAt.lerp(_v2, 1 - Math.exp(-10 * delta));

    // Quadratic trauma decay for punchy multi-axis camera shake + dutch roll
    this.shakeTrauma = Math.max(0, this.shakeTrauma - delta * 2.15);
    const shakeSq = this.shakeTrauma * this.shakeTrauma;
    this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, shakeSq * 0.65, 16, delta);
    const t = this.clock.elapsedTime * 48;

    this.camera.position.copy(this.camPos);
    if (isStage1) {
      this.camera.position.x += this.stage1CamImpulseX;
      this.camera.position.z += this.stage1CamImpulseZ;
    }
    if (shakeSq > 0.002) {
      this.camera.position.x += (Math.sin(t * 1.1) + (Math.random() - 0.5)) * 0.34 * shakeSq;
      this.camera.position.y += (Math.cos(t * 1.45) + (Math.random() - 0.5)) * 0.28 * shakeSq;
      this.camera.position.z += Math.sin(t * 0.9) * 0.22 * shakeSq;
    }

    // Dynamic speed + Fever FOV & toneMapping punch!
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const baseFov = w < h ? 66 : 58;
    const speedExtra = THREE.MathUtils.clamp((this.currentForwardSpeed - 8.6) * 0.85, 0, 8.5);
    const stage1FovBoost = isStage1 ? this.stage1CamFovPunch : 0;
    const targetFov =
      this.feverTimer > 0
        ? baseFov + speedExtra + 9 + stage1FovBoost * 0.5
        : this.dashTimer > 0
          ? baseFov + speedExtra + 6 + stage1FovBoost * 0.5
          : baseFov + speedExtra + stage1FovBoost;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 9, delta);
      this.camera.updateProjectionMatrix();
    }

    const baseExposure = this.stageBaseExposure;
    const targetExposure = this.feverTimer > 0 ? baseExposure + 0.1 : baseExposure;
    this.renderer.toneMappingExposure = THREE.MathUtils.damp(
      this.renderer.toneMappingExposure,
      targetExposure,
      8,
      delta
    );

    this.camera.lookAt(this.camLookAt);
    this.shakeRoll = (Math.sin(t * 0.85) * 0.045 * shakeSq) + this.lateralBank;
    this.camera.rotation.z += this.shakeRoll;
  }

  private pushHudSnapshot(): void {
    const total = this.currentLevel.totalMeters;
    const distMeters = Math.min(total, Math.max(0, -this.playerPos.z));
    const progressRatio = THREE.MathUtils.clamp(distMeters / total, 0, 1);
    const zone = this.world.getZoneAtDistance(distMeters);
    const isFinalSprint = distMeters >= total - 85 || this.timeRemaining <= 14;

    let minDangerDist = Infinity;
    let nearestLabel: string | null = null;
    for (const npc of this.npcManager.getAllNpcs()) {
      if (!npc.active) continue;
      const effCat = this.npcManager.getEffectiveCategory(npc);
      if (effCat !== 'dangerous' && effCat !== 'chaser') continue;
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
      const effCat = this.npcManager.getEffectiveCategory(npc);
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
        isDangerous: effCat === 'dangerous' || effCat === 'chaser',
        isBump: npc.speechIsBump,
      });
    }

    const activePerkLabel =
      this.feverTimer > 0
        ? 'FEVER RUSH! INVULNERABLE'
        : this.shieldActive
          ? 'BUMPER SHIELD + MAGNET'
          : this.combo >= 5
            ? 'SHOULDER MAGNET + SPEED'
            : this.combo >= 3
              ? 'SPEED RUSH + REACH'
              : null;

    const daily = this.activeDailyChallenge;
    const dailyEval = this.evaluateDailyObjective();

    const isDrunk = Boolean(this.currentLevel.isDrunkStage);
    const isGaijin = Boolean(this.currentLevel.isGaijinStage);
    const activeEdge =
      isDrunk || isGaijin
        ? this.world.openEdgeRanges.find(
            (r) => this.playerPos.z <= r.maxZ && this.playerPos.z >= r.minZ
          )
        : undefined;
    const nearTrackEdgeSide: 'left' | 'right' | null =
      (isDrunk || isGaijin) && activeEdge
        ? activeEdge.leftOpen && this.playerPos.x < -3.4
          ? 'left'
          : activeEdge.rightOpen && this.playerPos.x > 3.4
            ? 'right'
            : null
        : null;
    const drunkLevelLabel = !isDrunk
      ? undefined
      : this.vomitTimer > 0 || this.sakeCollected >= 5
        ? 'BERO BERO!'
        : this.sakeCollected >= 3
          ? 'HAMMERED'
          : this.sakeCollected >= 1
            ? 'WOBBLY'
            : 'TIPSY';

    const isSchoolKid = this.currentLevel.characterId === 'school_kid';
    const cutePrintNames = [
      'Duck Yellow',
      'Mouse Mint',
      'Star Lavender',
      'Berry Coral',
    ];
    const stage2ItemsLeft = isSchoolKid
      ? (['phone', 'backpack', 'uniform', 'blue_bikini', 'pink_heart'] as const).filter(
          (p) => this.stage2ClothesState[p]
        ).length
      : undefined;
    const stage2OutfitLabel = !isSchoolKid
      ? undefined
      : this.stage2ClothesState.phone
        ? 'Phone + Backpack'
        : this.stage2ClothesState.backpack
          ? 'Backpack + Uniform'
          : this.stage2ClothesState.uniform
            ? 'Shinjuku Uniform'
            : this.stage2ClothesState.blue_bikini
              ? 'Blue Bikini'
              : this.stage2ClothesState.pink_heart
                ? 'Pink Heart'
                : cutePrintNames[this.stage2CutePrintIdx];

    this.callbacks.onHudUpdate({
      levelId: this.currentLevel.id,
      levelNumber: this.currentLevel.number,
      levelName: this.currentLevel.name,
      characterId: this.currentLevel.characterId,
      characterName: this.currentLevel.characterName,
      trainLabel: this.currentLevel.trainName,
      departureTimeLabel: this.currentLevel.departureTimeLabel,
      platformLabel: this.currentLevel.platformLabel,
      shortPlatformLabel: this.currentLevel.shortPlatformLabel,
      onlyStaffFoul: this.currentLevel.onlyStaffFoul,
      staffBumpable: this.currentLevel.staffBumpable,
      chikanInstantLose: this.currentLevel.chikanInstantLose,
      isKawaiiTheme: this.currentLevel.isKawaiiTheme,
      stage2ItemsLeft,
      stage2OutfitLabel,
      stage2CutePrintName:
        isSchoolKid && stage2ItemsLeft === 0
          ? cutePrintNames[this.stage2CutePrintIdx]
          : undefined,
      isSamuraiStage: this.currentLevel.isSamuraiStage,
      samuraiArmor: this.currentLevel.isSamuraiStage ? { ...this.samuraiArmorState } : undefined,
      isDrunkStage: isDrunk,
      isGaijinStage: isGaijin,
      isGoalFinale: this.mode === 'finale' && this.finaleOutcome === 'caught_train',
      finaleFadeRatio: this.mode === 'finale' ? this.finaleFadeRatio : 0,
      gaijinGear: isGaijin ? { ...this.gaijinGearState } : undefined,
      fumbleActive: isGaijin ? this.fumbleActive : false,
      gaijinRageRatio: isGaijin ? THREE.MathUtils.clamp(this.gaijinRageTimer / 6.5, 0, 1) : 0,
      gaijinWeedRatio: isGaijin ? THREE.MathUtils.clamp(this.gaijinWeedTimer / 7.5, 0, 1) : 0,
      trainCrossingAlert: Boolean(this.trainCrossingAlert),
      sakeMeter: isDrunk ? Math.round(this.sakeMeter) : undefined,
      isDrunkSpinning: isDrunk ? this.spinBurstTimer > 0 : false,
      nearTrackEdge: nearTrackEdgeSide !== null,
      nearTrackEdgeSide,
      drunkLevelLabel,
      recentSakeCount: isDrunk ? this.recentSakeTimestamps.length : undefined,
      isVomiting: isDrunk && this.vomitTimer > 0,
      vomitCooldownRemaining:
        isDrunk && this.vomitTimer > 0
          ? Number(this.vomitTimer.toFixed(1))
          : 0,
      isStageIntro: isDrunk && this.stageIntroTimer > 0,
      introCountdown:
        isDrunk && this.stageIntroTimer > 0 ? Math.ceil(this.stageIntroTimer) : 0,
      introJapaneseLine:
        '「うぃ〜っ…飲み過ぎた…ホームの左右から線路に落ちるなよ俺…ベロベロや〜！」',
      introEnglishLine:
        '"Uii~... I drank too much... Better not fall off the LEFT or RIGHT platform edge onto the trains... Bero bero ya~!"',
      isDailyChallenge: Boolean(daily),
      dailyDateKey: daily?.dateKey,
      dailyConstraintLabel: daily?.constraintLabel,
      dailyObjectiveLabel: daily?.objectiveLabel,
      dailyObjectiveProgress: daily ? dailyEval.progress : undefined,
      dailyObjectiveMet: daily ? dailyEval.met : undefined,
      dailyNoJump: daily?.noJumping,
      dailyNoAbilities: daily?.noAbilities,
      score: this.score,
      bumps: this.bumps,
      combo: this.combo,
      comboName: getComboTitle(this.combo),
      multiplier: this.comboSystem.getActiveMultiplier(this.feverTimer > 0),
      comboTimerRatio: this.combo > 0 ? this.comboTimer / COMBO_RESET_SECONDS : 0,
      maxCombo: this.maxCombo,
      perfectBumps: this.perfectBumps,
      obstaclesDodged: this.obstaclesDodged,
      timeRemaining: this.timeRemaining,
      distanceMeters: Math.round(distMeters),
      totalMeters: total,
      progressRatio,
      currentZoneName: zone.name,
      currentZoneJapanese: zone.japaneseName,
      lives: this.lives,
      maxLives: this.maxLives,
      dangerLevel: isGaijin ? 0 : dangerLevel,
      nearestDangerLabel: !isGaijin && dangerLevel > 0.15 ? nearestLabel : null,
      chaserActive: !isGaijin && this.chaserActive,
      isFinalSprint,
      warningMessage: this.trainCrossingAlert || this.warningMessage,
      comboBanner: this.comboBanner,
      dashCooldownRatio: this.dashCooldown / 0.42,
      speedKmh: Math.round(this.currentForwardSpeed * 2.8),
      isJumping: !this.isGrounded,
      isSliding: this.slideTimer > 0,
      comboCharge: Math.round(this.comboCharge),
      feverActive: this.feverTimer > 0,
      feverTimerRatio: this.feverTimer > 0 ? this.feverTimer / 3.4 : 0,
      shieldActive: this.shieldActive,
      activePerkLabel:
        this.mode === 'finale' && this.finaleOutcome === 'caught_train'
          ? 'GOAL!! BOARDING TRAIN!'
          : isGaijin && this.gaijinWeedTimer > 0
            ? 'HERB HAZE! SLOW-MO + SUPER JUMP'
            : isGaijin && this.gaijinRageTimer > 0
              ? 'RAGE SPEED BOOST! UNSTOPPABLE'
              : activePerkLabel,
      crashFlashRatio: THREE.MathUtils.clamp(this.crashFlashTimer / 0.5, 0, 1),
      bumpFlashRatio: THREE.MathUtils.clamp(this.bumpFlashTimer / 0.3, 0, 1),
      samuraiSlashFlashRatio:
        this.currentLevel.characterId === 'samurai'
          ? THREE.MathUtils.clamp(this.samuraiSlashFlashTimer / 0.28, 0, 1)
          : 0,
      kanjiBanner:
        this.kanjiBannerTimer > 0 && this.kanjiBannerPayload
          ? {
              ...this.kanjiBannerPayload,
              ratio: THREE.MathUtils.clamp(
                this.kanjiBannerTimer / Math.max(0.1, this.kanjiBannerDuration),
                0,
                1
              ),
            }
          : null,
      impactShakePx: Math.round(this.shakeTrauma * this.shakeTrauma * 10),
      fps: this.settings.showFpsCounter ? this.currentFps : undefined,
      activeQualityTier: this.qualityConfig.tier,
      crowdDensityMultiplier: Number(
        this.npcManager.getDensitySnapshot().densityMultiplier.toFixed(2)
      ),
      crowdDensityTier: this.npcManager.getDensitySnapshot().tierLabel,
      crowdDensityRatio: this.npcManager.getDensitySnapshot().surgeRatio,
      radioStation: soundEngine.getRadioStation(),
      radioOnAir: soundEngine.isRadioOnAir(),
      radioBpm: soundEngine.getCurrentMusicBpm(),
      speechBubbles,
    });
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    soundEngine.stopStationAmbience();
    voiceOverEngine.stop();
    npcVoiceSfxManager.stop();
    haptics.stop();

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    this.renderer.domElement.removeEventListener(
      'webglcontextlost',
      this.handleContextLost
    );
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.handleContextRestored
    );

    this.clearSakePickups();
    this.vomitGeo.dispose();
    this.vomitMat.dispose();
    this.world.dispose();
    this.propDestruction.dispose();
    this.stage1Vfx.dispose();
    this.stage1LivingCrowd.dispose();
    this.npcManager.dispose();
    this.bumpingManAdapter.dispose();
    this.textures.dispose();
    this.speedLineGeo.dispose();
    this.speedLineMat.dispose();
    this.atmosphereGeo.dispose();
    this.atmosphereMat.dispose();
    for (const tex of this.envProbeCache.values()) {
      tex.dispose();
    }
    this.envProbeCache.clear();
    this.scene.environment = null;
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

    this.colorGradePass?.dispose();
    this.drunkPass?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  private updateDrunkPostProcessing(delta: number, elapsed: number): void {
    if (!this.drunkPass) return;
    const isDrunkActive =
      this.currentLevel.isDrunkStage &&
      (this.mode === 'playing' || this.mode === 'paused');
    const isWeedActive =
      this.currentLevel.isGaijinStage &&
      this.gaijinWeedTimer > 0 &&
      (this.mode === 'playing' || this.mode === 'paused');

    let target = 0;
    if (isDrunkActive) {
      if (this.stageIntroTimer > 0) {
        target = 0.2;
      } else if (this.vomitTimer > 0) {
        target = 0.72 + Math.sin(elapsed * 7.5) * 0.16;
      } else if (this.trackFallPhase !== 'none') {
        target = 0.85;
      } else {
        const dryRatio = THREE.MathUtils.clamp(this.timeSinceLastSake / 14.0, 0, 1);
        const meterDryRatio = THREE.MathUtils.clamp((92 - this.sakeMeter) / 84, 0, 1);
        const spinBoost = this.spinBurstTimer > 0 ? 0.2 : 0;
        target = THREE.MathUtils.clamp(
          0.08 + dryRatio * 0.68 + meterDryRatio * 0.26 + spinBoost,
          0.08,
          1.0
        );
      }
    }

    const weedTarget = isWeedActive
      ? THREE.MathUtils.clamp(0.56 + Math.sin(elapsed * 2.4) * 0.12, 0.2, 0.85)
      : 0;

    if (this.mode !== 'paused') {
      const lambda = target < this.drunkShaderIntensity ? 4.5 : 2.6;
      this.drunkShaderIntensity = THREE.MathUtils.damp(
        this.drunkShaderIntensity,
        target,
        lambda,
        delta
      );
      this.weedShaderIntensity = THREE.MathUtils.damp(
        this.weedShaderIntensity,
        weedTarget,
        weedTarget < this.weedShaderIntensity ? 4.0 : 5.5,
        delta
      );
    }

    const active =
      this.qualityConfig.enableDrunkShader &&
      (this.drunkShaderIntensity > 0.005 || this.weedShaderIntensity > 0.005);
    this.drunkPass.enabled = active;
    if (active) {
      this.drunkPass.uniforms.uTime.value = elapsed;
      this.drunkPass.uniforms.uIntensity.value = this.drunkShaderIntensity;
      this.drunkPass.uniforms.uWeedIntensity.value = this.weedShaderIntensity;
    }
  }

  private resolveLightingThemeKey(
    levelId: LevelId,
    dailyCharId?: PlayerCharacterId
  ): 'tokyo-station' | 'shinjuku-express' | 'kyoto-samurai' | 'osaka-dotonbori' | 'shibuya-crossing' {
    if (levelId === 'daily-challenge') {
      if (dailyCharId === 'school_kid') return 'shinjuku-express';
      if (dailyCharId === 'samurai') return 'kyoto-samurai';
      if (dailyCharId === 'drunk_salaryman') return 'osaka-dotonbori';
      if (dailyCharId === 'american_gaijin') return 'shibuya-crossing';
      return 'tokyo-station';
    }
    if (levelId === 'kyoto-shopping') return 'kyoto-samurai';
    if (levelId === 'tokyo-underground') return 'tokyo-station';
    return levelId;
  }

  private applyStageLighting(levelId: LevelId, dailyCharId?: PlayerCharacterId): void {
    const theme = this.resolveLightingThemeKey(levelId, dailyCharId);

    const presets: Record<
      'tokyo-station' | 'shinjuku-express' | 'kyoto-samurai' | 'osaka-dotonbori' | 'shibuya-crossing',
      {
        hemiSky: number;
        hemiGround: number;
        hemiIntensity: number;
        keyColor: number;
        keyIntensity: number;
        rimColor: number;
        rimIntensity: number;
        fillColor: number;
        fillIntensity: number;
        exposure: number;
        bloomStrength: number;
        bloomRadius: number;
        bloomThreshold: number;
        contrast: number;
        saturation: number;
        vignette: number;
        warmTint: [number, number, number];
        shadowCool: [number, number, number];
        skyHex: number;
        fogDensity: number;
      }
    > = {
      'tokyo-station': {
        hemiSky: 0x3b4d70,
        hemiGround: 0x141216,
        hemiIntensity: 0.56,
        keyColor: 0xffd79e,
        keyIntensity: 1.42,
        rimColor: 0x38bdf8,
        rimIntensity: 0.72,
        fillColor: 0xf59e0b,
        fillIntensity: 0.58,
        exposure: 0.9,
        bloomStrength: 0.12,
        bloomRadius: 0.22,
        bloomThreshold: 1.18,
        contrast: 1.14,
        saturation: 1.09,
        vignette: 0.24,
        warmTint: [1.03, 0.99, 0.93],
        shadowCool: [0.004, 0.009, 0.024],
        skyHex: 0x070d1b,
        fogDensity: 0.0036,
      },
      'shinjuku-express': {
        hemiSky: 0x4c287a,
        hemiGround: 0x0b0714,
        hemiIntensity: 0.54,
        keyColor: 0xffd2be,
        keyIntensity: 1.30,
        rimColor: 0xec4899,
        rimIntensity: 1.24,
        fillColor: 0x22d3ee,
        fillIntensity: 0.60,
        exposure: 0.89,
        bloomStrength: 0.16,
        bloomRadius: 0.25,
        bloomThreshold: 1.14,
        contrast: 1.15,
        saturation: 1.10,
        vignette: 0.27,
        warmTint: [1.03, 0.96, 1.01],
        shadowCool: [0.012, 0.004, 0.028],
        skyHex: 0x090517,
        fogDensity: 0.0034,
      },
      'kyoto-samurai': {
        hemiSky: 0x3b2742,
        hemiGround: 0x0e0807,
        hemiIntensity: 0.52,
        keyColor: 0xffc970,
        keyIntensity: 1.34,
        rimColor: 0xef4444,
        rimIntensity: 1.14,
        fillColor: 0xf97316,
        fillIntensity: 0.56,
        exposure: 0.89,
        bloomStrength: 0.15,
        bloomRadius: 0.25,
        bloomThreshold: 1.15,
        contrast: 1.16,
        saturation: 1.08,
        vignette: 0.28,
        warmTint: [1.04, 0.98, 0.90],
        shadowCool: [0.016, 0.005, 0.016],
        skyHex: 0x0c070b,
        fogDensity: 0.0034,
      },
      'osaka-dotonbori': {
        hemiSky: 0x1e3a6e,
        hemiGround: 0x070a14,
        hemiIntensity: 0.52,
        keyColor: 0xffc46b,
        keyIntensity: 1.30,
        rimColor: 0x06b6d4,
        rimIntensity: 1.26,
        fillColor: 0xf97316,
        fillIntensity: 0.54,
        exposure: 0.89,
        bloomStrength: 0.16,
        bloomRadius: 0.25,
        bloomThreshold: 1.14,
        contrast: 1.16,
        saturation: 1.10,
        vignette: 0.28,
        warmTint: [1.03, 0.99, 0.93],
        shadowCool: [0.003, 0.010, 0.028],
        skyHex: 0x050916,
        fogDensity: 0.0033,
      },
      'shibuya-crossing': {
        hemiSky: 0x2b4c8c,
        hemiGround: 0x080c16,
        hemiIntensity: 0.58,
        keyColor: 0xffe4b5,
        keyIntensity: 1.34,
        rimColor: 0x38bdf8,
        rimIntensity: 1.24,
        fillColor: 0xa3e635,
        fillIntensity: 0.42,
        exposure: 0.91,
        bloomStrength: 0.16,
        bloomRadius: 0.25,
        bloomThreshold: 1.14,
        contrast: 1.15,
        saturation: 1.09,
        vignette: 0.26,
        warmTint: [1.00, 1.00, 0.96],
        shadowCool: [0.003, 0.009, 0.028],
        skyHex: 0x070c1a,
        fogDensity: 0.0031,
      },
    };

    const p = presets[theme];
    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity;
    this.keyLight.color.setHex(p.keyColor);
    this.keyLight.intensity = p.keyIntensity;
    this.rimLight.color.setHex(p.rimColor);
    this.rimLight.intensity = p.rimIntensity;
    this.sunFillLight.color.setHex(p.fillColor);
    this.sunFillLight.intensity = p.fillIntensity;

    this.stageBaseExposure = p.exposure;
    this.renderer.toneMappingExposure = p.exposure;

    if (theme === 'tokyo-station') {
      this.stage1BaseBloom = p.bloomStrength;
    }
    if (this.bloomPass) {
      this.bloomPass.strength = p.bloomStrength;
      this.bloomPass.radius = p.bloomRadius;
      this.bloomPass.threshold = p.bloomThreshold;
    }
    if (this.colorGradePass) {
      this.colorGradePass.uniforms.uContrast.value = p.contrast;
      this.colorGradePass.uniforms.uSaturation.value = p.saturation;
      this.colorGradePass.uniforms.uVignette.value = p.vignette;
      (this.colorGradePass.uniforms.uWarmTint.value as THREE.Vector3).set(...p.warmTint);
      (this.colorGradePass.uniforms.uShadowCool.value as THREE.Vector3).set(...p.shadowCool);
    }
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.setHex(p.skyHex);
    }
    if (this.scene.fog) {
      const fog = this.scene.fog as THREE.FogExp2;
      fog.color.setHex(p.skyHex);
      fog.density = p.fogDensity;
    }
    if (!this.isSoftwareGl) {
      const envTex = this.getStageEnvironmentTexture(theme);
      if (envTex) {
        this.scene.environment = envTex;
      }
    }
  }

  private getStageEnvironmentTexture(
    theme: 'tokyo-station' | 'shinjuku-express' | 'kyoto-samurai' | 'osaka-dotonbori' | 'shibuya-crossing'
  ): THREE.Texture | null {
    const cached = this.envProbeCache.get(theme);
    if (cached) return cached;
    const created = this.createStationEnvironmentTexture(theme);
    if (created) {
      this.envProbeCache.set(theme, created);
    }
    return created;
  }

  private createStationEnvironmentTexture(
    theme: 'tokyo-station' | 'shinjuku-express' | 'kyoto-samurai' | 'osaka-dotonbori' | 'shibuya-crossing' = 'tokyo-station'
  ): THREE.Texture | null {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const disposables: Array<{ dispose: () => void }> = [];

    const probePalette: Record<
      'tokyo-station' | 'shinjuku-express' | 'kyoto-samurai' | 'osaka-dotonbori' | 'shibuya-crossing',
      {
        zenith: [number, number, number];
        rightHorizon: [number, number, number];
        leftHorizon: [number, number, number];
        troffer: [number, number, number];
        arch: [number, number, number];
        floorBase: [number, number, number];
      }
    > = {
      'tokyo-station': {
        zenith: [0.05, 0.08, 0.15],
        rightHorizon: [1.65, 0.78, 0.28],
        leftHorizon: [0.28, 0.42, 0.78],
        troffer: [1.12, 0.88, 0.48],
        arch: [0.20, 1.55, 3.6],
        floorBase: [0.05, 0.055, 0.08],
      },
      'shinjuku-express': {
        zenith: [0.07, 0.03, 0.14],
        rightHorizon: [1.65, 0.36, 0.92],
        leftHorizon: [0.24, 0.95, 1.35],
        troffer: [1.14, 0.72, 0.88],
        arch: [3.8, 0.48, 2.55],
        floorBase: [0.06, 0.04, 0.10],
      },
      'kyoto-samurai': {
        zenith: [0.07, 0.03, 0.06],
        rightHorizon: [1.55, 0.56, 0.18],
        leftHorizon: [0.85, 0.36, 0.22],
        troffer: [1.18, 0.78, 0.32],
        arch: [3.4, 0.42, 0.28],
        floorBase: [0.07, 0.04, 0.04],
      },
      'osaka-dotonbori': {
        zenith: [0.03, 0.05, 0.12],
        rightHorizon: [1.65, 0.68, 0.18],
        leftHorizon: [0.18, 1.25, 1.55],
        troffer: [1.12, 0.80, 0.34],
        arch: [0.22, 2.65, 3.85],
        floorBase: [0.04, 0.06, 0.10],
      },
      'shibuya-crossing': {
        zenith: [0.04, 0.07, 0.15],
        rightHorizon: [0.28, 1.35, 1.75],
        leftHorizon: [1.42, 0.42, 1.08],
        troffer: [1.05, 0.92, 0.56],
        arch: [0.45, 2.45, 4.15],
        floorBase: [0.05, 0.07, 0.11],
      },
    };
    const pal = probePalette[theme];

    try {
      // Procedural HDR HalfFloat Equirectangular Station Probe (true >1.0 specular peaks for PBR metals & wet granite)
      pmrem.compileEquirectangularShader();
      const width = 256;
      const height = 128;
      const data = new Uint16Array(width * height * 4);
      const toHalf = THREE.DataUtils.toHalfFloat;

      for (let y = 0; y < height; y++) {
        // v = 0 at bottom (-Y), 1 at top (+Y) in DataTexture
        const v = (y + 0.5) / height;
        const theta = (1.0 - v) * Math.PI;
        const sinTheta = Math.sin(theta);
        const dirY = Math.cos(theta);

        for (let x = 0; x < width; x++) {
          const u = (x + 0.5) / width;
          const phi = u * Math.PI * 2.0;
          const dirX = -sinTheta * Math.sin(phi);
          const dirZ = -sinTheta * Math.cos(phi);

          let r = pal.zenith[0];
          let g = pal.zenith[1];
          let b = pal.zenith[2];

          if (dirY > 0.02) {
            const sunsetFacing = Math.max(0, dirX);
            const horizonBand = Math.exp(-Math.pow((dirY - 0.12) * 5.2, 2.0));
            const sunsetGlow = Math.pow(sunsetFacing, 1.8) * horizonBand;
            const zenith = Math.pow(Math.max(0, dirY), 1.4);

            r = pal.zenith[0] + pal.zenith[0] * 0.8 * zenith + sunsetGlow * pal.rightHorizon[0];
            g = pal.zenith[1] + pal.zenith[1] * 0.8 * zenith + sunsetGlow * pal.rightHorizon[1];
            b = pal.zenith[2] + pal.zenith[2] * 0.8 * zenith + sunsetGlow * pal.rightHorizon[2];

            const trainFacing = Math.max(0, -dirX) * Math.exp(-Math.pow((dirY - 0.14) * 5.0, 2.0));
            r += trainFacing * pal.leftHorizon[0];
            g += trainFacing * pal.leftHorizon[1];
            b += trainFacing * pal.leftHorizon[2];

            // Three longitudinal overhead warm LED ceiling troffers
            const xProj = dirX / Math.max(0.25, dirY);
            const trofferMask =
              Math.exp(-Math.pow(Math.abs(xProj), 2.4) * 9.0) +
              Math.exp(-Math.pow(Math.abs(xProj - 0.58), 2.4) * 10.0) +
              Math.exp(-Math.pow(Math.abs(xProj + 0.58), 2.4) * 10.0);
            const overheadCap = THREE.MathUtils.smoothstep(dirY, 0.38, 0.72);
            const ledStrength = trofferMask * overheadCap * 3.1;
            r += ledStrength * pal.troffer[0];
            g += ledStrength * pal.troffer[1];
            b += ledStrength * pal.troffer[2];

            // Vivid neon vault ribs running along sides
            const archBand = Math.exp(-Math.pow((dirY - 0.46) * 7.5, 2.0)) * (0.45 + 0.55 * Math.abs(Math.cos(dirZ * 6.0)));
            const sideArch = archBand * THREE.MathUtils.smoothstep(Math.abs(dirX), 0.28, 0.78);
            r += sideArch * pal.arch[0];
            g += sideArch * pal.arch[1];
            b += sideArch * pal.arch[2];
          } else {
            const floorDepth = Math.min(1, -dirY);
            r = Math.max(0.01, pal.floorBase[0] - floorDepth * 0.02 + Math.max(0, dirX) * 0.05);
            g = Math.max(0.01, pal.floorBase[1] - floorDepth * 0.02);
            b = Math.max(0.01, pal.floorBase[2] - floorDepth * 0.03 + Math.max(0, -dirX) * 0.04);
          }

          const idx = (y * width + x) * 4;
          data[idx] = toHalf(Math.min(12, r));
          data[idx + 1] = toHalf(Math.min(12, g));
          data[idx + 2] = toHalf(Math.min(12, b));
          data[idx + 3] = toHalf(1.0);
        }
      }

      const equirectTex = new THREE.DataTexture(
        data,
        width,
        height,
        THREE.RGBAFormat,
        THREE.HalfFloatType
      );
      equirectTex.mapping = THREE.EquirectangularReflectionMapping;
      equirectTex.magFilter = THREE.LinearFilter;
      equirectTex.minFilter = THREE.LinearFilter;
      equirectTex.needsUpdate = true;
      disposables.push(equirectTex);

      return pmrem.fromEquirectangular(equirectTex).texture;
    } catch {
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0x0f172a);
      try {
        const addPanel = (
          w: number,
          h: number,
          pos: [number, number, number],
          rot: [number, number, number],
          color: number
        ) => {
          const geo = new THREE.PlaneGeometry(w, h);
          const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
          const mesh = new THREE.Mesh(geo, mat);
          mesh.position.set(pos[0], pos[1], pos[2]);
          mesh.rotation.set(rot[0], rot[1], rot[2]);
          envScene.add(mesh);
          disposables.push(geo, mat);
        };
        addPanel(2.4, 24, [-4.2, 8.5, 0], [Math.PI / 2, 0, 0], 0x7dd3fc);
        addPanel(2.4, 24, [0, 8.5, 0], [Math.PI / 2, 0, 0], 0xfef3c7);
        addPanel(2.4, 24, [4.2, 8.5, 0], [Math.PI / 2, 0, 0], 0x7dd3fc);
        addPanel(22, 3.6, [10, 3.0, 0], [0, -Math.PI / 2, 0], 0xfdba74);
        addPanel(22, 2.4, [-10, 2.5, 0], [0, Math.PI / 2, 0], 0x60a5fa);
        addPanel(22, 22, [0, -2, 0], [-Math.PI / 2, 0, 0], 0x1e293b);
        return pmrem.fromScene(envScene, 0.04).texture;
      } catch {
        return null;
      }
    } finally {
      disposables.forEach((d) => d.dispose());
      pmrem.dispose();
    }
  }
}
