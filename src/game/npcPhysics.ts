import * as THREE from 'three';
import { NpcBehaviorClass, NPCPhysicsConfig, RunnerNpc } from './npcTypes';

export const MAX_CHAIN_DEPTH = 3;
export const MAX_CHAIN_IMPACTS = 3;
const BOWLING_COLLISION_RADIUS = 1.48;

// Pre-allocated scratch helpers (zero GC inside game loop)
const _dir = new THREE.Vector2();
const _aimDir = new THREE.Vector2();
const _srcPos = new THREE.Vector3();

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

/**
 * Modular per-NPC physics controller supporting all 6 NPC classes
 * (Lightweight, Heavyweight, Aggressive, Nervous, Special, Dangerous).
 * Core physics properties (mass, knockbackResistance, etc.) are injected
 * via NPCPhysicsConfig without touching the main player movement controller.
 */
export class NPCPhysicsController {
  private config: NPCPhysicsConfig;

  constructor(config: NPCPhysicsConfig) {
    this.config = config;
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
    // Nonlinear mass curve: Lightweight (~0.75-0.95) -> ~0.44-0.50,
    // Medium/Tourist (~1.25-1.85) -> ~0.54-0.66, Heavyweight Sumo/Cart (~3.1-3.4) -> ~0.83-0.88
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
    crowdPool?: readonly RunnerNpc[]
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

    const massFactor = Math.pow(Math.max(0.45, cfg.mass), 0.65);
    const rawForce =
      (10.5 *
        cfg.collisionStrength *
        profile.impulseScale *
        speedRatio *
        dashBoost *
        resistanceFactor) /
      massFactor;

    const knockForce = THREE.MathUtils.clamp(rawForce, 2.8, 19.2);
    const liftY = THREE.MathUtils.clamp(
      (6.2 * profile.liftScale * speedRatio * dashBoost * resistanceFactor) /
        Math.pow(Math.max(0.45, cfg.mass), 0.55),
      1.8,
      9.8
    );

    npc.aiState = 'knocked';
    npc.state = 'knocked';
    npc.stateTimer = isHeavyweight && !bypassedHeavy ? 0.85 : 1.24;
    npc.chainDepth = 0;
    npc.chainRootToken = nextHitToken;
    npc.canChainCollide = cfg.canChainCollide;
    npc.hitToken = nextHitToken;

    npc.knockVel.set(_dir.x * knockForce, 0, _dir.y * knockForce - (isHeavyweight ? 1.6 : 4.6));

    if (crowdPool && profile.canBowlerLaunch && cfg.canChainCollide) {
      steerBowlingLaunch(npc, crowdPool);
    }

    npc.knockVelY = liftY;

    const spinScale =
      isHeavyweight && !bypassedHeavy
        ? 0.35
        : profile.spinScale / Math.max(0.7, cfg.mass);
    const dirSign = Math.random() < 0.5 ? 1 : -1;
    npc.spinRate = dirSign * THREE.MathUtils.clamp(14 * spinScale * dashBoost, 4, 26);
    npc.rollRate = -dirSign * THREE.MathUtils.clamp(12 * spinScale * dashBoost, 3, 22);

    return this.computeResistanceFeedback(bypassedHeavy);
  }

