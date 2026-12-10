import * as THREE from 'three';
import { NpcBehaviorClass, NPCPhysicsConfig, RunnerNpc } from './npcTypes';

export const MAX_CHAIN_DEPTH = 3;
export const MAX_CHAIN_IMPACTS = 3;
const BOWLING_COLLISION_RADIUS = 1.48;
const MIN_SEPARATION_DIST = 0.92;
const PAIR_COOLDOWN_SECONDS = 0.65;

// Spatial Z-bucket constants (64 buckets * 2m = 128m wrap-around, zero per-frame allocations)
const SPATIAL_BUCKET_COUNT = 64;
const SPATIAL_BUCKET_MASK = SPATIAL_BUCKET_COUNT - 1;
const _bucketHead = new Int16Array(SPATIAL_BUCKET_COUNT);
let _bucketNext = new Int16Array(128);
const _pairLastHitAt = new Map<number, number>();

// Pre-allocated scratch helpers (zero GC inside game loop)
const _dir = new THREE.Vector2();
const _aimDir = new THREE.Vector2();
const _srcPos = new THREE.Vector3();

export type ChainReactionKind = 'knocked' | 'stumbled' | 'heavy_ricochet';

export interface PlayerCollisionPhysicsResult {
  playerSpeedMultiplier: number;
  playerPushbackZ: number;
  heavyResisted: boolean;
  cameraShakeIntensity: number;
}

export interface PairCollisionEvent {
  source: RunnerNpc;
  victim: RunnerNpc;
  chainDepth: number;
  chainImpactIndex: number;
  cameraShakeIntensity: number;
  reactionKind: ChainReactionKind;
}

export interface StepMotionOptions {
  isStage1?: boolean;
  playerPosZ?: number;
}

export interface CrowdBowlingOptions {
  isStage1?: boolean;
  elapsed?: number;
  maxActiveRagdolls?: number;
}

interface ClassPhysicsProfile {
  impulseScale: number;
  liftScale: number;
  spinScale: number;
  groundFriction: number;
  bounceFactor: number;
  airDrag: number;
  canBowlerLaunch: boolean;
}

const CLASS_PHYSICS_PROFILES: Record<NpcBehaviorClass, ClassPhysicsProfile> = {
  lightweight: {
    impulseScale: 1.12,
    liftScale: 1.05,
    spinScale: 1.15,
    groundFriction: 3.5,
    bounceFactor: 0.44,
    airDrag: 1.1,
    canBowlerLaunch: true,
  },
  heavyweight: {
    impulseScale: 0.72,
    liftScale: 0.75,
    spinScale: 0.4,
    groundFriction: 7.8,
    bounceFactor: 0.24,
    airDrag: 1.9,
    canBowlerLaunch: false,
  },
  aggressive: {
    impulseScale: 0.85,
    liftScale: 0.85,
    spinScale: 0.75,
    groundFriction: 6.4,
    bounceFactor: 0.3,
    airDrag: 1.6,
    canBowlerLaunch: false,
  },
  nervous: {
    impulseScale: 1.08,
    liftScale: 1.02,
    spinScale: 1.1,
    groundFriction: 3.6,
    bounceFactor: 0.45,
    airDrag: 1.15,
    canBowlerLaunch: true,
  },
  special: {
    impulseScale: 1.25,
    liftScale: 1.22,
    spinScale: 1.4,
    groundFriction: 3.9,
    bounceFactor: 0.52,
    airDrag: 1.05,
    canBowlerLaunch: true,
  },
  dangerous: {
    impulseScale: 0.92,
    liftScale: 0.9,
    spinScale: 0.9,
    groundFriction: 5.4,
    bounceFactor: 0.35,
    airDrag: 1.5,
    canBowlerLaunch: false,
  },
};

function clampVec2Speed(vel: THREE.Vector3, maxSpeed: number): void {
  const spdSq = vel.x * vel.x + vel.z * vel.z;
  const maxSq = maxSpeed * maxSpeed;
  if (spdSq > maxSq && spdSq > 0.0001) {
    const scale = maxSpeed / Math.sqrt(spdSq);
    vel.x *= scale;
    vel.z *= scale;
  }
}

function getPairKey(idA: number, idB: number): number {
  return idA < idB ? (idA << 12) | idB : (idB << 12) | idA;
}

/**
 * Modular per-NPC physics controller supporting all 6 NPC classes
 * (Lightweight, Heavyweight, Aggressive, Nervous, Special, Dangerous).
 * Core physics properties (mass, knockbackResistance, impactSensitivity, etc.)
 * are injected via NPCPhysicsConfig without touching the main player movement controller.
 */
export class NPCPhysicsController {
  private config: NPCPhysicsConfig;

  constructor(config: NPCPhysicsConfig) {
    this.config = config;
  }

  public static clearPairCooldowns(): void {
    _pairLastHitAt.clear();
  }

  /**
   * Injects or updates the physics configuration object for this NPC instance.
   */
  public configure(config: NPCPhysicsConfig, npc?: RunnerNpc): void {
    this.config = config;
    if (npc) {
      npc.stats = config;
      npc.category = config.effectiveCategory;
      npc.canChainCollide = config.canChainCollide;
    }
  }

