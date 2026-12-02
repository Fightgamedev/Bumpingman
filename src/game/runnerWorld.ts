import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import {
  DailyWorldOptions,
  GaijinPickupKind,
  getLevelById,
  LevelId,
  StationZoneDef,
} from '../types/game';
import { createSeededRng } from './dailyChallenge';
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
  resetTrain: () => void;
  dispose: () => void;
}

const WET_FLOOR_REFLECTOR_SHADER = {
  name: 'WetGraniteReflectorShader',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying float vViewDist;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    void main() {
      vUv = textureMatrix * vec4( position, 1.0 );
      vec4 mvPos = modelViewMatrix * vec4( position, 1.0 );
      vViewDist = -mvPos.z;
      gl_Position = projectionMatrix * mvPos;
      #include <logdepthbuf_vertex>
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    varying vec4 vUv;
    varying float vViewDist;
    #include <logdepthbuf_pars_fragment>
    void main() {
      #include <logdepthbuf_fragment>
      vec2 uv = vUv.xy / max(0.0001, vUv.w);
      // Soft 5-tap micro-blur for realistic polished granite reflections (not harsh mirror)
      vec2 off = vec2(0.0032, 0.0045);
      vec3 refl = texture2D(tDiffuse, uv).rgb * 0.4;
      refl += texture2D(tDiffuse, uv + vec2(off.x, 0.0)).rgb * 0.15;
      refl += texture2D(tDiffuse, uv - vec2(off.x, 0.0)).rgb * 0.15;
      refl += texture2D(tDiffuse, uv + vec2(0.0, off.y)).rgb * 0.15;
      refl += texture2D(tDiffuse, uv - vec2(0.0, off.y)).rgb * 0.15;
      // Distance attenuation so reflections fade smoothly into distant concourse haze
      float distFade = 1.0 - smoothstep(14.0, 68.0, vViewDist);
      float alpha = clamp(0.16 + 0.16 * distFade, 0.0, 0.30) * distFade;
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
  shape.moveTo(-1.34, 0.15);
  shape.lineTo(1.34, 0.15);
  shape.lineTo(1.42, 0.75);
  shape.lineTo(1.38, 2.15);
  shape.quadraticCurveTo(1.22, 2.75, 0.65, 2.86);
  shape.lineTo(-0.65, 2.86);
  shape.quadraticCurveTo(-1.22, 2.75, -1.38, 2.15);
  shape.lineTo(-1.42, 0.75);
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
    new THREE.Vector2(0.001, 3.2),
    new THREE.Vector2(0.24, 2.95),
    new THREE.Vector2(0.55, 2.2),
    new THREE.Vector2(0.88, 1.0),
    new THREE.Vector2(1.18, -0.6),
    new THREE.Vector2(1.38, -2.5),
    new THREE.Vector2(0.001, -2.5),
  ];
  const geo = new THREE.LatheGeometry(pts, 22);
  geo.scale(1.02, 1, 0.85);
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
  const obstacles: RunnerObstacle[] = [];
  const gateTriggers: TicketGateTrigger[] = [];
  const escalatorStrips: EscalatorStrip[] = [];
  const openEdgeRanges: OpenEdgeRange[] = [];
  const sakePickupSpots: SakePickupSpot[] = [];
  const chunks: WorldChunk[] = [];
  const animatedChevronStrips: THREE.Mesh[] = [];
  const animatedChevronSet = new Set<THREE.Object3D>();
  let chunkLookahead = initialQuality?.chunkLookahead ?? 125;
  let chunkBehind = initialQuality?.chunkBehind ?? 28;
  let showAmbientStreaks = initialQuality?.showAmbientStreaks ?? true;
  let reflectorEnabled = initialQuality?.enableReflector ?? !isSoftwareGl;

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
    const reflGeo = new THREE.PlaneGeometry(isDrunk ? 10.9 : 16.4, 128);
    floorReflector = new Reflector(reflGeo, {
      color: 0xb8c4d9,
      textureWidth: 384,
      textureHeight: 512,
      clipBias: 0.003,
      multisample: 0,
      shader: WET_FLOOR_REFLECTOR_SHADER,
    });
    const reflMat = floorReflector.material as THREE.ShaderMaterial;
    reflMat.transparent = true;
    reflMat.depthWrite = false;
    floorReflector.rotation.x = -Math.PI / 2;
    floorReflector.position.set(0, 0.006, -35);
    floorReflector.renderOrder = 2;
    group.add(floorReflector);
  };
  if (reflectorEnabled) {
    ensureFloorReflector();
  }

  // Shared obstacle sculpted geometries
  const benchSeatGeo = createRoundedRectGeo(1.78, 0.14, 0.62, 0.06, 0.025);
  const benchLegGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.56, 10);
  const benchArmGeo = createRoundedRectGeo(0.08, 0.18, 0.52, 0.03, 0.01);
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

  // Polished Wet-Granite Floor Materials with Normal + Roughness + Clearcoat
  const floorMats = new Map<string, THREE.MeshPhysicalMaterial>();
  for (const zone of zones) {
    const m = new THREE.MeshPhysicalMaterial({
      color: zone.floorColor,
      map: textures.floorTile,
      normalMap: textures.floorNormal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: textures.floorRoughness,
      roughness: 0.72,
      metalness: 0.12,
      clearcoat: 0.75,
      clearcoatRoughness: 0.14,
    });
    floorMats.set(zone.id, m);
  }

  const wallMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0x4c1d95 : isSamurai ? 0x2b1710 : isDrunk ? 0x111827 : isShinjuku ? 0x1e1b3a : 0x263142,
    normalMap: textures.metalNormal,
    normalScale: new THREE.Vector2(0.25, 0.25),
    roughness: isSamurai ? 0.68 : 0.48,
    metalness: isSamurai ? 0.12 : 0.32,
  });
  const glassBarrierMat = new THREE.MeshPhysicalMaterial({
    color: isKawaii ? 0xfbcfe8 : isSamurai ? 0xfef3c7 : isDrunk ? 0x38bdf8 : isShinjuku ? 0xf5d0fe : 0xbae6fd,
    roughness: 0.05,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: isSamurai ? 0.14 : 0.18,
    depthWrite: false,
  });
  const guardRailMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0xf9a8d4 : isSamurai ? 0xd97706 : isDrunk ? 0xf59e0b : 0xdbeafe,
    normalMap: textures.metalNormal,
    roughness: 0.16,
    metalness: 0.9,
  });
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0xfbcfe8 : isSamurai ? 0x78716c : isDrunk ? 0x334155 : isShinjuku ? 0x475569 : 0x64748b,
    normalMap: textures.floorNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.52,
    metalness: 0.12,
  });
  const tacMat = new THREE.MeshStandardMaterial({
    map: textures.tactileYellow,
    normalMap: textures.tactileNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.5,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0x3b0764 : isSamurai ? 0x1a0f0a : isDrunk ? 0x050814 : isShinjuku ? 0x090818 : 0x111827,
    roughness: 0.65,
    metalness: isSamurai ? 0.15 : 0.38,
  });
  const trussMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0xf472b6 : isSamurai ? 0xb91c1c : isDrunk ? 0xea580c : isShinjuku ? 0x475569 : 0x64748b,
    normalMap: textures.metalNormal,
    roughness: 0.28,
    metalness: isSamurai ? 0.35 : 0.82,
  });
  // Crisp LED troffers capped at 0.85 emissive so they stay sharp without bloom washout
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: isKawaii ? 0xfbcfe8 : isSamurai ? 0xfef08a : isDrunk ? 0xfdba74 : isShinjuku ? 0xf5d0fe : 0xe0f2fe,
    emissiveIntensity: 0.85,
    roughness: 0.15,
  });
  const lightShaftMat = new THREE.MeshBasicMaterial({
    map: textures.lightShaft,
    color: isKawaii ? 0xf9a8d4 : isSamurai ? 0xfde68a : isDrunk ? 0xfb923c : isShinjuku ? 0xf472b6 : 0xbae6fd,
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const laneLineMat = new THREE.MeshBasicMaterial({
    color: isKawaii ? 0xf472b6 : isSamurai ? 0xf59e0b : isDrunk ? 0xf97316 : isShinjuku ? 0xf472b6 : 0x7dd3fc,
    transparent: true,
    opacity: 0.32,
  });

  // Obstacle & Architectural PBR Materials
  const woodMat = new THREE.MeshPhysicalMaterial({
    color: isKawaii ? 0xf472b6 : 0xb45309,
    roughness: 0.38,
    clearcoat: 0.4,
    clearcoatRoughness: 0.25,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0xfce7f3 : isSamurai ? 0x292524 : 0xcbd5e1,
    normalMap: textures.metalNormal,
    roughness: 0.18,
    metalness: 0.88,
  });
  const gateBodyMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0xfbcfe8 : isSamurai ? 0x451a03 : isDrunk ? 0x1e293b : 0xe2e8f0,
    normalMap: textures.metalNormal,
    roughness: 0.18,
    metalness: isSamurai ? 0.35 : 0.84,
  });
  const gateFlapMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0xec4899 : 0xdc2626,
    emissive: isKawaii ? 0xf472b6 : 0xef4444,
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
    emissive: isKawaii ? 0xec4899 : 0xf59e0b,
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });
  const warnStripeMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0xfef08a : 0x090d16,
    roughness: 0.4,
  });
  const pillarMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0xfbcfe8 : isSamurai ? 0x991b1b : isDrunk ? 0x334155 : 0x94a3b8,
    normalMap: textures.metalNormal,
    roughness: isSamurai ? 0.32 : 0.22,
    metalness: isSamurai ? 0.25 : 0.82,
  });
  const pillarRingMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0xdb2777 : isSamurai ? 0x1c1917 : 0x0f172a,
    roughness: 0.3,
    metalness: 0.72,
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
    emissiveIntensity: 0.4,
  });
  const escalatorMat = new THREE.MeshStandardMaterial({
    map: textures.escalatorChevron,
    emissive: isKawaii ? 0xf472b6 : isSamurai ? 0xf59e0b : isDrunk ? 0xef4444 : isGaijin ? 0x84cc16 : 0x38bdf8,
    emissiveMap: textures.escalatorChevron,
    emissiveIntensity: 0.72,
    roughness: 0.18,
    metalness: 0.25,
  });
  const crateMat = new THREE.MeshPhysicalMaterial({
    color: isKawaii ? 0xc084fc : 0xd97706,
    roughness: 0.28,
    metalness: 0.25,
    clearcoat: 0.5,
  });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0xf472b6 : 0xdc2626,
    emissive: isKawaii ? 0xf9a8d4 : isSamurai ? 0xfbbf24 : isDrunk ? 0xf97316 : 0xef4444,
    emissiveIntensity: 0.72,
  });
  const wallRibMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0xec4899 : isSamurai ? 0x78350f : isDrunk ? 0xf59e0b : isGaijin ? 0x84cc16 : 0x475569,
    normalMap: textures.metalNormal,
    roughness: 0.25,
    metalness: isSamurai ? 0.3 : 0.8,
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
    color: isKawaii ? 0xec4899 : isSamurai ? 0x7f1d1d : isShinjuku ? 0x831843 : 0x991b1b,
    normalMap: textures.fabricNormal,
    roughness: 0.75,
    sheen: 0.45,
  });
  const awningBlueMat = new THREE.MeshPhysicalMaterial({
    color: isKawaii ? 0x9333ea : isSamurai ? 0x14532d : isShinjuku ? 0x312e81 : 0x1e3a8a,
    normalMap: textures.fabricNormal,
    roughness: 0.75,
    sheen: 0.45,
  });
  const awningGreenMat = new THREE.MeshPhysicalMaterial({
    color: isKawaii ? 0x14b8a6 : isSamurai ? 0xb45309 : 0x14532d,
    normalMap: textures.fabricNormal,
    roughness: 0.75,
    sheen: 0.45,
  });

  // Unique Stage 2 Kawaii & Stage 3 Samurai accent geometries/materials
  const toriiRedMat = new THREE.MeshPhysicalMaterial({
    color: 0xdc2626,
    roughness: 0.26,
    clearcoat: 0.65,
  });
  const toriiCapMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.45 });
  const bambooMat = new THREE.MeshPhysicalMaterial({
    color: 0x15803d,
    roughness: 0.35,
    clearcoat: 0.4,
  });
  const kawaiiCharmMat = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    emissive: 0xec4899,
    emissiveIntensity: 0.8,
    roughness: 0.2,
  });
  const kawaiiStarMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });
  const kawaiiMintMat = new THREE.MeshStandardMaterial({
    color: 0x5eead4,
    emissive: 0x14b8a6,
    emissiveIntensity: 0.65,
    roughness: 0.2,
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

  const addJumpBench = (cg: THREE.Group, lane: number, z: number, id: string, label: string) => {
    const x = LANE_XS[lane];
    const worldZ = cg.position.z + z;
    const b = new THREE.Group();
    b.position.set(x, getGroundY(worldZ), z);
    const seat = new THREE.Mesh(benchSeatGeo, woodMat);
    seat.position.y = 0.56;
    seat.castShadow = true;
    b.add(seat);
    [-0.65, 0.65].forEach((lx) => {
      const legF = new THREE.Mesh(benchLegGeo, steelMat);
      legF.position.set(lx, 0.27, 0.18);
      legF.rotation.x = -0.18;
      const legB = new THREE.Mesh(benchLegGeo, steelMat);
      legB.position.set(lx, 0.27, -0.18);
      legB.rotation.x = 0.18;
      const arm = new THREE.Mesh(benchArmGeo, steelMat);
      arm.position.set(lx * 1.24, 0.66, 0);
      b.add(legF, legB, arm);
    });
    cg.add(b);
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
    const g = new THREE.Group();
    g.position.set(x, getGroundY(worldZ), z);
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
    const g = new THREE.Group();
    g.position.set(x, getGroundY(worldZ), z);
    [-0.95, 0.95].forEach((px) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 2.7, 12), steelMat);
      post.position.set(px, 1.35, 0);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.12, 12), pillarRingMat);
      foot.position.set(px, 0.06, 0);
      g.add(post, foot);
    });
    const bar = new THREE.Mesh(slideBarGeo, warnBannerMat);
    bar.position.y = 1.62;
    const trim = new THREE.Mesh(slideTrimGeo, warnStripeMat);
    trim.position.y = 1.29;
    g.add(bar, trim);
    cg.add(g);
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
    const p = new THREE.Group();
    p.position.set(x, getGroundY(worldZ), z);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 7.6, 18), pillarMat);
    shaft.position.y = 3.8;
    shaft.castShadow = true;
    const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.62, 0.34, 18), pillarRingMat);
    baseRing.position.y = 0.17;
    const midRing = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.16, 18), pillarRingMat);
    midRing.position.y = 3.1;
    const ad = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.65, 18), posterMat);
    ad.position.y = 2.0;
    p.add(shaft, baseRing, midRing, ad);
    cg.add(p);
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
            : textures.departureBoard;

  const addOverheadSignGantry = (cg: THREE.Group, zOffset: number, withDepartureBoard: boolean) => {
    const gantry = new THREE.Group();
    const gy = getGroundY(cg.position.z + zOffset);
    gantry.position.set(0, gy + 5.4, zOffset);
    const signBox = new THREE.Mesh(
      createRoundedRectGeo(11.9, 1.82, 0.34, 0.12, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.72 })
    );
    const signFrontMat = new THREE.MeshStandardMaterial({
      map: overheadSignTex,
      emissive: 0xffffff,
      emissiveMap: overheadSignTex,
      emissiveIntensity: 0.46,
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
          emissiveIntensity: 0.62,
        })
      );
      led.position.set(0, -1.55, 0.15);
      gantry.add(board, led);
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

  const shibuyaAsphaltMat = new THREE.MeshStandardMaterial({
    color: 0x1e2430,
    normalMap: textures.floorNormal,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.72,
    metalness: 0.08,
  });
  const crosswalkStripeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.45,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const stairRiserMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 });
  const stairNosingMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xeab308,
    emissiveIntensity: 0.28,
    roughness: 0.35,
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

    // Outdoor Shibuya Scramble Crosswalk Painted Bars & Neon Billboards!
    if (isOutdoorShibuya) {
      for (let b = -6.0; b <= 6.0; b += 2.0) {
        const bar = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 3.6), crosswalkStripeMat);
        bar.rotation.x = -Math.PI / 2;
        bar.rotation.z = i % 2 === 0 ? 0.38 : -0.38;
        bar.position.set(b, 0.018, (i % 2 === 0 ? -2.2 : 2.2));
        cg.add(bar);
      }
      if (i % 2 === 0) {
        [-11.2, 11.2].forEach((bx, sideIdx) => {
          const tower = new THREE.Mesh(
            createRoundedRectGeo(2.8, 12.5, 11.0, 0.14, 0.04),
            new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.35 })
          );
          tower.position.set(bx, 6.2, 0);
          const screen = new THREE.Mesh(
            new THREE.PlaneGeometry(8.8, 3.6),
            sideIdx === 0 ? ramenSignMat : bentoSignMat
          );
          screen.rotation.y = bx > 0 ? -Math.PI / 2 : Math.PI / 2;
          screen.position.set(bx > 0 ? 9.75 : -9.75, 5.2, 0);
          cg.add(tower, screen);
        });
      }
      // Shibuya Subway Entrance Portal right before descending the stairs (-170m)
      if (distStart >= 158 && distStart < 175) {
        const portal = new THREE.Mesh(
          createRoundedRectGeo(14.8, 1.4, 1.2, 0.14, 0.04),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.7 })
        );
        portal.position.set(0, 6.4, -3.5);
        const banner = new THREE.Mesh(
          new THREE.PlaneGeometry(13.8, 1.15),
          new THREE.MeshStandardMaterial({
            map: textures.shibuyaOverheadSign,
            emissive: 0xffffff,
            emissiveMap: textures.shibuyaOverheadSign,
            emissiveIntensity: 0.65,
          })
        );
        banner.position.set(0, 6.4, -2.88);
        cg.add(portal, banner);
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

    if (isOpenTrackChunk) {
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
    } else if (!isOutdoorShibuya) {
      // Standard Enclosed Left & Right Galleries (offset to chunkGroundY for underground Shibuya)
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

      if (zone.id !== 'platform') {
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
    const ceilH =
      zone.id === 'shopping_corridor' || zone.id === 'long_corridor' ? 6.4 : 8.2;
    if (!isOutdoorShibuya) {
      const roof = new THREE.Mesh(ceilingGeo, roofMat);
      roof.rotation.x = Math.PI / 2;
      roof.position.set(0, chunkGroundY + ceilH, 0);
      cg.add(roof);

      const accentMat = new THREE.MeshStandardMaterial({
        color: zone.accentColor,
        emissive: zone.accentColor,
        emissiveIntensity: 0.7,
      });
      const archTruss = new THREE.Mesh(archTrussGeo, trussMat);
      archTruss.position.set(0, chunkGroundY + ceilH - 1.55, 0);
      const archNeon = new THREE.Mesh(archNeonGeo, accentMat);
      archNeon.position.set(0, chunkGroundY + ceilH - 1.72, 0);
      cg.add(archTruss, archNeon);

      [-4.2, 0, 4.2].forEach((lx) => {
        const lp = new THREE.Mesh(lightGeo, lightMat);
        lp.position.set(lx, chunkGroundY + ceilH - 0.14, -3.5);
        const lp2 = new THREE.Mesh(lightGeo, lightMat);
        lp2.position.set(lx, chunkGroundY + ceilH - 0.14, 3.5);
        cg.add(lp, lp2);
      });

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

    // Stage 2 Kawaii Hanging Pastel Star/Heart Garlands along arches
    if (isKawaii && i % 2 === 0) {
      [-3.8, -1.9, 0, 1.9, 3.8].forEach((gx, gIdx) => {
        const charmMat =
          gIdx % 3 === 0 ? kawaiiCharmMat : gIdx % 3 === 1 ? kawaiiStarMat : kawaiiMintMat;
        const gem = new THREE.Mesh(kawaiiCharmGeo, charmMat);
        gem.position.set(gx, ceilH - 2.25 - Math.abs(gx) * 0.08, 0);
        cg.add(gem);
      });
    }

    // Stage 3 Kyoto Samurai Torii Gates & Bamboo Groves!
    if (isSamurai) {
      if (i % 3 === 0) {
        const torii = new THREE.Group();
        [-6.3, 6.3].forEach((tx) => {
          const post = new THREE.Mesh(toriiPillarGeo, toriiRedMat);
          post.position.set(tx, 3.1, 0);
          const base = new THREE.Mesh(
            new THREE.CylinderGeometry(0.38, 0.42, 0.5, 12),
            toriiCapMat
          );
          base.position.set(tx, 0.25, 0);
          torii.add(post, base);
        });
        const topBeam = new THREE.Mesh(toriiBeamGeo, toriiRedMat);
        topBeam.position.set(0, 5.9, 0);
        const capBeam = new THREE.Mesh(toriiBeamGeo, toriiCapMat);
        capBeam.scale.set(1.03, 0.35, 1.06);
        capBeam.position.set(0, 6.2, 0);
        const nukiBeam = new THREE.Mesh(toriiNukiGeo, toriiRedMat);
        nukiBeam.position.set(0, 5.05, 0);
        torii.add(topBeam, capBeam, nukiBeam);
        cg.add(torii);
      }

      if (zone.id === 'escalators' || zone.id === 'long_corridor' || zone.id === 'entrance') {
        [-7.2, 7.2].forEach((bx) => {
          [-4.2, 0, 4.2].forEach((bz, bIdx) => {
            const stalk = new THREE.Mesh(bambooSegGeo, bambooMat);
            stalk.position.set(bx + (bIdx % 2 === 0 ? 0.25 : -0.25), 3.1, bz);
            stalk.rotation.z = (bIdx % 2 === 0 ? 1 : -1) * 0.04;
            cg.add(stalk);
          });
        });
      }
    }

    if (isDrunk && i % 2 === 1) {
      // Osaka Dotonbori Neon Chochin hanging cleanly above both open platform edges!
      [-5.1, 5.1].forEach((lx) => {
        const lantern = new THREE.Mesh(chochinGeo, lanternMat);
        lantern.position.set(lx, 4.35, 0);
        cg.add(lantern);
      });
    }

    // Zone-specific sculpted architecture & obstacles (procedurally varied when DailyWorldOptions is provided)
    if (zone.id === 'entrance') {
      if (!isOpenTrackChunk && !isOutdoorShibuya) {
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
      if (i === 1) addOverheadSignGantry(cg, 0, true);
      if (i >= 3) {
        const [laneA, laneB] = pickTwoDistinctLanes(i, i + 2);
        addJumpBench(cg, laneA, -2, `ent-bench-${i}`, 'Entrance Bench');
        if (!isOutdoorShibuya) addFullPillar(cg, laneB, 4, `ent-pil-${i}`);
      }
    } else if (zone.id === 'ticket_gates') {
      if (zoneStep % 2 === 0 && !isOutdoorShibuya) {
        const [closedLane1, closedLane2] = pickTwoDistinctLanes(i * 2, i * 2 + 3);
        [-5.5, -3.3, -1.1, 1.1, 3.3, 5.5].forEach((gx) => {
          const chassis = new THREE.Mesh(gateChassisGeo, gateBodyMat);
          chassis.position.set(gx, chunkGroundY, 0);
          const reader = new THREE.Mesh(
            createRoundedRectGeo(0.22, 0.06, 0.34, 0.04, 0.01),
            icReaderMat
          );
          reader.position.set(gx, chunkGroundY + 0.96, 0.62);
          reader.rotation.x = 0.28;
          const led = new THREE.Mesh(
            createRoundedRectGeo(0.2, 0.14, 0.06, 0.03, 0.01),
            greenLedMat
          );
          led.position.set(gx, chunkGroundY + 0.72, 1.07);
          cg.add(chassis, reader, led);
        });
        for (let l = 0; l < 5; l++) {
          const lx = LANE_XS[l];
          if (l === closedLane1 || l === closedLane2) {
            const flap = new THREE.Mesh(gateFlapGeo, gateFlapMat);
            flap.position.set(lx, chunkGroundY + 0.44, 0);
            cg.add(flap);
            obstacles.push({
              id: `gate-flap-${i}-${l}`,
              label: 'Closed Ticket Gate',
              lane: l,
              minX: lx - 0.76,
              maxX: lx + 0.76,
              minZ: centerZ - 0.22,
              maxZ: centerZ + 0.22,
              kind: 'jump',
            });
          } else {
            gateTriggers.push({ x: lx, z: centerZ });
          }
        }
      } else if (zoneStep === 1 || zoneStep === 3) {
        addSlideGantry(cg, randInt(5, i + 1), 0, `gate-slide-${i}`, 'Transfer Overhead Sign');
      }
    } else if (zone.id === 'shopping_corridor') {
      if (isOpenTrackChunk) {
        if (zoneStep % 2 === 0) addOverheadSignGantry(cg, -1, false);
        [-5.1, 5.1].forEach((sx, sideIdx) => {
          const neonBoard = new THREE.Mesh(
            new THREE.PlaneGeometry(5.2, 1.35),
            sideIdx === 0 ? ramenSignMat : bentoSignMat
          );
          neonBoard.position.set(sx, chunkGroundY + 5.15, 0);
          neonBoard.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
          cg.add(neonBoard);
        });
      } else {
        [-7.5, 7.5].forEach((sx, sideIdx) => {
          const shop = new THREE.Mesh(
            createRoundedRectGeo(2.8, 3.1, 10, 0.16, 0.04),
            new THREE.MeshStandardMaterial({
              color: isShinjuku
                ? sideIdx === 0
                  ? 0x2e1065
                  : 0x172554
                : sideIdx === 0
                  ? 0x271911
                  : 0x1e293b,
              roughness: 0.45,
            })
          );
          shop.position.set(sx, chunkGroundY + 1.55, 0);
          cg.add(shop);

          const awning = new THREE.Mesh(awningGeo, sideIdx === 0 ? awningRedMat : awningBlueMat);
          awning.position.set(sx > 0 ? 6.2 : -6.2, chunkGroundY + 2.35, 0);
          awning.rotation.z = sx > 0 ? Math.PI * 0.5 : Math.PI;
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
      }
      const [laneA, laneB] = pickTwoDistinctLanes(i + 2, i + 4);
      if (zoneStep === 2) addSlideGantry(cg, randInt(5, i), -2.5, `shop-slide-${i}`, 'Arcade Neon Banner');
      if (i % 2 === 1 && !isStaircaseShibuya) addJumpLuggageStack(cg, laneA, 3.0, `shop-lug-${i}`);
      if (i % 2 === 0 && !isStaircaseShibuya) addFullPillar(cg, laneB, -5.0, `shop-pil-${i}`);
    } else if (zone.id === 'concourse') {
      if (zoneStep % 2 === 0) addOverheadSignGantry(cg, 0, true);
      if (!isOpenTrackChunk) {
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
      }

      const [laneA, laneB] = pickTwoDistinctLanes(i, i + 2);
      if (i % 2 === 0) addFullPillar(cg, laneA, -3.5, `conc-pil-${i}`);
      if (i % 2 === 1) addJumpBench(cg, laneB, 2.0, `conc-bench-${i}`, 'Concourse Bench');
      if (zoneStep === 2) addSlideGantry(cg, randInt(5, i + 3), 4.5, `conc-slide-${i}`, 'Low Signage');
    } else if (zone.id === 'escalators') {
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
    } else if (zone.id === 'long_corridor') {
      const [laneA, laneB] = pickTwoDistinctLanes(i + 1, i + 3);
      if (zoneStep === 1) addSlideGantry(cg, randInt(5, i), -3.5, `corr-slide1-${i}`, 'Express Beam');
      if (i % 2 === 0) addJumpBench(cg, laneA, 0, `corr-jump-${i}`, 'Corridor Barrier');
      if (i % 2 === 1) addFullPillar(cg, laneB, 3.5, `corr-pil-${i}`);
    } else if (zone.id === 'platform') {
      if (zoneStep === 0) addOverheadSignGantry(cg, 0, true);
      if (i % 2 === 0 && centerZ > -(totalDistance - 12)) {
        addJumpLuggageStack(cg, randInt(4, i), 0, `plat-lug-${i}`);
      }
    }

    cg.updateMatrixWorld(true);
    cg.traverse((obj) => {
      if (!animatedChevronSet.has(obj)) {
        obj.matrixAutoUpdate = false;
      }
    });
    chunks.push({ centerZ, group: cg });
    group.add(cg);
  }

  // ---------------- DISTANT TOKYO TWILIGHT SKYLINE SILHOUETTES ----------------
  const skylineTowerGeo = new THREE.BoxGeometry(6.0, 24, 8.0);
  const skylineMat = new THREE.MeshStandardMaterial({
    color: isShinjuku ? 0x0f0b24 : 0x0b1220,
    roughness: 0.85,
    metalness: 0.25,
  });
  const skylineWindowMat = new THREE.MeshBasicMaterial({
    color: isShinjuku ? 0xf472b6 : isDrunk ? 0xfb923c : 0xfde68a,
    transparent: true,
    opacity: 0.58,
  });
  const aviationBeaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const skylineWindowGeo = new THREE.BoxGeometry(4.4, 0.24, 0.35);
  const skylineBeaconGeo = new THREE.SphereGeometry(0.18, 6, 6);
  const skylineDetailGroup = new THREE.Group();
  skylineDetailGroup.visible = initialQuality?.showSkylineWindows ?? true;
  group.add(skylineDetailGroup);
  const skylineCount = isShinjuku ? 28 : 24;
  for (let b = 0; b < skylineCount; b++) {
    const side = b % 2 === 0 ? -1 : 1;
    const z = 10 - b * 24;
    const hScale = 0.65 + ((b * 37) % 10) * 0.1;
    const tower = new THREE.Mesh(skylineTowerGeo, skylineMat);
    tower.scale.set(1, hScale, 1);
    const tx = side * (25 + (b % 3) * 4.5);
    tower.position.set(tx, hScale * 9 - 2, z);
    tower.updateMatrix();
    tower.matrixAutoUpdate = false;
    group.add(tower);

    const windowStrip = new THREE.Mesh(skylineWindowGeo, skylineWindowMat);
    windowStrip.position.set(tx - side * 2.5, hScale * 17 - 2, z);
    windowStrip.updateMatrix();
    windowStrip.matrixAutoUpdate = false;
    const redBeacon = new THREE.Mesh(skylineBeaconGeo, aviationBeaconMat);
    redBeacon.position.set(tx, hScale * 21 - 2, z);
    redBeacon.updateMatrix();
    redBeacon.matrixAutoUpdate = false;
    skylineDetailGroup.add(windowStrip, redBeacon);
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
  trainGroup.position.set(8.6, -0.82, trainStartZ);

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
  for (let c = -1; c <= 1; c++) {
    const coach = new THREE.Mesh(coachGeo, trainCarMat);
    coach.position.set(0, 0, c * 14.1);
    coach.castShadow = true;
    trainGroup.add(coach);
  }

  const noseGeo = createShinkansenNoseGeo();
  const nose = new THREE.Mesh(noseGeo, trainWhiteMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 1.35, -23.2);
  trainGroup.add(nose);

  const rearNose = nose.clone();
  rearNose.rotation.x = Math.PI / 2;
  rearNose.position.set(0, 1.35, 23.2);
  trainGroup.add(rearNose);

  // Twin glowing bullet-train headlights on front nose
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef08a,
    emissiveIntensity: 1.75,
  });
  [-0.55, 0.55].forEach((hx) => {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), headlightMat);
    hl.position.set(hx, 1.15, -24.4);
    trainGroup.add(hl);
  });

  const doorGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 2.2),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  doorGlow.rotation.y = -Math.PI / 2;
  doorGlow.position.set(-1.43, 1.32, 0);
  trainGroup.add(doorGlow);

  const doorPanelMat = new THREE.MeshStandardMaterial({
    color: isKawaii ? 0xdb2777 : isSamurai ? 0x7f1d1d : isDrunk ? 0xea580c : isGaijin ? 0x65a30d : isShinjuku ? 0x881337 : 0x1e3a8a,
    roughness: 0.18,
    metalness: 0.55,
  });
  const doorLeft = new THREE.Mesh(createRoundedRectGeo(0.08, 2.2, 0.9, 0.03, 0.01), doorPanelMat);
  const doorRight = new THREE.Mesh(createRoundedRectGeo(0.08, 2.2, 0.9, 0.03, 0.01), doorPanelMat);
  doorLeft.position.set(-1.47, 1.32, -1.25);
  doorRight.position.set(-1.47, 1.32, 1.25);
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
    hNose.position.set(0, 1.35, 9.2);
    [-0.55, 0.55].forEach((hx) => {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), headlightMat);
      hl.position.set(hx, 1.15, 10.6);
      hazardTrainGroup.add(hl);
    });
    hazardTrainGroup.add(hCoach, hNose);
    hazardTrainGroup.position.set(8.0, platformY - 0.82, 0);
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

      // Fumikiri crossing posts & blinking red lights
      const redLights: THREE.Mesh[] = [];
      [-5.9, 5.9].forEach((px) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.2, 10), crossPostMat);
        post.position.set(px, 1.6, 1.9);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.6, 10), crossStripeMat);
        band.position.set(px, 1.6, 1.9);
        const light = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 10, 10),
          new THREE.MeshBasicMaterial({ color: 0xef4444 })
        );
        light.position.set(px, 2.85, 1.72);
        redLights.push(light);
        cWrap.add(post, band, light);
      });

      // Sweeping 2-car Yamanote Express crossing train (runs across X)
      const trainGroupX = new THREE.Group();
      for (let c = -1; c <= 0; c++) {
        const car = new THREE.Mesh(coachGeo, trainCarMat);
        car.rotation.y = Math.PI / 2;
        car.position.set(c * 13.8 + 6.9, 0.05, 0);
        car.castShadow = true;
        trainGroupX.add(car);
      }
      const dir = idx % 2 === 0 ? 1 : -1;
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

  buildPassingExpress(13.8, -55, 36, 0x4ade80);
  buildPassingExpress(16.6, -15, -24, 0x38bdf8);
  buildPassingExpress(-13.8, -80, 42, 0xfb923c);
  buildPassingExpress(-16.6, -25, -28, 0xf472b6);

  interface AmbientLightStreak {
    mesh: THREE.Mesh;
    x: number;
    y: number;
    relZ: number;
    speed: number;
  }
  const ambientStreaks: AmbientLightStreak[] = [];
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
    },
    update: (playerZ: number, elapsed: number, delta: number) => {
      const maxZ = playerZ + chunkBehind;
      const minZ = playerZ - chunkLookahead;
      for (const chunk of chunks) {
        chunk.group.visible = chunk.centerZ <= maxZ && chunk.centerZ >= minZ;
      }
      platformGroup.visible = playerZ < -(totalDistance - Math.max(chunkLookahead + 10, 115));

      if (floorReflector && floorReflector.visible) {
        floorReflector.position.z = playerZ - 35;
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

      textures.escalatorChevron.offset.y -= delta * 2.2;
      const pulse = 0.55 + Math.sin(elapsed * 8) * 0.2;
      escalatorMat.emissiveIntensity = pulse;
      for (const s of animatedChevronStrips) {
        s.position.y = getGroundY(s.parent ? s.parent.position.z : playerZ) + 0.022;
      }
    },
    updateFinaleTrain: (mode, finaleTimer, delta) => {
      if (mode === 'idle') {
        doorLeft.position.z = -1.25;
        doorRight.position.z = 1.25;
        trainGroup.position.z = trainStartZ;
        return;
      }

      const closeT = Math.min(1, finaleTimer / 0.55);
      doorLeft.position.z = THREE.MathUtils.lerp(-1.25, -0.45, closeT);
      doorRight.position.z = THREE.MathUtils.lerp(1.25, 0.45, closeT);

      if (finaleTimer > 0.6) {
        const moveT = finaleTimer - 0.6;
        trainGroup.position.z -= (12 + moveT * 26) * delta;
      }
    },
    triggerTrackHitTrain: (impactZ: number, side: 'left' | 'right' = 'right') => {
      if (!isDrunk && !isGaijin) return;
      hazardTrainGroup.visible = true;
      hazardTrainGroup.position.set(
        side === 'left' ? -8.05 : 8.05,
        platformY - 0.82,
        impactZ - 48
      );
    },
    updateTrackHitTrain: (delta: number) => {
      if (hazardTrainGroup.visible) {
        hazardTrainGroup.position.z += 52 * delta;
      }
    },
    resetTrain: () => {
      doorLeft.position.z = -1.25;
      doorRight.position.z = 1.25;
      trainGroup.position.z = trainStartZ;
      hazardTrainGroup.visible = false;
    },
    dispose: () => {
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
    },
  };
}
