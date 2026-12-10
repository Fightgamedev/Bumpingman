import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { ResolvedQualityTier } from '../types/game';
import {
  preloadStage1NpcGltf,
  type Stage1UpgradedNpcArchetype,
} from './stage1NpcVisualAdapter';
import type { StationTextureSet } from './textures';

export type Stage1TrainPhase =
  | 'arriving'
  | 'doors_opening'
  | 'doors_open'
  | 'doors_closing'
  | 'departing'
  | 'gap';

export interface Stage1TrainSnapshot {
  phase: Stage1TrainPhase;
  trainCenterZ: number;
  doorOpenRatio: number;
}

type CrowdZone = 'right_promenade' | 'left_edge' | 'opposite_platform';

type CommuterRole =
  | 'salaryman'
  | 'phone_commuter'
  | 'tourist'
  | 'sign_reader'
  | 'friend_group'
  | 'train_waiter'
  | 'traveler';

type CommuterBehavior =
  | 'walking'
  | 'idle_wait'
  | 'check_phone'
  | 'take_photo'
  | 'read_sign'
  | 'talking'
  | 'react_chaos';

type PropKind = 'none' | 'briefcase' | 'luggage' | 'shopping_bag' | 'phone' | 'camera';

interface CommuterAgent {
  active: boolean;
  zone: CrowdZone;
  role: CommuterRole;
  behavior: CommuterBehavior;
  baseBehavior: CommuterBehavior;
  propKind: PropKind;

  x: number;
  y: number;
  z: number;
  yaw: number;
  targetYaw: number;
  speed: number;
  walkDirZ: 1 | -1;
  walkPhase: number;
  idlePhase: number;
  scale: number;

  stateTimer: number;
  groupLeaderIdx: number; // -1 if solo, else index of leader in agents[]
  groupOffsetX: number;
  groupOffsetZ: number;

  // Chaos & train reaction state
  chaosTimer: number;
  chaosTargetX: number;
  chaosTargetZ: number;
  chaosIntensity: number;
  headLookYaw: number;
  headLookPitch: number;
  flashTimer: number;
  flashCooldown: number;

  // Per-instance PBR colors
  jacketColor: THREE.Color;
  trouserColor: THREE.Color;
  skinColor: THREE.Color;
  hairColor: THREE.Color;
  bagColor: THREE.Color;
  hasGlasses: boolean;
  isSuitWearer: boolean;
}

interface HeroGlbCommuter {
  archetype: Stage1UpgradedNpcArchetype;
  root: THREE.Group;
  cloned: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  idleAction: THREE.AnimationAction | null;
  walkAction: THREE.AnimationAction | null;
  headBone: THREE.Object3D | null;
  neckBone: THREE.Object3D | null;
  meshes: THREE.Mesh[];
  zone: CrowdZone;
  x: number;
  z: number;
  yaw: number;
  targetYaw: number;
  walkDirZ: 1 | -1;
  speed: number;
  isWalking: boolean;
  stateTimer: number;
  chaosTimer: number;
  chaosTargetX: number;
  chaosTargetZ: number;
  active: boolean;
}

const MAX_INSTANCED = 54;
const MAX_HERO_GLB = 6;
const STATION_FINAL_Z = -512;
const RIGHT_PROMENADE_END_Z = -432; // Clear of Stage 1 final platform boarding bridge

// Pre-allocated scratch math helpers (zero per-frame GC)
const _mat4 = new THREE.Matrix4();
const _subMat4 = new THREE.Matrix4();
const _leftArmMat = new THREE.Matrix4();
const _rightArmMat = new THREE.Matrix4();
const _glassesMat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);

const SKIN_PALETTE = [0xe8b896, 0xdeb08c, 0xd4a17d, 0xf0c7a8];
const HAIR_PALETTE = [0x111827, 0x1e1b18, 0x2c221e, 0x3b2f2f, 0x64748b];
const SUIT_PALETTE = [0x1e293b, 0x0f172a, 0x334155, 0x1e3a5f, 0x27272a];
const CASUAL_PALETTE = [
  0xb48a64, // camel trench
  0x3f6212, // olive jacket
  0x7c2d12, // rust knit
  0x1d4ed8, // cobalt windbreaker
  0x475569, // heather slate
  0x9f1239, // burgundy coat
  0x0f766e, // teal parka
  0xd6d3d1, // cream cardigan
];
const TROUSER_PALETTE = [0x0f172a, 0x1e293b, 0x27272a, 0x334155, 0x4b5563, 0x57534e];
const BAG_PALETTE = [0xdc2626, 0xeab308, 0x2563eb, 0x10b981, 0xf472b6, 0xe2e8f0];

function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function mergeNormalizedGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const prepared = geos.map((g) => {
    const nonIdx = g.index ? g.toNonIndexed() : g.clone();
    if (!nonIdx.getAttribute('normal')) nonIdx.computeVertexNormals();
    if (!nonIdx.getAttribute('uv')) {
      const count = nonIdx.getAttribute('position').count;
      nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    return nonIdx;
  });
  const merged = BufferGeometryUtils.mergeGeometries(prepared, false);
  for (const g of prepared) g.dispose();
  if (!merged) {
    return new THREE.BoxGeometry(0.2, 0.2, 0.2);
  }
  merged.computeBoundingSphere();
  return merged;
}

function createTorsoGeo(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.001, 0.72),
    new THREE.Vector2(0.185, 0.74),
    new THREE.Vector2(0.168, 0.94),
    new THREE.Vector2(0.228, 1.24),
    new THREE.Vector2(0.215, 1.38),
    new THREE.Vector2(0.095, 1.44),
    new THREE.Vector2(0.001, 1.44),
  ];
  const torso = new THREE.LatheGeometry(pts, 14);
  torso.scale(1.02, 1, 0.62);

  // Subtle neck column
  const neck = new THREE.CylinderGeometry(0.064, 0.074, 0.14, 10);
  neck.translate(0, 1.48, 0);

  const merged = mergeNormalizedGeos([torso, neck]);
  torso.dispose();
  neck.dispose();
  return merged;
}

function createLegGeo(): THREE.BufferGeometry {
  // Pivoted at hip (y = 0), extends downward to y = -0.76
  const thighCalf = new THREE.CylinderGeometry(0.084, 0.056, 0.7, 10);
  thighCalf.translate(0, -0.35, 0);
  const shoe = new THREE.BoxGeometry(0.105, 0.075, 0.22);
  shoe.translate(0, -0.725, 0.042);
  const merged = mergeNormalizedGeos([thighCalf, shoe]);
  thighCalf.dispose();
  shoe.dispose();
  return merged;
}

function createArmGeo(): THREE.BufferGeometry {
  // Pivoted at shoulder (y = 0), extends downward to y = -0.52
  const sleeve = new THREE.CapsuleGeometry(0.054, 0.36, 4, 8);
  sleeve.translate(0, -0.24, 0);
  const hand = new THREE.BoxGeometry(0.068, 0.095, 0.055);
  hand.translate(0, -0.49, 0.01);
  const merged = mergeNormalizedGeos([sleeve, hand]);
  sleeve.dispose();
  hand.dispose();
  return merged;
}