  public getConfig(): Readonly<NPCPhysicsConfig> {
    return this.config;
  }

  public getBehaviorClass(): NpcBehaviorClass {
    return this.config.behaviorClass;
  }

  public getMass(): number {
    return this.config.mass;
  }

  /**
   * Computes camera shake trauma dynamically from this NPC's injected mass property
   * plus optional impact modifiers (heavy resistance, perfect dash, high combo, chain hit).
   */
  public computeCameraShakeIntensity(options?: {
    bypassedHeavy?: boolean;
    isPerfect?: boolean;
    combo?: number;
    isChainReaction?: boolean;
    isCrash?: boolean;
  }): number {
    const mass = Math.max(0.5, this.config.mass);
    let trauma = THREE.MathUtils.clamp(0.24 + Math.pow(mass, 0.72) * 0.26, 0.34, 0.98);

    if (this.config.behaviorClass === 'heavyweight' && !options?.bypassedHeavy) {
      trauma += 0.16;
    }
    if (this.config.behaviorClass === 'special') {
      trauma += 0.14;
    }
    if (options?.isPerfect) {
      trauma += 0.12;
    }
    if ((options?.combo ?? 0) >= 5) {
      trauma += 0.08;
    }
    if (options?.isCrash) {
      trauma += 0.14;
    }
    if (options?.isChainReaction) {
      trauma *= 0.42;
    }

    return THREE.MathUtils.clamp(trauma, 0.16, 1.12);
  }

  /**
   * Computes read-only momentum feedback to return to the caller when an NPC resists impact.
   */
  public computeResistanceFeedback(bypassedHeavy: boolean): PlayerCollisionPhysicsResult {
    const cameraShakeIntensity = this.computeCameraShakeIntensity({ bypassedHeavy });

    if (this.config.behaviorClass === 'heavyweight' && !bypassedHeavy) {
      const isVeryHeavy = this.config.mass >= 2.8;
      return {
        playerSpeedMultiplier: isVeryHeavy ? 0.46 : 0.74,
        playerPushbackZ: isVeryHeavy ? 0.95 : 0.35,
        heavyResisted: true,
        cameraShakeIntensity,
      };
    }

    return {
      playerSpeedMultiplier: 1.0,
      playerPushbackZ: 0,
      heavyResisted: false,
      cameraShakeIntensity,
    };
  }