  /**
   * Integrates airborne knockback, bounce, class-weighted friction, and Samurai split physics.
   */
  public stepMotion(
    npc: RunnerNpc,
    delta: number,
    onDeactivate: (npc: RunnerNpc) => void,
    groundY = 0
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
    const profile = CLASS_PHYSICS_PROFILES[cfg.behaviorClass];
    const isBowler = npc.canChainCollide && npc.chainDepth < MAX_CHAIN_DEPTH;
    const groundFriction =
      isBowler && profile.canBowlerLaunch ? profile.groundFriction : Math.max(profile.groundFriction, 5.2);

    npc.knockVelY -= 25 * delta;
    npc.pos.x += npc.knockVel.x * delta;
    npc.pos.z += npc.knockVel.z * delta;
    npc.pos.y += npc.knockVelY * delta;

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
      onDeactivate(npc);
    }
  }

  /**
   * Detects NPC-to-NPC bowling collisions from knocked Lightweight/Nervous/Special
   * projectiles or panicking Nervous NPCs, solving mass-weighted 2D momentum transfer
   * and capping each originating bowling chain at MAX_CHAIN_IMPACTS (3) nearby NPCs.
   */
  public static resolveCrowdBowling(
    pool: RunnerNpc[],
    allocToken: () => number,
    chainImpactCounts: Map<number, number>,
    onPairCollision: (event: PairCollisionEvent) => void
  ): void {
    const len = pool.length;
    const radiusSq = BOWLING_COLLISION_RADIUS * BOWLING_COLLISION_RADIUS;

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

      const isPanickingCollision =
        source.aiState === 'panicking' &&
        srcCfg.behaviorClass === 'nervous' &&
        source.canChainCollide &&
        source.chainDepth < 1;

      if (!isKnockedProjectile && !isPanickingCollision) continue;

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

      for (let j = 0; j < len; j++) {
        if (i === j) continue;
        if (currentImpacts >= MAX_CHAIN_IMPACTS) {
          source.canChainCollide = false;
          break;
        }

        const victim = pool[j];
        if (!victim.active || victim.aiState === 'knocked') continue;

        const vicCfg = victim.physicsController.getConfig();
        const vCat = vicCfg.effectiveCategory;
        if (vCat !== 'target' && vCat !== 'bonus') continue;

        const dx = victim.pos.x - _srcPos.x;
        const dz = victim.pos.z - _srcPos.z;
        const distSq = dx * dx + dz * dz;
        if (distSq > radiusSq) continue;
        if (Math.abs(_srcPos.y - victim.pos.y) > 1.85) continue;

        const dist = Math.max(0.05, Math.sqrt(distSq));
        const nx = dx / dist;
        const nz = dz / dist;

        // Mass-weighted 2D impulse exchange using injected per-instance configs
        const m1 = Math.max(0.55, srcCfg.mass);
        const m2 = Math.max(0.55, vicCfg.mass);
        const victimVx = 0;
        const victimVz = victim.walkDirZ * victim.baseSpeed;
        const relVx = (isKnockedProjectile ? srcVelX : source.panicDirX * 6.5) - victimVx;
        const relVz = (isKnockedProjectile ? srcVelZ : -source.baseSpeed) - victimVz;
        const velAlongNormal = relVx * nx + relVz * nz;

        const restitution = 0.72;
        const minSpeed = isKnockedProjectile ? 6.8 : 6.0;
        const effectiveSpeed = Math.max(minSpeed, velAlongNormal);
        const impulseMag = ((1 + restitution) * effectiveSpeed * m1 * m2) / (m1 + m2);

        const resistScale = 1 - vicCfg.knockbackResistance * 0.65;
        const victimSpeed = THREE.MathUtils.clamp(
          (impulseMag / m2) * resistScale,
          4.2,
          15.5
        );

        const nextDepth = source.chainDepth + 1;
        currentImpacts += 1;
        chainImpactCounts.set(rootToken, currentImpacts);

        victim.aiState = 'knocked';
        victim.state = 'knocked';
        victim.stateTimer = 1.12;
        victim.chainDepth = nextDepth;
        victim.chainRootToken = rootToken;
        victim.canChainCollide =
          vicCfg.canChainCollide &&
          nextDepth < MAX_CHAIN_DEPTH &&
          currentImpacts < MAX_CHAIN_IMPACTS;
        victim.hitToken = allocToken();
        victim.knockVel.set(nx * victimSpeed, 0, nz * victimSpeed - 2.4);
        victim.knockVelY = THREE.MathUtils.clamp(5.6 / Math.pow(m2, 0.45), 2.4, 7.2);
        victim.spinRate = (Math.random() < 0.5 ? 1 : -1) * (15 + currentImpacts * 2);
        victim.rollRate = (Math.random() < 0.5 ? 1 : -1) * 13;

        if (isKnockedProjectile) {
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
        });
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
    if (!candidate.active || candidate.id === source.id || candidate.aiState === 'knocked') {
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
  crowdPool?: readonly RunnerNpc[]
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
    crowdPool
  );
}

/**
 * Convenience delegate forwarding to the NPC's injected NPCPhysicsController.
 */
export function stepKnockedNpcPhysics(
  npc: RunnerNpc,
  delta: number,
  onDeactivate: (npc: RunnerNpc) => void,
  groundY = 0
): void {
  npc.physicsController.stepMotion(npc, delta, onDeactivate, groundY);
}

/**
 * Convenience delegate forwarding to NPCPhysicsController.resolveCrowdBowling.
 */
export function resolveNpcPairCollisions(
  pool: RunnerNpc[],
  allocToken: () => number,
  chainImpactCounts: Map<number, number>,
  onPairCollision: (event: PairCollisionEvent) => void
): void {
  NPCPhysicsController.resolveCrowdBowling(
    pool,
    allocToken,
    chainImpactCounts,
    onPairCollision
  );
}
