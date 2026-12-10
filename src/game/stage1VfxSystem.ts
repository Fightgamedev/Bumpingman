import * as THREE from 'three';
import { ResolvedQualityTier } from '../types/game';
import { RunnerNpc } from './npcSystem';
import { StationTextureSet } from './textures';

export type Stage1ImpactStrength =
  | 'light'
  | 'medium'
  | 'heavy'
  | 'sumo'
  | 'comedian'
  | 'foul';

export interface Stage1CollisionImpactOpts {
  pos: THREE.Vector3;
  dirX: number;
  dirZ: number;
  strength: Stage1ImpactStrength;
  combo: number;
  isDash: boolean;
  isFever: boolean;
  isPerfect?: boolean;
  comedianGag?: string | null;
}

export interface Stage1ChainReactionOpts {
  sourcePos: THREE.Vector3;
  victimPos: THREE.Vector3;
  chainDepth: number;
  chainImpactIndex: number;
  reactionKind: 'knocked' | 'stumbled' | 'heavy_ricochet';
  combo: number;
}

export interface Stage1SprintEffectOpts {
  pos: THREE.Vector3;
  groundY: number;
  forwardSpeed: number;
  isSprinting: boolean;
  isDash: boolean;
  isFever: boolean;
  isGrounded: boolean;
  isSliding: boolean;
  combo: number;
  delta: number;
}

interface SparkInstance {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  width: number;
  length: number;
  gravity: number;
  drag: number;
  r: number;
  g: number;
  b: number;
}

interface DustInstance {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  startScale: number;
  endScale: number;
  rotX: number;
  rotY: number;
  r: number;
  g: number;
  b: number;
}

interface RingInstance {
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  age: number;
  life: number;
  startScale: number;
  endScale: number;
  r: number;
  g: number;
  b: number;
}

interface FlashInstance {
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
  startScale: number;
  endScale: number;
  r: number;
  g: number;
  b: number;
}

interface ComicSpriteSlot {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  active: boolean;
  age: number;
  duration: number;
  baseScale: number;
  riseSpeed: number;
}

interface TrackedAirNpc {
  hitToken: number;
  prevY: number;
  prevVy: number;
  trailCooldown: number;
  hasEmittedGroundHit: boolean;
  hasEmittedLaunch: boolean;
  seenFrame: number;
}

interface TierLimits {
  maxSparks: number;
  maxDust: number;
  maxRings: number;
  maxFlashes: number;
  maxSprites: number;
  airTrailInterval: number;
  sparkScaleMul: number;
  enableSprintStreaks: boolean;
}

const TIER_LIMITS: Record<ResolvedQualityTier, TierLimits> = {
  low: {
    maxSparks: 56,
    maxDust: 32,
    maxRings: 16,
    maxFlashes: 12,
    maxSprites: 4,
    airTrailInterval: 0.11,
    sparkScaleMul: 0.55,
    enableSprintStreaks: false,
  },
  medium: {
    maxSparks: 108,
    maxDust: 64,
    maxRings: 28,
    maxFlashes: 22,
    maxSprites: 6,
    airTrailInterval: 0.072,
    sparkScaleMul: 0.82,
    enableSprintStreaks: true,
  },
  high: {
    maxSparks: 176,
    maxDust: 96,
    maxRings: 42,
    maxFlashes: 32,
    maxSprites: 8,
    airTrailInterval: 0.048,
    sparkScaleMul: 1.0,
    enableSprintStreaks: true,
  },
};

const MAX_SPARK_CAP = 176;
const MAX_DUST_CAP = 96;
const MAX_RING_CAP = 42;
const MAX_FLASH_CAP = 32;
const MAX_SPRITE_CAP = 8;

// Pre-allocated scratch math helpers (zero per-frame GC)
const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _dir = new THREE.Vector3();
const _zAxis = new THREE.Vector3(0, 0, 1);
const _euler = new THREE.Euler();

function orientZAlongDir(dx: number, dy: number, dz: number, out: THREE.Quaternion): void {
  const lenSq = dx * dx + dy * dy + dz * dz;
  if (lenSq < 1e-6) {
    out.identity();
    return;
  }
  const invLen = 1 / Math.sqrt(lenSq);
  _dir.set(dx * invLen, dy * invLen, dz * invLen);
  const dot = _zAxis.dot(_dir);
  if (dot < -0.9999) {
    out.set(0, 1, 0, 0);
  } else {
    out.setFromUnitVectors(_zAxis, _dir);
  }
}

export class Stage1VfxSystem {
  private scene: THREE.Scene;
  private textures: StationTextureSet;
  private active = false;
  private limits: TierLimits = TIER_LIMITS.high;

  private sparkGeo: THREE.OctahedronGeometry;
  private sparkMat: THREE.MeshBasicMaterial;
  private sparkMesh: THREE.InstancedMesh;
  private sparks: SparkInstance[] = [];
  private sparkCount = 0;

  private dustGeo: THREE.IcosahedronGeometry;
  private dustMat: THREE.MeshBasicMaterial;
  private dustMesh: THREE.InstancedMesh;
  private dust: DustInstance[] = [];
  private dustCount = 0;

  private ringGeo: THREE.RingGeometry;
  private ringMat: THREE.MeshBasicMaterial;
  private ringMesh: THREE.InstancedMesh;
  private rings: RingInstance[] = [];
  private ringCount = 0;

  private flashGeo: THREE.IcosahedronGeometry;
  private flashMat: THREE.MeshBasicMaterial;
  private flashMesh: THREE.InstancedMesh;
  private flashes: FlashInstance[] = [];
  private flashCount = 0;

  private comicSprites: ComicSpriteSlot[] = [];
  private trackedAirNpcs = new Map<number, TrackedAirNpc>();
  private trackFrame = 0;