  /**
   * Computes and applies mass-, speed-, direction-, and class-dependent knockback
   * to the NPC instance while returning read-only resistance feedback.
   */
  public applyPlayerImpact(
    npc: RunnerNpc,
    dx: number,
    dz: number,
    playerSpeed: number,
    isDashing: boolean,
    isFever: boolean,
    isSamurai: boolean,
    nextHitToken: number,
    crowdPool?: readonly RunnerNpc[],
    isStage1 = false
  ): PlayerCollisionPhysicsResult {
    const len = Math.max(0.01, Math.hypot(dx, dz));
    _dir.set(dx / len, dz / len);

    const cfg = this.config;
    const profile = CLASS_PHYSICS_PROFILES[cfg.behaviorClass];
    const speedRatio = THREE.MathUtils.clamp(playerSpeed / 10.5, 0.75, 1.75);
    const dashBoost = isFever ? 1.55 : isDashing ? 1.38 : 1.0;
    const isHeavyweight = cfg.behaviorClass === 'heavyweight';
    const bypassedHeavy = isDashing || isFever || isSamurai;

    const resistanceFactor = bypassedHeavy
      ? Math.max(0.45, 1 - cfg.knockbackResistance * 0.45)
      : Math.max(0.16, 1 - cfg.knockbackResistance);

    const sensitivity = Math.max(0.25, cfg.impactSensitivity || 1.0);
    const massFactor = Math.pow(Math.max(0.45, cfg.mass), 0.65);
    const rawForce =
      (10.5 *
        cfg.collisionStrength *
        profile.impulseScale *
        sensitivity *
        speedRatio *
        dashBoost *
        resistanceFactor) /
      massFactor;

    const knockForce = THREE.MathUtils.clamp(
      rawForce,
      2.6,
      Math.min(19.2, cfg.maxReactionVelocity || 19.2)
    );
    const liftY = THREE.MathUtils.clamp(
      (6.2 * profile.liftScale * speedRatio * dashBoost * resistanceFactor) /
        Math.pow(Math.max(0.45, cfg.mass), 0.55),
      1.6,
      9.8
    );

    npc.chainDepth = 0;
    npc.chainRootToken = nextHitToken;
    npc.canChainCollide = cfg.canChainCollide;
    npc.hitToken = nextHitToken;

    // Stage 1 Heavyweight brace / stumble on non-dash hits (barely flinches like a wall!)
    if (isStage1 && isHeavyweight && !bypassedHeavy) {
      npc.aiState = 'stumbling';
      npc.state = 'knocked';
      npc.stateDuration = cfg.stumbleDuration;
      npc.stateTimer = cfg.stumbleDuration;
      npc.canChainCollide = false;
      npc.knockVel.set(_dir.x * knockForce * 0.42, 0, _dir.y * knockForce * 0.38 - 1.2);
      clampVec2Speed(npc.knockVel, cfg.maxReactionVelocity);
      npc.knockVelY = 0;
      npc.spinRate = (_dir.x >= 0 ? 1 : -1) * 2.5 * cfg.rotationResponse;
      npc.rollRate = 1.8 * cfg.rotationResponse;
      return this.computeResistanceFeedback(bypassedHeavy);
    }

    // Stage 1 Comedian special gag states on direct bump
    if (isStage1 && npc.archetype === 'comedian' && !isSamurai) {
      const gag = npc.comedianGag;
      npc.comedianGagTriggered = true;
      if (gag === 'exaggerated_stumble') {
        npc.aiState = 'stumbling';
        npc.state = 'knocked';
        npc.stateDuration = cfg.stumbleDuration;
        npc.stateTimer = cfg.stumbleDuration;
        npc.knockVel.set(_dir.x * Math.max(8.5, knockForce * 0.85), 0, -Math.max(7.2, knockForce * 0.72));
        clampVec2Speed(npc.knockVel, cfg.maxReactionVelocity);
        npc.knockVelY = 0;
        npc.spinRate = (_dir.x >= 0 ? 1 : -1) * 14 * cfg.rotationResponse;
        npc.rollRate = 4;
        return this.computeResistanceFeedback(bypassedHeavy);
      }
      if (gag === 'dramatic_knees') {
        npc.aiState = 'comedian_gag';
        npc.state = 'knocked';
        npc.stateDuration = 1.05;
        npc.stateTimer = 1.05;
        npc.knockVel.set(_dir.x * 3.5, 0, -4.2);
        npc.knockVelY = 2.6;
        npc.spinRate = 3.5;
        npc.rollRate = 0;
        return this.computeResistanceFeedback(bypassedHeavy);
      }
    }

    npc.aiState = 'knocked';
    npc.state = 'knocked';
    const knockDur = isHeavyweight && !bypassedHeavy ? 0.85 : 1.18;
    npc.stateDuration = knockDur;
    npc.stateTimer = knockDur;

    npc.knockVel.set(
      _dir.x * knockForce,
      0,
      _dir.y * knockForce - (isHeavyweight ? 1.6 : 4.6)
    );

    if (crowdPool && profile.canBowlerLaunch && cfg.canChainCollide) {
      steerBowlingLaunch(npc, crowdPool);
    }
    clampVec2Speed(npc.knockVel, cfg.maxReactionVelocity || 19.5);

    npc.knockVelY =
      isStage1 && npc.archetype === 'comedian' && npc.comedianGag === 'helicopter_spin'
        ? Math.min(10.8, liftY * 1.25)
        : isStage1 && npc.archetype === 'comedian' && npc.comedianGag === 'backflip_recovery'
          ? Math.min(10.2, liftY * 1.15)
          : liftY;

    const rotScale = Math.max(0.25, cfg.rotationResponse || 1.0);
    const spinScale =
      isHeavyweight && !bypassedHeavy
        ? 0.35
        : (profile.spinScale * rotScale) / Math.max(0.7, cfg.mass);
    const dirSign = Math.random() < 0.5 ? 1 : -1;
    const isHeli = isStage1 && npc.archetype === 'comedian' && npc.comedianGag === 'helicopter_spin';
    npc.spinRate =
      dirSign *
      THREE.MathUtils.clamp((isHeli ? 24 : 14) * spinScale * dashBoost, 4, isHeli ? 34 : 26);
    npc.rollRate = isHeli
      ? 1.5
      : -dirSign * THREE.MathUtils.clamp(12 * spinScale * dashBoost, 3, 22);

    return this.computeResistanceFeedback(bypassedHeavy);
  }

