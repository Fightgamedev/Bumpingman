import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import {
  DailyWorldOptions,
  GaijinPickupKind,
  getLevelById,
  LevelId,
  ResolvedQualityTier,
  StationZoneDef,
} from '../types/game';
import { createSeededRng } from './dailyChallenge';
import { PropMaterialKind } from './propDestructionSystem';
import type { Stage1TrainSnapshot } from './stage1LivingCrowd';
import { Stage1LivingWorld } from './stage1LivingWorld';
import { StationTextureSet } from './textures';

export const LANE_XS = [-4.4, -2.2, 0, 2.2, 4.4] as const;

export function getShibuyaGroundY(z: number): number {
  const dist = Math.max(0, -z);
  if (dist <= 175) return 0;
  if (dist >= 295) return -8.5;
  const t = (dist - 175) / 120;
  return -8.5 * (t * t * (3 - 2 * t));
}

export function getShibuyaGroundSlope(z: number): number {
  return getShibuyaGroundY(z - 0.5) - getShibuyaGroundY(z + 0.5);
}

export interface RunnerObstacle {
  id: string;
  label: string;
  lane: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  kind: 'jump' | 'slide' | 'full';
  smashed?: boolean;
}

export interface PropDestructionEvent {
  kind:
    | 'overhead_sign'
    | 'departure_board'
    | 'ceiling_light'
    | 'ad_banner'
    | 'ceiling_vent'
    | 'portal'
    | 'slide_gantry'
    | 'pillar'
    | 'ticket_gate'
    | 'bench'
    | 'luggage';
  materialKind: PropMaterialKind;
  title: string;
  subtitle: string;
  points: number;
  pos: { x: number; y: number; z: number };
  lateralBias?: number;
  electric?: boolean;
}

export interface TicketGateTrigger {
  x: number;
  z: number;
}

export interface EscalatorStrip {
  lane: number;
  minZ: number;
  maxZ: number;
}

interface WorldChunk {
  centerZ: number;
  group: THREE.Group;
}

export interface OpenEdgeRange {
  minZ: number;
  maxZ: number;
  leftOpen: boolean;
  rightOpen: boolean;
}

export interface SakePickupSpot {
  id: string;
  lane: number;
  x: number;
  z: number;
  kind?: GaijinPickupKind;
}

export interface RunnerWorldQualityOptions {
  enableReflector: boolean;
  chunkLookahead: number;
  chunkBehind: number;
  showSkylineWindows: boolean;
  showAmbientStreaks: boolean;
  qualityTier?: ResolvedQualityTier;
}

export interface RunnerWorldResult {
  group: THREE.Group;
  totalDistance: number;
  obstacles: RunnerObstacle[];
  gateTriggers: TicketGateTrigger[];
  escalatorStrips: EscalatorStrip[];
  openEdgeRanges: OpenEdgeRange[];
  sakePickupSpots: SakePickupSpot[];
  getGroundY: (z: number) => number;
  getGroundSlope: (z: number) => number;
  getCeilingHeight?: (z: number) => number | null;
  processPropMotion: (
    playerPos: THREE.Vector3,
    prevZ: number,
    playerVy: number,
    canSmashGatePosts: boolean,
    isHeavyMode: boolean
  ) => PropDestructionEvent[];
  smashPropObstacle: (
    obsId: string,
    playerPos: THREE.Vector3,
    impactForce: number
  ) => PropDestructionEvent | null;
  checkCrossingTrainHit?: (pos: THREE.Vector3) => boolean;
  getCrossingWarning?: (playerZ: number) => string | null;
  getZoneAtDistance: (distMeters: number) => StationZoneDef;
  setQualityOptions: (opts: RunnerWorldQualityOptions) => void;
  update: (playerZ: number, elapsed: number, delta: number) => void;
  updateFinaleTrain: (
    mode: 'idle' | 'caught_train' | 'missed_train',
    finaleTimer: number,
    delta: number
  ) => void;
  triggerTrackHitTrain: (impactZ: number, side?: 'left' | 'right') => void;
  updateTrackHitTrain: (delta: number) => void;
  getStage1TrainState?: () => Stage1TrainSnapshot | null;
  resetTrain: () => void;
  dispose: () => void;
}