  private sprintDustCooldown = 0;
  private sprintStreakCooldown = 0;
  private slideDustCooldown = 0;

  constructor(scene: THREE.Scene, textures: StationTextureSet, tier: ResolvedQualityTier) {
    this.scene = scene;
    this.textures = textures;
    this.limits = TIER_LIMITS[tier];

    // 1. Directional Spark / Speed-Streak Shards (longest axis along local Z)
    this.sparkGeo = new THREE.OctahedronGeometry(0.11, 0);
    this.sparkGeo.scale(0.42, 0.42, 2.1);
    this.sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(this.sparkGeo, this.sparkMat, MAX_SPARK_CAP);
    this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.renderOrder = 14;
    this.sparkMesh.count = 0;
    this.sparkMesh.setColorAt(0, _color.setHex(0xffffff));
    this.scene.add(this.sparkMesh);
    for (let i = 0; i < MAX_SPARK_CAP; i++) {
      this.sparks.push({
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0.3,
        width: 1,
        length: 1,
        gravity: 9.8,
        drag: 1.5,
        r: 1,
        g: 0.85,
        b: 0.2,
      });
    }

    // 2. Concussive & Floor Dust Puffs
    this.dustGeo = new THREE.IcosahedronGeometry(0.2, 1);
    this.dustMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.dustMesh = new THREE.InstancedMesh(this.dustGeo, this.dustMat, MAX_DUST_CAP);
    this.dustMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.dustMesh.frustumCulled = false;
    this.dustMesh.renderOrder = 11;
    this.dustMesh.count = 0;
    this.dustMesh.setColorAt(0, _color.setHex(0xe2e8f0));
    this.scene.add(this.dustMesh);
    for (let i = 0; i < MAX_DUST_CAP; i++) {
      this.dust.push({
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0.45,
        startScale: 0.5,
        endScale: 1.6,
        rotX: 0,
        rotY: 0,
        r: 0.88,
        g: 0.9,
        b: 0.94,
      });
    }

    // 3. Shockwave Impact & Ground Rings (thin, razor-crisp anime rings)
    this.ringGeo = new THREE.RingGeometry(0.80, 0.96, 32);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.ringMesh = new THREE.InstancedMesh(this.ringGeo, this.ringMat, MAX_RING_CAP);
    this.ringMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.ringMesh.frustumCulled = false;
    this.ringMesh.renderOrder = 13;
    this.ringMesh.count = 0;
    this.ringMesh.setColorAt(0, _color.setHex(0xfde047));
    this.scene.add(this.ringMesh);
    for (let i = 0; i < MAX_RING_CAP; i++) {
      this.rings.push({
        x: 0,
        y: 0,
        z: 0,
        qx: 0,
        qy: 0,
        qz: 0,
        qw: 1,
        age: 0,
        life: 0.3,
        startScale: 0.4,
        endScale: 2.2,
        r: 1,
        g: 0.9,
        b: 0.35,
      });
    }

    // 4. Short-Lived Impact Core Flash Orbs
    this.flashGeo = new THREE.IcosahedronGeometry(0.28, 1);
    this.flashMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.flashMesh = new THREE.InstancedMesh(this.flashGeo, this.flashMat, MAX_FLASH_CAP);
    this.flashMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.flashMesh.frustumCulled = false;
    this.flashMesh.renderOrder = 15;
    this.flashMesh.count = 0;
    this.flashMesh.setColorAt(0, _color.setHex(0xffffff));
    this.scene.add(this.flashMesh);
    for (let i = 0; i < MAX_FLASH_CAP; i++) {
      this.flashes.push({
        x: 0,
        y: 0,
        z: 0,
        age: 0,
        life: 0.14,
        startScale: 0.5,
        endScale: 1.8,
        r: 1,
        g: 0.96,
        b: 0.72,
      });
    }

    // 5. Pooled Comic Burst Sprites (reuses textures without material churn)
    for (let i = 0; i < MAX_SPRITE_CAP; i++) {
      const material = new THREE.SpriteMaterial({
        map: this.textures.starburst,
        transparent: true,
        depthTest: false,
        opacity: 0,
      });
      const sprite = new THREE.Sprite(material);
      sprite.visible = false;
      sprite.renderOrder = 22;
      this.scene.add(sprite);
      this.comicSprites.push({
        sprite,
        material,
        active: false,
        age: 0,
        duration: 0.4,
        baseScale: 1.4,
        riseSpeed: 0.9,
      });
    }
  }

  public setActive(active: boolean): void {
    if (this.active === active) return;
    this.active = active;
    if (!active) {
      this.reset();
    }
  }

  public setQualityTier(tier: ResolvedQualityTier): void {
    this.limits = TIER_LIMITS[tier];
    this.sparkCount = Math.min(this.sparkCount, this.limits.maxSparks);
    this.dustCount = Math.min(this.dustCount, this.limits.maxDust);
    this.ringCount = Math.min(this.ringCount, this.limits.maxRings);
    this.flashCount = Math.min(this.flashCount, this.limits.maxFlashes);
    this.sparkMesh.count = this.sparkCount;
    this.dustMesh.count = this.dustCount;
    this.ringMesh.count = this.ringCount;
    this.flashMesh.count = this.flashCount;
  }

  public reset(): void {
    this.sparkCount = 0;
    this.dustCount = 0;
    this.ringCount = 0;
    this.flashCount = 0;
    this.sparkMesh.count = 0;
    this.dustMesh.count = 0;
    this.ringMesh.count = 0;
    this.flashMesh.count = 0;
    this.trackedAirNpcs.clear();
    this.sprintDustCooldown = 0;
    this.sprintStreakCooldown = 0;
    this.slideDustCooldown = 0;
    for (const slot of this.comicSprites) {
      slot.active = false;
      slot.sprite.visible = false;
      slot.material.opacity = 0;
    }
  }