  /**
   * Integrates airborne knockback, bounce, class-weighted friction, stumbling,
   * getting-up recovery (Stage 1), comedian gags, and Samurai split physics.
   */
  public stepMotion(
    npc: RunnerNpc,
    delta: number,
    onDeactivate: (npc: RunnerNpc) => void,
    groundY = 0,
    options?: StepMotionOptions
  ): void {
    npc.stateTimer -= delta;

    if (npc.isSliced && npc.model.upperBody && npc.model.lowerBody) {
      const ub = npc.model.upperBody;
      const lb = npc.model.lowerBody;
      const hd = npc.model.head;
      npc.headVel.y -= 24 * delta;
      npc.upperVel.y -= 24 * delta;
      npc.lowerVel.y -= 24 * delta;
      hd.position.addScaledVector(npc.headVel, delta);
      ub.position.addScaledVector(npc.upperVel, delta);
      lb.position.addScaledVector(npc.lowerVel, delta);
      if (hd.position.y < 0.22) {
        hd.position.y = 0.22;
        npc.headVel.y = Math.abs(npc.headVel.y) * 0.48;
        npc.headVel.x *= 0.74;
        npc.headVel.z *= 0.74;
      }
      if (ub.position.y < -0.78) {
        ub.position.y = -0.78;
        npc.upperVel.y = Math.abs(npc.upperVel.y) * 0.35;
        npc.upperVel.x *= 0.72;
        npc.upperVel.z *= 0.72;
      }
      if (lb.position.y < 0) {
        lb.position.y = 0;
        npc.lowerVel.y = Math.abs(npc.lowerVel.y) * 0.3;
        npc.lowerVel.x *= 0.7;
        npc.lowerVel.z *= 0.7;
      }
      hd.rotation.x += npc.headRotVel.x * delta;
      hd.rotation.y += npc.headRotVel.y * delta;
      hd.rotation.z += npc.headRotVel.z * delta;
      ub.rotation.x += npc.upperRotVel.x * delta;
      ub.rotation.y += npc.upperRotVel.y * delta;
      ub.rotation.z += npc.upperRotVel.z * delta;
      lb.rotation.x += npc.lowerRotVel.x * delta;
      lb.rotation.y += npc.lowerRotVel.y * delta;
      lb.rotation.z += npc.lowerRotVel.z * delta;
      npc.model.root.position.copy(npc.pos);
      if (npc.stateTimer <= 0) {
        onDeactivate(npc);
      }
      return;
    }

    const cfg = this.config;
    const maxVel = cfg.maxReactionVelocity || 19.5;
    const isStage1 = Boolean(options?.isStage1);

    // Stumbling stagger (keeps feet near ground with friction, then recovers to patrol!)
    if (npc.aiState === 'stumbling') {
      clampVec2Speed(npc.knockVel, maxVel);
      npc.pos.x = THREE.MathUtils.clamp(npc.pos.x + npc.knockVel.x * delta, -4.65, 4.65);
      npc.pos.z += npc.knockVel.z * delta;
      npc.pos.y = groundY;
      npc.knockVel.multiplyScalar(Math.exp(-5.4 * delta));
      npc.model.root.position.copy(npc.pos);

      if (npc.stateTimer <= 0) {
        if (npc.archetype === 'comedian' && npc.comedianGag === 'exaggerated_stumble' && !npc.comedianGagTriggered) {
          npc.comedianGagTriggered = true;
        }
        npc.aiState = 'patrol';
        npc.state = 'walking';
        npc.stateTimer = 0;
        npc.stateDuration = 0;
        npc.canChainCollide = cfg.canChainCollide;
        npc.recoveryImmunityTimer = 0.75;
        npc.baseX = THREE.MathUtils.clamp(npc.pos.x, -4.4, 4.4);
        npc.knockVel.set(0, 0, 0);
        npc.knockVelY = 0;
      }
      return;
    }

    // Getting back up recovery phase (Stage 1 only)
    if (npc.aiState === 'getting_up') {
      npc.knockVel.set(0, 0, 0);
      npc.knockVelY = 0;
      npc.pos.y = groundY;
      npc.model.root.position.copy(npc.pos);

      if (npc.stateTimer <= 0) {
        npc.aiState = 'patrol';
        npc.state = 'walking';
        npc.stateTimer = 0;
        npc.stateDuration = 0;
        npc.canChainCollide = cfg.canChainCollide;
        npc.recoveryImmunityTimer = 1.1;
        npc.baseX = THREE.MathUtils.clamp(npc.pos.x, -4.4, 4.4);
        npc.model.rig.rotation.set(0, 0, 0);
        npc.model.rig.position.set(0, 0, 0);
      }
      return;
    }

    // Comedian theatrical pose/motion (e.g. dramatic knees)
    if (npc.aiState === 'comedian_gag') {
      npc.knockVelY -= 22 * delta;
      clampVec2Speed(npc.knockVel, maxVel);
      npc.pos.x = THREE.MathUtils.clamp(npc.pos.x + npc.knockVel.x * delta, -4.65, 4.65);
      npc.pos.z += npc.knockVel.z * delta;
      npc.pos.y += npc.knockVelY * delta;
      if (npc.pos.y <= groundY) {
        npc.pos.y = groundY;
        npc.knockVelY = 0;
        npc.knockVel.multiplyScalar(Math.exp(-7.5 * delta));
      }
      npc.model.root.position.copy(npc.pos);

      if (npc.stateTimer <= 0) {
        const playerPosZ = options?.playerPosZ;
        if (isStage1 && playerPosZ !== undefined && npc.pos.z < playerPosZ - 2.2) {
          const getupDur = Math.max(0.42, cfg.recoveryTime * 0.5);
          npc.aiState = 'getting_up';
          npc.state = 'walking';
          npc.stateDuration = getupDur;
          npc.stateTimer = getupDur;
          npc.knockVel.set(0, 0, 0);
          npc.knockVelY = 0;
        } else {
          onDeactivate(npc);
        }
      }
      return;
    }

    // Standard knocked airborne/sliding physics
    const profile = CLASS_PHYSICS_PROFILES[cfg.behaviorClass];
    const isBowler = npc.canChainCollide && npc.chainDepth < MAX_CHAIN_DEPTH;
    const groundFriction =
      isBowler && profile.canBowlerLaunch
        ? profile.groundFriction
        : Math.max(profile.groundFriction, 5.2);

    clampVec2Speed(npc.knockVel, maxVel);
    npc.knockVelY -= 25 * delta;
    npc.pos.x += npc.knockVel.x * delta;
    npc.pos.z += npc.knockVel.z * delta;
    npc.pos.y += npc.knockVelY * delta;

    // Contain laterally within station concourse bounds with soft wall bounce
    if (npc.pos.x < -4.75) {
      npc.pos.x = -4.75;
      npc.knockVel.x = Math.abs(npc.knockVel.x) * 0.45;
    } else if (npc.pos.x > 4.75) {
      npc.pos.x = 4.75;
      npc.knockVel.x = -Math.abs(npc.knockVel.x) * 0.45;
    }

    if (npc.pos.y <= groundY) {
      npc.pos.y = groundY;
      if (Math.abs(npc.knockVelY) > 1.8) {
        npc.knockVelY = Math.abs(npc.knockVelY) * profile.bounceFactor;
        npc.knockVel.multiplyScalar(isBowler ? 0.78 : 0.68);
      } else {
        npc.knockVelY = 0;
        npc.knockVel.multiplyScalar(Math.exp(-groundFriction * delta));
      }
    } else {
      npc.knockVel.multiplyScalar(Math.exp(-profile.airDrag * delta));
    }

    npc.model.root.position.copy(npc.pos);

    if (npc.stateTimer <= 0) {
      if (isStage1) {
        const playerPosZ = options?.playerPosZ;
        const speedHoriz = Math.hypot(npc.knockVel.x, npc.knockVel.z);
        const isAheadSafe =
          playerPosZ !== undefined &&
          npc.pos.z < playerPosZ - 2.4 &&
          Math.abs(npc.pos.x) <= 4.7;

        if (!isAheadSafe) {
          onDeactivate(npc);
          return;
        }
        // Let airborne tumble settle onto floor before standing back up (capped at -0.45s grace)
        if ((npc.pos.y <= groundY + 0.12 && speedHoriz < 3.2) || npc.stateTimer <= -0.45) {
          const isBackflipComedian =
            npc.archetype === 'comedian' && npc.comedianGag === 'backflip_recovery';
          const getupDur = isBackflipComedian
            ? 0.36
            : Math.max(0.46, cfg.recoveryTime * 0.56);
          npc.aiState = 'getting_up';
          npc.state = 'walking';
          npc.stateDuration = getupDur;
          npc.stateTimer = getupDur;
          npc.knockVel.set(0, 0, 0);
          npc.knockVelY = 0;
          npc.pos.y = groundY;
        }
      } else {
        onDeactivate(npc);
      }
    }
  }