function createHairGeo(): THREE.BufferGeometry {
  const crown = new THREE.SphereGeometry(0.174, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.64);
  crown.scale(0.95, 1.06, 1.02);
  crown.translate(0, 0.018, -0.014);
  const backHair = new THREE.CylinderGeometry(0.155, 0.135, 0.14, 10, 1, false, Math.PI * 0.55, Math.PI * 0.9);
  backHair.translate(0, -0.045, -0.025);
  const merged = mergeNormalizedGeos([crown, backHair]);
  crown.dispose();
  backHair.dispose();
  return merged;
}

function createLuggageGeo(): THREE.BufferGeometry {
  const body = new THREE.BoxGeometry(0.24, 0.52, 0.38);
  body.translate(0, 0.31, 0);
  const handlePostL = new THREE.CylinderGeometry(0.012, 0.012, 0.28, 6);
  handlePostL.translate(0, 0.69, -0.1);
  const handlePostR = new THREE.CylinderGeometry(0.012, 0.012, 0.28, 6);
  handlePostR.translate(0, 0.69, 0.1);
  const handleGrip = new THREE.BoxGeometry(0.032, 0.028, 0.22);
  handleGrip.translate(0, 0.83, 0);
  const merged = mergeNormalizedGeos([body, handlePostL, handlePostR, handleGrip]);
  body.dispose();
  handlePostL.dispose();
  handlePostR.dispose();
  handleGrip.dispose();
  return merged;
}

function createShoppingBagGeo(): THREE.BufferGeometry {
  const bag = new THREE.BoxGeometry(0.14, 0.32, 0.26);
  bag.translate(0, -0.18, 0);
  const handle = new THREE.TorusGeometry(0.065, 0.01, 6, 10, Math.PI);
  handle.rotateY(Math.PI / 2);
  handle.translate(0, -0.02, 0);
  const merged = mergeNormalizedGeos([bag, handle]);
  bag.dispose();
  handle.dispose();
  return merged;
}

function isClearOfLeftFixtures(z: number): boolean {
  const chunkIdx = Math.round(-z / 15);
  const chunkZ = -chunkIdx * 15;
  const dz = z - chunkZ;
  // Avoid left columns at zLocal = 0
  if (Math.abs(dz) < 1.35) return false;
  // Avoid granite planters at zLocal = -3.55 on chunks where planters are built
  if ((chunkIdx % 2 === 0 || chunkIdx === 1) && Math.abs(dz - -3.55) < 1.65) {
    return false;
  }
  return true;
}

function isClearOfRightFixtures(x: number, z: number): boolean {
  if (z < RIGHT_PROMENADE_END_Z) return false;
  const chunkIdx = Math.round(-z / 15);
  const chunkZ = -chunkIdx * 15;
  const dz = z - chunkZ;
  if (x > 7.05) {
    // Vending machines on odd/0 chunks, lightbox+bins on even chunks
    if (chunkIdx % 2 === 1 || chunkIdx === 0) {
      if (dz > -3.7 && dz < -0.45) return false;
    } else {
      if (dz > -3.0 && dz < 1.1) return false;
    }
  }
  if (x > 8.45 && Math.abs(dz) < 1.0) return false; // right column at x = 9.05
  return true;
}

/**
 * Lightweight, pooled & GPU-instanced Stage 1 background commuter crowd.
 * Strictly occupies non-gameplay station zones (right concourse promenade,
 * left platform boarding edge outside gameplay lanes, and opposite platform across tracks).
 * Never interferes with player controls, hitboxes, gameplay NPCs, or Stages 2-5.
 */
export class Stage1LivingCrowdSystem {
  private readonly scene: THREE.Scene;
  private readonly root = new THREE.Group();
  private tier: ResolvedQualityTier;
  private active = false;
  private disposed = false;

  private activeInstancedCount = 54;
  private activeHeroCount = 6;
  private aiStrideCounter = 0;

  private readonly agents: CommuterAgent[] = [];
  private readonly heroGlbs: HeroGlbCommuter[] = [];