  private spawnSpark(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    width: number,
    length: number,
    hex: number,
    gravity = 9.0,
    drag = 1.6
  ): void {
    if (this.sparkCount >= this.limits.maxSparks) return;
    const s = this.sparks[this.sparkCount++];
    s.x = x;
    s.y = y;
    s.z = z;
    s.vx = vx;
    s.vy = vy;
    s.vz = vz;
    s.age = 0;
    s.life = life;
    s.width = width;
    s.length = length;
    s.gravity = gravity;
    s.drag = drag;
    _color.setHex(hex);
    s.r = _color.r;
    s.g = _color.g;
    s.b = _color.b;
  }

  private spawnDust(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    startScale: number,
    endScale: number,
    hex: number
  ): void {
    if (this.dustCount >= this.limits.maxDust) return;
    const d = this.dust[this.dustCount++];
    d.x = x;
    d.y = y;
    d.z = z;
    d.vx = vx;
    d.vy = vy;
    d.vz = vz;
    d.age = 0;
    d.life = life;
    d.startScale = startScale;
    d.endScale = endScale;
    d.rotX = Math.random() * Math.PI * 2;
    d.rotY = Math.random() * Math.PI * 2;
    _color.setHex(hex);
    d.r = _color.r;
    d.g = _color.g;
    d.b = _color.b;
  }

  private spawnRing(
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirY: number,
    dirZ: number,
    life: number,
    startScale: number,
    endScale: number,
    hex: number,
    flatGround = false
  ): void {
    if (this.ringCount >= this.limits.maxRings) return;
    const r = this.rings[this.ringCount++];
    r.x = x;
    r.y = y;
    r.z = z;
    if (flatGround) {
      _euler.set(-Math.PI * 0.5, 0, 0);
      _quat.setFromEuler(_euler);
    } else {
      orientZAlongDir(dirX, dirY, dirZ, _quat);
    }
    r.qx = _quat.x;
    r.qy = _quat.y;
    r.qz = _quat.z;
    r.qw = _quat.w;
    r.age = 0;
    r.life = life;
    r.startScale = startScale;
    r.endScale = endScale;
    _color.setHex(hex);
    r.r = _color.r;
    r.g = _color.g;
    r.b = _color.b;
  }

  private spawnFlash(
    x: number,
    y: number,
    z: number,
    life: number,
    startScale: number,
    endScale: number,
    hex: number
  ): void {
    if (this.flashCount >= this.limits.maxFlashes) return;
    const f = this.flashes[this.flashCount++];
    f.x = x;
    f.y = y;
    f.z = z;
    f.age = 0;
    f.life = life;
    f.startScale = startScale;
    f.endScale = endScale;
    _color.setHex(hex);
    f.r = _color.r;
    f.g = _color.g;
    f.b = _color.b;
  }

  private spawnComicSprite(
    x: number,
    y: number,
    z: number,
    tex: THREE.Texture,
    baseScale: number,
    duration = 0.42,
    riseSpeed = 0.85
  ): void {
    let activeCount = 0;
    let freeSlot: ComicSpriteSlot | null = null;
    for (const slot of this.comicSprites) {
      if (slot.active) {
        activeCount += 1;
      } else if (!freeSlot) {
        freeSlot = slot;
      }
    }
    if (!freeSlot || activeCount >= this.limits.maxSprites) return;

    freeSlot.active = true;
    freeSlot.age = 0;
    freeSlot.duration = duration;
    freeSlot.baseScale = baseScale;
    freeSlot.riseSpeed = riseSpeed;
    freeSlot.material.map = tex;
    freeSlot.material.opacity = 1;
    freeSlot.material.rotation = (Math.random() - 0.5) * 0.24;
    freeSlot.material.needsUpdate = true;
    freeSlot.sprite.position.set(x, y, z);
    freeSlot.sprite.scale.set(baseScale * 0.65, baseScale * 0.65, 1);
    freeSlot.sprite.visible = true;
  }