const WET_FLOOR_REFLECTOR_SHADER = {
  name: 'WetGraniteReflectorShader',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    uStrength: { value: 1.0 },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying float vViewDist;
    varying float vFresnel;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    void main() {
      vUv = textureMatrix * vec4( position, 1.0 );
      vec4 mvPos = modelViewMatrix * vec4( position, 1.0 );
      vViewDist = -mvPos.z;
      vec4 wp = modelMatrix * vec4( position, 1.0 );
      vec3 viewDir = normalize( cameraPosition - wp.xyz );
      vFresnel = pow( 1.0 - clamp( abs( viewDir.y ), 0.0, 1.0 ), 2.2 );
      gl_Position = projectionMatrix * mvPos;
      #include <logdepthbuf_vertex>
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform float uStrength;
    varying vec4 vUv;
    varying float vViewDist;
    varying float vFresnel;
    #include <logdepthbuf_pars_fragment>
    void main() {
      #include <logdepthbuf_fragment>
      vec2 uv = vUv.xy / max(0.0001, vUv.w);
      // Anisotropic vertically-stretched 9-tap blur for realistic wet/polished granite floor reflections
      vec2 off = vec2(0.0018, 0.0068);
      vec3 refl = texture2D(tDiffuse, uv).rgb * 0.28;
      refl += texture2D(tDiffuse, uv + vec2(0.0, off.y)).rgb * 0.14;
      refl += texture2D(tDiffuse, uv - vec2(0.0, off.y)).rgb * 0.14;
      refl += texture2D(tDiffuse, uv + vec2(0.0, off.y * 2.1)).rgb * 0.09;
      refl += texture2D(tDiffuse, uv - vec2(0.0, off.y * 2.1)).rgb * 0.09;
      refl += texture2D(tDiffuse, uv + vec2(off.x, 0.0)).rgb * 0.07;
      refl += texture2D(tDiffuse, uv - vec2(off.x, 0.0)).rgb * 0.07;
      refl += texture2D(tDiffuse, uv + vec2(off.x, off.y)).rgb * 0.06;
      refl += texture2D(tDiffuse, uv - vec2(off.x, off.y)).rgb * 0.06;

      float distFade = 1.0 - smoothstep(18.0, 88.0, vViewDist);
      float grazing = 0.14 + 0.86 * vFresnel;
      float alpha = clamp((0.18 + 0.26 * grazing) * uStrength, 0.0, 0.62) * distFade;
      gl_FragColor = vec4(refl * color, alpha);
    }
  `,
};

function createRoundedRectGeo(
  width: number,
  height: number,
  depth: number,
  radius = 0.08,
  bevel = 0.03
): THREE.ExtrudeGeometry {
  const w = Math.max(0.04, width - bevel * 2);
  const h = Math.max(0.04, height - bevel * 2);
  const d = Math.max(0.02, depth - bevel * 2);
  const r = Math.min(radius, w * 0.45, h * 0.45);
  const hw = w / 2;
  const hh = h / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 8,
  });
  geo.center();
  return geo;
}

function createVaultArchGeo(
  spanHalf = 10.7,
  rise = 1.65,
  thickness = 0.36,
  depth = 0.42
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const segs = 20;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = THREE.MathUtils.lerp(-spanHalf, spanHalf, t);
    const y = Math.sin(t * Math.PI) * rise;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = segs; i >= 0; i--) {
    const t = i / segs;
    const x = THREE.MathUtils.lerp(-spanHalf, spanHalf, t);
    const y = Math.sin(t * Math.PI) * rise - thickness;
    shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: 0.03,
    bevelThickness: 0.03,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

function createTicketGateChassisGeo(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-1.05, 0);
  shape.lineTo(1.05, 0);
  shape.lineTo(1.05, 0.78);
  shape.lineTo(0.68, 1.0);
  shape.lineTo(-0.78, 1.0);
  shape.lineTo(-1.05, 0.78);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.03,
    bevelThickness: 0.03,
  });
  geo.translate(0, 0, -0.12);
  geo.rotateY(Math.PI / 2);
  return geo;
}

function createChochinLanternGeo(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [new THREE.Vector2(0.001, -0.4)];
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = THREE.MathUtils.lerp(-0.38, 0.38, t);
    const baseR = Math.sin(t * Math.PI) * 0.27 + 0.08;
    const rib = i % 2 === 0 ? 0.018 : -0.008;
    pts.push(new THREE.Vector2(baseR + rib, y));
  }
  pts.push(new THREE.Vector2(0.001, 0.4));
  const geo = new THREE.LatheGeometry(pts, 16);
  geo.computeVertexNormals();
  return geo;
}

function createShinkansenCoachGeo(length = 13.5): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-1.62, 0.15);
  shape.lineTo(1.62, 0.15);
  shape.lineTo(1.72, 0.95);
  shape.lineTo(1.68, 2.95);
  shape.quadraticCurveTo(1.5, 3.74, 0.82, 3.9);
  shape.lineTo(-0.82, 3.9);
  shape.quadraticCurveTo(-1.5, 3.74, -1.68, 2.95);
  shape.lineTo(-1.72, 0.95);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.06,
    bevelThickness: 0.06,
  });
  geo.translate(0, 0, -length * 0.5);
  return geo;
}

function createShinkansenNoseGeo(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.001, 3.65),
    new THREE.Vector2(0.3, 3.35),
    new THREE.Vector2(0.68, 2.45),
    new THREE.Vector2(1.1, 1.15),
    new THREE.Vector2(1.48, -0.7),
    new THREE.Vector2(1.72, -2.55),
    new THREE.Vector2(0.001, -2.55),
  ];
  const geo = new THREE.LatheGeometry(pts, 22);
  geo.scale(1.02, 1, 0.88);
  geo.computeVertexNormals();
  return geo;
}

export function buildRunnerWorld(
  textures: StationTextureSet,
  isSoftwareGl = false,
  levelId: LevelId = 'tokyo-station',
  dailyOptions?: DailyWorldOptions,
  initialQuality?: RunnerWorldQualityOptions
): RunnerWorldResult {
  const level = getLevelById(levelId);
  const zones = dailyOptions?.zones ?? level.zones;
  const totalDistance = dailyOptions?.totalDistance ?? level.totalMeters;
  const isKawaii = !dailyOptions && Boolean(level.isKawaiiTheme);
  const isSamurai = !dailyOptions && Boolean(level.isSamuraiStage);
  const isDrunk = !dailyOptions && Boolean(level.isDrunkStage);
  const isGaijin = !dailyOptions && Boolean(level.isGaijinStage);
  const isStage1 = levelId === 'tokyo-station' && !dailyOptions;
  const isShinjuku = dailyOptions
    ? dailyOptions.isNightTheme
    : isKawaii;
  const getGroundY = isGaijin ? getShibuyaGroundY : () => 0;
  const getGroundSlope = isGaijin ? getShibuyaGroundSlope : () => 0;
  const rng = dailyOptions ? createSeededRng(dailyOptions.seed) : null;
  const randInt = (max: number, fallback: number) =>
    rng ? Math.floor(rng() * max) : ((fallback % max) + max) % max;
  const pickTwoDistinctLanes = (fallbackA: number, fallbackB: number): [number, number] => {
    const a = randInt(5, fallbackA);
    let b = randInt(5, fallbackB);
    if (b === a) b = (a + 1 + randInt(3, 1)) % 5;
    return [a, b];
  };

  const group = new THREE.Group();
  const stage1LivingWorld = isStage1
    ? new Stage1LivingWorld(
        group,
        textures,
        totalDistance,
        Math.max(1, textures.clockFace.anisotropy || 4),
        initialQuality?.qualityTier ?? 'high'
      )
    : null;
  const obstacles: RunnerObstacle[] = [];
  const gateTriggers: TicketGateTrigger[] = [];
  const escalatorStrips: EscalatorStrip[] = [];
  const openEdgeRanges: OpenEdgeRange[] = [];
  const sakePickupSpots: SakePickupSpot[] = [];
  const chunks: WorldChunk[] = [];
  const animatedChevronStrips: THREE.Mesh[] = [];
  const animatedChevronSet = new Set<THREE.Object3D>();
  const dynamicObjSet = new Set<THREE.Object3D>();
  const markDynamicTree = (rootObj: THREE.Object3D) => {
    rootObj.traverse((o) => {
      dynamicObjSet.add(o);
      o.matrixAutoUpdate = true;
    });
  };
  let chunkLookahead = initialQuality?.chunkLookahead ?? 125;
  let chunkBehind = initialQuality?.chunkBehind ?? 28;
  let showAmbientStreaks = initialQuality?.showAmbientStreaks ?? true;
  let reflectorEnabled = initialQuality?.enableReflector ?? !isSoftwareGl;

  // Stage 5 Destructible State & Pooled Rubble Debris
  interface DestructibleOverheadSign {
    worldZ: number;
    ceilY: number;
    signPivot: THREE.Group;
    boardPivot: THREE.Group | null;
    signHits: number;
    signRotX: number;
    signVelX: number;
    signRotZ: number;
    signVelZ: number;
    signRestTilt: number;
    boardHits: number;
    boardDetached: boolean;
    boardRotX: number;
    boardVelX: number;
    boardRotZ: number;
    boardVelZ: number;
    boardRestTilt: number;
    boardBasePos: THREE.Vector3;
    boardFlyVel: THREE.Vector3;
    boardFallSpin: THREE.Vector3;
    lastHitTime: number;
  }
  interface DestructibleCeilingLight {
    worldX: number;
    worldY: number;
    worldZ: number;
    pivot: THREE.Group;
    mesh: THREE.Mesh;
    smashed: boolean;
    rotX: number;
    velX: number;
    rotZ: number;
    velZ: number;
    restTiltZ: number;
  }
  interface DestructibleBannerOrVent {
    kind: 'ad_banner' | 'ceiling_vent';
    worldX: number;
    minY: number;
    maxY: number;
    worldZ: number;
    halfWidth: number;
    pivot: THREE.Group;
    smashed: boolean;
    rotX: number;
    velX: number;
    rotZ: number;
    velZ: number;
    restTiltZ: number;
    restTiltX: number;
  }
  interface DestructiblePortal {
    worldZ: number;
    pivot: THREE.Group;
    smashed: boolean;
    rotX: number;
    velX: number;
    rotZ: number;
    restTiltX: number;
  }
  interface DestructibleSlideGantry {
    obsId: string;
    worldX: number;
    worldY: number;
    worldZ: number;
    leftPost: THREE.Group;
    rightPost: THREE.Group;
    barGroup: THREE.Group;
    barBasePos: THREE.Vector3;
    smashed: boolean;
    barVel: THREE.Vector3;
    barSpin: THREE.Vector3;
  }
  interface DestructiblePillar {
    obsId: string;
    worldX: number;
    worldY: number;
    worldZ: number;
    topGroup: THREE.Group;
    smashed: boolean;
    vel: THREE.Vector3;
    spin: THREE.Vector3;
    age: number;
  }
  interface DestructibleGateFlap {
    obsId: string;
    worldX: number;
    worldY: number;
    worldZ: number;
    flap: THREE.Mesh;
    basePos: THREE.Vector3;
    smashed: boolean;
    vel: THREE.Vector3;
    spin: THREE.Vector3;
  }
  interface DestructibleGateChassis {
    worldX: number;
    worldY: number;
    worldZ: number;
    chassisGroup: THREE.Group;
    readerHead: THREE.Group;
    readerBasePos: THREE.Vector3;
    smashed: boolean;
    bentZ: number;
    bentX: number;
    readerVel: THREE.Vector3;
    readerSpin: THREE.Vector3;
  }
  interface DestructibleBench {
    obsId: string;
    worldX: number;
    worldY: number;
    worldZ: number;
    seat: THREE.Object3D;
    legsGroup: THREE.Group;
    seatBasePos: THREE.Vector3;
    smashed: boolean;
    seatVel: THREE.Vector3;
    seatSpin: THREE.Vector3;
    legsVel: THREE.Vector3;
    legsSpin: THREE.Vector3;
  }
  interface DestructibleLuggage {
    obsId: string;
    worldX: number;
    worldY: number;
    worldZ: number;
    c1: THREE.Mesh;
    c2: THREE.Mesh;
    strap: THREE.Mesh;
    c1BasePos: THREE.Vector3;
    c2BasePos: THREE.Vector3;
    strapBasePos: THREE.Vector3;
    smashed: boolean;
    vel1: THREE.Vector3;
    vel2: THREE.Vector3;
    vel3: THREE.Vector3;
    spin1: THREE.Vector3;
    spin2: THREE.Vector3;
  }

  const overheadSigns: DestructibleOverheadSign[] = [];
  const ceilingLights: DestructibleCeilingLight[] = [];
  const overheadProps: DestructibleBannerOrVent[] = [];
  let subwayPortal: DestructiblePortal | null = null;
  const destructibleSlides = new Map<string, DestructibleSlideGantry>();
  const destructiblePillars = new Map<string, DestructiblePillar>();
  const destructibleFlaps = new Map<string, DestructibleGateFlap>();
  const destructibleBenches = new Map<string, DestructibleBench>();
  const destructibleLuggage = new Map<string, DestructibleLuggage>();
  const destructibleGatePosts: DestructibleGateChassis[] = [];
  let worldElapsed = 0;

  // Shared sculpted geometries & pooled PBR materials
  const chunkLen = 15;
  const floorGeo = new THREE.PlaneGeometry(16.5, chunkLen);
  const openEdgeFloorGeo = new THREE.PlaneGeometry(11.1, chunkLen);
  const sideWalkGeo = new THREE.BoxGeometry(5.5, 0.25, chunkLen);
  const tactileGeo = new THREE.PlaneGeometry(0.65, chunkLen);
  const wallGeo = new THREE.BoxGeometry(0.9, 8.2, chunkLen);
  const lowWallGeo = new THREE.BoxGeometry(0.6, 1.25, chunkLen);
  const headerWallGeo = new THREE.BoxGeometry(0.6, 2.2, chunkLen);
  const glassWallGeo = new THREE.PlaneGeometry(chunkLen, 4.6);
  const guardRailGeo = new THREE.CylinderGeometry(0.045, 0.045, chunkLen, 10);
  guardRailGeo.rotateX(Math.PI / 2);
  const ceilingGeo = new THREE.PlaneGeometry(24, chunkLen);

  const archTrussGeo = createVaultArchGeo(10.8, 1.45, 0.34, 0.4);
  const archNeonGeo = createVaultArchGeo(9.6, 1.32, 0.08, 0.14);
  const lightGeo = createRoundedRectGeo(2.5, 0.1, 0.68, 0.04, 0.02);
  const shaftGeo = new THREE.PlaneGeometry(3.4, 5.2);

  // Real-time planar wet-granite floor reflector (High/Desktop tier only; skipped on mobile & multi-elevation Stage 5)
  let floorReflector: Reflector | null = null;
  const ensureFloorReflector = () => {
    if (floorReflector || isSoftwareGl || isGaijin) return;
    let reflGeo: THREE.PlaneGeometry | null = null;
    try {
      reflGeo = new THREE.PlaneGeometry(isDrunk ? 10.9 : isStage1 ? 18.8 : 16.4, 128);
      const reflColor = isStage1
        ? 0x455163
        : isKawaii
          ? 0x73628e
          : isSamurai
            ? 0x7a6c60
            : isDrunk
              ? 0x647a96
              : 0x7284a0;
      const reflector = new Reflector(reflGeo, {
        color: reflColor,
        textureWidth: isStage1 ? 640 : 512,
        textureHeight: isStage1 ? 768 : 640,
        clipBias: 0.003,
        multisample: 0,
        shader: WET_FLOOR_REFLECTOR_SHADER,
      });
      const reflMat = reflector.material as THREE.ShaderMaterial;
      reflMat.uniforms.uStrength.value = isStage1 ? 0.56 : 0.86;
      reflMat.transparent = true;
      reflMat.depthWrite = false;
      reflector.rotation.x = -Math.PI / 2;
      reflector.position.set(isStage1 || isKawaii || isSamurai ? 0.7 : 0, 0.006, -35);
      reflector.renderOrder = 2;
      floorReflector = reflector;
      group.add(floorReflector);
    } catch (err) {
      console.warn('[RunnerWorld] Floor reflector fallback active:', err);
      reflGeo?.dispose();
      floorReflector = null;
    }
  };
  if (reflectorEnabled) {
    ensureFloorReflector();
  }

  // Shared obstacle & station sculpted geometries
  const benchSlatGeo = createRoundedRectGeo(1.76, 0.08, 0.17, 0.035, 0.014);
  const benchCrossBraceGeo = new THREE.BoxGeometry(0.09, 0.048, 0.52);
  const benchLegGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.56, 10);
  const benchArmGeo = createRoundedRectGeo(0.08, 0.16, 0.54, 0.03, 0.01);
  const trofferHousingGeo = new THREE.BoxGeometry(2.68, 0.14, 0.84);
  const iBeamGeo = new THREE.BoxGeometry(0.28, 0.34, chunkLen);
  const cofferCrossBeamGeo = new THREE.BoxGeometry(19.6, 0.24, 0.28);
  const lugLargeGeo = createRoundedRectGeo(1.52, 0.54, 0.76, 0.09, 0.035);
  const lugSmallGeo = createRoundedRectGeo(1.02, 0.34, 0.56, 0.07, 0.028);
  const gateChassisGeo = createTicketGateChassisGeo();
  const gateFlapGeo = createRoundedRectGeo(1.64, 0.64, 0.14, 0.06, 0.025);
  const slideBarGeo = createRoundedRectGeo(2.08, 0.72, 0.34, 0.08, 0.03);
  const slideTrimGeo = createRoundedRectGeo(2.12, 0.15, 0.38, 0.04, 0.015);
  const chochinGeo = createChochinLanternGeo();
  const lanternCapGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.06, 12);
  const awningGeo = new THREE.CylinderGeometry(1.15, 1.15, 9.4, 14, 1, false, 0, Math.PI * 0.5);
  awningGeo.rotateX(Math.PI / 2);

  // Polished Wet-Granite Floor Materials with Normal + Roughness + Clearcoat + Stage-Calibrated Specular Pools
  const floorThemeId = isKawaii ? 1.0 : isSamurai ? 2.0 : isDrunk ? 3.0 : isGaijin ? 4.0 : 0.0;
  const baseDarkStoneHex = isStage1
    ? 0x8d99ab
    : isKawaii
      ? 0x76648f
      : isSamurai
        ? 0x786d64
        : isDrunk
          ? 0x6c7c92
          : isGaijin
            ? 0x748296
            : 0x7c8aa1;
  const floorMats = new Map<string, THREE.MeshPhysicalMaterial>();
  for (const zone of zones) {
    const floorTint = isStage1
      ? new THREE.Color(0x888f9a)
      : new THREE.Color(baseDarkStoneHex).lerp(new THREE.Color(zone.floorColor), 0.18);
    const m = new THREE.MeshPhysicalMaterial({
      color: floorTint,
      map: isStage1 ? textures.stage1FloorTile : textures.floorTile,
      normalMap: isStage1 ? textures.stage1FloorNormal : textures.floorNormal,
      normalScale: isStage1 ? new THREE.Vector2(0.76, 0.76) : new THREE.Vector2(0.92, 0.92),
      roughnessMap: isStage1 ? textures.stage1FloorRoughness : textures.floorRoughness,
      roughness: isStage1 ? 0.45 : 0.27,
      metalness: isStage1 ? 0.08 : 0.28,
      clearcoat: isStage1 ? 0.28 : 1.0,
      clearcoatRoughness: isStage1 ? 0.28 : 0.06,
      envMapIntensity: isStage1 ? 0.4 : 1.12,
    });
    m.customProgramCacheKey = () => `wet-granite-v4-${floorThemeId}-${isStage1 ? 's1' : 'std'}`;
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uFloorStage1 = { value: isStage1 ? 1.0 : 0.0 };
      shader.uniforms.uFloorTheme = { value: floorThemeId };
      shader.uniforms.uFloorAccent = { value: new THREE.Color(zone.accentColor) };

      shader.vertexShader =
        'varying vec3 vFloorWorldPos;\n' +
        shader.vertexShader.replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vec4 floorWp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            floorWp = instanceMatrix * floorWp;
          #endif
          floorWp = modelMatrix * floorWp;
          vFloorWorldPos = floorWp.xyz;`
        );

      shader.fragmentShader =
        `varying vec3 vFloorWorldPos;
        uniform float uFloorStage1;
        uniform float uFloorTheme;
        uniform vec3 uFloorAccent;
        ` +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
          float tilePolish = 1.0 - smoothstep(0.24, 0.74, roughnessFactor);
          float ndv = clamp(dot(normalize(geometryNormal), normalize(geometryViewDir)), 0.0, 1.0);
          float fresnelGrazing = pow(max(0.0001, 1.0 - ndv), 2.5);

          // Recessed matte tile grout ambient occlusion darkening
          outgoingLight *= mix(0.42, 1.0, tilePolish);

          float wx = vFloorWorldPos.x;
          float wz = vFloorWorldPos.z;
          float zPulse = 0.62 + 0.38 * cos(wz * 0.837758);
          float stripLeft = exp(-pow(max(0.0001, abs(wx + 4.2)), 1.65) * 0.68);
          float stripMid = exp(-pow(max(0.0001, abs(wx)), 1.65) * 0.72);
          float stripRight = exp(-pow(max(0.0001, abs(wx - 4.2)), 1.65) * 0.68);
          float warmTroffer = (stripLeft + stripMid * 0.92 + stripRight) * zPulse;

          float archPulse = 0.55 + 0.45 * cos(wz * 0.418879);
          float sideNeon = (exp(-pow(max(0.0001, abs(wx + 6.4)), 1.5) * 0.42) + exp(-pow(max(0.0001, abs(wx - 6.6)), 1.5) * 0.42)) * archPulse;

          // Theme-calibrated side reflection colors & horizon sweeps
          vec3 trofferTint = mix(vec3(1.0, 0.76, 0.40), vec3(1.0, 0.80, 0.46), uFloorStage1);
          vec3 neonTint = mix(uFloorAccent, vec3(0.14, 0.58, 0.86), uFloorStage1);
          vec3 rightSweepTint = mix(vec3(1.0, 0.48, 0.18), vec3(0.95, 0.50, 0.20), uFloorStage1);
          vec3 leftSweepTint = mix(vec3(0.18, 0.48, 0.92), vec3(0.22, 0.36, 0.64), uFloorStage1);
          float hasRightSweep = uFloorStage1;
          float hasLeftSweep = uFloorStage1;

          if (uFloorTheme > 0.5 && uFloorTheme < 1.5) {
            // Stage 2: Harajuku-Shinjuku twilight rose-gold & neon magenta/cyan
            trofferTint = vec3(1.0, 0.74, 0.82);
            neonTint = vec3(0.95, 0.28, 0.72);
            rightSweepTint = vec3(0.96, 0.34, 0.62);
            leftSweepTint = vec3(0.16, 0.82, 0.96);
            hasRightSweep = 0.95;
            hasLeftSweep = 0.85;
          } else if (uFloorTheme > 1.5 && uFloorTheme < 2.5) {
            // Stage 3: Kyoto lacquered gold & crimson dusk
            trofferTint = vec3(1.0, 0.78, 0.36);
            neonTint = vec3(0.92, 0.22, 0.18);
            rightSweepTint = vec3(0.96, 0.46, 0.16);
            leftSweepTint = vec3(0.88, 0.62, 0.24);
            hasRightSweep = 0.95;
            hasLeftSweep = 0.70;
          } else if (uFloorTheme > 2.5 && uFloorTheme < 3.5) {
            // Stage 4: Osaka midnight canal cyan & amber neon
            trofferTint = vec3(1.0, 0.72, 0.34);
            neonTint = vec3(0.08, 0.78, 0.96);
            rightSweepTint = vec3(1.0, 0.52, 0.16);
            leftSweepTint = vec3(0.08, 0.78, 0.98);
            hasRightSweep = 0.90;
            hasLeftSweep = 0.90;
          } else if (uFloorTheme > 3.5) {
            // Stage 5: Shibuya electric cyan & lime subway reflection
            trofferTint = vec3(1.0, 0.84, 0.56);
            neonTint = vec3(0.22, 0.74, 0.98);
            rightSweepTint = vec3(0.24, 0.76, 0.98);
            leftSweepTint = vec3(0.62, 0.88, 0.24);
            hasRightSweep = 0.82;
            hasLeftSweep = 0.82;
          }

          float rightSweep = hasRightSweep * smoothstep(-0.5, 8.8, wx) * (0.42 + 0.58 * fresnelGrazing);
          float leftSweep = hasLeftSweep * smoothstep(-2.0, -7.2, wx) * (0.35 + 0.65 * fresnelGrazing);

          float reflWeight = tilePolish * (0.16 + 0.74 * fresnelGrazing);
          float trofferMul = mix(0.18, 0.10, uFloorStage1);
          float neonMul = mix(0.22, 0.04, uFloorStage1);
          float rSweepMul = mix(0.12, 0.055, uFloorStage1);
          float lSweepMul = mix(0.11, 0.025, uFloorStage1);
          vec3 analyticalRefl =
            trofferTint * warmTroffer * trofferMul +
            neonTint * sideNeon * neonMul +
            rightSweepTint * rightSweep * rSweepMul +
            leftSweepTint * leftSweep * lSweepMul;

          outgoingLight += analyticalRefl * reflWeight;
          #include <opaque_fragment>`
        );
    };
    floorMats.set(zone.id, m);
  }

  const wallMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0x1e1036 : isSamurai ? 0x22130e : isDrunk ? 0x0d1526 : isGaijin ? 0x141d2e : isShinjuku ? 0x17142e : 0x222c3c,
    normalMap: textures.metalNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: isSamurai ? 0.56 : 0.42,
    metalness: isSamurai ? 0.18 : 0.42,
  });
  const glassBarrierMat = new THREE.MeshPhysicalMaterial({
    color: isKawaii ? 0xf5d0fe : isSamurai ? 0xfde68a : isDrunk ? 0x38bdf8 : isShinjuku ? 0xf5d0fe : isStage1 ? 0x9ec5e6 : 0xcbe8ff,
    roughness: isStage1 ? 0.06 : 0.04,
    metalness: isStage1 ? 0.14 : 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: isStage1 ? 0.13 : isKawaii || isSamurai ? 0.09 : 0.15,
    depthWrite: false,
  });
  const guardRailMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0xf472b6 : isSamurai ? 0xd97706 : isDrunk ? 0xf59e0b : 0xdbeafe,
    normalMap: textures.metalNormal,
    roughness: 0.16,
    metalness: 0.9,
  });
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0x2a1f3d : isSamurai ? 0x2b2420 : isDrunk ? 0x182132 : isGaijin ? 0x1e293b : isShinjuku ? 0x262842 : 0x334155,
    normalMap: textures.floorNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.4,
    metalness: 0.22,
  });
  const tacMat = new THREE.MeshStandardMaterial({
    map: textures.tactileYellow,
    normalMap: textures.tactileNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: isStage1 ? 0.54 : 0.44,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0x110822 : isSamurai ? 0x140b08 : isDrunk ? 0x050814 : isGaijin ? 0x080e1a : isShinjuku ? 0x090818 : isStage1 ? 0x171f2e : 0x0b101b,
    roughness: isStage1 ? 0.58 : 0.54,
    metalness: isSamurai ? 0.2 : isStage1 ? 0.42 : 0.52,
  });
  const stairRoofMat = isGaijin
    ? new THREE.MeshStandardMaterial({
        color: 0x0b111e,
        roughness: 0.6,
        metalness: 0.45,
        side: THREE.DoubleSide,
      })
    : roofMat;
  const trussMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0x311852 : isSamurai ? 0x45120d : isDrunk ? 0x162032 : isGaijin ? 0x1e293b : isShinjuku ? 0x262942 : isStage1 ? 0x222c3d : 0x1e293b,
    normalMap: textures.metalNormal,
    roughness: isStage1 ? 0.3 : 0.24,
    metalness: isSamurai ? 0.42 : 0.85,
  });
  // Crisp LED troffers capped so they stay sharp without bloom washout
  const lightMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0xfce7f3 : isSamurai ? 0xfef3c7 : isDrunk ? 0xffedd5 : isStage1 ? 0xfff8eb : 0xfef3c7,
    emissive: isKawaii ? 0xf9a8d4 : isSamurai ? 0xfbbf24 : isDrunk ? 0xfdba74 : isGaijin ? 0xfef08a : isShinjuku ? 0xf5d0fe : isStage1 ? 0xfde68a : 0xfbbf24,
    emissiveIntensity: isStage1 ? 0.88 : 0.98,
    roughness: 0.18,
  });
  const deadLightMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.55,
    metalness: 0.4,
  });
  const lightShaftMat = new THREE.MeshBasicMaterial({
    map: textures.lightShaft,
    color: isKawaii ? 0xf472b6 : isSamurai ? 0xfbbf24 : isDrunk ? 0xfb923c : isGaijin ? 0x7dd3fc : isShinjuku ? 0xf472b6 : 0xfde68a,
    transparent: true,
    opacity: isStage1 ? 0.042 : 0.065,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const laneLineMat = new THREE.MeshBasicMaterial({
    color: isKawaii ? 0xf472b6 : isSamurai ? 0xf59e0b : isDrunk ? 0x38bdf8 : isGaijin ? 0x84cc16 : isShinjuku ? 0xf472b6 : 0x94a3b8,
    transparent: true,
    opacity: isStage1 ? 0.075 : 0.13,
  });

  // Signature architectural materials (dark charcoal/lacquer coffers, neon ribs, brushed steel columns, warm train cabins)
  const stage1CyanNeonMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: isStage1 ? 1.12 : 1.5,
    roughness: 0.14,
  });
  const stage1EmeraldNeonMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x059669,
    emissiveIntensity: isStage1 ? 1.05 : 1.35,
    roughness: 0.16,
  });
  const stage1ColumnSteelMat = new THREE.MeshStandardMaterial({
    color: isStage1 ? 0x9aa6b8 : 0xcbd5e1,
    normalMap: textures.metalNormal,
    roughness: isStage1 ? 0.24 : 0.16,
    metalness: 0.88,
  });
  const stage1ColumnBlueMat = new THREE.MeshPhysicalMaterial({
    color: 0x162c66,
    emissive: 0x1e3a8a,
    emissiveIntensity: isStage1 ? 0.08 : 0.18,
    roughness: 0.2,
    metalness: 0.42,
    clearcoat: 0.82,
    clearcoatRoughness: 0.12,
  });
  const stage1ColumnYellowMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    emissive: 0xca8a04,
    emissiveIntensity: isStage1 ? 0.14 : 0.38,
    roughness: 0.28,
    metalness: 0.2,
  });
  const stage1ColumnNeonSlitMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    emissive: 0x0284c7,
    emissiveIntensity: isStage1 ? 1.35 : 1.85,
    roughness: 0.12,
  });
  const stage1CommuterMat = new THREE.MeshPhysicalMaterial({
    map: textures.stage1CommuterBody,
    emissive: 0xf59e0b,
    emissiveMap: textures.stage1CommuterBody,
    emissiveIntensity: 0.24,
    normalMap: textures.metalNormal,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughness: 0.2,
    metalness: 0.78,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
  });
  const stage1CabinGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.75,
    roughness: 0.2,
  });
  const stage1IBeamMat = new THREE.MeshStandardMaterial({
    color: isStage1 ? 0x1a2232 : 0x111827,
    normalMap: textures.metalNormal,
    roughness: 0.38,
    metalness: 0.78,
  });
  const stage1VendingCaseMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.32,
    metalness: 0.75,
  });
  const stage1PlanterConcreteMat = new THREE.MeshStandardMaterial({
    color: isStage1 ? 0x3b4452 : 0x64748b,
    ...(isStage1
      ? {
          normalMap: textures.stage1FloorNormal,
          normalScale: new THREE.Vector2(0.35, 0.35),
        }
      : {}),
    roughness: 0.74,
    metalness: 0.1,
  });
  const stage1ShrubMatA = new THREE.MeshStandardMaterial({
    color: isStage1 ? 0x14532d : 0x15803d,
    roughness: 0.78,
  });
  const stage1ShrubMatB = new THREE.MeshStandardMaterial({
    color: isStage1 ? 0x3f6212 : 0x65a30d,
    roughness: 0.72,
  });
  const stage1MullionMat = new THREE.MeshStandardMaterial({
    color: isStage1 ? 0x141c28 : 0x111827,
    normalMap: textures.metalNormal,
    roughness: 0.3,
    metalness: 0.82,
  });

  // Shared Stage 1 architectural geometries & materials (zero bloat across 37 chunks)
  const stage1TrainShellGeo = new THREE.BoxGeometry(2.92, 3.24, chunkLen - 0.18);
  const stage1TrainPanelGeo = new THREE.PlaneGeometry(chunkLen - 0.22, 3.16);
  const stage1TrainBogieGeo = new THREE.BoxGeometry(2.2, 0.44, 2.35);
  const stage1TrainWheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.2, 12);
  stage1TrainWheelGeo.rotateZ(Math.PI / 2);
  const stage1FoliageGeo = new THREE.DodecahedronGeometry(0.36, 0);
  const stage1ClockHousingGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.16, 20);
  stage1ClockHousingGeo.rotateX(Math.PI / 2);
  const stage1ClockDialGeo = new THREE.CircleGeometry(0.35, 20);
  const stage1ConduitGeo = new THREE.CylinderGeometry(0.065, 0.065, chunkLen, 8);
  stage1ConduitGeo.rotateX(Math.PI / 2);

  const stage1CommuterRealMat = new THREE.MeshPhysicalMaterial({
    map: textures.stage1CommuterBody,
    normalMap: textures.stage1CommuterNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    emissive: 0xf59e0b,
    emissiveMap: textures.stage1CommuterBody,
    emissiveIntensity: 0.14,
    roughness: 0.26,
    metalness: 0.72,
    clearcoat: 0.68,
    clearcoatRoughness: 0.14,
  });
  const stage1CommuterShellMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    normalMap: textures.metalNormal,
    roughness: 0.3,
    metalness: 0.82,
  });
  const stage1DarkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x0b1019,
    roughness: 0.62,
    metalness: 0.55,
  });
  const stage1SoilMat = new THREE.MeshStandardMaterial({
    color: 0x1c1714,
    roughness: 0.96,
  });
  const stage1PosterTravelMat = new THREE.MeshStandardMaterial({
    map: textures.stage1PosterTravel,
    emissive: 0xffffff,
    emissiveMap: textures.stage1PosterTravel,
    emissiveIntensity: 0.4,
    roughness: 0.22,
  });
  const stage1ClockFaceMat = new THREE.MeshStandardMaterial({
    map: textures.clockFace,
    emissive: 0xfef3c7,
    emissiveMap: textures.clockFace,
    emissiveIntensity: 0.28,
    roughness: 0.25,
  });
  const stage1QueueMat = new THREE.MeshBasicMaterial({
    map: textures.stage1QueueDecal,
    transparent: true,
    opacity: 0.76,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const stage1TowerFacadeMat = new THREE.MeshStandardMaterial({
    map: textures.stage1TowerFacade,
    emissive: 0xfef3c7,
    emissiveMap: textures.stage1TowerFacade,
    emissiveIntensity: 0.72,
    roughness: 0.48,
    metalness: 0.45,
  });

  // Stages 2-5 dark cinematic architectural materials
  const stage2MagentaNeonMat = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    emissive: 0xdb2777,
    emissiveIntensity: 1.45,
    roughness: 0.12,
  });
  const stage2CyanNeonMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x0891b2,
    emissiveIntensity: 1.4,
    roughness: 0.12,
  });
  const stage2ColumnPlumMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b135c,
    emissive: 0x4c1d95,
    emissiveIntensity: 0.2,
    roughness: 0.15,
    metalness: 0.45,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
  });
  const stage3TimberBeamMat = new THREE.MeshStandardMaterial({
    color: 0x1e110d,
    normalMap: textures.metalNormal,
    roughness: 0.42,
    metalness: 0.24,
  });
  const stage3GoldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.35,
    roughness: 0.22,
    metalness: 0.85,
  });
  const stage3CrimsonNeonMat = new THREE.MeshStandardMaterial({
    color: 0xf87171,
    emissive: 0xdc2626,
    emissiveIntensity: 1.25,
    roughness: 0.16,
  });
  const stage3AndonGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.05,
    roughness: 0.25,
  });
  const stage4AmberNeonMat = new THREE.MeshStandardMaterial({
    color: 0xfb923c,
    emissive: 0xea580c,
    emissiveIntensity: 1.4,
    roughness: 0.12,
  });
  const stage4CanalWaterMat = new THREE.MeshPhysicalMaterial({
    color: 0x050e1c,
    normalMap: textures.floorNormal,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.12,
    metalness: 0.45,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.25,
  });
  const stage4CanalBoardAMat = new THREE.MeshStandardMaterial({
    map: textures.osakaCanalNeonA,
    emissive: 0xffffff,
    emissiveMap: textures.osakaCanalNeonA,
    emissiveIntensity: 0.72,
    roughness: 0.18,
  });
  const stage4CanalBoardBMat = new THREE.MeshStandardMaterial({
    map: textures.osakaCanalNeonB,
    emissive: 0xffffff,
    emissiveMap: textures.osakaCanalNeonB,
    emissiveIntensity: 0.72,
    roughness: 0.18,
  });
  const stage5LimeNeonMat = new THREE.MeshStandardMaterial({
    color: 0xa3e635,
    emissive: 0x65a30d,
    emissiveIntensity: 1.35,
    roughness: 0.14,
  });
  const stage5VideoBoardAMat = new THREE.MeshStandardMaterial({
    map: textures.shibuyaVideoBoardA,
    emissive: 0xffffff,
    emissiveMap: textures.shibuyaVideoBoardA,
    emissiveIntensity: 0.78,
    roughness: 0.16,
  });
  const stage5VideoBoardBMat = new THREE.MeshStandardMaterial({
    map: textures.shibuyaVideoBoardB,
    emissive: 0xffffff,
    emissiveMap: textures.shibuyaVideoBoardB,
    emissiveIntensity: 0.78,
    roughness: 0.16,
  });

  // Obstacle & Architectural PBR Materials
  const woodMat = new THREE.MeshPhysicalMaterial({
    color: isKawaii ? 0x7c2d6e : isSamurai ? 0x7c2d12 : 0x92400e,
    roughness: 0.34,
    clearcoat: 0.55,
    clearcoatRoughness: 0.2,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0xc4b5fd : isSamurai ? 0x292524 : 0xcbd5e1,
    normalMap: textures.metalNormal,
    roughness: 0.18,
    metalness: 0.88,
  });
  const gateBodyMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0x94a3b8 : isSamurai ? 0x3b1608 : isDrunk ? 0x1e293b : 0xcbd5e1,
    normalMap: textures.metalNormal,
    roughness: 0.18,
    metalness: isSamurai ? 0.38 : 0.88,
  });
  const gateFlapMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0xec4899 : 0xdc2626,
    emissive: isKawaii ? 0xdb2777 : 0xef4444,
    emissiveIntensity: 0.45,
    roughness: 0.25,
  });
  const icReaderMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0xf472b6 : isDrunk ? 0xf59e0b : 0x38bdf8,
    emissive: isKawaii ? 0xec4899 : isDrunk ? 0xea580c : 0x38bdf8,
    emissiveIntensity: 1.35,
  });
  const greenLedMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0x5eead4 : 0x4ade80,
    emissive: isKawaii ? 0x14b8a6 : 0x22c55e,
    emissiveIntensity: 1.3,
  });
  const warnBannerMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0xf472b6 : 0xeab308,
    emissive: isKawaii ? 0xdb2777 : 0xf59e0b,
    emissiveIntensity: 0.38,
    roughness: 0.3,
  });
  const warnStripeMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0xfef08a : 0x090d16,
    roughness: 0.4,
  });
  const pillarMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0x473866 : isSamurai ? 0x7f1d1d : isDrunk ? 0x1e293b : isGaijin ? 0x334155 : 0x64748b,
    normalMap: textures.metalNormal,
    roughness: isSamurai ? 0.28 : 0.2,
    metalness: isSamurai ? 0.28 : 0.85,
  });
  const pillarRingMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0xdb2777 : isSamurai ? 0x1c1917 : 0x0f172a,
    roughness: 0.28,
    metalness: 0.78,
  });
  const posterTex = isKawaii
    ? textures.kawaiiPoster
    : isSamurai
      ? textures.samuraiPoster
      : isDrunk
        ? textures.osakaPoster
        : isGaijin
          ? textures.shibuyaPoster
          : textures.adPosterTrain;
  const posterMat = new THREE.MeshStandardMaterial({
    map: posterTex,
    emissive: 0xffffff,
    emissiveMap: posterTex,
    emissiveIntensity: 0.44,
  });
  const escalatorMat = new THREE.MeshStandardMaterial({
    map: textures.escalatorChevron,
    emissive: isKawaii ? 0xf472b6 : isSamurai ? 0xf59e0b : isDrunk ? 0x06b6d4 : isGaijin ? 0x84cc16 : 0x38bdf8,
    emissiveMap: textures.escalatorChevron,
    emissiveIntensity: 0.78,
    roughness: 0.18,
    metalness: 0.25,
  });
  const crateMat = new THREE.MeshPhysicalMaterial({
    color: isKawaii ? 0x7e22ce : 0xb45309,
    roughness: 0.26,
    metalness: 0.28,
    clearcoat: 0.6,
  });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0xf472b6 : 0xdc2626,
    emissive: isKawaii ? 0xf472b6 : isSamurai ? 0xfbbf24 : isDrunk ? 0xf97316 : 0xef4444,
    emissiveIntensity: 0.82,
  });
  const wallRibMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0x9d174d : isSamurai ? 0x78350f : isDrunk ? 0x334155 : isGaijin ? 0x334155 : 0x475569,
    normalMap: textures.metalNormal,
    roughness: 0.24,
    metalness: isSamurai ? 0.35 : 0.85,
  });
  const leftShopTex = isKawaii
    ? textures.kawaiiCrepeSign
    : isSamurai
      ? textures.samuraiDojoSign
      : isDrunk
        ? textures.osakaTakoyakiSign
        : isGaijin
          ? textures.shibuyaCenterGaiSign
          : isShinjuku
            ? textures.kabukichoShopSign
            : textures.ramenShopSign;
  const rightShopTex = isKawaii
    ? textures.kawaiiPurikuraSign
    : isSamurai
      ? textures.samuraiMatchaSign
      : isDrunk
        ? textures.osakaIzakayaSign
        : isGaijin
          ? textures.shibuya109Sign
          : isShinjuku
            ? textures.lumineShopSign
            : textures.bentoShopSign;
  const ramenSignMat = new THREE.MeshStandardMaterial({
    map: leftShopTex,
    emissive: 0xffffff,
    emissiveMap: leftShopTex,
    emissiveIntensity: 0.56,
    roughness: 0.2,
  });
  const bentoSignMat = new THREE.MeshStandardMaterial({
    map: rightShopTex,
    emissive: 0xffffff,
    emissiveMap: rightShopTex,
    emissiveIntensity: 0.56,
    roughness: 0.2,
  });
  const awningRedMat = new THREE.MeshPhysicalMaterial({
    color: isKawaii ? 0x9d174d : isSamurai ? 0x7f1d1d : isShinjuku ? 0x831843 : 0x991b1b,
    normalMap: textures.fabricNormal,
    roughness: 0.72,
    sheen: 0.45,
  });
  const awningBlueMat = new THREE.MeshPhysicalMaterial({
    color: isKawaii ? 0x4c1d95 : isSamurai ? 0x14532d : isShinjuku ? 0x312e81 : 0x1e3a8a,
    normalMap: textures.fabricNormal,
    roughness: 0.72,
    sheen: 0.45,
  });
  const awningGreenMat = new THREE.MeshPhysicalMaterial({
    color: isKawaii ? 0x0f766e : isSamurai ? 0xb45309 : 0x14532d,
    normalMap: textures.fabricNormal,
    roughness: 0.72,
    sheen: 0.45,
  });

  // Unique Stage 2 Kawaii & Stage 3 Samurai accent geometries/materials
  const toriiRedMat = new THREE.MeshPhysicalMaterial({
    color: 0xb91c1c,
    roughness: 0.22,
    clearcoat: 0.8,
    clearcoatRoughness: 0.1,
  });
  const toriiCapMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.42, metalness: 0.35 });
  const bambooMat = new THREE.MeshPhysicalMaterial({
    color: 0x166534,
    roughness: 0.32,
    clearcoat: 0.48,
  });
  const bambooNodeMat = new THREE.MeshStandardMaterial({ color: 0x052e16, roughness: 0.45 });
  const bambooLeafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.65 });
  const kawaiiCharmMat = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    emissive: 0xec4899,
    emissiveIntensity: 0.9,
    roughness: 0.18,
  });
  const kawaiiStarMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 0.9,
    roughness: 0.18,
  });
  const kawaiiMintMat = new THREE.MeshStandardMaterial({
    color: 0x5eead4,
    emissive: 0x14b8a6,
    emissiveIntensity: 0.8,
    roughness: 0.18,
  });
  const kawaiiCharmGeo = new THREE.OctahedronGeometry(0.28, 0);
  const bambooSegGeo = new THREE.CylinderGeometry(0.11, 0.13, 6.2, 8);
  const toriiPillarGeo = new THREE.CylinderGeometry(0.28, 0.32, 6.2, 12);
  const toriiBeamGeo = createRoundedRectGeo(14.8, 0.44, 0.46, 0.08, 0.03);
  const toriiNukiGeo = createRoundedRectGeo(13.0, 0.28, 0.28, 0.06, 0.02);

  const getZoneAtDistance = (distMeters: number): StationZoneDef => {
    const d = Math.max(0, Math.min(totalDistance, distMeters));
    for (const z of zones) {
      if (d >= z.startDist && d <= z.endDist) return z;
    }
    return zones[zones.length - 1];
  };

  const getChunkCeilH = (zoneId: StationZoneDef['id']): number => {
    if (isStage1) return 8.0;
    if (isGaijin) {
      return zoneId === 'shopping_corridor' || zoneId === 'long_corridor' ? 6.35 : 6.85;
    }
    return zoneId === 'shopping_corridor' || zoneId === 'long_corridor' ? 6.4 : 8.2;
  };

  const addJumpBench = (cg: THREE.Group, lane: number, z: number, id: string, label: string) => {
    const x = LANE_XS[lane];
    const worldZ = cg.position.z + z;
    const worldY = getGroundY(worldZ);
    const b = new THREE.Group();
    b.position.set(x, worldY, z);
    const seat = new THREE.Group();
    seat.position.y = 0.56;
    [-0.19, 0, 0.19].forEach((sz) => {
      const slat = new THREE.Mesh(benchSlatGeo, woodMat);
      slat.position.z = sz;
      slat.castShadow = true;
      seat.add(slat);
    });
    [-0.58, 0.58].forEach((bx) => {
      const brace = new THREE.Mesh(benchCrossBraceGeo, steelMat);
      brace.position.set(bx, -0.055, 0);
      seat.add(brace);
    });
    b.add(seat);
    const legsGroup = new THREE.Group();
    [-0.65, 0.65].forEach((lx) => {
      const legF = new THREE.Mesh(benchLegGeo, steelMat);
      legF.position.set(lx, 0.27, 0.18);
      legF.rotation.x = -0.18;
      const legB = new THREE.Mesh(benchLegGeo, steelMat);
      legB.position.set(lx, 0.27, -0.18);
      legB.rotation.x = 0.18;
      const arm = new THREE.Mesh(benchArmGeo, steelMat);
      arm.position.set(lx * 1.24, 0.65, 0);
      legsGroup.add(legF, legB, arm);
    });
    b.add(legsGroup);
    cg.add(b);
    markDynamicTree(b);
    destructibleBenches.set(id, {
      obsId: id,
      worldX: x,
      worldY,
      worldZ,
      seat,
      legsGroup,
      seatBasePos: seat.position.clone(),
      smashed: false,
      seatVel: new THREE.Vector3(),
      seatSpin: new THREE.Vector3(),
      legsVel: new THREE.Vector3(),
      legsSpin: new THREE.Vector3(),
    });
    obstacles.push({
      id,
      label,
      lane,
      minX: x - 0.76,
      maxX: x + 0.76,
      minZ: worldZ - 0.3,
      maxZ: worldZ + 0.3,
      kind: 'jump',
    });
  };

  const addJumpLuggageStack = (cg: THREE.Group, lane: number, z: number, id: string) => {
    const x = LANE_XS[lane];
    const worldZ = cg.position.z + z;
    const worldY = getGroundY(worldZ);
    const g = new THREE.Group();
    g.position.set(x, worldY, z);
    const c1 = new THREE.Mesh(lugLargeGeo, crateMat);
    c1.position.y = 0.28;
    c1.castShadow = true;
    const c2 = new THREE.Mesh(lugSmallGeo, gateFlapMat);
    c2.position.y = 0.72;
    c2.rotation.y = 0.14;
    const strap = new THREE.Mesh(createRoundedRectGeo(1.55, 0.08, 0.79, 0.04, 0.01), pillarRingMat);
    strap.position.y = 0.28;
    g.add(c1, c2, strap);
    cg.add(g);
    markDynamicTree(g);
    destructibleLuggage.set(id, {
      obsId: id,
      worldX: x,
      worldY,
      worldZ,
      c1,
      c2,
      strap,
      c1BasePos: c1.position.clone(),
      c2BasePos: c2.position.clone(),
      strapBasePos: strap.position.clone(),
      smashed: false,
      vel1: new THREE.Vector3(),
      vel2: new THREE.Vector3(),
      vel3: new THREE.Vector3(),
      spin1: new THREE.Vector3(),
      spin2: new THREE.Vector3(),
    });
    obstacles.push({
      id,
      label: 'Luggage Stack',
      lane,
      minX: x - 0.72,
      maxX: x + 0.72,
      minZ: worldZ - 0.34,
      maxZ: worldZ + 0.34,
      kind: 'jump',
    });
  };

  const addSlideGantry = (cg: THREE.Group, lane: number, z: number, id: string, label: string) => {
    const x = LANE_XS[lane];
    const worldZ = cg.position.z + z;
    const worldY = getGroundY(worldZ);
    const g = new THREE.Group();
    g.position.set(x, worldY, z);

    const makePost = (px: number) => {
      const pg = new THREE.Group();
      pg.position.set(px, 0, 0);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 2.7, 12), steelMat);
      post.position.set(0, 1.35, 0);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.12, 12), pillarRingMat);
      foot.position.set(0, 0.06, 0);
      pg.add(post, foot);
      g.add(pg);
      return pg;
    };
    const leftPost = makePost(-0.95);
    const rightPost = makePost(0.95);

    const barGroup = new THREE.Group();
    barGroup.position.set(0, 1.62, 0);
    const bar = new THREE.Mesh(slideBarGeo, warnBannerMat);
    const trim = new THREE.Mesh(slideTrimGeo, warnStripeMat);
    trim.position.y = -0.33;
    barGroup.add(bar, trim);
    g.add(barGroup);
    cg.add(g);

    markDynamicTree(g);
    destructibleSlides.set(id, {
      obsId: id,
      worldX: x,
      worldY,
      worldZ,
      leftPost,
      rightPost,
      barGroup,
      barBasePos: barGroup.position.clone(),
      smashed: false,
      barVel: new THREE.Vector3(),
      barSpin: new THREE.Vector3(),
    });

    obstacles.push({
      id,
      label,
      lane,
      minX: x - 0.78,
      maxX: x + 0.78,
      minZ: worldZ - 0.22,
      maxZ: worldZ + 0.22,
      kind: 'slide',
    });
  };

  const addFullPillar = (cg: THREE.Group, lane: number, z: number, id: string) => {
    const x = LANE_XS[lane];
    const worldZ = cg.position.z + z;
    const worldY = getGroundY(worldZ);
    const p = new THREE.Group();
    p.position.set(x, worldY, z);

    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.51, 0.54, 1.08, 16), pillarMat);
    stump.position.y = 0.54;
    stump.castShadow = true;
    const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.62, 0.34, 18), pillarRingMat);
    baseRing.position.y = 0.17;
    p.add(stump, baseRing);

    const topGroup = new THREE.Group();
    topGroup.position.y = 1.08;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.49, 6.4, 18), pillarMat);
    shaft.position.y = 3.2;
    shaft.castShadow = true;
    const midRing = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.16, 18), pillarRingMat);
    midRing.position.y = 2.02;
    const ad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 1.65, 18),
      isStage1 && Math.abs(Math.round(worldZ)) % 2 === 1 ? stage1PosterTravelMat : posterMat
    );
    ad.position.y = 0.96;
    topGroup.add(shaft, midRing, ad);
    p.add(topGroup);
    cg.add(p);

    markDynamicTree(p);
    destructiblePillars.set(id, {
      obsId: id,
      worldX: x,
      worldY,
      worldZ,
      topGroup,
      smashed: false,
      vel: new THREE.Vector3(),
      spin: new THREE.Vector3(),
      age: 0,
    });

    obstacles.push({
      id,
      label: 'Station Pillar',
      lane,
      minX: x - 0.52,
      maxX: x + 0.52,
      minZ: worldZ - 0.52,
      maxZ: worldZ + 0.52,
      kind: 'full',
    });
  };

  const overheadSignTex = isKawaii
    ? textures.kawaiiOverheadSign
    : isSamurai
      ? textures.samuraiOverheadSign
      : isDrunk
        ? textures.osakaOverheadSign
        : isGaijin
          ? textures.shibuyaOverheadSign
          : isShinjuku
            ? textures.shinjukuOverheadSign
            : textures.jrOverheadSign;
  const departureBoardTex = isKawaii
    ? textures.kawaiiDepartureBoard
    : isSamurai
      ? textures.samuraiDepartureBoard
      : isDrunk
        ? textures.osakaDepartureBoard
        : isGaijin
          ? textures.shibuyaDepartureBoard
          : isShinjuku
            ? textures.shinjukuDepartureBoard
            : stage1LivingWorld
              ? stage1LivingWorld.departureBoardTex
              : textures.departureBoard;

  const addOverheadSignGantry = (
    cg: THREE.Group,
    zOffset: number,
    withDepartureBoard: boolean,
    zoneIdForHeight: StationZoneDef['id'] = 'concourse'
  ) => {
    const worldZ = cg.position.z + zOffset;
    const gy = getGroundY(worldZ);
    if (isGaijin) {
      const ch = getChunkCeilH(zoneIdForHeight);
      const ceilY = gy + ch - 0.16;
      const gantryRoot = new THREE.Group();
      gantryRoot.position.set(0, ceilY, zOffset);

      const signPivot = new THREE.Group();
      signPivot.position.set(0, 0, 0);
      [-4.2, 4.2].forEach((rx) => {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.15, 8), steelMat);
        rod.position.set(rx, -0.58, 0);
        signPivot.add(rod);
      });
      const signBox = new THREE.Mesh(
        createRoundedRectGeo(11.9, 1.68, 0.34, 0.12, 0.04),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.72 })
      );
      signBox.position.set(0, -1.35, 0);
      const signFrontMat = new THREE.MeshStandardMaterial({
        map: overheadSignTex,
        emissive: 0xffffff,
        emissiveMap: overheadSignTex,
        emissiveIntensity: 0.52,
        roughness: 0.22,
      });
      const front = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 1.52), signFrontMat);
      front.position.set(0, -1.35, 0.18);
      signPivot.add(signBox, front);
      gantryRoot.add(signPivot);

      let boardPivot: THREE.Group | null = null;
      if (withDepartureBoard) {
        boardPivot = new THREE.Group();
        boardPivot.position.set(0, -2.18, 0);
        [-1.35, 1.35].forEach((bx) => {
          const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.52, 8), steelMat);
          rod.position.set(bx, -0.25, 0);
          boardPivot!.add(rod);
        });
        const board = new THREE.Mesh(
          createRoundedRectGeo(4.12, 1.24, 0.28, 0.1, 0.03),
          new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.28, metalness: 0.65 })
        );
        board.position.set(0, -0.82, 0);
        const led = new THREE.Mesh(
          new THREE.PlaneGeometry(3.9, 1.08),
          new THREE.MeshStandardMaterial({
            map: departureBoardTex,
            emissive: 0xffffff,
            emissiveMap: departureBoardTex,
            emissiveIntensity: 0.68,
          })
        );
        led.position.set(0, -0.82, 0.15);
        boardPivot.add(board, led);
        gantryRoot.add(boardPivot);
      }

      cg.add(gantryRoot);
      markDynamicTree(gantryRoot);
      overheadSigns.push({
        worldZ,
        ceilY,
        signPivot,
        boardPivot,
        signHits: 0,
        signRotX: 0,
        signVelX: 0,
        signRotZ: 0,
        signVelZ: 0,
        signRestTilt: 0,
        boardHits: 0,
        boardDetached: false,
        boardRotX: 0,
        boardVelX: 0,
        boardRotZ: 0,
        boardVelZ: 0,
        boardRestTilt: 0,
        boardBasePos: boardPivot ? boardPivot.position.clone() : new THREE.Vector3(),
        boardFlyVel: new THREE.Vector3(),
        boardFallSpin: new THREE.Vector3(),
        lastHitTime: -10,
      });
      return;
    }

    const gantry = new THREE.Group();
    gantry.position.set(0, gy + 5.4, zOffset);
    if (isStage1) {
      [-4.6, 4.6].forEach((hx) => {
        const hanger = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.05, 2.1, 8),
          stage1ColumnSteelMat
        );
        hanger.position.set(hx, 1.72, 0);
        const flange = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.11, 0.1, 10),
          stage1MullionMat
        );
        flange.position.set(hx, 0.94, 0);
        gantry.add(hanger, flange);
      });
    }
    const signBox = new THREE.Mesh(
      createRoundedRectGeo(11.9, 1.82, 0.34, 0.12, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.72 })
    );
    const signFrontMat = new THREE.MeshStandardMaterial({
      map: overheadSignTex,
      emissive: 0xffffff,
      emissiveMap: overheadSignTex,
      emissiveIntensity: isStage1 ? 0.38 : 0.46,
      roughness: 0.22,
    });
    const front = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 1.65), signFrontMat);
    front.position.z = 0.18;
    gantry.add(signBox, front);

    if (withDepartureBoard) {
      const board = new THREE.Mesh(
        createRoundedRectGeo(4.08, 1.32, 0.28, 0.1, 0.03),
        new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.28, metalness: 0.65 })
      );
      board.position.set(0, -1.55, 0);
      const led = new THREE.Mesh(
        new THREE.PlaneGeometry(3.85, 1.15),
        new THREE.MeshStandardMaterial({
          map: departureBoardTex,
          emissive: 0xffffff,
          emissiveMap: departureBoardTex,
          emissiveIntensity: isStage1 ? 0.56 : 0.62,
        })
      );
      led.position.set(0, -1.55, 0.15);
      gantry.add(board, led);
    }
    if (isStage1) {
      // Illuminated Station Analog Clock hung beside the JR overhead sign
      const clkMount = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.09, 0.09), stage1MullionMat);
      clkMount.position.set(5.95, 0.1, 0);
      const clkCase = new THREE.Mesh(stage1ClockHousingGeo, stage1MullionMat);
      clkCase.position.set(6.25, 0.1, 0);
      const clkFace = new THREE.Mesh(
        stage1ClockDialGeo,
        stage1LivingWorld ? stage1LivingWorld.clockFaceMat : stage1ClockFaceMat
      );
      clkFace.position.set(6.25, 0.1, 0.086);
      gantry.add(clkMount, clkCase, clkFace);
      if (stage1LivingWorld) {
        const clkRig = stage1LivingWorld.attachClockHands(gantry, 6.25, 0.1, 0.092, 0);
        markDynamicTree(clkRig);
      }
    }
    cg.add(gantry);
  };

  // Osaka bilateral open-edge rail bed materials (shared across Stage 4 chunks)
  const openTrackBedGeo = new THREE.PlaneGeometry(8.5, chunkLen);
  const openTrackBedMat = new THREE.MeshStandardMaterial({ color: 0x0b1020, roughness: 0.94 });
  const sleeperGeo = new THREE.BoxGeometry(2.6, 0.09, 0.34);
  const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 0.85 });
  const edgeHazardMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 0.95,
  });

  // Stage 5 Shibuya Crossing & Staircase helpers
  const makeConformingFloorGeo = (
    width: number,
    len: number,
    chunkZ: number,
    yOffset = 0,
    segsZ = 14
  ): THREE.BufferGeometry => {
    const geo = new THREE.PlaneGeometry(width, len, 1, segsZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let vi = 0; vi < pos.count; vi++) {
      const wz = chunkZ + pos.getZ(vi);
      pos.setY(vi, getGroundY(wz) + yOffset);
    }
    geo.computeVertexNormals();
    return geo;
  };

  const shibuyaAsphaltMat = new THREE.MeshPhysicalMaterial({
    color: 0x151a24,
    normalMap: textures.floorNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: textures.floorRoughness,
    roughness: 0.34,
    metalness: 0.18,
    clearcoat: 0.94,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.15,
  });
  shibuyaAsphaltMat.customProgramCacheKey = () => 'shibuya-wet-asphalt-v1';
  shibuyaAsphaltMat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 vAsphaltWorldPos;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 awp = modelMatrix * vec4(transformed, 1.0);
        vAsphaltWorldPos = awp.xyz;`
      );
    shader.fragmentShader =
      'varying vec3 vAsphaltWorldPos;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        float puddleMask = smoothstep(0.22, 0.68, 1.0 - roughnessFactor);
        float ndv = clamp(dot(normalize(geometryNormal), normalize(geometryViewDir)), 0.0, 1.0);
        float fres = pow(max(0.0001, 1.0 - ndv), 2.4);
        float wx = vAsphaltWorldPos.x;
        float wz = vAsphaltWorldPos.z;
        float zWave = 0.55 + 0.45 * cos(wz * 0.42);
        float leftCyan = exp(-pow(max(0.0001, abs(wx + 5.8)), 1.4) * 0.26) * zWave;
        float rightPink = exp(-pow(max(0.0001, abs(wx - 5.8)), 1.4) * 0.26) * (1.1 - zWave * 0.4);
        float centerAmber = exp(-pow(max(0.0001, abs(wx)), 1.6) * 0.45) * (0.5 + 0.5 * sin(wz * 0.6));
        vec3 wetNeon =
          vec3(0.18, 0.78, 1.0) * leftCyan * 0.22 +
          vec3(0.96, 0.34, 0.78) * rightPink * 0.22 +
          vec3(1.0, 0.78, 0.38) * centerAmber * 0.12;
        outgoingLight *= mix(0.62, 1.0, puddleMask);
        outgoingLight += wetNeon * puddleMask * (0.22 + 0.78 * fres);
        #include <opaque_fragment>`
      );
  };
  const crosswalkStripeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.32,
    metalness: 0.12,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const stairRiserMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.25 });
  const stairNosingMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xeab308,
    emissiveIntensity: 0.32,
    roughness: 0.32,
  });

  // Build chunks across totalDistance (37 chunks for 520m, 42 chunks for 600m, 48 chunks for 680m, 51 chunks for 720m)
  const totalChunks = Math.ceil((totalDistance + 35) / chunkLen);
  let lastZoneId = '';
  let zoneStep = 0;
  for (let i = 0; i < totalChunks; i++) {
    const centerZ = 7.5 - i * chunkLen;
    const distStart = Math.max(0, -centerZ);
    const zone = getZoneAtDistance(distStart);
    if (zone.id !== lastZoneId) {
      lastZoneId = zone.id;
      zoneStep = 0;
    } else {
      zoneStep += 1;
    }
    const cg = new THREE.Group();
    cg.position.set(0, 0, centerZ);

    const chunkGroundY = getGroundY(centerZ);
    const chunkSlope = getGroundSlope(centerZ);
    const isOutdoorShibuya = isGaijin && distStart < 175;
    const isStaircaseShibuya = isGaijin && distStart >= 175 && distStart < 295;

    // Stage 4 has bilateral open edges throughout; Stage 5 opens BOTH edges at Platform 1 (635m–720m)!
    const isOpenTrackChunk = isDrunk || (isGaijin && zone.id === 'platform');
    const isRightOpenChunk = isOpenTrackChunk && distStart < totalDistance - 24;

    // Floor surface (subdivided conforming ramp on Shibuya stairs, flat plane elsewhere)
    if (isGaijin) {
      const floorWidth = isOpenTrackChunk ? 11.1 : isOutdoorShibuya ? 22.0 : 16.5;
      const fGeo = makeConformingFloorGeo(floorWidth, chunkLen, centerZ, 0, isStaircaseShibuya ? 16 : 6);
      const fMat = isOutdoorShibuya ? shibuyaAsphaltMat : floorMats.get(zone.id)!;
      const fMesh = new THREE.Mesh(fGeo, fMat);
      fMesh.receiveShadow = true;
      cg.add(fMesh);
    } else {
      const fMesh = new THREE.Mesh(
        isOpenTrackChunk ? openEdgeFloorGeo : floorGeo,
        floorMats.get(zone.id)!
      );
      fMesh.rotation.x = -Math.PI / 2;
      fMesh.receiveShadow = true;
      cg.add(fMesh);
    }

    // Outdoor Shibuya Scramble Crosswalk Painted Bars, Giant LED Video Towers & Streetlamps!
    if (isOutdoorShibuya) {
      for (let b = -6.0; b <= 6.0; b += 2.0) {
        const bar = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 3.6), crosswalkStripeMat);
        bar.rotation.x = -Math.PI / 2;
        bar.rotation.z = i % 2 === 0 ? 0.38 : -0.38;
        bar.position.set(b, 0.018, (i % 2 === 0 ? -2.2 : 2.2));
        cg.add(bar);
      }
      // Illuminated streetlamps & pedestrian signal posts lining the Scramble edges
      [-8.4, 8.4].forEach((px) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 5.2, 8), stage1MullionMat);
        pole.position.set(px, 2.6, -2.5);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.08), stage1MullionMat);
        arm.position.set(px + (px > 0 ? -0.5 : 0.5), 5.05, -2.5);
        const lampHead = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 0.24), lightMat);
        lampHead.position.set(px + (px > 0 ? -0.85 : 0.85), 4.98, -2.5);
        const pedBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.55, 0.24), stage1MullionMat);
        pedBox.position.set(px, 2.75, -2.5);
        const pedLed = new THREE.Mesh(
          new THREE.PlaneGeometry(0.16, 0.2),
          i % 2 === 0 ? stage5LimeNeonMat : stage1CyanNeonMat
        );
        pedLed.rotation.y = px > 0 ? -Math.PI / 2 : Math.PI / 2;
        pedLed.position.set(px + (px > 0 ? -0.13 : 0.13), 2.75, -2.5);
        cg.add(pole, arm, lampHead, pedBox, pedLed);
      });

      if (i % 2 === 0) {
        [-11.8, 11.8].forEach((bx, sideIdx) => {
          const h = 15.5 + (i % 4) * 2.5;
          const tower = new THREE.Mesh(
            createRoundedRectGeo(3.4, h, 11.8, 0.14, 0.04),
            new THREE.MeshStandardMaterial({ color: 0x090e1a, roughness: 0.45, metalness: 0.55 })
          );
          tower.position.set(bx, h * 0.5 - 0.5, 0);
          const screenFrame = new THREE.Mesh(
            new THREE.BoxGeometry(0.22, 4.4, 9.6),
            stage1MullionMat
          );
          screenFrame.position.set(bx > 0 ? 10.02 : -10.02, 5.4, 0);
          const screen = new THREE.Mesh(
            new THREE.PlaneGeometry(9.2, 4.0),
            (sideIdx + i) % 2 === 0 ? stage5VideoBoardAMat : stage5VideoBoardBMat
          );
          screen.rotation.y = bx > 0 ? -Math.PI / 2 : Math.PI / 2;
          screen.position.set(bx > 0 ? 9.89 : -9.89, 5.4, 0);
          // Upper skyscraper window bands
          const upperBand = new THREE.Mesh(
            new THREE.PlaneGeometry(8.8, 0.45),
            sideIdx === 0 ? stage1CyanNeonMat : stage2MagentaNeonMat
          );
          upperBand.rotation.y = bx > 0 ? -Math.PI / 2 : Math.PI / 2;
          upperBand.position.set(bx > 0 ? 10.06 : -10.06, 9.8, 0);
          const upperBandB = upperBand.clone();
          upperBandB.position.y = 11.4;
          cg.add(tower, screenFrame, screen, upperBand, upperBandB);
        });
      } else {
        // Shibuya 109-style illuminated cylindrical neon tower + shopfront arcades on alternating chunks
        const cylTower = new THREE.Mesh(
          new THREE.CylinderGeometry(2.2, 2.35, 16.5, 18),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.65 })
        );
        cylTower.position.set(11.6, 7.8, 0);
        const cylGlowRing = new THREE.Mesh(
          new THREE.CylinderGeometry(2.38, 2.38, 0.38, 18),
          stage2MagentaNeonMat
        );
        cylGlowRing.position.set(11.6, 6.2, 0);
        const cylSign = new THREE.Mesh(
          new THREE.PlaneGeometry(6.8, 2.4),
          bentoSignMat
        );
        cylSign.rotation.y = -Math.PI / 2;
        cylSign.position.set(9.2, 3.6, 0);
        const leftTower = new THREE.Mesh(
          createRoundedRectGeo(3.0, 13.5, 10.2, 0.14, 0.04),
          new THREE.MeshStandardMaterial({ color: 0x090e1a, roughness: 0.48, metalness: 0.5 })
        );
        leftTower.position.set(-11.8, 6.5, 0);
        const leftBanner = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2.4), ramenSignMat);
        leftBanner.rotation.y = Math.PI / 2;
        leftBanner.position.set(-10.25, 4.0, 0);
        cg.add(cylTower, cylGlowRing, cylSign, leftTower, leftBanner);
      }
      // Shibuya Subway Entrance Portal right before descending the stairs (-170m)
      if (distStart >= 158 && distStart < 175) {
        const portalPivot = new THREE.Group();
        portalPivot.position.set(0, 6.4, -3.5);
        const portal = new THREE.Mesh(
          createRoundedRectGeo(14.8, 1.4, 1.2, 0.14, 0.04),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.7 })
        );
        const banner = new THREE.Mesh(
          new THREE.PlaneGeometry(13.8, 1.15),
          new THREE.MeshStandardMaterial({
            map: textures.shibuyaOverheadSign,
            emissive: 0xffffff,
            emissiveMap: textures.shibuyaOverheadSign,
            emissiveIntensity: 0.65,
          })
        );
        banner.position.set(0, 0, 0.62);
        portalPivot.add(portal, banner);
        cg.add(portalPivot);
        markDynamicTree(portalPivot);
        subwayPortal = {
          worldZ: centerZ - 3.5,
          pivot: portalPivot,
          smashed: false,
          rotX: 0,
          velX: 0,
          rotZ: 0,
          restTiltX: 0,
        };
      }
    }

    // Staircase step risers + non-slip yellow nosings + center chrome handrail along 175m–295m
    if (isStaircaseShibuya) {
      for (let s = 0; s < 15; s++) {
        const lz = -chunkLen * 0.5 + s + 0.5;
        const wz = centerZ + lz;
        const wy = getGroundY(wz);
        const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.12, 0.92), stairRiserMat);
        stepMesh.position.set(0, wy - 0.03, lz);
        const nose = new THREE.Mesh(new THREE.BoxGeometry(11.3, 0.04, 0.09), stairNosingMat);
        nose.position.set(0, wy + 0.035, lz + 0.42);
        cg.add(stepMesh, nose);
      }
      // Center + Side Chrome Handrails pitched along staircase slope
      const railPitch = Math.atan(chunkSlope);
      [-5.6, 0, 5.6].forEach((rx) => {
        const railBar = new THREE.Mesh(guardRailGeo, guardRailMat);
        railBar.position.set(rx, chunkGroundY + 1.02, 0);
        railBar.rotation.x = railPitch;
        cg.add(railBar);
      });
    }

    // Subtle Floor Lane Guide Strips
    if (!isOutdoorShibuya) {
      [-3.3, -1.1, 1.1, 3.3].forEach((lx) => {
        if (isGaijin) {
          const line = new THREE.Mesh(
            makeConformingFloorGeo(0.06, chunkLen, centerZ, 0.014, isStaircaseShibuya ? 12 : 2),
            laneLineMat
          );
          line.position.x = lx;
          cg.add(line);
        } else {
          const line = new THREE.Mesh(new THREE.PlaneGeometry(0.06, chunkLen), laneLineMat);
          line.rotation.x = -Math.PI / 2;
          line.position.set(lx, 0.012, 0);
          cg.add(line);
        }
      });
    }

    // Yellow Tactile Edge Strips with Raised-Dot Normal Relief
    [isOpenTrackChunk ? -5.22 : -5.65, isOpenTrackChunk ? 5.22 : 5.65].forEach((tx) => {
      if (isGaijin) {
        const tac = new THREE.Mesh(
          makeConformingFloorGeo(0.65, chunkLen, centerZ, 0.018, isStaircaseShibuya ? 12 : 2),
          tacMat
        );
        tac.position.x = tx;
        cg.add(tac);
      } else {
        const tac = new THREE.Mesh(tactileGeo, tacMat);
        tac.rotation.x = -Math.PI / 2;
        tac.position.set(tx, 0.016, 0);
        cg.add(tac);
      }
    });

    if (isStage1) {
      // Stage 1 Continuous Open Platform: Left parked JR-style commuter train & steel columns + stone planters,
      // Right granite apron + vending machines/lightboxes + tall glass mullions overlooking Tokyo dusk skyline & Skytree.
      const leftDropWall = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 1.05, chunkLen),
        wallMat
      );
      leftDropWall.position.set(-7.15, -0.52, 0);
      const leftBallast = new THREE.Mesh(openTrackBedGeo, openTrackBedMat);
      leftBallast.rotation.x = -Math.PI / 2;
      leftBallast.position.set(-11.3, -1.02, 0);
      cg.add(leftDropWall, leftBallast);

      [-9.8, -8.0].forEach((rx) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, chunkLen), steelMat);
        rail.position.set(rx, -0.94, 0);
        cg.add(rail);
      });
      [-5.4, -2.7, 0, 2.7, 5.4].forEach((sz) => {
        const sleeper = new THREE.Mesh(sleeperGeo, sleeperMat);
        sleeper.position.set(-8.9, -0.98, sz);
        cg.add(sleeper);
      });

      // Subtle Platform Boarding Queue Decals ("乗車口 PLAT 14") near left tactile strip (flush & non-obstructive)
      if (i % 2 === 0 && distStart < totalDistance - 24) {
        const queueDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 1.64), stage1QueueMat);
        queueDecal.rotation.x = -Math.PI / 2;
        queueDecal.position.set(-4.88, 0.02, 2.2);
        cg.add(queueDecal);
      }

      // Opposite Island Platform, Track 2 rails, signs, clocks, and edge safety beacons (managed by Stage1LivingWorld)
      if (stage1LivingWorld) {
        stage1LivingWorld.decoratePlatformChunk(cg, i, distStart, markDynamicTree);
      }

      // Hero Brushed-Steel Left Column with Royal-Navy & Yellow Safety Wrap + Vertical Neon Slit
      const leftCol = new THREE.Group();
      leftCol.position.set(-6.32, 0, 0);
      const colBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.56, 0.62, 0.32, 18),
        stage1DarkSteelMat
      );
      colBase.position.y = 0.16;
      const colLowerSteel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.47, 0.36, 18),
        stage1ColumnSteelMat
      );
      colLowerSteel.position.y = 0.46;
      const colBlueBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.495, 0.495, 1.65, 20),
        stage1ColumnBlueMat
      );
      colBlueBand.position.y = 1.44;
      const colYellowStripe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.512, 0.512, 0.18, 20),
        stage1ColumnYellowMat
      );
      colYellowStripe.position.y = 2.02;
      const colNeonSlit = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 1.62, 0.075),
        stage1ColumnNeonSlitMat
      );
      colNeonSlit.position.set(0.492, 1.44, 0);
      const colCollarRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.505, 0.028, 8, 20),
        stage1ColumnSteelMat
      );
      colCollarRing.rotation.x = Math.PI / 2;
      colCollarRing.position.y = 2.27;
      const colUpperShaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.44, 0.46, 5.7, 18),
        stage1ColumnSteelMat
      );
      colUpperShaft.position.y = 5.1;
      colUpperShaft.castShadow = true;
      const colTopRing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.52, 0.48, 0.28, 18),
        stage1MullionMat
      );
      colTopRing.position.y = 7.7;
      leftCol.add(
        colBase,
        colLowerSteel,
        colBlueBand,
        colYellowStripe,
        colNeonSlit,
        colCollarRing,
        colUpperShaft,
        colTopRing
      );
      cg.add(leftCol);

      // Architectural Granite Shrub Planter Box beside Left Pillars (Dark soil + sculpted faceted greenery)
      if (i % 2 === 0 || i === 1) {
        const planter = new THREE.Group();
        planter.position.set(-6.45, 0, -3.55);
        const concretePlinth = new THREE.Mesh(
          new THREE.BoxGeometry(1.12, 0.1, 2.42),
          stage1DarkSteelMat
        );
        concretePlinth.position.y = 0.05;
        const concreteBox = new THREE.Mesh(
          createRoundedRectGeo(1.06, 0.58, 2.35, 0.05, 0.02),
          stage1PlanterConcreteMat
        );
        concreteBox.position.y = 0.34;
        concreteBox.castShadow = true;
        const soilBed = new THREE.Mesh(
          new THREE.BoxGeometry(0.86, 0.08, 2.12),
          stage1SoilMat
        );
        soilBed.position.y = 0.61;
        planter.add(concretePlinth, concreteBox, soilBed);
        [
          [0, 0.78, 0, 1.25, 0.92, 1.3, 0.4, true],
          [-0.22, 0.72, -0.62, 1.0, 0.85, 1.05, 1.1, false],
          [0.18, 0.74, -0.45, 0.96, 0.82, 0.98, 2.1, true],
          [-0.18, 0.74, 0.58, 1.04, 0.86, 1.08, 0.8, true],
          [0.22, 0.7, 0.64, 0.92, 0.76, 0.95, 1.7, false],
          [-0.02, 0.94, -0.22, 0.86, 0.82, 0.88, 2.6, false],
          [0.06, 0.91, 0.24, 0.82, 0.78, 0.86, 0.3, true],
        ].forEach(([sx, sy, sz, scx, scy, scz, rotY, bright]) => {
          const bush = new THREE.Mesh(
            stage1FoliageGeo,
            bright ? stage1ShrubMatB : stage1ShrubMatA
          );
          bush.scale.set(scx as number, scy as number, scz as number);
          bush.rotation.set(0.2, rotY as number, 0.15);
          bush.position.set(sx as number, sy as number, sz as number);
          planter.add(bush);
        });
        cg.add(planter);
      }

      if (zone.id !== 'platform' && distStart < totalDistance - 28) {
        // Flush Right Concourse Apron Extending Out to Glass Skyline Wall
        const rightApron = new THREE.Mesh(
          new THREE.BoxGeometry(3.2, 0.24, chunkLen),
          floorMats.get(zone.id)!
        );
        rightApron.position.set(7.85, -0.118, 0);
        rightApron.receiveShadow = true;
        cg.add(rightApron);

        // Tall Floor-to-Ceiling Architectural Glass Mullion Facade Looking Out onto Sunset + Skytree
        const sillCurb = new THREE.Mesh(
          new THREE.BoxGeometry(0.36, 0.4, chunkLen),
          stage1MullionMat
        );
        sillCurb.position.set(9.45, 0.2, 0);
        const topTransom = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 1.25, chunkLen),
          stage1MullionMat
        );
        topTransom.position.set(9.45, 7.25, 0);
        const midTransom = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.18, chunkLen),
          stage1MullionMat
        );
        midTransom.position.set(9.42, 5.25, 0);
        const lowTransom = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.14, chunkLen),
          stage1MullionMat
        );
        lowTransom.position.set(9.42, 2.35, 0);
        const windowGlass = new THREE.Mesh(
          new THREE.PlaneGeometry(chunkLen, 6.2),
          glassBarrierMat
        );
        windowGlass.rotation.y = -Math.PI / 2;
        windowGlass.position.set(9.4, 3.48, 0);
        cg.add(sillCurb, topTransom, midTransom, lowTransom, windowGlass);

        [-5.62, -1.88, 1.88, 5.62].forEach((mz) => {
          const mullion = new THREE.Mesh(
            new THREE.BoxGeometry(0.26, 6.65, 0.22),
            stage1MullionMat
          );
          mullion.position.set(9.4, 3.5, mz);
          cg.add(mullion);
        });

        // Right-side canopy support column
        const rightCol = new THREE.Group();
        rightCol.position.set(9.05, 0, 0);
        const rBase = new THREE.Mesh(
          new THREE.CylinderGeometry(0.42, 0.46, 0.3, 14),
          stage1DarkSteelMat
        );
        rBase.position.y = 0.15;
        const rShaft = new THREE.Mesh(
          new THREE.CylinderGeometry(0.34, 0.36, 7.6, 16),
          stage1ColumnSteelMat
        );
        rShaft.position.y = 4.0;
        const rBand = new THREE.Mesh(
          new THREE.CylinderGeometry(0.38, 0.38, 1.05, 16),
          stage1ColumnBlueMat
        );
        rBand.position.y = 1.45;
        rightCol.add(rBase, rShaft, rBand);
        cg.add(rightCol);

        // Glowing Blue & Red Drink Vending Machines Placed Along Right Curb with Grounded Plinths
        if (i % 2 === 1 || i === 0) {
          [-1.35, -2.78].forEach((vz, vIdx) => {
            const tex = vIdx === 0 ? textures.vendingBlue : textures.vendingRed;
            const vmPlinth = new THREE.Mesh(
              new THREE.BoxGeometry(1.12, 0.1, 1.38),
              stage1DarkSteelMat
            );
            vmPlinth.position.set(7.76, 0.05, vz);
            const vmShell = new THREE.Mesh(
              createRoundedRectGeo(1.04, 2.24, 1.3, 0.05, 0.02),
              stage1VendingCaseMat
            );
            vmShell.position.set(7.76, 1.15, vz);
            vmShell.castShadow = true;
            const vmBody = new THREE.Mesh(
              createRoundedRectGeo(0.98, 2.18, 1.24, 0.06, 0.025),
              new THREE.MeshPhysicalMaterial({
                map: tex,
                emissive: 0xffffff,
                emissiveMap: tex,
                emissiveIntensity: 0.28,
                roughness: 0.16,
                clearcoat: 0.85,
              })
            );
            vmBody.position.set(7.72, 1.12, vz);
            vmBody.castShadow = true;
            const vmFace = new THREE.Mesh(
              new THREE.PlaneGeometry(1.14, 2.04),
              new THREE.MeshStandardMaterial({
                map: tex,
                emissive: 0xffffff,
                emissiveMap: tex,
                emissiveIntensity: 0.48,
                roughness: 0.1,
              })
            );
            vmFace.rotation.y = -Math.PI / 2;
            vmFace.position.set(7.2, 1.12, vz);
            const pickupChute = new THREE.Mesh(
              createRoundedRectGeo(0.08, 0.24, 0.92, 0.02, 0.008),
              stage1ColumnSteelMat
            );
            pickupChute.position.set(7.21, 0.33, vz);
            cg.add(vmPlinth, vmShell, vmBody, vmFace, pickupChute);
          });
        } else {
          // Alternating chunks: Backlit Japanese Railway Ad Lightbox & Twin Station Recycling Bins on Right Apron
          const adFrame = new THREE.Mesh(
            createRoundedRectGeo(0.24, 2.2, 1.5, 0.04, 0.015),
            stage1MullionMat
          );
          adFrame.position.set(8.3, 1.55, -2.0);
          const adStand = new THREE.Mesh(
            new THREE.BoxGeometry(0.32, 0.45, 1.58),
            stage1DarkSteelMat
          );
          adStand.position.set(8.3, 0.225, -2.0);
          const adPanel = new THREE.Mesh(
            new THREE.PlaneGeometry(1.32, 1.98),
            i % 4 === 0 ? stage1PosterTravelMat : posterMat
          );
          adPanel.rotation.y = -Math.PI / 2;
          adPanel.position.set(8.16, 1.55, -2.0);
          cg.add(adFrame, adStand, adPanel);

          // Twin stainless steel station waste/recycling sorting bins beside the lightbox
          [-0.1, 0.55].forEach((bz, bIdx) => {
            const binBody = new THREE.Mesh(
              createRoundedRectGeo(0.54, 0.92, 0.54, 0.04, 0.015),
              stage1ColumnSteelMat
            );
            binBody.position.set(8.22, 0.46, bz);
            const binTop = new THREE.Mesh(
              new THREE.BoxGeometry(0.56, 0.12, 0.56),
              bIdx === 0 ? stage1ColumnBlueMat : stage1ColumnYellowMat
            );
            binTop.position.set(8.22, 0.94, bz);
            cg.add(binBody, binTop);
          });
        }
      }
    } else if (isOpenTrackChunk) {
      openEdgeRanges.push({
        minZ: centerZ - chunkLen * 0.5,
        maxZ: centerZ + chunkLen * 0.5,
        leftOpen: true,
        rightOpen: isRightOpenChunk,
      });

      // Left Open Edge -> Glowing Red Hazard Strip + Drop-Off Pit + Ballast + Rails + Sleepers
      const leftEdgeStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.14, chunkLen),
        edgeHazardMat
      );
      leftEdgeStrip.position.set(-5.52, chunkGroundY - 0.02, 0);
      const leftPitWall = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 1.05, chunkLen),
        wallMat
      );
      leftPitWall.position.set(-5.43, chunkGroundY - 0.52, 0);
      const leftBallast = new THREE.Mesh(openTrackBedGeo, openTrackBedMat);
      leftBallast.rotation.x = -Math.PI / 2;
      leftBallast.position.set(-9.8, chunkGroundY - 1.02, 0);
      cg.add(leftEdgeStrip, leftPitWall, leftBallast);

      [-8.95, -7.15].forEach((rx) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, chunkLen), steelMat);
        rail.position.set(rx, chunkGroundY - 0.94, 0);
        cg.add(rail);
      });
      [-5.2, -2.6, 0, 2.6, 5.2].forEach((sz) => {
        const sleeper = new THREE.Mesh(sleeperGeo, sleeperMat);
        sleeper.position.set(-8.05, chunkGroundY - 0.98, sz);
        cg.add(sleeper);
      });

      // Right Open Edge -> Glowing Red Hazard Strip + Drop-Off Pit + Ballast + Rails + Sleepers
      const rightEdgeStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.14, chunkLen),
        edgeHazardMat
      );
      rightEdgeStrip.position.set(5.52, chunkGroundY - 0.02, 0);
      const rightPitWall = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 1.05, chunkLen),
        wallMat
      );
      rightPitWall.position.set(5.43, chunkGroundY - 0.52, 0);
      const rightBallast = new THREE.Mesh(openTrackBedGeo, openTrackBedMat);
      rightBallast.rotation.x = -Math.PI / 2;
      rightBallast.position.set(9.8, chunkGroundY - 1.02, 0);
      cg.add(rightEdgeStrip, rightPitWall, rightBallast);

      [7.15, 8.95].forEach((rx) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, chunkLen), steelMat);
        rail.position.set(rx, chunkGroundY - 0.94, 0);
        cg.add(rail);
      });
      [-5.2, -2.6, 0, 2.6, 5.2].forEach((sz) => {
        const sleeper = new THREE.Mesh(sleeperGeo, sleeperMat);
        sleeper.position.set(8.05, chunkGroundY - 0.98, sz);
        cg.add(sleeper);
      });

      // Stage 4 Osaka Dotonbori Canal Water, Embankments & Giant Illuminated Canal Neon Billboards beyond the tracks!
      if (isDrunk) {
        [-22.5, 22.5].forEach((cx, sideIdx) => {
          const canalWater = new THREE.Mesh(new THREE.PlaneGeometry(9.0, chunkLen), stage4CanalWaterMat);
          canalWater.rotation.x = -Math.PI / 2;
          canalWater.position.set(cx, -1.65, 0);
          const embankment = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.8, chunkLen), wallMat);
          embankment.position.set(cx + (sideIdx === 0 ? 4.4 : -4.4), -1.1, 0);
          const canalRail = new THREE.Mesh(guardRailGeo, stage4AmberNeonMat);
          canalRail.position.set(cx + (sideIdx === 0 ? 4.35 : -4.35), -0.15, 0);
          cg.add(canalWater, embankment, canalRail);

          if (i % 2 === 0) {
            const bldg = new THREE.Mesh(
              createRoundedRectGeo(4.2, 14.5, 11.4, 0.15, 0.04),
              stage1MullionMat
            );
            bldg.position.set(cx + (sideIdx === 0 ? -5.8 : 5.8), 5.6, 0);
            const neonBoard = new THREE.Mesh(
              new THREE.PlaneGeometry(9.6, 4.2),
              (sideIdx + i) % 2 === 0 ? stage4CanalBoardAMat : stage4CanalBoardBMat
            );
            neonBoard.rotation.y = sideIdx === 0 ? Math.PI / 2 : -Math.PI / 2;
            neonBoard.position.set(cx + (sideIdx === 0 ? -3.65 : 3.65), 4.6, 0);
            const accentTube = new THREE.Mesh(
              new THREE.BoxGeometry(0.16, 0.2, 9.8),
              sideIdx === 0 ? stage1CyanNeonMat : stage4AmberNeonMat
            );
            accentTube.position.set(cx + (sideIdx === 0 ? -3.62 : 3.62), 6.95, 0);
            cg.add(bldg, neonBoard, accentTube);
          }
        });
      }
    } else if (!isOutdoorShibuya) {
      // Upgraded Architectural Side Galleries for Stages 2, 3, 5 Underground & Daily
      const isGlassVistaRight = (isKawaii || isSamurai) && zone.id !== 'platform' && distStart < totalDistance - 28;

      if (isKawaii) {
        // Stage 2 Harajuku-Shinjuku Brushed-Chrome Hero Columns with Magenta/Cyan Neon Slits
        const leftCol = new THREE.Group();
        leftCol.position.set(-6.35, 0, 0);
        const colBase = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.58, 0.3, 16), stage1MullionMat);
        colBase.position.y = 0.15;
        const colSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.49, 1.75, 18), stage2ColumnPlumMat);
        colSleeve.position.y = 1.25;
        const colNeonSlit = new THREE.Mesh(
          new THREE.BoxGeometry(0.06, 1.65, 0.08),
          i % 2 === 0 ? stage2MagentaNeonMat : stage2CyanNeonMat
        );
        colNeonSlit.position.set(0.495, 1.25, 0);
        const colRing = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.025, 8, 18), stage1ColumnSteelMat);
        colRing.rotation.x = Math.PI / 2;
        colRing.position.y = 2.16;
        const colShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.45, 5.9, 16), stage1ColumnSteelMat);
        colShaft.position.y = 5.1;
        leftCol.add(colBase, colSleeve, colNeonSlit, colRing, colShaft);
        cg.add(leftCol);
      } else if (isSamurai) {
        // Stage 3 Kyoto Lacquered Timber & Gold-Trimmed Columns + Warm Andon Paper Lanterns
        const leftCol = new THREE.Group();
        leftCol.position.set(-6.45, 0, 0);
        const stoneBase = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.6, 0.36, 14), stage1MullionMat);
        stoneBase.position.y = 0.18;
        const woodPost = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.46, 7.6, 14), toriiRedMat);
        woodPost.position.y = 4.0;
        const goldCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.49, 0.18, 16), stage3GoldTrimMat);
        goldCollar.position.y = 2.1;
        leftCol.add(stoneBase, woodPost, goldCollar);
        if (i % 2 === 1) {
          const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.08), stage3TimberBeamMat);
          bracket.position.set(0.62, 3.1, 0);
          const andon = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.42), stage3AndonGlowMat);
          andon.position.set(0.88, 2.78, 0);
          const andonCap = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 0.52), stage3TimberBeamMat);
          andonCap.position.set(0.88, 3.08, 0);
          leftCol.add(bracket, andon, andonCap);
        }
        cg.add(leftCol);
      }

      // Left Gallery Wall / Sidewalk / Yamanote Trim
      const leftSide = new THREE.Mesh(sideWalkGeo, sidewalkMat);
      leftSide.position.set(-8.6, chunkGroundY + 0.125, 0);
      leftSide.receiveShadow = true;
      const leftRib = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 8.2, 12), wallRibMat);
      leftRib.position.set(-10.6, chunkGroundY + 4.1, 0);
      if (zone.id === 'shopping_corridor') {
        const leftWall = new THREE.Mesh(wallGeo, wallMat);
        leftWall.position.set(-11.2, chunkGroundY + 4.1, 0);
        cg.add(leftSide, leftWall, leftRib);
      } else {
        const leftLow = new THREE.Mesh(lowWallGeo, wallMat);
        leftLow.position.set(-11.0, chunkGroundY + 0.625, 0);
        const leftTop = new THREE.Mesh(headerWallGeo, wallMat);
        leftTop.position.set(-11.0, chunkGroundY + 7.1, 0);
        const leftRail = new THREE.Mesh(guardRailGeo, guardRailMat);
        leftRail.position.set(-10.85, chunkGroundY + 1.55, 0);
        const leftGlass = new THREE.Mesh(glassWallGeo, glassBarrierMat);
        leftGlass.rotation.y = Math.PI / 2;
        leftGlass.position.set(-10.95, chunkGroundY + 3.75, 0);
        cg.add(leftSide, leftLow, leftTop, leftRail, leftGlass, leftRib);
      }

      if (isGaijin) {
        // Yamanote Underground lime-green wall dado trim & framed subway lightboxes
        const leftYamanoteStripe = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.22, chunkLen),
          stage5LimeNeonMat
        );
        leftYamanoteStripe.position.set(-10.65, chunkGroundY + 1.65, 0);
        const rightYamanoteStripe = leftYamanoteStripe.clone();
        rightYamanoteStripe.position.x = 10.65;
        cg.add(leftYamanoteStripe, rightYamanoteStripe);
      }

      if (isGlassVistaRight) {
        // Open Right Glass Curtain Facade overlooking Shinjuku/Tokyo Tower (Stage 2) or Kyoto Pagoda Dusk (Stage 3)!
        const rightApron = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.24, chunkLen), floorMats.get(zone.id)!);
        rightApron.position.set(7.85, -0.118, 0);
        rightApron.receiveShadow = true;
        const sillCurb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, chunkLen), stage1MullionMat);
        sillCurb.position.set(9.45, 0.19, 0);
        const topTransom = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.25, chunkLen), stage1MullionMat);
        topTransom.position.set(9.45, 7.25, 0);
        const midTransom = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, chunkLen), stage1MullionMat);
        midTransom.position.set(9.42, 5.25, 0);
        const windowGlass = new THREE.Mesh(new THREE.PlaneGeometry(chunkLen, 6.2), glassBarrierMat);
        windowGlass.rotation.y = -Math.PI / 2;
        windowGlass.position.set(9.4, 3.48, 0);
        cg.add(rightApron, sillCurb, topTransom, midTransom, windowGlass);
        [-5.62, -1.88, 1.88, 5.62].forEach((mz) => {
          const mullion = new THREE.Mesh(
            new THREE.BoxGeometry(0.24, 6.65, 0.2),
            isSamurai ? stage3TimberBeamMat : stage1MullionMat
          );
          mullion.position.set(9.4, 3.5, mz);
          cg.add(mullion);
        });
      } else if (zone.id !== 'platform') {
        const rightSide = new THREE.Mesh(sideWalkGeo, sidewalkMat);
        rightSide.position.set(8.6, chunkGroundY + 0.125, 0);
        rightSide.receiveShadow = true;
        const rightRib = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 8.2, 12), wallRibMat);
        rightRib.position.set(10.6, chunkGroundY + 4.1, 0);
        if (zone.id === 'shopping_corridor') {
          const rightWall = new THREE.Mesh(wallGeo, wallMat);
          rightWall.position.set(11.2, chunkGroundY + 4.1, 0);
          cg.add(rightSide, rightWall, rightRib);
        } else {
          const rightLow = new THREE.Mesh(lowWallGeo, wallMat);
          rightLow.position.set(11.0, chunkGroundY + 0.625, 0);
          const rightTop = new THREE.Mesh(headerWallGeo, wallMat);
          rightTop.position.set(11.0, chunkGroundY + 7.1, 0);
          const rightRail = new THREE.Mesh(guardRailGeo, guardRailMat);
          rightRail.position.set(10.85, chunkGroundY + 1.55, 0);
          const rightGlass = new THREE.Mesh(glassWallGeo, glassBarrierMat);
          rightGlass.rotation.y = -Math.PI / 2;
          rightGlass.position.set(10.95, chunkGroundY + 3.75, 0);
          cg.add(rightSide, rightLow, rightTop, rightRail, rightGlass, rightRib);
        }
      }
    }

    // Sake Bottle Pickup Spots along Stage 4 track
    if (isDrunk && i >= 1 && distStart < totalDistance - 18) {
      const isRiskyEdge = i % 3 === 1;
      const sakeLane = isRiskyEdge ? (i % 2 === 0 ? 0 : 4) : (i * 2 + (i % 3)) % 5;
      sakePickupSpots.push({
        id: `sake-${i}-a`,
        lane: sakeLane,
        x: LANE_XS[sakeLane],
        z: centerZ - 1.5,
        kind: 'sake',
      });
      if (i % 3 === 2) {
        const altLane = (sakeLane + 2) % 5;
        sakePickupSpots.push({
          id: `sake-${i}-b`,
          lane: altLane,
          x: LANE_XS[altLane],
          z: centerZ + 4.5,
          kind: 'sake',
        });
      }
    }

    // Stage 5 Shibuya Sake, Beer & Weed Pickups!
    if (isGaijin && i >= 1 && distStart < totalDistance - 16) {
      const kinds: GaijinPickupKind[] = ['beer', 'weed', 'sake'];
      const kindA = kinds[i % kinds.length];
      const laneA = (i * 3 + 1) % 5;
      sakePickupSpots.push({
        id: `gaijin-${i}-a`,
        lane: laneA,
        x: LANE_XS[laneA],
        z: centerZ - 1.2,
        kind: kindA,
      });
      if (i % 2 === 0) {
        const kindB: GaijinPickupKind = i % 4 === 0 ? 'weed' : 'beer';
        const laneB = (laneA + 2) % 5;
        sakePickupSpots.push({
          id: `gaijin-${i}-b`,
          lane: laneB,
          x: LANE_XS[laneB],
          z: centerZ + 4.6,
          kind: kindB,
        });
      }
    }

    // Zone Ceiling, Steel Arch Trusses & Volumetric Light Shafts (open sky on Stage 5 Shibuya Crossing!)
    const ceilH = getChunkCeilH(zone.id);
    if (!isOutdoorShibuya) {
      if (isStaircaseShibuya) {
        const stairRoofGeo = makeConformingFloorGeo(24.0, chunkLen, centerZ, ceilH, 12);
        const stairRoof = new THREE.Mesh(stairRoofGeo, stairRoofMat);
        cg.add(stairRoof);
      } else {
        const roof = new THREE.Mesh(ceilingGeo, roofMat);
        roof.rotation.x = Math.PI / 2;
        roof.position.set(0, chunkGroundY + ceilH, 0);
        cg.add(roof);
      }

      const accentMat = isStage1
        ? stage1CyanNeonMat
        : isKawaii
          ? (i % 4 === 0 ? stage2CyanNeonMat : stage2MagentaNeonMat)
          : isSamurai
            ? stage3CrimsonNeonMat
            : isDrunk
              ? (i % 4 === 0 ? stage4AmberNeonMat : stage1CyanNeonMat)
              : isGaijin
                ? (i % 4 === 0 ? stage5LimeNeonMat : stage1CyanNeonMat)
                : stage1CyanNeonMat;
      const trussOffset = isGaijin ? 0.92 : 1.55;
      const archTruss = new THREE.Mesh(archTrussGeo, trussMat);
      archTruss.position.set(0, chunkGroundY + ceilH - trussOffset, 0);
      const archNeon = new THREE.Mesh(
        archNeonGeo,
        isStage1 && i % 4 === 0 ? stage1EmeraldNeonMat : accentMat
      );
      archNeon.position.set(0, chunkGroundY + ceilH - trussOffset - 0.17, 0);
      cg.add(archTruss, archNeon);

      // Dark coffered ceiling bays + longitudinal structural I-beams + cross ceiling ribs across all indoor stages
      const cofferMat = isSamurai ? stage3TimberBeamMat : stage1IBeamMat;
      const beamHeightOffset = isGaijin ? 0.04 : -0.18;
      [-6.6, -2.4, 2.4, 6.6].forEach((bx) => {
        const iBeam = new THREE.Mesh(iBeamGeo, cofferMat);
        iBeam.position.set(bx, chunkGroundY + ceilH + beamHeightOffset, 0);
        cg.add(iBeam);
      });
      [-5.6, -1.85, 1.85, 5.6].forEach((cz) => {
        const cBeam = new THREE.Mesh(cofferCrossBeamGeo, cofferMat);
        cBeam.position.set(0, chunkGroundY + ceilH + beamHeightOffset + 0.06, cz);
        cg.add(cBeam);
      });

      if (!isGaijin) {
        const midArchTruss = new THREE.Mesh(archTrussGeo, trussMat);
        midArchTruss.position.set(0, chunkGroundY + ceilH - trussOffset, -7.5);
        const midArchNeon = new THREE.Mesh(
          archNeonGeo,
          isStage1
            ? stage1CyanNeonMat
            : isKawaii
              ? stage2CyanNeonMat
              : isSamurai
                ? stage3GoldTrimMat
                : isDrunk
                  ? stage1CyanNeonMat
                  : accentMat
        );
        midArchNeon.position.set(0, chunkGroundY + ceilH - trussOffset - 0.17, -7.5);
        cg.add(midArchTruss, midArchNeon);
      }

      [-4.2, 0, 4.2].forEach((lx) => {
        [-3.5, 3.5].forEach((lz) => {
          const lightWorldZ = centerZ + lz;
          const lightBaseY = (isGaijin ? getGroundY(lightWorldZ) : chunkGroundY) + ceilH - 0.16;
          if (isGaijin) {
            const lightPivot = new THREE.Group();
            lightPivot.position.set(lx, lightBaseY, lz);
            const dropWire = new THREE.Mesh(
              new THREE.CylinderGeometry(0.025, 0.025, 0.24, 6),
              steelMat
            );
            dropWire.position.set(0, -0.1, 0);
            const lp = new THREE.Mesh(lightGeo, lightMat);
            lp.position.set(0, -0.22, 0);
            lightPivot.add(dropWire, lp);
            cg.add(lightPivot);
            markDynamicTree(lightPivot);
            ceilingLights.push({
              worldX: lx,
              worldY: lightBaseY - 0.22,
              worldZ: lightWorldZ,
              pivot: lightPivot,
              mesh: lp,
              smashed: false,
              rotX: 0,
              velX: 0,
              rotZ: 0,
              velZ: 0,
              restTiltZ: 0,
            });
          } else {
            const housing = new THREE.Mesh(
              trofferHousingGeo,
              isSamurai ? stage3TimberBeamMat : stage1ColumnSteelMat
            );
            housing.position.set(lx, lightBaseY + 0.05, lz);
            const lp = new THREE.Mesh(lightGeo, lightMat);
            lp.position.set(lx, lightBaseY, lz);
            cg.add(housing, lp);
          }
        });
      });

      if (isStage1) {
        [-5.2, 5.2].forEach((px) => {
          const conduit = new THREE.Mesh(stage1ConduitGeo, stage1IBeamMat);
          conduit.position.set(px, chunkGroundY + ceilH - 0.52, 0);
          cg.add(conduit);
        });
      }

      // Stage 5 Underground Hanging Ad Banners & Overhead AC Vent Ducts for High-Jump Chaos!
      if (isGaijin) {
        const bannerLane = (i * 2 + 1) % 5;
        const bx = LANE_XS[bannerLane];
        const bz = 1.6;
        const bWorldZ = centerZ + bz;
        const bGroundY = getGroundY(bWorldZ);
        const bCeilY = bGroundY + ceilH - 0.16;
        const bannerPivot = new THREE.Group();
        bannerPivot.position.set(bx, bCeilY, bz);
        [-0.78, 0.78].forEach((rx) => {
          const wire = new THREE.Mesh(
            new THREE.CylinderGeometry(0.02, 0.02, 1.35, 6),
            steelMat
          );
          wire.position.set(rx, -0.68, 0);
          bannerPivot.add(wire);
        });
        const bannerPanel = new THREE.Mesh(
          createRoundedRectGeo(2.05, 1.12, 0.14, 0.06, 0.02),
          i % 2 === 0 ? ramenSignMat : bentoSignMat
        );
        bannerPanel.position.set(0, -1.65, 0);
        bannerPivot.add(bannerPanel);
        cg.add(bannerPivot);
        markDynamicTree(bannerPivot);
        overheadProps.push({
          kind: 'ad_banner',
          worldX: bx,
          minY: bCeilY - 2.25,
          maxY: bCeilY - 1.0,
          worldZ: bWorldZ,
          halfWidth: 1.15,
          pivot: bannerPivot,
          smashed: false,
          rotX: 0,
          velX: 0,
          rotZ: 0,
          velZ: 0,
          restTiltZ: 0,
          restTiltX: 0,
        });

        if (i % 2 === 0) {
          const ventLane = (bannerLane + 2) % 5;
          const vx = LANE_XS[ventLane];
          const vz = -4.2;
          const vWorldZ = centerZ + vz;
          const vCeilY = getGroundY(vWorldZ) + ceilH - 0.16;
          const ventPivot = new THREE.Group();
          ventPivot.position.set(vx, vCeilY, vz);
          const duct = new THREE.Mesh(
            createRoundedRectGeo(2.3, 0.62, 1.15, 0.06, 0.02),
            steelMat
          );
          duct.position.set(0, -0.42, 0);
          const grill = new THREE.Mesh(
            new THREE.BoxGeometry(1.9, 0.36, 0.06),
            warnStripeMat
          );
          grill.position.set(0, -0.42, 0.6);
          ventPivot.add(duct, grill);
          cg.add(ventPivot);
          markDynamicTree(ventPivot);
          overheadProps.push({
            kind: 'ceiling_vent',
            worldX: vx,
            minY: vCeilY - 0.85,
            maxY: vCeilY - 0.05,
            worldZ: vWorldZ,
            halfWidth: 1.25,
            pivot: ventPivot,
            smashed: false,
            rotX: 0,
            velX: 0,
            rotZ: 0,
            velZ: 0,
            restTiltZ: 0,
            restTiltX: 0,
          });
        }
      }

      // Soft Volumetric Downward Light Shafts from Overhead Lamps
      if (i % 2 === 0) {
        [-3.8, 3.8].forEach((sx) => {
          const shaft = new THREE.Mesh(shaftGeo, lightShaftMat);
          shaft.position.set(sx, chunkGroundY + ceilH - 2.8, 0);
          shaft.rotation.y = sx > 0 ? -0.35 : 0.35;
          cg.add(shaft);
        });
      }
    }

    // Stage 2 Kawaii Hanging Neon Star/Heart Garlands with overhead suspension cables
    if (isKawaii && i % 2 === 0) {
      [-3.8, -1.9, 0, 1.9, 3.8].forEach((gx, gIdx) => {
        const charmMat =
          gIdx % 3 === 0 ? kawaiiCharmMat : gIdx % 3 === 1 ? kawaiiStarMat : kawaiiMintMat;
        const charmY = ceilH - 2.25 - Math.abs(gx) * 0.08;
        const wireLen = Math.max(0.4, ceilH - 0.4 - charmY);
        const wire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.016, 0.016, wireLen, 6),
          stage1ColumnSteelMat
        );
        wire.position.set(gx, charmY + wireLen * 0.5, 0);
        const gem = new THREE.Mesh(kawaiiCharmGeo, charmMat);
        gem.position.set(gx, charmY, 0);
        cg.add(wire, gem);
      });
    }

    // Stage 3 Kyoto Samurai Torii Gates & Grounded Bamboo Planters!
    if (isSamurai) {
      if (i % 3 === 0) {
        const torii = new THREE.Group();
        [-6.3, 6.3].forEach((tx) => {
          const post = new THREE.Mesh(toriiPillarGeo, toriiRedMat);
          post.position.set(tx, 3.1, 0);
          const base = new THREE.Mesh(
            new THREE.CylinderGeometry(0.38, 0.44, 0.52, 12),
            toriiCapMat
          );
          base.position.set(tx, 0.26, 0);
          const collar = new THREE.Mesh(
            new THREE.CylinderGeometry(0.32, 0.32, 0.14, 12),
            stage3GoldTrimMat
          );
          collar.position.set(tx, 5.2, 0);
          torii.add(post, base, collar);
        });
        const topBeam = new THREE.Mesh(toriiBeamGeo, toriiRedMat);
        topBeam.position.set(0, 5.9, 0);
        const capBeam = new THREE.Mesh(toriiBeamGeo, toriiCapMat);
        capBeam.scale.set(1.04, 0.36, 1.08);
        capBeam.position.set(0, 6.22, 0);
        const nukiBeam = new THREE.Mesh(toriiNukiGeo, toriiRedMat);
        nukiBeam.position.set(0, 5.05, 0);
        const tablet = new THREE.Mesh(
          createRoundedRectGeo(1.05, 0.85, 0.18, 0.04, 0.02),
          toriiCapMat
        );
        tablet.position.set(0, 5.45, 0.26);
        const tabletTrim = new THREE.Mesh(
          new THREE.BoxGeometry(0.84, 0.64, 0.04),
          stage3GoldTrimMat
        );
        tabletTrim.position.set(0, 5.45, 0.36);
        torii.add(topBeam, capBeam, nukiBeam, tablet, tabletTrim);
        cg.add(torii);
      }

      if (zone.id === 'escalators' || zone.id === 'long_corridor' || zone.id === 'entrance') {
        [-7.2, 7.2].forEach((bx) => {
          const planterCurb = new THREE.Mesh(
            createRoundedRectGeo(1.1, 0.44, 10.6, 0.05, 0.02),
            stage1MullionMat
          );
          planterCurb.position.set(bx, 0.22, 0);
          cg.add(planterCurb);
          [-4.2, 0, 4.2].forEach((bz, bIdx) => {
            const sx = bx + (bIdx % 2 === 0 ? 0.22 : -0.22);
            const stalk = new THREE.Mesh(bambooSegGeo, bambooMat);
            stalk.position.set(sx, 3.3, bz);
            stalk.rotation.z = (bIdx % 2 === 0 ? 1 : -1) * 0.035;
            const ring1 = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 8), bambooNodeMat);
            ring1.position.set(sx, 1.8, bz);
            const ring2 = ring1.clone();
            ring2.position.set(sx, 3.6, bz);
            const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.58, 8, 6), bambooLeafMat);
            canopy.scale.set(1.15, 0.65, 1.15);
            canopy.position.set(sx, 6.2, bz);
            cg.add(stalk, ring1, ring2, canopy);
          });
        });
      }
    }

    if (isDrunk && i % 2 === 1) {
      // Osaka Dotonbori Neon Chochin hung from overhead steel cross-gantries above both open platform edges!
      const gantryBeam = new THREE.Mesh(
        new THREE.BoxGeometry(11.6, 0.14, 0.18),
        stage1IBeamMat
      );
      gantryBeam.position.set(0, ceilH - 0.65, 0);
      cg.add(gantryBeam);
      [-5.1, 5.1].forEach((lx) => {
        const wireLen = Math.max(0.4, ceilH - 0.65 - 4.35);
        const wire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.02, 0.02, wireLen, 6),
          steelMat
        );
        wire.position.set(lx, 4.35 + wireLen * 0.5, 0);
        const lantern = new THREE.Mesh(chochinGeo, lanternMat);
        lantern.position.set(lx, 4.35, 0);
        const capTop = new THREE.Mesh(lanternCapGeo, pillarRingMat);
        capTop.position.set(lx, 4.76, 0);
        const capBot = new THREE.Mesh(lanternCapGeo, pillarRingMat);
        capBot.position.set(lx, 3.94, 0);
        cg.add(wire, lantern, capTop, capBot);
      });
    }

    const addTicketGateBank = (cgGroup: THREE.Group, zLocal = 0) => {
      const bankWorldZ = cgGroup.position.z + zLocal;
      const bankGroundY = getGroundY(bankWorldZ);
      const [closedLane1, closedLane2] = pickTwoDistinctLanes(i * 2, i * 2 + 3);
      [-5.5, -3.3, -1.1, 1.1, 3.3, 5.5].forEach((gx) => {
        const chassisGroup = new THREE.Group();
        chassisGroup.position.set(gx, bankGroundY, zLocal);
        const chassis = new THREE.Mesh(gateChassisGeo, gateBodyMat);
        chassisGroup.add(chassis);

        const readerHead = new THREE.Group();
        readerHead.position.set(0, 0.96, 0.62);
        const reader = new THREE.Mesh(
          createRoundedRectGeo(0.22, 0.06, 0.34, 0.04, 0.01),
          icReaderMat
        );
        reader.rotation.x = 0.28;
        const led = new THREE.Mesh(
          createRoundedRectGeo(0.2, 0.14, 0.06, 0.03, 0.01),
          greenLedMat
        );
        led.position.set(0, -0.24, 0.45);
        readerHead.add(reader, led);
        chassisGroup.add(readerHead);
        cgGroup.add(chassisGroup);
        markDynamicTree(chassisGroup);
        destructibleGatePosts.push({
          worldX: gx,
          worldY: bankGroundY,
          worldZ: bankWorldZ,
          chassisGroup,
          readerHead,
          readerBasePos: readerHead.position.clone(),
          smashed: false,
          bentZ: 0,
          bentX: 0,
          readerVel: new THREE.Vector3(),
          readerSpin: new THREE.Vector3(),
        });
      });
      for (let l = 0; l < 5; l++) {
        const lx = LANE_XS[l];
        if (l === closedLane1 || l === closedLane2) {
          const flap = new THREE.Mesh(gateFlapGeo, gateFlapMat);
          flap.position.set(lx, bankGroundY + 0.44, zLocal);
          cgGroup.add(flap);
          const obsId = `gate-flap-${i}-${l}-${Math.round(zLocal)}`;
          markDynamicTree(flap);
          destructibleFlaps.set(obsId, {
            obsId,
            worldX: lx,
            worldY: bankGroundY + 0.44,
            worldZ: bankWorldZ,
            flap,
            basePos: flap.position.clone(),
            smashed: false,
            vel: new THREE.Vector3(),
            spin: new THREE.Vector3(),
          });
          obstacles.push({
            id: obsId,
            label: 'Closed Ticket Gate',
            lane: l,
            minX: lx - 0.76,
            maxX: lx + 0.76,
            minZ: bankWorldZ - 0.24,
            maxZ: bankWorldZ + 0.24,
            kind: 'jump',
          });
        } else {
          gateTriggers.push({ x: lx, z: bankWorldZ });
        }
      }
    };

    // Zone-specific sculpted architecture & obstacles (procedurally varied when DailyWorldOptions is provided)
    if (zone.id === 'entrance') {
      if (!isStage1 && !isOpenTrackChunk && !isOutdoorShibuya) {
        const showKiosk = rng ? rng() < 0.5 : i % 2 === 1;
        if (showKiosk) {
          const kiosk = new THREE.Mesh(
            createRoundedRectGeo(2.6, 2.7, 8.6, 0.15, 0.05),
            new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.32, metalness: 0.2 })
          );
          kiosk.position.set(-8.2, chunkGroundY + 1.35, 0);
          const awning = new THREE.Mesh(awningGeo, awningGreenMat);
          awning.position.set(-7.1, chunkGroundY + 2.55, 0);
          awning.rotation.z = Math.PI;
          const sign = new THREE.Mesh(
            createRoundedRectGeo(0.28, 0.96, 8.6, 0.08, 0.02),
            new THREE.MeshStandardMaterial({
              map: textures.kioskSign,
              emissive: 0x16a34a,
              emissiveMap: textures.kioskSign,
              emissiveIntensity: 0.42,
            })
          );
          sign.position.set(-6.88, chunkGroundY + 3.05, 0);
          cg.add(kiosk, awning, sign);
        } else {
          [-2.2, 2.2].forEach((vz, idx) => {
            const tex = idx === 0 ? textures.vendingBlue : textures.vendingRed;
            const vm = new THREE.Mesh(
              createRoundedRectGeo(1.12, 2.22, 1.32, 0.08, 0.03),
              new THREE.MeshPhysicalMaterial({
                map: tex,
                emissive: 0xffffff,
                emissiveMap: tex,
                emissiveIntensity: 0.32,
                roughness: 0.14,
                clearcoat: 0.85,
              })
            );
            vm.position.set(7.4, chunkGroundY + 1.11, vz);
            cg.add(vm);
          });
        }
      }
      if (i === 1) addOverheadSignGantry(cg, 0, true, zone.id);
      if (i >= 3) {
        const [laneA, laneB] = pickTwoDistinctLanes(i, i + 2);
        addJumpBench(cg, laneA, -2, `ent-bench-${i}`, 'Entrance Bench');
        if (!isOutdoorShibuya) addFullPillar(cg, laneB, 4, `ent-pil-${i}`);
      }
    } else if (zone.id === 'ticket_gates') {
      if (zoneStep % 2 === 0 && !isOutdoorShibuya) {
        addTicketGateBank(cg, 0);
      } else if (zoneStep === 1 || zoneStep === 3) {
        addSlideGantry(cg, randInt(5, i + 1), 0, `gate-slide-${i}`, 'Transfer Overhead Sign');
      }
    } else if (zone.id === 'shopping_corridor') {
      if (isGaijin && zoneStep % 2 === 1) {
          addOverheadSignGantry(cg, -1.5, true, zone.id);
        }
        if (isOpenTrackChunk) {
          if (zoneStep % 2 === 0) addOverheadSignGantry(cg, -1, false);
          [-5.1, 5.1].forEach((sx, sideIdx) => {
            const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.5, 5.4), stage1MullionMat);
            boardFrame.position.set(sx + (sx > 0 ? 0.12 : -0.12), chunkGroundY + 5.15, 0);
            const neonBoard = new THREE.Mesh(
              new THREE.PlaneGeometry(5.2, 1.35),
              sideIdx === 0 ? ramenSignMat : bentoSignMat
            );
            neonBoard.position.set(sx, chunkGroundY + 5.15, 0);
            neonBoard.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
            cg.add(boardFrame, neonBoard);
          });
        } else if (!isStage1) {
          const shopSides = (isKawaii || isSamurai) ? [-7.5] : [-7.5, 7.5];
          shopSides.forEach((sx) => {
            const sideIdx = sx < 0 ? 0 : 1;
            const shop = new THREE.Mesh(
              createRoundedRectGeo(2.8, 3.1, 10, 0.16, 0.04),
              new THREE.MeshStandardMaterial({
                color: isKawaii
                  ? (sideIdx === 0 ? 0x261042 : 0x16193b)
                  : isSamurai
                    ? (sideIdx === 0 ? 0x24120c : 0x1a1e16)
                    : isShinjuku
                      ? (sideIdx === 0 ? 0x2e1065 : 0x172554)
                      : sideIdx === 0
                        ? 0x271911
                        : 0x1e293b,
                roughness: 0.42,
                metalness: 0.22,
              })
            );
            shop.position.set(sx, chunkGroundY + 1.55, 0);
            cg.add(shop);

            const awning = new THREE.Mesh(awningGeo, sideIdx === 0 ? awningRedMat : awningBlueMat);
            awning.position.set(sx > 0 ? 6.2 : -6.2, chunkGroundY + 2.35, 0);
            awning.rotation.z = sx > 0 ? Math.PI : Math.PI * 0.5;
            cg.add(awning);

            const signPanel = new THREE.Mesh(
              new THREE.PlaneGeometry(5.6, 1.45),
              sideIdx === 0 ? ramenSignMat : bentoSignMat
            );
            signPanel.position.set(sx > 0 ? 6.02 : -6.02, chunkGroundY + 2.95, 0);
            signPanel.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
            cg.add(signPanel);

            const counterStrip = new THREE.Mesh(
              createRoundedRectGeo(0.12, 0.22, 9.2, 0.04, 0.01),
              warnBannerMat
            );
            counterStrip.position.set(sx > 0 ? 6.05 : -6.05, chunkGroundY + 1.15, 0);
            cg.add(counterStrip);

            [-3.2, 0, 3.2].forEach((lz) => {
              const lx = sx > 0 ? 5.65 : -5.65;
              const lantern = new THREE.Mesh(chochinGeo, lanternMat);
              lantern.position.set(lx, chunkGroundY + 3.15, lz);
              const capTop = new THREE.Mesh(lanternCapGeo, pillarRingMat);
              capTop.position.set(lx, chunkGroundY + 3.56, lz);
              const capBot = new THREE.Mesh(lanternCapGeo, pillarRingMat);
              capBot.position.set(lx, chunkGroundY + 2.74, lz);
              cg.add(lantern, capTop, capBot);
            });
          });

          // Right-apron showcase vending machines for Stage 2 & Stage 3 glass vistas
          if ((isKawaii || isSamurai) && i % 2 === 1) {
            [-1.35, -2.78].forEach((vz, vIdx) => {
              const tex = vIdx === 0 ? textures.vendingBlue : textures.vendingRed;
              const vmShell = new THREE.Mesh(
                createRoundedRectGeo(1.04, 2.24, 1.3, 0.05, 0.02),
                stage1VendingCaseMat
              );
              vmShell.position.set(7.76, 1.12, vz);
              const vmFace = new THREE.Mesh(
                new THREE.PlaneGeometry(1.14, 2.04),
                new THREE.MeshStandardMaterial({
                  map: tex,
                  emissive: 0xffffff,
                  emissiveMap: tex,
                  emissiveIntensity: 0.56,
                  roughness: 0.08,
                })
              );
              vmFace.rotation.y = -Math.PI / 2;
              vmFace.position.set(7.2, 1.09, vz);
              cg.add(vmShell, vmFace);
            });
          }
        }
      if (isStage1 && zoneStep === 1) addOverheadSignGantry(cg, 0, true, zone.id);
      const [laneA, laneB] = pickTwoDistinctLanes(i + 2, i + 4);
      if (zoneStep === 2) addSlideGantry(cg, randInt(5, i), -2.5, `shop-slide-${i}`, 'Arcade Neon Banner');
      if (i % 2 === 1 && !isStaircaseShibuya) addJumpLuggageStack(cg, laneA, 3.0, `shop-lug-${i}`);
      if (i % 2 === 0 && !isStaircaseShibuya) addFullPillar(cg, laneB, -5.0, `shop-pil-${i}`);
    } else if (zone.id === 'concourse') {
      if (zoneStep % 2 === 0) addOverheadSignGantry(cg, 0, true, zone.id);
      if (isGaijin && (zoneStep === 0 || zoneStep === 2)) {
        // Subway concourse ticket gate banks right at the bottom of the Shibuya stairs!
        addTicketGateBank(cg, 3.5);
      }
      if (!isOpenTrackChunk && !isStage1 && !isKawaii && !isSamurai) {
        const bb = new THREE.Mesh(
          createRoundedRectGeo(0.42, 4.6, 2.45, 0.1, 0.03),
          new THREE.MeshStandardMaterial({
            map: textures.sakuraBillboard,
            emissive: 0xffffff,
            emissiveMap: textures.sakuraBillboard,
            emissiveIntensity: 0.45,
          })
        );
        bb.position.set(6.5, chunkGroundY + 2.3, 0);
        cg.add(bb);
      } else if (isKawaii && !isOpenTrackChunk) {
        // Place glowing Harajuku billboard on left concourse edge so right glass skyline stays open
        const bb = new THREE.Mesh(
          createRoundedRectGeo(0.36, 4.2, 2.3, 0.1, 0.03),
          new THREE.MeshStandardMaterial({
            map: textures.sakuraBillboard,
            emissive: 0xffffff,
            emissiveMap: textures.sakuraBillboard,
            emissiveIntensity: 0.52,
          })
        );
        bb.position.set(-7.3, chunkGroundY + 2.1, 0);
        cg.add(bb);
      }

      const [laneA, laneB] = pickTwoDistinctLanes(i, i + 2);
      if (i % 2 === 0 || isGaijin) addFullPillar(cg, laneA, -3.5, `conc-pil-${i}`);
      if (i % 2 === 1) addJumpBench(cg, laneB, 2.0, `conc-bench-${i}`, 'Concourse Bench');
      if (zoneStep === 2) addSlideGantry(cg, randInt(5, i + 3), 4.5, `conc-slide-${i}`, 'Low Signage');
    } else if (zone.id === 'escalators') {
      if (isGaijin && zoneStep % 2 === 0) {
        addOverheadSignGantry(cg, -2.5, true, zone.id);
      }
      const [boostLane1, boostLane2] = pickTwoDistinctLanes(i, i + 2);
      [boostLane1, boostLane2].forEach((bl) => {
        const bx = LANE_XS[bl];
        const strip = new THREE.Mesh(
          new THREE.PlaneGeometry(1.75, chunkLen - 1.5),
          escalatorMat
        );
        strip.rotation.x = -Math.PI / 2;
        strip.position.set(bx, chunkGroundY + 0.022, 0);
        cg.add(strip);
        animatedChevronStrips.push(strip);
        animatedChevronSet.add(strip);

        [-0.95, 0.95].forEach((rx) => {
          const rail = new THREE.Mesh(
            createRoundedRectGeo(0.1, 0.85, chunkLen - 2, 0.04, 0.01),
            steelMat
          );
          rail.position.set(bx + rx, chunkGroundY + 0.425, 0);
          cg.add(rail);
        });

        escalatorStrips.push({
          lane: bl,
          minZ: centerZ - (chunkLen - 1.5) * 0.5,
          maxZ: centerZ + (chunkLen - 1.5) * 0.5,
        });
      });

      if (i % 2 === 1) {
        const lugLane = (boostLane1 + 1) % 5;
        addJumpLuggageStack(cg, lugLane, 3.5, `esc-lug-${i}`);
      }
      if (isGaijin && i % 2 === 0 && Math.abs(centerZ - (-480)) > 14) {
        const pilLane = (boostLane2 + 1) % 5;
        addFullPillar(cg, pilLane, 2.5, `esc-pil-${i}`);
      }
    } else if (zone.id === 'long_corridor') {
      if (isGaijin && zoneStep % 2 === 0) {
        addOverheadSignGantry(cg, 0, true, zone.id);
      }
      const [laneA, laneB] = pickTwoDistinctLanes(i + 1, i + 3);
      if (zoneStep === 1) addSlideGantry(cg, randInt(5, i), -3.5, `corr-slide1-${i}`, 'Express Beam');
      if (i % 2 === 0) addJumpBench(cg, laneA, 0, `corr-jump-${i}`, 'Corridor Barrier');
      if (i % 2 === 1 || isGaijin) addFullPillar(cg, laneB, 3.5, `corr-pil-${i}`);
    } else if (zone.id === 'platform') {
      if (zoneStep === 0) addOverheadSignGantry(cg, 0, true, zone.id);
      if (i % 2 === 0 && centerZ > -(totalDistance - 12)) {
        addJumpLuggageStack(cg, randInt(4, i), 0, `plat-lug-${i}`);
      }
    }

    cg.updateMatrixWorld(true);
    cg.traverse((obj) => {
      if (!animatedChevronSet.has(obj) && !dynamicObjSet.has(obj)) {
        obj.matrixAutoUpdate = false;
      }
    });
    chunks.push({ centerZ, group: cg });
    group.add(cg);
  }

  // ---------------- DISTANT TOKYO TWILIGHT SKYLINE SILHOUETTES & STAGE 1-5 LANDMARKS ----------------
  const skylineTowerGeo = new THREE.BoxGeometry(6.0, 24, 8.0);
  const skylineMat = new THREE.MeshStandardMaterial({
    color: isKawaii || isShinjuku ? 0x0b071c : isSamurai ? 0x10080c : isStage1 ? 0x060b16 : 0x070d1a,
    roughness: 0.85,
    metalness: 0.25,
  });
  const skylineWindowMat = new THREE.MeshBasicMaterial({
    color: isKawaii || isShinjuku ? 0xf472b6 : isSamurai ? 0xf59e0b : isDrunk ? 0x38bdf8 : isGaijin ? 0x38bdf8 : 0xfbbf24,
    transparent: true,
    opacity: 0.68,
    fog: false,
  });
  const aviationBeaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444, fog: false });
  const skylineWindowGeo = new THREE.BoxGeometry(4.4, 0.24, 0.35);
  const skylineBeaconGeo = new THREE.SphereGeometry(0.18, 6, 6);
  const skylineDetailGroup = new THREE.Group();
  skylineDetailGroup.visible = initialQuality?.showSkylineWindows ?? true;
  group.add(skylineDetailGroup);
  const skylineCount = isShinjuku ? 28 : 26;
  for (let b = 0; b < skylineCount; b++) {
    const side = isStage1 || isKawaii || isSamurai ? 1 : b % 2 === 0 ? -1 : 1;
    const z = 10 - b * 22;
    if (isStage1) {
      // Leave a clean sightline window around z = -70..-96 for Tokyo Skytree silhouette
      const inSkytreeSightline = z < -62 && z > -94;
      const hScale = inSkytreeSightline ? 0.34 : 0.56 + ((b * 37) % 10) * 0.095;
      const wDepth = 8.4 + (b % 3) * 2.2;
      const tx = 25 + (b % 4) * 5.8;
      const tower = new THREE.Mesh(skylineTowerGeo, stage1TowerFacadeMat);
      tower.scale.set(1.05, hScale, wDepth / 8.0);
      tower.position.set(tx, hScale * 9.5 - 5, z);
      tower.updateMatrix();
      tower.matrixAutoUpdate = false;
      group.add(tower);

      // Stepped penthouse crown + distant secondary silhouette tower
      const crown = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 2.8, wDepth * 0.62),
        skylineMat
      );
      crown.position.set(tx, hScale * 21.5 - 3.6, z);
      crown.updateMatrix();
      crown.matrixAutoUpdate = false;
      group.add(crown);

      const redBeacon = new THREE.Mesh(skylineBeaconGeo, aviationBeaconMat);
      redBeacon.position.set(tx - 1.5, hScale * 21.5 - 1.9, z);
      redBeacon.updateMatrix();
      redBeacon.matrixAutoUpdate = false;
      skylineDetailGroup.add(redBeacon);

      if (b % 2 === 0 && !inSkytreeSightline) {
        const bgTower = new THREE.Mesh(skylineTowerGeo, skylineMat);
        const bgScale = 0.72 + ((b * 19) % 7) * 0.1;
        bgTower.scale.set(1.1, bgScale, 1.3);
        bgTower.position.set(42 + (b % 3) * 4.5, bgScale * 10 - 5, z - 8);
        bgTower.updateMatrix();
        bgTower.matrixAutoUpdate = false;
        group.add(bgTower);
      }
      continue;
    }

    const hScale = isKawaii || isSamurai
      ? 0.48 + ((b * 37) % 10) * 0.075
      : 0.65 + ((b * 37) % 10) * 0.1;
    const tower = new THREE.Mesh(skylineTowerGeo, skylineMat);
    tower.scale.set(1, hScale, 1);
    const tx = side * (isKawaii || isSamurai ? 26 + (b % 4) * 5.2 : 29 + (b % 3) * 4.5);
    tower.position.set(tx, hScale * 9 - 5, z);
    tower.updateMatrix();
    tower.matrixAutoUpdate = false;
    group.add(tower);

    const windowStrip = new THREE.Mesh(skylineWindowGeo, skylineWindowMat);
    windowStrip.position.set(tx - side * 2.5, hScale * 15.5 - 4.5, z);
    windowStrip.updateMatrix();
    windowStrip.matrixAutoUpdate = false;
    const windowStripB = new THREE.Mesh(skylineWindowGeo, skylineWindowMat);
    windowStripB.position.set(tx - side * 2.5, hScale * 11.2 - 4.5, z);
    windowStripB.updateMatrix();
    windowStripB.matrixAutoUpdate = false;
    const redBeacon = new THREE.Mesh(skylineBeaconGeo, aviationBeaconMat);
    redBeacon.position.set(tx, hScale * 20 - 4.5, z);
    redBeacon.updateMatrix();
    redBeacon.matrixAutoUpdate = false;
    skylineDetailGroup.add(windowStrip, windowStripB, redBeacon);
  }

  let stageSkyGroup: THREE.Group | null = null;
  if (isStage1) {
    stageSkyGroup = new THREE.Group();
    const sunsetPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(250, 78),
      new THREE.MeshBasicMaterial({ map: textures.stage1SunsetSky, fog: false })
    );
    sunsetPlane.rotation.y = -Math.PI / 2;
    sunsetPlane.position.set(62, 16, -65);
    stageSkyGroup.add(sunsetPlane);

    const horizonGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(230, 5.2),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.34, fog: false })
    );
    horizonGlow.rotation.y = -Math.PI / 2;
    horizonGlow.position.set(57, -1.2, -65);
    stageSkyGroup.add(horizonGlow);

    // Iconic Illuminated Tokyo Skytree on the Right Horizon (Detailed Lattice Rings + Lit Observation Decks)
    const skytree = new THREE.Group();
    skytree.position.set(46, -4.2, -104);
    const treeSteelMat = new THREE.MeshBasicMaterial({ color: 0x162447, fog: false });
    const treeCyanGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, fog: false });
    const treeDeckGlowMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, fog: false });

    const lowerShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 3.05, 19.5, 6), treeSteelMat);
    lowerShaft.position.y = 9.75;
    const midSpineGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 1.85, 19.2, 6), treeCyanGlowMat);
    midSpineGlow.position.y = 9.8;
    const temboDeck = new THREE.Mesh(new THREE.CylinderGeometry(2.62, 2.34, 1.65, 16), treeDeckGlowMat);
    temboDeck.position.y = 20.1;
    const temboBand = new THREE.Mesh(new THREE.CylinderGeometry(2.68, 2.68, 0.36, 16), treeSteelMat);
    temboBand.position.y = 20.1;
    const upperShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.05, 7.6, 12), treeCyanGlowMat);
    upperShaft.position.y = 24.4;
    const temboGalleria = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.4, 1.05, 16), treeDeckGlowMat);
    temboGalleria.position.y = 28.4;
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.46, 9.8, 8), treeDeckGlowMat);
    spire.position.y = 33.7;
    const topBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), aviationBeaconMat);
    topBeacon.position.y = 38.8;
    skytree.add(lowerShaft, midSpineGlow, temboDeck, temboBand, upperShaft, temboGalleria, spire, topBeacon);
    [6, 11, 15.5].forEach((ry) => {
      const rScale = 1 - ry / 28;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.6 * rScale, 0.14, 6, 12),
        treeCyanGlowMat
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = ry;
      skytree.add(ring);
    });
    stageSkyGroup.add(skytree);
    group.add(stageSkyGroup);
  } else if (isKawaii) {
    // Stage 2: Harajuku-Shinjuku Twilight Backdrop + Illuminated Tokyo Tower & Cocoon Tower
    stageSkyGroup = new THREE.Group();
    const skyPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(250, 74),
      new THREE.MeshBasicMaterial({ map: textures.stage2ShinjukuSky, fog: false })
    );
    skyPlane.rotation.y = -Math.PI / 2;
    skyPlane.position.set(62, 16, -65);
    const horizonGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(230, 4.2),
      new THREE.MeshBasicMaterial({ color: 0xec4899, transparent: true, opacity: 0.25, fog: false })
    );
    horizonGlow.rotation.y = -Math.PI / 2;
    horizonGlow.position.set(57, -1.6, -65);
    stageSkyGroup.add(skyPlane, horizonGlow);

    // Tokyo Tower silhouette on right horizon
    const tokyoTower = new THREE.Group();
    tokyoTower.position.set(45, -4.5, -80);
    const ttOrangeMat = new THREE.MeshBasicMaterial({ color: 0xf97316, fog: false });
    const ttWhiteMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7, fog: false });
    const ttLower = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 4.2, 14.5, 4), ttOrangeMat);
    ttLower.position.y = 7.25;
    const ttDeckA = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.4, 3.8), ttWhiteMat);
    ttDeckA.position.y = 14.8;
    const ttMid = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.5, 9.5, 4), ttOrangeMat);
    ttMid.position.y = 20.1;
    const ttDeckB = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.0, 2.3), ttWhiteMat);
    ttDeckB.position.y = 25.1;
    const ttSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.55, 8.2, 8), ttWhiteMat);
    ttSpire.position.y = 29.7;
    const ttBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), aviationBeaconMat);
    ttBeacon.position.y = 34.0;
    tokyoTower.add(ttLower, ttDeckA, ttMid, ttDeckB, ttSpire, ttBeacon);
    stageSkyGroup.add(tokyoTower);
    group.add(stageSkyGroup);
  } else if (isSamurai) {
    // Stage 3: Kyoto Dusk Sky Backdrop + Distant Ridge + Illuminated 5-Story Kyoto Pagoda (Gojunoto)
    stageSkyGroup = new THREE.Group();
    const skyPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(250, 74),
      new THREE.MeshBasicMaterial({ map: textures.stage3KyotoSky, fog: false })
    );
    skyPlane.rotation.y = -Math.PI / 2;
    skyPlane.position.set(62, 16, -65);
    const horizonGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(230, 4.2),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.24, fog: false })
    );
    horizonGlow.rotation.y = -Math.PI / 2;
    horizonGlow.position.set(57, -1.6, -65);
    stageSkyGroup.add(skyPlane, horizonGlow);

    const pagoda = new THREE.Group();
    pagoda.position.set(44, -4.5, -80);
    const pagBodyMat = new THREE.MeshBasicMaterial({ color: 0x450a0a, fog: false });
    const pagGoldMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, fog: false });
    const pagRoofMat = new THREE.MeshBasicMaterial({ color: 0x090d16, fog: false });
    for (let tier = 0; tier < 5; tier++) {
      const scale = 1 - tier * 0.11;
      const tierY = 3.2 + tier * 4.2;
      const core = new THREE.Mesh(new THREE.BoxGeometry(5.2 * scale, 2.8, 5.2 * scale), pagBodyMat);
      core.position.y = tierY;
      const glowRing = new THREE.Mesh(new THREE.BoxGeometry(5.35 * scale, 0.42, 5.35 * scale), pagGoldMat);
      glowRing.position.y = tierY + 0.55;
      const eaves = new THREE.Mesh(new THREE.ConeGeometry(5.6 * scale, 1.5, 4), pagRoofMat);
      eaves.rotation.y = Math.PI / 4;
      eaves.position.y = tierY + 1.9;
      pagoda.add(core, glowRing, eaves);
    }
    const sorin = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.35, 7.5, 8), pagGoldMat);
    sorin.position.y = 27.2;
    pagoda.add(sorin);
    stageSkyGroup.add(pagoda);
    group.add(stageSkyGroup);
  } else if (isDrunk) {
    // Stage 4: Midnight Osaka Dotonbori Canal Sky + Illuminated Tsutenkaku Tower
    stageSkyGroup = new THREE.Group();
    [-62, 62].forEach((sx) => {
      const skyPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(250, 74),
        new THREE.MeshBasicMaterial({ map: textures.stage4OsakaSky, fog: false })
      );
      skyPlane.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      skyPlane.position.set(sx, 16, -65);
      stageSkyGroup!.add(skyPlane);
    });
    const tsutenkaku = new THREE.Group();
    tsutenkaku.position.set(44, -4.5, -82);
    const tsCyanMat = new THREE.MeshBasicMaterial({ color: 0x06b6d4, fog: false });
    const tsGoldMat = new THREE.MeshBasicMaterial({ color: 0xf97316, fog: false });
    const tsShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.8, 22, 4), tsCyanMat);
    tsShaft.position.y = 11;
    const tsDeck = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.2, 2.4, 8), tsGoldMat);
    tsDeck.position.y = 22.8;
    const tsSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.45, 7.2, 8), tsGoldMat);
    tsSpire.position.y = 27.6;
    tsutenkaku.add(tsShaft, tsDeck, tsSpire);
    stageSkyGroup.add(tsutenkaku);
    group.add(stageSkyGroup);
  } else if (isGaijin) {
    // Stage 5: Electric Shibuya Night Sky Backdrop behind Scramble Skyscrapers
    stageSkyGroup = new THREE.Group();
    const frontSky = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 82),
      new THREE.MeshBasicMaterial({ map: textures.stage5ShibuyaSky, fog: false })
    );
    frontSky.position.set(0, 22, -135);
    [-62, 62].forEach((sx) => {
      const sideSky = new THREE.Mesh(
        new THREE.PlaneGeometry(250, 74),
        new THREE.MeshBasicMaterial({ map: textures.stage5ShibuyaSky, fog: false })
      );
      sideSky.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      sideSky.position.set(sx, 18, -65);
      stageSkyGroup!.add(sideSky);
    });
    stageSkyGroup.add(frontSky);
    group.add(stageSkyGroup);
  }

  // ---------------- TERMINAL PLATFORM & FINALE EXPRESS TRAIN ----------------
  const platformY = isGaijin ? -8.5 : 0;
  const platformGroup = new THREE.Group();
  platformGroup.position.y = platformY;
  const trackBedZ = -(totalDistance - 15);
  const trackBed = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 105),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.92 })
  );
  trackBed.rotation.x = -Math.PI / 2;
  trackBed.position.set(11.5, -1.0, trackBedZ);
  platformGroup.add(trackBed);

  [8.4, 10.1].forEach((rx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 105), steelMat);
    rail.position.set(rx, -0.92, trackBedZ);
    platformGroup.add(rail);
  });

  const finishBannerMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0xec4899 : isSamurai ? 0xd97706 : isDrunk ? 0xea580c : isGaijin ? 0x84cc16 : isShinjuku ? 0xe11d48 : 0x16a34a,
    emissive: isKawaii ? 0xf472b6 : isSamurai ? 0xf59e0b : isDrunk ? 0xf97316 : isGaijin ? 0xa3e635 : isShinjuku ? 0xf43f5e : 0x22c55e,
    emissiveIntensity: 0.72,
  });
  const finishArch = new THREE.Mesh(
    createRoundedRectGeo(12.2, 0.9, 0.45, 0.14, 0.04),
    finishBannerMat
  );
  finishArch.position.set(0, 4.4, -totalDistance);
  platformGroup.add(finishArch);

  const trainGroup = new THREE.Group();
  const trainStartZ = -totalDistance;
  trainGroup.position.set(8.92, -0.82, trainStartZ);

  const trainCarMat = new THREE.MeshPhysicalMaterial({
    map: isKawaii
      ? textures.kawaiiExpressBody
      : isSamurai
        ? textures.samuraiTrainBody
        : isDrunk
          ? textures.osakaTrainBody
          : isGaijin
            ? textures.yamanoteTrainBody
            : isShinjuku
              ? textures.romancecarBody
              : textures.shinkansenBody,
    normalMap: textures.metalNormal,
    normalScale: new THREE.Vector2(0.25, 0.25),
    roughness: 0.14,
    metalness: 0.4,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const trainWhiteMat = new THREE.MeshPhysicalMaterial({
    color: isKawaii ? 0xf472b6 : isSamurai ? 0x1c1917 : isDrunk ? 0x0f172a : isGaijin ? 0xcbd5e1 : isShinjuku ? 0xbe123c : 0xf8fafc,
    roughness: 0.12,
    metalness: 0.35,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  const coachGeo = createShinkansenCoachGeo(13.5);
  const splitCoachGeo = createShinkansenCoachGeo(5.45);
  for (let c = -1; c <= 1; c++) {
    if (c === 0) {
      // Split center coach around a spacious recessed boarding vestibule (z = -1.25..+1.25)
      const frontHalf = new THREE.Mesh(splitCoachGeo, trainCarMat);
      frontHalf.position.set(0, 0, -4.05);
      frontHalf.castShadow = true;
      const rearHalf = new THREE.Mesh(splitCoachGeo, trainCarMat);
      rearHalf.position.set(0, 0, 4.05);
      rearHalf.castShadow = true;
      trainGroup.add(frontHalf, rearHalf);

      const cabinFloorMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.65,
      });
      const cabinWallMat = new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xfde68a,
        emissiveIntensity: 0.48,
        roughness: 0.5,
      });
      const cabinRoofMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.35,
      });

      const vestFloor = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.22, 2.7), cabinFloorMat);
      vestFloor.position.set(-0.1, 0.71, 0);
      const vestRoof = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.28, 2.7), cabinRoofMat);
      vestRoof.position.set(-0.1, 3.68, 0);
      const vestBackWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.88, 2.7), cabinWallMat);
      vestBackWall.position.set(1.12, 2.24, 0);
      const vestLight = new THREE.Mesh(
        new THREE.PlaneGeometry(2.05, 2.05),
        new THREE.MeshBasicMaterial({ color: 0xfef9c3, side: THREE.DoubleSide })
      );
      vestLight.rotation.x = Math.PI / 2;
      vestLight.position.set(-0.15, 3.52, 0);

      [-1.24, 1.24].forEach((jz) => {
        const jamb = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.86, 0.14), cabinWallMat);
        jamb.position.set(-0.22, 2.24, jz);
        trainGroup.add(jamb);
      });

      trainGroup.add(vestFloor, vestRoof, vestBackWall, vestLight);
    } else {
      const coach = new THREE.Mesh(coachGeo, trainCarMat);
      coach.position.set(0, 0, c * 14.1);
      coach.castShadow = true;
      trainGroup.add(coach);
    }
  }

  const noseGeo = createShinkansenNoseGeo();
  const nose = new THREE.Mesh(noseGeo, trainWhiteMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 1.78, -23.45);
  trainGroup.add(nose);

  const rearNose = nose.clone();
  rearNose.rotation.x = Math.PI / 2;
  rearNose.position.set(0, 1.78, 23.45);
  trainGroup.add(rearNose);

  // Twin glowing bullet-train headlights on front nose
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef08a,
    emissiveIntensity: 1.75,
  });
  [-0.66, 0.66].forEach((hx) => {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), headlightMat);
    hl.position.set(hx, 1.5, -24.75);
    trainGroup.add(hl);
  });

  // Level boarding ramp/bridge between platform edge and train vestibule
  const boardingBridge = new THREE.Mesh(
    new THREE.BoxGeometry(2.45, 0.14, 2.75),
    steelMat
  );
  boardingBridge.position.set(6.35, -0.05, trainStartZ);
  const boardingTrim = new THREE.Mesh(
    new THREE.BoxGeometry(2.47, 0.04, 0.16),
    warnBannerMat
  );
  boardingTrim.position.set(6.35, 0.03, trainStartZ + 1.32);
  const boardingTrimBack = boardingTrim.clone();
  boardingTrimBack.position.z = trainStartZ - 1.32;
  platformGroup.add(boardingBridge, boardingTrim, boardingTrimBack);

  const doorPanelMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0xdb2777 : isSamurai ? 0x7f1d1d : isDrunk ? 0xea580c : isGaijin ? 0x65a30d : isShinjuku ? 0x881337 : 0x1e3a8a,
    roughness: 0.18,
    metalness: 0.55,
  });
  const doorWindowMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0xbae6fd,
    emissiveIntensity: 0.35,
    roughness: 0.1,
    metalness: 0.2,
  });
  const makeTrainDoor = () => {
    const dGroup = new THREE.Group();
    const panel = new THREE.Mesh(createRoundedRectGeo(0.08, 2.56, 1.08, 0.03, 0.01), doorPanelMat);
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.94, 0.62), doorWindowMat);
    win.position.y = 0.42;
    dGroup.add(panel, win);
    return dGroup;
  };
  const doorLeft = makeTrainDoor();
  const doorRight = makeTrainDoor();
  doorLeft.position.set(-1.74, 2.14, -1.35);
  doorRight.position.set(-1.74, 2.14, 1.35);
  trainGroup.add(doorLeft, doorRight);

  platformGroup.add(trainGroup);
  group.add(platformGroup);

  // Dedicated Oncoming Express Train for Stage 4 & Stage 5 Open-Track Fall Hazards
  const hazardTrainGroup = new THREE.Group();
  hazardTrainGroup.visible = false;
  if (isDrunk || isGaijin) {
    const hCoach = new THREE.Mesh(coachGeo, trainCarMat);
    const hNose = new THREE.Mesh(noseGeo, trainWhiteMat);
    hNose.rotation.x = Math.PI / 2;
    hNose.position.set(0, 1.78, 9.3);
    [-0.66, 0.66].forEach((hx) => {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), headlightMat);
      hl.position.set(hx, 1.5, 10.75);
      hazardTrainGroup.add(hl);
    });
    hazardTrainGroup.add(hCoach, hNose);
    hazardTrainGroup.position.set(8.2, platformY - 0.82, 0);
    group.add(hazardTrainGroup);
  }

  // ---------------- STAGE 5 UNDERGROUND YAMANOTE CROSSINGS ----------------
  interface YamanoteCrossing {
    z: number;
    y: number;
    trainX: number;
    speed: number;
    dir: number;
    trainGroup: THREE.Group;
    redLights: THREE.Mesh[];
  }
  const yamanoteCrossings: YamanoteCrossing[] = [];
  if (isGaijin) {
    const crossingZList = [-365, -480, -590];
    const crossPostMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
    const crossStripeMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.5 });
    const crossY = -8.5;

    crossingZList.forEach((cz, idx) => {
      const cWrap = new THREE.Group();
      cWrap.position.set(0, crossY, cz);

      // Embedded cross-corridor steel rails & caution strips
      const bed = new THREE.Mesh(
        new THREE.PlaneGeometry(34, 3.6),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 })
      );
      bed.rotation.x = -Math.PI / 2;
      bed.position.y = 0.02;
      cWrap.add(bed);

      [-0.9, 0.9].forEach((rz) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(34, 0.09, 0.14), steelMat);
        rail.position.set(0, 0.05, rz);
        cWrap.add(rail);
      });
      [-1.75, 1.75].forEach((bz) => {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.03, 0.24), warnBannerMat);
        stripe.position.set(0, 0.025, bz);
        cWrap.add(stripe);
      });

      // Fumikiri crossing posts, striped barrier arms & blinking red lights
      const redLights: THREE.Mesh[] = [];
      [-5.9, 5.9].forEach((px) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.2, 10), crossPostMat);
        post.position.set(px, 1.6, 1.9);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.6, 10), crossStripeMat);
        band.position.set(px, 1.6, 1.9);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 2.6), crossPostMat);
        arm.position.set(px, 2.35, 0.6);
        arm.rotation.x = -0.35;
        const light = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 10, 10),
          new THREE.MeshBasicMaterial({ color: 0xef4444 })
        );
        light.position.set(px, 2.85, 1.72);
        redLights.push(light);
        cWrap.add(post, band, arm, light);
      });

      // Sweeping 2-car Yamanote Express crossing train (runs across X) with headlights & glowing windows
      const trainGroupX = new THREE.Group();
      for (let c = -1; c <= 0; c++) {
        const car = new THREE.Mesh(coachGeo, trainCarMat);
        car.rotation.y = Math.PI / 2;
        car.position.set(c * 13.8 + 6.9, 0.05, 0);
        car.castShadow = true;
        const winGlow = new THREE.Mesh(
          new THREE.BoxGeometry(12.2, 0.85, 3.48),
          stage1CabinGlowMat
        );
        winGlow.position.set(c * 13.8 + 6.9, 2.35, 0);
        trainGroupX.add(car, winGlow);
      }
      const dir = idx % 2 === 0 ? 1 : -1;
      const headX = dir > 0 ? 13.6 : -13.6;
      [-0.65, 0.65].forEach((hz) => {
        const hl = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), headlightMat);
        hl.position.set(headX, 1.6, hz);
        trainGroupX.add(hl);
      });
      const startX = dir > 0 ? -24 : 24;
      trainGroupX.position.set(startX, 0, 0);
      cWrap.add(trainGroupX);
      group.add(cWrap);

      yamanoteCrossings.push({
        z: cz,
        y: crossY,
        trainX: startX,
        speed: 19 + idx * 2.5,
        dir,
        trainGroup: trainGroupX,
        redLights,
      });
    });
  }

  // ---------------- DYNAMIC PASSING TOKYO EXPRESS TRAINS & BLURRED LIGHTS ----------------
  interface PassingTrain {
    mesh: THREE.Group;
    x: number;
    relZ: number;
    speed: number;
    wrapRange: number;
  }

  const passingTrains: PassingTrain[] = [];
  const trainHullGeo = createShinkansenCoachGeo(32);
  const trainHullMat = new THREE.MeshPhysicalMaterial({
    map: textures.blurredTrainSide,
    emissive: 0xffffff,
    emissiveMap: textures.blurredTrainSide,
    emissiveIntensity: 0.62,
    roughness: 0.15,
    clearcoat: 0.85,
  });
  const headStreakMat = new THREE.MeshBasicMaterial({
    map: textures.lightStreak,
    color: 0xfef08a,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const tailStreakMat = new THREE.MeshBasicMaterial({
    map: textures.lightStreak,
    color: 0xf43f5e,
    transparent: true,
    opacity: 0.84,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const cabinHaloMat = new THREE.MeshBasicMaterial({
    map: textures.lightStreak,
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const buildPassingExpress = (
    x: number,
    initialRelZ: number,
    speed: number,
    stripeTint: number
  ) => {
    const tGroup = new THREE.Group();
    const hull = new THREE.Mesh(trainHullGeo, trainHullMat);
    hull.position.y = 1.15;
    tGroup.add(hull);

    const sideHalo = new THREE.Mesh(new THREE.PlaneGeometry(36, 2.2), cabinHaloMat.clone());
    (sideHalo.material as THREE.MeshBasicMaterial).color.setHex(stripeTint);
    sideHalo.rotation.y = x > 0 ? -Math.PI / 2 : Math.PI / 2;
    sideHalo.position.set(x > 0 ? -1.48 : 1.48, 2.6, 0);
    tGroup.add(sideHalo);

    const leadZ = speed > 0 ? 18 : -18;
    const trailZ = -leadZ;
    [-0.75, 0.75].forEach((lx) => {
      const hBeam = new THREE.Mesh(new THREE.PlaneGeometry(15, 1.15), headStreakMat);
      hBeam.rotation.y = Math.PI / 2;
      hBeam.position.set(lx, 1.75, leadZ);
      tGroup.add(hBeam);

      const tBeam = new THREE.Mesh(new THREE.PlaneGeometry(17, 1.15), tailStreakMat);
      tBeam.rotation.y = Math.PI / 2;
      tBeam.position.set(lx, 2.1, trailZ);
      tGroup.add(tBeam);
    });

    tGroup.position.set(x, 0, initialRelZ);
    group.add(tGroup);
    passingTrains.push({
      mesh: tGroup,
      x,
      relZ: initialRelZ,
      speed,
      wrapRange: 95,
    });
  };

  if (!isStage1) {
    buildPassingExpress(13.8, -55, 36, 0x4ade80);
    buildPassingExpress(16.6, -15, -24, 0x38bdf8);
    buildPassingExpress(-13.8, -80, 42, 0xfb923c);
    buildPassingExpress(-16.6, -25, -28, 0xf472b6);
  }

  interface AmbientLightStreak {
    mesh: THREE.Mesh;
    x: number;
    y: number;
    relZ: number;
    speed: number;
  }
  const ambientStreaks: AmbientLightStreak[] = [];
  if (!isStage1) {
    const streakColors = [0x38bdf8, 0xfde047, 0x4ade80, 0xfb7185];
    for (let s = 0; s < 14; s++) {
      const side = s % 2 === 0 ? 1 : -1;
      const mat = new THREE.MeshBasicMaterial({
        map: textures.lightStreak,
        color: streakColors[s % streakColors.length],
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(9 + (s % 4) * 3, 0.45), mat);
      m.rotation.y = Math.PI / 2;
      const sx = side * (12.4 + (s % 3) * 1.4);
      const sy = 1.6 + (s % 5) * 0.75;
      const relZ = -110 + s * 14;
      m.position.set(sx, sy, relZ);
      m.visible = showAmbientStreaks;
      group.add(m);
      ambientStreaks.push({
        mesh: m,
        x: sx,
        y: sy,
        relZ,
        speed: 32 + (s % 5) * 9,
      });
    }
  }

  return {
    group,
    totalDistance,
    obstacles,
    gateTriggers,
    escalatorStrips,
    openEdgeRanges,
    sakePickupSpots,
    getGroundY,
    getGroundSlope,
    getCeilingHeight: isGaijin
      ? (z: number) => {
          const dist = Math.max(0, -z);
          if (dist < 175) return null;
          const zone = getZoneAtDistance(dist);
          return getGroundY(z) + getChunkCeilH(zone.id) - 0.14;
        }
      : undefined,
    processPropMotion: (
      playerPos: THREE.Vector3,
      prevZ: number,
      playerVy: number,
      canSmashGatePosts: boolean,
      isHeavyMode: boolean
    ) => {
      const events: PropDestructionEvent[] = [];
      const minZ = Math.min(prevZ, playerPos.z) - 0.55;
      const maxZ = Math.max(prevZ, playerPos.z) + 0.55;
      const playerHeadY = playerPos.y + 1.88;
      const playerMinY = playerPos.y;

      if (isGaijin) {
        // 1. Overhead Station Name Signs & Hanging Next-Train Arrival Boards
        for (const os of overheadSigns) {
          if (os.worldZ < minZ - 0.6 || os.worldZ > maxZ + 0.6) continue;
          if (worldElapsed - os.lastHitTime < 0.22) continue;

          if (os.boardPivot && !os.boardDetached && Math.abs(playerPos.x) < 2.35) {
            const bBot = os.ceilY - 3.55;
            const bTop = os.ceilY - 2.05;
            if (playerHeadY >= bBot && playerMinY <= bTop) {
              os.lastHitTime = worldElapsed;
              os.boardHits += 1;
              if (os.boardHits >= 1 && (isHeavyMode || playerVy > 3.5 || os.boardHits >= 2)) {
                os.boardDetached = true;
                os.boardFlyVel.set(
                  (playerPos.x >= 0 ? -1 : 1) * 2.5 + (Math.random() - 0.5) * 4,
                  4.8 + Math.max(0, playerVy * 0.25),
                  -14 - Math.random() * 5
                );
                os.boardFallSpin.set(-9.5, (Math.random() - 0.5) * 11, (Math.random() - 0.5) * 9);
              } else {
                os.boardVelX = -13.5;
                os.boardVelZ = (playerPos.x >= 0 ? 1 : -1) * 7.5;
                os.boardRestTilt = (playerPos.x >= 0 ? 1 : -1) * 0.42;
              }
              events.push({
                kind: 'departure_board',
                materialKind: 'metal',
                title: os.boardDetached ? 'TIMETABLE SMASHED!' : 'TRAINS DELAYED!!',
                subtitle: os.boardDetached ? 'NEXT TRAIN: CANCELLED!' : 'ARRIVAL BOARD WRECKED!',
                points: os.boardDetached ? 320 : 220,
                pos: { x: playerPos.x, y: bBot + 0.3, z: os.worldZ },
                electric: true,
              });
              continue;
            }
          }

          if (Math.abs(playerPos.x) < 6.0) {
            const sBot = os.ceilY - 2.25;
            const sTop = os.ceilY - 0.35;
            if (playerHeadY >= sBot && playerMinY <= sTop) {
              os.lastHitTime = worldElapsed;
              os.signHits += 1;
              os.signVelX = -11.5 - Math.max(0, playerVy * 0.4);
              os.signVelZ = (playerPos.x >= 0 ? 1 : -1) * 6.5;
              os.signRestTilt = (playerPos.x >= 0 ? 1 : -1) * Math.min(0.36, 0.18 * os.signHits);
              events.push({
                kind: 'overhead_sign',
                materialKind: 'metal',
                title: os.signHits > 1 ? 'SIGN TORN LOOSE!' : 'NEXT STOP: BROKEN!',
                subtitle: 'STATION NAME GANTRY BENT!',
                points: 260,
                pos: { x: playerPos.x, y: sBot + 0.4, z: os.worldZ },
                electric: true,
              });
            }
          }
        }

        // 2. Ceiling Fluorescent Light Banks
        for (const cl of ceilingLights) {
          if (cl.smashed) continue;
          if (cl.worldZ < minZ - 0.4 || cl.worldZ > maxZ + 0.4) continue;
          if (Math.abs(playerPos.x - cl.worldX) < 1.65 && playerHeadY >= cl.worldY - 0.55) {
            cl.smashed = true;
            cl.mesh.material = deadLightMat;
            cl.velX = -14.0;
            cl.velZ = (playerPos.x >= cl.worldX ? 1 : -1) * 9.5;
            cl.restTiltZ = (playerPos.x >= cl.worldX ? 1 : -1) * 0.56;
            events.push({
              kind: 'ceiling_light',
              materialKind: 'glass_spark',
              title: 'LIGHTS OUT!',
              subtitle: 'FLUORESCENT TUBE SHATTERED!',
              points: 180,
              pos: { x: cl.worldX, y: cl.worldY, z: cl.worldZ },
              electric: true,
            });
          }
        }

        // 3. Hanging Ad Banners & Overhead AC Vent Ducts
        for (const op of overheadProps) {
          if (op.smashed) continue;
          if (op.worldZ < minZ - 0.5 || op.worldZ > maxZ + 0.5) continue;
          if (
            Math.abs(playerPos.x - op.worldX) < op.halfWidth + 0.45 &&
            playerHeadY >= op.minY &&
            playerMinY <= op.maxY
          ) {
            op.smashed = true;
            op.velX = -12.0;
            op.velZ = (playerPos.x >= op.worldX ? 1 : -1) * 8.0;
            op.restTiltZ = (playerPos.x >= op.worldX ? 1 : -1) * 0.48;
            op.restTiltX = -0.35;
            events.push({
              kind: op.kind,
              materialKind: op.kind === 'ad_banner' ? 'plastic_red' : 'metal',
              title: op.kind === 'ad_banner' ? 'AD TORN DOWN!' : 'VENT BUSTED!',
              subtitle: op.kind === 'ad_banner' ? 'SHIBUYA BANNER WRECKED!' : 'STATION AC SMASHED!',
              points: op.kind === 'ad_banner' ? 160 : 200,
              pos: { x: op.worldX, y: op.minY + 0.3, z: op.worldZ },
              electric: op.kind === 'ceiling_vent',
            });
          }
        }

        // 4. Shibuya Subway Entrance Portal (158m–175m)
        if (subwayPortal && !subwayPortal.smashed) {
          if (subwayPortal.worldZ >= minZ - 0.8 && subwayPortal.worldZ <= maxZ + 0.8) {
            if (playerHeadY >= 5.35) {
              subwayPortal.smashed = true;
              subwayPortal.velX = -10.5;
              subwayPortal.restTiltX = -0.38;
              subwayPortal.rotZ = (playerPos.x >= 0 ? 1 : -1) * 0.16;
              events.push({
                kind: 'portal',
                materialKind: 'metal',
                title: 'PORTAL DENTED!',
                subtitle: 'SHIBUYA ENTRANCE CRACKED!',
                points: 300,
                pos: { x: playerPos.x, y: 5.8, z: subwayPortal.worldZ },
                electric: true,
              });
            }
          }
        }
      }

      // 5. Ticket Gate Stainless Steel Dividers & IC Card Readers (all stages when breaking force is active!)
      if (canSmashGatePosts) {
        for (const gp of destructibleGatePosts) {
          if (gp.smashed) continue;
          if (gp.worldZ < minZ - 0.85 || gp.worldZ > maxZ + 0.85) continue;
          const hitReach = isHeavyMode ? 1.25 : 0.82;
          if (
            Math.abs(playerPos.x - gp.worldX) < hitReach &&
            playerMinY < gp.worldY + 1.55
          ) {
            gp.smashed = true;
            const side = gp.worldX >= playerPos.x ? 1 : -1;
            gp.bentX = -0.38;
            gp.bentZ = side * 0.34;
            gp.readerVel.set(side * (4.5 + Math.random() * 3), 6.2 + Math.random() * 2, -13);
            gp.readerSpin.set(-10, side * 12, side * 9);
            events.push({
              kind: 'ticket_gate',
              materialKind: 'metal',
              title: 'GATE MACHINE SMASHED!',
              subtitle: 'IC READER OBLITERATED!',
              points: 280,
              pos: { x: gp.worldX, y: gp.worldY + 0.95, z: gp.worldZ },
              lateralBias: side,
              electric: true,
            });
          }
        }
      }

      return events;
    },
    smashPropObstacle: (obsId: string, playerPos: THREE.Vector3, impactForce: number) => {
      const fScale = THREE.MathUtils.clamp(0.85 + impactForce * 0.25, 0.9, 1.55);

      const pil = destructiblePillars.get(obsId);
      if (pil && !pil.smashed) {
        pil.smashed = true;
        pil.age = 0;
        const side = pil.worldX >= playerPos.x ? 1 : -1;
        pil.vel.set(side * (3.2 + Math.random() * 2.5) * fScale, 4.6 * fScale, -10.5 * fScale);
        pil.spin.set(-3.4 * fScale, side * 2.2, side * 1.8);
        return {
          kind: 'pillar',
          materialKind: 'concrete',
          title: impactForce >= 1.75 ? 'DEMOLITION TACKLE!' : 'PILLAR CRUMBLED!',
          subtitle: 'CONCRETE SHATTERED!',
          points: 350,
          pos: { x: pil.worldX, y: pil.worldY + 1.5, z: pil.worldZ },
          lateralBias: side,
          electric: false,
        };
      }

      const flap = destructibleFlaps.get(obsId);
      if (flap && !flap.smashed) {
        flap.smashed = true;
        const side = (Math.random() - 0.5) * 2;
        flap.vel.set(side * 4.5 * fScale, 7.2 * fScale, -16.5 * fScale);
        flap.spin.set(-14, side * 10, side * 12);
        return {
          kind: 'ticket_gate',
          materialKind: 'plastic_red',
          title: 'GATE SMASHED!',
          subtitle: 'NO TICKET NEEDED!',
          points: 250,
          pos: { x: flap.worldX, y: flap.worldY + 0.4, z: flap.worldZ },
          lateralBias: side,
          electric: true,
        };
      }

      const slide = destructibleSlides.get(obsId);
      if (slide && !slide.smashed) {
        slide.smashed = true;
        slide.leftPost.rotation.z = 0.52;
        slide.leftPost.rotation.x = -0.35;
        slide.rightPost.rotation.z = -0.52;
        slide.rightPost.rotation.x = -0.35;
        slide.barVel.set((Math.random() - 0.5) * 4, 6.8 * fScale, -15.5 * fScale);
        slide.barSpin.set(-12, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 8);
        return {
          kind: 'slide_gantry',
          materialKind: 'metal',
          title: 'BEAM SNAPPED!',
          subtitle: 'OVERHEAD BAR WRECKED!',
          points: 185,
          pos: { x: slide.worldX, y: slide.worldY + 1.6, z: slide.worldZ },
          electric: true,
        };
      }

      const bench = destructibleBenches.get(obsId);
      if (bench && !bench.smashed) {
        bench.smashed = true;
        const side = (Math.random() - 0.5) * 2;
        bench.seatVel.set(side * 3.8 * fScale, 6.8 * fScale, -14.0 * fScale);
        bench.seatSpin.set(-11, side * 8, side * 9);
        bench.legsVel.set(-side * 4.5 * fScale, 4.4 * fScale, -10.5 * fScale);
        bench.legsSpin.set(8, -side * 10, side * 7);
        return {
          kind: 'bench',
          materialKind: 'wood',
          title: 'BENCH SPLINTERED!',
          subtitle: 'WOODEN PLANKS SHATTERED!',
          points: 165,
          pos: { x: bench.worldX, y: bench.worldY + 0.55, z: bench.worldZ },
          lateralBias: side,
          electric: false,
        };
      }

      const lug = destructibleLuggage.get(obsId);
      if (lug && !lug.smashed) {
        lug.smashed = true;
        lug.vel1.set(-3.8 * fScale, 6.2 * fScale, -13.5 * fScale);
        lug.vel2.set(4.2 * fScale, 8.0 * fScale, -15.5 * fScale);
        lug.vel3.set((Math.random() - 0.5) * 5, 5.4 * fScale, -11.5 * fScale);
        lug.spin1.set(-9, 11, -7);
        lug.spin2.set(12, -13, 9);
        return {
          kind: 'luggage',
          materialKind: 'luggage',
          title: 'LUGGAGE OBLITERATED!',
          subtitle: 'SUITCASES FLYING!',
          points: 165,
          pos: { x: lug.worldX, y: lug.worldY + 0.55, z: lug.worldZ },
          electric: false,
        };
      }

      return null;
    },
    checkCrossingTrainHit: isGaijin
      ? (pos: THREE.Vector3) => {
          for (const yc of yamanoteCrossings) {
            if (Math.abs(pos.z - yc.z) < 1.55) {
              const heightAboveTrack = pos.y - yc.y;
              if (heightAboveTrack < 2.62 && Math.abs(pos.x - yc.trainX) < 13.6) {
                return true;
              }
            }
          }
          return false;
        }
      : undefined,
    getCrossingWarning: isGaijin
      ? (playerZ: number) => {
          for (const yc of yamanoteCrossings) {
            const distAhead = playerZ - yc.z;
            if (distAhead > -2 && distAhead < 32) {
              return 'YAMANOTE CROSSING AHEAD — TIME IT OR JUMP!';
            }
          }
          return null;
        }
      : undefined,
    getZoneAtDistance,
    setQualityOptions: (opts: RunnerWorldQualityOptions) => {
      chunkLookahead = opts.chunkLookahead;
      chunkBehind = opts.chunkBehind;
      skylineDetailGroup.visible = opts.showSkylineWindows;
      showAmbientStreaks = opts.showAmbientStreaks;
      for (const st of ambientStreaks) {
        st.mesh.visible = showAmbientStreaks;
      }
      reflectorEnabled = opts.enableReflector && !isSoftwareGl && !isGaijin;
      if (reflectorEnabled) {
        ensureFloorReflector();
      }
      if (floorReflector) {
        floorReflector.visible = reflectorEnabled;
      }
      if (opts.qualityTier) {
        stage1LivingWorld?.setQualityTier(opts.qualityTier);
      }
    },
    update: (playerZ: number, elapsed: number, delta: number) => {
      worldElapsed = elapsed;
      stage1LivingWorld?.update(playerZ, elapsed, delta);
      const maxZ = playerZ + chunkBehind;
      const minZ = playerZ - chunkLookahead;
      for (const chunk of chunks) {
        chunk.group.visible = chunk.centerZ <= maxZ && chunk.centerZ >= minZ;
      }
      platformGroup.visible = playerZ < -(totalDistance - Math.max(chunkLookahead + 10, 115));

      if (floorReflector && floorReflector.visible) {
        floorReflector.position.z = playerZ - 35;
      }
      if (stageSkyGroup) {
        stageSkyGroup.position.z = playerZ;
        if (isGaijin) {
          stageSkyGroup.visible = playerZ > -188;
        }
      }

      const playerGroundY = getGroundY(playerZ);
      const nearPlatformTrack = playerZ < -(totalDistance - 95);
      for (const pt of passingTrains) {
        pt.relZ += pt.speed * delta;
        if (pt.relZ > pt.wrapRange) pt.relZ = -pt.wrapRange;
        if (pt.relZ < -pt.wrapRange) pt.relZ = pt.wrapRange;
        pt.mesh.visible =
          !isGaijin && !(nearPlatformTrack && pt.x > 0 && pt.x < 15.5);
        pt.mesh.position.set(pt.x, playerGroundY, playerZ + pt.relZ);
      }
      if (showAmbientStreaks) {
        for (const st of ambientStreaks) {
          st.relZ += st.speed * delta;
          if (st.relZ > 35) st.relZ = -115;
          st.mesh.position.set(st.x, playerGroundY + st.y, playerZ + st.relZ);
        }
      }

      // Animate Stage 5 sweeping Yamanote Express trains across underground crossings
      for (const yc of yamanoteCrossings) {
        yc.trainX += yc.dir * yc.speed * delta;
        if (yc.dir > 0 && yc.trainX > 36) yc.trainX = -36;
        if (yc.dir < 0 && yc.trainX < -36) yc.trainX = 36;
        yc.trainGroup.position.x = yc.trainX;
        const blinkOn = Math.sin(elapsed * 14 + yc.z) > 0;
        yc.redLights.forEach((rl, rIdx) => {
          rl.visible = rIdx % 2 === 0 ? blinkOn : !blinkOn;
        });
      }

      // Simulate Swinging / Broken / Crumbling Destructible World Objects
      const dt = Math.min(delta, 0.05);
      if (isGaijin) {
        for (const os of overheadSigns) {
          if (os.worldZ > maxZ + 12 || os.worldZ < minZ - 12) continue;
          if (os.signHits > 0) {
            os.signVelX += (-os.signRotX * 38 - os.signVelX * 3.4) * dt;
            os.signRotX += os.signVelX * dt;
            os.signVelZ += ((os.signRestTilt - os.signRotZ) * 32 - os.signVelZ * 3.2) * dt;
            os.signRotZ += os.signVelZ * dt;
            os.signPivot.rotation.set(os.signRotX, 0, os.signRotZ);
          }
          if (os.boardPivot) {
            if (os.boardDetached) {
              os.boardFlyVel.y -= 26 * dt;
              os.boardPivot.position.addScaledVector(os.boardFlyVel, dt);
              os.boardPivot.rotation.x += os.boardFallSpin.x * dt;
              os.boardPivot.rotation.y += os.boardFallSpin.y * dt;
              os.boardPivot.rotation.z += os.boardFallSpin.z * dt;
              if (os.boardPivot.position.y < -9.5) {
                os.boardPivot.visible = false;
              }
            } else if (os.boardHits > 0) {
              os.boardVelX += (-os.boardRotX * 42 - os.boardVelX * 3.1) * dt;
              os.boardRotX += os.boardVelX * dt;
              os.boardVelZ += ((os.boardRestTilt - os.boardRotZ) * 30 - os.boardVelZ * 2.8) * dt;
              os.boardRotZ += os.boardVelZ * dt;
              os.boardPivot.rotation.set(os.boardRotX, 0, os.boardRotZ);
            }
          }
        }

        for (const cl of ceilingLights) {
          if (!cl.smashed || cl.worldZ > maxZ + 12 || cl.worldZ < minZ - 12) continue;
          cl.velX += (-cl.rotX * 44 - cl.velX * 2.6) * dt;
          cl.rotX += cl.velX * dt;
          cl.velZ += ((cl.restTiltZ - cl.rotZ) * 36 - cl.velZ * 2.4) * dt;
          cl.rotZ += cl.velZ * dt;
          cl.pivot.rotation.set(cl.rotX, 0, cl.rotZ);
        }

        for (const op of overheadProps) {
          if (!op.smashed || op.worldZ > maxZ + 12 || op.worldZ < minZ - 12) continue;
          op.velX += ((op.restTiltX - op.rotX) * 36 - op.velX * 2.5) * dt;
          op.rotX += op.velX * dt;
          op.velZ += ((op.restTiltZ - op.rotZ) * 32 - op.velZ * 2.4) * dt;
          op.rotZ += op.velZ * dt;
          op.pivot.rotation.set(op.rotX, 0, op.rotZ);
        }

        if (subwayPortal && subwayPortal.smashed) {
          subwayPortal.velX += ((subwayPortal.restTiltX - subwayPortal.rotX) * 34 - subwayPortal.velX * 3.8) * dt;
          subwayPortal.rotX += subwayPortal.velX * dt;
          subwayPortal.pivot.rotation.set(subwayPortal.rotX, 0, subwayPortal.rotZ);
        }
      }

      for (const pil of destructiblePillars.values()) {
        if (!pil.smashed || !pil.topGroup.visible) continue;
        pil.age += dt;
        pil.vel.y -= 26 * dt;
        pil.topGroup.position.addScaledVector(pil.vel, dt);
        pil.topGroup.rotation.x += pil.spin.x * dt;
        pil.topGroup.rotation.y += pil.spin.y * dt;
        pil.topGroup.rotation.z += pil.spin.z * dt;
        if (pil.age > 1.35) {
          pil.topGroup.visible = false;
        }
      }

      for (const fl of destructibleFlaps.values()) {
        if (!fl.smashed || !fl.flap.visible) continue;
        fl.vel.y -= 24 * dt;
        fl.flap.position.addScaledVector(fl.vel, dt);
        fl.flap.rotation.x += fl.spin.x * dt;
        fl.flap.rotation.y += fl.spin.y * dt;
        fl.flap.rotation.z += fl.spin.z * dt;
        if (fl.flap.position.y < fl.worldY - 2.5) {
          fl.flap.visible = false;
        }
      }

      for (const sl of destructibleSlides.values()) {
        if (!sl.smashed || !sl.barGroup.visible) continue;
        sl.barVel.y -= 24 * dt;
        sl.barGroup.position.addScaledVector(sl.barVel, dt);
        sl.barGroup.rotation.x += sl.barSpin.x * dt;
        sl.barGroup.rotation.y += sl.barSpin.y * dt;
        sl.barGroup.rotation.z += sl.barSpin.z * dt;
        if (sl.barGroup.position.y < -2.5) {
          sl.barGroup.visible = false;
        }
      }

      for (const b of destructibleBenches.values()) {
        if (!b.smashed) continue;
        if (b.seat.visible) {
          b.seatVel.y -= 24 * dt;
          b.seat.position.addScaledVector(b.seatVel, dt);
          b.seat.rotation.x += b.seatSpin.x * dt;
          b.seat.rotation.y += b.seatSpin.y * dt;
          b.seat.rotation.z += b.seatSpin.z * dt;
          b.legsVel.y -= 24 * dt;
          b.legsGroup.position.addScaledVector(b.legsVel, dt);
          b.legsGroup.rotation.x += b.legsSpin.x * dt;
          b.legsGroup.rotation.z += b.legsSpin.z * dt;
          if (b.seat.position.y < -2.5) {
            b.seat.visible = false;
            b.legsGroup.visible = false;
          }
        }
      }

      for (const l of destructibleLuggage.values()) {
        if (!l.smashed || !l.c1.visible) continue;
        l.vel1.y -= 24 * dt;
        l.vel2.y -= 24 * dt;
        l.vel3.y -= 24 * dt;
        l.c1.position.addScaledVector(l.vel1, dt);
        l.c2.position.addScaledVector(l.vel2, dt);
        l.strap.position.addScaledVector(l.vel3, dt);
        l.c1.rotation.x += l.spin1.x * dt;
        l.c1.rotation.y += l.spin1.y * dt;
        l.c2.rotation.x += l.spin2.x * dt;
        l.c2.rotation.z += l.spin2.z * dt;
        if (l.c1.position.y < -2.5) {
          l.c1.visible = false;
          l.c2.visible = false;
          l.strap.visible = false;
        }
      }

      for (const gp of destructibleGatePosts) {
        if (!gp.smashed) continue;
        gp.chassisGroup.rotation.x = THREE.MathUtils.damp(gp.chassisGroup.rotation.x, gp.bentX, 14, dt);
        gp.chassisGroup.rotation.z = THREE.MathUtils.damp(gp.chassisGroup.rotation.z, gp.bentZ, 14, dt);
        if (gp.readerHead.visible) {
          gp.readerVel.y -= 24 * dt;
          gp.readerHead.position.addScaledVector(gp.readerVel, dt);
          gp.readerHead.rotation.x += gp.readerSpin.x * dt;
          gp.readerHead.rotation.y += gp.readerSpin.y * dt;
          gp.readerHead.rotation.z += gp.readerSpin.z * dt;
          if (gp.readerHead.position.y < -2.0) {
            gp.readerHead.visible = false;
          }
        }
      }

      textures.escalatorChevron.offset.y -= delta * 2.2;
      const pulse = 0.55 + Math.sin(elapsed * 8) * 0.2;
      escalatorMat.emissiveIntensity = pulse;
      for (const s of animatedChevronStrips) {
        s.position.y = getGroundY(s.parent ? s.parent.position.z : playerZ) + 0.022;
      }
    },
    updateFinaleTrain: (mode, finaleTimer, delta) => {
      if (mode === 'idle') {
        doorLeft.position.z = -1.35;
        doorRight.position.z = 1.35;
        trainGroup.position.z = trainStartZ;
        return;
      }

      if (mode === 'caught_train') {
        // Doors stay wide open while player celebrates, walks into vestibule, & waves (0..2.85s),
        // then slide smoothly shut (2.85..3.45s) before the train pulls out (3.45s+).
        const closeT = THREE.MathUtils.clamp((finaleTimer - 2.85) / 0.6, 0, 1);
        const easedClose = closeT * closeT * (3 - 2 * closeT);
        doorLeft.position.z = THREE.MathUtils.lerp(-1.35, -0.52, easedClose);
        doorRight.position.z = THREE.MathUtils.lerp(1.35, 0.52, easedClose);

        if (finaleTimer > 3.45) {
          const moveT = finaleTimer - 3.45;
          trainGroup.position.z -= (8.5 + moveT * 24) * delta;
        }
        return;
      }

      const closeT = Math.min(1, finaleTimer / 0.55);
      doorLeft.position.z = THREE.MathUtils.lerp(-1.35, -0.52, closeT);
      doorRight.position.z = THREE.MathUtils.lerp(1.35, 0.52, closeT);

      if (finaleTimer > 0.6) {
        const moveT = finaleTimer - 0.6;
        trainGroup.position.z -= (12 + moveT * 26) * delta;
      }
    },
    triggerTrackHitTrain: (impactZ: number, side: 'left' | 'right' = 'right') => {
      if (!isDrunk && !isGaijin) return;
      hazardTrainGroup.visible = true;
      hazardTrainGroup.position.set(
        side === 'left' ? -8.25 : 8.25,
        platformY - 0.82,
        impactZ - 48
      );
    },
    updateTrackHitTrain: (delta: number) => {
      if (hazardTrainGroup.visible) {
        hazardTrainGroup.position.z += 52 * delta;
      }
    },
    getStage1TrainState: stage1LivingWorld ? () => stage1LivingWorld.getTrainSnapshot() : undefined,
    resetTrain: () => {
      stage1LivingWorld?.reset(0);
      doorLeft.position.z = -1.35;
      doorRight.position.z = 1.35;
      trainGroup.position.z = trainStartZ;
      hazardTrainGroup.visible = false;

      for (const obs of obstacles) {
        obs.smashed = false;
      }
      for (const os of overheadSigns) {
        os.signHits = 0;
        os.signRotX = 0;
        os.signVelX = 0;
        os.signRotZ = 0;
        os.signVelZ = 0;
        os.signRestTilt = 0;
        os.signPivot.rotation.set(0, 0, 0);
        os.boardHits = 0;
        os.boardDetached = false;
        os.boardRotX = 0;
        os.boardVelX = 0;
        os.boardRotZ = 0;
        os.boardVelZ = 0;
        os.boardRestTilt = 0;
        os.lastHitTime = -10;
        if (os.boardPivot) {
          os.boardPivot.visible = true;
          os.boardPivot.position.copy(os.boardBasePos);
          os.boardPivot.rotation.set(0, 0, 0);
        }
      }
      for (const cl of ceilingLights) {
        cl.smashed = false;
        cl.rotX = 0;
        cl.velX = 0;
        cl.rotZ = 0;
        cl.velZ = 0;
        cl.restTiltZ = 0;
        cl.mesh.material = lightMat;
        cl.pivot.rotation.set(0, 0, 0);
      }
      for (const op of overheadProps) {
        op.smashed = false;
        op.rotX = 0;
        op.velX = 0;
        op.rotZ = 0;
        op.velZ = 0;
        op.restTiltX = 0;
        op.restTiltZ = 0;
        op.pivot.rotation.set(0, 0, 0);
      }
      if (subwayPortal) {
        subwayPortal.smashed = false;
        subwayPortal.rotX = 0;
        subwayPortal.velX = 0;
        subwayPortal.rotZ = 0;
        subwayPortal.restTiltX = 0;
        subwayPortal.pivot.rotation.set(0, 0, 0);
      }
      for (const pil of destructiblePillars.values()) {
        pil.smashed = false;
        pil.age = 0;
        pil.vel.set(0, 0, 0);
        pil.spin.set(0, 0, 0);
        pil.topGroup.visible = true;
        pil.topGroup.position.set(0, 1.08, 0);
        pil.topGroup.rotation.set(0, 0, 0);
      }
      for (const fl of destructibleFlaps.values()) {
        fl.smashed = false;
        fl.vel.set(0, 0, 0);
        fl.spin.set(0, 0, 0);
        fl.flap.visible = true;
        fl.flap.position.copy(fl.basePos);
        fl.flap.rotation.set(0, 0, 0);
      }
      for (const sl of destructibleSlides.values()) {
        sl.smashed = false;
        sl.barVel.set(0, 0, 0);
        sl.barSpin.set(0, 0, 0);
        sl.leftPost.rotation.set(0, 0, 0);
        sl.rightPost.rotation.set(0, 0, 0);
        sl.barGroup.visible = true;
        sl.barGroup.position.copy(sl.barBasePos);
        sl.barGroup.rotation.set(0, 0, 0);
      }
      for (const b of destructibleBenches.values()) {
        b.smashed = false;
        b.seatVel.set(0, 0, 0);
        b.seatSpin.set(0, 0, 0);
        b.legsVel.set(0, 0, 0);
        b.legsSpin.set(0, 0, 0);
        b.seat.visible = true;
        b.seat.position.copy(b.seatBasePos);
        b.seat.rotation.set(0, 0, 0);
        b.legsGroup.visible = true;
        b.legsGroup.position.set(0, 0, 0);
        b.legsGroup.rotation.set(0, 0, 0);
      }
      for (const l of destructibleLuggage.values()) {
        l.smashed = false;
        l.vel1.set(0, 0, 0);
        l.vel2.set(0, 0, 0);
        l.vel3.set(0, 0, 0);
        l.spin1.set(0, 0, 0);
        l.spin2.set(0, 0, 0);
        l.c1.visible = true;
        l.c1.position.copy(l.c1BasePos);
        l.c1.rotation.set(0, 0, 0);
        l.c2.visible = true;
        l.c2.position.copy(l.c2BasePos);
        l.c2.rotation.set(0, 0.14, 0);
        l.strap.visible = true;
        l.strap.position.copy(l.strapBasePos);
      }
      for (const gp of destructibleGatePosts) {
        gp.smashed = false;
        gp.bentX = 0;
        gp.bentZ = 0;
        gp.chassisGroup.rotation.set(0, 0, 0);
        gp.readerHead.visible = true;
        gp.readerHead.position.copy(gp.readerBasePos);
        gp.readerHead.rotation.set(0, 0, 0);
        gp.readerVel.set(0, 0, 0);
        gp.readerSpin.set(0, 0, 0);
      }
    },
    dispose: () => {
      stage1LivingWorld?.dispose();
      floorReflector?.dispose();
      const geos = new Set<THREE.BufferGeometry>();
      const mats = new Set<THREE.Material>();
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry) geos.add(mesh.geometry);
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => mats.add(m));
          } else if (mesh.material) {
            mats.add(mesh.material);
          }
        }
      });
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      deadLightMat.dispose();
      [
        stage1TrainShellGeo,
        stage1TrainPanelGeo,
        stage1TrainBogieGeo,
        stage1TrainWheelGeo,
        stage1FoliageGeo,
        stage1ClockHousingGeo,
        stage1ClockDialGeo,
        stage1ConduitGeo,
      ].forEach((g) => g.dispose());
      [
        stage1CommuterRealMat,
        stage1CommuterShellMat,
        stage1DarkSteelMat,
        stage1SoilMat,
        stage1PosterTravelMat,
        stage1ClockFaceMat,
        stage1QueueMat,
        stage1TowerFacadeMat,
      ].forEach((m) => m.dispose());
      if (stairRoofMat !== roofMat) stairRoofMat.dispose();
    },
  };
}