  // Shared GPU geometries & materials
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];

  private readonly shadowInst: THREE.InstancedMesh;
  private readonly torsoInst: THREE.InstancedMesh;
  private readonly shirtInst: THREE.InstancedMesh;
  private readonly headInst: THREE.InstancedMesh;
  private readonly hairInst: THREE.InstancedMesh;
  private readonly glassesInst: THREE.InstancedMesh;
  private readonly leftArmInst: THREE.InstancedMesh;
  private readonly rightArmInst: THREE.InstancedMesh;
  private readonly leftLegInst: THREE.InstancedMesh;
  private readonly rightLegInst: THREE.InstancedMesh;
  private readonly briefcaseInst: THREE.InstancedMesh;
  private readonly luggageInst: THREE.InstancedMesh;
  private readonly shoppingBagInst: THREE.InstancedMesh;
  private readonly phoneInst: THREE.InstancedMesh;
  private readonly cameraInst: THREE.InstancedMesh;
  private readonly flashInst: THREE.InstancedMesh;

  constructor(
    scene: THREE.Scene,
    textures: StationTextureSet,
    initialTier: ResolvedQualityTier = 'high'
  ) {
    this.scene = scene;
    this.tier = initialTier;
    this.root.name = 'Stage1LivingCrowdRoot';
    this.root.visible = false;
    this.scene.add(this.root);

    // Geometries
    const shadowGeo = new THREE.PlaneGeometry(0.95, 0.95);
    shadowGeo.rotateX(-Math.PI / 2);
    const torsoGeo = createTorsoGeo();
    const shirtGeo = new THREE.BoxGeometry(0.125, 0.28, 0.04);
    const headGeo = new THREE.SphereGeometry(0.165, 12, 10);
    headGeo.scale(0.92, 1.06, 0.97);
    const hairGeo = createHairGeo();
    const glassesGeo = new THREE.BoxGeometry(0.21, 0.044, 0.042);
    const armGeo = createArmGeo();
    const legGeo = createLegGeo();
    const briefcaseGeo = new THREE.BoxGeometry(0.09, 0.26, 0.36);
    briefcaseGeo.translate(0, -0.58, 0.02);
    const luggageGeo = createLuggageGeo();
    const shoppingBagGeo = createShoppingBagGeo();
    const phoneGeo = new THREE.BoxGeometry(0.085, 0.145, 0.018);
    const cameraGeo = new THREE.BoxGeometry(0.14, 0.09, 0.075);
    const flashGeo = new THREE.OctahedronGeometry(0.16, 0);

    this.geos.push(
      shadowGeo,
      torsoGeo,
      shirtGeo,
      headGeo,
      hairGeo,
      glassesGeo,
      armGeo,
      legGeo,
      briefcaseGeo,
      luggageGeo,
      shoppingBagGeo,
      phoneGeo,
      cameraGeo,
      flashGeo
    );

    // Materials (white base color where instanceColor is set so tints apply cleanly)
    const shadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const fabricMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      normalMap: textures.fabricNormal,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughness: 0.78,
      metalness: 0.04,
    });
    const shirtMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.62,
      metalness: 0.02,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.6,
      metalness: 0.0,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.55,
      metalness: 0.08,
    });
    const glassesMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.2,
      metalness: 0.72,
    });
    const trouserMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      normalMap: textures.fabricNormal,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughness: 0.84,
      metalness: 0.04,
    });
    const briefcaseMat = new THREE.MeshStandardMaterial({
      color: 0x2a1810,
      roughness: 0.36,
      metalness: 0.14,
    });
    const luggageMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.34,
      metalness: 0.42,
    });
    const bagMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.42,
      metalness: 0.05,
    });
    const phoneMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x7dd3fc,
      emissiveIntensity: 1.25,
      roughness: 0.18,
    });
    const cameraMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.26,
      metalness: 0.78,
    });
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xfffbeb,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.mats.push(
      shadowMat,
      fabricMat,
      shirtMat,
      skinMat,
      hairMat,
      glassesMat,
      trouserMat,
      briefcaseMat,
      luggageMat,
      bagMat,
      phoneMat,
      cameraMat,
      flashMat
    );

    const makeInst = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      castShadow = false
    ): THREE.InstancedMesh => {
      const m = new THREE.InstancedMesh(geo, mat, MAX_INSTANCED);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.castShadow = castShadow;
      m.receiveShadow = false;
      this.root.add(m);
      return m;
    };

    this.shadowInst = makeInst(shadowGeo, shadowMat, false);
    this.torsoInst = makeInst(torsoGeo, fabricMat, true);
    this.shirtInst = makeInst(shirtGeo, shirtMat, false);
    this.headInst = makeInst(headGeo, skinMat, true);
    this.hairInst = makeInst(hairGeo, hairMat, false);
    this.glassesInst = makeInst(glassesGeo, glassesMat, false);
    this.leftArmInst = makeInst(armGeo, fabricMat, false);
    this.rightArmInst = makeInst(armGeo, fabricMat, false);
    this.leftLegInst = makeInst(legGeo, trouserMat, false);
    this.rightLegInst = makeInst(legGeo, trouserMat, false);
    this.briefcaseInst = makeInst(briefcaseGeo, briefcaseMat, false);
    this.luggageInst = makeInst(luggageGeo, luggageMat, false);
    this.shoppingBagInst = makeInst(shoppingBagGeo, bagMat, false);
    this.phoneInst = makeInst(phoneGeo, phoneMat, false);
    this.cameraInst = makeInst(cameraGeo, cameraMat, false);
    this.flashInst = makeInst(flashGeo, flashMat, false);

    this.initAgentPool();
    this.initHeroGlbPool();
    this.setQualityTier(initialTier);
    this.reset(0);
  }

  private initAgentPool(): void {
    for (let i = 0; i < MAX_INSTANCED; i++) {
      this.agents.push({
        active: true,
        zone: 'right_promenade',
        role: 'salaryman',
        behavior: 'walking',
        baseBehavior: 'walking',
        propKind: 'none',
        x: 6.5,
        y: 0,
        z: -10 - i * 3,
        yaw: Math.PI,
        targetYaw: Math.PI,
        speed: 1.4,
        walkDirZ: -1,
        walkPhase: Math.random() * Math.PI * 2,
        idlePhase: Math.random() * Math.PI * 2,
        scale: 0.94 + (i % 7) * 0.022,
        stateTimer: 2 + (i % 5) * 1.1,
        groupLeaderIdx: -1,
        groupOffsetX: 0,
        groupOffsetZ: 0,
        chaosTimer: 0,
        chaosTargetX: 0,
        chaosTargetZ: 0,
        chaosIntensity: 0,
        headLookYaw: 0,
        headLookPitch: 0,
        flashTimer: 0,
        flashCooldown: 3 + (i % 4) * 1.4,
        jacketColor: new THREE.Color(SUIT_PALETTE[i % SUIT_PALETTE.length]),
        trouserColor: new THREE.Color(TROUSER_PALETTE[i % TROUSER_PALETTE.length]),
        skinColor: new THREE.Color(SKIN_PALETTE[i % SKIN_PALETTE.length]),
        hairColor: new THREE.Color(HAIR_PALETTE[i % HAIR_PALETTE.length]),
        bagColor: new THREE.Color(BAG_PALETTE[i % BAG_PALETTE.length]),
        hasGlasses: i % 3 === 0,
        isSuitWearer: i % 2 === 0,
      });
    }
  }

  private initHeroGlbPool(): void {
    const archetypes: Stage1UpgradedNpcArchetype[] = [
      'salaryman',
      'tourist',
      'headphone_guy',
      'salaryman',
      'tourist',
      'headphone_guy',
    ];
    for (let i = 0; i < MAX_HERO_GLB; i++) {
      const arch = archetypes[i % archetypes.length];
      void preloadStage1NpcGltf(arch).then((gltf) => {
        if (this.disposed || !gltf?.scene || !gltf.animations?.length) return;
        const cloned = SkeletonUtils.clone(gltf.scene);
        const meshes: THREE.Mesh[] = [];
        let headBone: THREE.Object3D | null = null;
        let neckBone: THREE.Object3D | null = null;
        cloned.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.frustumCulled = false;
            mesh.castShadow = this.tier === 'high';
            mesh.receiveShadow = false;
            meshes.push(mesh);
          }
          if (obj.name === 'Head') headBone = obj;
          else if (obj.name === 'Neck') neckBone = obj;
          else if (obj.name === 'NpcProp_RamenBowl') obj.visible = false;
        });
        const mixer = new THREE.AnimationMixer(cloned);
        const clipMap = new Map<string, THREE.AnimationClip>();
        for (const clip of gltf.animations) {
          clipMap.set(clip.name.toLowerCase(), clip);
        }
        const idleClip = clipMap.get('idle');
        const walkClip = clipMap.get('walk');
        const idleAction = idleClip ? mixer.clipAction(idleClip) : null;
        const walkAction = walkClip ? mixer.clipAction(walkClip) : null;
        if (idleAction) {
          idleAction.setLoop(THREE.LoopRepeat, Infinity);
          idleAction.play();
        }
        if (walkAction) {
          walkAction.setLoop(THREE.LoopRepeat, Infinity);
          walkAction.play();
        }

        const slotGroup = new THREE.Group();
        slotGroup.add(cloned);
        this.root.add(slotGroup);

        const zone: CrowdZone = i % 2 === 0 ? 'right_promenade' : 'opposite_platform';
        const isWalk = i % 3 !== 2;
        const z = -12 - i * 15;
        const x = zone === 'right_promenade' ? 6.45 : -15.4;
        const yaw = zone === 'right_promenade' ? (isWalk ? Math.PI : -Math.PI * 0.5) : 0;
        slotGroup.position.set(x, 0, z);
        slotGroup.rotation.y = yaw;
        slotGroup.visible = this.active && i < this.activeHeroCount;

        if (idleAction && walkAction) {
          idleAction.setEffectiveWeight(isWalk ? 0 : 1);
          walkAction.setEffectiveWeight(isWalk ? 1 : 0);
          walkAction.time = (i * 0.37) % Math.max(0.2, walkAction.getClip().duration);
        }

        this.heroGlbs.push({
          archetype: arch,
          root: slotGroup,
          cloned,
          mixer,
          idleAction,
          walkAction,
          headBone,
          neckBone,
          meshes,
          zone,
          x,
          z,
          yaw,
          targetYaw: yaw,
          walkDirZ: i % 2 === 0 ? -1 : 1,
          speed: 1.35 + (i % 3) * 0.25,
          isWalking: isWalk,
          stateTimer: 3 + i * 1.2,
          chaosTimer: 0,
          chaosTargetX: 0,
          chaosTargetZ: 0,
          active: true,
        });
      });
    }
  }

  public setActive(active: boolean): void {
    this.active = active;
    this.root.visible = active;
  }

  public setQualityTier(tier: ResolvedQualityTier): void {
    this.tier = tier;
    if (tier === 'low') {
      this.activeInstancedCount = 16;
      this.activeHeroCount = 0;
    } else if (tier === 'medium') {
      this.activeInstancedCount = 34;
      this.activeHeroCount = 3;
    } else {
      this.activeInstancedCount = MAX_INSTANCED;
      this.activeHeroCount = MAX_HERO_GLB;
    }

    const shadows = tier === 'high';
    this.torsoInst.castShadow = shadows;
    this.headInst.castShadow = shadows;

    const allInsts = [
      this.shadowInst,
      this.torsoInst,
      this.shirtInst,
      this.headInst,
      this.hairInst,
      this.glassesInst,
      this.leftArmInst,
      this.rightArmInst,
      this.leftLegInst,
      this.rightLegInst,
      this.briefcaseInst,
      this.luggageInst,
      this.shoppingBagInst,
      this.phoneInst,
      this.cameraInst,
      this.flashInst,
    ];
    for (const inst of allInsts) {
      inst.count = this.activeInstancedCount;
    }
    for (let i = 0; i < this.heroGlbs.length; i++) {
      const hg = this.heroGlbs[i];
      hg.root.visible = this.active && i < this.activeHeroCount && hg.active;
      for (const m of hg.meshes) {
        m.castShadow = shadows;
      }
    }
  }

  private configureAgentSlot(idx: number, anchorZ: number, spawnAhead: boolean): void {
    const a = this.agents[idx];
    a.chaosTimer = 0;
    a.chaosIntensity = 0;
    a.headLookYaw = 0;
    a.headLookPitch = 0;
    a.flashTimer = 0;
    a.groupLeaderIdx = -1;

    // Distribute zones so all visible station margins feel busy:
    // ~42% right promenade (if before platform zone), ~22% left platform edge, ~36% opposite platform
    let z = spawnAhead
      ? anchorZ - (36 + ((idx * 17) % 62) + Math.random() * 14)
      : anchorZ + 6 - ((idx * 11) % 88);
    if (z < STATION_FINAL_Z) {
      z = anchorZ - (12 + Math.random() * 28);
    }
    z = Math.max(STATION_FINAL_Z, Math.min(8, z));

    const allowRight = z > RIGHT_PROMENADE_END_Z;
    const mod = idx % 9;
    if (allowRight && (mod === 0 || mod === 1 || mod === 4 || mod === 6)) {
      a.zone = 'right_promenade';
    } else if (mod === 2 || mod === 7) {
      a.zone = 'left_edge';
    } else {
      a.zone = 'opposite_platform';
    }

    // Friend-group pairing: link selected consecutive agents into pairs
    const isPairedFollower = idx % 7 === 4 && idx > 0 && this.agents[idx - 1].zone === a.zone;

    if (a.zone === 'right_promenade') {
      const sub = idx % 6;
      if (sub === 0) {
        a.role = 'salaryman';
        a.baseBehavior = 'walking';
        a.propKind = 'briefcase';
        a.isSuitWearer = true;
        a.x = 6.2 + (idx % 3) * 0.28;
        a.walkDirZ = idx % 2 === 0 ? -1 : 1;
        a.speed = 1.45 + (idx % 4) * 0.14;
      } else if (sub === 1) {
        a.role = 'tourist';
        a.baseBehavior = 'take_photo';
        a.propKind = 'camera';
        a.isSuitWearer = false;
        a.x = 7.55 + (idx % 2) * 0.55;
        // Nudge away from vending machines/lightboxes
        if (!isClearOfRightFixtures(a.x, z)) z += 3.8;
        a.walkDirZ = -1;
        a.speed = 0.85;
        a.targetYaw = -Math.PI * 0.5 + (Math.random() - 0.5) * 0.35;
      } else if (sub === 2) {
        a.role = 'phone_commuter';
        a.baseBehavior = idx % 2 === 0 ? 'check_phone' : 'walking';
        a.propKind = 'phone';
        a.isSuitWearer = idx % 2 === 0;
        a.x = 6.65;
        a.walkDirZ = 1;
        a.speed = 1.05;
        a.targetYaw = a.baseBehavior === 'check_phone' ? -Math.PI * 0.5 : 0;
      } else if (sub === 3) {
        a.role = 'traveler';
        a.baseBehavior = 'walking';
        a.propKind = idx % 2 === 0 ? 'luggage' : 'shopping_bag';
        a.isSuitWearer = false;
        a.x = 6.32;
        a.walkDirZ = -1;
        a.speed = 1.2 + (idx % 3) * 0.12;
      } else if (sub === 4) {
        a.role = 'friend_group';
        a.baseBehavior = isPairedFollower ? 'talking' : idx % 2 === 0 ? 'walking' : 'talking';
        a.propKind = idx % 2 === 0 ? 'shopping_bag' : 'none';
        a.isSuitWearer = false;
        a.x = isPairedFollower ? this.agents[idx - 1].x + 0.56 : 6.28;
        if (isPairedFollower) {
          a.groupLeaderIdx = idx - 1;
          a.groupOffsetX = 0.56;
          a.groupOffsetZ = 0.22;
          z = this.agents[idx - 1].z + 0.22;
          a.baseBehavior = this.agents[idx - 1].baseBehavior;
          a.walkDirZ = this.agents[idx - 1].walkDirZ;
          a.speed = this.agents[idx - 1].speed;
        } else {
          a.walkDirZ = -1;
          a.speed = 1.12;
        }
      } else {
        a.role = 'sign_reader';
        a.baseBehavior = 'read_sign';
        a.propKind = 'briefcase';
        a.isSuitWearer = true;
        a.x = 6.85;
        a.walkDirZ = -1;
        a.speed = 1.0;
        a.targetYaw = -Math.PI * 0.65;
      }
      if (a.baseBehavior === 'walking') {
        a.targetYaw = a.walkDirZ < 0 ? Math.PI : 0;
      }
    } else if (a.zone === 'left_edge') {
      // Safe platform queue/sign margin strictly between -6.12 and -5.78
      for (let attempt = 0; attempt < 6; attempt++) {
        if (isClearOfLeftFixtures(z)) break;
        z -= 1.85;
      }
      const sub = idx % 4;
      a.x = -5.98 + (idx % 3) * 0.1;
      if (sub === 0 || sub === 1) {
        a.role = 'train_waiter';
        a.baseBehavior = 'idle_wait';
        a.propKind = idx % 2 === 0 ? 'briefcase' : 'shopping_bag';
        a.isSuitWearer = idx % 2 === 0;
        a.speed = 1.1;
        a.targetYaw = -Math.PI * 0.5 + (Math.random() - 0.5) * 0.25; // Facing left commuter train
      } else if (sub === 2) {
        a.role = 'phone_commuter';
        a.baseBehavior = 'check_phone';
        a.propKind = 'phone';
        a.isSuitWearer = true;
        a.speed = 1.0;
        a.targetYaw = -Math.PI * 0.58;
      } else {
        a.role = 'sign_reader';
        a.baseBehavior = 'read_sign';
        a.propKind = 'luggage';
        a.isSuitWearer = false;
        a.speed = 0.95;
        a.targetYaw = Math.PI * 0.85; // Looking up toward JR overhead sign
      }
    } else {
      // Opposite Platform (x in [-17.2, -14.2])
      const sub = idx % 5;
      if (sub === 0) {
        a.role = 'train_waiter';
        a.baseBehavior = 'idle_wait';
        a.propKind = idx % 2 === 0 ? 'briefcase' : 'none';
        a.isSuitWearer = true;
        a.x = -14.35 - (idx % 2) * 0.35;
        a.speed = 1.15;
        a.targetYaw = Math.PI * 0.5; // Facing tracks (+X)
      } else if (sub === 1) {
        a.role = 'salaryman';
        a.baseBehavior = 'walking';
        a.propKind = 'briefcase';
        a.isSuitWearer = true;
        a.x = -15.4 - (idx % 3) * 0.55;
        a.walkDirZ = idx % 2 === 0 ? -1 : 1;
        a.speed = 1.48 + (idx % 3) * 0.16;
        a.targetYaw = a.walkDirZ < 0 ? Math.PI : 0;
      } else if (sub === 2) {
        a.role = 'tourist';
        a.baseBehavior = 'take_photo';
        a.propKind = 'camera';
        a.isSuitWearer = false;
        a.x = -14.8;
        a.speed = 0.95;
        a.targetYaw = Math.PI * 0.38;
      } else if (sub === 3) {
        a.role = 'traveler';
        a.baseBehavior = 'walking';
        a.propKind = idx % 2 === 0 ? 'luggage' : 'shopping_bag';
        a.isSuitWearer = false;
        a.x = -16.1;
        a.walkDirZ = idx % 2 === 0 ? 1 : -1;
        a.speed = 1.15;
        a.targetYaw = a.walkDirZ < 0 ? Math.PI : 0;
      } else {
        a.role = 'friend_group';
        a.baseBehavior = 'talking';
        a.propKind = 'phone';
        a.isSuitWearer = false;
        a.x = -15.9;
        a.speed = 1.05;
        a.targetYaw = idx % 2 === 0 ? 0.3 : -2.8;
      }
    }

    a.z = z;
    a.y = 0;
    a.behavior = a.baseBehavior;
    a.yaw = a.targetYaw;
    a.stateTimer = 2.0 + Math.random() * 4.5;

    const jHex = a.isSuitWearer
      ? SUIT_PALETTE[(idx * 3) % SUIT_PALETTE.length]
      : CASUAL_PALETTE[(idx * 5) % CASUAL_PALETTE.length];
    a.jacketColor.setHex(jHex);
    a.trouserColor.setHex(TROUSER_PALETTE[(idx * 2) % TROUSER_PALETTE.length]);
    a.skinColor.setHex(SKIN_PALETTE[idx % SKIN_PALETTE.length]);
    a.hairColor.setHex(HAIR_PALETTE[(idx * 3) % HAIR_PALETTE.length]);
    a.bagColor.setHex(BAG_PALETTE[idx % BAG_PALETTE.length]);
    a.hasGlasses = a.isSuitWearer ? idx % 2 === 0 : idx % 4 === 0;
  }

  public reset(playerZ = 0): void {
    for (let i = 0; i < MAX_INSTANCED; i++) {
      this.configureAgentSlot(i, playerZ, false);
    }
    for (let i = 0; i < this.heroGlbs.length; i++) {
      const hg = this.heroGlbs[i];
      hg.chaosTimer = 0;
      hg.zone = i % 2 === 0 ? 'right_promenade' : 'opposite_platform';
      hg.z = Math.max(RIGHT_PROMENADE_END_Z, playerZ - 14 - i * 16);
      hg.x = hg.zone === 'right_promenade' ? 6.42 : -15.4;
      hg.root.position.set(hg.x, 0, hg.z);
    }
  }

  public notifyChaosEvent(worldPos: THREE.Vector3, intensity = 1.0): void {
    if (!this.active) return;

    const maxRadiusSq = 18 * 18;
    for (let i = 0; i < this.activeInstancedCount; i++) {
      const a = this.agents[i];
      const dx = worldPos.x - a.x;
      const dz = worldPos.z - a.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > maxRadiusSq) continue;

      a.chaosTimer = 1.15 + Math.min(1.1, intensity * 0.45);
      a.chaosTargetX = worldPos.x;
      a.chaosTargetZ = worldPos.z;
      a.chaosIntensity = Math.min(1.5, Math.max(0.5, intensity));
      a.behavior = 'react_chaos';
    }

    for (let i = 0; i < this.activeHeroCount && i < this.heroGlbs.length; i++) {
      const hg = this.heroGlbs[i];
      const dx = worldPos.x - hg.x;
      const dz = worldPos.z - hg.z;
      if (dx * dx + dz * dz > maxRadiusSq) continue;
      hg.chaosTimer = 1.4;
      hg.chaosTargetX = worldPos.x;
      hg.chaosTargetZ = worldPos.z;
    }
  }

  private updateAgentBehavior(
    idx: number,
    dt: number,
    elapsed: number,
    playerZ: number,
    trainState?: Stage1TrainSnapshot | null
  ): void {
    const a = this.agents[idx];

    // Recycle commuters far behind or too far ahead into player's live station window
    if (a.z > playerZ + 18 || a.z < playerZ - 112) {
      this.configureAgentSlot(idx, playerZ, true);
    }

    if (a.flashTimer > 0) {
      a.flashTimer = Math.max(0, a.flashTimer - dt);
    }

    // 1. Handle chaos / chain-reaction glance behavior
    if (a.chaosTimer > 0) {
      a.chaosTimer -= dt;
      const angleToChaos = Math.atan2(a.chaosTargetX - a.x, a.chaosTargetZ - a.z);
      const localRel = normalizeAngle(angleToChaos - a.yaw);
      a.headLookYaw = THREE.MathUtils.damp(
        a.headLookYaw,
        THREE.MathUtils.clamp(localRel, -0.95, 0.95),
        14,
        dt
      );
      a.headLookPitch = THREE.MathUtils.damp(a.headLookPitch, -0.08, 12, dt);
      a.targetYaw = a.yaw + localRel * 0.35;

      // Tourists snap a photo of the commotion!
      if (a.role === 'tourist' && a.flashCooldown <= 0 && this.tier !== 'low') {
        a.flashTimer = 0.14;
        a.flashCooldown = 4.2;
      }

      if (a.chaosTimer <= 0) {
        a.behavior = a.baseBehavior;
      }
    } else {
      // 2. Ambient state machine transitions
      a.stateTimer -= dt;
      if (a.stateTimer <= 0) {
        if (a.role === 'salaryman' || a.role === 'traveler') {
          if (a.behavior === 'walking') {
            a.behavior = idx % 2 === 0 ? 'check_phone' : 'idle_wait';
            a.stateTimer = 1.6 + Math.random() * 2.2;
          } else {
            if (Math.random() < 0.25) a.walkDirZ = a.walkDirZ === -1 ? 1 : -1;
            a.behavior = 'walking';
            a.targetYaw = a.walkDirZ < 0 ? Math.PI : 0;
            a.stateTimer = 4.0 + Math.random() * 5.0;
          }
        } else if (a.role === 'tourist') {
          if (a.behavior === 'take_photo') {
            a.behavior = 'walking';
            a.targetYaw = a.walkDirZ < 0 ? Math.PI : 0;
            a.stateTimer = 2.6 + Math.random() * 3.0;
          } else {
            a.behavior = 'take_photo';
            a.targetYaw =
              a.zone === 'right_promenade'
                ? -Math.PI * 0.5 + (Math.random() - 0.5) * 0.4
                : Math.PI * 0.42 + (Math.random() - 0.5) * 0.4;
            a.stateTimer = 2.5 + Math.random() * 2.8;
          }
        } else if (a.role === 'phone_commuter') {
          if (a.zone === 'left_edge') {
            a.behavior = Math.random() < 0.7 ? 'check_phone' : 'idle_wait';
          } else {
            a.behavior = a.behavior === 'check_phone' ? 'walking' : 'check_phone';
            if (a.behavior === 'walking') a.targetYaw = a.walkDirZ < 0 ? Math.PI : 0;
          }
          a.stateTimer = 2.4 + Math.random() * 3.2;
        } else if (a.role === 'sign_reader') {
          a.behavior = a.behavior === 'read_sign' ? 'walking' : 'read_sign';
          if (a.zone === 'left_edge') a.behavior = 'read_sign';
          a.targetYaw = a.behavior === 'walking' ? (a.walkDirZ < 0 ? Math.PI : 0) : Math.PI * 0.82;
          a.stateTimer = 2.5 + Math.random() * 3.0;
        } else if (a.role === 'friend_group') {
          if (a.groupLeaderIdx >= 0 && a.groupLeaderIdx < this.activeInstancedCount) {
            const leader = this.agents[a.groupLeaderIdx];
            a.behavior = leader.behavior;
            a.walkDirZ = leader.walkDirZ;
            a.speed = leader.speed;
            a.targetYaw =
              leader.behavior === 'talking'
                ? Math.atan2(leader.x - a.x, leader.z - a.z)
                : leader.targetYaw;
          } else {
            a.behavior = a.behavior === 'walking' ? 'talking' : 'walking';
            a.targetYaw = a.behavior === 'walking' ? (a.walkDirZ < 0 ? Math.PI : 0) : -Math.PI * 0.4;
          }
          a.stateTimer = 2.8 + Math.random() * 3.5;
        } else {
          // train_waiter
          a.behavior = 'idle_wait';
          a.stateTimer = 3.0 + Math.random() * 3.0;
        }
      }

      // 3. Natural head look targets & camera flashes
      let desiredHeadYaw = Math.sin(elapsed * 0.9 + a.idlePhase) * 0.26;
      let desiredHeadPitch = 0;

      if (a.behavior === 'check_phone') {
        desiredHeadYaw = Math.sin(elapsed * 0.7 + a.idlePhase) * 0.08;
        desiredHeadPitch = 0.34;
      } else if (a.behavior === 'read_sign') {
        desiredHeadYaw = Math.sin(elapsed * 0.6 + a.idlePhase) * 0.2;
        desiredHeadPitch = -0.32;
      } else if (a.behavior === 'take_photo') {
        desiredHeadPitch = -0.14;
        if (this.tier !== 'low') {
          a.flashCooldown -= dt;
          if (a.flashCooldown <= 0) {
            a.flashTimer = 0.14;
            a.flashCooldown = 3.2 + Math.random() * 3.8;
          }
        }
      } else if (a.zone === 'left_edge' && trainState) {
        // Watch arriving/open JR commuter train
        if (trainState.phase === 'arriving') {
          const ang = Math.atan2(-8.9 - a.x, trainState.trainCenterZ - a.z);
          desiredHeadYaw = THREE.MathUtils.clamp(normalizeAngle(ang - a.yaw), -0.85, 0.85);
        } else if (trainState.phase === 'doors_open' || trainState.phase === 'doors_opening') {
          desiredHeadYaw = Math.sin(elapsed * 1.4 + a.idlePhase) * 0.15;
        }
      }

      a.headLookYaw = THREE.MathUtils.damp(a.headLookYaw, desiredHeadYaw, 7, dt);
      a.headLookPitch = THREE.MathUtils.damp(a.headLookPitch, desiredHeadPitch, 7, dt);
    }

    // 4. Locomotion & boundary safety
    if (a.behavior === 'walking') {
      const nextZ = a.z + a.walkDirZ * a.speed * dt;
      if (a.zone === 'right_promenade' && nextZ < RIGHT_PROMENADE_END_Z + 2) {
        a.walkDirZ = 1;
        a.targetYaw = 0;
      } else if (nextZ < STATION_FINAL_Z + 4) {
        a.walkDirZ = 1;
        a.targetYaw = 0;
      } else if (nextZ > 10) {
        a.walkDirZ = -1;
        a.targetYaw = Math.PI;
      }
      a.z += a.walkDirZ * a.speed * dt;
      a.walkPhase += a.speed * 3.6 * dt;
    }

    const yawDiff = normalizeAngle(a.targetYaw - a.yaw);
    a.yaw = normalizeAngle(a.yaw + yawDiff * Math.min(1, 7.5 * dt));
  }

  private writeAgentInstances(idx: number, elapsed: number): void {
    const a = this.agents[idx];
    const s = a.scale;
    const isWalking = a.behavior === 'walking';
    const isReacting = a.behavior === 'react_chaos';
    const stride = isWalking ? Math.sin(a.walkPhase) * 0.62 : 0;
    const bob = isWalking ? Math.abs(Math.sin(a.walkPhase)) * 0.045 : 0;
    const flinchTilt = isReacting ? -0.14 * a.chaosIntensity : 0;

    // 1. Contact shadow
    _pos.set(a.x, 0.024, a.z);
    _quat.identity();
    _scale.setScalar(s);
    _mat4.compose(_pos, _quat, _scale);
    this.shadowInst.setMatrixAt(idx, _mat4);

    // Character root transform
    _pos.set(a.x, bob, a.z);
    _euler.set(flinchTilt, a.yaw, 0);
    _quat.setFromEuler(_euler);
    _scale.setScalar(s);
    _mat4.compose(_pos, _quat, _scale);

    // 2. Torso
    this.torsoInst.setMatrixAt(idx, _mat4);
    this.torsoInst.setColorAt(idx, a.jacketColor);

    // 3. Shirt/tie accent on chest front
    if (a.isSuitWearer) {
      _subMat4.makeTranslation(0, 1.24, 0.135);
      _subMat4.premultiply(_mat4);
      this.shirtInst.setMatrixAt(idx, _subMat4);
    } else {
      this.shirtInst.setMatrixAt(idx, _zeroMatrix);
    }

    // 4. Head + Hair + Glasses
    _euler.set(a.headLookPitch, a.headLookYaw, 0);
    _quat.setFromEuler(_euler);
    _pos.set(0, 1.66, 0);
    _scale.set(1, 1, 1);
    _subMat4.compose(_pos, _quat, _scale);
    _subMat4.premultiply(_mat4);

    this.headInst.setMatrixAt(idx, _subMat4);
    this.headInst.setColorAt(idx, a.skinColor);
    this.hairInst.setMatrixAt(idx, _subMat4);
    this.hairInst.setColorAt(idx, a.hairColor);

    if (a.hasGlasses) {
      _pos.set(0, 0.02, 0.142);
      _quat.identity();
      _scale.set(1, 1, 1);
      _glassesMat.compose(_pos, _quat, _scale);
      _glassesMat.premultiply(_subMat4);
      this.glassesInst.setMatrixAt(idx, _glassesMat);
    } else {
      this.glassesInst.setMatrixAt(idx, _zeroMatrix);
    }

    // 5. Left & Right Legs
    _euler.set(-stride, 0, 0);
    _quat.setFromEuler(_euler);
    _pos.set(-0.12, 0.76, 0);
    _scale.set(1, 1, 1);
    _subMat4.compose(_pos, _quat, _scale);
    _subMat4.premultiply(_mat4);
    this.leftLegInst.setMatrixAt(idx, _subMat4);
    this.leftLegInst.setColorAt(idx, a.trouserColor);

    _euler.set(stride, 0, 0);
    _quat.setFromEuler(_euler);
    _pos.set(0.12, 0.76, 0);
    _subMat4.compose(_pos, _quat, _scale);
    _subMat4.premultiply(_mat4);
    this.rightLegInst.setMatrixAt(idx, _subMat4);
    this.rightLegInst.setColorAt(idx, a.trouserColor);

    // 6. Left & Right Arms (natural commuter poses per behavior)
    let leftArmRx = stride * 0.75;
    let leftArmRz = -0.07;
    let rightArmRx = -stride * 0.75;
    let rightArmRz = 0.07;

    if (a.behavior === 'check_phone') {
      rightArmRx = -0.68;
      rightArmRz = -0.26;
      leftArmRx = 0.08;
    } else if (a.behavior === 'take_photo') {
      leftArmRx = -0.84;
      leftArmRz = 0.26;
      rightArmRx = -0.84;
      rightArmRz = -0.26;
    } else if (a.behavior === 'talking') {
      rightArmRx = -0.32 + Math.sin(elapsed * 4.2 + a.idlePhase) * 0.14;
      leftArmRx = -0.14 + Math.cos(elapsed * 3.1 + a.idlePhase) * 0.08;
    } else if (isReacting) {
      leftArmRx = -0.44;
      leftArmRz = -0.24;
      rightArmRx = -0.44;
      rightArmRz = 0.24;
    } else if (!isWalking) {
      leftArmRx = Math.sin(elapsed * 1.1 + a.idlePhase) * 0.05;
      rightArmRx = -Math.sin(elapsed * 1.1 + a.idlePhase) * 0.05;
    }

    _euler.set(leftArmRx, 0, leftArmRz);
    _quat.setFromEuler(_euler);
    _pos.set(-0.275, 1.36, 0);
    _scale.set(1, 1, 1);
    _leftArmMat.compose(_pos, _quat, _scale);
    _leftArmMat.premultiply(_mat4);
    this.leftArmInst.setMatrixAt(idx, _leftArmMat);
    this.leftArmInst.setColorAt(idx, a.jacketColor);

    _euler.set(rightArmRx, 0, rightArmRz);
    _quat.setFromEuler(_euler);
    _pos.set(0.275, 1.36, 0);
    _rightArmMat.compose(_pos, _quat, _scale);
    _rightArmMat.premultiply(_mat4);
    this.rightArmInst.setMatrixAt(idx, _rightArmMat);
    this.rightArmInst.setColorAt(idx, a.jacketColor);

    // 7. Props
    if (a.propKind === 'briefcase') {
      this.briefcaseInst.setMatrixAt(idx, _rightArmMat);
    } else {
      this.briefcaseInst.setMatrixAt(idx, _zeroMatrix);
    }

    if (a.propKind === 'luggage') {
      _pos.set(-0.36, 0, -0.22);
      _quat.identity();
      _scale.set(1, 1, 1);
      _subMat4.compose(_pos, _quat, _scale);
      _subMat4.premultiply(_mat4);
      this.luggageInst.setMatrixAt(idx, _subMat4);
      this.luggageInst.setColorAt(idx, a.bagColor);
    } else {
      this.luggageInst.setMatrixAt(idx, _zeroMatrix);
    }

    if (a.propKind === 'shopping_bag') {
      _pos.set(-0.02, -0.45, 0.02);
      _quat.identity();
      _scale.set(1, 1, 1);
      _subMat4.compose(_pos, _quat, _scale);
      _subMat4.premultiply(_leftArmMat);
      this.shoppingBagInst.setMatrixAt(idx, _subMat4);
      this.shoppingBagInst.setColorAt(idx, a.bagColor);
    } else {
      this.shoppingBagInst.setMatrixAt(idx, _zeroMatrix);
    }

    if (a.propKind === 'phone' || a.behavior === 'check_phone') {
      if (a.behavior === 'check_phone') {
        _pos.set(0.12, 1.24, 0.25);
        _euler.set(-0.55, 0.15, 0);
        _quat.setFromEuler(_euler);
        _scale.set(1, 1, 1);
        _subMat4.compose(_pos, _quat, _scale);
        _subMat4.premultiply(_mat4);
        this.phoneInst.setMatrixAt(idx, _subMat4);
      } else {
        this.phoneInst.setMatrixAt(idx, _zeroMatrix);
      }
    } else {
      this.phoneInst.setMatrixAt(idx, _zeroMatrix);
    }

    if (a.behavior === 'take_photo') {
      _pos.set(0, 1.38, 0.27);
      _quat.identity();
      _scale.set(1, 1, 1);
      _subMat4.compose(_pos, _quat, _scale);
      _subMat4.premultiply(_mat4);
      this.cameraInst.setMatrixAt(idx, _subMat4);
    } else {
      this.cameraInst.setMatrixAt(idx, _zeroMatrix);
    }

    if (a.flashTimer > 0) {
      const flashScale = 0.6 + (a.flashTimer / 0.14) * 1.1;
      _pos.set(0, 1.42, 0.38);
      _quat.identity();
      _scale.setScalar(flashScale);
      _subMat4.compose(_pos, _quat, _scale);
      _subMat4.premultiply(_mat4);
      this.flashInst.setMatrixAt(idx, _subMat4);
    } else {
      this.flashInst.setMatrixAt(idx, _zeroMatrix);
    }
  }

  private updateHeroGlbs(dt: number, elapsed: number, playerZ: number): void {
    for (let i = 0; i < this.heroGlbs.length; i++) {
      const hg = this.heroGlbs[i];
      const shouldShow = this.active && i < this.activeHeroCount && hg.active;
      hg.root.visible = shouldShow;
      if (!shouldShow) continue;

      if (hg.z > playerZ + 18 || hg.z < playerZ - 108) {
        hg.z = Math.max(
          hg.zone === 'right_promenade' ? RIGHT_PROMENADE_END_Z + 8 : STATION_FINAL_Z + 10,
          playerZ - (42 + i * 14)
        );
      }

      if (hg.chaosTimer > 0) {
        hg.chaosTimer -= dt;
      } else {
        hg.stateTimer -= dt;
        if (hg.stateTimer <= 0) {
          hg.isWalking = !hg.isWalking;
          hg.stateTimer = 3.2 + Math.random() * 4.0;
          if (!hg.isWalking) {
            hg.targetYaw = hg.zone === 'right_promenade' ? -Math.PI * 0.5 : Math.PI * 0.5;
          } else {
            if (Math.random() < 0.3) hg.walkDirZ = hg.walkDirZ === -1 ? 1 : -1;
            hg.targetYaw = hg.walkDirZ < 0 ? Math.PI : 0;
          }
        }
      }

      if (hg.isWalking && hg.chaosTimer <= 0) {
        hg.z += hg.walkDirZ * hg.speed * dt;
        const minZ = hg.zone === 'right_promenade' ? RIGHT_PROMENADE_END_Z + 4 : STATION_FINAL_Z + 6;
        if (hg.z < minZ) {
          hg.walkDirZ = 1;
          hg.targetYaw = 0;
        } else if (hg.z > 10) {
          hg.walkDirZ = -1;
          hg.targetYaw = Math.PI;
        }
      }

      hg.yaw = normalizeAngle(hg.yaw + normalizeAngle(hg.targetYaw - hg.yaw) * Math.min(1, 6 * dt));
      hg.root.position.set(hg.x, 0, hg.z);
      hg.root.rotation.y = hg.yaw;

      if (hg.idleAction && hg.walkAction) {
        const walkGoal = hg.isWalking && hg.chaosTimer <= 0 ? 1 : 0;
        const curWalk = hg.walkAction.getEffectiveWeight();
        const nextWalk = THREE.MathUtils.damp(curWalk, walkGoal, 9, dt);
        hg.walkAction.setEffectiveWeight(nextWalk);
        hg.idleAction.setEffectiveWeight(1 - nextWalk);
      }

      hg.mixer.update(dt);

      if (hg.headBone) {
        if (hg.chaosTimer > 0) {
          const ang = Math.atan2(hg.chaosTargetX - hg.x, hg.chaosTargetZ - hg.z);
          const rel = THREE.MathUtils.clamp(normalizeAngle(ang - hg.yaw), -0.85, 0.85);
          hg.headBone.rotation.y += rel * 0.65;
          if (hg.neckBone) hg.neckBone.rotation.y += rel * 0.35;
        } else if (!hg.isWalking) {
          hg.headBone.rotation.y += Math.sin(elapsed * 0.8 + i) * 0.25;
        }
      }
    }
  }

  public update(
    delta: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    trainState?: Stage1TrainSnapshot | null
  ): void {
    if (!this.active || this.disposed) return;

    const dt = Math.min(0.05, Math.max(0.0001, delta));
    const playerZ = playerPos.z;
    this.aiStrideCounter = (this.aiStrideCounter + 1) % 2;

    for (let i = 0; i < this.activeInstancedCount; i++) {
      // On low tier, stagger AI updates across frames for mobile efficiency while keeping transforms smooth
      if (this.tier !== 'low' || (i % 2 === this.aiStrideCounter)) {
        const stepDt = this.tier === 'low' ? dt * 2 : dt;
        this.updateAgentBehavior(i, stepDt, elapsed, playerZ, trainState);
      } else if (this.agents[i].behavior === 'walking') {
        this.agents[i].z += this.agents[i].walkDirZ * this.agents[i].speed * dt;
        this.agents[i].walkPhase += this.agents[i].speed * 3.6 * dt;
      }
      this.writeAgentInstances(i, elapsed);
    }

    this.shadowInst.instanceMatrix.needsUpdate = true;
    this.torsoInst.instanceMatrix.needsUpdate = true;
    this.shirtInst.instanceMatrix.needsUpdate = true;
    this.headInst.instanceMatrix.needsUpdate = true;
    this.hairInst.instanceMatrix.needsUpdate = true;
    this.glassesInst.instanceMatrix.needsUpdate = true;
    this.leftArmInst.instanceMatrix.needsUpdate = true;
    this.rightArmInst.instanceMatrix.needsUpdate = true;
    this.leftLegInst.instanceMatrix.needsUpdate = true;
    this.rightLegInst.instanceMatrix.needsUpdate = true;
    this.briefcaseInst.instanceMatrix.needsUpdate = true;
    this.luggageInst.instanceMatrix.needsUpdate = true;
    this.shoppingBagInst.instanceMatrix.needsUpdate = true;
    this.phoneInst.instanceMatrix.needsUpdate = true;
    this.cameraInst.instanceMatrix.needsUpdate = true;
    this.flashInst.instanceMatrix.needsUpdate = true;

    if (this.torsoInst.instanceColor) this.torsoInst.instanceColor.needsUpdate = true;
    if (this.headInst.instanceColor) this.headInst.instanceColor.needsUpdate = true;
    if (this.hairInst.instanceColor) this.hairInst.instanceColor.needsUpdate = true;
    if (this.leftArmInst.instanceColor) this.leftArmInst.instanceColor.needsUpdate = true;
    if (this.rightArmInst.instanceColor) this.rightArmInst.instanceColor.needsUpdate = true;
    if (this.leftLegInst.instanceColor) this.leftLegInst.instanceColor.needsUpdate = true;
    if (this.rightLegInst.instanceColor) this.rightLegInst.instanceColor.needsUpdate = true;
    if (this.luggageInst.instanceColor) this.luggageInst.instanceColor.needsUpdate = true;
    if (this.shoppingBagInst.instanceColor) this.shoppingBagInst.instanceColor.needsUpdate = true;

    this.updateHeroGlbs(dt, elapsed, playerZ);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const hg of this.heroGlbs) {
      hg.mixer.stopAllAction();
      hg.root.removeFromParent();
    }
    this.heroGlbs.length = 0;

    this.root.removeFromParent();
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    this.geos.length = 0;
    this.mats.length = 0;
  }
}