  public emitCollisionImpact(opts: Stage1CollisionImpactOpts): void {
    if (!this.active) return;
    const { pos, dirX, dirZ, strength, combo, isDash, isFever, isPerfect, comedianGag } = opts;

    const len = Math.hypot(dirX, dirZ) || 1;
    const nx = dirX / len;
    const nz = dirZ / len;
    const mul = this.limits.sparkScaleMul;
    const comboTint = combo >= 8 ? 0xf472b6 : combo >= 3 ? 0x38bdf8 : 0xfde047;

    if (strength === 'foul') {
      this.spawnFlash(pos.x, pos.y + 1.15, pos.z, 0.14, 0.4, 1.35, 0xef4444);
      this.spawnRing(pos.x, pos.y + 1.15, pos.z, nx, 0.15, nz, 0.26, 0.35, 1.65, 0xf87171, false);
      const count = Math.max(4, Math.round(9 * mul));
      for (let i = 0; i < count; i++) {
        const spread = (Math.random() - 0.5) * 2.2;
        this.spawnSpark(
          pos.x,
          pos.y + 1.1,
          pos.z,
          (-nx + spread * 0.6) * (3 + Math.random() * 4),
          2.2 + Math.random() * 3.5,
          (-nz + (Math.random() - 0.5)) * (3 + Math.random() * 4),
          0.28 + Math.random() * 0.12,
          0.85,
          1.15,
          i % 2 === 0 ? 0xef4444 : 0xfbbf24,
          11,
          2.2
        );
      }
      return;
    }

    const intensity =
      strength === 'sumo'
        ? 3
        : strength === 'heavy' || strength === 'comedian' || isDash || isFever
          ? 2
          : strength === 'medium' || isPerfect || combo >= 4
            ? 1
            : 0;

    // 1. Contact Flash Core
    const flashHex =
      strength === 'sumo'
        ? 0xfef08a
        : isFever
          ? 0xf472b6
          : isDash || isPerfect
            ? 0x67e8f9
            : 0xfffbeb;
    this.spawnFlash(
      pos.x,
      pos.y,
      pos.z,
      intensity >= 2 ? 0.14 : 0.1,
      intensity >= 2 ? 0.38 : 0.24,
      intensity >= 2 ? 1.45 : 0.95,
      flashHex
    );

    // 2. Impact Ring(s)
    this.spawnRing(
      pos.x,
      pos.y,
      pos.z,
      nx,
      0.14,
      nz,
      intensity >= 2 ? 0.28 : 0.2,
      0.24,
      intensity === 3 ? 2.15 : intensity === 2 ? 1.65 : intensity === 1 ? 1.28 : 0.98,
      comboTint,
      false
    );
    if (intensity >= 2) {
      this.spawnRing(
        pos.x,
        pos.y - 1.15,
        pos.z,
        0,
        1,
        0,
        intensity === 3 ? 0.35 : 0.26,
        0.38,
        intensity === 3 ? 2.55 : 1.75,
        strength === 'sumo' ? 0xf97316 : 0xfde047,
        true
      );
    }

    // 3. Directional Spark & Motion-Streak Explosion
    const sparkBaseCount =
      intensity === 3 ? 22 : intensity === 2 ? 15 : intensity === 1 ? 9 : 5;
    const sparkCount = Math.max(3, Math.round(sparkBaseCount * mul));
    for (let i = 0; i < sparkCount; i++) {
      const fanAngle = (Math.random() - 0.5) * 1.65;
      const cosA = Math.cos(fanAngle);
      const sinA = Math.sin(fanAngle);
      const dirRx = nx * cosA - nz * sinA;
      const dirRz = nx * sinA + nz * cosA;
      const speed =
        (intensity >= 2 ? 7.5 : 5.2) + Math.random() * (intensity >= 2 ? 7.5 : 4.5);
      const vy = (intensity >= 2 ? 2.4 : 1.5) + Math.random() * 4.2;

      let sparkHex = comboTint;
      if (strength === 'comedian') {
        const pal = [0xf472b6, 0x38bdf8, 0xfde047, 0x4ade80];
        sparkHex = pal[i % pal.length];
      } else if (strength === 'sumo') {
        sparkHex = i % 3 === 0 ? 0xffffff : i % 2 === 0 ? 0xf97316 : 0xfde047;
      } else if (i % 3 === 0) {
        sparkHex = 0xffffff;
      }

      this.spawnSpark(
        pos.x + (Math.random() - 0.5) * 0.25,
        pos.y + (Math.random() - 0.35) * 0.35,
        pos.z + (Math.random() - 0.5) * 0.25,
        dirRx * speed,
        vy,
        dirRz * speed,
        (intensity >= 2 ? 0.34 : 0.24) + Math.random() * 0.14,
        intensity >= 2 ? 1.05 : 0.78,
        intensity >= 2 ? 1.5 : 1.05,
        sparkHex,
        8.5,
        1.7
      );
    }

    // 4. Directional Dust Cloud along Knockback Path
    const dustBaseCount = intensity >= 2 ? 7 : intensity === 1 ? 4 : 2;
    const dustCount = Math.max(1, Math.round(dustBaseCount * mul));
    for (let i = 0; i < dustCount; i++) {
      this.spawnDust(
        pos.x + (Math.random() - 0.5) * 0.5,
        Math.max(0.18, pos.y - 0.85 + Math.random() * 0.5),
        pos.z + (Math.random() - 0.5) * 0.5,
        nx * (2.2 + Math.random() * 2.8) + (Math.random() - 0.5) * 1.8,
        0.9 + Math.random() * 1.4,
        nz * (2.2 + Math.random() * 2.8) + (Math.random() - 0.5) * 1.8,
        0.36 + Math.random() * 0.18,
        0.38,
        intensity === 3 ? 1.65 : 1.15,
        strength === 'sumo' ? 0xfdba74 : 0xe2e8f0
      );
    }

    // 5. Stylized Arcade Comic Burst Decal (Pooled, Zero Alloc)
    if (strength === 'sumo' || comedianGag === 'briefcase_explosion') {
      this.spawnComicSprite(
        pos.x,
        pos.y + 0.65,
        pos.z,
        this.textures.stage1ComicDon,
        1.32,
        0.4,
        1.1
      );
    } else if (intensity >= 2 || isDash || isFever) {
      this.spawnComicSprite(
        pos.x,
        pos.y + 0.56,
        pos.z,
        this.textures.stage1ComicBam,
        1.16,
        0.36,
        1.0
      );
    } else {
      this.spawnComicSprite(
        pos.x,
        pos.y + 0.35,
        pos.z,
        this.textures.starburst,
        0.88,
        0.28,
        0.75
      );
    }
  }