  /**
   * Detects NPC-to-NPC bowling, stumbling, and panic collisions using a zero-GC
   * spatial Z-bucket grid, solving mass-weighted 2D momentum transfer, anti-overlap
   * separation, Heavyweight Wall ricochets (Stage 1), pairwise cooldowns, and
   * capping each originating chain at MAX_CHAIN_IMPACTS & MAX_CHAIN_DEPTH.
   */
  public static resolveCrowdBowling(
    pool: RunnerNpc[],
    allocToken: () => number,
    chainImpactCounts: Map<number, number>,
    onPairCollision: (event: PairCollisionEvent) => void,
    options?: CrowdBowlingOptions
  ): void {
    const len = pool.length;
    if (len === 0) return;

    if (_bucketNext.length < len) {
      _bucketNext = new Int16Array(len);
    }

    const isStage1 = Boolean(options?.isStage1);
    const nowSec = options?.elapsed ?? performance.now() * 0.001;
    const maxRagdolls = options?.maxActiveRagdolls ?? 24;
    const radiusSq = BOWLING_COLLISION_RADIUS * BOWLING_COLLISION_RADIUS;

    if (_pairLastHitAt.size > 380) {
      const firstKey = _pairLastHitAt.keys().next().value;
      if (firstKey !== undefined) _pairLastHitAt.delete(firstKey);
    }

    // Build zero-GC Z-bucket spatial partition & count active ragdolls
    _bucketHead.fill(-1);
    let activeRagdollCount = 0;
    for (let i = 0; i < len; i++) {
      const npc = pool[i];
      if (!npc.active) {
        _bucketNext[i] = -1;
        continue;
      }
      if (npc.aiState === 'knocked' || npc.aiState === 'stumbling' || npc.aiState === 'comedian_gag') {
        activeRagdollCount += 1;
      }
      const bIdx = Math.floor(npc.pos.z * 0.5) & SPATIAL_BUCKET_MASK;
      _bucketNext[i] = _bucketHead[bIdx];
      _bucketHead[bIdx] = i;
    }

    for (let i = 0; i < len; i++) {
      const source = pool[i];
      if (!source.active) continue;

      const srcCfg = source.physicsController.getConfig();
      const srcVelX = source.isSliced ? source.upperVel.x : source.knockVel.x;
      const srcVelZ = source.isSliced ? source.upperVel.z : source.knockVel.z;
      const srcSpeedSq = srcVelX * srcVelX + srcVelZ * srcVelZ;

      const isKnockedProjectile =
        source.aiState === 'knocked' &&
        source.canChainCollide &&
        source.chainDepth < MAX_CHAIN_DEPTH &&
        srcSpeedSq > 1.35 * 1.35;

      const isStumblingChain =
        isStage1 &&
        source.aiState === 'stumbling' &&
        source.canChainCollide &&
        source.chainDepth < MAX_CHAIN_DEPTH &&
        srcSpeedSq > 2.2 * 2.2;

      const isPanickingCollision =
        source.aiState === 'panicking' &&
        srcCfg.behaviorClass === 'nervous' &&
        source.canChainCollide &&
        source.chainDepth < 1;

      if (!isKnockedProjectile && !isStumblingChain && !isPanickingCollision) continue;

      if (source.chainRootToken === 0) {
        source.chainRootToken = source.hitToken > 0 ? source.hitToken : allocToken();
      }
      const rootToken = source.chainRootToken;
      let currentImpacts = chainImpactCounts.get(rootToken) ?? 0;
      if (currentImpacts >= MAX_CHAIN_IMPACTS) {
        source.canChainCollide = false;
        continue;
      }

      if (source.isSliced && source.model.upperBody) {
        _srcPos.copy(source.pos).add(source.model.upperBody.position);
      } else {
        _srcPos.copy(source.pos);
      }

      const centerBucket = Math.floor(_srcPos.z * 0.5) & SPATIAL_BUCKET_MASK;

      for (let bOff = -1; bOff <= 1; bOff++) {
        if (currentImpacts >= MAX_CHAIN_IMPACTS) {
          source.canChainCollide = false;
          break;
        }
        const bucketIdx = (centerBucket + bOff) & SPATIAL_BUCKET_MASK;
        let j = _bucketHead[bucketIdx];

        while (j !== -1) {
          const victim = pool[j];
          j = _bucketNext[j];

          if (victim.id === source.id || !victim.active) continue;
          if (currentImpacts >= MAX_CHAIN_IMPACTS) {
            source.canChainCollide = false;
            break;
          }
          if (
            victim.aiState === 'knocked' ||
            victim.aiState === 'getting_up' ||
            victim.aiState === 'comedian_gag' ||
            victim.recoveryImmunityTimer > 0
          ) {
            continue;
          }

          const vicCfg = victim.physicsController.getConfig();
          const vCat = vicCfg.effectiveCategory;
          const isHeavyVictim = vicCfg.behaviorClass === 'heavyweight';

          if (isStage1) {
            const validStage1Victim =
              vCat === 'target' || vCat === 'bonus' || isHeavyVictim;
            if (!validStage1Victim) continue;
          } else {
            if (vCat !== 'target' && vCat !== 'bonus') continue;
          }

          const pairKey = getPairKey(source.id, victim.id);
          const lastHitAt = _pairLastHitAt.get(pairKey);
          if (lastHitAt !== undefined && nowSec - lastHitAt < PAIR_COOLDOWN_SECONDS) {
            continue;
          }

          const dx = victim.pos.x - _srcPos.x;
          const dz = victim.pos.z - _srcPos.z;
          const distSq = dx * dx + dz * dz;
          if (distSq > radiusSq) continue;
          if (Math.abs(_srcPos.y - victim.pos.y) > 1.85) continue;

          const dist = Math.max(0.05, Math.sqrt(distSq));
          const nx = dx / dist;
          const nz = dz / dist;

          const m1 = Math.max(0.55, srcCfg.mass);
          const m2 = Math.max(0.55, vicCfg.mass);

          // Anti-overlap minimum separation push weighted by inverse mass
          if (dist < MIN_SEPARATION_DIST) {
            const overlap = MIN_SEPARATION_DIST - dist;
            const invTotal = 1 / (m1 + m2);
            const pushSrc = overlap * (m2 * invTotal);
            const pushVic = overlap * (m1 * invTotal);
            source.pos.x = THREE.MathUtils.clamp(source.pos.x - nx * pushSrc, -4.7, 4.7);
            source.pos.z -= nz * pushSrc;
            victim.pos.x = THREE.MathUtils.clamp(victim.pos.x + nx * pushVic, -4.7, 4.7);
            victim.pos.z += nz * pushVic;
          }

          // Compute mass-weighted 2D relative impact velocity along normal
          const sourceVx = isKnockedProjectile || isStumblingChain ? srcVelX : source.panicDirX * 6.5;
          const sourceVz = isKnockedProjectile || isStumblingChain ? srcVelZ : -source.baseSpeed * 1.35;
          const victimVz = victim.walkDirZ * victim.baseSpeed;
          const relVx = sourceVx;
          const relVz = sourceVz - victimVz;
          const velAlongNormal = relVx * nx + relVz * nz;

          // Impact threshold prevents tiny grazing nudges from triggering explosive chains
          if (velAlongNormal < 1.1 && dist > 1.05) continue;

          _pairLastHitAt.set(pairKey, nowSec);

          const restitution = isStage1 && isHeavyVictim ? 0.88 : 0.72;
          const minSpeed = isKnockedProjectile ? 6.8 : isStumblingChain ? 5.2 : 5.8;
          const effectiveSpeed = Math.max(minSpeed, velAlongNormal);
          const impulseMag = ((1 + restitution) * effectiveSpeed * m1 * m2) / (m1 + m2);

          // Stage 1 Heavyweight Wall Ricochet: Heavy NPCs barely flinch while smaller NPCs bounce dramatically!
          if (isStage1 && isHeavyVictim) {
            currentImpacts += 1;
            chainImpactCounts.set(rootToken, currentImpacts);

            const nextDepth = source.chainDepth + 1;
            victim.aiState = 'stumbling';
            victim.state = 'walking';
            victim.stateDuration = 0.42;
            victim.stateTimer = 0.42;
            victim.canChainCollide = false;
            victim.hitToken = allocToken();
            victim.chainDepth = nextDepth;
            victim.chainRootToken = rootToken;
            victim.knockVel.set(nx * 2.1, 0, nz * 2.1);
            victim.knockVelY = 0;

            // Bounce the lighter source violently backward/sideways off the Heavy Wall
            const bounceSpeed = THREE.MathUtils.clamp(
              (impulseMag / m1) * 1.15 + 3.2,
              4.8,
              Math.min(14.5, srcCfg.maxReactionVelocity || 14.5)
            );
            if (isKnockedProjectile || isStumblingChain) {
              if (source.isSliced) {
                source.upperVel.x = -nx * bounceSpeed;
                source.upperVel.z = -nz * bounceSpeed;
              } else {
                source.knockVel.x = -nx * bounceSpeed;
                source.knockVel.z = -nz * bounceSpeed;
                source.knockVelY = Math.max(source.knockVelY, 4.4);
                source.spinRate *= -1.15;
              }
            } else {
              source.panicDirX = -nx >= 0 ? 1 : -1;
              source.aiState = 'stumbling';
              source.state = 'walking';
              source.stateDuration = 0.48;
              source.stateTimer = 0.48;
              source.knockVel.set(-nx * 5.2, 0, -nz * 4.5);
            }

            if (currentImpacts >= MAX_CHAIN_IMPACTS) {
              source.canChainCollide = false;
            }

            onPairCollision({
              source,
              victim,
              chainDepth: nextDepth,
              chainImpactIndex: currentImpacts,
              cameraShakeIntensity: victim.physicsController.computeCameraShakeIntensity({
                isChainReaction: true,
              }),
              reactionKind: 'heavy_ricochet',
            });
            continue;
          }

          // Respect simultaneous ragdoll cap on low/medium mobile tiers (downgrade distant/chain excess to stumble)
          const sensitivity = Math.max(0.4, vicCfg.impactSensitivity || 1.0);
          const resistScale = 1 - vicCfg.knockbackResistance * 0.65;
          const victimSpeed = THREE.MathUtils.clamp(
            (impulseMag / m2) * resistScale * sensitivity,
            3.8,
            Math.min(15.8, vicCfg.maxReactionVelocity || 15.8)
          );

          const nextDepth = source.chainDepth + 1;
          currentImpacts += 1;
          chainImpactCounts.set(rootToken, currentImpacts);

          const shouldStumbleInsteadOfLaunch =
            isStage1 &&
            (activeRagdollCount >= maxRagdolls ||
              (!isKnockedProjectile && victimSpeed < 7.6) ||
              (isStumblingChain && victimSpeed < 7.2));

          victim.chainDepth = nextDepth;
          victim.chainRootToken = rootToken;
          victim.hitToken = allocToken();

          if (shouldStumbleInsteadOfLaunch) {
            victim.aiState = 'stumbling';
            victim.state = 'knocked';
            victim.stateDuration = vicCfg.stumbleDuration;
            victim.stateTimer = vicCfg.stumbleDuration;
            victim.canChainCollide =
              vicCfg.canChainCollide &&
              nextDepth < MAX_CHAIN_DEPTH &&
              currentImpacts < MAX_CHAIN_IMPACTS;
            victim.knockVel.set(nx * victimSpeed * 0.78, 0, nz * victimSpeed * 0.78 - 1.4);
            clampVec2Speed(victim.knockVel, vicCfg.maxReactionVelocity || 15.8);
            victim.knockVelY = 0;
            victim.spinRate = (Math.random() < 0.5 ? 1 : -1) * 6;
            victim.rollRate = 3;
          } else {
            activeRagdollCount += 1;
            victim.aiState = 'knocked';
            victim.state = 'knocked';
            victim.stateDuration = 1.12;
            victim.stateTimer = 1.12;
            victim.canChainCollide =
              vicCfg.canChainCollide &&
              nextDepth < MAX_CHAIN_DEPTH &&
              currentImpacts < MAX_CHAIN_IMPACTS;
            victim.knockVel.set(nx * victimSpeed, 0, nz * victimSpeed - 2.4);
            clampVec2Speed(victim.knockVel, vicCfg.maxReactionVelocity || 16.5);
            victim.knockVelY = THREE.MathUtils.clamp(5.6 / Math.pow(m2, 0.45), 2.4, 7.2);
            const rotScale = vicCfg.rotationResponse || 1.0;
            victim.spinRate =
              (Math.random() < 0.5 ? 1 : -1) * (15 + currentImpacts * 2) * Math.min(1.5, rotScale);
            victim.rollRate = (Math.random() < 0.5 ? 1 : -1) * 13 * Math.min(1.4, rotScale);
          }

          if (isKnockedProjectile || isStumblingChain) {
            const recoilSpeed = Math.min(4.8, (impulseMag / m1) * 0.45);
            if (source.isSliced) {
              source.upperVel.x = source.upperVel.x * 0.74 - nx * recoilSpeed;
              source.upperVel.z = source.upperVel.z * 0.74 - nz * recoilSpeed;
            } else {
              source.knockVel.x = source.knockVel.x * 0.74 - nx * recoilSpeed;
              source.knockVel.z = source.knockVel.z * 0.74 - nz * recoilSpeed;
            }
          } else {
            source.panicDirX *= -1;
          }

          if (currentImpacts >= MAX_CHAIN_IMPACTS) {
            source.canChainCollide = false;
          }

          const cameraShakeIntensity = victim.physicsController.computeCameraShakeIntensity({
            isChainReaction: true,
          });

          onPairCollision({
            source,
            victim,
            chainDepth: nextDepth,
            chainImpactIndex: currentImpacts,
            cameraShakeIntensity,
            reactionKind: shouldStumbleInsteadOfLaunch ? 'stumbled' : 'knocked',
          });
        }
      }
    }
  }
}