  public emitChainReaction(opts: Stage1ChainReactionOpts): void {
    if (!this.active) return;
    const { sourcePos, victimPos, chainDepth, chainImpactIndex, reactionKind, combo } = opts;
    const mul = this.limits.sparkScaleMul;

    const dx = victimPos.x - sourcePos.x;
    const dy = victimPos.y - sourcePos.y;
    const dz = victimPos.z - sourcePos.z;
    const dist = Math.hypot(dx, dy, dz) || 1;
    const nx = dx / dist;
    const ny = dy / dist;
    const nz = dz / dist;

    // Color progression by chain depth & reaction type
    const primaryHex =
      reactionKind === 'heavy_ricochet'
        ? 0xf97316
        : chainDepth >= 3 || chainImpactIndex >= 3
          ? 0xf472b6
          : chainDepth === 2 || chainImpactIndex === 2
            ? 0x38bdf8
            : 0xfacc15;
    const secondaryHex =
      chainDepth >= 3 ? 0xfde047 : chainDepth === 2 ? 0xf472b6 : 0xffffff;

    // 1. Mid-link directional arc streaks connecting source -> victim
    const linkCount = Math.max(2, Math.round((4 + chainDepth * 2) * mul));
    for (let i = 0; i < linkCount; i++) {
      const t = (i + 0.5) / linkCount;
      const lx = THREE.MathUtils.lerp(sourcePos.x, victimPos.x, t);
      const ly = THREE.MathUtils.lerp(sourcePos.y + 0.95, victimPos.y + 1.05, t);
      const lz = THREE.MathUtils.lerp(sourcePos.z, victimPos.z, t);
      this.spawnSpark(
        lx,
        ly,
        lz,
        nx * (9 + chainDepth * 2.5) + (Math.random() - 0.5) * 1.4,
        ny * 6 + 0.8 + (Math.random() - 0.5) * 1.2,
        nz * (9 + chainDepth * 2.5) + (Math.random() - 0.5) * 1.4,
        0.22 + Math.random() * 0.1,
        0.95 + chainDepth * 0.15,
        1.75 + chainDepth * 0.25,
        i % 2 === 0 ? primaryHex : secondaryHex,
        2.5,
        1.1
      );
    }

    // 2. Victim Chain Flash + Shockwave Rings
    const vy = victimPos.y + 1.15;
    this.spawnFlash(
      victimPos.x,
      vy,
      victimPos.z,
      0.16,
      0.45,
      1.6 + chainDepth * 0.35,
      secondaryHex
    );
    this.spawnRing(
      victimPos.x,
      vy,
      victimPos.z,
      nx,
      0.1,
      nz,
      0.3,
      0.32,
      1.75 + chainDepth * 0.45,
      primaryHex,
      false
    );
    if (chainDepth >= 2 || reactionKind === 'heavy_ricochet') {
      this.spawnRing(
        victimPos.x,
        victimPos.y + 0.05,
        victimPos.z,
        0,
        1,
        0,
        0.34,
        0.4,
        reactionKind === 'heavy_ricochet' ? 2.9 : 2.25,
        primaryHex,
        true
      );
    }

    // 3. Radial Chain Sparks & Dust
    const sparkBurstCount = Math.max(
      4,
      Math.round((8 + chainDepth * 3 + (reactionKind === 'heavy_ricochet' ? 6 : 0)) * mul)
    );
    for (let i = 0; i < sparkBurstCount; i++) {
      const a = (i / sparkBurstCount) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 4.2 + Math.random() * 6.5;
      this.spawnSpark(
        victimPos.x,
        vy,
        victimPos.z,
        Math.cos(a) * spd + nx * 2.5,
        2.0 + Math.random() * 4.2,
        Math.sin(a) * spd + nz * 2.5,
        0.32 + Math.random() * 0.14,
        0.9,
        1.35,
        i % 2 === 0 ? primaryHex : secondaryHex,
        8.5,
        1.6
      );
    }

    if (reactionKind === 'heavy_ricochet' || chainDepth >= 2 || combo >= 5) {
      this.spawnDust(
        victimPos.x,
        victimPos.y + 0.2,
        victimPos.z,
        nx * 2.2,
        1.1,
        nz * 2.2,
        0.4,
        0.45,
        reactionKind === 'heavy_ricochet' ? 1.7 : 1.25,
        0xf1f5f9
      );
      this.spawnComicSprite(
        victimPos.x,
        victimPos.y + 1.85,
        victimPos.z,
        reactionKind === 'heavy_ricochet'
          ? this.textures.stage1ComicDon
          : this.textures.stage1ComicChain,
        1.22 + Math.min(0.28, chainDepth * 0.1),
        0.38,
        0.95
      );
    } else {
      this.spawnComicSprite(
        victimPos.x,
        victimPos.y + 1.72,
        victimPos.z,
        this.textures.starburst,
        0.9,
        0.28,
        0.8
      );
    }
  }