/**
 * Biases an already-computed Lightweight/Nervous knockback vector slightly toward
 * the closest valid crowd pin ahead/beside it so bowling chains read clearly.
 */
function steerBowlingLaunch(source: RunnerNpc, crowdPool: readonly RunnerNpc[]): void {
  let bestDistSq = 9.0 * 9.0;
  let targetDx = 0;
  let targetDz = 0;
  let found = false;

  for (let i = 0; i < crowdPool.length; i++) {
    const candidate = crowdPool[i];
    if (
      !candidate.active ||
      candidate.id === source.id ||
      candidate.aiState === 'knocked' ||
      candidate.aiState === 'getting_up'
    ) {
      continue;
    }
    const cat = candidate.physicsController.getConfig().effectiveCategory;
    if (cat !== 'target' && cat !== 'bonus') continue;

    const dx = candidate.pos.x - source.pos.x;
    const dz = candidate.pos.z - source.pos.z;
    if (dz > 1.0 || dz < -8.5 || Math.abs(dx) > 3.2) continue;

    const dSq = dx * dx + dz * dz;
    if (dSq > 0.04 && dSq < bestDistSq) {
      bestDistSq = dSq;
      targetDx = dx;
      targetDz = dz;
      found = true;
    }
  }

  if (!found) return;

  const currentSpeed = Math.hypot(source.knockVel.x, source.knockVel.z);
  if (currentSpeed < 2.0) return;

  const curDirX = source.knockVel.x / currentSpeed;
  const curDirZ = source.knockVel.z / currentSpeed;
  const tLen = Math.max(0.01, Math.hypot(targetDx, targetDz));
  _aimDir.set(targetDx / tLen, targetDz / tLen);

  if (curDirX * _aimDir.x + curDirZ * _aimDir.y < -0.15) return;

  const blendedX = THREE.MathUtils.lerp(curDirX, _aimDir.x, 0.42);
  const blendedZ = THREE.MathUtils.lerp(curDirZ, _aimDir.y, 0.42);
  const bLen = Math.max(0.01, Math.hypot(blendedX, blendedZ));
  const boostedSpeed = Math.max(currentSpeed, 10.2);

  source.knockVel.x = (blendedX / bLen) * boostedSpeed;
  source.knockVel.z = (blendedZ / bLen) * boostedSpeed;
}