  public trackAirborneAndLandingNpcs(
    npcs: readonly RunnerNpc[],
    getGroundY: (z: number) => number,
    delta: number
  ): void {
    if (!this.active) return;

    this.trackFrame += 1;
    const frame = this.trackFrame;

    const mul = this.limits.sparkScaleMul;
    for (let i = 0; i < npcs.length; i++) {
      const npc = npcs[i];
      if (!npc.active || npc.aiState !== 'knocked') continue;

      const groundY = getGroundY(npc.pos.z);
      const currY = npc.pos.y;
      const currVy = npc.knockVelY;
      const horizSpeed = Math.hypot(npc.knockVel.x, npc.knockVel.z);
      let entry = this.trackedAirNpcs.get(npc.id);

      if (!entry || entry.hitToken !== npc.hitToken) {
        entry = {
          hitToken: npc.hitToken,
          prevY: currY,
          prevVy: currVy,
          trailCooldown: 0.02,
          hasEmittedGroundHit: false,
          hasEmittedLaunch: false,
          seenFrame: frame,
        };
        this.trackedAirNpcs.set(npc.id, entry);
      } else {
        entry.seenFrame = frame;
      }

      // Launch dust burst when knocked hard upward
      if (!entry.hasEmittedLaunch && currVy > 2.4 && horizSpeed > 4.5) {
        entry.hasEmittedLaunch = true;
        const puffCount = Math.max(1, Math.round(3 * mul));
        for (let k = 0; k < puffCount; k++) {
          this.spawnDust(
            npc.pos.x + (Math.random() - 0.5) * 0.45,
            groundY + 0.14,
            npc.pos.z + (Math.random() - 0.5) * 0.45,
            npc.knockVel.x * 0.18 + (Math.random() - 0.5) * 1.4,
            0.75 + Math.random() * 0.85,
            npc.knockVel.z * 0.18 + (Math.random() - 0.5) * 1.4,
            0.34 + Math.random() * 0.14,
            0.32,
            0.95,
            0xe2e8f0
          );
        }
      }

      // Airborne velocity streak trail while aloft
      if (currY > groundY + 0.18 && horizSpeed > 4.2) {
        entry.trailCooldown -= delta;
        if (entry.trailCooldown <= 0) {
          entry.trailCooldown = this.limits.airTrailInterval;
          const speedFactor = Math.min(1.6, horizSpeed / 11);
          this.spawnSpark(
            npc.pos.x + (Math.random() - 0.5) * 0.35,
            currY + 0.78 + (Math.random() - 0.5) * 0.3,
            npc.pos.z + (Math.random() - 0.5) * 0.35,
            npc.knockVel.x * 0.35,
            currVy * 0.25,
            npc.knockVel.z * 0.35,
            0.22,
            0.65 * speedFactor,
            1.45 * speedFactor,
            npc.archetype === 'comedian'
              ? 0xf472b6
              : npc.archetype === 'sumo'
                ? 0xf97316
                : 0xbae6fd,
            1.5,
            2.2
          );
          if (mul >= 0.8) {
            this.spawnDust(
              npc.pos.x,
              currY + 0.65,
              npc.pos.z,
              0,
              0.35,
              0,
              0.28,
              0.22,
              0.68,
              0xf1f5f9
            );
          }
        }
      }

      // Ground landing / bounce shock detection
      const landedFromAir =
        entry.prevY > groundY + 0.14 && currY <= groundY + 0.08 && !entry.hasEmittedGroundHit;
      const bouncedHard =
        entry.prevVy < -2.3 && currVy > 1.0 && currY <= groundY + 0.32;

      if (landedFromAir || bouncedHard) {
        entry.hasEmittedGroundHit = true;
        const massScale = THREE.MathUtils.clamp(npc.stats.mass * 0.65, 0.75, 1.85);
        const impactStrength = THREE.MathUtils.clamp(
          (Math.abs(entry.prevVy) * 0.14 + horizSpeed * 0.05) * massScale,
          0.65,
          1.75
        );

        this.spawnRing(
          npc.pos.x,
          groundY + 0.04,
          npc.pos.z,
          0,
          1,
          0,
          0.26 + impactStrength * 0.08,
          0.32,
          1.15 + impactStrength * 0.85,
          npc.archetype === 'sumo' ? 0xf97316 : 0xe2e8f0,
          true
        );

        const landDustCount = Math.max(2, Math.round(5 * mul * impactStrength));
        for (let k = 0; k < landDustCount; k++) {
          const a = (k / landDustCount) * Math.PI * 2 + Math.random() * 0.5;
          const outSpd = 1.6 + Math.random() * 2.4 * impactStrength;
          this.spawnDust(
            npc.pos.x + Math.cos(a) * 0.25,
            groundY + 0.1,
            npc.pos.z + Math.sin(a) * 0.25,
            Math.cos(a) * outSpd + npc.knockVel.x * 0.15,
            0.6 + Math.random() * 0.85,
            Math.sin(a) * outSpd + npc.knockVel.z * 0.15,
            0.34 + Math.random() * 0.16,
            0.28 * massScale,
            0.88 * massScale,
            0xcbd5e1
          );
        }

        if (impactStrength > 1.05) {
          const skidSparks = Math.max(2, Math.round(4 * mul));
          for (let s = 0; s < skidSparks; s++) {
            const a = Math.random() * Math.PI * 2;
            this.spawnSpark(
              npc.pos.x,
              groundY + 0.14,
              npc.pos.z,
              Math.cos(a) * 3.5 + npc.knockVel.x * 0.35,
              1.6 + Math.random() * 2.2,
              Math.sin(a) * 3.5 + npc.knockVel.z * 0.35,
              0.24,
              0.68,
              1.05,
              0xfde047,
              9.5,
              2.2
            );
          }
        }
      }

      entry.prevY = currY;
      entry.prevVy = currVy;
    }

    // Prune any NPCs that deactivated, recovered, or left knocked state
    for (const [npcId, entry] of this.trackedAirNpcs) {
      if (entry.seenFrame !== frame) {
        this.trackedAirNpcs.delete(npcId);
      }
    }
  }

  public emitPlayerJumpLanding(pos: THREE.Vector3, impactVy: number): void {
    if (!this.active) return;
    const mul = this.limits.sparkScaleMul;
    const strength = THREE.MathUtils.clamp(Math.abs(impactVy) / 14, 0.55, 1.3);
    this.spawnRing(
      pos.x,
      pos.y + 0.035,
      pos.z,
      0,
      1,
      0,
      0.24,
      0.28,
      1.05 + strength * 0.45,
      0xbae6fd,
      true
    );
    const puffCount = Math.max(2, Math.round(5 * mul));
    for (let i = 0; i < puffCount; i++) {
      const a = (i / puffCount) * Math.PI * 2 + Math.random() * 0.35;
      const spd = 1.6 + Math.random() * 1.8 * strength;
      this.spawnDust(
        pos.x + Math.cos(a) * 0.22,
        pos.y + 0.09,
        pos.z + Math.sin(a) * 0.22,
        Math.cos(a) * spd,
        0.55 + Math.random() * 0.65,
        Math.sin(a) * spd,
        0.3 + Math.random() * 0.12,
        0.26,
        0.74,
        0xe2e8f0
      );
    }
  }