/**
 * Convenience delegate forwarding to the NPC's injected NPCPhysicsController.
 */
export function applyPlayerImpactPhysics(
  npc: RunnerNpc,
  dx: number,
  dz: number,
  playerSpeed: number,
  isDashing: boolean,
  isFever: boolean,
  isSamurai: boolean,
  nextHitToken: number,
  crowdPool?: readonly RunnerNpc[],
  isStage1 = false
): PlayerCollisionPhysicsResult {
  return npc.physicsController.applyPlayerImpact(
    npc,
    dx,
    dz,
    playerSpeed,
    isDashing,
    isFever,
    isSamurai,
    nextHitToken,
    crowdPool,
    isStage1
  );
}

/**
 * Convenience delegate forwarding to the NPC's injected NPCPhysicsController.
 */
export function stepKnockedNpcPhysics(
  npc: RunnerNpc,
  delta: number,
  onDeactivate: (npc: RunnerNpc) => void,
  groundY = 0,
  options?: StepMotionOptions
): void {
  npc.physicsController.stepMotion(npc, delta, onDeactivate, groundY, options);
}

/**
 * Convenience delegate forwarding to NPCPhysicsController.resolveCrowdBowling.
 */
export function resolveNpcPairCollisions(
  pool: RunnerNpc[],
  allocToken: () => number,
  chainImpactCounts: Map<number, number>,
  onPairCollision: (event: PairCollisionEvent) => void,
  options?: CrowdBowlingOptions
): void {
  NPCPhysicsController.resolveCrowdBowling(
    pool,
    allocToken,
    chainImpactCounts,
    onPairCollision,
    options
  );
}