  public emitPlayerDashBurst(pos: THREE.Vector3, isFever: boolean): void {
    if (!this.active) return;
    const mul = this.limits.sparkScaleMul;
    const hex = isFever ? 0xf472b6 : 0x38bdf8;
    // Sleek ring & compact forward spark bursts that frame the runner cleanly without blocking them
    this.spawnRing(
      pos.x,
      pos.y + 0.85,
      pos.z + 0.25,
      0,
      0,
      -1,
      0.22,
      0.34,
      isFever ? 1.35 : 0.98,
      hex,
      false
    );
    this.spawnFlash(pos.x, pos.y + 0.95, pos.z - 0.55, 0.1, 0.16, 0.44, 0xffffff);
    const count = Math.max(3, Math.round(9 * mul));
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this.spawnSpark(
        pos.x + side * (0.45 + Math.random() * 0.38),
        pos.y + 0.55 + Math.random() * 0.95,
        pos.z + 0.15,
        side * (1.5 + Math.random() * 2.4),
        0.35 + Math.random() * 1.2,
        5.5 + Math.random() * 5.0,
        0.22 + Math.random() * 0.1,
        0.7,
        1.65,
        i % 3 === 0 ? 0xfde047 : hex,
        2.0,
        1.2
      );
    }
  }

  public updateSprintAndSlideEffects(opts: Stage1SprintEffectOpts): void {
    if (!this.active) return;
    const {
      pos,
      groundY,
      forwardSpeed,
      isSprinting,
      isDash,
      isFever,
      isGrounded,
      isSliding,
      combo,
      delta,
    } = opts;
    const mul = this.limits.sparkScaleMul;

    // 1. Subtle runner foot dust on sprinting / dashing strides
    if (isGrounded && !isSliding && (isSprinting || isDash || isFever || forwardSpeed > 10.6)) {
      this.sprintDustCooldown -= delta;
      if (this.sprintDustCooldown <= 0) {
        this.sprintDustCooldown = isDash || isFever ? 0.055 : 0.115;
        const side = Math.random() < 0.5 ? -0.18 : 0.18;
        this.spawnDust(
          pos.x + side,
          groundY + 0.08,
          pos.z + 0.24,
          side * 1.4 + (Math.random() - 0.5) * 0.5,
          0.45 + Math.random() * 0.45,
          1.4 + Math.random() * 0.8,
          0.26 + Math.random() * 0.1,
          0.2,
          0.56,
          isFever ? 0xf5d0fe : 0xe2e8f0
        );
      }
    }

    // 2. Slide friction sparks & low dust wake
    if (isGrounded && isSliding) {
      this.slideDustCooldown -= delta;
      if (this.slideDustCooldown <= 0) {
        this.slideDustCooldown = 0.065;
        this.spawnDust(
          pos.x + (Math.random() - 0.5) * 0.4,
          groundY + 0.1,
          pos.z + 0.3,
          (Math.random() - 0.5) * 1.4,
          0.55 + Math.random() * 0.5,
          1.6,
          0.3,
          0.26,
          0.76,
          0xe2e8f0
        );
        if (mul >= 0.8) {
          this.spawnSpark(
            pos.x + (Math.random() - 0.5) * 0.35,
            groundY + 0.12,
            pos.z + 0.25,
            (Math.random() - 0.5) * 2.2,
            1.1 + Math.random() * 1.3,
            2.4,
            0.18,
            0.55,
            0.9,
            0x7dd3fc,
            8,
            2
          );
        }
      }
    }

    // 3. Peripheral Arcade Speed Wind Streaks (Strictly Outside Center Sightline!)
    if (
      this.limits.enableSprintStreaks &&
      (isSprinting || isDash || isFever || forwardSpeed > 11.4)
    ) {
      this.sprintStreakCooldown -= delta;
      const rate = isFever ? 0.032 : isDash ? 0.04 : isSprinting ? 0.065 : 0.095;
      if (this.sprintStreakCooldown <= 0) {
        this.sprintStreakCooldown = rate;
        const side = Math.random() < 0.5 ? -1 : 1;
        const sx = pos.x + side * (2.25 + Math.random() * 2.8);
        const sy = groundY + 0.65 + Math.random() * 2.4;
        const sz = pos.z - (7.5 + Math.random() * 9.5);
        const streakHex = isFever
          ? 0xf472b6
          : isDash
            ? 0x38bdf8
            : combo >= 5
              ? 0xfde047
              : 0xe0f2fe;
        this.spawnSpark(
          sx,
          sy,
          sz,
          0,
          0,
          forwardSpeed * (1.35 + Math.random() * 0.45),
          0.26,
          0.52,
          2.8 + (isFever || isDash ? 1.2 : 0),
          streakHex,
          0,
          0
        );
      }
    }
  }

  public update(delta: number): void {
    if (!this.active) return;

    // 1. Update Sparks (compact swap-remove)
    for (let i = this.sparkCount - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.age += delta;
      if (s.age >= s.life) {
        this.sparkCount -= 1;
        if (i < this.sparkCount) {
          const tail = this.sparks[this.sparkCount];
          this.sparks[this.sparkCount] = s;
          this.sparks[i] = tail;
        }
        continue;
      }
      const damp = Math.exp(-s.drag * delta);
      s.vx *= damp;
      s.vy = s.vy * damp - s.gravity * delta;
      s.vz *= damp;
      s.x += s.vx * delta;
      s.y += s.vy * delta;
      s.z += s.vz * delta;

      const t = s.age / s.life;
      const fade = 1 - t * t;
      const spd = Math.hypot(s.vx, s.vy, s.vz);
      const streakStretch = s.length * (0.75 + Math.min(2.4, spd * 0.14)) * (1 - t * 0.45);
      const wScale = s.width * fade;

      _pos.set(s.x, s.y, s.z);
      orientZAlongDir(s.vx, s.vy, s.vz, _quat);
      _scale.set(wScale, wScale, Math.max(0.25, streakStretch));
      _mat4.compose(_pos, _quat, _scale);
      this.sparkMesh.setMatrixAt(i, _mat4);
      _color.setRGB(s.r * fade, s.g * fade, s.b * fade);
      this.sparkMesh.setColorAt(i, _color);
    }
    this.sparkMesh.count = this.sparkCount;
    if (this.sparkCount > 0) {
      this.sparkMesh.instanceMatrix.needsUpdate = true;
      if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
    }

    // 2. Update Dust Puffs
    for (let i = this.dustCount - 1; i >= 0; i--) {
      const d = this.dust[i];
      d.age += delta;
      if (d.age >= d.life) {
        this.dustCount -= 1;
        if (i < this.dustCount) {
          const tail = this.dust[this.dustCount];
          this.dust[this.dustCount] = d;
          this.dust[i] = tail;
        }
        continue;
      }
      const damp = Math.exp(-3.2 * delta);
      d.vx *= damp;
      d.vz *= damp;
      d.vy = d.vy * damp + 0.55 * delta;
      d.x += d.vx * delta;
      d.y += d.vy * delta;
      d.z += d.vz * delta;
      d.rotY += 1.4 * delta;

      const t = d.age / d.life;
      const growth = Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.5);
      const tailShrink = t > 0.55 ? 1 - (t - 0.55) / 0.45 : 1;
      const sc = THREE.MathUtils.lerp(d.startScale, d.endScale, growth) * Math.max(0.05, tailShrink);

      _pos.set(d.x, d.y, d.z);
      _euler.set(d.rotX, d.rotY, 0);
      _quat.setFromEuler(_euler);
      _scale.setScalar(sc);
      _mat4.compose(_pos, _quat, _scale);
      this.dustMesh.setMatrixAt(i, _mat4);
      _color.setRGB(d.r, d.g, d.b);
      this.dustMesh.setColorAt(i, _color);
    }
    this.dustMesh.count = this.dustCount;
    if (this.dustCount > 0) {
      this.dustMesh.instanceMatrix.needsUpdate = true;
      if (this.dustMesh.instanceColor) this.dustMesh.instanceColor.needsUpdate = true;
    }

    // 3. Update Expanding Rings
    for (let i = this.ringCount - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += delta;
      if (r.age >= r.life) {
        this.ringCount -= 1;
        if (i < this.ringCount) {
          const tail = this.rings[this.ringCount];
          this.rings[this.ringCount] = r;
          this.rings[i] = tail;
        }
        continue;
      }
      const t = r.age / r.life;
      const easeOut = 1 - (1 - t) * (1 - t);
      const sc = THREE.MathUtils.lerp(r.startScale, r.endScale, easeOut);
      const fade = 1 - t * t;

      _pos.set(r.x, r.y, r.z);
      _quat.set(r.qx, r.qy, r.qz, r.qw);
      _scale.setScalar(sc);
      _mat4.compose(_pos, _quat, _scale);
      this.ringMesh.setMatrixAt(i, _mat4);
      _color.setRGB(r.r * fade, r.g * fade, r.b * fade);
      this.ringMesh.setColorAt(i, _color);
    }
    this.ringMesh.count = this.ringCount;
    if (this.ringCount > 0) {
      this.ringMesh.instanceMatrix.needsUpdate = true;
      if (this.ringMesh.instanceColor) this.ringMesh.instanceColor.needsUpdate = true;
    }

    // 4. Update Flash Cores
    for (let i = this.flashCount - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.age += delta;
      if (f.age >= f.life) {
        this.flashCount -= 1;
        if (i < this.flashCount) {
          const tail = this.flashes[this.flashCount];
          this.flashes[this.flashCount] = f;
          this.flashes[i] = tail;
        }
        continue;
      }
      const t = f.age / f.life;
      const pop = Math.sin(t * Math.PI);
      const sc = THREE.MathUtils.lerp(f.startScale, f.endScale, pop);
      const fade = 1 - t;

      _pos.set(f.x, f.y, f.z);
      _quat.identity();
      _scale.setScalar(sc);
      _mat4.compose(_pos, _quat, _scale);
      this.flashMesh.setMatrixAt(i, _mat4);
      _color.setRGB(f.r * fade, f.g * fade, f.b * fade);
      this.flashMesh.setColorAt(i, _color);
    }
    this.flashMesh.count = this.flashCount;
    if (this.flashCount > 0) {
      this.flashMesh.instanceMatrix.needsUpdate = true;
      if (this.flashMesh.instanceColor) this.flashMesh.instanceColor.needsUpdate = true;
    }

    // 5. Update Pooled Comic Sprites
    for (const slot of this.comicSprites) {
      if (!slot.active) continue;
      slot.age += delta;
      const t = slot.age / slot.duration;
      if (t >= 1) {
        slot.active = false;
        slot.sprite.visible = false;
        slot.material.opacity = 0;
        continue;
      }
      const pop = t < 0.25 ? 0.65 + (t / 0.25) * 0.52 : 1.17 - ((t - 0.25) / 0.75) * 0.22;
      const s = slot.baseScale * pop;
      slot.sprite.scale.set(s, s, 1);
      slot.sprite.position.y += slot.riseSpeed * delta * (1 - t * 0.65);
      slot.material.opacity = Math.max(0, 1 - t * t * t);
    }
  }

  public dispose(): void {
    this.reset();
    this.scene.remove(this.sparkMesh);
    this.scene.remove(this.dustMesh);
    this.scene.remove(this.ringMesh);
    this.scene.remove(this.flashMesh);
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.dustGeo.dispose();
    this.dustMat.dispose();
    this.ringGeo.dispose();
    this.ringMat.dispose();
    this.flashGeo.dispose();
    this.flashMat.dispose();
    for (const slot of this.comicSprites) {
      this.scene.remove(slot.sprite);
      slot.material.dispose();
    }
    this.comicSprites = [];
    this.trackedAirNpcs.clear();
  }
}
